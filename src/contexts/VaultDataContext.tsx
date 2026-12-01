import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
} from 'firebase/storage';
import { DEMO_RESOURCES } from '../data/demoResources.ts';
import { MAX_PDF_SIZE_BYTES } from '../data/academicStructure.ts';
import {
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from '../lib/firebase.ts';
import type {
  AcademicResource,
  AcademicYear,
  BranchName,
  DocumentChunk,
  PdfInspectionResult,
  PiiFindingSummary,
  RatingSummary,
  ReportReason,
  ResourceCategory,
  ResourceFeedback,
  ResourceReport,
  SavedResourceItem,
  SemesterName,
} from '../types/academic.ts';
import { useAuth } from './AuthContext.tsx';

export interface UploadResourcePayload {
  title: string;
  description: string;
  college: string;
  branch: BranchName;
  specialization?: string;
  academicYear: AcademicYear;
  semester: SemesterName;
  subject: string;
  category: ResourceCategory;
  file: File;
}

export type UploadWorkflowStage =
  | 'hashing'
  | 'inspecting'
  | 'uploading_storage'
  | 'saving_firestore'
  | 'indexing_chunks';

export type UploadWorkflowResult =
  | {
      status: 'uploaded';
      resource: AcademicResource;
      inspection: PdfInspectionResult;
    }
  | {
      status: 'duplicate';
      duplicateInfo: {
        resourceId: string;
        title: string;
        subject: string;
        branch: string;
      };
    }
  | {
      status: 'pii_blocked';
      findings: PiiFindingSummary[];
    };

interface VaultDataContextValue {
  demoResources: AcademicResource[];
  userResources: AcademicResource[];
  allResources: AcademicResource[];
  savedResources: SavedResourceItem[];
  feedbackList: ResourceFeedback[];
  myReports: ResourceReport[];
  documentChunks: DocumentChunk[];
  isLoadingResources: boolean;
  dataError: string | null;
  getRatingSummary: (resourceId: string) => RatingSummary | null;
  getResourceFeedback: (resourceId: string) => ResourceFeedback[];
  getMyFeedbackForResource: (resourceId: string) => ResourceFeedback | null;
  hasUserReportedResource: (resourceId: string) => boolean;
  isResourceSaved: (resourceId: string) => boolean;
  toggleSaveResource: (resource: AcademicResource) => Promise<void>;
  removeSavedById: (resourceId: string) => Promise<void>;
  uploadPdfResource: (
    payload: UploadResourcePayload,
    onProgress: (stage: UploadWorkflowStage, percent: number) => void
  ) => Promise<UploadWorkflowResult>;
  updateUserResource: (
    resourceId: string,
    updates: {
      title: string;
      description: string;
      specialization?: string;
      subject: string;
      category: ResourceCategory;
    }
  ) => Promise<void>;
  deleteUserResource: (resource: AcademicResource) => Promise<void>;
  submitOrUpdateFeedback: (
    resource: AcademicResource,
    rating: number,
    comment: string
  ) => Promise<'created' | 'updated'>;
  deleteFeedback: (feedbackId: string) => Promise<void>;
  submitReport: (
    resource: AcademicResource,
    reason: ReportReason,
    details: string
  ) => Promise<void>;
}

const VaultDataContext = createContext<VaultDataContextValue | undefined>(
  undefined
);

function timestampToIso(value: unknown): string {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

async function computeFileSha256Hex(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function VaultDataProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, authReady } = useAuth();
  const [userResources, setUserResources] = useState<AcademicResource[]>([]);
  const [savedResources, setSavedResources] = useState<SavedResourceItem[]>([]);
  const [feedbackList, setFeedbackList] = useState<ResourceFeedback[]>([]);
  const [myReports, setMyReports] = useState<ResourceReport[]>([]);
  const [documentChunks, setDocumentChunks] = useState<DocumentChunk[]>([]);
  const [isLoadingResources, setIsLoadingResources] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  // Subscribe to approved public resources in Firestore
  useEffect(() => {
    const q = query(
      collection(db, 'resources'),
      where('status', '==', 'approved')
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: AcademicResource[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            title: String(d.title || ''),
            description: String(d.description || ''),
            college: String(d.college || ''),
            branch: d.branch as BranchName,
            specialization: d.specialization
              ? String(d.specialization)
              : undefined,
            academicYear: d.academicYear as AcademicYear,
            semester: d.semester as SemesterName,
            subject: String(d.subject || ''),
            category: d.category as ResourceCategory,
            fileName: String(d.fileName || 'resource.pdf'),
            fileSizeBytes: Number(d.fileSizeBytes || 0),
            fileMimeType: 'application/pdf',
            sha256Hash: d.sha256Hash ? String(d.sha256Hash) : undefined,
            storagePath: d.storagePath ? String(d.storagePath) : undefined,
            downloadUrl: d.downloadUrl ? String(d.downloadUrl) : undefined,
            uploaderUid: String(d.uploaderUid || ''),
            uploaderLabel: String(d.uploaderLabel || 'Student'),
            isDemo: false,
            source: 'firestore',
            status: 'approved',
            piiScanStatus: 'passed',
            extractionStatus:
              d.extractionStatus === 'no_text_ocr_needed'
                ? 'no_text_ocr_needed'
                : 'extracted',
            pageCount: Number(d.pageCount || 1),
            chunkCount: Number(d.chunkCount || 0),
            createdAtIso: timestampToIso(d.createdAt),
          };
        });
        setUserResources(items);
        setIsLoadingResources(false);
        setDataError(null);
      },
      (error) => {
        setIsLoadingResources(false);
        setDataError('Could not load approved resources from Firestore.');
        console.error('Firestore resources listener error:', error);
      }
    );
    return () => unsubscribe();
  }, []);

  // Subscribe to visible feedback ratings
  useEffect(() => {
    const q = query(
      collection(db, 'feedback'),
      where('status', '==', 'visible')
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: ResourceFeedback[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            resourceId: String(d.resourceId || ''),
            resourceSource:
              d.resourceSource === 'firestore' ? 'firestore' : 'demo',
            authorUid: String(d.authorUid || ''),
            authorLabel: String(d.authorLabel || 'Student'),
            rating: Number(d.rating || 5),
            comment: String(d.comment || ''),
            status: 'visible',
            createdAtIso: timestampToIso(d.createdAt),
            updatedAtIso: timestampToIso(d.updatedAt),
          };
        });
        setFeedbackList(items);
      },
      (error) => {
        console.error('Firestore feedback listener error:', error);
      }
    );
    return () => unsubscribe();
  }, []);

  // Subscribe to approved extracted document text chunks for AI Q&A
  useEffect(() => {
    const q = query(
      collection(db, 'documentChunks'),
      where('status', '==', 'approved')
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: DocumentChunk[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            resourceId: String(d.resourceId || ''),
            resourceTitle: String(d.resourceTitle || ''),
            subject: String(d.subject || ''),
            branch: d.branch as BranchName,
            uploaderUid: String(d.uploaderUid || ''),
            pageNumber: Number(d.pageNumber || 1),
            chunkIndex: Number(d.chunkIndex || 0),
            text: String(d.text || ''),
            keywords: Array.isArray(d.keywords)
              ? d.keywords.filter((k): k is string => typeof k === 'string')
              : [],
            status: 'approved',
            createdAtIso: timestampToIso(d.createdAt),
            source: 'firestore',
          };
        });
        setDocumentChunks(items);
      },
      (error) => {
        console.error('Firestore documentChunks listener error:', error);
      }
    );
    return () => unsubscribe();
  }, []);

  // Subscribe to signed-in user's saved library and private reports
  useEffect(() => {
    if (!authReady || !user) {
      setSavedResources([]);
      setMyReports([]);
      return;
    }

    const savedPath = `users/${user.uid}/savedResources`;
    const unsubSaved = onSnapshot(
      collection(db, 'users', user.uid, 'savedResources'),
      (snapshot) => {
        const items: SavedResourceItem[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            userId: String(d.userId || user.uid),
            resourceId: String(d.resourceId || docSnap.id),
            resourceSource:
              d.resourceSource === 'firestore' ? 'firestore' : 'demo',
            title: String(d.title || ''),
            subject: String(d.subject || ''),
            branch: String(d.branch || ''),
            category: String(d.category || ''),
            savedAtIso: timestampToIso(d.savedAt),
          };
        });
        setSavedResources(items);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, savedPath);
        } catch (err) {
          console.error(err);
        }
      }
    );

    const reportsQuery = query(
      collection(db, 'reports'),
      where('reporterUid', '==', user.uid)
    );
    const unsubReports = onSnapshot(
      reportsQuery,
      (snapshot) => {
        const items: ResourceReport[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            resourceId: String(d.resourceId || ''),
            resourceSource:
              d.resourceSource === 'firestore' ? 'firestore' : 'demo',
            resourceTitle: String(d.resourceTitle || ''),
            reporterUid: String(d.reporterUid || ''),
            reason: d.reason as ReportReason,
            details: String(d.details || ''),
            status: (d.status as 'open' | 'reviewed' | 'resolved') || 'open',
            createdAtIso: timestampToIso(d.createdAt),
          };
        });
        setMyReports(items);
      },
      (error) => {
        console.error('Firestore reports listener error:', error);
      }
    );

    return () => {
      unsubSaved();
      unsubReports();
    };
  }, [authReady, user]);

  // Keep demo data separate from real Firestore data; combine cleanly for browsing
  const allResources = useMemo(() => {
    return [...userResources, ...DEMO_RESOURCES];
  }, [userResources]);

  const getRatingSummary = useCallback(
    (resourceId: string): RatingSummary | null => {
      const matching = feedbackList.filter((f) => f.resourceId === resourceId);
      if (matching.length === 0) {
        return null;
      }
      const sum = matching.reduce((acc, item) => acc + item.rating, 0);
      return {
        average: Number((sum / matching.length).toFixed(1)),
        count: matching.length,
      };
    },
    [feedbackList]
  );

  const getResourceFeedback = useCallback(
    (resourceId: string): ResourceFeedback[] => {
      return feedbackList
        .filter((f) => f.resourceId === resourceId)
        .sort(
          (a, b) =>
            new Date(b.createdAtIso).getTime() -
            new Date(a.createdAtIso).getTime()
        );
    },
    [feedbackList]
  );

  const getMyFeedbackForResource = useCallback(
    (resourceId: string): ResourceFeedback | null => {
      if (!user) return null;
      return (
        feedbackList.find(
          (f) => f.resourceId === resourceId && f.authorUid === user.uid
        ) || null
      );
    },
    [feedbackList, user]
  );

  const hasUserReportedResource = useCallback(
    (resourceId: string): boolean => {
      return myReports.some((r) => r.resourceId === resourceId);
    },
    [myReports]
  );

  const isResourceSaved = useCallback(
    (resourceId: string): boolean => {
      return savedResources.some((item) => item.resourceId === resourceId);
    },
    [savedResources]
  );

  const toggleSaveResource = useCallback(
    async (resource: AcademicResource) => {
      if (!user) {
        throw new Error(
          'Please sign in with Google to save resources to My Library.'
        );
      }
      if (!user.emailVerified) {
        throw new Error('A verified email account is required to save resources.');
      }

      const safeId = resource.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const docPath = `users/${user.uid}/savedResources/${safeId}`;
      const ref = doc(db, 'users', user.uid, 'savedResources', safeId);

      const exists = savedResources.some((item) => item.resourceId === safeId);
      try {
        if (exists) {
          await deleteDoc(ref);
        } else {
          await setDoc(ref, {
            userId: user.uid,
            resourceId: safeId,
            resourceSource: resource.source,
            title: resource.title.slice(0, 140),
            subject: resource.subject.slice(0, 120),
            branch: resource.branch.slice(0, 80),
            category: resource.category.slice(0, 60),
            savedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(
          error,
          exists ? OperationType.DELETE : OperationType.CREATE,
          docPath
        );
      }
    },
    [user, savedResources]
  );

  const removeSavedById = useCallback(
    async (resourceId: string) => {
      if (!user) {
        throw new Error('Please sign in with Google to update My Library.');
      }
      const safeId = resourceId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const docPath = `users/${user.uid}/savedResources/${safeId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'savedResources', safeId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    },
    [user]
  );

  const uploadPdfResource = useCallback(
    async (
      payload: UploadResourcePayload,
      onProgress: (stage: UploadWorkflowStage, percent: number) => void
    ): Promise<UploadWorkflowResult> => {
      if (!user || !user.emailVerified) {
        throw new Error(
          'Please sign in with a verified Google account before uploading.'
        );
      }

      const title = payload.title.trim().slice(0, 140);
      const description = payload.description.trim().slice(0, 1500);
      const college = payload.college.trim().slice(0, 160);
      const subject = payload.subject.trim().slice(0, 120);
      const specialization = payload.specialization?.trim().slice(0, 120);
      const file = payload.file;

      if (title.length < 3) throw new Error('Title must be at least 3 characters.');
      if (description.length < 10)
        throw new Error('Description must be at least 10 characters.');
      if (!subject || subject.length < 2)
        throw new Error('Please enter a valid subject.');
      if (
        file.type !== 'application/pdf' &&
        !file.name.toLowerCase().endsWith('.pdf')
      ) {
        throw new Error('Only PDF (.pdf) files are accepted.');
      }
      if (file.size <= 0 || file.size > MAX_PDF_SIZE_BYTES) {
        throw new Error('PDF file size must be between 1 byte and 15 MB.');
      }

      // Stage 1: Compute SHA-256 hash & pre-check duplicate
      onProgress('hashing', 10);
      const clientSha256 = await computeFileSha256Hex(file);
      const preCheckSnap = await getDoc(doc(db, 'resourceHashes', clientSha256));
      if (preCheckSnap.exists()) {
        const dup = preCheckSnap.data();
        return {
          status: 'duplicate',
          duplicateInfo: {
            resourceId: String(dup.resourceId || ''),
            title: String(dup.title || 'Existing resource'),
            subject: String(dup.subject || ''),
            branch: String(dup.branch || ''),
          },
        };
      }

      // Stage 2: Server-side PDF inspection, authoritative SHA-256, PII scan & page-numbered text extraction
      onProgress('inspecting', 25);
      const idToken = await user.getIdToken();
      const inspectResponse = await fetch('/api/pdfs/inspect', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/pdf',
        },
        body: file,
      });

      const rawInspectText = await inspectResponse.text();
      let inspectJson: {
        ok?: boolean;
        error?: string;
        result?: PdfInspectionResult;
      } = {};
      try {
        inspectJson = JSON.parse(rawInspectText) as typeof inspectJson;
      } catch {
        throw new Error(
          inspectResponse.status === 413
            ? 'PDF file exceeds the maximum allowed upload payload (15 MB).'
            : `PDF inspection endpoint returned an unexpected response (${inspectResponse.status}).`
        );
      }

      if (!inspectResponse.ok || !inspectJson.ok || !inspectJson.result) {
        throw new Error(
          inspectJson.error || 'Server PDF inspection failed. Upload aborted.'
        );
      }

      const inspection = inspectJson.result;

      // Block publication if PII detected
      if (inspection.piiBlocked) {
        return {
          status: 'pii_blocked',
          findings: inspection.piiFindings,
        };
      }

      // Re-check authoritative server SHA-256 hash before Storage upload
      const serverHashSnap = await getDoc(
        doc(db, 'resourceHashes', inspection.sha256Hash)
      );
      if (serverHashSnap.exists()) {
        const dup = serverHashSnap.data();
        return {
          status: 'duplicate',
          duplicateInfo: {
            resourceId: String(dup.resourceId || ''),
            title: String(dup.title || 'Existing resource'),
            subject: String(dup.subject || ''),
            branch: String(dup.branch || ''),
          },
        };
      }

      // Stage 3: Upload original unmodified PDF to Firebase Storage
      onProgress('uploading_storage', 35);
      const resourceId = makeDocId('res');
      const safeFileName = file.name
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 120);
      const fullStoragePath = `resources/${user.uid}/${resourceId}/${safeFileName}`;
      const fileRef = storageRef(storage, fullStoragePath);

      let downloadUrl = '';
      try {
        await new Promise<void>((resolve, reject) => {
          const task = uploadBytesResumable(fileRef, file, {
            contentType: 'application/pdf',
          });

          task.on(
            'state_changed',
            (snapshot) => {
              if (snapshot.totalBytes > 0) {
                const storagePct = Math.round(
                  (snapshot.bytesTransferred / snapshot.totalBytes) * 50
                );
                onProgress('uploading_storage', 35 + storagePct);
              }
            },
            (err) => {
              reject(err);
            },
            () => {
              resolve();
            }
          );
        });
        downloadUrl = await getDownloadURL(fileRef);
      } catch (storageError) {
        const msg =
          storageError instanceof Error
            ? storageError.message
            : 'Firebase Storage upload failed.';
        if (
          msg.includes('storage/unauthorized') ||
          msg.includes('storage/unknown') ||
          msg.includes('retry-limit-exceeded')
        ) {
          throw new Error(
            'Firebase Storage rejected or could not complete the upload. Ensure Firebase Storage is enabled in your Firebase Console and storage.rules are deployed.'
          );
        }
        throw new Error(`Firebase Storage upload failed: ${msg}`);
      }

      // Stage 4: Atomic Firestore transaction committing resource + SHA-256 hash lock
      onProgress('saving_firestore', 88);
      const uploaderLabel = (
        profile?.displayName ||
        user.displayName ||
        'Student Contributor'
      ).slice(0, 100);

      const resourceRef = doc(db, 'resources', resourceId);
      const hashRef = doc(db, 'resourceHashes', inspection.sha256Hash);

      const resourceDocPayload: Record<string, unknown> = {
        title,
        description,
        college,
        branch: payload.branch,
        academicYear: payload.academicYear,
        semester: payload.semester,
        subject,
        category: payload.category,
        fileName: file.name.slice(0, 200),
        fileSizeBytes: inspection.fileSizeBytes,
        fileMimeType: 'application/pdf',
        sha256Hash: inspection.sha256Hash,
        storagePath: fullStoragePath,
        downloadUrl,
        uploaderUid: user.uid,
        uploaderLabel,
        status: 'approved',
        isDemo: false,
        piiScanStatus: 'passed',
        extractionStatus: inspection.extractionStatus,
        pageCount: inspection.pageCount,
        chunkCount: inspection.chunks.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (specialization) {
        resourceDocPayload.specialization = specialization;
      }

      try {
        await runTransaction(db, async (tx) => {
          const existingHash = await tx.get(hashRef);
          if (existingHash.exists()) {
            const dup = existingHash.data();
            throw new Error(
              `CONCURRENT_DUPLICATE_JSON:${JSON.stringify({
                resourceId: String(dup.resourceId || ''),
                title: String(dup.title || 'Existing resource'),
                subject: String(dup.subject || ''),
                branch: String(dup.branch || ''),
              })}`
            );
          }

          tx.set(resourceRef, resourceDocPayload);
          tx.set(hashRef, {
            sha256Hash: inspection.sha256Hash,
            resourceId,
            title,
            subject,
            branch: payload.branch,
            uploaderUid: user.uid,
            createdAt: serverTimestamp(),
          });
        });
      } catch (txError) {
        // Clean up uploaded Storage object if Firestore transaction failed or detected concurrent duplicate
        try {
          await deleteObject(fileRef);
        } catch {
          // Best-effort cleanup
        }

        if (
          txError instanceof Error &&
          txError.message.startsWith('CONCURRENT_DUPLICATE_JSON:')
        ) {
          let dupInfo = {
            resourceId: '',
            title: 'Existing resource',
            subject: '',
            branch: '',
          };
          try {
            dupInfo = JSON.parse(
              txError.message.slice('CONCURRENT_DUPLICATE_JSON:'.length)
            ) as typeof dupInfo;
          } catch {
            // Fall back to default message if JSON parse fails
          }
          return {
            status: 'duplicate',
            duplicateInfo: dupInfo,
          };
        }

        handleFirestoreError(
          txError,
          OperationType.WRITE,
          `resources/${resourceId}`
        );
      }

      // Stage 5: Save extracted page-numbered text chunks in Firestore batches
      if (inspection.chunks.length > 0) {
        onProgress('indexing_chunks', 94);
        const batchSize = 350;
        for (let i = 0; i < inspection.chunks.length; i += batchSize) {
          const slice = inspection.chunks.slice(i, i + batchSize);
          const batch = writeBatch(db);
          for (const ch of slice) {
            const chunkId = `${resourceId}_c_${ch.chunkIndex}`;
            batch.set(doc(db, 'documentChunks', chunkId), {
              resourceId,
              resourceTitle: title,
              subject,
              branch: payload.branch,
              uploaderUid: user.uid,
              pageNumber: ch.pageNumber,
              chunkIndex: ch.chunkIndex,
              text: ch.text,
              keywords: ch.keywords,
              status: 'approved',
              createdAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      }

      onProgress('indexing_chunks', 100);

      const createdResource: AcademicResource = {
        id: resourceId,
        title,
        description,
        college,
        branch: payload.branch,
        specialization,
        academicYear: payload.academicYear,
        semester: payload.semester,
        subject,
        category: payload.category,
        fileName: file.name.slice(0, 200),
        fileSizeBytes: inspection.fileSizeBytes,
        fileMimeType: 'application/pdf',
        sha256Hash: inspection.sha256Hash,
        storagePath: fullStoragePath,
        downloadUrl,
        uploaderUid: user.uid,
        uploaderLabel,
        isDemo: false,
        source: 'firestore',
        status: 'approved',
        piiScanStatus: 'passed',
        extractionStatus: inspection.extractionStatus,
        pageCount: inspection.pageCount,
        chunkCount: inspection.chunks.length,
        createdAtIso: new Date().toISOString(),
      };

      return {
        status: 'uploaded',
        resource: createdResource,
        inspection,
      };
    },
    [user, profile]
  );

  const updateUserResource = useCallback(
    async (
      resourceId: string,
      updates: {
        title: string;
        description: string;
        specialization?: string;
        subject: string;
        category: ResourceCategory;
      }
    ) => {
      if (!user || !user.emailVerified) {
        throw new Error('Sign in required to edit your resource.');
      }

      const title = updates.title.trim().slice(0, 140);
      const description = updates.description.trim().slice(0, 1500);
      const subject = updates.subject.trim().slice(0, 120);
      if (title.length < 3) throw new Error('Title must be at least 3 characters.');
      if (description.length < 10)
        throw new Error('Description must be at least 10 characters.');
      if (subject.length < 2) throw new Error('Subject is required.');

      const payload: Record<string, unknown> = {
        title,
        description,
        subject,
        category: updates.category,
        updatedAt: serverTimestamp(),
      };
      if (updates.specialization !== undefined) {
        payload.specialization = updates.specialization.trim().slice(0, 120);
      }

      const docPath = `resources/${resourceId}`;
      try {
        await updateDoc(doc(db, 'resources', resourceId), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, docPath);
      }
    },
    [user]
  );

  const deleteUserResource = useCallback(
    async (resource: AcademicResource) => {
      if (!user || !user.emailVerified) {
        throw new Error('Sign in required.');
      }
      if (resource.uploaderUid !== user.uid) {
        throw new Error('Only the resource uploader can delete this resource.');
      }

      const docPath = `resources/${resource.id}`;
      try {
        // Delete extracted document chunks owned by this user in safe batches
        const matchingChunks = documentChunks.filter(
          (c) => c.resourceId === resource.id
        );
        for (let i = 0; i < matchingChunks.length; i += 450) {
          const slice = matchingChunks.slice(i, i + 450);
          const batch = writeBatch(db);
          for (const ch of slice) {
            batch.delete(doc(db, 'documentChunks', ch.id));
          }
          await batch.commit();
        }

        // Delete SHA-256 hash lock if present
        if (resource.sha256Hash) {
          await deleteDoc(doc(db, 'resourceHashes', resource.sha256Hash));
        }

        // Delete Firestore resource doc
        await deleteDoc(doc(db, 'resources', resource.id));

        // Delete PDF from Firebase Storage
        if (resource.storagePath) {
          try {
            await deleteObject(storageRef(storage, resource.storagePath));
          } catch (storageErr) {
            console.warn('Storage file delete skipped or already removed:', storageErr);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    },
    [user, documentChunks]
  );

  const submitOrUpdateFeedback = useCallback(
    async (
      resource: AcademicResource,
      rating: number,
      comment: string
    ): Promise<'created' | 'updated'> => {
      if (!user || !user.emailVerified) {
        throw new Error('Please sign in with Google to rate or review a resource.');
      }
      const intRating = Math.min(5, Math.max(1, Math.round(rating)));
      const cleanComment = comment.trim().slice(0, 600);
      const safeResId = resource.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const deterministicId = `${safeResId}__${user.uid}`;
      const docPath = `feedback/${deterministicId}`;
      const fbRef = doc(db, 'feedback', deterministicId);

      const existing = feedbackList.find((f) => f.id === deterministicId);
      try {
        if (existing) {
          await updateDoc(fbRef, {
            rating: intRating,
            comment: cleanComment,
            updatedAt: serverTimestamp(),
          });
          return 'updated';
        }
        await setDoc(fbRef, {
          resourceId: safeResId,
          resourceSource: resource.source,
          authorUid: user.uid,
          authorLabel: (
            profile?.displayName ||
            user.displayName ||
            'Student'
          ).slice(0, 100),
          rating: intRating,
          comment: cleanComment,
          status: 'visible',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return 'created';
      } catch (error) {
        handleFirestoreError(
          error,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          docPath
        );
      }
    },
    [user, profile, feedbackList]
  );

  const deleteFeedback = useCallback(
    async (feedbackId: string) => {
      if (!user || !user.emailVerified) {
        throw new Error('Sign in required.');
      }
      const docPath = `feedback/${feedbackId}`;
      try {
        await deleteDoc(doc(db, 'feedback', feedbackId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    },
    [user]
  );

  const submitReport = useCallback(
    async (
      resource: AcademicResource,
      reason: ReportReason,
      details: string
    ) => {
      if (!user || !user.emailVerified) {
        throw new Error('Please sign in with Google to submit a report.');
      }
      const cleanDetails = details.trim().slice(0, 800);
      if (cleanDetails.length < 5) {
        throw new Error('Please provide at least 5 characters explaining the issue.');
      }
      const reportId = makeDocId('rep');
      const docPath = `reports/${reportId}`;
      try {
        await setDoc(doc(db, 'reports', reportId), {
          resourceId: resource.id.slice(0, 128),
          resourceSource: resource.source,
          resourceTitle: resource.title.slice(0, 140),
          reporterUid: user.uid,
          reason,
          details: cleanDetails,
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, docPath);
      }
    },
    [user]
  );

  return (
    <VaultDataContext.Provider
      value={{
        demoResources: DEMO_RESOURCES,
        userResources,
        allResources,
        savedResources,
        feedbackList,
        myReports,
        documentChunks,
        isLoadingResources,
        dataError,
        getRatingSummary,
        getResourceFeedback,
        getMyFeedbackForResource,
        hasUserReportedResource,
        isResourceSaved,
        toggleSaveResource,
        removeSavedById,
        uploadPdfResource,
        updateUserResource,
        deleteUserResource,
        submitOrUpdateFeedback,
        deleteFeedback,
        submitReport,
      }}
    >
      {children}
    </VaultDataContext.Provider>
  );
}

export function useVaultData(): VaultDataContextValue {
  const ctx = useContext(VaultDataContext);
  if (!ctx) {
    throw new Error('useVaultData must be used inside VaultDataProvider.');
  }
  return ctx;
}
