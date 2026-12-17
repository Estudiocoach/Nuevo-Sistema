import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Home, Clock, ClipboardCheck, Activity, MessageSquare, Plus, Trash2, Calendar, AlertCircle, FileText, TrendingUp, Save, CheckCircle2, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, Search, ExternalLink, X as XIcon, Loader2, Edit2, ClipboardList, Folder, Info, Users, Download, Check, Star, History, RefreshCw, Archive, DollarSign, Handshake } from 'lucide-react';
import type { jsPDF } from 'jspdf';
import { loadPdfLibs } from '../lib/loadPdfLibs';
import { addLogoToPDF } from '../lib/pdfUtils';
import { Property, PropertyStatus, PropertyCategory, PropertyMetric, PropertyLog, PropertyMonthlyReport, PropertyChangeEvent, CalendarContent, Platform, DocumentRef, MarketingChecklist, User, PropertyChecklist, Contact, ContentFormat, Client, Quarter } from '../types';
import { googleCalendarService, GoogleCalendarEvent } from '../services/googleCalendarService';
import { toast } from 'sonner';

export const CHECKLIST_LABELS: Partial<Record<keyof PropertyChecklist, string>> = {
  historia: 'Historia',
  carrusel: 'Carrusel',
  catalogoWpp: 'Catálogo WPP',
  videoHorizontal: 'Video Horizontal',
  expedienteDrive: 'Expediente de Drive'
};

export const RECIPE_BY_CATEGORY: Record<PropertyCategory, (keyof PropertyChecklist)[]> = {
  'Tipo A+': ['historia', 'carrusel', 'catalogoWpp', 'videoHorizontal', 'expedienteDrive'],
  'Tipo A': ['historia', 'carrusel', 'catalogoWpp', 'videoHorizontal', 'expedienteDrive'],
  'Tipo B': ['historia', 'catalogoWpp', 'videoHorizontal', 'expedienteDrive'],
  'Tipo C': ['historia', 'videoHorizontal', 'expedienteDrive']
};

const parsePropertyDate = (dateStr?: string): Date => {
  if (dateStr) {
    const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      d.setHours(0, 0, 0, 0);
      return d;
    }
    const parsed = new Date(dateStr);
    if (!isNaN(parsed.getTime())) {
      parsed.setHours(0, 0, 0, 0);
      return parsed;
    }
  }
  const fallback = new Date();
  fallback.setHours(0, 0, 0, 0);
  return fallback;
};

const formatLocalDate = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getExactCalendarDaysDiff = (from: Date, to: Date): number => {
  const utcFrom = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const utcTo = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((utcTo - utcFrom) / (1000 * 60 * 60 * 24));
};

const getExclusivityClosingDate = (
  p: Pick<Property, 'loadingDate' | 'exclusivityDays' | 'exclusivityEndDate'>
): Date => {
  if (p.exclusivityEndDate) {
    return parsePropertyDate(p.exclusivityEndDate);
  }
  const start = parsePropertyDate(p.loadingDate);
  const closing = new Date(start.getFullYear(), start.getMonth(), start.getDate() + (p.exclusivityDays || 0));
  closing.setHours(0, 0, 0, 0);
  return closing;
};

export const getEffectivePropertyStatus = (p: Property): PropertyStatus => {
  if (p.status === 'Fuera de comercialización') return p.status;

  const closingDate = getExclusivityClosingDate(p);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = getExactCalendarDaysDiff(today, closingDate);

  if (diffDays <= 0 && p.status !== 'Vendido' && p.status !== 'Reservado') {
    return 'Fuera de comercialización';
  }

  return p.status;
};

// Estilo de contador idéntico al de "Prioridades"
const getExclusivityCountdown = (
  p: Pick<Property, 'loadingDate' | 'exclusivityDays' | 'exclusivityEndDate'>
) => {
  const closing = getExclusivityClosingDate(p);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const diffDays = getExactCalendarDaysDiff(today, closing);
  const closingStr = `${String(closing.getDate()).padStart(2, '0')}/${String(closing.getMonth() + 1).padStart(2, '0')}/${closing.getFullYear()}`;

  if (diffDays < 0) {
    return {
      diffDays,
      label: `${diffDays}d`,
      tooltip: `Vencido hace ${Math.abs(diffDays)} día(s) (${closingStr})`,
      colorClass: 'bg-red-100 text-red-700 border border-red-300 font-black',
    };
  }
  if (diffDays === 0) {
    return {
      diffDays,
      label: '0d',
      tooltip: `Vence hoy (${closingStr})`,
      colorClass: 'bg-orange-100 text-orange-700 border border-orange-300 font-black',
    };
  }
  if (diffDays <= 15) {
    return {
      diffDays,
      label: `${diffDays}d`,
      tooltip: `Faltan ${diffDays} día(s) (${closingStr})`,
      colorClass: 'bg-amber-100 text-amber-800 border border-amber-300 font-black',
    };
  }
  return {
    diffDays,
    label: `${diffDays}d`,
    tooltip: `Faltan ${diffDays} días (${closingStr})`,
    colorClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold',
  };
};

// Calcula los meses de exclusividad a partir de los días (ej: 90 días -> 3 meses)
const getExclusivityMonthlySlots = (p: Property) => {
  const totalMonths = Math.max(1, Math.round((p.exclusivityDays || 30) / 30));
  const start = parsePropertyDate(p.loadingDate);

  return Array.from({ length: totalMonths }, (_, i) => {
    const monthNumber = i + 1;
    const monthDate = new Date(start.getFullYear(), start.getMonth() + i, 1);
    const monthLabel = monthDate.toLocaleString('es-ES', { month: 'long', year: 'numeric' });
    const shortMonth = monthDate.toLocaleString('es-ES', { month: 'short' }).replace('.', '').toUpperCase();

    const savedReport = (p.monthlyReports || []).find((r) => r.monthNumber === monthNumber && r.ready);
    const checklistReady =
      (monthNumber === 1 && !!p.marketingChecklist?.reporteMensual1) ||
      (monthNumber === 2 && !!p.marketingChecklist?.reporteMensual2) ||
      (monthNumber === 3 && !!p.marketingChecklist?.reporteMensual3);
    const metricReady = (p.metrics || []).some((m) => m.month?.toLowerCase() === monthLabel.toLowerCase());

    return {
      monthNumber,
      monthLabel,
      shortMonth,
      ready: Boolean(savedReport || checklistReady || metricReady),
      savedReport,
    };
  });
};

interface PropertyModuleProps {
  properties: Property[];
  contacts?: Contact[];
  onUpdateProperty: (updated: Property) => void;
  onAddProperty: (newProp: Property) => void;
  onDeleteProperty: (id: string) => void;
  onViewContact?: (contactId: string) => void;
  activeQuarter: string;
  allContents?: CalendarContent[];
  onContentClick?: (content: CalendarContent) => void;
  initialPropertyId?: string | null;
  isModalMode?: boolean;
  onCloseModal?: () => void;
  activeClientId?: string;
  clients?: Client[];
  currentUser?: User;
  onCreateContent?: (propertyId: string, title: string, format: ContentFormat) => void;
}

