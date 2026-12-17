import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, TrendingUp, Eye, Star, Share2, MousePointerClick, ArrowDownWideNarrow } from 'lucide-react';
import { CalendarContent } from '../types';

interface ContentRankingModalProps {
  isOpen: boolean;
  onClose: () => void;
  contents: CalendarContent[];
  onSelectContent: (content: CalendarContent) => void;
}

type SortOption = 'views' | 'engagement' | 'clicks' | 'likes' | 'date';

export const ContentRankingModal: React.FC<ContentRankingModalProps> = ({ isOpen, onClose, contents, onSelectContent }) => {
  const [sortBy, setSortBy] = useState<SortOption>('views');
  const [searchTerm, setSearchTerm] = useState('');
  const [formatFilter, setFormatFilter] = useState<string>('All');

  const getEngagement = (content: CalendarContent) => {
    return (((content.metrics?.likes || 0) + (content.metrics?.shares || 0)) / Math.max(1, content.metrics?.views || 0) * 100);
  };

  const filteredContents = contents.filter(c => {
    const matchesSearch = c.title.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFormat = formatFilter === 'All' || c.format === formatFilter;
    return matchesSearch && matchesFormat;
  });

  const sortedContents = [...filteredContents].sort((a, b) => {
    if (sortBy === 'views') return (b.metrics?.views || 0) - (a.metrics?.views || 0);
    if (sortBy === 'likes') return (b.metrics?.likes || 0) - (a.metrics?.likes || 0);
    if (sortBy === 'clicks') return (b.metrics?.clicks || 0) - (a.metrics?.clicks || 0);
    if (sortBy === 'engagement') return getEngagement(b) - getEngagement(a);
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
            <div className="p-4 sm:p-6 md:p-10 border-b border-[#F1F5F9] bg-white sticky top-0 z-10">
              <div className="flex items-start justify-between gap-3 sm:gap-6 mb-5 sm:mb-8">
                <div className="flex items-center gap-3 sm:gap-6 min-w-0">
                  <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl sm:rounded-[24px] bg-purple-600 flex items-center justify-center text-white shadow-xl shadow-purple-200 shrink-0">
                    <TrendingUp className="w-6 h-6 sm:w-8 sm:h-8" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-tight">Ranking de Impacto</h3>
                    <p className="text-[11px] sm:text-xs font-bold text-[#64748B] uppercase tracking-wider sm:tracking-widest mt-1">Análisis de Rendimiento de Gestión Digital ({sortedContents.length} piezas)</p>
                  </div>
                </div>
                <button 
                  onClick={onClose}
                  className="p-2.5 sm:p-4 bg-slate-100 text-[#0F172A] hover:bg-slate-200 rounded-full transition-all shrink-0"
                >
                  <X className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>
              </div>

              {/* Controls */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="relative group">
                  <input 
                    type="text" 
                    placeholder="BUSCAR CONTENIDO..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full bg-[#F8FAFC] border-2 border-[#E2E8F0] rounded-2xl px-6 py-4 outline-none font-black text-[10px] tracking-widest focus:border-blue-200 transition-all shadow-inner uppercase italic"
                  />
                </div>
                
                <div className="flex items-center bg-slate-50 border border-slate-100 rounded-xl p-1 shrink-0">
                  <div className="px-3 py-2 text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    Formato
                  </div>
                  <select 
                    value={formatFilter} 
                    onChange={(e) => setFormatFilter(e.target.value)}
                    className="bg-white text-[10px] font-black text-[#0F172A] uppercase tracking-widest py-2 px-4 rounded-lg outline-none cursor-pointer border border-slate-200 shadow-sm flex-1"
                  >
                    <option value="All">Todos los Formatos</option>
                    <option value="Reel">Reels</option>
                    <option value="Carrusel">Carruseles</option>
                    <option value="Foto">Fotos</option>
                  </select>
                </div>

                <div className="flex items-center bg-slate-50 border border-slate-100 rounded-xl p-1 shrink-0">
                  <div className="px-3 py-2 text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <ArrowDownWideNarrow size={14} /> Ordenar
                  </div>
                  <select 
                    value={sortBy} 
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="bg-white text-[10px] font-black text-[#0F172A] uppercase tracking-widest py-2 px-4 rounded-lg outline-none cursor-pointer border border-slate-200 shadow-sm flex-1"
                  >
                    <option value="views">Alcance (Views)</option>
                    <option value="engagement">Engagement (%)</option>
                    <option value="likes">Me Gusta</option>
                    <option value="clicks">Leads / Clicks</option>
                    <option value="date">Fecha Pub.</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 md:p-10 bg-[#F8FAFC] custom-scrollbar">
              {/* Table (Desktop) */}
              <div className="hidden md:block border-[4px] border-white rounded-[40px] overflow-hidden shadow-2xl shadow-slate-200 bg-white">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-[#0F172A] text-white">
                      <th className="px-8 py-6 text-left text-[10px] font-black uppercase tracking-[0.2em]">Puesto</th>
                      <th className="px-6 py-6 text-left text-[10px] font-black uppercase tracking-[0.2em]">Propiedad / Contenido</th>
                      <th className="px-6 py-6 text-center text-[10px] font-black uppercase tracking-[0.2em]">Formato</th>
                      <th className="px-6 py-6 text-right text-[10px] font-black uppercase tracking-[0.2em] cursor-pointer hover:text-blue-400 transition-colors" onClick={() => setSortBy('views')}>Alcance</th>
                      <th className="px-6 py-6 text-right text-[10px] font-black uppercase tracking-[0.2em] cursor-pointer hover:text-blue-400 transition-colors" onClick={() => setSortBy('likes')}>Me Gusta</th>
                      <th className="px-6 py-6 text-right text-[10px] font-black uppercase tracking-[0.2em] cursor-pointer hover:text-blue-400 transition-colors" onClick={() => setSortBy('engagement')}>Engagement %</th>
                      <th className="px-6 py-6 text-right text-[10px] font-black uppercase tracking-[0.2em] cursor-pointer hover:text-blue-400 transition-colors" onClick={() => setSortBy('clicks')}>Prospectos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedContents.map((content, index) => (
                      <tr 
                        key={`${content.id}-${index}`} 
                        className="hover:bg-slate-50 transition-colors group cursor-pointer"
                        onClick={() => {
                          onSelectContent(content);
                          onClose();
                        }}
                      >
                        <td className="px-8 py-6">
                           <span className={`text-xl font-black italic ${index === 0 ? 'text-amber-500' : index === 1 ? 'text-slate-400' : index === 2 ? 'text-amber-700' : 'text-slate-300'}`}>
                             #{index + 1}
                           </span>
                        </td>
                        <td className="px-6 py-6">
                          <div className="flex items-center gap-4">
                            <div className={`w-12 h-12 rounded-[18px] flex items-center justify-center text-white font-black text-xs shadow-lg transform group-hover:scale-110 transition-transform ${
                              content.format === 'Reel' ? 'bg-purple-600' :
                              content.format === 'Carrusel' ? 'bg-blue-600' : 'bg-[#1E293B]'
                            }`}>
                              {content.format[0]}
                            </div>
                            <div>
                              <span className="text-sm font-black text-[#0F172A] uppercase tracking-tight block group-hover:text-blue-600 transition-colors">{content.title}</span>
                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{content.publishDate?.split('T')[0] || 'Sin fecha'}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-6 text-center">
                          <span className="text-[9px] font-black text-[#0F172A] bg-slate-100 px-3 py-1.5 rounded-full uppercase tracking-widest border border-slate-200 italic">{content.format}</span>
                        </td>
                        <td className="px-6 py-6 text-right font-black italic text-[#0F172A]">
                          {(content.metrics?.views || 0).toLocaleString()}
                        </td>
                         <td className="px-6 py-6 text-right font-black italic text-[#64748B]">
                          {(content.metrics?.likes || 0).toLocaleString()}
                        </td>
                        <td className="px-6 py-6 text-right text-emerald-600 font-black italic">
                          {getEngagement(content).toFixed(1)}%
                        </td>
                        <td className="px-6 py-6 text-right text-blue-600 font-black italic">
                          {content.metrics?.clicks || 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Card List (Mobile) */}
              <div className="md:hidden space-y-4">
                {sortedContents.map((content, index) => (
                   <motion.div
                    key={`${content.id}-${index}`}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(index * 0.05, 0.5) }}
                    onClick={() => {
                      onSelectContent(content);
                      onClose();
                    }}
                    className="bg-white p-5 rounded-3xl shadow-xl shadow-slate-100 border-2 border-transparent active:border-blue-600 transition-all relative overflow-hidden group"
                   >
                     {/* Rank Badge */}
                     <div className={`absolute top-0 right-0 w-14 h-14 flex items-center justify-center font-black italic text-xl opacity-10 -mr-1 -mt-1 group-active:opacity-100 group-active:text-blue-600 transition-all ${
                        index === 0 ? 'text-amber-500' : 'text-slate-900'
                     }`}>
                       #{index + 1}
                     </div>

                     <div className="relative z-10">
                        <div className="flex items-center gap-4 mb-5">
                          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white font-black text-base shadow-xl shrink-0 ${
                             content.format === 'Reel' ? 'bg-purple-600' :
                             content.format === 'Carrusel' ? 'bg-blue-600' : 'bg-[#0F172A]'
                          }`}>
                            {content.format[0]}
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest italic">{content.format}</span>
                            <h4 className="text-base font-black text-[#0F172A] uppercase italic tracking-tighter leading-tight mt-0.5 break-words">{content.title}</h4>
                            <p className="text-[10px] font-bold text-slate-400 uppercase mt-1 tracking-widest">{content.publishDate?.split('T')[0] || 'Sin fecha'}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-slate-100 pt-4">
                          <div className="text-center">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Alcance</p>
                            <p className="text-sm font-black text-[#0F172A] italic">{(content.metrics?.views || 0).toLocaleString()}</p>
                          </div>
                           <div className="text-center">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Me Gusta</p>
                            <p className="text-sm font-black text-[#64748B] italic">{(content.metrics?.likes || 0).toLocaleString()}</p>
                          </div>
                          <div className="text-center">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Impacto</p>
                            <p className="text-sm font-black text-emerald-600 italic">
                               {getEngagement(content).toFixed(1)}%
                            </p>
                          </div>
                          <div className="text-center">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Leads</p>
                            <p className="text-sm font-black text-blue-600 italic">{content.metrics?.clicks || 0}</p>
                          </div>
                        </div>
                     </div>
                   </motion.div>
                ))}
              </div>
            </div>

            {/* Summary Bar */}
            <div className="p-4 sm:p-6 bg-[#0F172A] flex flex-wrap items-center justify-center gap-4 sm:gap-12 text-white/50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em]">Auditoría: {contents.length} Piezas</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em]">Formato Líder: {
                   (() => {
                     const counts = contents.reduce((acc, c) => ({...acc, [c.format]: (acc[c.format] || 0) + 1}), {} as any);
                     return Object.keys(counts).sort((a,b) => counts[b] - counts[a])[0] || 'N/A';
                   })()
                }</span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

