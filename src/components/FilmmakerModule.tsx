import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Camera, 
  Calendar, 
  MapPin, 
  Clock, 
  Video, 
  FileText, 
  ExternalLink, 
  CheckCircle2, 
  Plus, 
  ChevronRight, 
  Users, 
  ChevronDown, 
  MoreHorizontal, 
  Trash2, 
  PlayCircle,
  AlertCircle,
  Search,
  CheckSquare,
  Square,
  Link as LinkIcon,
  MessageSquare,
  Save,
  X as XIcon,
  ArrowRight,
  LayoutGrid,
  List,
  ClipboardList,
  Palette,
  Layers
} from 'lucide-react';
import { 
  CalendarContent, 
  Client, 
  Quarter, 
  Shooting, 
  AppModule, 
  Campaign, 
  Property,
  ContentComment,
  User
} from '../types';
import { getStatusColor } from '../lib/statusStyles';
import { googleCalendarService, GoogleCalendarEvent } from '../services/googleCalendarService';
import { Loader2 } from 'lucide-react';
import { exportShootingScriptsToDocx } from '../utils/docxExport';
import { matchesCampaignClient, matchesCampaignQuarter } from '../lib/campaignUtils';

import { toast } from 'sonner';

interface FilmmakerModuleProps {
  clients: Client[];
  allCampaigns: Campaign[];
  properties: Property[];
  shootings: Shooting[];
  users: User[];
  activeQuarter: Quarter;
  activeClientId: string | null;
  currentUser?: User;
  onClientPickerOpen: () => void;
  onAddShooting: (shooting: Shooting) => void;
  onUpdateShooting: (shooting: Shooting) => void;
  onDeleteShooting: (id: string) => void;
  onUpdateContent: (contentId: string, updates: Partial<CalendarContent>) => void;
  onUpdateMultipleContent: (updatesMap: Record<string, Partial<CalendarContent>>) => void;
}

