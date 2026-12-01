import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Bot,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Info,
  Pencil,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useVaultData } from '../contexts/VaultDataContext.tsx';
import {
  BRANCH_CONFIGS,
  RESOURCE_CATEGORIES,
} from '../data/academicStructure.ts';
import type {
  AcademicResource,
  ReportReason,
  ResourceCategory,
} from '../types/academic.ts';
import { formatFileSize, formatShortDate } from '../utils/formatters.ts';

interface ResourceDetailModalProps {
  resource: AcademicResource | null;
  onClose: () => void;
  onAskAssistant: (resource: AcademicResource) => void;
}

const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'incorrect_content', label: 'Incorrect or misleading content' },
  { value: 'wrong_category', label: 'Wrong branch, semester, or category' },
  { value: 'personal_info', label: 'Contains personal / private information' },
  { value: 'inappropriate', label: 'Inappropriate or spam material' },
  { value: 'copyright_issue', label: 'Copyright or unauthorized material' },
  { value: 'other', label: 'Other issue' },
];

export function ResourceDetailModal({
  resource,
  onClose,
  onAskAssistant,
}: ResourceDetailModalProps) {
  const { user, signInWithGoogle } = useAuth();
  const {
    getRatingSummary,
    getResourceFeedback,
    getMyFeedbackForResource,
    hasUserReportedResource,
    isResourceSaved,
    toggleSaveResource,
    submitOrUpdateFeedback,
    deleteFeedback,
    submitReport,
    updateUserResource,
    deleteUserResource,
  } = useVaultData();

  const [showPdfFrame, setShowPdfFrame] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Rating & Comment state (1 per user per resource)
  const existingMyFeedback = resource
    ? getMyFeedbackForResource(resource.id)
    : null;
  const [ratingValue, setRatingValue] = useState(5);
  const [commentText, setCommentText] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  // Report state
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] =
    useState<ReportReason>('incorrect_content');
  const [reportDetails, setReportDetails] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSuccess, setReportSuccess] = useState<string | null>(null);

  // Owner Edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editSpecialization, setEditSpecialization] = useState('');
  const [editCategory, setEditCategory] =
    useState<ResourceCategory>('Class Notes');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setShowPdfFrame(false);
    setSaveMessage(null);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setShowReportForm(false);
    setReportError(null);
    setReportSuccess(null);
    setIsEditing(false);
    setEditError(null);
    setEditSuccess(null);
    setConfirmingDelete(false);
    setIsDeleting(false);

    if (resource) {
      setEditTitle(resource.title);
      setEditDescription(resource.description);
      setEditSubject(resource.subject);
      setEditSpecialization(resource.specialization || '');
      setEditCategory(resource.category);
    }
  }, [resource]);

  useEffect(() => {
    if (!resource) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resource, onClose]);

  useEffect(() => {
    if (existingMyFeedback) {
      setRatingValue(existingMyFeedback.rating);
      setCommentText(existingMyFeedback.comment);
    } else {
      setRatingValue(5);
      setCommentText('');
    }
  }, [existingMyFeedback]);

  if (!resource) {
    return null;
  }

  const saved = isResourceSaved(resource.id);
  const ratingSummary = getRatingSummary(resource.id);
  const feedbackItems = getResourceFeedback(resource.id);
  const alreadyReported = hasUserReportedResource(resource.id);

  const isOwner =
    !resource.isDemo &&
    resource.source === 'firestore' &&
    Boolean(user?.uid && resource.uploaderUid === user.uid);

  const activePdfUrl = resource.downloadUrl || resource.demoPdfUrl || '';

  const handleToggleSave = async () => {
    setSaveMessage(null);
    try {
      await toggleSaveResource(resource);
    } catch (error) {
      setSaveMessage(
        error instanceof Error ? error.message : 'Unable to save resource.'
      );
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsSubmittingFeedback(true);
    try {
      const action = await submitOrUpdateFeedback(
        resource,
        ratingValue,
        commentText
      );
      setFeedbackSuccess(
        action === 'updated'
          ? 'Your rating and note were updated in Firestore.'
          : 'Your rating was saved to Firestore.'
      );
    } catch (error) {
      setFeedbackError(
        error instanceof Error ? error.message : 'Failed to submit rating.'
      );
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const handleDeleteMyFeedback = async () => {
    if (!existingMyFeedback) return;
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      await deleteFeedback(existingMyFeedback.id);
      setRatingValue(5);
      setCommentText('');
      setFeedbackSuccess('Your rating was removed.');
    } catch (error) {
      setFeedbackError(
        error instanceof Error ? error.message : 'Could not delete rating.'
      );
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportError(null);
    setReportSuccess(null);
    setIsSubmittingReport(true);
    try {
      await submitReport(resource, reportReason, reportDetails);
      setReportDetails('');
      setShowReportForm(false);
      setReportSuccess(
        'Report submitted privately. Your identity is never shown publicly.'
      );
    } catch (error) {
      setReportError(
        error instanceof Error ? error.message : 'Unable to submit report.'
      );
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setEditSuccess(null);
    setIsSavingEdit(true);
    try {
      await updateUserResource(resource.id, {
        title: editTitle,
        description: editDescription,
        specialization: editSpecialization,
        subject: editSubject,
        category: editCategory,
      });
      setIsEditing(false);
      setEditSuccess('Resource details updated in Firestore.');
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : 'Could not update resource.'
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setEditError(null);
    try {
      await deleteUserResource(resource);
      onClose();
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : 'Could not delete resource.'
      );
      setIsDeleting(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="resource-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              {resource.isDemo ? (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                  <Info className="w-3.5 h-3.5" />
                  DEMO CONTENT
                </span>
              ) : (
                <span className="font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  APPROVED UPLOAD
                </span>
              )}
              <span>{resource.branch}</span>
              <span aria-hidden="true">·</span>
              <span>{resource.academicYear}</span>
              <span aria-hidden="true">·</span>
              <span>{resource.semester}</span>
            </div>
            <h2
              id="resource-detail-title"
              className="text-xl font-semibold text-slate-900 leading-snug"
            >
              {resource.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close resource details"
            className="inline-flex items-center justify-center w-9 h-9 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {resource.isDemo && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-start gap-2.5 text-sm text-amber-900">
              <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
              <div>
                <span className="font-semibold">
                  DEMO SAMPLE — NOT AN OFFICIAL QUESTION PAPER.
                </span>{' '}
                This sample material is original demo content created for
                StudyVault demonstration.
              </div>
            </div>
          )}

          {!resource.isDemo &&
            resource.extractionStatus === 'no_text_ocr_needed' && (
              <div className="bg-slate-100 border border-slate-200 rounded-lg px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
                <Info className="w-4 h-4 mt-0.5 shrink-0 text-slate-600" />
                <div>
                  No selectable text could be extracted from this PDF (it may be
                  scanned or image-only and require OCR). You can still download
                  and view the original PDF, though text-grounded AI Q&A is not
                  indexed for it.
                </div>
              </div>
            )}

          {/* Description & Metadata grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              {isEditing ? (
                <form
                  onSubmit={(e) => void handleSaveEdit(e)}
                  className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Edit Resource Metadata
                    </h3>
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">
                      Title
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={140}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">
                      Description
                    </label>
                    <textarea
                      required
                      rows={3}
                      maxLength={1500}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-700">
                        Subject
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={editSubject}
                        onChange={(e) => setEditSubject(e.target.value)}
                        className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-700">
                        Category
                      </label>
                      <select
                        value={editCategory}
                        onChange={(e) =>
                          setEditCategory(e.target.value as ResourceCategory)
                        }
                        className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                      >
                        {RESOURCE_CATEGORIES.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">
                      Specialization
                    </label>
                    <select
                      value={editSpecialization}
                      onChange={(e) => setEditSpecialization(e.target.value)}
                      className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="">None / General</option>
                      {BRANCH_CONFIGS[resource.branch].specializations.map(
                        (s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  {editError && (
                    <p className="text-xs text-red-700">{editError}</p>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={isSavingEdit}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg"
                    >
                      {isSavingEdit ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              ) : (
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                    Overview
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {resource.description}
                  </p>
                </div>
              )}

              {/* Action bar */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {activePdfUrl ? (
                  <>
                    <a
                      href={
                        resource.demoPdfUrl
                          ? `${resource.demoPdfUrl}?download=1`
                          : activePdfUrl
                      }
                      download={resource.fileName}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      {resource.isDemo
                        ? 'Download Sample PDF'
                        : 'Download Original PDF'}
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowPdfFrame((prev) => !prev)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      <FileText className="w-4 h-4" />
                      {showPdfFrame ? 'Hide PDF Reader' : 'Preview PDF'}
                    </button>
                    <a
                      href={activePdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                      New Tab
                    </a>
                  </>
                ) : (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    PDF file URL is unavailable for this entry.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleToggleSave()}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors ${
                    saved
                      ? 'border-[#1E3A8A] bg-[#1E3A8A]/10 text-[#1E3A8A]'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {saved ? (
                    <BookmarkCheck className="w-4 h-4" />
                  ) : (
                    <Bookmark className="w-4 h-4" />
                  )}
                  {saved ? 'Saved in Library' : 'Save to Library'}
                </button>

                <button
                  type="button"
                  onClick={() => onAskAssistant(resource)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <Bot className="w-4 h-4" />
                  Ask AI Assistant
                </button>

                {isOwner && !isEditing && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditSuccess(null);
                        setConfirmingDelete(false);
                        setIsEditing(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                      Edit
                    </button>
                    {confirmingDelete ? (
                      <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                        <span className="text-xs font-medium text-red-900">
                          Delete permanently?
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDelete()}
                          disabled={isDeleting}
                          className="px-2 py-1 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded"
                        >
                          {isDeleting ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingDelete(false)}
                          disabled={isDeleting}
                          className="px-2 py-1 text-xs font-medium text-slate-700 hover:text-slate-900"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingDelete(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
                    )}
                  </>
                )}

                {!isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        void signInWithGoogle();
                        return;
                      }
                      setShowReportForm((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    {alreadyReported ? 'Reported' : 'Report'}
                  </button>
                )}
              </div>

              {editSuccess && (
                <p className="text-xs text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {editSuccess}
                </p>
              )}

              {editError && !isEditing && (
                <p className="text-xs text-red-700 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {editError}
                </p>
              )}

              {saveMessage && (
                <p className="text-xs text-amber-800 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {saveMessage}
                </p>
              )}

              {reportSuccess && (
                <p className="text-xs text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {reportSuccess}
                </p>
              )}

              {/* Private Report Form */}
              {showReportForm && user && (
                <form
                  onSubmit={(e) => void handleReportSubmit(e)}
                  className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-900">
                      Report Resource (Private to Moderators)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowReportForm(false)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                  <select
                    value={reportReason}
                    onChange={(e) =>
                      setReportReason(e.target.value as ReportReason)
                    }
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {REPORT_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <textarea
                    required
                    minLength={5}
                    maxLength={800}
                    rows={2}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Briefly describe what needs correction or review..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                  {reportError && (
                    <p className="text-xs text-red-700">{reportError}</p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isSubmittingReport}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg"
                    >
                      {isSubmittingReport ? 'Submitting...' : 'Submit Private Report'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Metadata panel */}
            <dl className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
              <div>
                <dt className="text-slate-500">Subject</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {resource.subject}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Category</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {resource.category}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Campus Structure</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {resource.college}
                </dd>
              </div>
              {resource.specialization && (
                <div>
                  <dt className="text-slate-500">Specialization</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {resource.specialization}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-slate-500">File & Size</dt>
                <dd className="font-mono-tabular text-slate-900 mt-0.5 break-all">
                  {resource.fileName} ({formatFileSize(resource.fileSizeBytes)})
                </dd>
              </div>
              {resource.pageCount !== undefined && (
                <div>
                  <dt className="text-slate-500">Pages & Text Index</dt>
                  <dd className="font-mono-tabular text-slate-900 mt-0.5">
                    {resource.pageCount} page{resource.pageCount === 1 ? '' : 's'} ·{' '}
                    {resource.chunkCount ?? 0} indexed chunks
                  </dd>
                </div>
              )}
              {resource.sha256Hash && (
                <div>
                  <dt className="text-slate-500">SHA-256 Digest</dt>
                  <dd className="font-mono-tabular text-[11px] text-slate-700 mt-0.5 truncate">
                    {resource.sha256Hash}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-slate-500">Contributor & Date</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {resource.uploaderLabel} ·{' '}
                  {formatShortDate(resource.createdAtIso)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Student Rating</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {ratingSummary
                    ? `${ratingSummary.average} / 5 (${ratingSummary.count} review${
                        ratingSummary.count === 1 ? '' : 's'
                      })`
                    : 'No ratings submitted yet'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Embedded PDF Reader */}
          {showPdfFrame && activePdfUrl && (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-100">
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600 flex items-center justify-between">
                <span>PDF Document Preview ({resource.fileName})</span>
                {resource.isDemo && (
                  <span className="text-amber-800 font-semibold">
                    DEMO SAMPLE
                  </span>
                )}
              </div>
              <iframe
                title={`PDF preview for ${resource.title}`}
                src={activePdfUrl}
                className="w-full h-[460px] bg-white"
              />
            </div>
          )}

          {/* Structured Preview Sections for Demo Resources */}
          {resource.previewSections && resource.previewSections.length > 0 && (
            <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/70 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Sample Document Preview
                </h3>
                <span className="text-xs text-slate-500">
                  Original StudyVault sample excerpt
                </span>
              </div>
              <div className="space-y-4">
                {resource.previewSections.map((section, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <h4 className="text-sm font-semibold text-slate-800">
                      {section.heading}
                    </h4>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {section.body}
                    </p>
                    {section.points && section.points.length > 0 && (
                      <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                        {section.points.map((pt, pIdx) => (
                          <li key={pIdx}>{pt}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Real Firestore Ratings & Study Feedback (1 rating per user, editable) */}
          <div className="border-t border-slate-200 pt-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Student Ratings & Correction Notes
            </h3>

            {user ? (
              <form
                onSubmit={(e) => void handleFeedbackSubmit(e)}
                className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="text-xs font-medium text-slate-700">
                    {existingMyFeedback
                      ? 'Update Your Rating (1 per student)'
                      : 'Your Rating'}
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRatingValue(star)}
                        aria-label={`Rate ${star} out of 5`}
                        className="p-1 rounded hover:bg-white transition-colors"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            star <= ratingValue
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  maxLength={600}
                  rows={2}
                  placeholder="Share how helpful this resource is or suggest a correction (optional)..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    {feedbackError && (
                      <span className="text-red-700">{feedbackError}</span>
                    )}
                    {feedbackSuccess && (
                      <span className="text-emerald-700">{feedbackSuccess}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {existingMyFeedback && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteMyFeedback()}
                        className="px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        Delete My Rating
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={isSubmittingFeedback}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
                    >
                      {isSubmittingFeedback
                        ? 'Saving...'
                        : existingMyFeedback
                          ? 'Update My Rating'
                          : 'Submit Rating'}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-600">
                <span>
                  Sign in with Google to rate, comment, or report issues on this
                  resource.
                </span>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="px-3 py-1.5 font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg shrink-0"
                >
                  Sign in
                </button>
              </div>
            )}

            {feedbackItems.length > 0 ? (
              <div className="space-y-2.5">
                {feedbackItems.map((item) => (
                  <div
                    key={item.id}
                    className="border border-slate-200 rounded-lg p-3 text-sm space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-medium text-slate-800">
                        {item.authorLabel}
                        {user?.uid === item.authorUid && ' (You)'}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular text-slate-700">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        {item.rating}/5 · {formatShortDate(item.updatedAtIso)}
                      </span>
                    </div>
                    {item.comment && (
                      <p className="text-slate-700 text-sm">{item.comment}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                No student ratings yet for this resource.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
