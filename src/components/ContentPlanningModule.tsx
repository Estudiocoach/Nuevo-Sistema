import React, { useState, useMemo } from 'react';
import { Campaign, CalendarContent, User } from '../types';
import { getStatusColor } from '../lib/statusStyles';
import { Calendar, X, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  clientId: string;
  campaigns: Campaign[];
  isAdmin?: boolean;
  clients?: any[];
  users?: User[];
  onNavigateToContent?: (contentId: string) => void;
  quarterMonths: { name: string; index: number }[];
  selectedMonthIndex: number | 'all';
  onSelectMonth: (m: number | 'all') => void;
}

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
    if (!isNaN(parsed.getTime()) && parsed.getFullYear() === y && parsed.getMonth() === m - 1 && parsed.getDate() === d) {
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
    if (!isNaN(parsed.getTime()) && parsed.getFullYear() === y && parsed.getMonth() === m - 1 && parsed.getDate() === d) {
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

const getSprintForDay = (dayNum: number, isCurrentMonth: boolean) => {
  if (!isCurrentMonth) {
    return {
      id: 'other',
      name: 'Fuera de mes',
      bgClass: 'bg-slate-50/40 border-slate-200 opacity-40 text-slate-400',
      badgeClass: 'bg-slate-300 text-slate-700',
      sprintLabel: ''
    };
  }
  if (dayNum <= 14) {
    return {
      id: 's1',
      name: 'Sprint 1',
      bgClass: 'bg-amber-50/90 border-amber-500 text-amber-950 font-semibold shadow-xs',
      badgeClass: 'bg-amber-600 text-white',
      sprintLabel: 'S1'
    };
  }
  if (dayNum <= 28) {
    return {
      id: 's2',
      name: 'Sprint 2',
      bgClass: 'bg-purple-50/90 border-purple-500 text-purple-950 font-semibold shadow-xs',
      badgeClass: 'bg-purple-600 text-white',
      sprintLabel: 'S2'
    };
  }
  return {
    id: 's3',
    name: 'Sprint 3',
    bgClass: 'bg-teal-50/90 border-teal-500 text-teal-950 font-semibold shadow-xs',
      badgeClass: 'bg-teal-600 text-white',
      sprintLabel: 'S3'
    };
};

export const ContentPlanningModule: React.FC<Props> = ({
  clientId,
  campaigns,
  isAdmin = false,
  clients = [],
  users = [],
  onNavigateToContent,
  quarterMonths,
  selectedMonthIndex,
  onSelectMonth
}) => {
  const currentYear = new Date().getFullYear();
  const activeMonth = selectedMonthIndex === 'all' ? quarterMonths[0].index : selectedMonthIndex;
  const [selectedDayModal, setSelectedDayModal] = useState<{ dateStr: string; contents: { content: CalendarContent; campaignId: string; clientName: string }[] } | null>(null);
  const [isOpen, setIsOpen] = useState(false); // Comprimido por defecto

  // Gather all deliveries by date
  const deliveriesByDate = useMemo(() => {
    const map = new Map<string, { content: CalendarContent; campaignId: string; clientName: string }[]>();

    campaigns.forEach(camp => {
      const clientObj = clients.find(cl => cl.id === camp.clientId || cl.name?.toLowerCase() === camp.clientId?.toLowerCase() || cl.fantasyName?.toLowerCase() === camp.clientId?.toLowerCase());
      const clientName = clientObj?.fantasyName || clientObj?.name || camp.clientId || 'Cliente General';

      (camp.sprints || []).forEach(sprint => {
        (sprint.weeks || []).forEach(week => {
          (week.contents || []).forEach(content => {
            const dateStr = content.deliveryDate || content.sampleDate || content.publishDate;
            const parsed = parseStrictDate(dateStr);
            if (parsed) {
              const key = formatDateKey(parsed);
              if (!map.has(key)) {
                map.set(key, []);
              }
              map.get(key)!.push({
                content,
                campaignId: camp.id,
                clientName
              });
            }
          });
        });
      });
    });

    return map;
  }, [campaigns, clients]);

  // Generate single calendar weeks for the active month (Sunday to Saturday)
  const calendarWeeks = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, activeMonth, 1);
    const lastDayOfMonth = new Date(currentYear, activeMonth + 1, 0);

    let startOffset = firstDayOfMonth.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday

    const days = [];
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

    const weeks = [];
    for (let i = 0; i < days.length; i += 7) {
      weeks.push(days.slice(i, i + 7));
    }

    return weeks;
  }, [currentYear, activeMonth]);

  const todayStr = formatDateKey(new Date());
  const activeMonthName = quarterMonths.find(q => q.index === activeMonth)?.name || 'Mes';

  return (
    <div className="bg-white rounded-[32px] md:rounded-[40px] border-2 border-slate-100 overflow-hidden shadow-sm transition-all">
      {/* Accordion Header Bar */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-5 py-4 md:px-7 md:py-5 flex items-center justify-between bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <Calendar size={18} />
          </div>
          <div className="text-left">
            <h3 className="text-sm md:text-base font-black text-[#0F172A] uppercase tracking-tight italic">
              Calendario de Entregas Programadas ({activeMonthName})
            </h3>
            <p className="text-[11px] text-slate-500 font-medium">
              Haz clic para {isOpen ? 'ocultar' : 'desplegar'} el calendario de Sprints (Domingo a Sábado)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-slate-600 font-bold text-xs uppercase tracking-wider">
          <span>{isOpen ? 'Comprimir' : 'Expandir'}</span>
          {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </div>
      </button>

      {/* Accordion Body */}
      {isOpen && (
        <div className="p-5 md:p-7 space-y-4 border-t border-slate-100 animate-in fade-in duration-200">
          {/* Unified Calendar Table / Grid (Sunday to Saturday) */}
          <div className="space-y-3">
            {/* Weekday headers */}
            <div className="grid grid-cols-7 gap-2 text-center">
              {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => (
                <div key={d} className="text-[10px] font-black text-slate-400 uppercase tracking-widest py-1">
                  {d}
                </div>
              ))}
            </div>

            {/* Calendar Weeks Grid */}
            <div className="space-y-2">
              {calendarWeeks.map((week, wIdx) => (
                <div key={`week-${wIdx}`} className="grid grid-cols-7 gap-2">
                  {week.map(({ date, dateStr, dayNum, isCurrentMonth }) => {
                    const sprint = getSprintForDay(dayNum, isCurrentMonth);
                    const dayDeliveries = deliveriesByDate.get(dateStr) || [];
                    const isToday = dateStr === todayStr;
                    const hasDeliveries = dayDeliveries.length > 0;

                    return (
                      <div
                        key={dateStr}
                        onClick={() => {
                          if (hasDeliveries && isCurrentMonth) {
                            setSelectedDayModal({ dateStr, contents: dayDeliveries });
                          }
                        }}
                        className={`min-h-[80px] sm:min-h-[110px] md:min-h-[130px] p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl border-2 transition-all flex flex-col justify-between ${sprint.bgClass} ${
                          hasDeliveries && isCurrentMonth ? 'cursor-pointer hover:shadow-md hover:brightness-95' : 'cursor-default'
                        } ${isToday ? 'ring-4 ring-blue-600/30' : ''}`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-xs font-black ${isToday ? 'bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center' : ''}`}>
                              {dayNum}
                            </span>
                            {isCurrentMonth && sprint.sprintLabel && (
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${sprint.badgeClass}`}>
                                {sprint.sprintLabel}
                              </span>
                            )}
                          </div>
                          {hasDeliveries && isCurrentMonth && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-slate-900 text-white">
                              {dayDeliveries.length}
                            </span>
                          )}
                        </div>

                        <div className="my-1.5 space-y-1 overflow-hidden">
                          {dayDeliveries.slice(0, 2).map((item, idx) => (
                            <div
                              key={`${item.content.id}-${idx}`}
                              className="text-[10px] font-bold text-slate-900 bg-white border border-slate-300 px-1.5 py-1 rounded-lg truncate shadow-xs"
                              title={item.content.title}
                            >
                              <span className="text-blue-600 font-black">[{item.content.format || 'Video'}]</span> {item.content.title || 'Sin Título'}
                            </div>
                          ))}
                          {dayDeliveries.length > 2 && (
                            <div className="text-[9px] font-black text-slate-700 uppercase tracking-wider">
                              +{dayDeliveries.length - 2} más...
                            </div>
                          )}
                        </div>

                        {hasDeliveries && isCurrentMonth ? (
                          <div className="text-[9px] font-black text-emerald-800 uppercase tracking-widest text-right">
                            Ver →
                          </div>
                        ) : (
                          <div className="text-[9px] text-slate-500 uppercase tracking-widest text-right">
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
        </div>
      )}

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
                  <Calendar size={12} />
                  Detalle de Entregas
                </div>
                <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tight">
                  Fecha: {selectedDayModal.dateStr}
                </h3>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                  {selectedDayModal.contents.length} {selectedDayModal.contents.length === 1 ? 'contenido programado' : 'contenidos programados'}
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
              {selectedDayModal.contents.map(({ content, clientName }, idx) => {
                const assignedUser = users.find(u => u.id === content.memberId);
                const assignedUserName = assignedUser?.name || assignedUser?.email || 'Sin asignar';

                return (
                  <div
                    key={`${content.id}-${idx}`}
                    className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-blue-300 shadow-sm transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                          {clientName}
                        </span>
                        <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          {content.format || 'Video'}
                        </span>
                        <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${getStatusColor(content.status)}`}>
                          {content.status || 'Pendiente'}
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-slate-900 italic truncate" title={content.title}>
                        {content.title || 'Sin Título'}
                      </h4>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Responsable: <span className="text-slate-700">{assignedUserName}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {onNavigateToContent && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDayModal(null);
                            onNavigateToContent(content.id);
                          }}
                          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black uppercase tracking-wider italic flex items-center gap-1.5 shadow-sm cursor-pointer"
                        >
                          <ExternalLink size={14} />
                          Ver Tarjeta
                        </button>
                      )}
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
