import { toast } from 'sonner';
import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, Target, Award, Plus, Upload, FileText, Check, 
  Trash2, Flame, Loader2, ArrowRight, Download, Search, 
  Calendar, Eye, CornerDownRight, X, AlertCircle, Phone, 
  MessageSquare, MessageCircle, SlidersHorizontal, Filter, ListFilter,
  CheckSquare, Square, Compass, Sparkles, TrendingUp, BarChart3, Star,
  CheckCircle2, AlertTriangle, FileSpreadsheet, Send, UserCheck, Layers, HelpCircle, History
} from 'lucide-react';
import { Follower, OrganicFollow, InteractionType, Quarter } from '../types';
import { loadPdfLibs } from '../lib/loadPdfLibs';
import { addLogoToPDF } from '../lib/pdfUtils';
import { PaginationControls } from './PaginationControls';
import { PreviousYearAudienceModal } from './PreviousYearAudienceModal';

const ITEMS_PER_PAGE = 25;

interface OrganicFollowUpModuleProps {
  followers: Follower[];
  organicFollows: OrganicFollow[];
  onAddOrganicFollows: (items: Omit<OrganicFollow, 'id' | 'clientId'>[]) => void;
  onDeleteOrganicFollow: (id: string) => void;
  onUpdateOrganicFollowStatus: (id: string, status: OrganicFollow['status']) => void;
  onUpdateOrganicFollowTrash: (id: string, isTrash: boolean) => void;
  onAddInteraction: (username: string, type: InteractionType) => void;
  onCompleteWeek?: (month: string, week: number, count: number) => Promise<void> | void;
  completedWeeks?: string[];
  isAdmin?: boolean;
  activeQuarter: Quarter;
  activeYear?: number;
  activeClientId?: string;
  activeClientName?: string;
}

export const OrganicFollowUpModule: React.FC<OrganicFollowUpModuleProps> = ({
  followers,
  organicFollows,
  onAddOrganicFollows,
  onDeleteOrganicFollow,
  onUpdateOrganicFollowStatus,
  onUpdateOrganicFollowTrash,
  onAddInteraction,
  onCompleteWeek,
  completedWeeks = [],
  isAdmin = false,
  activeQuarter,
  activeYear = 2026,
  activeClientId,
  activeClientName
}) => {
  const [showPrevYearModal, setShowPrevYearModal] = useState(false);

  // Quarter Months Mapping (dynamic activeYear)
  const quarterMonths: Record<Quarter, string[]> = useMemo(() => ({
    'Q1': [`Enero ${activeYear}`, `Febrero ${activeYear}`, `Marzo ${activeYear}`],
    'Q2': [`Abril ${activeYear}`, `Mayo ${activeYear}`, `Junio ${activeYear}`],
    'Q3': [`Julio ${activeYear}`, `Agosto ${activeYear}`, `Septiembre ${activeYear}`],
    'Q4': [`Octubre ${activeYear}`, `Noviembre ${activeYear}`, `Diciembre ${activeYear}`]
  }), [activeYear]);

  const monthsList = quarterMonths[activeQuarter];

  // Navigation & Month parameters ('all' represents the entire quarter)
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [activeWeekFilter, setActiveWeekFilter] = useState<'all' | number>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'converted' | 'not_converted'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);

  // Form Selector Option: 'individual' or 'masiva'
  const [loadMethod, setLoadMethod] = useState<'individual' | 'masiva'>('individual');

  // Form States (Single)
  const [singleUsername, setSingleUsername] = useState('');
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [loadMonth, setLoadMonth] = useState<string>(monthsList[0]);
  const [singleNote, setSingleNote] = useState('');

  // Form States (Bulk Copy/Paste)
  const [bulkTextInput, setBulkTextInput] = useState('');
  const [bulkWeek, setBulkWeek] = useState<number>(1);
  const [bulkMonth, setBulkMonth] = useState<string>(monthsList[0]);
  const [verificationQueue, setVerificationQueue] = useState<{ username: string; isDuplicate: boolean; existsInDb: boolean }[]>([]);
  const [selectedOrganicProfile, setSelectedOrganicProfile] = useState<OrganicFollow | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalInteractionType, setModalInteractionType] = useState<InteractionType>('dm');
  const [viewMode, setViewMode] = useState<'list' | 'trash'>('list');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [confirmPermanentDeleteId, setConfirmPermanentDeleteId] = useState<string | null>(null);
  const [completingWeekKey, setCompletingWeekKey] = useState<string | null>(null);

