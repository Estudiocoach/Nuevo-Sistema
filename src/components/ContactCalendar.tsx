import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, User, Coffee, Target, Zap, CheckCircle2, Handshake, Info, Loader2 } from 'lucide-react';
import { Contact, ContactAppointment, User as UserType } from '../types';
import { DndContext, useDraggable, useDroppable, DragEndEvent, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { googleCalendarService, GoogleCalendarEvent } from '../services/googleCalendarService';
import { toast } from 'sonner';

interface ContactCalendarProps {
  contacts: Contact[];
  currentUser?: UserType;
  onOpenContact: (contact: Contact) => void;
  onUpdateAppointment?: (contactId: string, appointmentId: string, newDate: string) => void;
}

const DraggableAppointment: React.FC<{ app: any, getCategoryColor: (cat: string) => string, getCategoryIcon: (cat: string) => React.ReactNode, onClick: () => void }> = ({ app, getCategoryColor, getCategoryIcon, onClick }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `${app.fullContact.id}|${app.id}`,
  });

  const style = transform ? {
    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
    zIndex: 100,
  } : undefined;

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
        className={`w-full text-left p-1.5 rounded-lg border text-[9px] font-bold flex items-center gap-1.5 truncate group transition-all hover:shadow-sm cursor-grab active:cursor-grabbing ${getCategoryColor(app.category)}`}
      >
        <div className="flex-shrink-0">{getCategoryIcon(app.category)}</div>
        <span className="truncate uppercase italic">{app.contactName}</span>
      </button>
    </div>
  );
};

const DroppableDay: React.FC<{ day: number, dateStr: string, isToday: boolean, appointments: any[], onOpenContact: (c: Contact) => void, getCategoryColor: (cat: string) => string, getCategoryIcon: (cat: string) => React.ReactNode }> = ({ day, dateStr, isToday, appointments, onOpenContact, getCategoryColor, getCategoryIcon }) => {
  const { isOver, setNodeRef } = useDroppable({
    id: dateStr,
  });

  return (
    <div 
      ref={setNodeRef}
      className={`min-h-[120px] p-2 border-b border-r border-slate-100 transition-all ${isToday ? 'bg-blue-50/20' : ''} ${isOver ? 'bg-blue-50 ring-2 ring-blue-500 ring-inset z-10' : 'hover:bg-slate-50/50'}`}
    >
      <div className="flex items-center justify-between mb-2">
        <span className={`w-6 h-6 flex items-center justify-center rounded-lg text-xs font-black italic transition-all ${
          isToday ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400'
        }`}>
          {day}
        </span>
        {appointments.length > 0 && (
          <span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-md">
            {appointments.length}
          </span>
        )}
      </div>
      <div className="space-y-1">
        {appointments.map(app => (
          <DraggableAppointment 
            key={app.id} 
            app={app} 
            getCategoryColor={getCategoryColor} 
            getCategoryIcon={getCategoryIcon}
            onClick={() => onOpenContact(app.fullContact)}
          />
        ))}
      </div>
    </div>
  );
};

