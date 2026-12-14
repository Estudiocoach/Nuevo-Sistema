import React, { Suspense, lazy, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Layers,
  Palette,
} from 'lucide-react';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  AppModule,
  CalendarContent,
  CalendarSprint,
  Client,
  Quarter,
  StoryItem,
  User,
} from '../types';
import { DraggableContent, getCountdown } from './CalendarPrimitives';
import { getStatusColor } from '../lib/statusStyles';

const ContentCalendar = lazy(() =>
  import('./ContentCalendar').then((m) => ({ default: m.ContentCalendar }))
);
const StoryProposalSection = lazy(() =>
  import('./StoryProposalSection').then((m) => ({ default: m.StoryProposalSection }))
);

interface PublisherViewProps {
  visibleSprints: CalendarSprint[];
  collapsedSprints: string[];
  setCollapsedSprints: React.Dispatch<React.SetStateAction<string[]>>;
  activeQuarter: Quarter;
  users: User[];
  selectedClientObj: Client | null;
  isDirector: boolean;
  currentUser: User;
  onSelectContent: (content: CalendarContent) => void;
  onUpdateContentDate: (contentId: string, newDate: string) => void;
  onUpdateContentField: (
    contentId: string,
    field: keyof CalendarContent,
    value: string | number | boolean | null
  ) => void;
  onUpdateStoriesForSprint: (
    sprintId: string,
    stories: StoryItem[],
    status?: 'Draft' | 'Sent' | 'Approved' | 'Review'
  ) => void;
}

