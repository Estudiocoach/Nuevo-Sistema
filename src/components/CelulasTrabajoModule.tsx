import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  DollarSign,
  Edit3,
  Film,
  History,
  Layers,
  Lock,
  Palette,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell as RechartsCell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import {
  Campaign,
  CalendarContent,
  Client,
  ClientAgreement,
  Contact,
  ElementValue,
  FinancialService,
  LandingLead,
  OrganicFollow,
  Property,
  Quarter,
  SingleClientOrder,
  TeamOutput,
  TeamPayout,
  User,
  WorkCell,
  WorkCellHistoryEvent,
  WorkCellMonthlySnapshot,
  WorkCellRoleSlots,
} from '../types';
import { matchesCampaignClient } from '../lib/campaignUtils';
import {
  MemberSheetSummaryData,
  WorkCellMemberModal,
} from './WorkCellMemberModal';

export interface CelulasTrabajoModuleProps {
  workCells: WorkCell[];
  clients: Client[];
  users: User[];
  campaigns: Campaign[];
  agreements: ClientAgreement[];
  outputs: TeamOutput[];
  payouts: TeamPayout[];
  services: FinancialService[];
  elementValues: ElementValue[];
  singleClientOrders: SingleClientOrder[];
  properties: Property[];
  leads: LandingLead[];
  organicFollows: OrganicFollow[];
  contacts: Contact[];
  activeQuarter: Quarter;
  canEdit: boolean;
  onSaveCell: (cell: WorkCell, syncClientUsers: boolean) => Promise<void>;
  onDeleteCell: (cellId: string) => Promise<void>;
}

type CellRoleKey = 'designerIds' | 'editorIds' | 'cmIds' | 'directorIds';
type PeriodMode = 'month' | 'quarter' | 'annual';
type SortKey = 'revenue' | 'cost' | 'margin' | 'marginPct' | 'deliveryRate' | 'clients';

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

const ROLE_CONFIG: {
  key: CellRoleKey;
  label: string;
  shortLabel: string;
  roleMatches: string[];
  accentText: string;
  accentBg: string;
  icon: React.ReactNode;
}[] = [
  {
    key: 'designerIds',
    label: 'Diseñador',
    shortLabel: 'Diseño',
    roleMatches: ['designer', 'diseñador', 'disenador', 'diseño'],
    accentText: 'text-purple-700',
    accentBg: 'bg-purple-50 border-purple-200',
    icon: <Palette size={14} />,
  },
  {
    key: 'editorIds',
    label: 'Editor',
    shortLabel: 'Edición',
    roleMatches: ['editor', 'edicion', 'edición'],
    accentText: 'text-blue-700',
    accentBg: 'bg-blue-50 border-blue-200',
    icon: <Film size={14} />,
  },
  {
    key: 'cmIds',
    label: 'Community Manager',
    shortLabel: 'CM',
    roleMatches: ['cm', 'community manager', 'community'],
    accentText: 'text-amber-700',
    accentBg: 'bg-amber-50 border-amber-200',
    icon: <Send size={14} />,
  },
  {
    key: 'directorIds',
    label: 'Director Creativo',
    shortLabel: 'Dir. Creativo',
    roleMatches: ['director', 'director creativo'],
    accentText: 'text-orange-700',
    accentBg: 'bg-orange-50 border-orange-200',
    icon: <Sparkles size={14} />,
  },
];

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

const formatCompactNumber = (n: number): string => {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
};

