import React, { useState, useMemo } from 'react';
import { Campaign, CalendarContent, User } from '../types';
import { getStatusColor } from '../lib/statusStyles';
import { Calendar, ChevronLeft, ChevronRight, X, ExternalLink, CheckCircle2, Clock, Layers } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  clientId: string;
  campaigns: Campaign[];
  isAdmin?: boolean;
  clients?: any[];
  users?: User[];
  onNavigateToContent?: (contentId: string) => void;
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

export const ContentPlanningModule: React.FC<Props> = ({
  clientId,
  campaigns,
  isAdmin = false,
  clients = [],
  users = [],
  onNavigateToContent
}) => {
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDayModal, setSelectedDayModal] = useState<{ dateStr: string; contents: { content: CalendarContent; campaignId: string; clientName: string }[] } | null>(null);

  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  // Gather all contents with their delivery/scheduled dates
  const deliveriesByDate = useMemo(() => {
    const map = new Map<string, { content: CalendarContent; campaignId: string; clientName: string }[]>();

    campaigns.forEach(camp => {
      const clientObj = clients.find(cl => cl.id === camp.clientId || cl.name?.toLowerCase() === camp.clientId?.toLowerCase() || cl.fantasyName?.toLowerCase() === camp.clientId?.toLowerCase());
      const clientName = clientObj?.fantasyName || clientObj?.name || camp.clientId || 'Cliente General';

      (camp.sprints || []).forEach(sprint => {
        (sprint.weeks || []).forEach(week => {
          (week.contents || []).forEach(content => {
            // Check deliveryDate, sampleDate, publishDate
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

  // Generate days for monthly grid
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    let startDayOfWeek = firstDayOfMonth.getDay() - 1; // 0 = Monday
    if (startDayOfWeek === -1) startDayOfWeek = 6; // Sunday -> 6

    const days: { date: Date; isCurrentMonth: boolean; dateStr: string }[] = [];

    // Previous month padding days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      days.push({ date: d, isCurrentMonth: false, dateStr: formatDateKey(d) });
    }

    // Current month days
    for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
      const d = new Date(year, month, i);
      days.push({ date: d, isCurrentMonth: true, dateStr: formatDateKey(d) });
    }

    // Next month padding days to complete grid (up to 35 or 42 cells)
    const totalCells = days.length <= 35 ? 35 : 42;
    const remaining = totalCells - days.length;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      days.push({ date: d, isCurrentMonth: false, dateStr: formatDateKey(d) });
    }

    return days;
  }, [year, month]);

  const todayStr = formatDateKey(new Date());

  return (
    <div className="bg-white rounded-[32px] md:rounded-[40px] border-2 border-slate-100 p-5 md:p-7 shadow-sm space-y-6">
      {/* Header & Month Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-black uppercase tracking-wider mb-2">
            <Calendar size={12} />
            Calendario Mensual
          </div>
          <h3 className="text-xl md:text-2xl font-black text-[#0F172A] uppercase tracking-tight italic">
            Entregas Programadas
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Haz clic en cualquier fecha del mes para ver el detalle de contenidos a entregar.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2">
            <span className="text-sm font-black text-[#0F172A] uppercase italic tracking-wider min-w-[140px] text-center">
              {monthNames[month]} {year}
            </span>
            <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 hover:bg-slate-200 rounded-xl text-slate-700 transition-colors cursor-pointer"
                title="Mes anterior"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => setCurrentDate(new Date())}
                className="px-2 py-1 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl text-[10px] font-black uppercase tracking-wider text-slate-700 cursor-pointer"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 hover:bg-slate-200 rounded-xl text-slate-700 transition-colors cursor-pointer"
                title="Mes siguiente"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Weekday Headers */}
      <div className="grid grid-cols-7 gap-2 text-center">
        {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(day => (
          <div key={day} className="text-[10px] font-black text-slate-400 uppercase tracking-widest py-1">
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Month Grid */}
      <div className="grid grid-cols-7 gap-2">
        {calendarDays.map(({ date, isCurrentMonth, dateStr }, index) => {
          const dayDeliveries = deliveriesByDate.get(dateStr) || [];
          const isToday = dateStr === todayStr;
          const hasDeliveries = dayDeliveries.length > 0;

          return (
            <div
              key={`${dateStr}-${index}`}
              onClick={() => {
                if (hasDeliveries) {
                  setSelectedDayModal({ dateStr, contents: dayDeliveries });
                }
              }}
              className={`min-h-[100px] md:min-h-[120px] p-2 rounded-2xl border transition-all flex flex-col justify-between ${
                isCurrentMonth ? 'bg-white border-slate-200' : 'bg-slate-50/50 border-slate-100 opacity-50'
              } ${isToday ? 'ring-2 ring-blue-500 border-blue-500' : ''} ${
                hasDeliveries ? 'cursor-pointer hover:border-blue-400 hover:shadow-md hover:bg-blue-50/20' : 'cursor-default'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-black ${isToday ? 'bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center' : isCurrentMonth ? 'text-slate-800' : 'text-slate-400'}`}>
                  {date.getDate()}
                </span>
                {hasDeliveries && (
                  <span className="px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[9px] font-black uppercase tracking-wider">
                    {dayDeliveries.length}
                  </span>
                )}
              </div>

              <div className="flex-1 my-1.5 space-y-1 overflow-hidden">
                {dayDeliveries.slice(0, 2).map((item, idx) => (
                  <div
                    key={`${item.content.id}-${idx}`}
                    className="text-[10px] font-bold text-slate-800 bg-slate-100/80 hover:bg-blue-100 hover:text-blue-900 px-1.5 py-1 rounded-lg truncate transition-colors"
                    title={item.content.title}
                  >
                    <span className="text-blue-600 font-black">[{item.content.format || 'Video'}]</span> {item.content.title || 'Sin Título'}
                  </div>
                ))}
                {dayDeliveries.length > 2 && (
                  <div className="text-[9px] font-black text-blue-600 uppercase tracking-wider pl-1">
                    +{dayDeliveries.length - 2} más...
                  </div>
                )}
              </div>

              {hasDeliveries && (
                <div className="text-[9px] font-black text-emerald-600 uppercase tracking-widest text-right">
                  Ver entregas →
                </div>
              )}
            </div>
          );
        })}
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
                  <Calendar size={12} />
                  Detalle de Entregas Programadas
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
