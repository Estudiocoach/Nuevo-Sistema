import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BarChart2, Users, FileText, Check, ArrowRight, Download, Search, 
  Filter, Award, Sparkles, User, HelpCircle, MessageCircle, Phone, 
  MessageSquare, Star, HelpCircle as QuestionIcon, Plus, Eye, Compass,
  CheckSquare, Square, Calendar, History
} from 'lucide-react';
import { Follower, OrganicFollow, InteractionType, Quarter } from '../types';
import { db } from '../services/firebase';
import { getDocsSmart, invalidateFsCache, FS_TTL_STATIC } from '../services/firestoreCache';
import { collection, doc, setDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { OrganicReportModal } from './OrganicReportModal';
import { PaginationControls } from './PaginationControls';
import { PreviousYearAudienceModal } from './PreviousYearAudienceModal';

const ITEMS_PER_PAGE = 25;

interface OrganicStatsModuleProps {
  followers: Follower[];
  organicFollows?: OrganicFollow[];
  activeQuarter?: Quarter;
  activeYear?: number;
  activeClientId?: string;
  activeClientName?: string;
}

type TabType = 'paso1' | 'paso2' | 'paso3' | 'paso4';

export const OrganicStatsModule: React.FC<OrganicStatsModuleProps> = ({ 
  followers,
  organicFollows = [],
  activeQuarter = 'Q2',
  activeYear = 2026,
  activeClientId,
  activeClientName
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('paso1');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeActionTab, setActiveActionTab] = useState<string>('dm');
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [showPrevYearModal, setShowPrevYearModal] = useState(false);
  const [paso1Page, setPaso1Page] = useState<number>(1);
  const [paso2Page, setPaso2Page] = useState<number>(1);
  const [paso4Page, setPaso4Page] = useState<number>(1);

  // Quarter months definition (dynamic activeYear)
  const quarterMonths: Record<Quarter, { key: string; label: string; num: string }[]> = useMemo(() => ({
    'Q1': [
      { key: `${activeYear}-01`, label: `Enero ${activeYear}`, num: '01' },
      { key: `${activeYear}-02`, label: `Febrero ${activeYear}`, num: '02' },
      { key: `${activeYear}-03`, label: `Marzo ${activeYear}`, num: '03' }
    ],
    'Q2': [
      { key: `${activeYear}-04`, label: `Abril ${activeYear}`, num: '04' },
      { key: `${activeYear}-05`, label: `Mayo ${activeYear}`, num: '05' },
      { key: `${activeYear}-06`, label: `Junio ${activeYear}`, num: '06' }
    ],
    'Q3': [
      { key: `${activeYear}-07`, label: `Julio ${activeYear}`, num: '07' },
      { key: `${activeYear}-08`, label: `Agosto ${activeYear}`, num: '08' },
      { key: `${activeYear}-09`, label: `Septiembre ${activeYear}`, num: '09' }
    ],
    'Q4': [
      { key: `${activeYear}-10`, label: `Octubre ${activeYear}`, num: '10' },
      { key: `${activeYear}-11`, label: `Noviembre ${activeYear}`, num: '11' },
      { key: `${activeYear}-12`, label: `Diciembre ${activeYear}`, num: '12' }
    ]
  }), [activeYear]);

  const monthsInQuarter = quarterMonths[activeQuarter] || quarterMonths['Q2'];
  
  // Selected month within the quarter ('all' represents the entire quarter)
  const [selectedMonth, setSelectedMonth] = useState<string>('all');

  // Filter followers and their interaction history strictly by the active quarter or selected month
  const scopedFollowers = useMemo(() => {
    const validMonthKeys = selectedMonth === 'all' 
      ? monthsInQuarter.map(m => m.key) 
      : [selectedMonth];

    return followers.map(f => {
      // Filter interactions strictly within the quarter / month
      const scopedHistory = (f.history || []).filter(h => {
        if (!h.timestamp) return false;
        const prefix = h.timestamp.substring(0, 7);
        return validMonthKeys.includes(prefix);
      });

      const scopedScore = scopedHistory.reduce((acc, h) => acc + (h.score || 0), 0);

      return {
        ...f,
        history: scopedHistory,
        totalScore: scopedScore,
      };
    }).filter(f => f.history.length > 0);
  }, [followers, selectedMonth, monthsInQuarter]);

  const [audienciaTotal, setAudienciaTotal] = useState<number>(scopedFollowers.length || 890);

  // Sync audienciaTotal dynamically when scopedFollowers change
  useEffect(() => {
    if (scopedFollowers && scopedFollowers.length > 0) {
      setAudienciaTotal(scopedFollowers.length);
    }
  }, [scopedFollowers]);
  
  // Paso 2 Filters
  const [onlyMultipleActions, setOnlyMultipleActions] = useState<boolean>(false);
  const [selectedStages, setSelectedStages] = useState<string[]>([]);

  // Manual Demographic Overrides
  const [manualOverrides, setManualOverrides] = useState<Record<string, 'B2B' | 'Mujer' | 'Hombre' | 'Ambiguo'>>({});

  // Sync audienciaTotal dynamically when followers change
  useEffect(() => {
    if (followers && followers.length > 0) {
      setAudienciaTotal(followers.length);
    }
  }, [followers]);

  // Fetch demographic overrides once from Firestore (with IndexedDB cache)
  useEffect(() => {
    let isMounted = true;
    getDocsSmart<{ category: 'B2B' | 'Mujer' | 'Hombre' | 'Ambiguo' }>(
      collection(db, 'demographicOverrides'),
      'demographicOverrides',
      { ttlMs: FS_TTL_STATIC }
    )
      .then((docs) => {
        if (!isMounted) return;
        const overrides: Record<string, 'B2B' | 'Mujer' | 'Hombre' | 'Ambiguo'> = {};
        docs.forEach(d => {
          overrides[d.id] = d.category;
        });
        setManualOverrides(overrides);
      })
      .catch((error) => {
        console.error('Error fetching demographic overrides:', error);
      });
    return () => { isMounted = false; };
  }, []);

  // Save manual override to Firebase and update local state
  const handleSaveOverride = async (username: string, category: 'B2B' | 'Mujer' | 'Hombre' | 'Ambiguo') => {
    const cleanKey = username.toLowerCase().replace(/^@/, '').trim();
    
    // Optimistically update local state so the contact moves immediately on click
    setManualOverrides(prev => ({
      ...prev,
      [cleanKey]: category
    }));

    try {
      await setDoc(doc(db, 'demographicOverrides', cleanKey), {
        username: username,
        category: category,
        updatedAt: new Date().toISOString()
      });
      invalidateFsCache('demographicOverrides');
      toast.success(`Clasificado manual: @${cleanKey} ahora es ${category === 'B2B' ? 'Empresa' : category}`);
    } catch (error) {
      console.error('Error saving override:', error);
      toast.error('No se pudo guardar la clasificación manual.');
      // Rollback optimistic update on failure
      setManualOverrides(prev => {
        const copy = { ...prev };
        delete copy[cleanKey];
        return copy;
      });
    }
  };

  // Semantic rules for B2B/Gender classification
  const classifyUser = (username: string): { category: 'B2B' | 'Mujer' | 'Hombre' | 'Ambiguo'; reason: string } => {
    const name = username.toLowerCase().replace(/^@/, '').trim();
    
    // Check manual override first
    if (manualOverrides[name]) {
      const cat = manualOverrides[name];
      const reasons: Record<string, string> = {
        B2B: 'Clasificado manualmente como Empresa (B2B)',
        Mujer: 'Clasificado manualmente como Mujer',
        Hombre: 'Clasificado manualmente como Hombre',
        Ambiguo: 'Clasificado manualmente como No Identificado (Ambiguo)'
      };
      return { category: cat, reason: reasons[cat] || 'Clasificación manual asignada por el usuario' };
    }
    
    // B2B Keywords
    const b2bKeywords = [
      "constructora", "inmobiliaria", "recapados", "boutique", "consultoria", "srl", "team", 
      "contrataciones", "design", "arquitectura", "estudio", "polloandco", "co.", "andco", 
      "oficina", "marketing", "agencia", "empresa", "consultor", "asociados", "group", "grupo",
      "propiedades", "desarrollos", "bienes", "raices", "negocios", "club", "academy", "academia", 
      "tienda", "shop", "store", "estilista", "salon", "estetica", "clinica", "coach", "coaching"
    ];
    if (b2bKeywords.some(keyword => name.includes(keyword)) || name.includes("s.r.l") || name.includes(".sa") || name.endsWith("co") || name.includes("team")) {
      return { category: 'B2B', reason: 'Coincide con palabras clave comerciales o corporativas' };
    }

    // Female names
    const femaleKeywords = [
      "flor", "catalina", "andrea", "jessica", "valeria", "sabrina", "gloria", "maria", "ana", 
      "caro", "sofia", "luci", "pau", "sol", "coni", "agus", "marian", "gabriela", "clara", "carla",
      "marta", "laura", "camila", "lucia", "sofi", "anto", "paula", "estefania", "romina", "melisa",
      "adriana", "silvia", "patricia", "lorena", "mariana", "natalia", "micaela", "victoria", "belen",
      "eli", "noeli", "celi", "gaby", "mimi", "moni"
    ];
    if (femaleKeywords.some(keyword => name.startsWith(keyword) || name.includes(keyword))) {
      return { category: 'Mujer', reason: 'Nombre de pila o prefijo femenino detectado' };
    }

    // Male names
    const maleKeywords = [
      "lucas", "david", "juan", "marcos", "javier", "gaston", "leandro", "nico", "fran", "santi", 
      "tobi", "bauti", "agustin", "mateo", "facundo", "bruno", "gaston", "felipe", "tomas", "ignacio",
      "federico", "marcelo", "pablo", "diego", "hernan", "sebastian", "martin", "matias", "gonzalo",
      "ezequiel", "lautaro", "joaquin", "brian", "kevin", "axel", "damian", "german", "claudio",
      "seba", "fede", "ale", "cris", "dani"
    ];
    if (maleKeywords.some(keyword => name.startsWith(keyword) || name.includes(keyword))) {
      return { category: 'Hombre', reason: 'Nombre de pila o prefijo masculino detectado' };
    }

    return { category: 'Ambiguo', reason: 'Apodo unisex, iniciales combinadas o seudónimo ininteligible' };
  };

  // List of 7 actions as defined in Step 1
  const actionListMeta = [
    { id: 'dm', title: 'Enviaron Mensaje Directo', icon: <MessageSquare size={16} />, color: 'bg-indigo-50 text-indigo-700 border-indigo-100' },
    { id: 'responded_welcome', title: 'Respondieron Bienvenida', icon: <MessageCircle size={16} />, color: 'bg-teal-50 text-teal-700 border-teal-100' },
    { id: 'service_inquiry', title: 'Consultaron por Servicio', icon: <Star size={16} />, color: 'bg-amber-50 text-amber-700 border-amber-100' },
    { id: 'phoneShare', title: 'Dejaron Celular / Booking', icon: <Phone size={16} />, color: 'bg-emerald-50 text-emerald-700 border-emerald-100' },
    { id: 'storyReaction', title: 'Reaccionaron a Historias', icon: <Award size={16} />, color: 'bg-pink-50 text-pink-700 border-pink-100' },
    { id: 'comment', title: 'Comentaron Posteo', icon: <FileText size={16} />, color: 'bg-sky-50 text-sky-700 border-sky-100' },
    { id: 'engagement', title: 'Encuestas / Stickers en Historias', icon: <Sparkles size={16} />, color: 'bg-purple-50 text-purple-700 border-purple-100' },
  ];

  // Helper to check if a follower has a specific action type
  const hasAction = (f: Follower, type: string): boolean => {
    return f.history?.some(i => i.type === type) || false;
  };

  // STEP 1 DATA: Group scoped followers by the 7 defined actions
  const actionDataGroups = useMemo(() => {
    const groups: Record<string, Follower[]> = {
      dm: [],
      responded_welcome: [],
      service_inquiry: [],
      phoneShare: [],
      storyReaction: [],
      comment: [],
      engagement: [],
    };

    scopedFollowers.forEach(f => {
      Object.keys(groups).forEach(type => {
        if (hasAction(f, type)) {
          groups[type].push(f);
        }
      });
    });

    return groups;
  }, [scopedFollowers]);

  // STEP 2 DATA: Unified list of all unique users who performed at least one of these actions in the selected period
  const consolidatedUsers = useMemo(() => {
    const activeFollowers = scopedFollowers.filter(f => 
      ['dm', 'responded_welcome', 'service_inquiry', 'phoneShare', 'storyReaction', 'comment', 'engagement', 'no_follow'].some(type => hasAction(f, type))
    );

    // Sort descending by totalScore
    return [...activeFollowers].sort((a, b) => b.totalScore - a.totalScore);
  }, [scopedFollowers]);

  // Search & Filtered consolidated users
  const filteredConsolidatedUsers = useMemo(() => {
    let result = [...consolidatedUsers];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(u => u.username.toLowerCase().includes(q));
    }

    // "More than one action" filter (contacts that did at least 2 actions)
    if (onlyMultipleActions) {
      result = result.filter(u => {
        const activeActions = ['dm', 'responded_welcome', 'service_inquiry', 'phoneShare', 'storyReaction', 'comment', 'engagement']
          .filter(type => hasAction(u, type));
        return activeActions.length > 1;
      });
    }

    // Filter by specific selected stages (must have done ALL selected stages)
    if (selectedStages.length > 0) {
      result = result.filter(u => {
        return selectedStages.every(stageId => hasAction(u, stageId));
      });
    }

    return result;
  }, [consolidatedUsers, searchQuery, onlyMultipleActions, selectedStages]);

  // STEP 3 DATA: Funnel volumes and percentages
  const funnelMetrics = useMemo(() => {
    // 1. Total Audience
    const totalAudience = audienciaTotal <= 0 ? 1 : audienciaTotal;

    // 2. Interacciones Totales: Unique users in storyReaction, comment, or engagement
    const interaccionesUnicas = scopedFollowers.filter(f => 
      ['storyReaction', 'comment', 'engagement'].some(type => hasAction(f, type))
    ).length;

    // 3. Conversaciones Totales: Unique users in dm or responded_welcome
    const conversacionesUnicas = scopedFollowers.filter(f => 
      ['dm', 'responded_welcome'].some(type => hasAction(f, type))
    ).length;

    // 4. Consultaron por Servicio: Unique users in service_inquiry
    const consultasServicio = scopedFollowers.filter(f => hasAction(f, 'service_inquiry')).length;

    // 5. Dejaron su celular: Unique users in phoneShare
    const dejaronCelular = scopedFollowers.filter(f => hasAction(f, 'phoneShare')).length;

    return [
      { 
        stage: 'Audiencia Total', 
        desc: 'Comunidad completa o base de datos base',
        volume: totalAudience, 
        percentage: 100 
      },
      { 
        stage: 'Interacciones Totales', 
        desc: 'Reacción a historias + Comentario de posts + Stickers/Preguntas',
        volume: interaccionesUnicas, 
        percentage: Number(((interaccionesUnicas / totalAudience) * 100).toFixed(1)) 
      },
      { 
        stage: 'Conversaciones Totales', 
        desc: 'Mensajes directos recibidos + Respuestas a bienvenida',
        volume: conversacionesUnicas, 
        percentage: Number(((conversacionesUnicas / totalAudience) * 100).toFixed(1)) 
      },
      { 
        stage: 'Consultaron por Servicio', 
        desc: 'Preguntas explícitas sobre servicios inmobiliarios o coaching',
        volume: consultasServicio, 
        percentage: Number(((consultasServicio / totalAudience) * 100).toFixed(1)) 
      },
      { 
        stage: 'Dejaron su Celular', 
        desc: 'Prospección cualificada, listos para llamada / Booking',
        volume: dejaronCelular, 
        percentage: Number(((dejaronCelular / totalAudience) * 100).toFixed(1)) 
      }
    ];
  }, [followers, audienciaTotal]);

  // STEP 4 DATA: Demographic and Entity analysis
  const demographyMetrics = useMemo(() => {
    let b2b = 0;
    let mujer = 0;
    let hombre = 0;
    let ambiguo = 0;

    const b2bList: { username: string; score: number; reason: string }[] = [];
    const mujerList: { username: string; score: number; reason: string }[] = [];
    const hombreList: { username: string; score: number; reason: string }[] = [];
    const ambiguoList: { username: string; score: number; reason: string }[] = [];

    consolidatedUsers.forEach(u => {
      const classification = classifyUser(u.username);
      const item = { username: u.username, score: u.totalScore, reason: classification.reason };
      if (classification.category === 'B2B') {
        b2b++;
        b2bList.push(item);
      } else if (classification.category === 'Mujer') {
        mujer++;
        mujerList.push(item);
      } else if (classification.category === 'Hombre') {
        hombre++;
        hombreList.push(item);
      } else {
        ambiguo++;
        ambiguoList.push(item);
      }
    });

    const totalCount = consolidatedUsers.length || 1;

    return {
      total: consolidatedUsers.length,
      categories: [
        { label: 'Empresas (B2B)', count: b2b, percentage: Number(((b2b / totalCount) * 100).toFixed(1)), color: 'bg-indigo-600 text-indigo-600', list: b2bList, desc: 'Perfiles comerciales detectados por su semántica o palabras clave.' },
        { label: 'Femenino (Mujeres)', count: mujer, percentage: Number(((mujer / totalCount) * 100).toFixed(1)), color: 'bg-pink-600 text-pink-600', list: mujerList, desc: 'Cuentas identificadas con nombres de pila femeninos claros.' },
        { label: 'Masculino (Hombres)', count: hombre, percentage: Number(((hombre / totalCount) * 100).toFixed(1)), color: 'bg-blue-600 text-blue-600', list: hombreList, desc: 'Cuentas identificadas con nombres de pila masculinos claros.' },
        { label: 'No Identificados (Ambiguos)', count: ambiguo, percentage: Number(((ambiguo / totalCount) * 100).toFixed(1)), color: 'bg-slate-400 text-slate-400', list: ambiguoList, desc: 'Apodos unisex, siglas, seudónimos o iniciales ambiguas.' },
      ]
    };
  }, [consolidatedUsers, manualOverrides]);

  // Selected sub-tab in Demographic section
  const [selectedDemoTab, setSelectedDemoTab] = useState<number>(0);

  useEffect(() => {
    setPaso1Page(1);
  }, [activeActionTab, selectedMonth, activeQuarter]);

  useEffect(() => {
    setPaso2Page(1);
  }, [searchQuery, onlyMultipleActions, selectedStages, selectedMonth, activeQuarter]);

  useEffect(() => {
    setPaso4Page(1);
  }, [selectedDemoTab, selectedMonth, activeQuarter]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24">
      {/* Premium Header */}
      <div className="bg-[#0F172A] text-white pt-8 sm:pt-12 pb-12 sm:pb-16 px-4 sm:px-12 relative overflow-hidden shadow-2xl rounded-b-3xl sm:rounded-b-[48px]">
        {/* Glow Effects */}
        <div className="absolute top-[-50px] right-[-50px] w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-[-100px] left-[-100px] w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-3 min-w-0">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-indigo-500/20 text-indigo-300 border border-indigo-400/20 rounded-full text-[10px] font-black uppercase tracking-[0.2em] italic">
              <Compass size={12} className="animate-spin-slow shrink-0" />
              Social Media Inteligente
            </div>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black uppercase italic tracking-tighter leading-none text-white">
              Estadísticas <span className="text-indigo-400">Orgánico</span>
            </h1>
            <p className="text-xs sm:text-sm font-bold text-slate-400 uppercase tracking-wider max-w-2xl">
              Análisis completo de interacciones, embudo de conversión y demografía de la audiencia activa cargada por la Community Manager.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-slate-800/40 border border-slate-700/50 p-4 rounded-3xl backdrop-blur-md w-full md:w-auto">
            <div className="flex items-center gap-3">
              <Users className="text-indigo-400 shrink-0" size={32} />
              <div>
                <span className="block text-[9px] font-black uppercase tracking-widest text-slate-500">
                  {selectedMonth === 'all' ? `Trimestre ${activeQuarter}` : monthsInQuarter.find(m => m.key === selectedMonth)?.label}
                </span>
                <span className="text-2xl font-black italic text-white leading-none">
                  {scopedFollowers.length} <span className="text-xs font-normal text-slate-400 uppercase tracking-widest not-italic">Activos</span>
                </span>
              </div>
            </div>
            <div className="border-t sm:border-t-0 sm:border-l border-slate-700/60 pt-2 sm:pt-0 sm:pl-4 w-full sm:w-auto">
              <span className="block text-[8px] font-black uppercase tracking-widest text-slate-400 mb-0.5">Base Global</span>
              <span className="text-xs font-bold text-slate-300">{followers.length} contactos</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 md:px-12 mt-[-28px] sm:mt-[-40px] relative z-10">
        
        {/* SELECTOR DE PERÍODO: GENERAL DEL TRIMESTRE vs MES A MES */}
        <div className="bg-white p-3 sm:p-4 rounded-3xl sm:rounded-[32px] shadow-xl border border-slate-150 mb-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 px-1">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
              <Calendar size={18} />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase text-indigo-600 tracking-wider">Período de Análisis</span>
              <h3 className="text-sm font-black text-slate-900 uppercase italic truncate">
                {selectedMonth === 'all' 
                  ? `General de todo el Trimestre ${activeQuarter}` 
                  : `Mes: ${monthsInQuarter.find(m => m.key === selectedMonth)?.label}`}
              </h3>
            </div>
          </div>

          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 w-full md:w-auto justify-between md:justify-end min-w-0">
            <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 rounded-2xl overflow-x-auto w-full md:w-auto min-w-0 max-w-full">
              <button
                onClick={() => setSelectedMonth('all')}
                className={`px-4 sm:px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedMonth === 'all' 
                    ? 'bg-[#0F172A] text-white shadow-md' 
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                }`}
              >
                General Trimestre {activeQuarter} ✨
              </button>
              {monthsInQuarter.map(m => (
                <button
                  key={m.key}
                  onClick={() => setSelectedMonth(m.key)}
                  className={`px-3.5 sm:px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedMonth === m.key 
                      ? 'bg-indigo-600 text-white shadow-md' 
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  {m.label.split(' ')[0]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowPrevYearModal(true)}
              className="px-4 py-3 sm:py-3.5 bg-white border border-slate-200 hover:border-indigo-300 hover:bg-slate-50 text-slate-700 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors w-full md:w-auto justify-center shrink-0"
            >
              <History size={14} className="shrink-0 text-indigo-600" />
              <span>Ver año {activeYear - 1}</span>
            </button>

            <button
              onClick={() => setIsReportModalOpen(true)}
              className="px-4 sm:px-6 py-3 sm:py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest italic flex items-center gap-2 shadow-lg shadow-indigo-500/20 whitespace-normal text-center cursor-pointer transition-transform active:scale-95 w-full md:w-auto justify-center"
            >
              <Download size={14} className="shrink-0" />
              <span>Descargar Reporte Mensual PDF</span>
            </button>
          </div>
        </div>

        {/* Step Tabs */}
        <div className="bg-white p-2.5 sm:p-3.5 rounded-3xl sm:rounded-[32px] shadow-xl border border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mb-8">
          <button 
            onClick={() => setActiveTab('paso1')}
            className={`w-full min-w-0 py-3 sm:py-4 px-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2.5 text-center ${activeTab === 'paso1' ? 'bg-[#0F172A] text-white shadow-lg' : 'text-[#64748B] hover:bg-slate-50'}`}
          >
            <Filter size={14} className="shrink-0" />
            <span>Paso 1: Clasificación de Acciones</span>
          </button>
          <button 
            onClick={() => setActiveTab('paso2')}
            className={`w-full min-w-0 py-3 sm:py-4 px-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2.5 text-center ${activeTab === 'paso2' ? 'bg-[#0F172A] text-white shadow-lg' : 'text-[#64748B] hover:bg-slate-50'}`}
          >
            <FileText size={14} className="shrink-0" />
            <span>Paso 2: Tabla Consolidada</span>
          </button>
          <button 
            onClick={() => setActiveTab('paso3')}
            className={`w-full min-w-0 py-3 sm:py-4 px-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2.5 text-center ${activeTab === 'paso3' ? 'bg-[#0F172A] text-white shadow-lg' : 'text-[#64748B] hover:bg-slate-50'}`}
          >
            <BarChart2 size={14} className="shrink-0" />
            <span>Paso 3: Funnel de Conversión</span>
          </button>
          <button 
            onClick={() => setActiveTab('paso4')}
            className={`w-full min-w-0 py-3 sm:py-4 px-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2.5 text-center ${activeTab === 'paso4' ? 'bg-[#0F172A] text-white shadow-lg' : 'text-[#64748B] hover:bg-slate-50'}`}
          >
            <Users size={14} className="shrink-0" />
            <span>Paso 4: Demografía B2B/B2C</span>
          </button>
        </div>

        {/* Tab Contents */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.25 }}
          >
            
            {/* TAB 1: CLASIFICACION INICIAL DE ACCIONES */}
            {activeTab === 'paso1' && (
              <div className="space-y-6 sm:space-y-8">
                <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] shadow-sm border border-slate-100">
                  <div className="flex items-start gap-3 sm:gap-4 mb-6">
                    <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center font-black italic shrink-0">1</div>
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase italic">Paso 1: Extracción y Clasificación Inicial</h2>
                      <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-1">
                        Listas separadas de usuarios ordenadas exactamente por la acción que realizaron en la audiencia.
                      </p>
                    </div>
                  </div>

                  {/* Sub-navigation for the 7 actions */}
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2 p-1.5 bg-slate-50 rounded-[24px]">
                    {actionListMeta.map((action) => {
                      const count = actionDataGroups[action.id]?.length || 0;
                      return (
                        <button
                          key={action.id}
                          onClick={() => setActiveActionTab(action.id)}
                          className={`p-3.5 rounded-xl transition-all text-left flex flex-col justify-between h-20 ${activeActionTab === action.id ? 'bg-white shadow-md border-2 border-slate-950/5' : 'hover:bg-slate-100'}`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className={`p-1.5 rounded-lg ${action.color}`}>
                              {action.icon}
                            </span>
                            <span className="text-xs font-black text-slate-900 italic leading-none">{count}</span>
                          </div>
                          <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider truncate block w-full mt-2">
                            {action.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Table for current active action */}
                <div className="bg-white rounded-3xl sm:rounded-[40px] shadow-sm border border-slate-100 overflow-hidden">
                  {(() => {
                    const activeMeta = actionListMeta.find(a => a.id === activeActionTab);
                    const list = actionDataGroups[activeActionTab] || [];
                    const totalPaso1Pages = Math.max(1, Math.ceil(list.length / ITEMS_PER_PAGE));
                    const safePaso1Page = Math.min(paso1Page, totalPaso1Pages);
                    const paginatedPaso1 = list.slice(
                      (safePaso1Page - 1) * ITEMS_PER_PAGE,
                      safePaso1Page * ITEMS_PER_PAGE
                    );
                    return (
                      <>
                        <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-50/55">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="p-3 bg-slate-900 text-white rounded-2xl shrink-0">
                              {activeMeta?.icon}
                            </div>
                            <div>
                              <h3 className="text-base font-black text-slate-900 uppercase italic tracking-tight">{activeMeta?.title}</h3>
                              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{list.length} Contactos únicos</span>
                            </div>
                          </div>
                        </div>

                        {list.length === 0 ? (
                          <div className="p-16 text-center">
                            <Users size={40} className="text-slate-200 mx-auto mb-4" />
                            <p className="text-sm font-black text-slate-400 uppercase italic tracking-widest">No hay registros con esta acción</p>
                            <p className="text-xs text-slate-400 mt-1 font-bold uppercase tracking-wider">La CM todavía no ha cargado interacciones de este tipo.</p>
                          </div>
                        ) : (
                          <>
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse min-w-[420px]">
                                <thead>
                                  <tr className="bg-slate-50/50 border-b border-slate-100">
                                    <th className="py-4 px-4 sm:px-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] italic">Nombre de Usuario</th>
                                    <th className="py-4 px-4 sm:px-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] italic text-right">Puntaje / Score</th>
                                    <th className="py-4 px-4 sm:px-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] italic text-right">Acciones</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {paginatedPaso1.map((u, i) => (
                                    <tr key={`${u.id}_${i}`} className="hover:bg-slate-50/50 transition-colors">
                                      <td className="py-4 px-4 sm:px-8 font-black text-slate-900 text-sm italic">
                                        @{u.username.replace(/^@/, '')}
                                      </td>
                                      <td className="py-4 px-4 sm:px-8 text-right font-black text-slate-900 text-sm">
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 text-indigo-700 rounded-full text-xs font-black italic">
                                          {u.totalScore} pts
                                        </span>
                                      </td>
                                      <td className="py-4 px-4 sm:px-8 text-right">
                                        <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Activo</span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <div className="px-4 sm:px-8 pb-6">
                              <PaginationControls
                                currentPage={safePaso1Page}
                                totalItems={list.length}
                                itemsPerPage={ITEMS_PER_PAGE}
                                onPageChange={setPaso1Page}
                                itemLabel="personas"
                              />
                            </div>
                          </>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* TAB 2: TABLA MAESTRA CONSOLIDADA */}
            {activeTab === 'paso2' && (
              <div className="bg-white rounded-3xl sm:rounded-[40px] shadow-sm border border-slate-100 overflow-hidden">
                <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:gap-6 bg-slate-50/40">
                  <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                    <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center font-black italic shrink-0">2</div>
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase italic">Tabla Consolidada de Participación por Etapa</h2>
                      <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-1">
                        Unificación de todas las listas en una sola base de datos sin duplicar contactos para analizar el viaje del prospecto.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full md:w-auto">
                    <div className="relative flex-1 md:w-64">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                      <input
                        type="text"
                        placeholder="Buscar usuario..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-xs font-bold text-slate-700 outline-none focus:border-slate-400 transition-colors shadow-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* ADVANCED FILTER BAR */}
                <div className="px-4 sm:px-8 py-4 sm:py-5 bg-slate-50 border-b border-slate-100 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-black uppercase text-slate-400 tracking-[0.15em] flex items-center gap-1.5 mr-2 italic">
                        <Filter size={12} className="text-indigo-500" />
                        Filtrar por Etapa:
                      </span>
                      {actionListMeta.map((stage) => {
                        const isSelected = selectedStages.includes(stage.id);
                        return (
                          <button
                            key={stage.id}
                            onClick={() => {
                              setSelectedStages(prev => 
                                prev.includes(stage.id) 
                                  ? prev.filter(id => id !== stage.id) 
                                  : [...prev, stage.id]
                              );
                            }}
                            className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-wider border transition-all flex items-center gap-1.5 ${
                              isSelected 
                                ? 'bg-[#0F172A] text-white border-transparent shadow-sm' 
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />
                            {stage.title.split(' / ')[0]}
                          </button>
                        );
                      })}
                      {selectedStages.length > 0 && (
                        <button 
                          onClick={() => setSelectedStages([])}
                          className="text-[9px] font-black text-rose-600 uppercase tracking-widest hover:underline ml-2"
                        >
                          Limpiar Etapas
                        </button>
                      )}
                    </div>

                    <button
                      onClick={() => setOnlyMultipleActions(!onlyMultipleActions)}
                      className={`px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-wider border transition-all flex items-center justify-center gap-2 w-full sm:w-auto ${
                        onlyMultipleActions 
                          ? 'bg-indigo-600 border-transparent text-white shadow-md' 
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {onlyMultipleActions ? <CheckSquare size={14} className="text-white shrink-0" /> : <Square size={14} className="text-slate-400 shrink-0" />}
                      <span>Más de una acción</span>
                    </button>
                  </div>

                  {/* Filter Info / Badge Summary */}
                  {(selectedStages.length > 0 || onlyMultipleActions) && (
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-white p-2 px-3.5 rounded-xl border border-slate-100 w-full sm:w-fit">
                      <span className="text-indigo-600 font-black">Filtros Activos:</span>
                      <span>
                        {onlyMultipleActions && 'Múltiples Acciones (>1)'}
                        {onlyMultipleActions && selectedStages.length > 0 && ' + '}
                        {selectedStages.length > 0 && `Acciones simultáneas en ${selectedStages.length} etapas`}
                      </span>
                      <span className="text-slate-300 mx-1">|</span>
                      <span>Mostrando <strong className="text-slate-700 font-black">{filteredConsolidatedUsers.length}</strong> resultados</span>
                    </div>
                  )}
                </div>

                {filteredConsolidatedUsers.length === 0 ? (
                  <div className="p-24 text-center">
                    <Users size={48} className="text-slate-200 mx-auto mb-4 animate-pulse" />
                    <p className="text-base font-black text-slate-400 uppercase italic tracking-widest">No se encontraron contactos</p>
                    <p className="text-xs text-slate-400 mt-1 font-bold uppercase tracking-wider">Intente con otro término de búsqueda o asegúrese de que el CM haya cargado interacciones en "Sobre la audiencia".</p>
                  </div>
                ) : (() => {
                  const totalPaso2Pages = Math.max(1, Math.ceil(filteredConsolidatedUsers.length / ITEMS_PER_PAGE));
                  const safePaso2Page = Math.min(paso2Page, totalPaso2Pages);
                  const paginatedPaso2 = filteredConsolidatedUsers.slice(
                    (safePaso2Page - 1) * ITEMS_PER_PAGE,
                    safePaso2Page * ITEMS_PER_PAGE
                  );
                  return (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[1000px]">
                          <thead>
                            <tr className="bg-slate-50/75 border-b border-slate-100">
                              <th className="py-5 px-6 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] italic">Usuario</th>
                              <th className="py-5 px-4 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] italic text-center">Score</th>
                              <th className="py-5 px-4 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] italic text-center">Enviar Mensaje</th>
                              <th className="py-5 px-4 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] italic text-center">Resp. Bienv.</th>
                              <th className="py-5 px-4 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] italic text-center">Consultó Serv.</th>
                              <th className="py-5 px-4 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] italic text-center">Dejó Celular</th>
                              <th className="py-5 px-4 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] italic text-center">Reacc. Hist.</th>
                              <th className="py-5 px-4 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] italic text-center">Comentó Post</th>
                              <th className="py-5 px-4 text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] italic text-center">Sticker/Preg.</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {paginatedPaso2.map((u, i) => (
                              <tr key={`${u.id}_${i}`} className="hover:bg-slate-50/40 transition-colors">
                                <td className="py-4 px-6 font-black text-slate-900 text-sm italic">
                                  @{u.username.replace(/^@/, '')}
                                </td>
                                <td className="py-4 px-4 text-center">
                                  <span className="inline-flex items-center px-2.5 py-1 bg-slate-950 text-white rounded-lg text-[10px] font-black italic tracking-wide">
                                    {u.totalScore}
                                  </span>
                                </td>
                                {/* Actions Checklist mapping */}
                                {['dm', 'responded_welcome', 'service_inquiry', 'phoneShare', 'storyReaction', 'comment', 'engagement'].map(type => {
                                  const match = hasAction(u, type);
                                  return (
                                    <td key={type} className="py-4 px-4 text-center">
                                      {match ? (
                                        <div className="inline-flex items-center justify-center w-7 h-7 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-lg shadow-sm">
                                          <Check size={14} className="stroke-[3]" />
                                        </div>
                                      ) : (
                                        <span className="text-slate-200 font-bold">—</span>
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="px-4 sm:px-8 pb-6">
                        <PaginationControls
                          currentPage={safePaso2Page}
                          totalItems={filteredConsolidatedUsers.length}
                          itemsPerPage={ITEMS_PER_PAGE}
                          onPageChange={setPaso2Page}
                          itemLabel="personas"
                        />
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {/* TAB 3: FUNNEL DE CONVERSION */}
            {activeTab === 'paso3' && (
              <div className="space-y-6 sm:space-y-8">
                
                {/* Upper parameters config card */}
                <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] shadow-sm border border-slate-100">
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:gap-6">
                    <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                      <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center font-black italic shrink-0">3</div>
                      <div className="min-w-0">
                        <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase italic">Paso 3: Análisis del Funnel de Conversión</h2>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-1">
                          Calcula el volumen de la audiencia en cada nivel del embudo y la tasa de conversión global.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-3xl border border-slate-100 w-full md:w-auto">
                      <div className="text-left w-full sm:w-auto">
                        <span className="block text-[8px] font-black uppercase text-slate-400 tracking-widest mb-1.5 pl-1 italic">Audiencia Base Total (100%)</span>
                        <input
                          type="number"
                          value={audienciaTotal}
                          onChange={(e) => setAudienciaTotal(Math.max(1, parseInt(e.target.value) || 1))}
                          className="w-full sm:w-32 py-2 px-4 bg-white border border-slate-200 rounded-xl text-sm font-black text-slate-900 outline-none focus:border-indigo-600 transition-all text-center shadow-inner"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dashboard layout */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                  
                  {/* Funnel Table */}
                  <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] shadow-sm border border-slate-100">
                    <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest italic mb-6">Métricas de Conversión</h3>
                    <div className="space-y-4">
                      {funnelMetrics.map((item, index) => (
                        <div key={item.stage} className="p-4 sm:p-5 bg-[#F8FAFC] border border-slate-100 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1 sm:pr-4 min-w-0">
                            <span className="text-xs font-black text-slate-900 uppercase italic tracking-tight">{item.stage}</span>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wide leading-tight">{item.desc}</p>
                          </div>
                          <div className="flex items-center gap-6 text-left sm:text-right flex-shrink-0">
                            <div>
                              <span className="block text-[8px] font-black text-slate-400 uppercase tracking-widest">Volumen</span>
                              <span className="text-sm font-black text-slate-900 italic">{item.volume}</span>
                            </div>
                            <div className="w-16">
                              <span className="block text-[8px] font-black text-slate-400 uppercase tracking-widest">Conversión</span>
                              <span className="text-sm font-black text-indigo-600 italic">{item.percentage}%</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Funnel Diagram (Visual progress heights) */}
                  <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] shadow-sm border border-slate-100 flex flex-col justify-between">
                    <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest italic mb-6">Representación del Embudo</h3>
                    
                    <div className="space-y-6 flex-1 flex flex-col justify-center">
                      {funnelMetrics.map((item, index) => {
                        // Max width corresponds to percentage
                        const percentage = item.percentage;
                        return (
                          <div key={item.stage} className="space-y-2">
                            <div className="flex justify-between items-center text-xs font-black uppercase italic tracking-tight text-slate-700 gap-2">
                              <span className="truncate">{item.stage}</span>
                              <span className="text-indigo-600 shrink-0">{percentage}%</span>
                            </div>
                            <div className="h-6 w-full bg-slate-100 rounded-full overflow-hidden">
                              <motion.div 
                                initial={{ width: 0 }}
                                animate={{ width: `${percentage}%` }}
                                transition={{ duration: 0.8, delay: index * 0.1 }}
                                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-indigo-600 shadow-lg shadow-indigo-500/10"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* TAB 4: ANALISIS DEMOGRAFICO */}
            {activeTab === 'paso4' && (
              <div className="space-y-6 sm:space-y-8">
                
                {/* Demographic explanation card */}
                <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] shadow-sm border border-slate-100">
                  <div className="flex items-start gap-3 sm:gap-4">
                    <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center font-black italic shrink-0">4</div>
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase italic">Análisis Demográfico y de Entidades</h2>
                      <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-1">
                        Segmentación inteligente basada en la semántica de los handles para separar empresas de personas y géneros.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Dashboard counts & segments */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                  {demographyMetrics.categories.map((cat, i) => (
                    <button
                      key={cat.label}
                      onClick={() => setSelectedDemoTab(i)}
                      className={`p-5 sm:p-6 bg-white border rounded-3xl sm:rounded-[36px] text-left transition-all relative overflow-hidden ${selectedDemoTab === i ? 'ring-2 ring-slate-950/5 border-slate-400 shadow-md' : 'border-slate-100 hover:bg-slate-50'}`}
                    >
                      <span className="block text-[9px] font-black uppercase tracking-widest text-slate-400 mb-3 italic">{cat.label}</span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-3xl font-black text-slate-900 italic">{cat.count}</span>
                        <span className="text-sm font-bold text-indigo-600 italic">({cat.percentage}%)</span>
                      </div>
                      <p className="text-[9px] text-slate-400 font-bold uppercase mt-4 leading-relaxed">{cat.desc}</p>
                      
                      {/* Active indicator bar */}
                      <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-slate-100">
                        <div className={`h-full ${cat.color.split(' ')[0]} w-full`} style={{ width: `${cat.percentage}%` }} />
                      </div>
                    </button>
                  ))}
                </div>

                {/* Segment Contacts Listing */}
                <div className="bg-white rounded-3xl sm:rounded-[40px] shadow-sm border border-slate-100 overflow-hidden">
                  <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="min-w-0">
                      <h3 className="text-base font-black text-slate-900 uppercase italic tracking-tight">
                        Detalle de Segmentación: {demographyMetrics.categories[selectedDemoTab]?.label}
                      </h3>
                      <p className="text-xs text-slate-400 font-bold uppercase mt-1 tracking-wider">
                        {demographyMetrics.categories[selectedDemoTab]?.desc}
                      </p>
                    </div>
                    <span className="inline-flex px-4 py-2 bg-slate-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest italic shrink-0">
                      {demographyMetrics.categories[selectedDemoTab]?.count} Perfiles
                    </span>
                  </div>

                  {demographyMetrics.categories[selectedDemoTab]?.list.length === 0 ? (
                    <div className="p-16 text-center text-slate-400">
                      <User size={36} className="mx-auto text-slate-200 mb-2" />
                      <p className="text-xs font-black uppercase tracking-widest">No hay contactos en esta categoría</p>
                    </div>
                  ) : (() => {
                    const demoList = demographyMetrics.categories[selectedDemoTab]?.list || [];
                    const totalPaso4Pages = Math.max(1, Math.ceil(demoList.length / ITEMS_PER_PAGE));
                    const safePaso4Page = Math.min(paso4Page, totalPaso4Pages);
                    const paginatedDemo = demoList.slice(
                      (safePaso4Page - 1) * ITEMS_PER_PAGE,
                      safePaso4Page * ITEMS_PER_PAGE
                    );
                    return (
                      <>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[540px]">
                            <thead>
                              <tr className="bg-slate-50/25 border-b border-slate-100">
                                <th className="py-4 px-4 sm:px-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] italic">Nombre de Usuario</th>
                                <th className="py-4 px-4 sm:px-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] italic">Criterio de Inferencia Semántica</th>
                                <th className="py-4 px-4 sm:px-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] italic text-right">Puntaje / Score</th>
                                {selectedDemoTab === 3 && (
                                  <th className="py-4 px-4 sm:px-8 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] italic text-center w-48">Asignar Manualmente</th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {paginatedDemo.map((u, i) => (
                                <tr key={`${u.username}_${i}`} className="hover:bg-slate-50/50 transition-colors">
                                  <td className="py-4 px-4 sm:px-8 font-black text-slate-900 text-sm italic">
                                    @{u.username.replace(/^@/, '')}
                                  </td>
                                  <td className="py-4 px-4 sm:px-8 text-xs font-bold uppercase tracking-wider text-slate-400">
                                    {u.reason}
                                  </td>
                                  <td className="py-4 px-4 sm:px-8 text-right font-black text-slate-900 text-sm">
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 text-indigo-700 rounded-full text-xs font-black italic">
                                      {u.score} pts
                                    </span>
                                  </td>
                                  {selectedDemoTab === 3 && (
                                    <td className="py-4 px-4 sm:px-8 text-center whitespace-nowrap">
                                      <div className="inline-flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200">
                                        <button
                                          onClick={() => handleSaveOverride(u.username, 'Hombre')}
                                          title="Marcar como Masculino (Hombre)"
                                          className="w-8 h-8 rounded-lg text-[10px] font-black bg-white border border-slate-200 text-blue-600 hover:bg-blue-600 hover:text-white transition-all shadow-sm active:scale-95"
                                        >
                                          M
                                        </button>
                                        <button
                                          onClick={() => handleSaveOverride(u.username, 'Mujer')}
                                          title="Marcar como Femenino (Mujer)"
                                          className="w-8 h-8 rounded-lg text-[10px] font-black bg-white border border-slate-200 text-pink-600 hover:bg-pink-600 hover:text-white transition-all shadow-sm active:scale-95"
                                        >
                                          F
                                        </button>
                                        <button
                                          onClick={() => handleSaveOverride(u.username, 'B2B')}
                                          title="Marcar como Empresa (E)"
                                          className="w-8 h-8 rounded-lg text-[10px] font-black bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-600 hover:text-white transition-all shadow-sm active:scale-95"
                                        >
                                          E
                                        </button>
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="px-8 pb-6">
                          <PaginationControls
                            currentPage={safePaso4Page}
                            totalItems={demoList.length}
                            itemsPerPage={ITEMS_PER_PAGE}
                            onPageChange={setPaso4Page}
                            itemLabel="personas"
                          />
                        </div>
                      </>
                    );
                  })()}
                </div>

              </div>
            )}

          </motion.div>
        </AnimatePresence>
      </div>

      <OrganicReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        followers={followers}
        organicFollows={organicFollows}
        selectedMonth={selectedMonth}
        activeQuarter={activeQuarter}
        classifyUser={classifyUser}
        monthsInQuarter={monthsInQuarter}
      />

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
