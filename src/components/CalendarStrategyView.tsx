import React, { Suspense, lazy, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Kanban,
  Layers,
  ListTree,
  Palette,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { toast } from 'sonner';
import { CalendarContent, CalendarSprint, Client, Quarter, StoryItem, User } from '../types';
import { DraggableContent, DroppableWeek, SortableSprintCard, getCountdown } from './CalendarPrimitives';
import { orderSprintsByCompletion } from '../lib/campaignUtils';

const ContentCalendar = lazy(() =>
  import('./ContentCalendar').then((m) => ({ default: m.ContentCalendar }))
);
const ContentKanban = lazy(() =>
  import('./ContentKanban').then((m) => ({ default: m.ContentKanban }))
);
const StoryProposalSection = lazy(() =>
  import('./StoryProposalSection').then((m) => ({ default: m.StoryProposalSection }))
);

interface CalendarStrategyViewProps {
  activeQuarter: Quarter;
  activeClientId: string | null;
  clients: Client[];
  selectedClientObj: Client | null;
  users: User[];
  currentUser: User;
  isAdmin: boolean;
  isDirector: boolean;
  isEditor: boolean;
  isDesigner: boolean;
  isPublisher: boolean;
  isClient: boolean;
  sprints: CalendarSprint[];
  visibleSprints: CalendarSprint[];
  collapsedSprints: string[];
  setCollapsedSprints: React.Dispatch<React.SetStateAction<string[]>>;
  calendarViewMode: 'weeks' | 'calendar' | 'kanban';
  setCalendarViewMode: (mode: 'weeks' | 'calendar' | 'kanban') => void;
  calendarSearchQuery: string;
  setCalendarSearchQuery: (q: string) => void;
  onSyncCampaignSprints: (nextSprints: CalendarSprint[]) => void;
  onUpdateContentDate: (contentId: string, newDate: string) => void;
  onUpdateContentField: (
    contentId: string,
    field: keyof CalendarContent,
    value: string | number | boolean | null
  ) => void;
  onUpdateSprintField: (
    sprintId: string,
    field: 'name' | 'goal' | 'startDate' | 'endDate' | 'status',
    value: string
  ) => void;
  onUpdateStoriesForSprint: (
    sprintId: string,
    stories: StoryItem[],
    status?: 'Draft' | 'Sent' | 'Approved' | 'Review'
  ) => void;
  onSelectContent: (content: CalendarContent) => void;
  onOpenAddingToWeek: (target: { sprintId: string; weekNumber: number }) => void;
  onRequestDeleteContent: (target: {
    sprintId: string;
    weekNumber: number;
    contentId: string;
  }) => void;
  onRequestDeleteSprint: (sprintId: string) => void;
  onOpenTemplateModal: () => void;
  onOpenImportModal: () => void;
}

export const CalendarStrategyView: React.FC<CalendarStrategyViewProps> = ({
  activeQuarter,
  activeClientId,
  clients,
  selectedClientObj,
  users,
  currentUser,
  isAdmin,
  isDirector,
  isEditor,
  isDesigner,
  isPublisher,
  isClient,
  sprints,
  visibleSprints,
  collapsedSprints,
  setCollapsedSprints,
  calendarViewMode,
  setCalendarViewMode,
  calendarSearchQuery,
  setCalendarSearchQuery,
  onSyncCampaignSprints,
  onUpdateContentDate,
  onUpdateContentField,
  onUpdateSprintField,
  onUpdateStoriesForSprint,
  onSelectContent,
  onOpenAddingToWeek,
  onRequestDeleteContent,
  onRequestDeleteSprint,
  onOpenTemplateModal,
  onOpenImportModal,
}) => {
  const [editingSprintId, setEditingSprintId] = useState<string | null>(null);
  const [editingSprintGoalId, setEditingSprintGoalId] = useState<string | null>(null);
  const [tempSprintName, setTempSprintName] = useState('');
  const [tempSprintGoal, setTempSprintGoal] = useState('');
  const [isReorderingSprints, setIsReorderingSprints] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleSprintDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const ordered = orderSprintsByCompletion(sprints);
      const oldIndex = ordered.findIndex((s) => s.id === active.id);
      const newIndex = ordered.findIndex((s) => s.id === over.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        const nextSprints = orderSprintsByCompletion(arrayMove(ordered, oldIndex, newIndex) as CalendarSprint[]);
        onSyncCampaignSprints(nextSprints);
      }
    }
  };

  return (
    <>
      <motion.div
        key="calendar-tab"
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 20 }}
        className="space-y-10 pb-20"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-12">
          <div className="flex-1">
            <h3 className="text-3xl font-black text-[#0F172A] tracking-tighter uppercase italic leading-none mb-1">
              Estrategia de <span className="text-blue-600">Contenidos</span>
            </h3>
            <p className="text-xs font-black text-[#64748B] uppercase tracking-[0.2em] italic">
              Organización del Trimestre {activeQuarter}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 w-full lg:w-auto">
            <div className="flex flex-wrap sm:flex-nowrap p-1 bg-slate-100 rounded-2xl border border-slate-200 w-full sm:w-auto">
              <button
                onClick={() => setCalendarViewMode('weeks')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                  calendarViewMode === 'weeks'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Layers size={14} /> Sprints
              </button>
              <button
                onClick={() => setCalendarViewMode('calendar')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                  calendarViewMode === 'calendar'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Calendar size={14} /> Calendario
              </button>
              <button
                onClick={() => setCalendarViewMode('kanban')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                  calendarViewMode === 'kanban'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Kanban size={14} /> Kanban
              </button>
            </div>
            {currentUser.role === 'admin' && (
              <div className="flex items-center gap-2.5 sm:gap-3">
                <button
                  onClick={onOpenTemplateModal}
                  className="flex-1 sm:flex-none bg-purple-600 text-white px-4 sm:px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-purple-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-purple-200"
                >
                  <Table2 size={14} />
                  Modelo
                </button>
                <button
                  onClick={onOpenImportModal}
                  className="flex-1 sm:flex-none bg-emerald-600 text-white px-4 sm:px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-200"
                >
                  <Upload size={14} />
                  Importar
                </button>
              </div>
            )}
          </div>
        </div>

        <Suspense fallback={null}>
          {calendarViewMode === 'calendar' ? (
            <ContentCalendar
              sprints={visibleSprints}
              onOpenContent={onSelectContent}
              onUpdateContentDate={onUpdateContentDate}
              view="calendar"
              activeQuarter={activeQuarter}
              users={users}
              clientName={selectedClientObj?.fantasyName || selectedClientObj?.name}
            />
          ) : calendarViewMode === 'kanban' ? (
            <ContentKanban
              sprints={visibleSprints}
              onOpenContent={onSelectContent}
              onUpdateContentSprint={(contentId, targetSprintId) => {
                let sourceContent: CalendarContent | null = null;
                sprints.forEach((s) => {
                  s.weeks.forEach((w) => {
                    const found = w.contents.find((c) => c.id === contentId);
                    if (found) sourceContent = found;
                  });
                });
                if (!sourceContent) return;

                const nextSprints = sprints.map((s) => {
                  const cleanedWeeks = s.weeks.map((w) => ({
                    ...w,
                    contents: w.contents.filter((c) => c.id !== contentId),
                  }));
                  if (s.id === targetSprintId) {
                    if (cleanedWeeks.length === 0) {
                      cleanedWeeks.push({ weekNumber: 1, contents: [sourceContent!] });
                    } else {
                      cleanedWeeks[0] = {
                        ...cleanedWeeks[0],
                        contents: [...cleanedWeeks[0].contents, sourceContent!],
                      };
                    }
                  }
                  return { ...s, weeks: cleanedWeeks };
                });
                onSyncCampaignSprints(nextSprints);
                toast.success('Contenido movido de sprint');
              }}
              onUpdateContentStatus={(contentId, newStatus) => {
                onUpdateContentField(contentId, 'status', newStatus);
              }}
              onAddContentToSprint={(sprintId) => {
                onOpenAddingToWeek({ sprintId, weekNumber: 1 });
              }}
              searchQuery={calendarSearchQuery}
              isDirector={isDirector}
              isAdmin={currentUser.role === 'admin'}
            />
          ) : (
            <>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[32px] border-2 border-slate-100 shadow-sm mb-8 sm:mb-12">
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center overflow-hidden shadow-inner shrink-0">
                    {(selectedClientObj?.logo || clients.find((c) => c.id === activeClientId)?.logo) ? (
                      <img
                        src={selectedClientObj?.logo || clients.find((c) => c.id === activeClientId)?.logo}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Users size={24} className="text-[#2563EB]" />
                    )}
                  </div>
                  <div className="min-w-0 overflow-hidden">
                    <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-1">
                      Campaña Estratégica Activa
                    </p>
                    <h4 className="text-base sm:text-lg md:text-xl font-black text-[#0F172A] uppercase italic leading-none truncate">
                      {selectedClientObj?.name || clients.find((c) => c.id === activeClientId)?.name || 'Sin Selección'}
                    </h4>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 shrink-0">
                  <button
                    onClick={() => {
                      const nextSprintNum = sprints.length + 1;
                      const clientKey = selectedClientObj?.id || activeClientId || 'client';
                      const newSprintId = `sprint_${clientKey}_${Date.now()}`;
                      const newSprint: CalendarSprint = {
                        id: newSprintId,
                        name: `Sprint ${nextSprintNum}: Nuevo Objetivo`,
                        goal: 'Definir objetivo estratégico',
                        weeks: [
                          { weekNumber: nextSprintNum * 2 - 1, contents: [] },
                          { weekNumber: nextSprintNum * 2, contents: [] },
                        ],
                      };
                      onSyncCampaignSprints(orderSprintsByCompletion([...sprints, newSprint]));
                    }}
                    className="flex-1 sm:flex-none justify-center bg-[#0F172A] text-white px-5 sm:px-8 py-3.5 sm:py-4 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] hover:scale-105 transition-all flex items-center gap-2 shadow-xl shadow-slate-200"
                  >
                    <Plus size={14} />
                    Nuevo Sprint
                  </button>
                  <button
                    onClick={() => setIsReorderingSprints(true)}
                    className="flex-1 sm:flex-none justify-center bg-blue-600 text-white px-5 sm:px-8 py-3.5 sm:py-4 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] hover:scale-105 transition-all flex items-center gap-2 shadow-xl shadow-blue-200"
                  >
                    <ListTree size={14} />
                    Reordenar Sprints
                  </button>
                </div>
              </div>

              <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[32px] border-2 border-slate-100 shadow-sm mb-8 sm:mb-12 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
                <div className="flex-1">
                  <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-1">
                    Filtrar Calendario
                  </p>
                  <h4 className="text-lg md:text-xl font-black text-[#0F172A] uppercase italic leading-none">
                    Buscar por Título
                  </h4>
                  <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider font-bold">
                    Encuentra piezas de contenido y sprints en tiempo real
                  </p>
                </div>
                <div className="relative flex-1 max-w-xl w-full">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    type="text"
                    placeholder="ESCRIBE EL TÍTULO DEL CONTENIDO..."
                    value={calendarSearchQuery}
                    onChange={(e) => setCalendarSearchQuery(e.target.value)}
                    className="w-full bg-slate-50 hover:bg-slate-100/50 border-2 border-slate-100 focus:border-blue-500 rounded-2xl pl-12 pr-10 py-3.5 text-xs font-black uppercase text-[#0F172A] placeholder-slate-400 focus:outline-none transition-all duration-300"
                  />
                  {calendarSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setCalendarSearchQuery('')}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 font-extrabold text-sm transition-colors"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-16">
                {visibleSprints.map((sprint, sIndex) => {
                  const isCompletedSprint = sprint.status === 'Completado';
                  const isFirstCompletedSprint =
                    isCompletedSprint && (sIndex === 0 || visibleSprints[sIndex - 1]?.status !== 'Completado');
                  const completedSprintsCount = isFirstCompletedSprint
                    ? visibleSprints.filter((s) => s.status === 'Completado').length
                    : 0;
                  const isCollapsed = collapsedSprints.includes(sprint.id);
                  const toggleCollapse = () => {
                    if (isCollapsed) {
                      setCollapsedSprints((prev) => prev.filter((id) => id !== sprint.id));
                    } else {
                      setCollapsedSprints((prev) => [...prev, sprint.id]);
                    }
                  };

                  return (
                    <React.Fragment key={sprint.id}>
                      {isFirstCompletedSprint && (
                        <div className="flex items-center gap-4 pt-4">
                          <div className="h-px flex-1 bg-emerald-200/80" />
                          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black uppercase tracking-[0.2em] italic shrink-0">
                            <CheckCircle2 size={13} />
                            Sprints Completados ({completedSprintsCount})
                          </div>
                          <div className="h-px flex-1 bg-emerald-200/80" />
                        </div>
                      )}
                    <div id={sprint.id} className={`relative group/sprint transition-opacity ${isCompletedSprint ? 'opacity-85 hover:opacity-100' : ''}`}>
                      <div className="flex items-start sm:items-center justify-between gap-2 mb-6">
                        <div className="flex items-start sm:items-center gap-3 sm:gap-4 flex-1 min-w-0">
                          <button
                            onClick={toggleCollapse}
                            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center text-white font-bold text-lg hover:scale-110 transition-transform shadow-lg shadow-slate-200 cursor-pointer shrink-0 ${
                              isCompletedSprint
                                ? 'bg-emerald-600'
                                : isCollapsed
                                  ? 'bg-blue-600'
                                  : 'bg-[#0F172A]'
                            }`}
                            title={isCollapsed ? 'Expandir Sprint' : 'Comprimir Sprint'}
                          >
                            {isCollapsed ? <ChevronDown size={20} /> : sIndex + 1}
                          </button>
                          <div className="flex-1 min-w-0">
                            {editingSprintId === sprint.id ? (
                              <input
                                autoFocus
                                value={tempSprintName}
                                onChange={(e) => setTempSprintName(e.target.value)}
                                onBlur={() => {
                                  if (tempSprintName.trim()) {
                                    onUpdateSprintField(sprint.id, 'name', tempSprintName);
                                  }
                                  setEditingSprintId(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    if (tempSprintName.trim()) {
                                      onUpdateSprintField(sprint.id, 'name', tempSprintName);
                                    }
                                    setEditingSprintId(null);
                                  }
                                  if (e.key === 'Escape') setEditingSprintId(null);
                                }}
                                className="text-lg font-bold text-[#0F172A] bg-[#F1F5F9] border-none outline-none rounded px-2 py-1 w-full mb-1"
                              />
                            ) : (
                              <h4
                                className="text-lg font-bold text-[#0F172A] cursor-pointer hover:text-[#2563EB] transition-colors flex items-center gap-2 group/title"
                                onClick={() => {
                                  if (isDirector || currentUser.role === 'cm') {
                                    setEditingSprintId(sprint.id);
                                    setTempSprintName(sprint.name);
                                  }
                                }}
                              >
                                {sprint.name}
                                {(isDirector || currentUser.role === 'cm') && (
                                  <Palette size={14} className="opacity-0 group-hover/title:opacity-100 transition-opacity" />
                                )}
                              </h4>
                            )}

                            <div className="flex flex-col gap-2 mt-1">
                              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                                {editingSprintGoalId === sprint.id ? (
                                  <input
                                    autoFocus
                                    value={tempSprintGoal}
                                    onChange={(e) => setTempSprintGoal(e.target.value)}
                                    onBlur={() => {
                                      if (tempSprintGoal.trim()) {
                                        onUpdateSprintField(sprint.id, 'goal', tempSprintGoal);
                                      }
                                      setEditingSprintGoalId(null);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        if (tempSprintGoal.trim()) {
                                          onUpdateSprintField(sprint.id, 'goal', tempSprintGoal);
                                        }
                                        setEditingSprintGoalId(null);
                                      }
                                      if (e.key === 'Escape') setEditingSprintGoalId(null);
                                    }}
                                    className="text-xs font-semibold text-blue-600 bg-blue-50 border-none outline-none rounded px-2 w-full max-w-md uppercase tracking-widest py-1"
                                  />
                                ) : (
                                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                                    <p
                                      className="text-xs font-semibold text-blue-600 uppercase tracking-widest cursor-pointer hover:text-[#0F172A] transition-colors flex items-center gap-2 group/goal"
                                      onClick={() => {
                                        if (isAdmin) {
                                          setEditingSprintGoalId(sprint.id);
                                          setTempSprintGoal(sprint.goal);
                                        }
                                      }}
                                    >
                                      Objetivo: {sprint.goal}
                                      {(isDirector || currentUser.role === 'cm') && (
                                        <Palette
                                          size={12}
                                          className="opacity-0 group-hover/goal:opacity-100 transition-opacity"
                                        />
                                      )}
                                    </p>

                                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                                      <div
                                        className={`flex items-center gap-1.5 p-1 px-2.5 rounded-xl border transition-colors ${
                                          isDirector || currentUser.role === 'cm'
                                            ? 'bg-slate-100/80 border-slate-200/50 hover:bg-slate-100'
                                            : 'bg-slate-50/50 border-slate-200/30'
                                        }`}
                                      >
                                        <Calendar size={10} className="text-slate-400" />
                                        <div className="flex items-center gap-1">
                                          {isDirector || currentUser.role === 'cm' ? (
                                            <>
                                              <input
                                                type="date"
                                                value={sprint.startDate || ''}
                                                onChange={(e) =>
                                                  onUpdateSprintField(sprint.id, 'startDate', e.target.value)
                                                }
                                                className="text-[9px] font-bold text-slate-600 bg-transparent border-none outline-none w-20 p-0 cursor-pointer"
                                              />
                                              <span className="text-[9px] font-bold text-slate-400">→</span>
                                              <input
                                                type="date"
                                                value={sprint.endDate || ''}
                                                onChange={(e) =>
                                                  onUpdateSprintField(sprint.id, 'endDate', e.target.value)
                                                }
                                                className="text-[9px] font-bold text-slate-600 bg-transparent border-none outline-none w-20 p-0 cursor-pointer"
                                              />
                                            </>
                                          ) : (
                                            <span className="text-[9px] font-bold text-slate-500">
                                              {sprint.startDate || 'S/D'} → {sprint.endDate || 'S/D'}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        {(() => {
                                          const countdownValue = getCountdown(sprint.endDate, sprint.status as any);
                                          if (!countdownValue) return null;
                                          return (
                                            <div
                                              className={`flex items-center gap-1 px-3 py-1 rounded-full border w-fit ${
                                                countdownValue === 'Vencido'
                                                  ? 'bg-red-50 text-red-600 border-red-100'
                                                  : countdownValue === 'Hoy' || countdownValue === 'Mañana'
                                                    ? 'bg-amber-50 text-amber-600 border-amber-100'
                                                    : 'bg-emerald-50 text-emerald-600 border-emerald-100'
                                              }`}
                                            >
                                              <Clock size={10} />
                                              <span className="text-[9px] font-black uppercase tracking-wider">
                                                {countdownValue === 'Vencido'
                                                  ? 'Sprint Vencido'
                                                  : `Días restantes: ${countdownValue.replace('Faltan ', '')}`}
                                              </span>
                                            </div>
                                          );
                                        })()}
                                        <select
                                          value={sprint.status || 'En Progreso'}
                                          onChange={(e) => onUpdateSprintField(sprint.id, 'status', e.target.value)}
                                          disabled={!(isAdmin || isDirector || currentUser.role === 'cm')}
                                          className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border outline-none cursor-pointer appearance-none text-center ${
                                            sprint.status === 'Completado'
                                              ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                                              : 'bg-slate-100 text-slate-500 border-slate-200'
                                          }`}
                                        >
                                          <option value="En Progreso">En Progreso</option>
                                          <option value="Completado">Completado</option>
                                        </select>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {(isDirector || currentUser.role === 'cm') && (
                          <button
                            onClick={() => onRequestDeleteSprint(sprint.id)}
                            className="p-2.5 sm:p-3 text-[#94A3B8] hover:text-red-500 transition-all rounded-xl hover:bg-red-50 opacity-100 md:opacity-0 md:group-hover:opacity-100 shrink-0"
                            title="Eliminar Sprint"
                          >
                            <Trash2 size={20} />
                          </button>
                        )}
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
                              <StoryProposalSection
                                stories={sprint.storyProposals}
                                status={sprint.storiesStatus}
                                isAdmin={isAdmin}
                                isClient={isClient}
                                isDesigner={isDesigner}
                                isPublisher={isPublisher}
                                onUpdateStories={(stories, status) =>
                                  onUpdateStoriesForSprint(sprint.id, stories, status)
                                }
                              />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                              {sprint.weeks.map((week) => (
                                <DroppableWeek
                                  key={week.weekNumber}
                                  id={`week-${sprint.id}-${week.weekNumber}`}
                                  className="bg-white rounded-2xl border border-[#E2E8F0] p-6 table-shadow group hover:border-[#2563EB] transition-all"
                                >
                                  <div className="flex items-center justify-between mb-6">
                                    <span className="text-sm font-bold text-[#0F172A]">Semana {week.weekNumber}</span>
                                    <span className="text-[10px] font-bold text-[#64748B] uppercase bg-[#F8FAFC] px-2 py-1 rounded">
                                      {week.contents.length} Piezas
                                    </span>
                                  </div>

                                  <div className="space-y-3">
                                    <div className="pt-4 space-y-3">
                                      {(() => {
                                        const seenIds = new Set<string>();
                                        const uniqueWeekContents = week.contents.filter((c) => {
                                          if (!c?.id || seenIds.has(c.id)) return false;
                                          seenIds.add(c.id);
                                          return true;
                                        });
                                        return (
                                          <SortableContext
                                            items={uniqueWeekContents.map((c) => c.id)}
                                            strategy={verticalListSortingStrategy}
                                          >
                                            {uniqueWeekContents.map((content) => (
                                              <DraggableContent
                                                key={content.id}
                                                id={content.id}
                                                content={content}
                                                isAdmin={isEditor || isDesigner || isPublisher || isClient}
                                                onUpdateStatus={(newStatus) =>
                                                  onUpdateContentField(content.id, 'status', newStatus)
                                                }
                                                onClick={() => onSelectContent(content)}
                                                viewType="calendar"
                                                onDelete={(e) => {
                                                  e.stopPropagation();
                                                  onRequestDeleteContent({
                                                    sprintId: sprint.id,
                                                    weekNumber: week.weekNumber,
                                                    contentId: content.id,
                                                  });
                                                }}
                                              />
                                            ))}
                                          </SortableContext>
                                        );
                                      })()}

                                      {week.contents.length < 7 && (
                                        <button
                                          onClick={() =>
                                            onOpenAddingToWeek({
                                              sprintId: sprint.id,
                                              weekNumber: week.weekNumber,
                                            })
                                          }
                                          className="w-full py-3 border-2 border-dashed border-[#E2E8F0] rounded-xl flex items-center justify-center gap-2 text-[#64748B] hover:border-[#2563EB] hover:text-[#2563EB] hover:bg-blue-50/30 transition-all text-xs font-bold"
                                        >
                                          <Plus size={14} />
                                          Agregar Contenido ({week.contents.length}/7)
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </DroppableWeek>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    </React.Fragment>
                  );
                })}
              </div>
            </>
          )}
        </Suspense>
      </motion.div>

      <AnimatePresence>
        {isReorderingSprints && (
          <div className="fixed inset-0 z-[70] bg-[#0F172A]/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-2xl rounded-3xl sm:rounded-[40px] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none mb-1 truncate">
                    Organizar Estrategia
                  </h3>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">
                    Reordena o gestiona los sprints de la campaña
                  </p>
                </div>
                <button
                  onClick={() => setIsReorderingSprints(false)}
                  className="p-2.5 sm:p-3 bg-slate-100 rounded-full hover:bg-slate-200 transition-all shrink-0"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 custom-scrollbar">
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleSprintDragEnd}>
                  <SortableContext
                    items={visibleSprints.map((s) => s.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-4">
                      {visibleSprints.map((sprint) => (
                        <SortableSprintCard
                          key={sprint.id}
                          sprint={sprint}
                          onView={() => {
                            setIsReorderingSprints(false);
                            setCollapsedSprints((prev) => prev.filter((id) => id !== sprint.id));
                            setTimeout(() => {
                              const element = document.getElementById(sprint.id);
                              if (element) {
                                element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }
                            }, 100);
                          }}
                          onDelete={() => onRequestDeleteSprint(sprint.id)}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
