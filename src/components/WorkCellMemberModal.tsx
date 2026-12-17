import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, orderBy, query } from 'firebase/firestore';
import {
  ArrowRight,
  Clock,
  DollarSign,
  Layers,
  RefreshCcw,
  Shield,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../services/firebase';
import { FS_TTL_OPERATIONAL, getDocsSmart } from '../services/firestoreCache';
import { matchesCampaignClient } from '../lib/campaignUtils';
import {
  CalendarContent,
  Campaign,
  Client,
  Quarter,
  TeamOutput,
  TeamPayout,
  User,
  WorkCell,
} from '../types';

export interface ActivityLogRecord {
  id: string;
  action: string;
  entityType: string;
  targetId: string;
  targetName?: string;
  details: Record<string, unknown> | null;
  userId: string;
  userName: string;
  timestamp: string;
  clientId?: string;
}

export interface MemberSheetSummaryData {
  memberId: string;
  user: User | null;
  roleLabels: string[];
  activeMonths: string[];
  isSharedAcrossCells: boolean;
  activeCellCount: number;
  prorationShare: number;
  directPaidCost: number;
  pendingPieceCost: number;
  proratedPayoutFixedCost: number;
  manualMonthlyFixedTotal: number;
  totalAttributedCost: number;
  assignedPiecesCount: number;
  completedPiecesCount: number;
  reworkPiecesCount: number;
  paidOutputsCount: number;
}

interface WorkCellMemberModalProps {
  cell: WorkCell;
  member: MemberSheetSummaryData;
  cellClientIds: string[];
  cellClientMonthsMap: Record<string, string[]>;
  clients: Client[];
  campaigns: Campaign[];
  outputs: TeamOutput[];
  payouts: TeamPayout[];
  periodMode: 'month' | 'quarter' | 'annual';
  selectedMonth: string;
  periodMonths: string[];
  periodQuarters: Quarter[];
  periodLabel: string;
  onClose: () => void;
}

const ALL_MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const QUARTER_MONTHS: Record<Quarter, string[]> = {
  Q1: ['Enero', 'Febrero', 'Marzo'],
  Q2: ['Abril', 'Mayo', 'Junio'],
  Q3: ['Julio', 'Agosto', 'Septiembre'],
  Q4: ['Octubre', 'Noviembre', 'Diciembre'],
};

const normalizeText = (v?: string): string =>
  (v || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const formatCurrency = (amount: number): string => {
  const safe = Number.isFinite(amount) ? amount : 0;
  const absFormatted = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(Math.abs(safe));
  return safe < 0 ? `-${absFormatted}` : absFormatted;
};

const getMonthNameFromDateStr = (raw?: string): string | null => {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return ALL_MONTHS[parsed.getMonth()] || null;
  }
  const norm = normalizeText(raw);
  return ALL_MONTHS.find((m) => norm.includes(normalizeText(m))) || null;
};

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
  clientId: string;
  clientName: string;
  sprintLabel: string;
  steps: PieceTimelineStep[];
  totalCycleMs: number | null;
  isCompleted: boolean;
  reworkHits: number;
}

