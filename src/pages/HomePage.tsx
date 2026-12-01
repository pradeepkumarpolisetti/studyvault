import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Compass,
  FileCheck2,
  FileSpreadsheet,
  Info,
  Search,
  Upload,
} from 'lucide-react';
import { ResourceCard } from '../components/ResourceCard.tsx';
import { useVaultData } from '../contexts/VaultDataContext.tsx';
import {
  BRANCH_LIST,
  RESOURCE_CATEGORIES,
} from '../data/academicStructure.ts';
import type {
  AcademicResource,
  AppRoute,
  BranchName,
  ResourceCategory,
} from '../types/academic.ts';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
  onExploreWithFilter: (filters: {
    search?: string;
    category?: ResourceCategory | '';
    branch?: BranchName | '';
  }) => void;
  onOpenResource: (resource: AcademicResource) => void;
  onToggleSave: (resource: AcademicResource) => void;
}

function getCategoryIcon(category: ResourceCategory) {
  switch (category) {
    case 'Class Notes':
      return BookOpen;
    case 'Solved Questions & Solutions':
      return FileCheck2;
    case 'Previous-Year Question Papers (PYQs)':
      return FileSpreadsheet;
    case 'Study Guides':
      return Compass;
    case 'Assignments':
      return ClipboardList;
  }
}

export function HomePage({
  onNavigate,
  onExploreWithFilter,
  onOpenResource,
  onToggleSave,
}: HomePageProps) {
  const {
    allResources,
    getRatingSummary,
    isResourceSaved,
    isLoadingResources,
  } = useVaultData();
  const [heroSearch, setHeroSearch] = useState('');

  const recentResources = [...allResources]
    .sort(
      (a, b) =>
        new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
    )
    .slice(0, 6);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onExploreWithFilter({ search: heroSearch.trim() });
  };

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="max-w-3xl space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
              <Info className="w-3.5 h-3.5 shrink-0 text-amber-700" />
              <span>
                Preloaded catalog items are marked DEMO CONTENT and are original
                samples, not official university papers.
              </span>
            </div>

            <div className="space-y-3">
              <h1
                className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Academic notes, solved questions, and study guides in one
                organized place.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                StudyVault helps students discover, share, and understand
                semester study materials across engineering branches without
                digging through scattered drives or chat threads.
              </p>
            </div>

            {/* Prominent Search Bar */}
            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-col sm:flex-row gap-2.5 max-w-2xl"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="Search by subject, topic, or keyword (e.g. Deadlocks, DBMS, Rankine)..."
                  aria-label="Search academic resources"
                  className="w-full h-11 pl-10 pr-4 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                />
              </div>
              <button
                type="submit"
                className="h-11 px-5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Search Resources
              </button>
            </form>

            {/* Quick Links */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('explore')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Explore all resources
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1E3A8A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <Upload className="w-4 h-4" />
                Upload a resource
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Resource Categories */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Resource Categories
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Focused strictly on student study materials—class notes, worked
              solutions, PYQs, guides, and assignments.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {RESOURCE_CATEGORIES.map((cat) => {
            const Icon = getCategoryIcon(cat.name);
            const count = allResources.filter(
              (r) => r.category === cat.name
            ).length;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => onExploreWithFilter({ category: cat.name })}
                className="text-left bg-white border border-slate-200 hover:border-[#1E3A8A]/40 rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors group"
              >
                <div className="space-y-2.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#1E3A8A] flex items-center justify-center group-hover:bg-[#1E3A8A]/10 transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {cat.description}
                  </p>
                </div>
                <div className="text-xs font-medium text-[#1E3A8A] flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="font-mono-tabular tabular-nums">
                    {count} item{count === 1 ? '' : 's'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recently Added Resources */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Recently Added Resources
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Includes preloaded DEMO CONTENT across all 8 engineering branches
              and any student submissions stored in Firestore.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="text-sm font-medium text-[#1E3A8A] hover:underline whitespace-nowrap self-start sm:self-auto"
          >
            Browse full catalog
          </button>
        </div>

        {/* Branch quick filter strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {BRANCH_LIST.map((branch) => (
            <button
              key={branch}
              type="button"
              onClick={() => onExploreWithFilter({ branch })}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {branch}
            </button>
          ))}
        </div>

        {isLoadingResources && recentResources.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-52 bg-slate-100/80 border border-slate-200 rounded-xl p-5"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentResources.map((resource) => (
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
      </section>

      {/* How StudyVault Works */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              How StudyVault Works
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Built around structured academic metadata so resources stay easy
              to find semester after semester.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-slate-900">
                01. Structured by Branch & Semester
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Every material is filed under college, branch, specialization,
                academic year, semester, subject, and resource category instead
                of messy folder links.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-base font-semibold text-slate-900">
                02. Preview Before You Download
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Open structured excerpts or the built-in PDF viewer to verify
                the topics covered, then save useful items directly to My
                Library.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-base font-semibold text-slate-900">
                03. Transparent Demo & Community Data
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Sample materials are explicitly marked as DEMO CONTENT and kept
                separate from real student submissions and ratings stored in
                Firestore.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
