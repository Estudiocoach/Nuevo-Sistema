import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../services/firebase';
import { getDocsSmart, FS_TTL_OPERATIONAL } from '../services/firestoreCache';
import { Clock, RefreshCcw, Edit3, AlertCircle, CheckCircle2, Users, Shield, ChevronDown, ChevronRight, ArrowRight, Layers } from 'lucide-react';
import { Client, Quarter, User, Campaign, CalendarContent } from '../types';
import { matchesCampaignClient, matchesCampaignQuarter } from '../lib/campaignUtils';
import { toast } from 'sonner';

interface ActivityLog {
  id: string;
  action: string;
  entityType: string;
  targetId: string;
  targetName?: string;
  details: any;
  userId: string;
  userName: string;
  timestamp: string;
  clientId?: string;
}

interface AuditoriaActividadModuleProps {
  clients: Client[];
  users: User[];
  allCampaigns?: Campaign[];
  campaigns?: Campaign[];
  activeQuarter?: Quarter | string;
  activeClientId?: string | null;
  client?: Client;
}

const getQuarterMonthIndices = (quarter?: string) => {
  switch ((quarter || 'Q1').toUpperCase()) {
    case 'Q1': return [0, 1, 2];
    case 'Q2': return [3, 4, 5];
    case 'Q3': return [6, 7, 8];
    case 'Q4': return [9, 10, 11];
    default: return [0, 1, 2];
  }
};

const ALLOWED_AUDIT_ROLES = new Set([
  'editor',
  'designer',
  'diseñador',
  'disenador',
  'cm',
  'community',
  'community manager',
  'community_manager',
  'director',
  'director creativo',
]);

const isAllowedAuditRole = (role?: string): boolean => {
  const normalized = (role || '').trim().toLowerCase();
  return ALLOWED_AUDIT_ROLES.has(normalized);
};

const getSuperviseRoleLabel = (role?: string): string => {
  const normalized = (role || '').trim().toLowerCase();
  if (normalized === 'editor') return 'Editor';
  if (normalized === 'designer' || normalized === 'diseñador' || normalized === 'disenador') return 'Diseñador';
  if (normalized === 'cm' || normalized === 'community' || normalized === 'community manager' || normalized === 'community_manager') return 'Community Manager';
  if (normalized === 'director' || normalized === 'director creativo') return 'Director Creativo';
  return role || '';
};

