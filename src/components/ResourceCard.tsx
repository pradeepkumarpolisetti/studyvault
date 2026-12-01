import { Bookmark, BookmarkCheck, FileText, Info, Star } from 'lucide-react';
import type { AcademicResource, RatingSummary } from '../types/academic.ts';
import { formatFileSize, formatShortDate } from '../utils/formatters.ts';

interface ResourceCardProps {
  resource: AcademicResource;
  ratingSummary: RatingSummary | null;
  isSaved: boolean;
  onOpen: (resource: AcademicResource) => void;
  onToggleSave: (resource: AcademicResource) => void;
}

export function ResourceCard({
  resource,
  ratingSummary,
  isSaved,
  onOpen,
  onToggleSave,
}: ResourceCardProps) {
  return (
    <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors">
      <div className="space-y-2.5">
        {/* Quiet single-line metadata kicker (zero pills) */}
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-slate-700">{resource.branch}</span>
            <span aria-hidden="true">·</span>
            <span>{resource.academicYear}</span>
            <span aria-hidden="true">·</span>
            <span>{resource.semester}</span>
          </div>

          {resource.isDemo ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wide text-amber-800 whitespace-nowrap shrink-0">
              <Info className="w-3.5 h-3.5 shrink-0" />
              DEMO CONTENT
            </span>
          ) : (
            <span className="text-[11px] font-semibold tracking-wide text-emerald-800 whitespace-nowrap shrink-0">
              APPROVED UPLOAD
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-base font-semibold text-slate-900 leading-snug">
          <button
            type="button"
            onClick={() => onOpen(resource)}
            className="text-left hover:text-[#1E3A8A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] rounded"
          >
            {resource.title}
          </button>
        </h3>

        {/* Subject & Category inline */}
        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-slate-800">{resource.subject}</span>
          <span aria-hidden="true">·</span>
          <span>{resource.category}</span>
        </div>

        <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
          {resource.description}
        </p>
      </div>

      {/* Footer metadata & actions */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
        <div className="text-xs text-slate-500 space-y-0.5 min-w-0">
          <div className="truncate">{resource.uploaderLabel}</div>
          <div className="flex items-center gap-2 font-mono-tabular text-[11px] text-slate-500">
            <span>{formatShortDate(resource.createdAtIso)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatFileSize(resource.fileSizeBytes)}</span>
            {ratingSummary && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                  {ratingSummary.average} ({ratingSummary.count})
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleSave(resource)}
            aria-label={isSaved ? 'Remove from My Library' : 'Save to My Library'}
            title={isSaved ? 'Saved in My Library' : 'Save to My Library'}
            className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors ${
              isSaved
                ? 'border-[#1E3A8A] bg-[#1E3A8A]/10 text-[#1E3A8A]'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {isSaved ? (
              <BookmarkCheck className="w-4 h-4" />
            ) : (
              <Bookmark className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpen(resource)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            View
          </button>
        </div>
      </div>
    </article>
  );
}