// Select first month of the quarter or 'all' when quarter changes
  React.useEffect(() => {
    setSelectedMonth('all');
    setLoadMonth(monthsList[0]);
    setBulkMonth(monthsList[0]);
  }, [activeQuarter, activeYear, monthsList]);

  // Current Quarter Data
  const quarterData = useMemo(() => {
    return organicFollows.filter(o => monthsList.includes(o.month));
  }, [organicFollows, monthsList]);

  // Current Month/Quarter dataset: if selectedMonth is 'all', show all items in the quarter
  const currentMonthData = useMemo(() => {
    if (selectedMonth === 'all') return quarterData;
    return quarterData.filter(o => o.month === selectedMonth);
  }, [quarterData, selectedMonth]);

  // Calculate stats (Quarterly)
  const stats = useMemo(() => {
    const total = quarterData.length;
    
    // Cross-reference with standard audience database
    const convertedItems = quarterData.filter(item => {
      const match = followers.find(f => f.username.toLowerCase() === item.username.toLowerCase());
      return item.status === 'converted' || (match && match.totalScore > 0);
    });

    const convertedCount = convertedItems.length;
    const pendingCount = total - convertedCount;
    const conversionRate = total > 0 ? Math.round((convertedCount / total) * 100) : 0;

    // Monthly counts helper for the quarter
    const monthlyStats = monthsList.map(m => {
      const mItems = quarterData.filter(i => i.month === m);
      const mConverted = mItems.filter(item => {
        const match = followers.find(f => f.username.toLowerCase() === item.username.toLowerCase());
        return item.status === 'converted' || (match && match.totalScore > 0);
      }).length;
      return {
        month: m,
        total: mItems.length,
        converted: mConverted,
        goal: 200,
        percent: Math.min(100, Math.round((mItems.length / 200) * 100))
      };
    });

    return {
      total,
      goal: 600, // 200 per month * 3
      quarterlyPercent: Math.min(100, Math.round((total / 600) * 100)),
      convertedCount,
      pendingCount,
      conversionRate,
      monthlyStats
    };
  }, [quarterData, followers, monthsList]);

  // Handler: Single Quick Add
  // Handler: Single Quick Add with direct follow/no-follow logic
  const handleAddSingleInteraction = (type: '+1' | '-1') => {
    if (!singleUsername.trim()) return;
    const cleanUser = singleUsername.replace(/^@/, '').trim().toLowerCase();

    // Check if duplicate
    const exists = organicFollows.some(o => o.username.toLowerCase() === cleanUser && o.month === loadMonth);
    if (exists) {
      toast.info(`El usuario @${cleanUser} ya existe en ${loadMonth}.`);
      return;
    }

    const payload: Omit<OrganicFollow, 'id' | 'clientId'> = {
      username: cleanUser,
      followDate: new Date().toISOString().split('T')[0],
      month: loadMonth,
      week: selectedWeek,
      status: type === '+1' ? 'converted' : 'followed',
      isTrash: type === '-1',
      notes: singleNote || (type === '+1' ? 'Registrado como seguidor directo (+1)' : 'Registrado como no seguimiento (-1)')
    };

    onAddOrganicFollows([payload]);
    
    // If it was a follow, we also need to add the interaction to score points
    if (type === '+1') {
      onAddInteraction(cleanUser, 'started_following');
    } else {
      onAddInteraction(cleanUser, 'no_follow');
    }

    setSingleUsername('');
    setSingleNote('');
    toast.success(`¡Listo! @${cleanUser} ha sido procesado como ${type === '+1' ? 'Seguidor (+1)' : 'No sigue (-1)'}.`);
  };

  const handleAddSingle = () => {
    if (!singleUsername.trim()) return;
    const cleanUser = singleUsername.replace(/^@/, '').trim().toLowerCase();

    // Check if duplicate in the selected loadMonth
    const exists = organicFollows.some(o => o.username.toLowerCase() === cleanUser && o.month === loadMonth);
    if (exists) {
      toast.info(`El usuario @${cleanUser} ya está siendo seguido en ${loadMonth}.`);
      return;
    }

    onAddOrganicFollows([{
      username: cleanUser,
      followDate: new Date().toISOString().split('T')[0], // Automatically use current date
      week: selectedWeek,
      month: loadMonth,
      status: 'followed',
      notes: singleNote
    }]);

    setSingleUsername('');
    setSingleNote('');
    toast.success(`@${cleanUser} agregado exitosamente a la lista del Plan de Seguimiento Orgánico.`);
  };

  // Handler: Parse paste text into verification staging queue
  const handleParseBulkText = () => {
    if (!bulkTextInput.trim()) return;
    const lines = bulkTextInput
      .split(/[\n,;/\s]+/)
      .map(l => l.trim().replace(/^@/, '').toLowerCase())
      .filter(l => l.length > 0);
    
    const parsedQueue = lines.map(username => {
      // 1. Check if already registered in the selected bulkMonth
      const isDuplicate = organicFollows.some(o => o.username.toLowerCase() === username && o.month === bulkMonth);
      // 2. Check if already exists in standard followers db to estimate instant conversion
      const existsInDb = followers.some(f => f.username.toLowerCase() === username);

      return {
        username,
        isDuplicate,
        existsInDb
      };
    });

    setVerificationQueue(parsedQueue);
  };

  // Handler: Commit verified bulk items into Firebase active model and system
  const handleCommitBulk = () => {
    const validItems = verificationQueue.filter(q => !q.isDuplicate);
    if (validItems.length === 0) {
      toast.info('No hay usuarios válidos para agregar. Todos son duplicados o la cola de verificación está vacía.');
      return;
    }

    const payload = validItems.map(item => ({
      username: item.username,
      followDate: new Date().toISOString().split('T')[0], // Today's date automatically
      week: bulkWeek,
      month: bulkMonth,
      status: (item.existsInDb ? 'converted' : 'followed') as OrganicFollow['status']
    }));

    onAddOrganicFollows(payload);
    
    // Clear forms and queues
    setBulkTextInput('');
    setVerificationQueue([]);
    toast.success(`¡Éxito! Se han importado ${payload.length} perfiles orgánicos al plan semanal.`);
  };

  // Handler: Register conversion actions directly matching user intent
  const handleQuickInteractionConvert = (item: OrganicFollow, type: InteractionType) => {
    onAddInteraction(item.username, type);
    onUpdateOrganicFollowStatus(item.id, 'converted');

    const typeLabels: Record<InteractionType, string> = {
      phoneShare: 'Compartió Número (📞 Celular)',
      started_following: 'Empezó a seguir (✅ Follow Back)',
      no_follow: 'No nos siguió (❌ Rechazo)',
      dm: 'Mensaje Directo (DM)',
      comment: 'Comentario',
      engagement: 'Votos Stickers',
      storyReaction: 'Reaccionó a Historia',
      storyView: 'Vio Historias',
      responded_welcome: 'Respondió Mensaje de Bienvenida',
      service_inquiry: 'Consultó por Servicio'
    };

    toast.info(`¡Seguimiento Convertido! Se ha grabado el evento "${typeLabels[type]}" para @${item.username}. Se han acreditado los puntos de cercanía en la tabla de clasificación de líderes.`);
  };

  const getStyleAndMeta = (type: InteractionType) => {
    switch (type) {
      case 'started_following':
        return { bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-500', label: 'Follow Back (+1)', icon: <CheckCircle2 size={10} />, pts: '+1 pt' };
      case 'no_follow':
        return { bg: 'bg-rose-500/10', border: 'border-rose-500/20', text: 'text-rose-500', label: 'No siguió (-1)', icon: <Trash2 size={10} />, pts: '0 pts' };
      case 'phoneShare':
        return { bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-400', label: 'Compartió Teléfono', icon: <Phone size={10} />, pts: '+30 pts' };
      case 'service_inquiry':
        return { bg: 'bg-amber-500/10', border: 'border-amber-500/20', text: 'text-amber-400', label: 'Consultó Servicio', icon: <HelpCircle size={10} />, pts: '+20 pts' };
      case 'dm':
        return { bg: 'bg-blue-500/10', border: 'border-blue-500/20', text: 'text-blue-400', label: 'Mensaje (DM)', icon: <MessageSquare size={10} />, pts: '+10 pts' };
      case 'responded_welcome':
        return { bg: 'bg-teal-500/10', border: 'border-teal-500/20', text: 'text-teal-400', label: 'Respondió Bienvenida', icon: <MessageCircle size={10} />, pts: '+10 pts' };
      case 'comment':
        return { bg: 'bg-purple-500/10', border: 'border-purple-500/20', text: 'text-purple-400', label: 'Comentó', icon: <MessageCircle size={10} />, pts: '+5 pts' };
      case 'engagement':
        return { bg: 'bg-rose-500/10', border: 'border-rose-500/20', text: 'text-rose-400', label: 'Interacción / Voto', icon: <Flame size={10} />, pts: '+5 pts' };
      case 'storyReaction':
        return { bg: 'bg-pink-500/10', border: 'border-pink-500/20', text: 'text-pink-400', label: 'Reaccionó', icon: <Flame size={10} />, pts: '+2 pts' };
      case 'storyView':
      default:
        return { bg: 'bg-slate-500/10', border: 'border-slate-500/20', text: 'text-slate-400', label: 'Vio Historias', icon: <Eye size={10} />, pts: '+1 pt' };
    }
  };

  const selectedProfileFollower = useMemo(() => {
    if (!selectedOrganicProfile) return null;
    return followers.find(f => f.username.toLowerCase() === selectedOrganicProfile.username.toLowerCase());
  }, [selectedOrganicProfile, followers]);

  const handleManualInteractionInModal = () => {
    if (!selectedOrganicProfile) return;
    onAddInteraction(selectedOrganicProfile.username, modalInteractionType);
    onUpdateOrganicFollowStatus(selectedOrganicProfile.id, 'converted');
    toast.info(`Se agregó la acción manualmente para @${selectedOrganicProfile.username}`);
  };

  // Filter lists for visualization
  const filteredList = useMemo(() => {
    return currentMonthData.filter(item => {
      // Search Box Match
      if (searchQuery.trim() && !item.username.toLowerCase().includes(searchQuery.toLowerCase().trim())) {
        return false;
      }

      // Week Filter Match
      if (activeWeekFilter !== 'all' && item.week !== activeWeekFilter) {
        return false;
      }

      // Filter by statusFilter
      if (statusFilter === 'not_converted') {
        // Show only those marked with -1 (isTrash === true or having 'no_follow' action)
        const hasNoFollow = item.isTrash || followers.some(f => f.username.toLowerCase() === item.username.toLowerCase() && f.history?.some(h => h.type === 'no_follow'));
        if (!hasNoFollow) return false;
      } else {
        // Filter by trash status for normal views
        if (viewMode === 'list' && item.isTrash) return false;
        if (viewMode === 'trash' && !item.isTrash) return false;

        // Conversion status check
        const isCon = item.status === 'converted' || followers.some(f => f.username.toLowerCase() === item.username.toLowerCase() && f.totalScore > 0);
        if (statusFilter === 'pending' && isCon) return false;
        if (statusFilter === 'converted' && !isCon) return false;
      }

      return true;
    });
  }, [currentMonthData, searchQuery, activeWeekFilter, statusFilter, followers, viewMode]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [selectedMonth, activeWeekFilter, statusFilter, searchQuery, viewMode, activeQuarter]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedList = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredList.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredList, safePage]);

  // Multi-selection management helpers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(filteredList.map(i => i.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectRow = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds(prev => [...prev, id]);
    } else {
      setSelectedIds(prev => prev.filter(x => x !== id));
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    if (window.confirm(`¿Estás seguro de que deseas eliminar los ${selectedIds.length} registros de seguimiento orgánico seleccionados?`)) {
      selectedIds.forEach(id => onDeleteOrganicFollow(id));
      setSelectedIds([]);
      toast.info('Registros eliminados de la base de datos de crecimiento.');
    }
  };

  // EXPORT Growth Report PDF
  const handleExportGrowthMarketingReport = async (exportType: 'all' | 'converted' | 'not_converted' = 'all') => {
    const { jsPDF, autoTable } = await loadPdfLibs();
    const doc = new jsPDF();
    
    // Header Settings
    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text(`ESTUDIO COACH ${activeYear}`, 14, 25);
    
    doc.setFontSize(13);
    doc.setTextColor(15, 118, 110); // teal-700
    const filterTitleMap = {
      all: 'PLAN DE CRECIMIENTO ORGÁNICO - INFORME MENSUAL (TODOS)',
      converted: 'PLAN DE CRECIMIENTO ORGÁNICO - INFORME MENSUAL (CONVERTIDOS)',
      not_converted: 'PLAN DE CRECIMIENTO ORGÁNICO - INFORME MENSUAL (NO CONVERTIDOS)'
    };
    doc.text(filterTitleMap[exportType], 14, 32);

    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139); // slate-500
    doc.text(`Mes: ${selectedMonth}  •  Meta Trimestral: 600 Seguimientos Organizados`, 14, 38);

    await addLogoToPDF(doc, 160, 15, 22, 22);

    doc.setDrawColor(226, 232, 240);
    doc.line(14, 42, 196, 42);

    // Dynamic stats summary cards block
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    doc.text(`Resumen de Rendimiento de Growth Marketing (Trimestre):`, 14, 50);

    const dataSummary = [
      [`Cuentas Alcanzadas: ${stats.total} de ${stats.goal} (${stats.quarterlyPercent}% de la meta)`, `${stats.monthlyStats[0].month}: ${stats.monthlyStats[0].total} seguimientos`],
      [`Conversiones Logradas: ${stats.convertedCount} prospectos activos`, `${stats.monthlyStats[1].month}: ${stats.monthlyStats[1].total} seguimientos`],
      [`Tasa de Conversión (ROI): ${stats.conversionRate}% de éxito directivo`, `${stats.monthlyStats[2].month}: ${stats.monthlyStats[2].total} seguimientos`],
      [`Pendientes en Proceeso: ${stats.pendingCount} perfiles`, `Unidad de Medida Principal: Trimestre (${activeQuarter})`]
    ];

    autoTable(doc, {
      startY: 54,
      head: [['Métrica de Campaña', 'Rendimiento Semanal']],
      body: dataSummary,
      theme: 'plain',
      styles: { fontSize: 9, cellPadding: 2.5 }
    });

    // Filter the items to export
    let listToExport = [...currentMonthData];
    if (exportType === 'converted') {
      listToExport = listToExport.filter(item => {
        const match = followers.find(f => f.username.toLowerCase() === item.username.toLowerCase());
        return item.status === 'converted' || (match && match.totalScore > 0);
      });
    } else if (exportType === 'not_converted') {
      listToExport = listToExport.filter(item => {
        const match = followers.find(f => f.username.toLowerCase() === item.username.toLowerCase());
        return item.isTrash || (match && match.history?.some(h => h.type === 'no_follow'));
      });
    } else {
      listToExport = listToExport.filter(item => !item.isTrash);
    }

    // Content Table Title
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(`Directorio de Cuentas Nuevas Registradas (${listToExport.length} cuentas):`, 14, 98);

    // Map list rows
    const pdfRows = listToExport.map((item, idx) => {
      const match = followers.find(f => f.username.toLowerCase() === item.username.toLowerCase());
      const isCon = item.status === 'converted' || (match && match.totalScore > 0);
      const isNotCon = item.isTrash || (match && match.history?.some(h => h.type === 'no_follow'));
      let stateLabel = 'FALTA CONCENTRAR';
      if (isCon) {
        stateLabel = `CONVERTIDO (${match ? match.totalScore : 0} pts)`;
      } else if (isNotCon) {
        stateLabel = 'NO CONVERTIDO (-1 pt)';
      }
      return [
        `#${idx + 1}`,
        `@${item.username}`,
        `Semana ${item.week}`,
        new Date(item.followDate).toLocaleDateString(),
        stateLabel,
        item.notes || '-'
      ];
    });

    autoTable(doc, {
      startY: 104,
      head: [['Item', 'Cuenta Siguientes', 'Semana Trabajo', 'Fecha Acción', 'Estado Conversión', 'Notas CM']],
      body: pdfRows,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 118, 110], // Teal secondary header brand
        textColor: [255, 255, 255],
        fontSize: 9,
        fontStyle: 'bold'
      },
      bodyStyles: {
        fontSize: 8.5
      },
      columnStyles: {
        0: { cellWidth: 12 },
        4: { fontStyle: 'bold' }
      }
    });

    const fileSuffixMap = {
      all: 'Todos',
      converted: 'Convertidos',
      not_converted: 'No_Convertidos'
    };
    doc.save(`Esquema_Crecimiento_Organico_${selectedMonth.replace(' ', '_')}_${fileSuffixMap[exportType]}.pdf`);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 sm:space-y-10 pb-24 animate-fade-in px-1 sm:px-4">
      
      {/* HEADER HERO */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 pb-6 border-b border-slate-100">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="text-blue-600 animate-spin-slow shrink-0" size={24} />
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 uppercase italic tracking-tighter">Seguimiento Orgánico</h2>
          </div>
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
            Modelo de Growth Marketing de Estudio Coach • Objetivo Mensual de Prospección Directa
          </p>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 flex-wrap w-full md:w-auto">
          <div className="flex flex-wrap sm:flex-nowrap bg-slate-100 p-1.5 rounded-2xl shadow-inner w-full sm:w-auto gap-1 sm:gap-0">
            <button
              onClick={() => {
                setSelectedMonth('all');
                setSelectedIds([]);
              }}
              className={`flex-1 sm:flex-initial px-3 sm:px-5 py-2.5 sm:py-3 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-widest transition-all cursor-pointer ${selectedMonth === 'all' ? 'bg-[#0F172A] text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
            >
              Todo {activeQuarter} ✨
            </button>
            {monthsList.map(m => (
              <button
                key={m}
                onClick={() => {
                  setSelectedMonth(m);
                  setSelectedIds([]);
                }}
                className={`flex-1 sm:flex-initial px-3 sm:px-5 py-2.5 sm:py-3 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-widest transition-all cursor-pointer ${selectedMonth === m ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
              >
                {m.split(' ')[0]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowPrevYearModal(true)}
            className="flex items-center justify-center gap-2 px-4 py-3 sm:py-3.5 bg-white border border-slate-200 hover:border-blue-300 hover:bg-slate-50 text-slate-700 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer w-full sm:w-auto whitespace-nowrap shrink-0"
          >
            <History size={15} className="shrink-0 text-blue-600" /> Ver año {activeYear - 1}
          </button>

          <div className="relative w-full sm:w-auto" id="export-dropdown-container">
            <button
              onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
              className="flex items-center justify-center gap-2.5 px-5 sm:px-6 py-3 sm:py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-[0_8px_30px_rgb(59,130,246,0.2)] cursor-pointer w-full sm:w-auto"
            >
              <Download size={15} className="shrink-0" /> Exportar Listas
            </button>
            {exportDropdownOpen && (
              <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-[min(14rem,calc(100vw-2rem))] bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden divide-y divide-slate-100 py-1">
                <button
                  onClick={() => {
                    handleExportGrowthMarketingReport('all');
                    setExportDropdownOpen(false);
                  }}
                  className="w-full text-left px-4 py-3 text-[10px] font-black uppercase tracking-wider text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-all cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                  Todos ({currentMonthData.filter(i => !i.isTrash).length})
                </button>
                <button
                  onClick={() => {
                    handleExportGrowthMarketingReport('converted');
                    setExportDropdownOpen(false);
                  }}
                  className="w-full text-left px-4 py-3 text-[10px] font-black uppercase tracking-wider text-emerald-700 hover:bg-slate-50 flex items-center gap-2 transition-all cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  Convertidos ({
                    currentMonthData.filter(item => 
                      item.status === 'converted' || followers.some(f => f.username.toLowerCase() === item.username.toLowerCase() && f.totalScore > 0)
                    ).length
                  })
                </button>
                <button
                  onClick={() => {
                    handleExportGrowthMarketingReport('not_converted');
                    setExportDropdownOpen(false);
                  }}
                  className="w-full text-left px-4 py-3 text-[10px] font-black uppercase tracking-wider text-rose-700 hover:bg-slate-50 flex items-center gap-2 transition-all cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  No Convertidos ({
                    currentMonthData.filter(item => 
                      item.isTrash || followers.some(f => f.username.toLowerCase() === item.username.toLowerCase() && f.history?.some(h => h.type === 'no_follow'))
                    ).length
                  })
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ==================================================== */}
      {/* 1. SECCIÓN DE CARGA (TOP PRIORITY)                 */}
      {/* ==================================================== */}
      <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.04)] relative overflow-hidden">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 sm:mb-8 gap-4 border-b border-slate-50 pb-5 sm:pb-6">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-blue-600 bg-blue-50 px-3 py-1.5 rounded-full">Registro de Datos</span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-3 uppercase tracking-tight">Ingreso Rápido</h2>
          </div>
          <button
            onClick={() => setLoadMethod(loadMethod === 'individual' ? 'masiva' : 'individual')}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all cursor-pointer w-full sm:w-auto"
          >
            {loadMethod === 'individual' ? <><Users size={14} /> Carga en Masa 📦</> : <><UserCheck size={14} /> Carga Individual</>}
          </button>
        </div>

        {loadMethod === 'individual' ? (
          /* FORMULARIO INDIVIDUAL */
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
            <div className="md:col-span-4 space-y-2">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Nombre de Usuario (Instagram / Red)</label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ej: nahuel_realestate"
                  value={singleUsername}
                  onChange={(e) => setSingleUsername(e.target.value)}
                  className="w-full px-4 py-3.5 rounded-2xl border-2 border-slate-100 bg-slate-50/50 text-xs font-black text-slate-800 outline-none focus:border-blue-500 transition-all font-mono"
                />
              </div>
            </div>

            <div className="md:col-span-3 space-y-2">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Mes de Carga</label>
              <div className="flex bg-slate-100 p-1 rounded-xl w-full">
                {monthsList.map(m => (
                  <button
                    key={`load_${m}`}
                    onClick={() => setLoadMonth(m)}
                    className={`flex-1 py-2 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${loadMonth === m ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
                  >
                    {m.split(' ')[0].substring(0,3)}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-3 space-y-2">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Semana del Mes</label>
              <div className="flex bg-slate-100 p-1 rounded-xl w-full">
                {[1, 2, 3, 4].map(wk => (
                  <button
                    key={`wk_${wk}`}
                    onClick={() => setSelectedWeek(wk)}
                    className={`flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${selectedWeek === wk ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
                  >
                    W{wk}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-2 flex flex-col gap-2">
              <button
                onClick={() => handleAddSingleInteraction('+1')}
                disabled={!singleUsername.trim()}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-[9px] tracking-widest rounded-xl transition-all shadow-lg shadow-emerald-600/20 active:scale-95 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus size={14} /> +1 (Siguió)
              </button>
              <button
                onClick={() => handleAddSingleInteraction('-1')}
                disabled={!singleUsername.trim()}
                className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-black uppercase text-[9px] tracking-widest rounded-xl transition-all shadow-lg shadow-rose-600/20 active:scale-95 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 size={14} /> -1 (No siguió)
              </button>
              <button
                onClick={handleAddSingle}
                disabled={!singleUsername.trim()}
                className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-500 font-black uppercase text-[8px] tracking-widest rounded-lg transition-all active:scale-95 disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
              >
                Solo Grabar
              </button>
            </div>
          </div>
        ) : (
          /* FORMULARIO MASIVO */
          <div className="space-y-5 animate-fade-in">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-start">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Mes del Lote</label>
                  <div className="flex bg-slate-100 p-1 rounded-xl w-full">
                    {monthsList.map(m => (
                      <button
                        key={`bulk_${m}`}
                        onClick={() => setBulkMonth(m)}
                        className={`flex-1 py-2.5 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${bulkMonth === m ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
                      >
                        {m.split(' ')[0].substring(0,3)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Semana del Lote</label>
                  <div className="flex bg-slate-100 p-1 rounded-xl w-full">
                    {[1, 2, 3, 4].map(w => (
                      <button
                        key={`b_wk_${w}`}
                        onClick={() => setBulkWeek(w)}
                        className={`flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${bulkWeek === w ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
                      >
                        W{w}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-4 bg-amber-50/60 border border-amber-200/50 rounded-2xl text-[10.5px] text-amber-800 font-medium leading-relaxed mt-2">
                  <span className="font-black">💡 Instrucción:</span> Copia y pega un listado de cuentas de Instagram. Puedes separarlos por saltos de línea, comas o espacios. El sistema depurará automáticamente los duplicados ya existentes de tu base actual.
                </div>
              </div>

              <div className="md:col-span-3 space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Pegar Usuarios de Instagram</label>
                <textarea
                  placeholder="sofia.digital&#10;@roberto_coach&#10;mariamedina_marketing"
                  rows={4}
                  value={bulkTextInput}
                  onChange={(e) => {
                    setBulkTextInput(e.target.value);
                    if (verificationQueue.length > 0) setVerificationQueue([]);
                  }}
                  className="w-full p-4 rounded-xl border border-slate-200 font-mono text-xs bg-slate-50 focus:bg-white focus:border-teal-500 shadow-inner outline-none transition-all"
                />
              </div>
            </div>

            {verificationQueue.length === 0 ? (
              <div className="text-right">
                <button
                  type="button"
                  onClick={handleParseBulkText}
                  disabled={!bulkTextInput.trim()}
                  className="px-6 py-3.5 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-black uppercase tracking-widest rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 w-full sm:w-auto"
                >
                  Verificar Lote de Cuentas <ArrowRight size={14} />
                </button>
              </div>
            ) : (
              <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4 animate-fade-in">
                <div className="flex justify-between items-center pb-2 border-b border-slate-200 gap-2">
                  <span className="text-[10px] font-black uppercase text-slate-600 tracking-wider">Planificación de Lote • Listos {verificationQueue.filter(v => !v.isDuplicate).length} de {verificationQueue.length} perfiles</span>
                  <button 
                    onClick={() => setVerificationQueue([])}
                    className="text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-2">
                  {verificationQueue.map((item, id) => (
                    <div key={id} className="flex justify-between items-center p-2.5 bg-white rounded-xl border border-slate-100 text-[11px] gap-2">
                      <span className="font-extrabold text-slate-800 truncate">@{item.username}</span>
                      <div className="shrink-0">
                        {item.isDuplicate ? (
                          <span className="text-[8px] font-black bg-red-100 text-red-600 px-1.5 py-0.5 rounded uppercase">Duplicado</span>
                        ) : item.existsInDb ? (
                          <span className="text-[8px] font-black bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded uppercase">Convertirá Directo</span>
                        ) : (
                          <span className="text-[8px] font-black bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded uppercase">Sano</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setVerificationQueue([])}
                    className="px-5 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[9.5px] font-black uppercase tracking-wider rounded-xl cursor-pointer w-full sm:w-auto text-center"
                  >
                    Editar listado
                  </button>
                  <button
                    type="button"
                    onClick={handleCommitBulk}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[9.5px] font-black uppercase tracking-wider rounded-xl cursor-pointer flex items-center justify-center gap-1 w-full sm:w-auto"
                  >
                    <Check size={14} /> Confirmar & Grabar Lote
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ==================================================== */}
      {/* 2. DIRECTORIÓ / NUEVOS SEGUIDORES (ONLY LIST VIEW) */}
      {/* ==================================================== */}
      <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.04)] relative overflow-hidden space-y-6">
        
        {/* Header controllers */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100/60 pb-6 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
            <h3 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight flex items-center gap-2">
              <Award size={20} className="text-amber-500 shrink-0" /> Nuevos Seguidores
            </h3>
            <div className="flex bg-slate-100 p-1 rounded-xl w-fit">
              <button
                onClick={() => setViewMode('list')}
                className={`px-4 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${viewMode === 'list' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Activos
              </button>
              <button
                onClick={() => setViewMode('trash')}
                className={`px-4 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${viewMode === 'trash' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                <Trash2 size={12} /> Papelera
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial min-w-0">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={14} />
              <input
                type="text"
                placeholder="Buscar por usuario..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500 placeholder:text-slate-300 w-full sm:w-44 hover:bg-slate-100/50 sm:focus:w-56 transition-all shadow-inner"
              />
            </div>

            {selectedIds.length > 0 && (
              <button
                onClick={handleBulkDelete}
                className="flex items-center justify-center gap-1.5 bg-red-50 hover:bg-red-100 text-red-600 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider border border-red-100 cursor-pointer w-full sm:w-auto"
              >
                <Trash2 size={13} /> Eliminar ({selectedIds.length})
              </button>
            )}
          </div>
        </div>

        {/* Quick inline tabs filtration row */}
        <div className="flex flex-wrap gap-3 sm:gap-4 items-center text-[10px] bg-slate-50 p-3 rounded-2xl border border-slate-100 shadow-inner">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400 font-extrabold uppercase font-mono">Semana de Acción:</span>
            <div className="flex flex-wrap gap-1 ml-0 sm:ml-1.5">
              <button
                onClick={() => setActiveWeekFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${activeWeekFilter === 'all' ? 'bg-[#0F172A] text-white' : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/60'}`}
              >
                Cualquiera
              </button>
              {[1, 2, 3, 4].map(wk => (
                <button
                  key={wk}
                  onClick={() => setActiveWeekFilter(wk)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${activeWeekFilter === wk ? 'bg-[#0F172A] text-white' : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/60'}`}
                >
                  W{wk}
                </button>
              ))}
            </div>
          </div>

          <div className="hidden md:block text-slate-300 font-light">|</div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400 font-extrabold uppercase font-mono">Filtro Estado:</span>
            <div className="flex flex-wrap gap-1 ml-0 sm:ml-1.5">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${statusFilter === 'all' ? 'bg-blue-50 border border-blue-200 text-blue-700 shadow-xs' : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/60'}`}
              >
                Todos
              </button>
              <button
                onClick={() => setStatusFilter('pending')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${statusFilter === 'pending' ? 'bg-amber-50 border border-amber-200 text-amber-700 shadow-xs' : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/60'}`}
              >
                👤 Seguido (Pendiente)
              </button>
              <button
                onClick={() => setStatusFilter('converted')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${statusFilter === 'converted' ? 'bg-emerald-50 border border-emerald-250 text-emerald-800 shadow-xs' : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/60'}`}
              >
                ✨ Convertidos (Enlace)
              </button>
              <button
                onClick={() => setStatusFilter('not_converted')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${statusFilter === 'not_converted' ? 'bg-rose-50 border border-rose-200 text-rose-800 shadow-xs' : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/60'}`}
              >
                ❌ No Convertidos (-1)
              </button>
            </div>
          </div>
        </div>

        {/* Directory List Styled exactly as Ranking */}
        <div className="space-y-3">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest flex items-center gap-1.5 mb-4">
            <Star size={10} className="text-amber-500 animate-pulse" /> Directorio de Seguidores Seguidos
          </div>

          {filteredList.length > 0 ? (
            paginatedList.map((item, index) => {
              const globalIndex = (safePage - 1) * ITEMS_PER_PAGE + index;
              const match = followers.find(f => f.username.toLowerCase() === item.username.toLowerCase());
              const isConverted = match && match.totalScore > 0;
              const score = match ? match.totalScore : (item.isTrash ? -1 : 0);
              const interactionsCount = match && match.history ? match.history.length : (item.isTrash ? 1 : 0);

              return (
                <div key={item.id} className="bg-slate-50 border border-slate-100/60 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 hover:shadow-md transition-all">
                  <div className="flex items-center gap-3 w-full sm:w-auto sm:flex-1 min-w-0">
                    <div className={`w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center rounded-2xl text-base sm:text-lg font-black text-white shrink-0 shadow-inner ${
                        globalIndex === 0 ? 'bg-amber-400 shadow-amber-200' :
                        globalIndex === 1 ? 'bg-slate-400 shadow-slate-200' :
                        globalIndex === 2 ? 'bg-orange-700 shadow-orange-900/50' : 'bg-slate-200 text-slate-500 shadow-slate-100'
                      }`}>
                      {globalIndex + 1}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm sm:text-base font-black text-slate-800 flex items-center gap-1.5 truncate">
                        <span className="truncate">@{item.username}</span> {(isConverted || globalIndex < 3) && <Flame size={14} className="text-amber-500 text-opacity-80 shrink-0" />}
                      </h4>
                      <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-0.5 sm:mt-1 font-bold">
                         Semana {item.week} • {isConverted ? <span className="text-emerald-500">CONVERTIDO</span> : 'PENDIENTE'}
                      </p>
                    </div>
                    
                    <div className="text-right flex flex-col items-end shrink-0">
                      <p className="text-lg sm:text-xl font-black text-blue-600 font-mono tracking-tight">{score} <span className="text-[10px] text-slate-400">pts</span></p>
                      <p className="text-[9px] text-slate-400 font-extrabold uppercase mt-0.5 tracking-wider">{interactionsCount} registradas</p>
                    </div>
                  </div>

                  <div className="pt-2 sm:pt-0 sm:pl-4 border-t sm:border-t-0 sm:border-l border-slate-200 flex items-center justify-end gap-2 w-full sm:w-auto shrink-0">
                    {viewMode === 'list' ? (
                      <>
                        <div className="flex items-center gap-1.5 sm:mr-2">
                          <button
                            onClick={() => {
                              handleQuickInteractionConvert(item, 'started_following');
                              toast.info(`@${item.username} marcado como +1 (Empezó a seguir)`);
                            }}
                            className="w-10 h-10 flex items-center justify-center bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-xl hover:bg-emerald-600 hover:text-white transition-all shadow-sm group"
                            title="Empezó a seguir (+1)"
                          >
                            <span className="font-black text-sm group-hover:scale-110 transition-transform">+1</span>
                          </button>
                          <button
                            onClick={() => {
                              onAddInteraction(item.username, 'no_follow');
                              onUpdateOrganicFollowTrash(item.id, true);
                              toast.info(`@${item.username} movido a la papelera (-1)`);
                            }}
                            className="w-10 h-10 flex items-center justify-center bg-rose-50 text-rose-600 border border-rose-100 rounded-xl hover:bg-rose-600 hover:text-white transition-all shadow-sm group"
                            title="No nos siguió (-1)"
                          >
                            <span className="font-black text-sm group-hover:scale-110 transition-transform">-1</span>
                          </button>
                        </div>
                        <button
                          onClick={() => setSelectedOrganicProfile(item)}
                          className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-blue-500 hover:border-blue-200 shadow-sm transition-all cursor-pointer"
                        >
                          <Eye size={14} />
                        </button>
                      </>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            onUpdateOrganicFollowTrash(item.id, false);
                            toast.success(`@${item.username} recuperado de la papelera`);
                          }}
                          className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 text-blue-600 border border-blue-100 rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-blue-600 hover:text-white transition-all shadow-sm"
                        >
                          <ArrowRight size={12} className="rotate-180" /> Recuperar
                        </button>
                        {confirmPermanentDeleteId === item.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteOrganicFollow(item.id);
                                setConfirmPermanentDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 bg-red-600 text-white rounded-xl text-[9px] font-black uppercase tracking-wider cursor-pointer"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmPermanentDeleteId(null)}
                              className="px-2.5 py-1.5 bg-slate-200 text-slate-700 rounded-xl text-[9px] font-bold uppercase cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmPermanentDeleteId(item.id)}
                            className="p-2 bg-red-50 text-red-600 border border-red-100 rounded-xl hover:bg-red-600 hover:text-white transition-all shadow-sm cursor-pointer"
                            title="Eliminar permanentemente"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="text-center py-14 text-slate-400 font-medium bg-slate-50 rounded-2xl border border-slate-100 border-dashed">
               <HelpCircle className="mx-auto text-slate-300 mb-2" size={32} />
               No hay nuevos seguidores registrados con los filtros seleccionados.
            </div>
          )}

          <PaginationControls
            currentPage={safePage}
            totalItems={filteredList.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            itemLabel="personas"
          />
        </div>
      </div>

      {/* ==================================================== */}
      {/* 3. INDICADORES DE RENDIMIENTO (KPI GRID)           */}
      {/* ==================================================== */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 px-1">
          <TrendingUp className="text-blue-600" size={18} />
          <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">Indicadores de Rendimiento y Campañas</h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          
          {/* Metric 1: Quarterly Goal */}
          <div className="p-6 bg-white border border-slate-100 rounded-[28px] shadow-sm flex flex-col justify-between relative overflow-hidden transition-all hover:shadow-md">
            <div className="absolute top-4 right-4 text-blue-100 shrink-0">
              <Target size={30} />
            </div>
            <div className="space-y-1">
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Meta Trimestral de Prospección</p>
              <h4 className="text-3xl font-black text-slate-900">{stats.total} <span className="text-sm font-bold text-slate-300">/ {stats.goal}</span></h4>
            </div>
            <div className="mt-4">
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div className="bg-blue-500 h-full transition-all duration-500" style={{ width: `${stats.quarterlyPercent}%` }} />
              </div>
              <div className="flex justify-between items-center mt-1.5 ">
                <p className="text-[9.5px] text-blue-600 font-extrabold uppercase">{stats.quarterlyPercent}% meta {activeQuarter}</p>
                <span className="text-[8px] bg-blue-50 text-blue-400 px-2 py-0.5 rounded-full font-black uppercase tracking-widest">{activeQuarter}</span>
              </div>
            </div>
          </div>

          {/* Metric 2: Converted */}
          <div className="p-6 bg-white border border-slate-100 rounded-[28px] shadow-sm flex flex-col justify-between relative overflow-hidden transition-all hover:shadow-md border-l-4 border-l-emerald-500">
            <div className="absolute top-4 right-4 text-emerald-100 shrink-0">
              <Flame size={30} />
            </div>
            <div className="space-y-1">
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest font-mono">Conversiones Ganadas</p>
              <h4 className="text-3xl font-black text-emerald-600">{stats.convertedCount} <span className="text-xs font-bold text-slate-400 uppercase">perfiles</span></h4>
            </div>
            <p className="text-[9.5px] text-slate-400 font-bold mt-4 uppercase">
              Interactuaron directamente o respondieron activamente los mensajes.
            </p>
          </div>

          {/* Metric 3: Conversion Rate */}
          <div className="p-6 bg-white border border-slate-100 rounded-[28px] shadow-sm flex flex-col justify-between relative overflow-hidden transition-all hover:shadow-md">
            <div className="absolute top-4 right-4 text-amber-100 shrink-0">
              <Award size={30} />
            </div>
            <div className="space-y-1">
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Tasa de Conversión</p>
              <h4 className="text-3xl font-black text-amber-500">{stats.conversionRate}%</h4>
            </div>
            <p className="text-[9.5px] text-slate-400 font-bold mt-4 uppercase">
              Porcentaje total de contactos con cercanía ganada respecto a lo seguido.
            </p>
          </div>

          {/* Metric 4: Weekly Performance Status + Week Completion */}
          <div className="p-6 bg-[#0F172A] text-white rounded-[28px] shadow-md flex flex-col justify-between transition-all hover:scale-[1.01] hover:shadow-xl">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[8px] font-black text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2.5 py-1 rounded-full uppercase tracking-widest">
                  Check Semanal
                </span>
                <span className="text-[9px] font-black text-slate-300 uppercase">
                  {loadMonth.split(' ')[0]} · W{selectedWeek}
                </span>
              </div>
              <p className="text-[12px] font-bold text-slate-300 mt-1">Objetivo Semanal de Calentamiento:</p>
              <p className="text-xl font-black text-blue-300">25 Perfiles por Semana</p>
              {(() => {
                const weekCount = organicFollows.filter(
                  (o) => o.month === loadMonth && o.week === selectedWeek && !o.isTrash
                ).length;
                const weekKey = `${loadMonth}__W${selectedWeek}`;
                const isAlreadyNotified = completedWeeks.includes(weekKey) || weekCount >= 25;
                return (
                  <div className="pt-2 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-300">
                      <span>Progreso W{selectedWeek}: {weekCount} / 25</span>
                      {isAlreadyNotified && (
                        <span className="text-emerald-400 font-black uppercase text-[9px]">✓ Lista</span>
                      )}
                    </div>
                    {onCompleteWeek && (
                      <button
                        type="button"
                        disabled={completingWeekKey === weekKey || isAlreadyNotified}
                        onClick={async () => {
                          setCompletingWeekKey(weekKey);
                          try {
                            await onCompleteWeek(loadMonth, selectedWeek, weekCount);
                          } finally {
                            setCompletingWeekKey(null);
                          }
                        }}
                        className={`w-full py-2 px-3 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                          isAlreadyNotified
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                            : 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                        }`}
                      >
                        <CheckCircle2 size={12} />
                        {isAlreadyNotified
                          ? `Semana W${selectedWeek} Notificada`
                          : completingWeekKey === weekKey
                            ? 'Notificando...'
                            : `Marcar Semana W${selectedWeek} Terminada`}
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

        </div>
      </div>

       {/* ==================================================== */}
      {/* 4. DESGLOSE DE OBJETIVOS (MONTHLY PROGRESS TILES)     */}
      {/* ==================================================== */}
      <div className="bg-slate-50 border border-slate-150 p-7 rounded-[34px] space-y-4">
        <div className="flex items-center gap-1.5 border-b border-slate-200 pb-2">
          <CheckCircle2 size={16} className="text-blue-600" />
          <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Desglose de Objetivos por Mes del Trimestre ({activeQuarter})</h4>
        </div>
        <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider leading-relaxed">
         Visualización del progreso mensual dentro del trimestre. Cada bloque representa la salud de captación del mes correspondiente.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {stats.monthlyStats.map(stat => {
            const isCompleted = stat.total >= stat.goal;
            const percentLoaded = stat.percent;

            // Compute background and text dynamically
            let tileStyle = "bg-white text-slate-900 border-slate-205/80 shadow-sm";
            if (stat.total > 0) {
              if (percentLoaded < 30) {
                tileStyle = "bg-emerald-50/20 text-slate-900 border-emerald-100/60 shadow-sm";
              } else if (percentLoaded < 60) {
                tileStyle = "bg-emerald-50/60 text-slate-900 border-emerald-200/80 shadow-sm";
              } else if (percentLoaded < 100) {
                tileStyle = "bg-emerald-100 text-emerald-950 border-emerald-350 shadow-sm";
              } else {
                tileStyle = "bg-emerald-600 text-white border-emerald-700 shadow-xl shadow-emerald-550/15";
              }
            }

            return (
              <div 
                key={stat.month} 
                className={`p-6 rounded-[32px] flex flex-col justify-between gap-6 border transition-all duration-300 relative overflow-hidden h-40 ${tileStyle}`}
              >
                {isCompleted && (
                  <div className="absolute top-4 right-4 flex w-6 h-6 bg-emerald-500 rounded-full items-center justify-center text-white text-[10px] font-black border-2 border-white">
                    ✓
                  </div>
                )}
                <div>
                  <h5 className={`text-[11px] font-black uppercase tracking-widest ${percentLoaded >= 100 ? 'text-emerald-100' : 'text-slate-500'}`}>
                    {stat.month}
                  </h5>
                  <p className="text-3xl font-black mt-2">
                    {stat.total} <span className={`text-[12px] font-bold ${percentLoaded >= 100 ? 'text-emerald-150' : 'text-slate-400'}`}>/ {stat.goal}</span>
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="w-full bg-slate-100/70 h-2 rounded-full overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-500 ${percentLoaded >= 105 ? 'bg-white' : 'bg-emerald-500'}`} 
                      style={{ width: `${stat.percent}%` }} 
                    />
                  </div>
                  <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest">
                    <span className={percentLoaded >= 100 ? 'text-emerald-100' : 'text-slate-400'}>
                      {stat.percent}% Objetivo
                    </span>
                    {stat.converted > 0 && (
                      <span className={percentLoaded >= 100 ? 'text-teal-200 font-black' : 'text-emerald-600'}>
                        🔥 {stat.converted} Conectados
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* TIMELINE PROFILE FEED DETAILS MODAL */}
      <AnimatePresence>
        {selectedOrganicProfile && (
          <div className="fixed inset-0 z-50 bg-[#0F172A]/80 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-sm">
            <motion.div
              className="bg-white rounded-3xl sm:rounded-[40px] w-full max-w-lg max-h-[92dvh] overflow-y-auto flex flex-col shadow-2xl border border-slate-100"
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
            >
              {/* Profile Card Header */}
              <div className="bg-[#0F172A] text-white p-5 sm:p-8 relative overflow-hidden shrink-0">
                <button
                  onClick={() => setSelectedOrganicProfile(null)}
                  className="absolute top-4 right-4 sm:top-6 sm:right-6 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
                >
                  <X size={16} />
                </button>

                <div className="flex items-center gap-3 sm:gap-4 pr-8">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-blue-600 flex items-center justify-center text-white text-xl sm:text-2xl font-black italic shadow-inner shrink-0">
                    @{selectedOrganicProfile.username.substring(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-black flex items-center gap-1.5 truncate">
                      <span className="truncate">@{selectedOrganicProfile.username}</span>
                      {selectedProfileFollower && selectedProfileFollower.totalScore >= 30 && <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0">VIP</span>}
                    </h3>
                    <p className="text-[10px] text-slate-400 mt-1 uppercase font-bold tracking-widest">
                      Puntaje Registrado: <span className="text-blue-400 font-extrabold">{selectedProfileFollower ? selectedProfileFollower.totalScore : 0} pts</span>
                    </p>
                  </div>
                </div>

                {/* Subtitle Badge Info */}
                <div className="flex flex-wrap gap-3 sm:gap-4 mt-5 sm:mt-6">
                  <div className="flex-1 min-w-[120px] bg-white/5 border border-white/10 p-3 rounded-xl text-center">
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Última interacción</p>
                    <p className="text-xs font-black mt-1 text-blue-300">
                      {selectedProfileFollower?.lastInteractionDate ? new Date(selectedProfileFollower.lastInteractionDate).toLocaleDateString() : 'Nunca'}
                    </p>
                  </div>
                  <div className="flex-1 min-w-[120px] bg-white/5 border border-white/10 p-3 rounded-xl text-center">
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Historial Total</p>
                    <p className="text-xs font-black mt-1 text-amber-300">
                      {selectedProfileFollower?.history ? selectedProfileFollower.history.length : 0} acciones
                    </p>
                  </div>
                </div>
              </div>

              {/* ACTION ENTRY: Add Interaction */}
              <div className="px-4 sm:px-8 pt-5 sm:pt-6 pb-4 bg-white border-b border-slate-100 shrink-0">
                <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest mb-3">Registrar Acción Manual</h4>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={modalInteractionType}
                    onChange={(e) => setModalInteractionType(e.target.value as InteractionType)}
                    className="flex-1 min-w-0 px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-bold outline-none focus:border-blue-500 shadow-inner cursor-pointer"
                  >
                    <option value="phoneShare">📞 Compartió Teléfono (+30 pts)</option>
                    <option value="service_inquiry">❓ Consultó Servicio (+20 pts)</option>
                    <option value="dm">✉️ Mensaje DM (+10 pts)</option>
                    <option value="responded_welcome">👋 Respondió Bienvenida (+10 pts)</option>
                    <option value="comment">💬 Comentó (+5 pts)</option>
                    <option value="engagement">🔥 Interacción / Voto (+5 pts)</option>
                    <option value="storyReaction">💖 Reaccionó (+2 pts)</option>
                    <option value="storyView">👀 Vio Historias (+1 pt)</option>
                  </select>
                  <button
                    onClick={handleManualInteractionInModal}
                    className="px-4 py-2.5 sm:py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer shadow-[0_4px_14px_0_rgb(59,130,246,0.39)] flex items-center justify-center gap-1.5 w-full sm:w-auto shrink-0"
                  >
                    <Plus size={14} /> <span className="sm:hidden">Agregar Acción</span>
                  </button>
                </div>
              </div>

              {/* History Timeline feed list of actions */}
              <div className="px-4 sm:px-8 py-5 sm:py-6 max-h-[250px] overflow-y-auto space-y-4 bg-slate-50/70">
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest border-b border-slate-100 pb-2 flex items-center gap-1.5">
                  <Flame size={12} className="text-amber-500" /> Historial de Engagement de @{selectedOrganicProfile.username}
                </h4>

                <div className="relative border-l border-slate-200 pl-5 space-y-4 ml-2">
                  {selectedProfileFollower?.history && selectedProfileFollower.history.length > 0 ? (
                    [...selectedProfileFollower.history]
                      .sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                      .map((item) => {
                        const styleDesc = getStyleAndMeta(item.type);
                        return (
                          <div key={item.id} className="relative">
                            <span className="absolute -left-[26px] top-0 bg-white border border-slate-200 rounded-full w-[11px] h-[11px]" />
                            <div className="flex gap-3">
                              <div className={`p-2 rounded-xl border flex shrink-0 items-center justify-center ${styleDesc.bg} ${styleDesc.border} ${styleDesc.text}`}>
                                {styleDesc.icon}
                              </div>
                              <div>
                                <p className="text-[10px] font-black text-slate-800 flex items-center gap-2">
                                  {styleDesc.label} 
                                  <span className={`text-[8px] px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider ${styleDesc.bg} ${styleDesc.text}`}>
                                    {styleDesc.pts}
                                  </span>
                                </p>
                                <p className="text-[9px] text-slate-400 font-bold mt-1 uppercase tracking-widest font-mono">
                                  {new Date(item.timestamp).toLocaleString()}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })
                  ) : (
                    <p className="text-xs text-slate-400 font-medium py-3">No hay interacciones detectadas ni ingresadas todavía.</p>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <PreviousYearAudienceModal
        isOpen={showPrevYearModal}
        onClose={() => setShowPrevYearModal(false)}
        previousYear={activeYear - 1}
        activeClientId={activeClientId}
        activeClientName={activeClientName}
      />

    </div>
  );
};
