import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, Coffee, Target, Zap, CheckCircle2, Handshake, PlayCircle, Layers, Image as ImageIcon, FileText, ArrowRight, Rocket } from 'lucide-react';
import { CalendarContent, CalendarSprint, CampaignStatus } from '../types';
import { DndContext, useDraggable, useDroppable, DragEndEvent, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';

interface ContentCalendarProps {
  sprints: CalendarSprint[];
  onOpenContent: (content: CalendarContent) => void;
  onUpdateContentDate: (contentId: string, newDate: string) => void;
  view?: 'calendar' | 'publicador';
}

const formatDate = (dateString: string | undefined) => {
  if (!dateString) return null;
  const date = new Date(dateString + 'T12:00:00'); // Force noon to avoid timezone shift
  if (isNaN(date.getTime())) return null;
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
};

const getCountdown = (dateString: string | undefined, status?: CampaignStatus): { label: string, type: 'publish' | 'delivery' | 'expired' | 'today' | 'tomorrow' } | null => {
  if (status === 'Publicado') return null;
  if (!dateString) return null;
  const target = new Date(dateString + 'T00:00:00'); // Use local midnight
  if (isNaN(target.getTime())) return null;
  
  const now = new Date();
  
  // Set times to midnight for accurate day difference
  const targetMidnight = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  const diffTime = targetMidnight.getTime() - nowMidnight.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays < 0) return { label: 'Vencido', type: 'expired' };
  if (diffDays === 0) return { label: 'Hoy', type: 'today' };
  if (diffDays === 1) return { label: 'Mañana', type: 'tomorrow' };
  return { label: `${diffDays}d`, type: 'publish' };
};

const DraggableContent: React.FC<{ content: CalendarContent, onClick: () => void, view?: 'calendar' | 'publicador' }> = ({ content, onClick, view = 'calendar' }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: content.id,
  });

  const style = transform ? {
    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
    zIndex: 100,
  } : undefined;

  const countdownPublish = getCountdown(content.publishDate, content.status);
  const countdownDelivery = getCountdown(content.deliveryDate, content.status);
  const formattedPublish = formatDate(content.publishDate);
  const formattedDelivery = formatDate(content.deliveryDate);

  const getFormatIcon = (format: string) => {
    switch (format) {
      case 'Reel': return <PlayCircle size={10} />;
      case 'Carrusel': return <Layers size={10} />;
      case 'Foto': return <ImageIcon size={10} />;
      default: return <FileText size={10} />;
    }
  };

  const getFormatColor = (format: string) => {
    switch (format) {
      case 'Reel': return 'bg-purple-50 text-purple-600 border-purple-100 hover:border-purple-300';
      case 'Carrusel': return 'bg-blue-50 text-blue-600 border-blue-100 hover:border-blue-300';
      case 'Foto': return 'bg-emerald-50 text-emerald-600 border-emerald-100 hover:border-emerald-300';
      default: return 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300';
    }
  };

  const renderBadge = (countdown: ReturnType<typeof getCountdown>, labelPrefix: string) => {
    if (!countdown) return null;
    return (
      <div className={`text-[7px] font-black uppercase px-1.5 py-0.5 rounded-md border flex items-center gap-1 ${
        countdown.type === 'expired' ? 'bg-red-100 text-red-600 border-red-200' : 
        countdown.type === 'today' || countdown.type === 'tomorrow' ? 'bg-amber-100 text-amber-600 border-amber-200' : 
        labelPrefix === 'Pub' ? 'bg-purple-100 text-purple-600 border-purple-200' : 'bg-blue-100 text-blue-600 border-blue-200'
      }`}>
        <span className="opacity-70">{labelPrefix}:</span> {countdown.label}
      </div>
    );
  };

  const renderDateBadge = (dateStr: string | null, colorClass: string) => {
    if (!dateStr) return null;
    return (
      <div className={`text-[7px] font-black px-1.5 py-0.5 rounded-md border shadow-sm ${colorClass}`}>
        {dateStr}
      </div>
    );
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`relative ${isDragging ? 'opacity-50' : ''}`}
    >
      <button 
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        className={`w-full text-left p-2 rounded-xl border text-[9px] font-black flex flex-col gap-1.5 transition-all hover:shadow-md hover:-translate-y-0.5 cursor-grab active:cursor-grabbing ${getFormatColor(content.format)}`}
      >
        <div className="flex items-center gap-2 w-full">
          <div className="w-5 h-5 rounded-lg bg-white/60 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 transition-transform">
            {getFormatIcon(content.format)}
          </div>
          <span className="truncate uppercase italic tracking-tight flex-1 font-black">{content.title}</span>
        </div>
        
        <div className="flex flex-col gap-1 w-full">
          <div className="flex items-center justify-between">
            <span className="text-[7px] font-black uppercase opacity-60 tracking-widest">{content.format}</span>
            <span className={`text-[7px] font-black uppercase px-1.5 py-0.5 rounded border ${
              content.status === 'Publicado' ? 'bg-emerald-100 text-emerald-600 border-emerald-200' :
              content.status === 'Pendiente' ? 'bg-slate-100 text-slate-500 border-slate-200' :
              content.status === 'Crudo' ? 'bg-indigo-100 text-indigo-600 border-indigo-200' :
              content.status === 'Revisar' ? 'bg-amber-100 text-amber-600 border-amber-200' :
              content.status === 'Modificando' ? 'bg-purple-100 text-purple-600 border-purple-200' :
              'bg-blue-100 text-blue-600 border-blue-200'
            }`}>
              {content.status}
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {view === 'calendar' ? (
              <>
                {renderDateBadge(formattedDelivery, 'bg-blue-50 border-blue-100 text-blue-600')}
                {renderDateBadge(formattedPublish, 'bg-purple-50 border-purple-100 text-purple-600')}
              </>
            ) : (
              // Publicador view only shows publication date
              renderDateBadge(formattedPublish, 'bg-purple-50 border-purple-100 text-purple-600')
            )}
          </div>
        </div>
      </button>
    </div>
  );
};

