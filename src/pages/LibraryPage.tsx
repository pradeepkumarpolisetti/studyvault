import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  CheckCircle2,
  Flag,
  FolderOpen,
  LogIn,
  Trash2,
  Upload,
} from 'lucide-react';
import { ResourceCard } from '../components/ResourceCard.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useVaultData } from '../contexts/VaultDataContext.tsx';
import {
  ACADEMIC_YEARS,
  ALL_SEMESTERS,
  BRANCH_LIST,
  DEMO_COLLEGES,
} from '../data/academicStructure.ts';
import type {
  AcademicResource,
  AcademicYear,
  AppRoute,
  BranchName,
  SemesterName,
} from '../types/academic.ts';
import { formatShortDate } from '../utils/formatters.ts';

interface LibraryPageProps {
  onNavigate: (route: AppRoute) => void;
  onOpenResource: (resource: AcademicResource) => void;
  onToggleSave: (resource: AcademicResource) => void;
}

export function LibraryPage({
  onNavigate,
  onOpenResource,
  onToggleSave,
}: LibraryPageProps) {
  const {
    user,
    profile,
    authReady,
    isSigningIn,
    signInWithGoogle,
    updateStudentProfile,
  } = useAuth();
  const {
    allResources,
    userResources,
    savedResources,
    myReports,
    getRatingSummary,
    isResourceSaved,
    removeSavedById,
    deleteUserResource,
  } = useVaultData();

  const [activeTab, setActiveTab] = useState<'saved' | 'uploads' | 'reports'>(
    'saved'
  );
  const [displayName, setDisplayName] = useState('');
  const [college, setCollege] = useState('');
  const [branch, setBranch] = useState<BranchName | ''>('');
  const [academicYear, setAcademicYear] = useState<AcademicYear | ''>('');
  const [semester, setSemester] = useState<SemesterName | ''>('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setCollege(profile.college || '');
      setBranch(profile.branch || '');
      setAcademicYear(profile.academicYear || '');
      setSemester(profile.semester || '');
    }
  }, [profile]);

  const myUploadedResources = user
    ? userResources.filter((r) => r.uploaderUid === user.uid)
    : [];

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSavedMsg(null);
    setIsSavingProfile(true);
    try {
      await updateStudentProfile({
        displayName,
        college,
        branch,
        academicYear,
        semester,
      });
      setProfileSavedMsg('Academic profile updated in Firestore.');
    } catch (error) {
      setProfileSavedMsg(
        error instanceof Error ? error.message : 'Unable to save profile.'
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleConfirmDelete = async (item: AcademicResource) => {
    setLibraryError(null);
    setDeletingId(item.id);
    try {
      await deleteUserResource(item);
      setConfirmDeleteId(null);
    } catch (error) {
      setLibraryError(
        error instanceof Error ? error.message : 'Unable to delete uploaded PDF.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleRemoveOrphanedBookmark = async (resourceId: string) => {
    setLibraryError(null);
    try {
      await removeSavedById(resourceId);
    } catch (error) {
      setLibraryError(
        error instanceof Error ? error.message : 'Unable to remove bookmark.'
      );
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-44 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-sm text-slate-500">
          Loading account library...
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            My Library
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {user
              ? `Signed in as ${profile?.displayName || user.displayName || 'Student'} (${user.email})`
              : 'Manage your saved resources, uploaded PDFs, and academic preferences.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('upload')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors self-start sm:self-auto"
        >
          <Upload className="w-4 h-4" />
          Upload PDF
        </button>
      </div>

      {!user ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center space-y-4">
          <FolderOpen className="w-9 h-9 text-slate-400 mx-auto" />
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-semibold text-slate-900">
              Sign in to access your personal library
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Signed-in students can save bookmarks, manage their uploaded
              PDFs, and track their private moderation reports.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={isSigningIn}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Explore Public Resources
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Main Library Tabs */}
          <div className="lg:col-span-2 space-y-5">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('saved')}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === 'saved'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Saved ({savedResources.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('uploads')}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === 'uploads'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                My Uploads ({myUploadedResources.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === 'reports'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                My Reports ({myReports.length})
              </button>
            </div>

            {libraryError && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 flex items-center gap-2 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{libraryError}</span>
              </div>
            )}

            {activeTab === 'saved' &&
              (savedResources.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
                  <BookmarkCheck className="w-7 h-7 text-slate-400 mx-auto" />
                  <h2 className="text-base font-semibold text-slate-900">
                    No saved resources yet
                  </h2>
                  <p className="text-sm text-slate-600 max-w-md mx-auto">
                    Use the bookmark button on any resource in Explore Resources
                    to save it here for quick revision access.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('explore')}
                    className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg"
                  >
                    Explore Resources
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {savedResources.map((saved) => {
                    const matched = allResources.find(
                      (r) => r.id === saved.resourceId
                    );
                    if (matched) {
                      return (
                        <ResourceCard
                          key={saved.resourceId}
                          resource={matched}
                          ratingSummary={getRatingSummary(matched.id)}
                          isSaved={isResourceSaved(matched.id)}
                          onOpen={onOpenResource}
                          onToggleSave={onToggleSave}
                        />
                      );
                    }
                    return (
                      <div
                        key={saved.resourceId}
                        className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs text-slate-500">
                            {saved.branch} · {saved.category} · Unavailable
                          </div>
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {saved.title}
                          </div>
                          <div className="text-xs text-slate-600">
                            {saved.subject} · Saved{' '}
                            {formatShortDate(saved.savedAtIso)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleRemoveOrphanedBookmark(saved.resourceId)
                          }
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}

            {activeTab === 'uploads' &&
              (myUploadedResources.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
                  <Upload className="w-7 h-7 text-slate-400 mx-auto" />
                  <h2 className="text-base font-semibold text-slate-900">
                    You have not uploaded any PDFs yet
                  </h2>
                  <p className="text-sm text-slate-600 max-w-md mx-auto">
                    Upload class notes, solved questions, or study guides on the
                    Upload page to share them with students.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('upload')}
                    className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg"
                  >
                    Go to Upload
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {myUploadedResources.map((item) => (
                    <div key={item.id} className="space-y-2">
                      <ResourceCard
                        resource={item}
                        ratingSummary={getRatingSummary(item.id)}
                        isSaved={isResourceSaved(item.id)}
                        onOpen={onOpenResource}
                        onToggleSave={onToggleSave}
                      />
                      <div className="flex justify-end">
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-1 text-xs">
                            <span className="text-red-900 font-medium">
                              Delete PDF & record permanently?
                            </span>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleConfirmDelete(item)}
                              className="px-2 py-0.5 font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded"
                            >
                              {deletingId === item.id ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-700 hover:text-slate-900"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setLibraryError(null);
                              setConfirmDeleteId(item.id);
                            }}
                            className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete PDF & record
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ))}

            {activeTab === 'reports' &&
              (myReports.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
                  <Flag className="w-7 h-7 text-slate-400 mx-auto" />
                  <h2 className="text-base font-semibold text-slate-900">
                    No reports submitted
                  </h2>
                  <p className="text-sm text-slate-600 max-w-md mx-auto">
                    Reports you submit on resources are private and visible only
                    to you and moderators.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {myReports.map((rep) => (
                    <div
                      key={rep.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-800 uppercase tracking-wide">
                          Status: {rep.status}
                        </span>
                        <span>{formatShortDate(rep.createdAtIso)}</span>
                      </div>
                      <div className="font-semibold text-slate-900">
                        {rep.resourceTitle}
                      </div>
                      <div className="text-xs text-slate-600">
                        Reason: {rep.reason.replace(/_/g, ' ')}
                      </div>
                      <p className="text-xs text-slate-700">{rep.details}</p>
                    </div>
                  ))}
                </div>
              ))}
          </div>

          {/* Right: Student Academic Profile */}
          <aside className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-900">
                Account & Academic Profile
              </h2>
              <p className="text-xs text-slate-500 break-all">{user.email}</p>
            </div>

            <form
              onSubmit={(e) => void handleProfileSave(e)}
              className="space-y-3 text-xs"
            >
              <div className="space-y-1">
                <label
                  htmlFor="profile-name"
                  className="block font-medium text-slate-700"
                >
                  Display Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  maxLength={120}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="profile-college"
                  className="block font-medium text-slate-700"
                >
                  College
                </label>
                <select
                  id="profile-college"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="">Not specified</option>
                  {DEMO_COLLEGES.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.shortName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="profile-branch"
                  className="block font-medium text-slate-700"
                >
                  Branch
                </label>
                <select
                  id="profile-branch"
                  value={branch}
                  onChange={(e) =>
                    setBranch(e.target.value as BranchName | '')
                  }
                  className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="">Not specified</option>
                  {BRANCH_LIST.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label
                    htmlFor="profile-year"
                    className="block font-medium text-slate-700"
                  >
                    Year
                  </label>
                  <select
                    id="profile-year"
                    value={academicYear}
                    onChange={(e) =>
                      setAcademicYear(e.target.value as AcademicYear | '')
                    }
                    className="w-full h-9 px-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="">Any</option>
                    {ACADEMIC_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="profile-sem"
                    className="block font-medium text-slate-700"
                  >
                    Semester
                  </label>
                  <select
                    id="profile-sem"
                    value={semester}
                    onChange={(e) =>
                      setSemester(e.target.value as SemesterName | '')
                    }
                    className="w-full h-9 px-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="">Any</option>
                    {ALL_SEMESTERS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {profileSavedMsg && (
                <p className="text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {profileSavedMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={isSavingProfile}
                className="w-full h-9 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
              >
                {isSavingProfile ? 'Saving...' : 'Save Preferences'}
              </button>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
