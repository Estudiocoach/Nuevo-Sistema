import React from 'react';
import { motion } from 'motion/react';
import { Sparkles } from 'lucide-react';
import { CalendarContent, CalendarSprint, Client } from '../types';
import { getStatusColor } from '../lib/statusStyles';

interface ClientPlanViewProps {
  clients: Client[];
  activeClientId: string | null;
  sprints: CalendarSprint[];
  visibleSprints: CalendarSprint[];
  onSelectStorySprint: (sprintId: string) => void;
  onSelectContent: (content: CalendarContent) => void;
}

export const ClientPlanView: React.FC<ClientPlanViewProps> = ({
  clients,
  activeClientId,
  sprints,
  visibleSprints,
  onSelectStorySprint,
  onSelectContent,
}) => {
  const allSprintsContents = (sprints || []).flatMap((s) =>
    (s?.weeks || []).flatMap((w) => w?.contents || [])
  );
  const publishedPct = Math.round(
    (allSprintsContents.filter((c) => c.status === 'Publicado').length /
      Math.max(1, allSprintsContents.length)) *
      100
  );
  const visibleTotalPieces = (visibleSprints || []).flatMap((s) =>
    (s?.weeks || []).flatMap((w) => w?.contents || [])
  ).length;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pb-20">
      <div className="relative min-h-[200px] sm:h-[240px] rounded-3xl sm:rounded-[32px] overflow-hidden mb-8 sm:mb-10 bg-[#0F172A] flex items-center py-6 sm:py-0 px-5 sm:px-12 group shadow-2xl">
        <div className="absolute inset-0 opacity-40">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-600/30 to-purple-600/30 blur-2xl transform scale-150 rotate-12" />
          <div className="absolute top-0 right-0 w-64 h-64 bg-blue-400/20 rounded-full blur-3xl animate-pulse" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between w-full gap-5 sm:gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2 py-1 bg-blue-500/20 border border-blue-400/30 rounded text-[10px] font-bold text-blue-300 uppercase tracking-[0.2em]">
                Campaña Activa
              </span>
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            </div>
            <h2 className="text-2xl sm:text-4xl md:text-5xl font-black text-white tracking-tighter leading-none italic uppercase flex items-center gap-4">
              {clients.find((c) => c.id === activeClientId)?.name || 'Tu Estrategia'}
            </h2>
            <p className="text-sm sm:text-base text-blue-100/60 font-medium max-w-md">
              Visualización maestra de contenido y aprobaciones en tiempo real.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 sm:gap-4">
            <div className="flex-1 sm:flex-none bg-white/5 backdrop-blur-md border border-white/10 p-3.5 sm:p-4 rounded-2xl min-w-[120px] sm:min-w-[140px]">
              <p className="text-[10px] font-bold text-blue-200/50 uppercase mb-1">Publicado</p>
              <div className="flex items-end gap-1">
                <span className="text-2xl sm:text-3xl font-black text-white leading-none">{publishedPct}%</span>
              </div>
            </div>
            <div className="flex-1 sm:flex-none bg-white/5 backdrop-blur-md border border-white/10 p-3.5 sm:p-4 rounded-2xl min-w-[120px] sm:min-w-[140px]">
              <p className="text-[10px] font-bold text-blue-200/50 uppercase mb-1">Total Piezas</p>
              <span className="text-2xl sm:text-3xl font-black text-white leading-none">{visibleTotalPieces}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-12">
        <div className="lg:col-span-12 space-y-12">
          {visibleSprints.map((sprint, sprintIdx) => (
            <div key={sprint.id} className="relative">
              <div className="flex items-start gap-10">
                <div className="hidden md:block pt-2">
                  <span className="text-8xl font-black text-[#E2E8F0] leading-none opacity-50 italic select-none">
                    {String(sprintIdx + 1).padStart(2, '0')}
                  </span>
                </div>

                <div className="flex-1 space-y-8">
                  <div className="border-b-2 border-[#1E293B] pb-4 flex items-end justify-between">
                    <h3 className="text-2xl font-black text-[#1E293B] uppercase tracking-tight italic">
                      {sprint.name}
                    </h3>
                    <span className="text-xs font-bold text-[#64748B] mb-1">
                      {sprint.weeks.reduce((acc, w) => acc + w.contents.length, 0)} Piezas Totales
                    </span>
                  </div>

                  {sprint.storiesStatus === 'Sent' && (
                    <button
                      onClick={() => onSelectStorySprint(sprint.id)}
                      className="w-full p-4 sm:p-5 bg-gradient-to-br from-pink-50 to-blue-50 border-2 border-pink-100 rounded-3xl hover:shadow-lg transition-all text-left flex flex-wrap items-center justify-between gap-3 group mb-6"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center text-pink-500 group-hover:scale-110 transition-transform">
                          <Sparkles size={24} />
                        </div>
                        <div>
                          <p className="text-[10px] font-black text-pink-600 uppercase tracking-[0.2em] mb-1 italic">
                            NUEVA PROPUESTA
                          </p>
                          <h5 className="font-black text-[#0F172A] text-lg uppercase italic tracking-tighter">
                            Pack de Historias
                          </h5>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-[10px] font-black bg-blue-600 text-white px-2 py-0.5 rounded italic">
                          REVISAR
                        </span>
                        <span className="text-[8px] font-bold text-slate-400">Estrategia del Sprint</span>
                      </div>
                    </button>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {sprint.weeks.map((week) => (
                      <div key={week.weekNumber} className="group">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="text-[10px] font-black bg-[#1E293B] text-white px-2 py-0.5 rounded">
                            W-{week.weekNumber}
                          </div>
                          <div className="h-px flex-1 bg-[#E2E8F0]" />
                        </div>

                        <div className="space-y-4">
                          {week.contents.map((content, idx) => (
                            <div
                              key={`${content.id}-${idx}`}
                              onClick={() => onSelectContent(content)}
                              className={`p-5 rounded-3xl border-2 transition-all cursor-pointer relative overflow-hidden group shadow-sm hover:shadow-xl ${
                                content.status === 'Aprobado'
                                  ? 'bg-white border-[#DCFCE7] hover:border-emerald-500'
                                  : content.status === 'Review' || content.status === 'Revisar'
                                    ? 'bg-white border-[#2563EB] hover:bg-blue-50'
                                    : content.status === 'Modificando'
                                      ? 'bg-white border-amber-300 hover:bg-amber-50'
                                      : 'bg-white border-[#F1F5F9] hover:border-[#E2E8F0]'
                              }`}
                            >
                              <div className="flex items-start sm:items-center justify-between gap-3 sm:gap-4">
                                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                  <div
                                    className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black shadow-inner transform -rotate-3 transition-transform group-hover:rotate-0 ${
                                      content.format === 'Reel'
                                        ? 'bg-purple-600 text-white'
                                        : content.format === 'Carrusel'
                                          ? 'bg-blue-600 text-white'
                                          : 'bg-[#1E293B] text-white'
                                    }`}
                                  >
                                    {content.format[0]}
                                  </div>
                                  <div>
                                    <p className="text-xs font-bold text-[#64748B] uppercase tracking-wide mb-1">
                                      {content.format}
                                    </p>
                                    <h5 className="font-black text-[#1E293B] leading-tight text-lg line-clamp-1">
                                      {content.title}
                                    </h5>
                                    {(() => {
                                      const pDate = content.publishDate
                                        ? new Date(content.publishDate + 'T12:00:00')
                                        : null;
                                      const formattedPDate =
                                        pDate && !isNaN(pDate.getTime())
                                          ? `${String(pDate.getDate()).padStart(2, '0')}/${String(
                                              pDate.getMonth() + 1
                                            ).padStart(2, '0')}`
                                          : null;
                                      if (!formattedPDate) return null;
                                      return (
                                        <div className="flex flex-col gap-0.5 mt-1">
                                          <p className="text-[10px] font-black uppercase tracking-widest text-purple-600">
                                            🚀 {formattedPDate}
                                          </p>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>
                                <div className="flex flex-col items-end gap-2">
                                  <div
                                    className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest shadow-md ${getStatusColor(
                                      content.status
                                    )}`}
                                  >
                                    {content.status === 'Review' ? 'Revisar' : content.status}
                                  </div>
                                  {content.status === 'Review' && (
                                    <div className="hidden md:flex gap-1">
                                      <div
                                        className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-bounce"
                                        style={{ animationDelay: '0s' }}
                                      />
                                      <div
                                        className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-bounce"
                                        style={{ animationDelay: '0.1s' }}
                                      />
                                      <div
                                        className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-bounce"
                                        style={{ animationDelay: '0.2s' }}
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
};
