import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  X,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Search
} from 'lucide-react';
import { CalendarContent, CalendarSprint, User } from '../types';
import { getStatusColor } from '../lib/statusStyles';

interface ContentCalendarProps {
  sprints: CalendarSprint[];
  onOpenContent: (content: CalendarContent) => void;
  onUpdateContentDate: (contentId: string, newDate: string) => void;
  view?: 'calendar' | 'publicador';
  activeQuarter?: string;
  users?: User[];
  clientName?: string;
}

const getQuarterMonths = (quarter: string) => {
  switch (quarter) {
    case 'Q1':
      return [{ name: 'Enero', index: 0 }, { name: 'Febrero', index: 1 }, { name: 'Marzo', index: 2 }];
    case 'Q2':
      return [{ name: 'Abril', index: 3 }, { name: 'Mayo', index: 4 }, { name: 'Junio', index: 5 }];
    case 'Q3':
      return [{ name: 'Julio', index: 6 }, { name: 'Agosto', index: 7 }, { name: 'Septiembre', index: 8 }];
    case 'Q4':
      return [{ name: 'Octubre', index: 9 }, { name: 'Noviembre', index: 10 }, { name: 'Diciembre', index: 11 }];
    default:
      return [{ name: 'Enero', index: 0 }, { name: 'Febrero', index: 1 }, { name: 'Marzo', index: 2 }];
  }
};

const parseStrictDate = (dateString?: string): Date | null => {
  if (!dateString || typeof dateString !== 'string') return null;
  const trimmed = dateString.trim();
  if (!trimmed) return null;

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    const parsed = new Date(y, m - 1, d);
    if (
      !isNaN(parsed.getTime()) &&
      parsed.getFullYear() === y &&
      parsed.getMonth() === m - 1 &&
      parsed.getDate() === d
    ) {
      parsed.setHours(0, 0, 0, 0);
      return parsed;
    }
    return null;
  }

  const dmyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    const parsed = new Date(y, m - 1, d);
    if (
      !isNaN(parsed.getTime()) &&
      parsed.getFullYear() === y &&
      parsed.getMonth() === m - 1 &&
      parsed.getDate() === d
    ) {
      parsed.setHours(0, 0, 0, 0);
      return parsed;
    }
    return null;
  }

  return null;
};

const formatDateKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDisplayDate = (dateString?: string) => {
  const parsed = parseStrictDate(dateString);
  if (!parsed) return null;
  return `${String(parsed.getDate()).padStart(2, '0')}/${String(parsed.getMonth() + 1).padStart(2, '0')}`;
};

