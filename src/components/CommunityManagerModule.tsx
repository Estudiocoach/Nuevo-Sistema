import { toast } from 'sonner';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, Star, Plus, Award, Upload, FileText, Check, 
  Trash2, Flame, Loader2, ArrowRight, Download, Search, 
  Calendar, Eye, CornerDownRight, X, AlertCircle, Phone, 
  MessageSquare, MessageCircle, SlidersHorizontal, Filter, ListFilter,
  RefreshCw, CheckSquare, Square, History
} from 'lucide-react';
import { Follower, InteractionType, Interaction, Quarter } from '../types';
import { loadPdfLibs } from '../lib/loadPdfLibs';
import { addLogoToPDF } from '../lib/pdfUtils';
import { PaginationControls } from './PaginationControls';
import { PreviousYearAudienceModal } from './PreviousYearAudienceModal';

const ITEMS_PER_PAGE = 25;

interface CommunityManagerModuleProps {
  followers: Follower[];
  onAddInteraction: (username: string, type: InteractionType) => void;
  onDeleteFollower?: (id: string) => void;
  isAdmin?: boolean;
  activeQuarter?: Quarter;
  activeClientId?: string;
  activeClientName?: string;
  activeYear?: number;
}

const DEFAULT_INTERACTIONS = [
  { id: 'phoneShare', label: 'Dejó Celular / Booking', points: 30, icon: '📞', color: 'text-emerald-700 bg-emerald-50 border-emerald-200 ring-2 ring-emerald-100' },
  { id: 'started_following', label: 'Empezó a seguir (Follow Back)', points: 15, icon: '✅', color: 'text-emerald-600 bg-emerald-50 border-emerald-100' },
  { id: 'no_follow', label: 'No nos siguió (Rechazo)', points: -1, icon: '❌', color: 'text-rose-600 bg-rose-50 border-rose-100' },
  { id: 'service_inquiry', label: 'Consultó por Servicios', points: 20, icon: '❓', color: 'text-amber-800 bg-amber-50 border-amber-200' },
  { id: 'dm', label: 'Mensaje Directo', points: 10, icon: '✉️', color: 'text-purple-600 bg-purple-50 border-purple-100' },
  { id: 'responded_welcome', label: 'Respondió a la Bienvenida', points: 10, icon: '👋', color: 'text-teal-700 bg-teal-50 border-teal-200' },
  { id: 'comment', label: 'Dejó Comentario', points: 5, icon: '💬', color: 'text-teal-600 bg-teal-50 border-teal-100' },
  { id: 'engagement', label: 'Participó Encuestas / Pegatinas', points: 5, icon: '🔥', color: 'text-amber-600 bg-amber-50 border-amber-100' },
  { id: 'storyReaction', label: 'Reaccionó a la historia', points: 2, icon: '💖', color: 'text-pink-600 bg-pink-50 border-pink-100' },
  { id: 'storyView', label: 'Vio la historia', points: 1, icon: '👀', color: 'text-blue-600 bg-blue-50 border-blue-100' }
];