export const FilmmakerModule: React.FC<FilmmakerModuleProps> = ({
  clients,
  allCampaigns,
  properties,
  shootings,
  users,
  activeQuarter,
  activeClientId,
  currentUser,
  onClientPickerOpen,
  onAddShooting,
  onUpdateShooting,
  onDeleteShooting,
  onUpdateContent,
  onUpdateMultipleContent
}) => {
  const [view, setView] = useState<'pending' | 'shootings' | 'designs'>('pending');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [isShootingModalOpen, setIsShootingModalOpen] = useState(false);
  const [selectedShooting, setSelectedShooting] = useState<Shooting | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // 1. Get all content that needs recording (Status: Approved/Review, Format: Reel/TikTok/YouTube)
  const pendingContent = useMemo(() => {
    return (allCampaigns || [])
      .filter(camp => matchesCampaignQuarter(camp, activeQuarter) && (!activeClientId || matchesCampaignClient(camp, activeClientId, clients)))
      .flatMap(camp => (camp?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])))
      // We look for items that are approved or in review and need to be recorded
      // "Aprobado" script usually means it's ready to record
      .filter(c => 
        (c.format === 'Reel' || c.format === 'TikTok' || c.format === 'YouTube') && 
        c.status === 'Pendiente'
      );
  }, [allCampaigns, activeQuarter, activeClientId, clients]);

  const stats = useMemo(() => {
    const total = pendingContent.length;
    const withShootings = pendingContent.filter(c => c.shootingId).length;
    const raw = (allCampaigns || [])
      .filter(camp => matchesCampaignQuarter(camp, activeQuarter) && (!activeClientId || matchesCampaignClient(camp, activeClientId, clients)))
      .flatMap(camp => (camp?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])))
      .filter(c => c.status === 'Crudo').length;

    return { total, withShootings, raw };
  }, [pendingContent, allCampaigns, activeQuarter, activeClientId, clients]);

  const activeClient = clients.find(c => c.id === activeClientId);

  // Google Calendar Sync
  const [isSyncing, setIsSyncing] = useState(false);

  const handleSyncToCalendar = async () => {
    let tokens = googleCalendarService.getTokens(currentUser?.id);
    
    // Check if we have shoots to sync FIRST
    const shootingsToSync = shootings.filter(s => 
      s.quarter === activeQuarter && (!activeClientId || s.clientId === activeClientId)
    );

    if (shootingsToSync.length === 0) {
      toast.error('No hay jornadas planificadas para sincronizar en este trimestre.');
      return;
    }

    if (!tokens) {
      try {
        await googleCalendarService.connectCalendar(currentUser?.id as string);
        tokens = googleCalendarService.getTokens(currentUser?.id);
        toast.info('Google Calendar conectado exitosamente.');
      } catch (error: any) {
        console.error('Auth URL error:', error);
        toast.error('Error al conectar con Google Calendar.');
        return;
      }
    }

    setIsSyncing(true);
    const toastId = toast.loading('Sincronizando con Google Calendar...');
    
    try {
      const events: GoogleCalendarEvent[] = shootingsToSync.map(s => {
        const start = new Date(s.date + 'T' + (s.startTime || '09:00') + ':00');
        const end = new Date(s.date + 'T' + (s.endTime || '18:00') + ':00');

        return {
          title: `Producción: ${s.name || (clients.find(c => c.id === s.clientId)?.name)}`,
          description: `Jornada de producción en ${s.location}. Piezas a grabar: ${s.contentIds.length}. Observaciones: ${s.observations || 'Ninguna'}`,
          start: start.toISOString(),
          end: end.toISOString()
        };
      });

      await googleCalendarService.syncEvents(tokens, events);
      toast.success('Jornadas sincronizadas exitosamente con Google Calendar.', { id: toastId });
    } catch (error: any) {
      console.error('Sync error:', error);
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
        toast.success('Cuenta de Google conectada correctamente.');
        handleSyncToCalendar();
      }
    };
    window.addEventListener('message', handleAuthMessage);
    return () => window.removeEventListener('message', handleAuthMessage);
  }, [shootings, activeClientId, activeQuarter, currentUser]);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8 pb-10"
    >
      {/* Header Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6 bg-white p-4 sm:p-6 rounded-3xl border border-[#E2E8F0] shadow-sm mb-6 sm:mb-8">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-purple-50 rounded-2xl flex items-center justify-center text-purple-600 shadow-inner shrink-0">
            <Camera size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-1 italic">Módulo de Producción Raw</p>
            <h4 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic leading-none truncate">
              {activeClient?.name || 'Todos los Clientes'}
            </h4>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
           <button 
                onClick={handleSyncToCalendar}
                disabled={isSyncing}
                className="w-full sm:w-auto flex sm:flex-none items-center justify-center gap-2.5 px-4 sm:px-6 py-3 sm:py-3.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all font-black uppercase text-[10px] tracking-widest italic shadow-lg shadow-emerald-900/10 disabled:opacity-50"
              >
                {isSyncing ? <Loader2 size={16} className="animate-spin" /> : <Calendar size={16} />}
                {isSyncing ? 'SINCRONIZANDO...' : 'SYNC CALENDAR'}
           </button>
           <div className="w-full sm:w-auto flex flex-wrap bg-slate-50 p-1 rounded-2xl border border-slate-100">
              <button 
                onClick={() => setView('pending')}
                className={`flex-1 sm:flex-none px-3 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-wider sm:tracking-widest transition-all ${view === 'pending' ? 'bg-white text-purple-600 shadow-sm' : 'text-slate-400'}`}
              >
                POR GRABAR
              </button>
              <button 
                onClick={() => setView('shootings')}
                className={`flex-1 sm:flex-none px-3 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-wider sm:tracking-widest transition-all ${view === 'shootings' ? 'bg-white text-purple-600 shadow-sm' : 'text-slate-400'}`}
              >
                JORNADAS
              </button>
              <button 
                onClick={() => setView('designs')}
                className={`flex-1 sm:flex-none px-3 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-wider sm:tracking-widest transition-all ${view === 'designs' ? 'bg-white text-purple-600 shadow-sm' : 'text-slate-400'}`}
              >
                DISEÑOS
              </button>
           </div>
           <button 
            onClick={onClientPickerOpen}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 sm:px-6 py-3 sm:py-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-[10px] font-black uppercase tracking-widest text-[#2563EB] hover:bg-blue-50 hover:border-blue-200 transition-all shadow-sm italic"
          >
            Filtrar Cliente
            <ChevronDown size={14} />
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard 
          label="PENDIENTES DE GRABACIÓN" 
          value={stats.total} 
          icon={<Video className="text-amber-500" />}
          color="amber"
          detail={`${stats.withShootings} con jornada asignada`}
        />
        <StatCard 
          label="CONTENIDO EN CRUDO" 
          value={stats.raw} 
          icon={<PlayCircle className="text-emerald-500" />}
          color="emerald"
          detail="Subido a Photos"
        />
        <StatCard 
          label="PRÓXIMA JORNADA" 
          value={shootings.sort((a,b) => new Date(a.date + 'T12:00:00').getTime() - new Date(b.date + 'T12:00:00').getTime()).find(s => s.status === 'Planificada')?.date || '---'} 
          icon={<Calendar className="text-blue-500" />}
          color="blue"
          detail="Fecha confirmada"
        />
      </div>

      {view === 'pending' ? (
        <PendingView 
          pendingContent={pendingContent}
          allShootings={shootings}
          clients={clients}
          layout={layout}
          onLayoutChange={setLayout}
          onUpdateContent={onUpdateContent}
        />
      ) : view === 'shootings' ? (
        <ShootingsView 
          shootings={shootings}
          clients={clients}
          users={users}
          activeQuarter={activeQuarter}
          activeClientId={activeClientId}
          allCampaigns={allCampaigns}
          properties={properties}
          onAdd={onAddShooting}
          onUpdate={onUpdateShooting}
          onDelete={onDeleteShooting}
          onUpdateContent={onUpdateContent}
          onUpdateMultipleContent={onUpdateMultipleContent}
        />
      ) : (
        <DesignsView 
          campaigns={allCampaigns}
          clients={clients}
          activeQuarter={activeQuarter}
          activeClientId={activeClientId}
          onUpdateContent={onUpdateContent}
        />
      )}
    </motion.div>
  );
};

const StatCard: React.FC<{ label: string, value: string | number, icon: React.ReactNode, color: string, detail: string }> = ({ label, value, icon, color, detail }) => {
  const colorMap: any = {
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    purple: 'bg-purple-50 text-purple-600 border-purple-100',
  };

  return (
    <div className="bg-white p-6 rounded-3xl border border-[#E2E8F0] shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className={`p-3 rounded-2xl ${colorMap[color]} border`}>
          {icon}
        </div>
      </div>
      <div>
        <p className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-1">{label}</p>
        <div className="flex items-baseline gap-2">
          <h3 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter">{value}</h3>
        </div>
        <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase tracking-wide italic">{detail}</p>
      </div>
    </div>
  );
};

/* --- VIEWS --- */

const PendingView: React.FC<{ 
  pendingContent: CalendarContent[], 
  allShootings: Shooting[],
  clients: Client[],
  layout: 'grid' | 'list',
  onLayoutChange: (l: 'grid' | 'list') => void,
  onUpdateContent: (id: string, updates: Partial<CalendarContent>) => void
}> = ({ pendingContent, allShootings, clients, layout, onLayoutChange, onUpdateContent }) => {
  const [selectedContent, setSelectedContent] = useState<CalendarContent | null>(null);
  const [filter, setFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');

  const filteredContent = useMemo(() => {
    if (filter === 'assigned') return pendingContent.filter(c => c.shootingId);
    if (filter === 'unassigned') return pendingContent.filter(c => !c.shootingId);
    return pendingContent;
  }, [pendingContent, filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-4 sm:gap-6">
          <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter">Contenido a crear</h2>
          <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
            <button 
              onClick={() => onLayoutChange('grid')}
              className={`p-2 rounded-lg transition-all ${layout === 'grid' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`}
            >
              <LayoutGrid size={16} />
            </button>
            <button 
              onClick={() => onLayoutChange('list')}
              className={`p-2 rounded-lg transition-all ${layout === 'list' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`}
            >
              <List size={16} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex flex-wrap bg-slate-100 p-1 rounded-xl border border-slate-200 w-full sm:w-auto">
            <button 
              onClick={() => setFilter('all')}
              className={`flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider sm:tracking-widest transition-all ${filter === 'all' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-400'}`}
            >
              Todos
            </button>
            <button 
              onClick={() => setFilter('assigned')}
              className={`flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider sm:tracking-widest transition-all ${filter === 'assigned' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-400'}`}
            >
              Asignados
            </button>
            <button 
              onClick={() => setFilter('unassigned')}
              className={`flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider sm:tracking-widest transition-all ${filter === 'unassigned' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-400'}`}
            >
              Sin Asignar
            </button>
          </div>
          <div className="text-[10px] font-black bg-[#0F172A] text-white px-3 py-1.5 rounded-xl uppercase tracking-widest">
            {filteredContent.length} PIEZAS
          </div>
        </div>
      </div>

      {layout === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredContent.map((content, idx) => {
            const shooting = allShootings.find(s => s.id === content.shootingId);
            const client = clients.find(c => c.id === content.clientId);
            return (
              <div 
                key={`${content.id}-${idx}`} 
                onClick={() => setSelectedContent(content)}
                className="bg-white rounded-3xl border border-[#E2E8F0] shadow-sm overflow-hidden flex flex-col group hover:shadow-xl hover:scale-[1.01] transition-all cursor-pointer"
              >
                <div className="p-6 flex-1">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <div className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-700 text-[9px] font-black uppercase tracking-wider">
                        {content.format}
                      </div>
                      <span className="text-[9px] font-bold text-blue-600 uppercase tracking-widest opacity-60">{client?.name}</span>
                    </div>
                    {shooting && (
                      <div className="flex items-center gap-1.5 text-[9px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100">
                        <Calendar size={10} /> {shooting.date}
                      </div>
                    )}
                  </div>
                  
                  <h4 className="text-lg font-black text-[#0F172A] leading-tight mb-4 uppercase italic">
                    {content.title}
                  </h4>

                  <div className="flex items-center gap-3 mb-4">
                     <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${content.shootingId ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                          {content.shootingId ? (shooting?.name || 'Jornada Asignada') : 'Sin Jornada'}
                        </span>
                     </div>
                  </div>

                  {content.shootingId && shooting && (
                    <div className="mb-4 bg-emerald-50/50 p-3 rounded-xl border border-emerald-100/50 flex items-center gap-3">
                      <Calendar size={14} className="text-emerald-600" />
                      <div>
                        <p className="text-[9px] font-black text-emerald-600 uppercase tracking-widest leading-none">Grabación Confirmada</p>
                        <p className="text-[10px] font-bold text-emerald-800 mt-1">
                          {shooting.name || shooting.location} • {shooting.date}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                     <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1 italic">Instrucciones de Grabación</p>
                        <p className="text-[11px] text-[#1E293B] font-medium leading-relaxed line-clamp-4 italic">
                          {content.script || 'Sin guión definido...'}
                        </p>
                     </div>
                  </div>
                </div>

                <div className="px-6 py-4 bg-slate-50 border-t border-slate-100">
                  <button 
                    className="w-full py-3 bg-white border border-[#E2E8F0] text-[#0F172A] rounded-xl text-[10px] font-black uppercase tracking-widest group-hover:bg-[#0F172A] group-hover:text-white group-hover:border-[#0F172A] transition-all"
                  >
                    Ver Detalles y Guión
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Contenido</th>
                  <th className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Cliente</th>
                  <th className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Jornada</th>
                  <th className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Instrucciones</th>
                  <th className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredContent.map((content, idx) => {
                  const shooting = allShootings.find(s => s.id === content.shootingId);
                  const client = clients.find(c => c.id === content.clientId);
                  return (
                    <tr key={`${content.id}-${idx}`} className="hover:bg-slate-50 transition-colors group cursor-pointer" onClick={() => setSelectedContent(content)}>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-purple-50 rounded-lg flex items-center justify-center text-purple-600">
                            <Video size={14} />
                          </div>
                          <div>
                            <p className="text-xs font-black text-[#0F172A] uppercase italic leading-tight">{content.title}</p>
                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">{content.format}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest">{client?.name}</p>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className={`w-1.5 h-1.5 rounded-full ${content.shootingId ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold text-slate-500 uppercase">
                              {shooting ? shooting.date : 'Sin Jornada'}
                            </span>
                            {shooting?.name && <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">{shooting.name}</span>}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-[10px] text-slate-400 font-medium italic truncate max-w-[200px]">
                          {content.script || 'Sin guión cargado'}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button className="p-2 bg-slate-100 text-slate-400 rounded-lg group-hover:bg-[#0F172A] group-hover:text-white transition-all">
                          <ChevronRight size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AnimatePresence>
        {selectedContent && (
          <ContentDetailModal 
            content={selectedContent}
            clientId={selectedContent.clientId || ''}
            clients={clients}
            shooting={allShootings.find(s => s.id === selectedContent.shootingId)}
            onClose={() => setSelectedContent(null)}
            onUpdate={(updates) => {
              onUpdateContent(selectedContent.id, updates);
              setSelectedContent({...selectedContent, ...updates});
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

const ShootingsView: React.FC<{ 
  shootings: Shooting[], 
  clients: Client[],
  users: User[],
  activeQuarter: Quarter,
  activeClientId: string | null,
  allCampaigns: Campaign[],
  properties: Property[],
  onAdd: (s: Shooting) => void,
  onUpdate: (s: Shooting) => void,
  onDelete: (id: string) => void,
  onUpdateContent: (id: string, updates: Partial<CalendarContent>) => void,
  onUpdateMultipleContent: (updatesMap: Record<string, Partial<CalendarContent>>) => void
}> = ({ shootings, clients, users, activeQuarter, activeClientId, allCampaigns, properties, onAdd, onUpdate, onDelete, onUpdateContent, onUpdateMultipleContent }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingShooting, setEditingShooting] = useState<Shooting | null>(null);
  const [expandedShooting, setExpandedShooting] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const filteredShootings = useMemo(() => {
    return shootings
      .filter(s => {
        if ((s as any).isArchived) return false;
        const clientMatch = !activeClientId || s.clientId === activeClientId;
        const quarterMatch = s.quarter === activeQuarter;
        const client = clients.find(c => c.id === s.clientId);
        const searchMatch = !searchTerm || (
          (s.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
          (s.location || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
          (client?.name?.toLowerCase().includes(searchTerm.toLowerCase()) || false)
        );
        return clientMatch && quarterMatch && searchMatch;
      })
      .sort((a,b) => new Date(b.date + 'T12:00:00').getTime() - new Date(a.date + 'T12:00:00').getTime());
  }, [shootings, activeClientId, activeQuarter, searchTerm, clients]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter">Gestión de Jornadas</h2>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 md:max-w-md">
           <div className="relative flex-1">
             <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
             <input 
               placeholder="Buscar jornada por nombre, cliente o locación..."
               value={searchTerm}
               onChange={(e) => setSearchTerm(e.target.value)}
               className="w-full bg-white border border-[#E2E8F0] rounded-xl pl-10 pr-4 py-3 text-xs outline-none focus:border-blue-400 transition-all font-bold italic uppercase"
             />
           </div>
           <button 
            onClick={() => { setEditingShooting(null); setIsModalOpen(true); }}
            className="w-full sm:w-auto flex items-center justify-center gap-1 bg-[#0F172A] text-white px-5 sm:px-6 py-3 rounded-2xl font-black uppercase tracking-widest text-[10px] hover:scale-105 transition-all shadow-xl whitespace-nowrap"
          >
            <Plus size={16} /> Nueva Jornada
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {filteredShootings.length === 0 ? (
          <div className="bg-white p-20 rounded-[48px] border-2 border-dashed border-slate-100 flex flex-col items-center text-center">
             <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center text-slate-300 mb-6">
                <Calendar size={40} />
             </div>
             <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest italic mb-2">No se encontraron jornadas</h3>
             <p className="text-xs text-slate-300 font-bold uppercase tracking-wide">Intenta con otro filtro o crea una nueva arriba</p>
          </div>
        ) : filteredShootings.map(shooting => {
          const client = clients.find(c => c.id === shooting.clientId);
          const isExpanded = expandedShooting === shooting.id;
          const assignedMembers = users.filter(u => shooting.teamMemberIds?.includes(u.id));
          
          return (
            <div key={shooting.id} className="bg-white rounded-3xl border border-[#E2E8F0] shadow-sm overflow-hidden transition-all">
              <div 
                className={`p-6 flex flex-wrap items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors ${isExpanded ? 'bg-slate-50 border-b border-slate-100' : ''}`}
                onClick={() => setExpandedShooting(isExpanded ? null : shooting.id)}
              >
                <div className="flex items-center gap-6">
                  <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm text-center min-w-[100px]">
                    <div className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">{new Date(shooting.date + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short' })}</div>
                    <div className="text-xl font-black text-[#0F172A] leading-none uppercase italic">{shooting.date.split('-').reverse().slice(0,2).join('/')}</div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest ${
                        shooting.status === 'Planificada' ? 'bg-blue-100 text-blue-700' :
                        shooting.status === 'En Progreso' ? 'bg-amber-100 text-amber-700' :
                        shooting.status === 'Completada' ? 'bg-emerald-100 text-emerald-700' :
                        'bg-slate-100 text-slate-500'
                      }`}>
                        {shooting.status}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 opacity-60">ID: {shooting.id.split('-')[0]}</span>
                    </div>
                    <h3 className="text-lg font-black text-[#0F172A] italic uppercase tracking-tight">
                      {shooting.name || client?.name || 'Jornada Sin Nombre'}
                    </h3>
                    {shooting.name && client && (
                      <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest -mt-0.5 mb-1">{client.name}</p>
                    )}
                    <div className="flex items-center gap-4 text-[10px] text-slate-500 font-bold uppercase">
                      <span className="flex items-center gap-1"><MapPin size={12} className="text-slate-400" /> {shooting.location}</span>
                      <span className="flex items-center gap-1"><Clock size={12} className="text-slate-400" /> {shooting.startTime || '--:--'}hs</span>
                    </div>

                    {assignedMembers.length > 0 && (
                      <div className="flex items-center gap-1 mt-2">
                        {assignedMembers.map(u => (
                          <div key={u.id} className="w-5 h-5 rounded-full bg-slate-200 border border-white flex items-center justify-center text-[7px] font-black uppercase overflow-hidden" title={u.name}>
                            {u.avatar ? <img src={u.avatar} alt="" className="w-full h-full object-cover" /> : u.name.charAt(0)}
                          </div>
                        ))}
                        <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-1">{assignedMembers.length} Miembros</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-6 mt-4 lg:mt-0">
                  <div className="text-right">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">{shooting.contentIds.length} PIEZAS</p>
                    {shooting.isConfirmedByClient && (
                      <span className="text-[9px] text-emerald-600 font-black uppercase tracking-wider flex items-center justify-end gap-1 mt-1">
                        <CheckCircle2 size={12} /> Cliente Confirmado
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button 
                      onClick={(e) => { e.stopPropagation(); setEditingShooting(shooting); setIsModalOpen(true); }}
                      className="p-3 bg-white border border-[#E2E8F0] text-slate-400 hover:text-blue-600 rounded-xl transition-all"
                      title="Editar Jornada"
                    >
                      <MoreHorizontal size={18} />
                    </button>
                    <button 
                      onClick={(e) => { 
                        e.stopPropagation(); 
                        if (confirm('¿Estás seguro de que quieres eliminar esta jornada?')) {
                          onDelete(shooting.id);
                        }
                      }}
                      className="p-3 bg-white border border-[#E2E8F0] text-slate-400 hover:text-red-600 rounded-xl transition-all"
                      title="Eliminar Jornada"
                    >
                      <Trash2 size={18} />
                    </button>
                    <button className={`p-3 rounded-xl transition-all ${isExpanded ? 'bg-[#0F172A] text-white rotate-180' : 'bg-slate-100 text-slate-400'}`}>
                      <ChevronDown size={18} />
                    </button>
                  </div>
                </div>
              </div>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden bg-[#F8FAFC]/50"
                  >
                    <div className="p-4 sm:p-8">
                       <ShootingCommand 
                          shooting={shooting}
                          allCampaigns={allCampaigns}
                          clients={clients}
                          activeQuarter={activeQuarter}
                          onUpdateContent={onUpdateContent}
                          onStatusChange={(status) => onUpdate({...shooting, status})}
                       />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <ShootingFormModal 
            shooting={editingShooting}
            clients={clients}
            users={users}
            activeQuarter={activeQuarter}
            properties={properties}
            allCampaigns={allCampaigns}
            onClose={() => setIsModalOpen(false)}
            onSave={async (s) => {
              // Relational sync
              const oldShooting = shootings.find(sh => sh.id === s.id);
              const oldContentIds = oldShooting?.contentIds || [];
              const newContentIds = s.contentIds;

              const updatesMap: Record<string, Partial<CalendarContent>> = {};

              // Items removed from this shooting
              const removed = oldContentIds.filter(id => !newContentIds.includes(id));
              removed.forEach(id => {
                updatesMap[id] = { 
                  shootingId: '', 
                  shootingDate: '', 
                  shootingLocation: '' 
                };
              });

              // Items added to this shooting
              const added = newContentIds.filter(id => !oldContentIds.includes(id));
              added.forEach(id => {
                updatesMap[id] = { 
                  shootingId: s.id,
                  shootingDate: s.date,
                  shootingLocation: s.location
                };
              });

              // Perform batch update
              if (Object.keys(updatesMap).length > 0) {
                await onUpdateMultipleContent(updatesMap);
              }

              if (editingShooting) onUpdate(s);
              else onAdd(s);
              setIsModalOpen(false);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

/* --- RECORDING COMMAND (CHECKLIST FOR THE DAY) --- */

const ShootingCommand: React.FC<{
  shooting: Shooting,
  allCampaigns: Campaign[],
  clients: Client[],
  activeQuarter: Quarter,
  onUpdateContent: (id: string, updates: Partial<CalendarContent>) => void,
  onStatusChange: (status: 'Planificada' | 'En Progreso' | 'Completada' | 'Cancelada') => void
}> = ({ shooting, allCampaigns, clients, activeQuarter, onUpdateContent, onStatusChange }) => {
  const contents = useMemo(() => {
    return (allCampaigns || [])
      .filter(c => matchesCampaignClient(c, shooting.clientId, clients) && matchesCampaignQuarter(c, activeQuarter))
      .flatMap(camp => (camp?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])))
      .filter(c => (shooting.contentIds || []).includes(c.id));
  }, [allCampaigns, shooting.clientId, shooting.contentIds, activeQuarter, clients]);

  const [expandedContent, setExpandedContent] = useState<string | null>(null);

  const completedCount = contents.filter(c => c.status === 'Crudo').length;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 bg-white p-4 sm:p-8 rounded-3xl sm:rounded-[32px] border border-slate-100 shadow-sm">
        <div className="flex items-center gap-4 sm:gap-6 min-w-0">
          <div className="w-12 h-12 sm:w-16 sm:h-16 bg-blue-50 rounded-2xl sm:rounded-[24px] flex items-center justify-center text-blue-600 shadow-inner shrink-0">
            <ClipboardList size={28} />
          </div>
          <div className="min-w-0">
            <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter mb-1">Comanda de Grabación</h3>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">{completedCount} de {contents.length} piezas listas para edición</p>
          </div>
        </div>
        
        <div className="flex flex-wrap gap-2.5 sm:gap-3">
          <button 
            onClick={() => {
              const client = clients.find(c => c.id === shooting.clientId);
              exportShootingScriptsToDocx(shooting, contents, client);
            }}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 sm:px-6 py-3 bg-white border border-slate-200 text-blue-600 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-50 hover:border-blue-200 transition-all shadow-sm"
          >
            <FileText size={16} /> DOWNLOAD .DOCX
          </button>
          <button 
            onClick={() => onStatusChange('En Progreso')}
            disabled={shooting.status === 'En Progreso'}
            className={`flex-1 sm:flex-none px-4 sm:px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all ${shooting.status === 'En Progreso' ? 'bg-amber-100 text-amber-600 border border-amber-200 cursor-default' : 'bg-slate-100 text-slate-600 hover:bg-amber-500 hover:text-white'}`}
          >
            {shooting.status === 'En Progreso' ? 'GRABANDO EN VIVO' : 'INICIAR JORNADA'}
          </button>
          <button 
            onClick={() => onStatusChange('Completada')}
            className="w-full sm:w-auto bg-[#0F172A] text-white px-6 sm:px-8 py-3 rounded-2xl font-black uppercase tracking-widest text-[10px] hover:scale-105 transition-all shadow-xl"
          >
            FINALIZAR TODO
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {contents.map((content, idx) => {
          const isDone = content.status === 'Crudo';
          const isExpanded = expandedContent === content.id;

          return (
            <div key={`${content.id}-${idx}`} className={`bg-white rounded-3xl border transition-all ${isDone ? 'border-emerald-100 bg-emerald-50/20' : 'border-[#E2E8F0]'}`}>
              <div 
                className="p-6 flex flex-wrap items-center justify-between cursor-pointer"
                onClick={() => setExpandedContent(isExpanded ? null : content.id)}
              >
                <div className="flex items-center gap-6">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-black italic shadow-inner ${isDone ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400'}`}>
                    {isDone ? <CheckCircle2 size={24} /> : idx + 1}
                  </div>
                  <div>
                    <h4 className={`text-base font-black italic uppercase tracking-tight ${isDone ? 'text-emerald-700' : 'text-[#0F172A]'}`}>{content.title}</h4>
                    <div className="flex items-center gap-3 text-[9px] font-bold uppercase tracking-widest text-slate-400 mt-1">
                      <span>{content.format}</span>
                      <span className="w-1 h-1 rounded-full bg-slate-200" />
                      <span>{isDone ? 'CONTENIDO CRUDO OK' : 'PENDIENTE DE CAPTURA'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                   {content.rawContentUrl && (
                     <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg border border-blue-100 text-[10px] font-black uppercase italic">
                       <LinkIcon size={12} /> Link ok
                     </div>
                   )}
                   <button className={`p-2 rounded-xl transition-all ${isExpanded ? 'bg-[#0F172A] text-white rotate-180' : 'text-slate-400'}`}>
                     <ChevronDown size={18} />
                   </button>
                </div>
              </div>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 sm:px-8 pb-6 sm:pb-8 pt-2 space-y-6">
                       <div className="p-4 sm:p-6 bg-slate-50 rounded-3xl sm:rounded-[32px] border border-slate-100">
                          <h5 className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-3 flex items-center gap-2 italic">
                            <FileText size={14} className="text-blue-500" /> Guión Técnico & Instrucciones
                          </h5>
                          <p className="text-xs text-[#1E293B] font-medium leading-relaxed italic whitespace-pre-wrap">
                            {content.script || 'Sin instrucciones detalladas...'}
                          </p>
                       </div>

                       <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div className="space-y-2">
                             <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2 italic">Link a Photos (Material Crudo)</label>
                             <div className="relative group">
                                <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-blue-500 transition-colors" size={16} />
                                <input 
                                  placeholder="Pegar link de Google Photos aquí..."
                                  value={content.rawContentUrl || ''}
                                  onChange={(e) => onUpdateContent(content.id, { rawContentUrl: e.target.value })}
                                  className="w-full bg-white border-2 border-slate-100 rounded-2xl pl-12 pr-6 py-4 text-xs font-bold outline-none focus:border-blue-200 transition-all shadow-inner"
                                />
                             </div>
                          </div>
                          <div className="space-y-2">
                             <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2 italic">Observaciones de la Toma</label>
                             <div className="relative group">
                                <MessageSquare className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-blue-500 transition-colors" size={16} />
                                <input 
                                  placeholder="¿Pasó algo durante la grabación?"
                                  value={content.shootingObservations || ''}
                                  onChange={(e) => onUpdateContent(content.id, { shootingObservations: e.target.value })}
                                  className="w-full bg-white border-2 border-slate-100 rounded-2xl pl-12 pr-6 py-4 text-xs font-bold outline-none focus:border-blue-200 transition-all shadow-inner"
                                />
                             </div>
                          </div>
                       </div>

                       <div className="flex gap-4 pt-4">
                          <button 
                            onClick={() => onUpdateContent(content.id, { status: isDone ? 'Aprobado' : 'Crudo' })}
                            className={`flex-1 py-4 px-4 rounded-2xl font-black uppercase tracking-wider sm:tracking-[0.2em] text-[10px] italic transition-all flex items-center justify-center gap-3 shadow-xl ${
                              isDone ? 'bg-slate-100 text-slate-400' : 'bg-emerald-500 text-white hover:scale-[1.02] active:scale-95'
                            }`}
                          >
                            <CheckCircle2 size={18} />
                            {isDone ? 'REVOCAR ESTADO CRUDO' : 'FILMADO OK - EN CRUDO'}
                          </button>
                       </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* --- FORM MODAL --- */

const ShootingFormModal: React.FC<{ 
  shooting: Shooting | null, 
  clients: Client[], 
  users: User[],
  activeQuarter: Quarter, 
  properties: Property[],
  allCampaigns: Campaign[],
  onClose: () => void, 
  onSave: (s: Shooting) => void 
}> = ({ shooting, clients, users, activeQuarter, properties, allCampaigns, onClose, onSave }) => {
  const [formData, setFormData] = useState<Shooting>(shooting || {
    id: `shot-${Math.random().toString(36).substr(2, 9)}`,
    name: '',
    clientId: '',
    quarter: activeQuarter,
    date: new Date().toISOString().split('T')[0],
    location: '',
    status: 'Planificada',
    contentIds: [],
    teamMemberIds: [],
    startTime: '09:00',
    endTime: '13:00'
  });

  const availableContent = useMemo(() => {
    if (!formData.clientId) return [];
    return (allCampaigns || [])
      .filter(c => matchesCampaignClient(c, formData.clientId, clients) && matchesCampaignQuarter(c, activeQuarter))
      .flatMap(camp => (camp?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])))
      // Only show reels that are not assigned yet, OR are assigned to THIS current shooting being edited
      .filter(c => 
        (c.format === 'Reel' || c.format === 'TikTok' || c.format === 'YouTube') && 
        (c.status === 'Pendiente' || c.status === 'Crudo') &&
        (!c.shootingId || c.shootingId === formData.id)
      );
  }, [formData.clientId, allCampaigns, activeQuarter, formData.id, clients]);

  const toggleContent = (id: string) => {
    setFormData(prev => ({
      ...prev,
      contentIds: prev.contentIds.includes(id) 
        ? prev.contentIds.filter(i => i !== id) 
        : [...prev.contentIds, id]
    }));
  };

  const toggleMember = (userId: string) => {
    const currentMembers = formData.teamMemberIds || [];
    setFormData({
      ...formData,
      teamMemberIds: currentMembers.includes(userId)
        ? currentMembers.filter(id => id !== userId)
        : [...currentMembers, userId]
    });
  };

  const clientProperties = properties.filter(p => p.clientId === formData.clientId);

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-2.5 sm:p-4 md:p-10 bg-[#0F172A]/90 backdrop-blur-xl" onClick={onClose}>
      <motion.div 
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ opacity: 0, y: 50 }}
        className="bg-white rounded-3xl md:rounded-[48px] shadow-2xl w-full max-w-5xl max-h-[92dvh] md:max-h-[85vh] overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 sm:p-8 md:p-12 border-b border-slate-100 flex items-center justify-between gap-3 sticky top-0 bg-white z-10 shrink-0">
          <div className="min-w-0">
            <h3 className="text-xl sm:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none mb-2 sm:mb-3">Planificación de Captura</h3>
            <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest italic">Configuración de Jornada de Rodaje</p>
          </div>
          <button onClick={onClose} className="p-2.5 sm:p-4 bg-slate-50 hover:bg-slate-100 rounded-2xl sm:rounded-3xl transition-all text-slate-400 shrink-0">
            <XIcon size={22} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-8 md:p-12 custom-scrollbar bg-white">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-12">
             <div className="space-y-6 sm:space-y-10">
                <div className="space-y-3">
                  <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest ml-4 flex items-center gap-2">
                    <Video size={12} className="text-blue-500" /> Título de la Jornada
                  </label>
                  <input 
                    placeholder="Ej: Levantamiento Depto 402 - Client X"
                    value={formData.name || ''}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-[24px] px-6 py-4 outline-none font-bold text-sm focus:border-blue-200 transition-all shadow-inner italic uppercase"
                  />
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest ml-4 flex items-center gap-2">
                    <Users size={12} className="text-blue-500" /> Cliente / Marca
                  </label>
                  <select 
                    value={formData.clientId}
                    onChange={(e) => setFormData({...formData, clientId: e.target.value, contentIds: []})}
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-[24px] px-6 py-4 outline-none font-bold text-sm focus:border-blue-200 transition-all appearance-none shadow-inner"
                  >
                    <option value="">Seleccionar Cliente...</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-3 px-2">
                    <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest ml-4">Fecha de Grabación</label>
                    <div className="relative">
                      <div className="absolute left-6 top-1/2 -translate-y-1/2 text-blue-500 pointer-events-none">
                        <Calendar size={18} />
                      </div>
                      <input 
                        type="date"
                        value={formData.date}
                        onChange={(e) => setFormData({...formData, date: e.target.value})}
                        onClick={(e) => e.currentTarget.showPicker?.()}
                        className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-[24px] pl-16 pr-6 py-4 outline-none font-black text-sm focus:border-blue-200 transition-all shadow-inner cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="space-y-3 px-2">
                    <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest ml-4">Hora de Inicio</label>
                    <div className="relative">
                      <div className="absolute left-6 top-1/2 -translate-y-1/2 text-amber-500 pointer-events-none">
                        <Clock size={18} />
                      </div>
                      <input 
                        type="time"
                        value={formData.startTime}
                        onChange={(e) => setFormData({...formData, startTime: e.target.value})}
                        onClick={(e) => e.currentTarget.showPicker?.()}
                        className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-[24px] pl-16 pr-6 py-4 outline-none font-bold text-sm focus:border-blue-200 transition-all shadow-inner cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest ml-4 flex items-center gap-2">
                    <MapPin size={12} className="text-red-500" /> Ubicación del Rodaje
                  </label>
                  <div className="relative group">
                    <input 
                      list="locations"
                      placeholder="Ej: Oficina, Casa X, Bar..."
                      value={formData.location}
                      onChange={(e) => setFormData({...formData, location: e.target.value})}
                      className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-[24px] px-6 py-4 outline-none font-bold text-sm focus:border-blue-200 transition-all shadow-inner"
                    />
                    <datalist id="locations">
                      <option value="Oficina" />
                      <option value="Estudio" />
                      {clientProperties.map(p => <option key={p.id} value={p.name} />)}
                    </datalist>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest ml-4 italic">Asignar Equipo</label>
                  <div className="grid grid-cols-2 gap-3 max-h-[160px] overflow-y-auto no-scrollbar pr-2 leading-none p-1">
                    {users.filter(u => u.role !== 'client').map(u => (
                      <button 
                        key={u.id}
                        type="button"
                        onClick={() => toggleMember(u.id)}
                        className={`flex items-center gap-3 p-3 rounded-2xl border-2 transition-all ${
                          formData.teamMemberIds?.includes(u.id) 
                            ? 'bg-blue-50 border-blue-200 text-blue-700' 
                            : 'bg-white border-slate-100 text-slate-500 hover:border-slate-200'
                        }`}
                      >
                         <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-[10px] font-black uppercase overflow-hidden shrink-0">
                           {u.avatar ? <img src={u.avatar} alt="" className="w-full h-full object-cover" /> : u.name.charAt(0)}
                         </div>
                         <div className="text-left">
                            <p className="text-[10px] font-black uppercase leading-none">{u.name}</p>
                            <p className="text-[8px] font-bold opacity-60 uppercase mt-1">{u.role}</p>
                         </div>
                      </button>
                    ))}
                  </div>
                </div>
             </div>

             <div className="flex flex-col h-full bg-slate-50 p-4 sm:p-8 rounded-3xl sm:rounded-[48px] border border-slate-100">
                <div className="flex items-center justify-between mb-6">
                  <h4 className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest italic">Seleccionar Reel(s)</h4>
                  <span className="text-[9px] font-black bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-blue-600 shadow-sm">{formData.contentIds.length} ELEGIDOS</span>
                </div>
                
                <div className="flex-1 space-y-3 overflow-y-auto pr-2 custom-scrollbar">
                  {availableContent.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center py-10 opacity-30">
                      <PlayCircle size={48} className="mx-auto text-slate-300 mb-4" />
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest italic">{formData.clientId ? 'Sin Reels pendientes para este cliente' : 'Selecciona un cliente primero'}</p>
                    </div>
                  ) : (
                    availableContent.map((content, idx) => (
                      <div 
                        key={`${content.id}-${idx}`} 
                        onClick={() => toggleContent(content.id)}
                        className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between group ${formData.contentIds.includes(content.id) ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-xl scale-[1.02]' : 'bg-white border-[#E2E8F0] hover:border-blue-200'}`}
                      >
                         <div className="flex items-center gap-4">
                            <div className={`p-2.5 rounded-xl ${formData.contentIds.includes(content.id) ? 'bg-white/10' : 'bg-slate-50 text-slate-400'} transition-all`}>
                               {formData.contentIds.includes(content.id) ? <CheckCircle2 size={16} /> : <Video size={16} />}
                            </div>
                            <div>
                               <p className="text-xs font-black uppercase italic leading-tight mb-1">{content.title}</p>
                               <span className={`text-[9px] font-black uppercase tracking-widest ${formData.contentIds.includes(content.id) ? 'text-white/40' : 'text-slate-400'}`}>{content.format}</span>
                            </div>
                         </div>
                         <div className={`p-1.5 rounded-lg border flex items-center justify-center ${formData.contentIds.includes(content.id) ? 'bg-emerald-500 border-emerald-400' : 'bg-slate-50 border-slate-200'}`}>
                           {formData.contentIds.includes(content.id) ? <CheckSquare size={14} className="text-white" /> : <Square size={14} className="text-slate-200" />}
                         </div>
                      </div>
                    ))
                  )}
                </div>
             </div>
          </div>
        </div>

        <div className="p-4 sm:p-8 md:p-12 border-t border-slate-100 flex flex-col md:flex-row gap-3 sm:gap-6 shrink-0 bg-white items-center">
          <button onClick={onClose} className="w-full md:w-auto px-8 py-3.5 sm:py-4 text-slate-400 font-black uppercase tracking-widest text-[10px] italic hover:text-red-500 transition-all order-2 md:order-1">CANCELAR SELECCIÓN</button>
          <button 
            onClick={() => onSave(formData)} 
            disabled={!formData.clientId || formData.contentIds.length === 0}
            className="flex-1 w-full py-4 sm:py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-wider sm:tracking-[0.2em] text-[10px] italic hover:scale-[1.02] active:scale-95 transition-all shadow-2xl disabled:opacity-30 disabled:scale-100 order-1 md:order-2 flex items-center justify-center gap-3"
          >
            <Save size={18} />
            GUARDAR CONFIGURACIÓN DE JORNADA
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const ContentDetailModal: React.FC<{
  content: CalendarContent,
  clientId: string,
  clients: Client[],
  shooting?: Shooting,
  onClose: () => void,
  onUpdate: (updates: Partial<CalendarContent>) => void
}> = ({ content, clientId, clients, shooting, onClose, onUpdate }) => {
  const client = clients.find(c => c.id === clientId);
  const [comment, setComment] = useState('');
  
  // Can edit script ONLY if recording has started
  const canEditScript = shooting?.status === 'En Progreso';

  const handleAddComment = () => {
    if (!comment.trim()) return;
    const newComment: ContentComment = {
      id: Math.random().toString(36).substr(2, 9),
      author: 'Filmmaker', // Should use actual user name in prod
      role: 'filmmaker',
      text: comment,
      timestamp: new Date().toISOString()
    };
    onUpdate({ 
      feedbackHistory: [...(content.feedbackHistory || []), newComment] 
    });
    setComment('');
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-2.5 sm:p-4 md:p-10 bg-[#0F172A]/90 backdrop-blur-xl" onClick={onClose}>
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-white rounded-3xl sm:rounded-[40px] shadow-2xl w-full max-w-2xl max-h-[92dvh] overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 sm:p-8 border-b border-slate-100 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
             <div className="w-10 h-10 sm:w-12 sm:h-12 bg-purple-50 rounded-2xl flex items-center justify-center text-purple-600 shrink-0">
               <Video size={22} />
             </div>
             <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">{content.format}</p>
                  <span className="w-1 h-1 rounded-full bg-slate-300" />
                  <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest leading-none truncate">{client?.name || 'Cliente Desconocido'}</p>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-tight">{content.title}</h3>
             </div>
          </div>
          <button onClick={onClose} className="p-2.5 sm:p-3 bg-slate-50 hover:bg-slate-100 rounded-2xl transition-all text-slate-400 shrink-0">
            <XIcon size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6 sm:space-y-10 custom-scrollbar">
           {/* Section 1: Script (TOP) */}
           <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <h5 className="text-[10px] font-black text-[#0F172A] uppercase tracking-[0.2em] italic flex items-center gap-2">
                  <FileText size={14} className="text-blue-500" /> Guión & Instrucciones Técnicas
                </h5>
                {canEditScript && (
                  <span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg uppercase">Edición Habilitada (Record On)</span>
                )}
              </div>
              
              <div className="relative group">
                <textarea 
                  disabled={!canEditScript}
                  value={content.script || ''}
                  onChange={(e) => onUpdate({ script: e.target.value })}
                  placeholder={canEditScript ? "Escribe el guión final aquí..." : "El guión no se puede editar hasta iniciar la jornada."}
                  className={`w-full min-h-[160px] sm:min-h-[180px] p-4 sm:p-8 rounded-3xl sm:rounded-[32px] text-sm font-medium leading-relaxed italic border-2 transition-all outline-none resize-none shadow-inner ${
                    canEditScript 
                    ? 'bg-white border-blue-100 focus:border-blue-300 text-[#0F172A]' 
                    : 'bg-slate-50 border-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                />
                {!canEditScript && (
                  <div className="absolute top-4 right-4 text-slate-300">
                    <AlertCircle size={16} />
                  </div>
                )}
              </div>
           </div>

           {/* Section 2: Logistics */}
           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                 <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-4 italic flex items-center gap-2">
                   <Calendar size={12} /> Fecha y Horario
                 </label>
                 <div className="flex items-center gap-2">
                   <input 
                    type="date"
                    value={content.shootingDate || (shooting?.date || '')}
                    onChange={(e) => onUpdate({ shootingDate: e.target.value })}
                    className="flex-1 bg-white border-2 border-slate-100 rounded-2xl px-4 py-3 text-[11px] font-bold outline-none focus:border-blue-200"
                   />
                 </div>
              </div>
              <div className="space-y-3">
                 <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-4 italic flex items-center gap-2">
                   <MapPin size={12} /> Ubicación del Rodaje
                 </label>
                 <input 
                  placeholder="Ej: Oficina Central, Casa..."
                  value={content.shootingLocation || (shooting?.location || '')}
                  onChange={(e) => onUpdate({ shootingLocation: e.target.value })}
                  className="w-full bg-white border-2 border-slate-100 rounded-2xl px-4 py-3 text-[11px] font-bold outline-none focus:border-blue-200"
                 />
              </div>
           </div>

           {/* Section 3: Visual & Raw Assets */}
           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                 <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-4 italic">Link a Referencias</label>
                 <a 
                  href={content.visualReferences} 
                  target="_blank" 
                  rel="noreferrer"
                  className={`flex items-center justify-between p-4 rounded-2xl border transition-all ${content.visualReferences ? 'bg-blue-50 border-blue-100 text-blue-700 hover:bg-blue-100' : 'bg-slate-50 border-slate-100 text-slate-300'}`}
                >
                  <p className="text-[10px] font-bold uppercase truncate pr-4">{content.visualReferences ? 'Ver Referencia' : 'Sin Referencia'}</p>
                  <ExternalLink size={14} />
                </a>
              </div>
              <div className="space-y-3">
                 <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-4 italic">Material Crudo (Google Photos)</label>
                 <input 
                  placeholder="Link de entrega..."
                  value={content.rawContentUrl || ''}
                  onChange={(e) => onUpdate({ rawContentUrl: e.target.value })}
                  className="w-full bg-white border-2 border-blue-50 rounded-2xl px-4 py-3 text-[11px] font-bold outline-none focus:border-blue-200 shadow-sm"
                 />
              </div>
           </div>

           {/* Section 4: Comments & History */}
           <div className="space-y-6 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <h5 className="text-[10px] font-black text-[#0F172A] uppercase tracking-[0.2em] italic flex items-center gap-2">
                  <MessageSquare size={14} className="text-purple-500" /> Historial de Observaciones
                </h5>
                <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">{(content.feedbackHistory || []).length} Mensajes</span>
              </div>

              <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                {(content.feedbackHistory || []).length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                    <p className="text-[10px] text-slate-400 font-bold italic uppercase tracking-widest">Sin comentarios aún</p>
                  </div>
                ) : (
                  [...(content.feedbackHistory || [])]
                    .sort((a, b) => {
                      const timeA = Date.parse(a.timestamp) || new Date(a.timestamp).getTime() || 0;
                      const timeB = Date.parse(b.timestamp) || new Date(b.timestamp).getTime() || 0;
                      return timeB - timeA;
                    })
                    .map((c, i) => (
                    <div key={i} className={`p-4 rounded-3xl border ${c.role === 'filmmaker' ? 'bg-purple-50 border-purple-100 ml-3 sm:ml-8' : 'bg-white border-slate-100 mr-3 sm:mr-8'}`}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[8px] font-black uppercase text-slate-400">{c.author} • {new Date(c.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        <span className={`px-1.5 py-0.5 rounded-lg text-[7px] font-black uppercase ${c.role === 'filmmaker' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-500'}`}>{c.role}</span>
                      </div>
                      <p className="text-xs text-slate-700 font-medium italic leading-relaxed">{c.text}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="flex gap-2">
                <input 
                  placeholder="Escribir observación técnica..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="flex-1 min-w-0 bg-[#F8FAFC] border-2 border-slate-100 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs font-bold outline-none focus:border-purple-200"
                />
                <button 
                  onClick={handleAddComment}
                  className="p-3.5 sm:p-4 bg-[#0F172A] text-white rounded-2xl hover:scale-105 transition-all shadow-lg shrink-0"
                >
                  <ArrowRight size={20} />
                </button>
              </div>
           </div>
        </div>

        <div className="p-4 sm:p-8 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          <div className={`px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest shadow-sm text-center ${getStatusColor(content.status)}`}>
            Estado: {content.status === 'Crudo' ? 'CRUDO DISPONIBLE' : content.status}
          </div>
          <button 
            onClick={onClose}
            className="w-full sm:w-auto px-6 sm:px-10 py-3.5 sm:py-4 bg-[#0F172A] text-white rounded-[24px] text-[10px] font-black uppercase tracking-widest shadow-xl hover:scale-105 transition-all"
          >
            GUARDAR Y SALIR
          </button>
        </div>
      </motion.div>
    </div>
  );
};


/* --- DESIGNS VIEW --- */

interface DesignsViewProps {
  campaigns: Campaign[];
  clients: Client[];
  activeQuarter: Quarter;
  activeClientId: string | null;
  onUpdateContent: (id: string, updates: Partial<CalendarContent>) => void;
}

const DesignsView: React.FC<DesignsViewProps> = ({
  campaigns,
  clients,
  activeQuarter,
  activeClientId,
  onUpdateContent,
}) => {
  const [expandedSprint, setExpandedSprint] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const campaignsForQuarter = useMemo(() => {
    return campaigns.filter(camp => matchesCampaignQuarter(camp, activeQuarter) && (!activeClientId || matchesCampaignClient(camp, activeClientId, clients)));
  }, [campaigns, activeQuarter, activeClientId, clients]);

  const sprintsWithDesigns = useMemo(() => {
    const list: {
      sprintId: string;
      sprintName: string;
      sprintGoal: string;
      clientId: string;
      clientName: string;
      designs: CalendarContent[];
    }[] = [];

    campaignsForQuarter.forEach(camp => {
      const client = clients.find(c => c.id === camp.clientId);
      const clientName = client?.name || 'Cliente';
      
      (camp.sprints || []).forEach(sprint => {
        const designsInSprint = (sprint.weeks || [])
          .flatMap(w => w.contents || [])
          .filter(c => {
            const fmt = (c.format || '').toLowerCase();
            const searchMatch = !searchTerm || (
              (c.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
              clientName.toLowerCase().includes(searchTerm.toLowerCase())
            );
            // Include Post, Carrusel, Foto formats
            const isDesignFormat = fmt === 'carrusel' || fmt === 'foto' || fmt === 'fotos' || fmt === 'post' || fmt === 'posts';
            return isDesignFormat && searchMatch;
          });

        if (designsInSprint.length > 0) {
          list.push({
            sprintId: sprint.id,
            sprintName: sprint.name,
            sprintGoal: sprint.goal || 'Objetivo no definido',
            clientId: camp.clientId,
            clientName: clientName,
            designs: designsInSprint
          });
        }
      });
    });

    return list;
  }, [campaignsForQuarter, clients, searchTerm]);

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter flex items-center gap-2">
          <Palette className="text-purple-600" size={28} /> Control de Diseños
        </h2>
        <div className="flex items-center gap-4 flex-1 md:max-w-md">
           <div className="relative flex-1">
             <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
             <input 
               placeholder="Buscar diseño o cliente..."
               value={searchTerm}
               onChange={(e) => setSearchTerm(e.target.value)}
               className="w-full bg-white border border-[#E2E8F0] rounded-xl pl-10 pr-4 py-3 text-xs outline-none focus:border-blue-400 transition-all font-bold italic uppercase"
             />
           </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {sprintsWithDesigns.length === 0 ? (
          <div className="bg-white p-20 rounded-[48px] border-2 border-dashed border-slate-100 flex flex-col items-center text-center">
             <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center text-slate-300 mb-6">
                <Palette size={40} />
             </div>
             <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest italic mb-2">No se encontraron diseños</h3>
             <p className="text-xs text-slate-300 font-bold uppercase tracking-wide">Asegúrate de tener publicaciones en formato Carrusel o Foto para este trimestre</p>
          </div>
        ) : (
          sprintsWithDesigns.map(sprintItem => {
            const isExpanded = expandedSprint === sprintItem.sprintId;
            const totalPieces = sprintItem.designs.length;
            const approvedPieces = sprintItem.designs.filter(d => d.status === 'Aprobado' || d.status === 'Hecho' || d.status === 'Publicado').length;

            return (
              <div key={sprintItem.sprintId} className="bg-white rounded-3xl border border-[#E2E8F0] shadow-sm overflow-hidden transition-all">
                <div 
                  className={`p-6 flex flex-wrap items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors ${isExpanded ? 'bg-slate-50 border-b border-slate-100' : ''}`}
                  onClick={() => setExpandedSprint(isExpanded ? null : sprintItem.sprintId)}
                >
                  <div className="flex items-center gap-6">
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm text-center min-w-[100px] flex flex-col items-center justify-center">
                      <Palette className="text-purple-600 mb-1" size={20} />
                      <div className="text-[9px] font-black text-[#0F172A] leading-none uppercase italic">DISEÑO</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest bg-purple-100 text-purple-700">
                          {sprintItem.sprintName}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 opacity-60">Q3</span>
                      </div>
                      <h3 className="text-lg font-black text-[#0F172A] italic uppercase tracking-tight">
                        Objetivo: {sprintItem.sprintGoal}
                      </h3>
                      <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest -mt-0.5 mb-1">{sprintItem.clientName}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-6 mt-4 lg:mt-0">
                    <div className="text-right">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">{totalPieces} PIEZAS DE DISEÑO</p>
                      <span className="text-[9px] text-emerald-600 font-black uppercase tracking-wider flex items-center justify-end gap-1 mt-1">
                        {approvedPieces} aprobadas / listas
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button className={`p-3 rounded-xl transition-all ${isExpanded ? 'bg-[#0F172A] text-white rotate-180' : 'bg-slate-100 text-slate-400'}`}>
                        <ChevronDown size={18} />
                      </button>
                    </div>
                  </div>
                </div>

                <AnimatePresence>
                  {isExpanded && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden bg-[#F8FAFC]/50"
                    >
                      <div className="p-4 sm:p-8">
                         <DesignCommand 
                            sprintId={sprintItem.sprintId}
                            designs={sprintItem.designs}
                            clientName={sprintItem.clientName}
                            onUpdateContent={onUpdateContent}
                         />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

/* --- DESIGN COMMAND (CHECKLIST FOR THE DESIGNS) --- */

interface DesignCommandProps {
  sprintId: string;
  designs: CalendarContent[];
  clientName: string;
  onUpdateContent: (id: string, updates: Partial<CalendarContent>) => void;
}

const DesignCommand: React.FC<DesignCommandProps> = ({
  sprintId,
  designs,
  clientName,
  onUpdateContent,
}) => {
  const [expandedContent, setExpandedContent] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 bg-white p-6 rounded-[24px] border border-slate-100 shadow-sm">
        <div className="w-12 h-12 bg-purple-50 rounded-[16px] flex items-center justify-center text-purple-600 shadow-inner">
          <Layers size={24} />
        </div>
        <div>
          <h3 className="text-lg font-black text-[#0F172A] italic uppercase tracking-tighter mb-0.5">Comanda de Edición de Diseños</h3>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Edición, Copys y entrega de piezas gráficas para {clientName}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {designs.map((content, idx) => {
          const isDone = content.status === 'Aprobado' || content.status === 'Hecho' || content.status === 'Publicado';
          const isExpanded = expandedContent === content.id;

          return (
            <div key={`${content.id}-${idx}`} className={`bg-white rounded-3xl border transition-all ${isDone ? 'border-emerald-100 bg-emerald-50/20' : 'border-[#E2E8F0]'}`}>
              <div 
                className="p-6 flex flex-wrap items-center justify-between cursor-pointer"
                onClick={() => setExpandedContent(isExpanded ? null : content.id)}
              >
                <div className="flex items-center gap-6">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-black italic shadow-inner ${isDone ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400'}`}>
                    {isDone ? <CheckCircle2 size={24} /> : idx + 1}
                  </div>
                  <div>
                    <h4 className={`text-base font-black italic uppercase tracking-tight ${isDone ? 'text-emerald-700' : 'text-[#0F172A]'}`}>{content.title}</h4>
                    <div className="flex items-center gap-3 text-[9px] font-bold uppercase tracking-widest text-slate-400 mt-1">
                      <span>{content.format}</span>
                      <span className="w-1 h-1 rounded-full bg-slate-200" />
                      <span>{isDone ? 'DISEÑO COMPLETADO' : 'PENDIENTE DE DISEÑO'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                   {content.driveFinalUrl && (
                     <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg border border-blue-100 text-[10px] font-black uppercase italic">
                       <LinkIcon size={12} /> Entregado
                     </div>
                   )}
                   <button className={`p-2 rounded-xl transition-all ${isExpanded ? 'bg-[#0F172A] text-white rotate-180' : 'text-slate-400'}`}>
                     <ChevronDown size={18} />
                   </button>
                </div>
              </div>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 sm:px-8 pb-6 sm:pb-8 pt-2 space-y-6">
                       <div className="p-4 sm:p-6 bg-slate-50 rounded-3xl sm:rounded-[32px] border border-slate-100">
                          <h5 className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-3 flex items-center gap-2 italic">
                            <Layers size={14} className="text-blue-500" /> Cuerpo del Diseño (Imágenes/Carrusel)
                          </h5>
                          <textarea 
                            value={content.designCopy || ''}
                            onChange={(e) => onUpdateContent(content.id, { designCopy: e.target.value })}
                            placeholder="Escribe el cuerpo del diseño (imágenes/carrusel) aquí..."
                            className="w-full min-h-[150px] p-4 sm:p-6 bg-white border-2 border-slate-100 rounded-2xl text-xs font-bold outline-none focus:border-blue-200 transition-all shadow-inner custom-scrollbar resize-none"
                          />
                       </div>

                       <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div className="space-y-2">
                             <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2 italic">Link a la Entrega Final (Canva / Drive)</label>
                             <div className="relative group">
                                <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-blue-500 transition-colors" size={16} />
                                <input 
                                  placeholder="Pegar link de Canva o Drive aquí..."
                                  value={content.driveFinalUrl || ''}
                                  onChange={(e) => onUpdateContent(content.id, { driveFinalUrl: e.target.value })}
                                  className="w-full bg-white border-2 border-slate-100 rounded-2xl pl-12 pr-6 py-4 text-xs font-bold outline-none focus:border-blue-200 transition-all shadow-inner"
                                />
                             </div>
                          </div>
                          <div className="space-y-2">
                             <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2 italic">Observaciones / Notas de Feedback</label>
                             <div className="relative group">
                                <MessageSquare className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-blue-500 transition-colors" size={16} />
                                <input 
                                  placeholder="Escribe notas o feedback aquí..."
                                  value={content.feedbackNotes || ''}
                                  onChange={(e) => onUpdateContent(content.id, { feedbackNotes: e.target.value })}
                                  className="w-full bg-white border-2 border-slate-100 rounded-2xl pl-12 pr-6 py-4 text-xs font-bold outline-none focus:border-blue-200 transition-all shadow-inner"
                                />
                             </div>
                          </div>
                       </div>

                       <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
                         <button 
                           onClick={() => onUpdateContent(content.id, { status: 'Aprobado' })}
                           className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-md"
                         >
                           APROBAR DISEÑO
                         </button>
                         <button 
                           onClick={() => onUpdateContent(content.id, { status: 'Modificando' })}
                           className="w-full sm:w-auto px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-md"
                         >
                           PEDIR CAMBIOS
                         </button>
                       </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
};




