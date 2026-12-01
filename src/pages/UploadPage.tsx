import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CopyCheck,
  FileText,
  Info,
  LogIn,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  useVaultData,
  type UploadWorkflowResult,
  type UploadWorkflowStage,
} from '../contexts/VaultDataContext.tsx';
import {
  ACADEMIC_YEARS,
  BRANCH_CONFIGS,
  BRANCH_LIST,
  DEMO_COLLEGES,
  MAX_PDF_SIZE_BYTES,
  RESOURCE_CATEGORIES,
  SEMESTERS_BY_YEAR,
} from '../data/academicStructure.ts';
import type {
  AcademicResource,
  AcademicYear,
  AppRoute,
  BranchName,
  ResourceCategory,
  SemesterName,
} from '../types/academic.ts';
import { formatFileSize } from '../utils/formatters.ts';

interface UploadPageProps {
  onNavigate: (route: AppRoute) => void;
  onOpenResource: (resource: AcademicResource) => void;
  onOpenResourceById: (resourceId: string) => void;
}

const STAGE_LABELS: Record<UploadWorkflowStage, string> = {
  hashing: 'Computing SHA-256 fingerprint and checking for duplicates...',
  inspecting: 'Screening PDF for personal information and extracting page text...',
  uploading_storage: 'Uploading original PDF to Firebase Storage...',
  saving_firestore: 'Recording verified metadata and hash lock in Firestore...',
  indexing_chunks: 'Indexing page-numbered text chunks for AI Q&A...',
};

