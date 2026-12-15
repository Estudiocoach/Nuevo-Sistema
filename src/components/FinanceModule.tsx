import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { loadPdfLibs } from '../lib/loadPdfLibs';
import { addLogoToPDF } from '../lib/pdfUtils';
import { 
  DollarSign, 
  TrendingUp, 
  Users, 
  FileText, 
  CheckCircle, 
  AlertCircle, 
  Calendar, 
  Plus, 
  ChevronRight,
  PieChart,
  Table as TableIcon,
  Settings,
  ArrowUpRight,
  ArrowDownRight,
  CreditCard,
  Briefcase,
  X,
  Edit,
  Trash,
  Download,
  Trash2,
  ShoppingBag,
  Globe,
  ExternalLink,
  CalendarRange,
  Search,
  Filter,
  Check,
  Clock,
  Sparkles,
  Pause,
  Play,
  MoreHorizontal,
  CalendarDays,
  Video
} from 'lucide-react';
import { toast } from 'sonner';
import { 
  Client, 
  User, 
  FinancialService, 
  ClientAgreement, 
  TeamOutput, 
  TeamPayout,
  Quarter,
  PaymentStatus,
  Campaign,
  CalendarContent,
  ElementValue,
  SingleClientOrder
} from '../types';
import { matchesCampaignClient } from '../lib/campaignUtils';
import { standardizeDate } from '../lib/dateUtils';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart as RechartsPieChart,
  Pie,
  Cell
} from 'recharts';

type FinanceTabId = 'gantt' | 'team_gantt' | 'dashboard' | 'billing' | 'payouts' | 'services';
type FinanceSectionId = 'cobranzas' | 'equipo_pagos' | 'dashboard' | 'all';

interface FinanceModuleProps {
  section?: FinanceSectionId;
  clients: Client[];
  users: User[];
  services: FinancialService[];
  agreements: ClientAgreement[];
  outputs: TeamOutput[];
  payouts: TeamPayout[];
  elementValues: ElementValue[];
  campaigns: Campaign[];
  singleClientOrders?: SingleClientOrder[];
  activeQuarter: Quarter;
  selectedClientId: string;
  initialTab?: FinanceTabId;
  onAddService: (service: Partial<FinancialService>) => Promise<void>;
  onUpdateService: (service: FinancialService) => Promise<void>;
  onDeleteService: (id: string) => Promise<void>;
  onAddElementValue: (element: Partial<ElementValue>) => Promise<void>;
  onAddAgreement: (agreement: Partial<ClientAgreement>) => Promise<void>;
  onUpdateAgreement: (agreement: ClientAgreement) => Promise<void>;
  onDeleteAgreement?: (id: string) => Promise<void>;
  onUpdateOutput: (output: TeamOutput) => Promise<void>;
  onUpdateElement: (element: ElementValue) => Promise<void>;
  onDeleteElement: (id: string) => Promise<void>;
  onApprovePayout: (payout: TeamPayout) => Promise<void>;
  onUpdateSingleClientOrder?: (order: SingleClientOrder) => Promise<void>;
  onDeleteSingleClientOrder?: (id: string) => Promise<void>;
  onNavigateToContent?: (contentId: string) => void;
  onNavigateToClientesUnicos?: () => void;
  onTabChange?: (tab: string) => void;
}

const SECTION_TABS_MAP: Record<FinanceSectionId, FinanceTabId[]> = {
  cobranzas: ['gantt', 'billing', 'services'],
  equipo_pagos: ['team_gantt', 'payouts'],
  dashboard: ['dashboard'],
  all: ['gantt', 'team_gantt', 'dashboard', 'billing', 'payouts', 'services'],
};

