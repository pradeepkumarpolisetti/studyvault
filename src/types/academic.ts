export type BranchName =
  | 'CSE'
  | 'CSE (AI & ML)'
  | 'CSE (AI & DS)'
  | 'Information Technology'
  | 'ECE'
  | 'EEE'
  | 'Mechanical Engineering'
  | 'Civil Engineering';

export type AcademicYear = 'Year 1' | 'Year 2' | 'Year 3' | 'Year 4';

export type SemesterName =
  | 'Semester 1'
  | 'Semester 2'
  | 'Semester 3'
  | 'Semester 4'
  | 'Semester 5'
  | 'Semester 6'
  | 'Semester 7'
  | 'Semester 8';

export type ResourceCategory =
  | 'Class Notes'
  | 'Solved Questions & Solutions'
  | 'Previous-Year Question Papers (PYQs)'
  | 'Study Guides'
  | 'Assignments';

export type ResourceSource = 'demo' | 'firestore';

export type ResourceStatus = 'approved' | 'pending_review' | 'rejected';

export type ExtractionStatus = 'extracted' | 'no_text_ocr_needed';

export type ReportReason =
  | 'inappropriate'
  | 'incorrect_content'
  | 'wrong_category'
  | 'personal_info'
  | 'copyright_issue'
  | 'other';

export interface PreviewSection {
  heading: string;
  body: string;
  points?: string[];
}

export interface AcademicResource {
  id: string;
  title: string;
  description: string;
  college: string;
  branch: BranchName;
  specialization?: string;
  academicYear: AcademicYear;
  semester: SemesterName;
  subject: string;
  category: ResourceCategory;
  fileName: string;
  fileSizeBytes: number;
  fileMimeType: 'application/pdf';
  sha256Hash?: string;
  storagePath?: string;
  downloadUrl?: string;
  uploaderUid?: string;
  uploaderLabel: string;
  isDemo: boolean;
  source: ResourceSource;
  status: ResourceStatus;
  piiScanStatus?: 'passed';
  extractionStatus?: ExtractionStatus;
  pageCount?: number;
  chunkCount?: number;
  createdAtIso: string;
  keywords?: string[];
  previewSections?: PreviewSection[];
  demoPdfUrl?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  college?: string;
  branch?: BranchName | '';
  academicYear?: AcademicYear | '';
  semester?: SemesterName | '';
  role: 'student';
  createdAtIso: string;
  updatedAtIso: string;
}

export interface SavedResourceItem {
  userId: string;
  resourceId: string;
  resourceSource: ResourceSource;
  title: string;
  subject: string;
  branch: string;
  category: string;
  savedAtIso: string;
}

export interface ResourceFeedback {
  id: string;
  resourceId: string;
  resourceSource: ResourceSource;
  authorUid: string;
  authorLabel: string;
  rating: number;
  comment: string;
  status: 'visible' | 'hidden';
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ResourceReport {
  id: string;
  resourceId: string;
  resourceSource: ResourceSource;
  resourceTitle: string;
  reporterUid: string;
  reason: ReportReason;
  details: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAtIso: string;
}

export interface DocumentChunk {
  id: string;
  resourceId: string;
  resourceTitle: string;
  subject: string;
  branch: BranchName;
  uploaderUid?: string;
  pageNumber: number;
  chunkIndex: number;
  text: string;
  keywords: string[];
  status: 'approved';
  createdAtIso: string;
  source?: ResourceSource;
}

export interface PiiFindingSummary {
  category: 'Email Address' | 'Phone Number' | 'Identity / Roll / ID Number';
  count: number;
  pageNumbers: number[];
}

export interface PdfInspectionResult {
  sha256Hash: string;
  fileSizeBytes: number;
  pageCount: number;
  extractionStatus: ExtractionStatus;
  piiBlocked: boolean;
  piiFindings: PiiFindingSummary[];
  chunks: {
    pageNumber: number;
    chunkIndex: number;
    text: string;
    keywords: string[];
  }[];
}

export interface RatingSummary {
  average: number;
  count: number;
}

export interface AssistantCitation {
  resourceId: string;
  resourceTitle: string;
  pageNumber: number;
  excerptQuote: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant' | 'system_notice';
  content: string;
  resourceId?: string;
  resourceTitle?: string;
  sufficientInfo?: boolean;
  directStatements?: string[];
  inferredExplanation?: string;
  citations?: AssistantCitation[];
  retrievedExcerptCount?: number;
  timestampIso: string;
  isError?: boolean;
}

export type AppRoute = 'home' | 'explore' | 'upload' | 'assistant' | 'library';
