import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationControlsProps {
  currentPage: number;
  totalItems: number;
  itemsPerPage?: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
}

export const PaginationControls: React.FC<PaginationControlsProps> = ({
  currentPage,
  totalItems,
  itemsPerPage = 25,
  onPageChange,
  itemLabel = 'personas',
}) => {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * itemsPerPage + 1;
  const endItem = Math.min(totalItems, safePage * itemsPerPage);

  // Build compact page number list with ellipsis when there are many pages
  const getPageNumbers = (): (number | 'ellipsis-left' | 'ellipsis-right')[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    const pages: (number | 'ellipsis-left' | 'ellipsis-right')[] = [1];
    const leftBound = Math.max(2, safePage - 1);
    const rightBound = Math.min(totalPages - 1, safePage + 1);

    if (leftBound > 2) {
      pages.push('ellipsis-left');
    }

    for (let p = leftBound; p <= rightBound; p++) {
      pages.push(p);
    }

    if (rightBound < totalPages - 1) {
      pages.push('ellipsis-right');
    }

    pages.push(totalPages);
    return pages;
  };

  const pageNumbers = getPageNumbers();

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 mt-4 border-t border-slate-100">
      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
        Mostrando <span className="text-slate-700 font-black">{startItem}–{endItem}</span> de{' '}
        <span className="text-slate-700 font-black">{totalItems}</span> {itemLabel} • Página{' '}
        <span className="text-blue-600 font-black">{safePage}</span> de{' '}
        <span className="text-slate-700 font-black">{totalPages}</span>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            disabled={safePage === 1}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
          >
            <ChevronLeft size={13} />
            Anterior
          </button>

          {pageNumbers.map((item) => {
            if (item === 'ellipsis-left' || item === 'ellipsis-right') {
              return (
                <span key={item} className="px-2 text-xs font-black text-slate-400 select-none">
                  …
                </span>
              );
            }

            const isActive = item === safePage;
            return (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                className={`min-w-[34px] h-[34px] px-2.5 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {item}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            disabled={safePage === totalPages}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
          >
            Siguiente
            <ChevronRight size={13} />
          </button>
        </div>
      )}
    </div>
  );
};
