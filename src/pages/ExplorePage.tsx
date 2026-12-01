import { useMemo, useState } from 'react';
import { AlertCircle, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { ResourceCard } from '../components/ResourceCard.tsx';
import { useVaultData } from '../contexts/VaultDataContext.tsx';
import {
  ACADEMIC_YEARS,
  ALL_SEMESTERS,
  BRANCH_CONFIGS,
  BRANCH_LIST,
  DEMO_COLLEGES,
  RESOURCE_CATEGORIES,
  SEMESTERS_BY_YEAR,
} from '../data/academicStructure.ts';
import type {
  AcademicResource,
  AcademicYear,
  BranchName,
  ResourceCategory,
  SemesterName,
} from '../types/academic.ts';

export interface ExploreFilterState {
  search: string;
  college: string;
  branch: BranchName | '';
  specialization: string;
  academicYear: AcademicYear | '';
  semester: SemesterName | '';
  subject: string;
  category: ResourceCategory | '';
  sortBy: 'newest' | 'highest_rated';
}

interface ExplorePageProps {
  filters: ExploreFilterState;
  onChangeFilters: (next: ExploreFilterState) => void;
  onResetFilters: () => void;
  onOpenResource: (resource: AcademicResource) => void;
  onToggleSave: (resource: AcademicResource) => void;
}

export function ExplorePage({
  filters,
  onChangeFilters,
  onResetFilters,
  onOpenResource,
  onToggleSave,
}: ExplorePageProps) {
  const {
    allResources,
    getRatingSummary,
    isResourceSaved,
    isLoadingResources,
    dataError,
  } = useVaultData();
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const specializationOptions = useMemo(() => {
    if (filters.branch) {
      return BRANCH_CONFIGS[filters.branch].specializations;
    }
    const set = new Set<string>();
    BRANCH_LIST.forEach((b) => {
      BRANCH_CONFIGS[b].specializations.forEach((s) => set.add(s));
    });
    return Array.from(set);
  }, [filters.branch]);

  const semesterOptions = useMemo(() => {
    if (filters.academicYear) {
      return SEMESTERS_BY_YEAR[filters.academicYear];
    }
    return ALL_SEMESTERS;
  }, [filters.academicYear]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    if (filters.branch) {
      BRANCH_CONFIGS[filters.branch].subjects.forEach((s) => set.add(s));
    } else {
      BRANCH_LIST.forEach((b) => {
        BRANCH_CONFIGS[b].subjects.forEach((s) => set.add(s));
      });
    }
    allResources.forEach((r) => {
      if (!filters.branch || r.branch === filters.branch) {
        set.add(r.subject);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [filters.branch, allResources]);

  const filteredResources = useMemo(() => {
    const q = filters.search.trim().toLowerCase();

    const matches = allResources.filter((item) => {
      if (filters.college && item.college !== filters.college) return false;
      if (filters.branch && item.branch !== filters.branch) return false;
      if (
        filters.specialization &&
        item.specialization !== filters.specialization
      ) {
        return false;
      }
      if (filters.academicYear && item.academicYear !== filters.academicYear) {
        return false;
      }
      if (filters.semester && item.semester !== filters.semester) return false;
      if (filters.subject && item.subject !== filters.subject) return false;
      if (filters.category && item.category !== filters.category) return false;

      if (q) {
        const haystack = [
          item.title,
          item.subject,
          item.description,
          item.branch,
          item.specialization ?? '',
          item.category,
          ...(item.keywords ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return matches.sort((a, b) => {
      if (filters.sortBy === 'highest_rated') {
        const ratingA = getRatingSummary(a.id)?.average ?? -1;
        const ratingB = getRatingSummary(b.id)?.average ?? -1;
        if (ratingB !== ratingA) {
          return ratingB - ratingA;
        }
      }
      return (
        new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
      );
    });
  }, [allResources, filters, getRatingSummary]);

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.college ||
      filters.branch ||
      filters.specialization ||
      filters.academicYear ||
      filters.semester ||
      filters.subject ||
      filters.category
  );

  const updateField = <K extends keyof ExploreFilterState>(
    key: K,
    value: ExploreFilterState[K]
  ) => {
    const next: ExploreFilterState = { ...filters, [key]: value };
    if (key === 'branch') {
      next.specialization = '';
      next.subject = '';
    }
    if (key === 'academicYear') {
      next.semester = '';
    }
    onChangeFilters(next);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Explore Resources
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Filter by college, branch, specialization, year, semester, subject,
            or resource category. Sample entries are labeled DEMO CONTENT.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <label htmlFor="sort-select" className="text-xs font-medium text-slate-600">
            Sort by
          </label>
          <select
            id="sort-select"
            value={filters.sortBy}
            onChange={(e) =>
              updateField(
                'sortBy',
                e.target.value as 'newest' | 'highest_rated'
              )
            }
            className="h-9 px-3 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
          >
            <option value="newest">Newest</option>
            <option value="highest_rated">Highest-rated</option>
          </select>
        </div>
      </div>

      {dataError && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 flex items-center gap-2 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{dataError}</span>
        </div>
      )}

      {/* Search + Mobile Filter Toggle */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => updateField('search', e.target.value)}
            placeholder="Search by title, subject, or keyword..."
            aria-label="Search resources"
            className="w-full h-11 pl-10 pr-4 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowMobileFilters((prev) => !prev)}
          className="lg:hidden inline-flex items-center justify-center gap-2 h-11 px-4 text-sm font-medium bg-white border border-slate-300 rounded-lg text-slate-800"
        >
          <SlidersHorizontal className="w-4 h-4" />
          {showMobileFilters ? 'Hide Filters' : 'Filters'}
        </button>
      </div>

      {/* Main Layout: Sidebar Filters + Resource Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Filter Sidebar */}
        <aside
          aria-label="Academic filters"
          className={`bg-white border border-slate-200 rounded-xl p-5 space-y-4 ${
            showMobileFilters ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Academic Filters
            </h2>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] hover:underline"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>

          <div className="space-y-3.5 text-xs">
            {/* College */}
            <div className="space-y-1">
              <label
                htmlFor="filter-college"
                className="block font-medium text-slate-700"
              >
                College (Demo Structure)
              </label>
              <select
                id="filter-college"
                value={filters.college}
                onChange={(e) => updateField('college', e.target.value)}
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="">All Colleges</option>
                {DEMO_COLLEGES.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.shortName}
                  </option>
                ))}
              </select>
            </div>

            {/* Branch */}
            <div className="space-y-1">
              <label
                htmlFor="filter-branch"
                className="block font-medium text-slate-700"
              >
                Branch
              </label>
              <select
                id="filter-branch"
                value={filters.branch}
                onChange={(e) =>
                  updateField('branch', e.target.value as BranchName | '')
                }
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="">All Branches</option>
                {BRANCH_LIST.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {/* Specialization */}
            <div className="space-y-1">
              <label
                htmlFor="filter-spec"
                className="block font-medium text-slate-700"
              >
                Specialization
              </label>
              <select
                id="filter-spec"
                value={filters.specialization}
                onChange={(e) => updateField('specialization', e.target.value)}
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="">All Specializations</option>
                {specializationOptions.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
            </div>

            {/* Academic Year */}
            <div className="space-y-1">
              <label
                htmlFor="filter-year"
                className="block font-medium text-slate-700"
              >
                Academic Year
              </label>
              <select
                id="filter-year"
                value={filters.academicYear}
                onChange={(e) =>
                  updateField(
                    'academicYear',
                    e.target.value as AcademicYear | ''
                  )
                }
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="">All Years</option>
                {ACADEMIC_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            {/* Semester */}
            <div className="space-y-1">
              <label
                htmlFor="filter-sem"
                className="block font-medium text-slate-700"
              >
                Semester
              </label>
              <select
                id="filter-sem"
                value={filters.semester}
                onChange={(e) =>
                  updateField('semester', e.target.value as SemesterName | '')
                }
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="">All Semesters</option>
                {semesterOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Subject */}
            <div className="space-y-1">
              <label
                htmlFor="filter-subject"
                className="block font-medium text-slate-700"
              >
                Subject
              </label>
              <select
                id="filter-subject"
                value={filters.subject}
                onChange={(e) => updateField('subject', e.target.value)}
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="">All Subjects</option>
                {subjectOptions.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            {/* Category */}
            <div className="space-y-1">
              <label
                htmlFor="filter-category"
                className="block font-medium text-slate-700"
              >
                Resource Category
              </label>
              <select
                id="filter-category"
                value={filters.category}
                onChange={(e) =>
                  updateField(
                    'category',
                    e.target.value as ResourceCategory | ''
                  )
                }
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="">All Categories</option>
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </aside>

        {/* Results Grid */}
        <div className="lg:col-span-3 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono-tabular tabular-nums">
              Showing {filteredResources.length} resource
              {filteredResources.length === 1 ? '' : 's'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="text-[#1E3A8A] font-medium hover:underline"
              >
                Clear all filters
              </button>
            )}
          </div>

          {isLoadingResources && filteredResources.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-48 bg-slate-100/80 border border-slate-200 rounded-xl"
                />
              ))}
            </div>
          ) : filteredResources.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <h3 className="text-base font-semibold text-slate-900">
                No matching academic resources found
              </h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Try broadening your branch, semester, or keyword filters, or
                upload a new study resource for this subject.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors"
                >
                  Reset filters
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredResources.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  resource={resource}
                  ratingSummary={getRatingSummary(resource.id)}
                  isSaved={isResourceSaved(resource.id)}
                  onOpen={onOpenResource}
                  onToggleSave={onToggleSave}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