export const PropertyModule: React.FC<PropertyModuleProps> = ({ 
  properties, 
  contacts = [],
  onUpdateProperty,   onAddProperty, 
  onDeleteProperty,
  onViewContact,
  activeQuarter, 
  allContents = [],
  onContentClick,
  initialPropertyId = null,
  isModalMode = false,
  onCloseModal,
  activeClientId,
  clients = [],
  currentUser,
  onCreateContent
}) => {
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(initialPropertyId);
  const [isNewPropertyModalOpen, setIsNewPropertyModalOpen] = useState(false);
  const [isExportingPortfolio, setIsExportingPortfolio] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeListTab, setActiveListTab] = useState<'active' | 'negotiation' | 'closed' | 'decommissioned'>('active');

  // Marcar propiedad como reservada (En Negociación)
  const [reservedTarget, setReservedTarget] = useState<Property | null>(null);
  const [negotiationNotes, setNegotiationNotes] = useState('');

  // Marcar propiedad como vendida (Operación Cerrada)
  const [soldTarget, setSoldTarget] = useState<Property | null>(null);
  const [saleNotes, setSaleNotes] = useState('');

  // Baja de propiedad con motivo
  const [decommissionTarget, setDecommissionTarget] = useState<Property | null>(null);
  const [decommissionReason, setDecommissionReason] = useState('');

  // Modal de Informe Mensual por mes de exclusividad
  const [monthlyReportTarget, setMonthlyReportTarget] = useState<{
    property: Property;
    monthNumber: number;
    monthLabel: string;
  } | null>(null);
  const [mrViews, setMrViews] = useState(0);
  const [mrInteractions, setMrInteractions] = useState(0);
  const [mrClicks, setMrClicks] = useState(0);
  const [mrLeads, setMrLeads] = useState(0);
  const [mrNotes, setMrNotes] = useState('');

  // Modal de Historial de Cambios de una propiedad
  const [historyPropertyId, setHistoryPropertyId] = useState<string | null>(null);

  // Selector compacto de todos los informes mensuales de una propiedad
  const [monthlyOverviewPropertyId, setMonthlyOverviewPropertyId] = useState<string | null>(null);

  const exportPortfolioReport = async () => {
    setIsExportingPortfolio(true);
    try {
      const { jsPDF, autoTable } = await loadPdfLibs();
      const doc = new jsPDF('l', 'mm', 'a4');
      
      // 1. Header and Styling
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, 297, 45, 'F');
      
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(26);
      doc.setFont('helvetica', 'bold');
      doc.text('REPORTE GENERAL DE CARTERA', 20, 25);
      
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`Coach Inmobiliario · Auditoría Comercial · ${new Date().toLocaleDateString()}`, 20, 34);
      
      doc.setFontSize(9);
      doc.text(`Generado por: Admin · Trimestre: ${activeQuarter}`, 240, 25);

      // 2. Global Summary Dashboard
      let currentY = 55;
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('RESUMEN DE DESEMPEÑO GLOBAL', 20, currentY);
      
      const summaryData = [
        ['Propiedades Activas', activeCount.toString()],
        ['Total Interacciones', totalInteractions.toLocaleString()],
        ['Total Leads Generados', totalLeads.toString()],
        ['Alcance Total (Vistas)', activePortfolioProperties.reduce((acc, p) => acc + getPropertyTotal(p, 'views'), 0).toLocaleString()]
      ];

      autoTable(doc, {
        startY: currentY + 5,
        body: summaryData,
        theme: 'plain',
        styles: { fontSize: 11, cellPadding: 5, fontStyle: 'bold' },
        columnStyles: { 0: { cellWidth: 60, textColor: [100, 116, 139] }, 1: { textColor: [15, 23, 42], fontSize: 16 } },
        margin: { left: 20 }
      });
      
      currentY = (doc as any).lastAutoTable.finalY + 15;

      // 3. Detailed Property Performance Table
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('DESGLOSE POR PROPIEDAD', 20, currentY);

      const perfData = activePortfolioProperties.map(p => [
        p.name,
        p.category,
        getEffectivePropertyStatus(p),
        getPropertyTotal(p, 'views').toLocaleString(),
        getPropertyTotal(p, 'interactions').toLocaleString(),
        getPropertyTotal(p, 'leads').toString(),
        `${p.exclusivityDays} días`
      ]);

      autoTable(doc, {
        startY: currentY + 5,
        head: [['Propiedad', 'Categoría', 'Estado', 'Vistas', 'Interacciones', 'Leads', 'Exclusividad']],
        body: perfData,
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9, fontStyle: 'bold', cellPadding: 5 },
        bodyStyles: { fontSize: 8, cellPadding: 5 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
        margin: { left: 20, right: 20 }
      });

      currentY = (doc as any).lastAutoTable.finalY + 15;

      // 4. Clients and Interested Parties
      if (contacts && contacts.length > 0) {
        if (currentY > 150) {
          doc.addPage();
          currentY = 20;
        }
        
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('CLIENTES E INTERESADOS ACTIVOS', 20, currentY);

        const activeContacts = contacts.filter(c => activePortfolioProperties.some(p => p.name === c.property));
        
        autoTable(doc, {
          startY: currentY + 5,
          head: [['Nombre', 'Propiedad Interés', 'Tipo', 'Etapa', 'Rating']],
          body: activeContacts.map(c => [
            c.name,
            c.property || 'General',
            c.clientType || 'Lead',
            c.stage || 'PROSPECTO',
            c.rating || '---'
          ]),
          theme: 'grid',
          headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 9, fontStyle: 'bold', cellPadding: 5 },
          bodyStyles: { fontSize: 8, cellPadding: 5 },
          margin: { left: 20, right: 20 }
        });
      }

      // 5. Conclusion/Note
      doc.addPage();
      doc.setFillColor(248, 250, 252); // slate-50
      doc.rect(20, 20, 257, 100, 'F');
      
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('CONCLUSIÓN Y SEGUIMIENTO COMERCIAL', 30, 40);
      
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      const conclusionText = `La cartera activa presenta un total de ${activeCount} propiedades en gestión durante el trimestre ${activeQuarter}. Se han generado un total de ${totalLeads} leads potenciales, lo que representa una tasa de conversión promedio positiva en relación a las ${totalInteractions.toLocaleString()} interacciones registradas. Es imperativo continuar con el seguimiento de las propiedades tipo A+ y A para asegurar el cierre de operaciones dentro de los plazos de exclusividad pactados.`;
      
      const splitText = doc.splitTextToSize(conclusionText, 230);
      doc.text(splitText, 30, 55);

      doc.save(`Reporte_Cartera_Coach_${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success('Reporte de cartera generado con éxito');
    } catch (error) {
      console.error('Error exporting portfolio:', error);
      toast.error('Error al generar el reporte de cartera');
    } finally {
      setIsExportingPortfolio(false);
    }
  };

  const selectedProperty = properties.find(p => p.id === (selectedPropertyId || initialPropertyId));

  // Sync internal state with prop if it changes
  React.useEffect(() => {
    if (initialPropertyId) {
      setSelectedPropertyId(initialPropertyId);
    }
  }, [initialPropertyId]);

  // Handle native back gestures for internal state
  React.useEffect(() => {
    const anyStateActive = !!(selectedPropertyId || isNewPropertyModalOpen);

    const handlePopState = (e: PopStateEvent) => {
      if (anyStateActive) {
        setSelectedPropertyId(null);
        setIsNewPropertyModalOpen(false);
      }
    };

    if (anyStateActive) {
      window.history.pushState({ propState: true }, "");
      window.addEventListener('popstate', handlePopState);
    }

    return () => window.removeEventListener('popstate', handlePopState);
  }, [selectedPropertyId, isNewPropertyModalOpen]);

  // Global Dashboard: "Dashboard de Propiedades" (Anual)
  const activePortfolioProperties = properties.filter(
    (p) =>
      !p.isDecommissioned &&
      getEffectivePropertyStatus(p) !== 'Vendido' &&
      getEffectivePropertyStatus(p) !== 'Reservado'
  );
  const negotiationProperties = properties.filter(
    (p) => !p.isDecommissioned && getEffectivePropertyStatus(p) === 'Reservado'
  );
  const closedOperationsProperties = properties.filter(
    (p) => !p.isDecommissioned && getEffectivePropertyStatus(p) === 'Vendido'
  );
  const decommissionedProperties = properties.filter((p) => !!p.isDecommissioned);

  const getPropertyTotal = (p: Property, field: 'interactions' | 'leads' | 'clicks' | 'views' | 'shares' | 'saves') => {
    const platformSpecific = p.metrics.filter(m => m.platform && m.platform !== 'General');
    const source = platformSpecific.length > 0 ? platformSpecific : p.metrics.filter(m => m.platform === 'General' || !m.platform);
    return source.reduce((acc, m) => acc + ((m[field] ?? 0) as number), 0);
  };

  const totalInteractions = activePortfolioProperties.reduce((acc, p) => acc + getPropertyTotal(p, 'interactions'), 0);
  // Unificado: suma todos los leads generados en TODAS las etapas (activas, en negociación, cerradas y dadas de baja)
  const totalLeads = properties.reduce((acc, p) => acc + getPropertyTotal(p, 'leads'), 0);
  const activeCount = activePortfolioProperties.filter(p => getEffectivePropertyStatus(p) !== 'Fuera de comercialización').length;

  const openMonthlyReportCreator = (p: Property, monthNumber: number, monthLabel: string) => {
    const existingSaved = (p.monthlyReports || []).find((r) => r.monthNumber === monthNumber);
    const matchingMetrics = (p.metrics || []).filter((m) => m.month?.toLowerCase() === monthLabel.toLowerCase());
    const metricSum = (field: 'views' | 'interactions' | 'clicks' | 'leads') =>
      matchingMetrics.reduce((acc, m) => acc + ((m[field] ?? 0) as number), 0);

    setMrViews(existingSaved?.views ?? metricSum('views'));
    setMrInteractions(existingSaved?.interactions ?? metricSum('interactions'));
    setMrClicks(existingSaved?.clicks ?? metricSum('clicks'));
    setMrLeads(existingSaved?.leads ?? metricSum('leads'));
    setMrNotes(existingSaved?.notes || '');
    setMonthlyReportTarget({ property: p, monthNumber, monthLabel });
  };

  const handleSaveMonthlyReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!monthlyReportTarget) return;
    const { property: prop, monthNumber, monthLabel } = monthlyReportTarget;
    const todayStr = new Date().toISOString().split('T')[0];

    const newReport: PropertyMonthlyReport = {
      monthNumber,
      monthLabel,
      ready: true,
      createdAt: todayStr,
      views: mrViews,
      interactions: mrInteractions,
      clicks: mrClicks,
      leads: mrLeads,
      notes: mrNotes.trim(),
    };

    const existingReports = prop.monthlyReports || [];
    const nextReports = existingReports.some((r) => r.monthNumber === monthNumber)
      ? existingReports.map((r) => (r.monthNumber === monthNumber ? newReport : r))
      : [...existingReports, newReport];

    const nextMktChecklist = {
      ...(prop.marketingChecklist || {
        colocarCartel: false,
        produccionFotos: false,
        publicarPortales: false,
        marketplace: false,
        pautaPublicitaria: false,
        reportesQuincenales: false,
        reporteMensual1: false,
        reporteMensual2: false,
        reporteMensual3: false,
      }),
      ...(monthNumber === 1 ? { reporteMensual1: true, featReporte1Date: todayStr } : {}),
      ...(monthNumber === 2 ? { reporteMensual2: true, featReporte2Date: todayStr } : {}),
      ...(monthNumber === 3 ? { reporteMensual3: true, featReporte3Date: todayStr } : {}),
    };

    // Sincronizar con métricas si no hay métrica cargada o actualizar General del mes
    let nextMetrics = [...(prop.metrics || [])];
    const hasMetricForMonth = nextMetrics.some((m) => m.month?.toLowerCase() === monthLabel.toLowerCase());
    if (!hasMetricForMonth && (mrViews > 0 || mrInteractions > 0 || mrClicks > 0 || mrLeads > 0)) {
      nextMetrics = [
        {
          id: Math.random().toString(36).substr(2, 9),
          month: monthLabel,
          platform: 'General',
          views: mrViews,
          interactions: mrInteractions,
          clicks: mrClicks,
          saves: 0,
          shares: 0,
          leads: mrLeads,
        },
        ...nextMetrics,
      ];
    }

    const changeEvent: PropertyChangeEvent = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'informe',
      title: `Informe Mensual ${monthNumber} listo`,
      description: `Se generó el informe correspondiente a ${monthLabel} (Leads: ${mrLeads}, Interacciones: ${mrInteractions}, Vistas: ${mrViews}).`,
      timestamp: new Date().toISOString(),
      user: currentUser?.name || 'Admin',
    };

    onUpdateProperty({
      ...prop,
      monthlyReports: nextReports,
      marketingChecklist: nextMktChecklist,
      metrics: nextMetrics,
      lastUpdated: todayStr,
      changeHistory: [changeEvent, ...(prop.changeHistory || [])],
      logs: [
        {
          id: Math.random().toString(36).substr(2, 9),
          text: `Informe Mensual ${monthNumber} (${monthLabel}) marcado como listo.`,
          timestamp: new Date().toISOString(),
          user: currentUser?.name || 'Admin',
          type: 'action',
        },
        ...(prop.logs || []),
      ],
    });

    toast.success(`Informe del Mes ${monthNumber} guardado como listo`);
    setMonthlyReportTarget(null);
  };

  const handleConfirmDecommission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!decommissionTarget) return;
    const reason = decommissionReason.trim();
    if (!reason) {
      toast.error('Por favor indica el motivo de la baja.');
      return;
    }
    const todayStr = new Date().toISOString().split('T')[0];
    const changeEvent: PropertyChangeEvent = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'baja',
      title: 'Propiedad dada de baja',
      description: `Motivo: ${reason}`,
      timestamp: new Date().toISOString(),
      user: currentUser?.name || 'Admin',
    };

    onUpdateProperty({
      ...decommissionTarget,
      isDecommissioned: true,
      decommissionedAt: todayStr,
      decommissionReason: reason,
      status: 'Fuera de comercialización',
      lastUpdated: todayStr,
      changeHistory: [changeEvent, ...(decommissionTarget.changeHistory || [])],
      logs: [
        {
          id: Math.random().toString(36).substr(2, 9),
          text: `Propiedad dada de baja: ${reason}`,
          timestamp: new Date().toISOString(),
          user: currentUser?.name || 'Admin',
          type: 'action',
        },
        ...(decommissionTarget.logs || []),
      ],
    });

    toast.success('Propiedad enviada a "Propiedades Dadas de Baja"');
    setDecommissionTarget(null);
    setDecommissionReason('');
    if (selectedPropertyId === decommissionTarget.id) {
      setSelectedPropertyId(null);
    }
  };

  const handleReactivateProperty = (p: Property) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const changeEvent: PropertyChangeEvent = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'reactivacion',
      title: 'Propiedad reactivada en Cartera Activa',
      description: 'La propiedad fue restaurada desde Propiedades Dadas de Baja.',
      timestamp: new Date().toISOString(),
      user: currentUser?.name || 'Admin',
    };

    onUpdateProperty({
      ...p,
      isDecommissioned: false,
      status: 'Prelisting',
      lastUpdated: todayStr,
      changeHistory: [changeEvent, ...(p.changeHistory || [])],
      logs: [
        {
          id: Math.random().toString(36).substr(2, 9),
          text: 'Propiedad reactivada en Cartera Activa.',
          timestamp: new Date().toISOString(),
          user: currentUser?.name || 'Admin',
          type: 'action',
        },
        ...(p.logs || []),
      ],
    });
    toast.success(`${p.name} reactivada en Cartera Activa`);
  };

  const handleConfirmReserved = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reservedTarget) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const note = negotiationNotes.trim();
    const changeEvent: PropertyChangeEvent = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'reservado',
      title: 'Propiedad Reservada · En Negociación',
      description: note
        ? `Propiedad reservada. Detalle: ${note}`
        : 'La propiedad fue marcada como Reservada y movida a En Negociación.',
      timestamp: new Date().toISOString(),
      user: currentUser?.name || 'Admin',
    };

    onUpdateProperty({
      ...reservedTarget,
      isDecommissioned: false,
      status: 'Reservado',
      reservedAt: todayStr,
      negotiationNotes: note || reservedTarget.negotiationNotes,
      lastUpdated: todayStr,
      changeHistory: [changeEvent, ...(reservedTarget.changeHistory || [])],
      logs: [
        {
          id: Math.random().toString(36).substr(2, 9),
          text: note
            ? `En negociación (Reservada): ${note}`
            : 'Propiedad marcada como Reservada y enviada a En Negociación.',
          timestamp: new Date().toISOString(),
          user: currentUser?.name || 'Admin',
          type: 'action',
        },
        ...(reservedTarget.logs || []),
      ],
    });

    toast.success(`${reservedTarget.name} movida a "En Negociación"`);
    setReservedTarget(null);
    setNegotiationNotes('');
    if (selectedPropertyId === reservedTarget.id) {
      setSelectedPropertyId(null);
    }
  };

  const handleConfirmSold = (e: React.FormEvent) => {
    e.preventDefault();
    if (!soldTarget) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const note = saleNotes.trim();
    const changeEvent: PropertyChangeEvent = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'vendido',
      title: 'Propiedad Vendida · Operación Cerrada',
      description: note
        ? `Propiedad vendida. Observación: ${note}`
        : 'La propiedad fue marcada como vendida y movida a Operaciones Cerradas.',
      timestamp: new Date().toISOString(),
      user: currentUser?.name || 'Admin',
    };

    onUpdateProperty({
      ...soldTarget,
      isDecommissioned: false,
      status: 'Vendido',
      soldAt: todayStr,
      saleNotes: note || soldTarget.saleNotes,
      lastUpdated: todayStr,
      changeHistory: [changeEvent, ...(soldTarget.changeHistory || [])],
      logs: [
        {
          id: Math.random().toString(36).substr(2, 9),
          text: note
            ? `Operación cerrada (Vendida): ${note}`
            : 'Propiedad marcada como Vendida y enviada a Operaciones Cerradas.',
          timestamp: new Date().toISOString(),
          user: currentUser?.name || 'Admin',
          type: 'action',
        },
        ...(soldTarget.logs || []),
      ],
    });

    toast.success(`${soldTarget.name} movida a "Operaciones Cerradas"`);
    setSoldTarget(null);
    setSaleNotes('');
    if (selectedPropertyId === soldTarget.id) {
      setSelectedPropertyId(null);
    }
  };

  const historyProperty = properties.find((p) => p.id === historyPropertyId) || null;

  if (!selectedPropertyId || !selectedProperty) {
    if (isModalMode) {
      if (onCloseModal) {
        // We defer this so we don't render a state change directly inside render
        setTimeout(onCloseModal, 0);
      }
      return null;
    }

    const filteredActive = activePortfolioProperties.filter(
      (p) => !searchTerm || p.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
    const filteredNegotiation = negotiationProperties.filter(
      (p) =>
        !searchTerm ||
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.negotiationNotes || '').toLowerCase().includes(searchTerm.toLowerCase())
    );
    const filteredClosed = closedOperationsProperties.filter(
      (p) =>
        !searchTerm ||
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.saleNotes || '').toLowerCase().includes(searchTerm.toLowerCase())
    );
    const filteredDecommissioned = decommissionedProperties.filter(
      (p) =>
        !searchTerm ||
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.decommissionReason || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-8 pb-10"
      >
        {/* Dashboard de Propiedades (Anual) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
            <div>
              <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-2">Total Propiedades Activas</p>
              <h3 className="text-4xl font-black text-[#0F172A] tracking-tighter italic">{activeCount}</h3>
            </div>
            <div className="mt-4 flex items-center gap-2 text-emerald-600 text-xs font-bold">
              <TrendingUp size={14} />
              <span>Cartera Anual Activa</span>
            </div>
          </div>
          
          <div className="bg-[#0F172A] p-6 rounded-[32px] text-white shadow-xl flex flex-col justify-between relative overflow-hidden">
            <div className="relative z-10">
              <p className="text-[10px] font-black text-blue-400 uppercase tracking-[0.2em] mb-2">Interacciones Totales (Anual)</p>
              <h3 className="text-4xl font-black text-white tracking-tighter italic">{totalInteractions.toLocaleString()}</h3>
            </div>
            <Activity className="absolute bottom-[-10px] right-[-10px] w-24 h-24 text-white/5" />
          </div>

          <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
            <div>
              <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-2">Leads Generados (Anual)</p>
              <h3 className="text-4xl font-black text-[#0F172A] tracking-tighter italic">{totalLeads}</h3>
            </div>
            <div className="mt-4 flex items-center gap-2 text-blue-600 text-xs font-bold">
              <Activity size={14} />
              <span>Todas las etapas (activas, negociación, cerradas y bajas)</span>
            </div>
          </div>
        </div>

        {/* Property List */}
        <div className="bg-white rounded-3xl sm:rounded-[32px] border border-[#E2E8F0] overflow-hidden shadow-sm">
          <div className="p-4 sm:p-6 md:p-8 border-b border-[#F1F5F9] flex flex-col gap-5">
            <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 md:gap-6">
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Parque de Propiedades</h3>
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">
                  Gestión anual continua (independiente del trimestre)
                </p>
              </div>
              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
                <div className="relative flex-1 min-w-0 sm:w-64">
                  <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="BUSCAR PROPIEDAD..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 sm:py-3.5 rounded-2xl border-2 border-[#E2E8F0] text-xs font-bold text-[#0F172A] outline-none focus:border-blue-500 uppercase tracking-widest placeholder:text-slate-400 bg-slate-50 transition-all"
                  />
                </div>
                <button 
                  onClick={exportPortfolioReport}
                  disabled={isExportingPortfolio}
                  className="flex items-center justify-center gap-2 px-4 sm:px-6 py-3 sm:py-4 rounded-2xl border-2 border-[#0F172A] text-[#0F172A] text-[10px] font-black uppercase tracking-widest hover:bg-slate-50 transition-all w-full sm:w-auto disabled:opacity-50 cursor-pointer"
                >
                  {isExportingPortfolio ? <Loader2 className="animate-spin" size={14} /> : <Download size={14} />}
                  Exportar Cartera
                </button>
                <button 
                  onClick={() => setIsNewPropertyModalOpen(true)}
                  className="bg-[#0F172A] text-white px-4 sm:px-8 py-3 sm:py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-slate-200 italic text-center w-full sm:w-auto whitespace-normal sm:whitespace-nowrap cursor-pointer"
                >
                  Registrar Nueva Propiedad
                </button>
              </div>
            </div>

            {/* Sub-tabs: Cartera Activa / En Negociación / Operaciones Cerradas / Propiedades Dadas de Baja */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 bg-slate-50 p-1.5 rounded-2xl border border-slate-200 w-full sm:w-fit max-w-full">
              <button
                type="button"
                onClick={() => setActiveListTab('active')}
                className={`flex items-center justify-center gap-2 px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex-1 sm:flex-initial ${
                  activeListTab === 'active'
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'text-[#0F172A] hover:bg-white'
                }`}
              >
                <Home size={14} className="shrink-0" />
                <span>Cartera Activa ({activePortfolioProperties.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveListTab('negotiation')}
                className={`flex items-center justify-center gap-2 px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex-1 sm:flex-initial ${
                  activeListTab === 'negotiation'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-[#0F172A] hover:bg-white'
                }`}
              >
                <Handshake size={14} className="shrink-0" />
                <span>En Negociación ({negotiationProperties.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveListTab('closed')}
                className={`flex items-center justify-center gap-2 px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex-1 sm:flex-initial ${
                  activeListTab === 'closed'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-[#0F172A] hover:bg-white'
                }`}
              >
                <DollarSign size={14} className="shrink-0" />
                <span>Operaciones Cerradas ({closedOperationsProperties.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveListTab('decommissioned')}
                className={`flex items-center justify-center gap-2 px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex-1 sm:flex-initial ${
                  activeListTab === 'decommissioned'
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'text-[#0F172A] hover:bg-white'
                }`}
              >
                <Archive size={14} className="shrink-0" />
                <span>Propiedades Dadas de Baja ({decommissionedProperties.length})</span>
              </button>
            </div>
          </div>

          {activeListTab === 'active' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-[#F8FAFC]">
                    <th className="px-6 md:px-8 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Propiedad</th>
                    <th className="px-6 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest text-center">Exclusividad</th>
                    <th className="px-6 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Informes Mensuales</th>
                    <th className="px-6 md:px-8 py-4 text-right text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredActive.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-8 py-16 text-center text-sm font-bold text-slate-400">
                        No hay propiedades activas registradas.
                      </td>
                    </tr>
                  ) : (
                    filteredActive.map((p) => {
                      const countdown = getExclusivityCountdown(p);
                      const monthlySlots = getExclusivityMonthlySlots(p);
                      const readyCount = monthlySlots.filter((s) => s.ready).length;
                      const nextPendingSlot = monthlySlots.find((s) => !s.ready);
                      const ownerClient = clients.find((c) => c.id === p.clientId);
                      const ownerClientLabel = ownerClient?.fantasyName || ownerClient?.name;

                      return (
                        <tr
                          key={p.id}
                          className="hover:bg-slate-50 transition-colors group cursor-pointer"
                          onClick={() => setSelectedPropertyId(p.id)}
                        >
                          {/* 1. Propiedad + Última actualización */}
                          <td className="px-6 md:px-8 py-4">
                            <div>
                              <p className="font-bold text-[#0F172A] text-base tracking-tight">{p.name}</p>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">
                                  ult. actualizacion: {p.lastUpdated || 'Sin fecha'}
                                </p>
                                {(!activeClientId || activeClientId === 'all') && ownerClientLabel && (
                                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 text-[9px] font-black uppercase tracking-wider">
                                    {ownerClientLabel}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* 2. Exclusividad compacta estilo Prioridades */}
                          <td className="px-6 py-4 text-center">
                            <span
                              title={countdown.tooltip}
                              className={`inline-flex items-center justify-center min-w-[64px] px-2.5 h-7 rounded-lg text-xs tabular-nums select-none ${countdown.colorClass}`}
                            >
                              {countdown.label}
                            </span>
                          </td>

                          {/* 3. Informes Mensuales optimizados (barra de progreso + siguiente informe + selector de meses) */}
                          <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                            <div className="flex flex-col gap-2 min-w-[210px] max-w-[260px]">
                              {/* Línea 1: Conteo numérico + barras interactivas por mes */}
                              <div className="flex items-center gap-2.5">
                                <span className="text-[11px] font-black text-[#0F172A] tabular-nums whitespace-nowrap shrink-0">
                                  {readyCount}/{monthlySlots.length} {monthlySlots.length === 1 ? 'mes' : 'meses'}
                                </span>
                                <div className="flex items-center gap-1 flex-1 min-w-0">
                                  {monthlySlots.map((slot) => (
                                    <button
                                      key={slot.monthNumber}
                                      type="button"
                                      onClick={() => openMonthlyReportCreator(p, slot.monthNumber, slot.monthLabel)}
                                      title={
                                        slot.ready
                                          ? `Mes ${slot.monthNumber} (${slot.monthLabel}): Listo — clic para ver/editar`
                                          : `Mes ${slot.monthNumber} (${slot.monthLabel}): Pendiente — clic para crear`
                                      }
                                      className={`h-2 flex-1 min-w-[10px] max-w-[28px] rounded-full transition-all cursor-pointer ${
                                        slot.ready
                                          ? 'bg-emerald-500 hover:bg-emerald-600'
                                          : 'bg-slate-200 hover:bg-blue-400'
                                      }`}
                                    />
                                  ))}
                                </div>
                              </div>

                              {/* Línea 2: Acción directa al próximo informe + acceso rápido a todos los meses */}
                              <div className="flex items-center gap-2">
                                {nextPendingSlot ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openMonthlyReportCreator(
                                        p,
                                        nextPendingSlot.monthNumber,
                                        nextPendingSlot.monthLabel
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F172A] text-white hover:bg-blue-600 text-[10px] font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                    title={`Crear informe del Mes ${nextPendingSlot.monthNumber} (${nextPendingSlot.monthLabel})`}
                                  >
                                    <Plus size={11} strokeWidth={3} />
                                    <span>
                                      Mes {nextPendingSlot.monthNumber} · {nextPendingSlot.shortMonth}
                                    </span>
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 whitespace-nowrap shrink-0">
                                    <Check size={12} strokeWidth={3} />
                                    <span>Al día</span>
                                  </span>
                                )}

                                <button
                                  type="button"
                                  onClick={() => setMonthlyOverviewPropertyId(p.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-slate-600 hover:text-[#0F172A] hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  title="Ver todos los meses de exclusividad"
                                >
                                  <span>Ver meses</span>
                                  <ChevronDown size={12} />
                                </button>
                              </div>
                            </div>
                          </td>

                          {/* 4. Acciones */}
                          <td className="px-6 md:px-8 py-5 text-right">
                            <div className="inline-flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => setSelectedPropertyId(p.id)}
                                className="bg-[#0F172A] text-white px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-600 transition-all shadow-sm italic cursor-pointer"
                              >
                                Gestionar Auditoría
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReservedTarget(p);
                                  setNegotiationNotes(p.negotiationNotes || '');
                                }}
                                className="p-2.5 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-600 hover:text-white transition-all cursor-pointer"
                                title="Marcar como Reservada (En Negociación)"
                              >
                                <Handshake size={16} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSoldTarget(p);
                                  setSaleNotes(p.saleNotes || '');
                                }}
                                className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-600 hover:text-white transition-all cursor-pointer"
                                title="Marcar como Vendida (Operación Cerrada)"
                              >
                                <DollarSign size={16} strokeWidth={2.5} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDecommissionTarget(p);
                                  setDecommissionReason('');
                                }}
                                className="p-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all cursor-pointer"
                                title="Dar de Baja Propiedad"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : activeListTab === 'negotiation' ? (
            /* TAB: EN NEGOCIACIÓN (RESERVADAS) */
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-[#F8FAFC]">
                    <th className="px-6 md:px-8 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Propiedad</th>
                    <th className="px-6 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest text-center">Exclusividad</th>
                    <th className="px-6 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest text-center">Fecha de Reserva</th>
                    <th className="px-6 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Detalle de Negociación</th>
                    <th className="px-6 md:px-8 py-4 text-right text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredNegotiation.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-8 py-16 text-center text-sm font-bold text-slate-400">
                        No hay propiedades reservadas en negociación.
                      </td>
                    </tr>
                  ) : (
                    filteredNegotiation.map((p) => {
                      const countdown = getExclusivityCountdown(p);
                      return (
                        <tr
                          key={p.id}
                          className="hover:bg-slate-50 transition-colors cursor-pointer"
                          onClick={() => setSelectedPropertyId(p.id)}
                        >
                          <td className="px-6 md:px-8 py-5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0">
                                <Handshake size={14} />
                              </span>
                              <div>
                                <p className="font-bold text-[#0F172A] text-base tracking-tight">{p.name}</p>
                                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                                  ult. actualizacion: {p.lastUpdated || 'Sin fecha'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-5 text-center">
                            <span
                              title={countdown.tooltip}
                              className={`inline-flex items-center justify-center min-w-[64px] px-2.5 h-7 rounded-lg text-xs tabular-nums select-none ${countdown.colorClass}`}
                            >
                              {countdown.label}
                            </span>
                          </td>
                          <td className="px-6 py-5 text-center">
                            <span className="inline-flex items-center px-3 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-black">
                              {p.reservedAt || p.lastUpdated || 'Reservada'}
                            </span>
                          </td>
                          <td className="px-6 py-5">
                            <p className="text-xs font-bold text-[#0F172A] max-w-md">
                              {p.negotiationNotes || 'En negociación'}
                            </p>
                          </td>
                          <td className="px-6 md:px-8 py-5 text-right">
                            <div className="inline-flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => setSelectedPropertyId(p.id)}
                                className="bg-[#0F172A] text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-blue-600 transition-all cursor-pointer"
                              >
                                Ver Auditoría
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReactivateProperty(p)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-[#0F172A] hover:bg-slate-200 text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                                title="Devolver a Cartera Activa"
                              >
                                <RefreshCw size={13} />
                                Reactivar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSoldTarget(p);
                                  setSaleNotes(p.saleNotes || '');
                                }}
                                className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-600 hover:text-white transition-all cursor-pointer"
                                title="Marcar como Vendida (Operación Cerrada)"
                              >
                                <DollarSign size={16} strokeWidth={2.5} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDecommissionTarget(p);
                                  setDecommissionReason('');
                                }}
                                className="p-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all cursor-pointer"
                                title="Dar de Baja Propiedad"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : activeListTab === 'closed' ? (
            /* TAB: OPERACIONES CERRADAS (VENDIDAS) */
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-[#F8FAFC]">
                    <th className="px-6 md:px-8 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Propiedad</th>
                    <th className="px-6 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest text-center">Fecha de Venta</th>
                    <th className="px-6 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Detalle de Operación</th>
                    <th className="px-6 md:px-8 py-4 text-right text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredClosed.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-8 py-16 text-center text-sm font-bold text-slate-400">
                        No hay operaciones cerradas registradas.
                      </td>
                    </tr>
                  ) : (
                    filteredClosed.map((p) => (
                      <tr
                        key={p.id}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                        onClick={() => setSelectedPropertyId(p.id)}
                      >
                        <td className="px-6 md:px-8 py-5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 inline-flex items-center justify-center shrink-0">
                              <DollarSign size={14} strokeWidth={2.5} />
                            </span>
                            <div>
                              <p className="font-bold text-[#0F172A] text-base tracking-tight">{p.name}</p>
                              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                                ult. actualizacion: {p.lastUpdated || 'Sin fecha'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5 text-center">
                          <span className="inline-flex items-center px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-black">
                            {p.soldAt || p.lastUpdated || 'Vendida'}
                          </span>
                        </td>
                        <td className="px-6 py-5">
                          <p className="text-xs font-bold text-[#0F172A] max-w-md">
                            {p.saleNotes || 'Operación cerrada'}
                          </p>
                        </td>
                        <td className="px-6 md:px-8 py-5 text-right">
                          <div className="inline-flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => setSelectedPropertyId(p.id)}
                              className="bg-[#0F172A] text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-blue-600 transition-all cursor-pointer"
                            >
                              Ver Auditoría
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReactivateProperty(p)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-[#0F172A] hover:bg-slate-200 text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                              title="Devolver a Cartera Activa"
                            >
                              <RefreshCw size={13} />
                              Reactivar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDecommissionTarget(p);
                                setDecommissionReason('');
                              }}
                              className="p-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all cursor-pointer"
                              title="Dar de Baja Propiedad"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            /* TAB: PROPIEDADES DADAS DE BAJA */
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-[#F8FAFC]">
                    <th className="px-6 md:px-8 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Propiedad</th>
                    <th className="px-6 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Motivo de Baja</th>
                    <th className="px-6 py-4 text-[10px] font-black text-[#0F172A] uppercase tracking-widest text-center">Fecha de Baja</th>
                    <th className="px-6 md:px-8 py-4 text-right text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredDecommissioned.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-8 py-16 text-center text-sm font-bold text-slate-400">
                        No hay propiedades dadas de baja.
                      </td>
                    </tr>
                  ) : (
                    filteredDecommissioned.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 md:px-8 py-5">
                          <p className="font-bold text-[#0F172A] text-base tracking-tight">{p.name}</p>
                          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                            ult. actualizacion: {p.lastUpdated || 'Sin fecha'}
                          </p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="text-xs font-bold text-[#0F172A] max-w-md">
                            {p.decommissionReason || 'Sin motivo especificado'}
                          </p>
                        </td>
                        <td className="px-6 py-5 text-center">
                          <span className="inline-flex items-center px-3 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold">
                            {p.decommissionedAt || p.lastUpdated || '---'}
                          </span>
                        </td>
                        <td className="px-6 md:px-8 py-5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleReactivateProperty(p)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                            >
                              <RefreshCw size={14} />
                              Reactivar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`¿Eliminar definitivamente "${p.name}"? Esta acción no se puede deshacer.`)) {
                                  onDeleteProperty(p.id);
                                }
                              }}
                              className="p-2 rounded-xl bg-red-50 text-red-500 hover:bg-red-500 hover:text-white transition-all cursor-pointer"
                              title="Eliminar definitivamente"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
        
        {/* New Property Modal */}
        <AnimatePresence>
          {isNewPropertyModalOpen && (
            <NewPropertyModal 
              onClose={() => setIsNewPropertyModalOpen(false)}
              onSave={(newProp) => {
                onAddProperty(newProp);
                setActiveListTab('active');
                setSearchTerm('');
                setIsNewPropertyModalOpen(false);
              }}
              clientId={activeClientId === 'all' ? '' : (activeClientId || '')}
              activeQuarter={activeQuarter}
              clients={clients}
              currentUser={currentUser}
            />
          )}
        </AnimatePresence>

        {/* MODAL: MARCAR PROPIEDAD COMO RESERVADA (EN NEGOCIACIÓN) */}
        <AnimatePresence>
          {reservedTarget && (
            <div
              className="fixed inset-0 z-[150] flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm"
              onClick={() => setReservedTarget(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-3xl sm:rounded-[32px] shadow-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto p-5 sm:p-8 space-y-5 sm:space-y-6 border border-slate-200"
              >
                <div className="flex items-start justify-between gap-3 sm:gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                      <Handshake size={20} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                        En Negociación (Reservada)
                      </h3>
                      <p className="text-xs font-bold text-amber-700 mt-0.5 truncate">{reservedTarget.name}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReservedTarget(null)}
                    className="p-2 bg-slate-100 rounded-full text-[#0F172A] hover:bg-slate-200 cursor-pointer shrink-0"
                  >
                    <XIcon size={18} />
                  </button>
                </div>

                <form onSubmit={handleConfirmReserved} className="space-y-4">
                  <p className="text-xs font-bold text-slate-600 leading-relaxed">
                    Al confirmar, esta propiedad saldrá de <span className="text-[#0F172A] font-black">Cartera Activa</span> y pasará a <span className="text-amber-700 font-black">En Negociación</span>.
                  </p>
                  <div className="space-y-2">
                    <label className="block text-[11px] font-black text-[#0F172A] uppercase tracking-wider">
                      Detalle de reserva / negociación (opcional)
                    </label>
                    <textarea
                      value={negotiationNotes}
                      onChange={(e) => setNegotiationNotes(e.target.value)}
                      placeholder="Ej. Seña recibida, comprador calificado, esperando aprobación de crédito..."
                      className="w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-600 rounded-2xl p-4 text-sm font-bold text-[#0F172A] placeholder:text-slate-400 outline-none min-h-[100px] resize-none"
                    />
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setReservedTarget(null)}
                      className="flex-1 py-3.5 bg-slate-100 text-[#0F172A] rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-slate-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-3.5 bg-amber-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-amber-700 shadow-lg cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <Handshake size={15} />
                      Confirmar Reserva
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* MODAL: MARCAR PROPIEDAD COMO VENDIDA (OPERACIÓN CERRADA) */}
        <AnimatePresence>
          {soldTarget && (
            <div
              className="fixed inset-0 z-[150] flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm"
              onClick={() => setSoldTarget(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-3xl sm:rounded-[32px] shadow-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto p-5 sm:p-8 space-y-5 sm:space-y-6 border border-slate-200"
              >
                <div className="flex items-start justify-between gap-3 sm:gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <DollarSign size={20} strokeWidth={2.5} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                        Operación Cerrada (Vendida)
                      </h3>
                      <p className="text-xs font-bold text-emerald-700 mt-0.5 truncate">{soldTarget.name}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSoldTarget(null)}
                    className="p-2 bg-slate-100 rounded-full text-[#0F172A] hover:bg-slate-200 cursor-pointer shrink-0"
                  >
                    <XIcon size={18} />
                  </button>
                </div>

                <form onSubmit={handleConfirmSold} className="space-y-4">
                  <p className="text-xs font-bold text-slate-600 leading-relaxed">
                    Al confirmar, esta propiedad saldrá de <span className="text-[#0F172A] font-black">Cartera Activa</span> y pasará automáticamente a <span className="text-emerald-700 font-black">Operaciones Cerradas</span>.
                  </p>
                  <div className="space-y-2">
                    <label className="block text-[11px] font-black text-[#0F172A] uppercase tracking-wider">
                      Observaciones de cierre (opcional)
                    </label>
                    <textarea
                      value={saleNotes}
                      onChange={(e) => setSaleNotes(e.target.value)}
                      placeholder="Ej. Escriturada, comprada con crédito hipotecario, notas de cierre..."
                      className="w-full bg-slate-50 border-2 border-slate-200 focus:border-emerald-600 rounded-2xl p-4 text-sm font-bold text-[#0F172A] placeholder:text-slate-400 outline-none min-h-[100px] resize-none"
                    />
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setSoldTarget(null)}
                      className="flex-1 py-3.5 bg-slate-100 text-[#0F172A] rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-slate-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-3.5 bg-emerald-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-emerald-700 shadow-lg cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <DollarSign size={15} strokeWidth={2.5} />
                      Confirmar Venta
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* MODAL: DAR DE BAJA PROPIEDAD (CONSULTA MOTIVO Y GUARDA EN HISTORIAL) */}
        <AnimatePresence>
          {decommissionTarget && (
            <div
              className="fixed inset-0 z-[150] flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm"
              onClick={() => setDecommissionTarget(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-3xl sm:rounded-[32px] shadow-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto p-5 sm:p-8 space-y-5 sm:space-y-6 border border-slate-200"
              >
                <div className="flex items-start justify-between gap-3 sm:gap-4">
                  <div className="min-w-0">
                    <h3 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                      Dar de Baja Propiedad
                    </h3>
                    <p className="text-xs font-bold text-red-600 mt-1 truncate">{decommissionTarget.name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDecommissionTarget(null)}
                    className="p-2 bg-slate-100 rounded-full text-[#0F172A] hover:bg-slate-200 cursor-pointer shrink-0"
                  >
                    <XIcon size={18} />
                  </button>
                </div>

                <form onSubmit={handleConfirmDecommission} className="space-y-4">
                  <div className="space-y-2">
                    <label className="block text-[11px] font-black text-[#0F172A] uppercase tracking-wider">
                      ¿Por qué se dio de baja esta propiedad?
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Vendida por el propietario',
                        'Vencimiento de exclusividad',
                        'Retirada del mercado',
                        'Cambio de agencia',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDecommissionReason(preset)}
                          className={`px-3 py-1.5 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                            decommissionReason === preset
                              ? 'bg-[#0F172A] text-white border-[#0F172A]'
                              : 'bg-slate-50 text-[#0F172A] border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <textarea
                      required
                      value={decommissionReason}
                      onChange={(e) => setDecommissionReason(e.target.value)}
                      placeholder="Escribe el motivo de baja para el historial..."
                      className="w-full bg-slate-50 border-2 border-slate-200 focus:border-blue-600 rounded-2xl p-4 text-sm font-bold text-[#0F172A] placeholder:text-slate-400 outline-none min-h-[110px] resize-none"
                    />
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setDecommissionTarget(null)}
                      className="flex-1 py-3.5 bg-slate-100 text-[#0F172A] rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-slate-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-3.5 bg-red-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-red-700 shadow-lg cursor-pointer"
                    >
                      Confirmar Baja
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* MODAL: CREAR / VER INFORME MENSUAL DE EXCLUSIVIDAD */}
        <AnimatePresence>
          {monthlyReportTarget && (
            <div
              className="fixed inset-0 z-[150] flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm"
              onClick={() => setMonthlyReportTarget(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-3xl sm:rounded-[32px] shadow-2xl w-full max-w-lg p-5 sm:p-8 space-y-5 border border-slate-200 max-h-[92dvh] overflow-y-auto"
              >
                <div className="flex items-start justify-between gap-3 sm:gap-4">
                  <div className="min-w-0">
                    <h3 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                      Informe Mensual · Mes {monthlyReportTarget.monthNumber}
                    </h3>
                    <p className="text-xs font-bold text-blue-600 uppercase tracking-wider mt-1 truncate">
                      {monthlyReportTarget.property.name} · {monthlyReportTarget.monthLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMonthlyReportTarget(null)}
                    className="p-2 bg-slate-100 rounded-full text-[#0F172A] hover:bg-slate-200 cursor-pointer shrink-0"
                  >
                    <XIcon size={18} />
                  </button>
                </div>

                <form onSubmit={handleSaveMonthlyReport} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-wider">Visualizaciones</label>
                      <input
                        type="number"
                        min={0}
                        value={mrViews}
                        onChange={(e) => setMrViews(Number(e.target.value))}
                        className="w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-4 py-2.5 font-bold text-sm text-[#0F172A] outline-none focus:border-blue-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-wider">Interacciones</label>
                      <input
                        type="number"
                        min={0}
                        value={mrInteractions}
                        onChange={(e) => setMrInteractions(Number(e.target.value))}
                        className="w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-4 py-2.5 font-bold text-sm text-[#0F172A] outline-none focus:border-blue-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-wider">Clics</label>
                      <input
                        type="number"
                        min={0}
                        value={mrClicks}
                        onChange={(e) => setMrClicks(Number(e.target.value))}
                        className="w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-4 py-2.5 font-bold text-sm text-[#0F172A] outline-none focus:border-blue-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-wider">Leads Generados</label>
                      <input
                        type="number"
                        min={0}
                        value={mrLeads}
                        onChange={(e) => setMrLeads(Number(e.target.value))}
                        className="w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-4 py-2.5 font-bold text-sm text-[#0F172A] outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-wider">
                      Resumen / Observaciones del Informe
                    </label>
                    <textarea
                      value={mrNotes}
                      onChange={(e) => setMrNotes(e.target.value)}
                      placeholder="Resumen de resultados y recomendaciones del mes..."
                      className="w-full bg-slate-50 border-2 border-slate-200 rounded-2xl p-4 text-sm font-medium text-[#0F172A] outline-none focus:border-blue-600 min-h-[100px] resize-none"
                    />
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setMonthlyReportTarget(null)}
                      className="flex-1 py-3.5 bg-slate-100 text-[#0F172A] rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-slate-200 cursor-pointer"
                    >
                      Cerrar
                    </button>
                    <button
                      type="submit"
                      className="sm:flex-[2] py-3.5 bg-emerald-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-emerald-700 shadow-lg cursor-pointer"
                    >
                      Guardar Informe Listo
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* MODAL: LISTADO COMPACTO DE INFORMES MENSUALES POR PROPIEDAD */}
        <AnimatePresence>
          {monthlyOverviewPropertyId && (() => {
            const targetProp = properties.find((pr) => pr.id === monthlyOverviewPropertyId);
            if (!targetProp) return null;
            const slots = getExclusivityMonthlySlots(targetProp);
            const readyTotal = slots.filter((s) => s.ready).length;

            return (
              <div
                className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/65 backdrop-blur-sm"
                onClick={() => setMonthlyOverviewPropertyId(null)}
              >
                <motion.div
                  initial={{ scale: 0.96, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.96, opacity: 0 }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white rounded-3xl sm:rounded-[28px] shadow-2xl w-full max-w-md max-h-[92dvh] flex flex-col border border-slate-200 overflow-hidden"
                >
                  <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex items-center justify-between gap-3 sm:gap-4">
                    <div className="min-w-0">
                      <h3 className="text-base font-black text-[#0F172A] truncate">
                        {targetProp.name}
                      </h3>
                      <p className="text-xs font-semibold text-slate-500 mt-0.5 tabular-nums">
                        {readyTotal} de {slots.length} informes listos · {targetProp.exclusivityDays} días de exclusividad
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMonthlyOverviewPropertyId(null)}
                      className="p-2 bg-slate-100 rounded-full text-[#0F172A] hover:bg-slate-200 cursor-pointer shrink-0"
                    >
                      <XIcon size={16} />
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 max-h-[60vh] overflow-y-auto custom-scrollbar">
                    {slots.map((slot) => (
                      <div
                        key={slot.monthNumber}
                        className="px-4 sm:px-6 py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-[#0F172A] tabular-nums">
                              Mes {slot.monthNumber}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="text-xs font-semibold text-slate-600 capitalize truncate">
                              {slot.monthLabel}
                            </span>
                          </div>
                          {slot.ready && slot.savedReport ? (
                            <p className="text-[11px] font-medium text-emerald-700 mt-0.5 tabular-nums">
                              Listo · {slot.savedReport.leads ?? 0} leads · {slot.savedReport.views ?? 0} vistas
                            </p>
                          ) : slot.ready ? (
                            <p className="text-[11px] font-medium text-emerald-700 mt-0.5">
                              Listo
                            </p>
                          ) : (
                            <p className="text-[11px] font-medium text-slate-400 mt-0.5">
                              Pendiente de carga
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setMonthlyOverviewPropertyId(null);
                            openMonthlyReportCreator(targetProp, slot.monthNumber, slot.monthLabel);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            slot.ready
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                              : 'bg-[#0F172A] text-white hover:bg-blue-600'
                          }`}
                        >
                          {slot.ready ? (
                            <>
                              <Edit2 size={12} />
                              <span>Ver / Editar</span>
                            </>
                          ) : (
                            <>
                              <Plus size={12} strokeWidth={3} />
                              <span>Crear Informe</span>
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </motion.div>
              </div>
            );
          })()}
        </AnimatePresence>

        {/* MODAL: HISTORIAL DE CAMBIOS DE LA PROPIEDAD */}
        <AnimatePresence>
          {historyProperty && (
            <PropertyChangeHistoryModal
              property={historyProperty}
              onClose={() => setHistoryPropertyId(null)}
            />
          )}
        </AnimatePresence>
      </motion.div>
    );
  }

  return (
    <>
      <PropertyDetailSheet 
        property={selectedProperty!} 
        contacts={contacts}
        onViewContact={onViewContact}
        onBack={() => {
          if (isModalMode && onCloseModal) {
            onCloseModal();
          } else {
            setSelectedPropertyId(null);
          }
        }}
        onUpdate={onUpdateProperty}
        onOpenHistory={() => setHistoryPropertyId(selectedProperty!.id)}
        onRequestDecommission={(prop) => {
          setDecommissionTarget(prop);
          setDecommissionReason('');
        }}
        allContents={allContents}
        onContentClick={onContentClick}
        isModalMode={isModalMode}
        onCloseModal={onCloseModal}
        currentUser={currentUser}
        onCreateContent={onCreateContent}
      />

      <AnimatePresence>
        {decommissionTarget && (
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm"
            onClick={() => setDecommissionTarget(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl sm:rounded-[32px] shadow-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto p-5 sm:p-8 space-y-5 sm:space-y-6 border border-slate-200"
            >
              <div className="flex items-start justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                    Dar de Baja Propiedad
                  </h3>
                  <p className="text-xs font-bold text-red-600 mt-1 truncate">{decommissionTarget.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDecommissionTarget(null)}
                  className="p-2 bg-slate-100 rounded-full text-[#0F172A] hover:bg-slate-200 cursor-pointer shrink-0"
                >
                  <XIcon size={18} />
                </button>
              </div>
              <form onSubmit={handleConfirmDecommission} className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-[11px] font-black text-[#0F172A] uppercase tracking-wider">
                    ¿Por qué se dio de baja esta propiedad?
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Vendida por el propietario',
                      'Vencimiento de exclusividad',
                      'Retirada del mercado',
                      'Cambio de agencia',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDecommissionReason(preset)}
                        className={`px-3 py-1.5 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                          decommissionReason === preset
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-slate-50 text-[#0F172A] border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <textarea
                    required
                    value={decommissionReason}
                    onChange={(e) => setDecommissionReason(e.target.value)}
                    placeholder="Escribe el motivo de baja para el historial..."
                    className="w-full bg-slate-50 border-2 border-slate-200 focus:border-blue-600 rounded-2xl p-4 text-sm font-bold text-[#0F172A] placeholder:text-slate-400 outline-none min-h-[110px] resize-none"
                  />
                </div>
                <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setDecommissionTarget(null)}
                    className="flex-1 py-3.5 bg-slate-100 text-[#0F172A] rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3.5 bg-red-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-red-700 shadow-lg cursor-pointer"
                  >
                    Confirmar Baja
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {historyProperty && (
          <PropertyChangeHistoryModal
            property={historyProperty}
            onClose={() => setHistoryPropertyId(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
};

const PropertyChangeHistoryModal: React.FC<{
  property: Property;
  onClose: () => void;
}> = ({ property, onClose }) => {
  const events = property.changeHistory || [];
  const getBadgeStyle = (type: PropertyChangeEvent['type']) => {
    switch (type) {
      case 'vendido':
        return { label: 'Vendida · Operación Cerrada', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' };
      case 'reservado':
        return { label: 'Reservada · En Negociación', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
      case 'baja':
        return { label: 'Dada de Baja', cls: 'bg-red-100 text-red-700 border-red-200' };
      case 'renovacion':
        return { label: 'Renovación Exclusividad', cls: 'bg-blue-100 text-blue-700 border-blue-200' };
      case 'fuera_comercializacion':
        return { label: 'Fuera de Comercialización', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
      case 'reactivacion':
        return { label: 'Reactivada', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' };
      case 'informe':
        return { label: 'Informe Mensual', cls: 'bg-indigo-100 text-indigo-700 border-indigo-200' };
      default:
        return { label: 'Cambio', cls: 'bg-slate-100 text-[#0F172A] border-slate-200' };
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl sm:rounded-[32px] shadow-2xl w-full max-w-2xl p-5 sm:p-8 flex flex-col max-h-[92dvh] border border-slate-200"
      >
        <div className="flex items-start justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-100 shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic tracking-tight flex items-center gap-2">
              <History size={20} className="text-blue-600 shrink-0" />
              <span className="truncate">Historial de Cambios</span>
            </h3>
            <p className="text-xs font-bold text-slate-500 mt-1 truncate">{property.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 bg-slate-100 rounded-full text-[#0F172A] hover:bg-slate-200 cursor-pointer shrink-0"
          >
            <XIcon size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar py-5 space-y-3">
          {getEffectivePropertyStatus(property) === 'Fuera de comercialización' && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black text-red-700 uppercase">Estado actual: Fuera de comercialización</p>
                {property.decommissionReason && (
                  <p className="text-xs font-bold text-[#0F172A] mt-0.5">{property.decommissionReason}</p>
                )}
              </div>
            </div>
          )}

          {events.length === 0 ? (
            <div className="py-14 text-center text-sm font-bold text-slate-400">
              Aún no hay movimientos registrados en el historial de cambios de esta propiedad.
            </div>
          ) : (
            events.map((ev) => {
              const badge = getBadgeStyle(ev.type);
              return (
                <div key={ev.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border ${badge.cls}`}>
                      {badge.label}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">
                      {new Date(ev.timestamp).toLocaleDateString()} · {new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {ev.user}
                    </span>
                  </div>
                  <p className="text-sm font-black text-[#0F172A]">{ev.title}</p>
                  <p className="text-xs font-medium text-[#0F172A]">{ev.description}</p>
                </div>
              );
            })
          )}
        </div>
      </motion.div>
    </div>
  );
};

const NewPropertyModal: React.FC<{
  onClose: () => void;
  onSave: (prop: Property) => void;
  clientId: string;
  activeQuarter: string;
  clients?: Client[];
  currentUser?: User;
}> = ({ onClose, onSave, clientId, activeQuarter, clients = [], currentUser }) => {
  const [name, setName] = useState('');
  const [selectedClientId, setSelectedClientId] = useState(() => clientId || clients[0]?.id || '');
  const [startDate, setStartDate] = useState(() => formatLocalDate(new Date()));
  const [endDate, setEndDate] = useState(() => {
    const defEnd = new Date();
    defEnd.setDate(defEnd.getDate() + 60);
    return formatLocalDate(defEnd);
  });

  const exactDays = React.useMemo(() => {
    if (!startDate || !endDate) return 0;
    return getExactCalendarDaysDiff(parsePropertyDate(startDate), parsePropertyDate(endDate));
  }, [startDate, endDate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !startDate || !endDate) return;

    const resolvedClientId = clientId || selectedClientId;
    if (!resolvedClientId && clients.length > 0) {
      toast.error('Seleccioná la cuenta o cliente dueño de esta propiedad.');
      return;
    }

    const daysDiff = getExactCalendarDaysDiff(parsePropertyDate(startDate), parsePropertyDate(endDate));
    if (daysDiff < 0) {
      toast.error('La fecha de cierre de exclusividad debe ser igual o posterior a la fecha de inicio.');
      return;
    }

    const todayStr = formatLocalDate(new Date());
    const newProp: Property = {
      id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      category: 'Tipo A',
      status: 'Por Ingresar',
      loadingDate: startDate,
      exclusivityDays: Math.max(0, daysDiff),
      exclusivityEndDate: endDate,
      checklist: {
        historia: false,
        carrusel: false,
        catalogoWpp: false,
        videoHorizontal: false,
        expedienteDrive: false
      },
      marketingChecklist: {
        colocarCartel: false,
        produccionFotos: false,
        publicarPortales: false,
        marketplace: false,
        pautaPublicitaria: false,
        reportesQuincenales: false,
        reporteMensual1: false,
        reporteMensual2: false,
        reporteMensual3: false
      },
      metrics: [],
      logs: [{
        id: 'initial',
        text: `Nueva propiedad ingresada con inicio el ${startDate} y cierre de exclusividad el ${endDate} (${Math.max(0, daysDiff)} días).`,
        timestamp: new Date().toISOString(),
        user: currentUser?.name || 'Admin'
      }],
      lastUpdated: todayStr,
      clientId: resolvedClientId || '',
      quarter: (activeQuarter as Quarter) || 'Q1'
    };

    onSave(newProp);
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={onClose}>
      <motion.div 
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="bg-white rounded-3xl md:rounded-[40px] shadow-2xl w-full max-h-[92dvh] md:max-w-lg overflow-hidden p-5 sm:p-6 md:p-10 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 mb-5 sm:mb-6 sticky top-0 bg-white z-10 pb-3 sm:pb-4 border-b border-slate-100 md:border-none md:static md:pb-0 shrink-0">
          <div className="min-w-0">
            <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Nueva Propiedad</h3>
            <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mt-1 italic">Ingreso de Activo al Ecosistema OS</p>
          </div>
          <button type="button" onClick={onClose} className="p-2.5 sm:p-3 bg-slate-100 text-[#0F172A] rounded-2xl hover:bg-slate-200 transition-colors cursor-pointer shrink-0">
            <XIcon className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-6 custom-scrollbar">
          {!clientId && clients.length > 0 && (
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Cuenta / Cliente</label>
              <select
                required
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="w-full bg-white border-2 border-slate-200 rounded-2xl px-5 py-4 outline-none focus:border-blue-500 transition-all font-bold text-[#0F172A] shadow-xs cursor-pointer"
              >
                <option value="">Seleccionar cliente...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fantasyName || c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Identificación de la Propiedad</label>
            <input 
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Mansión Los Incas"
              className="w-full bg-white border-2 border-slate-200 rounded-2xl px-5 py-4 outline-none focus:border-blue-500 transition-all font-bold text-[#0F172A] placeholder:text-slate-400 shadow-xs" 
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Inicio de Exclusividad</label>
              <input 
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                onClick={(e) => (e.target as any).showPicker?.()}
                className="w-full bg-white border-2 border-slate-200 rounded-2xl px-4 py-4 outline-none focus:border-blue-500 transition-all font-bold text-[#0F172A] [color-scheme:light] cursor-pointer shadow-xs" 
              />
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-widest">Fecha de Cierre Exclusividad</label>
              <input 
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                onClick={(e) => (e.target as any).showPicker?.()}
                className="w-full bg-white border-2 border-slate-200 rounded-2xl px-4 py-4 outline-none focus:border-blue-500 transition-all font-bold text-[#0F172A] [color-scheme:light] cursor-pointer shadow-xs" 
              />
            </div>
          </div>

          <div className="px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs font-bold text-[#0F172A]">
            <span>Plazo real calculado:</span>
            <span className={exactDays < 0 ? 'text-red-600 font-black' : 'text-blue-700 font-black'}>
              {exactDays >= 0 ? `${exactDays} días calendario` : 'Fecha inválida'}
            </span>
          </div>
          
          <button type="submit" className="w-full py-5 bg-[#0F172A] text-white rounded-[28px] font-black uppercase tracking-[0.2em] text-[10px] hover:bg-[#2563EB] transition-all shadow-2xl shadow-blue-900/20 active:scale-95 italic cursor-pointer">
            Validar e Incorporar Activo
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const ScheduleShootingModal: React.FC<{
  property: Property;
  onClose: () => void;
  currentUser?: User;
}> = ({ property, onClose, currentUser }) => {
  const [title, setTitle] = useState(`Grabación Propiedad: ${property.name}`);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('12:00');
  const [location, setLocation] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date || !startTime || !endTime) return;

    let tokens = googleCalendarService.getTokens(currentUser?.id);

    if (!tokens) {
      try {
        await googleCalendarService.connectCalendar(currentUser?.id as string);
        tokens = googleCalendarService.getTokens(currentUser?.id);
        toast.info('Google Calendar conectado exitosamente.');
      } catch (error: unknown) {
        toast.error('Error al iniciar autenticación.');
        return;
      }
    }

    try {
      setIsSaving(true);
      const toastId = toast.loading('Agendando grabación...');
      
      const event: GoogleCalendarEvent = {
        title: title,
        description: `Grabación agendada desde Estudio Coach Portal. Propiedad: ${property.name}.`,
        location: location,
        start: `${date}T${startTime}:00`,
        end: `${date}T${endTime}:00`
      };

      await googleCalendarService.syncEvents(tokens, [event]);
      toast.success('¡Jornada de grabación agendada exitosamente!', { id: toastId });
      onClose();
    } catch (error: unknown) {
      toast.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setIsSaving(false);
    }
  };

  React.useEffect(() => {
    const handleAuthMessage = (event: MessageEvent) => {
      if (event.data?.type === 'GOOGLE_AUTH_SUCCESS') {
        googleCalendarService.saveTokens(event.data.tokens, currentUser?.id);
        toast.success('Cuenta de Google conectada.');
      }
    };
    window.addEventListener('message', handleAuthMessage);
    return () => window.removeEventListener('message', handleAuthMessage);
  }, [currentUser]);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm" onClick={onClose}>
      <motion.div 
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        className="bg-white rounded-3xl sm:rounded-[32px] shadow-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto flex flex-col p-5 sm:p-8"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center gap-3 mb-5 sm:mb-6">
          <h3 className="text-lg sm:text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Agendar Grabación</h3>
          <button onClick={onClose} className="p-2 bg-slate-100 rounded-xl hover:bg-slate-200 shrink-0"><XIcon size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Título del Evento</label>
            <input 
              required
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-blue-500 font-bold text-[#0F172A]" 
            />
          </div>
          
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Fecha</label>
            <input 
              type="date"
              required
              value={date}
              onChange={e => setDate(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-blue-500 font-bold text-[#0F172A]" 
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Hora de Inicio</label>
              <input 
                type="time"
                required
                value={startTime}
                onChange={e => setStartTime(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-blue-500 font-bold text-[#0F172A]" 
              />
            </div>
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Hora de Fin</label>
              <input 
                type="time"
                required
                value={endTime}
                onChange={e => setEndTime(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-blue-500 font-bold text-[#0F172A]" 
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Ubicación</label>
            <input 
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="Dirección o punto de encuentro"
              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-blue-500 font-bold text-[#0F172A]" 
            />
          </div>

          <button 
            type="submit" 
            disabled={isSaving}
            className="w-full py-4 mt-4 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest flex justify-center items-center gap-2 hover:bg-blue-700 disabled:opacity-50 transition-all"
          >
            {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Calendar size={20} />}
            Agendar en Google Calendar
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const PropertyDetailSheet: React.FC<{ 
  property: Property; 
  contacts?: Contact[];
  onBack: () => void;
  onUpdate: (updated: Property) => void;
  onOpenHistory?: () => void;
  onRequestDecommission?: (prop: Property) => void;
  onViewContact?: (id: string) => void;
  allContents: CalendarContent[];
  onContentClick?: (content: CalendarContent) => void;
  isModalMode?: boolean;
  onCloseModal?: () => void;
  currentUser?: User;
  onCreateContent?: (propertyId: string, title: string, format: ContentFormat) => void;
}> = ({ property, contacts = [], onBack, onUpdate, onOpenHistory, onRequestDecommission, onViewContact, allContents, onContentClick, isModalMode, onCloseModal, currentUser, onCreateContent }) => {
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [selectedReportMonth, setSelectedReportMonth] = useState<string>('');
  const [newLog, setNewLog] = useState('');
  const [isMetricModalOpen, setIsMetricModalOpen] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<Platform>('General');
  const [documentingChecklist, setDocumentingChecklist] = useState<string | null>(null);
  const [docReadyState, setDocReadyState] = useState(false);
  const [docLinkState, setDocLinkState] = useState('');
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddContentModalOpen, setIsAddContentModalOpen] = useState(false);
  const [newContentData, setNewContentData] = useState({ title: '', format: 'Reel' as ContentFormat });
  const [editingMetric, setEditingMetric] = useState<PropertyMetric | null>(null);
  const [newDocName, setNewDocName] = useState('');

  // Modal de Renovación de Exclusividad con cliente
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false);
  const [renewNewEndDate, setRenewNewEndDate] = useState('');
  const [renewNotes, setRenewNotes] = useState('');

  const handleAddContent = () => {
    if (!newContentData.title || !onCreateContent) return;
    onCreateContent(property.id, newContentData.title, newContentData.format);
    setNewContentData({ title: '', format: 'Reel' as ContentFormat });
    setIsAddContentModalOpen(false);
  };
  const [newDocUrl, setNewDocUrl] = useState('');
  const [editLocalModel, setEditLocalModel] = useState<Property | null>(null);
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [isPriceAdjustOpen, setIsPriceAdjustOpen] = useState(false);
  const [adjustPriceValue, setAdjustPriceValue] = useState('');
  const [selectedContactIdForLog, setSelectedContactIdForLog] = useState<string>('');
  const [pendingAction, setPendingAction] = useState<{ text: string, type: 'comment' | 'action' } | null>(null);
  const [isClientSelectionModalOpen, setIsClientSelectionModalOpen] = useState(false);

  // Initialize edit model when modal opens
  React.useEffect(() => {
    if (isEditModalOpen) {
      setEditLocalModel(property);
    }
  }, [isEditModalOpen, property]);

  // Handle native back gestures for internal state of PropertyDetailSheet
  React.useEffect(() => {
    const anyModalOpen = isMetricModalOpen || isDocModalOpen || isEditModalOpen || !!documentingChecklist;

    const handlePopState = (e: PopStateEvent) => {
      if (anyModalOpen) {
        setIsMetricModalOpen(false);
        setIsDocModalOpen(false);
        setIsEditModalOpen(false);
        setDocumentingChecklist(null);
      }
    };

    if (anyModalOpen) {
      window.history.pushState({ propDetailModals: true }, "");
      window.addEventListener('popstate', handlePopState);
    }

    return () => window.removeEventListener('popstate', handlePopState);
  }, [isMetricModalOpen, isDocModalOpen, !!documentingChecklist]);

  const handleSubmitDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (newDocName && newDocUrl) {
      const doc: DocumentRef = {
        id: Math.random().toString(36).substr(2, 9),
        name: newDocName,
        url: newDocUrl,
        type: newDocUrl.includes('drive.google') ? 'Drive' : 'Link',
        uploadedAt: new Date().toLocaleDateString()
      };
      onUpdate({
        ...property,
        documents: [doc, ...(property.documents || [])]
      });
      setIsDocModalOpen(false);
      setNewDocName('');
      setNewDocUrl('');
    }
  };

  // Exclusivity calc (fechas locales exactas, sin sumar días extra por UTC o DST)
  const loadingDate = parsePropertyDate(property.loadingDate);
  const closingDate = getExclusivityClosingDate(property);
  const todayMidnight = parsePropertyDate();
  const diffDays = getExactCalendarDaysDiff(todayMidnight, closingDate);
  
  let statusColor = 'border-white';
  let cardColor = 'border-[#F1F5F9] bg-[#F8FAFC]';
  let textColor = 'text-[#0F172A]';

  if (diffDays < 7) {
    statusColor = 'border-red-500 ring-8 ring-red-50';
    cardColor = 'border-red-200 bg-red-50';
    textColor = 'text-red-600';
  } else if (diffDays <= 15) {
    statusColor = 'border-amber-500 ring-8 ring-amber-50';
    cardColor = 'border-amber-200 bg-amber-50';
    textColor = 'text-amber-600';
  } else {
    statusColor = 'border-emerald-500 ring-8 ring-emerald-50';
    cardColor = 'border-emerald-200 bg-emerald-50';
    textColor = 'text-emerald-600';
  }

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLog.trim()) return;
    setPendingAction({ text: newLog, type: 'comment' });
    setIsClientSelectionModalOpen(true);
  };

  const handleAddActionLog = (actionText: string) => {
    setPendingAction({ text: actionText, type: 'action' });
    setIsClientSelectionModalOpen(true);
  };

  const confirmActionWithClient = (contactId: string) => {
    if (!pendingAction) return;
    const contact = contacts.find(c => c.id === contactId);
    
    const log: PropertyLog = {
      id: Math.random().toString(36).substr(2, 9),
      text: pendingAction.text,
      timestamp: new Date().toISOString(),
      user: 'Admin',
      type: pendingAction.type,
      contactId: contact?.id,
      contactName: contact?.name
    };

    onUpdate({
      ...property,
      logs: [log, ...property.logs]
    });

    if (pendingAction.type === 'comment') setNewLog('');
    setPendingAction(null);
    setIsClientSelectionModalOpen(false);
  };

  const toggleChecklist = (item: keyof typeof property.checklist) => {
    onUpdate({
      ...property,
      checklist: {
        ...property.checklist,
        [item]: !property.checklist[item]
      }
    });
  };

  const toggleMarketingChecklist = (item: keyof MarketingChecklist) => {
    const currentMkt = property.marketingChecklist || {
      colocarCartel: false,
      produccionFotos: false,
      publicarPortales: false,
      marketplace: false,
      pautaPublicitaria: false,
      reportesQuincenales: false,
      reporteMensual1: false,
      reporteMensual2: false,
      reporteMensual3: false
    };

    if (item === 'reporteMensual1' && !currentMkt.reporteMensual1) {
      const date = prompt('Ingresar fecha de presentación del Reporte Mensual 1:');
      if (date) {
        onUpdate({
          ...property,
          marketingChecklist: {
            ...currentMkt,
            [item]: true,
            featReporte1Date: date
          }
        });
      }
      return;
    }

    if (item === 'reporteMensual2' && !currentMkt.reporteMensual2) {
      const date = prompt('Ingresar fecha de presentación del Reporte Mensual 2:');
      if (date) {
        onUpdate({
          ...property,
          marketingChecklist: {
            ...currentMkt,
            [item]: true,
            featReporte2Date: date
          }
        });
      }
      return;
    }

    if (item === 'reporteMensual3' && !currentMkt.reporteMensual3) {
      const date = prompt('Ingresar fecha de presentación del Reporte Mensual 3:');
      if (date) {
        onUpdate({
          ...property,
          marketingChecklist: {
            ...currentMkt,
            [item]: true,
            featReporte3Date: date
          }
        });
      }
      return;
    }

    if (item === 'reportesQuincenales' && !currentMkt.reportesQuincenales) {
      const date = prompt('Ingresar fecha de presentación del primer reporte quincenal:');
      if (date) {
        onUpdate({
          ...property,
          marketingChecklist: {
            ...currentMkt,
            [item]: true,
            featReportesDate: date
          }
        });
      }
      return;
    }

    onUpdate({
      ...property,
      marketingChecklist: {
        ...currentMkt,
        [item]: !currentMkt[item]
      }
    });
  };

  const drawSingleLineText = (doc: jsPDF, text: string, x: number, y: number, maxWidth: number, startSize: number, minSize: number = 7) => {
    let fontSize = startSize;
    doc.setFontSize(fontSize);
    while (doc.getTextWidth(text) > maxWidth && fontSize > minSize) {
      fontSize -= 0.5;
      doc.setFontSize(fontSize);
    }
    doc.text(text, x, y);
  };

  const applyReportFooter = (doc: jsPDF) => {
    const totalPages = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      doc.text("Este reporte refleja el impacto digital debido a la gestion de la agencia Estudio Coach. (@estudiocoach)", 15, 285);
    }
  };

  const handleExportMonthlyPDF = async (monthName: string) => {
    try {
      const { jsPDF, autoTable } = await loadPdfLibs();
      const doc = new jsPDF();

      // Header con logo a la izquierda
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 38, 'F');
      await addLogoToPDF(doc, 15, 9, 20, 20);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.setTextColor(255, 255, 255);
      doc.text("ESTUDIO COACH", 40, 20);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      const monthLabel = monthName.charAt(0).toUpperCase() + monthName.slice(1);
      drawSingleLineText(doc, `Reporte ${monthLabel} de Redes Sociales de - ${property.name.toUpperCase()}`, 40, 28, 155, 10, 6.5);

      // Debajo del encabezado: NOMBRE PROPIEDAD a la izquierda, FECHA DE IMPRESION a la derecha, estado debajo
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      drawSingleLineText(doc, property.name.toUpperCase(), 15, 52, 125, 14, 9);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`FECHA DE IMPRESIÓN: ${new Date().toLocaleDateString()}`, 195, 52, { align: 'right' });

      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(`Estado Actual: ${getEffectivePropertyStatus(property)}`, 15, 59);

      // Título de tabla en un solo renglón
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text("DESGLOSE POR RED SOCIAL", 15, 72);

      const filteredMetrics = property.metrics.filter(m => m.month.toLowerCase() === monthName.toLowerCase());
      const metricsData = filteredMetrics.map(m => [
        m.platform || 'General',
        (m.views ?? 0).toLocaleString(),
        (m.interactions ?? 0).toLocaleString(),
        (m.clicks ?? 0).toLocaleString(),
        (m.shares ?? 0).toLocaleString(),
        (m.saves ?? 0).toLocaleString(),
        (m.leads ?? 0).toString()
      ]);

      autoTable(doc, {
        startY: 77,
        head: [['Red Social', 'Vistas', 'Interacciones', 'Clics', 'Compartidos', 'Guardados', 'Leads']],
        body: metricsData.length > 0 ? metricsData : [['General', '0', '0', '0', '0', '0', '0']],
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8, fontStyle: 'bold', cellPadding: { top: 4, right: 2, bottom: 4, left: 2 }, halign: 'center' },
        bodyStyles: { fontSize: 8.5, cellPadding: { top: 4, right: 2, bottom: 4, left: 2 }, halign: 'center' },
        columnStyles: {
          0: { cellWidth: 38, halign: 'left', fontStyle: 'bold' },
          1: { cellWidth: 22 },
          2: { cellWidth: 28 },
          3: { cellWidth: 18 },
          4: { cellWidth: 28 },
          5: { cellWidth: 26 },
          6: { cellWidth: 20 }
        },
        margin: { left: 15, right: 15 }
      });

      const platformSpecific = filteredMetrics.filter(m => m.platform && m.platform !== 'General');
      const summarySource = platformSpecific.length > 0 ? platformSpecific : filteredMetrics;
      const calcMonthSum = (field: 'interactions' | 'leads' | 'clicks' | 'views' | 'shares' | 'saves') =>
        summarySource.reduce((acc, m) => acc + ((m[field] ?? 0) as number), 0);

      const totalViews = calcMonthSum('views');
      const totalInteractions = calcMonthSum('interactions');
      const totalClicks = calcMonthSum('clicks');
      const totalShares = calcMonthSum('shares');
      const totalLeads = calcMonthSum('leads');

      let summaryY = ((doc as any).lastAutoTable?.finalY || 100) + 12;
      if (summaryY + 50 > 272) {
        doc.addPage();
        summaryY = 20;
      }

      doc.setFillColor(248, 250, 252);
      doc.roundedRect(15, summaryY, 180, 45, 5, 5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text("RESUMEN DE PERFORMANCE GLOBAL", 25, summaryY + 11);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(`Total Visualizaciones: ${totalViews.toLocaleString()}`, 25, summaryY + 21);
      doc.text(`Total Interacciones: ${totalInteractions.toLocaleString()}`, 25, summaryY + 29);
      doc.text(`Total Clics en Enlace: ${totalClicks.toLocaleString()}`, 25, summaryY + 37);

      doc.text(`Total Veces Compartidas: ${totalShares.toLocaleString()}`, 110, summaryY + 29);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(37, 99, 235);
      doc.text(`TOTAL LEADS GENERADOS: ${totalLeads}`, 110, summaryY + 21);

      applyReportFooter(doc);

      doc.save(`Reporte_Mensual_${monthName.replace(/\s+/g, '_')}_${property.name.replace(/\s+/g, '_')}.pdf`);
      toast.success(`Reporte mensual de ${monthName} generado con éxito`);
    } catch (error) {
      console.error('Error generating monthly PDF:', error);
      toast.error('Error al generar el reporte mensual');
    }
  };

  const handleExportGeneralPDF = async () => {
    try {
      const { jsPDF, autoTable } = await loadPdfLibs();
      const doc = new jsPDF();

      // Header con logo a la izquierda
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 38, 'F');
      await addLogoToPDF(doc, 15, 9, 20, 20);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.setTextColor(255, 255, 255);
      doc.text("ESTUDIO COACH", 40, 20);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      drawSingleLineText(doc, `Reporte de Redes Sociales de - ${property.name.toUpperCase()}`, 40, 28, 155, 10, 6.5);

      // Debajo del encabezado: NOMBRE PROPIEDAD a la izquierda, FECHA DE IMPRESION a la derecha, estado debajo
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      drawSingleLineText(doc, property.name.toUpperCase(), 15, 52, 125, 14, 9);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`FECHA DE IMPRESIÓN: ${new Date().toLocaleDateString()}`, 195, 52, { align: 'right' });

      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(`Estado Actual: ${getEffectivePropertyStatus(property)}`, 15, 59);

      // Título de tabla en un solo renglón
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text("DESGLOSE POR RED SOCIAL", 15, 72);

      const metricsData = property.metrics.map(m => [
        m.month,
        m.platform || 'General',
        (m.views ?? 0).toLocaleString(),
        (m.interactions ?? 0).toLocaleString(),
        (m.clicks ?? 0).toLocaleString(),
        (m.shares ?? 0).toLocaleString(),
        (m.saves ?? 0).toLocaleString(),
        (m.leads ?? 0).toString()
      ]);

      autoTable(doc, {
        startY: 77,
        head: [['Mes', 'Red Social', 'Vistas', 'Interacciones', 'Clics', 'Compartidos', 'Guardados', 'Leads']],
        body: metricsData.length > 0 ? metricsData : [['---', 'General', '0', '0', '0', '0', '0', '0']],
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.5, fontStyle: 'bold', cellPadding: { top: 4, right: 2, bottom: 4, left: 2 }, halign: 'center' },
        bodyStyles: { fontSize: 8, cellPadding: { top: 4, right: 2, bottom: 4, left: 2 }, halign: 'center' },
        columnStyles: {
          0: { cellWidth: 28, halign: 'left' },
          1: { cellWidth: 26, halign: 'left', fontStyle: 'bold' },
          2: { cellWidth: 18 },
          3: { cellWidth: 26 },
          4: { cellWidth: 15 },
          5: { cellWidth: 26 },
          6: { cellWidth: 24 },
          7: { cellWidth: 17 }
        },
        margin: { left: 15, right: 15 }
      });

      const platformSpecific = property.metrics.filter(m => m.platform && m.platform !== 'General');
      const summarySource = platformSpecific.length > 0 ? platformSpecific : property.metrics.filter(m => m.platform === 'General' || !m.platform);
      const calcSum = (field: 'interactions' | 'leads' | 'clicks' | 'views' | 'shares' | 'saves') =>
        summarySource.reduce((acc, m) => acc + ((m[field] ?? 0) as number), 0);

      const totalViews = calcSum('views');
      const totalInteractions = calcSum('interactions');
      const totalClicks = calcSum('clicks');
      const totalShares = calcSum('shares');
      const totalLeads = calcSum('leads');

      let summaryY = ((doc as any).lastAutoTable?.finalY || 100) + 12;
      if (summaryY + 50 > 272) {
        doc.addPage();
        summaryY = 20;
      }

      doc.setFillColor(248, 250, 252);
      doc.roundedRect(15, summaryY, 180, 45, 5, 5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text("RESUMEN DE PERFORMANCE GLOBAL", 25, summaryY + 11);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(`Total Visualizaciones: ${totalViews.toLocaleString()}`, 25, summaryY + 21);
      doc.text(`Total Interacciones: ${totalInteractions.toLocaleString()}`, 25, summaryY + 29);
      doc.text(`Total Clics en Enlace: ${totalClicks.toLocaleString()}`, 25, summaryY + 37);

      doc.text(`Total Veces Compartidas: ${totalShares.toLocaleString()}`, 110, summaryY + 29);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(37, 99, 235);
      doc.text(`TOTAL LEADS GENERADOS: ${totalLeads}`, 110, summaryY + 21);

      applyReportFooter(doc);

      doc.save(`Reporte_General_${property.name.replace(/\s+/g, '_')}.pdf`);
      toast.success('Reporte general acumulado generado con éxito');
    } catch (error) {
      console.error('Error generating general PDF:', error);
      toast.error('Error al generar el reporte general');
    }
  };

  const handleExportPDF = async () => {
    try {
      const { jsPDF, autoTable } = await loadPdfLibs();
      const doc = new jsPDF();
      
      // Header decorativo con logo a la izquierda
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, 210, 38, 'F');
      
      await addLogoToPDF(doc, 15, 9, 20, 20);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.setTextColor(255, 255, 255);
      doc.text("ESTUDIO COACH", 40, 20);
      
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184); // slate-400
      drawSingleLineText(doc, `Reporte de Redes Sociales de - ${property.name.toUpperCase()}`, 40, 28, 155, 10, 6.5);
      
      // Info Propiedad debajo del encabezado
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      drawSingleLineText(doc, property.name.toUpperCase(), 15, 52, 125, 14, 9);
      
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`FECHA DE IMPRESIÓN: ${new Date().toLocaleDateString()}`, 195, 52, { align: 'right' });

      doc.setFontSize(10);
      doc.text(`Estado Actual: ${getEffectivePropertyStatus(property)}`, 15, 59);
      doc.text(`Categoría: ${property.category}`, 15, 65);

      // Separamos "General" vs Plataformas para el reporte
      const platformMetrics = property.metrics.filter(m => m.platform !== 'General' && m.platform);
      const generalMetrics = property.metrics.filter(m => m.platform === 'General' || !m.platform);
      
      // Tabla de Métricas por Red Social
      const metricsData = platformMetrics.map(m => [
        m.month,
        m.platform || 'General',
        (m.views ?? 0).toLocaleString(),
        (m.interactions ?? 0).toLocaleString(),
        (m.clicks ?? 0).toLocaleString(),
        (m.shares ?? 0).toLocaleString(),
        (m.saves ?? 0).toLocaleString(),
        (m.leads ?? 0).toString()
      ]);

      if (metricsData.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text("DESGLOSE POR RED SOCIAL", 15, 76);

        autoTable(doc, {
          startY: 81,
          head: [['Mes', 'Red Social', 'Vistas', 'Interacciones', 'Clics', 'Compartidos', 'Guardados', 'Leads']],
          body: metricsData,
          theme: 'striped',
          headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.5, fontStyle: 'bold', cellPadding: { top: 4, right: 2, bottom: 4, left: 2 }, halign: 'center' },
          bodyStyles: { fontSize: 8, cellPadding: { top: 4, right: 2, bottom: 4, left: 2 }, halign: 'center' },
          columnStyles: {
            0: { cellWidth: 28, halign: 'left' },
            1: { cellWidth: 26, halign: 'left', fontStyle: 'bold' },
            2: { cellWidth: 18 },
            3: { cellWidth: 26 },
            4: { cellWidth: 15 },
            5: { cellWidth: 26 },
            6: { cellWidth: 24 },
            7: { cellWidth: 17 }
          },
          margin: { left: 15, right: 15 }
        });
      }

      // Tabla de Reportes Generales (si existen)
      const lastY = (doc as any).lastAutoTable?.finalY || 82;
      const generalData = generalMetrics.map(m => [
        m.month,
        'REPORTADO GEN.',
        (m.views ?? 0).toLocaleString(),
        (m.interactions ?? 0).toLocaleString(),
        (m.clicks ?? 0).toLocaleString(),
        (m.shares ?? 0).toLocaleString(),
        (m.saves ?? 0).toLocaleString(),
        (m.leads ?? 0).toString()
      ]);

      if (generalData.length > 0) {
        const startY = lastY + 10;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text("DESGLOSE POR RED SOCIAL", 15, startY);

        autoTable(doc, {
          startY: startY + 5,
          head: [['Mes', 'Red Social', 'Vistas', 'Interacciones', 'Clics', 'Compartidos', 'Guardados', 'Leads']],
          body: generalData,
          theme: 'striped',
          headStyles: { fillColor: [71, 85, 105], textColor: 255, fontSize: 7.5, fontStyle: 'bold', cellPadding: { top: 4, right: 2, bottom: 4, left: 2 }, halign: 'center' },
          bodyStyles: { fontSize: 8, cellPadding: { top: 4, right: 2, bottom: 4, left: 2 }, halign: 'center' },
          columnStyles: {
            0: { cellWidth: 28, halign: 'left' },
            1: { cellWidth: 26, halign: 'left', fontStyle: 'bold' },
            2: { cellWidth: 18 },
            3: { cellWidth: 26 },
            4: { cellWidth: 15 },
            5: { cellWidth: 26 },
            6: { cellWidth: 24 },
            7: { cellWidth: 17 }
          },
          margin: { left: 15, right: 15 }
        });
      }

      // Resumen Total (Sumatoria Real)
      const finalY = ((doc as any).lastAutoTable?.finalY || 82) + 12;
      
      const calculateSummary = (field: 'interactions' | 'leads' | 'clicks' | 'views' | 'shares' | 'saves') => {
        const platformSpecific = property.metrics.filter(m => m.platform && m.platform !== 'General');
        const source = platformSpecific.length > 0 ? platformSpecific : property.metrics.filter(m => m.platform === 'General' || !m.platform);
        return source.reduce((acc, m) => acc + ((m[field] ?? 0) as number), 0);
      };

      const totalViews = calculateSummary('views');
      const totalInteractions = calculateSummary('interactions');
      const totalClicks = calculateSummary('clicks');
      const totalShares = calculateSummary('shares');
      const totalSaves = calculateSummary('saves');
      const totalLeads = calculateSummary('leads');

      if (platformMetrics.length > 0) {
        autoTable(doc, {
          startY: finalY,
          head: [['', 'TOTAL ACUMULADO', totalViews.toLocaleString(), totalInteractions.toLocaleString(), totalClicks.toLocaleString(), totalShares.toLocaleString(), totalSaves.toLocaleString(), totalLeads.toString()]],
          body: [],
          theme: 'plain',
          headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 7.5, fontStyle: 'bold', halign: 'center' },
          columnStyles: {
            0: { cellWidth: 28, halign: 'left' },
            1: { cellWidth: 26, halign: 'left' },
            2: { cellWidth: 18 },
            3: { cellWidth: 26 },
            4: { cellWidth: 15 },
            5: { cellWidth: 26 },
            6: { cellWidth: 24 },
            7: { cellWidth: 17 }
          },
          margin: { left: 15, right: 15 }
        });
      }

      let summaryY = ((doc as any).lastAutoTable?.finalY || finalY) + 12;
      if (summaryY + 50 > 272) {
        doc.addPage();
        summaryY = 20;
      }

      doc.setFillColor(248, 250, 252);
      doc.roundedRect(15, summaryY, 180, 45, 5, 5, 'F');
      
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text("RESUMEN DE PERFORMANCE GLOBAL", 25, summaryY + 11);
      
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(`Total Visualizaciones: ${totalViews.toLocaleString()}`, 25, summaryY + 21);
      doc.text(`Total Interacciones: ${totalInteractions.toLocaleString()}`, 25, summaryY + 29);
      doc.text(`Total Clics en Enlace: ${totalClicks.toLocaleString()}`, 25, summaryY + 37);
      
      doc.text(`Total Veces Compartidas: ${totalShares.toLocaleString()}`, 110, summaryY + 29);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(37, 99, 235); // blue-600
      doc.text(`TOTAL LEADS GENERADOS: ${totalLeads}`, 110, summaryY + 21);

      // --- ADDING NEW SECTIONS ---
      let newY = summaryY + 58;
      
      const checkPageBreak = (neededSpace: number) => {
        if (newY + neededSpace > 270) {
          doc.addPage();
          newY = 20;
        }
      };

      // 2. Acciones de MKT
      checkPageBreak(50);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text("Plan Estratégico y Acciones de Marketing", 15, newY);
      newY += 8;
      
      autoTable(doc, {
        startY: newY,
        head: [['Acciones de MKT (Checklist)', 'Estado']],
        body: [
          ['Colocar Cartel', property.marketingChecklist?.colocarCartel ? 'TILDADO' : 'PENDIENTE'],
          ['Producción de Fotos', property.marketingChecklist?.produccionFotos ? 'TILDADO' : 'PENDIENTE'],
          ['Publicar en Portales', property.marketingChecklist?.publicarPortales ? 'TILDADO' : 'PENDIENTE'],
          ['Marketplace', property.marketingChecklist?.marketplace ? 'TILDADO' : 'PENDIENTE'],
          ['Pauta Publicitaria', property.marketingChecklist?.pautaPublicitaria ? 'TILDADO' : 'PENDIENTE'],
          ['Reporte Mensual 1', property.marketingChecklist?.reporteMensual1 ? `TILDADO (${property.marketingChecklist?.featReporte1Date || ''})` : 'PENDIENTE'],
          ['Reporte Mensual 2', property.marketingChecklist?.reporteMensual2 ? `TILDADO (${property.marketingChecklist?.featReporte2Date || ''})` : 'PENDIENTE'],
          ['Reporte Mensual 3', property.marketingChecklist?.reporteMensual3 ? `TILDADO (${property.marketingChecklist?.featReporte3Date || ''})` : 'PENDIENTE']
        ],
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9, fontStyle: 'bold', cellPadding: 4 },
        bodyStyles: { fontSize: 8.5, cellPadding: 4 },
        margin: { left: 15, right: 15 }
      });
      
      newY = (doc as any).lastAutoTable.finalY + 10;
      
      // 3. Receta de contenidos
      checkPageBreak(60);
      autoTable(doc, {
        startY: newY,
        head: [['Receta de Contenidos (Checklist)', 'Estado']],
        body: [
          ['Historia', property.checklist.historia ? 'TILDADO' : 'PENDIENTE'],
          ['Carrusel', property.checklist.carrusel ? 'TILDADO' : 'PENDIENTE'],
          ['Catálogo WPP', property.checklist.catalogoWpp ? 'TILDADO' : 'PENDIENTE'],
          ['Video Horizontal', property.checklist.videoHorizontal ? 'TILDADO' : 'PENDIENTE'],
          ['Expediente Drive', property.checklist.expedienteDrive ? 'TILDADO' : 'PENDIENTE']
        ],
        theme: 'striped',
        headStyles: { fillColor: [71, 85, 105], textColor: 255, fontSize: 9, fontStyle: 'bold', cellPadding: 4 },
        bodyStyles: { fontSize: 8.5, cellPadding: 4 },
        margin: { left: 15, right: 15 }
      });
      
      newY = (doc as any).lastAutoTable.finalY + 15;
      
      // 4. Piezas de Contenido (Campañas)
      const propContents = allContents.filter(c => c.propertyId === property.id);
      if (propContents.length > 0) {
        checkPageBreak(40);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text("Piezas de Contenido Vinculadas", 15, newY);
        newY += 8;
        
        autoTable(doc, {
          startY: newY,
          head: [['Formato', 'Título', 'Estado', 'Fecha']],
          body: propContents.map(c => [
            c.format,
            c.title || '---',
            c.status,
            c.publishDate || (c.createdAt ? new Date(c.createdAt).toLocaleDateString() : '---')
          ]),
          theme: 'striped',
          headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9, fontStyle: 'bold', cellPadding: 4 },
          bodyStyles: { fontSize: 8.5, cellPadding: 4 },
          margin: { left: 15, right: 15 }
        });
        newY = (doc as any).lastAutoTable.finalY + 15;
      }
      
      // 5. Clientes e Interesados Asociados
      const associatedContacts = contacts.filter(c => c.property === property.name);
      if (associatedContacts.length > 0) {
        checkPageBreak(50);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text("Clientes e Interesados Asociados (CRM)", 15, newY);
        newY += 8;

        autoTable(doc, {
          startY: newY,
          head: [['Nombre del Cliente', 'Tipo', 'Etapa / Status', 'Última Observación']],
          body: associatedContacts.map(c => {
            const latestNote = c.notes?.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
            return [
              c.name,
              c.clientType || 'Lead',
              c.stage || 'PROSPECTO',
              latestNote ? latestNote.text : 'Sin observaciones'
            ];
          }),
          theme: 'striped',
          headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 9, fontStyle: 'bold', cellPadding: 4 },
          bodyStyles: { fontSize: 8.5, cellPadding: 4 },
          margin: { left: 15, right: 15 }
        });
        newY = (doc as any).lastAutoTable.finalY + 15;
      }
      
      // 6. Historial Operativo (Logs/Bitácora)
      if (property.logs && property.logs.length > 0) {
        checkPageBreak(40);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text("Historial Operativo (Bitácora)", 15, newY);
        newY += 8;
        
        autoTable(doc, {
          startY: newY,
          head: [['Fecha y Hora', 'Tipo', 'Usuario', 'Cliente Asociado', 'Gestión / Observación']],
          body: property.logs.map(log => [
            `${new Date(log.timestamp).toLocaleDateString()} ${new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            log.type === 'action' ? 'ACCIÓN' : 'NOTA',
            log.user,
            log.contactName || '---',
            log.text
          ]),
          theme: 'striped',
          headStyles: { fillColor: [71, 85, 105], textColor: 255, fontSize: 8.5, fontStyle: 'bold', cellPadding: 4 },
          bodyStyles: { fontSize: 8, cellPadding: 4 },
          columnStyles: {
            0: { cellWidth: 35 },
            1: { cellWidth: 20 },
            2: { cellWidth: 20 },
            3: { cellWidth: 30 },
            4: { cellWidth: 'auto' }
          },
          margin: { left: 15, right: 15 }
        });
      }

      // Footer
      applyReportFooter(doc);

      doc.save(`Performance_${property.name.replace(/\s+/g, '_')}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Error al generar el PDF de métricas');
    }
  };

  const handleDeleteMetric = (metricId: string) => {
    if (!confirm('¿Estás seguro de que deseas eliminar este reporte de métricas?')) return;
    
    onUpdate({
      ...property,
      metrics: property.metrics.filter(m => m.id !== metricId)
    });
  };

  return (
    <div className={`space-y-8 ${isModalMode ? 'h-full flex flex-col space-y-0 overflow-hidden' : ''}`}>
      {!isModalMode && (
        <button 
          onClick={onBack}
          className="flex items-center gap-2 text-xs font-black text-[#64748B] hover:text-[#0F172A] transition-all uppercase tracking-widest px-6 md:px-0"
        >
          <ChevronLeft size={16} />
          Volver a Propiedades
        </button>
      )}

      <div className={`md:rounded-[48px] border-x-0 md:border-4 overflow-hidden shadow-2xl transition-all ${statusColor} bg-white flex flex-col ${isModalMode ? 'h-full flex-1' : 'h-full md:h-auto'}`}>
        {/* Header Ficha - Limpio, sin foto ni tarjetas anidadas */}
        <div className="bg-[#0F172A] text-white p-4 sm:p-6 md:px-10 md:py-8 flex-shrink-0 border-b border-slate-800">
          {/* Top bar */}
          <div className="flex flex-wrap justify-between items-center gap-3 sm:gap-4 mb-6 pb-4 border-b border-white/10">
            <div className="flex items-center gap-2 sm:gap-3">
              {!isModalMode && (
                <button 
                  onClick={onBack}
                  className="flex items-center gap-2 text-xs font-black text-white/80 hover:text-white transition-all bg-white/10 hover:bg-white/20 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-white/10 cursor-pointer"
                >
                  <ChevronLeft size={16} /> Propiedades
                </button>
              )}
              {isModalMode && onCloseModal && (
                <button 
                  onClick={onCloseModal} 
                  className="p-2.5 text-white/60 hover:text-white transition-all bg-white/10 hover:bg-white/20 rounded-xl border border-white/10 cursor-pointer"
                >
                  <XIcon size={18} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
              {onOpenHistory && (
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="flex items-center justify-center gap-2 text-xs font-black text-white bg-white/10 hover:bg-white/20 px-3 sm:px-4 py-2.5 rounded-xl border border-white/10 transition-all cursor-pointer flex-1 sm:flex-initial"
                >
                  <History size={14} className="text-blue-400 shrink-0" />
                  <span>Historial</span>
                </button>
              )}
              <button
                onClick={handleExportPDF}
                className="flex items-center justify-center gap-2 text-xs font-black text-slate-900 bg-white hover:bg-slate-100 px-4 sm:px-5 py-2.5 rounded-xl transition-all shadow-sm cursor-pointer flex-1 sm:flex-initial"
              >
                <Download size={14} className="text-blue-600 shrink-0" />
                <span>Descargar Reporte</span>
              </button>
            </div>
          </div>

          {/* Info Principal + Exclusividad inline */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex-1 min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <select 
                  value={getEffectivePropertyStatus(property)}
                  onChange={(e) => {
                    const nextStatus = e.target.value as PropertyStatus;
                    const todayStr = new Date().toISOString().split('T')[0];
                    let nextHistory = property.changeHistory || [];
                    if (nextStatus === 'Fuera de comercialización' && property.status !== 'Fuera de comercialización') {
                      nextHistory = [
                        {
                          id: Math.random().toString(36).substr(2, 9),
                          type: 'fuera_comercializacion' as const,
                          title: 'Fuera de comercialización',
                          description: 'Propiedad marcada como Fuera de comercialización.',
                          timestamp: new Date().toISOString(),
                          user: currentUser?.name || 'Admin',
                        },
                        ...nextHistory,
                      ];
                    } else if (nextStatus === 'Reservado' && property.status !== 'Reservado') {
                      nextHistory = [
                        {
                          id: Math.random().toString(36).substr(2, 9),
                          type: 'reservado' as const,
                          title: 'Propiedad Reservada · En Negociación',
                          description: 'La propiedad fue marcada como Reservada y pasó a En Negociación.',
                          timestamp: new Date().toISOString(),
                          user: currentUser?.name || 'Admin',
                        },
                        ...nextHistory,
                      ];
                    } else if (nextStatus === 'Vendido' && property.status !== 'Vendido') {
                      nextHistory = [
                        {
                          id: Math.random().toString(36).substr(2, 9),
                          type: 'vendido' as const,
                          title: 'Propiedad Vendida · Operación Cerrada',
                          description: 'La propiedad fue marcada como Vendida y pasó a Operaciones Cerradas.',
                          timestamp: new Date().toISOString(),
                          user: currentUser?.name || 'Admin',
                        },
                        ...nextHistory,
                      ];
                    }
                    onUpdate({
                      ...property,
                      status: nextStatus,
                      ...(nextStatus === 'Reservado' ? { reservedAt: property.reservedAt || todayStr } : {}),
                      ...(nextStatus === 'Vendido' ? { soldAt: property.soldAt || todayStr } : {}),
                      lastUpdated: todayStr,
                      changeHistory: nextHistory,
                    });
                  }}
                  className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-[0.15em] outline-none border-none cursor-pointer shadow-sm transition-all ${
                    getEffectivePropertyStatus(property) === 'Vendido' ? 'bg-emerald-500 text-white' : 
                    getEffectivePropertyStatus(property) === 'Fuera de comercialización' ? 'bg-red-500 text-white' :
                    getEffectivePropertyStatus(property) === 'Por Ingresar' ? 'bg-slate-700 text-slate-200' : 'bg-blue-600 text-white'
                  }`}
                >
                  <option value="Por Ingresar" className="bg-slate-900 text-white">Por Ingresar</option>
                  <option value="Prelisting" className="bg-slate-900 text-white">Prelisting</option>
                  <option value="Producido" className="bg-slate-900 text-white">Producido</option>
                  <option value="Reservado" className="bg-slate-900 text-white">Reservado</option>
                  <option value="Vendido" className="bg-slate-900 text-white">Vendido</option>
                  <option value="Fuera de comercialización" className="bg-slate-900 text-white">Fuera de comercialización</option>
                </select>
                <span className="px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-[0.15em] bg-white/10 text-white italic border border-white/15">
                  {property.category}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <h2 className="text-2xl md:text-4xl font-black text-white tracking-tight italic uppercase leading-tight break-words">{property.name}</h2>
                <button onClick={() => setIsEditModalOpen(true)} className="p-2 bg-white/10 hover:bg-white/20 rounded-xl text-white/70 hover:text-white transition-all cursor-pointer" title="Editar Propiedad">
                  <Edit2 size={15} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-slate-300 font-bold text-[11px] uppercase tracking-wider">
                <div className="flex items-center gap-1.5">
                  <Calendar size={13} className="text-blue-400" />
                  <span>Carga: {property.loadingDate}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Activity size={13} className="text-blue-400" />
                  <span>Actividad: {property.lastUpdated}</span>
                </div>
                {property.publicLink ? (
                  <div className="flex items-center gap-2">
                    <a 
                      href={property.publicLink} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-blue-300 hover:text-blue-200 underline underline-offset-4 transition-colors"
                    >
                      <ExternalLink size={13} />
                      Visualizar en Portales
                    </a>
                    <button 
                      onClick={() => {
                        const link = prompt('Actualizar link de portales:', property.publicLink);
                        if (link !== null) onUpdate({ ...property, publicLink: link });
                      }}
                      className="p-1 text-white/50 hover:text-white transition-colors cursor-pointer"
                      title="Editar link de portales"
                    >
                      <Edit2 size={12} />
                    </button>
                  </div>
                ) : (
                  <button 
                    onClick={() => {
                      const link = prompt('Ingresar link de portales inmobiliarios:');
                      if (link) onUpdate({ ...property, publicLink: link });
                    }}
                    className="flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <Plus size={14} /> Vincular Portales
                  </button>
                )}
              </div>
            </div>

            {/* Datos de Exclusividad simples e integrados (sin tarjeta/modal anidado) */}
            <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0 lg:border-l lg:border-white/10 lg:pl-8">
              <div className="flex items-center gap-2.5">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                  diffDays < 7 ? 'bg-red-500/20 text-red-300 border border-red-500/40' : 
                  diffDays <= 15 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 
                  'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}>
                  <AlertCircle size={11} />
                  {diffDays < 0 ? 'VENCIDO' : diffDays < 7 ? 'POR VENCER' : diffDays <= 15 ? 'ATENCIÓN' : 'EXCLUSIVIDAD ACTIVA'}
                </span>
                <span className={`text-2xl font-black italic tracking-tight ${
                  diffDays < 7 ? 'text-red-400' : diffDays <= 15 ? 'text-amber-400' : 'text-emerald-400'
                }`}>
                  {Math.abs(diffDays)} días {diffDays < 0 ? 'vencidos' : 'restantes'}
                </span>
              </div>

              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Inicio: <span className="text-slate-200">{loadingDate.toLocaleDateString()}</span> · Fin: <span className="text-slate-200">{closingDate.toLocaleDateString()}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button 
                  type="button"
                  onClick={() => {
                    const defaultEnd = new Date(closingDate);
                    defaultEnd.setDate(defaultEnd.getDate() + 90);
                    setRenewNewEndDate(formatLocalDate(defaultEnd));
                    setRenewNotes('');
                    setIsRenewModalOpen(true);
                  }}
                  className="bg-white text-blue-600 font-black px-4 py-2 rounded-xl text-[10px] uppercase tracking-widest hover:bg-blue-50 transition-all cursor-pointer inline-flex items-center gap-1.5"
                >
                  <RefreshCw size={12} />
                  Renovar Exclusividad
                </button>
                {onRequestDecommission && (
                  <button 
                    type="button"
                    onClick={() => onRequestDecommission(property)}
                    className="bg-red-600 text-white font-black px-4 py-2 rounded-xl text-[10px] uppercase tracking-widest hover:bg-red-700 transition-all cursor-pointer"
                  >
                    Dar de Baja
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Vista Unificada: 1. Rendimiento de Mercado, 2. Piezas de Contenido y Receta de Contenidos */}
        <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#F8FAFC] p-6 md:p-10 space-y-12">
          
          {/* SECCIÓN 1: RENDIMIENTO DE MERCADO (MÉTRICAS) */}
          <section className="space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div>
                <h4 className="flex items-center gap-2 font-black text-[#0F172A] uppercase italic tracking-tight text-lg">
                  <Activity size={20} className="text-blue-600" />
                  Rendimiento de Mercado (Métricas)
                </h4>
                <div className="flex flex-wrap gap-2 mt-4">
                  {['General', 'TikTok', 'Instagram', 'Marketplace', 'Anuncios', 'Facebook'].map((p) => (
                    <button
                      key={p}
                      onClick={() => setSelectedPlatform(p as Platform)}
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                        selectedPlatform === p 
                          ? 'bg-[#0F172A] text-white' 
                          : 'bg-white text-[#64748B] border border-[#E2E8F0] hover:bg-slate-50'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setIsReportModalOpen(true)}
                  className="p-3 bg-white border border-[#E2E8F0] text-[#64748B] rounded-2xl hover:bg-blue-50 hover:text-blue-600 transition-all shadow-sm flex items-center gap-2 text-xs font-black uppercase cursor-pointer"
                  title="Exportar Reporte PDF"
                >
                  <Download size={18} />
                  <span>Reportes</span>
                </button>
                <button 
                  onClick={() => {
                    setEditingMetric(null);
                    setIsMetricModalOpen(true);
                  }}
                  className="bg-black text-white px-6 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-transform cursor-pointer"
                >
                  Cargar Métricas del Mes
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {selectedPlatform === 'General' && property.metrics.length > 0 && (() => {
                const getAggregated = (field: 'interactions' | 'leads' | 'clicks' | 'views' | 'shares' | 'saves') => {
                  const platformSpecific = property.metrics.filter(m => m.platform && m.platform !== 'General');
                  const source = platformSpecific.length > 0 ? platformSpecific : property.metrics.filter(m => m.platform === 'General' || !m.platform);
                  return source.reduce((acc, m) => acc + ((m[field] ?? 0) as number), 0);
                };
                return (
                  <div className="bg-[#0F172A] p-6 rounded-[32px] text-white shadow-xl relative overflow-hidden ring-4 ring-blue-500/20">
                    <div className="absolute top-0 right-0 p-4">
                      <TrendingUp size={16} className="text-blue-400" />
                    </div>
                    <p className="text-[10px] font-black text-blue-400 uppercase tracking-[0.2em] mb-4">Total Acumulado (Global)</p>
                    <div className="space-y-3">
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-white/60">Visualizaciones</span>
                          <span className="text-white">{getAggregated('views').toLocaleString()}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-white/60">Interacciones</span>
                          <span className="text-white">{getAggregated('interactions').toLocaleString()}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-white/60">Shares</span>
                          <span className="text-white">{getAggregated('shares').toLocaleString()}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-white/60">Clics</span>
                          <span className="text-white">{getAggregated('clicks').toLocaleString()}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-white/60">Leads Total</span>
                          <span className="text-blue-400">{getAggregated('leads')}</span>
                       </div>
                    </div>
                    <div className="mt-4 pt-4 border-t border-white/10 flex justify-center">
                       <span className="text-[8px] font-black uppercase tracking-widest text-white/40">Suma de plataformas</span>
                    </div>
                  </div>
                );
              })()}
              {property.metrics.filter(m => selectedPlatform === 'General' || m.platform === selectedPlatform).length > 0 ? (
                property.metrics
                  .filter(m => selectedPlatform === 'General' || m.platform === selectedPlatform)
                  .map(m => (
                  <div key={m.id} className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative group overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 flex items-center gap-2">
                       <button 
                         onClick={() => {
                           setEditingMetric(m);
                           setIsMetricModalOpen(true);
                         }}
                         className="text-blue-400 hover:text-blue-600 p-1 bg-white rounded-lg shadow-sm opacity-0 group-hover:opacity-100 transition-all border border-slate-100 cursor-pointer"
                         title="Editar Reporte"
                       >
                         <Edit2 size={12} />
                       </button>
                       <button 
                         onClick={() => handleDeleteMetric(m.id)}
                         className="text-red-400 hover:text-red-600 p-1 bg-white rounded-lg shadow-sm opacity-0 group-hover:opacity-100 transition-all border border-slate-100 cursor-pointer"
                         title="Eliminar Reporte"
                       >
                         <Trash2 size={12} />
                       </button>
                       <span className="text-[8px] font-black uppercase bg-[#F1F5F9] px-2 py-0.5 rounded text-[#64748B]">
                         {m.platform || 'General'}
                       </span>
                    </div>
                    <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-4">{m.month}</p>
                    <div className="space-y-3">
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-[#64748B]">Visualizaciones</span>
                          <span className="text-[#0F172A]">{m.views?.toLocaleString() || 0}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-[#64748B]">{m.platform === 'Marketplace' ? 'Mensajes recibidos' : 'Interacciones'}</span>
                          <span className="text-[#0F172A]">{m.interactions.toLocaleString()}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-[#64748B]">Clics</span>
                          <span className="text-[#0F172A]">{m.clicks.toLocaleString()}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-[#64748B]">Compartidos</span>
                          <span className="text-[#0F172A]">{m.shares?.toLocaleString() || 0}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-[#64748B]">Guardados</span>
                          <span className="text-[#0F172A]">{m.saves.toLocaleString()}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold italic">
                          <span className="text-[#64748B]">Leads</span>
                          <span className="text-emerald-600">{m.leads}</span>
                       </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="col-span-full py-16 text-center flex flex-col items-center justify-center bg-white rounded-[32px] border-2 border-dashed border-[#E2E8F0] text-[#94A3B8]">
                  <TrendingUp size={40} className="mb-3 opacity-20" />
                  <p className="font-bold uppercase italic text-sm">Sin datos para {selectedPlatform}</p>
                </div>
              )}
            </div>
          </section>

          <hr className="border-slate-200" />

          {/* SECCIÓN 2: PIEZAS DE CONTENIDO Y RECETA DE CONTENIDOS */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-10">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-2 font-black text-[#0F172A] uppercase italic tracking-tight text-lg">
                  <FileText size={20} className="text-purple-600" />
                  Piezas de Contenido en Campaña
                </h4>
                <button 
                  onClick={() => setIsAddContentModalOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-purple-50 text-purple-600 rounded-xl hover:bg-purple-100 transition-all text-xs font-black uppercase tracking-widest cursor-pointer"
                >
                  <Plus size={14} />
                  Agregar Contenido
                </button>
              </div>
              
              <div className="grid grid-cols-1 gap-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                {allContents.filter(c => c.propertyId === property.id).length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center text-[#94A3B8] bg-white border-2 border-dashed border-slate-200 rounded-[32px]">
                    <p className="text-xs font-bold uppercase italic tracking-widest text-center px-4">No hay piezas vinculadas aún</p>
                  </div>
                ) : (
                  allContents.filter(c => c.propertyId === property.id).map((content, idx) => (
                    <div 
                      key={`${content.id}-${idx}`} 
                      onClick={() => onContentClick && onContentClick(content)}
                      className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm hover:shadow-md hover:border-purple-200 transition-all cursor-pointer group"
                    >
                       <div className="flex items-center justify-between mb-4">
                         <span className="text-[10px] font-black uppercase tracking-widest bg-purple-50 text-purple-600 px-2 py-1 rounded-lg">
                           {content.format}
                         </span>
                         <span className="text-[10px] font-black uppercase tracking-widest text-[#64748B] group-hover:text-purple-600">
                           Ver Detalle <ChevronRight size={12} className="inline opacity-0 group-hover:opacity-100 transition-all -ml-2 group-hover:ml-0" />
                         </span>
                       </div>
                       <h5 className="font-bold text-[#0F172A] mb-4 line-clamp-2 leading-tight">{content.title}</h5>
                       <div className="pt-4 border-t border-[#F1F5F9] flex items-center justify-between">
                          <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-full ${
                             content.status === 'Aprobado' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                          }`}>
                             {content.status}
                          </span>
                          {content.metrics && (
                             <div className="flex items-center gap-2 text-blue-600">
                                <TrendingUp size={12} />
                                <span className="text-[10px] font-bold">{content.metrics.views}</span>
                             </div>
                          )}
                       </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-2 font-black text-[#0F172A] uppercase italic tracking-tight text-lg">
                  <ClipboardCheck size={20} className="text-blue-600" />
                  Receta de Contenidos
                </h4>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {(Object.keys(CHECKLIST_LABELS) as (keyof PropertyChecklist)[]).map((typedKey) => {
                  const value = property.checklist[typedKey] || false;
                  const isAllowed = RECIPE_BY_CATEGORY[property.category].includes(typedKey);
                  const label = CHECKLIST_LABELS[typedKey];

                  if (!isAllowed) {
                    return (
                      <div 
                        key={typedKey}
                        className="p-4 rounded-2xl border-2 border-slate-100 bg-slate-50 text-slate-400 flex items-center justify-between opacity-50 cursor-not-allowed"
                        title="Acción no requerida para esta categoría de propiedad"
                      >
                        <div className="flex flex-col items-start gap-1">
                          <span className="text-xs font-black uppercase tracking-tighter">{label}</span>
                          <span className="text-[8px] font-bold bg-slate-200 px-1.5 py-0.5 rounded uppercase tracking-widest">Bloqueado</span>
                        </div>
                        <Info size={16} className="text-slate-300" />
                      </div>
                    );
                  }

                  return (
                    <button 
                      key={typedKey}
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDocumentingChecklist(typedKey);
                        setDocReadyState(value);
                        setDocLinkState(property.checklistLinks?.[typedKey] || '');
                      }}
                      className={`p-4 rounded-2xl border-2 flex items-center justify-between transition-all group relative overflow-hidden ${
                        value ? 'border-emerald-200 bg-emerald-50 text-emerald-900 border-b-4 hover:bg-emerald-100 cursor-pointer' : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer'
                      }`}
                    >
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-xs font-black uppercase tracking-tighter">{label}</span>
                        {value && property.checklistLinks?.[typedKey] && (
                            <span className="text-[8px] font-bold text-emerald-600 bg-emerald-100/50 px-1.5 py-0.5 rounded uppercase tracking-widest">Link Listo</span>
                        )}
                      </div>
                      {value ? (
                        <CheckCircle2 size={18} className="text-emerald-500" />
                      ) : <div className="w-5 h-5 rounded-lg border-2 border-red-300 group-hover:border-red-400 group-hover:bg-red-200 transition-all" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
    <AnimatePresence>
        {isMetricModalOpen && (
          <motion.div key="metric" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl">
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white rounded-3xl md:rounded-[40px] shadow-2xl w-full max-h-[92dvh] md:max-w-lg overflow-hidden p-5 sm:p-6 md:p-10 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 mb-5 sm:mb-8 sticky top-0 bg-white z-10 pb-3 sm:pb-4 border-b border-slate-50 md:border-none shrink-0">
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Cargar Métricas</h3>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Gestión de Rendimiento de Mercado</p>
                </div>
                <button onClick={() => {
                  setIsMetricModalOpen(false);
                  setEditingMetric(null);
                }} className="p-2.5 sm:p-3 bg-slate-100 text-[#64748B] rounded-2xl shrink-0">
                  <XIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>
              </div>

              <MetricModalContent 
                initialData={editingMetric || undefined}
                onSave={(metric) => {
                  onUpdate({
                    ...property,
                    metrics: editingMetric 
                      ? property.metrics.map(m => m.id === metric.id ? metric : m)
                      : [metric, ...property.metrics]
                  });
                  setIsMetricModalOpen(false);
                  setEditingMetric(null);
                }}
                onCancel={() => {
                  setIsMetricModalOpen(false);
                  setEditingMetric(null);
                }}
              />
            </motion.div>
          </motion.div>
        )}
        
        {isDocModalOpen && (
          <motion.div key="doc" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setIsDocModalOpen(false)}>
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white rounded-3xl md:rounded-[40px] shadow-2xl w-full max-h-[92dvh] md:max-w-md overflow-hidden p-5 sm:p-6 md:p-10 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 mb-5 sm:mb-8 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Vincular Documento</h3>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Expediente Digital Inmobiliario</p>
                </div>
                <button 
                  onClick={() => setIsDocModalOpen(false)}
                  className="p-2.5 sm:p-3 bg-slate-100 text-[#64748B] rounded-2xl shrink-0"
                >
                  <XIcon size={22} />
                </button>
              </div>
              <form onSubmit={handleSubmitDoc} className="space-y-6 flex-1 overflow-y-auto custom-scrollbar px-1">
                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Nombre del Documento</label>
                  <input 
                    type="text" 
                    required
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    placeholder="Ej: Escritura de Compraventa"
                    className="w-full bg-white border-2 border-slate-200 rounded-2xl px-5 py-4 font-bold text-sm text-[#0F172A] outline-none focus:border-blue-500 transition-all"
                  />
                </div>
                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Enlace Remoto (Drive/Cloud)</label>
                  <input 
                    type="url" 
                    required
                    value={newDocUrl}
                    onChange={(e) => setNewDocUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full bg-white border-2 border-slate-200 rounded-2xl px-5 py-4 font-bold text-sm text-[#0F172A] outline-none focus:border-blue-500 transition-all"
                  />
                </div>
                <button type="submit" className="w-full py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 mt-4 active:scale-95">
                  Anexar al Legajo
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}

        {isEditModalOpen && (
          <motion.div key="edit" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setIsEditModalOpen(false)}>
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white rounded-3xl md:rounded-[40px] shadow-2xl w-full max-h-[92dvh] md:max-w-xl overflow-hidden p-5 sm:p-6 md:p-10 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 mb-5 sm:mb-8 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Editar Propiedad</h3>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Actualizar Información del Activo</p>
                </div>
                <button 
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-2.5 sm:p-3 bg-slate-100 text-[#64748B] rounded-2xl shrink-0"
                >
                  <XIcon size={22} />
                </button>
              </div>
              <form onSubmit={(e) => {
                  e.preventDefault();
                  if (editLocalModel) {
                    const todayStr = new Date().toISOString().split('T')[0];
                    let nextHistory = editLocalModel.changeHistory || [];
                    if (
                      editLocalModel.status === 'Fuera de comercialización' &&
                      property.status !== 'Fuera de comercialización'
                    ) {
                      nextHistory = [
                        {
                          id: Math.random().toString(36).substr(2, 9),
                          type: 'fuera_comercializacion' as const,
                          title: 'Fuera de comercialización',
                          description: 'Estado actualizado a Fuera de comercialización desde edición.',
                          timestamp: new Date().toISOString(),
                          user: currentUser?.name || 'Admin',
                        },
                        ...nextHistory,
                      ];
                    } else if (editLocalModel.status === 'Reservado' && property.status !== 'Reservado') {
                      nextHistory = [
                        {
                          id: Math.random().toString(36).substr(2, 9),
                          type: 'reservado' as const,
                          title: 'Propiedad Reservada · En Negociación',
                          description: 'Estado actualizado a Reservado y enviada a En Negociación.',
                          timestamp: new Date().toISOString(),
                          user: currentUser?.name || 'Admin',
                        },
                        ...nextHistory,
                      ];
                    } else if (editLocalModel.status === 'Vendido' && property.status !== 'Vendido') {
                      nextHistory = [
                        {
                          id: Math.random().toString(36).substr(2, 9),
                          type: 'vendido' as const,
                          title: 'Propiedad Vendida · Operación Cerrada',
                          description: 'Estado actualizado a Vendida y enviada a Operaciones Cerradas.',
                          timestamp: new Date().toISOString(),
                          user: currentUser?.name || 'Admin',
                        },
                        ...nextHistory,
                      ];
                    }
                    onUpdate({
                      ...editLocalModel,
                      ...(editLocalModel.status === 'Reservado' ? { reservedAt: editLocalModel.reservedAt || todayStr } : {}),
                      ...(editLocalModel.status === 'Vendido' ? { soldAt: editLocalModel.soldAt || todayStr } : {}),
                      lastUpdated: todayStr,
                      changeHistory: nextHistory,
                    });
                  }
                  setIsEditModalOpen(false);
              }} className="space-y-6 flex-1 overflow-y-auto px-1 custom-scrollbar">
                
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Nombre de la Propiedad</label>
                  <input 
                    type="text"
                    value={editLocalModel?.name || ''}
                    onChange={(e) => setEditLocalModel(prev => prev ? { ...prev, name: e.target.value } : null)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-sm font-bold text-[#0F172A] outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Categoría</label>
                  <select
                    value={editLocalModel?.category || 'Tipo B'}
                    onChange={(e) => setEditLocalModel(prev => prev ? { ...prev, category: e.target.value as any } : null)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-sm font-bold text-[#0F172A] outline-none focus:border-[#2563EB]"
                  >
                    <option value="Tipo A+" className="bg-white text-[#0F172A]">Tipo A+</option>
                    <option value="Tipo A" className="bg-white text-[#0F172A]">Tipo A</option>
                    <option value="Tipo B" className="bg-white text-[#0F172A]">Tipo B</option>
                    <option value="Tipo C" className="bg-white text-[#0F172A]">Tipo C</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Estado</label>
                  <select
                    value={editLocalModel?.status || 'Prelisting'}
                    onChange={(e) => setEditLocalModel(prev => prev ? { ...prev, status: e.target.value as any } : null)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-sm font-bold text-[#0F172A] outline-none focus:border-[#2563EB]"
                  >
                    <option value="Por Ingresar" className="bg-white text-[#0F172A]">Por Ingresar</option>
                    <option value="Prelisting" className="bg-white text-[#0F172A]">Prelisting</option>
                    <option value="Producido" className="bg-white text-[#0F172A]">Producido</option>
                    <option value="Reservado" className="bg-white text-[#0F172A]">Reservado</option>
                    <option value="Vendido" className="bg-white text-[#0F172A]">Vendido</option>
                    <option value="Fuera de comercialización" className="bg-white text-[#0F172A]">Fuera de comercialización</option>
                  </select>
                </div>
                
                <div className="flex gap-4 mt-6">
                  <button type="submit" className="flex-1 py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 active:scale-95">
                    Guardar Cambios
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}

        {documentingChecklist && (
          <motion.div key="doc-checklist-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setDocumentingChecklist(null)}>
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white rounded-3xl md:rounded-[40px] shadow-2xl w-full max-h-[92dvh] md:max-w-md overflow-hidden p-5 sm:p-6 md:p-10 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 mb-5 sm:mb-8 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Vincular Entregable</h3>
                  <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mt-1 italic truncate">{documentingChecklist}</p>
                </div>
                <button 
                  onClick={() => setDocumentingChecklist(null)}
                  className="p-2.5 sm:p-3 bg-slate-100 text-[#64748B] rounded-2xl shrink-0"
                >
                  <XIcon size={22} />
                </button>
              </div>
              <form onSubmit={(e) => {
                  e.preventDefault();
                  
                  const isCompleted = docLinkState.trim().length > 0;
                  
                  onUpdate({
                    ...property,
                    checklist: {
                       ...property.checklist,
                       [documentingChecklist as keyof Property['checklist']]: isCompleted
                    },
                    checklistLinks: {
                       ...(property.checklistLinks || {}),
                       [documentingChecklist]: docLinkState
                    }
                  });
                  setDocumentingChecklist(null);
              }} className="space-y-6 flex-1 overflow-y-auto px-1 custom-scrollbar">
                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Enlace del Contenido</label>
                  <input
                    type="url"
                    value={docLinkState}
                    onChange={(e) => setDocLinkState(e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-white border-2 border-slate-200 rounded-2xl px-5 py-4 font-bold text-sm text-[#0F172A] outline-none focus:border-blue-500 transition-all"
                  />
                  <p className="text-[10px] text-slate-400 font-bold mt-2">Al colocar el enlace, la pieza se marcará automáticamente como producida.</p>
                </div>
                <div className="flex gap-4 mt-6">
                  <button type="submit" className="flex-1 py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 active:scale-95">
                    Guardar Link
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>

    <AnimatePresence>
      {isAddContentModalOpen && (
        <motion.div 
          key="add-content-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
          onClick={() => setIsAddContentModalOpen(false)}
        >
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="text-xl font-bold text-[#0F172A] mb-6">Agregar Nuevo Contenido</h4>
            
            <div className="space-y-4 mb-8">
              <div>
                <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Título del Contenido</label>
                <input 
                  autoFocus
                  type="text"
                  value={newContentData.title}
                  onChange={(e) => setNewContentData({ ...newContentData, title: e.target.value })}
                  placeholder="Ej: Tour Propiedad X"
                  className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-sm font-bold text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100 shadow-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Formato</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Reel', 'Carrusel', 'Foto', 'YouTube', 'Historia', 'Catálogo WhatsApp', 'Video Horizontal'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      onClick={() => setNewContentData({ ...newContentData, format: fmt })}
                      className={`py-2 rounded-lg text-[10px] font-bold transition-all border ${
                        newContentData.format === fmt 
                          ? 'bg-purple-600 text-white border-purple-600' 
                          : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-purple-600'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button 
                onClick={() => setIsAddContentModalOpen(false)}
                className="flex-1 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-bold text-[#0F172A] hover:bg-[#F1F5F9] transition-all"
              >
                Cancelar
              </button>
              <button 
                onClick={handleAddContent}
                disabled={!newContentData.title}
                className="flex-1 py-3 bg-purple-600 rounded-xl text-sm font-bold text-white hover:bg-purple-700 transition-all shadow-lg shadow-purple-200 disabled:opacity-50 disabled:shadow-none"
              >
                Crear
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    <AnimatePresence>
      {isClientSelectionModalOpen && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-sm" onClick={() => {
          setIsClientSelectionModalOpen(false);
          setPendingAction(null);
        }}>
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="bg-white rounded-3xl sm:rounded-[40px] p-5 sm:p-8 md:p-10 max-w-2xl w-full shadow-2xl max-h-[92dvh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-6 sm:mb-8">
              <div className="min-w-0">
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 uppercase italic tracking-tighter">Asociar Cliente</h3>
                <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-2 break-words">¿Con qué cliente se realizó la acción: <span className="text-blue-600 italic">"{pendingAction?.text}"</span>?</p>
              </div>
              <button onClick={() => {
                setIsClientSelectionModalOpen(false);
                setPendingAction(null);
              }} className="p-2.5 sm:p-3 bg-slate-50 text-slate-400 hover:text-slate-600 rounded-2xl transition-all shrink-0">
                <XIcon size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 max-h-[400px] overflow-y-auto pr-1 sm:pr-2 custom-scrollbar">
              {contacts.filter(c => c.property === property.name || !c.property).length > 0 ? (
                contacts.filter(c => c.property === property.name || !c.property).map(c => (
                  <button 
                    key={c.id}
                    onClick={() => confirmActionWithClient(c.id)}
                    className="flex items-center justify-between p-4 sm:p-5 rounded-3xl border-2 border-slate-100 hover:border-blue-600 hover:bg-blue-50 transition-all text-left group gap-3"
                  >
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                        {c.avatar ? <img src={c.avatar} className="w-full h-full object-cover rounded-xl" /> : <Users className="text-slate-300" size={18} />}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 text-sm truncate">{c.name}</p>
                        <p className="text-[9px] font-black text-blue-500 uppercase tracking-widest">{c.clientType || 'Lead'}</p>
                      </div>
                    </div>
                    <ChevronRight className="text-slate-300 group-hover:text-blue-600 transition-colors shrink-0" size={16} />
                  </button>
                ))
              ) : (
                <div className="text-center py-10">
                  <p className="text-slate-400 font-bold uppercase tracking-widest text-xs italic">No hay clientes asociados</p>
                </div>
              )}
            </div>

            <div className="mt-6 sm:mt-8 pt-6 sm:pt-8 border-t border-slate-100 flex justify-end">
              <button 
                onClick={() => {
                  setIsClientSelectionModalOpen(false);
                  setPendingAction(null);
                }}
                className="w-full sm:w-auto px-6 sm:px-8 py-3 sm:py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-all"
              >
                Cancelar Registro
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>

    {isReportModalOpen && (
      <div className="fixed inset-0 z-[300] flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-sm" onClick={() => setIsReportModalOpen(false)}>
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="bg-white rounded-3xl sm:rounded-[40px] p-5 sm:p-8 max-w-lg w-full shadow-2xl max-h-[92dvh] overflow-y-auto"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3 mb-6">
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Generar Reporte de Venta</h3>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Métricas de Dashboard de Venta por Canal</p>
            </div>
            <button onClick={() => setIsReportModalOpen(false)} className="p-2 sm:p-2.5 bg-slate-100 rounded-2xl text-slate-500 hover:bg-slate-200 transition-all shrink-0"><XIcon size={20} /></button>
          </div>

          <div className="space-y-6">
            {/* Reporte Mensual Box */}
            <div className="p-6 bg-slate-50 border-2 border-slate-200 rounded-3xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold shrink-0">
                  <Calendar size={20} />
                </div>
                <div>
                  <h4 className="font-black text-[#0F172A] uppercase italic text-sm">1. Reporte Mensual</h4>
                  <p className="text-[10px] text-slate-500 font-bold">Muestra los números del mes seleccionado por canal.</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Seleccionar Mes del Trimestre</label>
                <select 
                  value={selectedReportMonth || (property.metrics[0]?.month || '')}
                  onChange={(e) => setSelectedReportMonth(e.target.value)}
                  className="w-full bg-white border-2 border-slate-200 rounded-2xl px-4 py-3 font-bold text-[#0F172A] outline-none text-xs cursor-pointer"
                >
                  {Array.from(new Set(property.metrics.map(m => m.month))).map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                  {property.metrics.length === 0 && <option value="">Sin meses registrados</option>}
                </select>
              </div>

              <button 
                onClick={() => {
                  const m = selectedReportMonth || property.metrics[0]?.month;
                  if (m) handleExportMonthlyPDF(m);
                  else toast.error('No hay métricas registradas en este mes');
                }}
                disabled={property.metrics.length === 0}
                className="w-full py-3.5 bg-blue-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-blue-700 transition-all shadow-md shadow-blue-200 disabled:opacity-50 cursor-pointer"
              >
                Descargar Reporte Mensual (PDF)
              </button>
            </div>

            {/* Reporte General Box */}
            <div className="p-6 bg-slate-900 text-white rounded-3xl space-y-4 shadow-xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 text-blue-400 flex items-center justify-center font-bold shrink-0">
                  <TrendingUp size={20} />
                </div>
                <div>
                  <h4 className="font-black text-white uppercase italic text-sm">2. Reporte General</h4>
                  <p className="text-[10px] text-slate-400 font-bold">Muestra cada mes y el total acumulado generado por canal.</p>
                </div>
              </div>

              <button 
                onClick={handleExportGeneralPDF}
                className="w-full py-3.5 bg-white text-[#0F172A] rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-100 transition-all shadow-md cursor-pointer"
              >
                Descargar Reporte General (PDF)
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    )}

    {isCalendarModalOpen && (
      <ScheduleShootingModal 
        property={property} 
        onClose={() => setIsCalendarModalOpen(false)} 
        currentUser={currentUser}
      />
    )}

    {/* MODAL: RENOVAR EXCLUSIVIDAD CON EL CLIENTE */}
    <AnimatePresence>
      {isRenewModalOpen && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm"
          onClick={() => setIsRenewModalOpen(false)}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[32px] shadow-2xl w-full max-w-md p-8 space-y-5 border border-slate-200"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                  Renovar Exclusividad
                </h3>
                <p className="text-xs font-bold text-blue-600 mt-1">{property.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsRenewModalOpen(false)}
                className="p-2 bg-slate-100 rounded-full text-[#0F172A] hover:bg-slate-200 cursor-pointer"
              >
                <XIcon size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!renewNewEndDate) return;
                const newDate = parsePropertyDate(renewNewEndDate);
                const startDate = parsePropertyDate(property.loadingDate);
                const newExclusivityDays = Math.max(
                  0,
                  getExactCalendarDaysDiff(startDate, newDate)
                );
                const todayStr = formatLocalDate(new Date());
                const renewalEvent: PropertyChangeEvent = {
                  id: Math.random().toString(36).substr(2, 9),
                  type: 'renovacion',
                  title: 'Exclusividad renovada con el cliente',
                  description: `Nueva fecha de vencimiento: ${renewNewEndDate} (${newExclusivityDays} días totales).${renewNotes.trim() ? ` Nota: ${renewNotes.trim()}` : ''}`,
                  timestamp: new Date().toISOString(),
                  user: currentUser?.name || 'Admin',
                };

                onUpdate({
                  ...property,
                  exclusivityDays: newExclusivityDays,
                  exclusivityEndDate: renewNewEndDate,
                  status: property.status === 'Fuera de comercialización' ? 'Producido' : property.status,
                  lastUpdated: todayStr,
                  changeHistory: [renewalEvent, ...(property.changeHistory || [])],
                  logs: [
                    {
                      id: Math.random().toString(36).substr(2, 9),
                      text: `Exclusividad renovada con el cliente hasta ${renewNewEndDate}.`,
                      timestamp: new Date().toISOString(),
                      user: currentUser?.name || 'Admin',
                      type: 'action',
                    },
                    ...(property.logs || []),
                  ],
                });
                toast.success('Exclusividad renovada y guardada en el historial');
                setIsRenewModalOpen(false);
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-wider">
                  Nueva Fecha de Fin de Exclusividad
                </label>
                <input
                  type="date"
                  required
                  value={renewNewEndDate}
                  onChange={(e) => setRenewNewEndDate(e.target.value)}
                  onClick={(e) => (e.target as any).showPicker?.()}
                  className="w-full bg-slate-50 border-2 border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-[#0F172A] [color-scheme:light] outline-none focus:border-blue-600 cursor-pointer"
                />
                <div className="flex gap-2 pt-1">
                  {[30, 60, 90].map((extraDays) => (
                    <button
                      key={extraDays}
                      type="button"
                      onClick={() => {
                        const base = new Date(Math.max(closingDate.getTime(), parsePropertyDate().getTime()));
                        base.setDate(base.getDate() + extraDays);
                        setRenewNewEndDate(formatLocalDate(base));
                      }}
                      className="px-3 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-black uppercase hover:bg-blue-100 cursor-pointer"
                    >
                      +{extraDays} días
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-[#0F172A] uppercase tracking-wider">
                  Detalle de Renovación con el Cliente (Opcional)
                </label>
                <textarea
                  value={renewNotes}
                  onChange={(e) => setRenewNotes(e.target.value)}
                  placeholder="Ej: Acuerdo firmado con propietario por 90 días adicionales..."
                  className="w-full bg-slate-50 border-2 border-slate-200 rounded-2xl p-3.5 text-sm font-medium text-[#0F172A] outline-none focus:border-blue-600 min-h-[84px] resize-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRenewModalOpen(false)}
                  className="flex-1 py-3 bg-slate-100 text-[#0F172A] rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-blue-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-blue-700 shadow-lg cursor-pointer"
                >
                  Guardar Renovación
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  </div>
);
};

const MetricModalContent: React.FC<{
  onSave: (metric: PropertyMetric) => void;
  initialData?: PropertyMetric;
  onCancel?: () => void;
}> = ({ onSave, initialData, onCancel }) => {
  // Use YYYY-MM format initially for input type="month"
  const defaultMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  
  // Format initial database month string ('mayo de 2026') back to YYYY-MM if editing
  const getInitialEditMonth = () => {
    if (!initialData?.month) return defaultMonth;
    const parts = initialData.month.split(' de ');
    if (parts.length === 2) {
      const m = parts[0].toLowerCase();
      const yStr = parts[1];
      const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
      const mIndex = monthNames.indexOf(m);
      if (mIndex !== -1) {
        return `${yStr}-${String(mIndex + 1).padStart(2, '0')}`;
      }
    }
    return defaultMonth;
  };

  const [month, setMonth] = useState(getInitialEditMonth());
  const [interactions, setInteractions] = useState(initialData?.interactions || 0);
  const [clicks, setClicks] = useState(initialData?.clicks || 0);
  const [saves, setSaves] = useState(initialData?.saves || 0);
  const [leads, setLeads] = useState(initialData?.leads || 0);
  const [views, setViews] = useState(initialData?.views || 0);
  const [shares, setShares] = useState(initialData?.shares || 0);
  const [platform, setPlatform] = useState<Platform>(initialData?.platform || 'General');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!month) return;
    const [yearStr, monthStr] = month.split('-');
    const dateObj = new Date(parseInt(yearStr), parseInt(monthStr) - 1, 1);
    const monthFormatted = dateObj.toLocaleString('es-ES', { month: 'long', year: 'numeric' });
    
    onSave({
      id: initialData?.id || Math.random().toString(36).substr(2, 9),
      month: monthFormatted,
      interactions,
      clicks,
      saves,
      leads,
      views,
      shares,
      platform
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8 flex-1 overflow-y-auto px-1 custom-scrollbar">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="space-y-3">
          <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Periodo de Auditoría</label>
          <input 
            type="month" 
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            onClick={(e) => (e.target as any).showPicker?.()}
            className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 font-black text-[#0F172A] outline-none focus:border-blue-500 focus:bg-white cursor-pointer" 
          />
        </div>
        <div className="space-y-3">
          <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Plataforma Objetivo</label>
          <select 
            value={platform}
            onChange={(e) => setPlatform(e.target.value as Platform)}
            className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 font-black text-[#0F172A] outline-none appearance-none focus:border-blue-500 focus:bg-white cursor-pointer"
          >
            <option value="General" className="bg-white text-[#0F172A]">General (Omnicanal)</option>
            <option value="TikTok" className="bg-white text-[#0F172A]">TikTok</option>
            <option value="Instagram" className="bg-white text-[#0F172A]">Instagram</option>
            <option value="Marketplace" className="bg-white text-[#0F172A]">Marketplace</option>
            <option value="Anuncios" className="bg-white text-[#0F172A]">Anuncios</option>
            <option value="Facebook" className="bg-white text-[#0F172A]">Facebook</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-6">
        {[
          { label: platform === 'Marketplace' ? 'Mensajes recibidos' : 'Interacciones', val: interactions, set: setInteractions, icon: <Activity size={12} /> },
          { label: 'Visualizaciones', val: views, set: setViews, icon: <Activity size={12} /> },
          { label: 'Clics en Enlace', val: clicks, set: setClicks, icon: <ExternalLink size={12} /> },
          { label: 'Guardados', val: saves, set: setSaves, icon: <Clock size={12} /> },
          { label: 'Veces Compartidas', val: shares, set: setShares, icon: <ExternalLink size={12} /> },
          { label: 'Prospectos (Leads)', val: leads, set: setLeads, icon: <Users size={12} /> }
        ].map(m => (
          <div key={m.label} className="space-y-3">
            <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest flex items-center gap-2">
              {m.icon} {m.label}
            </label>
            <input 
              type="number" 
              value={m.val}
              onChange={(e) => m.set(Number(e.target.value))}
              className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 font-black italic text-lg text-[#0F172A] outline-none focus:border-blue-500 focus:bg-white" 
            />
          </div>
        ))}
      </div>
      <button className="w-full py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 mt-4 active:scale-95">
        Consolidar Métricas
      </button>
    </form>
  );
};

const X: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
  </svg>
);