export const ContactCalendar: React.FC<ContactCalendarProps> = ({ contacts, currentUser, onOpenContact, onUpdateAppointment }) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [isSyncing, setIsSyncing] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  // Google Calendar Sync Logic
  const handleSyncToCalendar = async () => {
    let tokens = googleCalendarService.getTokens(currentUser?.id);
    const upcomingApps = allAppointments.filter(a => a.date >= new Date().toISOString().split('T')[0]);

    if (upcomingApps.length === 0) {
      toast.error('No hay citas futuras para sincronizar.');
      return;
    }

    if (!tokens) {
      try {
        await googleCalendarService.connectCalendar(currentUser?.id as string);
        tokens = googleCalendarService.getTokens(currentUser?.id);
        toast.info('Google Calendar conectado exitosamente.');
      } catch (error: any) {
        toast.error('Error al iniciar autenticación.');
        return;
      }
    }

    setIsSyncing(true);
    const toastId = toast.loading('Sincronizando citas con Google Calendar...');
    
    try {
      const events: GoogleCalendarEvent[] = upcomingApps.map(app => {
        // Assume default hours for appointments if not specified (e.g., 10am-11am)
        const start = new Date(app.date + 'T' + (app.time || '10:00') + ':00');
        const end = new Date(app.date + 'T' + (app.time ? (parseInt(app.time.split(':')[0]) + 1).toString().padStart(2, '0') + ':' + app.time.split(':')[1] : '11:00') + ':00');

        return {
          title: `Cita: ${app.contactName} (${app.category.toUpperCase()})`,
          description: `Tipo: ${app.category}. Notas: ${app.notes || 'Reunión estratégica'}`,
          start: start.toISOString(),
          end: end.toISOString()
        };
      });

      await googleCalendarService.syncEvents(tokens, events);
      toast.success('Citas sincronizadas exitosamente.', { id: toastId });
    } catch (error: any) {
      toast.error(`Error al sincronizar: ${error.message || 'Intente reconectar su cuenta.'}`, { id: toastId });
      if (error.message?.includes('invalid_grant') || error.message?.includes('tokens')) {
        googleCalendarService.clearTokens();
      }
    } finally {
      setIsSyncing(false);
    }
  };

  React.useEffect(() => {
    const handleAuthMessage = (event: MessageEvent) => {
      if (event.data?.type === 'GOOGLE_AUTH_SUCCESS') {
        googleCalendarService.saveTokens(event.data.tokens, currentUser?.id);
        toast.success('Cuenta de Google conectada.');
        handleSyncToCalendar();
      }
    };
    window.addEventListener('message', handleAuthMessage);
    return () => window.removeEventListener('message', handleAuthMessage);
  }, [contacts, currentUser]);

  // Get all appointments from all contacts
  const allAppointments = (contacts || []).flatMap(contact => 
    (contact?.appointments || []).map(app => ({
      ...app,
      contactName: contact?.name,
      contactAvatar: contact?.avatar,
      fullContact: contact
    }))
  ).sort((a, b) => (a.date || '').localeCompare(b.date || ''));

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

  const getAppointmentsForDay = (day: number) => {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return allAppointments.filter(app => app.date === dateStr);
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'cafe': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'precalificacion': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'acm': return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'captacion': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'cierre': return 'bg-[#0F172A] text-white border-transparent';
      default: return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'cafe': return <Coffee size={10} />;
      case 'precalificacion': return <Target size={10} />;
      case 'acm': return <Zap size={10} />;
      case 'captacion': return <CheckCircle2 size={10} />;
      case 'cierre': return <Handshake size={10} />;
      default: return null;
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const [contactId, appId] = (active.id as string).split('|');
      const newDate = over.id as string;
      onUpdateAppointment?.(contactId, appId, newDate);
    }
  };

  return (
    <DndContext onDragEnd={handleDragEnd} sensors={sensors}>
      <div className="bg-white rounded-[40px] border border-slate-200 shadow-sm overflow-hidden flex flex-col lg:flex-row h-[80vh]">
        {/* Sidebar - Upcoming Appointments */}
        <div className="w-full lg:w-80 border-r border-slate-100 bg-slate-50/30 flex flex-col">
          <div className="p-8 border-b border-slate-100">
            <h3 className="text-sm font-black text-[#0F172A] uppercase italic tracking-widest flex items-center gap-2">
              <Clock size={16} className="text-blue-600" />
              Próximas Citas
            </h3>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
            {allAppointments.filter(a => a.date >= new Date().toISOString().split('T')[0]).map(app => (
              <button 
                key={app.id} 
                onClick={() => onOpenContact(app.fullContact)}
                className="w-full text-left bg-white p-4 rounded-2xl border border-slate-100 hover:border-blue-200 hover:shadow-md transition-all group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${getCategoryColor(app.category)}`}>
                    {app.category}
                  </span>
                  <span className="text-[9px] font-bold text-slate-400">{app.date}</span>
                </div>
                <h4 className="text-[11px] font-black text-[#0F172A] uppercase italic mb-1 group-hover:text-blue-600 transition-colors">{app.contactName}</h4>
                <p className="text-[10px] text-slate-500 line-clamp-1 italic">"{app.notes || 'Reunión estratégica'}"</p>
              </button>
            ))}
            {allAppointments.length === 0 && (
              <div className="text-center py-10 opacity-30">
                <CalendarIcon size={32} className="mx-auto mb-2" />
                <p className="text-[10px] font-bold uppercase">No hay citas</p>
              </div>
            )}
          </div>
        </div>

        {/* Main Calendar View */}
        <div className="flex-1 flex flex-col">
          <div className="p-8 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h2 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">
                {monthNames[month]} <span className="text-blue-600 font-black">{year}</span>
              </h2>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button onClick={prevMonth} className="p-2 hover:bg-white rounded-lg transition-all text-slate-400 hover:text-blue-600">
                  <ChevronLeft size={20} />
                </button>
                <button onClick={() => setCurrentDate(new Date())} className="px-3 py-1 text-[10px] font-black uppercase text-slate-400 hover:text-[#0F172A]">Hoy</button>
                <button onClick={nextMonth} className="p-2 hover:bg-white rounded-lg transition-all text-slate-400 hover:text-blue-600">
                  <ChevronRight size={20} />
                </button>
              </div>
              <button 
                onClick={handleSyncToCalendar}
                disabled={isSyncing}
                className="ml-4 flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 shadow-lg shadow-emerald-600/20 text-white rounded-xl hover:bg-emerald-700 transition-all font-black uppercase text-[10px] tracking-widest italic disabled:opacity-50"
              >
                {isSyncing ? <Loader2 size={14} className="animate-spin" /> : <CalendarIcon size={14} />}
                {isSyncing ? 'SYNC...' : 'SYNC CALENDAR'}
              </button>
            </div>

            <div className="hidden md:flex items-center gap-4">
               {['cafe', 'precalificacion', 'acm', 'captacion', 'cierre'].map(cat => (
                 <div key={cat} className="flex items-center gap-1.5 grayscale opacity-50 hover:grayscale-0 hover:opacity-100 transition-all">
                    <div className={`w-2 h-2 rounded-full ${getCategoryColor(cat).split(' ')[0]}`} />
                    <span className="text-[8px] font-black uppercase tracking-widest text-slate-500">{cat}</span>
                 </div>
               ))}
            </div>
          </div>

          <div className="flex-1 overflow-hidden flex flex-col">
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/50">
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
                const dayApps = getAppointmentsForDay(day);
                const isToday = day === new Date().getDate() && month === new Date().getMonth() && year === new Date().getFullYear();
                
                return (
                  <DroppableDay 
                    key={day}
                    day={day}
                    dateStr={dateStr}
                    isToday={isToday}
                    appointments={dayApps}
                    onOpenContact={onOpenContact}
                    getCategoryColor={getCategoryColor}
                    getCategoryIcon={getCategoryIcon}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </DndContext>
  );
};