export function UploadPage({
  onNavigate,
  onOpenResource,
  onOpenResourceById,
}: UploadPageProps) {
  const { user, signInWithGoogle, isSigningIn } = useAuth();
  const { uploadPdfResource } = useVaultData();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [college, setCollege] = useState(DEMO_COLLEGES[0].name);
  const [branch, setBranch] = useState<BranchName>('CSE');
  const [specialization, setSpecialization] = useState(
    BRANCH_CONFIGS['CSE'].specializations[0]
  );
  const [academicYear, setAcademicYear] = useState<AcademicYear>('Year 2');
  const [semester, setSemester] = useState<SemesterName>('Semester 3');
  const [subjectChoice, setSubjectChoice] = useState(
    BRANCH_CONFIGS['CSE'].subjects[0]
  );
  const [customSubject, setCustomSubject] = useState('');
  const [category, setCategory] = useState<ResourceCategory>('Class Notes');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStage, setUploadStage] = useState<UploadWorkflowStage | null>(
    null
  );
  const [uploadPercent, setUploadPercent] = useState(0);
  const [workflowResult, setWorkflowResult] =
    useState<UploadWorkflowResult | null>(null);

  const branchConfig = BRANCH_CONFIGS[branch];
  const semesterOptions = useMemo(
    () => SEMESTERS_BY_YEAR[academicYear],
    [academicYear]
  );

  const handleBranchChange = (nextBranch: BranchName) => {
    setBranch(nextBranch);
    const cfg = BRANCH_CONFIGS[nextBranch];
    setSpecialization(cfg.specializations[0] || '');
    setSubjectChoice(cfg.subjects[0] || '__custom__');
    setCustomSubject('');
  };

  const handleYearChange = (nextYear: AcademicYear) => {
    setAcademicYear(nextYear);
    const validSemesters = SEMESTERS_BY_YEAR[nextYear];
    if (!validSemesters.includes(semester)) {
      setSemester(validSemesters[0]);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    setWorkflowResult(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const isPdfMime = file.type === 'application/pdf';
    const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !isPdfExt) {
      setSelectedFile(null);
      setFileError(
        `Invalid file type ("${file.name}"). Only genuine PDF (.pdf) files are accepted.`
      );
      return;
    }

    if (file.size <= 0) {
      setSelectedFile(null);
      setFileError('Selected PDF file is empty (0 bytes).');
      return;
    }

    if (file.size > MAX_PDF_SIZE_BYTES) {
      setSelectedFile(null);
      setFileError(
        `File exceeds the 15 MB limit (${formatFileSize(file.size)} selected).`
      );
      return;
    }

    setSelectedFile(file);
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setFileError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const resolveSubject = (): string => {
    if (subjectChoice === '__custom__') {
      return customSubject.trim();
    }
    return subjectChoice.trim();
  };

  const validateForm = (): string[] => {
    const errors: string[] = [];
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const resolvedSubj = resolveSubject();

    if (trimmedTitle.length < 3 || trimmedTitle.length > 140) {
      errors.push('Resource title must be between 3 and 140 characters.');
    }
    if (trimmedDesc.length < 10 || trimmedDesc.length > 1500) {
      errors.push('Description must be between 10 and 1500 characters.');
    }
    if (!college) {
      errors.push('Please select a college.');
    }
    if (!resolvedSubj || resolvedSubj.length < 2) {
      errors.push('Please select or enter a subject name.');
    }
    if (!selectedFile) {
      errors.push('Please select a PDF file (.pdf) to upload.');
    }
    if (fileError) {
      errors.push(fileError);
    }
    return errors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWorkflowResult(null);

    if (!user) {
      setFormErrors(['Please sign in with Google before uploading a PDF.']);
      return;
    }

    const errors = validateForm();
    if (errors.length > 0 || !selectedFile) {
      setFormErrors(errors);
      return;
    }

    setFormErrors([]);
    setIsSubmitting(true);
    setUploadStage('hashing');
    setUploadPercent(5);

    try {
      const result = await uploadPdfResource(
        {
          title: title.trim(),
          description: description.trim(),
          college,
          branch,
          specialization: specialization || undefined,
          academicYear,
          semester,
          subject: resolveSubject(),
          category,
          file: selectedFile,
        },
        (stage, percent) => {
          setUploadStage(stage);
          setUploadPercent(percent);
        }
      );

      setWorkflowResult(result);
      if (result.status === 'uploaded') {
        setTitle('');
        setDescription('');
        clearSelectedFile();
      }
    } catch (error) {
      setFormErrors([
        error instanceof Error
          ? error.message
          : 'Upload could not be completed.',
      ]);
    } finally {
      setIsSubmitting(false);
      setUploadStage(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-slate-200 pb-5 space-y-1.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          Upload Study Resource
        </h1>
        <p className="text-sm text-slate-600">
          Upload original PDF notes, solved questions, PYQs, study guides, or
          assignments (up to 15 MB). Files are checked for exact SHA-256
          duplicates and screened for personal information before publishing.
        </p>
      </div>

      {/* Sign-in guard */}
      {!user && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Google Sign-In Required to Upload
            </h2>
            <p className="text-sm text-slate-600">
              Sign in with your verified Google account to upload PDFs to
              Firebase Storage and publish them to StudyVault.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={isSigningIn}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors shrink-0"
          >
            <LogIn className="w-4 h-4" />
            {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      )}

      {/* Upload Pipeline Progress */}
      {isSubmitting && uploadStage && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700">
            <span>{STAGE_LABELS[uploadStage]}</span>
            <span className="font-mono-tabular">{uploadPercent}%</span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1E3A8A] transition-all duration-200"
              style={{ width: `${uploadPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Result Outcomes: Uploaded / Exact Duplicate / PII Blocked */}
      {workflowResult?.status === 'uploaded' && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-3 text-emerald-950">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">
                PDF uploaded and published to StudyVault
              </p>
              <p className="text-xs leading-relaxed">
                "{workflowResult.resource.title}" is now stored in Firebase
                Storage and Firestore ({workflowResult.inspection.pageCount}{' '}
                page{workflowResult.inspection.pageCount === 1 ? '' : 's'}).
              </p>
              {workflowResult.inspection.extractionStatus ===
              'no_text_ocr_needed' ? (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 mt-1">
                  Note: No selectable text could be extracted from this PDF (it
                  appears scanned or image-only and may require OCR). It was
                  stored as a PDF file, but not indexed for text-based AI Q&A.
                </p>
              ) : (
                <p className="text-xs text-emerald-800">
                  Extracted and indexed {workflowResult.inspection.chunks.length}{' '}
                  text chunk
                  {workflowResult.inspection.chunks.length === 1 ? '' : 's'} for
                  AI Study Assistant.
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pl-7">
            <button
              type="button"
              onClick={() => onOpenResource(workflowResult.resource)}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-900 hover:bg-slate-50"
            >
              Open Resource & Preview PDF
            </button>
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="px-3 py-1.5 text-xs font-medium text-[#1E3A8A] hover:underline"
            >
              View in Explore Resources
            </button>
          </div>
        </div>
      )}

      {workflowResult?.status === 'duplicate' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-3 text-amber-950">
          <div className="flex items-start gap-2.5">
            <CopyCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">
                Exact duplicate PDF detected (SHA-256 match)
              </p>
              <p className="text-xs leading-relaxed">
                This exact file has already been uploaded to StudyVault as{' '}
                <span className="font-semibold">
                  "{workflowResult.duplicateInfo.title}"
                </span>{' '}
                ({workflowResult.duplicateInfo.branch} ·{' '}
                {workflowResult.duplicateInfo.subject}). Duplicate upload was
                blocked.
              </p>
            </div>
          </div>
          {workflowResult.duplicateInfo.resourceId && (
            <div className="pl-7">
              <button
                type="button"
                onClick={() =>
                  onOpenResourceById(workflowResult.duplicateInfo.resourceId)
                }
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-amber-300 rounded-lg text-amber-950 hover:bg-amber-100"
              >
                Open Matching Resource
              </button>
            </div>
          )}
        </div>
      )}

      {workflowResult?.status === 'pii_blocked' && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-3 text-red-950"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div className="space-y-1.5 text-sm">
              <p className="font-semibold">
                Publication blocked: Likely personal information detected
              </p>
              <p className="text-xs leading-relaxed">
                Automated screening found personal details inside this PDF and
                stopped publication to protect privacy (sensitive values are
                intentionally not shown):
              </p>
              <ul className="list-disc pl-5 text-xs space-y-1">
                {workflowResult.findings.map((finding, idx) => (
                  <li key={idx}>
                    <span className="font-semibold">{finding.category}</span> —{' '}
                    {finding.count} match{finding.count === 1 ? '' : 'es'} on
                    page{finding.pageNumbers.length === 1 ? '' : 's'}{' '}
                    {finding.pageNumbers.join(', ')}
                  </li>
                ))}
              </ul>
              <p className="text-xs leading-relaxed pt-1">
                Please remove personal contact or ID numbers from the original
                document and upload a cleaned copy. Note: automated screening
                does not guarantee detection of every personal detail.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Validation & Runtime Errors */}
      {formErrors.length > 0 && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-1.5 text-sm text-red-900"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-700" />
            <span>Upload could not proceed:</span>
          </div>
          <ul className="list-disc pl-6 space-y-0.5 text-xs">
            {formErrors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Main Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="upload-title"
              className="block text-sm font-medium text-slate-800"
            >
              Resource Title <span className="text-red-600">*</span>
            </label>
            <input
              id="upload-title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Operating Systems Unit 3: Virtual Memory & Paging Notes"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="upload-desc"
              className="block text-sm font-medium text-slate-800"
            >
              Description <span className="text-red-600">*</span>
            </label>
            <textarea
              id="upload-desc"
              required
              rows={3}
              maxLength={1500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize key topics, solved problems, or exam units covered in this PDF..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
            />
          </div>
        </div>

        {/* Academic Classification Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="upload-college"
              className="block text-sm font-medium text-slate-800"
            >
              College <span className="text-red-600">*</span>
            </label>
            <select
              id="upload-college"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {DEMO_COLLEGES.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="upload-branch"
              className="block text-sm font-medium text-slate-800"
            >
              Branch <span className="text-red-600">*</span>
            </label>
            <select
              id="upload-branch"
              value={branch}
              onChange={(e) => handleBranchChange(e.target.value as BranchName)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {BRANCH_LIST.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="upload-spec"
              className="block text-sm font-medium text-slate-800"
            >
              Specialization
            </label>
            <select
              id="upload-spec"
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="">None / General</option>
              {branchConfig.specializations.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="upload-year"
              className="block text-sm font-medium text-slate-800"
            >
              Academic Year <span className="text-red-600">*</span>
            </label>
            <select
              id="upload-year"
              value={academicYear}
              onChange={(e) =>
                handleYearChange(e.target.value as AcademicYear)
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="upload-sem"
              className="block text-sm font-medium text-slate-800"
            >
              Semester <span className="text-red-600">*</span>
            </label>
            <select
              id="upload-sem"
              value={semester}
              onChange={(e) => setSemester(e.target.value as SemesterName)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {semesterOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="upload-subject"
              className="block text-sm font-medium text-slate-800"
            >
              Subject <span className="text-red-600">*</span>
            </label>
            <select
              id="upload-subject"
              value={subjectChoice}
              onChange={(e) => setSubjectChoice(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {branchConfig.subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value="__custom__">Other subject (enter below)</option>
            </select>
            {subjectChoice === '__custom__' && (
              <input
                type="text"
                maxLength={120}
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder="Enter subject name..."
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg mt-2"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="upload-category"
              className="block text-sm font-medium text-slate-800"
            >
              Resource Category <span className="text-red-600">*</span>
            </label>
            <select
              id="upload-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as ResourceCategory)
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              {RESOURCE_CATEGORIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* PDF File Selection */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <label
            htmlFor="upload-pdf"
            className="block text-sm font-medium text-slate-800"
          >
            Original PDF Document <span className="text-red-600">*</span>
          </label>

          <div className="border border-dashed border-slate-300 rounded-xl p-5 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-800">
                Select a PDF file (max 15 MB)
              </p>
              <p className="text-xs text-slate-500">
                Your original PDF is preserved without image conversion or
                compression.
              </p>
            </div>

            <div className="shrink-0">
              <input
                ref={fileInputRef}
                id="upload-pdf"
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileSelect}
                className="sr-only"
              />
              <label
                htmlFor="upload-pdf"
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
              >
                <Upload className="w-4 h-4" />
                Choose PDF
              </label>
            </div>
          </div>

          {fileError && (
            <p className="text-xs text-red-700 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {fileError}
            </p>
          )}

          {selectedFile && (
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {selectedFile.name}
                  </div>
                  <div className="text-xs font-mono-tabular text-slate-500">
                    {formatFileSize(selectedFile.size)} · application/pdf
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={clearSelectedFile}
                aria-label="Remove selected file"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Submit Actions */}
        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {user
                ? `Uploading as ${user.email}`
                : 'Sign in required before uploading'}
            </span>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !user}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors"
          >
            {isSubmitting ? 'Processing & Uploading...' : 'Upload & Publish PDF'}
          </button>
        </div>
      </form>
    </div>
  );
}