const DroppableDay: React.FC<{ day: number, dateStr: string, isToday: boolean, contents: CalendarContent[], onOpenContent: (c: CalendarContent) => void, view?: 'calendar' | 'publicador' }> = ({ day, dateStr, isToday, contents, onOpenContent, view }) => {
  const { isOver, setNodeRef } = useDroppable({
    id: dateStr,
  });

  return (
    <div 
      ref={setNodeRef}
      className={`min-h-[140px] p-3 border-b border-r border-slate-100 transition-all ${isToday ? 'bg-blue-50/10' : ''} ${isOver ? 'bg-blue-50 ring-2 ring-blue-500 ring-inset z-10' : 'hover:bg-slate-50/50'}`}
    >
      <div className="flex items-center justify-between mb-4">
        <span className={`w-7 h-7 flex items-center justify-center rounded-[10px] text-xs font-black italic transition-all ${
          isToday ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'text-slate-300'
        }`}>
          {day}
        </span>
        {contents.length > 0 && (
          <div className="flex -space-x-1">
            {contents.slice(0, 3).map((c, i) => (
              <div key={i} className={`w-2 h-2 rounded-full border border-white ${
                c.status === 'Publicado' ? 'bg-emerald-500' : c.status === 'Editado' ? 'bg-blue-500' : 'bg-amber-400'
              }`} />
            ))}
            {contents.length > 3 && <div className="text-[7px] font-black text-slate-400 ml-1">+{contents.length - 3}</div>}
          </div>
        )}
      </div>
      <div className="space-y-1">
        {contents.map(content => (
          <DraggableContent 
            key={content.id} 
            content={content} 
            onClick={() => onOpenContent(content)}
            view={view}
          />
        ))}
      </div>
    </div>
  );
};