export const PublisherView: React.FC<PublisherViewProps> = ({
  visibleSprints,
  collapsedSprints,
  setCollapsedSprints,
  activeQuarter,
  users,
  selectedClientObj,
  isDirector,
  currentUser,
  onSelectContent,
  onUpdateContentDate,
  onUpdateContentField,
  onUpdateStoriesForSprint,
}) => {
  const [publisherViewMode, setPublisherViewMode] = useState<'list' | 'calendar'>('list');

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-10 pb-20">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-12">
        <div>
          <h3 className="text-xl font-bold text-[#0F172A] italic uppercase">Panel de Publicación (CM)</h3>
          <p className="text-sm text-[#64748B]">Contenido aprobado listo para ser distribuido.</p>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-100 p-1 rounded-2xl border border-slate-200 w-full lg:w-auto">
          <button
            onClick={() => setPublisherViewMode('list')}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
              publisherViewMode === 'list' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Layers size={14} /> Lista
          </button>
          <button
            onClick={() => setPublisherViewMode('calendar')}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
              publisherViewMode === 'calendar'
                ? 'bg-white text-[#0F172A] shadow-sm'
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Calendar size={14} /> Calendario
          </button>
        </div>
      </div>

      {publisherViewMode === 'calendar' ? (
        <Suspense fallback={null}>
          <ContentCalendar
            sprints={visibleSprints}
            onOpenContent={onSelectContent}
            onUpdateContentDate={onUpdateContentDate}
            view="publicador"
            activeQuarter={activeQuarter}
            users={users}
            clientName={selectedClientObj?.fantasyName || selectedClientObj?.name}
          />
        </Suspense>
      ) : (
        <div className="space-y-12">
          {visibleSprints.map((sprint, sIdx) => {
            const isCollapsed = collapsedSprints.includes(sprint.id);
            const toggleCollapse = () => {
              if (isCollapsed) {
                setCollapsedSprints((prev) => prev.filter((id) => id !== sprint.id));
              } else {
                setCollapsedSprints((prev) => [...prev, sprint.id]);
              }
            };

            return (
              <div key={sprint.id}>
                <div className="flex items-center gap-4 mb-6">
                  <button
                    onClick={toggleCollapse}
                    className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-xs hover:scale-110 transition-transform shadow-lg shadow-slate-200 cursor-pointer shrink-0 ${
                      isCollapsed ? 'bg-blue-600' : 'bg-[#0F172A]'
                    }`}
                    title={isCollapsed ? 'Expandir Sprint' : 'Comprimir Sprint'}
                  >
                    {isCollapsed ? <ChevronDown size={16} /> : sIdx + 1}
                  </button>
                  <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest leading-none">
                    {sprint.name}
                  </h4>
                </div>

                <AnimatePresence>
                  {!isCollapsed && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mb-8">
                        <Suspense fallback={null}>
                          <StoryProposalSection
                            stories={sprint.storyProposals}
                            status={sprint.storiesStatus}
                            isAdmin={false}
                            isClient={false}
                            isDesigner={false}
                            isPublisher={true}
                            onUpdateStories={(stories, status) =>
                              onUpdateStoriesForSprint(sprint.id, stories, status)
                            }
                          />
                        </Suspense>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-12">
                        {sprint.weeks.map((week) => (
                          <div key={week.weekNumber} className="bg-white rounded-3xl border border-slate-100 p-4 sm:p-6 shadow-sm">
                            <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">
                              Semana {week.weekNumber}
                            </h5>

                            <div className="space-y-3 mt-6">
                              <SortableContext
                                items={week.contents.map((c) => c.id)}
                                strategy={verticalListSortingStrategy}
                              >
                                {week.contents
                                  .filter((c) => c.status === 'Aprobado' || c.status === 'Publicado')
                                  .map((content) => (
                                    <DraggableContent
                                      key={content.id}
                                      id={content.id}
                                      content={content}
                                      isAdmin={isDirector || currentUser.role === 'cm'}
                                      onClick={() => onSelectContent(content)}
                                      viewType="publicador"
                                      onUpdateStatus={(newStatus) =>
                                        onUpdateContentField(content.id, 'status', newStatus)
                                      }
                                      onDelete={() => {}}
                                    />
                                  ))}
                              </SortableContext>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};

interface ProductionQueueViewProps {
  activeTab: AppModule;
  visibleSprints: CalendarSprint[];
  collapsedSprints: string[];
  setCollapsedSprints: React.Dispatch<React.SetStateAction<string[]>>;
  productionViewMode: 'list' | 'kanban';
  setProductionViewMode: (mode: 'list' | 'kanban') => void;
  productionStatusFilter: string;
  setProductionStatusFilter: (status: string) => void;
  productionFormatFilter: string;
  setProductionFormatFilter: (format: string) => void;
  isAdmin: boolean;
  isDirector: boolean;
  isPublisher: boolean;
  isDesigner: boolean;
  onSelectContent: (content: CalendarContent) => void;
  onOpenFeedbackModal: () => void;
  onMarkAsPublished: (contentId: string) => void;
}

export const ProductionQueueView: React.FC<ProductionQueueViewProps> = ({
  activeTab,
  visibleSprints,
  collapsedSprints,
  setCollapsedSprints,
  productionViewMode,
  setProductionViewMode,
  productionStatusFilter,
  setProductionStatusFilter,
  productionFormatFilter,
  setProductionFormatFilter,
  isAdmin,
  isDirector,
  isPublisher,
  isDesigner,
  onSelectContent,
  onOpenFeedbackModal,
  onMarkAsPublished,
}) => {
  const allContents = (visibleSprints || []).flatMap((s) =>
    (s?.weeks || []).flatMap((w) => (w?.contents || []).map((c) => ({ ...c, sprintName: s?.name, weekNum: w?.weekNumber })))
  );

  const filteredContents = allContents
    .filter((c) => {
      if (isAdmin || isDirector || isPublisher) return true;
      if (productionStatusFilter === 'Aprobado' || productionStatusFilter === 'Publicado') return true;
      return c.status !== 'Aprobado' && c.status !== 'Publicado';
    })
    .filter((c) => {
      if (productionStatusFilter === 'all') return true;
      if (productionStatusFilter === 'Revisar' && c.status === 'Review') return true;
      return c.status === productionStatusFilter;
    })
    .filter((c) => {
      if (activeTab === 'diseno') {
        if (productionFormatFilter !== 'all') return c.format === productionFormatFilter;
        return c.format === 'Reel' || c.format === 'Carrusel' || c.format === 'Foto';
      }
      if (activeTab === 'editor') {
        if (productionFormatFilter === 'Reel') return c.format === 'Reel' || c.format === 'TikTok';
        if (productionFormatFilter === 'YouTube') return c.format === 'YouTube' || c.format === 'Video Horizontal';
        return c.format === 'Reel' || c.format === 'TikTok' || c.format === 'YouTube' || c.format === 'Video Horizontal';
      }
      return true;
    });

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-6">
        <div>
          <h3 className="text-xl md:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">
            Cola de Producción {activeTab === 'diseno' ? 'Diseño' : 'Edición'}
          </h3>
          <p className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mt-1 italic">
            Instrucciones y entregas para el equipo de {activeTab === 'diseno' ? 'diseño de arte' : 'edición de video'}.
          </p>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 bg-[#F1F5F9] p-1 rounded-2xl border border-[#E2E8F0] w-full sm:w-auto shrink-0">
          <button
            onClick={() => setProductionViewMode('list')}
            className={`flex-1 sm:flex-none px-4 sm:px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
              productionViewMode === 'list' ? 'bg-[#0F172A] text-white shadow-lg' : 'text-[#64748B] hover:bg-white/50'
            }`}
          >
            Lista
          </button>
          <button
            onClick={() => setProductionViewMode('kanban')}
            className={`flex-1 sm:flex-none px-4 sm:px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
              productionViewMode === 'kanban' ? 'bg-[#0F172A] text-white shadow-lg' : 'text-[#64748B] hover:bg-white/50'
            }`}
          >
            Kanban
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mr-2 py-2">Estado:</span>
          {['all', 'Pendiente', 'Crudo', 'En Edición', 'Revisar', 'Modificando', 'Aprobado', 'Publicado'].map((status) => (
            <button
              key={status}
              onClick={() => setProductionStatusFilter(status)}
              className={`px-3 sm:px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${
                productionStatusFilter === status
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-blue-300'
              }`}
            >
              {status === 'all' ? 'Todos' : status}
            </button>
          ))}
        </div>

        {activeTab === 'diseno' && (
          <div className="flex flex-wrap items-center gap-2 sm:ml-4">
            <span className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mr-2 py-2">Formato:</span>
            {['all', 'Reel', 'Carrusel'].map((format) => (
              <button
                key={format}
                onClick={() => setProductionFormatFilter(format)}
                className={`px-3 sm:px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${
                  productionFormatFilter === format
                    ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                    : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-purple-300'
                }`}
              >
                {format === 'all' ? 'Todos' : format}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'editor' && (
          <div className="flex flex-wrap items-center gap-2 sm:ml-4">
            <span className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mr-2 py-2">Formato:</span>
            {['all', 'Reel', 'YouTube'].map((format) => (
              <button
                key={format}
                onClick={() => setProductionFormatFilter(format)}
                className={`px-3 sm:px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${
                  productionFormatFilter === format
                    ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                    : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-purple-300'
                }`}
              >
                {format === 'all' ? 'Todos' : format}
              </button>
            ))}
          </div>
        )}
      </div>

      {filteredContents.length === 0 ? (
        <div className="h-64 flex flex-col items-center justify-center bg-white border-2 border-dashed border-[#E2E8F0] rounded-3xl text-[#94A3B8] mt-4">
          {activeTab === 'diseno' ? (
            <Palette size={48} className="mb-4 opacity-20" />
          ) : (
            <ClipboardCheck size={48} className="mb-4 opacity-20" />
          )}
          <p className="font-semibold text-center italic">
            No hay piezas de {activeTab === 'diseno' ? 'Diseño' : 'Edición'} asignadas aún.
          </p>
        </div>
      ) : productionViewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-12 mt-4">
          {visibleSprints
            .map((s) => ({
              ...s,
              weeks: s.weeks.map((w) => ({
                ...w,
                contents: w.contents.filter((c) => filteredContents.some((fc) => fc.id === c.id)),
              })),
            }))
            .map((sprint, sIdx) => {
              const hasPieces = sprint.weeks.some((w) => w.contents.length > 0);
              if (!hasPieces && (productionStatusFilter !== 'all' || productionFormatFilter !== 'all')) return null;

              const isCollapsed = collapsedSprints.includes(sprint.id);
              const toggleCollapse = () => {
                if (isCollapsed) {
                  setCollapsedSprints((prev) => prev.filter((id) => id !== sprint.id));
                } else {
                  setCollapsedSprints((prev) => [...prev, sprint.id]);
                }
              };

              return (
                <div key={sprint.id} className="relative group/sprint">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                      <button
                        onClick={toggleCollapse}
                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center text-white font-bold text-lg hover:scale-110 transition-transform shadow-lg shadow-slate-200 cursor-pointer shrink-0 ${
                          isCollapsed ? 'bg-blue-600' : 'bg-[#0F172A]'
                        }`}
                        title={isCollapsed ? 'Expandir Sprint' : 'Comprimir Sprint'}
                      >
                        {isCollapsed ? <ChevronDown size={20} /> : sIdx + 1}
                      </button>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-lg font-bold text-[#0F172A]">{sprint.name}</h4>
                        <div className="flex flex-col gap-2 mt-1">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                            <p className="text-xs font-semibold text-blue-600 uppercase tracking-widest">
                              Objetivo: {sprint.goal}
                            </p>
                            {sprint.startDate && sprint.endDate && (
                              <div className="flex items-center gap-1.5 p-1 px-2.5 rounded-xl border bg-slate-50/50 border-slate-200/30">
                                <Calendar size={10} className="text-slate-400" />
                                <span className="text-[9px] font-bold text-slate-500">
                                  {sprint.startDate} → {sprint.endDate}
                                </span>
                              </div>
                            )}
                            {sprint.status && (
                              <span
                                className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border ${
                                  sprint.status === 'Completado'
                                    ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                {sprint.status}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <AnimatePresence>
                    {!isCollapsed && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                          {sprint.weeks.map((week) => (
                            <div
                              key={week.weekNumber}
                              className="bg-white rounded-[32px] border border-slate-100 p-6 shadow-sm hover:border-[#2563EB] transition-all"
                            >
                              <div className="flex items-center justify-between mb-6">
                                <span className="text-sm font-bold text-[#0F172A]">Semana {week.weekNumber}</span>
                                <span className="text-[10px] font-bold text-[#64748B] uppercase bg-[#F8FAFC] px-2 py-1 rounded">
                                  {week.contents.length} Piezas
                                </span>
                              </div>

                              <div className="space-y-3">
                                {week.contents.map((content) => (
                                  <div
                                    key={content.id}
                                    onClick={() => {
                                      onSelectContent(content);
                                      onOpenFeedbackModal();
                                    }}
                                    className="flex items-center justify-between p-4 rounded-2xl bg-[#F8FAFC] border border-[#F1F5F9] hover:bg-white hover:border-[#2563EB] hover:shadow-md transition-all cursor-pointer group"
                                  >
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                      <div
                                        className={`w-10 h-10 flex-shrink-0 rounded-2xl flex items-center justify-center font-black text-xs text-white ${
                                          content.format === 'Reel' || content.format === 'TikTok'
                                            ? 'bg-gradient-to-br from-purple-500 to-indigo-600'
                                            : content.format === 'YouTube' || content.format === 'Video Horizontal'
                                              ? 'bg-gradient-to-br from-rose-500 to-red-600'
                                              : content.format === 'Carrusel'
                                                ? 'bg-gradient-to-br from-blue-500 to-blue-700'
                                                : 'bg-slate-500'
                                        }`}
                                      >
                                        {content.format === 'YouTube' || content.format === 'Video Horizontal' ? 'YT' : content.format[0]}
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-sm font-extrabold text-[#1E293B] truncate leading-tight group-hover:text-blue-600 transition-colors">
                                          {content.title}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                          <span className="text-[8px] text-[#64748B] font-black uppercase tracking-widest">
                                            {content.format}
                                          </span>
                                          <span className="text-[8px] text-[#64748B] opacity-50">•</span>
                                          <span
                                            className={`text-[8px] px-2 py-0.5 rounded-full text-[8px] font-black uppercase ${getStatusColor(
                                              content.status
                                            )}`}
                                          >
                                            {content.status}
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    <div className="text-right flex flex-col items-end gap-1 ml-4 shrink-0">
                                      {(() => {
                                        const countdownValue = getCountdown(content.publishDate, content.status);
                                        if (!countdownValue) return null;
                                        return (
                                          <span
                                            className={`text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${
                                              countdownValue === 'Vencido'
                                                ? 'bg-red-50 text-red-600 border border-red-100'
                                                : 'bg-slate-100 text-[#64748B]'
                                            }`}
                                          >
                                            {countdownValue === 'Vencido'
                                              ? 'Vencido'
                                              : countdownValue
                                                  .replace('Faltan ', '')
                                                  .replace('días', 'd')
                                                  .replace('día', 'd')}
                                          </span>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                ))}

                                {week.contents.length === 0 && (
                                  <div className="py-8 text-center text-xs text-slate-400 italic bg-slate-50/50 rounded-2xl border border-dashed border-slate-100/50">
                                    Sin piezas para mostrar
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 mt-4">
          {filteredContents.map((content) => (
            <div
              key={content.id}
              onClick={() => onSelectContent(content)}
              className="bg-white p-4 sm:p-6 rounded-3xl sm:rounded-[32px] border border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 hover:border-[#2563EB] transition-all cursor-pointer group shadow-sm"
            >
              <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
                <div
                  className={`w-16 h-16 rounded-[24px] flex items-center justify-center font-black text-lg text-white shadow-lg shrink-0 ${
                    content.format === 'Reel' || content.format === 'TikTok'
                      ? 'bg-gradient-to-br from-purple-500 to-indigo-600 shadow-purple-100'
                      : content.format === 'YouTube' || content.format === 'Video Horizontal'
                        ? 'bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-100'
                        : content.format === 'Carrusel'
                          ? 'bg-gradient-to-br from-blue-500 to-blue-700 shadow-blue-100'
                          : 'bg-slate-500 shadow-slate-100'
                  }`}
                >
                  {content.format === 'YouTube' || content.format === 'Video Horizontal' ? 'YT' : content.format[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 mb-3">
                    <h4 className="font-black text-xl text-[#0F172A] italic uppercase tracking-tighter leading-none">
                      {content.title}{' '}
                      {isDesigner && content.format === 'Reel' && (
                        <span className="text-[10px] text-[#2563EB] bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100 font-black uppercase whitespace-nowrap">
                          Portada Requerida
                        </span>
                      )}
                    </h4>
                    <span
                      className={`text-[10px] px-3 py-1 rounded-full font-black uppercase tracking-widest shadow-sm ${getStatusColor(
                        content.status
                      )}`}
                    >
                      {content.status === 'Review' ? 'Revisar' : content.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 text-[10px] font-black uppercase tracking-widest text-[#64748B]">
                    <span className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-100">
                      <Layers size={14} className="text-slate-400" /> {content.sprintName}
                    </span>
                    {(() => {
                      const countdown = getCountdown(content.deliveryDate, content.status);
                      return (
                        <span
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border ${
                            countdown === 'Vencido'
                              ? 'bg-red-50 text-red-600 border-red-100'
                              : 'bg-blue-50 text-[#2563EB] border-blue-100'
                          }`}
                        >
                          <Clock size={14} />{' '}
                          {countdown ? `${countdown.replace('Faltan ', '').replace(' días', 'd').replace(' día', 'd')}` : '---'}
                        </span>
                      );
                    })()}
                    <span className="bg-[#0F172A] text-white px-2.5 py-1.5 rounded-xl border border-slate-100">
                      {content.format}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-6 border-t sm:border-t-0 pt-4 sm:pt-0">
                <div className="text-center md:text-right md:mr-4">
                  <p className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-1 italic">
                    Instrucciones
                  </p>
                  <p
                    className={`text-xs font-black uppercase ${
                      content.descriptionCopy ? 'text-[#0F172A]' : 'text-amber-600'
                    } italic`}
                  >
                    {(() => {
                      if (content.status === 'Pendiente') return 'Esperando los crudos';
                      if (content.status === 'Revisar') return 'Esperando revisión cliente';
                      if (content.status === 'Modificando') return 'Esperando terminar cambios';
                      if (content.status === 'En Edición') return 'En edición de video';
                      if (content.status === 'Review') return 'En revisión interna';
                      if (content.status === 'Aprobado') return 'Listo para publicar';
                      if (content.status === 'Publicado') return 'Publicado';
                      if (content.status === 'Crudo') return 'Crudos cargados';
                      if (content.status === 'Hecho') return 'Finalizado';
                      return content.descriptionCopy ? 'Listas para Acción' : 'Pendientes Admin';
                    })()}
                  </p>
                </div>
                {isPublisher ? (
                  content.status === 'Aprobado' || content.status === 'Publicado' ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onMarkAsPublished(content.id);
                      }}
                      disabled={content.status === 'Publicado'}
                      className={`px-8 py-4 rounded-[20px] text-[10px] font-black uppercase tracking-widest transition-all shadow-xl shadow-slate-100 italic ${
                        content.status === 'Publicado'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-[#0F172A] text-white hover:bg-blue-600'
                      }`}
                    >
                      {content.status === 'Publicado' ? 'PUBLICADO' : 'PUBLICAR AHORA'}
                    </button>
                  ) : (
                    <div className="flex flex-col items-stretch">
                      {(() => {
                        const pubDate = content.publishDate ? new Date(content.publishDate + 'T12:00:00') : new Date();
                        const daysSincePub = Math.floor((new Date().getTime() - pubDate.getTime()) / (1000 * 3600 * 24));
                        const canSubmitStats = daysSincePub >= 10;
                        return (
                          <button
                            disabled={!canSubmitStats}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectContent(content);
                            }}
                            className={`px-8 py-4 rounded-[20px] text-[10px] font-black uppercase tracking-widest transition-all italic ${
                              canSubmitStats
                                ? 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-xl shadow-emerald-100'
                                : 'bg-emerald-50 text-emerald-600 border border-emerald-100 cursor-not-allowed'
                            }`}
                          >
                            {canSubmitStats ? 'SUBIR MÉTRICAS' : `PUBLICADO (${10 - daysSincePub}D P/ MÉTRICAS)`}
                          </button>
                        );
                      })()}
                    </div>
                  )
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectContent(content);
                    }}
                    className="bg-[#0F172A] text-white px-8 py-4 rounded-[20px] text-[10px] font-black uppercase tracking-widest hover:bg-[#2563EB] transition-all shadow-xl shadow-slate-900/10 italic"
                  >
                    CARGAR AVANCE
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
};