export const AuditoriaActividadModule: React.FC<AuditoriaActividadModuleProps> = ({
  clients = [],
  users = [],
  allCampaigns = [],
  campaigns = [],
  activeQuarter = 'Q1',
  activeClientId = 'all',
  client
}) => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [expandedPieceId, setExpandedPieceId] = useState<string | null>(null);
  const [memberScopeMode, setMemberScopeMode] = useState<Record<string, 'assigned' | 'intervened'>>({});

  const pool = (allCampaigns && allCampaigns.length > 0) ? allCampaigns : campaigns;

  useEffect(() => {
    setHasLoaded(false);
    setLogs([]);
  }, [activeQuarter, activeClientId]);

  const selectedClient = useMemo(() => {
    if (activeClientId === 'all') return undefined;
    if (activeClientId) {
      const matched = clients.find(
        cl =>
          cl.id === activeClientId ||
          (cl.name && cl.name.toLowerCase() === activeClientId.toLowerCase()) ||
          (cl.fantasyName && cl.fantasyName.toLowerCase() === activeClientId.toLowerCase())
      );
      if (matched) return matched;
    }
    return client;
  }, [activeClientId, clients, client]);

  const selectedClientName = activeClientId === 'all'
    ? 'Todas las cuentas'
    : (selectedClient?.fantasyName || selectedClient?.name || 'Empresa seleccionada');

  const loadLogs = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const q = query(
        collection(db, 'activity_logs'),
        orderBy('timestamp', 'desc'),
        limit(1000)
      );
      const rawDocs = await getDocsSmart<ActivityLog>(q, `activity_logs_${activeQuarter}_${activeClientId || 'all'}`, {
        ttlMs: FS_TTL_OPERATIONAL,
        forceRefresh,
      });

      // Filter by Q and client in memory
      const filtered = rawDocs.filter(log => {
        // Quarter filter
        if (activeQuarter) {
          const logDate = new Date(log.timestamp);
          if (!isNaN(logDate.getTime())) {
            const m = logDate.getMonth();
            const allowedMonths = getQuarterMonthIndices(activeQuarter);
            if (!allowedMonths.includes(m)) return false;
          }
        }

        // Client filter
        if (activeClientId && activeClientId !== 'all') {
          if (log.clientId && log.clientId !== activeClientId) {
            const clientObj = clients.find(c => c.id === activeClientId);
            if (clientObj) {
              const matchesName = 
                (log.clientId && log.clientId.toLowerCase() === clientObj.name?.toLowerCase()) ||
                (log.clientId && log.clientId.toLowerCase() === clientObj.fantasyName?.toLowerCase());
              if (!matchesName) return false;
            } else {
              return false;
            }
          }
        }

        return true;
      });

      setLogs([...filtered].reverse());
      setHasLoaded(true);
      toast.success(`Se cargaron ${filtered.length} movimientos de auditoría para ${selectedClientName} (${activeQuarter})`);
    } catch (error) {
      console.error("Error fetching activity logs:", error);
      toast.error('Error al cargar los movimientos de auditoría');
    } finally {
      setLoading(false);
    }
  };

  const metrics = useMemo(() => {
    const contentLogs = new Map<string, ActivityLog[]>();
    
    logs.forEach(log => {
      if (log.entityType === 'content') {
        const cLogs = contentLogs.get(log.targetId) || [];
        cLogs.push(log);
        contentLogs.set(log.targetId, cLogs);
      }
    });

    let totalPendienteMs = 0;
    let totalEdicionMs = 0;
    let totalModificandoMs = 0;
    let totalRevisarMs = 0;
    let totalCreateToPublishMs = 0;

    let contentWithPendiente = 0;
    let contentWithEdicion = 0;
    let contentWithModificando = 0;
    let contentWithRevisar = 0;
    let contentPublished = 0;

    let countEdicion = 0;
    let countModificando = 0;
    let countRevisar = 0;

    const now = new Date().getTime();

    contentLogs.forEach(cLogs => {
      let createdTime: number | null = null;
      let lastTime: number | null = null;
      let currentState: string = 'Pendiente';
      let publishedTime: number | null = null;

      const timeInState: Record<string, number> = {
        'Pendiente': 0,
        'En Edición': 0,
        'Modificando': 0,
        'Revisar': 0
      };

      cLogs.forEach(log => {
        const logTime = new Date(log.timestamp).getTime();
        if (isNaN(logTime)) return;
        const details = log.details || {};

        if (log.action === 'CREATE') {
          createdTime = logTime;
          lastTime = logTime;
          currentState = 'Pendiente';
        } else if (log.action === 'STATUS_CHANGE') {
          if (!lastTime) {
            lastTime = logTime;
            currentState = details.oldValue || 'Pendiente';
          }

          const duration = Math.max(0, logTime - lastTime);
          if (timeInState[currentState] !== undefined) {
             timeInState[currentState] += duration;
          }

          currentState = details.newValue || currentState;
          lastTime = logTime;

          if (currentState === 'En Edición') countEdicion++;
          if (currentState === 'Modificando') countModificando++;
          if (currentState === 'Revisar') countRevisar++;

          if (currentState === 'Publicado' && createdTime && !publishedTime) {
            publishedTime = logTime;
          }
        }
      });

      if (lastTime && currentState !== 'Publicado' && currentState !== 'Aprobado') {
        const duration = now - lastTime;
        if (timeInState[currentState] !== undefined) {
          timeInState[currentState] += duration;
        }
      }

      if (timeInState['Pendiente'] > 0) { totalPendienteMs += timeInState['Pendiente']; contentWithPendiente++; }
      if (timeInState['En Edición'] > 0) { totalEdicionMs += timeInState['En Edición']; contentWithEdicion++; }
      if (timeInState['Modificando'] > 0) { totalModificandoMs += timeInState['Modificando']; contentWithModificando++; }
      if (timeInState['Revisar'] > 0) { totalRevisarMs += timeInState['Revisar']; contentWithRevisar++; }
      
      if (publishedTime && createdTime) {
         totalCreateToPublishMs += (publishedTime - createdTime);
         contentPublished++;
      }
    });

    const formatDays = (ms: number, count: number) => {
       if (count === 0) return '0 días';
       const avgMs = ms / count;
       const days = avgMs / (1000 * 60 * 60 * 24);
       return `${days.toFixed(1)} días`;
    };

    return {
      avgPendiente: formatDays(totalPendienteMs, contentWithPendiente),
      avgEdicion: formatDays(totalEdicionMs, contentWithEdicion),
      avgModificando: formatDays(totalModificandoMs, contentWithModificando),
      avgRevisar: formatDays(totalRevisarMs, contentWithRevisar),
      avgCreateToPublish: formatDays(totalCreateToPublishMs, contentPublished),
      countEdicion,
      countModificando,
      countRevisar
    };
  }, [logs]);

  // Assigned team members data + per-member content lifecycle for the client and Q
  const assignedTeamData = useMemo(() => {
    if (!hasLoaded) return [];

    // Find assigned user IDs from selectedClient.assignedUsers (or all clients when viewing 'all')
    const clientAssignedUserIds = new Set(
      activeClientId === 'all'
        ? clients.flatMap(cl => cl.assignedUsers || [])
        : (selectedClient?.assignedUsers || [])
    );

    // Also gather user IDs from contents in campaigns for this client & quarter
    const activeCamps = pool.filter(camp => {
      if (activeQuarter && !matchesCampaignQuarter(camp, activeQuarter)) return false;
      if (activeClientId !== 'all' && selectedClient) {
        return matchesCampaignClient(camp, activeClientId, clients, selectedClient);
      }
      return true;
    });

    interface ContentItemRef {
      uid: string;
      content: CalendarContent;
      clientName: string;
      sprintName: string;
      weekNumber: number;
    }

    const allContentRefs: ContentItemRef[] = [];
    const contentRefById = new Map<string, ContentItemRef>();
    const contentUserIds = new Set<string>();
    const seenClientQuarterContent = new Set<string>();

    activeCamps.forEach(camp => {
      const matchedClient = clients.find(
        cl => cl.id === camp.clientId || (cl.name && cl.name.toLowerCase() === (camp.clientId || '').toLowerCase())
      );
      const clientKey = matchedClient?.id || camp.clientId || camp.id;
      const clientLabel = matchedClient?.fantasyName || matchedClient?.name || camp.clientId || 'Cuenta';

      (camp.sprints || []).forEach((s, sIdx) => {
        (s.weeks || []).forEach(w => {
          (w.contents || []).forEach(c => {
            if (!c?.id) return;
            if (c.memberId) contentUserIds.add(c.memberId);
            const dedupKey = `${camp.quarter || ''}::${clientKey}::${c.id}`;
            if (seenClientQuarterContent.has(dedupKey)) return;
            seenClientQuarterContent.add(dedupKey);
            const ref: ContentItemRef = {
              uid: `${camp.id}__${s.id || s.number || sIdx}__${w.weekNumber}__${c.id}__${allContentRefs.length}`,
              content: c,
              clientName: clientLabel,
              sprintName: s.name || `Sprint ${s.number || ''}`,
              weekNumber: w.weekNumber,
            };
            allContentRefs.push(ref);
            contentRefById.set(c.id, ref);
          });
        });
      });
    });

    // Index activity logs by target contentId
    const contentLogsMap = new Map<string, ActivityLog[]>();
    logs.forEach(l => {
      if (l.entityType === 'content' && l.targetId) {
        const arr = contentLogsMap.get(l.targetId) || [];
        arr.push(l);
        contentLogsMap.set(l.targetId, arr);
      }
    });

    const formatDurationLabel = (ms: number): string => {
      if (ms <= 0) return '0h';
      const hours = ms / (1000 * 60 * 60);
      if (hours < 24) return `${hours.toFixed(1)}h`;
      const days = hours / 24;
      return `${days.toFixed(1)}d`;
    };

    const formatAvgDays = (ms: number, count: number): string => {
      if (count === 0) return '0 días';
      const days = ms / count / (1000 * 60 * 60 * 24);
      return `${days.toFixed(1)} días`;
    };

    interface PieceTimelineStep {
      status: string;
      timestamp: number;
      actor?: string;
      durationMs: number;
      isOngoing: boolean;
    }

    interface MemberPieceLifecycle {
      uid: string;
      id: string;
      title: string;
      format: string;
      currentStatus: string;
      clientName: string;
      sprintLabel: string;
      steps: PieceTimelineStep[];
      totalCycleMs: number | null;
      isCompleted: boolean;
      reworkHits: number;
    }

    const computePieceLifecycle = (ref: ContentItemRef): MemberPieceLifecycle => {
      const c = ref.content;
      const cLogs = contentLogsMap.get(c.id) || [];
      const rawEvents: { status: string; timestamp: number; actor?: string }[] = [];

      const createdTs = c.createdAt ? new Date(c.createdAt).getTime() : NaN;
      if (!isNaN(createdTs)) {
        rawEvents.push({ status: 'Pendiente', timestamp: createdTs });
      }

      (c.statusHistory || []).forEach(entry => {
        const ts = new Date(entry.timestamp).getTime();
        if (!isNaN(ts) && entry.status) {
          rawEvents.push({ status: String(entry.status), timestamp: ts });
        }
      });

      cLogs.forEach(log => {
        const ts = new Date(log.timestamp).getTime();
        if (isNaN(ts)) return;
        const details = log.details || {};
        if (log.action === 'CREATE') {
          rawEvents.push({ status: 'Pendiente', timestamp: ts, actor: log.userName });
        } else if (log.action === 'STATUS_CHANGE' && details.newValue) {
          rawEvents.push({ status: String(details.newValue), timestamp: ts, actor: log.userName });
        }
      });

      rawEvents.sort((a, b) => a.timestamp - b.timestamp);

      // Deduplicate consecutive identical statuses within 90s (prefer log entry with actor)
      const events: { status: string; timestamp: number; actor?: string }[] = [];
      rawEvents.forEach(ev => {
        const prev = events[events.length - 1];
        if (
          prev &&
          prev.status.toLowerCase() === ev.status.toLowerCase() &&
          Math.abs(ev.timestamp - prev.timestamp) < 90000
        ) {
          if (!prev.actor && ev.actor) prev.actor = ev.actor;
          return;
        }
        events.push({ ...ev });
      });

      // Fallback if piece has no timestamps yet: show current status snapshot
      if (events.length === 0) {
        return {
          uid: ref.uid,
          id: c.id,
          title: c.title || 'Sin título',
          format: c.format || 'Pieza',
          currentStatus: c.status || 'Pendiente',
          clientName: ref.clientName,
          sprintLabel: `${ref.sprintName} · S${ref.weekNumber}`,
          steps: [],
          totalCycleMs: null,
          isCompleted: c.status === 'Publicado' || c.status === 'Aprobado',
          reworkHits: c.status === 'Modificando' ? 1 : 0,
        };
      }

      const now = Date.now();
      const steps: PieceTimelineStep[] = events.map((ev, idx) => {
        const nextEv = events[idx + 1];
        const isTerminal = ev.status === 'Publicado' || ev.status === 'Aprobado' || ev.status === 'Hecho';
        const isLast = idx === events.length - 1;
        const endTs = nextEv ? nextEv.timestamp : (!isTerminal ? now : ev.timestamp);
        const durationMs = Math.max(0, endTs - ev.timestamp);
        return {
          status: ev.status,
          timestamp: ev.timestamp,
          actor: ev.actor,
          durationMs,
          isOngoing: isLast && !isTerminal,
        };
      });

      const startTs = events[0].timestamp;
      const doneStep = steps.find(s => s.status === 'Publicado') || steps.find(s => s.status === 'Aprobado');
      const totalCycleMs = doneStep ? Math.max(0, doneStep.timestamp - startTs) : null;
      const reworkHits = steps.filter(s => s.status === 'Modificando' || s.status === 'Revisar').length;

      return {
        uid: ref.uid,
        id: c.id,
        title: c.title || 'Sin título',
        format: c.format || 'Pieza',
        currentStatus: c.status || events[events.length - 1].status,
        clientName: ref.clientName,
        sprintLabel: `${ref.sprintName} · S${ref.weekNumber}`,
        steps,
        totalCycleMs,
        isCompleted: c.status === 'Publicado' || c.status === 'Aprobado',
        reworkHits,
      };
    };

    const summarizeLifecycleSet = (pieces: MemberPieceLifecycle[]) => {
      let pendMs = 0, pendCount = 0;
      let edMs = 0, edCount = 0;
      let revMs = 0, revCount = 0;
      let modMs = 0, modCount = 0;
      let totalMs = 0, doneCount = 0;
      let hitsEdicion = 0, hitsModificando = 0, hitsRevisar = 0;
      const statusCounts: Record<string, number> = {};

      pieces.forEach(p => {
        statusCounts[p.currentStatus] = (statusCounts[p.currentStatus] || 0) + 1;
        if (p.totalCycleMs !== null) {
          totalMs += p.totalCycleMs;
          doneCount++;
        }

        let piecePend = 0, pieceEd = 0, pieceRev = 0, pieceMod = 0;
        p.steps.forEach(st => {
          const s = st.status;
          if (s === 'Pendiente') {
            piecePend += st.durationMs;
          } else if (s === 'En Edición' || s === 'Crudo') {
            pieceEd += st.durationMs;
            hitsEdicion++;
          } else if (s === 'Revisar' || s === 'Review') {
            pieceRev += st.durationMs;
            hitsRevisar++;
          } else if (s === 'Modificando') {
            pieceMod += st.durationMs;
            hitsModificando++;
          }
        });

        if (piecePend > 0) { pendMs += piecePend; pendCount++; }
        if (pieceEd > 0) { edMs += pieceEd; edCount++; }
        if (pieceRev > 0) { revMs += pieceRev; revCount++; }
        if (pieceMod > 0) { modMs += pieceMod; modCount++; }
      });

      return {
        avgCreateToDone: formatAvgDays(totalMs, doneCount),
        avgPendiente: formatAvgDays(pendMs, pendCount),
        avgEdicion: formatAvgDays(edMs, edCount),
        avgRevisar: formatAvgDays(revMs, revCount),
        avgModificando: formatAvgDays(modMs, modCount),
        hitsEdicion,
        hitsRevisar,
        hitsModificando,
        statusCounts,
        doneWithHistoryCount: doneCount,
      };
    };

    // Combine both sets and keep only active users with allowed creative/social roles
    const allRelevantUserIds = Array.from(new Set([...clientAssignedUserIds, ...contentUserIds]));

    const memberStats = allRelevantUserIds
      .map(userId => {
        const userObj = users.find(u => u.id === userId);
        if (!userObj || !isAllowedAuditRole(userObj.role)) {
          return null;
        }
        const userName = userObj.name || userObj.email || '';
        if (!userName) return null;
        const userRole = getSuperviseRoleLabel(userObj.role);
        const userAvatar = userObj.avatar;

        const assignedRefs = allContentRefs.filter(ref => ref.content.memberId === userId);
        const assignedCount = assignedRefs.length;
        const publishedCount = assignedRefs.filter(
          ref => ref.content.status === 'Publicado' || ref.content.status === 'Aprobado'
        ).length;

        const userLogs = logs.filter(l => l.userId === userId || l.userName === userName);
        const userLogsCount = userLogs.length;

        // Content pieces where this user acted in activity_logs (for CMs / Creative Directors who review/publish without memberId)
        const intervenedContentIds = new Set(
          userLogs.filter(l => l.entityType === 'content' && l.targetId).map(l => l.targetId)
        );
        const intervenedRefs = allContentRefs.filter(
          ref => intervenedContentIds.has(ref.content.id) && ref.content.memberId !== userId
        );

        const assignedLifecycles = assignedRefs.map(computePieceLifecycle);
        const intervenedLifecycles = intervenedRefs.map(computePieceLifecycle);

        return {
          userId,
          userName,
          userRole,
          userAvatar,
          assignedCount,
          publishedCount,
          userLogsCount,
          assignedLifecycles,
          intervenedLifecycles,
          assignedSummary: summarizeLifecycleSet(assignedLifecycles),
          intervenedSummary: summarizeLifecycleSet(intervenedLifecycles),
          formatDurationLabel,
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);

    return memberStats.sort((a, b) => b.assignedCount - a.assignedCount);
  }, [hasLoaded, selectedClient, pool, activeQuarter, activeClientId, clients, users, logs]);

  const displayLogs = [...logs].reverse();

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
       {/* Header Title Banner */}
       <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border-2 border-slate-100 px-4 sm:px-6 py-4 sm:py-5 rounded-3xl sm:rounded-[24px] text-[#0F172A] shadow-sm">
          <div className="flex items-center gap-3.5 min-w-0">
             <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                <Clock size={22} />
             </div>
             <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-0.5">
                   <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 text-[9px] font-black uppercase text-blue-600 tracking-wider">
                      {activeQuarter || 'Q1'}
                   </span>
                   <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider truncate">
                      {selectedClientName}
                   </span>
                </div>
                <h1 className="text-lg sm:text-xl md:text-2xl font-black italic uppercase tracking-tight text-[#0F172A]">
                   Auditoría de Actividad y Ciclo de Vida
                </h1>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                   Análisis detallado de tiempos, estados y rendimiento del equipo asignado en {selectedClientName}.
                </p>
             </div>
          </div>
       </div>

       {/* Lifecycle Metrics Card */}
       <div className="bg-[#0F172A] rounded-3xl sm:rounded-[32px] p-4 sm:p-6 md:p-8 text-white pb-6 sm:pb-8 relative overflow-hidden shadow-md">
          <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500 rounded-full mix-blend-multiply filter blur-3xl opacity-20 -translate-y-1/2 translate-x-1/3" />
          
          <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-4 sm:gap-6 justify-between mb-6 sm:mb-8">
             <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                   <Clock className="text-blue-400" size={22} />
                </div>
                <div className="min-w-0">
                   <h3 className="text-lg sm:text-xl font-black italic tracking-tight uppercase">Tiempos Promedio</h3>
                   <p className="text-xs sm:text-sm text-slate-400 font-medium">Ciclo de vida del contenido ({activeQuarter})</p>
                </div>
             </div>
             <div className="bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3.5 sm:py-4 text-center w-full md:w-auto">
                <p className="text-xs text-slate-400 uppercase tracking-widest font-bold mb-1">Creación ➔ Publicado</p>
                <p className="text-2xl sm:text-3xl font-black text-emerald-400">{metrics.avgCreateToPublish}</p>
             </div>
          </div>

          <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-4">
             <div className="bg-white/5 border border-white/10 p-4 rounded-2xl">
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-black mb-1">En Pendiente</p>
                <p className="text-2xl font-black">{metrics.avgPendiente}</p>
             </div>
             <div className="bg-white/5 border border-white/10 p-4 rounded-2xl">
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-black mb-1">En Edición</p>
                <p className="text-2xl font-black">{metrics.avgEdicion}</p>
             </div>
             <div className="bg-white/5 border border-white/10 p-4 rounded-2xl">
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-black mb-1">En Revisar (Feedback)</p>
                <p className="text-2xl font-black">{metrics.avgRevisar}</p>
             </div>
             <div className="bg-white/5 border border-white/10 p-4 rounded-2xl">
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-black mb-1">Modificando</p>
                <p className="text-2xl font-black">{metrics.avgModificando}</p>
             </div>
          </div>
       </div>

       {/* State Entry Volumes */}
       <div>
          <h3 className="text-sm sm:text-base font-black uppercase tracking-tight text-[#0F172A] mb-4 flex flex-wrap items-center gap-2">
             <RefreshCcw size={18} className="text-blue-500 shrink-0" />
             <span>Ingresos a Estados (Volumen) · {activeQuarter || 'Q1'} ({selectedClientName})</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-4 sm:p-6 rounded-2xl border-2 border-slate-100 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                  <Edit3 className="text-slate-600" size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">A Edición</p>
                <p className="text-3xl font-black text-[#0F172A]">{metrics.countEdicion}</p>
              </div>
            </div>
            <div className="bg-white p-4 sm:p-6 rounded-2xl border-2 border-amber-100 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <AlertCircle className="text-amber-700" size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase text-amber-600 tracking-widest mb-1">A Modificando</p>
                <p className="text-3xl font-black text-amber-900">{metrics.countModificando}</p>
              </div>
            </div>
            <div className="bg-white p-4 sm:p-6 rounded-2xl border-2 border-blue-100 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="text-blue-600" size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase text-blue-600 tracking-widest mb-1">A Revisar</p>
                <p className="text-3xl font-black text-blue-900">{metrics.countRevisar}</p>
              </div>
            </div>
          </div>
       </div>

       {/* ON DEMAND LOAD BANNER / BUTTON */}
       {!hasLoaded && !loading ? (
         <div className="bg-white border-2 border-dashed border-slate-200 rounded-3xl sm:rounded-[32px] p-5 sm:p-8 text-center space-y-4 shadow-sm">
           <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mx-auto">
             <Shield size={22} />
           </div>
           <div className="max-w-md mx-auto space-y-1">
             <h4 className="text-base font-black text-[#0F172A] uppercase italic">Carga de Datos Bajo Demanda</h4>
             <p className="text-xs font-medium text-slate-500">
               Para optimizar el consumo de Firebase, no se cargan registros ni datos de equipo por defecto. Haz clic para consultar todos los movimientos y el rendimiento del equipo asignado en <span className="text-[#0F172A] font-black">{activeQuarter || 'Q1'}</span> ({selectedClientName}).
             </p>
           </div>
           <button
             type="button"
             onClick={() => loadLogs(false)}
             className="w-full sm:w-auto max-w-full px-4 sm:px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-md shadow-blue-500/25 transition-all cursor-pointer inline-flex items-center justify-center gap-2 whitespace-normal text-center leading-snug"
           >
             <RefreshCcw size={15} className="shrink-0" />
             <span>Cargar Auditoría y Equipo Asignado ({activeQuarter} · {selectedClientName})</span>
           </button>
         </div>
       ) : (
         <>
           {/* ASSIGNED TEAM MEMBERS PERFORMANCE SECTION */}
           <div className="bg-white rounded-3xl sm:rounded-[32px] border-2 border-slate-100 p-4 sm:p-6 md:p-7 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                 <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 shrink-0">
                       <Users size={20} />
                    </div>
                    <div className="min-w-0">
                       <h3 className="text-sm sm:text-base font-black text-[#0F172A] uppercase italic">
                          Equipo Asignado a la Cuenta ({activeQuarter})
                       </h3>
                       <p className="text-xs text-slate-400 font-bold uppercase tracking-wider truncate">
                          {selectedClientName} · {assignedTeamData.length} {assignedTeamData.length === 1 ? 'miembro' : 'miembros'}
                       </p>
                    </div>
                 </div>
              </div>

              {assignedTeamData.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  <p className="text-xs font-bold uppercase">No hay miembros asignados explícitamente a esta cuenta en {activeQuarter}.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {assignedTeamData.map((member) => {
                    const isMemberExpanded = expandedMemberId === member.userId;
                    const defaultMode: 'assigned' | 'intervened' =
                      member.assignedLifecycles.length === 0 && member.intervenedLifecycles.length > 0
                        ? 'intervened'
                        : 'assigned';
                    const activeMode = memberScopeMode[member.userId] || defaultMode;
                    const activePieces =
                      activeMode === 'intervened'
                        ? member.intervenedLifecycles
                        : member.assignedLifecycles;
                    const activeSummary =
                      activeMode === 'intervened'
                        ? member.intervenedSummary
                        : member.assignedSummary;

                    return (
                      <div
                        key={member.userId}
                        className={`rounded-2xl border transition-colors overflow-hidden ${
                          isMemberExpanded
                            ? 'bg-white border-blue-200 shadow-sm'
                            : 'bg-slate-50/80 border-slate-200/80 hover:border-slate-300'
                        }`}
                      >
                        {/* Expandable Member Header Row */}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMemberId(isMemberExpanded ? null : member.userId)
                          }
                          className="w-full p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-slate-400 shrink-0">
                              {isMemberExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </span>
                            <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-black text-sm uppercase overflow-hidden shrink-0 border border-blue-200">
                              {member.userAvatar ? (
                                <img src={member.userAvatar} alt={member.userName} className="w-full h-full object-cover" />
                              ) : (
                                member.userName.charAt(0)
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-xs sm:text-sm font-black text-[#0F172A] uppercase truncate" title={member.userName}>
                                  {member.userName}
                                </h4>
                                <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-600 border border-blue-100 text-[9px] font-black uppercase tracking-wider shrink-0">
                                  {member.userRole}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                Ciclo promedio: <span className="font-bold text-slate-700">{member.assignedSummary.avgCreateToDone}</span>
                                {member.intervenedLifecycles.length > 0 && (
                                  <span> · {member.intervenedLifecycles.length} intervenciones en auditoría</span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between lg:justify-end gap-2 sm:gap-3 pl-7 lg:pl-0">
                            <div className="grid grid-cols-3 gap-2 text-center">
                              <div className="bg-white px-3 py-1.5 rounded-xl border border-slate-200/70 min-w-[74px]">
                                <p className="text-[9px] font-black text-slate-400 uppercase">Asignados</p>
                                <p className="text-sm font-black text-[#0F172A] tabular-nums">{member.assignedCount}</p>
                              </div>
                              <div className="bg-white px-3 py-1.5 rounded-xl border border-slate-200/70 min-w-[74px]">
                                <p className="text-[9px] font-black text-emerald-600 uppercase">Completados</p>
                                <p className="text-sm font-black text-emerald-600 tabular-nums">{member.publishedCount}</p>
                              </div>
                              <div className="bg-white px-3 py-1.5 rounded-xl border border-slate-200/70 min-w-[74px]">
                                <p className="text-[9px] font-black text-blue-600 uppercase">Acciones</p>
                                <p className="text-sm font-black text-blue-600 tabular-nums">{member.userLogsCount}</p>
                              </div>
                            </div>
                            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 text-[10px] font-bold text-slate-700 whitespace-nowrap shrink-0">
                              {isMemberExpanded ? 'Ocultar ciclo' : 'Ver ciclo de vida'}
                            </span>
                          </div>
                        </button>

                        {/* Expanded Per-Member Content Lifecycle */}
                        {isMemberExpanded && (
                          <div className="border-t border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-4">
                            {/* Scope toggle when user has both assigned pieces and audit interventions */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                                <Layers size={14} className="text-blue-600 shrink-0" />
                                <span>Ciclo de Vida del Contenido · {member.userName} ({activeQuarter})</span>
                              </div>

                              {(member.assignedLifecycles.length > 0 && member.intervenedLifecycles.length > 0) && (
                                <div className="inline-flex bg-white border border-slate-200 p-0.5 rounded-xl self-start">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMemberScopeMode(prev => ({ ...prev, [member.userId]: 'assigned' }))
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 ${
                                      activeMode === 'assigned'
                                        ? 'bg-slate-900 text-white'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    Asignadas ({member.assignedLifecycles.length})
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMemberScopeMode(prev => ({ ...prev, [member.userId]: 'intervened' }))
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 ${
                                      activeMode === 'intervened'
                                        ? 'bg-slate-900 text-white'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    Intervenciones en Auditoría ({member.intervenedLifecycles.length})
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Member Average Times by Stage */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                              <div className="bg-[#0F172A] text-white rounded-xl p-3">
                                <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                                  Creación ➔ Fin
                                </p>
                                <p className="text-lg font-black text-emerald-400 mt-0.5 tabular-nums">
                                  {activeSummary.avgCreateToDone}
                                </p>
                                <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                                  {activeSummary.doneWithHistoryCount} cerradas con historial
                                </p>
                              </div>
                              <div className="bg-white border border-slate-200 rounded-xl p-3">
                                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                                  En Pendiente
                                </p>
                                <p className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">
                                  {activeSummary.avgPendiente}
                                </p>
                              </div>
                              <div className="bg-white border border-slate-200 rounded-xl p-3">
                                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                                  En Edición
                                </p>
                                <p className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">
                                  {activeSummary.avgEdicion}
                                </p>
                                <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                                  {activeSummary.hitsEdicion} ingresos
                                </p>
                              </div>
                              <div className="bg-white border border-slate-200 rounded-xl p-3">
                                <p className="text-[10px] text-blue-600 uppercase font-bold tracking-wider">
                                  En Revisar
                                </p>
                                <p className="text-lg font-black text-blue-900 mt-0.5 tabular-nums">
                                  {activeSummary.avgRevisar}
                                </p>
                                <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                                  {activeSummary.hitsRevisar} revisiones
                                </p>
                              </div>
                              <div className="bg-white border border-slate-200 rounded-xl p-3">
                                <p className="text-[10px] text-amber-600 uppercase font-bold tracking-wider">
                                  Modificando
                                </p>
                                <p className="text-lg font-black text-amber-900 mt-0.5 tabular-nums">
                                  {activeSummary.avgModificando}
                                </p>
                                <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                                  {activeSummary.hitsModificando} ajustes
                                </p>
                              </div>
                            </div>

                            {/* Status distribution inline */}
                            {Object.keys(activeSummary.statusCounts).length > 0 && (
                              <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1 bg-white border border-slate-200 rounded-xl px-3.5 py-2">
                                <span className="font-bold text-slate-800">Estado actual:</span>
                                {Object.entries(activeSummary.statusCounts).map(([st, cnt]) => (
                                  <span key={st} className="tabular-nums">
                                    <strong className="text-slate-900">{cnt}</strong> {st}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Piece-by-piece lifecycle list */}
                            {activePieces.length === 0 ? (
                              <div className="bg-white border border-slate-200 rounded-xl p-5 text-center text-xs text-slate-500">
                                Este miembro aún no tiene piezas de contenido asignadas ni intervenciones de contenido en {selectedClientName} ({activeQuarter}).
                              </div>
                            ) : (
                              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center justify-between">
                                  <span>Detalle por Pieza ({activePieces.length})</span>
                                  <span>Toca una pieza para ver cada transición</span>
                                </div>
                                {activePieces.map((piece) => {
                                  const isPieceOpen = expandedPieceId === `${member.userId}:${piece.uid}`;
                                  return (
                                    <div key={piece.uid} className="text-xs">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedPieceId(
                                            isPieceOpen ? null : `${member.userId}:${piece.uid}`
                                          )
                                        }
                                        className="w-full px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2 hover:bg-slate-50/80 text-left cursor-pointer"
                                      >
                                        <div className="min-w-0">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-bold text-slate-900 truncate">
                                              {piece.title}
                                            </span>
                                            <span className="text-[10px] text-slate-500 font-medium">
                                              · {piece.format} · {piece.sprintLabel}
                                              {activeClientId === 'all' ? ` · ${piece.clientName}` : ''}
                                            </span>
                                          </div>
                                          {piece.steps.length > 0 && (
                                            <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-500 mt-1">
                                              {piece.steps.map((st, idx) => (
                                                <React.Fragment key={`${st.status}-${idx}`}>
                                                  {idx > 0 && (
                                                    <ArrowRight size={10} className="text-slate-300 shrink-0" />
                                                  )}
                                                  <span className="tabular-nums">
                                                    <span className="font-semibold text-slate-700">{st.status}</span>
                                                    {(st.durationMs > 0 || st.isOngoing) && (
                                                      <span className="text-slate-400">
                                                        {' '}({member.formatDurationLabel(st.durationMs)}{st.isOngoing ? '…' : ''})
                                                      </span>
                                                    )}
                                                  </span>
                                                </React.Fragment>
                                              ))}
                                            </div>
                                          )}
                                        </div>

                                        <div className="flex items-center gap-3 shrink-0">
                                          {piece.reworkHits > 0 && (
                                            <span className="text-[10px] font-semibold text-amber-700 tabular-nums">
                                              {piece.reworkHits} rev/mod
                                            </span>
                                          )}
                                          <span className="text-[11px] font-bold text-slate-700 tabular-nums">
                                            {piece.totalCycleMs !== null
                                              ? `Total ${member.formatDurationLabel(piece.totalCycleMs)}`
                                              : 'En curso'}
                                          </span>
                                          <span
                                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                              piece.isCompleted
                                                ? 'bg-emerald-50 text-emerald-700'
                                                : piece.currentStatus === 'Modificando'
                                                  ? 'bg-amber-50 text-amber-700'
                                                  : 'bg-slate-100 text-slate-700'
                                            }`}
                                          >
                                            {piece.currentStatus}
                                          </span>
                                        </div>
                                      </button>

                                      {isPieceOpen && (
                                        <div className="px-4 pb-3 pt-1 bg-slate-50/70 border-t border-slate-100">
                                          {piece.steps.length === 0 ? (
                                            <p className="text-[11px] text-slate-500 py-1">
                                              Sin registros de transición con fecha todavía para esta pieza.
                                            </p>
                                          ) : (
                                            <div className="space-y-1.5 py-1">
                                              {piece.steps.map((st, idx) => (
                                                <div
                                                  key={`${st.timestamp}-${idx}`}
                                                  className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white border border-slate-200/80 rounded-lg px-3 py-1.5"
                                                >
                                                  <div className="flex items-center gap-2">
                                                    <span className="font-bold text-slate-800">{st.status}</span>
                                                    {st.actor && (
                                                      <span className="text-slate-500">· por {st.actor}</span>
                                                    )}
                                                  </div>
                                                  <div className="flex items-center gap-3 text-slate-500 tabular-nums">
                                                    <span>
                                                      {new Date(st.timestamp).toLocaleString()}
                                                    </span>
                                                    <span className="font-semibold text-slate-700">
                                                      {st.isOngoing
                                                        ? `${member.formatDurationLabel(st.durationMs)} (actual)`
                                                        : st.durationMs > 0
                                                          ? `Duración: ${member.formatDurationLabel(st.durationMs)}`
                                                          : 'Cierre'}
                                                    </span>
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
           </div>

           {/* DETAILED HISTORICAL LOGS */}
           <div className="bg-white rounded-3xl sm:rounded-[32px] border-2 border-slate-100 p-4 sm:p-6 md:p-7 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest">
                  Registro Histórico Detallado ({activeQuarter || 'Q1'} · {selectedClientName})
                </h5>
                <button
                  type="button"
                  onClick={() => loadLogs(true)}
                  disabled={loading}
                  className="w-full sm:w-auto justify-center px-3 py-2 sm:py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <RefreshCcw size={12} className={loading ? 'animate-spin' : ''} />
                  Actualizar Movimientos
                </button>
              </div>

              <div className="h-72 overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                {loading ? (
                  <p className="text-xs text-slate-400 text-center py-12">Cargando movimientos...</p>
                ) : displayLogs.length === 0 ? (
                  <div className="p-12 text-center text-slate-400">
                    <p className="text-xs font-bold uppercase">No hay movimientos de auditoría registrados para {selectedClientName} en {activeQuarter || 'Q1'}.</p>
                  </div>
                ) : (
                  displayLogs.map((log, logIdx) => {
                    const details = log.details || {};
                    const parsedDate = log.timestamp ? new Date(log.timestamp) : null;
                    const formattedTime = parsedDate && !isNaN(parsedDate.getTime()) ? parsedDate.toLocaleString() : 'Fecha desconocida';
                    const statusLabel =
                      log.action === 'STATUS_CHANGE'
                        ? details.newValue
                          ? `Cambio Estado: ${details.oldValue || '---'} ➔ ${details.newValue}`
                          : details.note || 'Cambio de estado / Migración'
                        : log.action === 'CREATE'
                          ? 'Pieza de contenido creada'
                          : log.action || 'Movimiento';

                    return (
                      <div key={`${log.id || 'log'}-${logIdx}`} className="p-4 bg-slate-50/80 hover:bg-slate-50 border border-slate-200/60 rounded-2xl flex flex-col md:flex-row md:items-center justify-between text-xs gap-3">
                        <div className="flex flex-col">
                           <span className="font-bold text-[#0F172A] uppercase tracking-wide mb-1">
                              {statusLabel}
                           </span>
                           <span className="text-slate-500 font-medium">Contenido: <span className="font-bold text-slate-700">{log.targetName || log.targetId || '---'}</span></span>
                        </div>
                        <div className="flex flex-col items-start md:items-end gap-1">
                          <span className="text-[10px] font-black text-blue-600 uppercase tracking-wider bg-blue-50 px-2 py-0.5 rounded-md">
                            {log.userName || 'Sistema'}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400 bg-white px-2 py-0.5 rounded border border-slate-200">
                            {formattedTime}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
           </div>
         </>
       )}
    </div>
  );
};
