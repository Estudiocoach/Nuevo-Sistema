import React, { useMemo, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Logo from './ui/Logo';
import { 
  Bell, 
  ArrowRight, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  TrendingUp, 
  Zap, 
  MessageSquare, 
  Calendar,
  PlayCircle,
  Users,
  Camera,
  Star,
  Activity,
  ListTodo,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  ExternalLink,
  Send,
  Trello,
  BellRing,
  Settings,
  Search,
  Building2,
  Grid,
  Check,
  Sparkles,
  Filter,
  LayoutGrid,
  List,
  CheckCheck
} from 'lucide-react';
import { Client, Campaign, Task, User, CalendarContent } from '../types';
import { db } from '../services/firebase';
import { subscribeDeviceToPush } from '../lib/pushNotifications';
import { doc, updateDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { matchesCampaignClient, matchesCampaignQuarter } from '../lib/campaignUtils';

interface DashboardModuleProps {
  client: Client | undefined;
  campaigns: Campaign[];
  allCampaigns?: Campaign[];
  tasks: Task[];
  users: User[];
  currentUser: User | null;
  activeQuarter?: string;
  appNotifications?: any[];
  onUpdateNotification?: (id: string, update: any) => void;
  setActiveTab: (tab: any) => void;
  onNavigateToContent?: (contentId: string) => void;
  onSelectTask?: (task: Task) => void;
  clients?: Client[];
}

const cleanObject = (obj: any): any => {
  if (obj === undefined) return null;
  if (Array.isArray(obj)) {
    return obj
      .filter(item => item !== undefined)
      .map(item => cleanObject(item));
  }
  if (obj !== null && typeof obj === 'object') {
    const cleaned: any = {};
    Object.keys(obj).forEach(key => {
      const val = (obj as any)[key];
      if (val !== undefined) {
        cleaned[key] = cleanObject(val);
      }
    });
    return cleaned;
  }
  return obj;
};

export const DashboardModule: React.FC<DashboardModuleProps> = ({ 
  client, 
  campaigns, 
  allCampaigns,
  tasks, 
  users, 
  currentUser, 
  activeQuarter, 
  appNotifications = [], 
  onUpdateNotification, 
  setActiveTab, 
  onNavigateToContent, 
  onSelectTask, 
  clients = [] 
}) => {
  const [isTodoListOpen, setIsTodoListOpen] = useState(false);
  const [isNotificationsModalOpen, setIsNotificationsModalOpen] = useState(false);
  const [isTodoListModalOpen, setIsTodoListModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [readNotifications, setReadNotifications] = useState<Set<string>>(new Set());
  const [notifModalViewMode, setNotifModalViewMode] = useState<'cards' | 'list'>('cards');

  const [selectedMemberId, setSelectedMemberId] = useState<string | 'all'>('all');
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');

  React.useEffect(() => {
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  const handleRequestPush = async () => {
    if (!currentUser) return;
    const res = await subscribeDeviceToPush(currentUser);
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
    if (res.ok) {
      toast.success('Notificaciones push activadas en este dispositivo');
    } else if (res.reason === 'ios_install_required') {
      toast.info('En iPhone/iPad agrega primero la app a la pantalla de inicio desde Safari');
    } else if (res.reason === 'denied') {
      toast.error('Las notificaciones están bloqueadas en tu navegador.');
    } else if (res.reason === 'error' && res.error) {
      toast.error(res.error);
    }
  };

  // --- Dynamic Dashboard Logic ---

  const [viewMode, setViewMode] = useState<'quarter' | 'month'>('quarter');
  const [activeMonth, setActiveMonth] = useState<string>(new Date().getMonth().toString()); // 0-11

  // --- Prioridades de la Semana States & Calculations ---
  const [priorityView, setPriorityView] = useState<'calendar' | 'list'>('calendar');
  const [isPriorityManagerOpen, setIsPriorityManagerOpen] = useState(false);
  const [managerSearch, setManagerSearch] = useState('');
  const [managerClientFilter, setManagerClientFilter] = useState('all');
  const [managerPriorityFilter, setManagerPriorityFilter] = useState<'all' | 'priority' | 'normal'>('all');
  const [internalClientId, setInternalClientId] = useState<string | null>(null);
  const [selectedSprintId, setSelectedSprintId] = useState<string | null>(null);
  const [priorityClientMode, setPriorityClientMode] = useState<'single_client' | 'all_clients'>('single_client');
  const [clientSearchTerm, setClientSearchTerm] = useState('');
  const [priorityDisplayMode, setPriorityDisplayMode] = useState<'calendar' | 'list'>('calendar');

  const isDirector = useMemo(() => {
    return currentUser?.role === 'admin' || currentUser?.role === 'director';
  }, [currentUser]);

  const twoWeeksSprintDays = useMemo(() => {
    const startOfSprintWeek = (d: Date) => {
      const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const day = date.getDay(); // 0=Dom .. 5=Vie .. 6=Sáb
      const daysSinceFriday = (day - 5 + 7) % 7;
      date.setDate(date.getDate() - daysSinceFriday);
      return date;
    };

    const fridayThisSprint = startOfSprintWeek(new Date());
    const days: { date: Date; label: string; dateStr: string; isToday: boolean; isNextWeek: boolean }[] = [];
    
    for (let i = 0; i < 14; i++) {
      const d = new Date(fridayThisSprint);
      d.setDate(fridayThisSprint.getDate() + i);
      
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      
      const today = new Date();
      const isToday = d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
      
      const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
      const label = `${dayNames[d.getDay()]} ${d.getDate()}`;
      
      days.push({
        date: d,
        label,
        dateStr,
        isToday,
        isNextWeek: i >= 7
      });
    }
    return days;
  }, []);

  const managerAllContents = useMemo(() => {
    return (campaigns || [])
      .flatMap(camp => (camp?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => (w?.contents || []).map(c => ({
        ...c,
        campaignId: camp.id,
        clientId: camp.clientId,
        sprints: camp.sprints,
        sprintId: s.id,
        weekNumber: w.weekNumber
      })))));
  }, [campaigns]);

  const managerFilteredContents = useMemo(() => {
    return managerAllContents
      .filter(c => {
        if (managerSearch.trim() !== '') {
          return c.title.toLowerCase().includes(managerSearch.toLowerCase());
        }
        return true;
      })
      .filter(c => {
        if (managerClientFilter !== 'all') {
          return c.clientId === managerClientFilter;
        }
        return true;
      })
      .filter(c => {
        if (managerPriorityFilter === 'priority') {
          return c.isPriority === true;
        }
        if (managerPriorityFilter === 'normal') {
          return !c.isPriority;
        }
        return true;
      });
  }, [managerAllContents, managerSearch, managerClientFilter, managerPriorityFilter]);

  const togglePriority = async (contentId: string, campaignId: string) => {
    try {
      const pool = (allCampaigns && allCampaigns.length > 0) ? allCampaigns : campaigns;
      const campaign = pool.find(c => c.id === campaignId);
      if (!campaign) {
        toast.error('No se encontró la campaña');
        return;
      }
      
      const updatedSprints = JSON.parse(JSON.stringify(campaign.sprints));
      let found = false;
      
      updatedSprints.forEach((s: any) => {
        s.weeks.forEach((w: any) => {
          w.contents.forEach((c: any) => {
            if (c.id === contentId) {
              c.isPriority = !c.isPriority;
              found = true;
            }
          });
        });
      });
      
      if (found) {
        const campaignRef = doc(db, 'campaigns', campaignId);
        await updateDoc(campaignRef, cleanObject({ sprints: updatedSprints }));
        toast.success('Prioridad actualizada exitosamente');
      } else {
        toast.error('No se encontró el contenido en la campaña');
      }
    } catch (e) {
      console.error('Error toggling priority:', e);
      toast.error('Error al actualizar prioridad');
    }
  };

  const setPrioritySprintForClient = async (targetClientId: string, targetSprintId: string) => {
    try {
      const pool = (allCampaigns && allCampaigns.length > 0) ? allCampaigns : campaigns;
      const targetCampaign = pool.find(camp => 
        matchesCampaignClient(camp, targetClientId, clients) && matchesCampaignQuarter(camp, activeQuarter)
      ) || pool.find(camp => matchesCampaignClient(camp, targetClientId, clients));

      if (!targetCampaign) {
        toast.error('No se encontró campaña para este cliente');
        return;
      }
      
      const updatedSprints = (targetCampaign.sprints || []).map((s: any) => ({
        ...s,
        isPriority: s.id === targetSprintId,
        status: s.id === targetSprintId ? 'En Progreso' : (s.status === 'En Progreso' ? 'Completado' : s.status || 'Completado')
      }));
      
      const campaignRef = doc(db, 'campaigns', targetCampaign.id);
      await updateDoc(campaignRef, cleanObject({ sprints: updatedSprints }));
      
      if (activeSectionClient?.id === targetClientId) {
        setSelectedSprintId(targetSprintId);
      }
      toast.success('¡Sprint establecido como Prioritario para el Equipo!');
    } catch (e) {
      console.error('Error setting priority sprint:', e);
      toast.error('Error al actualizar el sprint prioritario');
    }
  };

  const setActiveSprintInCampaign = async (sprintId: string) => {
    if (!activeSectionClient) return;
    await setPrioritySprintForClient(activeSectionClient.id, sprintId);
  };

  const getFormatCardColor = (format: string) => {
    switch (format) {
      case 'Reel': return 'bg-purple-50 text-purple-600 border-purple-100 hover:border-purple-200';
      case 'Carrusel': return 'bg-blue-50 text-blue-600 border-blue-100 hover:border-blue-200';
      case 'Foto': return 'bg-emerald-50 text-emerald-600 border-emerald-100 hover:border-emerald-200';
      default: return 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300';
    }
  };

  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'Publicado': return 'bg-emerald-100 text-emerald-600 border border-emerald-200';
      case 'Pendiente': return 'bg-slate-100 text-slate-500 border border-slate-200';
      case 'Crudo': return 'bg-indigo-100 text-indigo-600 border border-indigo-200';
      case 'Revisar': return 'bg-amber-100 text-amber-600 border border-amber-200';
      case 'Modificando': return 'bg-purple-100 text-purple-600 border border-purple-200';
      case 'Aprobado': return 'bg-emerald-100 text-emerald-700 border border-emerald-200';
      case 'En Edición': return 'bg-sky-100 text-sky-600 border border-sky-200';
      default: return 'bg-blue-100 text-blue-600 border border-blue-200';
    }
  };

  const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  // --- Dynamic Dashboard Logic ---

  // Helper to find campaign for any client across allCampaigns/campaigns
  const getCampaignForClient = useCallback((targetClientId: string) => {
    const pool = (allCampaigns && allCampaigns.length > 0) ? allCampaigns : campaigns;
    return pool.find(camp => matchesCampaignClient(camp, targetClientId, clients) && matchesCampaignQuarter(camp, activeQuarter))
      || pool.find(camp => matchesCampaignClient(camp, targetClientId, clients));
  }, [allCampaigns, campaigns, activeQuarter, clients]);

  // Find which client we are active on for priorities
  const activeSectionClient = useMemo(() => {
    if (internalClientId) {
      const found = clients.find(c => c.id === internalClientId);
      if (found) return found;
    }
    if (client) return client;
    return clients[0] || null;
  }, [internalClientId, client, clients]);

  const activeClientIndex = useMemo(() => {
    if (!activeSectionClient) return 0;
    const idx = clients.findIndex(c => c.id === activeSectionClient.id);
    return idx >= 0 ? idx : 0;
  }, [clients, activeSectionClient]);

  const handlePrevClient = () => {
    if (clients.length <= 1) return;
    const prevIdx = (activeClientIndex - 1 + clients.length) % clients.length;
    setInternalClientId(clients[prevIdx].id);
    setSelectedSprintId(null);
  };

  const handleNextClient = () => {
    if (clients.length <= 1) return;
    const nextIdx = (activeClientIndex + 1) % clients.length;
    setInternalClientId(clients[nextIdx].id);
    setSelectedSprintId(null);
  };

  const filteredClients = useMemo(() => {
    if (!clientSearchTerm.trim()) return clients;
    const query = clientSearchTerm.toLowerCase();
    return clients.filter(c => 
      (c.name && c.name.toLowerCase().includes(query)) ||
      (c.fantasyName && c.fantasyName.toLowerCase().includes(query))
    );
  }, [clients, clientSearchTerm]);

  // Find active quarter campaign for this active priorities client
  const activeSectionCampaign = useMemo(() => {
    if (!activeSectionClient) return null;
    return getCampaignForClient(activeSectionClient.id);
  }, [activeSectionClient, getCampaignForClient]);

  // Find active sprint (respects selectedSprintId or priority sprint or in-progress)
  const activeSectionSprint = useMemo(() => {
    if (!activeSectionCampaign || !activeSectionCampaign.sprints || activeSectionCampaign.sprints.length === 0) return null;
    if (selectedSprintId) {
      const found = activeSectionCampaign.sprints.find(s => s.id === selectedSprintId);
      if (found) return found;
    }
    const prioritySprint = activeSectionCampaign.sprints.find(s => s.isPriority === true);
    if (prioritySprint) return prioritySprint;
    const inProgress = activeSectionCampaign.sprints.find(s => s.status === 'En Progreso');
    return inProgress || activeSectionCampaign.sprints[0];
  }, [activeSectionCampaign, selectedSprintId]);

  // 1. Determine Effective User (for "Supervisar" logic)
  const effectiveMember = useMemo(() => {
    if (selectedMemberId === 'all') return currentUser;
    return users.find(u => u.id === selectedMemberId) || currentUser;
  }, [selectedMemberId, currentUser, users]);

  const priorityContents = useMemo(() => {
    return (campaigns || [])
      .filter(camp => {
        if (effectiveMember?.role === 'client') {
          return effectiveMember.assignedClientIds?.includes(camp.clientId);
        }
        if (client) return camp.clientId === client.id;
        return true;
      })
      .flatMap(camp => (camp?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => (w?.contents || []).map(c => ({
        ...c,
        campaignId: camp.id,
        clientId: camp.clientId,
        sprints: camp.sprints,
        sprintId: s.id,
        weekNumber: w.weekNumber
      })))))
      .filter(c => c.isPriority === true);
  }, [campaigns, client, effectiveMember]);

  const groupedPriorities = useMemo(() => {
    const map = new Map<string, any[]>();
    priorityContents.forEach(c => {
      const group = map.get(c.clientId) || [];
      group.push(c);
      map.set(c.clientId, group);
    });
    
    return Array.from(map.entries()).map(([clientId, contents]) => {
      const foundClient = clients.find(cl => cl.id === clientId);
      return {
        client: foundClient,
        contents
      };
    });
  }, [priorityContents, clients]);

  // Match content item to a calendar day
  const matchContentToDate = useCallback((contentDate: string | undefined, targetDateStr: string) => {
    if (!contentDate) return false;
    const cleanDateStr = contentDate.split('T')[0].trim();
    if (cleanDateStr === targetDateStr) return true;
    
    // Check DD/MM/YYYY
    if (cleanDateStr.includes('/')) {
      const parts = cleanDateStr.split('/');
      if (parts.length === 3) {
        let day = parts[0].trim();
        let month = parts[1].trim();
        let year = parts[2].trim();
        if (day.length === 1) day = '0' + day;
        if (month.length === 1) month = '0' + month;
        if (year.length === 2) year = '20' + year;
        const formatted = `${year}-${month}-${day}`;
        if (formatted === targetDateStr) return true;
      }
    }
    
    // Check DD-MM-YYYY
    if (cleanDateStr.includes('-')) {
      const parts = cleanDateStr.split('-');
      if (parts.length === 3 && parts[0].length <= 2 && parts[2].length === 4) {
        let day = parts[0].trim();
        let month = parts[1].trim();
        let year = parts[2].trim();
        if (day.length === 1) day = '0' + day;
        if (month.length === 1) month = '0' + month;
        const formatted = `${year}-${month}-${day}`;
        if (formatted === targetDateStr) return true;
      }
    }
    return false;
  }, []);

  const activeSprintCalendarDays = useMemo(() => {
    // Determine the start date of the sprint, defaulting to the Friday of the current sprint
    let startDateObj = new Date();
    if (activeSectionSprint?.startDate) {
      const raw = activeSectionSprint.startDate.trim();
      const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (isoMatch) {
        startDateObj = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
      } else if (raw.includes('/')) {
        const p = raw.split('/');
        if (p.length === 3) {
          const parsedLocal = new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0]));
          if (!isNaN(parsedLocal.getTime())) {
            startDateObj = parsedLocal;
          }
        }
      } else {
        const parsed = new Date(raw);
        if (!isNaN(parsed.getTime())) {
          startDateObj = parsed;
        }
      }
    }
    
    const startOfSprintWeek = (d: Date) => {
      const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const day = date.getDay(); // 0=Dom .. 5=Vie .. 6=Sáb
      const daysSinceFriday = (day - 5 + 7) % 7;
      date.setDate(date.getDate() - daysSinceFriday);
      return date;
    };

    const fridayStart = startOfSprintWeek(startDateObj);
    const days: { date: Date; label: string; dateStr: string; isToday: boolean; isNextWeek: boolean }[] = [];
    
    for (let i = 0; i < 14; i++) {
      const d = new Date(fridayStart);
      d.setDate(fridayStart.getDate() + i);
      
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      
      const today = new Date();
      const isToday = d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
      
      const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
      const label = `${dayNames[d.getDay()]} ${d.getDate()}`;
      
      days.push({
        date: d,
        label,
        dateStr,
        isToday,
        isNextWeek: i >= 7
      });
    }
    return days;
  }, [activeSectionSprint]);

  const activeSprintContents = useMemo(() => {
    if (!activeSectionSprint) return [];
    return (activeSectionSprint.weeks || []).flatMap(w => (w?.contents || []).map(c => ({
      ...c,
      campaignId: activeSectionCampaign?.id || '',
      clientId: activeSectionClient?.id || '',
      weekNumber: w.weekNumber
    })));
  }, [activeSectionSprint, activeSectionCampaign, activeSectionClient]);

  const unmatchedActiveSprintContents = useMemo(() => {
    return activeSprintContents.filter(content => {
      const hasMatch = activeSprintCalendarDays.some(day => 
        matchContentToDate(content.publishDate, day.dateStr) || 
        matchContentToDate(content.deliveryDate, day.dateStr)
      );
      return !hasMatch;
    });
  }, [activeSprintContents, activeSprintCalendarDays, matchContentToDate]);

  // 2. Filter Maestro for contents and tasks
  const filteredContents = useMemo(() => {
    return (campaigns || [])
      .filter(camp => {
        if (viewMode === 'quarter') return !activeQuarter || matchesCampaignQuarter(camp, activeQuarter);
        return true; // Si es mensual, no filtramos por trimestre acá, filtramos por contenido
      })
      // FILTRO POR MARCA: Si el effectiveMember es un CLIENTE, forzar su marca.
      .filter(camp => {
        if (effectiveMember?.role === 'client') {
          return (effectiveMember.assignedClientIds || []).some(id => matchesCampaignClient(camp, id, clients));
        }
        if (client) return matchesCampaignClient(camp, client.id, clients, client);
        return true;
      })
      .flatMap(camp => (camp?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])))
      // FILTRO POR FECHA (si es mensual)
      .filter(content => {
        if (viewMode === 'month') {
          if (!content.publishDate) return false;
          const pubDate = new Date(content.publishDate);
          return pubDate.getMonth() === parseInt(activeMonth);
        }
        return true;
      })
      // FILTRO POR EQUIPO: Si el effectiveMember es equipo, mostrar solo donde está etiquetado o responsable
      .filter(content => {
        if (!effectiveMember || ['admin', 'director', 'client'].includes(effectiveMember.role)) return true;
        // Solo ver donde el miembro está asignado como memberId o responsable
        return content.memberId === effectiveMember.id;
      });
  }, [campaigns, activeQuarter, client, effectiveMember, viewMode, activeMonth]);

  const filteredTasks = useMemo(() => {
    return (tasks || [])
      .filter(t => !activeQuarter || (viewMode === 'quarter' && t.quarter === activeQuarter))
      // FILTRO POR MARCA
      .filter(t => {
        if (effectiveMember?.role === 'client') {
          return effectiveMember.assignedClientIds?.includes(t.clientId);
        }
        if (client) return t.clientId === client.id;
        return true;
      })
      // FILTRO POR EQUIPO
      .filter(t => {
        if (!effectiveMember || ['admin', 'director', 'client'].includes(effectiveMember.role)) return true;
        return t.assigneeIds?.includes(effectiveMember.id);
      });
  }, [tasks, activeQuarter, client, effectiveMember, viewMode]);

  // 3. Resumen Inferior (Salud General de la Marca Seleccionada)
  // "estos 4 números deben mostrar la salud general de la marca seleccionada... sin importar qué usuario del equipo lo esté mirando"
  const brandContents = useMemo(() => {
     return (campaigns || [])
      .filter(camp => {
        if (viewMode === 'quarter') return !activeQuarter || matchesCampaignQuarter(camp, activeQuarter);
        return true;
      })
      .filter(camp => {
        // REGLA: Si el usuario logueado original es CLIENTE, forzar su marca siempre (protección de fuga)
        if (currentUser?.role === 'client') {
          return (currentUser.assignedClientIds || []).some(id => matchesCampaignClient(camp, id, clients));
        }
        // Si hay una marca seleccionada en el prop, usarla
        if (client) return matchesCampaignClient(camp, client.id, clients, client);
        return true;
      })
      .flatMap(camp => (camp?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])))
      .filter(content => {
        if (viewMode === 'month') {
          if (!content.publishDate) return false;
          const pubDate = new Date(content.publishDate);
          return pubDate.getMonth() === parseInt(activeMonth);
        }
        return true;
      });
  }, [campaigns, activeQuarter, client, currentUser, viewMode, activeMonth]);

  const stats = useMemo(() => {
    const total = brandContents.length;
    const published = brandContents.filter(c => c.status === 'Publicado').length;
    const approved = brandContents.filter(c => c.status === 'Aprobado').length;
    // En producción: No publicados ni aprobados finales
    const producing = brandContents.filter(c => c.status !== 'Publicado' && c.status !== 'Aprobado').length;
    const progress = total > 0 ? ((published + approved) / total) * 100 : 0;

    return { total, published, producing, progress };
  }, [brandContents]);

  // 4. Tarjeta "NOTIFICACIONES" (Feedback de Contenido) con Filtro Maestro
  const notificacionesCount = useMemo(() => {
    return (appNotifications || []).filter(n => {
      const roleMatch = n.roles?.includes((currentUser?.role || 'guest').toLowerCase()) || n.roles?.includes('all');
      
      let clientMatch = false;
      if (client?.id) {
        clientMatch = n.clientId === client.id;
      } else {
        clientMatch = !n.clientId || (currentUser?.assignedClientIds || []).includes(n.clientId) || currentUser?.role === 'admin' || currentUser?.role === 'director';
      }
      
      return roleMatch && clientMatch && !n.read;
    }).length;
  }, [appNotifications, currentUser, client]);

  // 5. Tarjeta "TO DO LIST" con Filtro Maestro
  const userPendingTasks = useMemo(() => {
    return filteredTasks.filter(t => t.status !== 'Completada' && t.status !== 'Completado');
  }, [filteredTasks]);

  const todoListCount = useMemo(() => {
    return userPendingTasks.length;
  }, [userPendingTasks]);

  // --- Dynamic Notifications Logic (Q&A Approved) ---
  const notifications = useMemo(() => {
    // Rely exclusively on appNotifications passed from App.tsx via global notification system
    const filteredAppNotifs = (appNotifications || []).filter(n => {
      const roleMatch = n.roles?.includes((currentUser?.role || 'guest').toLowerCase()) || n.roles?.includes('all');
      
      let clientMatch = false;
      if (client?.id) {
        clientMatch = n.clientId === client.id;
      } else {
        clientMatch = !n.clientId || (currentUser?.assignedClientIds || []).includes(n.clientId) || currentUser?.role === 'admin' || currentUser?.role === 'director';
      }
      
      return roleMatch && clientMatch && !n.read;
    });

    return filteredAppNotifs.map((an: any) => {
      let type: 'comment' | 'change' | 'check' = 'change';
      if (an.type === 'comentario' || (an.title || '').includes('Feedback') || (an.title || '').includes('Modificando') || (an.title || '').includes('Cambios')) {
        type = 'comment';
      } else if (an.type === 'tarea') {
        type = 'change';
      } else if (an.type === 'sistema') {
        type = 'check';
      }

      return {
        id: an.id,
        type,
        title: an.title || 'Alerta',
        desc: an.body || 'Nuevo evento',
        time: an.createdAt ? new Date(an.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Ahora',
        target: an.target || '',
        isContent: !an.isProperty && !an.isStatistic,
        isTask: false,
        raw: an
      };
    });
  }, [appNotifications, currentUser, client]);

  const pendingNotifsCount = notifications.length;

  const toggleNotification = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (onUpdateNotification) {
      onUpdateNotification(id, { read: true });
    } else {
       setReadNotifications(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    }
  };

  const handleMarkAllNotificationsResolvedModal = () => {
    notifications.forEach(notif => {
      if (onUpdateNotification) {
        try {
          onUpdateNotification(notif.id, { read: true, isResolved: true } as any);
        } catch (e) {
          console.warn("Could not resolve notification:", e);
        }
      }
    });
    setReadNotifications(new Set(notifications.map(n => n.id)));
    toast.success("Todas las notificaciones han sido marcadas como resueltas");
  };

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-32">
      
      {/* 1. Minimalist Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-slate-200/60 pb-10">
        <div>
          <div className="flex items-center gap-3 mb-3">
            <Logo className="w-8 h-8" />
            <div className="w-1.5 h-6 bg-blue-600 rounded-full"></div>
            <h2 className="text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-none">
              Hola, <span className="text-blue-600">{currentUser?.name || 'Admin'}.</span>
            </h2>
          </div>
          <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.25em] mt-1 ml-4 italic flex items-center gap-3">
            <span>Gestión Estratégica v4.0</span>
            <span className="w-1 h-1 rounded-full bg-slate-300"></span>
            <span className="text-blue-500/80">Tienes {todoListCount} {todoListCount === 1 ? 'acción pendiente' : 'acciones pendientes'}</span>
          </p>
        </div>

        {(currentUser?.role === 'admin' || currentUser?.role === 'director') && (
          <div className="flex items-center gap-3 bg-white p-2 border border-slate-200 rounded-2xl shadow-sm">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-2">Modo:</span>
            <select 
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as 'quarter' | 'month')}
              className="bg-slate-50 border-none rounded-xl px-4 py-2 text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="quarter">Trimestre</option>
              <option value="month">Mensual</option>
            </select>
            
            {viewMode === 'month' && (
               <select 
                value={activeMonth}
                onChange={(e) => setActiveMonth(e.target.value)}
                className="bg-slate-50 border-none rounded-xl px-4 py-2 text-xs font-bold text-slate-700 outline-none cursor-pointer"
              >
                {months.map((m, idx) => (
                  <option key={idx} value={idx}>{m}</option>
                ))}
              </select>
            )}

            <div className="h-4 w-px bg-slate-200 mx-1"></div>

            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-2">Supervisar:</span>
            <select 
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="bg-slate-50 border-none rounded-xl px-4 py-2 text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="all">Todo el Equipo</option>
              {users.filter(u => u.role !== 'client').map(u => (
                <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-center gap-4 bg-slate-50 p-2 rounded-[24px] border border-slate-100">
          <div className="flex -space-x-3 px-2">
            {users.slice(0, 4).map((user) => (
              <div key={user.id} className="w-10 h-10 rounded-[14px] border-2 border-white bg-slate-100 overflow-hidden shadow-sm hover:scale-110 active:scale-95 transition-all cursor-pointer">
                {user.avatar ? <img src={user.avatar} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-[10px] font-black text-slate-400">{user.name[0]}</div>}
              </div>
            ))}
          </div>
          <div className="h-8 w-px bg-slate-200 mx-1"></div>
          <button className="p-3 bg-white rounded-[16px] text-[#0F172A] shadow-sm hover:shadow-md transition-all">
            <Users size={18} />
          </button>
        </div>
      </div>

      {notificationPermission !== 'granted' && notificationPermission !== 'denied' && (
        <div className="bg-blue-50 border border-blue-100 rounded-[24px] p-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-blue-600 shadow-sm shrink-0">
              <BellRing size={24} />
            </div>
            <div>
              <h4 className="font-bold text-[#0F172A] text-sm">Activa las notificaciones</h4>
              <p className="text-xs text-blue-800 font-medium opacity-80">
                Recibe alertas Push para no perderte ninguna corrección de contenido.
              </p>
            </div>
          </div>
          <button 
            type="button"
            onClick={handleRequestPush}
            className="w-full sm:w-auto px-6 py-3 bg-blue-600 text-white font-bold text-[10px] uppercase tracking-widest rounded-xl hover:bg-blue-700 transition"
          >
            Activar Push
          </button>
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-2 gap-10">
        <AccessCard 
          onClick={() => setIsNotificationsModalOpen(true)}
          icon={<Star size={32} />}
          label="Notificaciones"
          count={notificacionesCount}
          theme="alert"
          description="Novedades y alertas del sistema"
        />
        <AccessCard 
          onClick={() => setIsTodoListModalOpen(true)}
          icon={<ListTodo size={32} />}
          label="To Do List"
          count={todoListCount}
          theme="dark"
          description="Tareas asignadas por cliente"
        />
      </section>

      {/* PRIORIDADES DE LA SEMANA - Moved to dedicated section */}
      {false && (
      <section className="bg-white rounded-[32px] md:rounded-[44px] border-2 border-slate-100 p-6 md:p-10 shadow-sm space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl">
              <Zap size={22} className="animate-pulse" />
            </div>
            <div>
              <h3 className="text-xl md:text-2xl font-black text-[#0F172A] uppercase italic tracking-tighter">
                Prioridades del Sprint
              </h3>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">
                Selecciona el sprint prioritario de cada marca para enfocar el trabajo del equipo
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* View Mode Toggle: Single Client vs All Clients */}
            <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200/60">
              <button
                type="button"
                onClick={() => setPriorityClientMode('single_client')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                  priorityClientMode === 'single_client'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Building2 size={13} />
                Por Cliente & Calendario
              </button>
              <button
                type="button"
                onClick={() => setPriorityClientMode('all_clients')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                  priorityClientMode === 'all_clients'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Grid size={13} />
                Todas las Marcas ({clients.length})
              </button>
            </div>
          </div>
        </div>

        {/* 1. SINGLE CLIENT & CALENDAR MODE */}
        {priorityClientMode === 'single_client' && (
          <div className="space-y-6">
            {/* 1. Brand Selector Bar with Search & Prev/Next */}
            <div className="space-y-3 bg-slate-50/60 p-4 md:p-5 rounded-[28px] border border-slate-200/70">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Building2 size={15} className="text-blue-600" />
                  <span className="text-[10px] font-black uppercase text-slate-600 tracking-wider">
                    1. SELECCIONA EL CLIENTE ({clients.length} disponibles)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={clientSearchTerm}
                      onChange={(e) => setClientSearchTerm(e.target.value)}
                      placeholder="Buscar cliente..."
                      className="bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs font-bold text-slate-700 placeholder-slate-400 outline-none focus:border-blue-500 w-44"
                    />
                  </div>
                  <div className="flex items-center gap-1 bg-white p-0.5 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={handlePrevClient}
                      title="Cliente anterior"
                      className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-all"
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <span className="text-[9px] font-black text-slate-400 px-1">
                      {activeClientIndex + 1}/{clients.length}
                    </span>
                    <button
                      type="button"
                      onClick={handleNextClient}
                      title="Cliente siguiente"
                      className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-all"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Client badges carousel */}
              <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-1 custom-scrollbar">
                {filteredClients.map((c) => {
                  const isSelected = activeSectionClient?.id === c.id;
                  const cCamp = getCampaignForClient(c.id);
                  const pSprint = cCamp?.sprints?.find(s => s.isPriority || s.status === 'En Progreso') || cCamp?.sprints?.[0];

                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setInternalClientId(c.id);
                        setSelectedSprintId(null);
                      }}
                      className={`flex items-center gap-2.5 px-3.5 py-2 rounded-2xl border transition-all shrink-0 text-left cursor-pointer group ${
                        isSelected
                          ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-md shadow-slate-900/10 ring-2 ring-blue-500/30'
                          : 'bg-white hover:bg-slate-100/80 text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-[11px] shrink-0 overflow-hidden ${
                        isSelected ? 'bg-white/10 text-white' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {c.logo ? (
                          <img src={c.logo} alt={c.name} className="w-full h-full object-cover" />
                        ) : (
                          (c.fantasyName || c.name || 'C')[0].toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 pr-1">
                        <div className={`text-[11px] font-black uppercase tracking-tight truncate max-w-[140px] leading-tight ${
                          isSelected ? 'text-white' : 'text-[#0F172A]'
                        }`}>
                          {c.fantasyName || c.name}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          {pSprint ? (
                            <span className={`text-[8px] font-black uppercase tracking-wider flex items-center gap-0.5 ${
                              isSelected ? 'text-amber-300' : 'text-amber-600'
                            }`}>
                              <Star size={9} fill="currentColor" /> {pSprint.name}
                            </span>
                          ) : (
                            <span className="text-[8px] font-bold uppercase tracking-wider text-slate-400">
                              Sin Sprint
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. SPRINT SELECTOR TABS FOR SELECTED BRAND */}
            {activeSectionCampaign?.sprints && activeSectionCampaign.sprints.length > 0 ? (
              <div className="space-y-3 bg-slate-50/70 p-4 md:p-6 rounded-[28px] border border-slate-200/60">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
                  <div className="text-[10px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-2">
                    <Calendar size={14} className="text-blue-600" />
                    <span>2. SELECCIONA EL SPRINT PARA TRABAJAR CON EL EQUIPO</span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase">
                    Cliente activo: <strong className="text-slate-900">{activeSectionClient?.fantasyName || activeSectionClient?.name}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeSectionCampaign.sprints.map((sprint, idx) => {
                    const isSelected = activeSectionSprint?.id === sprint.id;
                    const isTeamPriority = sprint.isPriority || sprint.status === 'En Progreso';
                    const totalPieces = (sprint.weeks || []).flatMap(w => w.contents || []).length;
                    const priorityPieces = (sprint.weeks || []).flatMap(w => w.contents || []).filter(c => c.isPriority).length;

                    return (
                      <div
                        key={sprint.id}
                        onClick={() => setSelectedSprintId(sprint.id)}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 relative text-left ${
                          isSelected
                            ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20 ring-2 ring-blue-400/30'
                            : isTeamPriority
                            ? 'bg-amber-50 text-amber-950 border-amber-300 hover:border-amber-400 hover:bg-amber-100/60'
                            : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                              <span className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-[10px] shrink-0 ${
                                isSelected ? 'bg-white/20 text-white' : isTeamPriority ? 'bg-amber-200 text-amber-900' : 'bg-slate-100 text-slate-700'
                              }`}>
                                {idx + 1}
                              </span>
                              <span className="text-xs font-black uppercase tracking-tight">
                                {sprint.name}
                              </span>
                            </div>
                            {isTeamPriority && (
                              <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider flex items-center gap-1 ${
                                isSelected ? 'bg-amber-400 text-amber-950' : 'bg-amber-200 text-amber-900'
                              }`}>
                                <Star size={9} fill="currentColor" /> Foco Activo
                              </span>
                            )}
                          </div>

                          {(sprint.startDate || sprint.endDate) && (
                            <div className={`text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                              isSelected ? 'text-blue-100' : 'text-slate-400'
                            }`}>
                              <Clock size={11} />
                              <span>{sprint.startDate || 'S/D'} → {sprint.endDate || 'S/D'}</span>
                            </div>
                          )}

                          {sprint.goal && (
                            <p className={`text-[9px] font-bold uppercase line-clamp-1 mt-1 ${
                              isSelected ? 'text-blue-100' : 'text-blue-600'
                            }`}>
                              {sprint.goal}
                            </p>
                          )}
                        </div>

                        <div className={`pt-2 border-t flex items-center justify-between text-[9px] font-black uppercase ${
                          isSelected ? 'border-white/20 text-blue-100' : 'border-slate-100 text-slate-500'
                        }`}>
                          <span>{totalPieces} piezas ({priorityPieces} ⭐)</span>
                          
                          {!isTeamPriority ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (activeSectionClient) {
                                  setPrioritySprintForClient(activeSectionClient.id, sprint.id);
                                }
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[8px] font-black uppercase tracking-wider flex items-center gap-1 transition-all ${
                                isSelected 
                                  ? 'bg-amber-400 hover:bg-amber-300 text-amber-950 shadow-xs' 
                                  : 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
                              }`}
                            >
                              <Star size={9} />
                              Marcar Prioritario
                            </button>
                          ) : (
                            <span className="text-[8px] font-bold text-amber-600 flex items-center gap-0.5">
                              <Check size={11} /> Prioridad del Equipo
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* 3. SELECTED SPRINT WORKSPACE (CALENDAR & PIECES) */}
            {activeSectionSprint ? (
              <div className="space-y-6">
                {/* Active Sprint Header Info & Priority Setter */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50 border border-slate-200/80 p-6 rounded-[28px]">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-[#0F172A] text-white flex items-center justify-center font-black text-xl italic shadow-md shrink-0">
                      {(() => {
                        const idx = activeSectionCampaign?.sprints.findIndex(s => s.id === activeSectionSprint.id);
                        return idx !== undefined && idx !== -1 ? idx + 1 : 1;
                      })()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-lg font-black text-[#0F172A] uppercase italic tracking-tighter">
                          {activeSectionSprint.name}
                        </h4>
                        {(activeSectionSprint.isPriority || activeSectionSprint.status === 'En Progreso') ? (
                          <span className="px-2.5 py-1 bg-amber-100 text-amber-800 border border-amber-300 rounded-full text-[9px] font-black uppercase tracking-wider flex items-center gap-1">
                            <Star size={11} fill="currentColor" className="text-amber-500" />
                            Prioritario del Equipo (En Foco)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full text-[8px] font-black uppercase">
                            {activeSectionSprint.status || 'Planificado'}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mt-0.5">
                        OBJETIVO: {activeSectionSprint.goal || 'Sin Objetivo Definido'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5 p-2 bg-white rounded-xl border border-slate-200 text-[9px] font-black text-slate-500 uppercase tracking-wider shadow-xs">
                      <Calendar size={12} className="text-slate-400" />
                      <span>{activeSectionSprint.startDate || 'S/D'}</span>
                      <span>→</span>
                      <span>{activeSectionSprint.endDate || 'S/D'}</span>
                    </div>

                    {/* Button to Set/Confirm as Team Priority Sprint */}
                    {!(activeSectionSprint.isPriority || activeSectionSprint.status === 'En Progreso') ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (activeSectionClient) {
                            setPrioritySprintForClient(activeSectionClient.id, activeSectionSprint.id);
                          }
                        }}
                        className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider shadow-md shadow-amber-500/20 active:scale-95 transition-all"
                      >
                        <Star size={13} />
                        Establecer como Sprint Prioritario para el Equipo
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 bg-amber-100 text-amber-800 border border-amber-300 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase">
                        <Check size={14} className="text-amber-600" />
                        Sprint en Foco para el Equipo
                      </div>
                    )}

                    {/* View Mode Toggle: Calendar vs List */}
                    <div className="flex items-center bg-white p-1 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setPriorityDisplayMode('calendar')}
                        className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all ${
                          priorityDisplayMode === 'calendar'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Calendar size={12} />
                        Calendario (14 días)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPriorityDisplayMode('list')}
                        className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all ${
                          priorityDisplayMode === 'list'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <ListTodo size={12} />
                        Lista Semanal
                      </button>
                    </div>
                  </div>
                </div>

                {/* CALENDAR VIEW (14 DAYS) */}
                {priorityDisplayMode === 'calendar' && (
                  <div className="space-y-6">
                    {/* Semana 1 */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-2">
                        <h5 className="text-xs font-black text-slate-700 uppercase tracking-widest flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                          Semana 1 del Sprint ({activeSectionSprint.startDate || 'Inicio'})
                        </h5>
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                          {activeSprintContents.filter(c => c.weekNumber === 1).length} piezas
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-7 gap-3">
                        {activeSprintCalendarDays.slice(0, 7).map((day) => {
                          const dayContents = activeSprintContents.filter(c => 
                            matchContentToDate(c.publishDate, day.dateStr) || matchContentToDate(c.deliveryDate, day.dateStr)
                          );
                          return (
                            <div 
                              key={day.dateStr}
                              className={`p-3 rounded-2xl border min-h-[160px] transition-all flex flex-col justify-start bg-white group/day ${
                                day.isToday 
                                  ? 'border-blue-600 ring-1 ring-blue-600/30 shadow-md shadow-blue-500/5' 
                                  : 'border-slate-100 hover:border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-2 shrink-0">
                                <span className={`text-[9px] font-black uppercase tracking-wider ${day.isToday ? 'text-blue-600 font-extrabold' : 'text-[#0F172A]'}`}>
                                  {day.label}
                                </span>
                                {day.isToday && (
                                  <span className="text-[7px] font-black bg-blue-600 text-white rounded px-1 uppercase tracking-widest shrink-0">
                                    Hoy
                                  </span>
                                )}
                              </div>

                              <div className="flex-1 space-y-2 overflow-y-auto custom-scrollbar">
                                {dayContents.length > 0 ? (
                                  dayContents.map(content => {
                                    const isStarred = content.isPriority === true;
                                    return (
                                      <div
                                        key={content.id}
                                        onClick={() => onNavigateToContent?.(content.id)}
                                        className={`p-2 rounded-xl border text-[9px] font-black flex flex-col gap-1.5 transition-all relative cursor-pointer ${getFormatCardColor(content.format)} ${
                                          isStarred 
                                            ? 'ring-1 ring-amber-300 shadow-md shadow-amber-500/10 border-amber-300 bg-amber-50/10' 
                                            : 'hover:shadow'
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-1 w-full">
                                          <span className="text-[7px] font-black opacity-60 uppercase tracking-tight">{content.format}</span>
                                          <button 
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              togglePriority(content.id, activeSectionCampaign?.id || '');
                                            }}
                                            className={`transition-all hover:scale-125 p-0.5 shrink-0 ${isStarred ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'}`}
                                            title={isStarred ? "Quitar de Prioridades" : "Destacar como Prioridad"}
                                          >
                                            <Star size={11} fill={isStarred ? "currentColor" : "none"} className="stroke-2" />
                                          </button>
                                        </div>
                                        <span className="font-extrabold text-[#0D1527] leading-snug line-clamp-3 uppercase italic tracking-tighter">
                                          {content.title}
                                        </span>
                                        <div className="flex items-center justify-between gap-1 mt-1 border-t border-black/5 pt-1 text-[7px] font-black uppercase">
                                          <span className={`shrink-0 px-1 py-0.5 rounded text-[7px] font-black uppercase ${getStatusBadgeColor(content.status)}`}>
                                            {content.status}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })
                                ) : (
                                  <div className="h-full flex items-center justify-center py-6">
                                    <span className="text-[7px] font-black uppercase text-slate-300 tracking-widest italic text-center">
                                      Sin piezas
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Semana 2 */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-2">
                        <h5 className="text-xs font-black text-slate-700 uppercase tracking-widest flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                          Semana 2 del Sprint ({activeSectionSprint.endDate ? `Hasta ${activeSectionSprint.endDate}` : 'Cierre'})
                        </h5>
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                          {activeSprintContents.filter(c => c.weekNumber === 2).length} piezas
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-7 gap-3">
                        {activeSprintCalendarDays.slice(7, 14).map((day) => {
                          const dayContents = activeSprintContents.filter(c => 
                            matchContentToDate(c.publishDate, day.dateStr) || matchContentToDate(c.deliveryDate, day.dateStr)
                          );
                          return (
                            <div 
                              key={day.dateStr}
                              className={`p-3 rounded-2xl border min-h-[160px] transition-all flex flex-col justify-start bg-white group/day ${
                                day.isToday 
                                  ? 'border-blue-600 ring-1 ring-blue-600/30 shadow-md shadow-blue-500/5' 
                                  : 'border-slate-100 hover:border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-2 shrink-0">
                                <span className={`text-[9px] font-black uppercase tracking-wider ${day.isToday ? 'text-blue-600 font-extrabold' : 'text-[#0F172A]'}`}>
                                  {day.label}
                                </span>
                                {day.isToday && (
                                  <span className="text-[7px] font-black bg-blue-600 text-white rounded px-1 uppercase tracking-widest shrink-0">
                                    Hoy
                                  </span>
                                )}
                              </div>

                              <div className="flex-1 space-y-2 overflow-y-auto custom-scrollbar">
                                {dayContents.length > 0 ? (
                                  dayContents.map(content => {
                                    const isStarred = content.isPriority === true;
                                    return (
                                      <div
                                        key={content.id}
                                        onClick={() => onNavigateToContent?.(content.id)}
                                        className={`p-2 rounded-xl border text-[9px] font-black flex flex-col gap-1.5 transition-all relative cursor-pointer ${getFormatCardColor(content.format)} ${
                                          isStarred 
                                            ? 'ring-1 ring-amber-300 shadow-md shadow-amber-500/10 border-amber-300 bg-amber-50/10' 
                                            : 'hover:shadow'
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-1 w-full">
                                          <span className="text-[7px] font-black opacity-60 uppercase tracking-tight">{content.format}</span>
                                          <button 
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              togglePriority(content.id, activeSectionCampaign?.id || '');
                                            }}
                                            className={`transition-all hover:scale-125 p-0.5 shrink-0 ${isStarred ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'}`}
                                            title={isStarred ? "Quitar de Prioridades" : "Destacar como Prioridad"}
                                          >
                                            <Star size={11} fill={isStarred ? "currentColor" : "none"} className="stroke-2" />
                                          </button>
                                        </div>
                                        <span className="font-extrabold text-[#0D1527] leading-snug line-clamp-3 uppercase italic tracking-tighter">
                                          {content.title}
                                        </span>
                                        <div className="flex items-center justify-between gap-1 mt-1 border-t border-black/5 pt-1 text-[7px] font-black uppercase">
                                          <span className={`shrink-0 px-1 py-0.5 rounded text-[7px] font-black uppercase ${getStatusBadgeColor(content.status)}`}>
                                            {content.status}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })
                                ) : (
                                  <div className="h-full flex items-center justify-center py-6">
                                    <span className="text-[7px] font-black uppercase text-slate-300 tracking-widest italic text-center">
                                      Sin piezas
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Piezas sin fecha asignada en el calendario */}
                    {unmatchedActiveSprintContents.length > 0 && (
                      <div className="bg-slate-50 border border-slate-200/80 rounded-3xl p-6 space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h5 className="text-xs font-black text-slate-700 uppercase tracking-widest">
                              Otras piezas del sprint (sin fecha en calendario)
                            </h5>
                            <p className="text-[9px] text-slate-400 font-bold uppercase mt-0.5">
                              Piezas asignadas a las semanas del sprint pero sin fecha exacta programada
                            </p>
                          </div>
                          <span className="text-[9px] font-black text-slate-400 bg-white px-2 py-1 rounded-lg border border-slate-200">
                            {unmatchedActiveSprintContents.length} piezas
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                          {unmatchedActiveSprintContents.map(content => {
                            const isStarred = content.isPriority === true;
                            return (
                              <div
                                key={content.id}
                                onClick={() => onNavigateToContent?.(content.id)}
                                className={`p-3 rounded-2xl border transition-all flex items-start justify-between gap-3 bg-white cursor-pointer ${
                                  isStarred 
                                    ? 'border-amber-200 bg-amber-50/10 shadow-xs' 
                                    : 'border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 mb-1">
                                    <span className="text-[8px] font-black text-[#64748B] uppercase tracking-widest bg-slate-100 px-1.5 py-0.5 rounded">
                                      {content.format}
                                    </span>
                                    <span className={`text-[7px] font-black uppercase px-1 py-0.5 rounded ${getStatusBadgeColor(content.status)}`}>
                                      {content.status}
                                    </span>
                                    <span className="text-[7px] font-bold text-slate-400 uppercase">
                                      S{content.weekNumber}
                                    </span>
                                  </div>
                                  <h6 className="text-[10px] font-black text-[#0F172A] uppercase italic leading-tight line-clamp-2">
                                    {content.title}
                                  </h6>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    togglePriority(content.id, activeSectionCampaign?.id || '');
                                  }}
                                  className={`p-1 rounded-lg transition-all ${
                                    isStarred ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                                  }`}
                                  title={isStarred ? 'Quitar de las Prioridades' : 'Establecer como Prioritario'}
                                >
                                  <Star size={14} fill={isStarred ? "currentColor" : "none"} className="stroke-2" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* LIST VIEW (DUAL COLUMNS) */}
                {priorityDisplayMode === 'list' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {activeSectionSprint.weeks.map((week) => {
                      const totalPieces = week.contents.length;
                      return (
                        <div 
                          key={week.weekNumber} 
                          className="bg-white rounded-[28px] border-2 border-slate-100 p-6 shadow-sm space-y-4 hover:border-blue-500/20 transition-all"
                        >
                          <div className="flex items-center justify-between border-b border-slate-100/80 pb-3">
                            <span className="text-sm font-black text-[#0F172A] uppercase italic tracking-tighter">
                              Semana {week.weekNumber}
                            </span>
                            <span className="text-[9px] font-black text-slate-400 uppercase bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100/50 tracking-widest leading-none">
                              {totalPieces} {totalPieces === 1 ? 'PIEZA' : 'PIEZAS'}
                            </span>
                          </div>

                          <div className="space-y-3">
                            {week.contents.map((content) => {
                              const isStarred = content.isPriority === true;
                              return (
                                <div
                                  key={content.id}
                                  onClick={() => onNavigateToContent?.(content.id)}
                                  className={`flex items-center justify-between gap-4 p-4 rounded-[20px] border transition-all cursor-pointer group bg-white ${
                                    isStarred 
                                      ? 'border-amber-200 shadow-sm bg-gradient-to-r from-amber-50/10 to-transparent' 
                                      : 'border-[#F1F5F9] hover:border-blue-100 hover:shadow-sm'
                                  }`}
                                >
                                  <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <div className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 font-black text-xs text-white ${
                                      content.format === 'Reel' ? 'bg-purple-500 shadow-md shadow-purple-500/15' :
                                      content.format === 'Carrusel' ? 'bg-blue-500 shadow-md shadow-blue-500/15' :
                                      content.format === 'Foto' ? 'bg-emerald-500 shadow-md shadow-emerald-500/15' : 'bg-slate-400'
                                    }`}>
                                      {content.format[0]}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <h5 className="text-[11px] font-black text-[#0F172A] uppercase italic tracking-tighter leading-snug truncate group-hover:text-blue-600 transition-colors">
                                        {content.title}
                                      </h5>
                                      <div className="flex items-center gap-1.5 mt-1 text-[8px] font-black uppercase tracking-widest text-[#64748B] leading-none">
                                        <span>{content.format}</span>
                                        <span className="opacity-45">•</span>
                                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${getStatusBadgeColor(content.status)}`}>
                                          {content.status}
                                        </span>
                                        {content.publishDate && (
                                          <>
                                            <span className="opacity-45">•</span>
                                            <span>{content.publishDate}</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      togglePriority(content.id, activeSectionCampaign?.id || '');
                                    }}
                                    className={`flex items-center shrink-0 p-1 rounded-lg transition-transform hover:scale-125 ${
                                      isStarred ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                                    }`}
                                    title={isStarred ? "Quitar de Prioridades" : "Destacar como Prioridad"}
                                  >
                                    <Star size={18} fill={isStarred ? "currentColor" : "none"} className="stroke-2" />
                                  </button>
                                </div>
                              );
                            })}

                            {week.contents.length === 0 && (
                              <div className="py-8 text-center bg-slate-50 border border-slate-100 border-dashed rounded-[20px]">
                                <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest italic">
                                  Sin piezas planificadas para esta semana
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Hint footer bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 text-[9px] font-black text-slate-400 uppercase tracking-widest italic px-2 pt-2 border-t border-slate-100 shrink-0">
                  <div className="flex items-center gap-2">
                    <span>Toca la estrella ⭐ para priorizar contenidos individuales del sprint</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span> Reel</span>
                    <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> Carrusel</span>
                    <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Foto</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-16 bg-slate-50 border border-slate-200 border-dashed rounded-[28px]">
                <Star className="mx-auto w-10 h-10 text-slate-300 mb-3" />
                <h4 className="text-sm font-black text-[#0F172A] uppercase italic tracking-tighter">
                  No se encontró un Sprint para {activeSectionClient?.fantasyName || activeSectionClient?.name || 'esta marca'}
                </h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                  Esta marca no cuenta con sprints creados en el trimestre actual. Ve al Calendario de la marca para generar sus sprints.
                </p>
              </div>
            )}
          </div>
        )}

        {/* 2. ALL CLIENTS MOSAIC VIEW */}
        {priorityClientMode === 'all_clients' && (
          <div className="space-y-6">
            <div className="p-4 bg-blue-50/60 rounded-2xl border border-blue-100 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Sparkles size={18} className="text-blue-600 shrink-0" />
                <p className="text-xs font-bold text-blue-900">
                  Panel de Foco del Equipo: Configura el sprint prioritario de cada marca para que el equipo trabaje de manera coordinada.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {clients.map((c) => {
                const cCamp = getCampaignForClient(c.id);
                const sprintsList = cCamp?.sprints || [];
                const currentPrioritySprint = sprintsList.find(s => s.isPriority || s.status === 'En Progreso') || sprintsList[0];
                const totalPieces = (currentPrioritySprint?.weeks || []).flatMap(w => w.contents || []).length;
                const priorityPieces = (currentPrioritySprint?.weeks || []).flatMap(w => w.contents || []).filter(p => p.isPriority).length;

                return (
                  <div
                    key={c.id}
                    className="bg-white rounded-[28px] border-2 border-slate-100 p-6 shadow-sm hover:border-slate-300 transition-all flex flex-col justify-between space-y-5 group"
                  >
                    <div>
                      {/* Brand Header */}
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-[#0F172A] text-white flex items-center justify-center font-black text-sm shrink-0 overflow-hidden shadow-xs">
                            {c.logo ? (
                              <img src={c.logo} alt={c.name} className="w-full h-full object-cover" />
                            ) : (
                              (c.fantasyName || c.name || 'C')[0].toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-sm font-black text-[#0F172A] uppercase italic tracking-tighter truncate">
                              {c.fantasyName || c.name}
                            </h4>
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                              {sprintsList.length} {sprintsList.length === 1 ? 'sprint configurado' : 'sprints configurados'}
                            </span>
                          </div>
                        </div>

                        {currentPrioritySprint && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[8px] font-black uppercase tracking-wider flex items-center gap-0.5 shrink-0">
                            <Star size={9} fill="currentColor" /> Foco Activo
                          </span>
                        )}
                      </div>

                      {/* Sprint Selection Dropdown */}
                      <div className="mt-4 space-y-2">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">
                          SPRINT PRIORITARIO DEL EQUIPO:
                        </label>
                        {sprintsList.length > 0 ? (
                          <div className="space-y-3">
                            <select
                              value={currentPrioritySprint?.id || ''}
                              onChange={(e) => {
                                const newSprintId = e.target.value;
                                if (newSprintId) {
                                  setPrioritySprintForClient(c.id, newSprintId);
                                }
                              }}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-slate-800 outline-none focus:border-blue-500 uppercase tracking-wider cursor-pointer"
                            >
                              {sprintsList.map((s, idx) => (
                                <option key={s.id} value={s.id}>
                                  Sprint {idx + 1}: {s.name} {s.isPriority || s.status === 'En Progreso' ? '⭐ (Prioritario)' : ''}
                                </option>
                              ))}
                            </select>

                            {currentPrioritySprint && (
                              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                                <div className="text-[10px] font-bold text-blue-600 line-clamp-2 uppercase">
                                  OBJETIVO: {currentPrioritySprint.goal || 'Sin objetivo definido'}
                                </div>
                                <div className="flex items-center justify-between text-[9px] font-black uppercase text-slate-400 border-t border-slate-200/50 pt-2">
                                  <span>{currentPrioritySprint.startDate || 'S/D'} → {currentPrioritySprint.endDate || 'S/D'}</span>
                                  <span className="text-slate-700">{totalPieces} piezas ({priorityPieces} ⭐)</span>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="p-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-center">
                            <span className="text-[10px] font-black uppercase text-slate-400 italic">
                              Sin sprints en este trimestre
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Footer Button: Focus on this client */}
                    <button
                      type="button"
                      onClick={() => {
                        setInternalClientId(c.id);
                        setSelectedSprintId(currentPrioritySprint?.id || null);
                        setPriorityClientMode('single_client');
                        setPriorityDisplayMode('calendar');
                      }}
                      className="w-full py-2.5 bg-slate-100 hover:bg-[#0F172A] text-slate-700 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Calendar size={13} />
                      Ver Calendario del Sprint
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
      )}

      {/* 5. Stats Buttons (Final Section) */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-6">
        <StatCard icon={<Calendar size={20} />} label="Total Contenidos" value={stats.total} color="blue" />
        <StatCard icon={<CheckCircle2 size={20} />} label="Publicados" value={stats.published} color="emerald" />
        <StatCard icon={<Zap size={20} />} label="En Producción" value={stats.producing} color="amber" />
        <StatCard icon={<TrendingUp size={20} />} label="Progreso" value={`${stats.progress.toFixed(0)}%`} color="purple" />
      </section>

      {/* MODALS */}
      <AnimatePresence>
        {/* Notifications Modal */}
        {isNotificationsModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-8">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsNotificationsModalOpen(false)}
              className="absolute inset-0 bg-[#0F172A]/80 backdrop-blur-xl"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="relative w-full max-w-2xl bg-white rounded-[24px] md:rounded-[48px] shadow-2xl overflow-hidden flex flex-col h-full max-h-[85vh] md:max-h-[85vh]"
            >
              <div className="p-6 md:p-8 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3 md:gap-4">
                  <div className="p-3 md:p-4 bg-blue-50 text-blue-600 rounded-[18px] md:rounded-[24px]">
                    <Bell className="w-6 h-6 md:w-8 md:h-8" />
                  </div>
                  <div>
                    <h2 className="text-xl md:text-2xl font-black text-[#0F172A] uppercase italic tracking-tighter">Notificaciones</h2>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{notifications.length} alertas</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* View Mode Switcher */}
                  <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setNotifModalViewMode('cards')}
                      className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        notifModalViewMode === 'cards' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                      }`}
                      title="Vista Tarjetas"
                    >
                      <LayoutGrid size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifModalViewMode('list')}
                      className={`p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        notifModalViewMode === 'list' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                      }`}
                      title="Vista Lista"
                    >
                      <List size={15} />
                    </button>
                  </div>

                  {/* Mark All Resolved */}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllNotificationsResolvedModal}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200 text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                      title="Marcar todas como resueltas"
                    >
                      <CheckCheck size={13} />
                      <span className="hidden sm:inline">Marcar todas resueltas</span>
                    </button>
                  )}

                  <button 
                    onClick={() => setIsNotificationsModalOpen(false)}
                    className="w-10 h-10 rounded-full bg-slate-50 text-slate-900 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                  >
                    <ChevronDown className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <motion.div 
                className="flex-1 overflow-y-auto p-6 md:p-8 space-y-3"
                variants={{
                  show: { transition: { staggerChildren: 0.05 } }
                }}
                initial="hidden"
                animate="show"
              >
                {notifModalViewMode === 'list' ? (
                  <div className="space-y-2">
                    {notifications.map(notif => {
                      const isRead = readNotifications.has(notif.id);
                      return (
                        <div
                          key={notif.id}
                          onClick={() => {
                            if (notif.isTask) {
                              onSelectTask?.(notif.raw);
                            } else {
                              onNavigateToContent?.(notif.target);
                            }
                            setIsNotificationsModalOpen(false);
                          }}
                          className={`flex items-center justify-between gap-3 p-3 rounded-2xl border-2 transition-all cursor-pointer ${
                            isRead ? 'bg-slate-50/60 border-slate-100 opacity-75' : 'bg-white border-blue-100 shadow-xs hover:border-blue-300'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              notif.type === 'comment' ? 'bg-blue-50 text-blue-600' :
                              notif.type === 'change' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
                            }`}>
                              {notif.type === 'comment' ? <MessageSquare size={14} /> : notif.type === 'change' ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest truncate">{notif.title}</span>
                                <span className="text-[9px] text-slate-400">• {notif.time}</span>
                              </div>
                              <p className="text-xs font-bold text-slate-800 truncate">{notif.desc}</p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => toggleNotification(notif.id, e)}
                            className={`p-2 rounded-xl transition-all shrink-0 cursor-pointer ${
                              isRead ? 'bg-emerald-500 text-white' : 'bg-slate-50 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600'
                            }`}
                            title={isRead ? "Resuelta" : "Marcar como resuelta"}
                          >
                            <CheckCircle size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {notifications.map(notif => (
                      <motion.div 
                        key={notif.id}
                        variants={{
                          hidden: { opacity: 0, x: -20 },
                          show: { opacity: 1, x: 0 }
                        }}
                        whileHover={{ scale: 1.01, x: 5 }}
                        onClick={() => {
                          if (notif.isTask) {
                            onSelectTask?.(notif.raw);
                          } else {
                            onNavigateToContent?.(notif.target);
                          }
                          setIsNotificationsModalOpen(false);
                        }}
                        className={`flex items-center gap-4 md:gap-6 p-4 md:p-6 rounded-[24px] md:rounded-[32px] border-2 transition-all cursor-pointer group ${
                          readNotifications.has(notif.id) ? 'bg-slate-50/50 border-transparent' : 'bg-white border-slate-50 hover:border-blue-100 hover:shadow-xl'
                        }`}
                      >
                        <div className={`w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl flex items-center justify-center shrink-0 ${
                          notif.type === 'comment' ? 'bg-blue-50 text-blue-600' :
                          notif.type === 'change' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
                        }`}>
                          {notif.type === 'comment' ? <MessageSquare size={18} /> : notif.type === 'change' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-[10px] md:text-xs font-black text-slate-400 uppercase tracking-widest mb-0.5 md:mb-1">
                            {notif.title}
                            <span className="mx-2 opacity-30 italic font-light">•</span>
                            {notif.time}
                          </h4>
                          <p className="text-xs md:text-sm font-bold text-slate-800 leading-tight truncate group-hover:text-blue-600">{notif.desc}</p>
                        </div>
                        <button 
                          onClick={(e) => toggleNotification(notif.id, e)}
                          className={`p-2.5 md:p-3 rounded-lg md:rounded-xl transition-all ${
                            readNotifications.has(notif.id) ? 'bg-emerald-500 text-white' : 'bg-slate-50 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600'
                          }`}
                        >
                          <CheckCircle size={16} />
                        </button>
                      </motion.div>
                    ))}
                  </div>
                )}
                {notifications.length === 0 && (
                  <div className="py-20 text-center">
                    <CheckCircle2 size={48} className="mx-auto text-emerald-500 mb-4 opacity-50" />
                    <p className="text-slate-400 text-xs font-black uppercase tracking-widest italic">Todo en orden por ahora</p>
                  </div>
                )}
              </motion.div>
            </motion.div>
          </div>
        )}

        {/* To Do List Modal */}
        {isTodoListModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-8">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsTodoListModalOpen(false)}
              className="absolute inset-0 bg-[#0F172A]/90 backdrop-blur-xl"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="relative w-full max-w-2xl bg-[#0F172A] border border-white/10 rounded-[48px] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="p-10 border-b border-white/5 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-4">
                  <div className="p-4 bg-blue-500/20 text-blue-400 rounded-[24px]">
                    <Star size={32} />
                  </div>
                  <div>
                    <h2 className="text-3xl font-black text-white uppercase italic tracking-tighter">To Do List</h2>
                    <p className="text-[10px] font-black text-blue-400/50 uppercase tracking-widest mt-1">Gestión de tareas pendientes</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsTodoListModalOpen(false)}
                  className="w-14 h-14 rounded-full bg-white/5 text-white flex items-center justify-center hover:bg-white/10"
                >
                  <ChevronDown size={32} />
                </button>
              </div>

              <motion.div 
                className="flex-1 overflow-y-auto p-10 space-y-4 custom-scrollbar"
                variants={{
                  show: { transition: { staggerChildren: 0.05 } }
                }}
                initial="hidden"
                animate="show"
              >
                {userPendingTasks.map(task => (
                  <motion.div 
                    key={task.id}
                    variants={{
                      hidden: { opacity: 0, y: 10 },
                      show: { opacity: 1, y: 0 }
                    }}
                    whileHover={{ scale: 1.02 }}
                    onClick={() => {
                      onSelectTask?.(task);
                      setIsTodoListModalOpen(false);
                    }}
                    className="flex items-center justify-between p-6 rounded-[32px] bg-white/5 border border-white/5 hover:border-blue-500/50 hover:bg-white/10 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center gap-5">
                      <div className="w-12 h-12 rounded-2xl bg-blue-500/10 flex items-center justify-center shrink-0">
                        <Clock size={20} className="text-blue-400" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-white uppercase italic tracking-tight group-hover:text-blue-400 transition-colors">{task.title}</h4>
                        <p className="text-[10px] font-black text-white/30 uppercase tracking-widest mt-1">{task.clientName || 'Sin Cliente'} • {task.priority} • {task.status}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="px-4 py-2 rounded-xl bg-white/5 text-[10px] font-black text-white/50 uppercase tracking-widest">
                        Sync
                      </div>
                      <ArrowRight size={20} className="text-white/20 group-hover:text-white group-hover:translate-x-1 transition-all" />
                    </div>
                    </motion.div>
                ))}
                {userPendingTasks.length === 0 && (
                  <div className="py-20 text-center">
                    <CheckCircle2 size={48} className="mx-auto text-emerald-500 mb-4 opacity-50" />
                    <p className="text-white/30 text-xs font-black uppercase tracking-widest italic">Todo en orden por ahora</p>
                  </div>
                )}
              </motion.div>
            </motion.div>
          </div>
        )}

        {/* Priority Manager Modal (Creative Director view) */}
        {isPriorityManagerOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 md:p-8">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsPriorityManagerOpen(false)}
              className="absolute inset-0 bg-[#0F172A]/80 backdrop-blur-xl"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="relative w-full max-w-6xl bg-white rounded-[24px] md:rounded-[40px] shadow-2xl overflow-hidden flex flex-col h-full max-h-[92vh]"
            >
              <div className="p-6 md:px-10 md:py-8 border-b border-slate-100 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-blue-50 text-blue-600 rounded-[22px]">
                    <Calendar className="w-8 h-8" />
                  </div>
                  <div>
                    <h2 className="text-xl md:text-2xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-none">
                      Establecer Prioridades del Sprint
                    </h2>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">
                      Marca las piezas prioritarias de {activeSectionClient?.fantasyName || activeSectionClient?.name || 'la empresa'} directamente desde su posición en el calendario
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsPriorityManagerOpen(false)}
                  className="w-10 h-10 md:w-12 md:h-12 rounded-full bg-slate-50 text-slate-900 flex items-center justify-center hover:bg-slate-100 transition-all font-black text-xs"
                >
                  ✕
                </button>
              </div>

              {/* Calendar Workspace / Scrollable body */}
              <div className="flex-1 overflow-y-auto p-6 md:p-10 space-y-8 bg-slate-50/50">
                {activeSectionSprint ? (
                  <div className="space-y-8">
                    {/* Sprint Active Selector & Details */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-100 p-6 rounded-2xl shadow-sm">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-[#0F172A] text-white flex items-center justify-center font-black text-lg italic shadow-md shrink-0">
                          {(() => {
                            const idx = activeSectionCampaign?.sprints.findIndex(s => s.id === activeSectionSprint.id);
                            return idx !== undefined && idx !== -1 ? idx + 1 : 1;
                          })()}
                        </div>
                        <div>
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">SELECCIONAR SPRINT ACTIVO PARA LA MARCA</span>
                          <div className="flex items-center gap-2 mt-1">
                            <select
                              value={activeSectionSprint.id || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val) {
                                  setActiveSprintInCampaign(val);
                                }
                              }}
                              className="bg-slate-100 border-none rounded-xl px-4 py-2 text-xs font-black text-[#0D1527] outline-none cursor-pointer hover:bg-slate-200 transition-all uppercase tracking-wider shadow-inner font-mono"
                            >
                              {activeSectionCampaign?.sprints.map(s => (
                                <option key={s.id} value={s.id}>
                                  {s.name} {s.status === 'En Progreso' ? '(Activo)' : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4">
                        <div className="text-left">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">EMPRESA SELECCIONADA</span>
                          <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block mt-0.5">
                            {activeSectionClient?.fantasyName || activeSectionClient?.name || 'Cliente'}
                          </span>
                        </div>
                        <div className="h-8 w-px bg-slate-200 hidden sm:block"></div>
                        <div className="text-left">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">OBJETIVO DEL SPRINT</span>
                          <span className="text-xs font-bold text-blue-600 uppercase tracking-wider block mt-0.5 max-w-xs truncate" title={activeSectionSprint.goal || 'Sin Objetivo Definido'}>
                            {activeSectionSprint.goal || 'Sin Objetivo Definido'}
                          </span>
                        </div>
                        <div className="h-8 w-px bg-slate-200 hidden sm:block"></div>
                        <div className="flex items-center gap-1.5 p-2 bg-slate-50 rounded-xl border border-slate-100 text-[9px] font-black text-slate-500 uppercase tracking-wider">
                          <Calendar size={12} className="text-slate-400" />
                          <span>{activeSectionSprint.startDate || 'S/D'}</span>
                          <span>→</span>
                          <span>{activeSectionSprint.endDate || 'S/D'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Section 1: Week 1 Calendar */}
                    <div className="space-y-3">
                      <h4 className="text-sm font-black text-slate-400 uppercase tracking-widest pl-2">
                        Semana 1 del Sprint
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-7 gap-3">
                        {activeSprintCalendarDays.slice(0, 7).map((day) => {
                          const dayContents = activeSprintContents.filter(c => matchContentToDate(c.publishDate, day.dateStr));
                          return (
                            <div 
                              key={day.dateStr}
                              className={`p-3 rounded-2xl border min-h-[160px] transition-all flex flex-col justify-start bg-white group/day ${
                                day.isToday 
                                  ? 'border-blue-600 ring-1 ring-blue-600/30 shadow-md shadow-blue-500/5' 
                                  : 'border-slate-100 hover:border-slate-200'
                              }`}
                            >
                              {/* Day header */}
                              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-2 shrink-0">
                                <span className={`text-[9px] font-black uppercase tracking-wider ${day.isToday ? 'text-blue-600' : 'text-[#0F172A]'}`}>
                                  {day.label}
                                </span>
                                {day.isToday && (
                                  <span className="text-[7px] font-black bg-blue-600 text-white rounded px-1 uppercase tracking-widest shrink-0">
                                    Hoy
                                  </span>
                                )}
                              </div>

                              {/* Day contents list */}
                              <div className="flex-1 space-y-2 overflow-y-auto custom-scrollbar">
                                {dayContents.length > 0 ? (
                                  dayContents.map(content => {
                                    const isStarred = content.isPriority === true;
                                    return (
                                      <div
                                        key={content.id}
                                        className={`p-2 rounded-xl border text-[9px] font-black flex flex-col gap-1.5 transition-all relative cursor-pointer ${getFormatCardColor(content.format)} ${
                                          isStarred 
                                            ? 'ring-1 ring-amber-300 shadow-md shadow-amber-500/10 border-amber-300 bg-amber-50/10' 
                                            : 'hover:shadow'
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-1 w-full">
                                          <span className="text-[7px] font-black opacity-60 uppercase tracking-tight">{content.format}</span>
                                          <button 
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              togglePriority(content.id, content.campaignId);
                                            }}
                                            className={`transition-all hover:scale-125 p-0.5 shrink-0 ${isStarred ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'}`}
                                            title={isStarred ? "Quitar de Prioridades" : "Destacar como Prioridad"}
                                          >
                                            <Star size={11} fill={isStarred ? "currentColor" : "none"} className="stroke-2" />
                                          </button>
                                        </div>
                                        <span className="font-extrabold text-[#0D1527] leading-snug line-clamp-3 uppercase italic tracking-tighter">
                                          {content.title}
                                        </span>
                                        <div className="flex items-center justify-between gap-1 mt-1 border-t border-black/5 pt-1 text-[7px] font-black uppercase">
                                          <span className={`shrink-0 px-1 py-0.5 rounded text-[7px] font-black uppercase ${getStatusBadgeColor(content.status)}`}>
                                            {content.status}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })
                                ) : (
                                  <div className="h-full flex items-center justify-center py-6">
                                    <span className="text-[7px] font-black uppercase text-slate-300 tracking-widest italic text-center">
                                      Sin piezas
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Section 2: Week 2 Calendar */}
                    <div className="space-y-3">
                      <h4 className="text-sm font-black text-slate-400 uppercase tracking-widest pl-2">
                        Semana 2 del Sprint
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-7 gap-3">
                        {activeSprintCalendarDays.slice(7, 14).map((day) => {
                          const dayContents = activeSprintContents.filter(c => matchContentToDate(c.publishDate, day.dateStr));
                          return (
                            <div 
                              key={day.dateStr}
                              className={`p-3 rounded-2xl border min-h-[160px] transition-all flex flex-col justify-start bg-white group/day ${
                                day.isToday 
                                  ? 'border-blue-600 ring-1 ring-blue-600/30 shadow-md shadow-blue-500/5' 
                                  : 'border-slate-100 hover:border-slate-200'
                              }`}
                            >
                              {/* Day header */}
                              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-2 shrink-0">
                                <span className={`text-[9px] font-black uppercase tracking-wider ${day.isToday ? 'text-blue-600' : 'text-[#0F172A]'}`}>
                                  {day.label}
                                </span>
                                {day.isToday && (
                                  <span className="text-[7px] font-black bg-blue-600 text-white rounded px-1 uppercase tracking-widest shrink-0">
                                    Hoy
                                  </span>
                                )}
                              </div>

                              {/* Day contents list */}
                              <div className="flex-1 space-y-2 overflow-y-auto custom-scrollbar">
                                {dayContents.length > 0 ? (
                                  dayContents.map(content => {
                                    const isStarred = content.isPriority === true;
                                    return (
                                      <div
                                        key={content.id}
                                        className={`p-2 rounded-xl border text-[9px] font-black flex flex-col gap-1.5 transition-all relative cursor-pointer ${getFormatCardColor(content.format)} ${
                                          isStarred 
                                            ? 'ring-1 ring-amber-300 shadow-md shadow-amber-500/10 border-amber-300 bg-amber-50/10' 
                                            : 'hover:shadow'
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-1 w-full">
                                          <span className="text-[7px] font-black opacity-60 uppercase tracking-tight">{content.format}</span>
                                          <button 
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              togglePriority(content.id, content.campaignId);
                                            }}
                                            className={`transition-all hover:scale-125 p-0.5 shrink-0 ${isStarred ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'}`}
                                            title={isStarred ? "Quitar de Prioridades" : "Destacar como Prioridad"}
                                          >
                                            <Star size={11} fill={isStarred ? "currentColor" : "none"} className="stroke-2" />
                                          </button>
                                        </div>
                                        <span className="font-extrabold text-[#0D1527] leading-snug line-clamp-3 uppercase italic tracking-tighter">
                                          {content.title}
                                        </span>
                                        <div className="flex items-center justify-between gap-1 mt-1 border-t border-black/5 pt-1 text-[7px] font-black uppercase">
                                          <span className={`shrink-0 px-1 py-0.5 rounded text-[7px] font-black uppercase ${getStatusBadgeColor(content.status)}`}>
                                            {content.status}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })
                                ) : (
                                  <div className="h-full flex items-center justify-center py-6">
                                    <span className="text-[7px] font-black uppercase text-slate-300 tracking-widest italic text-center">
                                      Sin piezas
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Section 3: Unmatched Sprint Contents */}
                    {unmatchedActiveSprintContents.length > 0 && (
                      <div className="bg-white border border-slate-100 rounded-3xl p-6 space-y-4 shadow-sm">
                        <div>
                          <h4 className="text-sm font-black text-slate-500 uppercase tracking-widest">
                            Piezas sin fecha asignada en el calendario
                          </h4>
                          <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">
                            Puedes destacar estas piezas aunque no tengan una fecha configurada dentro del rango del sprint
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                          {unmatchedActiveSprintContents.map(content => {
                            const isStarred = content.isPriority === true;
                            return (
                              <div
                                key={content.id}
                                className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-4 bg-slate-50 ${
                                  isStarred 
                                    ? 'border-amber-200 bg-amber-50/10 shadow-sm' 
                                    : 'border-slate-100 hover:border-slate-200'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2 mb-1">
                                    <span className="text-[8px] font-black text-[#64748B] uppercase tracking-widest bg-slate-100 px-1.5 py-0.5 rounded leading-none shrink-0">
                                      {content.format}
                                    </span>
                                    <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${getStatusBadgeColor(content.status)}`}>
                                      {content.status}
                                    </span>
                                    <span className="text-[8px] font-black text-[#64748B] uppercase shrink-0">
                                      Semana {content.weekNumber}
                                    </span>
                                  </div>
                                  <h5 className="text-[11px] font-black text-[#0F172A] uppercase italic leading-tight tracking-tight line-clamp-2">
                                    {content.title}
                                  </h5>
                                  <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mt-1.5 leading-none">
                                    Fecha: {content.publishDate || content.deliveryDate || 'No asignada'}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => togglePriority(content.id, content.campaignId)}
                                  className={`p-2 rounded-xl transition-all ${
                                    isStarred 
                                      ? 'text-amber-500 hover:scale-110' 
                                      : 'text-slate-300 hover:text-amber-400 hover:scale-110'
                                  }`}
                                  title={isStarred ? 'Quitar de las Prioridades' : 'Establecer como Prioritario'}
                                >
                                  <Star size={16} fill={isStarred ? "currentColor" : "none"} className="stroke-2" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-20 bg-white border-2 border-slate-100 border-dashed rounded-[32px]">
                    <Calendar className="mx-auto w-12 h-12 text-slate-300 mb-4" />
                    <h4 className="text-base font-black text-[#0F172A] uppercase italic tracking-tighter">
                      No se detectó un Sprint activo
                    </h4>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                      Por favor selecciona una marca y un sprint en el panel principal antes de gestionar las prioridades.
                    </p>
                  </div>
                )}
              </div>

              {/* Modal footer */}
              <div className="p-6 md:px-10 border-t border-slate-100 flex items-center justify-between shrink-0 bg-white">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider hidden sm:block">
                  Los cambios se guardan y sincronizan automáticamente
                </div>
                <button
                  type="button"
                  onClick={() => setIsPriorityManagerOpen(false)}
                  className="px-8 py-3.5 bg-[#0F172A] hover:bg-slate-800 text-white text-[10px] uppercase tracking-widest font-black rounded-2xl transition-all shadow-md active:scale-95"
                >
                  Listo, Guardar Selección
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const Cell: React.FC<{ label: string, value: string, color?: string }> = ({ label, value, color }) => (
    <div className={`px-4 py-2 rounded-xl border border-slate-100 text-center min-w-[100px] flex flex-col justify-center ${
        color === 'emerald' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 
        color === 'blue' ? 'bg-blue-50 text-blue-600 border-blue-100' : 'bg-white text-slate-500'
    }`}>
        <p className="text-[7px] font-black uppercase tracking-[0.2em]">{label}</p>
        <p className="text-[10px] font-black uppercase italic truncate">{value}</p>
    </div>
);

/* --- Helpers --- */

const AccessCard: React.FC<{ 
  onClick: () => void, 
  icon: React.ReactNode, 
  label: string, 
  count: number, 
  theme: 'light' | 'dark' | 'minimal' | 'alert',
  description: string
}> = ({ onClick, icon, label, count, theme, description }) => {
  const themes = {
    light: 'bg-white text-[#0F172A] border-slate-100 hover:bg-slate-50',
    dark: 'bg-[#0F172A] text-white border-white/5 hover:bg-[#131d35] shadow-2xl shadow-slate-900/20',
    minimal: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-white hover:border-blue-400/50 hover:shadow-xl hover:shadow-blue-500/5',
    alert: 'bg-rose-50 text-[#0F172A] border-rose-100 hover:bg-rose-100'
  };

  const iconThemes = {
    light: 'bg-blue-50 text-blue-600 border-blue-100',
    dark: 'bg-blue-500/20 text-blue-400 border-blue-500/30 shadow-[inset_0_0_20px_rgba(59,130,246,0.1)]',
    minimal: 'bg-slate-900 text-white border-slate-700',
    alert: 'bg-rose-100 text-rose-600 border-rose-200'
  };

  return (
    <button 
      onClick={onClick}
      className={`w-full p-6 md:p-10 flex items-center justify-between group transition-all duration-500 rounded-[32px] md:rounded-[48px] border ${themes[theme]}`}
    >
      <div className="flex items-center gap-4 md:gap-8 min-w-0">
        <div className={`w-12 h-12 md:w-20 md:h-20 rounded-[20px] md:rounded-[28px] border flex items-center justify-center transition-transform duration-500 group-hover:scale-110 group-hover:rotate-3 shrink-0 ${iconThemes[theme]}`}>
          {React.cloneElement(icon as React.ReactElement, { size: undefined, className: 'w-6 h-6 md:w-8 md:h-8' })}
        </div>
        <div className="text-left min-w-0">
          <div className="flex items-center gap-3 mb-1">
            <h3 className={`text-xl md:text-3xl font-black uppercase italic tracking-tighter transition-all duration-300 ${theme === 'dark' ? 'text-white' : 'text-[#0F172A]'} group-hover:translate-x-1 truncate`}>
              {label}
            </h3>
            {count > 0 && (
              <div className={`px-2 py-0.5 md:px-3 md:py-1 rounded-lg md:rounded-xl text-[10px] md:text-xs font-black shadow-lg shadow-blue-500/10 shrink-0 ${theme === 'dark' ? 'bg-blue-500 text-[#0F172A]' : 'bg-blue-600 text-white'}`}>
                {count}
              </div>
            )}
          </div>
          <p className={`text-[9px] md:text-[11px] font-black uppercase tracking-widest opacity-40 italic ${theme === 'dark' ? 'text-blue-200' : 'text-slate-500'} truncate`}>
            {description}
          </p>
        </div>
      </div>
      <div className={`p-3 md:p-4 rounded-xl md:rounded-2xl border transition-all duration-300 group-hover:scale-110 shrink-0 ${
        theme === 'dark' ? 'border-white/10 text-white/30 group-hover:text-white group-hover:bg-white/5' : 'border-slate-200 text-slate-300 group-hover:text-blue-600 group-hover:bg-white'
      }`}>
        <ArrowRight className="w-5 h-5 md:w-6 md:h-6 transition-transform group-hover:translate-x-1" />
      </div>
    </button>
  );
};

const StatCard: React.FC<{ icon: React.ReactNode, label: string, value: string | number, color: string }> = ({ icon, label, value, color }) => {
  const colors: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    purple: 'bg-purple-50 text-purple-600 border-purple-100',
  };

  return (
    <div className="p-6 md:p-8 rounded-[32px] md:rounded-[44px] bg-white border-2 border-slate-100 shadow-sm cursor-default">
      <div className={`w-12 h-12 md:w-14 md:h-14 rounded-[16px] md:rounded-[20px] flex items-center justify-center mb-4 md:mb-6 ${colors[color] || colors.blue}`}>
        {React.cloneElement(icon as React.ReactElement, { size: 18 })}
      </div>
      <p className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-[0.12em] md:tracking-[0.15em] leading-none mb-2 md:mb-3 truncate">{label}</p>
      <h4 className="text-xl md:text-3xl font-black text-[#0F172A] italic tracking-tighter truncate">{value}</h4>
    </div>
  );
};

const UpdateItem: React.FC<{ content: CalendarContent, idx: number }> = ({ content, idx }) => {
  const getIcon = (format?: string) => {
    if (format === 'Reel') return <PlayCircle size={20} />;
    if (format === 'Carrusel') return <Users size={20} />;
    return <Camera size={20} />;
  };

  return (
    <div className="flex items-center gap-8 group/item">
      <div className="relative z-10 shrink-0">
        <div className={`w-14 h-14 rounded-[22px] flex items-center justify-center shadow-lg transition-all group-hover/item:rotate-6 ${
          content.status === 'Publicado' ? 'bg-emerald-500 text-white shadow-emerald-200' : 
          content.status === 'Editado' ? 'bg-blue-500 text-white shadow-blue-200' :
          'bg-slate-100 text-slate-400'
        }`}>
          {getIcon(content.format)}
        </div>
      </div>
      
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3 mb-2">
          <span className={`px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-widest italic ${
            content.status === 'Publicado' ? 'bg-emerald-50 text-emerald-600' : 
            content.status === 'Editado' ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600'
          }`}>
            {content.status}
          </span>
          <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest italic">{content.format}</span>
        </div>
        <h4 className="text-lg font-black text-slate-800 uppercase italic tracking-tight truncate group-hover/item:text-blue-600 transition-colors">
          {content.title}
        </h4>
      </div>

      <div className="text-right shrink-0">
        <p className="text-xs font-black text-slate-900 uppercase italic leading-none">{content.publishDate || '-- / --'}</p>
        <p className="text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] mt-2">Publicado</p>
      </div>
    </div>
  );
};