// High-contrast alternating colors matching Prioridades calendar
const SPRINT_PALETTE = [
  {
    bgClass: 'bg-amber-50/90 border-amber-500 text-amber-950 font-semibold shadow-xs',
    badgeClass: 'bg-amber-600 text-white'
  },
  {
    bgClass: 'bg-blue-50/90 border-blue-500 text-blue-950 font-semibold shadow-xs',
    badgeClass: 'bg-blue-600 text-white'
  },
  {
    bgClass: 'bg-emerald-50/90 border-emerald-500 text-emerald-950 font-semibold shadow-xs',
    badgeClass: 'bg-emerald-600 text-white'
  },
  {
    bgClass: 'bg-rose-50/90 border-rose-500 text-rose-950 font-semibold shadow-xs',
    badgeClass: 'bg-rose-600 text-white'
  },
  {
    bgClass: 'bg-purple-50/90 border-purple-500 text-purple-950 font-semibold shadow-xs',
    badgeClass: 'bg-purple-600 text-white'
  },
  {
    bgClass: 'bg-orange-50/90 border-orange-500 text-orange-950 font-semibold shadow-xs',
    badgeClass: 'bg-orange-600 text-white'
  },
  {
    bgClass: 'bg-cyan-50/90 border-cyan-500 text-cyan-950 font-semibold shadow-xs',
    badgeClass: 'bg-cyan-600 text-white'
  },
  {
    bgClass: 'bg-fuchsia-50/90 border-fuchsia-500 text-fuchsia-950 font-semibold shadow-xs',
    badgeClass: 'bg-fuchsia-600 text-white'
  }
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Returns the UTC timestamp (midnight) for the Friday on or before `quarterFirstMonthIndex`.
 * All sprints are continuous 14-day blocks starting on Friday and ending on Thursday.
 */
const getQuarterAnchorFridayUTC = (year: number, quarterFirstMonthIndex: number): number => {
  const qStartUTC = Date.UTC(year, quarterFirstMonthIndex, 1);
  const dayOfWeek = new Date(qStartUTC).getUTCDay(); // 0=Sun .. 5=Fri .. 6=Sat
  const daysSinceFriday = (dayOfWeek - 5 + 7) % 7;
  return qStartUTC - daysSinceFriday * MS_PER_DAY;
};

const getSprintInfoForDate = (
  date: Date,
  anchorFridayUTC: number,
  isCurrentMonth: boolean
) => {
  const dateUTC = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.floor((dateUTC - anchorFridayUTC) / MS_PER_DAY);
  const sprintIndex = Math.floor(diffDays / 14);

  if (sprintIndex < 0) {
    return {
      sprintIndex,
      name: 'Sprint Anterior',
      sprintLabel: 'SP',
      bgClass: isCurrentMonth
        ? 'bg-slate-100/80 border-slate-400 text-slate-800 font-semibold'
        : 'bg-slate-50/40 border-slate-200 opacity-45 text-slate-400',
      badgeClass: 'bg-slate-500 text-white'
    };
  }

  const palette = SPRINT_PALETTE[sprintIndex % SPRINT_PALETTE.length];
  const sprintNumber = sprintIndex + 1;

  return {
    sprintIndex,
    name: `Sprint ${sprintNumber}`,
    sprintLabel: `S${sprintNumber}`,
    bgClass: isCurrentMonth ? palette.bgClass : `${palette.bgClass} opacity-45`,
    badgeClass: palette.badgeClass
  };
};

export const ContentCalendar: React.FC<ContentCalendarProps> = ({
  sprints = [],
  onOpenContent,
  view = 'calendar',
  activeQuarter = 'Q1',
  users = [],
  clientName
}) => {
  const currentYear = new Date().getFullYear();
  const currentSystemMonth = new Date().getMonth();
  const quarterMonths = useMemo(() => getQuarterMonths(activeQuarter), [activeQuarter]);

  const defaultMonthInQuarter = useMemo(() => {
    const match = quarterMonths.find(q => q.index === currentSystemMonth);
    return match ? match.index : quarterMonths[0].index;
  }, [quarterMonths, currentSystemMonth]);

  const [activeMonth, setActiveMonth] = useState<number>(defaultMonthInQuarter);
  const [searchTerm, setSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(true);
  const [showUnscheduled, setShowUnscheduled] = useState(false);
  const [selectedDayModal, setSelectedDayModal] = useState<{
    dateStr: string;
    sprintName: string;
    contents: { content: CalendarContent; sprintName: string }[];
  } | null>(null);

  useEffect(() => {
    setActiveMonth(defaultMonthInQuarter);
  }, [defaultMonthInQuarter]);

  const anchorFridayUTC = useMemo(
    () => getQuarterAnchorFridayUTC(currentYear, quarterMonths[0].index),
    [currentYear, quarterMonths]
  );

  // Flatten and filter contents from sprints/weeks
  const filteredContents = useMemo(() => {
    const items: { content: CalendarContent; sprintName: string }[] = [];
    const q = searchTerm.trim().toLowerCase();

    (sprints || []).forEach(sprint => {
      (sprint?.weeks || []).forEach(week => {
        (week?.contents || []).forEach(content => {
          if (q) {
            const matches =
              (content.title || '').toLowerCase().includes(q) ||
              (content.format || '').toLowerCase().includes(q) ||
              (content.status || '').toLowerCase().includes(q);
            if (!matches) return;
          }
          items.push({ content, sprintName: sprint.name || '' });
        });
      });
    });

    return items;
  }, [sprints, searchTerm]);

  // Group scheduled contents by date and track unscheduled ones
  const { deliveriesByDate, unscheduledContents } = useMemo(() => {
    const map = new Map<string, { content: CalendarContent; sprintName: string }[]>();
    const unscheduled: { content: CalendarContent; sprintName: string }[] = [];

    filteredContents.forEach(item => {
      const dateStr =
        view === 'publicador'
          ? item.content.publishDate || item.content.deliveryDate || item.content.sampleDate
          : item.content.deliveryDate || item.content.sampleDate || item.content.publishDate;
      const parsed = parseStrictDate(dateStr);
      if (parsed) {
        const key = formatDateKey(parsed);
        if (!map.has(key)) {
          map.set(key, []);
        }
        map.get(key)!.push(item);
      } else {
        unscheduled.push(item);
      }
    });

    return { deliveriesByDate: map, unscheduledContents: unscheduled };
  }, [filteredContents, view]);

  // Generate calendar weeks for the active month (Sunday to Saturday)
  const calendarWeeks = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, activeMonth, 1);
    const lastDayOfMonth = new Date(currentYear, activeMonth + 1, 0);

    const startOffset = firstDayOfMonth.getDay(); // 0 = Sunday, ..., 6 = Saturday
    const days: { date: Date; dateStr: string; dayNum: number; isCurrentMonth: boolean }[] = [];

    const prevMonthLastDay = new Date(currentYear, activeMonth, 0).getDate();
    for (let i = startOffset - 1; i >= 0; i--) {
      const date = new Date(currentYear, activeMonth - 1, prevMonthLastDay - i);
      days.push({ date, dateStr: formatDateKey(date), dayNum: date.getDate(), isCurrentMonth: false });
    }

    for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
      const date = new Date(currentYear, activeMonth, i);
      days.push({ date, dateStr: formatDateKey(date), dayNum: i, isCurrentMonth: true });
    }

    const remainder = days.length % 7;
    if (remainder > 0) {
      const needed = 7 - remainder;
      for (let i = 1; i <= needed; i++) {
        const date = new Date(currentYear, activeMonth + 1, i);
        days.push({ date, dateStr: formatDateKey(date), dayNum: i, isCurrentMonth: false });
      }
    }

    const weeks: typeof days[] = [];
    for (let i = 0; i < days.length; i += 7) {
      weeks.push(days.slice(i, i + 7));
    }

    return weeks;
  }, [currentYear, activeMonth]);

  const todayStr = formatDateKey(new Date());
  const activeMonthName = quarterMonths.find(q => q.index === activeMonth)?.name || 'Mes';
  const activeQuarterIdx = quarterMonths.findIndex(q => q.index === activeMonth);

  const handleStepCalendarMonth = (delta: -1 | 1) => {
    if (activeQuarterIdx === -1) return;
    const nextIdx = activeQuarterIdx + delta;
    if (nextIdx < 0 || nextIdx >= quarterMonths.length) return;
    setActiveMonth(quarterMonths[nextIdx].index);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header + Compact Quarter Month Tabs + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-black text-[#1E293B] uppercase tracking-tight italic">
            {view === 'calendar' ? 'Calendario de Contenidos' : 'Publicación de Contenidos'}
          </h2>
          <p className="text-xs md:text-sm text-[#64748B] mt-1 font-medium">
            {view === 'calendar'
              ? `Sprints continuos de Viernes a Jueves${clientName ? ` · ${clientName}` : ''}`
              : 'Panel de control y calendario de publicaciones'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* Compact 3-month quarter selector (no horizontal scroll on mobile) */}
          <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-slate-100 p-1 rounded-xl md:rounded-2xl shrink-0">
            {quarterMonths.map((qm) => (
              <button
                key={qm.index}
                type="button"
                onClick={() => setActiveMonth(qm.index)}
                className={`px-2 sm:px-4 py-2 rounded-lg md:rounded-xl text-[10px] sm:text-xs font-black uppercase tracking-tight sm:tracking-wider italic transition-all cursor-pointer whitespace-nowrap text-center ${
                  activeMonth === qm.index
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                {qm.name}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por título, formato..."
              className="w-full sm:w-56 bg-white border-2 border-[#E2E8F0] rounded-2xl pl-9 pr-4 py-2.5 text-xs font-bold text-[#1E293B] outline-none focus:border-blue-600 shadow-sm"
            />
          </div>
        </div>
      </div>

      {/* Collapsible Sprint Calendar Container (Same system as Prioridades) */}
      <div className="bg-white rounded-[32px] md:rounded-[40px] border-2 border-slate-100 overflow-hidden shadow-sm transition-all">
        {/* Accordion Header Bar */}
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="w-full px-5 py-4 md:px-7 md:py-5 flex items-center justify-between bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <CalendarIcon size={18} />
            </div>
            <div className="text-left">
              <h3 className="text-sm md:text-base font-black text-[#0F172A] uppercase tracking-tight italic">
                Calendario de Entregas Programadas ({activeMonthName})
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">
                Haz clic para {isOpen ? 'ocultar' : 'desplegar'} el calendario · Sprints continuos de Viernes a Jueves
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-slate-600 font-bold text-xs uppercase tracking-wider shrink-0">
            <span className="hidden sm:inline">{isOpen ? 'Comprimir' : 'Expandir'}</span>
            {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
        </button>

        {/* Accordion Body */}
        {isOpen && (
          <div className="p-3 sm:p-5 md:p-7 space-y-4 border-t border-slate-100 animate-in fade-in duration-200">
            {/* Month Step Navigation Bar */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 italic">
                {activeMonthName} {currentYear} · Sprints de Viernes a Jueves
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={activeQuarterIdx <= 0}
                  onClick={() => handleStepCalendarMonth(-1)}
                  className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-35 cursor-pointer"
                  title="Mes anterior del trimestre"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  disabled={activeQuarterIdx < 0 || activeQuarterIdx >= quarterMonths.length - 1}
                  onClick={() => handleStepCalendarMonth(1)}
                  className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-35 cursor-pointer"
                  title="Mes siguiente del trimestre"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>

            {/* Unified Calendar Table / Grid (Sunday to Saturday) */}
            <div className="space-y-2 sm:space-y-3">
              {/* Weekday headers */}
              <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center">
                {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => (
                  <div
                    key={d}
                    className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-wider sm:tracking-widest py-1"
                  >
                    {d}
                  </div>
                ))}
              </div>

              {/* Calendar Weeks Grid */}
              <div className="space-y-1 sm:space-y-2">
                {calendarWeeks.map((week, wIdx) => (
                  <div key={`week-${wIdx}`} className="grid grid-cols-7 gap-1 sm:gap-2">
                    {week.map(({ date, dateStr, dayNum, isCurrentMonth }) => {
                      const sprint = getSprintInfoForDate(date, anchorFridayUTC, isCurrentMonth);
                      const dayDeliveries = deliveriesByDate.get(dateStr) || [];
                      const isToday = dateStr === todayStr;
                      const hasDeliveries = dayDeliveries.length > 0;

                      return (
                        <div
                          key={dateStr}
                          onClick={() => {
                            if (hasDeliveries) {
                              setSelectedDayModal({
                                dateStr,
                                sprintName: sprint.name,
                                contents: dayDeliveries
                              });
                            }
                          }}
                          className={`min-h-[68px] sm:min-h-[110px] md:min-h-[130px] p-1 sm:p-2.5 rounded-xl sm:rounded-2xl border-2 transition-all flex flex-col justify-between overflow-hidden ${sprint.bgClass} ${
                            hasDeliveries ? 'cursor-pointer hover:shadow-md hover:brightness-95' : 'cursor-default'
                          } ${isToday ? 'ring-2 sm:ring-4 ring-blue-600/40' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-0.5 min-w-0">
                            <div className="flex items-center gap-0.5 sm:gap-1.5 min-w-0">
                              <span
                                className={`text-[10px] sm:text-xs font-black shrink-0 ${
                                  isToday
                                    ? 'bg-blue-600 text-white w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center'
                                    : ''
                                }`}
                              >
                                {dayNum}
                              </span>
                              {sprint.sprintLabel && (
                                <span
                                  className={`px-1 sm:px-1.5 py-0.5 rounded text-[7px] sm:text-[9px] font-black uppercase tracking-tight sm:tracking-wider shrink-0 ${sprint.badgeClass}`}
                                >
                                  {sprint.sprintLabel}
                                </span>
                              )}
                            </div>
                            {hasDeliveries && (
                              <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-slate-900 text-white shrink-0">
                                {dayDeliveries.length}
                              </span>
                            )}
                          </div>

                          <div className="my-0.5 sm:my-1.5 space-y-1 overflow-hidden">
                            {/* Mobile compact indicator */}
                            {hasDeliveries && (
                              <div className="sm:hidden flex items-center justify-center">
                                <span className="px-1.5 py-0.5 rounded-full text-[8px] font-black bg-slate-900 text-white">
                                  {dayDeliveries.length} {dayDeliveries.length === 1 ? 'ent.' : 'ents.'}
                                </span>
                              </div>
                            )}

                            {/* Desktop/tablet delivery chips */}
                            <div className="hidden sm:block space-y-1">
                              {dayDeliveries.slice(0, 2).map((item, idx) => (
                                <div
                                  key={`${item.content.id}-${idx}`}
                                  className="text-[10px] font-bold text-slate-900 bg-white border border-slate-300 px-1.5 py-1 rounded-lg truncate shadow-xs"
                                  title={item.content.title}
                                >
                                  <span className="text-blue-600 font-black">
                                    [{item.content.format || 'Video'}]
                                  </span>{' '}
                                  {item.content.title || 'Sin Título'}
                                </div>
                              ))}
                              {dayDeliveries.length > 2 && (
                                <div className="text-[9px] font-black text-slate-700 uppercase tracking-wider">
                                  +{dayDeliveries.length - 2} más...
                                </div>
                              )}
                            </div>
                          </div>

                          {hasDeliveries ? (
                            <div className="text-[8px] sm:text-[9px] font-black text-emerald-800 uppercase tracking-wider sm:tracking-widest text-right">
                              Ver →
                            </div>
                          ) : (
                            <div className="text-[8px] sm:text-[9px] text-slate-500 uppercase tracking-widest text-right">
                              {isCurrentMonth ? '—' : ''}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* Optional Unscheduled Contents Tray */}
            {unscheduledContents.length > 0 && (
              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowUnscheduled(!showUnscheduled)}
                  className="w-full flex items-center justify-between px-4 py-2.5 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
                >
                  <span className="text-[11px] font-black uppercase tracking-wider italic">
                    Contenidos sin fecha programada ({unscheduledContents.length})
                  </span>
                  {showUnscheduled ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>
                {showUnscheduled && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {unscheduledContents.map(({ content, sprintName }, idx) => (
                      <button
                        key={`${content.id}-${idx}`}
                        type="button"
                        onClick={() => onOpenContent(content)}
                        className="text-left p-3 rounded-2xl border border-slate-200 hover:border-blue-400 bg-white hover:bg-blue-50/30 transition-all flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              {content.format}
                            </span>
                            {sprintName && (
                              <span className="text-[9px] font-bold text-slate-400 truncate">
                                {sprintName}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-black text-slate-900 italic truncate">
                            {content.title || 'Sin Título'}
                          </p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase shrink-0 ${getStatusColor(content.status)}`}>
                          {content.status === 'Review' ? 'Revisar' : content.status}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Day Detail Modal */}
      {selectedDayModal && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
          onClick={() => setSelectedDayModal(null)}
        >
          <div
            className="bg-white rounded-[32px] shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col border border-slate-100 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 md:px-8 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0 bg-slate-50/50">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-black uppercase tracking-wider mb-1.5">
                  <CalendarIcon size={12} />
                  {selectedDayModal.sprintName} · {view === 'publicador' ? 'Publicaciones' : 'Detalle de Entregas'}
                </div>
                <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tight">
                  Fecha: {selectedDayModal.dateStr}
                </h3>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                  {selectedDayModal.contents.length}{' '}
                  {selectedDayModal.contents.length === 1 ? 'contenido programado' : 'contenidos programados'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDayModal(null)}
                className="p-2 bg-white text-slate-500 hover:text-slate-800 rounded-xl shadow-sm cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-3">
              {selectedDayModal.contents.map(({ content, sprintName }, idx) => {
                const assignedUser = users.find(u => u.id === content.memberId);
                const assignedUserName = assignedUser?.name || assignedUser?.email || 'Sin asignar';
                const fmtDelivery = formatDisplayDate(content.deliveryDate);
                const fmtPublish = formatDisplayDate(content.publishDate);

                return (
                  <div
                    key={`${content.id}-${idx}`}
                    className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-blue-300 shadow-sm transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {clientName && (
                          <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                            {clientName}
                          </span>
                        )}
                        <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {content.format || 'Video'}
                        </span>
                        <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${getStatusColor(content.status)}`}>
                          {content.status === 'Review' ? 'Revisar' : (content.status || 'Pendiente')}
                        </span>
                        {fmtDelivery && (
                          <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                            Entrega: {fmtDelivery}
                          </span>
                        )}
                        {fmtPublish && (
                          <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full">
                            Pub: {fmtPublish}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-black text-slate-900 italic truncate" title={content.title}>
                        {content.title || 'Sin Título'}
                      </h4>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Responsable: <span className="text-slate-700">{assignedUserName}</span>
                        {sprintName ? ` · ${sprintName}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDayModal(null);
                          onOpenContent(content);
                        }}
                        className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black uppercase tracking-wider italic flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <ExternalLink size={14} />
                        Ver Tarjeta
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-6 py-4 md:px-8 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setSelectedDayModal(null)}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black uppercase tracking-wider italic cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
