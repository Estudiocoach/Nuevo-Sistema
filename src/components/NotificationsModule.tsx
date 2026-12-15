import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Bell, 
  MessageSquare, 
  CheckCircle2, 
  CheckCircle, 
  Search, 
  Calendar, 
  ExternalLink, 
  Filter, 
  Building2, 
  ArrowRight,
  Clock,
  AlertCircle,
  AlertTriangle,
  Send,
  CornerDownRight,
  User as UserIcon,
  RotateCcw,
  Check,
  LayoutGrid,
  List,
  CheckCheck,
  Sparkles,
  Loader2,
  Home,
  UserPlus,
  BellRing,
  BellOff,
  Volume2,
  VolumeX,
  Smartphone,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { AgencyContact, AppNotification, Client, Campaign, Task, CalendarContent, ContentComment, LandingLead, User, Property } from '../types';
import {
  buildLandingLeadSystemAlerts,
  buildPropertySystemAlerts,
  parseSafeDate,
  parseTimestamp,
  isSystemAlertComment
} from '../lib/notificationService';
import {
  getPushSubscriptionState,
  isIOSBrowserNotInstalled,
  PushStatusState,
  sendTestPushNotification,
  subscribeToWebPush,
  unsubscribeFromWebPush
} from '../lib/pushService';
import { matchesCampaignClient, matchesCampaignQuarter } from '../lib/campaignUtils';
export { parseSafeDate, parseTimestamp, isSystemAlertComment };

export interface CardCommentItem {
  id: string;
  campaignId: string;
  contentId: string;
  contentTitle: string;
  clientName: string;
  clientId: string;
  author: string;
  role: string;
  text: string;
  timestamp: string;
  format?: string;
  status?: string;
  isResolved: boolean;
  source: 'comment' | 'feedback' | 'note';
}

interface NotificationsModuleProps {
  notifications: AppNotification[];
  clients: Client[];
  campaigns: Campaign[];
  tasks: Task[];
  properties?: Property[];
  leads?: LandingLead[];
  agencyContacts?: AgencyContact[];
  currentUser: User | any;
  activeQuarter?: string;
  client?: Client | undefined;
  onUpdateNotification: (id: string, update: Partial<AppNotification>) => void;
  onNavigateToContent: (contentId: string) => void;
  onSelectTask?: (task: Task) => void;
  onSelectProperty?: (property: Property) => void;
  onSelectLandingLead?: (leadSource: 'agent_landing' | 'agency_landing', clientId?: string) => void;
  onResolvePropertyAlert?: (
    propertyId: string,
    alertKind: 'exclusivity_15d' | 'market_15d',
    resolutionKey: string,
    resolved: boolean
  ) => Promise<void> | void;
  onResolveLandingAlert?: (
    leadSource: 'agent_landing' | 'agency_landing',
    leadId: string,
    resolved: boolean
  ) => Promise<void> | void;
  onToggleResolveComment?: (campaignId: string, contentId: string, commentId: string, isResolved: boolean) => Promise<void> | void;
  onAddCommentToContent?: (campaignId: string, contentId: string, text: string, authorName?: string) => Promise<void> | void;
  onResolveAllComments?: (campaignIds?: string[]) => Promise<void> | void;
  onResolveAllNotifications?: () => Promise<void> | void;
}

export const formatDisplayDate = (val?: any): string => {
  const d = parseSafeDate(val);
  if (!d) return 'Reciente';
  return d.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
};

// Generates a deterministic, vibrant avatar color based on any author name
const getAuthorAvatarColor = (name: string): string => {
  if (!name) return 'bg-slate-700';
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colors = [
    'bg-blue-600',
    'bg-indigo-600',
    'bg-purple-600',
    'bg-emerald-600',
    'bg-teal-600',
    'bg-sky-600',
    'bg-violet-600',
    'bg-amber-600'
  ];
  return colors[Math.abs(hash) % colors.length];
};