const getQuarterForMonth = (monthName: string): Quarter => {
  const norm = normalizeText(monthName);
  for (const q of ['Q1', 'Q2', 'Q3', 'Q4'] as Quarter[]) {
    if (QUARTER_MONTHS[q].some((m) => normalizeText(m) === norm)) return q;
  }
  return 'Q1';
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

const matchUserToCellRole = (user: User): CellRoleKey | null => {
  const normRole = normalizeText(user.role);
  for (const cfg of ROLE_CONFIG) {
    if (cfg.roleMatches.some((m) => normalizeText(m) === normRole)) {
      return cfg.key;
    }
  }
  return null;
};

const getRoleLabelForKey = (key: CellRoleKey): string =>
  ROLE_CONFIG.find((c) => c.key === key)?.shortLabel || key;

const flattenRoleSlots = (slots: WorkCellRoleSlots): string[] =>
  Array.from(
    new Set([
      ...(slots.designerIds || []),
      ...(slots.editorIds || []),
      ...(slots.cmIds || []),
      ...(slots.directorIds || []),
    ].filter(Boolean))
  );

const EMPTY_ROLE_SLOTS: WorkCellRoleSlots = {
  designerIds: [],
  editorIds: [],
  cmIds: [],
  directorIds: [],
};

const getMonthIndex = (monthName?: string): number => {
  if (!monthName) return -1;
  const norm = normalizeText(monthName);
  return ALL_MONTHS.findIndex((m) => normalizeText(m) === norm);
};

const getMemberRoleLabelsFromSlots = (
  slots: WorkCellRoleSlots | undefined,
  memberId: string,
  user?: User | null
): string => {
  const labels: string[] = [];
  if (slots?.designerIds?.includes(memberId)) labels.push('Diseño');
  if (slots?.editorIds?.includes(memberId)) labels.push('Edición');
  if (slots?.cmIds?.includes(memberId)) labels.push('CM');
  if (slots?.directorIds?.includes(memberId)) labels.push('Dir. Creativo');
  if (labels.length === 0 && user) {
    const inferred = matchUserToCellRole(user);
    if (inferred) labels.push(getRoleLabelForKey(inferred));
  }
  return labels.join(' · ');
};

interface ResolvedMonthCellState {
  month: string;
  inValidityRange: boolean;
  isFrozen: boolean;
  snapshot: WorkCellMonthlySnapshot | null;
  clientIds: string[];
  memberIds: string[];
  roleSlots: WorkCellRoleSlots;
}

const resolveCellStateForMonth = (cell: WorkCell, monthName: string): ResolvedMonthCellState => {
  const snap = cell.monthlySnapshots?.[monthName] || null;
  const currentSlots: WorkCellRoleSlots = cell.roleSlots || EMPTY_ROLE_SLOTS;
  const currentMembers = Array.from(
    new Set([...(cell.memberIds || []), ...flattenRoleSlots(currentSlots)].filter(Boolean))
  );
  const currentClients = Array.from(new Set((cell.clientIds || []).filter(Boolean)));

  if (snap) {
    const snapSlots = snap.roleSlots || currentSlots;
    const snapMembers = Array.from(
      new Set([...(snap.memberIds || []), ...flattenRoleSlots(snapSlots)].filter(Boolean))
    );
    const snapClients = Array.from(new Set((snap.clientIds || []).filter(Boolean)));
    return {
      month: monthName,
      inValidityRange: true,
      isFrozen: true,
      snapshot: snap,
      clientIds: snapClients,
      memberIds: snapMembers,
      roleSlots: snapSlots,
    };
  }

  const targetIdx = getMonthIndex(monthName);
  const effectiveIdx = cell.effectiveFromMonth ? getMonthIndex(cell.effectiveFromMonth) : 0;

  if (effectiveIdx > 0 && targetIdx >= 0 && targetIdx < effectiveIdx) {
    return {
      month: monthName,
      inValidityRange: false,
      isFrozen: false,
      snapshot: null,
      clientIds: [],
      memberIds: [],
      roleSlots: EMPTY_ROLE_SLOTS,
    };
  }

  // If there are frozen snapshots after targetIdx (and none at targetIdx), check nearest earlier snapshot
  const snapshotEntries = Object.values(cell.monthlySnapshots || {}) as WorkCellMonthlySnapshot[];
  const laterSnapshots = snapshotEntries.filter((s) => {
    const idx = getMonthIndex(s.month);
    return idx > targetIdx;
  });
  if (laterSnapshots.length > 0) {
    const earlierSnapshots = snapshotEntries
      .map((s) => ({ snap: s, idx: getMonthIndex(s.month) }))
      .filter((item) => item.idx >= 0 && item.idx < targetIdx)
      .sort((a, b) => b.idx - a.idx);
    if (earlierSnapshots.length > 0) {
      const nearest = earlierSnapshots[0].snap;
      const snapSlots = nearest.roleSlots || currentSlots;
      return {
        month: monthName,
        inValidityRange: true,
        isFrozen: false,
        snapshot: null,
        clientIds: Array.from(new Set((nearest.clientIds || []).filter(Boolean))),
        memberIds: Array.from(
          new Set([...(nearest.memberIds || []), ...flattenRoleSlots(snapSlots)].filter(Boolean))
        ),
        roleSlots: snapSlots,
      };
    }
  }

  return {
    month: monthName,
    inValidityRange: true,
    isFrozen: false,
    snapshot: null,
    clientIds: currentClients,
    memberIds: currentMembers,
    roleSlots: currentSlots,
  };
};

interface MemberAnalytics {
  memberId: string;
  user: User | null;
  roleKeys: CellRoleKey[];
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

interface ClientCellAnalytics {
  client: Client | null;
  clientId: string;
  activeMonths: string[];
  hasAgreement: boolean;
  agreementRevenue: number;
  singleOrderRevenue: number;
  totalRevenue: number;
  collectedRevenue: number;
  pendingRevenue: number;
  directPaidCost: number;
  pendingPieceCost: number;
  proratedCellFixedCost: number;
  totalCost: number;
  netMargin: number;
  marginPct: number;
  totalPieces: number;
  completedPieces: number;
  publishedPieces: number;
  deliveryRatePct: number;
  organicViews: number;
  organicInteractions: number;
  leadsCount: number;
  propertiesCount: number;
  isSharedWithOtherCells: boolean;
}

interface MonthlyCellBreakdown {
  month: string;
  inValidityRange: boolean;
  isFrozen: boolean;
  snapshot: WorkCellMonthlySnapshot | null;
  clientIds: string[];
  memberIds: string[];
  roleSlots: WorkCellRoleSlots;
  billedRevenue: number;
  liveBilledRevenue: number;
  collectedRevenue: number;
  pendingRevenue: number;
  directPaidCost: number;
  fixedAndSharedCost: number;
  teamCost: number;
  netMargin: number;
  clientRevenues: Record<string, number>;
}

interface CellAnalytics {
  cell: WorkCell;
  members: MemberAnalytics[];
  clientRows: ClientCellAnalytics[];
  monthlyBreakdown: MonthlyCellBreakdown[];
  historyEvents: WorkCellHistoryEvent[];
  missingMemberIds: string[];
  missingClientIds: string[];
  vacantRoles: string[];
  overlappingClients: { clientId: string; clientName: string; otherCellNames: string[] }[];
  clientsWithoutRevenue: string[];
  membersWithoutCostData: string[];
  agreementRevenue: number;
  singleOrderRevenue: number;
  totalRevenue: number;
  collectedRevenue: number;
  pendingRevenue: number;
  directPaidCost: number;
  pendingPieceCost: number;
  fixedAndSharedCost: number;
  totalCost: number;
  netMargin: number;
  marginPct: number;
  roiPct: number;
  returnPerDollar: number;
  costToRevenuePct: number;
  totalPieces: number;
  completedPieces: number;
  publishedPieces: number;
  reworkPieces: number;
  deliveryRatePct: number;
  reworkRatePct: number;
  avgCycleDays: number | null;
  organicViews: number;
  organicInteractions: number;
  organicSaves: number;
  engagementRatePct: number;
  organicFollowsTotal: number;
  organicFollowsEngaged: number;
  leadsCount: number;
  crmContactsCount: number;
  propertiesCount: number;
  soldOrReservedProperties: number;
}

export const CelulasTrabajoModule: React.FC<CelulasTrabajoModuleProps> = ({
  workCells,
  clients,
  users,
  campaigns,
  agreements,
  outputs,
  payouts,
  services,
  elementValues,
  singleClientOrders,
  properties,
  leads,
  organicFollows,
  contacts,
  activeQuarter,
  canEdit,
  onSaveCell,
  onDeleteCell,
}) => {
  const [periodMode, setPeriodMode] = useState<PeriodMode>('quarter');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    ALL_MONTHS[new Date().getMonth()] || 'Abril'
  );
  const [selectedQuarter, setSelectedQuarter] = useState<Quarter>(activeQuarter);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all'>('active');
  const [sortKey, setSortKey] = useState<SortKey>('margin');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedCellId, setExpandedCellId] = useState<string | null>(null);
  const [detailTabByCell, setDetailTabByCell] = useState<
    Record<string, 'team' | 'clients' | 'history'>
  >({});
  const [memberSheetTarget, setMemberSheetTarget] = useState<{
    cellId: string;
    memberId: string;
  } | null>(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCellId, setEditingCellId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formStatus, setFormStatus] = useState<'Activa' | 'Inactiva'>('Activa');
  const [formEffectiveMonth, setFormEffectiveMonth] = useState<string>(
    ALL_MONTHS[new Date().getMonth()] || 'Abril'
  );
  const [formMovementNote, setFormMovementNote] = useState('');
  const [formRoleSlots, setFormRoleSlots] = useState<WorkCellRoleSlots>({
    designerIds: [],
    editorIds: [],
    cmIds: [],
    directorIds: [],
  });
  const [formClientIds, setFormClientIds] = useState<string[]>([]);
  const [formMemberCosts, setFormMemberCosts] = useState<Record<string, string>>({});
  const [formTargetRevenue, setFormTargetRevenue] = useState('');
  const [formTargetMargin, setFormTargetMargin] = useState('');
  const [formTargetDelivery, setFormTargetDelivery] = useState('');
  const [syncClientUsers, setSyncClientUsers] = useState(true);
  const [clientPickerSearch, setClientPickerSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [savingSnapshotKey, setSavingSnapshotKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const periodMonths = useMemo(() => {
    if (periodMode === 'month') return [selectedMonth];
    if (periodMode === 'quarter') return QUARTER_MONTHS[selectedQuarter];
    return ALL_MONTHS;
  }, [periodMode, selectedMonth, selectedQuarter]);

  const periodQuarters = useMemo<Quarter[]>(() => {
    if (periodMode === 'month') return [getQuarterForMonth(selectedMonth)];
    if (periodMode === 'quarter') return [selectedQuarter];
    return ['Q1', 'Q2', 'Q3', 'Q4'];
  }, [periodMode, selectedMonth, selectedQuarter]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'month') return `${selectedMonth} (${getQuarterForMonth(selectedMonth)})`;
    if (periodMode === 'quarter') return `Trimestre ${selectedQuarter}`;
    return 'Año Completo (Q1–Q4)';
  }, [periodMode, selectedMonth, selectedQuarter]);

  const periodMonthsCount = periodMonths.length;

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const serviceMap = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);

  const usersByCellRole = useMemo(() => {
    const grouped: Record<CellRoleKey, User[]> = {
      designerIds: [],
      editorIds: [],
      cmIds: [],
      directorIds: [],
    };
    users.forEach((u) => {
      const roleKey = matchUserToCellRole(u);
      if (roleKey) grouped[roleKey].push(u);
    });
    (Object.keys(grouped) as CellRoleKey[]).forEach((k) => {
      grouped[k].sort((a, b) => (a.name || a.email || '').localeCompare(b.name || b.email || ''));
    });
    return grouped;
  }, [users]);

  const findTariffAmount = useMemo(() => {
    return (piece?: CalendarContent | null, serviceId?: string): number => {
      if (piece?.elementValueId) {
        const byId = elementValues.find((ev) => ev.id === piece.elementValueId);
        if (byId) return Number(byId.value || 0);
      }
      if (serviceId) {
        const bySrv = elementValues.find((ev) => ev.id === serviceId);
        if (bySrv) return Number(bySrv.value || 0);
      }
      const fmt = normalizeText(piece?.format);
      if (fmt) {
        const exact = elementValues.find((ev) => normalizeText(ev.name) === fmt);
        if (exact) return Number(exact.value || 0);
        if (fmt === 'youtube' || fmt === 'video horizontal') {
          const ytMatch = elementValues.find((ev) => {
            const n = normalizeText(ev.name);
            return (
              n.includes('youtube') ||
              n.includes('yt') ||
              n.includes('video horizontal') ||
              n.includes('video largo')
            );
          });
          if (ytMatch) return Number(ytMatch.value || 0);
        }
        const partial = elementValues.find((ev) => {
          const n = normalizeText(ev.name);
          return n && (n.includes(fmt) || fmt.includes(n));
        });
        if (partial) return Number(partial.value || 0);
      }
      return 0;
    };
  }, [elementValues]);

  // Active cells membership & client overlap index (current + month-by-month)
  const activeCells = useMemo(
    () => workCells.filter((c) => c.status === 'Activa'),
    [workCells]
  );

  // Per-month active cell state map across all 12 months (honoring monthlySnapshots & effectiveFromMonth)
  const monthActiveCellStateIndex = useMemo(() => {
    const byMonth = new Map<
      string,
      {
        statesByCellId: Map<string, ResolvedMonthCellState>;
        clientCells: Map<string, WorkCell[]>;
        memberCells: Map<string, WorkCell[]>;
      }
    >();

    ALL_MONTHS.forEach((monthName) => {
      const statesByCellId = new Map<string, ResolvedMonthCellState>();
      const clientCells = new Map<string, WorkCell[]>();
      const memberCells = new Map<string, WorkCell[]>();

      activeCells.forEach((cell) => {
        const state = resolveCellStateForMonth(cell, monthName);
        statesByCellId.set(cell.id, state);
        if (!state.inValidityRange) return;

        state.clientIds.forEach((cid) => {
          const list = clientCells.get(cid) || [];
          list.push(cell);
          clientCells.set(cid, list);
        });
        state.memberIds.forEach((mid) => {
          const list = memberCells.get(mid) || [];
          list.push(cell);
          memberCells.set(mid, list);
        });
      });

      byMonth.set(monthName, { statesByCellId, clientCells, memberCells });
    });

    return byMonth;
  }, [activeCells]);

  // Current assignment index (used in modal overlap badges and unassigned pills)
  const clientCellMap = useMemo(() => {
    const map = new Map<string, WorkCell[]>();
    activeCells.forEach((cell) => {
      (cell.clientIds || []).forEach((cid) => {
        const list = map.get(cid) || [];
        list.push(cell);
        map.set(cid, list);
      });
    });
    return map;
  }, [activeCells]);

  const memberActiveCellsMap = useMemo(() => {
    const map = new Map<string, WorkCell[]>();
    activeCells.forEach((cell) => {
      const mIds = cell.memberIds?.length ? cell.memberIds : flattenRoleSlots(cell.roleSlots);
      Array.from(new Set(mIds)).forEach((mid) => {
        const list = map.get(mid) || [];
        list.push(cell);
        map.set(mid, list);
      });
    });
    return map;
  }, [activeCells]);

  // Helper: does an output / payout / order match the selected period months?
  const isMonthInPeriod = useMemo(() => {
    const normMonths = periodMonths.map((m) => normalizeText(m));
    return (rawMonth?: string): boolean => {
      if (!rawMonth) return false;
      const norm = normalizeText(rawMonth);
      return normMonths.some((m) => norm === m || norm.includes(m));
    };
  }, [periodMonths]);

  // Compute each member's non-piece payout pool per month across ALL_MONTHS
  const memberMonthlyNonPieceCostMap = useMemo(() => {
    const byMonth = new Map<string, Map<string, number>>();

    const allMemberIds = Array.from(
      new Set([
        ...users.map((u) => u.id),
        ...workCells.flatMap((c) => c.memberIds || []),
        ...payouts.map((p) => p.memberId),
      ])
    );

    ALL_MONTHS.forEach((monthName) => {
      const normMonth = normalizeText(monthName);
      const monthMap = new Map<string, number>();

      allMemberIds.forEach((memberId) => {
        let totalNonPiece = 0;

        const memberMonthPaidOutputs = outputs
          .filter(
            (o) =>
              o.memberId === memberId &&
              o.status === 'Pagado' &&
              normalizeText(o.month || '').includes(normMonth)
          )
          .reduce((acc, o) => acc + Number(o.finalTeamPayment || 0), 0);

        const monthPayouts = payouts.filter(
          (p) => p.memberId === memberId && normalizeText(p.month || '').includes(normMonth)
        );

        monthPayouts.forEach((payout) => {
          const extrasTotal = (payout.extraServices || []).reduce((acc, es) => {
            const srv = serviceMap.get(es.serviceId);
            const unitCost = Number(srv?.cost ?? srv?.basePrice ?? 0);
            return acc + unitCost * Number(es.quantity || 0);
          }, 0);
          const mobility = Number(payout.mobilityAmount || 0);
          const bonus = Number(payout.bonusAmount || 0);
          const declaredFinal = Number(payout.finalAmount || 0);
          const baseSalaryExplicit = Number(payout.baseSalary || 0);

          const residualFromFinal = Math.max(0, declaredFinal - memberMonthPaidOutputs);
          const explicitAddons = extrasTotal + mobility + bonus;
          const nonPieceThisPayout = Math.max(residualFromFinal, explicitAddons, 0);

          if (declaredFinal === 0 && baseSalaryExplicit > memberMonthPaidOutputs) {
            totalNonPiece += baseSalaryExplicit - memberMonthPaidOutputs + explicitAddons;
          } else {
            totalNonPiece += nonPieceThisPayout;
          }
        });

        monthMap.set(memberId, totalNonPiece);
      });

      byMonth.set(monthName, monthMap);
    });

    return byMonth;
  }, [users, workCells, payouts, outputs, serviceMap]);

  // Helper: compute exact live financial breakdown for any cell composition in a given month
  const computeMonthBreakdownForCell = useMemo(() => {
    return (cell: WorkCell, monthName: string): MonthlyCellBreakdown => {
      const state = resolveCellStateForMonth(cell, monthName);
      const monthQuarter = getQuarterForMonth(monthName);
      const normMonth = normalizeText(monthName);
      const monthIdx = monthActiveCellStateIndex.get(monthName);
      const monthNonPieceMap = memberMonthlyNonPieceCostMap.get(monthName);

      if (!state.inValidityRange) {
        return {
          month: monthName,
          inValidityRange: false,
          isFrozen: false,
          snapshot: null,
          clientIds: [],
          memberIds: [],
          roleSlots: EMPTY_ROLE_SLOTS,
          billedRevenue: 0,
          liveBilledRevenue: 0,
          collectedRevenue: 0,
          pendingRevenue: 0,
          directPaidCost: 0,
          fixedAndSharedCost: 0,
          teamCost: 0,
          netMargin: 0,
          clientRevenues: {},
        };
      }

      const mClientSet = new Set(state.clientIds);
      const mMemberSet = new Set(state.memberIds);

      const clientRevenues: Record<string, number> = {};
      let liveBilledRevenue = 0;
      let liveCollectedRevenue = 0;
      let livePendingRevenue = 0;

      state.clientIds.forEach((clientId) => {
        const client = clientMap.get(clientId) || null;
        let rev = 0;
        let coll = 0;
        let pend = 0;

        agreements
          .filter((a) => a.clientId === clientId)
          .forEach((agg) => {
            const matchedMonthKey = Object.keys(agg.monthlyFees || {}).find(
              (k) => normalizeText(k) === normMonth
            );
            const rawFee = matchedMonthKey ? Number(agg.monthlyFees[matchedMonthKey] || 0) : 0;
            if (rawFee <= 0) return;
            const discount = Number(agg.discount || 0);
            const netFee = rawFee - (rawFee * discount) / 100;
            rev += netFee;

            const statusKey = Object.keys(agg.paymentStatus || {}).find(
              (k) => normalizeText(k) === normMonth
            );
            const payStatus = statusKey ? agg.paymentStatus[statusKey] : 'Pendiente';
            if (payStatus === 'Pagado') coll += netFee;
            else pend += netFee;
          });

        singleClientOrders
          .filter((o) => {
            const matchClient =
              o.clientId === clientId ||
              (client?.name && normalizeText(o.clientName) === normalizeText(client.name));
            if (!matchClient) return false;
            const matchM = normalizeText(o.month) === normMonth;
            const matchQ = !o.quarter || o.quarter === monthQuarter;
            return matchM && matchQ;
          })
          .forEach((o) => {
            const amt = Number(o.totalAmount || 0);
            rev += amt;
            if (o.status === 'Pagado') coll += amt;
            else pend += amt;
          });

        clientRevenues[clientId] = rev;
        liveBilledRevenue += rev;
        liveCollectedRevenue += coll;
        livePendingRevenue += pend;
      });

      const directPaidCost = outputs
        .filter(
          (o) =>
            o.status === 'Pagado' &&
            mClientSet.has(o.clientId) &&
            mMemberSet.has(o.memberId) &&
            normalizeText(o.month || '').includes(normMonth)
        )
        .reduce((acc, o) => acc + Number(o.finalTeamPayment || 0), 0);

      let fixedAndSharedCost = 0;
      state.memberIds.forEach((mid) => {
        let prorationShare = 1;
        if (cell.status === 'Activa' && monthIdx) {
          const activeCellsForMember = monthIdx.memberCells.get(mid) || [];
          if (activeCellsForMember.length > 1) {
            const totalClientsAcross = activeCellsForMember.reduce((sum, ac) => {
              const acState = monthIdx.statesByCellId.get(ac.id);
              return sum + (acState ? acState.clientIds.length : 0);
            }, 0);
            prorationShare =
              totalClientsAcross > 0
                ? state.clientIds.length / totalClientsAcross
                : 1 / activeCellsForMember.length;
          }
        } else if (cell.status !== 'Activa' && !state.isFrozen) {
          prorationShare = 0;
        }

        const totalAgencyNonPiece = monthNonPieceMap?.get(mid) || 0;
        const manualMonthly = Number(cell.memberMonthlyCosts?.[mid] || 0);
        fixedAndSharedCost += totalAgencyNonPiece * prorationShare + manualMonthly;
      });

      const liveTeamCost = directPaidCost + fixedAndSharedCost;

      // If frozen snapshot exists and live agreements were removed later (e.g. churn/archive), preserve stored historical billing/cost
      const snap = state.snapshot;
      const billedRevenue =
        snap && liveBilledRevenue === 0 && snap.billedRevenue > 0
          ? snap.billedRevenue
          : liveBilledRevenue;
      const collectedRevenue =
        snap && liveBilledRevenue === 0 && snap.billedRevenue > 0
          ? snap.collectedRevenue
          : liveCollectedRevenue;
      const pendingRevenue = Math.max(0, billedRevenue - collectedRevenue);
      const teamCost =
        snap && liveTeamCost === 0 && Number(snap.teamCost || 0) > 0
          ? Number(snap.teamCost || 0)
          : liveTeamCost;
      const resolvedClientRevenues =
        snap && liveBilledRevenue === 0 && snap.clientRevenues
          ? snap.clientRevenues
          : clientRevenues;

      return {
        month: monthName,
        inValidityRange: true,
        isFrozen: state.isFrozen,
        snapshot: snap,
        clientIds: state.clientIds,
        memberIds: state.memberIds,
        roleSlots: state.roleSlots,
        billedRevenue,
        liveBilledRevenue,
        collectedRevenue,
        pendingRevenue,
        directPaidCost,
        fixedAndSharedCost,
        teamCost,
        netMargin: billedRevenue - teamCost,
        clientRevenues: resolvedClientRevenues,
      };
    };
  }, [
    monthActiveCellStateIndex,
    memberMonthlyNonPieceCostMap,
    clientMap,
    agreements,
    singleClientOrders,
    outputs,
  ]);

  // Core analytics computation per WorkCell (evaluating month-by-month across periodMonths)
  const cellAnalyticsList = useMemo<CellAnalytics[]>(() => {
    const normPeriodQuarters = new Set(periodQuarters);

    return workCells.map((cell) => {
      // Full 12-month historical & live breakdown for Historial y Facturación tab
      const monthlyBreakdown = ALL_MONTHS.map((m) => computeMonthBreakdownForCell(cell, m));
      const periodBreakdowns = monthlyBreakdown.filter((mb) =>
        periodMonths.some((pm) => normalizeText(pm) === normalizeText(mb.month))
      );

      // Build month-by-month maps of active members & clients in periodMonths
      const memberMonthsActiveMap = new Map<string, string[]>();
      const clientMonthsActiveMap = new Map<string, string[]>();
      const activeMonthStateMap = new Map<string, MonthlyCellBreakdown>();

      periodBreakdowns.forEach((mb) => {
        if (!mb.inValidityRange) return;
        activeMonthStateMap.set(mb.month, mb);
        mb.memberIds.forEach((mid) => {
          const list = memberMonthsActiveMap.get(mid) || [];
          list.push(mb.month);
          memberMonthsActiveMap.set(mid, list);
        });
        mb.clientIds.forEach((cid) => {
          const list = clientMonthsActiveMap.get(cid) || [];
          list.push(mb.month);
          clientMonthsActiveMap.set(cid, list);
        });
      });

      const currentSlots: WorkCellRoleSlots = cell.roleSlots || EMPTY_ROLE_SLOTS;
      const currentMembers = Array.from(
        new Set([...(cell.memberIds || []), ...flattenRoleSlots(currentSlots)].filter(Boolean))
      );

      // Union of members/clients present during the selected period (falling back to current config if period has 0 valid months)
      const periodMemberIds = Array.from(memberMonthsActiveMap.keys());
      const uniqueMemberIds = periodMemberIds.length > 0 ? periodMemberIds : currentMembers;
      const uniqueClientIds = Array.from(clientMonthsActiveMap.keys());

      const missingMemberIds = uniqueMemberIds.filter((id) => !userMap.has(id));
      const missingClientIds = uniqueClientIds.filter((id) => !clientMap.has(id));

      const vacantRoles = ROLE_CONFIG.filter((rc) => (currentSlots[rc.key] || []).length === 0).map(
        (rc) => rc.label
      );

      // Check overlapping clients only in months where both cells simultaneously hold the same client
      const overlappingClients: { clientId: string; clientName: string; otherCellNames: string[] }[] =
        [];
      if (cell.status === 'Activa') {
        uniqueClientIds.forEach((cid) => {
          const activeMonthsForClient = clientMonthsActiveMap.get(cid) || [];
          const otherCellNamesSet = new Set<string>();
          activeMonthsForClient.forEach((mName) => {
            const monthIdx = monthActiveCellStateIndex.get(mName);
            const cellsWithClient = monthIdx?.clientCells.get(cid) || [];
            cellsWithClient
              .filter((other) => other.id !== cell.id)
              .forEach((other) => otherCellNamesSet.add(other.name));
          });
          if (otherCellNamesSet.size > 0) {
            const clientObj = clientMap.get(cid);
            overlappingClients.push({
              clientId: cid,
              clientName: clientObj?.name || cid,
              otherCellNames: Array.from(otherCellNamesSet),
            });
          }
        });
      }

      // Helper: was client `cid` active in this cell during a specific month `mName` (or quarter fallback)?
      const isClientActiveInMonthOrQuarter = (
        cid: string,
        quarter: Quarter,
        explicitMonth: string | null
      ): boolean => {
        if (explicitMonth) {
          const mb = activeMonthStateMap.get(explicitMonth);
          return !!mb && mb.clientIds.includes(cid);
        }
        const qMonths = QUARTER_MONTHS[quarter] || [];
        return qMonths.some((qm) => {
          const mb = activeMonthStateMap.get(qm);
          return !!mb && mb.clientIds.includes(cid);
        });
      };

      // Campaigns belonging to clients active in this cell during period quarters
      const cellCampaigns = campaigns.filter(
        (camp) =>
          normPeriodQuarters.has(camp.quarter) &&
          uniqueClientIds.some((cid) => {
            if (!isClientActiveInMonthOrQuarter(cid, camp.quarter, null)) return false;
            const clientObj = clientMap.get(cid);
            return matchesCampaignClient(camp, cid, clients, clientObj);
          })
      );

      const resolveCampaignClientId = (camp: Campaign): string | null => {
        const exact = uniqueClientIds.find((cid) => cid === camp.clientId);
        if (exact) return exact;
        return (
          uniqueClientIds.find((cid) => {
            const clientObj = clientMap.get(cid);
            return matchesCampaignClient(camp, cid, clients, clientObj);
          }) || null
        );
      };

      interface EnrichedContent {
        content: CalendarContent;
        clientId: string;
        quarter: Quarter;
        resolvedMonth: string | null;
      }

      const cellContents: EnrichedContent[] = [];
      let storyViews = 0;
      let storyInteractions = 0;
      let storySaves = 0;

      cellCampaigns.forEach((camp) => {
        const matchedCid = resolveCampaignClientId(camp);
        if (!matchedCid) return;

        (camp.sprints || []).forEach((sprint) => {
          (sprint.storyProposals || []).forEach((story) => {
            if (story.metrics) {
              storyViews += Number(story.metrics.views || story.metrics.storiesViews || 0);
              storyInteractions += Number(
                story.metrics.interactions ||
                  (story.metrics.likes || 0) +
                    (story.metrics.comments || 0) +
                    (story.metrics.shares || 0) +
                    (story.metrics.storiesReplies || 0)
              );
              storySaves += Number(story.metrics.saves || 0);
            }
          });

          (sprint.weeks || []).forEach((week) => {
            (week.storyProposals || []).forEach((story) => {
              if (story.metrics) {
                storyViews += Number(story.metrics.views || story.metrics.storiesViews || 0);
                storyInteractions += Number(
                  story.metrics.interactions ||
                    (story.metrics.likes || 0) +
                      (story.metrics.comments || 0) +
                      (story.metrics.shares || 0)
                );
                storySaves += Number(story.metrics.saves || 0);
              }
            });

            (week.contents || []).forEach((content) => {
              const contentMonth =
                getMonthNameFromDateStr(content.publishDate) ||
                getMonthNameFromDateStr(content.deliveryDate);
              if (periodMode === 'month') {
                if (contentMonth && normalizeText(contentMonth) !== normalizeText(selectedMonth)) {
                  return;
                }
              }
              // Verify client belonged to cell in content's month (if dated) or quarter
              if (!isClientActiveInMonthOrQuarter(matchedCid, camp.quarter, contentMonth)) {
                return;
              }
              cellContents.push({
                content,
                clientId: matchedCid,
                quarter: camp.quarter,
                resolvedMonth: contentMonth,
              });
            });
          });
        });
      });

      // Helper: match an output record to one of the active period months where both member & client belonged to the cell
      const matchOutputToActiveCellMonth = (o: TeamOutput): MonthlyCellBreakdown | null => {
        const normOMonth = normalizeText(o.month || '');
        if (!normOMonth) return null;
        for (const mb of periodBreakdowns) {
          if (!mb.inValidityRange) continue;
          const mNorm = normalizeText(mb.month);
          if (normOMonth === mNorm || normOMonth.includes(mNorm)) {
            if (mb.clientIds.includes(o.clientId) && mb.memberIds.includes(o.memberId)) {
              return mb;
            }
            return null;
          }
        }
        return null;
      };

      const paidOutputContentIds = new Set(
        outputs
          .filter((o) => o.status === 'Pagado' && matchOutputToActiveCellMonth(o) !== null)
          .map((o) => o.contentId)
          .filter(Boolean)
      );

      // Member Breakdown (evaluated month-by-month)
      const membersAnalytics: MemberAnalytics[] = uniqueMemberIds.map((memberId) => {
        const user = userMap.get(memberId) || null;
        const memberActiveMonths = memberMonthsActiveMap.get(memberId) || [];

        const roleKeySet = new Set<CellRoleKey>();
        memberActiveMonths.forEach((mName) => {
          const mb = activeMonthStateMap.get(mName);
          const slots = mb?.roleSlots || currentSlots;
          if (slots.designerIds?.includes(memberId)) roleKeySet.add('designerIds');
          if (slots.editorIds?.includes(memberId)) roleKeySet.add('editorIds');
          if (slots.cmIds?.includes(memberId)) roleKeySet.add('cmIds');
          if (slots.directorIds?.includes(memberId)) roleKeySet.add('directorIds');
        });
        if (roleKeySet.size === 0) {
          if (currentSlots.designerIds?.includes(memberId)) roleKeySet.add('designerIds');
          if (currentSlots.editorIds?.includes(memberId)) roleKeySet.add('editorIds');
          if (currentSlots.cmIds?.includes(memberId)) roleKeySet.add('cmIds');
          if (currentSlots.directorIds?.includes(memberId)) roleKeySet.add('directorIds');
        }
        if (roleKeySet.size === 0 && user) {
          const inferred = matchUserToCellRole(user);
          if (inferred) roleKeySet.add(inferred);
        }
        const roleKeys = Array.from(roleKeySet);

        let proratedPayoutFixedCost = 0;
        let manualMonthlyFixedTotal = 0;
        let maxOtherCellsCount = 1;
        let latestProrationShare = cell.status === 'Activa' ? 1 : 0;

        memberActiveMonths.forEach((mName) => {
          const monthIdx = monthActiveCellStateIndex.get(mName);
          const mb = activeMonthStateMap.get(mName);
          if (!mb) return;

          let prorationShare = 1;
          if (cell.status === 'Activa' && monthIdx) {
            const activeCellsForMember = monthIdx.memberCells.get(memberId) || [];
            if (activeCellsForMember.length > maxOtherCellsCount) {
              maxOtherCellsCount = activeCellsForMember.length;
            }
            if (activeCellsForMember.length > 1) {
              const totalClientsAcross = activeCellsForMember.reduce((sum, ac) => {
                const acState = monthIdx.statesByCellId.get(ac.id);
                return sum + (acState ? acState.clientIds.length : 0);
              }, 0);
              prorationShare =
                totalClientsAcross > 0
                  ? mb.clientIds.length / totalClientsAcross
                  : 1 / activeCellsForMember.length;
            }
          } else if (cell.status !== 'Activa' && !mb.isFrozen) {
            prorationShare = 0;
          }

          latestProrationShare = prorationShare;
          const totalAgencyNonPiece = memberMonthlyNonPieceCostMap.get(mName)?.get(memberId) || 0;
          proratedPayoutFixedCost += totalAgencyNonPiece * prorationShare;
          manualMonthlyFixedTotal += Number(cell.memberMonthlyCosts?.[memberId] || 0);
        });

        const memberOutputsForCell = outputs.filter(
          (o) => o.memberId === memberId && matchOutputToActiveCellMonth(o) !== null
        );

        const directPaidOutputs = memberOutputsForCell.filter((o) => o.status === 'Pagado');
        const directPaidCost = directPaidOutputs.reduce(
          (acc, o) => acc + Number(o.finalTeamPayment || 0),
          0
        );

        const nonPaidOutputs = memberOutputsForCell.filter((o) => o.status !== 'Pagado');
        let pendingPieceCost = nonPaidOutputs.reduce(
          (acc, o) => acc + Number(o.finalTeamPayment || 0),
          0
        );

        const memberPieces = cellContents.filter((item) => {
          if (item.content.memberId !== memberId) return false;
          if (item.resolvedMonth) {
            return memberActiveMonths.includes(item.resolvedMonth);
          }
          const qMonths = QUARTER_MONTHS[item.quarter] || [];
          return qMonths.some((qm) => memberActiveMonths.includes(qm));
        });

        const memberOutputContentSet = new Set(
          memberOutputsForCell.map((o) => o.contentId).filter(Boolean)
        );

        memberPieces.forEach(({ content }) => {
          const isReady =
            content.status === 'Aprobado' ||
            content.status === 'Publicado' ||
            content.status === 'Hecho';
          if (isReady && !memberOutputContentSet.has(content.id) && !paidOutputContentIds.has(content.id)) {
            pendingPieceCost += findTariffAmount(content);
          }
        });

        const totalAttributedCost =
          directPaidCost + proratedPayoutFixedCost + manualMonthlyFixedTotal;

        const completedPiecesCount = memberPieces.filter(
          ({ content }) => content.status === 'Aprobado' || content.status === 'Publicado'
        ).length;
        const reworkPiecesCount = memberPieces.filter(
          ({ content }) =>
            content.status === 'Modificando' ||
            content.status === 'Revisar' ||
            (content.comments?.length && !content.feedbackResolved)
        ).length;

        return {
          memberId,
          user,
          roleKeys,
          activeMonths: memberActiveMonths,
          isSharedAcrossCells: maxOtherCellsCount > 1,
          activeCellCount: maxOtherCellsCount,
          prorationShare: latestProrationShare,
          directPaidCost,
          pendingPieceCost,
          proratedPayoutFixedCost,
          manualMonthlyFixedTotal,
          totalAttributedCost,
          assignedPiecesCount: memberPieces.length,
          completedPiecesCount,
          reworkPiecesCount,
          paidOutputsCount: directPaidOutputs.length,
        };
      });

      const directPaidCost = membersAnalytics.reduce((acc, m) => acc + m.directPaidCost, 0);
      const pendingPieceCost = membersAnalytics.reduce((acc, m) => acc + m.pendingPieceCost, 0);
      const fixedAndSharedCost = membersAnalytics.reduce(
        (acc, m) => acc + m.proratedPayoutFixedCost + m.manualMonthlyFixedTotal,
        0
      );

      // Include snapshot fallback if a frozen month had teamCost saved when payouts were later deleted/archived
      const snapshotFallbackCost = periodBreakdowns.reduce((acc, mb) => {
        if (mb.isFrozen && mb.teamCost > 0) {
          const liveM = mb.directPaidCost + mb.fixedAndSharedCost;
          if (liveM === 0) return acc + mb.teamCost;
        }
        return acc;
      }, 0);

      const totalCost = directPaidCost + fixedAndSharedCost + snapshotFallbackCost;

      const membersWithoutCostData = membersAnalytics
        .filter((m) => m.totalAttributedCost === 0 && m.pendingPieceCost === 0)
        .map((m) => m.user?.name || m.memberId);

      // Client Breakdown inside Cell (evaluated ONLY across months each client belonged to this cell)
      const clientRows: ClientCellAnalytics[] = uniqueClientIds.map((clientId) => {
        const client = clientMap.get(clientId) || null;
        const clientActiveMonths = clientMonthsActiveMap.get(clientId) || [];
        const clientAgreements = agreements.filter((a) => a.clientId === clientId);

        let agreementRevenue = 0;
        let singleOrderRevenue = 0;
        let collectedRevenue = 0;
        let pendingRevenue = 0;
        let hasAgreement = clientAgreements.length > 0;
        let matchingOrdersCount = 0;

        clientActiveMonths.forEach((monthName) => {
          const normMonth = normalizeText(monthName);
          const monthQuarter = getQuarterForMonth(monthName);
          let monthLiveRev = 0;
          let monthLiveColl = 0;
          let monthLivePend = 0;

          clientAgreements.forEach((agg) => {
            const matchedMonthKey = Object.keys(agg.monthlyFees || {}).find(
              (k) => normalizeText(k) === normMonth
            );
            const rawFee = matchedMonthKey ? Number(agg.monthlyFees[matchedMonthKey] || 0) : 0;
            if (rawFee <= 0) return;
            const discount = Number(agg.discount || 0);
            const netFee = rawFee - (rawFee * discount) / 100;
            agreementRevenue += netFee;
            monthLiveRev += netFee;

            const statusKey = Object.keys(agg.paymentStatus || {}).find(
              (k) => normalizeText(k) === normMonth
            );
            const payStatus = statusKey ? agg.paymentStatus[statusKey] : 'Pendiente';
            if (payStatus === 'Pagado') {
              collectedRevenue += netFee;
              monthLiveColl += netFee;
            } else {
              pendingRevenue += netFee;
              monthLivePend += netFee;
            }
          });

          const matchingOrders = singleClientOrders.filter((o) => {
            const matchClient =
              o.clientId === clientId ||
              (client?.name && normalizeText(o.clientName) === normalizeText(client.name));
            if (!matchClient) return false;
            const matchM = normalizeText(o.month) === normMonth;
            const matchQ = !o.quarter || o.quarter === monthQuarter;
            return matchM && matchQ;
          });

          matchingOrdersCount += matchingOrders.length;
          matchingOrders.forEach((o) => {
            const amt = Number(o.totalAmount || 0);
            singleOrderRevenue += amt;
            monthLiveRev += amt;
            if (o.status === 'Pagado') {
              collectedRevenue += amt;
              monthLiveColl += amt;
            } else {
              pendingRevenue += amt;
              monthLivePend += amt;
            }
          });

          // Preserve frozen historical client revenue if live agreement/order was later archived/deleted
          const mb = activeMonthStateMap.get(monthName);
          const snapRev = mb?.snapshot?.clientRevenues?.[clientId] || 0;
          if (mb?.isFrozen && monthLiveRev === 0 && snapRev > 0) {
            agreementRevenue += snapRev;
            collectedRevenue += snapRev;
          }
          void monthLiveColl;
          void monthLivePend;
        });

        const totalRevenue = agreementRevenue + singleOrderRevenue;

        const clientPaidOutputs = outputs.filter(
          (o) =>
            o.clientId === clientId &&
            o.status === 'Pagado' &&
            matchOutputToActiveCellMonth(o) !== null
        );
        const clientDirectPaidCost = clientPaidOutputs.reduce(
          (acc, o) => acc + Number(o.finalTeamPayment || 0),
          0
        );

        const clientUnpaidOutputs = outputs.filter(
          (o) =>
            o.clientId === clientId &&
            o.status !== 'Pagado' &&
            matchOutputToActiveCellMonth(o) !== null
        );
        let clientPendingPieceCost = clientUnpaidOutputs.reduce(
          (acc, o) => acc + Number(o.finalTeamPayment || 0),
          0
        );

        const clientPieces = cellContents.filter((c) => c.clientId === clientId);
        const clientCompleted = clientPieces.filter(
          ({ content }) => content.status === 'Aprobado' || content.status === 'Publicado'
        ).length;
        const clientPublished = clientPieces.filter(
          ({ content }) => content.status === 'Publicado'
        ).length;

        const clientOutputIds = new Set(
          [...clientPaidOutputs, ...clientUnpaidOutputs].map((o) => o.contentId).filter(Boolean)
        );
        clientPieces.forEach(({ content }) => {
          const isReady =
            content.status === 'Aprobado' ||
            content.status === 'Publicado' ||
            content.status === 'Hecho';
          if (content.memberId && isReady && !clientOutputIds.has(content.id)) {
            // Check if member belonged to cell in that piece's month/quarter
            const mbForPiece =
              content.publishDate || content.deliveryDate
                ? activeMonthStateMap.get(
                    getMonthNameFromDateStr(content.publishDate) ||
                      getMonthNameFromDateStr(content.deliveryDate) ||
                      ''
                  )
                : null;
            const memberValid = mbForPiece
              ? mbForPiece.memberIds.includes(content.memberId)
              : uniqueMemberIds.includes(content.memberId);
            if (memberValid) {
              clientPendingPieceCost += findTariffAmount(content);
            }
          }
        });

        // Prorate monthly fixed cell cost month-by-month across clients active in THAT month
        let proratedCellFixedCost = 0;
        clientActiveMonths.forEach((mName) => {
          const mb = activeMonthStateMap.get(mName);
          if (!mb || mb.clientIds.length === 0) return;
          proratedCellFixedCost += mb.fixedAndSharedCost / mb.clientIds.length;
        });

        const clientTotalCost = clientDirectPaidCost + proratedCellFixedCost;
        const clientNetMargin = totalRevenue - clientTotalCost;
        const clientMarginPct =
          totalRevenue > 0
            ? (clientNetMargin / totalRevenue) * 100
            : clientTotalCost > 0
              ? -100
              : 0;

        let organicViews = 0;
        let organicInteractions = 0;
        clientPieces.forEach(({ content }) => {
          if (content.metrics) {
            organicViews += Number(content.metrics.views || content.metrics.feedViews || 0);
            organicInteractions += Number(
              content.metrics.interactions ||
                (content.metrics.likes || 0) +
                  (content.metrics.comments || 0) +
                  (content.metrics.shares || 0) +
                  (content.metrics.saves || 0)
            );
          }
        });

        const clientLeads = leads.filter(
          (l) =>
            l.clientId === clientId &&
            (!l.quarter ||
              (normPeriodQuarters.has(l.quarter) &&
                isClientActiveInMonthOrQuarter(clientId, l.quarter, null)))
        ).length;

        const clientProps = properties.filter(
          (p) =>
            p.clientId === clientId &&
            normPeriodQuarters.has(p.quarter) &&
            isClientActiveInMonthOrQuarter(clientId, p.quarter, null)
        ).length;

        const isSharedWithOtherCells = overlappingClients.some((ov) => ov.clientId === clientId);

        return {
          client,
          clientId,
          activeMonths: clientActiveMonths,
          hasAgreement: hasAgreement || matchingOrdersCount > 0,
          agreementRevenue,
          singleOrderRevenue,
          totalRevenue,
          collectedRevenue,
          pendingRevenue,
          directPaidCost: clientDirectPaidCost,
          pendingPieceCost: clientPendingPieceCost,
          proratedCellFixedCost,
          totalCost: clientTotalCost,
          netMargin: clientNetMargin,
          marginPct: clientMarginPct,
          totalPieces: clientPieces.length,
          completedPieces: clientCompleted,
          publishedPieces: clientPublished,
          deliveryRatePct:
            clientPieces.length > 0 ? (clientCompleted / clientPieces.length) * 100 : 0,
          organicViews,
          organicInteractions,
          leadsCount: clientLeads,
          propertiesCount: clientProps,
          isSharedWithOtherCells,
        };
      });

      const agreementRevenue = clientRows.reduce((acc, r) => acc + r.agreementRevenue, 0);
      const singleOrderRevenue = clientRows.reduce((acc, r) => acc + r.singleOrderRevenue, 0);
      const totalRevenue = agreementRevenue + singleOrderRevenue;
      const collectedRevenue = clientRows.reduce((acc, r) => acc + r.collectedRevenue, 0);
      const pendingRevenue = clientRows.reduce((acc, r) => acc + r.pendingRevenue, 0);

      const clientsWithoutRevenue = clientRows
        .filter((r) => r.totalRevenue === 0)
        .map((r) => r.client?.name || r.clientId);

      const netMargin = totalRevenue - totalCost;
      const marginPct =
        totalRevenue > 0 ? (netMargin / totalRevenue) * 100 : totalCost > 0 ? -100 : 0;
      const roiPct = totalCost > 0 ? (netMargin / totalCost) * 100 : 0;
      const returnPerDollar = totalCost > 0 ? totalRevenue / totalCost : 0;
      const costToRevenuePct = totalRevenue > 0 ? (totalCost / totalRevenue) * 100 : 0;

      // Aggregate Operational & Organic Metrics
      const totalPieces = cellContents.length;
      const completedPieces = cellContents.filter(
        ({ content }) => content.status === 'Aprobado' || content.status === 'Publicado'
      ).length;
      const publishedPieces = cellContents.filter(
        ({ content }) => content.status === 'Publicado'
      ).length;
      const reworkPieces = cellContents.filter(
        ({ content }) =>
          content.status === 'Modificando' ||
          content.status === 'Revisar' ||
          (content.comments?.length && !content.feedbackResolved)
      ).length;

      const deliveryRatePct = totalPieces > 0 ? (completedPieces / totalPieces) * 100 : 0;
      const reworkRatePct = totalPieces > 0 ? (reworkPieces / totalPieces) * 100 : 0;

      const cycleDurationsDays: number[] = [];
      cellContents.forEach(({ content }) => {
        if (!content.statusHistory || content.statusHistory.length === 0) return;
        const doneEntry = content.statusHistory.find(
          (s) => s.status === 'Aprobado' || s.status === 'Publicado'
        );
        if (!doneEntry) return;
        const endTs = new Date(doneEntry.timestamp).getTime();
        const startRaw = content.createdAt || content.statusHistory[0]?.timestamp;
        const startTs = startRaw ? new Date(startRaw).getTime() : NaN;
        if (!Number.isNaN(endTs) && !Number.isNaN(startTs) && endTs >= startTs) {
          const days = (endTs - startTs) / (1000 * 60 * 60 * 24);
          if (days <= 180) cycleDurationsDays.push(days);
        }
      });

      const avgCycleDays =
        cycleDurationsDays.length > 0
          ? cycleDurationsDays.reduce((a, b) => a + b, 0) / cycleDurationsDays.length
          : null;

      let pieceViews = 0;
      let pieceInteractions = 0;
      let pieceSaves = 0;
      cellContents.forEach(({ content }) => {
        if (content.metrics) {
          pieceViews += Number(content.metrics.views || content.metrics.feedViews || 0);
          pieceInteractions += Number(
            content.metrics.interactions ||
              (content.metrics.likes || 0) +
                (content.metrics.comments || 0) +
                (content.metrics.shares || 0) +
                (content.metrics.saves || 0)
          );
          pieceSaves += Number(content.metrics.saves || 0);
        }
      });

      const organicViews = pieceViews + storyViews;
      const organicInteractions = pieceInteractions + storyInteractions;
      const organicSaves = pieceSaves + storySaves;
      const engagementRatePct =
        organicViews > 0 ? (organicInteractions / organicViews) * 100 : 0;

      const cellOrganicFollows = organicFollows.filter((of) => {
        if (of.isTrash) return false;
        const matchingMb = periodBreakdowns.find(
          (mb) =>
            mb.inValidityRange &&
            normalizeText(of.month || '').includes(normalizeText(mb.month)) &&
            mb.clientIds.includes(of.clientId)
        );
        return !!matchingMb;
      });
      const organicFollowsTotal = cellOrganicFollows.length;
      const organicFollowsEngaged = cellOrganicFollows.filter(
        (of) => of.status !== 'followed'
      ).length;

      const leadsCount = leads.filter(
        (l) =>
          uniqueClientIds.includes(l.clientId) &&
          (!l.quarter ||
            (normPeriodQuarters.has(l.quarter) &&
              isClientActiveInMonthOrQuarter(l.clientId, l.quarter, null)))
      ).length;

      const crmContactsCount = contacts.filter(
        (c) =>
          c.clientId &&
          uniqueClientIds.includes(c.clientId) &&
          (!c.quarter ||
            (normPeriodQuarters.has(c.quarter) &&
              isClientActiveInMonthOrQuarter(c.clientId, c.quarter, null)))
      ).length;

      const cellProperties = properties.filter(
        (p) =>
          uniqueClientIds.includes(p.clientId) &&
          normPeriodQuarters.has(p.quarter) &&
          isClientActiveInMonthOrQuarter(p.clientId, p.quarter, null)
      );
      const soldOrReservedProperties = cellProperties.filter(
        (p) => p.status === 'Vendido' || p.status === 'Reservado'
      ).length;

      // Filter strictly to the 4 allowed movement event types
      const historyEvents = [...(cell.historyLog || [])]
        .filter(
          (ev) =>
            ev.type === 'client_added' ||
            ev.type === 'client_removed' ||
            ev.type === 'member_added' ||
            ev.type === 'member_removed'
        )
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      return {
        cell,
        members: membersAnalytics,
        clientRows,
        monthlyBreakdown,
        historyEvents,
        missingMemberIds,
        missingClientIds,
        vacantRoles,
        overlappingClients,
        clientsWithoutRevenue,
        membersWithoutCostData,
        agreementRevenue,
        singleOrderRevenue,
        totalRevenue,
        collectedRevenue,
        pendingRevenue,
        directPaidCost,
        pendingPieceCost,
        fixedAndSharedCost: fixedAndSharedCost + snapshotFallbackCost,
        totalCost,
        netMargin,
        marginPct,
        roiPct,
        returnPerDollar,
        costToRevenuePct,
        totalPieces,
        completedPieces,
        publishedPieces,
        reworkPieces,
        deliveryRatePct,
        reworkRatePct,
        avgCycleDays,
        organicViews,
        organicInteractions,
        organicSaves,
        engagementRatePct,
        organicFollowsTotal,
        organicFollowsEngaged,
        leadsCount,
        crmContactsCount,
        propertiesCount: cellProperties.length,
        soldOrReservedProperties,
      };
    });
  }, [
    workCells,
    clients,
    campaigns,
    agreements,
    outputs,
    singleClientOrders,
    properties,
    leads,
    organicFollows,
    contacts,
    periodMode,
    selectedMonth,
    periodMonths,
    periodQuarters,
    userMap,
    clientMap,
    monthActiveCellStateIndex,
    memberMonthlyNonPieceCostMap,
    computeMonthBreakdownForCell,
    findTariffAmount,
  ]);

  const filteredSortedCells = useMemo(() => {
    const q = normalizeText(searchQuery);
    return cellAnalyticsList
      .filter((ca) => {
        if (statusFilter === 'active' && ca.cell.status !== 'Activa') return false;
        if (!q) return true;
        const nameMatch = normalizeText(ca.cell.name).includes(q);
        const memberMatch = ca.members.some((m) =>
          normalizeText(m.user?.name || m.memberId).includes(q)
        );
        const clientMatch = ca.clientRows.some((c) =>
          normalizeText(c.client?.name || c.clientId).includes(q)
        );
        return nameMatch || memberMatch || clientMatch;
      })
      .sort((a, b) => {
        let diff = 0;
        switch (sortKey) {
          case 'revenue':
            diff = a.totalRevenue - b.totalRevenue;
            break;
          case 'cost':
            diff = a.totalCost - b.totalCost;
            break;
          case 'marginPct':
            diff = a.marginPct - b.marginPct;
            break;
          case 'deliveryRate':
            diff = a.deliveryRatePct - b.deliveryRatePct;
            break;
          case 'clients':
            diff = a.clientRows.length - b.clientRows.length;
            break;
          case 'margin':
          default:
            diff = a.netMargin - b.netMargin;
            break;
        }
        return sortDir === 'asc' ? diff : -diff;
      });
  }, [cellAnalyticsList, searchQuery, statusFilter, sortKey, sortDir]);

  // Portfolio totals (evaluated month-by-month, deduplicating overlapping clients across active cells)
  const portfolioSummary = useMemo(() => {
    const activeAnalytics = cellAnalyticsList.filter((ca) => ca.cell.status === 'Activa');
    const coveredClientsSet = new Set<string>();
    const overlapClientsSet = new Set<string>();
    let totalRevenue = 0;
    let totalCollected = 0;
    let totalDirectPaid = 0;
    let totalFixedCost = 0;

    periodMonths.forEach((monthName) => {
      const monthIdx = monthActiveCellStateIndex.get(monthName);
      if (!monthIdx) return;

      const monthClients = new Set<string>();
      const monthMembers = new Set<string>();
      const normMonth = normalizeText(monthName);
      const monthQuarter = getQuarterForMonth(monthName);

      // Deduplicate revenue per client within this month
      activeAnalytics.forEach((ca) => {
        const mb = ca.monthlyBreakdown.find((x) => x.month === monthName);
        if (!mb || !mb.inValidityRange) return;
        totalFixedCost += mb.fixedAndSharedCost;
        if (mb.isFrozen && mb.teamCost > 0 && mb.directPaidCost + mb.fixedAndSharedCost === 0) {
          totalFixedCost += mb.teamCost;
        }
        mb.clientIds.forEach((cid) => {
          coveredClientsSet.add(cid);
          monthClients.add(cid);
        });
        mb.memberIds.forEach((mid) => monthMembers.add(mid));

        // Check overlap in this month
        ca.overlappingClients.forEach((ov) => overlapClientsSet.add(ov.clientId));
      });

      monthClients.forEach((clientId) => {
        const client = clientMap.get(clientId) || null;
        let clientRev = 0;
        let clientColl = 0;

        agreements
          .filter((a) => a.clientId === clientId)
          .forEach((agg) => {
            const matchedMonthKey = Object.keys(agg.monthlyFees || {}).find(
              (k) => normalizeText(k) === normMonth
            );
            const rawFee = matchedMonthKey ? Number(agg.monthlyFees[matchedMonthKey] || 0) : 0;
            if (rawFee <= 0) return;
            const discount = Number(agg.discount || 0);
            const netFee = rawFee - (rawFee * discount) / 100;
            clientRev += netFee;

            const statusKey = Object.keys(agg.paymentStatus || {}).find(
              (k) => normalizeText(k) === normMonth
            );
            const payStatus = statusKey ? agg.paymentStatus[statusKey] : 'Pendiente';
            if (payStatus === 'Pagado') clientColl += netFee;
          });

        singleClientOrders
          .filter((o) => {
            const matchClient =
              o.clientId === clientId ||
              (client?.name && normalizeText(o.clientName) === normalizeText(client.name));
            if (!matchClient) return false;
            const matchM = normalizeText(o.month) === normMonth;
            const matchQ = !o.quarter || o.quarter === monthQuarter;
            return matchM && matchQ;
          })
          .forEach((o) => {
            const amt = Number(o.totalAmount || 0);
            clientRev += amt;
            if (o.status === 'Pagado') clientColl += amt;
          });

        // Frozen fallback if live agreements were archived/removed
        if (clientRev === 0) {
          const cellsWithClient = monthIdx.clientCells.get(clientId) || [];
          for (const c of cellsWithClient) {
            const snapRev = c.monthlySnapshots?.[monthName]?.clientRevenues?.[clientId] || 0;
            if (snapRev > 0) {
              clientRev = snapRev;
              clientColl = snapRev;
              break;
            }
          }
        }

        totalRevenue += clientRev;
        totalCollected += clientColl;
      });

      const monthPaidOutputs = outputs
        .filter(
          (o) =>
            o.status === 'Pagado' &&
            monthMembers.has(o.memberId) &&
            monthClients.has(o.clientId) &&
            normalizeText(o.month || '').includes(normMonth)
        )
        .reduce((acc, o) => acc + Number(o.finalTeamPayment || 0), 0);
      totalDirectPaid += monthPaidOutputs;
    });

    const totalCost = totalDirectPaid + totalFixedCost;
    const netMargin = totalRevenue - totalCost;
    const marginPct =
      totalRevenue > 0 ? (netMargin / totalRevenue) * 100 : totalCost > 0 ? -100 : 0;

    const unassignedClients = clients.filter((c) => !clientCellMap.has(c.id));
    const unassignedCoreMembers = (Object.keys(usersByCellRole) as CellRoleKey[]).flatMap((roleKey) =>
      usersByCellRole[roleKey]
        .filter((u) => !memberActiveCellsMap.has(u.id))
        .map((u) => ({ user: u, roleLabel: getRoleLabelForKey(roleKey) }))
    );

    return {
      activeCellsCount: activeAnalytics.length,
      uniqueClientsCount: coveredClientsSet.size,
      totalRevenue,
      totalCollected,
      totalCost,
      netMargin,
      marginPct,
      overlapCount: overlapClientsSet.size,
      unassignedClients,
      unassignedCoreMembers,
    };
  }, [
    cellAnalyticsList,
    periodMonths,
    monthActiveCellStateIndex,
    clientMap,
    agreements,
    singleClientOrders,
    outputs,
    clients,
    clientCellMap,
    usersByCellRole,
    memberActiveCellsMap,
  ]);

  const chartData = useMemo(
    () =>
      filteredSortedCells.slice(0, 10).map((ca) => ({
        name: ca.cell.name.length > 18 ? `${ca.cell.name.slice(0, 17)}…` : ca.cell.name,
        fullName: ca.cell.name,
        Ingresos: Math.round(ca.totalRevenue),
        Costo: Math.round(ca.totalCost),
        Margen: Math.round(ca.netMargin),
      })),
    [filteredSortedCells]
  );

  // Build a persisted monthly snapshot object for a given cell composition in a month
  const buildSnapshotForMonth = (
    baseCell: WorkCell,
    monthName: string,
    clientIds: string[],
    memberIds: string[],
    roleSlots: WorkCellRoleSlots,
    memberMonthlyCosts: Record<string, number> | undefined,
    timestamp: string
  ): WorkCellMonthlySnapshot => {
    const virtualCell: WorkCell = {
      ...baseCell,
      effectiveFromMonth: 'Enero',
      clientIds,
      memberIds,
      roleSlots,
      memberMonthlyCosts,
      monthlySnapshots: undefined,
    };
    const mb = computeMonthBreakdownForCell(virtualCell, monthName);
    return {
      month: monthName,
      clientIds: Array.from(new Set(clientIds)),
      memberIds: Array.from(new Set(memberIds)),
      roleSlots: {
        designerIds: Array.from(new Set(roleSlots.designerIds || [])),
        editorIds: Array.from(new Set(roleSlots.editorIds || [])),
        cmIds: Array.from(new Set(roleSlots.cmIds || [])),
        directorIds: Array.from(new Set(roleSlots.directorIds || [])),
      },
      billedRevenue: Math.round(mb.billedRevenue),
      collectedRevenue: Math.round(mb.collectedRevenue),
      teamCost: Math.round(mb.teamCost),
      netMargin: Math.round(mb.netMargin),
      clientRevenues: mb.clientRevenues,
      updatedAt: timestamp,
    };
  };

  // Modal Builders
  const openCreateModal = (presetClientIds: string[] = [], presetMemberId?: { role: CellRoleKey; id: string }) => {
    setEditingCellId(null);
    setFormName('');
    setFormDescription('');
    setFormStatus('Activa');
    setFormEffectiveMonth(
      periodMode === 'month' ? selectedMonth : ALL_MONTHS[new Date().getMonth()] || 'Abril'
    );
    setFormMovementNote('');
    const baseSlots: WorkCellRoleSlots = {
      designerIds: [],
      editorIds: [],
      cmIds: [],
      directorIds: [],
    };
    if (presetMemberId) {
      baseSlots[presetMemberId.role] = [presetMemberId.id];
    }
    setFormRoleSlots(baseSlots);
    setFormClientIds(presetClientIds);
    setFormMemberCosts({});
    setFormTargetRevenue('');
    setFormTargetMargin('');
    setFormTargetDelivery('');
    setSyncClientUsers(true);
    setClientPickerSearch('');
    setConfirmDeleteId(null);
    setIsModalOpen(true);
  };

  const openEditModal = (cell: WorkCell) => {
    setEditingCellId(cell.id);
    setFormName(cell.name);
    setFormDescription(cell.description || '');
    setFormStatus(cell.status || 'Activa');
    setFormEffectiveMonth(
      periodMode === 'month' ? selectedMonth : ALL_MONTHS[new Date().getMonth()] || 'Abril'
    );
    setFormMovementNote('');
    setFormRoleSlots({
      designerIds: [...(cell.roleSlots?.designerIds || [])],
      editorIds: [...(cell.roleSlots?.editorIds || [])],
      cmIds: [...(cell.roleSlots?.cmIds || [])],
      directorIds: [...(cell.roleSlots?.directorIds || [])],
    });
    setFormClientIds([...(cell.clientIds || [])]);
    const costStrings: Record<string, string> = {};
    Object.entries(cell.memberMonthlyCosts || {}).forEach(([mid, val]) => {
      if (Number(val) > 0) costStrings[mid] = String(val);
    });
    setFormMemberCosts(costStrings);
    setFormTargetRevenue(cell.targetMonthlyRevenue ? String(cell.targetMonthlyRevenue) : '');
    setFormTargetMargin(
      typeof cell.targetMarginPct === 'number' ? String(cell.targetMarginPct) : ''
    );
    setFormTargetDelivery(
      typeof cell.targetDeliveryRatePct === 'number' ? String(cell.targetDeliveryRatePct) : ''
    );
    setSyncClientUsers(false);
    setClientPickerSearch('');
    setConfirmDeleteId(null);
    setIsModalOpen(true);
  };

  const handleDuplicateCell = async (cell: WorkCell) => {
    const now = new Date().toISOString();
    const startMonth = ALL_MONTHS[new Date().getMonth()] || 'Abril';
    const initialMemberIds = Array.from(
      new Set([...(cell.memberIds || []), ...flattenRoleSlots(cell.roleSlots || EMPTY_ROLE_SLOTS)])
    );
    const initialHistory: WorkCellHistoryEvent[] = initialMemberIds.map((mid, idx) => ({
      id: `evt-${Date.now().toString(36)}-dup-${idx}`,
      type: 'member_added',
      effectiveMonth: startMonth,
      entityId: mid,
      entityName: userMap.get(mid)?.name || mid,
      roleLabel: getMemberRoleLabelsFromSlots(cell.roleSlots, mid, userMap.get(mid)),
      timestamp: now,
    }));

    const copy: WorkCell = {
      ...cell,
      id: `cell-${Date.now().toString(36)}`,
      name: `${cell.name} (Copia)`,
      effectiveFromMonth: startMonth,
      clientIds: [],
      monthlySnapshots: undefined,
      historyLog: initialHistory,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await onSaveCell(copy, false);
      toast.success(`Célula "${copy.name}" duplicada sin cuentas asignadas`);
    } catch {
      // handled by parent
    }
  };

  const handleSaveMonthSnapshot = async (
    cell: WorkCell,
    monthName: string,
    row: MonthlyCellBreakdown
  ) => {
    const key = `${cell.id}:${monthName}`;
    const now = new Date().toISOString();
    const snapshot: WorkCellMonthlySnapshot = {
      month: monthName,
      clientIds: Array.from(new Set(row.clientIds)),
      memberIds: Array.from(new Set(row.memberIds)),
      roleSlots: {
        designerIds: Array.from(new Set(row.roleSlots?.designerIds || [])),
        editorIds: Array.from(new Set(row.roleSlots?.editorIds || [])),
        cmIds: Array.from(new Set(row.roleSlots?.cmIds || [])),
        directorIds: Array.from(new Set(row.roleSlots?.directorIds || [])),
      },
      billedRevenue: Math.round(row.liveBilledRevenue > 0 ? row.liveBilledRevenue : row.billedRevenue),
      collectedRevenue: Math.round(row.collectedRevenue),
      teamCost: Math.round(row.teamCost),
      netMargin: Math.round(row.netMargin),
      clientRevenues: row.clientRevenues,
      updatedAt: now,
    };
    const updatedCell: WorkCell = {
      ...cell,
      monthlySnapshots: {
        ...(cell.monthlySnapshots || {}),
        [monthName]: snapshot,
      },
      updatedAt: now,
    };
    try {
      setSavingSnapshotKey(key);
      await onSaveCell(updatedCell, false);
      toast.success(`Cierre histórico de ${monthName} guardado en "${cell.name}"`);
    } catch {
      // handled by parent
    } finally {
      setSavingSnapshotKey(null);
    }
  };

  const toggleRoleMember = (roleKey: CellRoleKey, memberId: string) => {
    setFormRoleSlots((prev) => {
      const current = prev[roleKey] || [];
      const next = current.includes(memberId)
        ? current.filter((id) => id !== memberId)
        : [...current, memberId];
      return { ...prev, [roleKey]: next };
    });
  };

  const toggleFormClient = (clientId: string) => {
    setFormClientIds((prev) =>
      prev.includes(clientId) ? prev.filter((id) => id !== clientId) : [...prev, clientId]
    );
  };

  const formSelectedMembers = useMemo(() => flattenRoleSlots(formRoleSlots), [formRoleSlots]);

  // Live preview of movements when editing an existing cell
  const modalMovementDiff = useMemo(() => {
    if (!editingCellId) return null;
    const existingCell = workCells.find((c) => c.id === editingCellId);
    if (!existingCell) return null;

    const prevState = resolveCellStateForMonth(existingCell, formEffectiveMonth);
    const prevClients = prevState.inValidityRange
      ? prevState.clientIds
      : existingCell.clientIds || [];
    const prevMembers = prevState.inValidityRange
      ? prevState.memberIds
      : existingCell.memberIds || [];

    const nextClients = Array.from(new Set(formClientIds));
    const nextMembers = Array.from(new Set(formSelectedMembers));

    const addedClients = nextClients.filter((id) => !prevClients.includes(id));
    const removedClients = prevClients.filter((id) => !nextClients.includes(id));
    const addedMembers = nextMembers.filter((id) => !prevMembers.includes(id));
    const removedMembers = prevMembers.filter((id) => !nextMembers.includes(id));

    return {
      addedClients,
      removedClients,
      addedMembers,
      removedMembers,
      hasAnyChange:
        addedClients.length > 0 ||
        removedClients.length > 0 ||
        addedMembers.length > 0 ||
        removedMembers.length > 0,
    };
  }, [editingCellId, workCells, formEffectiveMonth, formClientIds, formSelectedMembers]);

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) {
      toast.error('Ingresa un nombre para la célula de trabajo.');
      return;
    }
    if (formSelectedMembers.length === 0) {
      toast.error('Selecciona al menos un integrante para armar la célula.');
      return;
    }

    const existingCell = editingCellId ? workCells.find((c) => c.id === editingCellId) : null;
    const now = new Date().toISOString();
    const uniqueNewClientIds = Array.from(new Set(formClientIds));
    const uniqueNewSlots: WorkCellRoleSlots = {
      designerIds: Array.from(new Set(formRoleSlots.designerIds)),
      editorIds: Array.from(new Set(formRoleSlots.editorIds)),
      cmIds: Array.from(new Set(formRoleSlots.cmIds)),
      directorIds: Array.from(new Set(formRoleSlots.directorIds)),
    };

    const parsedMemberCosts: Record<string, number> = {};
    formSelectedMembers.forEach((mid) => {
      const raw = Number(formMemberCosts[mid] || 0);
      if (Number.isFinite(raw) && raw > 0) parsedMemberCosts[mid] = raw;
    });

    const changeMonthIdx = Math.max(0, getMonthIndex(formEffectiveMonth));
    const cleanNote = formMovementNote.trim();
    let effectiveFromMonth = formEffectiveMonth;
    const nextSnapshots: Record<string, WorkCellMonthlySnapshot> = {
      ...(existingCell?.monthlySnapshots || {}),
    };
    const newEvents: WorkCellHistoryEvent[] = [];

    const tempCellForSnapshot: WorkCell = {
      id: existingCell?.id || `cell-${Date.now().toString(36)}`,
      name: trimmedName,
      status: formStatus,
      clientIds: uniqueNewClientIds,
      roleSlots: uniqueNewSlots,
      memberIds: formSelectedMembers,
      ...(Object.keys(parsedMemberCosts).length > 0
        ? { memberMonthlyCosts: parsedMemberCosts }
        : {}),
      createdAt: existingCell?.createdAt || now,
      updatedAt: now,
    };

    if (existingCell) {
      const originMonth = existingCell.effectiveFromMonth || 'Enero';
      const originIdx = Math.max(0, getMonthIndex(originMonth));
      effectiveFromMonth = originIdx <= changeMonthIdx ? originMonth : formEffectiveMonth;

      // Freeze all prior months from originIdx up to changeMonthIdx - 1 that don't yet have a snapshot,
      // preserving pre-edit composition and historical billed amounts.
      for (let i = originIdx; i < changeMonthIdx; i++) {
        const priorMonth = ALL_MONTHS[i];
        if (!nextSnapshots[priorMonth]) {
          const priorResolved = resolveCellStateForMonth(existingCell, priorMonth);
          const priorClients = priorResolved.inValidityRange
            ? priorResolved.clientIds
            : existingCell.clientIds || [];
          const priorMembers = priorResolved.inValidityRange
            ? priorResolved.memberIds
            : existingCell.memberIds || [];
          const priorSlots = priorResolved.inValidityRange
            ? priorResolved.roleSlots
            : existingCell.roleSlots || EMPTY_ROLE_SLOTS;

          nextSnapshots[priorMonth] = buildSnapshotForMonth(
            existingCell,
            priorMonth,
            priorClients,
            priorMembers,
            priorSlots,
            existingCell.memberMonthlyCosts,
            now
          );
        }
      }

      // Compute movement diff strictly for the 4 allowed event types
      const prevAtChange = resolveCellStateForMonth(existingCell, formEffectiveMonth);
      const prevClients = prevAtChange.inValidityRange
        ? prevAtChange.clientIds
        : existingCell.clientIds || [];
      const prevMembers = prevAtChange.inValidityRange
        ? prevAtChange.memberIds
        : existingCell.memberIds || [];

      uniqueNewClientIds
        .filter((cid) => !prevClients.includes(cid))
        .forEach((cid, idx) => {
          newEvents.push({
            id: `evt-${Date.now().toString(36)}-ca-${idx}`,
            type: 'client_added',
            effectiveMonth: formEffectiveMonth,
            entityId: cid,
            entityName: clientMap.get(cid)?.name || cid,
            ...(cleanNote ? { note: cleanNote } : {}),
            timestamp: now,
          });
        });

      prevClients
        .filter((cid) => !uniqueNewClientIds.includes(cid))
        .forEach((cid, idx) => {
          newEvents.push({
            id: `evt-${Date.now().toString(36)}-cr-${idx}`,
            type: 'client_removed',
            effectiveMonth: formEffectiveMonth,
            entityId: cid,
            entityName: clientMap.get(cid)?.name || cid,
            ...(cleanNote ? { note: cleanNote } : {}),
            timestamp: now,
          });
        });

      formSelectedMembers
        .filter((mid) => !prevMembers.includes(mid))
        .forEach((mid, idx) => {
          const u = userMap.get(mid);
          const roleLabel = getMemberRoleLabelsFromSlots(uniqueNewSlots, mid, u);
          newEvents.push({
            id: `evt-${Date.now().toString(36)}-ma-${idx}`,
            type: 'member_added',
            effectiveMonth: formEffectiveMonth,
            entityId: mid,
            entityName: u?.name || mid,
            ...(roleLabel ? { roleLabel } : {}),
            ...(cleanNote ? { note: cleanNote } : {}),
            timestamp: now,
          });
        });

      prevMembers
        .filter((mid) => !formSelectedMembers.includes(mid))
        .forEach((mid, idx) => {
          const u = userMap.get(mid);
          const roleLabel = getMemberRoleLabelsFromSlots(existingCell.roleSlots, mid, u);
          newEvents.push({
            id: `evt-${Date.now().toString(36)}-mr-${idx}`,
            type: 'member_removed',
            effectiveMonth: formEffectiveMonth,
            entityId: mid,
            entityName: u?.name || mid,
            ...(roleLabel ? { roleLabel } : {}),
            ...(cleanNote ? { note: cleanNote } : {}),
            timestamp: now,
          });
        });

      // Save updated snapshot for the effective month of the change
      nextSnapshots[formEffectiveMonth] = buildSnapshotForMonth(
        tempCellForSnapshot,
        formEffectiveMonth,
        uniqueNewClientIds,
        formSelectedMembers,
        uniqueNewSlots,
        Object.keys(parsedMemberCosts).length > 0 ? parsedMemberCosts : undefined,
        now
      );
    } else {
      // New cell: save initial snapshot for effective month + log initial assignments
      nextSnapshots[formEffectiveMonth] = buildSnapshotForMonth(
        tempCellForSnapshot,
        formEffectiveMonth,
        uniqueNewClientIds,
        formSelectedMembers,
        uniqueNewSlots,
        Object.keys(parsedMemberCosts).length > 0 ? parsedMemberCosts : undefined,
        now
      );

      uniqueNewClientIds.forEach((cid, idx) => {
        newEvents.push({
          id: `evt-${Date.now().toString(36)}-ca-${idx}`,
          type: 'client_added',
          effectiveMonth: formEffectiveMonth,
          entityId: cid,
          entityName: clientMap.get(cid)?.name || cid,
          ...(cleanNote ? { note: cleanNote } : {}),
          timestamp: now,
        });
      });

      formSelectedMembers.forEach((mid, idx) => {
        const u = userMap.get(mid);
        const roleLabel = getMemberRoleLabelsFromSlots(uniqueNewSlots, mid, u);
        newEvents.push({
          id: `evt-${Date.now().toString(36)}-ma-${idx}`,
          type: 'member_added',
          effectiveMonth: formEffectiveMonth,
          entityId: mid,
          entityName: u?.name || mid,
          ...(roleLabel ? { roleLabel } : {}),
          ...(cleanNote ? { note: cleanNote } : {}),
          timestamp: now,
        });
      });
    }

    const combinedHistory = [
      ...newEvents,
      ...(existingCell?.historyLog || []).filter(
        (ev) =>
          ev.type === 'client_added' ||
          ev.type === 'client_removed' ||
          ev.type === 'member_added' ||
          ev.type === 'member_removed'
      ),
    ].slice(0, 200);

    const payload: WorkCell = {
      id: tempCellForSnapshot.id,
      name: trimmedName,
      ...(formDescription.trim() ? { description: formDescription.trim() } : {}),
      status: formStatus,
      effectiveFromMonth,
      clientIds: uniqueNewClientIds,
      roleSlots: uniqueNewSlots,
      memberIds: formSelectedMembers,
      ...(Object.keys(parsedMemberCosts).length > 0
        ? { memberMonthlyCosts: parsedMemberCosts }
        : {}),
      ...(formTargetRevenue && Number(formTargetRevenue) > 0
        ? { targetMonthlyRevenue: Number(formTargetRevenue) }
        : {}),
      ...(formTargetMargin !== '' && !Number.isNaN(Number(formTargetMargin))
        ? { targetMarginPct: Number(formTargetMargin) }
        : {}),
      ...(formTargetDelivery !== '' && !Number.isNaN(Number(formTargetDelivery))
        ? { targetDeliveryRatePct: Number(formTargetDelivery) }
        : {}),
      monthlySnapshots: nextSnapshots,
      ...(combinedHistory.length > 0 ? { historyLog: combinedHistory } : {}),
      createdAt: existingCell?.createdAt || now,
      updatedAt: now,
    };

    try {
      setIsSaving(true);
      await onSaveCell(payload, syncClientUsers);
      setIsModalOpen(false);
      setExpandedCellId(payload.id);
    } catch {
      // handled by parent
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async (cellId: string) => {
    try {
      setIsDeleting(true);
      await onDeleteCell(cellId);
      setConfirmDeleteId(null);
      if (expandedCellId === cellId) setExpandedCellId(null);
      if (editingCellId === cellId) setIsModalOpen(false);
    } catch {
      // handled by parent
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSortToggle = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const filteredPickerClients = useMemo(() => {
    const q = normalizeText(clientPickerSearch);
    return [...clients]
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
      .filter((c) => !q || normalizeText(c.name).includes(q));
  }, [clients, clientPickerSearch]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header + Period Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Células de Trabajo</h2>
            <span className="text-xs font-medium text-slate-500">· {periodLabel}</span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Arma equipos multidisciplinarios (Diseño, Edición, CM y Dirección Creativa), asigna cuentas y mide rentabilidad, carga y resultados reales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period mode selector */}
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            {(['month', 'quarter', 'annual'] as PeriodMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPeriodMode(mode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  periodMode === mode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'month' ? 'Mes' : mode === 'quarter' ? 'Trimestre' : 'Anual'}
              </button>
            ))}
          </div>

          {periodMode === 'month' && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {ALL_MONTHS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}

          {periodMode === 'quarter' && (
            <select
              value={selectedQuarter}
              onChange={(e) => setSelectedQuarter(e.target.value as Quarter)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {(['Q1', 'Q2', 'Q3', 'Q4'] as Quarter[]).map((q) => (
                <option key={q} value={q}>
                  {q} ({QUARTER_MONTHS[q][0].slice(0, 3)}–{QUARTER_MONTHS[q][2].slice(0, 3)})
                </option>
              ))}
            </select>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus size={15} />
              Nueva Célula
            </button>
          )}
        </div>
      </div>

      {/* Empty State when no cells exist */}
      {workCells.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-3xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto mb-4">
            <Users size={24} />
          </div>
          <h3 className="text-lg font-bold text-slate-900">Aún no hay células configuradas</h3>
          <p className="text-sm text-slate-500 mt-2 max-w-xl mx-auto">
            Ninguna célula viene predefinida. Combina libremente a tus perfiles de Diseñador, Editor, Community Manager y Director Creativo, asígnales sus cuentas y compara automáticamente facturación, costos de equipo, margen y entregas.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500">
            <span>{users.filter((u) => matchUserToCellRole(u) !== null).length} integrantes disponibles en los 4 roles</span>
            <span>·</span>
            <span>{clients.length} cuentas listas para asignar</span>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus size={16} />
              Armar Primera Célula
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Portfolio Executive KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Células Activas</span>
                <Layers size={15} className="text-slate-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">
                  {portfolioSummary.activeCellsCount}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  · {portfolioSummary.uniqueClientsCount} cuentas cubiertas
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                {portfolioSummary.unassignedClients.length} cuentas sin célula ·{' '}
                {portfolioSummary.unassignedCoreMembers.length} perfiles libres
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Facturación en Células</span>
                <TrendingUp size={15} className="text-emerald-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(portfolioSummary.totalRevenue)}
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                Cobrado: {formatCurrency(portfolioSummary.totalCollected)}
                {portfolioSummary.overlapCount > 0 && ' · Sin duplicar compartidas'}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Costo Total Equipo</span>
                <DollarSign size={15} className="text-amber-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(portfolioSummary.totalCost)}
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                {portfolioSummary.totalRevenue > 0
                  ? `${((portfolioSummary.totalCost / portfolioSummary.totalRevenue) * 100).toFixed(1)}% sobre ingresos`
                  : 'Sin facturación en el período'}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Margen Neto Células</span>
                {portfolioSummary.netMargin >= 0 ? (
                  <TrendingUp size={15} className="text-blue-600" />
                ) : (
                  <TrendingDown size={15} className="text-rose-600" />
                )}
              </div>
              <div
                className={`mt-2 text-2xl font-bold tabular-nums ${
                  portfolioSummary.netMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatCurrency(portfolioSummary.netMargin)}
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                Rentabilidad neta: {portfolioSummary.marginPct.toFixed(1)}%
              </p>
            </div>
          </div>

          {/* Duplicate client overlap alert banner */}
          {portfolioSummary.overlapCount > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-amber-900">
              <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">
                  {portfolioSummary.overlapCount}{' '}
                  {portfolioSummary.overlapCount === 1
                    ? 'cuenta aparece asignada en más de una célula activa'
                    : 'cuentas aparecen asignadas en más de una célula activa'}
                  .
                </span>{' '}
                Los totales superiores ya evitan doble conteo; revisa cada ficha para evitar atribuir el 100% del mismo abono a dos células distintas.
              </div>
            </div>
          )}

          {/* Comparative Chart */}
          {chartData.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Comparativa Económica por Célula ({periodLabel})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Ingresos generados por cuentas asignadas vs. costo directo + fijo prorrateado del equipo
                  </p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${formatCompactNumber(Number(v))}`}
                    />
                    <Tooltip
                      formatter={(val, name) => [formatCurrency(Number(val ?? 0)), String(name ?? '')]}
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.fullName || ''
                      }
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Ingresos" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={34} />
                    <Bar dataKey="Costo" fill="#F59E0B" radius={[6, 6, 0, 0]} maxBarSize={34} />
                    <Bar dataKey="Margen" radius={[6, 6, 0, 0]} maxBarSize={34}>
                      {chartData.map((entry, idx) => (
                        <RechartsCell
                          key={`margin-${idx}`}
                          fill={entry.Margen >= 0 ? '#10B981' : '#EF4444'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Filter & Table Controls */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar célula, integrante o cuenta..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('active')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                      statusFilter === 'active'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Activas
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                      statusFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Todas ({workCells.length})
                  </button>
                </div>
              </div>
            </div>

            {filteredSortedCells.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No hay células que coincidan con el filtro aplicado.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {/* Desktop header */}
                <div className="hidden xl:grid grid-cols-12 gap-3 px-5 py-3 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <div className="col-span-3">Célula & Equipo</div>
                  <button
                    type="button"
                    onClick={() => handleSortToggle('clients')}
                    className="col-span-1 flex items-center gap-1 text-left hover:text-slate-800"
                  >
                    Cuentas <ArrowUpDown size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSortToggle('revenue')}
                    className="col-span-2 flex items-center justify-end gap-1 hover:text-slate-800"
                  >
                    Ingresos <ArrowUpDown size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSortToggle('cost')}
                    className="col-span-2 flex items-center justify-end gap-1 hover:text-slate-800"
                  >
                    Costo Equipo <ArrowUpDown size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSortToggle('margin')}
                    className="col-span-2 flex items-center justify-end gap-1 hover:text-slate-800"
                  >
                    Margen / ROI <ArrowUpDown size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSortToggle('deliveryRate')}
                    className="col-span-1 flex items-center justify-end gap-1 hover:text-slate-800"
                  >
                    Entregas <ArrowUpDown size={11} />
                  </button>
                  <div className="col-span-1 text-right">Acciones</div>
                </div>

                {filteredSortedCells.map((ca) => {
                  const isExpanded = expandedCellId === ca.cell.id;
                  const activeDetailTab = detailTabByCell[ca.cell.id] || 'team';
                  const hasAlerts =
                    ca.overlappingClients.length > 0 ||
                    ca.clientsWithoutRevenue.length > 0 ||
                    ca.membersWithoutCostData.length > 0 ||
                    ca.missingMemberIds.length > 0 ||
                    ca.missingClientIds.length > 0;

                  const expectedTargetRevenue =
                    typeof ca.cell.targetMonthlyRevenue === 'number' &&
                    ca.cell.targetMonthlyRevenue > 0
                      ? ca.cell.targetMonthlyRevenue * periodMonthsCount
                      : null;

                  return (
                    <div key={ca.cell.id} className="bg-white">
                      {/* Summary Row */}
                      <div
                        onClick={() =>
                          setExpandedCellId(isExpanded ? null : ca.cell.id)
                        }
                        className="cursor-pointer hover:bg-slate-50/80 transition-colors px-5 py-4 grid grid-cols-1 xl:grid-cols-12 gap-3 items-center"
                      >
                        {/* Cell Name & Members */}
                        <div className="xl:col-span-3 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-slate-400 shrink-0">
                              {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </span>
                            <span className="font-bold text-sm text-slate-900 truncate">
                              {ca.cell.name}
                            </span>
                            {ca.cell.status === 'Inactiva' && (
                              <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                Inactiva
                              </span>
                            )}
                            {hasAlerts && (
                              <span
                                title="Contiene observaciones de datos o cuentas compartidas"
                                className="text-amber-600 shrink-0"
                              >
                                <AlertTriangle size={14} />
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 truncate mt-0.5 pl-6 flex flex-wrap items-center gap-x-1 gap-y-0.5">
                            {ca.members.length === 0 ? (
                              <span>Sin integrantes</span>
                            ) : (
                              ca.members.map((m, idx) => (
                                <React.Fragment key={m.memberId}>
                                  {idx > 0 && <span className="text-slate-300">·</span>}
                                  <button
                                    type="button"
                                    title={`Ver ficha de ${m.user?.name || 'integrante'}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMemberSheetTarget({
                                        cellId: ca.cell.id,
                                        memberId: m.memberId,
                                      });
                                    }}
                                    className="hover:text-blue-600 hover:underline font-medium transition-colors cursor-pointer"
                                  >
                                    {m.user?.name || 'Usuario no encontrado'}
                                  </button>
                                </React.Fragment>
                              ))
                            )}
                          </div>
                          {ca.vacantRoles.length > 0 && (
                            <p className="text-[11px] text-slate-400 truncate mt-0.5 pl-6">
                              Sin {ca.vacantRoles.join(', ')}
                            </p>
                          )}
                        </div>

                        {/* Accounts count */}
                        <div className="xl:col-span-1 flex xl:block items-center justify-between text-xs">
                          <span className="xl:hidden text-slate-500 font-medium">Cuentas</span>
                          <div>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {ca.clientRows.length}
                            </span>
                            <span className="text-slate-500 ml-1">
                              {ca.clientRows.length === 1 ? 'cuenta' : 'cuentas'}
                            </span>
                          </div>
                        </div>

                        {/* Revenue */}
                        <div className="xl:col-span-2 flex xl:block items-center justify-between xl:text-right">
                          <span className="xl:hidden text-xs text-slate-500 font-medium">
                            Ingresos
                          </span>
                          <div>
                            <div className="text-sm font-bold text-slate-900 tabular-nums">
                              {formatCurrency(ca.totalRevenue)}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {expectedTargetRevenue
                                ? `Meta: ${formatCurrency(expectedTargetRevenue)}`
                                : `Cobrado ${formatCurrency(ca.collectedRevenue)}`}
                            </div>
                          </div>
                        </div>

                        {/* Cost */}
                        <div className="xl:col-span-2 flex xl:block items-center justify-between xl:text-right">
                          <span className="xl:hidden text-xs text-slate-500 font-medium">
                            Costo Equipo
                          </span>
                          <div>
                            <div className="text-sm font-bold text-slate-900 tabular-nums">
                              {formatCurrency(ca.totalCost)}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              Piezas {formatCurrency(ca.directPaidCost)} · Fijo{' '}
                              {formatCurrency(ca.fixedAndSharedCost)}
                            </div>
                          </div>
                        </div>

                        {/* Margin / ROI */}
                        <div className="xl:col-span-2 flex xl:block items-center justify-between xl:text-right">
                          <span className="xl:hidden text-xs text-slate-500 font-medium">
                            Margen / ROI
                          </span>
                          <div>
                            <div
                              className={`text-sm font-bold tabular-nums ${
                                ca.netMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {formatCurrency(ca.netMargin)}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {ca.marginPct.toFixed(1)}% margen · {ca.returnPerDollar.toFixed(2)}x retorno
                            </div>
                          </div>
                        </div>

                        {/* Delivery Rate */}
                        <div className="xl:col-span-1 flex xl:block items-center justify-between xl:text-right">
                          <span className="xl:hidden text-xs text-slate-500 font-medium">
                            Entregas
                          </span>
                          <div>
                            <div className="text-sm font-bold text-slate-900 tabular-nums">
                              {ca.totalPieces > 0 ? `${ca.deliveryRatePct.toFixed(0)}%` : '—'}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {ca.completedPieces}/{ca.totalPieces} pzas
                            </div>
                          </div>
                        </div>

                        {/* Row Actions */}
                        <div
                          className="xl:col-span-1 flex items-center justify-end gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                title="Editar célula"
                                onClick={() => openEditModal(ca.cell)}
                                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                              >
                                <Edit3 size={15} />
                              </button>
                              <button
                                type="button"
                                title="Duplicar estructura de equipo"
                                onClick={() => handleDuplicateCell(ca.cell)}
                                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                              >
                                <Copy size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Expanded Drill-Down */}
                      {isExpanded && (
                        <div className="border-t border-slate-200 bg-slate-50/70 p-5 space-y-5">
                          {/* Operational & Marketing KPI Strip */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                            <div className="bg-white border border-slate-200 rounded-xl p-3">
                              <div className="text-[11px] text-slate-500 font-medium">
                                Publicado vs Plan
                              </div>
                              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                                {ca.publishedPieces} / {ca.totalPieces}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                {ca.deliveryRatePct.toFixed(0)}% aprob./pub.
                              </div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-xl p-3">
                              <div className="text-[11px] text-slate-500 font-medium">
                                Retrabajo / Ciclo
                              </div>
                              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                                {ca.reworkRatePct.toFixed(0)}%
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                {ca.avgCycleDays !== null
                                  ? `Ciclo prom: ${ca.avgCycleDays.toFixed(1)}d`
                                  : `${ca.reworkPieces} en ajuste`}
                              </div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-xl p-3">
                              <div className="text-[11px] text-slate-500 font-medium">
                                Vistas Orgánicas
                              </div>
                              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                                {formatCompactNumber(ca.organicViews)}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                Eng: {ca.engagementRatePct.toFixed(1)}%
                              </div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-xl p-3">
                              <div className="text-[11px] text-slate-500 font-medium">
                                Trabajo CM Orgánico
                              </div>
                              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                                {ca.organicFollowsEngaged} / {ca.organicFollowsTotal}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                Respuestas / seguidos
                              </div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-xl p-3">
                              <div className="text-[11px] text-slate-500 font-medium">
                                Leads & CRM
                              </div>
                              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                                {ca.leadsCount} leads
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                {ca.crmContactsCount} contactos CRM
                              </div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-xl p-3">
                              <div className="text-[11px] text-slate-500 font-medium">
                                Cartera / Pend. Liq.
                              </div>
                              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                                {ca.propertiesCount} props
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                Deveng. sin pagar: {formatCurrency(ca.pendingPieceCost)}
                              </div>
                            </div>
                          </div>

                          {/* Edge-case Diagnostic Warnings */}
                          {hasAlerts && (
                            <div className="bg-white border border-amber-200 rounded-xl p-3.5 text-xs text-slate-700 space-y-1.5">
                              <div className="font-semibold text-amber-800 flex items-center gap-1.5">
                                <AlertTriangle size={14} />
                                Puntos de atención en esta célula
                              </div>
                              {ca.overlappingClients.map((ov) => (
                                <p key={ov.clientId}>
                                  · Cuenta compartida: <strong>{ov.clientName}</strong> también está asignada en{' '}
                                  {ov.otherCellNames.join(', ')}.
                                </p>
                              ))}
                              {ca.clientsWithoutRevenue.length > 0 && (
                                <p>
                                  · Cuentas sin abono ni pedido en {periodLabel}:{' '}
                                  {ca.clientsWithoutRevenue.join(', ')}.
                                </p>
                              )}
                              {ca.membersWithoutCostData.length > 0 && (
                                <p>
                                  · Sin costo liquidado ni sueldo fijo cargado en {periodLabel}:{' '}
                                  {ca.membersWithoutCostData.join(', ')}. Puedes cargar su costo fijo mensual editando la célula.
                                </p>
                              )}
                              {ca.missingMemberIds.length > 0 && (
                                <p className="text-rose-700">
                                  · {ca.missingMemberIds.length} integrante(s) ya no existen en Equipo y Roles.
                                </p>
                              )}
                              {ca.missingClientIds.length > 0 && (
                                <p className="text-rose-700">
                                  · {ca.missingClientIds.length} cuenta(s) asignadas ya no existen en la base.
                                </p>
                              )}
                            </div>
                          )}

                          {/* Drill-down Switcher: Integrantes vs Cuentas vs Historial */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex flex-wrap bg-white border border-slate-200 p-1 rounded-xl gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setDetailTabByCell((prev) => ({
                                    ...prev,
                                    [ca.cell.id]: 'team',
                                  }))
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                                  activeDetailTab === 'team'
                                    ? 'bg-slate-900 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Desglose por Integrante ({ca.members.length})
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDetailTabByCell((prev) => ({
                                    ...prev,
                                    [ca.cell.id]: 'clients',
                                  }))
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                                  activeDetailTab === 'clients'
                                    ? 'bg-slate-900 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Rentabilidad por Cuenta ({ca.clientRows.length})
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDetailTabByCell((prev) => ({
                                    ...prev,
                                    [ca.cell.id]: 'history',
                                  }))
                                }
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                                  activeDetailTab === 'history'
                                    ? 'bg-slate-900 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                <History size={13} />
                                Historial y Facturación ({ca.historyEvents.length})
                              </button>
                            </div>

                            <div className="flex items-center gap-3 text-xs text-slate-500">
                              {ca.cell.effectiveFromMonth && (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar size={12} />
                                  Vigente desde {ca.cell.effectiveFromMonth}
                                </span>
                              )}
                              {ca.cell.description && (
                                <span className="hidden md:inline">{ca.cell.description}</span>
                              )}
                            </div>
                          </div>

                          {/* Team Member Table */}
                          {activeDetailTab === 'team' ? (
                            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                                  <tr>
                                    <th className="px-4 py-2.5 font-semibold">Integrante</th>
                                    <th className="px-4 py-2.5 font-semibold">Rol</th>
                                    <th className="px-4 py-2.5 font-semibold text-right">
                                      Piezas
                                    </th>
                                    <th className="px-4 py-2.5 font-semibold text-right">
                                      Pago Piezas
                                    </th>
                                    <th className="px-4 py-2.5 font-semibold text-right">
                                      Fijo / Prorr.
                                    </th>
                                    <th className="px-4 py-2.5 font-semibold text-right">
                                      Pend. Liq.
                                    </th>
                                    <th className="px-4 py-2.5 font-semibold text-right">
                                      Costo Total
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {ca.members.map((m) => (
                                    <tr
                                      key={m.memberId}
                                      onClick={() =>
                                        setMemberSheetTarget({
                                          cellId: ca.cell.id,
                                          memberId: m.memberId,
                                        })
                                      }
                                      className="hover:bg-blue-50/40 cursor-pointer transition-colors group"
                                    >
                                      <td className="px-4 py-2.5">
                                        <div className="flex items-center gap-2">
                                          <span className="font-semibold text-slate-900 group-hover:text-blue-700 group-hover:underline">
                                            {m.user?.name || `Usuario eliminado (${m.memberId})`}
                                          </span>
                                          <span className="text-[10px] font-semibold text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity">
                                            Ver ficha →
                                          </span>
                                        </div>
                                        {m.activeMonths.length > 0 &&
                                          m.activeMonths.length < periodMonthsCount && (
                                            <div className="text-[11px] text-blue-700">
                                              En célula: {m.activeMonths.map((mn) => mn.slice(0, 3)).join(', ')}
                                            </div>
                                          )}
                                        {m.isSharedAcrossCells && (
                                          <div className="text-[11px] text-amber-700">
                                            Compartido en {m.activeCellCount} células · Prorrateo fijo{' '}
                                            {(m.prorationShare * 100).toFixed(0)}%
                                          </div>
                                        )}
                                      </td>
                                      <td className="px-4 py-2.5 text-slate-600">
                                        {m.roleKeys.map(getRoleLabelForKey).join(' · ') || '—'}
                                      </td>
                                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                                        {m.completedPiecesCount}/{m.assignedPiecesCount}
                                        {m.reworkPiecesCount > 0 && (
                                          <span className="text-amber-600 ml-1">
                                            ({m.reworkPiecesCount} rev.)
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                                        {formatCurrency(m.directPaidCost)}
                                      </td>
                                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                                        {formatCurrency(
                                          m.proratedPayoutFixedCost + m.manualMonthlyFixedTotal
                                        )}
                                      </td>
                                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">
                                        {formatCurrency(m.pendingPieceCost)}
                                      </td>
                                      <td className="px-4 py-2.5 text-right tabular-nums font-bold text-slate-900">
                                        {formatCurrency(m.totalAttributedCost)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : activeDetailTab === 'clients' ? (
                            /* Client P&L Table inside Cell */
                            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                              {ca.clientRows.length === 0 ? (
                                <div className="p-6 text-center text-xs text-slate-500">
                                  Esta célula no tuvo cuentas asignadas en {periodLabel}.
                                </div>
                              ) : (
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                                    <tr>
                                      <th className="px-4 py-2.5 font-semibold">Cuenta</th>
                                      <th className="px-4 py-2.5 font-semibold text-right">
                                        Facturado
                                      </th>
                                      <th className="px-4 py-2.5 font-semibold text-right">
                                        Costo Directo
                                      </th>
                                      <th className="px-4 py-2.5 font-semibold text-right">
                                        Fijo Prorr.
                                      </th>
                                      <th className="px-4 py-2.5 font-semibold text-right">
                                        Margen Cuenta
                                      </th>
                                      <th className="px-4 py-2.5 font-semibold text-right">
                                        Entregas
                                      </th>
                                      <th className="px-4 py-2.5 font-semibold text-right">
                                        Vistas / Leads
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {ca.clientRows.map((cr) => (
                                      <tr key={cr.clientId} className="hover:bg-slate-50/70">
                                        <td className="px-4 py-2.5">
                                          <div className="font-semibold text-slate-900">
                                            {cr.client?.name || `Cuenta eliminada (${cr.clientId})`}
                                          </div>
                                          <div className="text-[11px] text-slate-500">
                                            {!cr.hasAgreement
                                              ? 'Sin acuerdo activo en el período'
                                              : cr.singleOrderRevenue > 0
                                                ? `Abono + Pedidos Únicos`
                                                : `Abono mensual`}
                                            {cr.activeMonths.length > 0 &&
                                              cr.activeMonths.length < periodMonthsCount && (
                                                <span className="text-blue-700 font-medium">
                                                  {' '}
                                                  · Vigente: {cr.activeMonths.map((mn) => mn.slice(0, 3)).join(', ')}
                                                </span>
                                              )}
                                            {cr.isSharedWithOtherCells && ' · Compartida en otra célula'}
                                          </div>
                                        </td>
                                        <td className="px-4 py-2.5 text-right tabular-nums">
                                          <div className="font-semibold text-slate-900">
                                            {formatCurrency(cr.totalRevenue)}
                                          </div>
                                          {cr.pendingRevenue > 0 && (
                                            <div className="text-[11px] text-amber-600">
                                              Pend. {formatCurrency(cr.pendingRevenue)}
                                            </div>
                                          )}
                                        </td>
                                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                                          {formatCurrency(cr.directPaidCost)}
                                        </td>
                                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">
                                          {formatCurrency(cr.proratedCellFixedCost)}
                                        </td>
                                        <td
                                          className={`px-4 py-2.5 text-right tabular-nums font-bold ${
                                            cr.netMargin >= 0
                                              ? 'text-emerald-700'
                                              : 'text-rose-700'
                                          }`}
                                        >
                                          <div>{formatCurrency(cr.netMargin)}</div>
                                          <div className="text-[11px] font-normal">
                                            {cr.marginPct.toFixed(0)}%
                                          </div>
                                        </td>
                                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                                          {cr.completedPieces}/{cr.totalPieces} (
                                          {cr.deliveryRatePct.toFixed(0)}%)
                                        </td>
                                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                                          {formatCompactNumber(cr.organicViews)} vistas ·{' '}
                                          {cr.leadsCount} leads
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          ) : (
                            /* History & Monthly Billing Tab */
                            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                              {/* Monthly Billed History Table */}
                              <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
                                  <div>
                                    <h4 className="text-xs font-bold text-slate-800">
                                      Histórico Facturado Mensual
                                    </h4>
                                    <p className="text-[11px] text-slate-500">
                                      Conserva la composición y facturación exacta de cada mes ante traspasos o bajas.
                                    </p>
                                  </div>
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50/60 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                                      <tr>
                                        <th className="px-3 py-2 font-semibold">Mes</th>
                                        <th className="px-3 py-2 font-semibold text-center">
                                          Cuentas / Eq.
                                        </th>
                                        <th className="px-3 py-2 font-semibold text-right">
                                          Facturado
                                        </th>
                                        <th className="px-3 py-2 font-semibold text-right">
                                          Costo Eq.
                                        </th>
                                        <th className="px-3 py-2 font-semibold text-right">
                                          Margen
                                        </th>
                                        {canEdit && (
                                          <th className="px-3 py-2 font-semibold text-right">
                                            Cierre
                                          </th>
                                        )}
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {ca.monthlyBreakdown.map((mb) => {
                                        const isInActivePeriod = periodMonths.some(
                                          (pm) => normalizeText(pm) === normalizeText(mb.month)
                                        );
                                        const isSavingThis =
                                          savingSnapshotKey === `${ca.cell.id}:${mb.month}`;
                                        const snapBilled = mb.snapshot?.billedRevenue;
                                        return (
                                          <tr
                                            key={mb.month}
                                            className={
                                              isInActivePeriod
                                                ? 'bg-blue-50/30 hover:bg-blue-50/50'
                                                : 'hover:bg-slate-50/70'
                                            }
                                          >
                                            <td className="px-3 py-2">
                                              <div className="flex items-center gap-1.5">
                                                <span className="font-semibold text-slate-800">
                                                  {mb.month}
                                                </span>
                                                {mb.isFrozen ? (
                                                  <span
                                                    title={`Cierre guardado el ${new Date(
                                                      mb.snapshot?.updatedAt || ''
                                                    ).toLocaleDateString('es-AR')}`}
                                                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded"
                                                  >
                                                    <Lock size={9} />
                                                    Cerrado
                                                  </span>
                                                ) : !mb.inValidityRange ? (
                                                  <span className="text-[10px] text-slate-400">
                                                    Sin vigencia
                                                  </span>
                                                ) : (
                                                  <span className="text-[10px] text-slate-400">
                                                    En vivo
                                                  </span>
                                                )}
                                              </div>
                                            </td>
                                            <td className="px-3 py-2 text-center tabular-nums text-slate-600">
                                              {mb.inValidityRange
                                                ? `${mb.clientIds.length} ctas · ${mb.memberIds.length} eq.`
                                                : '—'}
                                            </td>
                                            <td className="px-3 py-2 text-right tabular-nums">
                                              <div className="font-semibold text-slate-900">
                                                {mb.inValidityRange
                                                  ? formatCurrency(
                                                      typeof snapBilled === 'number' &&
                                                        mb.liveBilledRevenue === 0
                                                        ? snapBilled
                                                        : mb.billedRevenue
                                                    )
                                                  : '—'}
                                              </div>
                                              {mb.isFrozen &&
                                                typeof snapBilled === 'number' &&
                                                mb.liveBilledRevenue > 0 &&
                                                Math.round(snapBilled) !==
                                                  Math.round(mb.liveBilledRevenue) && (
                                                  <div className="text-[10px] text-slate-500">
                                                    Cierre: {formatCurrency(snapBilled)}
                                                  </div>
                                                )}
                                            </td>
                                            <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                                              {mb.inValidityRange
                                                ? formatCurrency(mb.teamCost)
                                                : '—'}
                                            </td>
                                            <td
                                              className={`px-3 py-2 text-right tabular-nums font-semibold ${
                                                !mb.inValidityRange
                                                  ? 'text-slate-400'
                                                  : mb.netMargin >= 0
                                                    ? 'text-emerald-700'
                                                    : 'text-rose-700'
                                              }`}
                                            >
                                              {mb.inValidityRange
                                                ? formatCurrency(mb.netMargin)
                                                : '—'}
                                            </td>
                                            {canEdit && (
                                              <td className="px-3 py-2 text-right">
                                                {mb.inValidityRange && (
                                                  <button
                                                    type="button"
                                                    disabled={isSavingThis}
                                                    onClick={() =>
                                                      handleSaveMonthSnapshot(
                                                        ca.cell,
                                                        mb.month,
                                                        mb
                                                      )
                                                    }
                                                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-40 whitespace-nowrap"
                                                  >
                                                    {isSavingThis
                                                      ? 'Guardando...'
                                                      : mb.isFrozen
                                                        ? 'Actualizar'
                                                        : 'Guardar cierre'}
                                                  </button>
                                                )}
                                              </td>
                                            )}
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>

                              {/* Cell Movement History Feed (strictly 4 event types) */}
                              <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
                                  <h4 className="text-xs font-bold text-slate-800">
                                    Movimientos de Cuentas y Equipo
                                  </h4>
                                  <p className="text-[11px] text-slate-500">
                                    Registro exclusivo de altas y desasignaciones de clientes e integrantes.
                                  </p>
                                </div>
                                {ca.historyEvents.length === 0 ? (
                                  <div className="p-6 text-center text-xs text-slate-500">
                                    Aún no hay movimientos registrados. Se guardarán automáticamente al asignar o quitar cuentas e integrantes.
                                  </div>
                                ) : (
                                  <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                                    {ca.historyEvents.map((ev, evIdx) => {
                                      const isAdded =
                                        ev.type === 'client_added' || ev.type === 'member_added';
                                      const isClient =
                                        ev.type === 'client_added' || ev.type === 'client_removed';
                                      const labelText =
                                        ev.type === 'client_added'
                                          ? 'Cliente asignado'
                                          : ev.type === 'client_removed'
                                            ? 'Cliente desasignado / baja'
                                            : ev.type === 'member_added'
                                              ? 'Integrante asignado'
                                              : 'Integrante desasignado';
                                      return (
                                        <div
                                          key={`${ev.id}-${evIdx}`}
                                          className="px-4 py-2.5 flex items-start gap-2.5 text-xs"
                                        >
                                          <span
                                            className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                              isAdded
                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                                            }`}
                                          >
                                            {isAdded ? (
                                              <UserPlus size={12} />
                                            ) : (
                                              <UserMinus size={12} />
                                            )}
                                          </span>
                                          <div className="min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="font-semibold text-slate-900 truncate">
                                                {ev.entityName}
                                              </span>
                                              <span className="text-[11px] font-medium text-slate-500 shrink-0">
                                                Vigencia: {ev.effectiveMonth}
                                              </span>
                                            </div>
                                            <div className="text-[11px] text-slate-600 mt-0.5">
                                              <span
                                                className={
                                                  isAdded ? 'text-emerald-700' : 'text-rose-700'
                                                }
                                              >
                                                {labelText}
                                              </span>
                                              {!isClient && ev.roleLabel && ` · ${ev.roleLabel}`}
                                              {ev.note && ` · Motivo: ${ev.note}`}
                                            </div>
                                            <div className="text-[10px] text-slate-400 mt-0.5">
                                              {new Date(ev.timestamp).toLocaleDateString('es-AR', {
                                                day: '2-digit',
                                                month: 'short',
                                                year: 'numeric',
                                              })}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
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

          {/* Unassigned Accounts & Free Talents Section */}
          {(portfolioSummary.unassignedClients.length > 0 ||
            portfolioSummary.unassignedCoreMembers.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Cuentas sin Célula ({portfolioSummary.unassignedClients.length})
                  </h4>
                  {canEdit && portfolioSummary.unassignedClients.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        openCreateModal(
                          portfolioSummary.unassignedClients.slice(0, 5).map((c) => c.id)
                        )
                      }
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
                    >
                      + Armar célula con estas cuentas
                    </button>
                  )}
                </div>
                {portfolioSummary.unassignedClients.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Todas las cuentas están asignadas al menos a una célula activa.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {portfolioSummary.unassignedClients.map((c) => (
                      <span
                        key={c.id}
                        className="text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1"
                      >
                        {c.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Talento Disponible Sin Célula ({portfolioSummary.unassignedCoreMembers.length})
                  </h4>
                </div>
                {portfolioSummary.unassignedCoreMembers.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Todos los diseñadores, editores, CMs y directores creativos participan en al menos una célula activa.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {portfolioSummary.unassignedCoreMembers.map(({ user, roleLabel }) => (
                      <span
                        key={user.id}
                        className="text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1"
                      >
                        {user.name} <span className="text-slate-400">· {roleLabel}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingCellId ? 'Editar Célula de Trabajo' : 'Armar Nueva Célula de Trabajo'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Elige integrantes por rol, asigna cuentas y define costos fijos opcionales o metas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Basic Metadata & Effective Month */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nombre de la Célula *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ej: Célula Alfa · Remax Norte"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Estado
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as 'Activa' | 'Inactiva')}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Activa">Activa</option>
                    <option value="Inactiva">Inactiva (Archivada)</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {editingCellId ? 'Vigencia del cambio' : 'Vigente desde'}
                  </label>
                  <select
                    value={formEffectiveMonth}
                    onChange={(e) => setFormEffectiveMonth(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {ALL_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-[11px] text-slate-600 flex items-center gap-2">
                <Calendar size={14} className="text-slate-400 shrink-0" />
                <span>
                  {editingCellId
                    ? `Los meses anteriores a ${formEffectiveMonth} conservarán su equipo, cuentas y facturación histórica sin modificarse.`
                    : `Si la célula ya operaba desde inicio de año, puedes elegir Enero como mes inicial.`}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Enfoque / Notas de la Célula (opcional)
                </label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Ej: Cuentas de alto volumen de propiedades o cuentas con foco orgánico"
                  className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* 4-Role Team Selector */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Integrantes por Rol ({formSelectedMembers.length} seleccionados)
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Puedes dejar roles vacantes si la célula opera con 3 perfiles
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {ROLE_CONFIG.map((cfg) => {
                    const roleUsers = usersByCellRole[cfg.key];
                    const selectedForSlot = formRoleSlots[cfg.key] || [];
                    return (
                      <div
                        key={cfg.key}
                        className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/50"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${cfg.accentText}`}>
                            {cfg.icon}
                            {cfg.label}
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {selectedForSlot.length} selec.
                          </span>
                        </div>
                        {roleUsers.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            No hay usuarios con el rol {cfg.label}.
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                            {roleUsers.map((u) => {
                              const checked = selectedForSlot.includes(u.id);
                              const otherCellsCount = (memberActiveCellsMap.get(u.id) || []).filter(
                                (c) => c.id !== editingCellId
                              ).length;
                              return (
                                <button
                                  key={u.id}
                                  type="button"
                                  onClick={() => toggleRoleMember(cfg.key, u.id)}
                                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left text-xs transition-colors ${
                                    checked
                                      ? 'bg-blue-50 border-blue-300 text-slate-900 font-semibold'
                                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <span className="truncate pr-2">{u.name || u.email}</span>
                                  <span className="flex items-center gap-1.5 shrink-0">
                                    {otherCellsCount > 0 && (
                                      <span className="text-[10px] text-amber-700">
                                        +{otherCellsCount} cél.
                                      </span>
                                    )}
                                    <span
                                      className={`w-4 h-4 rounded flex items-center justify-center border ${
                                        checked
                                          ? 'bg-blue-600 border-blue-600 text-white'
                                          : 'border-slate-300 bg-white'
                                      }`}
                                    >
                                      {checked && <Check size={11} />}
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Optional Per-Member Fixed Monthly Cost Override */}
              {formSelectedMembers.length > 0 && (
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
                  <div className="mb-2.5">
                    <h4 className="text-xs font-bold text-slate-800">
                      Costo Fijo / Retainer Mensual por Integrante en esta Célula (opcional)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Útil para sueldos mensuales de CM o Director Creativo que no se liquidan por pieza en Cobranzas/Liquidaciones. Se suma al pago real por pieza.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {formSelectedMembers.map((mid) => {
                      const u = userMap.get(mid);
                      return (
                        <div
                          key={mid}
                          className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5"
                        >
                          <span className="text-xs font-medium text-slate-800 truncate">
                            {u?.name || mid}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-xs text-slate-400">$</span>
                            <input
                              type="number"
                              min={0}
                              step="1000"
                              value={formMemberCosts[mid] || ''}
                              onChange={(e) =>
                                setFormMemberCosts((prev) => ({
                                  ...prev,
                                  [mid]: e.target.value,
                                }))
                              }
                              placeholder="0 / mes"
                              className="w-28 px-2 py-1 border border-slate-200 rounded-md text-xs text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Client Assignment */}
              <div className="border border-slate-200 rounded-xl p-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      Cuentas Asignadas ({formClientIds.length})
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Si seleccionas una cuenta que ya está en otra célula activa, se mostrará un aviso de solapamiento.
                    </p>
                  </div>
                  <input
                    type="text"
                    value={clientPickerSearch}
                    onChange={(e) => setClientPickerSearch(e.target.value)}
                    placeholder="Filtrar cuentas..."
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
                  {filteredPickerClients.map((client) => {
                    const checked = formClientIds.includes(client.id);
                    const otherCells = (clientCellMap.get(client.id) || []).filter(
                      (c) => c.id !== editingCellId
                    );
                    return (
                      <button
                        key={client.id}
                        type="button"
                        onClick={() => toggleFormClient(client.id)}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left text-xs transition-colors ${
                          checked
                            ? 'bg-blue-50 border-blue-300 text-slate-900 font-semibold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate">{client.name}</div>
                          {otherCells.length > 0 && (
                            <div className="text-[10px] text-amber-700 truncate">
                              Ya en: {otherCells.map((o) => o.name).join(', ')}
                            </div>
                          )}
                        </div>
                        <span
                          className={`w-4 h-4 rounded shrink-0 flex items-center justify-center border ${
                            checked
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check size={11} />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <label className="mt-3 flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={syncClientUsers}
                    onChange={(e) => setSyncClientUsers(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>
                    Sincronizar los integrantes de esta célula con el <strong>Equipo Asignado</strong> de las cuentas seleccionadas
                  </span>
                </label>
              </div>

              {/* Movement Diff Preview & Reason Note (Edit mode when composition changes) */}
              {modalMovementDiff && modalMovementDiff.hasAnyChange && (
                <div className="border border-blue-200 bg-blue-50/50 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <History size={14} className="text-blue-600" />
                      Movimientos a guardar en el historial (desde {formEffectiveMonth})
                    </h4>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    {modalMovementDiff.addedClients.map((cid) => (
                      <span
                        key={`ac-${cid}`}
                        className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium"
                      >
                        + Cliente: {clientMap.get(cid)?.name || cid}
                      </span>
                    ))}
                    {modalMovementDiff.removedClients.map((cid) => (
                      <span
                        key={`rc-${cid}`}
                        className="px-2 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 font-medium"
                      >
                        − Cliente (baja/traspaso): {clientMap.get(cid)?.name || cid}
                      </span>
                    ))}
                    {modalMovementDiff.addedMembers.map((mid) => (
                      <span
                        key={`am-${mid}`}
                        className="px-2 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 font-medium"
                      >
                        + Integrante: {userMap.get(mid)?.name || mid}
                      </span>
                    ))}
                    {modalMovementDiff.removedMembers.map((mid) => (
                      <span
                        key={`rm-${mid}`}
                        className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-medium"
                      >
                        − Integrante: {userMap.get(mid)?.name || mid}
                      </span>
                    ))}
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Motivo del movimiento (opcional)
                    </label>
                    <input
                      type="text"
                      value={formMovementNote}
                      onChange={(e) => setFormMovementNote(e.target.value)}
                      placeholder="Ej: Baja del cliente o traspaso a otra célula"
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}

              {/* Optional KPI Targets */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Meta Facturación Mensual (opcional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="10000"
                    value={formTargetRevenue}
                    onChange={(e) => setFormTargetRevenue(e.target.value)}
                    placeholder="Ej: 1500000"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Meta Margen Neto % (opcional)
                  </label>
                  <input
                    type="number"
                    min={-100}
                    max={100}
                    value={formTargetMargin}
                    onChange={(e) => setFormTargetMargin(e.target.value)}
                    placeholder="Ej: 45"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Meta Cumplimiento Entregas % (opcional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formTargetDelivery}
                    onChange={(e) => setFormTargetDelivery(e.target.value)}
                    placeholder="Ej: 90"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  {editingCellId && canEdit && (
                    confirmDeleteId === editingCellId ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-rose-700 font-semibold">
                          ¿Eliminar esta célula?
                        </span>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleConfirmDelete(editingCellId)}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          {isDeleting ? 'Eliminando...' : 'Confirmar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(editingCellId)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                      >
                        <Trash2 size={14} />
                        Eliminar Célula
                      </button>
                    )
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-xl border border-slate-200 whitespace-nowrap shrink-0"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    {isSaving
                      ? 'Guardando...'
                      : editingCellId
                        ? 'Guardar Cambios'
                        : 'Crear Célula'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Member Detail & Activity Audit Sheet Modal */}
      {memberSheetTarget && (() => {
        const targetCellAnalytics = cellAnalyticsList.find(
          (ca) => ca.cell.id === memberSheetTarget.cellId
        );
        const targetMember = targetCellAnalytics?.members.find(
          (m) => m.memberId === memberSheetTarget.memberId
        );
        if (!targetCellAnalytics || !targetMember) return null;

        const memberSummary: MemberSheetSummaryData = {
          memberId: targetMember.memberId,
          user: targetMember.user,
          roleLabels: targetMember.roleKeys.map(getRoleLabelForKey),
          activeMonths: targetMember.activeMonths,
          isSharedAcrossCells: targetMember.isSharedAcrossCells,
          activeCellCount: targetMember.activeCellCount,
          prorationShare: targetMember.prorationShare,
          directPaidCost: targetMember.directPaidCost,
          pendingPieceCost: targetMember.pendingPieceCost,
          proratedPayoutFixedCost: targetMember.proratedPayoutFixedCost,
          manualMonthlyFixedTotal: targetMember.manualMonthlyFixedTotal,
          totalAttributedCost: targetMember.totalAttributedCost,
          assignedPiecesCount: targetMember.assignedPiecesCount,
          completedPiecesCount: targetMember.completedPiecesCount,
          reworkPiecesCount: targetMember.reworkPiecesCount,
          paidOutputsCount: targetMember.paidOutputsCount,
        };

        const cellClientMonthsMap: Record<string, string[]> = {};
        targetCellAnalytics.clientRows.forEach((cr) => {
          cellClientMonthsMap[cr.clientId] = cr.activeMonths;
        });

        return (
          <WorkCellMemberModal
            cell={targetCellAnalytics.cell}
            member={memberSummary}
            cellClientIds={targetCellAnalytics.clientRows.map((cr) => cr.clientId)}
            cellClientMonthsMap={cellClientMonthsMap}
            clients={clients}
            campaigns={campaigns}
            outputs={outputs}
            payouts={payouts}
            periodMode={periodMode}
            selectedMonth={selectedMonth}
            periodMonths={periodMonths}
            periodQuarters={periodQuarters}
            periodLabel={periodLabel}
            onClose={() => setMemberSheetTarget(null)}
          />
        );
      })()}
    </div>
  );
};