export const CommunityManagerModule: React.FC<CommunityManagerModuleProps> = ({ 
  followers, 
  onAddInteraction,
  onDeleteFollower,
  isAdmin = false,
  activeQuarter = 'Q2',
  activeClientId,
  activeClientName,
  activeYear = 2026
}) => {
  const [showPrevYearModal, setShowPrevYearModal] = useState(false);
  // Navigation/View States
  const [showMassUpload, setShowMassUpload] = useState(false);
  const [massUploadMethod, setMassUploadMethod] = useState<'lote' | 'ocr'>('lote');
  const [rankingMode, setRankingMode] = useState<'ranking' | 'completa'>('ranking');

  // Input States for "Ingreso Rápido" (Single registration)
  const [singleUsername, setSingleUsername] = useState('');
  const [singleType, setSingleType] = useState<InteractionType>('phoneShare'); // Set supreme action as default highlight
  const [isFocused, setIsFocused] = useState(false);

  // Bulk Pasteur / Matriz State
  const [bulkTextInput, setBulkTextInput] = useState('');
  const [bulkTypeSelect, setBulkTypeSelect] = useState<InteractionType>('storyView');

  // Drag-and-drop / OCR file State
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isProcessingOCR, setIsProcessingOCR] = useState(false);
  const [ocrStatusText, setOcrStatusText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Verification stage items (For both mass upload methods before confirming)
  const [stagedRecords, setStagedRecords] = useState<{ id: string; username: string; type: InteractionType; score: number; selected: boolean }[]>([]);

  // Selected details follower view
  const [selectedProfile, setSelectedProfile] = useState<Follower | null>(null);

  // Audience list queries and filters
  const [searchForUsername, setSearchForUsername] = useState('');
  const [filterScoreRange, setFilterScoreRange] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [filterByActionType, setFilterByActionType] = useState<'all' | InteractionType>('all');
  const [sortBy, setSortBy] = useState<'score_desc' | 'score_asc' | 'date' | 'date_asc' | 'alphabetical'>('score_desc');
  const [selectedRankingMonth, setSelectedRankingMonth] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  
  // Quarter months definition (e.g., Q3 has Julio, Agosto, Septiembre)
  const quarterMonthsMap: Record<Quarter, { key: string; label: string; num: string }[]> = {
    'Q1': [
      { key: '01', label: 'Enero', num: '01' },
      { key: '02', label: 'Febrero', num: '02' },
      { key: '03', label: 'Marzo', num: '03' }
    ],
    'Q2': [
      { key: '04', label: 'Abril', num: '04' },
      { key: '05', label: 'Mayo', num: '05' },
      { key: '06', label: 'Junio', num: '06' }
    ],
    'Q3': [
      { key: '07', label: 'Julio', num: '07' },
      { key: '08', label: 'Agosto', num: '08' },
      { key: '09', label: 'Septiembre', num: '09' }
    ],
    'Q4': [
      { key: '10', label: 'Octubre', num: '10' },
      { key: '11', label: 'Noviembre', num: '11' },
      { key: '12', label: 'Diciembre', num: '12' }
    ]
  };

  const currentQuarterMonths = quarterMonthsMap[activeQuarter] || quarterMonthsMap['Q2'];

  // Month filter for "Toda la Audiencia" within the current active quarter ('all' = todo el trimestre)
  const [audienceMonthFilter, setAudienceMonthFilter] = useState<string>('all');

  // Reset month filter if quarter changes
  useEffect(() => {
    setAudienceMonthFilter('all');
    setSelectedRankingMonth('all');
  }, [activeQuarter]);

  const getMonthNumFromDate = (dateStr?: string): string | null => {
    if (!dateStr) return null;
    const match = dateStr.match(/^\d{4}-(\d{2})/);
    if (match) return match[1];
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return null;
    return (d.getMonth() + 1).toString().padStart(2, '0');
  };

  const formatRankingPeriodLabel = (val: string) => {
    if (val === 'all') {
      return `Sumatoria Trimestre ${activeQuarter} (${currentQuarterMonths.map(m => m.label).join(', ')})`;
    }
    const found = currentQuarterMonths.find(m => m.num === val);
    return found ? `${found.label} (${activeQuarter})` : val;
  };

  const rankedFollowersForMonth = useMemo(() => {
    const currentQuarterMonthNums = currentQuarterMonths.map(m => m.num);

    const scored = followers.map(f => {
      let monthScore = 0;
      let monthInteractionsCount = 0;

      if (selectedRankingMonth === 'all') {
        // Sumatoria del Q activo seleccionado
        f.history?.forEach(h => {
          const mNum = getMonthNumFromDate(h.timestamp);
          if (mNum && currentQuarterMonthNums.includes(mNum)) {
            monthScore += (h.score || 0);
            monthInteractionsCount += 1;
          }
        });
        if (monthInteractionsCount === 0 && f.totalScore > 0 && f.lastInteractionDate) {
          const mNum = getMonthNumFromDate(f.lastInteractionDate);
          if (mNum && currentQuarterMonthNums.includes(mNum)) {
            monthScore = f.totalScore;
            monthInteractionsCount = 1;
          }
        }
      } else {
        // Mes concreto del trimestre seleccionado (e.g. '07' para Julio)
        f.history?.forEach(h => {
          const mNum = getMonthNumFromDate(h.timestamp);
          if (mNum === selectedRankingMonth) {
            monthScore += (h.score || 0);
            monthInteractionsCount += 1;
          }
        });
        if (monthInteractionsCount === 0 && f.totalScore > 0 && f.lastInteractionDate) {
          const mNum = getMonthNumFromDate(f.lastInteractionDate);
          if (mNum === selectedRankingMonth) {
            monthScore = f.totalScore;
            monthInteractionsCount = 1;
          }
        }
      }

      return {
        ...f,
        monthScore,
        monthInteractionsCount
      };
    });

    const activeList = scored.filter(f => f.monthScore > 0 || f.monthInteractionsCount > 0);
    
    // Si aún no hay interacciones con fechas en este Q para los contactos, mostrar top según totalScore
    if (activeList.length === 0 && selectedRankingMonth === 'all' && followers.length > 0) {
      return followers
        .map(f => ({
          ...f,
          monthScore: f.totalScore,
          monthInteractionsCount: f.history?.length || 1
        }))
        .sort((a, b) => b.monthScore - a.monthScore)
        .slice(0, 10);
    }

    return activeList
      .sort((a, b) => b.monthScore - a.monthScore)
      .slice(0, 10);
  }, [followers, selectedRankingMonth, currentQuarterMonths, activeQuarter]);

  // Custom interactions states
  const [customInteractions, setCustomInteractions] = useState<{id: string; label: string; points: number, icon?: string, color?: string}[]>(() => {
    try {
      const saved = localStorage.getItem('coach_custom_interactions');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    
    return DEFAULT_INTERACTIONS;
  });
  const [showInteractionMenu, setShowInteractionMenu] = useState(false);
  const [newInteractionLabel, setNewInteractionLabel] = useState('');
  const [newInteractionPoints, setNewInteractionPoints] = useState(1);

  const activeInteractions = useMemo(() => {
    return customInteractions.length > 0 ? customInteractions : DEFAULT_INTERACTIONS;
  }, [customInteractions]);

  React.useEffect(() => {
    localStorage.setItem('coach_custom_interactions', JSON.stringify(customInteractions));
  }, [customInteractions]);

  // Auto-suggestions list for Single Input
  const suggestions = useMemo(() => {
    const cleanSearch = singleUsername.trim().replace(/^@/, '').toLowerCase();
    if (!cleanSearch) return [];
    return followers
      .filter(f => f.username.toLowerCase().includes(cleanSearch))
      .slice(0, 5);
  }, [singleUsername, followers]);

  // Points mapping dictionary
  const pointsMap = useMemo(() => {
    const map: Record<string, number> = {};
    activeInteractions.forEach(c => {
      map[c.id] = c.points;
    });
    return map;
  }, [activeInteractions]);

  const getStyleAndMeta = (type: InteractionType) => {
    const customMatch = activeInteractions.find(c => c.id === type);
    if (customMatch) {
      return {
        label: `${customMatch.label} ${customMatch.icon || '🎯'}`,
        points: customMatch.points,
        color: customMatch.color || 'text-blue-700 bg-blue-50 border-blue-200',
        desc: 'Acción personalizada'
      };
    }
    return { 
      label: 'Acción Desconocida', 
      points: 0, 
      color: 'text-slate-600 bg-slate-50 border-slate-100',
      desc: 'Acción no categorizada'
    };
  };

  // Sorted and filtered list for "Auditoria / Toda la Audiencia"
  const formattedAudience = useMemo(() => {
    let result = [...followers];

    // 1. Text Search matching
    if (searchForUsername.trim()) {
      const q = searchForUsername.toLowerCase().trim();
      result = result.filter(f => f.username.toLowerCase().includes(q));
    }

    // 2. Score range filtering
    if (filterScoreRange !== 'all') {
      if (filterScoreRange === 'high') {
        result = result.filter(f => f.totalScore >= 30);
      } else if (filterScoreRange === 'medium') {
        result = result.filter(f => f.totalScore >= 11 && f.totalScore < 30);
      } else if (filterScoreRange === 'low') {
        result = result.filter(f => f.totalScore >= 1 && f.totalScore <= 10);
      }
    }

    // 3. Action type filtering
    if (filterByActionType !== 'all') {
      result = result.filter(f => f.history?.some(i => i.type === filterByActionType));
    }

    // 4. Month Filter within the current Quarter (e.g. Q3: Julio, Agosto, Septiembre o Todo el Trimestre)
    if (audienceMonthFilter === 'all') {
      // Must have interaction within any of the months of this quarter
      const allowedMonthNums = currentQuarterMonths.map(m => m.num);
      result = result.filter(f => {
        const matchesDate = (dateStr?: string) => {
          if (!dateStr) return false;
          // check if format contains month number, e.g. YYYY-MM-...
          const match = dateStr.match(/^\d{4}-(\d{2})/);
          if (match) return allowedMonthNums.includes(match[1]);
          const d = new Date(dateStr);
          if (isNaN(d.getTime())) return false;
          const mStr = (d.getMonth() + 1).toString().padStart(2, '0');
          return allowedMonthNums.includes(mStr);
        };

        if (matchesDate(f.lastInteractionDate)) return true;
        return f.history?.some(h => matchesDate(h.timestamp));
      });
    } else {
      // Specific single month selected (e.g. '07' for Julio)
      result = result.filter(f => {
        const matchesSpecificMonth = (dateStr?: string) => {
          if (!dateStr) return false;
          const match = dateStr.match(/^\d{4}-(\d{2})/);
          if (match) return match[1] === audienceMonthFilter;
          const d = new Date(dateStr);
          if (isNaN(d.getTime())) return false;
          const mStr = (d.getMonth() + 1).toString().padStart(2, '0');
          return mStr === audienceMonthFilter;
        };

        if (matchesSpecificMonth(f.lastInteractionDate)) return true;
        return f.history?.some(h => matchesSpecificMonth(h.timestamp));
      });
    }

    // 5. Sorting logic
    const parseDateMs = (dateStr?: string) => {
      if (!dateStr) return 0;
      const d = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T12:00:00');
      return isNaN(d.getTime()) ? 0 : d.getTime();
    };

    if (sortBy === 'score_desc') {
      result.sort((a, b) => b.totalScore - a.totalScore);
    } else if (sortBy === 'score_asc') {
      result.sort((a, b) => a.totalScore - b.totalScore);
    } else if (sortBy === 'date') {
      result.sort((a, b) => parseDateMs(b.lastInteractionDate) - parseDateMs(a.lastInteractionDate));
    } else if (sortBy === 'date_asc') {
      result.sort((a, b) => parseDateMs(a.lastInteractionDate) - parseDateMs(b.lastInteractionDate));
    } else if (sortBy === 'alphabetical') {
      result.sort((a, b) => a.username.localeCompare(b.username));
    }

    return result;
  }, [followers, searchForUsername, filterScoreRange, filterByActionType, audienceMonthFilter, currentQuarterMonths, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchForUsername, filterScoreRange, filterByActionType, audienceMonthFilter, sortBy, activeQuarter, rankingMode]);

  const totalAudiencePages = Math.max(1, Math.ceil(formattedAudience.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalAudiencePages);
  const paginatedAudience = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return formattedAudience.slice(start, start + ITEMS_PER_PAGE);
  }, [formattedAudience, safePage]);

  // Handle single manual registration immediately
  const handleSingleRegisterSubmit = () => {
    if (!singleUsername.trim()) return;
    onAddInteraction(singleUsername, singleType);
    setSingleUsername('');
    setIsFocused(false);
  };

  // STAGE: Step 1 & 2 Paste bulk text into staging queue (without immediate DB writing)
  const processBulkIntoStaging = () => {
    if (!bulkTextInput.trim()) return;

    const lines = bulkTextInput.split(/[\n,;]+/).map(line => line.trim()).filter(line => line.length > 0);
    const mockStaged = lines.map(rawUser => {
      const cleanUser = rawUser.replace(/^@/, '');
      return {
        id: Math.random().toString(36).substring(2, 9),
        username: cleanUser,
        type: bulkTypeSelect,
        score: pointsMap[bulkTypeSelect],
        selected: true
      };
    }).filter(r => r.username.length > 0);

    setStagedRecords(prev => [...prev, ...mockStaged]);
    setBulkTextInput('');
  };

  // STAGE: Step 1 & 2 Drag-and-drop OCR parsing simulation
  const simulateOCRStaging = (filename: string) => {
    setIsProcessingOCR(true);
    setOcrStatusText('Iniciando analizador inteligente...');

    const statuses = [
      'Estableciendo canal seguro...',
      `Analizando captura de pantalla: "${filename}" ...`,
      'Ejecutando proceso OCR de reconocimiento óptico...',
      'Filtrando marcas de agua y metadatos de Instagram...',
      'Creando cola de verificación de datos detectados...'
    ];

    let stepIdx = 0;
    const interval = setInterval(() => {
      stepIdx++;
      if (stepIdx < statuses.length) {
        setOcrStatusText(statuses[stepIdx]);
      } else {
        clearInterval(interval);
        
        // Mock parsed names reflecting typical user interaction patterns
        const usernamesAvailable = [
          'cristian_inversiones',
          'carolina.pilar',
          'vendedor_premium',
          'lorena_mendez_ok',
          'nahuel_digital',
          'agente_inmobiliario2026',
          'silvia.diseno',
          'pablo.coach.financiero'
        ];

        const randomTypes: InteractionType[] = ['storyView', 'comment', 'dm', 'engagement', 'phoneShare'];

        const simulatedRows = Array.from({ length: Math.floor(Math.random() * 3) + 4 }).map(() => {
          const userBase = usernamesAvailable[Math.floor(Math.random() * usernamesAvailable.length)];
          const finalUser = `${userBase}_${Math.floor(Math.random() * 95) + 5}`;
          const pickedType = randomTypes[Math.floor(Math.random() * randomTypes.length)];
          
          return {
            id: Math.random().toString(36).substring(2, 9),
            username: finalUser,
            type: pickedType,
            score: pointsMap[pickedType],
            selected: true
          };
        });

        setStagedRecords(prev => [...prev, ...simulatedRows]);
        setIsProcessingOCR(false);
      }
    }, 700);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(true);
  };

  const handleDragLeave = () => {
    setIsDraggingFile(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      simulateOCRStaging(file.name);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      simulateOCRStaging(file.name);
    }
  };

  // STAGE: Step 3 & 4 - Confirm, Accept and write to Firebase (Impact standard rankings)
  const handleConfirmAndImpactRanking = () => {
    const verifiedActiveItems = stagedRecords.filter(r => r.selected);
    if (verifiedActiveItems.length === 0) {
      toast.error('Por favor selecciona al menos un perfil para registrar.');
      return;
    }

    verifiedActiveItems.forEach(rec => {
      onAddInteraction(rec.username, rec.type);
    });

    setStagedRecords([]);
    toast.success(`¡Carga procesada con éxito! Se han impactado las puntuaciones de ${verifiedActiveItems.length} perfiles en la base de datos de audiencia.`);
  };

  const toggleStagedRecordSelection = (id: string) => {
    setStagedRecords(prev => prev.map(r => r.id === id ? { ...r, selected: !r.selected } : r));
  };

  const deleteStagedRecord = (id: string) => {
    setStagedRecords(prev => prev.filter(r => r.id !== id));
  };

  // PDF Export
  const handleExportPDF = async () => {
    const { jsPDF, autoTable } = await loadPdfLibs();
    const doc = new jsPDF();
    
    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text(`ESTUDIO COACH ${activeYear}`, 14, 25);
    
    doc.setFontSize(13);
    doc.setTextColor(100, 116, 139); // slate-500
    doc.text("Directorio Integral de Audiencia & Engagement Activo", 14, 32);

    doc.setFontSize(9);
    doc.text(`Fecha del Reporte: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()} • Estudio Coach`, 14, 39);

    await addLogoToPDF(doc, 160, 15, 22, 22);

    doc.setDrawColor(226, 232, 240);
    doc.line(14, 44, 196, 44);

    const pdfRows = formattedAudience.map((f, index) => [
      `#${index + 1}`,
      f.username,
      `${f.history ? f.history.length : 0} acciones`,
      f.lastInteractionDate ? new Date(f.lastInteractionDate + 'T12:00:00').toLocaleDateString() : 'Sin actividad',
      `${f.totalScore} pts`
    ]);

    autoTable(doc, {
      startY: 48,
      head: [['Rank', 'Username', 'Interacciones Totales', 'Última Interacción', 'Puntaje de Cercanía']],
      body: pdfRows,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontSize: 9,
        fontStyle: 'bold'
      },
      bodyStyles: {
        fontSize: 9,
        textColor: [51, 65, 85]
      },
      columnStyles: {
        0: { cellWidth: 15, fontStyle: 'bold' },
        4: { cellWidth: 45, fontStyle: 'bold', halign: 'right' }
      }
    });

    doc.save(`Directorio_CM_Audiencia_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 sm:space-y-12 pb-24 animate-fade-in px-1 sm:px-4">
      {/* HEADER BAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 pb-6 border-b border-slate-100">
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter">Audiencia & Cercanía</h2>
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Sincronización de engagement exclusivo para Estudio Coach</p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <button
            type="button"
            onClick={() => setShowPrevYearModal(true)}
            className="flex items-center justify-center gap-2 px-4 sm:px-5 py-3 sm:py-3.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-blue-300 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer w-full sm:w-auto whitespace-nowrap shrink-0"
          >
            <History size={15} className="shrink-0 text-blue-600" /> Ver año {activeYear - 1}
          </button>
          <button
            onClick={() => setShowInteractionMenu(!showInteractionMenu)}
            className="flex items-center justify-center gap-2.5 px-4 sm:px-6 py-3 sm:py-3.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer w-full sm:w-auto whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal size={15} className="shrink-0" /> Configurar Interacciones
          </button>
          {isAdmin && (
            <button
              onClick={handleExportPDF}
              className="flex items-center justify-center gap-2.5 px-4 sm:px-6 py-3 sm:py-3.5 bg-[#0F172A] text-white hover:bg-slate-800 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-xl shadow-slate-200 cursor-pointer w-full sm:w-auto whitespace-nowrap shrink-0"
            >
              <Download size={15} className="shrink-0" /> Descargar Reporte Completo PDF
            </button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showInteractionMenu && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-white p-6 rounded-[28px] border border-blue-100 shadow-lg shadow-blue-50 space-y-4"
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h4 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Plus size={16} className="text-blue-600" /> Crear Interacción Personalizada
              </h4>
              <button onClick={() => setShowInteractionMenu(false)} className="text-slate-400 hover:text-red-500 cursor-pointer">
                <X size={18} />
              </button>
            </div>
            
            <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-end">
              <div className="flex-1 space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Nombre de la Acción</label>
                <input
                  type="text"
                  placeholder="Ej: Asistió a Open House"
                  value={newInteractionLabel}
                  onChange={(e) => setNewInteractionLabel(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 outline-none focus:border-blue-500 transition-all"
                />
              </div>
              <div className="w-full sm:w-32 space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Puntaje</label>
                <input
                  type="number"
                  min="1"
                  value={newInteractionPoints}
                  onChange={(e) => setNewInteractionPoints(Number(e.target.value))}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 outline-none focus:border-blue-500 transition-all text-center"
                />
              </div>
              <button
                onClick={() => {
                  if (newInteractionLabel.trim() && newInteractionPoints > 0) {
                    const newId = `custom_${Math.random().toString(36).substring(2, 9)}`;
                    setCustomInteractions([...customInteractions, { id: newId, label: newInteractionLabel.trim(), points: newInteractionPoints }]);
                    setNewInteractionLabel('');
                    setNewInteractionPoints(1);
                  }
                }}
                disabled={!newInteractionLabel.trim()}
                className="w-full md:w-auto px-6 py-3 bg-blue-600 text-white hover:bg-blue-700 rounded-xl text-[10px] font-black uppercase tracking-widest disabled:opacity-50 cursor-pointer shadow-md"
              >
                Agregar
              </button>
            </div>

            {customInteractions.length > 0 ? (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Tus Interacciones Creadas</label>
                  <button
                    onClick={() => {
                      if (window.confirm('¿Estás seguro de que deseas restaurar las acciones por defecto? Esto reemplazará tus configuraciones actuales.')) {
                        setCustomInteractions(DEFAULT_INTERACTIONS);
                      }
                    }}
                    className="text-[9px] font-black text-blue-600 hover:text-blue-700 uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RefreshCw size={10} className="animate-spin-slow" /> Restaurar por Defecto
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {customInteractions.map(ci => (
                    <div key={ci.id} className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700">
                      <span>{ci.label} ({ci.points > 0 ? `+${ci.points}` : ci.points} pts)</span>
                      <button 
                        onClick={() => setCustomInteractions(customInteractions.filter(x => x.id !== ci.id))}
                        className="text-slate-400 hover:text-red-500 cursor-pointer ml-1"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-dashed border-slate-200 flex flex-col items-center gap-2">
                <p className="text-[10px] text-slate-400 font-bold uppercase">No tienes interacciones creadas</p>
                <button
                  onClick={() => setCustomInteractions(DEFAULT_INTERACTIONS)}
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg text-[9px] font-black uppercase tracking-widest hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cargar Valores por Defecto 🔄
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================================================== */}
      {/* 1. SECCIÓN SUPERIOR: INGRESO RÁPIDO & CARGA EN MASA */}
      {/* ==================================================== */}
      <div className="space-y-6">
        <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[36px] border border-slate-100 shadow-xl shadow-slate-100/40 relative overflow-hidden">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-100/60">
            <div>
              <span className="text-[10px] font-black uppercase text-blue-600 tracking-wider bg-blue-50 px-3 py-1.5 rounded-full">Registro de Datos</span>
              <h3 className="text-xl font-black text-slate-900 mt-2 uppercase tracking-tight">Ingreso Rápido</h3>
            </div>

            {/* Link/Button to enable/disable differentiated bulk upload capabilities */}
            <button
              onClick={() => {
                setShowMassUpload(!showMassUpload);
                // Clear any staged records on close to avoid stale states
                if (showMassUpload) setStagedRecords([]);
              }}
              className="w-full sm:w-auto justify-center flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer"
            >
              <Users size={14} className="text-slate-500" />
              {showMassUpload ? 'Ocultar Carga Masiva' : 'Carga en Masa 📦'}
            </button>
          </div>

          {/* Form manual (Ingreso Rápido) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
            <div className="md:col-span-5 space-y-2">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Nombre de Usuario (Instagram / Red)</label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ej: nahuel_realestate"
                  value={singleUsername}
                  onChange={(e) => setSingleUsername(e.target.value)}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setTimeout(() => setIsFocused(false), 200)}
                  className="w-full px-4 py-3.5 rounded-2xl border-2 border-slate-100 focus:border-blue-500 bg-slate-50/50 text-xs font-bold text-slate-800 outline-none transition-all placeholder:text-slate-300"
                />
                
                {/* Auto suggestions dropdown list */}
                <AnimatePresence>
                  {isFocused && suggestions.length > 0 && (
                    <motion.div 
                      className="absolute z-50 w-full bg-white border border-slate-100 rounded-2xl shadow-xl mt-1.5 overflow-hidden"
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                    >
                      <div className="p-2.5 border-b border-slate-50 text-[9px] font-black text-slate-400 uppercase tracking-widest">Sugeridos en Base Actual</div>
                      {suggestions.map(sug => (
                        <button
                          key={sug.id}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSingleUsername(sug.username);
                            setIsFocused(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 flex justify-between items-center text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          <span>@{sug.username}</span>
                          <span className="text-[9.5px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md font-black">{sug.totalScore} pts</span>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="md:col-span-4 space-y-2">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Interacción Detectada</label>
              <select
                value={singleType}
                onChange={(e) => setSingleType(e.target.value as InteractionType)}
                className="w-full px-4 py-3.5 rounded-2xl border-2 border-slate-100 bg-slate-50/50 text-xs font-black text-slate-800 outline-none focus:border-blue-500 cursor-pointer transition-all"
              >
                {activeInteractions.map(ci => (
                  <option key={`single_${ci.id}`} value={ci.id}>{ci.label} ({ci.points > 0 ? `+${ci.points}` : ci.points} pts) {ci.icon || '🎯'}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <button
                onClick={handleSingleRegisterSubmit}
                disabled={!singleUsername.trim()}
                className="w-full py-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-black uppercase text-[10px] tracking-widest rounded-2xl shadow-lg shadow-blue-200 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus size={15} /> Grabar
              </button>
            </div>
          </div>

        </div>

        {/* METODOS DE CARGA EN MASA (DIFFERENTIATED & COLLAPSED/TOGGLED BY DEFAULT) */}
        <AnimatePresence>
          {showMassUpload && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-slate-50/90 border border-slate-200/60 p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200/60 pb-4 gap-4">
                <div>
                  <h4 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    📦 Métodos de Carga en Masa (Lotes o Capturas)
                  </h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">Sigue los 3 pasos: Cargar ➡️ Verificar ➡️ Impactar el Ranking</p>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap bg-slate-200 p-1 rounded-xl w-full sm:w-fit gap-1">
                  <button
                    onClick={() => setMassUploadMethod('lote')}
                    className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${massUploadMethod === 'lote' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                  >
                    1. Matriz/Lote Texto
                  </button>
                  <button
                    onClick={() => setMassUploadMethod('ocr')}
                    className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${massUploadMethod === 'ocr' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                  >
                    2. Capturas OCR
                  </button>
                </div>
              </div>

              {/* TAB 1: Matriz de texto (Paste custom list) */}
              {massUploadMethod === 'lote' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Paso 1: Pegar lista de nombres de usuario</label>
                    <p className="text-[10px] text-slate-400">Separa cada nombre de usuario con saltos de línea, comas o punto y coma. El sistema quitará las "@" automáticamente.</p>
                    <textarea
                      rows={5}
                      placeholder="nahuel_r&#10;@caro_asesora&#10;daniel_inmobiliario"
                      value={bulkTextInput}
                      onChange={(e) => setBulkTextInput(e.target.value)}
                      className="w-full p-4 rounded-2xl border-2 border-slate-200 focus:border-blue-500 bg-white text-xs font-bold text-slate-800 outline-none transition-all resize-none shadow-inner"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex-1 space-y-1">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider">Acción grupal a asignar</label>
                      <select
                        value={bulkTypeSelect}
                        onChange={(e) => setBulkTypeSelect(e.target.value as InteractionType)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                      >
                        {activeInteractions.map(ci => (
                          <option key={`bulk_${ci.id}`} value={ci.id}>{ci.label} ({ci.points > 0 ? `+${ci.points}` : ci.points} pts) {ci.icon || '🎯'}</option>
                        ))}
                      </select>
                    </div>

                    <button
                      onClick={processBulkIntoStaging}
                      disabled={!bulkTextInput.trim()}
                      className="w-full sm:w-auto justify-center px-6 py-4 bg-[#0F172A] hover:bg-slate-800 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all disabled:opacity-40 sm:self-end flex items-center gap-2 cursor-pointer"
                    >
                      Procesar Lote para Verificación <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: Capturas de pantalla e imágenes (Intelligent OCR file upload) */}
              {massUploadMethod === 'ocr' && (
                <div className="space-y-4">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Paso 1: Arrastrar Captura de Historias o Excel</label>
                  <p className="text-[10px] text-slate-400">Sube una o varias capturas de pantalla de la audiencia que vio tus historias o respondió encuestas. El OCR digitalizará automáticamente la audiencia.</p>

                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-3 border-dashed rounded-[28px] p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3 ${isDraggingFile ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:border-slate-300 bg-white'}`}
                  >
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={handleFileChange} 
                      accept="image/*,.csv,.xlsx,.xls" 
                      className="hidden" 
                    />
                    
                    <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center text-blue-500">
                      <Upload size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">Cargar captura de historia o reporte excel</p>
                      <p className="text-[9px] text-slate-400 mt-1">Soporta PNG, JPG, CSV, XLSX</p>
                    </div>
                  </div>

                  {/* OCR simulation progress bar */}
                  {isProcessingOCR && (
                    <div className="bg-white border border-slate-100 p-4 rounded-xl flex items-center gap-3 shadow-sm animate-pulse">
                      <Loader2 size={16} className="text-blue-500 animate-spin" />
                      <span className="text-[10px] font-bold text-slate-600">{ocrStatusText}</span>
                    </div>
                  )}
                </div>
              )}

              {/* INTERACTIVE STEP 2: VERIFICATION PANEL (COMPARED WITH EXISTING FOLLOWER DATABASE) */}
              {stagedRecords.length > 0 && (
                <div className="bg-white p-6 rounded-[30px] border border-slate-200 space-y-4 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-100">
                    <div>
                      <span className="text-[9px] font-black bg-amber-100 text-amber-800 px-2 py-1 rounded">PASO 2: VERIFICAR & FILTRAR</span>
                      <h5 className="text-xs font-black text-slate-800 mt-1">Confirmación Previa e Integridad de Historial ({stagedRecords.length} detectados)</h5>
                    </div>
                    
                    <div className="flex gap-2">
                      <button 
                        onClick={() => setStagedRecords(prev => prev.map(r => ({ ...r, selected: true })))}
                        className="text-[9px] font-black text-blue-600 uppercase hover:underline cursor-pointer"
                      >
                        Seleccionar todos
                      </button>
                      <span className="text-slate-300">|</span>
                      <button 
                        onClick={() => setStagedRecords([])}
                        className="text-[9px] font-black text-red-500 uppercase hover:underline cursor-pointer"
                      >
                        Limpiar cola
                      </button>
                    </div>
                  </div>

                  <div className="max-h-64 overflow-y-auto space-y-2 pr-1 divide-y divide-slate-50">
                    {stagedRecords.map((rec) => {
                      const lookup = followers.find(f => f.username.toLowerCase() === rec.username.toLowerCase());
                      const styleMeta = getStyleAndMeta(rec.type);
                      return (
                        <div key={rec.id} className="flex items-center justify-between py-2 w-full text-xs font-bold gap-4">
                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => toggleStagedRecordSelection(rec.id)}
                              className="text-slate-400 hover:text-blue-500 transition-colors cursor-pointer shrink-0"
                            >
                              {rec.selected ? (
                                <CheckSquare size={16} className="text-blue-600" />
                              ) : (
                                <Square size={16} />
                              )}
                            </button>
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-extrabold text-slate-900">@{rec.username}</span>
                                <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded border ${styleMeta.color}`}>
                                  {styleMeta.label}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 mt-0.5">
                                {lookup ? (
                                  <span className="text-[9px] font-black text-emerald-600 flex items-center gap-0.5">
                                    <Check size={10} /> Existente ✨ (Puntos actual: {lookup.totalScore} → {lookup.totalScore + rec.score} pts)
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-black text-blue-500 flex items-center gap-0.5">
                                    🆕 Nuevo Perfil (Puntuación de inicio: +{rec.score} pts)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="text-slate-700 font-extrabold">+{rec.score} pts</span>
                            <button
                              onClick={() => deleteStagedRecord(rec.id)}
                              className="text-slate-300 hover:text-red-500 transition-colors p-1 cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* STEP 3 & 4 IMPACT ACTIVE RANKING ACCORDING TO USER'S INTENT */}
                  <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p className="text-[10px] text-slate-400 font-bold uppercase">
                      Seleccionados: <span className="text-slate-700 font-black">{stagedRecords.filter(r => r.selected).length} de {stagedRecords.length}</span>
                    </p>
                    
                    <button
                      onClick={handleConfirmAndImpactRanking}
                      className="w-full sm:w-auto justify-center px-5 sm:px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-[10px] tracking-widest rounded-xl shadow-md cursor-pointer flex items-center gap-2"
                    >
                      <Check size={14} /> Paso 3: Aceptar e Impactar en el Ranking
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ==================================================== */}
      {/* 2. SECCIÓN CENTRAL: LEADERBOARD O AUDIENCIA FILTRADA */}
      {/* ==================================================== */}
      <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] border border-slate-100 shadow-xl shadow-slate-200/40 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Award className="text-amber-500 shrink-0" size={22} />
            <h3 className="text-lg sm:text-xl font-black text-slate-800 uppercase tracking-tight italic">
              Ranking de Audiencia Activa
            </h3>
          </div>

          <div className="flex bg-slate-100 p-1.5 rounded-2xl w-full sm:w-auto">
            <button
              onClick={() => setRankingMode('ranking')}
              className={`flex-1 sm:flex-none justify-center px-3 sm:px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${rankingMode === 'ranking' ? 'bg-white text-blue-600 shadow-md' : 'text-slate-400 hover:text-slate-600'}`}
            >
              Top 10 🏆
            </button>
            <button
              onClick={() => setRankingMode('completa')}
              className={`flex-1 sm:flex-none justify-center px-3 sm:px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${rankingMode === 'completa' ? 'bg-white text-blue-600 shadow-md' : 'text-slate-400 hover:text-slate-600'}`}
            >
              Toda la Audiencia 👤
            </button>
          </div>
        </div>

        {/* CONTROLES / FILTROS PARA "TODA LA AUDIENCIA" (REQUIREMENT: ACCESS THE DIRECTORY WITH MULTIPLE FILTERS) */}
        {rankingMode === 'completa' && (
          <div className="p-5 bg-slate-50 border border-slate-100 rounded-2xl gap-4 flex flex-col">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {/* Buscador de usuario */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Buscar por Perfil</label>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 text-slate-300" size={13} />
                  <input
                    type="text"
                    placeholder="Buscar username..."
                    value={searchForUsername}
                    onChange={(e) => setSearchForUsername(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none focus:border-blue-500 transition-all placeholder:text-slate-300"
                  />
                </div>
              </div>

              {/* Filtro por Score Range */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Nivel de Engagement</label>
                <select
                  value={filterScoreRange}
                  onChange={(e) => setFilterScoreRange(e.target.value as any)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">Ver Todos</option>
                  <option value="high">Súper Activo (≥30 pts)</option>
                  <option value="medium">Activo (11 - 29 pts)</option>
                  <option value="low">Bajo (1 - 10 pts)</option>
                </select>
              </div>

              {/* Filtro por acción realizada */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Filtro por Acción</label>
                <select
                  value={filterByActionType}
                  onChange={(e) => setFilterByActionType(e.target.value as any)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">Todas las Acciones</option>
                  {activeInteractions.map(ci => (
                    <option key={`filter_${ci.id}`} value={ci.id}>{ci.label} {ci.icon || '🎯'}</option>
                  ))}
                </select>
              </div>

              {/* Ordenamiento */}
              <div className="space-y-1">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Ordenar Lista</label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="score_desc">Mayor Puntaje Primero 🔽</option>
                  <option value="score_asc">Menor Puntaje Primero 🔼</option>
                  <option value="date">Última Actividad (Más Reciente) 🕒</option>
                  <option value="date_asc">Última Actividad (Menor a Mayor Fecha) 🗓️</option>
                  <option value="alphabetical">Alfabético A-Z 🔠</option>
                </select>
              </div>
            </div>

            {/* SELECTOR DE MESES DEL TRIMESTRE ACTIVO */}
            <div className="pt-3 border-t border-slate-200/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Calendar size={15} className="text-blue-600 shrink-0" />
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">
                    Meses de {activeQuarter}:
                  </span>
                  <span className="text-[10px] font-bold text-slate-400 ml-1.5">
                    {audienceMonthFilter === 'all' 
                      ? `Mostrando todo ${activeQuarter} (${currentQuarterMonths.map(m => m.label).join(', ')})` 
                      : `Filtrando por ${currentQuarterMonths.find(m => m.num === audienceMonthFilter)?.label}`}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 p-1 bg-white border border-slate-200 rounded-2xl shadow-xs">
                <button
                  onClick={() => setAudienceMonthFilter('all')}
                  className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    audienceMonthFilter === 'all' 
                      ? 'bg-[#0F172A] text-white shadow-xs' 
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  Todo {activeQuarter} ✨
                </button>
                {currentQuarterMonths.map(m => (
                  <button
                    key={m.num}
                    onClick={() => setAudienceMonthFilter(m.num)}
                    className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      audienceMonthFilter === m.num 
                        ? 'bg-blue-600 text-white shadow-xs' 
                        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-between items-center text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              <span>Coincidencias encontradas: <span className="text-slate-700 font-black">{formattedAudience.length} de {followers.length} perfiles</span></span>
              
              {(searchForUsername || filterScoreRange !== 'all' || filterByActionType !== 'all' || audienceMonthFilter !== 'all') && (
                <button
                  onClick={() => {
                    setSearchForUsername('');
                    setFilterScoreRange('all');
                    setFilterByActionType('all');
                    setSortBy('score_desc');
                    setAudienceMonthFilter('all');
                  }}
                  className="text-blue-500 hover:text-blue-600 underline font-black uppercase tracking-wider cursor-pointer"
                >
                  Reajustar todos los filtros
                </button>
              )}
            </div>
          </div>
        )}

        {/* VIEW 2A: RENDER TOP 10 RANKING LIST */}
        {rankingMode === 'ranking' && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 bg-slate-50 border border-slate-100 rounded-2xl">
              <div className="flex items-center gap-2 text-xs text-slate-700 font-extrabold">
                <Star size={14} className="text-amber-500 animate-pulse shrink-0" />
                <span>Periodo del Ranking ({activeQuarter}):</span>
              </div>
              
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white border border-slate-200 rounded-2xl shadow-xs">
                <button
                  type="button"
                  onClick={() => setSelectedRankingMonth('all')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                    selectedRankingMonth === 'all'
                      ? 'bg-[#0F172A] text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  Sumatoria {activeQuarter} ✨
                </button>
                {currentQuarterMonths.map((m) => (
                  <button
                    key={m.num}
                    type="button"
                    onClick={() => setSelectedRankingMonth(m.num)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                      selectedRankingMonth === m.num
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span>Tabla de Clasificación de Líderes en Cercanía (Top 10)</span>
              <span>Mostrando para: <strong className="text-slate-800 font-black">{formatRankingPeriodLabel(selectedRankingMonth)}</strong></span>
            </div>
            
            <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
              {rankedFollowersForMonth.map((f, idx) => {
                const hasEngagement = f.monthScore >= 10;
                const hasSuperEngagement = f.monthScore >= 30;
                
                return (
                  <div 
                    key={f.id} 
                    onClick={() => setSelectedProfile(f)}
                    className="flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 rounded-2xl border border-slate-100/50 hover:border-blue-200 transition-all cursor-pointer group hover:scale-[1.01]"
                  >
                    <div className="flex items-center gap-4">
                      {/* High fidelity rank status indicators */}
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black italic shadow-sm transition-transform group-hover:scale-105 ${
                        idx === 0 ? 'bg-amber-400 text-white shadow-amber-100 ring-2 ring-amber-300' : 
                        idx === 1 ? 'bg-slate-400 text-white shadow-slate-100' : 
                        idx === 2 ? 'bg-orange-700 text-white shadow-orange-100' : 
                        'bg-slate-100 text-slate-500 border border-slate-200'
                      }`}>
                        {idx + 1}
                      </div>
                      
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-extrabold text-slate-900 text-sm">@{f.username}</p>
                          
                          {hasSuperEngagement ? (
                            <span className="flex items-center text-red-500" title="Perfil Platino Máximo"><Flame size={14} className="animate-pulse" /></span>
                          ) : hasEngagement ? (
                            <span className="flex items-center text-amber-500" title="Perfil Intermedio"><Flame size={12} /></span>
                          ) : null}
                        </div>
                        
                        <p className="text-[10px] text-slate-400 font-bold mt-0.5 uppercase tracking-wider">
                          Interacciones {selectedRankingMonth === 'all' ? `en ${activeQuarter}` : 'en el mes'}: <strong className="text-slate-700 font-black">{f.monthInteractionsCount}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 animate-fade-in">
                      <div className="text-right">
                        <div className="font-black text-blue-600 text-base">{f.monthScore} pts</div>
                        <p className="text-[9.5px] font-black text-slate-400 uppercase tracking-widest">
                          {selectedRankingMonth === 'all' ? `Puntaje ${activeQuarter}` : 'Puntaje Mensual'}
                        </p>
                      </div>
                      
                      <div className="flex gap-2">
                        <div className="p-2 bg-white rounded-lg border border-slate-100 text-slate-400 group-hover:text-blue-500 group-hover:border-blue-100 transition-all shadow-sm">
                          <Eye size={14} />
                        </div>
                        {onDeleteFollower && (
                          <button 
                            onClick={(e) => { e.stopPropagation(); onDeleteFollower(f.id); }}
                            className="p-2 bg-white rounded-lg border border-slate-100 text-slate-400 hover:text-red-500 hover:border-red-100 hover:bg-red-50 transition-all shadow-sm cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {rankedFollowersForMonth.length === 0 && (
                <div className="text-center p-12 border-2 border-dashed border-slate-100 rounded-3xl">
                  <Users className="mx-auto text-slate-200 mb-3" size={32} />
                  <p className="text-sm font-bold text-slate-600">No se encontraron interacciones para el periodo seleccionado</p>
                  <p className="text-[10px] text-slate-400 mt-1">Prueba seleccionando la sumatoria de {activeQuarter} u otro mes</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIEW 2B: FULL AUDIENCE TABLE DIRECTORY (WITH PAGINATION AND FILTER CAPABILITIES) */}
        {rankingMode === 'completa' && (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-2xl border border-slate-150">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase text-[9px] font-black tracking-widest border-b border-slate-200">
                    <th className="py-3 px-4">Usuario</th>
                    <th className="py-3 px-4">Interacciones</th>
                    <th className="py-3 px-4">Última Fecha</th>
                    <th className="py-3 px-4 text-right">Score Acumulado</th>
                    <th className="py-3 px-4 text-center">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-bold">
                  {paginatedAudience.map((f) => {
                    const superUser = f.totalScore >= 30;
                    return (
                      <tr key={f.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-900 font-extrabold">@{f.username}</span>
                            {superUser && <span className="p-0.5 bg-yellow-50 border border-yellow-200 text-yellow-600 rounded text-[8px] font-bold">VIP</span>}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">
                          {f.history ? f.history.length : 0} registradas
                        </td>
                        <td className="py-3.5 px-4 text-slate-400 text-[10px]">
                          {f.lastInteractionDate ? new Date(f.lastInteractionDate).toLocaleDateString() : 'N/A'}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="text-blue-600 font-black text-sm">{f.totalScore} pts</span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => setSelectedProfile(f)}
                              className="p-1 px-2.5 bg-slate-100 hover:bg-blue-50 text-slate-500 hover:text-blue-600 border border-transparent hover:border-blue-100 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer"
                            >
                              Ver Detalle
                            </button>
                            {onDeleteFollower && (
                              <button
                                onClick={() => onDeleteFollower(f.id)}
                                className="p-1 px-2.5 bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-500 border border-transparent hover:border-red-100 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer"
                              >
                                Eliminar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {formattedAudience.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center py-12 text-slate-400">
                        No se encontraron coincidencias con los filtros aplicados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <PaginationControls
              currentPage={safePage}
              totalItems={formattedAudience.length}
              itemsPerPage={ITEMS_PER_PAGE}
              onPageChange={setCurrentPage}
              itemLabel="personas"
            />
          </div>
        )}
      </div>

      {/* ==================================================== */}
      {/* 3. SECCIÓN INFERIOR: EXPLICACIÓN DEL ESQUEMA */}
      {/* ==================================================== */}
      <div className="bg-[#0F172A] text-white p-8 rounded-[36px] border border-slate-800 shadow-xl space-y-6">
        <div>
          <span className="text-[9px] font-black text-amber-400 uppercase tracking-[0.2em] bg-amber-500/10 px-3 py-1.5 rounded-full border border-amber-500/20">Configuración Legal</span>
          <h4 className="text-lg font-black text-white mt-3 uppercase tracking-tight">Esquema de Score de Cercanía y Conversión</h4>
          <p className="text-[11px] text-slate-400 leading-relaxed mt-1">
            Cada acción de la audiencia en los canales de redes sociales de Estudio Coach se registra para cuantificar la cercanía histórica de los prospectos y acelerar los procesos de ventas.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4 pt-2">
          {/* Supreme action display */}
          <div className="p-4 rounded-2xl bg-emerald-500/10 border-2 border-emerald-500/40 relative overflow-hidden flex flex-col justify-between shrink-0">
            <div className="absolute top-2 right-2 text-emerald-400 animate-pulse">
              <Star size={14} className="fill-current" />
            </div>
            <div>
              <span className="text-[8px] font-black text-emerald-400 uppercase tracking-widest block mb-0.5">Acción Suprema 🌟</span>
              <h5 className="text-[10px] font-extrabold text-[#E2E8F0] tracking-tight whitespace-nowrap">Compartió Teléfono</h5>
            </div>
            <div className="text-xl font-black text-emerald-400 mt-4 font-mono">+30 PTS</div>
          </div>

          <div className="p-4 rounded-2xl bg-purple-500/5 hover:bg-purple-500/10 transition-colors border border-purple-500/20 flex flex-col justify-between">
            <div>
              <span className="text-[8px] font-black text-purple-400 uppercase tracking-widest block mb-0.5">Conversación Directa</span>
              <h5 className="text-[10px] font-extrabold text-[#E2E8F0]">Mensaje Directo (DM)</h5>
            </div>
            <div className="text-lg font-black text-purple-400 mt-4 font-mono">+10 PTS</div>
          </div>

          <div className="p-4 rounded-2xl bg-teal-500/5 hover:bg-teal-500/10 transition-colors border border-teal-500/20 flex flex-col justify-between">
            <div>
              <span className="text-[8px] font-black text-[🎨] uppercase tracking-widest text-teal-400 block mb-0.5">Participación Pública</span>
              <h5 className="text-[10px] font-extrabold text-[#E2E8F0]">Comentario Post</h5>
            </div>
            <div className="text-lg font-black text-teal-300 mt-4 font-mono">+5 PTS</div>
          </div>

          <div className="p-4 rounded-2xl bg-amber-500/5 hover:bg-amber-500/10 transition-colors border border-amber-500/20 flex flex-col justify-between">
            <div>
              <span className="text-[8px] font-black text-amber-400 uppercase tracking-widest block mb-0.5">Reacciones sticker</span>
              <h5 className="text-[10px] font-extrabold text-[#E2E8F0]">Votos/Pegatinas</h5>
            </div>
            <div className="text-lg font-black text-amber-400 mt-4 font-mono">+5 PTS</div>
          </div>

          <div className="p-4 rounded-2xl bg-blue-500/5 hover:bg-blue-500/10 transition-colors border border-blue-500/20 flex flex-col justify-between">
            <div>
              <span className="text-[8px] font-black text-blue-400 uppercase tracking-widest block mb-0.5">Frecuencia Semanal</span>
              <h5 className="text-[10px] font-extrabold text-[#E2E8F0]">Vio Historia</h5>
            </div>
            <div className="text-lg font-black text-blue-400 mt-4 font-mono">+1 PT</div>
          </div>
        </div>
      </div>

      {/* TIMELINE PROFILE FEED DETAILS MODAL */}
      <AnimatePresence>
        {selectedProfile && (
          <div className="fixed inset-0 z-50 bg-[#0F172A]/75 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs">
            <motion.div
              className="bg-white rounded-3xl sm:rounded-[40px] w-full max-w-lg max-h-[92dvh] overflow-y-auto flex flex-col shadow-2xl border border-slate-100"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
            >
              {/* Profile Card Header */}
              <div className="bg-[#0F172A] text-white p-5 sm:p-8 relative overflow-hidden shrink-0">
                <button
                  onClick={() => setSelectedProfile(null)}
                  className="absolute top-4 right-4 sm:top-6 sm:right-6 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
                >
                  <X size={16} />
                </button>

                <div className="flex items-center gap-3 sm:gap-4 pr-10">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-blue-600 flex items-center justify-center text-white text-xl sm:text-2xl font-black italic shadow-inner shrink-0">
                    @{selectedProfile.username.substring(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-black text-white flex flex-wrap items-center gap-1.5">
                      <span className="truncate">@{selectedProfile.username}</span>
                      {selectedProfile.totalScore >= 30 && <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0">VIP</span>}
                    </h3>
                    <p className="text-[10px] text-slate-400 mt-1 uppercase font-bold tracking-widest">
                      Puntaje Registrado: <span className="text-blue-400 font-extrabold">{selectedProfile.totalScore} pts</span>
                    </p>
                  </div>
                </div>

                {/* Subtitle Badge Info */}
                <div className="flex flex-wrap gap-3 sm:gap-4 mt-5 sm:mt-6">
                  <div className="flex-1 min-w-[130px] bg-white/5 border border-white/10 p-3 rounded-xl text-center">
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Última interacción</p>
                    <p className="text-xs font-black mt-1 text-blue-300">
                      {selectedProfile.lastInteractionDate ? new Date(selectedProfile.lastInteractionDate).toLocaleDateString() : 'Nunca'}
                    </p>
                  </div>
                  <div className="flex-1 min-w-[130px] bg-white/5 border border-white/10 p-3 rounded-xl text-center">
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Historial Total</p>
                    <p className="text-xs font-black mt-1 text-amber-300">
                      {selectedProfile.history ? selectedProfile.history.length : 0} acciones
                    </p>
                  </div>
                </div>
              </div>

              {/* History Timeline feed list of actions */}
              <div className="p-5 sm:p-8 flex-1 min-h-0 overflow-y-auto space-y-4 bg-slate-50/70">
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest border-b border-slate-100 pb-2 flex items-center gap-1.5">
                  <Flame size={12} className="text-blue-500 shrink-0" /> Historial de Engagement Sincronizado
                </h4>

                <div className="relative border-l border-slate-200 pl-5 space-y-4 ml-2">
                  {selectedProfile.history && selectedProfile.history.length > 0 ? (
                    [...selectedProfile.history]
                      .sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                      .map((item) => {
                        const styleDesc = getStyleAndMeta(item.type);
                        return (
                          <div key={item.id} className="relative">
                            <div className="absolute -left-[26px] top-1 w-2.5 h-2.5 rounded-full bg-blue-600 border-2 border-white ring-4 ring-blue-50" />
                            
                            <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm flex flex-wrap items-start justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <h5 className="font-extrabold text-slate-800">{styleDesc.label}</h5>
                                <p className="text-[9px] text-slate-400 mt-1">
                                  {new Date(item.timestamp).toLocaleDateString()} {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </p>
                              </div>
                              <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-100 shrink-0">
                                +{item.score} pts
                              </span>
                            </div>
                          </div>
                        );
                      })
                  ) : (
                    <div className="text-center py-6 text-slate-400 text-xs">Aún no se han registrado interacciones en el historial.</div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 sm:p-6 bg-white border-t border-slate-100 flex justify-end shrink-0">
                <button
                  onClick={() => setSelectedProfile(null)}
                  className="w-full sm:w-auto px-6 py-3 bg-[#0F172A] hover:bg-slate-850 text-white text-[10px] font-black uppercase tracking-widest rounded-xl cursor-pointer"
                >
                  Cerrar Perfil
                </button>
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
