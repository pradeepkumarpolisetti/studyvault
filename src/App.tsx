import { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Navbar } from './components/Navbar.tsx';
import { ResourceDetailModal } from './components/ResourceDetailModal.tsx';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { useVaultData, VaultDataProvider } from './contexts/VaultDataContext.tsx';
import { AssistantPage } from './pages/AssistantPage.tsx';
import { ExplorePage, type ExploreFilterState } from './pages/ExplorePage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LibraryPage } from './pages/LibraryPage.tsx';
import { UploadPage } from './pages/UploadPage.tsx';
import type {
  AcademicResource,
  AppRoute,
  BranchName,
  ResourceCategory,
} from './types/academic.ts';

const DEFAULT_FILTERS: ExploreFilterState = {
  search: '',
  college: '',
  branch: '',
  specialization: '',
  academicYear: '',
  semester: '',
  subject: '',
  category: '',
  sortBy: 'newest',
};

function parseHashRoute(): AppRoute {
  const hash = window.location.hash.replace('#', '').trim();
  if (
    hash === 'home' ||
    hash === 'explore' ||
    hash === 'upload' ||
    hash === 'assistant' ||
    hash === 'library'
  ) {
    return hash;
  }
  return 'home';
}

function StudyVaultShell() {
  const { authError, clearAuthError } = useAuth();
  const { allResources, toggleSaveResource } = useVaultData();

  const [currentRoute, setCurrentRoute] = useState<AppRoute>(parseHashRoute);
  const [exploreFilters, setExploreFilters] =
    useState<ExploreFilterState>(DEFAULT_FILTERS);
  const [selectedResourceSnapshot, setSelectedResourceSnapshot] =
    useState<AcademicResource | null>(null);
  const selectedResource = selectedResourceSnapshot
    ? allResources.find((item) => item.id === selectedResourceSnapshot.id) ??
      selectedResourceSnapshot
    : null;
  const setSelectedResource = (res: AcademicResource | null) => {
    setSelectedResourceSnapshot(res);
  };
  const [assistantResourceId, setAssistantResourceId] = useState<string>('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  useEffect(() => {
    const onHashChange = () => {
      setCurrentRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (route: AppRoute) => {
    setCurrentRoute(route);
    window.location.hash = route;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExploreWithFilter = (partial: {
    search?: string;
    category?: ResourceCategory | '';
    branch?: BranchName | '';
  }) => {
    setExploreFilters({
      ...DEFAULT_FILTERS,
      search: partial.search ?? '',
      category: partial.category ?? '',
      branch: partial.branch ?? '',
    });
    navigate('explore');
  };

  const handleToggleSave = async (resource: AcademicResource) => {
    setActionNotice(null);
    try {
      await toggleSaveResource(resource);
    } catch (error) {
      setActionNotice(
        error instanceof Error ? error.message : 'Unable to save resource.'
      );
    }
  };

  const handleAskAssistant = (resource: AcademicResource) => {
    setSelectedResource(null);
    setAssistantResourceId(resource.id);
    navigate('assistant');
  };

  const handleOpenResourceById = (resourceId: string) => {
    const found = allResources.find((item) => item.id === resourceId);
    if (found) {
      setSelectedResource(found);
    } else {
      setActionNotice(
        'Matching resource could not be opened directly; check Explore Resources.'
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <Navbar currentRoute={currentRoute} onNavigate={navigate} />

      {(authError || actionNotice) && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm text-amber-950">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{authError || actionNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setActionNotice(null);
              }}
              aria-label="Dismiss notice"
              className="p-1 text-amber-700 hover:text-amber-950 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {currentRoute === 'home' && (
          <HomePage
            onNavigate={navigate}
            onExploreWithFilter={handleExploreWithFilter}
            onOpenResource={setSelectedResource}
            onToggleSave={(res) => void handleToggleSave(res)}
          />
        )}

        {currentRoute === 'explore' && (
          <ExplorePage
            filters={exploreFilters}
            onChangeFilters={setExploreFilters}
            onResetFilters={() => setExploreFilters(DEFAULT_FILTERS)}
            onOpenResource={setSelectedResource}
            onToggleSave={(res) => void handleToggleSave(res)}
          />
        )}

        {currentRoute === 'upload' && (
          <UploadPage
            onNavigate={navigate}
            onOpenResource={setSelectedResource}
            onOpenResourceById={handleOpenResourceById}
          />
        )}

        {currentRoute === 'assistant' && (
          <AssistantPage
            initialResourceId={assistantResourceId}
            onOpenResourceById={handleOpenResourceById}
          />
        )}

        {currentRoute === 'library' && (
          <LibraryPage
            onNavigate={navigate}
            onOpenResource={setSelectedResource}
            onToggleSave={(res) => void handleToggleSave(res)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            StudyVault — Student-powered academic resource platform. Preloaded
            entries are DEMO CONTENT.
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('explore')}
              className="hover:text-slate-900 transition-colors"
            >
              Explore
            </button>
            <button
              type="button"
              onClick={() => navigate('upload')}
              className="hover:text-slate-900 transition-colors"
            >
              Upload
            </button>
            <button
              type="button"
              onClick={() => navigate('assistant')}
              className="hover:text-slate-900 transition-colors"
            >
              AI Study Assistant
            </button>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="hover:text-slate-900 transition-colors"
            >
              My Library
            </button>
          </div>
        </div>
      </footer>

      <ResourceDetailModal
        resource={selectedResource}
        onClose={() => setSelectedResource(null)}
        onAskAssistant={handleAskAssistant}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <VaultDataProvider>
          <StudyVaultShell />
        </VaultDataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