export const ContentCalendar: React.FC<ContentCalendarProps> = ({ sprints = [], onOpenContent, onUpdateContentDate, view = 'calendar' }) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<number>(new Date().getDate());
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  // Flatten all contents for overall campaign progress
  const allCampaignContents = (sprints || []).flatMap(sprint => 
    (sprint?.weeks || []).flatMap(week => week?.contents || [])
  );
  
  const totalContents = allCampaignContents.length;

  const statuses = ['Pendiente', 'Crudo', 'En Edición', 'Revisar', 'Modificando', 'Aprobado', 'Publicado'];
  const statusColors: Record<string, string> = {
    'Pendiente': 'bg-slate-200',
    'Crudo': 'bg-cyan-500',
    'En Edición': 'bg-indigo-500',
    'Revisar': 'bg-blue-600',
    'Modificando': 'bg-amber-400',
    'Aprobado': 'bg-emerald-500',
    'Publicado': 'bg-[#0F172A]'
  };

  const statusCounts = allCampaignContents.reduce((acc, content) => {
    const status = content.status || 'Pendiente';
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Flatten all contents with a publish date
  const allContents = (sprints || []).flatMap(sprint => 
    (sprint?.weeks || []).flatMap(week => 
      (week?.contents || []).filter(content => content.publishDate)
    )
  );

  const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const firstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1));

  const days = Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1);
  const emptyDays = Array.from({ length: firstDayOfMonth(year, month) }, (_, i) => i);

  const monthNames = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  const getContentsForDay = (day: number) => {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return allContents.filter(content => {
      // Handle various date formats (might be ISO or YYYY-MM-DD or something else from imports)
      const pDate = content.publishDate?.split('T')[0];
      return pDate === dateStr;
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      onUpdateContentDate(active.id as string, over.id as string);
    }
  };

  return (
    <DndContext onDragEnd={handleDragEnd} sensors={sensors}>
      <div className="bg-white rounded-[40px] border border-slate-200 shadow-sm overflow-hidden h-[80vh] flex flex-col">
        <div className="px-8 py-10 bg-slate-50/50 border-b border-slate-200/60 backdrop-blur-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="flex items-center gap-6">
              <div className="w-14 h-14 bg-[#0F172A] rounded-[22px] flex items-center justify-center shadow-lg shadow-slate-900/10">
                <CalendarIcon className="text-white" size={28} />
              </div>
              <div>
                <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">
                  Plan de <span className="text-blue-600">Contención</span>
                </h2>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] mt-2 italic">Calendarización Estratégica v4</p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-2 bg-white rounded-[24px] border border-slate-200 shadow-sm self-start md:self-auto">
              <button onClick={prevMonth} className="w-10 h-10 flex items-center justify-center hover:bg-slate-50 rounded-xl transition-all text-slate-400 hover:text-blue-600">
                <ChevronLeft size={20} />
              </button>
              <div className="px-6 flex flex-col items-center">
                <span className="text-[11px] font-black uppercase text-[#0F172A] tracking-widest leading-none">{monthNames[month]}</span>
                <span className="text-[9px] font-black text-blue-600 uppercase tracking-[0.2em] mt-1">{year}</span>
              </div>
              <button onClick={nextMonth} className="w-10 h-10 flex items-center justify-center hover:bg-slate-50 rounded-xl transition-all text-slate-400 hover:text-blue-600">
                <ChevronRight size={20} />
              </button>
              <div className="w-px h-6 bg-slate-100 mx-2"></div>
              <button onClick={() => setCurrentDate(new Date())} className="px-4 py-2 text-[9px] font-black uppercase text-slate-400 hover:text-[#0F172A] hover:bg-slate-50 rounded-xl transition-all tracking-widest italic">Hoy</button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col">
          {/* Desktop/Tablet Grid View */}
          <div className="hidden md:flex flex-1 flex-col overflow-hidden">
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/50 shrink-0">
              {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(day => (
                <div key={day} className="py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  {day}
                </div>
              ))}
            </div>
            <div className="flex-1 grid grid-cols-7 overflow-y-auto custom-scrollbar">
              {emptyDays.map(i => (
                <div key={`empty-${i}`} className="border-b border-r border-slate-50 bg-slate-50/20" />
              ))}
              {days.map(day => {
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const dayContents = getContentsForDay(day);
                const isToday = day === new Date().getDate() && month === new Date().getMonth() && year === new Date().getFullYear();
                
                return (
                  <DroppableDay 
                    key={day}
                    day={day}
                    dateStr={dateStr}
                    isToday={isToday}
                    contents={dayContents}
                    onOpenContent={onOpenContent}
                    view={view}
                  />
                );
              })}
            </div>
          </div>

          {/* Mobile Day-Selection + List View */}
          <div className="md:hidden flex flex-1 flex-col overflow-hidden">
            {/* Horizontal Date Picker */}
            <div className="flex overflow-x-auto py-6 px-4 gap-3 bg-slate-50 border-b border-slate-100 no-scrollbar shrink-0">
              {days.map(day => {
                const isToday = day === new Date().getDate() && month === new Date().getMonth() && year === new Date().getFullYear();
                const isSelected = day === selectedDay;
                const date = new Date(year, month, day);
                const dayName = ['D', 'L', 'M', 'M', 'J', 'V', 'S'][date.getDay()];
                const dayContents = getContentsForDay(day);

                return (
                  <button
                    key={day}
                    onClick={() => setSelectedDay(day)}
                    className={`flex-shrink-0 w-12 h-20 rounded-2xl flex flex-col items-center justify-center gap-2 transition-all border ${
                      isSelected 
                        ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-xl shadow-slate-900/10' 
                        : isToday 
                          ? 'bg-blue-50 border-blue-200 text-blue-600' 
                          : 'bg-white border-slate-100 text-slate-400'
                    }`}
                  >
                    <span className="text-[10px] font-black uppercase opacity-60">{dayName}</span>
                    <span className="text-sm font-black italic">{day}</span>
                    {dayContents.length > 0 && <div className={`w-1 h-1 rounded-full ${isSelected ? 'bg-blue-400' : 'bg-slate-300'}`} />}
                  </button>
                );
              })}
            </div>

            {/* Content List for Selected Day */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-black text-slate-900 uppercase italic tracking-widest">
                  Contenidos ({getContentsForDay(selectedDay).length})
                </h3>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  {selectedDay} {monthNames[month]}
                </span>
              </div>
              
              {getContentsForDay(selectedDay).length > 0 ? (
                getContentsForDay(selectedDay).map(content => (
                  <button
                    key={content.id}
                    onClick={() => onOpenContent(content)}
                    className="w-full flex items-center justify-between p-5 rounded-[24px] bg-white border border-slate-100 shadow-sm active:scale-95 transition-all text-left group"
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                        content.status === 'Publicado' ? 'bg-emerald-50 text-emerald-600' : 
                        content.status === 'Editado' ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600'
                      }`}>
                        {content.format === 'Reel' ? <PlayCircle size={20} /> : <Layers size={20} />}
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-[#0F172A] uppercase italic tracking-tight truncate leading-none mb-1">
                          {content.title}
                        </h4>
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{content.format}</span>
                          {(() => {
                            const countdown = getCountdown(content.publishDate, content.status);
                            if (!countdown) return null;
                            return (
                              <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                                countdown.type === 'expired' ? 'bg-red-50 text-red-500 border-red-100' : 
                                (countdown.type === 'today' || countdown.type === 'tomorrow') ? 'bg-amber-50 text-amber-600 border-amber-100' : 'bg-emerald-50 text-emerald-500 border-emerald-100'
                              }`}>
                                <Rocket size={8} /> {countdown.type === 'expired' ? 'Vencido' : `Lanza en: ${countdown.label}`}
                              </span>
                            );
                          })()}
                          <span className={`px-1.5 py-0.5 rounded-md text-[8px] font-black uppercase tracking-tighter ${
                            content.status === 'Publicado' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                          }`}>{content.status}</span>
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={18} className="text-slate-300 group-hover:text-blue-500 transition-colors" />
                  </button>
                ))
              ) : (
                <div className="py-12 flex flex-col items-center justify-center text-center px-10">
                  <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
                    <Coffee size={24} className="text-slate-300" />
                  </div>
                  <p className="text-xs font-black text-slate-400 uppercase tracking-[0.2em] italic">No hay contenido programado para este día</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DndContext>
  );
};