export const WorkCellMemberModal: React.FC<WorkCellMemberModalProps> = ({
  cell,
  member,
  cellClientIds,
  cellClientMonthsMap,
  clients,
  campaigns,
  outputs,
  payouts,
  periodMode,
  selectedMonth,
  periodMonths,
  periodQuarters,
  periodLabel,
  onClose,
}) => {
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [hasLoadedLogs, setHasLoadedLogs] = useState(false);
  const [accountScope, setAccountScope] = useState<'cell' | 'all'>('cell');
  const [lifecycleMode, setLifecycleMode] = useState<'assigned' | 'intervened'>('assigned');
  const [expandedPieceId, setExpandedPieceId] = useState<string | null>(null);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const memberName = member.user?.name || member.user?.email || member.memberId;

  const loadAuditLogs = async (forceRefresh = false) => {
    setLoadingLogs(true);
    try {
      const q = query(
        collection(db, 'activity_logs'),
        orderBy('timestamp', 'desc'),
        limit(1000)
      );
      const rawDocs = await getDocsSmart<ActivityLogRecord>(q, 'activity_logs_work_cells_all', {
        ttlMs: FS_TTL_OPERATIONAL,
        forceRefresh,
      });
      const uniqueDocsMap = new Map<string, ActivityLogRecord>();
      rawDocs.forEach((docItem) => {
        if (docItem?.id && !uniqueDocsMap.has(docItem.id)) {
          uniqueDocsMap.set(docItem.id, docItem);
        }
      });
      const dedupedLogs = Array.from(uniqueDocsMap.values());
      setLogs([...dedupedLogs].reverse());
      setHasLoadedLogs(true);
      if (forceRefresh) {
        toast.success(`Auditoría actualizada (${dedupedLogs.length} registros evaluados)`);
      }
    } catch (error) {
      console.error('Error loading activity logs for member modal:', error);
      toast.error('No se pudieron cargar los registros de auditoría.');
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    loadAuditLogs(false);
  }, [member.memberId]);

  const activeMonthSet = useMemo(
    () => new Set(member.activeMonths.map((m) => normalizeText(m))),
    [member.activeMonths]
  );
  const periodMonthSet = useMemo(
    () => new Set(periodMonths.map((m) => normalizeText(m))),
    [periodMonths]
  );
  const periodQuarterSet = useMemo(() => new Set(periodQuarters), [periodQuarters]);
  const cellClientSet = useMemo(() => new Set(cellClientIds), [cellClientIds]);

  // Helper: check if a TeamOutput matches member's active months in this cell
  const memberCellOutputs = useMemo(() => {
    return outputs.filter((o) => {
      if (o.memberId !== member.memberId) return false;
      if (!cellClientSet.has(o.clientId)) return false;
      const normM = normalizeText(o.month || '');
      const validMonths = cellClientMonthsMap[o.clientId] || member.activeMonths;
      return validMonths.some((vm) => {
        const nv = normalizeText(vm);
        return (
          activeMonthSet.has(nv) &&
          (normM === nv || normM.includes(nv))
        );
      });
    });
  }, [outputs, member.memberId, member.activeMonths, cellClientSet, cellClientMonthsMap, activeMonthSet]);

  // Member payouts in active months (general fixed / bonuses / mobility / extra services)
  const memberPeriodPayouts = useMemo(() => {
    return payouts.filter((p) => {
      if (p.memberId !== member.memberId) return false;
      const normM = normalizeText(p.month || '');
      return member.activeMonths.some((am) => {
        const na = normalizeText(am);
        return normM === na || normM.includes(na);
      });
    });
  }, [payouts, member.memberId, member.activeMonths]);

  // Index all calendar contents across campaigns for resolving TeamOutput piece titles
  const contentByIdMap = useMemo(() => {
    const map = new Map<string, CalendarContent>();
    campaigns.forEach((camp) => {
      (camp.sprints || []).forEach((s) => {
        (s.weeks || []).forEach((w) => {
          (w.contents || []).forEach((c) => {
            if (c.id) map.set(c.id, c);
          });
        });
      });
    });
    return map;
  }, [campaigns]);

  // Content references across periodQuarters (filtered by cell scope or all accounts)
  const { assignedLifecycles, intervenedLifecycles, filteredMemberLogs, clientWorkSummary } =
    useMemo(() => {
      interface ContentItemRef {
        uid: string;
        content: CalendarContent;
        clientId: string;
        clientName: string;
        sprintName: string;
        weekNumber: number;
        quarter: Quarter;
        resolvedMonth: string | null;
      }

      const activeCamps = campaigns.filter((camp) => periodQuarterSet.has(camp.quarter));
      const allContentRefs: ContentItemRef[] = [];
      const seenClientQuarterContent = new Set<string>();

      const matchClientIdForCampaign = (camp: Campaign): string => {
        const exact = clients.find((cl) => cl.id === camp.clientId);
        if (exact) return exact.id;
        const byUtil = clients.find((cl) => matchesCampaignClient(camp, cl.id, clients, cl));
        return byUtil?.id || camp.clientId || '';
      };

      const isClientValidInCellForPiece = (
        cid: string,
        quarter: Quarter,
        resolvedMonth: string | null
      ): boolean => {
        if (!cellClientSet.has(cid)) return false;
        const clientMonths = cellClientMonthsMap[cid] || [];
        if (resolvedMonth) {
          return (
            clientMonths.includes(resolvedMonth) &&
            member.activeMonths.includes(resolvedMonth)
          );
        }
        const qMonths = QUARTER_MONTHS[quarter] || [];
        return qMonths.some(
          (qm) => clientMonths.includes(qm) && member.activeMonths.includes(qm)
        );
      };

      activeCamps.forEach((camp) => {
        const matchedCid = matchClientIdForCampaign(camp);
        const clientObj = clientMap.get(matchedCid);
        const clientLabel =
          clientObj?.fantasyName || clientObj?.name || camp.clientId || 'Cuenta';

        (camp.sprints || []).forEach((s, sIdx) => {
          (s.weeks || []).forEach((w) => {
            (w.contents || []).forEach((c) => {
              if (!c?.id) return;
              const contentMonth =
                getMonthNameFromDateStr(c.publishDate) ||
                getMonthNameFromDateStr(c.deliveryDate);

              if (periodMode === 'month') {
                if (contentMonth && normalizeText(contentMonth) !== normalizeText(selectedMonth)) {
                  return;
                }
              }

              if (
                accountScope === 'cell' &&
                !isClientValidInCellForPiece(matchedCid, camp.quarter, contentMonth)
              ) {
                return;
              }

              const dedupKey = `${camp.quarter}::${matchedCid}::${c.id}`;
              if (seenClientQuarterContent.has(dedupKey)) return;
              seenClientQuarterContent.add(dedupKey);

              allContentRefs.push({
                uid: `${camp.id}__${s.id || s.number || sIdx}__${w.weekNumber}__${c.id}__${allContentRefs.length}`,
                content: c,
                clientId: matchedCid,
                clientName: clientLabel,
                sprintName: s.name || `Sprint ${s.number || ''}`,
                weekNumber: w.weekNumber,
                quarter: camp.quarter,
                resolvedMonth: contentMonth,
              });
            });
          });
        });
      });

      // Logs filtered to periodMonths
      const periodLogs = logs.filter((log) => {
        if (periodMode === 'annual') return true;
        const d = new Date(log.timestamp);
        if (Number.isNaN(d.getTime())) return true;
        const logMonth = ALL_MONTHS[d.getMonth()];
        return periodMonthSet.has(normalizeText(logMonth));
      });

      // Index logs by target contentId for lifecycle construction
      const contentLogsMap = new Map<string, ActivityLogRecord[]>();
      periodLogs.forEach((l) => {
        if (l.entityType === 'content' && l.targetId) {
          const arr = contentLogsMap.get(l.targetId) || [];
          arr.push(l);
          contentLogsMap.set(l.targetId, arr);
        }
      });

      // Logs executed specifically by this member
      const normMemberName = normalizeText(memberName);
      const cellContentIdSet = new Set(allContentRefs.map((r) => r.content.id));

      const matchesCellClient = (log: ActivityLogRecord): boolean => {
        if (log.targetId && cellContentIdSet.has(log.targetId)) return true;
        if (!log.clientId) return false;
        if (cellClientSet.has(log.clientId)) return true;
        const normLogClient = normalizeText(log.clientId);
        return cellClientIds.some((cid) => {
          const cl = clientMap.get(cid);
          if (!cl) return false;
          return (
            normalizeText(cl.name) === normLogClient ||
            normalizeText(cl.fantasyName) === normLogClient
          );
        });
      };

      const userLogs = periodLogs.filter((l) => {
        const isAuthor =
          l.userId === member.memberId ||
          (normMemberName && normalizeText(l.userName) === normMemberName);
        if (!isAuthor) return false;
        if (accountScope === 'cell') {
          return matchesCellClient(l);
        }
        return true;
      });

      const computePieceLifecycle = (ref: ContentItemRef): MemberPieceLifecycle => {
        const c = ref.content;
        const cLogs = contentLogsMap.get(c.id) || [];
        const rawEvents: { status: string; timestamp: number; actor?: string }[] = [];

        const createdTs = c.createdAt ? new Date(c.createdAt).getTime() : NaN;
        if (!Number.isNaN(createdTs)) {
          rawEvents.push({ status: 'Pendiente', timestamp: createdTs });
        }

        (c.statusHistory || []).forEach((entry) => {
          const ts = new Date(entry.timestamp).getTime();
          if (!Number.isNaN(ts) && entry.status) {
            rawEvents.push({ status: String(entry.status), timestamp: ts });
          }
        });

        cLogs.forEach((log) => {
          const ts = new Date(log.timestamp).getTime();
          if (Number.isNaN(ts)) return;
          const details = (log.details || {}) as Record<string, unknown>;
          if (log.action === 'CREATE') {
            rawEvents.push({ status: 'Pendiente', timestamp: ts, actor: log.userName });
          } else if (log.action === 'STATUS_CHANGE' && details.newValue) {
            rawEvents.push({
              status: String(details.newValue),
              timestamp: ts,
              actor: log.userName,
            });
          }
        });

        rawEvents.sort((a, b) => a.timestamp - b.timestamp);

        const events: { status: string; timestamp: number; actor?: string }[] = [];
        rawEvents.forEach((ev) => {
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

        if (events.length === 0) {
          return {
            uid: ref.uid,
            id: c.id,
            title: c.title || 'Sin título',
            format: c.format || 'Pieza',
            currentStatus: c.status || 'Pendiente',
            clientId: ref.clientId,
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
          const isTerminal =
            ev.status === 'Publicado' || ev.status === 'Aprobado' || ev.status === 'Hecho';
          const isLast = idx === events.length - 1;
          const endTs = nextEv ? nextEv.timestamp : !isTerminal ? now : ev.timestamp;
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
        const doneStep =
          steps.find((s) => s.status === 'Publicado') ||
          steps.find((s) => s.status === 'Aprobado');
        const totalCycleMs = doneStep ? Math.max(0, doneStep.timestamp - startTs) : null;
        const reworkHits = steps.filter(
          (s) => s.status === 'Modificando' || s.status === 'Revisar'
        ).length;

        return {
          uid: ref.uid,
          id: c.id,
          title: c.title || 'Sin título',
          format: c.format || 'Pieza',
          currentStatus: c.status || events[events.length - 1].status,
          clientId: ref.clientId,
          clientName: ref.clientName,
          sprintLabel: `${ref.sprintName} · S${ref.weekNumber}`,
          steps,
          totalCycleMs,
          isCompleted: c.status === 'Publicado' || c.status === 'Aprobado',
          reworkHits,
        };
      };

      const assignedRefs = allContentRefs.filter((ref) => ref.content.memberId === member.memberId);
      const intervenedContentIds = new Set(
        userLogs.filter((l) => l.entityType === 'content' && l.targetId).map((l) => l.targetId)
      );
      const intervenedRefs = allContentRefs.filter(
        (ref) =>
          intervenedContentIds.has(ref.content.id) && ref.content.memberId !== member.memberId
      );

      const assignedLc = assignedRefs.map(computePieceLifecycle);
      const intervenedLc = intervenedRefs.map(computePieceLifecycle);

      // Per-client participation inside this cell
      const clientBreakdownMap = new Map<
        string,
        {
          clientId: string;
          clientName: string;
          assigned: number;
          completed: number;
          rework: number;
          paidAmount: number;
          pendingAmount: number;
        }
      >();

      cellClientIds.forEach((cid) => {
        const cl = clientMap.get(cid);
        clientBreakdownMap.set(cid, {
          clientId: cid,
          clientName: cl?.fantasyName || cl?.name || cid,
          assigned: 0,
          completed: 0,
          rework: 0,
          paidAmount: 0,
          pendingAmount: 0,
        });
      });

      allContentRefs
        .filter((r) => r.content.memberId === member.memberId && cellClientSet.has(r.clientId))
        .forEach((r) => {
          const row = clientBreakdownMap.get(r.clientId);
          if (!row) return;
          row.assigned += 1;
          if (r.content.status === 'Aprobado' || r.content.status === 'Publicado') {
            row.completed += 1;
          }
          if (
            r.content.status === 'Modificando' ||
            r.content.status === 'Revisar' ||
            (r.content.comments?.length && !r.content.feedbackResolved)
          ) {
            row.rework += 1;
          }
        });

      memberCellOutputs.forEach((o) => {
        const row = clientBreakdownMap.get(o.clientId);
        if (!row) return;
        if (o.status === 'Pagado') row.paidAmount += Number(o.finalTeamPayment || 0);
        else row.pendingAmount += Number(o.finalTeamPayment || 0);
      });

      return {
        assignedLifecycles: assignedLc,
        intervenedLifecycles: intervenedLc,
        filteredMemberLogs: [...userLogs].reverse(),
        clientWorkSummary: Array.from(clientBreakdownMap.values()).filter(
          (row) => row.assigned > 0 || row.paidAmount > 0 || row.pendingAmount > 0
        ),
      };
    }, [
      campaigns,
      clients,
      clientMap,
      cellClientIds,
      cellClientSet,
      cellClientMonthsMap,
      member.memberId,
      member.activeMonths,
      memberName,
      periodMode,
      selectedMonth,
      periodQuarterSet,
      periodMonthSet,
      logs,
      accountScope,
      memberCellOutputs,
    ]);

  // Default lifecycle mode intelligently when user is CM / Director with interventions
  useEffect(() => {
    if (assignedLifecycles.length === 0 && intervenedLifecycles.length > 0) {
      setLifecycleMode('intervened');
    } else {
      setLifecycleMode('assigned');
    }
  }, [member.memberId, assignedLifecycles.length, intervenedLifecycles.length]);

  const activePieces =
    lifecycleMode === 'intervened' ? intervenedLifecycles : assignedLifecycles;

  const activeSummary = useMemo(() => {
    let pendMs = 0,
      pendCount = 0;
    let edMs = 0,
      edCount = 0;
    let revMs = 0,
      revCount = 0;
    let modMs = 0,
      modCount = 0;
    let totalMs = 0,
      doneCount = 0;
    let hitsEdicion = 0,
      hitsModificando = 0,
      hitsRevisar = 0;
    const statusCounts: Record<string, number> = {};

    activePieces.forEach((p) => {
      statusCounts[p.currentStatus] = (statusCounts[p.currentStatus] || 0) + 1;
      if (p.totalCycleMs !== null) {
        totalMs += p.totalCycleMs;
        doneCount++;
      }

      let piecePend = 0,
        pieceEd = 0,
        pieceRev = 0,
        pieceMod = 0;
      p.steps.forEach((st) => {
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

      if (piecePend > 0) {
        pendMs += piecePend;
        pendCount++;
      }
      if (pieceEd > 0) {
        edMs += pieceEd;
        edCount++;
      }
      if (pieceRev > 0) {
        revMs += pieceRev;
        revCount++;
      }
      if (pieceMod > 0) {
        modMs += pieceMod;
        modCount++;
      }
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
  }, [activePieces]);

  const manualMonthlyRate = Number(cell.memberMonthlyCosts?.[member.memberId] || 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-bold text-base uppercase overflow-hidden shrink-0">
              {member.user?.avatar ? (
                <img
                  src={member.user.avatar}
                  alt={memberName}
                  className="w-full h-full object-cover"
                />
              ) : (
                memberName.charAt(0)
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {memberName}
                </h3>
                {member.roleLabels.map((rl) => (
                  <span
                    key={rl}
                    className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold uppercase tracking-wider"
                  >
                    {rl}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                <span className="font-semibold text-slate-700">{cell.name}</span>
                <span>·</span>
                <span>{periodLabel}</span>
                {member.activeMonths.length > 0 && member.activeMonths.length < periodMonths.length && (
                  <>
                    <span>·</span>
                    <span className="text-blue-700 font-medium">
                      Vigencia en célula: {member.activeMonths.join(', ')}
                    </span>
                  </>
                )}
                {member.isSharedAcrossCells && (
                  <>
                    <span>·</span>
                    <span className="text-amber-700 font-medium">
                      Compartido en {member.activeCellCount} células (prorrateo fijo{' '}
                      {(member.prorationShare * 100).toFixed(0)}%)
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              disabled={loadingLogs}
              onClick={() => loadAuditLogs(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCcw size={13} className={loadingLogs ? 'animate-spin' : ''} />
              Actualizar Auditoría
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 bg-slate-50/50">
          {/* SECTION 1: Cell Financial & Production Breakdown */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <DollarSign size={14} className="text-emerald-600" />
                Resumen Económico y Producción en {cell.name}
              </h4>
              <span className="text-[11px] text-slate-500">
                Datos de la célula en {periodLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Costo Total Atribuido</div>
                <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                  {formatCurrency(member.totalAttributedCost)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Piezas + fijo prorrateado</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Pago por Piezas</div>
                <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                  {formatCurrency(member.directPaidCost)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                  {member.paidOutputsCount} liquidaciones pagadas
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Fijo / Prorrateado</div>
                <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                  {formatCurrency(
                    member.proratedPayoutFixedCost + member.manualMonthlyFixedTotal
                  )}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                  {manualMonthlyRate > 0
                    ? `Incl. fijo célula ${formatCurrency(manualMonthlyRate)}/mes`
                    : member.isSharedAcrossCells
                      ? `Prorrateo ${(member.prorationShare * 100).toFixed(0)}%`
                      : 'Sueldo/extras sin pieza'}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Pendiente de Liquidar</div>
                <div className="mt-1 text-lg font-bold text-amber-700 tabular-nums">
                  {formatCurrency(member.pendingPieceCost)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Devengado aún sin pago</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] font-medium text-slate-500">Piezas en la Célula</div>
                <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                  {member.completedPiecesCount} / {member.assignedPiecesCount}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                  {member.reworkPiecesCount} en revisión / ajuste
                </div>
              </div>
            </div>

            {/* Client breakdown + Outputs breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Participación por Cuenta de la Célula
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {clientWorkSummary.length} cuentas
                  </span>
                </div>
                {clientWorkSummary.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 text-center">
                    Sin piezas ni pagos registrados directamente en cuentas de esta célula.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-500 text-[10px] uppercase">
                        <tr>
                          <th className="px-3.5 py-2 font-semibold">Cuenta</th>
                          <th className="px-3.5 py-2 font-semibold text-right">Piezas</th>
                          <th className="px-3.5 py-2 font-semibold text-right">Pagado</th>
                          <th className="px-3.5 py-2 font-semibold text-right">Pendiente</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {clientWorkSummary.map((row) => (
                          <tr key={row.clientId}>
                            <td className="px-3.5 py-2 font-semibold text-slate-800">
                              {row.clientName}
                            </td>
                            <td className="px-3.5 py-2 text-right tabular-nums text-slate-600">
                              {row.completed}/{row.assigned}
                              {row.rework > 0 && (
                                <span className="text-amber-600 ml-1">({row.rework} rev)</span>
                              )}
                            </td>
                            <td className="px-3.5 py-2 text-right tabular-nums text-slate-800 font-semibold">
                              {formatCurrency(row.paidAmount)}
                            </td>
                            <td className="px-3.5 py-2 text-right tabular-nums text-slate-500">
                              {formatCurrency(row.pendingAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Piezas Liquidadas y Liquidaciones ({memberCellOutputs.length})
                  </span>
                  {memberPeriodPayouts.length > 0 && (
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {memberPeriodPayouts.length} recibo(s) grales.
                    </span>
                  )}
                </div>
                {memberCellOutputs.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 text-center">
                    No hay salidas de piezas registradas para esta célula en {periodLabel}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {memberCellOutputs.map((o, oIdx) => {
                      const cl = clientMap.get(o.clientId);
                      const pieceInfo = o.contentId ? contentByIdMap.get(o.contentId) : undefined;
                      const outputTitle =
                        pieceInfo?.title || pieceInfo?.format || o.notes || 'Pieza liquidada';
                      return (
                        <div
                          key={`${o.id || 'out'}-${oIdx}`}
                          className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 truncate">
                              {outputTitle}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {cl?.fantasyName || cl?.name || o.clientId} · {o.month || o.completionDate}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-bold text-slate-900 tabular-nums">
                              {formatCurrency(Number(o.finalTeamPayment || 0))}
                            </div>
                            <span
                              className={`text-[10px] font-semibold ${
                                o.status === 'Pagado' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {o.status}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 2: Auditoría de Actividad y Ciclo de Vida del Contenido */}
          <div className="space-y-4 pt-2 border-t border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <Clock size={14} className="text-blue-600" />
                  Auditoría de Actividad y Ciclo de Vida del Contenido
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tiempos promedio por etapa, transiciones pieza por pieza y movimientos registrados en auditoría.
                </p>
              </div>

              {/* Scope switcher: Cell accounts vs All accounts */}
              <div className="inline-flex bg-white border border-slate-200 p-0.5 rounded-xl self-start">
                <button
                  type="button"
                  onClick={() => setAccountScope('cell')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    accountScope === 'cell'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cuentas de esta célula
                </button>
                <button
                  type="button"
                  onClick={() => setAccountScope('all')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    accountScope === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todas sus cuentas ({periodLabel})
                </button>
              </div>
            </div>

            {/* Lifecycle scope toggle (Assigned vs Audit Interventions) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <Layers size={14} className="text-blue-600 shrink-0" />
                <span>
                  Ciclo de Vida ({activePieces.length}{' '}
                  {activePieces.length === 1 ? 'pieza' : 'piezas'})
                </span>
              </div>

              {(assignedLifecycles.length > 0 || intervenedLifecycles.length > 0) && (
                <div className="inline-flex bg-white border border-slate-200 p-0.5 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setLifecycleMode('assigned')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      lifecycleMode === 'assigned'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Asignadas ({assignedLifecycles.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLifecycleMode('intervened')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      lifecycleMode === 'intervened'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Intervenciones en Auditoría ({intervenedLifecycles.length})
                  </button>
                </div>
              )}
            </div>

            {/* 5 Stage Average Cards (exact parity with AuditoriaActividadModule) */}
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

            {/* Status distribution */}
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

            {/* Piece-by-piece expandable lifecycle */}
            {activePieces.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-5 text-center text-xs text-slate-500">
                {loadingLogs
                  ? 'Cargando ciclo de vida y movimientos de auditoría...'
                  : `Sin piezas ${lifecycleMode === 'intervened' ? 'intervenidas' : 'asignadas'} para este filtro.`}
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center justify-between">
                  <span>Detalle por Pieza ({activePieces.length})</span>
                  <span>Toca una pieza para ver cada transición</span>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {activePieces.map((piece) => {
                    const isPieceOpen = expandedPieceId === piece.uid;
                    return (
                      <div key={piece.uid} className="text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPieceId(isPieceOpen ? null : piece.uid)
                          }
                          className="w-full px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2 hover:bg-slate-50/80 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900 truncate">
                                {piece.title}
                              </span>
                              <span className="text-[10px] text-slate-500 font-medium">
                                · {piece.format} · {piece.sprintLabel} · {piece.clientName}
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
                                      <span className="font-semibold text-slate-700">
                                        {st.status}
                                      </span>
                                      {(st.durationMs > 0 || st.isOngoing) && (
                                        <span className="text-slate-400">
                                          {' '}
                                          ({formatDurationLabel(st.durationMs)}
                                          {st.isOngoing ? '…' : ''})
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
                                ? `Total ${formatDurationLabel(piece.totalCycleMs)}`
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
                                      <span>{new Date(st.timestamp).toLocaleString()}</span>
                                      <span className="font-semibold text-slate-700">
                                        {st.isOngoing
                                          ? `${formatDurationLabel(st.durationMs)} (actual)`
                                          : st.durationMs > 0
                                            ? `Duración: ${formatDurationLabel(st.durationMs)}`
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
              </div>
            )}

            {/* Audit Log History executed by this member */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Shield size={13} className="text-blue-600" />
                  Movimientos en Auditoría de Actividad ({filteredMemberLogs.length})
                </div>
                <span className="text-[11px] text-slate-500">
                  {accountScope === 'cell' ? 'Cuentas de la célula' : 'Todas las cuentas'}
                </span>
              </div>

              {loadingLogs && !hasLoadedLogs ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Cargando movimientos de auditoría...
                </div>
              ) : filteredMemberLogs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No hay movimientos registrados por {memberName} para este filtro.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {filteredMemberLogs.map((log, logIdx) => {
                    const details = (log.details || {}) as Record<string, unknown>;
                    const parsedDate = log.timestamp ? new Date(log.timestamp) : null;
                    const formattedTime =
                      parsedDate && !Number.isNaN(parsedDate.getTime())
                        ? parsedDate.toLocaleString()
                        : 'Fecha desconocida';
                    const newValue = details.newValue ? String(details.newValue) : '';
                    const oldValue = details.oldValue ? String(details.oldValue) : '';
                    const note = details.note ? String(details.note) : '';
                    const statusLabel =
                      log.action === 'STATUS_CHANGE'
                        ? newValue
                          ? `Cambio Estado: ${oldValue || '---'} ➔ ${newValue}`
                          : note || 'Cambio de estado / Migración'
                        : log.action === 'CREATE'
                          ? 'Pieza de contenido creada'
                          : log.action || 'Movimiento';
                    const matchedClient = log.clientId ? clientMap.get(log.clientId) : null;

                    return (
                      <div
                        key={`${log.id || 'log'}-${logIdx}`}
                        className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900">{statusLabel}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            Contenido:{' '}
                            <span className="font-semibold text-slate-700">
                              {log.targetName || log.targetId || '---'}
                            </span>
                            {(matchedClient || log.clientId) && (
                              <span>
                                {' '}
                                · {matchedClient?.fantasyName || matchedClient?.name || log.clientId}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums shrink-0">
                          {formattedTime}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
