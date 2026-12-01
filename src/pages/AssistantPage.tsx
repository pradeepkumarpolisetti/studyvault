import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  ExternalLink,
  Info,
  Loader2,
  Send,
  Trash2,
} from 'lucide-react';
import { useVaultData } from '../contexts/VaultDataContext.tsx';
import type { AssistantCitation, AssistantMessage } from '../types/academic.ts';

interface AssistantPageProps {
  initialResourceId?: string;
  onOpenResourceById: (resourceId: string) => void;
}

const STARTER_PROMPTS = [
  'Summarize the main concepts and formulas explained in this material.',
  'Walk through a key problem or method covered in the text.',
  'What are the core requirements or conditions stated in this document?',
];

export function AssistantPage({
  initialResourceId,
  onOpenResourceById,
}: AssistantPageProps) {
  const { allResources, userResources, documentChunks } = useVaultData();
  const [selectedScope, setSelectedScope] = useState<string>(
    initialResourceId || '__all_uploaded__'
  );
  const [questionInput, setQuestionInput] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (initialResourceId) {
      setSelectedScope(initialResourceId);
    }
  }, [initialResourceId]);

  const selectedResource = useMemo(
    () => allResources.find((item) => item.id === selectedScope),
    [allResources, selectedScope]
  );

  // Build candidate excerpts based on selected scope:
  // - Specific uploaded PDF -> its Firestore documentChunks
  // - Specific Demo resource -> its structured previewSections
  // - __all_uploaded__ -> all Firestore documentChunks (or demo excerpts if none uploaded yet)
  const candidateExcerpts = useMemo(() => {
    if (selectedResource) {
      if (selectedResource.source === 'firestore') {
        return documentChunks
          .filter((c) => c.resourceId === selectedResource.id)
          .map((c) => ({
            id: c.id,
            resourceId: c.resourceId,
            resourceTitle: c.resourceTitle,
            subject: c.subject,
            pageNumber: c.pageNumber,
            text: c.text,
            keywords: c.keywords,
          }));
      }

      // Demo resource structured excerpts
      return (selectedResource.previewSections || []).map((sec, idx) => {
        const points = sec.points?.length
          ? ` ${sec.points.join(' ')}`
          : '';
        return {
          id: `${selectedResource.id}_sec_${idx}`,
          resourceId: selectedResource.id,
          resourceTitle: `${selectedResource.title} (Demo Excerpt)`,
          subject: selectedResource.subject,
          pageNumber: 1,
          text: `${sec.heading}: ${sec.body}${points}`,
          keywords: selectedResource.keywords || [],
        };
      });
    }

    if (selectedScope === '__all_uploaded__' && userResources.length > 0) {
      return documentChunks.map((c) => ({
        id: c.id,
        resourceId: c.resourceId,
        resourceTitle: c.resourceTitle,
        subject: c.subject,
        pageNumber: c.pageNumber,
        text: c.text,
        keywords: c.keywords,
      }));
    }

    // When no uploaded PDFs exist yet or __all_resources__ is chosen, include uploaded chunks + demo excerpts
    const uploaded = documentChunks.map((c) => ({
      id: c.id,
      resourceId: c.resourceId,
      resourceTitle: c.resourceTitle,
      subject: c.subject,
      pageNumber: c.pageNumber,
      text: c.text,
      keywords: c.keywords,
    }));
    const demoExcerpts = allResources
      .filter((r) => r.isDemo)
      .flatMap((r) =>
        (r.previewSections || []).map((sec, idx) => ({
          id: `${r.id}_sec_${idx}`,
          resourceId: r.id,
          resourceTitle: `${r.title} (Demo Excerpt)`,
          subject: r.subject,
          pageNumber: 1,
          text: `${sec.heading}: ${sec.body} ${(sec.points || []).join(' ')}`,
          keywords: r.keywords || [],
        }))
      );
    return [...uploaded, ...demoExcerpts];
  }, [selectedResource, selectedScope, documentChunks, allResources, userResources.length]);

  // Pre-filter client-side up to 80 top matching excerpts before sending to server keyword scorer + Gemini
  const selectTopCandidatesForRequest = (question: string) => {
    if (candidateExcerpts.length <= 80) {
      return candidateExcerpts;
    }
    const terms = question
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);

    return candidateExcerpts
      .map((item) => {
        const hay = `${item.resourceTitle} ${item.subject} ${item.text}`.toLowerCase();
        let score = 0;
        for (const t of terms) {
          if (hay.includes(t)) score += 1;
        }
        return { item, score };
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.item.pageNumber - b.item.pageNumber;
      })
      .slice(0, 80)
      .map((x) => x.item);
  };

  const isScannedNoTextSelected =
    selectedResource?.source === 'firestore' &&
    selectedResource.extractionStatus === 'no_text_ocr_needed';

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = questionInput.trim();
    if (!trimmed || isLoading) {
      return;
    }

    const userMsg: AssistantMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: trimmed,
      resourceId: selectedResource?.id,
      resourceTitle:
        selectedResource?.title ||
        (selectedScope === '__all_uploaded__'
          ? 'Uploaded Resources'
          : 'All Available Resources'),
      timestampIso: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestionInput('');
    setIsLoading(true);

    try {
      const excerptsToSend = selectTopCandidatesForRequest(trimmed);
      const response = await fetch('/api/assistant/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          excerpts: excerptsToSend,
        }),
      });

      const rawPayloadText = await response.text();
      let payload: {
        ok?: boolean;
        message?: string;
        answer?: string;
        sufficientInfo?: boolean;
        directStatements?: string[];
        inferredExplanation?: string;
        citations?: AssistantCitation[];
        retrievedExcerptCount?: number;
      } = {};
      try {
        payload = JSON.parse(rawPayloadText) as typeof payload;
      } catch {
        payload = {
          ok: false,
          message: `Assistant endpoint returned an unexpected response (${response.status}).`,
        };
      }

      if (!response.ok || !payload.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'system_notice',
            content:
              payload.message ||
              'Unable to complete the AI Study Assistant request.',
            timestampIso: new Date().toISOString(),
            isError: true,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant_${Date.now()}`,
          role: 'assistant',
          content: payload.answer || '',
          sufficientInfo: payload.sufficientInfo,
          directStatements: payload.directStatements || [],
          inferredExplanation: payload.inferredExplanation || '',
          citations: payload.citations || [],
          retrievedExcerptCount: payload.retrievedExcerptCount ?? 0,
          timestampIso: new Date().toISOString(),
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'system_notice',
          content:
            error instanceof Error
              ? error.message
              : 'Network error reaching AI Study Assistant.',
          timestampIso: new Date().toISOString(),
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-slate-200 pb-5 space-y-1.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          AI Study Assistant
        </h1>
        <p className="text-sm text-slate-600">
          Ask questions grounded in keyword-matched excerpts from uploaded PDF
          chunks and study resources, with page-level citations.
        </p>
      </div>

      {/* Honest methodology banner */}
      <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm text-slate-700">
        <Info className="w-4 h-4 mt-0.5 shrink-0 text-[#1E3A8A]" />
        <div className="space-y-1">
          <p className="font-medium text-slate-900">
            Keyword-Matched Retrieval + Gemini Grounded Q&A
          </p>
          <p className="leading-relaxed">
            StudyVault searches extracted PDF page chunks using keyword
            relevance scoring and sends only the top matching excerpts to Gemini
            on the server. Answers cite exact source pages and distinguish
            direct statements from inferred explanations.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left: Resource Scope Selector */}
        <aside className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="assistant-resource-select"
              className="block text-sm font-semibold text-slate-900"
            >
              Search Scope
            </label>
            <select
              id="assistant-resource-select"
              value={selectedScope}
              onChange={(e) => setSelectedScope(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
            >
              <option value="__all_uploaded__">
                {userResources.length > 0
                  ? `All Uploaded PDFs (${userResources.length})`
                  : 'All Available Study Resources'}
              </option>
              <option value="__all_resources__">
                All Uploaded + Demo Resources
              </option>
              {userResources.length > 0 && (
                <optgroup label="Uploaded PDFs (Firestore Chunks)">
                  {userResources.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.branch} — {item.title}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Demo Sample Resources">
                {allResources
                  .filter((r) => r.isDemo)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      [DEMO] {item.branch} — {item.title}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          {selectedResource ? (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <BookOpen className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                <span className="line-clamp-2">{selectedResource.title}</span>
              </div>
              <div className="text-slate-600">
                {selectedResource.subject} · {selectedResource.branch}
              </div>
              <div className="font-mono-tabular text-[11px] text-slate-500">
                {candidateExcerpts.length} searchable excerpt
                {candidateExcerpts.length === 1 ? '' : 's'}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-600 space-y-1">
              <p>
                Searching across{' '}
                <span className="font-mono-tabular font-semibold">
                  {candidateExcerpts.length}
                </span>{' '}
                available text excerpt
                {candidateExcerpts.length === 1 ? '' : 's'}.
              </p>
            </div>
          )}

          {isScannedNoTextSelected && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
              This PDF has 0 extracted text chunks (it appears scanned or
              image-only and may require OCR). Select another resource to ask
              text-grounded questions.
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="text-xs font-medium text-slate-700">
              Question starters
            </div>
            <div className="space-y-1.5">
              {STARTER_PROMPTS.map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setQuestionInput(prompt)}
                  className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right: Grounded Chat Thread */}
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[500px]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Bot className="w-4 h-4 text-[#1E3A8A]" />
              <span>Grounded Study Thread</span>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[480px]">
            {messages.length === 0 ? (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-4 space-y-2">
                <Bot className="w-8 h-8 text-slate-300" />
                <h2 className="text-sm font-semibold text-slate-800">
                  Ask a question grounded in your study materials
                </h2>
                <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                  Responses use only matched excerpts from the chosen resource(s)
                  and cite resource titles and page numbers.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-4 py-3 text-sm space-y-2.5 ${
                      msg.role === 'user'
                        ? 'bg-[#1E3A8A] text-white'
                        : msg.isError
                          ? 'bg-red-50 border border-red-200 text-red-900'
                          : 'bg-slate-50 border border-slate-200 text-slate-900'
                    }`}
                  >
                    {msg.resourceTitle && msg.role === 'user' && (
                      <div className="text-[11px] text-blue-100 border-b border-blue-700/60 pb-1">
                        Scope: {msg.resourceTitle}
                      </div>
                    )}

                    {msg.isError && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Assistant Error</span>
                      </div>
                    )}

                    <p className="leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </p>

                    {msg.role === 'assistant' &&
                      msg.sufficientInfo === false && (
                        <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2">
                          Insufficient evidence in the retrieved excerpts to
                          answer fully.
                        </div>
                      )}

                    {msg.directStatements && msg.directStatements.length > 0 && (
                      <div className="pt-1 border-t border-slate-200 space-y-1">
                        <div className="text-xs font-semibold text-slate-700">
                          Direct from source excerpts
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                          {msg.directStatements.map((st, idx) => (
                            <li key={idx}>{st}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {msg.inferredExplanation && (
                      <div className="pt-1 border-t border-slate-200 space-y-1">
                        <div className="text-xs font-semibold text-slate-700">
                          Inferred explanation (from source excerpts)
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {msg.inferredExplanation}
                        </p>
                      </div>
                    )}

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 space-y-1.5">
                        <div className="text-xs font-semibold text-slate-700">
                          Source citations
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citations.map((cit, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => onOpenResourceById(cit.resourceId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1E3A8A] bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors text-left"
                            >
                              <span className="truncate max-w-[200px]">
                                {cit.resourceTitle}
                              </span>
                              <span className="font-mono-tabular shrink-0">
                                · p.{cit.pageNumber}
                              </span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-slate-100 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-700 inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1E3A8A]" />
                  <span>Matching excerpts and querying Gemini...</span>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => void handleAsk(e)}
            className="p-4 border-t border-slate-200 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              maxLength={2000}
              disabled={isScannedNoTextSelected}
              placeholder={
                isScannedNoTextSelected
                  ? 'Selected PDF has no extracted text...'
                  : 'Ask a question based on the selected resource(s)...'
              }
              aria-label="Ask a study question"
              className="flex-1 h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={
                isLoading || !questionInput.trim() || isScannedNoTextSelected
              }
              className="inline-flex items-center gap-1.5 h-11 px-4 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
              Ask
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