const FinanceModule: React.FC<FinanceModuleProps> = ({
  section = 'all',
  clients,
  users,
  services,
  agreements,
  outputs,
  payouts,
  elementValues,
  campaigns,
  singleClientOrders = [],
  activeQuarter,
  selectedClientId,
  initialTab,
  onAddService,
  onUpdateService,
  onDeleteService,
  onAddElementValue,
  onAddAgreement,
  onUpdateAgreement,
  onDeleteAgreement,
  onUpdateOutput,
  onUpdateElement,
  onDeleteElement,
  onApprovePayout,
  onUpdateSingleClientOrder,
  onDeleteSingleClientOrder,
  onNavigateToContent,
  onNavigateToClientesUnicos,
  onTabChange
}) => {
  const allowedTabsForSection = SECTION_TABS_MAP[section] || SECTION_TABS_MAP.all;
  const resolveDefaultTabForSection = (candidate?: FinanceTabId): FinanceTabId => {
    if (candidate && allowedTabsForSection.includes(candidate)) return candidate;
    return allowedTabsForSection[0];
  };

  const [activeTab, setActiveTab] = useState<FinanceTabId>(() => resolveDefaultTabForSection(initialTab));

  useEffect(() => {
    setActiveTab((prev) => {
      if (initialTab && allowedTabsForSection.includes(initialTab)) return initialTab;
      if (allowedTabsForSection.includes(prev)) return prev;
      return allowedTabsForSection[0];
    });
  }, [section, initialTab]);

  const handleTabChange = (tab: FinanceTabId) => {
    setActiveTab(tab);
    if (onTabChange) onTabChange(tab);
  };
  const [isAddingAgreement, setIsAddingAgreement] = useState(false);
  const [creationType, setCreationType] = useState<'none' | 'service' | 'element'>('none');
  const [selectedPayoutId, setSelectedPayoutId] = useState<string | null>(null);
  const [modalClientId, setModalClientId] = useState<string>('all');
  const [localBonusAmount, setLocalBonusAmount] = useState<number>(0);
  const [modalExtraServices, setModalExtraServices] = useState<{ serviceId: string, quantity: number }[]>([]);
  const [modalMobilityAmount, setModalMobilityAmount] = useState<number>(0);

  const [selectedAgreementId, setSelectedAgreementId] = useState<string | null>(null);
  const [localAgreement, setLocalAgreement] = useState<ClientAgreement | null>(null);
  const [editingOutputId, setEditingOutputId] = useState<string | null>(null);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editingServiceData, setEditingServiceData] = useState<FinancialService | null>(null);
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [editingElementData, setEditingElementData] = useState<ElementValue | null>(null);
  const [isAddingElement, setIsAddingElement] = useState(false);
  const [singleOrderToDelete, setSingleOrderToDelete] = useState<SingleClientOrder | null>(null);
  const [isDeletingSingleOrder, setIsDeletingSingleOrder] = useState(false);
  const [editingValue, setEditingValue] = useState<string>('');
  const [newElement, setNewElement] = useState<Partial<ElementValue>>({ name: '', value: 0, category: 'General' });
  const [newServiceData, setNewServiceData] = useState<Partial<FinancialService>>({
    name: '',
      cost: 0,
    price: 0,
    projections: { Q1: 0, Q2: 0, Q3: 0, Q4: 0 }
  });
  const [newAgreement, setNewAgreement] = useState<Partial<ClientAgreement>>({
    clientId: '',
    serviceId: '',
    isSigned: false,
    quarter: activeQuarter,
    monthlyFees: {},
    paymentStatus: {}
  });

  const ALL_YEAR_MONTHS = [
    "Enero", "Febrero", "Marzo", 
    "Abril", "Mayo", "Junio", 
    "Julio", "Agosto", "Septiembre", 
    "Octubre", "Noviembre", "Diciembre"
  ];

  const quarterMonths: Record<Quarter, string[]> = {
    Q1: ["Enero", "Febrero", "Marzo"],
    Q2: ["Abril", "Mayo", "Junio"],
    Q3: ["Julio", "Agosto", "Septiembre"],
    Q4: ["Octubre", "Noviembre", "Diciembre"]
  };

  const months = quarterMonths[activeQuarter];

  // Gantt & Centralized Client Relationship State
  const [ganttViewMode, setGanttViewMode] = useState<'annual' | 'quarter'>('annual');
  const [ganttSearchQuery, setGanttSearchQuery] = useState('');
  const [ganttStatusFilter, setGanttStatusFilter] = useState<'all' | 'Activo' | 'Pausado' | 'Finalizado' | 'sin_acuerdo'>('all');

  // Team Gantt ("Gantt Anual & Equipo") State
  const [teamGanttViewMode, setTeamGanttViewMode] = useState<'annual' | 'quarter'>('annual');
  const [teamGanttSearchQuery, setTeamGanttSearchQuery] = useState('');
  const [teamGanttStatusFilter, setTeamGanttStatusFilter] = useState<'all' | 'pagado_q' | 'sin_pagos_q'>('all');

  // Economic Relation Modal State
  const [isRelationModalOpen, setIsRelationModalOpen] = useState(false);
  const [relClient, setRelClient] = useState<Client | null>(null);
  const [relAgreement, setRelAgreement] = useState<ClientAgreement | null>(null);
  const [relServiceId, setRelServiceId] = useState<string>('');
  const [relBaseFee, setRelBaseFee] = useState<number>(0);
  const [relStatus, setRelStatus] = useState<'Activo' | 'Pausado' | 'Finalizado'>('Activo');
  const [relStartMonth, setRelStartMonth] = useState<string>('Enero');
  const [relEndMonth, setRelEndMonth] = useState<string>('Diciembre');
  const [relActiveMonths, setRelActiveMonths] = useState<string[]>(ALL_YEAR_MONTHS);
  const [relDiscount, setRelDiscount] = useState<number>(0);
  const [relRenewalDate, setRelRenewalDate] = useState<string>('');
  const [relDescription, setRelDescription] = useState<string>('');
  const [relCommitments, setRelCommitments] = useState<{ text: string; completed: boolean }[]>([]);

  // Quick edit single month fee cell
  const [editingMonthCell, setEditingMonthCell] = useState<{
    agreement: ClientAgreement;
    month: string;
    amount: number;
  } | null>(null);

  const openEconomicRelationModal = (client: Client, existingAgg?: ClientAgreement | null) => {
    const agg = existingAgg || agreements.find(a => a.clientId === client.id) || null;
    setRelClient(client);
    setRelAgreement(agg);
    
    const defaultService = services.find(s => s.id === agg?.serviceId) || services[0];
    const initialBaseFee = agg?.baseMonthlyFee !== undefined 
      ? agg.baseMonthlyFee 
      : (agg?.monthlyFees ? (Object.values(agg.monthlyFees).find(v => (v || 0) > 0) || defaultService?.price || defaultService?.cost || 0) : (defaultService?.price || defaultService?.cost || 0));

    setRelServiceId(agg?.serviceId || defaultService?.id || '');
    setRelBaseFee(Number(initialBaseFee) || 0);
    setRelStatus(agg?.status || 'Activo');
    setRelStartMonth(agg?.startMonth || 'Enero');
    setRelEndMonth(agg?.endMonth || 'Diciembre');
    
    if (agg?.activeMonths && agg.activeMonths.length > 0) {
      setRelActiveMonths(agg.activeMonths);
    } else if (agg?.monthlyFees) {
      const fromFees = Object.keys(agg.monthlyFees).filter(m => (agg.monthlyFees[m] || 0) > 0);
      setRelActiveMonths(fromFees.length > 0 ? fromFees : ALL_YEAR_MONTHS);
    } else {
      setRelActiveMonths(ALL_YEAR_MONTHS);
    }

    setRelDiscount(agg?.discount || 0);
    setRelRenewalDate(agg?.renewalDate || '');
    setRelDescription(agg?.description || defaultService?.description || '');
    setRelCommitments(agg?.commitmentChecklist || []);
    setIsRelationModalOpen(true);
  };

  const handleApplyMonthRangePreset = (start: string, end: string) => {
    const sIdx = ALL_YEAR_MONTHS.indexOf(start);
    const eIdx = ALL_YEAR_MONTHS.indexOf(end);
    if (sIdx !== -1 && eIdx !== -1) {
      const min = Math.min(sIdx, eIdx);
      const max = Math.max(sIdx, eIdx);
      const slice = ALL_YEAR_MONTHS.slice(min, max + 1);
      setRelStartMonth(start);
      setRelEndMonth(end);
      setRelActiveMonths(slice);
    }
  };

  const handleToggleMonthPill = (month: string) => {
    setRelActiveMonths(prev => {
      if (prev.includes(month)) {
        return prev.filter(m => m !== month);
      } else {
        return [...prev, month];
      }
    });
  };

  const handleSaveEconomicRelation = async () => {
    if (!relClient) return;

    const updatedMonthlyFees: Record<string, number> = { ...(relAgreement?.monthlyFees || {}) };
    const updatedPaymentStatus: Record<string, PaymentStatus> = { ...(relAgreement?.paymentStatus || {}) };

    ALL_YEAR_MONTHS.forEach(m => {
      if (relActiveMonths.includes(m)) {
        if (!updatedMonthlyFees[m] || updatedMonthlyFees[m] === 0) {
          updatedMonthlyFees[m] = relBaseFee;
        }
        if (!updatedPaymentStatus[m]) {
          updatedPaymentStatus[m] = 'Pendiente';
        }
      } else {
        updatedMonthlyFees[m] = 0;
      }
    });

    const agreementPayload: ClientAgreement = {
      id: relAgreement?.id || `agg-${relClient.id}-${Date.now()}`,
      clientId: relClient.id,
      serviceId: relServiceId || services[0]?.id || '',
      isSigned: true,
      quarter: activeQuarter,
      year: new Date().getFullYear(),
      status: relStatus,
      startMonth: relStartMonth,
      endMonth: relEndMonth,
      activeMonths: relActiveMonths,
      baseMonthlyFee: relBaseFee,
      monthlyFees: updatedMonthlyFees,
      paymentStatus: updatedPaymentStatus,
      discount: relDiscount,
      renewalDate: relRenewalDate,
      description: relDescription,
      commitmentChecklist: relCommitments
    };

    if (relAgreement?.id) {
      await onUpdateAgreement(agreementPayload);
      toast.success(`Relación comercial con ${relClient.name} actualizada`);
    } else {
      await onAddAgreement(agreementPayload);
      toast.success(`Relación comercial dada de alta para ${relClient.name}`);
    }

    setIsRelationModalOpen(false);
    setRelClient(null);
    setRelAgreement(null);
  };

  const handleDeleteEconomicRelation = async () => {
    if (!relAgreement?.id) return;
    if (confirm(`¿Estás seguro de eliminar el acuerdo económico de este cliente?`)) {
      if (onDeleteAgreement) {
        await onDeleteAgreement(relAgreement.id);
      }
      setIsRelationModalOpen(false);
      setRelClient(null);
      setRelAgreement(null);
    }
  };

  const handleTogglePaymentStatusFromGantt = (agg: ClientAgreement, month: string) => {
    const current = agg.paymentStatus?.[month] || 'Pendiente';
    const next: PaymentStatus = current === 'Pendiente' ? 'Pagado' : current === 'Pagado' ? 'Atrasado' : 'Pendiente';
    const updated: ClientAgreement = {
      ...agg,
      paymentStatus: {
        ...(agg.paymentStatus || {}),
        [month]: next
      }
    };
    void onUpdateAgreement(updated);
  };

  const handleActivateMonthFromGantt = (agg: ClientAgreement, month: string) => {
    const currentActive = agg.activeMonths || Object.keys(agg.monthlyFees || {}).filter(m => (agg.monthlyFees[m] || 0) > 0);
    const updatedActive = Array.from(new Set([...currentActive, month]));
    const defaultFee = agg.baseMonthlyFee || services.find(s => s.id === agg.serviceId)?.price || 0;
    const updated: ClientAgreement = {
      ...agg,
      activeMonths: updatedActive,
      monthlyFees: {
        ...(agg.monthlyFees || {}),
        [month]: defaultFee
      },
      paymentStatus: {
        ...(agg.paymentStatus || {}),
        [month]: agg.paymentStatus?.[month] || 'Pendiente'
      }
    };
    void onUpdateAgreement(updated);
    toast.success(`Mes de ${month} activado con cuota base`);
  };

  const handleQuickSaveMonthFee = (agg: ClientAgreement, month: string, newFee: number) => {
    const updated: ClientAgreement = {
      ...agg,
      monthlyFees: {
        ...(agg.monthlyFees || {}),
        [month]: Number(newFee)
      }
    };
    void onUpdateAgreement(updated);
    setEditingMonthCell(null);
    toast.success(`Monto de ${month} actualizado a $${Number(newFee).toLocaleString()}`);
  };

  const handleToggleClientStatus = (agg: ClientAgreement) => {
    const nextStatus: 'Activo' | 'Pausado' = agg.status === 'Activo' ? 'Pausado' : 'Activo';
    const updated: ClientAgreement = {
      ...agg,
      status: nextStatus
    };
    void onUpdateAgreement(updated);
    toast.success(`Cliente ${nextStatus === 'Pausado' ? 'pausado' : 'reactivado'}`);
  };

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const d = new Date();
    const allMonths = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const currentMonthName = allMonths[d.getMonth()];
    return months.includes(currentMonthName) ? currentMonthName : months[0];
  });

  // Ensure selectedMonth updates when the activeQuarter changes (without overriding cross-quarter selections from Annual Gantt)
  const prevQuarterRef = React.useRef<Quarter>(activeQuarter);
  React.useEffect(() => {
    if (prevQuarterRef.current !== activeQuarter) {
      prevQuarterRef.current = activeQuarter;
      if (!months.includes(selectedMonth)) {
        setSelectedMonth(months[0]);
      }
    }
  }, [activeQuarter, months, selectedMonth]);

  // Sync localBonusAmount with extra services and mobility
  useEffect(() => {
    const servicesTotal = modalExtraServices.reduce((acc, curr) => {
      const service = services.find(s => s.id === curr.serviceId);
      return acc + (service?.cost || service?.basePrice || 0) * curr.quantity;
    }, 0);
    setLocalBonusAmount(servicesTotal + modalMobilityAmount);
  }, [modalExtraServices, modalMobilityAmount, services]);

  // Synchronize modal state with existing payout data
  useEffect(() => {
    if (selectedPayoutId) {
      const existingPayout = payouts.find(p => 
        p.memberId === selectedPayoutId && 
        p.month.toLowerCase().includes(selectedMonth.toLowerCase())
      );
      if (existingPayout) {
        setModalExtraServices(existingPayout.extraServices || []);
        setModalMobilityAmount(existingPayout.mobilityAmount || 0);
      } else {
        setModalExtraServices([]);
        setModalMobilityAmount(0);
      }
    }
  }, [selectedPayoutId, selectedMonth, payouts]);
  
  const generatePDF = async (payout: TeamPayout, userName: string, detailedOutputs: any[], groupedByClient: any[]) => {
    try {
      console.log('Generating PDF for:', userName);
      const { jsPDF, autoTable } = await loadPdfLibs();
      const doc = new jsPDF();
      
      if (typeof (doc as any).autoTable !== 'function' && typeof autoTable !== 'function') {
        console.error('autoTable is not available');
        return;
      }
      
      await addLogoToPDF(doc, 20, 15, 20, 20);

      // Header
      doc.setFontSize(22);
      doc.setTextColor(15, 23, 42); // slate-900
      doc.text("ESTUDIO COACH", 45, 30);
      
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text("Detalle de Liquidación de Producción", 45, 38);
      
      // Info Grid
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(`Miembro: ${userName}`, 20, 50);
      doc.text(`Periodo: ${selectedMonth}`, 20, 56);
      doc.text(`Fecha Emisión: ${new Date().toLocaleDateString()}`, 140, 50);
      
      let currentY = 70;
  
      // Production Table
      doc.setFontSize(12);
      doc.text("PRODUCCIÓN MENSUAL", 20, currentY);
      currentY += 5;
  
      const tableData = detailedOutputs
        .filter(p => p.originalOutput?.status === 'Pagado')
        .map(p => [
          p.clientName,
          p.title,
          p.resolvedFormat || p.calendarPiece?.format || 'Varios',
          `$${p.payment.toLocaleString()}`
        ]);
  
      autoTable(doc, {
        startY: currentY,
        head: [['Cuenta', 'Contenido', 'Formato', 'Monto']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8 },
        bodyStyles: { fontSize: 8 },
        margin: { left: 20, right: 20 }
      });
  
      currentY = (doc as any).lastAutoTable?.finalY + 15 || currentY + 20;
  
      // Extras Table (if any)
      const activeExtras = (payout.extraServices || []).map(e => {
          const s = services.find(srv => srv.id === e.serviceId);
          return [s?.name || 'Servicio', e.quantity, `$${((s?.cost || s?.basePrice || 0) * e.quantity).toLocaleString()}`];
      });
      if ((payout.mobilityAmount || 0) > 0) {
          activeExtras.push(['Movilidad / Viáticos', '1', `$${(payout.mobilityAmount || 0).toLocaleString()}`]);
      }
  
      // Fallback for legacy bonus amounts without breakdown
      if (activeExtras.length === 0 && payout.bonusAmount > 0) {
        activeExtras.push(['Otros Conceptos / Bonus', '1', `$${payout.bonusAmount.toLocaleString()}`]);
      }
  
      if (activeExtras.length > 0) {
          doc.setFontSize(12);
          doc.text("SERVICIOS EXTRAS Y OTROS", 20, currentY);
          currentY += 5;
  
          autoTable(doc, {
              startY: currentY,
              head: [['Servicio', 'Cantidad', 'Monto']],
              body: activeExtras,
              theme: 'grid',
              headStyles: { fillColor: [59, 130, 246], textColor: 255, fontSize: 8 },
              bodyStyles: { fontSize: 8 },
              margin: { left: 20, right: 20 }
          });
          currentY = (doc as any).lastAutoTable?.finalY + 15 || currentY + 20;
      }
  
      // Totals
      const piecesTotal = detailedOutputs
        .filter(p => p.originalOutput?.status === 'Pagado')
        .reduce((acc, p) => acc + (p.originalOutput?.finalTeamPayment || 0), 0);
      
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text(`Subtotal Producción: $${piecesTotal.toLocaleString()}`, 110, currentY);
      currentY += 8;
      doc.text(`Total Otros Servicios: $${(payout.bonusAmount || 0).toLocaleString()}`, 110, currentY);
      currentY += 12;
      
      doc.setFontSize(18);
      doc.setTextColor(37, 99, 235); // blue-600
      doc.text(`TOTAL A LIQUIDAR: $${(piecesTotal + (payout.bonusAmount || 0)).toLocaleString()}`, 110, currentY);
  
      // Footer
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text("Esta es una comanda de validación de producción mensual.", 20, 280);
      doc.text("Estudio Coach - Administración", 20, 285);
  
      doc.save(`Liquidacion_${userName.replace(' ', '_')}_${selectedMonth}.pdf`);
    } catch (err) {
      console.error('Error generating PDF:', err);
    }
  };

  // --- Calculations ---

  const isContentReadyForLiquidation = (c?: CalendarContent | null) => {
    const normalized = (c?.status || '').trim().toLowerCase();
    return normalized === 'aprobado' || normalized === 'publicado';
  };

  const selectedMonthIdx = ALL_YEAR_MONTHS.indexOf(selectedMonth);
  const prevMonthIdx = selectedMonthIdx >= 0 ? (selectedMonthIdx + 11) % 12 : -1;
  const prevMonthName = prevMonthIdx >= 0 ? ALL_YEAR_MONTHS[prevMonthIdx] : '';

  const getContentEffectiveMonthIndex = (c: CalendarContent, campQuarter?: Quarter): number | null => {
    const history = Array.isArray(c.statusHistory) ? c.statusHistory : [];
    const approvedEntries = history.filter(
      h => (h?.status || '').trim().toLowerCase() === 'aprobado' && h?.timestamp
    );
    const publishedEntries = history.filter(
      h => (h?.status || '').trim().toLowerCase() === 'publicado' && h?.timestamp
    );
    const targetEntry =
      approvedEntries[approvedEntries.length - 1] ||
      publishedEntries[publishedEntries.length - 1];

    if (targetEntry?.timestamp) {
      const d = new Date(targetEntry.timestamp);
      if (!isNaN(d.getTime())) return d.getMonth();
    }

    const iso =
      (c.deliveryDate ? standardizeDate(c.deliveryDate, campQuarter) : null) ||
      (c.publishDate ? standardizeDate(c.publishDate, campQuarter) : null);
    if (iso) {
      const mPart = Number(iso.split('-')[1]);
      if (mPart >= 1 && mPart <= 12) return mPart - 1;
    }

    const shortRaw = (c.deliveryDate || c.publishDate || '').trim();
    const shortMatch = shortRaw.match(/^(\d{1,2})[\/\-](\d{1,2})$/);
    if (shortMatch) {
      const parsedMonth = Number(shortMatch[2]);
      if (parsedMonth >= 1 && parsedMonth <= 12) return parsedMonth - 1;
    }

    if (c.createdAt) {
      const created = new Date(c.createdAt);
      if (!isNaN(created.getTime())) return created.getMonth();
    }

    return null;
  };

  const matchesLiquidationMonthWindow = (c: CalendarContent, campQuarter?: Quarter): boolean => {
    if (selectedMonthIdx < 0) return false;
    const monthIdx = getContentEffectiveMonthIndex(c, campQuarter);
    if (monthIdx === null) return false;
    return monthIdx === selectedMonthIdx || monthIdx === prevMonthIdx;
  };

  const calendarContentIndex = useMemo(() => {
    const map = new Map<string, { content: CalendarContent; clientId: string; quarter?: Quarter }>();
    (campaigns || []).forEach(camp => {
      (camp?.sprints || []).forEach(s => {
        (s?.weeks || []).forEach(w => {
          (w?.contents || []).forEach(c => {
            if (c?.id && !map.has(c.id)) {
              map.set(c.id, { content: c, clientId: camp.clientId, quarter: camp.quarter });
            }
          });
        });
      });
    });
    return map;
  }, [campaigns]);

  const teamProduction = useMemo(() => {
    // Filter users - Show all team members (except clients) in the payroll view
    const targetUsers = users.filter(u => u.role !== 'client');
    const normalizedSelectedMonth = selectedMonth.trim().toLowerCase();

    return targetUsers.map(user => {
      // pieces from outputs already paid in selectedMonth or directly linked to assigned Aprobado/Publicado content within the 2-month window
      const outputPieces = outputs.filter(o => {
        const matchesUser = o.memberId === user.id;
        const matchesClient = selectedClientId === 'all' || o.clientId === selectedClientId;
        const matchesMonth = (o.month || '').trim().toLowerCase() === normalizedSelectedMonth;
        if (!matchesUser || !matchesClient || !matchesMonth) return false;
        if (o.status === 'Pagado') return true;
        const linkedEntry = o.contentId ? calendarContentIndex.get(o.contentId) : undefined;
        const linked = linkedEntry?.content;
        return linked
          ? (linked.memberId === user.id &&
             isContentReadyForLiquidation(linked) &&
             matchesLiquidationMonthWindow(linked, linkedEntry?.quarter))
          : (o.status === 'Aprobado' || o.status === 'Hecho');
      });
      
      // pieces from calendar assigned to this user, marked Aprobado/Publicado, generated/approved in [prevMonth, selectedMonth], and NOT already paid
      const seenCalendarIds = new Set<string>();
      const calendarPieces = (campaigns || [])
        .filter(camp => selectedClientId === 'all' || matchesCampaignClient(camp, selectedClientId, clients))
        .flatMap(camp => 
          (camp?.sprints || []).flatMap(s => 
            (s?.weeks || []).flatMap(w => 
              (w?.contents || []).filter(c => {
                if (!c?.id || seenCalendarIds.has(c.id)) return false;
                if (c.memberId !== user.id) return false;

                // If content has already been marked as Pagado in ANY month different from selectedMonth, never show it again
                const existingPaidOutput = outputs.find(o => o.contentId === c.id && o.status === 'Pagado');
                if (existingPaidOutput) {
                  const paidMonth = (existingPaidOutput.month || '').trim().toLowerCase();
                  if (paidMonth !== normalizedSelectedMonth) return false;
                  seenCalendarIds.add(c.id);
                  return true;
                }

                const include =
                  isContentReadyForLiquidation(c) &&
                  matchesLiquidationMonthWindow(c, camp.quarter);
                if (include) seenCalendarIds.add(c.id);
                return include;
              })
            )
          )
        );

      // Merge unique IDs (prefer outputs if they exist)
      const allUniqueContentIds = new Set([
        ...outputPieces.map(o => o.contentId).filter(Boolean),
        ...calendarPieces.map(p => p.id)
      ]);

      const mergedProduction = Array.from(allUniqueContentIds).map(contentId => {
        const output = outputPieces.find(o => o.contentId === contentId);
        const isActuallyDone = output?.status === 'Pagado';

        return {
          id: contentId as string,
          status: isActuallyDone ? 'Pagado' : 'Pendiente',
          payment: output?.finalTeamPayment || 0
        };
      });

      const userDone = mergedProduction.filter(p => p.status === 'Pagado');
      const userPending = mergedProduction.filter(p => p.status !== 'Pagado');
      const youtubePendingCount = userPending.filter(p => {
        const calFormat = (calendarContentIndex.get(p.id)?.content?.format || '').trim().toLowerCase();
        if (calFormat === 'youtube' || calFormat === 'video horizontal') return true;
        const out = outputPieces.find(o => o.contentId === p.id);
        const ev = out?.serviceId ? elementValues.find(e => e.id === out.serviceId) : undefined;
        const evName = (ev?.name || '').trim().toLowerCase();
        return evName.includes('youtube') || evName.includes('yt') || evName.includes('video horizontal');
      }).length;
      
      const payout = payouts.find(p => p.memberId === user.id && p.month.toLowerCase().includes(normalizedSelectedMonth));

      // The expected amount is the sum of paid pieces + the bonus/extra services from the saved payout
      const piecesTotal = userDone.reduce((acc, p) => acc + p.payment, 0);

      const extraServicesTotal = (payout?.extraServices || []).reduce((acc, es) => {
        const service = services.find(s => s.id === es.serviceId);
        return acc + (service?.cost || service?.basePrice || 0) * es.quantity;
      }, 0);

      const totalAmount = piecesTotal + extraServicesTotal + (payout?.mobilityAmount || 0) + (payout?.bonusAmount || 0);

      return {
        user,
        count: userDone.length,
        pendingCount: userPending.length,
        youtubePendingCount,
        total: mergedProduction.length,
        calculatedTotal: totalAmount,
        payout: payout || {
          id: `payout-${user.id}-${selectedMonth}`,
          memberId: user.id,
          month: selectedMonth,
          baseSalary: piecesTotal,
          totalDeliverables: userDone.length,
          finalAmount: totalAmount,
          isApproved: false,
          bonusAmount: 0
        }
      };
    });
  }, [users, outputs, payouts, campaigns, clients, services, elementValues, selectedClientId, selectedMonth, activeQuarter, calendarContentIndex]);

  const findTariffForContent = (piece?: CalendarContent | null, serviceId?: string): ElementValue | undefined => {
    if (piece?.elementValueId) {
      const byId = elementValues.find(ev => ev.id === piece.elementValueId);
      if (byId) return byId;
    }
    if (serviceId) {
      const bySrv = elementValues.find(ev => ev.id === serviceId);
      if (bySrv) return bySrv;
    }
    const fmt = (piece?.format || '').trim().toLowerCase();
    if (fmt) {
      const exact = elementValues.find(ev => (ev.name || '').trim().toLowerCase() === fmt);
      if (exact) return exact;
      if (fmt === 'youtube' || fmt === 'video horizontal') {
        const ytMatch = elementValues.find(ev => {
          const n = (ev.name || '').trim().toLowerCase();
          return n.includes('youtube') || n.includes('yt') || n.includes('video horizontal') || n.includes('video largo');
        });
        if (ytMatch) return ytMatch;
      }
      const partial = elementValues.find(ev => {
        const n = (ev.name || '').trim().toLowerCase();
        return n.includes(fmt) || fmt.includes(n);
      });
      if (partial) return partial;
    }
    return elementValues[0];
  };

  const ordersForSelectedMonth = useMemo(() => {
    return (singleClientOrders || [])
      .filter((o) => {
        const matchMonth = (o.month || '').trim().toLowerCase() === selectedMonth.toLowerCase();
        const matchQuarter = !o.quarter || o.quarter === activeQuarter;
        return matchMonth && matchQuarter;
      })
      .sort((a, b) => {
        const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tB - tA;
      });
  }, [singleClientOrders, selectedMonth, activeQuarter]);

  const financialSummary = useMemo(() => {
    // Current Monthly View (Agreements + Clientes Únicos on-demand orders)
    const agreementsMonthlyIncome = agreements.reduce((acc, agg) => {
      const baseFee = agg.monthlyFees[selectedMonth] || 0;
      const discountAmount = agg.discount ? (baseFee * agg.discount / 100) : 0;
      return acc + (baseFee - discountAmount);
    }, 0);

    const agreementsMonthlyCollected = agreements.reduce((acc, agg) => {
      if (agg.paymentStatus[selectedMonth] === 'Pagado') {
        const baseFee = agg.monthlyFees[selectedMonth] || 0;
        const discountAmount = agg.discount ? (baseFee * agg.discount / 100) : 0;
        return acc + (baseFee - discountAmount);
      }
      return acc;
    }, 0);

    const agreementsMonthlyPending = agreements.reduce((acc, agg) => {
      if (agg.paymentStatus[selectedMonth] !== 'Pagado') {
        const baseFee = agg.monthlyFees[selectedMonth] || 0;
        const discountAmount = agg.discount ? (baseFee * agg.discount / 100) : 0;
        return acc + (baseFee - discountAmount);
      }
      return acc;
    }, 0);

    const singleClientMonthlyIncome = ordersForSelectedMonth.reduce(
      (acc, o) => acc + Number(o.totalAmount || 0),
      0
    );
    const singleClientMonthlyCollected = ordersForSelectedMonth.reduce(
      (acc, o) => (o.status === 'Pagado' ? acc + Number(o.totalAmount || 0) : acc),
      0
    );
    const singleClientMonthlyPending = ordersForSelectedMonth.reduce(
      (acc, o) => (o.status !== 'Pagado' ? acc + Number(o.totalAmount || 0) : acc),
      0
    );

    const monthlyIncome = agreementsMonthlyIncome + singleClientMonthlyIncome;
    const monthlyCollected = agreementsMonthlyCollected + singleClientMonthlyCollected;
    const monthlyPending = agreementsMonthlyPending + singleClientMonthlyPending;

    const teamCosts = teamProduction.reduce((acc, tp) => {
      // Use existing finalAmount, fallback to calculatedTotal, ensure it's not NaN
      return acc + (tp.payout?.finalAmount || tp.calculatedTotal || 0);
    }, 0);

    // Quarterly View (Sum of all months)
    const singleClientQuarterlyIncome = (singleClientOrders || []).reduce((acc, o) => {
      const matchMonth = months.some(
        (m) => m.toLowerCase() === (o.month || '').trim().toLowerCase()
      );
      const matchQuarter = !o.quarter || o.quarter === activeQuarter;
      return matchMonth && matchQuarter ? acc + Number(o.totalAmount || 0) : acc;
    }, 0);

    const quarterlyIncome =
      agreements.reduce((acc, agg) => {
        let aggTotal = 0;
        months.forEach((m) => {
          const baseFee = agg.monthlyFees[m] || 0;
          const discountAmount = agg.discount ? (baseFee * agg.discount) / 100 : 0;
          aggTotal += baseFee - discountAmount;
        });
        return acc + aggTotal;
      }, 0) + singleClientQuarterlyIncome;

    const quarterlyCosts = payouts.reduce((acc, p) => {
      // Check if payout month is in current quarter months
      if (months.some(m => p.month.toLowerCase().includes(m.toLowerCase()))) {
        return acc + (p.finalAmount || 0);
      }
      return acc;
    }, 0);

    const margin = monthlyIncome - teamCosts;
    const marginPercentage = monthlyIncome > 0 ? (margin / monthlyIncome) * 100 : (teamCosts > 0 ? -100 : 0);

    const qMargin = quarterlyIncome - quarterlyCosts;
    const qMarginPercentage = quarterlyIncome > 0 ? (qMargin / quarterlyIncome) * 100 : (quarterlyCosts > 0 ? -100 : 0);
    
    const qROI = quarterlyCosts > 0 ? (qMargin / quarterlyCosts) * 100 : 0;
    const qRAS = quarterlyCosts > 0 ? (quarterlyIncome / quarterlyCosts) : 0;

    const allMonths = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const singleClientAnnualIncome = (singleClientOrders || []).reduce(
      (acc, o) => acc + Number(o.totalAmount || 0),
      0
    );

    const annualIncome =
      agreements.reduce((acc, agg) => {
        let aggTotal = 0;
        allMonths.forEach((m) => {
          const baseFee = agg.monthlyFees[m] || 0;
          const discountAmount = agg.discount ? (baseFee * agg.discount) / 100 : 0;
          aggTotal += baseFee - discountAmount;
        });
        return acc + aggTotal;
      }, 0) + singleClientAnnualIncome;

    const annualCosts = payouts.reduce((acc, p) => acc + (p.finalAmount || 0), 0);
    const annualMargin = annualIncome - annualCosts;
    
    const annualROI = annualCosts > 0 ? (annualMargin / annualCosts) * 100 : 0;
    const annualRAS = annualCosts > 0 ? (annualIncome / annualCosts) : 0;

    // Profitability per Client (Selected Month)
    const clientProfitability = clients.map(client => {
      const income = agreements
        .filter(a => a.clientId === client.id)
        .reduce((acc, a) => {
          const baseFee = a.monthlyFees[selectedMonth] || 0;
          const discountAmount = a.discount ? (baseFee * a.discount / 100) : 0;
          return acc + (baseFee - discountAmount);
        }, 0);
      
      const clientOutputs = outputs.filter(o => o.clientId === client.id && o.status === 'Pagado' && o.month === selectedMonth);
      
      const realCost = clientOutputs.reduce((acc, o) => {
        return acc + (o.finalTeamPayment || 0);
      }, 0);

      return {
        client,
        income,
        cost: realCost,
        profit: income - realCost,
        margin: income > 0 ? ((income - realCost) / income) * 100 : 0
      };
    });

    const costDistributionMap: Record<string, number> = {};
    outputs.forEach(o => {
      if (months.includes(o.month || '') && o.status === 'Pagado') {
        const user = users.find(u => u.id === o.memberId);
        const role = user?.role || 'otros';
        let area = 'Otros';
        if (role === 'editor' || role === 'filmmaker') area = 'Contenido';
        else if (role === 'designer') area = 'Diseño';
        else if (role === 'planner') area = 'Estrategia';
        
        costDistributionMap[area] = (costDistributionMap[area] || 0) + (o.finalTeamPayment || 0);
      }
    });
    
    const costDistributionColors: Record<string, string> = {
      'Contenido': '#2563EB',
      'Diseño': '#7C3AED',
      'Estrategia': '#F59E0B',
      'Otros': '#10B981'
    };

    const costDistribution = Object.entries(costDistributionMap).map(([name, value]) => ({
      name,
      value,
      color: costDistributionColors[name] || '#10B981'
    })).filter(c => c.value > 0);

    return { 
      monthlyIncome, monthlyCollected, monthlyPending,
      agreementsMonthlyCollected, agreementsMonthlyPending,
      singleClientMonthlyIncome, singleClientMonthlyCollected, singleClientMonthlyPending,
      teamCosts, margin, marginPercentage, 
      quarterlyIncome, quarterlyCosts, qMargin, qMarginPercentage,
      qROI, qRAS, annualIncome, annualCosts, annualROI, annualRAS,
      clientProfitability, costDistribution
    };
  }, [agreements, teamProduction, selectedMonth, clients, outputs, months, users, ordersForSelectedMonth, singleClientOrders, activeQuarter]);

  const ganttMonthsToDisplay = useMemo(() => {
    if (ganttViewMode === 'quarter') {
      return quarterMonths[activeQuarter];
    }
    return ALL_YEAR_MONTHS;
  }, [ganttViewMode, activeQuarter, quarterMonths]);

  // Projected income per month across all agreements
  const monthlyProjectedIncome = useMemo(() => {
    const totals: Record<string, number> = {};
    ALL_YEAR_MONTHS.forEach(m => {
      totals[m] = agreements.reduce((acc, agg) => {
        const isClientActive = agg.status !== 'Finalizado';
        const isActiveMonth = agg.activeMonths ? agg.activeMonths.includes(m) : (agg.monthlyFees?.[m] || 0) > 0;
        if (!isClientActive || !isActiveMonth) return acc;
        const baseFee = agg.monthlyFees?.[m] ?? agg.baseMonthlyFee ?? 0;
        const disc = agg.discount ? (baseFee * agg.discount / 100) : 0;
        return acc + (baseFee - disc);
      }, 0);
    });
    return totals;
  }, [agreements]);

  const quarterProjectedTotals = useMemo(() => {
    return {
      Q1: (monthlyProjectedIncome['Enero'] || 0) + (monthlyProjectedIncome['Febrero'] || 0) + (monthlyProjectedIncome['Marzo'] || 0),
      Q2: (monthlyProjectedIncome['Abril'] || 0) + (monthlyProjectedIncome['Mayo'] || 0) + (monthlyProjectedIncome['Junio'] || 0),
      Q3: (monthlyProjectedIncome['Julio'] || 0) + (monthlyProjectedIncome['Agosto'] || 0) + (monthlyProjectedIncome['Septiembre'] || 0),
      Q4: (monthlyProjectedIncome['Octubre'] || 0) + (monthlyProjectedIncome['Noviembre'] || 0) + (monthlyProjectedIncome['Diciembre'] || 0)
    };
  }, [monthlyProjectedIncome]);

  const grandAnnualProjected = useMemo(() => {
    return Object.values(monthlyProjectedIncome).reduce((a, b) => a + b, 0);
  }, [monthlyProjectedIncome]);

  const activeQuarterMonths = quarterMonths[activeQuarter];

  const activeQuarterCollected = useMemo(() => {
    return agreements.reduce((acc, agg) => {
      if (agg.status === 'Finalizado') return acc;
      activeQuarterMonths.forEach(m => {
        const isActiveMonth = agg.activeMonths ? agg.activeMonths.includes(m) : (agg.monthlyFees?.[m] || 0) > 0;
        if (isActiveMonth && agg.paymentStatus?.[m] === 'Pagado') {
          const baseFee = agg.monthlyFees?.[m] ?? agg.baseMonthlyFee ?? 0;
          const disc = agg.discount ? (baseFee * agg.discount / 100) : 0;
          acc += (baseFee - disc);
        }
      });
      return acc;
    }, 0);
  }, [agreements, activeQuarterMonths]);

  const activeQuarterPending = useMemo(() => {
    const totalQ = quarterProjectedTotals[activeQuarter] || 0;
    return Math.max(0, totalQ - activeQuarterCollected);
  }, [quarterProjectedTotals, activeQuarter, activeQuarterCollected]);

  // Clients filtered for Gantt table
  const ganttClients = useMemo(() => {
    return clients
      .filter(c => {
        if (!ganttSearchQuery.trim()) return true;
        const q = ganttSearchQuery.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          (c.fantasyName && c.fantasyName.toLowerCase().includes(q))
        );
      })
      .filter(c => {
        const agg = agreements.find(a => a.clientId === c.id);
        if (ganttStatusFilter === 'all') return true;
        if (ganttStatusFilter === 'sin_acuerdo') return !agg;
        if (!agg) return false;
        const st = agg.status || 'Activo';
        return st === ganttStatusFilter;
      });
  }, [clients, agreements, ganttSearchQuery, ganttStatusFilter]);

  const clientStats = useMemo(() => {
    let activeCount = 0;
    let pausedCount = 0;
    let finalizedCount = 0;
    let noAgreementCount = 0;

    clients.forEach(c => {
      const agg = agreements.find(a => a.clientId === c.id);
      if (!agg) {
        noAgreementCount++;
      } else {
        const st = agg.status || 'Activo';
        if (st === 'Activo') activeCount++;
        else if (st === 'Pausado') pausedCount++;
        else if (st === 'Finalizado') finalizedCount++;
      }
    });

    return { activeCount, pausedCount, finalizedCount, noAgreementCount, total: clients.length };
  }, [clients, agreements]);

  // --- Team Gantt ("Gantt Anual & Equipo") Calculations ---
  const teamGanttMonthsToDisplay = useMemo(() => {
    if (teamGanttViewMode === 'quarter') {
      return quarterMonths[activeQuarter];
    }
    return ALL_YEAR_MONTHS;
  }, [teamGanttViewMode, activeQuarter, quarterMonths]);

  const teamMembersForGantt = useMemo(() => {
    return users.filter(u => u.role !== 'client');
  }, [users]);

  const getMemberMonthPayment = useMemo(() => {
    const payoutIndex = new Map<string, TeamPayout>();
    payouts.forEach(p => {
      const mLower = (p.month || '').trim().toLowerCase();
      ALL_YEAR_MONTHS.forEach(m => {
        if (mLower.includes(m.toLowerCase())) {
          const key = `${p.memberId}::${m}`;
          const existing = payoutIndex.get(key);
          if (!existing || (!existing.isApproved && p.isApproved)) {
            payoutIndex.set(key, p);
          }
        }
      });
    });

    const outputsSumIndex = new Map<string, { amount: number; count: number }>();
    outputs.forEach(o => {
      if (o.status !== 'Pagado') return;
      const mLower = (o.month || '').trim().toLowerCase();
      const matchedMonth = ALL_YEAR_MONTHS.find(m => m.toLowerCase() === mLower);
      if (!matchedMonth) return;
      const key = `${o.memberId}::${matchedMonth}`;
      const prev = outputsSumIndex.get(key) || { amount: 0, count: 0 };
      outputsSumIndex.set(key, {
        amount: prev.amount + (o.finalTeamPayment || 0),
        count: prev.count + 1
      });
    });

    return (userId: string, monthName: string) => {
      const key = `${userId}::${monthName}`;
      const payout = payoutIndex.get(key);
      const outStat = outputsSumIndex.get(key) || { amount: 0, count: 0 };

      if (payout) {
        const extraServicesTotal = (payout.extraServices || []).reduce((acc, es) => {
          const srv = services.find(s => s.id === es.serviceId);
          return acc + (srv?.cost || srv?.basePrice || 0) * es.quantity;
        }, 0);
        const computed =
          outStat.amount +
          extraServicesTotal +
          (payout.mobilityAmount || 0) +
          (payout.bonusAmount && !extraServicesTotal && !payout.mobilityAmount ? payout.bonusAmount : 0);
        const amount = payout.finalAmount > 0 ? payout.finalAmount : computed;
        return {
          amount,
          isPaid: Boolean(payout.isApproved),
          hasActivity: Boolean(payout.isApproved) || amount > 0 || outStat.count > 0,
          deliverablesCount: payout.totalDeliverables || outStat.count,
          payout
        };
      }

      if (outStat.count > 0 || outStat.amount > 0) {
        return {
          amount: outStat.amount,
          isPaid: false,
          hasActivity: true,
          deliverablesCount: outStat.count,
          payout: undefined
        };
      }

      return {
        amount: 0,
        isPaid: false,
        hasActivity: false,
        deliverablesCount: 0,
        payout: undefined
      };
    };
  }, [payouts, outputs, services]);

  const monthlyTeamPaidTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    ALL_YEAR_MONTHS.forEach(m => {
      totals[m] = teamMembersForGantt.reduce((acc, u) => {
        const cell = getMemberMonthPayment(u.id, m);
        return acc + cell.amount;
      }, 0);
    });
    return totals;
  }, [teamMembersForGantt, getMemberMonthPayment]);

  const teamQuarterPaidTotals = useMemo(() => ({
    Q1: (monthlyTeamPaidTotals['Enero'] || 0) + (monthlyTeamPaidTotals['Febrero'] || 0) + (monthlyTeamPaidTotals['Marzo'] || 0),
    Q2: (monthlyTeamPaidTotals['Abril'] || 0) + (monthlyTeamPaidTotals['Mayo'] || 0) + (monthlyTeamPaidTotals['Junio'] || 0),
    Q3: (monthlyTeamPaidTotals['Julio'] || 0) + (monthlyTeamPaidTotals['Agosto'] || 0) + (monthlyTeamPaidTotals['Septiembre'] || 0),
    Q4: (monthlyTeamPaidTotals['Octubre'] || 0) + (monthlyTeamPaidTotals['Noviembre'] || 0) + (monthlyTeamPaidTotals['Diciembre'] || 0),
  }), [monthlyTeamPaidTotals]);

  const teamGrandAnnualPaid = useMemo(
    () => Object.values(monthlyTeamPaidTotals).reduce((a, b) => a + b, 0),
    [monthlyTeamPaidTotals]
  );

  const teamGanttStats = useMemo(() => {
    let paidInQ = 0;
    let unpaidInQ = 0;
    let paidSelectedMonthCount = 0;
    let paidSelectedMonthAmount = 0;

    teamMembersForGantt.forEach(u => {
      const hasAnyPaidInQ = activeQuarterMonths.some(m => {
        const c = getMemberMonthPayment(u.id, m);
        return c.isPaid || c.amount > 0;
      });
      if (hasAnyPaidInQ) paidInQ++;
      else unpaidInQ++;

      const selCell = getMemberMonthPayment(u.id, selectedMonth);
      if (selCell.isPaid || selCell.amount > 0) {
        paidSelectedMonthCount++;
        paidSelectedMonthAmount += selCell.amount;
      }
    });

    return {
      total: teamMembersForGantt.length,
      paidInQ,
      unpaidInQ,
      paidSelectedMonthCount,
      paidSelectedMonthAmount,
    };
  }, [teamMembersForGantt, activeQuarterMonths, selectedMonth, getMemberMonthPayment]);

  const filteredTeamGanttMembers = useMemo(() => {
    return teamMembersForGantt
      .filter(u => {
        if (!teamGanttSearchQuery.trim()) return true;
        const q = teamGanttSearchQuery.toLowerCase();
        return (
          (u.name || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.role || '').toLowerCase().includes(q)
        );
      })
      .filter(u => {
        if (teamGanttStatusFilter === 'all') return true;
        const hasAnyPaidInQ = activeQuarterMonths.some(m => {
          const c = getMemberMonthPayment(u.id, m);
          return c.isPaid || c.amount > 0;
        });
        return teamGanttStatusFilter === 'pagado_q' ? hasAnyPaidInQ : !hasAnyPaidInQ;
      });
  }, [teamMembersForGantt, teamGanttSearchQuery, teamGanttStatusFilter, activeQuarterMonths, getMemberMonthPayment]);

  const sectionHeaderInfo = section === 'cobranzas'
    ? {
        title: 'Cobranzas & Clientes',
        subtitle: 'Gantt anual de clientes, control de cobranza mensual y tarifas de servicios.'
      }
    : section === 'equipo_pagos'
      ? {
          title: 'Equipo & Liquidaciones',
          subtitle: 'Gantt anual de pagos al equipo por mes/trimestre y módulo de liquidaciones.'
        }
      : section === 'dashboard'
        ? {
            title: 'Dashboard Contable',
            subtitle: 'Resumen ejecutivo de ingresos, costos de equipo, rentabilidad y proyecciones.'
          }
        : {
            title: 'Administración & Contable',
            subtitle: 'Gestión de ingresos, egresos, acuerdos y producción del equipo.'
          };

  const allTabDefinitions: { id: FinanceTabId; label: string; icon: React.ReactNode }[] = [
    { id: 'gantt', label: 'Gantt Anual & Clientes', icon: <CalendarRange size={14} /> },
    { id: 'billing', label: 'Cobranza', icon: <CreditCard size={14} /> },
    { id: 'services', label: 'Servicios & Tarifas', icon: <Briefcase size={14} /> },
    { id: 'team_gantt', label: 'Gantt Anual & Equipo', icon: <CalendarRange size={14} /> },
    { id: 'payouts', label: 'Liquidaciones', icon: <Users size={14} /> },
    { id: 'dashboard', label: 'Dashboard', icon: <TrendingUp size={14} /> },
  ];

  const visibleTabs = allTabDefinitions.filter(t => allowedTabsForSection.includes(t.id));

  const monthPills = months.includes(selectedMonth) ? months : [...months, selectedMonth];

  return (
    <div className="space-y-8 pb-20">
      {/* Header & Section Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
        <div className="min-w-0">
          <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight">{sectionHeaderInfo.title}</h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">{sectionHeaderInfo.subtitle}</p>
        </div>

        {visibleTabs.length > 1 && (
          <div className="flex items-center gap-1.5 sm:gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm w-full md:w-auto overflow-x-auto max-w-full">
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === tab.id 
                    ? 'bg-[#0F172A] text-white shadow-lg' 
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Month Filter for specific views */}
      {(activeTab === 'dashboard' || activeTab === 'billing' || activeTab === 'payouts') && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3 overflow-x-auto pb-2 md:pb-0 no-scrollbar">
            {monthPills.map(m => (
              <button
                key={m}
                onClick={() => setSelectedMonth(m)}
                className={`shrink-0 px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                  selectedMonth === m 
                    ? 'bg-blue-600 text-white border-blue-600' 
                    : 'bg-white text-slate-500 border-slate-200 hover:border-blue-300'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4">
            {activeTab === 'payouts' && (
              <div className="bg-blue-50 px-5 py-2.5 rounded-2xl border border-blue-100">
                <p className="text-[8px] font-black text-blue-600/50 uppercase tracking-[0.2em] leading-none mb-1">Total a Liquidar {selectedMonth}</p>
                <p className="text-sm font-black text-blue-600 italic tracking-tighter">${financialSummary.teamCosts.toLocaleString()}</p>
              </div>
            )}
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        {activeTab === 'gantt' && (
          <motion.div
            key="gantt"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-6 sm:space-y-8"
          >
            {/* KPI Cards: Anual & Trimestre Activo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {/* Card 1: Facturación Anual */}
              <div className="bg-white p-5 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-28 h-28 bg-blue-50 rounded-full -mr-10 -mt-10 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Facturación Anual Total
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                      12 Meses
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight tabular-nums font-mono">
                    ${grandAnnualProjected.toLocaleString()}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    Proyección anual acumulada de acuerdos vigentes
                  </p>
                </div>
              </div>

              {/* Card 2: Facturación Trimestre Activo */}
              <div className="bg-white p-5 sm:p-7 rounded-3xl border border-blue-200 shadow-xs relative overflow-hidden group ring-2 ring-blue-500/10">
                <div className="absolute top-0 right-0 w-28 h-28 bg-blue-100/60 rounded-full -mr-10 -mt-10 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                      Trimestre {activeQuarter}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-black tracking-wider">
                      {activeQuarter} Activo
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-blue-900 tracking-tight tabular-nums font-mono">
                    ${(quarterProjectedTotals[activeQuarter] || 0).toLocaleString()}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    Meses: {activeQuarterMonths.join(', ')}
                  </p>
                </div>
              </div>

              {/* Card 3: Cobrado vs Por Cobrar Trimestre */}
              <div className="bg-white p-5 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs relative overflow-hidden">
                <div className="relative z-10">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-2">
                    Cobranza {activeQuarter}
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl sm:text-2xl font-black text-emerald-600 tabular-nums font-mono">
                      ${activeQuarterCollected.toLocaleString()}
                    </span>
                    <span className="text-xs text-slate-400 font-semibold">cobrado</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                    <span className="text-slate-500 font-medium">Por cobrar:</span>
                    <span className="font-bold text-amber-600 tabular-nums font-mono">
                      ${activeQuarterPending.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 4: Clientes Gestionados */}
              <div className="bg-white p-5 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs relative overflow-hidden">
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Clientes en Cartera
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      Equipo & Roles
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight tabular-nums font-mono">
                    {clientStats.total} <span className="text-sm font-bold text-slate-400">cuentas</span>
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    <span className="text-emerald-600 font-bold">{clientStats.activeCount} activos</span> ·{' '}
                    <span className="text-amber-600 font-bold">{clientStats.pausedCount} pausados</span> ·{' '}
                    <span className="text-rose-500 font-bold">{clientStats.noAgreementCount} sin alta</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Filter, View Switcher & Action Bar */}
            <div className="bg-white p-4 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
                {/* Search */}
                <div className="relative w-full sm:w-64 min-w-[200px]">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={ganttSearchQuery}
                    onChange={(e) => setGanttSearchQuery(e.target.value)}
                    placeholder="Buscar cliente..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3.5 py-2 text-xs font-bold text-[#0F172A] focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
                  />
                  {ganttSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setGanttSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Status Filter Buttons */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl overflow-x-auto max-w-full">
                  {[
                    { id: 'all', label: `Todos (${clientStats.total})` },
                    { id: 'Activo', label: `Activos (${clientStats.activeCount})` },
                    { id: 'Pausado', label: `Pausados (${clientStats.pausedCount})` },
                    { id: 'Finalizado', label: `Bajas (${clientStats.finalizedCount})` },
                    { id: 'sin_acuerdo', label: `Sin Alta (${clientStats.noAgreementCount})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setGanttStatusFilter(f.id as any)}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer ${
                        ganttStatusFilter === f.id
                          ? 'bg-white text-blue-600 shadow-xs'
                          : 'text-slate-500 hover:text-[#0F172A]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 justify-end shrink-0">
                {/* View Mode Toggle: Annual vs Quarter */}
                <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/60">
                  <button
                    type="button"
                    onClick={() => setGanttViewMode('annual')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      ganttViewMode === 'annual'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    Vista Anual (12M)
                  </button>
                  <button
                    type="button"
                    onClick={() => setGanttViewMode('quarter')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      ganttViewMode === 'quarter'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    Enfoque {activeQuarter}
                  </button>
                </div>

                {/* Primary Button: Dar de alta relación económica */}
                <button
                  type="button"
                  onClick={() => {
                    const firstAvailableClient = clients.find(c => !agreements.some(a => a.clientId === c.id)) || clients[0];
                    if (firstAvailableClient) {
                      openEconomicRelationModal(firstAvailableClient, null);
                    } else {
                      toast.info('No hay clientes creados en Equipo y Roles.');
                    }
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Plus size={16} />
                  <span>+ Dar de Alta Relación Económica</span>
                </button>
              </div>
            </div>

            {/* Gantt Interactive Table */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full border-collapse text-left min-w-[1050px]">
                  {/* Super Header: Quarters */}
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] uppercase font-black tracking-widest text-slate-500">
                      <th className="sticky left-0 z-20 bg-slate-100/95 backdrop-blur-xs px-4 py-3 border-r border-slate-200 w-64 min-w-[260px]">
                        Cliente & Relación Comercial
                      </th>
                      {ganttViewMode === 'annual' ? (
                        <>
                          {(['Q1', 'Q2', 'Q3', 'Q4'] as Quarter[]).map((q) => {
                            const isCurrentQ = activeQuarter === q;
                            return (
                              <th
                                key={q}
                                colSpan={3}
                                className={`px-3 py-2.5 text-center border-r border-slate-200 transition-colors ${
                                  isCurrentQ
                                    ? 'bg-blue-600 text-white font-black'
                                    : 'text-slate-600'
                                }`}
                              >
                                <div className="flex items-center justify-center gap-1.5">
                                  <span>{q} ({quarterMonths[q][0].slice(0, 3)} - {quarterMonths[q][2].slice(0, 3)})</span>
                                  {isCurrentQ && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-white text-blue-700 text-[9px] font-black uppercase tracking-wider">
                                      Trimestre Activo
                                    </span>
                                  )}
                                </div>
                              </th>
                            );
                          })}
                        </>
                      ) : (
                        <th
                          colSpan={3}
                          className="px-3 py-2.5 text-center bg-blue-600 text-white font-black border-r border-slate-200"
                        >
                          <div className="flex items-center justify-center gap-1.5">
                            <span>Trimestre Seleccionado: {activeQuarter} ({quarterMonths[activeQuarter].join(', ')})</span>
                          </div>
                        </th>
                      )}
                      <th className="px-4 py-3 text-center border-r border-slate-200 w-28 text-slate-700">
                        Total {ganttViewMode === 'annual' ? 'Anual' : activeQuarter}
                      </th>
                      <th className="px-3 py-3 text-center w-24 text-slate-700">
                        Acciones
                      </th>
                    </tr>

                    {/* Sub Header: Months */}
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-black text-slate-600 tracking-wider">
                      <th className="sticky left-0 z-20 bg-slate-100/95 backdrop-blur-xs px-4 py-2.5 border-r border-slate-200">
                        <div className="flex items-center justify-between text-[10px] text-slate-400 uppercase tracking-widest font-black">
                          <span>Nombre / Servicio</span>
                          <span>Estado</span>
                        </div>
                      </th>
                      {ganttMonthsToDisplay.map((m) => {
                        const isCurrentQMonth = activeQuarterMonths.includes(m);
                        return (
                          <th
                            key={m}
                            className={`px-2 py-2.5 text-center border-r border-slate-200 min-w-[82px] ${
                              isCurrentQMonth
                                ? 'bg-blue-50 text-blue-900 font-black border-blue-200'
                                : 'text-slate-600'
                            }`}
                          >
                            <span className="truncate block">{m.slice(0, 3)}</span>
                          </th>
                        );
                      })}
                      <th className="px-3 py-2.5 text-center border-r border-slate-200 text-[10px] uppercase font-black text-slate-500">
                        Proyectado
                      </th>
                      <th className="px-2 py-2.5 text-center text-[10px] uppercase font-black text-slate-500">
                        Editar
                      </th>
                    </tr>
                  </thead>

                  {/* Body: Client Rows */}
                  <tbody className="divide-y divide-slate-100">
                    {ganttClients.length === 0 ? (
                      <tr>
                        <td
                          colSpan={ganttMonthsToDisplay.length + 3}
                          className="px-6 py-12 text-center text-slate-400 text-xs font-semibold"
                        >
                          No se encontraron clientes con los filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      ganttClients.map((client) => {
                        const agg = agreements.find((a) => a.clientId === client.id);
                        const hasAgreement = !!agg;
                        const service = services.find((s) => s.id === agg?.serviceId);
                        const status = agg?.status || (hasAgreement ? 'Activo' : 'Sin Acuerdo');
                        
                        // Active months array
                        const clientActiveMonths = agg?.activeMonths || 
                          (agg?.monthlyFees ? Object.keys(agg.monthlyFees).filter(m => (agg.monthlyFees[m] || 0) > 0) : []);

                        // Calculate client total for displayed columns
                        const clientTotal = ganttMonthsToDisplay.reduce((acc, m) => {
                          if (!agg || status === 'Finalizado') return acc;
                          const isActive = clientActiveMonths.includes(m);
                          if (!isActive) return acc;
                          const base = agg.monthlyFees?.[m] ?? agg.baseMonthlyFee ?? service?.price ?? 0;
                          const disc = agg.discount ? (base * agg.discount / 100) : 0;
                          return acc + (base - disc);
                        }, 0);

                        return (
                          <tr
                            key={client.id}
                            className={`hover:bg-slate-50/70 transition-colors group ${
                              status === 'Pausado' ? 'bg-amber-50/20' : status === 'Finalizado' ? 'bg-slate-50/40 opacity-70' : ''
                            }`}
                          >
                            {/* Sticky Col 1: Client info */}
                            <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50/90 border-r border-slate-200 px-4 py-3 min-w-[260px]">
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-xl bg-[#0F172A] text-white flex items-center justify-center font-black text-xs shrink-0 overflow-hidden">
                                    {client.logo ? (
                                      <img src={client.logo} alt={client.name} className="w-full h-full object-cover" />
                                    ) : (
                                      client.name.charAt(0).toUpperCase()
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-[#0F172A] truncate">
                                      {client.fantasyName || client.name}
                                    </p>
                                    <p className="text-[10px] text-slate-400 font-semibold truncate">
                                      {service?.name || (hasAgreement ? 'Servicio a medida' : 'Sin acuerdo comercial')}
                                    </p>
                                  </div>
                                </div>

                                {/* Status Tag */}
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0 ${
                                    status === 'Activo'
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : status === 'Pausado'
                                      ? 'bg-amber-100 text-amber-700'
                                      : status === 'Finalizado'
                                      ? 'bg-slate-200 text-slate-600'
                                      : 'bg-rose-100 text-rose-700'
                                  }`}
                                >
                                  {status}
                                </span>
                              </div>
                            </td>

                            {/* Month Columns */}
                            {ganttMonthsToDisplay.map((m) => {
                              const isCurrentQMonth = activeQuarterMonths.includes(m);

                              if (!hasAgreement) {
                                return (
                                  <td
                                    key={m}
                                    className={`px-1 py-2 text-center border-r border-slate-100 ${
                                      isCurrentQMonth ? 'bg-blue-50/40' : ''
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => openEconomicRelationModal(client, null)}
                                      className="w-full py-2 rounded-lg border border-dashed border-slate-200 hover:border-emerald-300 hover:bg-emerald-50 text-[10px] text-slate-300 hover:text-emerald-700 font-bold transition-all cursor-pointer"
                                      title={`Dar de alta relación con ${client.name}`}
                                    >
                                      +
                                    </button>
                                  </td>
                                );
                              }

                              const isMonthActive = status !== 'Finalizado' && clientActiveMonths.includes(m);
                              const baseFee = agg.monthlyFees?.[m] ?? agg.baseMonthlyFee ?? service?.price ?? 0;
                              const disc = agg.discount ? (baseFee * agg.discount / 100) : 0;
                              const finalFee = baseFee - disc;
                              const payStatus: PaymentStatus = agg.paymentStatus?.[m] || 'Pendiente';

                              if (!isMonthActive) {
                                return (
                                  <td
                                    key={m}
                                    className={`px-1 py-2 text-center border-r border-slate-100 ${
                                      isCurrentQMonth ? 'bg-blue-50/40' : 'bg-slate-50/20'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleActivateMonthFromGantt(agg, m)}
                                      className="w-full py-2 rounded-lg border border-dashed border-slate-200 hover:border-blue-400 hover:bg-blue-50/80 text-[10px] text-slate-300 hover:text-blue-600 font-bold transition-all cursor-pointer opacity-40 hover:opacity-100"
                                      title={`Activar mes de ${m} para ${client.name}`}
                                    >
                                      +
                                    </button>
                                  </td>
                                );
                              }

                              return (
                                <td
                                  key={m}
                                  className={`px-1.5 py-2 text-center border-r border-slate-100 ${
                                    isCurrentQMonth ? 'bg-blue-50/50' : ''
                                  }`}
                                >
                                  {/* Gantt Month Bar Pill */}
                                  <div
                                    className={`p-1.5 rounded-xl border transition-all text-center flex flex-col items-center justify-center relative group/cell ${
                                      payStatus === 'Pagado'
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900 shadow-xs'
                                        : payStatus === 'Atrasado'
                                        ? 'bg-rose-50 border-rose-200 text-rose-900 shadow-xs'
                                        : 'bg-white border-blue-200/90 text-blue-950 shadow-xs'
                                    }`}
                                  >
                                    <span className="text-[11px] font-black font-mono tabular-nums leading-tight block">
                                      ${finalFee.toLocaleString()}
                                    </span>

                                    {/* 1-Click Status Cycler */}
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePaymentStatusFromGantt(agg, m)}
                                      className="flex items-center gap-1 mt-0.5 cursor-pointer hover:opacity-80 transition-opacity"
                                      title={`Estado: ${payStatus} (Clic para cambiar)`}
                                    >
                                      <span
                                        className={`w-2 h-2 rounded-full ${
                                          payStatus === 'Pagado'
                                            ? 'bg-emerald-500'
                                            : payStatus === 'Atrasado'
                                            ? 'bg-rose-500'
                                            : 'bg-amber-400'
                                        }`}
                                      />
                                      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                                        {payStatus === 'Pagado' ? 'Pagado' : payStatus === 'Atrasado' ? 'Atraso' : 'Pend'}
                                      </span>
                                    </button>

                                    {/* Quick inline edit pencil button on cell hover */}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingMonthCell({
                                          agreement: agg,
                                          month: m,
                                          amount: baseFee
                                        });
                                      }}
                                      className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#0F172A] text-white flex items-center justify-center opacity-0 group-hover/cell:opacity-100 transition-opacity shadow-xs cursor-pointer"
                                      title={`Editar monto de ${m}`}
                                    >
                                      <Edit size={8} />
                                    </button>
                                  </div>
                                </td>
                              );
                            })}

                            {/* Total Column */}
                            <td className="px-3 py-3 text-center border-r border-slate-200 bg-slate-50/50">
                              <span className="text-xs font-black font-mono tabular-nums text-slate-900 block">
                                ${clientTotal.toLocaleString()}
                              </span>
                              {agg?.discount ? (
                                <span className="text-[9px] text-rose-500 font-bold block">
                                  -{agg.discount}% desc
                                </span>
                              ) : null}
                            </td>

                            {/* Actions Column */}
                            <td className="px-2 py-3 text-center">
                              {hasAgreement ? (
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEconomicRelationModal(client, agg)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                    title="Gestionar relación y cláusulas"
                                  >
                                    <Settings size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleClientStatus(agg)}
                                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                      status === 'Pausado'
                                        ? 'text-amber-600 hover:bg-amber-50'
                                        : 'text-slate-400 hover:text-amber-600 hover:bg-slate-100'
                                    }`}
                                    title={status === 'Pausado' ? 'Reanudar relación' : 'Pausar relación económica'}
                                  >
                                    {status === 'Pausado' ? <Play size={14} /> : <Pause size={14} />}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openEconomicRelationModal(client, null)}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer"
                                >
                                  + Alta
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                  {/* Totals Row (Sticky Bottom) */}
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-100/90 text-xs font-black">
                      <td className="sticky left-0 z-20 bg-slate-200/90 backdrop-blur-xs px-4 py-3 border-r border-slate-300 text-[10px] font-black uppercase tracking-wider text-slate-700">
                        Total Facturación Proyectada
                      </td>
                      {ganttMonthsToDisplay.map((m) => {
                        const isCurrentQMonth = activeQuarterMonths.includes(m);
                        const mTotal = monthlyProjectedIncome[m] || 0;
                        return (
                          <td
                            key={m}
                            className={`px-2 py-3 text-center border-r border-slate-200 font-mono tabular-nums ${
                              isCurrentQMonth
                                ? 'bg-blue-100/70 text-blue-900 font-black'
                                : 'text-slate-800'
                            }`}
                          >
                            ${mTotal.toLocaleString()}
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-center border-r border-slate-300 bg-slate-200/80 font-mono font-black tabular-nums text-emerald-700 text-sm">
                        ${(ganttViewMode === 'annual' ? grandAnnualProjected : (quarterProjectedTotals[activeQuarter] || 0)).toLocaleString()}
                      </td>
                      <td className="px-2 py-3 text-center text-[10px] text-slate-400">
                        ---
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'team_gantt' && (
          <motion.div
            key="team_gantt"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-6 sm:space-y-8"
          >
            {/* KPI Cards: Pagos al Equipo Anual & Trimestre Activo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {/* Card 1: Total Pagado Anual */}
              <div className="bg-white p-5 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-28 h-28 bg-blue-50 rounded-full -mr-10 -mt-10 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Pagado Anual al Equipo
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                      12 Meses
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight tabular-nums font-mono">
                    ${teamGrandAnnualPaid.toLocaleString()}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    Acumulado total liquidado en el año
                  </p>
                </div>
              </div>

              {/* Card 2: Pagado Trimestre Activo */}
              <div className="bg-white p-5 sm:p-7 rounded-3xl border border-blue-200 shadow-xs relative overflow-hidden group ring-2 ring-blue-500/10">
                <div className="absolute top-0 right-0 w-28 h-28 bg-blue-100/60 rounded-full -mr-10 -mt-10 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                      Pagado {activeQuarter}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-black tracking-wider">
                      {activeQuarter} Activo
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-blue-900 tracking-tight tabular-nums font-mono">
                    ${(teamQuarterPaidTotals[activeQuarter] || 0).toLocaleString()}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    Meses: {activeQuarterMonths.join(', ')}
                  </p>
                </div>
              </div>

              {/* Card 3: Pagado Mes Activo */}
              <div className="bg-white p-5 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs relative overflow-hidden">
                <div className="relative z-10">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-2">
                    Liquidado en {selectedMonth}
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl sm:text-2xl font-black text-emerald-600 tabular-nums font-mono">
                      ${teamGanttStats.paidSelectedMonthAmount.toLocaleString()}
                    </span>
                    <span className="text-xs text-slate-400 font-semibold">pagado</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                    <span className="text-slate-500 font-medium">Integrantes liquidados:</span>
                    <span className="font-bold text-[#0F172A] tabular-nums font-mono">
                      {teamGanttStats.paidSelectedMonthCount} / {teamGanttStats.total}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 4: Integrantes en Nómina */}
              <div className="bg-white p-5 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs relative overflow-hidden">
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Equipo en Nómina
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      {activeQuarter}
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight tabular-nums font-mono">
                    {teamGanttStats.total} <span className="text-sm font-bold text-slate-400">miembros</span>
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    <span className="text-emerald-600 font-bold">{teamGanttStats.paidInQ} con pagos en {activeQuarter}</span> ·{' '}
                    <span className="text-amber-600 font-bold">{teamGanttStats.unpaidInQ} sin pagos</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Filter, View Switcher & Action Bar */}
            <div className="bg-white p-4 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
                {/* Search */}
                <div className="relative w-full sm:w-64 min-w-[200px]">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={teamGanttSearchQuery}
                    onChange={(e) => setTeamGanttSearchQuery(e.target.value)}
                    placeholder="Buscar miembro del equipo..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3.5 py-2 text-xs font-bold text-[#0F172A] focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
                  />
                  {teamGanttSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setTeamGanttSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Status Filter Buttons */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl overflow-x-auto max-w-full">
                  {[
                    { id: 'all', label: `Todos (${teamGanttStats.total})` },
                    { id: 'pagado_q', label: `Con Pagos ${activeQuarter} (${teamGanttStats.paidInQ})` },
                    { id: 'sin_pagos_q', label: `Sin Pagos ${activeQuarter} (${teamGanttStats.unpaidInQ})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTeamGanttStatusFilter(f.id as any)}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer ${
                        teamGanttStatusFilter === f.id
                          ? 'bg-white text-blue-600 shadow-xs'
                          : 'text-slate-500 hover:text-[#0F172A]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 justify-end shrink-0">
                {/* View Mode Toggle: Annual vs Quarter */}
                <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/60">
                  <button
                    type="button"
                    onClick={() => setTeamGanttViewMode('annual')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      teamGanttViewMode === 'annual'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    Vista Anual (12M)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamGanttViewMode('quarter')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      teamGanttViewMode === 'quarter'
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    Enfoque {activeQuarter}
                  </button>
                </div>

                {/* Quick Button to Liquidaciones tab */}
                <button
                  type="button"
                  onClick={() => handleTabChange('payouts')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-blue-600 text-white text-xs font-bold shadow-md active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                >
                  <DollarSign size={15} />
                  <span>Ir a Liquidaciones</span>
                </button>
              </div>
            </div>

            {/* Team Gantt Interactive Table */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full border-collapse text-left min-w-[1050px]">
                  {/* Super Header: Quarters */}
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] uppercase font-black tracking-widest text-slate-500">
                      <th className="sticky left-0 z-20 bg-slate-100/95 backdrop-blur-xs px-4 py-3 border-r border-slate-200 w-64 min-w-[260px]">
                        Miembro del Equipo
                      </th>
                      {teamGanttViewMode === 'annual' ? (
                        <>
                          {(['Q1', 'Q2', 'Q3', 'Q4'] as Quarter[]).map((q) => {
                            const isCurrentQ = activeQuarter === q;
                            return (
                              <th
                                key={q}
                                colSpan={3}
                                className={`px-3 py-2.5 text-center border-r border-slate-200 transition-colors ${
                                  isCurrentQ
                                    ? 'bg-blue-600 text-white font-black'
                                    : 'text-slate-600'
                                }`}
                              >
                                <div className="flex items-center justify-center gap-1.5">
                                  <span>{q} ({quarterMonths[q][0].slice(0, 3)} - {quarterMonths[q][2].slice(0, 3)})</span>
                                  {isCurrentQ && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-white text-blue-700 text-[9px] font-black uppercase tracking-wider">
                                      Trimestre Activo
                                    </span>
                                  )}
                                </div>
                              </th>
                            );
                          })}
                        </>
                      ) : (
                        <th
                          colSpan={3}
                          className="px-3 py-2.5 text-center bg-blue-600 text-white font-black border-r border-slate-200"
                        >
                          <div className="flex items-center justify-center gap-1.5">
                            <span>Trimestre Seleccionado: {activeQuarter} ({quarterMonths[activeQuarter].join(', ')})</span>
                          </div>
                        </th>
                      )}
                      <th className="px-4 py-3 text-center border-r border-slate-200 w-28 text-slate-700">
                        Total {teamGanttViewMode === 'annual' ? 'Anual' : activeQuarter}
                      </th>
                      <th className="px-3 py-3 text-center w-24 text-slate-700">
                        Acción
                      </th>
                    </tr>

                    {/* Sub Header: Months */}
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-black text-slate-600 tracking-wider">
                      <th className="sticky left-0 z-20 bg-slate-100/95 backdrop-blur-xs px-4 py-2.5 border-r border-slate-200">
                        <div className="flex items-center justify-between text-[10px] text-slate-400 uppercase tracking-widest font-black">
                          <span>Nombre</span>
                          <span>Rol</span>
                        </div>
                      </th>
                      {teamGanttMonthsToDisplay.map((m) => {
                        const isCurrentQMonth = activeQuarterMonths.includes(m);
                        return (
                          <th
                            key={m}
                            className={`px-2 py-2.5 text-center border-r border-slate-200 min-w-[88px] ${
                              isCurrentQMonth
                                ? 'bg-blue-50 text-blue-900 font-black border-blue-200'
                                : 'text-slate-600'
                            }`}
                          >
                            <span className="truncate block">{m.slice(0, 3)}</span>
                          </th>
                        );
                      })}
                      <th className="px-3 py-2.5 text-center border-r border-slate-200 text-[10px] uppercase font-black text-slate-500">
                        Liquidado
                      </th>
                      <th className="px-2 py-2.5 text-center text-[10px] uppercase font-black text-slate-500">
                        Pagar
                      </th>
                    </tr>
                  </thead>

                  {/* Body: Team Member Rows */}
                  <tbody className="divide-y divide-slate-100">
                    {filteredTeamGanttMembers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={teamGanttMonthsToDisplay.length + 3}
                          className="px-6 py-12 text-center text-slate-400 text-xs font-semibold"
                        >
                          No se encontraron integrantes del equipo con los filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      filteredTeamGanttMembers.map((member) => {
                        const memberTotal = teamGanttMonthsToDisplay.reduce((acc, m) => {
                          const cell = getMemberMonthPayment(member.id, m);
                          return acc + cell.amount;
                        }, 0);

                        const openMemberMonthLiquidation = (targetMonth: string) => {
                          setSelectedMonth(targetMonth);
                          setSelectedPayoutId(member.id);
                          setModalClientId('all');
                        };

                        return (
                          <tr
                            key={member.id}
                            className="hover:bg-slate-50/70 transition-colors group"
                          >
                            {/* Sticky Col 1: Member info */}
                            <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50/90 border-r border-slate-200 px-4 py-3 min-w-[260px]">
                              <div className="flex items-center justify-between gap-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-xs shrink-0 overflow-hidden shadow-xs">
                                    {member.avatar ? (
                                      <img src={member.avatar} alt={member.name} className="w-full h-full object-cover" />
                                    ) : (
                                      (member.name || member.email || 'U').charAt(0).toUpperCase()
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-[#0F172A] truncate">
                                      {member.name}
                                    </p>
                                    <p className="text-[10px] text-slate-400 font-medium truncate">
                                      {member.email}
                                    </p>
                                  </div>
                                </div>

                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[9px] font-black uppercase tracking-wider shrink-0">
                                  {member.role}
                                </span>
                              </div>
                            </td>

                            {/* Month Columns */}
                            {teamGanttMonthsToDisplay.map((m) => {
                              const isCurrentQMonth = activeQuarterMonths.includes(m);
                              const cell = getMemberMonthPayment(member.id, m);

                              if (!cell.hasActivity && cell.amount === 0) {
                                return (
                                  <td
                                    key={m}
                                    className={`px-1 py-2 text-center border-r border-slate-100 ${
                                      isCurrentQMonth ? 'bg-blue-50/40' : 'bg-slate-50/20'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => openMemberMonthLiquidation(m)}
                                      className="w-full py-2 rounded-lg border border-dashed border-slate-200 hover:border-blue-400 hover:bg-blue-50/80 text-[10px] text-slate-300 hover:text-blue-600 font-bold transition-all cursor-pointer opacity-50 hover:opacity-100"
                                      title={`Liquidar ${m} a ${member.name}`}
                                    >
                                      +
                                    </button>
                                  </td>
                                );
                              }

                              return (
                                <td
                                  key={m}
                                  className={`px-1.5 py-2 text-center border-r border-slate-100 ${
                                    isCurrentQMonth ? 'bg-blue-50/50' : ''
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => openMemberMonthLiquidation(m)}
                                    title={`Ver o editar liquidación de ${m} para ${member.name}`}
                                    className={`w-full p-1.5 rounded-xl border transition-all text-center flex flex-col items-center justify-center cursor-pointer hover:scale-[1.03] ${
                                      cell.isPaid
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900 shadow-xs'
                                        : 'bg-amber-50 border-amber-200 text-amber-900 shadow-xs'
                                    }`}
                                  >
                                    <span className="text-[11px] font-black font-mono tabular-nums leading-tight block">
                                      ${cell.amount.toLocaleString()}
                                    </span>
                                    <div className="flex items-center gap-1 mt-0.5">
                                      <span
                                        className={`w-2 h-2 rounded-full ${
                                          cell.isPaid ? 'bg-emerald-500' : 'bg-amber-500'
                                        }`}
                                      />
                                      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-600">
                                        {cell.isPaid ? 'Pagado' : 'En curso'}
                                      </span>
                                    </div>
                                    {cell.deliverablesCount > 0 && (
                                      <span className="text-[8px] font-bold text-slate-400 tabular-nums mt-0.5">
                                        {cell.deliverablesCount} {cell.deliverablesCount === 1 ? 'pza' : 'pzas'}
                                      </span>
                                    )}
                                  </button>
                                </td>
                              );
                            })}

                            {/* Total Column */}
                            <td className="px-3 py-3 text-center border-r border-slate-200 bg-slate-50/50">
                              <span className="text-xs font-black font-mono tabular-nums text-slate-900 block">
                                ${memberTotal.toLocaleString()}
                              </span>
                            </td>

                            {/* Actions Column */}
                            <td className="px-2 py-3 text-center">
                              <button
                                type="button"
                                onClick={() => openMemberMonthLiquidation(selectedMonth)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer"
                                title={`Abrir liquidación de ${selectedMonth} para ${member.name}`}
                              >
                                Liquidar
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                  {/* Totals Row (Sticky Bottom) */}
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-100/90 text-xs font-black">
                      <td className="sticky left-0 z-20 bg-slate-200/90 backdrop-blur-xs px-4 py-3 border-r border-slate-300 text-[10px] font-black uppercase tracking-wider text-slate-700">
                        Total Pagado al Equipo
                      </td>
                      {teamGanttMonthsToDisplay.map((m) => {
                        const isCurrentQMonth = activeQuarterMonths.includes(m);
                        const mTotal = monthlyTeamPaidTotals[m] || 0;
                        return (
                          <td
                            key={m}
                            className={`px-2 py-3 text-center border-r border-slate-200 font-mono tabular-nums ${
                              isCurrentQMonth
                                ? 'bg-blue-100/70 text-blue-900 font-black'
                                : 'text-slate-800'
                            }`}
                          >
                            ${mTotal.toLocaleString()}
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-center border-r border-slate-300 bg-slate-200/80 font-mono font-black tabular-nums text-emerald-700 text-sm">
                        ${(teamGanttViewMode === 'annual' ? teamGrandAnnualPaid : (teamQuarterPaidTotals[activeQuarter] || 0)).toLocaleString()}
                      </td>
                      <td className="px-2 py-3 text-center text-[10px] text-slate-400">
                        ---
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'dashboard' && (
          <motion.div
            key="dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-8"
          >
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[40px] border border-slate-100 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3 sm:mb-4">Ingresos Mensuales</p>
                  <h3 className="text-3xl sm:text-4xl font-black text-[#0F172A] tracking-tighter italic tabular-nums">
                    ${financialSummary.monthlyIncome.toLocaleString()}
                  </h3>
                  <p className="text-[10px] font-bold text-blue-600 mt-2 uppercase tracking-wide">Facturación Bruta</p>
                </div>
              </div>

              <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[40px] border border-slate-100 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-50 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3 sm:mb-4">Costo Equipo Mens.</p>
                  <h3 className="text-3xl sm:text-4xl font-black text-orange-600 tracking-tighter italic tabular-nums">
                    ${financialSummary.teamCosts.toLocaleString()}
                  </h3>
                  <p className="text-[10px] font-bold text-orange-400 mt-2 uppercase tracking-wide">Producción Total</p>
                </div>
              </div>

              <div className="bg-[#0F172A] p-5 sm:p-8 rounded-3xl sm:rounded-[40px] shadow-2xl relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110" />
                <div className="relative z-10 text-white">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-3 sm:mb-4">% Rentabilidad Mens.</p>
                  <h3 className="text-3xl sm:text-4xl font-black tracking-tighter italic tabular-nums">
                    {isNaN(financialSummary.marginPercentage) ? '0.0' : financialSummary.marginPercentage.toFixed(1)}%
                  </h3>
                  <p className="text-[10px] font-bold text-blue-400 mt-2 uppercase tracking-wide">Eficiencia Operativa</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
              <div className="bg-white rounded-3xl sm:rounded-[48px] border border-slate-100 shadow-sm p-5 sm:p-8 md:p-10 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-8">
                  <div className="min-w-0">
                    <h4 className="text-lg sm:text-xl font-black text-[#0F172A] tracking-tight italic">Rentabilidad por Cliente</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Comparativa de ingresos vs egresos (Mensual)</p>
                  </div>
                </div>
                <div className="h-56 sm:h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={financialSummary.clientProfitability.map((cp) => ({
                      name: cp.client.name,
                      ingresos: cp.income,
                      costos: cp.cost
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#64748B' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#64748B' }} />
                      <Tooltip cursor={{ fill: '#F8FAFC' }} contentStyle={{ borderRadius: '24px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)' }} />
                      <Bar dataKey="ingresos" fill="#2563EB" radius={[8, 8, 0, 0]} />
                      <Bar dataKey="costos" fill="#F59E0B" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-3xl sm:rounded-[48px] border border-slate-100 shadow-sm p-5 sm:p-8 md:p-10 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-8">
                  <div className="min-w-0">
                    <h4 className="text-lg sm:text-xl font-black text-[#0F172A] tracking-tight italic">Distribución de Costos</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Porcentaje de inversión por área (Mensual)</p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-6 sm:h-64">
                  <div className="w-full sm:flex-1 h-52 sm:h-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <RechartsPieChart>
                        <Pie
                          data={financialSummary.costDistribution.length > 0 ? financialSummary.costDistribution : [{ name: 'Sin datos', value: 1, color: '#E2E8F0' }]}
                          innerRadius={55}
                          outerRadius={78}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {(financialSummary.costDistribution.length > 0 ? financialSummary.costDistribution : [{ name: 'Sin datos', value: 1, color: '#E2E8F0' }]).map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => `$${Number(value || 0).toLocaleString()}`} />
                      </RechartsPieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2.5 w-full sm:w-auto shrink-0">
                    {financialSummary.costDistribution.map(item => (
                      <div key={item.name} className="flex items-center justify-between sm:justify-start gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest truncate">{item.name}</span>
                        </div>
                        <span className="text-sm font-black text-[#0F172A] sm:ml-2 tracking-tighter tabular-nums">${item.value.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Proyecciones Financieras Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 mt-8">
              <div className="bg-[#0F172A] p-6 sm:p-8 md:p-10 rounded-3xl sm:rounded-[48px] shadow-2xl relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-48 h-48 bg-blue-500/10 rounded-full -mr-24 -mt-24 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-8">
                    <div className="min-w-0">
                      <h4 className="text-lg sm:text-xl font-black text-white tracking-tight italic">Proyección Trimestral (Q)</h4>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Retorno de Inversión y Eficiencia Gasto Publicitario</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-8 mt-4">
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">ROI Proyectado Q</p>
                      <h3 className="text-3xl sm:text-4xl font-black text-emerald-400 tracking-tighter italic tabular-nums">
                        {isNaN(financialSummary.qROI) ? '0.0' : financialSummary.qROI.toFixed(1)}%
                      </h3>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">RAS Proyectado Q</p>
                      <h3 className="text-3xl sm:text-4xl font-black text-blue-400 tracking-tighter italic tabular-nums">
                        {isNaN(financialSummary.qRAS) ? '0.0' : financialSummary.qRAS.toFixed(1)}x
                      </h3>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 sm:p-8 md:p-10 rounded-3xl sm:rounded-[48px] border border-slate-100 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-48 h-48 bg-emerald-50 rounded-full -ml-24 -mt-24 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-8">
                    <div className="min-w-0">
                      <h4 className="text-lg sm:text-xl font-black text-[#0F172A] tracking-tight italic">Proyección Anual</h4>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Estimación de rentabilidad y retorno al cierre del año</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-8 mt-4">
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">ROI Anual</p>
                      <h3 className="text-3xl sm:text-4xl font-black text-emerald-600 tracking-tighter italic tabular-nums">
                        {isNaN(financialSummary.annualROI) ? '0.0' : financialSummary.annualROI.toFixed(1)}%
                      </h3>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">RAS Anual</p>
                      <h3 className="text-3xl sm:text-4xl font-black text-[#0F172A] tracking-tighter italic tabular-nums">
                        {isNaN(financialSummary.annualRAS) ? '0.0' : financialSummary.annualRAS.toFixed(1)}x
                      </h3>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </motion.div>
        )}

        {activeTab === 'billing' && (
          <motion.div
            key="billing"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="space-y-6 sm:space-y-8"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
              <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[40px] border border-slate-100 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-50 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mb-1 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Cobrado {selectedMonth}
                  </p>
                  <div className="flex items-end gap-3 mb-2">
                    <span className="text-3xl sm:text-4xl font-black text-[#0F172A] tracking-tighter italic tabular-nums">
                      ${financialSummary.monthlyCollected.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium tabular-nums">
                    Acuerdos: ${financialSummary.agreementsMonthlyCollected.toLocaleString()} · Clientes Únicos: ${financialSummary.singleClientMonthlyCollected.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[40px] border border-slate-100 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-rose-50 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110" />
                <div className="relative z-10">
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mb-1 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    Por Cobrar {selectedMonth}
                  </p>
                  <div className="flex items-end gap-3 mb-2">
                    <span className="text-3xl sm:text-4xl font-black text-[#0F172A] tracking-tighter italic tabular-nums">
                      ${financialSummary.monthlyPending.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium tabular-nums">
                    Acuerdos: ${financialSummary.agreementsMonthlyPending.toLocaleString()} · Clientes Únicos: ${financialSummary.singleClientMonthlyPending.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl sm:rounded-[48px] border border-slate-100 shadow-sm overflow-hidden">
              <div className="p-5 sm:p-8 border-b border-slate-50">
                <h4 className="font-black text-[#0F172A] uppercase italic tracking-wider">Control de Cobranza - {selectedMonth}</h4>
              </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50/50">
                    <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Cliente</th>
                    <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Servicio</th>
                    <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Monto</th>
                    <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Estado {selectedMonth}</th>
                    <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Detalle Acuerdo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {agreements.map(agg => {
                    const client = clients.find(c => c.id === agg.clientId);
                    const service = services.find(s => s.id === agg.serviceId);
                    const status = agg.paymentStatus[selectedMonth] || 'Pendiente';
                    const baseFee = agg.monthlyFees[selectedMonth] || 0;
                    const discountRate = agg.discount || 0;
                    const finalAmount = baseFee - (baseFee * discountRate / 100);

                    return (
                      <tr key={agg.id} className="hover:bg-slate-50/50 transition-colors group">
                        <td className="px-8 py-5">
                          <p className="text-sm font-bold text-[#0F172A]">{client?.name || '---'}</p>
                        </td>
                        <td className="px-8 py-5">
                          <span className="px-3 py-1 bg-slate-100 text-[#0F172A] text-[10px] font-bold rounded-lg uppercase">
                            {service?.name || 'Varios'}
                          </span>
                        </td>
                        <td className="px-8 py-5">
                          <div className="flex flex-col">
                            <p className="text-sm font-black text-emerald-600 tabular-nums">${finalAmount.toLocaleString()}</p>
                            {discountRate > 0 && (
                              <p className="text-[8px] text-rose-400 font-black uppercase tracking-widest">-{discountRate}% Descuento</p>
                            )}
                          </div>
                        </td>
                        <td className="px-8 py-5">
                          <div className="flex items-center justify-center">
                            <button 
                              onClick={() => {
                                const nextStatus: PaymentStatus = status === 'Pendiente' ? 'Pagado' : status === 'Pagado' ? 'Atrasado' : 'Pendiente';
                                onUpdateAgreement({
                                  ...agg,
                                  paymentStatus: { ...agg.paymentStatus, [selectedMonth]: nextStatus }
                                });
                              }}
                              className={`flex items-center gap-3 px-4 py-2 rounded-2xl border-2 transition-all ${
                                status === 'Pagado' ? 'bg-emerald-50 border-emerald-100 text-emerald-600 shadow-sm' :
                                status === 'Atrasado' ? 'bg-rose-50 border-rose-100 text-rose-600' : 
                                'bg-white border-slate-100 text-slate-400 hover:border-slate-200'
                              }`}
                            >
                              <div className={`w-3 h-3 rounded-full ${
                                status === 'Pagado' ? 'bg-emerald-500' :
                                status === 'Atrasado' ? 'bg-rose-500' : 'bg-slate-200'
                              }`} />
                              <span className="text-[10px] font-black uppercase tracking-widest">
                                {status}
                              </span>
                            </button>
                          </div>
                        </td>
                        <td className="px-8 py-5 text-right">
                          <button 
                            onClick={() => {
                              setSelectedAgreementId(agg.id);
                              setLocalAgreement(agg);
                            }}
                            className="p-3 bg-white border border-slate-100 rounded-2xl text-slate-300 hover:text-blue-600 hover:border-blue-100 shadow-sm transition-all group-hover:scale-110 active:scale-95"
                          >
                            <Settings size={18} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </div>

            {/* Second dedicated billing table for Clientes Únicos on-demand orders */}
            <div className="bg-white rounded-3xl sm:rounded-[48px] border border-slate-100 shadow-sm overflow-hidden">
              <div className="p-5 sm:p-8 border-b border-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-violet-50 text-violet-700 flex items-center justify-center shrink-0">
                    <ShoppingBag size={20} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-black text-[#0F172A] uppercase italic tracking-wider text-sm sm:text-base">
                      Cobranza Clientes Únicos (Pedidos a Demanda) - {selectedMonth}
                    </h4>
                    <p className="text-xs text-slate-500 font-medium mt-0.5 tabular-nums">
                      {ordersForSelectedMonth.length} {ordersForSelectedMonth.length === 1 ? 'pedido' : 'pedidos'} · Total ${financialSummary.singleClientMonthlyIncome.toLocaleString()}
                    </p>
                  </div>
                </div>
                {onNavigateToClientesUnicos && (
                  <button
                    type="button"
                    onClick={onNavigateToClientesUnicos}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-bold transition-colors w-full sm:w-auto shrink-0 cursor-pointer"
                  >
                    <ExternalLink size={14} />
                    Ir a Clientes Únicos
                  </button>
                )}
              </div>

              {ordersForSelectedMonth.length === 0 ? (
                <div className="p-12 text-center space-y-2">
                  <p className="text-sm font-bold text-[#0F172A]">
                    No hay pedidos de Clientes Únicos en {selectedMonth}
                  </p>
                  <p className="text-xs text-slate-500">
                    Los pedidos enviados por el formulario compartido o cargados manualmente en Clientes Únicos aparecerán aquí automáticamente.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-slate-50/50">
                        <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Cliente / Empresa</th>
                        <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Servicios Contratados</th>
                        <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Fecha</th>
                        <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Monto</th>
                        <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Estado {selectedMonth}</th>
                        <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {ordersForSelectedMonth.map((order) => {
                        const status = order.status || 'Pendiente';
                        return (
                          <tr key={order.id} className="hover:bg-slate-50/50 transition-colors group">
                            <td className="px-8 py-5">
                              <p className="text-sm font-bold text-[#0F172A]">{order.clientName}</p>
                              {(order.clientCompany || order.clientPhone || order.clientEmail) && (
                                <p className="text-xs text-slate-500 font-medium mt-0.5">
                                  {[order.clientCompany, order.clientPhone, order.clientEmail].filter(Boolean).join(' · ')}
                                </p>
                              )}
                            </td>
                            <td className="px-8 py-5">
                              <p className="text-xs font-bold text-[#0F172A] tabular-nums">
                                {(order.items || [])
                                  .map((item) => `${item.quantity}× ${item.serviceName}`)
                                  .join(' · ')}
                              </p>
                              {order.notes && (
                                <p className="text-[11px] text-slate-500 italic mt-0.5 truncate max-w-xs">
                                  {order.notes}
                                </p>
                              )}
                            </td>
                            <td className="px-8 py-5">
                              <p className="text-xs font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                                {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : selectedMonth}
                              </p>
                            </td>
                            <td className="px-8 py-5">
                              <p className="text-sm font-black text-violet-700 tabular-nums whitespace-nowrap">
                                ${Number(order.totalAmount || 0).toLocaleString()}
                              </p>
                            </td>
                            <td className="px-8 py-5">
                              <div className="flex items-center justify-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!onUpdateSingleClientOrder) return;
                                    const nextStatus: 'Pendiente' | 'Pagado' =
                                      status === 'Pagado' ? 'Pendiente' : 'Pagado';
                                    onUpdateSingleClientOrder({ ...order, status: nextStatus });
                                    toast.success(`Cobro actualizado a ${nextStatus}`);
                                  }}
                                  className={`flex items-center gap-2.5 px-4 py-2 rounded-2xl border-2 transition-all cursor-pointer whitespace-nowrap ${
                                    status === 'Pagado'
                                      ? 'bg-emerald-50 border-emerald-100 text-emerald-700 shadow-sm'
                                      : 'bg-amber-50/70 border-amber-100 text-amber-800 hover:border-amber-200'
                                  }`}
                                >
                                  <div
                                    className={`w-2.5 h-2.5 rounded-full ${
                                      status === 'Pagado' ? 'bg-emerald-500' : 'bg-amber-500'
                                    }`}
                                  />
                                  <span className="text-[10px] font-black uppercase tracking-widest">
                                    {status}
                                  </span>
                                </button>
                              </div>
                            </td>
                            <td className="px-8 py-5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!onDeleteSingleClientOrder) return;
                                  setSingleOrderToDelete(order);
                                }}
                                className="p-2.5 bg-white border border-slate-100 rounded-xl text-slate-400 hover:text-rose-600 hover:border-rose-200 transition-all cursor-pointer"
                                title="Eliminar pedido"
                              >
                                <Trash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'payouts' && (
          <motion.div
            key="payouts"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="space-y-6"
          >
            <div className="bg-white rounded-3xl sm:rounded-[48px] border border-slate-100 shadow-sm p-4 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 sm:mb-8">
                <div className="min-w-0">
                  <h4 className="font-black text-[#0F172A] uppercase italic tracking-wider text-base sm:text-lg">
                    Liquidación de Sueldos del Equipo - {selectedMonth}
                  </h4>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                    Contenidos aprobados o publicados de {prevMonthName} / {selectedMonth} pendientes de pago
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                  <div className="bg-slate-50 px-3.5 py-2 rounded-xl text-[10px] font-bold text-slate-600 uppercase tracking-widest tabular-nums border border-slate-100">
                    {teamProduction.length} Integrantes
                  </div>
                  <div className="bg-blue-50 px-4 py-2 rounded-xl text-[10px] font-bold text-blue-600 uppercase tracking-widest tabular-nums border border-blue-100">
                    Total a Liquidar: ${financialSummary.teamCosts.toLocaleString()}
                  </div>
                </div>
              </div>

              {teamProduction.length === 0 ? (
                <div className="text-center py-12 text-slate-400 font-bold text-xs uppercase tracking-widest bg-slate-50/50 rounded-2xl border border-slate-100">
                  No hay miembros del equipo registrados para liquidación este mes.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl sm:rounded-3xl border border-slate-100">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-100">
                        <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Miembro del Equipo</th>
                        <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Rol</th>
                        <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Por Liquidar</th>
                        <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Sueldo Base</th>
                        <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Monto Final</th>
                        <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Estado</th>
                        <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {teamProduction.map(({ user, count, pendingCount, youtubePendingCount, payout }) => (
                        <tr 
                          key={user.id} 
                          className={`hover:bg-slate-50/70 transition-colors group ${
                            payout.isApproved ? 'bg-slate-50/30' : 'bg-white'
                          }`}
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-sm shrink-0 shadow-sm shadow-blue-500/20">
                                {user.name.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-[#0F172A] text-sm truncate">{user.name}</p>
                                <p className="text-[10px] text-slate-400 lowercase font-medium truncate">{user.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="px-2.5 py-1 bg-slate-100 text-slate-700 text-[10px] font-black rounded-lg uppercase tracking-wider border border-slate-200">
                              {user.role}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-center">
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black tabular-nums border ${
                                pendingCount > 0
                                  ? 'bg-blue-50 text-blue-700 border-blue-100'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${pendingCount > 0 ? 'bg-blue-500' : 'bg-slate-400'}`} />
                                {pendingCount} {pendingCount === 1 ? 'Pendiente' : 'Pendientes'}
                              </span>
                              {youtubePendingCount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-black uppercase tracking-wider tabular-nums">
                                  <Video size={9} />
                                  {youtubePendingCount} YouTube
                                </span>
                              )}
                              {count > 0 && (
                                <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider tabular-nums">
                                  {count} {count === 1 ? 'pagada' : 'pagadas'} en {selectedMonth}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right">
                            <span className="text-sm font-semibold text-slate-600 font-mono tabular-nums">
                              ${payout.baseSalary.toLocaleString()}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right">
                            <span className="text-base font-black text-blue-600 font-mono tabular-nums">
                              ${payout.finalAmount.toLocaleString()}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-center">
                            {payout.isApproved ? (
                              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest">
                                <Check size={12} /> Pagado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest">
                                <Clock size={12} /> Pendiente
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPayoutId(user.id);
                                setModalClientId('all');
                                setLocalBonusAmount(payout.bonusAmount || 0);
                              }}
                              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                                payout.isApproved
                                  ? 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 border border-slate-200'
                                  : 'bg-[#0F172A] hover:bg-blue-600 text-white shadow-md shadow-slate-900/10'
                              }`}
                            >
                              {payout.isApproved ? 'Modificar Detalle' : 'Acceder al Detalle'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'services' && (
          <motion.div
            key="services"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            className="space-y-8"
          >
            {/* Section 1: Catálogo de Servicios & Tarifas */}
            <div className="bg-white rounded-3xl sm:rounded-[40px] border border-slate-200/80 shadow-xs p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                <div>
                  <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
                    Catálogo de Servicios & Tarifas
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    Configura los productos que ofreces tanto en acuerdos mensuales como en pedidos a demanda (Clientes Únicos).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAddService({
                    name: 'Nuevo Servicio',
                    description: '',
                    isPublicActive: true,
                    cost: 0,
                    price: 0,
                    projections: { Q1: 0, Q2: 0, Q3: 0, Q4: 0 }
                  })}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md shadow-blue-600/20 active:scale-95 transition-all cursor-pointer w-fit"
                >
                  <Briefcase size={16} />
                  <span>Nuevo Servicio Base</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {services.map((service) => (
                  <div
                    key={service.id}
                    className="p-5 rounded-2xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-blue-300 transition-all flex flex-col justify-between group shadow-xs"
                  >
                    {editingServiceId === service.id && editingServiceData ? (
                      <div className="space-y-3">
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-400">Nombre</label>
                          <input
                            type="text"
                            value={editingServiceData.name}
                            onChange={(e) => setEditingServiceData({ ...editingServiceData, name: e.target.value })}
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-400">Descripción (Clientes Únicos)</label>
                          <textarea
                            rows={2}
                            value={editingServiceData.description || ''}
                            onChange={(e) => setEditingServiceData({ ...editingServiceData, description: e.target.value })}
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs resize-none"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] font-black uppercase text-slate-400">Costo ($)</label>
                            <input
                              type="number"
                              value={editingServiceData.cost || ''}
                              onChange={(e) => setEditingServiceData({ ...editingServiceData, cost: Number(e.target.value) })}
                              className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-black uppercase text-slate-400">Precio ($)</label>
                            <input
                              type="number"
                              value={editingServiceData.price || ''}
                              onChange={(e) => setEditingServiceData({ ...editingServiceData, price: Number(e.target.value) })}
                              className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold"
                            />
                          </div>
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={editingServiceData.isPublicActive !== false}
                            onChange={(e) => setEditingServiceData({ ...editingServiceData, isPublicActive: e.target.checked })}
                            className="rounded text-blue-600"
                          />
                          <span className="text-xs font-semibold text-slate-700">Público en Clientes Únicos</span>
                        </label>
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => { setEditingServiceId(null); setEditingServiceData(null); }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateService(editingServiceData);
                              setEditingServiceId(null);
                              setEditingServiceData(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold"
                          >
                            Guardar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <h4 className="text-sm font-black text-[#0F172A]">{service.name}</h4>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => { setEditingServiceId(service.id); setEditingServiceData({ ...service }); }}
                                className="p-1 rounded-lg text-slate-400 hover:text-blue-600"
                              >
                                <Edit size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirm(`¿Eliminar servicio ${service.name}?`)) onDeleteService(service.id);
                                }}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-slate-500 line-clamp-2 mb-4">
                            {service.description || 'Sin descripción detallada.'}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
                          <div>
                            <span className="text-[9px] font-black uppercase text-slate-400 block">Precio Cliente</span>
                            <span className="font-mono font-black text-[#0F172A] text-sm tabular-nums">
                              ${(service.price || service.cost || 0).toLocaleString()}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                              service.isPublicActive !== false
                                ? 'bg-violet-50 text-violet-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {service.isPublicActive !== false ? 'Público' : 'Solo Interno'}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Section 2: Tarifario de Elementos (Moved from Dashboard) */}
            <div className="bg-white rounded-3xl sm:rounded-[40px] border border-slate-200/80 shadow-xs p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
                    Tarifario de Elementos & Entregables
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    Tarifas de liquidación por tipo de pieza o formato producido por el equipo creativo (Reels, Carruseles, Diseños, etc.).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddingElement(!isAddingElement)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold shadow-md shadow-slate-900/10 active:scale-95 transition-all cursor-pointer w-fit"
                >
                  <Plus size={16} />
                  <span>Nuevo Elemento</span>
                </button>
              </div>

              {/* Inline Form to Add New Element */}
              {isAddingElement && (
                <div className="mb-6 p-5 rounded-2xl bg-blue-50/50 border border-blue-200/70 space-y-4">
                  <h4 className="text-xs font-black uppercase tracking-wider text-blue-900">Agregar Nuevo Elemento al Tarifario</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Nombre / Formato</label>
                      <input
                        type="text"
                        placeholder="Ej: Reel, Carrusel, Fotografía..."
                        value={newElement.name || ''}
                        onChange={(e) => setNewElement({ ...newElement, name: e.target.value })}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Categoría</label>
                      <input
                        type="text"
                        placeholder="Ej: Video, Diseño, Copy..."
                        value={newElement.category || ''}
                        onChange={(e) => setNewElement({ ...newElement, category: e.target.value })}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Tarifa de Liquidación ($)</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={newElement.value || ''}
                        onChange={(e) => setNewElement({ ...newElement, value: Number(e.target.value) })}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#0F172A]"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingElement(false);
                        setNewElement({ name: '', value: 0, category: 'General' });
                      }}
                      className="px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-200/60 transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newElement.name?.trim()) {
                          toast.error('Ingresa un nombre para el elemento');
                          return;
                        }
                        await onAddElementValue({
                          name: newElement.name.trim(),
                          category: newElement.category?.trim() || 'General',
                          value: Number(newElement.value) || 0,
                          isActive: true
                        });
                        setNewElement({ name: '', value: 0, category: 'General' });
                        setIsAddingElement(false);
                        toast.success('Elemento agregado al tarifario');
                      }}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-sm transition-all"
                    >
                      Guardar Elemento
                    </button>
                  </div>
                </div>
              )}

              {/* Elements List Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-100">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100">
                      <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Elemento / Formato</th>
                      <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Categoría</th>
                      <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Tarifa Base ($)</th>
                      <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Estado</th>
                      <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {elementValues.map((el) => {
                      const isEditing = editingElementId === el.id;
                      return (
                        <tr key={el.id} className="hover:bg-slate-50/70 transition-colors group">
                          {isEditing && editingElementData ? (
                            <>
                              <td className="px-6 py-3.5">
                                <input
                                  type="text"
                                  value={editingElementData.name}
                                  onChange={(e) => setEditingElementData({ ...editingElementData, name: e.target.value })}
                                  className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold"
                                />
                              </td>
                              <td className="px-6 py-3.5">
                                <input
                                  type="text"
                                  value={editingElementData.category || ''}
                                  onChange={(e) => setEditingElementData({ ...editingElementData, category: e.target.value })}
                                  className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs"
                                />
                              </td>
                              <td className="px-6 py-3.5 text-right">
                                <input
                                  type="number"
                                  value={editingElementData.value || ''}
                                  onChange={(e) => setEditingElementData({ ...editingElementData, value: Number(e.target.value) })}
                                  className="w-28 ml-auto text-right bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-mono font-bold"
                                />
                              </td>
                              <td className="px-6 py-3.5 text-center">
                                <span className="inline-block px-2.5 py-1 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700">
                                  Activo
                                </span>
                              </td>
                              <td className="px-6 py-3.5 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => { setEditingElementId(null); setEditingElementData(null); }}
                                    className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onUpdateElement(editingElementData);
                                      setEditingElementId(null);
                                      setEditingElementData(null);
                                      toast.success('Tarifa actualizada');
                                    }}
                                    className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-bold shadow-xs"
                                  >
                                    Guardar
                                  </button>
                                </div>
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-black text-xs shrink-0">
                                    {el.name.charAt(0).toUpperCase()}
                                  </div>
                                  <span className="font-bold text-[#0F172A] text-sm">{el.name}</span>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className="px-2.5 py-1 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-lg uppercase tracking-wider">
                                  {el.category || 'General'}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-right">
                                <span className="text-sm font-black text-emerald-600 font-mono tabular-nums">
                                  ${el.value.toLocaleString()}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-center">
                                <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-100 px-2.5 py-0.5 rounded-full text-[9px] font-bold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  Activo
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => { setEditingElementId(el.id); setEditingElementData({ ...el }); }}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                    title="Editar tarifa"
                                  >
                                    <Edit size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (confirm(`¿Eliminar elemento ${el.name} del tarifario?`)) {
                                        await onDeleteElement(el.id);
                                        toast.success('Elemento eliminado');
                                      }
                                    }}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                    title="Eliminar elemento"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Centralized Economic Relation Modal */}
      <AnimatePresence>
        {isRelationModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/80 backdrop-blur-xs"
            onClick={() => setIsRelationModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white w-full max-w-2xl max-h-[92dvh] rounded-3xl border border-slate-100 shadow-2xl overflow-hidden flex flex-col"
            >
              {/* Header */}
              <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-black text-lg shrink-0 shadow-md shadow-emerald-200">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-black text-[#0F172A] tracking-tight">
                      {relAgreement ? 'Gestión de Relación Económica' : 'Dar de Alta Relación Económica'}
                    </h3>
                    <p className="text-xs text-slate-400 font-bold truncate">
                      {relClient ? (relClient.fantasyName || relClient.name) : 'Selecciona un cliente'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRelationModalOpen(false)}
                  className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 custom-scrollbar">
                {/* Client Selector (if not locked to one) */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Cliente (Tomado de Equipo & Roles)
                  </label>
                  <select
                    value={relClient?.id || ''}
                    onChange={(e) => {
                      const selected = clients.find(c => c.id === e.target.value);
                      if (selected) {
                        const existing = agreements.find(a => a.clientId === selected.id);
                        openEconomicRelationModal(selected, existing);
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#0F172A] focus:outline-none focus:border-blue-500"
                  >
                    <option value="">Selecciona un cliente...</option>
                    {clients.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.fantasyName ? `${c.fantasyName} (${c.name})` : c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Service and Base Fee */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Servicio Contratado
                    </label>
                    <select
                      value={relServiceId}
                      onChange={(e) => {
                        const sid = e.target.value;
                        setRelServiceId(sid);
                        const sObj = services.find(s => s.id === sid);
                        if (sObj && (!relBaseFee || relBaseFee === 0)) {
                          setRelBaseFee(sObj.price || sObj.cost || 0);
                        }
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#0F172A] focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Selecciona servicio...</option>
                      {services.map(s => (
                        <option key={s.id} value={s.id}>
                          {s.name} (${s.price || s.cost || 0})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Cuota Base Mensual ($)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={relBaseFee || ''}
                      onChange={(e) => setRelBaseFee(Number(e.target.value))}
                      placeholder="Ej: 1500"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold font-mono text-[#0F172A] focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Status Pills */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Estado de la Relación Económica
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'Activo', label: 'Activo', desc: 'Contabiliza meses activos', color: 'border-emerald-500 bg-emerald-50 text-emerald-800' },
                      { id: 'Pausado', label: 'Pausado', desc: 'En pausa temporal', color: 'border-amber-500 bg-amber-50 text-amber-800' },
                      { id: 'Finalizado', label: 'Finalizado / Baja', desc: 'Cliente caído o finalizado', color: 'border-slate-400 bg-slate-100 text-slate-800' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setRelStatus(st.id as any)}
                        className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                          relStatus === st.id
                            ? `${st.color} font-black shadow-xs`
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <p className="text-xs font-bold">{st.label}</p>
                        <p className="text-[9px] text-slate-400 font-medium leading-tight mt-0.5">{st.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Period Presets & 12 Month Selector */}
                <div className="space-y-2 p-3.5 sm:p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <CalendarDays size={13} className="text-blue-600" />
                      Meses Activos de la Relación (Gantt Anual)
                    </label>
                    <span className="text-[10px] font-bold text-blue-600">
                      {relActiveMonths.length} de 12 meses activos
                    </span>
                  </div>

                  {/* Range Presets */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleApplyMonthRangePreset('Enero', 'Diciembre')}
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-300 text-[10px] font-bold text-slate-700 transition-colors"
                    >
                      Todo el año (12M)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyMonthRangePreset('Enero', 'Marzo')}
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-300 text-[10px] font-bold text-slate-700 transition-colors"
                    >
                      Solo Q1
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyMonthRangePreset('Abril', 'Junio')}
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-300 text-[10px] font-bold text-slate-700 transition-colors"
                    >
                      Solo Q2
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyMonthRangePreset('Julio', 'Septiembre')}
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-300 text-[10px] font-bold text-slate-700 transition-colors"
                    >
                      Solo Q3
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyMonthRangePreset('Octubre', 'Diciembre')}
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-300 text-[10px] font-bold text-slate-700 transition-colors"
                    >
                      Solo Q4
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyMonthRangePreset('Julio', 'Diciembre')}
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-300 text-[10px] font-bold text-slate-700 transition-colors"
                    >
                      2do Semestre
                    </button>
                  </div>

                  {/* 12 Interactive Month Buttons */}
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 pt-2">
                    {ALL_YEAR_MONTHS.map((m) => {
                      const isSelected = relActiveMonths.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => handleToggleMonthPill(m)}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'bg-white text-slate-400 border border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {m.slice(0, 3)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Discount and Expiration */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Descuento Acordado (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={relDiscount || ''}
                      onChange={(e) => setRelDiscount(Number(e.target.value))}
                      placeholder="0"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#0F172A] focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Vencimiento / Renovación
                    </label>
                    <input
                      type="text"
                      value={relRenewalDate}
                      onChange={(e) => setRelRenewalDate(e.target.value)}
                      placeholder="Ej: Diciembre 2025"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#0F172A] focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Description */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Descripción / Cláusulas del Servicio
                  </label>
                  <textarea
                    rows={2}
                    value={relDescription}
                    onChange={(e) => setRelDescription(e.target.value)}
                    placeholder="Detalle de entregables y compromisos acordados..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-medium text-[#0F172A] focus:outline-none focus:border-blue-500 resize-none"
                  />
                </div>

                {/* Commitments Checklist */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Compromisos Acordados ({relCommitments.length})
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const text = prompt('Ingrese el nuevo compromiso:');
                        if (text && text.trim()) {
                          setRelCommitments([...relCommitments, { text: text.trim(), completed: false }]);
                        }
                      }}
                      className="text-[10px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={12} />
                      Agregar
                    </button>
                  </div>
                  {relCommitments.length > 0 && (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {relCommitments.map((c, idx) => (
                        <div key={idx} className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                          <input
                            type="checkbox"
                            checked={c.completed}
                            onChange={() => {
                              const updated = [...relCommitments];
                              updated[idx].completed = !updated[idx].completed;
                              setRelCommitments(updated);
                            }}
                            className="rounded text-blue-600 focus:ring-blue-500"
                          />
                          <span className={`flex-1 text-xs truncate ${c.completed ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                            {c.text}
                          </span>
                          <button
                            type="button"
                            onClick={() => setRelCommitments(relCommitments.filter((_, i) => i !== idx))}
                            className="text-slate-400 hover:text-rose-500 p-1"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 sm:p-6 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
                {relAgreement ? (
                  <button
                    type="button"
                    onClick={handleDeleteEconomicRelation}
                    className="px-3.5 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Eliminar Acuerdo
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsRelationModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEconomicRelation}
                    className="px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-blue-600 text-white text-xs font-bold shadow-md transition-colors cursor-pointer"
                  >
                    Guardar Relación Económica
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Edit Single Month Fee Modal */}
      <AnimatePresence>
        {editingMonthCell && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/70 backdrop-blur-xs"
            onClick={() => setEditingMonthCell(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white w-full max-w-sm rounded-2xl p-5 shadow-2xl border border-slate-100 space-y-4"
            >
              <div>
                <h4 className="text-sm font-black text-[#0F172A]">
                  Editar Monto: {editingMonthCell.month}
                </h4>
                <p className="text-xs text-slate-400">
                  Modifica la cuota específica a cobrar este mes
                </p>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                  Monto Mensual ($)
                </label>
                <input
                  type="number"
                  min="0"
                  defaultValue={editingMonthCell.amount}
                  id="month-fee-input"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-base font-black font-mono text-[#0F172A] focus:outline-none focus:border-blue-500"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMonthCell(null)}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('month-fee-input') as HTMLInputElement;
                    const val = Number(el?.value || 0);
                    handleQuickSaveMonthFee(editingMonthCell.agreement, editingMonthCell.month, val);
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  Guardar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Agreement Detail Modal */}
      <AnimatePresence>
        {selectedAgreementId && localAgreement && (() => {
          const client = clients.find(c => c.id === localAgreement.clientId);
          const service = services.find(s => s.id === localAgreement.serviceId);

          return (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
              onClick={() => {
                setSelectedAgreementId(null);
                setLocalAgreement(null);
              }}
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-white w-full max-w-xl rounded-3xl sm:rounded-[48px] overflow-hidden shadow-2xl relative flex flex-col max-h-[92dvh]"
                onClick={e => e.stopPropagation()}
              >
                <div className="p-4 sm:p-8 border-b border-slate-50 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center font-black text-2xl shadow-lg shadow-emerald-200 shrink-0">
                      <FileText size={24} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg sm:text-2xl font-black text-[#0F172A] tracking-tighter italic truncate">Cláusulas del Acuerdo</h3>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-none mb-1 truncate">
                        {client?.name} • {service?.name}
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      setSelectedAgreementId(null);
                      setLocalAgreement(null);
                    }}
                    className="p-2.5 sm:p-3 hover:bg-slate-100 rounded-2xl transition-colors text-slate-400 shrink-0"
                  >
                    <X size={22} />
                  </button>
                </div>

                <div className="p-4 sm:p-8 overflow-y-auto flex-1 space-y-6 sm:space-y-10 custom-scrollbar">
                  {/* Financial Fields */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Monto Mensual ($)</label>
                      <input 
                        type="number"
                        value={localAgreement.monthlyFees[selectedMonth] || 0}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setLocalAgreement({
                            ...localAgreement,
                            monthlyFees: { ...localAgreement.monthlyFees, [selectedMonth]: val }
                          });
                        }}
                        className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 text-lg font-black text-[#0F172A] focus:outline-none focus:border-emerald-500 focus:bg-white transition-all shadow-inner"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Descuento (%)</label>
                      <input 
                        type="number"
                        value={localAgreement.discount || 0}
                        onChange={(e) => {
                          setLocalAgreement({
                            ...localAgreement,
                            discount: Number(e.target.value)
                          });
                        }}
                        className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 text-lg font-black text-[#0F172A] focus:outline-none focus:border-emerald-500 focus:bg-white transition-all shadow-inner"
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Fecha de Vencimiento</label>
                      <div className="relative">
                        <Calendar size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-300" />
                        <input 
                          type="text"
                          placeholder="e.g., Octubre 2024"
                          value={localAgreement.renewalDate || ''}
                          onChange={(e) => {
                            setLocalAgreement({
                              ...localAgreement,
                              renewalDate: e.target.value
                            });
                          }}
                          className="w-full bg-slate-50 border border-slate-100 rounded-2xl pl-12 pr-5 py-4 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-emerald-500 focus:bg-white transition-all shadow-inner"
                        />
                      </div>
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Descripción de lo que incluye</label>
                      <textarea
                        value={localAgreement.description || ''}
                        placeholder="Descripción de los servicios y acuerdos..."
                        rows={3}
                        onChange={(e) => {
                          setLocalAgreement({
                            ...localAgreement,
                            description: e.target.value
                          });
                        }}
                        className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-emerald-500 focus:bg-white transition-all shadow-inner resize-none"
                      />
                    </div>
                  </div>

                  {/* Commitments Checklist */}
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] font-black text-[#0F172A] uppercase tracking-[0.2em] italic">Compromisos Acordados</h4>
                      <button 
                        onClick={() => {
                          const text = prompt('Ingrese el compromiso:');
                          if (text) {
                            const currentList = localAgreement.commitmentChecklist || [];
                            setLocalAgreement({
                              ...localAgreement,
                              commitmentChecklist: [...currentList, { text, completed: false }]
                            });
                          }
                        }}
                        className="p-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-colors"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                    
                    <div className="space-y-3">
                      {(localAgreement.commitmentChecklist || []).length === 0 ? (
                        <div className="p-8 border-2 border-dashed border-slate-100 rounded-[32px] text-center">
                          <p className="text-xs font-bold text-slate-300 uppercase italic">No se han definido compromisos aún</p>
                        </div>
                      ) : (
                        localAgreement.commitmentChecklist?.map((item, idx) => (
                          <div 
                            key={idx} 
                            className={`flex items-center gap-4 p-5 rounded-[28px] border-2 transition-all ${
                              item.completed ? 'bg-emerald-50/50 border-emerald-100' : 'bg-white border-slate-50'
                            }`}
                          >
                            <button 
                              onClick={() => {
                                const newList = [...(localAgreement.commitmentChecklist || [])];
                                newList[idx] = { ...newList[idx], completed: !newList[idx].completed };
                                setLocalAgreement({ ...localAgreement, commitmentChecklist: newList });
                              }}
                              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all border-2 ${
                                item.completed ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-white border-slate-200 text-transparent hover:border-emerald-500'
                              }`}
                            >
                              <CheckCircle size={16} fill={item.completed ? "white" : "none"} />
                            </button>
                            <span className={`text-[13px] font-bold italic flex-1 ${item.completed ? 'text-emerald-900 line-through opacity-50' : 'text-[#0F172A]'}`}>
                              {item.text}
                            </span>
                            <button 
                              onClick={() => {
                                const newList = (localAgreement.commitmentChecklist || []).filter((_, i) => i !== idx);
                                setLocalAgreement({ ...localAgreement, commitmentChecklist: newList });
                              }}
                              className="p-2 text-slate-300 hover:text-rose-500 transition-colors"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-4 sm:p-8 bg-slate-50 border-t border-white shrink-0">
                  <button 
                    onClick={() => {
                      onUpdateAgreement(localAgreement);
                      setSelectedAgreementId(null);
                      setLocalAgreement(null);
                    }}
                    className="w-full bg-[#0F172A] text-white py-4 sm:py-5 rounded-2xl sm:rounded-[28px] text-[11px] font-black uppercase tracking-[0.2em] shadow-xl shadow-slate-200 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    Guardar y Cerrar
                  </button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Payout Detail Modal */}
      <AnimatePresence>
        {selectedPayoutId && (() => {
          const user = users.find(u => u.id === selectedPayoutId);
          const userProduction = teamProduction.find(tp => tp.user.id === selectedPayoutId);
          
          const targetClientId = modalClientId === 'all' ? null : modalClientId;
          const normalizedSelectedMonth = selectedMonth.trim().toLowerCase();

          // Pieces from outputs for this member & month (paid pieces in selectedMonth, or unpaid linked to assigned Aprobado/Publicado content within 2-month window)
          const allUserOutputPieces = outputs.filter(o => {
            if (o.memberId !== selectedPayoutId) return false;
            if ((o.month || '').trim().toLowerCase() !== normalizedSelectedMonth) return false;
            if (o.status === 'Pagado') return true;
            const linkedEntry = o.contentId ? calendarContentIndex.get(o.contentId) : undefined;
            const linked = linkedEntry?.content;
            return linked
              ? (linked.memberId === selectedPayoutId &&
                 isContentReadyForLiquidation(linked) &&
                 matchesLiquidationMonthWindow(linked, linkedEntry?.quarter))
              : (o.status === 'Aprobado' || o.status === 'Hecho');
          });
          const outputPieces = allUserOutputPieces.filter(o => !targetClientId || o.clientId === targetClientId);

          // Pieces from calendar assigned to this member, marked Aprobado/Publicado, in [prevMonth, selectedMonth], and NOT already paid
          const seenModalCalendarIds = new Set<string>();
          const allUserCalendarPieces = (campaigns || []).flatMap(camp =>
            (camp?.sprints || []).flatMap(s =>
              (s?.weeks || []).flatMap(w =>
                (w?.contents || [])
                  .filter(c => {
                    if (!c?.id || seenModalCalendarIds.has(c.id)) return false;
                    if (c.memberId !== selectedPayoutId) return false;
                    const existingPaidOutput = outputs.find(o => o.contentId === c.id && o.status === 'Pagado');
                    if (existingPaidOutput) {
                      const paidMonth = (existingPaidOutput.month || '').trim().toLowerCase();
                      if (paidMonth !== normalizedSelectedMonth) return false;
                      seenModalCalendarIds.add(c.id);
                      return true;
                    }
                    const include =
                      isContentReadyForLiquidation(c) &&
                      matchesLiquidationMonthWindow(c, camp.quarter);
                    if (include) seenModalCalendarIds.add(c.id);
                    return include;
                  })
                  .map(c => ({ content: c, clientId: camp.clientId }))
              )
            )
          );

          const resolveModalClient = (rawClientId?: string) => {
            if (!rawClientId) return undefined;
            const lower = rawClientId.trim().toLowerCase();
            return clients.find(
              c =>
                c.id === rawClientId ||
                c.name?.trim().toLowerCase() === lower ||
                c.fantasyName?.trim().toLowerCase() === lower
            );
          };

          const userClientIds = new Set<string>([
            ...allUserOutputPieces.map(o => resolveModalClient(o.clientId)?.id || o.clientId).filter(Boolean),
            ...allUserCalendarPieces.map(item => resolveModalClient(item.clientId)?.id || item.clientId).filter(Boolean)
          ]);

          const calendarPieces = allUserCalendarPieces
            .filter(item => {
              if (!targetClientId) return true;
              const resolved = resolveModalClient(item.clientId);
              return item.clientId === targetClientId || resolved?.id === targetClientId;
            })
            .map(item => item.content);

          // Merge unique IDs
          const allUniqueContentIds = Array.from(new Set([
            ...outputPieces.map(o => o.contentId).filter(Boolean),
            ...calendarPieces.map(p => p.id)
          ]));

          const detailedOutputsAll = allUniqueContentIds.map(contentId => {
            const output = outputPieces.find(o => o.contentId === contentId);
            const calendar = calendarPieces.find(c => c.id === contentId);
            
            let clientId = output?.clientId;
            if (!clientId && calendar) {
              clientId = calendarContentIndex.get(contentId as string)?.clientId;
            }

            const client = resolveModalClient(clientId);
            const resolvedTariff = findTariffForContent(calendar, output?.serviceId);
            const resolvedFormat = calendar?.format || (output?.serviceId ? elementValues.find(ev => ev.id === output.serviceId)?.name : undefined);
            
            return {
              id: (output?.id || `temp-${contentId}`) as string,
              contentId: contentId as string,
              title: calendar?.title || output?.notes || 'Pieza sin título',
              clientName: client?.name || 'Cuenta sin identificar',
              clientId: client?.id || 'unknown',
              status: calendar?.status || (output?.status === 'Pagado' ? 'Pagado' : 'Aprobado'),
              payment: output?.finalTeamPayment || 0,
              originalOutput: output,
              calendarPiece: calendar,
              resolvedTariff,
              resolvedFormat
            };
          });

          const detailedOutputs = detailedOutputsAll;

          const groupedByClient = clients.map(client => ({
            client,
            pieces: detailedOutputs.filter(p => p.clientId === client.id)
          })).filter(g => g.pieces.length > 0);

          const unknownPieces = detailedOutputs.filter(p => p.clientId === 'unknown');
          if (unknownPieces.length > 0) {
            groupedByClient.push({
              client: { id: 'unknown', name: 'Sin Cuenta Asignada' } as any,
              pieces: unknownPieces
            });
          }

          const dynamicModalTotal = outputs
            .filter(o => o.memberId === selectedPayoutId && (o.month || '').trim().toLowerCase() === normalizedSelectedMonth && o.status === 'Pagado')
            .reduce((acc, o) => acc + (o.finalTeamPayment || 0), 0);

          return (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
              onClick={(e) => { 
                if (e.target === e.currentTarget) {
                  setSelectedPayoutId(null);
                  setModalClientId('all');
                  setLocalBonusAmount(0);
                  setModalExtraServices([]);
                  setModalMobilityAmount(0);
                }
              }}
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-white w-full max-w-3xl max-h-[92dvh] rounded-3xl sm:rounded-[48px] overflow-hidden shadow-2xl relative flex flex-col"
                onClick={e => e.stopPropagation()}
              >
                <div className="p-4 sm:p-6 md:p-8 border-b border-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black text-xl sm:text-2xl shadow-lg shadow-blue-200 shrink-0">
                      {user?.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg sm:text-2xl font-black text-[#0F172A] tracking-tighter italic truncate">{user?.name}</h3>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-none mb-1 truncate">
                        {selectedMonth} (ventana {prevMonthName} / {selectedMonth}) • {user?.role}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 text-left w-full sm:w-auto justify-end">
                    <select
                      value={modalClientId}
                      onChange={(e) => setModalClientId(e.target.value)}
                      className="bg-slate-50 border border-slate-200 text-slate-600 text-[10px] font-bold rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 flex-1 sm:flex-initial min-w-0 sm:w-auto"
                    >
                      <option value="all">Todas las Cuentas</option>
                      {clients.filter(c => c.assignedUsers?.includes(selectedPayoutId) || userClientIds.has(c.id)).map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    
                    <button 
                      onClick={() => {
                        if (confirm('¿Estás seguro de reiniciar toda la selección? Se perderán los montos cargados para este mes.')) {
                          const outputsToReset = outputs.filter(o => 
                            o.memberId === selectedPayoutId && 
                            (o.month || '').trim().toLowerCase() === normalizedSelectedMonth
                          );
                          outputsToReset.forEach(o => {
                            const linked = o.contentId ? calendarContentIndex.get(o.contentId)?.content : undefined;
                            onUpdateOutput({
                              ...o,
                              finalTeamPayment: 0,
                              status: isContentReadyForLiquidation(linked) ? 'Aprobado' : 'Pendiente'
                            });
                          });
                          setModalExtraServices([]);
                          setModalMobilityAmount(0);
                          setLocalBonusAmount(0);
                        }
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-600 text-[10px] font-black uppercase tracking-widest hover:bg-rose-100 transition-all shrink-0 cursor-pointer"
                      title="Reiniciar Selección"
                    >
                      <Trash2 size={14} />
                      <span className="hidden sm:inline">Reiniciar</span>
                    </button>

                    <button 
                      onClick={() => {
                        setSelectedPayoutId(null);
                        setModalClientId('all');
                        setLocalBonusAmount(0);
                        setModalExtraServices([]);
                        setModalMobilityAmount(0);
                      }}
                      className="p-2 hover:bg-slate-100 rounded-2xl transition-colors text-slate-400 shrink-0 cursor-pointer"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>

                <div className="p-4 sm:p-8 pb-8 sm:pb-10 overflow-y-auto flex-1 custom-scrollbar">

                  {groupedByClient.length === 0 ? (
                    <div className="py-14 px-6 text-center rounded-[32px] border-2 border-dashed border-slate-200 bg-slate-50/70">
                      <CheckCircle size={32} className="mx-auto text-slate-300 mb-3" />
                      <p className="text-sm font-black text-[#0F172A] uppercase tracking-wider">Sin contenido pendiente para liquidar</p>
                      <p className="text-xs text-slate-400 font-medium mt-1 max-w-md mx-auto">
                        Solo aparecen aquí las piezas asignadas a {user?.name} en estado <span className="font-bold text-emerald-600">Aprobado</span> o <span className="font-bold text-teal-600">Publicado</span> generadas en <span className="font-bold text-slate-600">{prevMonthName}</span> o <span className="font-bold text-slate-600">{selectedMonth}</span> que aún no hayan sido marcadas como pagadas.
                      </p>
                    </div>
                  ) : (
                    groupedByClient.map(group => {
                      const groupPaidCount = group.pieces.filter(p => p.originalOutput?.status === 'Pagado').length;
                      const groupTotal = group.pieces
                        .filter(p => p.originalOutput?.status === 'Pagado')
                        .reduce((acc, p) => acc + (p.originalOutput?.finalTeamPayment || 0), 0);
                        
                      return (
                      <div key={group.client.id} className="mb-8 last:mb-0">
                        <div className="flex items-center gap-3 mb-4">
                          <h4 className="text-[11px] font-black text-blue-600 uppercase tracking-[0.2em] italic bg-blue-50 px-4 py-1.5 rounded-full">
                            {group.client.name}
                          </h4>
                          <div className="h-px flex-1 bg-slate-100" />
                          <span className="text-[10px] font-bold text-slate-400 uppercase">
                            {groupPaidCount} / {group.pieces.length} Liquidadas
                          </span>
                          <span className="text-lg font-black text-blue-600 italic tracking-tighter">${groupTotal.toLocaleString()}</span>
                        </div>
                        
                        <div className="space-y-2.5">
                          {group.pieces.map(item => {
                            const isChecked = item.originalOutput?.status === 'Pagado';
                            const calendarStatus = item.calendarPiece?.status || item.status;
                            const isReadyBadge = isContentReadyForLiquidation(item.calendarPiece) || item.status === 'Aprobado';
                            const tariffValue = item.resolvedTariff;
                            const displayFormat = item.resolvedFormat;
                            const isYoutube = (displayFormat || '').trim().toLowerCase().includes('youtube') || (displayFormat || '').trim().toLowerCase() === 'video horizontal';

                            const existingOutputRecord =
                              item.originalOutput ||
                              outputs.find(o => o.contentId === item.contentId && o.memberId === selectedPayoutId);

                            const handleToggle = () => {
                              if (isChecked) {
                                onUpdateOutput({ 
                                  ...(existingOutputRecord || {
                                    id: `out-${item.contentId}`,
                                    contentId: item.contentId,
                                    memberId: selectedPayoutId!,
                                    clientId: item.clientId,
                                    serviceId: tariffValue?.id || '',
                                    month: selectedMonth,
                                    status: isReadyBadge ? 'Aprobado' : 'Pendiente',
                                    completionDate: item.calendarPiece?.deliveryDate || new Date().toLocaleDateString()
                                  }), 
                                  finalTeamPayment: 0,
                                  status: isReadyBadge ? 'Aprobado' : 'Pendiente'
                                });
                              } else {
                                onUpdateOutput({
                                  id: existingOutputRecord?.id || `out-${item.contentId}`,
                                  contentId: item.contentId,
                                  memberId: selectedPayoutId!,
                                  clientId: item.clientId,
                                  serviceId: existingOutputRecord?.serviceId || tariffValue?.id || '',
                                  month: selectedMonth,
                                  status: 'Pagado',
                                  notes: existingOutputRecord?.notes || item.title,
                                  finalTeamPayment: tariffValue?.value || 0,
                                  completionDate: item.calendarPiece?.deliveryDate || new Date().toLocaleDateString()
                                });
                              }
                            };
                            
                            return (
                              <div
                                key={item.id}
                                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 transition-all rounded-2xl border-2 ${
                                  isChecked
                                    ? 'bg-blue-50/40 border-blue-200 shadow-sm'
                                    : isYoutube
                                      ? 'bg-rose-50/20 border-rose-100 hover:border-rose-200'
                                      : 'bg-white border-slate-100 hover:border-slate-200'
                                }`}
                              >
                                <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                                  <button 
                                    type="button"
                                    onClick={handleToggle}
                                    className={`w-7 h-7 rounded-xl flex items-center justify-center transition-all border-2 shrink-0 cursor-pointer ${
                                      isChecked ? 'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-200' : 'bg-white border-slate-300 text-transparent hover:border-blue-400'
                                    }`}
                                    title={isChecked ? 'Quitar de liquidación' : 'Seleccionar para liquidar'}
                                  >
                                    <CheckCircle size={15} fill={isChecked ? "white" : "none"} />
                                  </button>

                                  <div className="min-w-0 flex-1">
                                    <p
                                      onClick={handleToggle}
                                      className={`text-sm font-black italic tracking-tight truncate cursor-pointer transition-colors ${
                                        isChecked ? 'text-blue-900' : 'text-[#0F172A]'
                                      }`}
                                    >
                                      {item.title}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2 mt-1">
                                      <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider ${
                                        calendarStatus === 'Publicado'
                                          ? 'bg-teal-100 text-teal-700'
                                          : calendarStatus === 'Aprobado'
                                            ? 'bg-emerald-100 text-emerald-700'
                                            : 'bg-slate-100 text-slate-500'
                                      }`}>
                                        {calendarStatus}
                                      </span>
                                      {displayFormat && (
                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border ${
                                          isYoutube
                                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                                            : 'bg-slate-100 text-slate-600 border-slate-200'
                                        }`}>
                                          {isYoutube && <Video size={9} />}
                                          {displayFormat}
                                        </span>
                                      )}
                                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                                        {tariffValue?.name ? `Tarifa: ${tariffValue.name}` : 'Sin tarifa'}
                                      </span>
                                      {item.calendarPiece?.deliveryDate && (
                                        <span className="text-[10px] text-slate-400 font-semibold">
                                          • Entrega: {item.calendarPiece.deliveryDate}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-2 pl-10 sm:pl-0 shrink-0">
                                  {(item.calendarPiece?.driveFinalUrl || (item.calendarPiece && onNavigateToContent)) && (
                                    <div className="flex items-center gap-1.5">
                                      {item.calendarPiece?.driveFinalUrl && (
                                        <a
                                          href={item.calendarPiece.driveFinalUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={(e) => e.stopPropagation()}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[9px] font-black uppercase tracking-wider"
                                          title="Revisar video entregado"
                                        >
                                          <ExternalLink size={11} />
                                          Revisar
                                        </a>
                                      )}
                                      {item.calendarPiece && onNavigateToContent && (
                                        <button
                                          type="button"
                                          onClick={() => onNavigateToContent(item.contentId)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-blue-600 text-white text-[9px] font-black uppercase tracking-wider cursor-pointer transition-colors"
                                          title="Abrir tarjeta de contenido"
                                        >
                                          Tarjeta
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest sm:hidden">Liquidación</span>
                                  {editingOutputId === item.id ? (
                                    <input 
                                      type="number"
                                      autoFocus
                                      value={editingValue}
                                      onChange={(e) => setEditingValue(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          const val = Number(editingValue);
                                          onUpdateOutput({
                                            id: (existingOutputRecord?.id || `out-${item.contentId}`) as string,
                                            contentId: item.contentId,
                                            memberId: selectedPayoutId!,
                                            clientId: item.clientId,
                                            serviceId: existingOutputRecord?.serviceId || tariffValue?.id || '',
                                            month: selectedMonth,
                                            status: val > 0 ? 'Pagado' : (isReadyBadge ? 'Aprobado' : 'Pendiente'),
                                            notes: existingOutputRecord?.notes || item.title,
                                            finalTeamPayment: val,
                                            completionDate: item.calendarPiece?.deliveryDate || new Date().toLocaleDateString()
                                          });
                                          setEditingOutputId(null);
                                        }
                                        if (e.key === 'Escape') setEditingOutputId(null);
                                      }}
                                      onBlur={() => setEditingOutputId(null)}
                                      className="w-28 bg-white border-2 border-blue-600 rounded-xl px-3 py-1.5 text-sm font-black text-right text-[#0F172A] focus:outline-none"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      className={`cursor-pointer text-right px-3 py-1.5 rounded-xl transition-all ${
                                        isChecked ? 'bg-blue-100/70 hover:bg-blue-100' : 'hover:bg-slate-100'
                                      }`} 
                                      onClick={() => {
                                        setEditingOutputId(item.id);
                                        setEditingValue(String(item.payment || tariffValue?.value || 0));
                                      }}
                                      title="Editar monto a liquidar"
                                    >
                                      <p className={`text-lg font-black tracking-tighter ${isChecked ? 'text-blue-700' : 'text-slate-400'}`}>
                                        ${item.payment?.toLocaleString() || '0'}
                                      </p>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                    })
                  )}
                </div>

                <div className="p-4 sm:p-8 bg-slate-50 border-t border-white shrink-0 space-y-4 sm:space-y-6">
                  <div className="bg-white p-4 sm:p-8 rounded-3xl sm:rounded-[40px] border border-slate-100 shadow-sm space-y-5 sm:space-y-8">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h5 className="font-black text-[#0F172A] uppercase italic tracking-wider text-sm sm:text-base">Otros Servicios / Extras</h5>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Selecciona servicios adicionales o ingresa movilidad</p>
                      </div>
                      <button 
                        onClick={() => setModalExtraServices([...modalExtraServices, { serviceId: services[0]?.id || '', quantity: 1 }])}
                        className="p-2 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 transition-colors shrink-0"
                      >
                        <Plus size={18} />
                      </button>
                    </div>

                    <div className="space-y-4">
                      {modalExtraServices.map((extra, idx) => (
                        <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 group">
                          <select 
                            value={extra.serviceId}
                            onChange={(e) => {
                              const newList = [...modalExtraServices];
                              newList[idx].serviceId = e.target.value;
                              setModalExtraServices(newList);
                            }}
                            className="flex-1 min-w-[160px] bg-slate-50 border border-slate-100 rounded-xl px-3 sm:px-4 py-2.5 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-blue-500"
                          >
                            <option value="">Seleccionar Servicio...</option>
                            {services.map(s => <option key={s.id} value={s.id}>{s.name} (${s.basePrice})</option>)}
                          </select>
                          <div className="w-20 sm:w-24 relative shrink-0">
                            <input 
                              type="number"
                              min="1"
                              value={extra.quantity}
                              onChange={(e) => {
                                const newList = [...modalExtraServices];
                                newList[idx].quantity = Number(e.target.value);
                                setModalExtraServices(newList);
                              }}
                              className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 text-sm font-black text-center focus:outline-none focus:border-blue-500"
                            />
                            <span className="absolute -top-2 left-2 bg-white px-1 text-[8px] font-black text-slate-400 uppercase tracking-widest">Cant.</span>
                          </div>
                          <button 
                            onClick={() => setModalExtraServices(modalExtraServices.filter((_, i) => i !== idx))}
                            className="p-2 text-slate-400 hover:text-rose-500 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all shrink-0"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}

                      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 pt-2 border-t border-slate-50">
                        <div className="flex-1">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 ml-1">Movilidad / Viáticos</p>
                          <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-black">$</span>
                            <input 
                              type="number"
                              value={modalMobilityAmount || ''}
                              onChange={(e) => setModalMobilityAmount(Number(e.target.value))}
                              placeholder="Monto movilidad..."
                              className="w-full bg-slate-50 border border-slate-100 rounded-xl pl-8 pr-4 py-2.5 text-sm font-bold text-[#0F172A] focus:outline-none focus:border-blue-500"
                            />
                          </div>
                        </div>
                        <div className="bg-blue-50/50 px-5 sm:px-6 py-2.5 rounded-2xl border border-blue-50 sm:min-w-32 text-left sm:text-right">
                          <p className="text-[8px] font-black text-blue-400 uppercase tracking-widest mb-0.5">Subtotal Extras</p>
                          <p className="text-lg font-black text-blue-600 italic tracking-tighter tabular-nums">${localBonusAmount.toLocaleString()}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#0F172A] p-5 sm:p-8 rounded-3xl sm:rounded-[40px] text-white shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full -mr-16 -mt-16" />
                    <div className="relative z-10">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Total Liquidación Tentativa</p>
                      <p className="text-3xl sm:text-4xl font-black tracking-tighter italic tabular-nums">${(dynamicModalTotal + localBonusAmount).toLocaleString()}</p>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-3 relative z-10 w-full sm:w-auto">
                      {userProduction?.payout.isApproved && (
                        <button 
                          onClick={() => generatePDF(userProduction.payout, user?.name || '', detailedOutputs, groupedByClient)}
                          className="bg-white/10 hover:bg-white/20 text-white p-3.5 sm:p-4 rounded-2xl sm:rounded-[24px] transition-all active:scale-95 cursor-pointer"
                          title="Descargar Comanda PDF"
                        >
                          <Download size={20} />
                        </button>
                      )}
                      
                      <button 
                        onClick={() => {
                          if (userProduction?.payout) {
                            const updatedPayout = { 
                              ...userProduction.payout, 
                              finalAmount: dynamicModalTotal + localBonusAmount, 
                              baseSalary: dynamicModalTotal,
                              bonusAmount: localBonusAmount,
                              extraServices: modalExtraServices,
                              mobilityAmount: modalMobilityAmount,
                              totalDeliverables: outputs.filter(o => o.memberId === selectedPayoutId && (o.month || '').trim().toLowerCase() === normalizedSelectedMonth && o.status === 'Pagado').length
                            } as TeamPayout;
                            onApprovePayout(updatedPayout);
                            setSelectedPayoutId(null);
                            setModalClientId('all');
                            setLocalBonusAmount(0);
                            setModalExtraServices([]);
                            setModalMobilityAmount(0);
                          }
                        }}
                        className={`${userProduction?.payout.isApproved ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-900/40' : 'bg-blue-600 hover:bg-blue-500 shadow-blue-900/40'} text-white px-10 py-4 rounded-[28px] text-xs font-black uppercase tracking-widest transition-all shadow-xl active:scale-95`}
                      >
                        {userProduction?.payout.isApproved ? 'Actualizar Liquidación' : 'Confirmar Pago'}
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Modal: Confirmación de Eliminación de Pedido Cliente Único */}
      <AnimatePresence>
        {singleOrderToDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
            onClick={() => {
              if (!isDeletingSingleOrder) setSingleOrderToDelete(null);
            }}
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              className="bg-white w-full max-w-md rounded-3xl p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertCircle size={22} />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-black text-[#0F172A] tracking-tight">
                    Confirmar eliminación
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    ¿Seguro que deseas eliminar el pedido de{' '}
                    <span className="font-bold text-[#0F172A]">{singleOrderToDelete.clientName}</span>{' '}
                    (${Number(singleOrderToDelete.totalAmount || 0).toLocaleString()})?
                  </p>
                </div>
              </div>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isDeletingSingleOrder}
                  onClick={() => setSingleOrderToDelete(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isDeletingSingleOrder}
                  onClick={async () => {
                    if (!onDeleteSingleClientOrder || !singleOrderToDelete || isDeletingSingleOrder) return;
                    setIsDeletingSingleOrder(true);
                    try {
                      await onDeleteSingleClientOrder(singleOrderToDelete.id);
                      toast.success('Pedido eliminado de Cobranzas');
                      setSingleOrderToDelete(null);
                    } catch {
                      toast.error('No se pudo eliminar el pedido');
                    } finally {
                      setIsDeletingSingleOrder(false);
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 size={14} />
                  Confirmar Eliminación
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default FinanceModule;
