import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, TrendingUp, Eye, Star, Share2, MousePointerClick, ArrowDownWideNarrow, MessageSquare, MousePointer2 } from 'lucide-react';
import { StoryItem } from '../types';

interface StoriesRankingModalProps {
  isOpen: boolean;
  onClose: () => void;
  stories: StoryItem[];
}

type SortOption = 'views' | 'reach' | 'er' | 'replies' | 'taps' | 'date';

export const StoriesRankingModal: React.FC<StoriesRankingModalProps> = ({ isOpen, onClose, stories }) => {
  const [sortBy, setSortBy] = useState<SortOption>('views');
  const [searchTerm, setSearchTerm] = useState('');

  const getER = (story: StoryItem) => {
    const m = story.metrics;
    if (!m) return 0;
    const interactions = (m.likes || 0) + (m.comments || 0) + (m.shares || 0) + (m.clicks || 0);
    return (interactions / Math.max(1, m.views || 0) * 100);
  };

  const filteredStories = stories.filter(s => {
    const matchesSearch = (s.title || '').toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const sortedStories = [...filteredStories].sort((a, b) => {
    const ma = a.metrics;
    const mb = b.metrics;
    if (sortBy === 'views') return (mb?.views || 0) - (ma?.views || 0);
    if (sortBy === 'reach') return (mb?.reach || 0) - (ma?.reach || 0);
    if (sortBy === 'replies') return (mb?.comments || 0) - (ma?.comments || 0); // using comments for replies
    if (sortBy === 'taps') return (mb?.stickerTaps || 0) - (ma?.stickerTaps || 0);
    if (sortBy === 'er') return getER(b) - getER(a);
    if (sortBy === 'date') return new Date(b.publishDate || 0).getTime() - new Date(a.publishDate || 0).getTime();
    return 0;
  });

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-2.5 sm:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={onClose}>
          <motion.div
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="relative w-full max-h-[92dvh] md:max-h-[90vh] md:max-w-6xl bg-white rounded-3xl md:rounded-[40px] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 bg-slate-50/50">
              <div className="flex items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-sky-600 flex items-center justify-center text-white shadow-lg shadow-sky-200 shrink-0">
                    <TrendingUp className="w-5 h-5 sm:w-7 sm:h-7" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-2xl font-black text-slate-900 uppercase italic tracking-tighter leading-tight">Ranking Completo de Historias</h2>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">Análisis detallado de rendimiento por Story.</p>
                  </div>
                </div>
                <button onClick={onClose} className="md:hidden p-2.5 hover:bg-slate-200 rounded-full transition-colors text-slate-400 hover:text-slate-900 shrink-0">
                  <X size={20} />
                </button>
              </div>
              
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
                  {(['views', 'reach', 'er'] as SortOption[]).map(option => (
                    <button
                      key={option}
                      onClick={() => setSortBy(option)}
                      className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${
                        sortBy === option ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      {option === 'er' ? 'ER%' : option}
                    </button>
                  ))}
                </div>
                <button onClick={onClose} className="hidden md:flex p-3 hover:bg-slate-200 rounded-full transition-colors text-slate-400 hover:text-slate-900">
                  <X size={24} />
                </button>
              </div>
            </div>

            {/* Content Table */}
            <div className="flex-1 overflow-auto custom-scrollbar">
              <table className="w-full min-w-[560px] border-collapse">
                <thead className="sticky top-0 z-10 bg-white shadow-sm">
                  <tr>
                    <th className="px-8 py-5 text-left text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">#</th>
                    <th className="px-4 py-5 text-left text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">Historia</th>
                    <th className="px-4 py-5 text-right text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">Visualizaciones</th>
                    <th className="px-4 py-5 text-right text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">Alcance</th>
                    <th className="px-4 py-5 text-right text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">Respuestas</th>
                    <th className="px-4 py-5 text-right text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">ER%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {sortedStories.map((story, i) => (
                    <tr key={story.id || i} className="group hover:bg-slate-50 transition-all">
                      <td className="px-8 py-6">
                        <span className="text-[10px] font-black text-slate-300">#{i + 1}</span>
                      </td>
                      <td className="px-4 py-6">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600 font-black text-xs shadow-sm border border-sky-100 transform group-hover:scale-110 transition-transform">
                            S
                          </div>
                          <div>
                            <div className="text-sm font-black text-slate-900 line-clamp-1 uppercase tracking-tight">{story.title || 'Historia'}</div>
                            <div className="text-[10px] text-slate-400 font-bold">{story.publishDate}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-6 text-right">
                        <div className="flex flex-col items-end">
                          <span className="font-black text-slate-900 text-base italic">{(story.metrics?.views || 0).toLocaleString()}</span>
                          <span className="text-[9px] font-bold text-slate-400 uppercase">Views</span>
                        </div>
                      </td>
                      <td className="px-4 py-6 text-right font-black text-slate-600 text-sm">
                        {(story.metrics?.reach || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-6 text-right">
                        <div className="flex items-center justify-end gap-1 font-bold text-slate-500 text-xs">
                          {story.metrics?.comments || 0} <MessageSquare size={12} className="opacity-30" />
                        </div>
                      </td>
                      <td className="px-4 py-6 text-right">
                        <div className="inline-flex items-center px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-600 gap-2 border border-emerald-100">
                          <TrendingUp size={12} />
                          <span className="text-sm font-black italic">{getER(story).toFixed(1)}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              
              {sortedStories.length === 0 && (
                <div className="p-20 text-center">
                  <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
                    <TrendingUp size={40} className="text-slate-200" />
                  </div>
                  <h3 className="text-lg font-black text-slate-900 uppercase italic tracking-tighter">No hay historias</h3>
                  <p className="text-sm text-slate-400 font-medium">Todavía no has importado métricas de historias para este periodo.</p>
                </div>
              )}
            </div>
            
            {/* Footer */}
            <div className="p-4 sm:p-6 bg-slate-50 border-t border-slate-100 flex justify-center text-center">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">G6 x Estudiocoach • {sortedStories.length} Historias Analizadas</p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