export const NotificationsModule: React.FC<NotificationsModuleProps> = ({
  notifications = [],
  clients = [],
  campaigns = [],
  tasks = [],
  properties = [],
  leads = [],
  agencyContacts = [],
  currentUser,
  activeQuarter,
  client,
  onUpdateNotification,
  onNavigateToContent,
  onSelectTask,
  onSelectProperty,
  onSelectLandingLead,
  onResolvePropertyAlert,
  onResolveLandingAlert,
  onToggleResolveComment,
  onAddCommentToContent,
  onResolveAllComments,
  onResolveAllNotifications
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  
  // System alerts filter: defaults to 'unread' so ONLY pending alerts are shown first!
  const [systemFilterType, setSystemFilterType] = useState<'unread' | 'all'>('unread');
  
  // Status filter for comments: default to 'unresolved' so user immediately sees pending comments!
  const [commentStatusFilter, setCommentStatusFilter] = useState<'unresolved' | 'all' | 'resolved'>('unresolved');
  const [selectedAuthor, setSelectedAuthor] = useState<string>('all');
  
  // View mode state (Cards vs List view)
  const [viewMode, setViewMode] = useState<'cards' | 'list'>(() => {
    try {
      return (localStorage.getItem('notif_view_mode') as 'cards' | 'list') || 'cards';
    } catch {
      return 'cards';
    }
  });

  const handleSetViewMode = (mode: 'cards' | 'list') => {
    setViewMode(mode);
    try {
      localStorage.setItem('notif_view_mode', mode);
    } catch {}
  };

  // Optimistic local sets/maps to guarantee instantaneous updates in both resolve and reopen directions
  const [locallyResolvedComments, setLocallyResolvedComments] = useState<Set<string>>(new Set());
  const [localNotifOverrides, setLocalNotifOverrides] = useState<Map<string, boolean>>(new Map());
  const [isResolvingAll, setIsResolvingAll] = useState(false);

  // Inline quick-reply state
  const [activeReplyId, setActiveReplyId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  // Web Push (mobile bar / Chrome) & Sound notification preferences
  const [pushState, setPushState] = useState<PushStatusState>(() => {
    const supported =
      typeof window !== 'undefined' &&
      'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window;
    const perm =
      typeof window !== 'undefined' && 'Notification' in window
        ? window.Notification.permission
        : 'unsupported';
    return {
      supported,
      permission: perm,
      subscribed: false,
      pausedByUser: false,
    };
  });
  const [isPushBusy, setIsPushBusy] = useState(false);
  const [showDisablePushConfirm, setShowDisablePushConfirm] = useState(false);
  const [iosInstallNeeded] = useState<boolean>(() => isIOSBrowserNotInstalled());
  const [soundMuted, setSoundMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ec_notif_sound_muted') === '1';
    } catch {
      return false;
    }
  });

  const refreshPushState = async () => {
    const next = await getPushSubscriptionState();
    setPushState(next);
  };

  useEffect(() => {
    void refreshPushState();
  }, []);

  const handleEnablePush = async () => {
    if (pushState.permission === 'denied') {
      toast.error(
        'El navegador tiene bloqueadas las notificaciones para este sitio. Habilítalas desde el ícono de candado/configuración de la barra de direcciones.'
      );
      return;
    }
    setIsPushBusy(true);
    try {
      const result = await subscribeToWebPush();
      await refreshPushState();
      if (result.ok) {
        toast.success('Alertas activadas en este dispositivo');
      } else {
        toast.error(result.reason || 'No se pudieron activar las notificaciones push');
      }
    } finally {
      setIsPushBusy(false);
    }
  };

  const handleConfirmDisablePush = async () => {
    setIsPushBusy(true);
    try {
      await unsubscribeFromWebPush();
      await refreshPushState();
      setShowDisablePushConfirm(false);
      toast.success('Notificaciones push bloqueadas en este dispositivo');
    } finally {
      setIsPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    setIsPushBusy(true);
    try {
      const res = await sendTestPushNotification();
      if (res.ok && res.sent > 0) {
        toast.success('Notificación de prueba enviada a tu dispositivo');
      } else if (res.ok) {
        toast.info('Suscripción verificada. Si no ves la notificación, prueba minimizar Chrome o recargar la app.');
      } else {
        toast.error('No se pudo enviar la notificación de prueba');
      }
    } finally {
      setIsPushBusy(false);
    }
  };

  const handleToggleSound = () => {
    setSoundMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ec_notif_sound_muted', next ? '1' : '0');
      } catch {}
      toast.success(next ? 'Sonido de notificaciones silenciado' : 'Sonido de notificaciones activado');
      return next;
    });
  };

  // Filter campaigns strictly by selected Client and selected Quarter (Q)
  const filteredCampaigns = useMemo(() => {
    return campaigns.filter(camp => {
      if (client && !matchesCampaignClient(camp, client.id, clients, client)) {
        return false;
      }
      if (activeQuarter && !matchesCampaignQuarter(camp, activeQuarter)) return false;
      return true;
    });
  }, [campaigns, client, clients, activeQuarter]);

  // Extract comments created strictly by team/users, and separate automated system alerts (movements, creations)
  const { allCardComments, cardSystemAlerts } = useMemo(() => {
    const commentsList: CardCommentItem[] = [];
    const alertsList: any[] = [];

    const CUTOFF_MS = new Date('2026-10-15T00:00:00Z').getTime();

    filteredCampaigns.forEach(camp => {
      const campClient = clients.find(c => c.id === camp.clientId);
      const clientName = campClient?.fantasyName || campClient?.name || 'Cliente';
      
      (camp.sprints || []).forEach(sprint => {
        (sprint.weeks || []).forEach(week => {
          (week.contents || []).forEach(content => {
            // 1. Check content.comments
            (content.comments || []).forEach((comm, idx) => {
              const isSys = isSystemAlertComment(comm);
              const itemId = comm.id || `${content.id}-c-${idx}-${comm.timestamp}`;
              const ts = parseTimestamp(comm.timestamp);
              const isPreCutoff = ts > 0 && ts < CUTOFF_MS;
              const resolved = comm.isResolved === true || isPreCutoff;

              if (isSys) {
                alertsList.push({
                  id: itemId,
                  campaignId: camp.id,
                  contentId: content.id,
                  contentTitle: content.title || 'Pieza de Contenido',
                  clientName,
                  clientId: camp.clientId,
                  title: `${clientName} • ${content.title || 'Tarjeta'}`,
                  body: comm.text || '',
                  type: 'sistema',
                  read: resolved,
                  isResolved: resolved,
                  createdAt: comm.timestamp || new Date().toISOString(),
                  author: comm.author || 'Sistema',
                  target: content.id,
                  format: content.format,
                  status: content.status,
                  isCardSystemAlert: true
                });
              } else {
                commentsList.push({
                  id: itemId,
                  campaignId: camp.id,
                  contentId: content.id,
                  contentTitle: content.title || 'Pieza de Contenido',
                  clientName,
                  clientId: camp.clientId,
                  author: comm.author || 'Usuario',
                  role: comm.role || 'miembro',
                  text: comm.text || '',
                  timestamp: comm.timestamp || new Date().toISOString(),
                  format: content.format,
                  status: content.status,
                  isResolved: resolved,
                  source: 'comment'
                });
              }
            });

            // 2. Check content.feedbackHistory
            (content.feedbackHistory || []).forEach((comm, idx) => {
              const isSys = isSystemAlertComment(comm);
              const itemId = comm.id || `${content.id}-fb-${idx}-${comm.timestamp}`;
              const ts = parseTimestamp(comm.timestamp);
              const isPreCutoff = ts > 0 && ts < CUTOFF_MS;
              const resolved = comm.isResolved === true || isPreCutoff;

              if (isSys) {
                const isDupe = alertsList.some(it => it.contentId === content.id && (it.id === itemId || it.body === comm.text));
                if (!isDupe) {
                  alertsList.push({
                    id: itemId,
                    campaignId: camp.id,
                    contentId: content.id,
                    contentTitle: content.title || 'Pieza de Contenido',
                    clientName,
                    clientId: camp.clientId,
                    title: `${clientName} • ${content.title || 'Tarjeta'}`,
                    body: comm.text || '',
                    type: 'sistema',
                    read: resolved,
                    isResolved: resolved,
                    createdAt: comm.timestamp || new Date().toISOString(),
                    author: comm.author || 'Sistema',
                    target: content.id,
                    format: content.format,
                    status: content.status,
                    isCardSystemAlert: true
                  });
                }
              } else {
                const isDupe = commentsList.some(it => it.contentId === content.id && (it.id === comm.id || it.text === comm.text));
                if (!isDupe) {
                  commentsList.push({
                    id: itemId,
                    campaignId: camp.id,
                    contentId: content.id,
                    contentTitle: content.title || 'Pieza de Contenido',
                    clientName,
                    clientId: camp.clientId,
                    author: comm.author || 'Usuario',
                    role: comm.role || 'miembro',
                    text: comm.text || '',
                    timestamp: comm.timestamp || new Date().toISOString(),
                    format: content.format,
                    status: content.status,
                    isResolved: resolved,
                    source: 'feedback'
                  });
                }
              }
            });

            // 3. Check content.feedbackNotes (always client observations on cards)
            if (content.feedbackNotes && content.feedbackNotes.trim() !== '') {
              const isDupe = commentsList.some(it => it.contentId === content.id && it.text === content.feedbackNotes);
              if (!isDupe) {
                const noteTs = parseTimestamp(content.createdAt);
                const isNotePreCutoff = noteTs > 0 && noteTs < CUTOFF_MS;
                commentsList.push({
                  id: `${content.id}-note`,
                  campaignId: camp.id,
                  contentId: content.id,
                  contentTitle: content.title || 'Pieza de Contenido',
                  clientName,
                  clientId: camp.clientId,
                  author: 'Observación en Tarjeta',
                  role: 'cliente',
                  text: content.feedbackNotes,
                  timestamp: content.createdAt || new Date().toISOString(),
                  format: content.format,
                  status: content.status,
                  isResolved: content.feedbackResolved === true || isNotePreCutoff,
                  source: 'note'
                });
              }
            }
          });
        });
      });
    });

    // ALWAYS SORT: Newest first (highest timestamp), oldest last
    commentsList.sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp));
    alertsList.sort((a, b) => parseTimestamp(b.createdAt) - parseTimestamp(a.createdAt));

    return { allCardComments: commentsList, cardSystemAlerts: alertsList };
  }, [filteredCampaigns, clients]);

  // Unique list of team authors for quick filtering
  const authorOptions = useMemo(() => {
    const map = new Map<string, number>();
    allCardComments.forEach(comm => {
      const name = comm.author?.trim();
      if (name) {
        map.set(name, (map.get(name) || 0) + 1);
      }
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [allCardComments]);

  // Counts of team comments considering optimistic resolution
  const unresolvedCommentsCount = useMemo(() => {
    return allCardComments.filter(c => !(c.isResolved || locallyResolvedComments.has(c.id))).length;
  }, [allCardComments, locallyResolvedComments]);

  const resolvedCommentsCount = useMemo(() => {
    return allCardComments.filter(c => c.isResolved || locallyResolvedComments.has(c.id)).length;
  }, [allCardComments, locallyResolvedComments]);

  // Filtered comments (team comments only): strictly newest first
  const filteredComments = useMemo(() => {
    return allCardComments
      .filter(comm => {
        const isResolved = comm.isResolved || locallyResolvedComments.has(comm.id);

        if (commentStatusFilter === 'unresolved' && isResolved) return false;
        if (commentStatusFilter === 'resolved' && !isResolved) return false;
        if (selectedAuthor !== 'all' && comm.author.toLowerCase() !== selectedAuthor.toLowerCase()) return false;

        if (searchTerm.trim() !== '') {
          const query = searchTerm.toLowerCase();
          return (
            comm.contentTitle.toLowerCase().includes(query) ||
            comm.text.toLowerCase().includes(query) ||
            comm.author.toLowerCase().includes(query) ||
            comm.clientName.toLowerCase().includes(query) ||
            (comm.format && comm.format.toLowerCase().includes(query)) ||
            (comm.status && comm.status.toLowerCase().includes(query))
          );
        }
        return true;
      })
      .sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp));
  }, [allCardComments, commentStatusFilter, selectedAuthor, searchTerm, locallyResolvedComments]);

  // Build automatic property alerts (15 days before exclusivity expires & 15 days on market)
  const propertySystemAlerts = useMemo(() => {
    return buildPropertySystemAlerts(properties, clients);
  }, [properties, clients]);

  // Build landing page lead alerts (Agent Landing Pages & Agency Landing Web)
  const landingLeadSystemAlerts = useMemo(() => {
    return buildLandingLeadSystemAlerts(leads, agencyContacts, clients);
  }, [leads, agencyContacts, clients]);

  const isNotifResolved = (notif: any): boolean => {
    if (localNotifOverrides.has(notif.id)) {
      return localNotifOverrides.get(notif.id)!;
    }
    return Boolean(notif.read || (notif as any).isResolved);
  };

  // Combine general system notifications (strictly excluding comment-type notifications) + card system alerts + property alerts + landing lead alerts
  const allSystemAlerts = useMemo(() => {
    // 1. General notifications, filtering out any comment types (as comments belong in 'Comentarios en Tarjetas')
    const nonCommentNotifs = (notifications || [])
      .filter(n => n.type !== 'comentario' && (n as any).type !== 'comment')
      .map(n => ({
        ...n,
        isCardSystemAlert: false,
        isPropertyAlert: false,
        isLandingLeadAlert: false,
      }));

    // 2. Merge with cardSystemAlerts, propertySystemAlerts, and landingLeadSystemAlerts
    const combined: any[] = [...nonCommentNotifs];
    cardSystemAlerts.forEach(cAlert => {
      const exists = combined.some(existing => existing.id === cAlert.id || (existing.target === cAlert.target && existing.body === cAlert.body));
      if (!exists) {
        combined.push(cAlert);
      }
    });
    propertySystemAlerts.forEach(pAlert => {
      const exists = combined.some(existing => existing.id === pAlert.id);
      if (!exists) {
        combined.push(pAlert);
      }
    });
    landingLeadSystemAlerts.forEach(lAlert => {
      const exists = combined.some(existing => existing.id === lAlert.id);
      if (!exists) {
        combined.push(lAlert);
      }
    });

    return combined.sort((a, b) => parseTimestamp(b.createdAt) - parseTimestamp(a.createdAt));
  }, [notifications, cardSystemAlerts, propertySystemAlerts, landingLeadSystemAlerts]);

  // Filtered system notifications: Defaults to 'unread' (only pending alerts shown first)
  const filteredNotifications = useMemo(() => {
    return allSystemAlerts
      .filter(notif => {
        if (client) {
          const matchClient = notif.clientId === client.id || 
                              (client.name && notif.clientId?.toLowerCase() === client.name.toLowerCase()) ||
                              (client.fantasyName && notif.clientId?.toLowerCase() === client.fantasyName.toLowerCase());
          if (!matchClient) return false;
        }
        if (!notif.isPropertyAlert && activeQuarter && (notif as any).quarter && (notif as any).quarter !== activeQuarter) {
          return false;
        }
        const isResolved = isNotifResolved(notif);

        if (systemFilterType === 'unread' && isResolved) return false;

        if (searchTerm.trim() !== '') {
          const query = searchTerm.toLowerCase();
          return (
            (notif.title && notif.title.toLowerCase().includes(query)) ||
            (notif.body && notif.body.toLowerCase().includes(query)) ||
            (notif.author && notif.author.toLowerCase().includes(query))
          );
        }
        return true;
      })
      .sort((a, b) => parseTimestamp(b.createdAt) - parseTimestamp(a.createdAt));
  }, [allSystemAlerts, client, activeQuarter, systemFilterType, searchTerm, localNotifOverrides]);

  const unreadCount = useMemo(() => {
    return allSystemAlerts.filter(notif => {
      if (client) {
        const matchClient = notif.clientId === client.id || 
                            (client.name && notif.clientId?.toLowerCase() === client.name.toLowerCase()) ||
                            (client.fantasyName && notif.clientId?.toLowerCase() === client.fantasyName.toLowerCase());
        if (!matchClient) return false;
      }
      return !isNotifResolved(notif);
    }).length;
  }, [allSystemAlerts, client, localNotifOverrides]);

  const allSystemCount = useMemo(() => {
    return allSystemAlerts.filter(notif => {
      if (client) {
        const matchClient = notif.clientId === client.id || 
                            (client.name && notif.clientId?.toLowerCase() === client.name.toLowerCase()) ||
                            (client.fantasyName && notif.clientId?.toLowerCase() === client.fantasyName.toLowerCase());
        if (!matchClient) return false;
      }
      return true;
    }).length;
  }, [allSystemAlerts, client]);

  // Single Comment resolution handler
  const handleToggleResolveSingleComment = async (comm: CardCommentItem) => {
    const currentResolved = comm.isResolved || locallyResolvedComments.has(comm.id);
    const nextResolved = !currentResolved;

    setLocallyResolvedComments(prev => {
      const next = new Set(prev);
      if (nextResolved) next.add(comm.id);
      else next.delete(comm.id);
      return next;
    });

    if (onToggleResolveComment) {
      try {
        await onToggleResolveComment(comm.campaignId, comm.contentId, comm.id, nextResolved);
      } catch (err) {
        console.warn("Could not toggle resolve comment on server:", err);
      }
    }
  };

  // Single Notification resolution handler (handles system alerts, card alerts, and property alerts)
  const handleToggleResolveSingleNotif = async (notif: any) => {
    const currentResolved = isNotifResolved(notif);
    const nextResolved = !currentResolved;

    setLocalNotifOverrides(prev => {
      const next = new Map(prev);
      next.set(notif.id, nextResolved);
      return next;
    });

    if (notif.isLandingLeadAlert) {
      if (onResolveLandingAlert && notif.leadId && notif.leadSource) {
        try {
          await onResolveLandingAlert(notif.leadSource, notif.leadId, nextResolved);
        } catch (err) {
          console.warn("Could not toggle landing lead alert resolution:", err);
        }
      }
    } else if (notif.isPropertyAlert) {
      if (onResolvePropertyAlert && notif.propertyId && notif.alertKind && notif.propertyResolutionKey) {
        try {
          await onResolvePropertyAlert(
            notif.propertyId,
            notif.alertKind,
            notif.propertyResolutionKey,
            nextResolved
          );
        } catch (err) {
          console.warn("Could not toggle property alert resolution:", err);
        }
      }
    } else if (notif.isCardSystemAlert) {
      setLocallyResolvedComments(prev => {
        const next = new Set(prev);
        if (nextResolved) next.add(notif.id);
        else next.delete(notif.id);
        return next;
      });

      if (onToggleResolveComment && notif.campaignId && notif.contentId) {
        try {
          await onToggleResolveComment(notif.campaignId, notif.contentId, notif.id, nextResolved);
        } catch (err) {
          console.warn("Could not toggle card system alert resolution:", err);
        }
      }
    } else {
      try {
        onUpdateNotification(notif.id, { read: nextResolved, isResolved: nextResolved } as any);
      } catch (err) {
        console.warn("Could not update notif on server:", err);
      }
    }
  };

  // Bulk Resolve ALL System Alerts (system notifications, card system alerts, and property alerts)
  const handleResolveAllNotifsAction = async () => {
    setIsResolvingAll(true);
    try {
      const allIds = allSystemAlerts.map(n => n.id);
      setLocalNotifOverrides(prev => {
        const next = new Map(prev);
        allIds.forEach(id => next.set(id, true));
        return next;
      });

      // 1. Resolve standard notifications
      if (onResolveAllNotifications) {
        await onResolveAllNotifications();
      } else {
        notifications.forEach(n => {
          try {
            onUpdateNotification(n.id, { read: true, isResolved: true } as any);
          } catch (e) {
            console.warn("Could not update notif on server:", n.id, e);
          }
        });
      }

      // 2. Resolve card system alerts
      if (onToggleResolveComment) {
        for (const item of cardSystemAlerts) {
          if (!item.isResolved) {
            try {
              await onToggleResolveComment(item.campaignId, item.contentId, item.id, true);
            } catch (e) {
              console.warn("Could not resolve card alert:", item.id, e);
            }
          }
        }
      }

      // 3. Resolve property alerts
      if (onResolvePropertyAlert) {
        const pendingPropAlerts = propertySystemAlerts.filter(p => !isNotifResolved(p));
        await Promise.allSettled(
          pendingPropAlerts.map(p =>
            Promise.resolve(
              onResolvePropertyAlert(p.propertyId, p.alertKind, p.propertyResolutionKey, true)
            ).catch(e => console.warn("Could not resolve property alert:", p.id, e))
          )
        );
      }

      // 4. Resolve landing lead alerts
      if (onResolveLandingAlert) {
        const pendingLeadAlerts = landingLeadSystemAlerts.filter(l => !isNotifResolved(l));
        await Promise.allSettled(
          pendingLeadAlerts.map(l =>
            Promise.resolve(
              onResolveLandingAlert(l.leadSource, l.leadId, true)
            ).catch(e => console.warn("Could not resolve landing alert:", l.id, e))
          )
        );
      }

      toast.success("Todas las alertas del sistema han sido marcadas como resueltas");
    } catch (err) {
      console.warn("Error resolving all notifications:", err);
      toast.success("Todas las alertas del sistema han sido marcadas como resueltas");
    } finally {
      setIsResolvingAll(false);
    }
  };

  // Bulk Resolve ALL Comments
  const handleResolveAllCommentsAction = async () => {
    setIsResolvingAll(true);
    try {
      const allIds = allCardComments.map(c => c.id);
      setLocallyResolvedComments(prev => new Set([...prev, ...allIds]));

      if (onResolveAllComments) {
        const campIds = Array.from(new Set(allCardComments.map(c => c.campaignId)));
        await onResolveAllComments(campIds);
      } else if (onToggleResolveComment) {
        for (const comm of allCardComments) {
          if (!comm.isResolved) {
            try {
              await onToggleResolveComment(comm.campaignId, comm.contentId, comm.id, true);
            } catch (e) {
              console.warn("Could not resolve comment:", comm.id, e);
            }
          }
        }
        toast.success("Todos los comentarios han sido marcados como resueltos");
      } else {
        toast.success("Comentarios marcados como resueltos");
      }
    } catch (err) {
      console.warn("Error during bulk comments resolve:", err);
      toast.success("Comentarios marcados como resueltos");
    } finally {
      setIsResolvingAll(false);
    }
  };

  // Master Bulk Resolve: EVERYTHING (comments + system notifications + card system alerts + property alerts)
  const handleResolveEverythingAction = async () => {
    setIsResolvingAll(true);
    try {
      const notifIds = allSystemAlerts.map(n => n.id);
      const commentIds = allCardComments.map(c => c.id);
      setLocalNotifOverrides(prev => {
        const next = new Map(prev);
        notifIds.forEach(id => next.set(id, true));
        return next;
      });
      setLocallyResolvedComments(prev => new Set([...prev, ...commentIds]));

      const promises: Promise<any>[] = [];

      if (onResolveAllNotifications) {
        promises.push(Promise.resolve(onResolveAllNotifications()).catch(e => console.warn(e)));
      } else {
        notifications.forEach(n => {
          try {
            onUpdateNotification(n.id, { read: true, isResolved: true } as any);
          } catch (e) {
            console.warn("Could not update notif:", n.id, e);
          }
        });
      }

      if (onResolveAllComments) {
        const campIds = Array.from(new Set(allCardComments.map(c => c.campaignId)));
        promises.push(Promise.resolve(onResolveAllComments(campIds)).catch(e => console.warn(e)));
      } else if (onToggleResolveComment) {
        for (const comm of allCardComments) {
          if (!comm.isResolved) {
            promises.push(
              Promise.resolve(onToggleResolveComment(comm.campaignId, comm.contentId, comm.id, true))
                .catch(e => console.warn("Could not resolve comment:", comm.id, e))
            );
          }
        }
        for (const item of cardSystemAlerts) {
          if (!item.isResolved) {
            promises.push(
              Promise.resolve(onToggleResolveComment(item.campaignId, item.contentId, item.id, true))
                .catch(e => console.warn("Could not resolve card alert:", item.id, e))
            );
          }
        }
      }

      if (onResolvePropertyAlert) {
        propertySystemAlerts.forEach(p => {
          if (!isNotifResolved(p)) {
            promises.push(
              Promise.resolve(
                onResolvePropertyAlert(p.propertyId, p.alertKind, p.propertyResolutionKey, true)
              ).catch(e => console.warn("Could not resolve property alert:", p.id, e))
            );
          }
        });
      }

      if (onResolveLandingAlert) {
        landingLeadSystemAlerts.forEach(l => {
          if (!isNotifResolved(l)) {
            promises.push(
              Promise.resolve(
                onResolveLandingAlert(l.leadSource, l.leadId, true)
              ).catch(e => console.warn("Could not resolve landing alert:", l.id, e))
            );
          }
        });
      }

      await Promise.allSettled(promises);
      toast.success("¡Todas las notificaciones y comentarios han sido marcados como resueltos!");
    } catch (err) {
      console.warn("Bulk resolve error:", err);
      toast.success("Todas las notificaciones y comentarios han sido marcados como resueltos");
    } finally {
      setIsResolvingAll(false);
    }
  };


  const handleSendReply = async (comm: CardCommentItem) => {
    if (!replyText.trim() || !onAddCommentToContent) return;
    setIsSubmittingReply(true);
    try {
      await onAddCommentToContent(
        comm.campaignId,
        comm.contentId,
        replyText.trim(),
        currentUser?.name || 'Usuario'
      );
      setReplyText('');
      setActiveReplyId(null);
    } finally {
      setIsSubmittingReply(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8 pb-24 sm:pb-32">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6 border-b border-slate-200/60 pb-6 sm:pb-8">
        <div className="min-w-0">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2.5 sm:p-3 bg-blue-50 text-blue-600 rounded-2xl shadow-sm shrink-0">
              <Bell size={22} className="sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-black text-[9px] uppercase tracking-wider">
                  {activeQuarter || 'Q1'}
                </span>
                <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider truncate">
                  {client ? (client.fantasyName || client.name) : 'Todas las empresas'}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-none">
                Centro de Notificaciones <span className="text-blue-600">& Comentarios</span>
              </h2>
            </div>
          </div>
          <p className="text-xs font-black text-slate-400 uppercase tracking-[0.15em] sm:tracking-[0.2em] italic ml-0 sm:ml-1">
            Visualiza alertas del sistema y comentarios en tarjetas para {client ? (client.fantasyName || client.name) : 'el cliente seleccionado'} en {activeQuarter || 'el Q seleccionado'}
          </p>
        </div>

        {/* Header Controls: Search, View Mode Switcher, and Master Bulk Action */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full lg:w-auto">
          {/* Search Bar */}
          <div className="relative w-full sm:w-auto">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por contacto, texto..."
              className="bg-white border border-slate-200 rounded-2xl pl-10 pr-4 py-2 text-xs font-bold text-slate-700 placeholder-slate-400 outline-none focus:border-blue-500 shadow-xs w-full sm:w-60 md:w-64 transition-all focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* View Mode Switcher: Tarjetas (Cards) vs Lista (List) */}
          <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200 shadow-xs">
            <button
              type="button"
              onClick={() => handleSetViewMode('cards')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Vista en Tarjetas"
            >
              <LayoutGrid size={15} />
              <span>Tarjetas</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('list')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Vista de Lista compacta"
            >
              <List size={15} />
              <span>Lista</span>
            </button>
          </div>

          {/* Web Push (mobile / Chrome) & Sound toggles */}
          <div className="flex flex-wrap items-center gap-2">
            {pushState.permission !== 'unsupported' && !pushState.subscribed && (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={isPushBusy}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl border text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-60 ${
                  pushState.permission === 'denied'
                    ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                    : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
                }`}
                title="Recibir notificaciones push en tu celular o Google Chrome incluso con la app cerrada"
              >
                {isPushBusy ? (
                  <Loader2 size={14} className="animate-spin shrink-0" />
                ) : pushState.permission === 'denied' ? (
                  <BellOff size={14} className="shrink-0" />
                ) : (
                  <BellRing size={14} className="shrink-0" />
                )}
                <span>
                  {pushState.permission === 'denied'
                    ? 'Alertas bloqueadas'
                    : 'Activar notificaciones push'}
                </span>
              </button>
            )}
            {pushState.subscribed && (
              <>
                <button
                  type="button"
                  onClick={() => setShowDisablePushConfirm(true)}
                  disabled={isPushBusy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-60"
                  title="Alertas activadas. Haz clic para desactivar o bloquear en este dispositivo"
                >
                  <BellRing size={14} className="shrink-0" />
                  <span>Alertas activadas</span>
                </button>
                <button
                  type="button"
                  onClick={handleSendTestPush}
                  disabled={isPushBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-60"
                  title="Enviar una notificación push de prueba a este dispositivo"
                >
                  <Send size={12} className="shrink-0" />
                  <span>Probar</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleToggleSound}
              className="p-2.5 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
              title={soundMuted ? 'Activar sonido de notificaciones' : 'Silenciar sonido de notificaciones'}
            >
              {soundMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          </div>

          {/* Master Bulk Action Button: Marcar todas como resueltas */}
          <button
            type="button"
            onClick={handleResolveEverythingAction}
            disabled={isResolvingAll}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-black uppercase tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-50 w-full sm:w-auto text-center"
            title="Marcar todas las notificaciones y comentarios como resueltos (incluso las que tengan restricciones)"
          >
            {isResolvingAll ? (
              <Loader2 size={16} className="animate-spin shrink-0" />
            ) : (
              <CheckCheck size={16} className="shrink-0" />
            )}
            <span>Marcar todo como resuelto</span>
          </button>
        </div>
      </div>

      {/* iOS Safari Home Screen installation notice for Web Push */}
      {iosInstallNeeded && !pushState.subscribed && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-2xl bg-blue-50/80 border border-blue-200 text-blue-900 text-xs font-semibold">
          <Smartphone size={18} className="text-blue-600 shrink-0 mt-0.5" />
          <p>
            En iPhone o iPad, para recibir notificaciones push en la barra de notificaciones debes tocar el botón <strong>Compartir</strong> en Safari, elegir <strong>&ldquo;Añadir a pantalla de inicio&rdquo;</strong> y abrir la app desde el ícono instalado.
          </p>
        </div>
      )}

      {/* Main Container: Card Comments stream and System Notifications */}
      <div className="space-y-8">
        
        {/* SECTION 1: Card & Client Comments Stream */}
        <div className="bg-white rounded-3xl sm:rounded-[32px] border-2 border-slate-100 p-4 sm:p-6 md:p-8 shadow-sm space-y-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl">
                <MessageSquare size={18} />
              </div>
              <div>
                <h3 className="text-lg font-black text-[#0F172A] uppercase italic tracking-tighter flex items-center gap-2">
                  Comentarios en Tarjetas ({filteredComments.length})
                </h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Primero los más recientes • Al final los más antiguos
                </p>
              </div>
            </div>

            {/* Status counts pills & Section Bulk Action */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2.5 py-1 rounded-xl font-black text-[9px] uppercase tracking-wider flex items-center gap-1.5 ${
                unresolvedCommentsCount > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'
              }`}>
                <span className={`w-2 h-2 rounded-full ${unresolvedCommentsCount > 0 ? 'bg-amber-500 animate-pulse' : 'bg-slate-400'}`} />
                {unresolvedCommentsCount} Pendientes
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-800 font-black text-[9px] uppercase tracking-wider">
                {resolvedCommentsCount} Resueltos
              </span>

              {/* Action to Mark all comments as resolved */}
              <button
                type="button"
                onClick={handleResolveAllCommentsAction}
                disabled={isResolvingAll}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-600 hover:text-white border border-purple-200 text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-xs disabled:opacity-50"
                title="Marcar todos los comentarios y observaciones de tarjetas como resueltos"
              >
                <CheckCheck size={12} />
                <span>Marcar todos como resueltos</span>
              </button>
            </div>
          </div>

          {/* Status Filter Tabs (Pendientes vs Todos vs Resueltos) */}
          <div className="flex flex-wrap sm:flex-nowrap items-center bg-slate-100 p-1.5 rounded-2xl gap-1">
            <button
              type="button"
              onClick={() => setCommentStatusFilter('unresolved')}
              className={`flex-1 min-w-[100px] py-2 px-2 sm:px-3 rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                commentStatusFilter === 'unresolved'
                  ? 'bg-amber-500 text-white shadow-md'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <AlertCircle size={13} className="shrink-0" />
              <span>Pendientes ({unresolvedCommentsCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setCommentStatusFilter('all')}
              className={`flex-1 min-w-[100px] py-2 px-2 sm:px-3 rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-wider transition-all text-center cursor-pointer ${
                commentStatusFilter === 'all'
                  ? 'bg-[#0F172A] text-white shadow-md'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              Todos ({allCardComments.length})
            </button>
            <button
              type="button"
              onClick={() => setCommentStatusFilter('resolved')}
              className={`flex-1 min-w-[100px] py-2 px-2 sm:px-3 rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                commentStatusFilter === 'resolved'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <CheckCircle size={13} className="shrink-0" />
              <span>Resueltos ({resolvedCommentsCount})</span>
            </button>
          </div>

          {/* Author Quick Filter */}
          {authorOptions.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mr-1 shrink-0">
                Contacto / Autor:
              </span>
              <button
                type="button"
                onClick={() => setSelectedAuthor('all')}
                className={`px-3 py-1 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all shrink-0 cursor-pointer ${
                  selectedAuthor === 'all'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Todos
              </button>
              {authorOptions.map(({ name, count }) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSelectedAuthor(name)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all shrink-0 cursor-pointer ${
                    selectedAuthor === name
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <UserIcon size={11} />
                  <span>{name}</span>
                  <span className="opacity-70">({count})</span>
                </button>
              ))}
            </div>
          )}

          {/* ======================================================== */}
          {/* COMMENTS: RENDER IN LIST VIEW OR CARDS VIEW              */}
          {/* ======================================================== */}
          {viewMode === 'list' ? (
            /* --- VISTA DE LISTA (LIST VIEW) --- */
            <div className="space-y-2">
              {/* Desktop Table Header */}
              <div className="hidden lg:grid grid-cols-12 gap-3 px-4 py-2.5 bg-slate-100/80 rounded-xl text-[9px] font-black text-slate-500 uppercase tracking-widest border border-slate-200/60">
                <div className="col-span-2">Estado & Fecha</div>
                <div className="col-span-3">Pieza & Cliente</div>
                <div className="col-span-2">Autor / Contacto</div>
                <div className="col-span-3">Observación / Comentario</div>
                <div className="col-span-2 text-right">Acciones</div>
              </div>

              {/* Rows */}
              <div className="space-y-2 overflow-y-auto max-h-[720px] custom-scrollbar pr-1">
                {filteredComments.map(comm => {
                  const isResolved = comm.isResolved || locallyResolvedComments.has(comm.id);
                  const avatarBg = getAuthorAvatarColor(comm.author);

                  return (
                    <div
                      key={comm.id}
                      className={`rounded-2xl border-2 transition-all p-3.5 ${
                        !isResolved
                          ? 'bg-amber-50/40 border-amber-200/80 hover:border-amber-400 shadow-xs'
                          : 'bg-slate-50/60 border-slate-200/70 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                        {/* Col 1: Estado & Fecha */}
                        <div className="lg:col-span-2 flex lg:flex-col items-center lg:items-start justify-between lg:justify-center gap-1.5">
                          {!isResolved ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500 text-white font-black text-[9px] uppercase tracking-wider shadow-xs">
                              <AlertCircle size={10} />
                              <span>Pendiente</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-black text-[9px] uppercase tracking-wider">
                              <CheckCircle size={10} />
                              <span>Resuelto</span>
                            </span>
                          )}
                          <span className="text-[10px] font-bold text-slate-400">
                            {formatDisplayDate(comm.timestamp)}
                          </span>
                        </div>

                        {/* Col 2: Pieza & Cliente */}
                        <div className="lg:col-span-3 min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-black text-[8px] uppercase tracking-wider">
                              {comm.clientName}
                            </span>
                            {comm.format && (
                              <span className="px-1.5 py-0.5 rounded-md bg-slate-200 text-slate-700 font-black text-[8px] uppercase">
                                {comm.format}
                              </span>
                            )}
                            {comm.status && (
                              <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[8px] uppercase border border-indigo-100">
                                {comm.status}
                              </span>
                            )}
                          </div>
                          <div
                            onClick={() => onNavigateToContent(comm.contentId)}
                            className="cursor-pointer group/title"
                          >
                            <h4 className="text-xs font-black text-[#0F172A] uppercase italic tracking-tight group-hover/title:text-blue-600 transition-colors truncate flex items-center gap-1">
                              <span>{comm.contentTitle}</span>
                              <ExternalLink size={11} className="opacity-0 group-hover/title:opacity-100 transition-opacity text-blue-600 shrink-0" />
                            </h4>
                          </div>
                        </div>

                        {/* Col 3: Autor / Contacto */}
                        <div className="lg:col-span-2 flex items-center gap-2 min-w-0">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-[10px] text-white shrink-0 ${avatarBg}`}>
                            {comm.author[0]?.toUpperCase() || 'U'}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-black uppercase tracking-tight text-slate-800 truncate">
                              {comm.author}
                            </p>
                            <span className="text-[8px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                              {comm.role}
                            </span>
                          </div>
                        </div>

                        {/* Col 4: Observación / Comentario */}
                        <div className="lg:col-span-3 min-w-0">
                          {comm.source === 'note' && (
                            <span className="inline-block text-[8px] font-black uppercase text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded mb-1">
                              Observación
                            </span>
                          )}
                          <p className={`text-xs italic leading-snug line-clamp-2 ${
                            isResolved ? 'text-slate-400 line-through' : 'text-slate-800 font-medium'
                          }`} title={comm.text}>
                            "{comm.text}"
                          </p>
                        </div>

                        {/* Col 5: Acciones */}
                        <div className="lg:col-span-2 flex items-center justify-end gap-1.5 flex-wrap pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200/50">
                          {onToggleResolveComment && (
                            <button
                              type="button"
                              onClick={() => handleToggleResolveSingleComment(comm)}
                              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                !isResolved
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 hover:bg-amber-100 hover:text-amber-800'
                              }`}
                              title={!isResolved ? "Marcar como resuelto" : "Reabrir como pendiente"}
                            >
                              {!isResolved ? (
                                <>
                                  <CheckCircle size={12} />
                                  <span className="hidden sm:inline">Resolver</span>
                                </>
                              ) : (
                                <>
                                  <RotateCcw size={12} />
                                  <span className="hidden sm:inline">Reabrir</span>
                                </>
                              )}
                            </button>
                          )}

                          {onAddCommentToContent && (
                            <button
                              type="button"
                              onClick={() => {
                                if (activeReplyId === comm.id) {
                                  setActiveReplyId(null);
                                } else {
                                  setActiveReplyId(comm.id);
                                  setReplyText('');
                                }
                              }}
                              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                activeReplyId === comm.id
                                  ? 'bg-purple-600 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-purple-50 hover:text-purple-700'
                              }`}
                              title="Responder"
                            >
                              <CornerDownRight size={12} />
                              <span className="hidden sm:inline">{activeReplyId === comm.id ? 'Cerrar' : 'Responder'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onNavigateToContent(comm.contentId)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[9px] font-black uppercase tracking-wider transition-all shadow-xs cursor-pointer active:scale-95"
                            title="Ir a tarjeta"
                          >
                            <ArrowRight size={12} />
                          </button>
                        </div>
                      </div>

                      {/* Inline Reply Drawer in List View */}
                      {activeReplyId === comm.id && (
                        <div className="mt-3 pt-3 border-t border-purple-100">
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-white p-2 rounded-xl border border-purple-200 shadow-xs">
                            <input
                              type="text"
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  handleSendReply(comm);
                                }
                              }}
                              placeholder={`Responder a ${comm.author}...`}
                              className="flex-1 min-w-0 bg-slate-50 border-0 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 placeholder-slate-400 outline-none focus:ring-1 focus:ring-purple-400"
                            />
                            <button
                              type="button"
                              onClick={() => handleSendReply(comm)}
                              disabled={!replyText.trim() || isSubmittingReply}
                              className="px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1 shrink-0 w-full sm:w-auto"
                            >
                              <Send size={12} />
                              <span>{isSubmittingReply ? 'Enviando...' : 'Enviar'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {filteredComments.length === 0 && (
                  <div className="py-16 text-center bg-slate-50 border border-slate-100 rounded-3xl space-y-2">
                    <MessageSquare size={36} className="mx-auto text-slate-300 opacity-60" />
                    <h4 className="text-slate-700 text-xs font-black uppercase tracking-wider">
                      {commentStatusFilter === 'unresolved' ? '¡No hay comentarios pendientes!' : 'No hay comentarios para mostrar'}
                    </h4>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* --- VISTA DE TARJETAS (CARDS VIEW) --- */
            <div className="space-y-4 overflow-y-auto max-h-[700px] custom-scrollbar pr-1">
              {filteredComments.map(comm => {
                const isResolved = comm.isResolved || locallyResolvedComments.has(comm.id);
                const avatarBg = getAuthorAvatarColor(comm.author);

                return (
                  <div
                    key={comm.id}
                    className={`p-3.5 sm:p-5 rounded-2xl border-2 transition-all space-y-3 group ${
                      !isResolved
                        ? 'bg-amber-50/30 border-amber-200/80 hover:border-amber-400 shadow-sm'
                        : 'bg-slate-50/50 border-slate-200/70 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-black text-[9px] uppercase tracking-wider">
                          {comm.clientName}
                        </span>
                        {comm.format && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 font-black text-[8px] uppercase tracking-wider">
                            {comm.format}
                          </span>
                        )}
                        {comm.status && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[8px] uppercase tracking-wider border border-indigo-100">
                            Estado: {comm.status}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {!isResolved ? (
                          <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500 text-white font-black text-[9px] uppercase tracking-wider shadow-xs">
                            <AlertCircle size={11} />
                            <span>Pendiente</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-black text-[9px] uppercase tracking-wider">
                            <CheckCircle size={11} />
                            <span>Resuelto</span>
                          </span>
                        )}
                        <span className="text-[9px] font-bold text-slate-400">
                          {formatDisplayDate(comm.timestamp)}
                        </span>
                      </div>
                    </div>

                    <div 
                      onClick={() => onNavigateToContent(comm.contentId)}
                      className="cursor-pointer group/title"
                    >
                      <h4 className="text-sm font-black text-[#0F172A] uppercase italic tracking-tight group-hover/title:text-blue-600 transition-colors flex items-center gap-2">
                        <span>{comm.contentTitle}</span>
                        <ExternalLink size={13} className="opacity-40 group-hover/title:opacity-100 transition-opacity text-blue-600" />
                      </h4>
                    </div>

                    <div className={`p-4 rounded-2xl border transition-all ${
                      !isResolved
                        ? 'bg-white border-amber-100 shadow-xs'
                        : 'bg-white/80 border-slate-100'
                    }`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-slate-100">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-[10px] text-white shrink-0 ${avatarBg}`}>
                            {comm.author[0]?.toUpperCase() || 'U'}
                          </div>
                          <span className="text-xs font-black uppercase tracking-tight text-slate-800 truncate">
                            {comm.author}
                          </span>
                          <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-500">
                            {comm.role}
                          </span>
                        </div>
                        
                        {comm.source === 'note' && (
                          <span className="text-[8px] font-black uppercase text-amber-600 bg-amber-50 px-2 py-0.5 rounded">
                            Observación en Tarjeta
                          </span>
                        )}
                      </div>

                      <p className={`text-xs leading-relaxed italic ${
                        isResolved ? 'text-slate-500 line-through' : 'text-slate-800 font-medium'
                      }`}>
                        "{comm.text}"
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/50">
                      <div className="flex flex-wrap items-center gap-2">
                        {onToggleResolveComment && (
                          <button
                            type="button"
                            onClick={() => handleToggleResolveSingleComment(comm)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                              !isResolved
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 hover:bg-amber-100 hover:text-amber-800'
                            }`}
                            title={!isResolved ? "Marcar comentario como resuelto" : "Reabrir como pendiente"}
                          >
                            {!isResolved ? (
                              <>
                                <CheckCircle size={13} />
                                <span>Marcar como Resuelto</span>
                              </>
                            ) : (
                              <>
                                <RotateCcw size={13} />
                                <span>Reabrir</span>
                              </>
                            )}
                          </button>
                        )}

                        {onAddCommentToContent && (
                          <button
                            type="button"
                            onClick={() => {
                              if (activeReplyId === comm.id) {
                                setActiveReplyId(null);
                              } else {
                                setActiveReplyId(comm.id);
                                setReplyText('');
                              }
                            }}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                              activeReplyId === comm.id
                                ? 'bg-purple-600 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-purple-50 hover:text-purple-700'
                            }`}
                          >
                            <CornerDownRight size={13} />
                            <span>{activeReplyId === comm.id ? 'Cancelar' : 'Responder'}</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onNavigateToContent(comm.contentId)}
                        className="flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-wider transition-all shadow-xs cursor-pointer active:scale-95 w-full sm:w-auto sm:ml-auto"
                      >
                        <span>Ir a Tarjeta</span>
                        <ArrowRight size={12} />
                      </button>
                    </div>

                    {activeReplyId === comm.id && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="pt-2"
                      >
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-white p-2 rounded-xl border border-purple-200 shadow-xs">
                          <input
                            type="text"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSendReply(comm);
                              }
                            }}
                            placeholder={`Responder a ${comm.author}...`}
                            className="flex-1 min-w-0 bg-slate-50 border-0 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 placeholder-slate-400 outline-none focus:ring-1 focus:ring-purple-400"
                          />
                          <button
                            type="button"
                            onClick={() => handleSendReply(comm)}
                            disabled={!replyText.trim() || isSubmittingReply}
                            className="px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1 shrink-0 w-full sm:w-auto"
                          >
                            <Send size={12} />
                            <span>{isSubmittingReply ? 'Enviando...' : 'Enviar'}</span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </div>
                );
              })}

              {filteredComments.length === 0 && (
                <div className="py-20 text-center bg-slate-50 border border-slate-100 rounded-3xl space-y-3">
                  <MessageSquare size={44} className="mx-auto text-slate-300 opacity-60" />
                  <h4 className="text-slate-700 text-sm font-black uppercase tracking-wider">
                    {commentStatusFilter === 'unresolved'
                      ? '¡No hay comentarios pendientes!'
                      : 'No hay comentarios para mostrar'}
                  </h4>
                  <p className="text-slate-400 text-xs font-medium max-w-sm mx-auto">
                    {commentStatusFilter === 'unresolved'
                      ? 'Todas las observaciones en tarjetas han sido resueltas o no se han registrado comentarios aún para este Q y cliente.'
                      : 'Ajusta los filtros de búsqueda para ver más resultados.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION 2: System Notifications */}
        <div className="bg-white rounded-3xl sm:rounded-[32px] border-2 border-slate-100 p-4 sm:p-6 md:p-8 shadow-sm space-y-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl shrink-0">
                <Bell size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-black text-[#0F172A] uppercase italic tracking-tighter">
                  Alertas del Sistema ({filteredNotifications.length})
                </h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Notificaciones ordenadas de más recientes a más antiguas
                </p>
              </div>
            </div>

            {/* Always visible action: Marcar todas como resueltas */}
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleResolveAllNotifsAction}
                disabled={isResolvingAll}
                className="flex items-center justify-center gap-1.5 text-[9px] font-black text-blue-600 hover:text-white hover:bg-blue-600 uppercase tracking-widest bg-blue-50 px-3.5 py-2 rounded-xl transition-all cursor-pointer border border-blue-200 shadow-xs disabled:opacity-50 w-full sm:w-auto"
                title="Marcar todas las alertas del sistema como resueltas (incluso tareas y restringidas)"
              >
                <CheckCheck size={13} className="shrink-0" />
                <span>Marcar todas como resueltas</span>
              </button>
            </div>
          </div>

          {/* Status Tabs for System Alerts: Default to 'unread' (Pendientes), NO 'comentarios' tab! */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 bg-slate-50 p-1.5 rounded-2xl">
            <button
              type="button"
              onClick={() => setSystemFilterType('unread')}
              className={`flex-1 min-w-[110px] py-2 px-2 sm:px-3 rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-wider transition-all text-center cursor-pointer flex items-center justify-center gap-1.5 ${
                systemFilterType === 'unread' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <AlertCircle size={13} className="shrink-0" />
              <span>Pendientes ({unreadCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setSystemFilterType('all')}
              className={`flex-1 min-w-[110px] py-2 px-2 sm:px-3 rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-wider transition-all text-center cursor-pointer ${
                systemFilterType === 'all' ? 'bg-[#0F172A] text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Todas ({allSystemCount})
            </button>
          </div>

          {/* ======================================================== */}
          {/* SYSTEM NOTIFICATIONS: LIST VIEW OR CARDS VIEW           */}
          {/* ======================================================== */}
          {viewMode === 'list' ? (
            /* --- SYSTEM NOTIFICATIONS: LIST VIEW --- */
            <div className="space-y-2">
              <div className="hidden lg:grid grid-cols-12 gap-3 px-4 py-2.5 bg-slate-100/80 rounded-xl text-[9px] font-black text-slate-500 uppercase tracking-widest border border-slate-200/60">
                <div className="col-span-2">Tipo & Estado</div>
                <div className="col-span-2">Fecha</div>
                <div className="col-span-6">Notificación</div>
                <div className="col-span-2 text-right">Acciones</div>
              </div>

              <div className="space-y-2 overflow-y-auto max-h-[720px] custom-scrollbar pr-1">
                {filteredNotifications.map(notif => {
                  const isResolved = isNotifResolved(notif);

                  return (
                    <div
                      key={notif.id}
                      onClick={() => {
                        if (notif.isLandingLeadAlert) {
                          if (!isResolved) handleToggleResolveSingleNotif(notif);
                          onSelectLandingLead?.(notif.leadSource, notif.clientId);
                          return;
                        }
                        if (notif.isPropertyAlert && notif.rawProperty && onSelectProperty) {
                          onSelectProperty(notif.rawProperty);
                          return;
                        }
                        if (notif.propertyId && onSelectProperty) {
                          const foundProp = properties.find((p) => p.id === notif.propertyId);
                          if (foundProp) {
                            if (!isResolved) handleToggleResolveSingleNotif(notif);
                            onSelectProperty(foundProp);
                            return;
                          }
                        }
                        if (notif.isTask && onSelectTask) {
                          onSelectTask(notif.raw);
                        } else if (notif.target && !notif.isProperty) {
                          onNavigateToContent(notif.target);
                        }
                        if (!isResolved) {
                          handleToggleResolveSingleNotif(notif);
                        }
                      }}
                      className={`grid grid-cols-1 lg:grid-cols-12 gap-3 items-center p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                        isResolved 
                          ? 'bg-slate-50/60 border-slate-100 opacity-75 hover:opacity-100' 
                          : notif.isLandingLeadAlert
                          ? 'bg-teal-50/30 border-teal-200 shadow-xs hover:border-teal-400'
                          : notif.isPropertyAlert && notif.alertKind === 'exclusivity_15d'
                          ? 'bg-amber-50/30 border-amber-200 shadow-xs hover:border-amber-400'
                          : notif.isPropertyAlert && notif.alertKind === 'market_15d'
                          ? 'bg-indigo-50/30 border-indigo-200 shadow-xs hover:border-indigo-400'
                          : 'bg-white border-blue-100 shadow-xs hover:border-blue-300'
                      }`}
                    >
                      {/* Col 1: Tipo & Estado */}
                      <div className="lg:col-span-2 flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          notif.isLandingLeadAlert
                            ? 'bg-teal-100 text-teal-700'
                            : notif.isPropertyAlert && notif.alertKind === 'exclusivity_15d'
                            ? ((notif.daysRemaining ?? 15) <= 5 ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700')
                            : notif.isPropertyAlert && notif.alertKind === 'market_15d'
                            ? 'bg-indigo-100 text-indigo-600'
                            : notif.body?.includes('movida') || notif.body?.includes('📍') ? 'bg-amber-50 text-amber-600' :
                            notif.body?.includes('creada') || notif.body?.includes('📅') ? 'bg-blue-50 text-blue-600' :
                            notif.type === 'change' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
                        }`}>
                          {notif.isLandingLeadAlert ? (
                            <UserPlus size={14} />
                          ) : notif.isPropertyAlert && notif.alertKind === 'exclusivity_15d' ? (
                            <Clock size={14} />
                          ) : notif.isPropertyAlert && notif.alertKind === 'market_15d' ? (
                            <Home size={14} />
                          ) : notif.body?.includes('movida') || notif.body?.includes('📍') ? (
                            <ArrowRight size={14} />
                          ) : notif.body?.includes('creada') || notif.body?.includes('📅') ? (
                            <Calendar size={14} />
                          ) : notif.type === 'change' ? (
                            <AlertCircle size={14} />
                          ) : (
                            <CheckCircle2 size={14} />
                          )}
                        </div>
                        {isResolved ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[8px] uppercase tracking-wider">
                            Resuelta
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-black text-[8px] uppercase tracking-wider">
                            Pendiente
                          </span>
                        )}
                      </div>

                      {/* Col 2: Fecha */}
                      <div className="lg:col-span-2 text-[10px] font-bold text-slate-400">
                        {formatDisplayDate(notif.createdAt)}
                      </div>

                      {/* Col 3: Notificación */}
                      <div className="lg:col-span-6 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest truncate">
                            {notif.title}
                          </span>
                          {notif.isLandingLeadAlert && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-black text-[8px] uppercase shrink-0">
                              Nuevo Lead Landing
                            </span>
                          )}
                          {notif.isPropertyAlert && notif.alertKind === 'exclusivity_15d' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-black text-[8px] uppercase shrink-0">
                              Exclusividad ≤15d
                            </span>
                          )}
                          {notif.isPropertyAlert && notif.alertKind === 'market_15d' && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-black text-[8px] uppercase shrink-0">
                              +15d en Mercado
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-slate-800 leading-snug truncate">
                          {notif.body}
                        </p>
                      </div>

                      {/* Col 4: Acciones */}
                      <div className="lg:col-span-2 flex items-center justify-end gap-1.5 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleResolveSingleNotif(notif);
                          }}
                          className={`flex items-center gap-1 px-3 py-1.5 rounded-xl transition-all shrink-0 text-[9px] font-black uppercase tracking-wider cursor-pointer ${
                            isResolved 
                              ? 'bg-emerald-100 text-emerald-700 hover:bg-amber-100 hover:text-amber-800' 
                              : 'bg-blue-600 text-white hover:bg-blue-700 shadow-xs'
                          }`}
                          title={isResolved ? "Reabrir como pendiente" : "Marcar como resuelta"}
                        >
                          <CheckCircle size={13} />
                          <span>{isResolved ? 'Resuelta' : 'Resolver'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}

                {filteredNotifications.length === 0 && (
                  <div className="py-16 text-center bg-slate-50 border border-slate-100 rounded-2xl">
                    <CheckCircle2 size={36} className="mx-auto text-emerald-500 mb-2 opacity-50" />
                    <p className="text-slate-400 text-xs font-black uppercase tracking-widest italic">
                      No hay notificaciones para mostrar
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* --- SYSTEM NOTIFICATIONS: CARDS VIEW --- */
            <div className="space-y-3 overflow-y-auto max-h-[700px] custom-scrollbar pr-1">
              {filteredNotifications.map(notif => {
                const isResolved = isNotifResolved(notif);

                return (
                  <div
                    key={notif.id}
                    onClick={() => {
                      if (notif.isLandingLeadAlert) {
                        if (!isResolved) handleToggleResolveSingleNotif(notif);
                        onSelectLandingLead?.(notif.leadSource, notif.clientId);
                        return;
                      }
                      if (notif.isPropertyAlert && notif.rawProperty && onSelectProperty) {
                        onSelectProperty(notif.rawProperty);
                        return;
                      }
                      if (notif.propertyId && onSelectProperty) {
                        const foundProp = properties.find((p) => p.id === notif.propertyId);
                        if (foundProp) {
                          if (!isResolved) handleToggleResolveSingleNotif(notif);
                          onSelectProperty(foundProp);
                          return;
                        }
                      }
                      if (notif.isTask && onSelectTask) {
                        onSelectTask(notif.raw);
                      } else if (notif.target && !notif.isProperty) {
                        onNavigateToContent(notif.target);
                      }
                      if (!isResolved) {
                        handleToggleResolveSingleNotif(notif);
                      }
                    }}
                    className={`p-3.5 sm:p-4 md:p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4 group ${
                      isResolved
                        ? 'bg-slate-50/60 border-slate-100 opacity-80'
                        : notif.isLandingLeadAlert
                        ? 'bg-teal-50/30 border-teal-200 shadow-sm hover:border-teal-400'
                        : notif.isPropertyAlert && notif.alertKind === 'exclusivity_15d'
                        ? 'bg-amber-50/30 border-amber-200 shadow-sm hover:border-amber-400'
                        : notif.isPropertyAlert && notif.alertKind === 'market_15d'
                        ? 'bg-indigo-50/30 border-indigo-200 shadow-sm hover:border-indigo-400'
                        : 'bg-white border-blue-100 shadow-sm hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-start gap-3 sm:gap-4 flex-1 min-w-0 w-full">
                      <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        notif.isLandingLeadAlert
                          ? 'bg-teal-100 text-teal-700'
                          : notif.isPropertyAlert && notif.alertKind === 'exclusivity_15d'
                          ? ((notif.daysRemaining ?? 15) <= 5 ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700')
                          : notif.isPropertyAlert && notif.alertKind === 'market_15d'
                          ? 'bg-indigo-100 text-indigo-600'
                          : notif.body?.includes('movida') || notif.body?.includes('📍') ? 'bg-amber-50 text-amber-600' :
                          notif.body?.includes('creada') || notif.body?.includes('📅') ? 'bg-blue-50 text-blue-600' :
                          notif.type === 'change' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
                      }`}>
                        {notif.isLandingLeadAlert ? (
                          <UserPlus size={18} />
                        ) : notif.isPropertyAlert && notif.alertKind === 'exclusivity_15d' ? (
                          <Clock size={18} />
                        ) : notif.isPropertyAlert && notif.alertKind === 'market_15d' ? (
                          <Home size={18} />
                        ) : notif.body?.includes('movida') || notif.body?.includes('📍') ? (
                          <ArrowRight size={18} />
                        ) : notif.body?.includes('creada') || notif.body?.includes('📅') ? (
                          <Calendar size={18} />
                        ) : notif.type === 'change' ? (
                          <AlertCircle size={18} />
                        ) : (
                          <CheckCircle2 size={18} />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest truncate">
                              {notif.title}
                            </span>
                            {notif.isLandingLeadAlert && (
                              <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 font-black text-[8px] uppercase tracking-wider shrink-0">
                                Nuevo Lead Landing
                              </span>
                            )}
                            {notif.isPropertyAlert && notif.alertKind === 'exclusivity_15d' && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-black text-[8px] uppercase tracking-wider shrink-0">
                                Exclusividad ≤15d
                              </span>
                            )}
                            {notif.isPropertyAlert && notif.alertKind === 'market_15d' && (
                              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-black text-[8px] uppercase tracking-wider shrink-0">
                                +15d en Mercado
                              </span>
                            )}
                          </div>
                          <span className="text-[9px] font-bold text-slate-400 shrink-0">
                            {formatDisplayDate(notif.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-800 leading-snug group-hover:text-blue-600 transition-colors break-words">
                          {notif.body}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleResolveSingleNotif(notif);
                      }}
                      className={`flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl transition-all shrink-0 text-[9px] font-black uppercase tracking-wider cursor-pointer w-full sm:w-auto ${
                        isResolved 
                          ? 'bg-emerald-100 text-emerald-700 hover:bg-amber-100 hover:text-amber-800' 
                          : 'bg-blue-600 text-white hover:bg-blue-700 shadow-xs'
                      }`}
                      title={isResolved ? "Marcar como pendiente" : "Marcar como resuelto"}
                    >
                      <CheckCircle size={14} />
                      <span>{isResolved ? 'Resuelto' : 'Marcar Resuelto'}</span>
                    </button>
                  </div>
                );
              })}

              {filteredNotifications.length === 0 && (
                <div className="py-20 text-center bg-slate-50 border border-slate-100 rounded-3xl">
                  <CheckCircle2 size={40} className="mx-auto text-emerald-500 mb-3 opacity-50" />
                  <p className="text-slate-400 text-xs font-black uppercase tracking-widest italic">
                    No hay notificaciones para mostrar en este Q y cliente
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

      </div>

      {/* In-app confirmation modal to disable / block active push alerts */}
      <AnimatePresence>
        {showDisablePushConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !isPushBusy && setShowDisablePushConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 shrink-0">
                    <BellOff size={22} />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-slate-900 uppercase tracking-tight">
                      ¿Bloquear notificaciones push?
                    </h4>
                    <p className="text-xs font-semibold text-slate-500 mt-0.5">
                      Confirmación requerida
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !isPushBusy && setShowDisablePushConfirm(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  aria-label="Cerrar"
                >
                  <X size={18} />
                </button>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed font-medium">
                Si confirmas, dejarás de recibir alertas en la barra de notificaciones de tu celular o en Google Chrome desde este dispositivo. Podrás volver a activarlas en cualquier momento.
              </p>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isPushBusy}
                  onClick={() => setShowDisablePushConfirm(false)}
                  className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50"
                >
                  Mantener activadas
                </button>
                <button
                  type="button"
                  disabled={isPushBusy}
                  onClick={handleConfirmDisablePush}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isPushBusy ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <BellOff size={14} />
                  )}
                  <span>Confirmar bloqueo</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
