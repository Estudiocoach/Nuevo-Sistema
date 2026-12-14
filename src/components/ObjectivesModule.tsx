import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { Target, TrendingUp, Users, CheckCircle2, Calendar, Share2, MousePointer2, UserPlus, FileText, ChevronRight, LayoutGrid, Clock, Activity } from 'lucide-react';
import { Campaign, CalendarContent, Task, Contact, Follower, Interaction, Quarter, OrganicFollow, Property } from '../types';
import { matchesCampaignQuarter } from '../lib/campaignUtils';

interface ObjectivesModuleProps {
  allCampaigns: Campaign[];
  tasks: Task[];
  contacts: Contact[];
  organicFollows: OrganicFollow[];
  interactions: Interaction[];
  properties: Property[];
  activeQuarter: Quarter;
  activeClientId: string | null;
}

const ObjectivesModule: React.FC<ObjectivesModuleProps> = ({ 
  allCampaigns, 
  tasks, 
  contacts, 
  organicFollows, 
  interactions,
  properties,
  activeQuarter,
  activeClientId
}) => {
  const [selectedKRIds, setSelectedKRIds] = React.useState<string[]>(['content', 'cartera', 'vistas']);
  const [selectedTrackingIds, setSelectedTrackingIds] = React.useState<string[]>(['cartera_producida', 'review']);
  const [isSelectorOpen, setIsSelectorOpen] = React.useState<'kr' | 'tracking' | 'targets' | null>(null);
  const [okrCategory] = React.useState<'client'>('client');
  const [isEditing, setIsEditing] = React.useState(false);

  // Custom states for real estate objectives tracking
  const [captacionesReal, setCaptacionesReal] = React.useState<number>(5);
  const [propiedadesEnCarteraReal, setPropiedadesEnCarteraReal] = React.useState<number>(-1);
  const [completedReportMonths, setCompletedReportMonths] = React.useState<Record<string, string[]>>({});
  const [openModalId, setOpenModalId] = React.useState<string | null>(null);
  const [advertisedIds, setAdvertisedIds] = React.useState<string[]>([]);
  const [isLandingPageReady, setIsLandingPageReady] = React.useState<boolean>(false);

  // Sync manual slider default state once with current 'Por Ingresar' count
  React.useEffect(() => {
    if (properties && properties.length > 0) {
      const dbCount = properties.filter(p => {
        const s = p.status?.toLowerCase();
        return s === 'por ingresar' || s === 'ingresando';
      }).length;
      if (propiedadesEnCarteraReal === -1) {
        setPropiedadesEnCarteraReal(dbCount > 0 ? dbCount : 5);
      }
    } else if (propiedadesEnCarteraReal === -1) {
      setPropiedadesEnCarteraReal(5);
    }
  }, [properties, propiedadesEnCarteraReal]);

  const updateCaptaciones = (val: number) => {
    setCaptacionesReal(Math.max(0, val));
  };
  const updateAdvertised = (nextIds: string[]) => {
    setAdvertisedIds(nextIds);
  };

  // Client+Quarter-specific state with manual targets
  const [quarterData, setQuarterData] = React.useState<Record<string, { title: string, desc: string, targets: Record<string, number> }>>({
    'all_Q1-2026': { 
      title: 'Sentar Bases de Crecimiento', 
      desc: 'Enfoque en estructura y procesos core.',
      targets: { cartera: 100, vistas: 10000, likes: 500, interact: 200, posteos: 20, propiedades_en_cartera: 10, propiedades_anunciadas: 5, captaciones: 5 }
    },
    'all_Q2-2026': { 
      title: 'OKR Estratégico Q2 2026', 
      desc: 'Lograr una sincronización perfecta entre la producción de contenido y la entrega al cliente, mientras se escala la base de relaciones.',
      targets: { cartera: 200, vistas: 50000, likes: 2500, interact: 1000, posteos: 40, propiedades_en_cartera: 15, propiedades_anunciadas: 8, captaciones: 10 }
    }
  });

  const [customVariables, setCustomVariables] = React.useState<any[]>([]);
  const [isCreatingVar, setIsCreatingVar] = React.useState(false);

  const clientKey = activeClientId || 'all';
  const qId = activeQuarter || 'Q2-2026';
  const stateKey = `${clientKey}_${qId}`;
  
  const currentQData = quarterData[stateKey] || { 
    title: 'Nuevo Objetivo', 
    desc: 'Define la meta para este periodo y cliente.',
    targets: { cartera: 120, vistas: 15000, likes: 800, interact: 300, posteos: 25, propiedades_en_cartera: 10, propiedades_anunciadas: 5, captaciones: 5 }
  };

  const updateQData = (updates: any) => {
    setQuarterData(prev => ({
      ...prev,
      [stateKey]: { ...currentQData, ...updates }
    }));
  };

  const setTarget = (key: string, val: number) => {
    updateQData({
      targets: { ...currentQData.targets, [key]: val }
    });
  };

  // Quarter Months Mapping (Global util for the component)
  const quarterMonths: Record<string, string[]> = {
    'Q1': ['Enero 2026', 'Febrero 2026', 'Marzo 2026'],
    'Q2': ['Abril 2026', 'Mayo 2026', 'Junio 2026'],
    'Q3': ['Julio 2026', 'Agosto 2026', 'Septiembre 2026'],
    'Q4': ['Octubre 2026', 'Noviembre 2026', 'Diciembre 2026']
  };

  const getQuarterMonths = (q: Quarter) => {
    return quarterMonths[q] || [];
  };

  // --- Metrics Calculation ---
  const stats = useMemo(() => {
    const currentQuarterCampaigns = (allCampaigns || []).filter(c => matchesCampaignQuarter(c, activeQuarter));
    const allContents: CalendarContent[] = currentQuarterCampaigns.flatMap(c => 
      (c?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []))
    );

    const now = new Date();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const months = getQuarterMonths(activeQuarter);

    // Helper for monthly split
    const monthlyStats = months.map(m => {
      const mContents = allContents.filter(c => (c as any).month === m);
      const mHecho = mContents.filter(c => ['Publicado', 'Aprobado', 'Hecho'].includes(c.status as string)).length;
      const mProgress = mContents.length > 0 ? (mHecho / mContents.length) * 100 : 0;
      
      const mFollows = organicFollows.filter(o => o.month === m).length;
      const mGoalFollows = 200; // Monthly constant for now
      
      return {
        name: m,
        contentProgress: mProgress,
        followCount: mFollows,
        followProgress: Math.min(100, (mFollows / mGoalFollows) * 100)
      };
    });

    // 1. % Avance Contenido (Hechos)
    const completedContent = allContents.filter(c => ['Publicado', 'Aprobado', 'Hecho'].includes(c.status as string)).length;
    const contentProgress = allContents.length > 0 ? (completedContent / allContents.length) * 100 : 0;

    // 2. Cartera Activa (Total Contactos vs Meta)
    const activeContacts = contacts.length;
    const carteraProgress = Math.min(100, (activeContacts / (currentQData.targets.cartera || 1)) * 100);

    // 3. Redes Sociales (Métricas de allContents)
    const totalViews = allContents.reduce((acc, c) => acc + (c.metrics?.views || 0), 0);
    const totalLikes = allContents.reduce((acc, c) => acc + (c.metrics?.likes || 0), 0);
    const totalContentInteractions = allContents.reduce((acc, c) => acc + (c.metrics?.shares || 0) + (c.metrics?.comments || 0), 0);
    const recentInteractions = interactions.filter(i => new Date(i.timestamp) >= thirtyDaysAgo).length;
    
    const vistasProgress = Math.min(100, (totalViews / (currentQData.targets.vistas || 1)) * 100);
    const likesProgress = Math.min(100, (totalLikes / (currentQData.targets.likes || 1)) * 100);
    const interactionsProgress = Math.min(100, ((totalContentInteractions + recentInteractions) / (currentQData.targets.interact || 1)) * 100);

    // 4. Posteos Publicados (Solo los con status 'Publicado')
    const publishedCount = allContents.filter(c => c.status === 'Publicado').length;
    const publishedProgress = Math.min(100, (publishedCount / (currentQData.targets.posteos || 1)) * 100);

    // 5. Eficacia de Revisión (Tiempo promedio)
    let totalReviewTime = 0;
    let reviewCount = 0;
    allContents.forEach(c => {
      if (c.statusHistory && c.statusHistory.length > 1) {
        for (let i = 0; i < c.statusHistory.length - 1; i++) {
          const entry = c.statusHistory[i];
          if (entry.status === 'Review' || entry.status === 'Revisar') {
            const nextEntry = c.statusHistory[i+1];
            totalReviewTime += new Date(nextEntry.timestamp).getTime() - new Date(entry.timestamp).getTime();
            reviewCount++;
          }
        }
      }
    });
    const avgReviewHours = reviewCount > 0 ? (totalReviewTime / (reviewCount * 1000 * 60 * 60)) : 0;
    const reviewEfficiency = Math.max(0, 100 - (avgReviewHours / 48) * 100); 

    // Real Estate Calculations:
    // 1. Cartera Activa producida (Metas y porcentaje de propiedades activas producidas)
    const activePropsList = properties.filter(p => {
      const s = p.status?.toLowerCase();
      return s === 'por ingresar' || s === 'ingresando';
    });
    const activePropsCount = activePropsList.length;
    const producedPropsList = activePropsList.filter(p => p.status === 'Producido' || p.expedienteLink || p.checklist.videoHorizontal || p.checklist.historia || p.checklist.carrusel || p.checklist.expedienteDrive);
    const producedPropsCount = producedPropsList.length;
    const carteraProducidaProgress = activePropsCount > 0 ? (producedPropsCount / activePropsCount) * 100 : 0;

    // 2. Numero de propiedades en la cartera activa vs objetivo manual
    const realPropsCount = activePropsCount;
    const activePropsProgress = Math.min(100, (realPropsCount / (currentQData.targets.propiedades_en_cartera || 1)) * 100);

    // 3. Reportes en el mes (3 checks con los nombres de cada mes del Q)
    const reportsKey = `${activeClientId || 'all'}_${activeQuarter}`;
    const currentCompletedMonths = completedReportMonths[reportsKey] || [];
    const quarterMonthsList = getQuarterMonths(activeQuarter);
    const presentedReportsCount = currentCompletedMonths.filter(m => quarterMonthsList.includes(m)).length;
    const reportsProgress = quarterMonthsList.length > 0 ? (presentedReportsCount / quarterMonthsList.length) * 100 : 0;

    // 4. Propiedades anunciadas
    const advertisedRealCount = advertisedIds.filter(id => properties.some(p => p.id === id && p.status !== 'Vendido')).length;
    const advertisedProgress = Math.min(100, (advertisedRealCount / (currentQData.targets.propiedades_anunciadas || 1)) * 100);

    // 5. Captaciones logradas (ajustable de forma manual)
    const captacionesProgress = Math.min(105, (captacionesReal / (currentQData.targets.captaciones || 1)) * 100);
    const landingPageProgress = isLandingPageReady ? 100 : 0;

    return {
      contentProgress,
      carteraProgress,
      activeContacts,
      totalViews,
      vistasProgress,
      totalLikes,
      likesProgress,
      interactionsProgress,
      totalInteractions: totalContentInteractions + recentInteractions,
      publishedCount,
      publishedProgress,
      reviewEfficiency,
      monthlyStats,
      carteraProducidaProgress,
      activePropsCount,
      producedPropsCount,
      activePropsProgress,
      realPropsCount,
      reportsProgress,
      presentedReportsCount,
      quarterMonthsListLength: quarterMonthsList.length,
      advertisedRealCount,
      advertisedProgress,
      captacionesProgress,
      landingPageProgress
    };
  }, [allCampaigns, contacts, interactions, organicFollows, properties, currentQData.targets, activeQuarter, completedReportMonths, advertisedIds, captacionesReal, propiedadesEnCarteraReal, activeClientId, isLandingPageReady]);

  const allPossibleMetrics = [
    { id: 'content', label: 'Avance Producción', value: stats.contentProgress, icon: <LayoutGrid size={20} />, color: 'blue', detail: `${Math.round(stats.contentProgress)}% contenidos listos` },
    { id: 'landing', label: 'Landing Page Cliente', value: stats.landingPageProgress, icon: <FileText size={20} />, color: 'violet', detail: isLandingPageReady ? 'Lista!' : 'En proceso' },
    { id: 'cartera', label: 'Cartera CRM', value: stats.carteraProgress, icon: <Users size={20} />, color: 'emerald', detail: `${stats.activeContacts} / ${currentQData.targets.cartera || 1} contactos` },
    { id: 'cartera_producida', label: 'Cartera Activa Producida', value: stats.carteraProducidaProgress, icon: <FileText size={20} />, color: 'teal', detail: `${stats.producedPropsCount} de ${stats.activePropsCount} prop. producidas` },
    { id: 'propiedades_en_cartera', label: 'Propiedades en Cartera', value: stats.activePropsProgress, icon: <LayoutGrid size={20} />, color: 'sky', detail: `${stats.realPropsCount} / ${currentQData.targets.propiedades_en_cartera || 1} propiedades` },
    { id: 'reportes', label: 'Reportes en el Mes', value: stats.reportsProgress, icon: <FileText size={20} />, color: 'purple', detail: `${stats.presentedReportsCount} de ${stats.quarterMonthsListLength} meses listos` },
    { id: 'anunciadas', label: 'Propiedades Anunciadas', value: stats.advertisedProgress, icon: <Share2 size={20} />, color: 'pink', detail: `${stats.advertisedRealCount} de ${currentQData.targets.propiedades_anunciadas || 1} en pauta` },
    { id: 'captaciones', label: 'Captaciones Logradas', value: stats.captacionesProgress, icon: <Target size={20} />, color: 'amber', detail: `${captacionesReal} / ${currentQData.targets.captaciones || 1} captadas` },
    { id: 'vistas', label: 'Visualizaciones', value: stats.vistasProgress, icon: <TrendingUp size={20} />, color: 'indigo', detail: `${stats.totalViews.toLocaleString()} views` },
    { id: 'likes', label: 'Likes Totales', value: stats.likesProgress, icon: <Activity size={20} />, color: 'pink', detail: `${stats.totalLikes.toLocaleString()} likes` },
    { id: 'interact', label: 'Interacciones', value: stats.interactionsProgress, icon: <MousePointer2 size={20} />, color: 'orange', detail: `${stats.totalInteractions} activas` },
    { id: 'posteos', label: 'Contenido Publicado', value: stats.publishedProgress, icon: <Share2 size={20} />, color: 'purple', detail: `${stats.publishedCount} posteos online` },
    { id: 'review', label: 'Promesa Review', value: stats.reviewEfficiency, icon: <Clock size={20} />, color: 'amber', detail: `${Math.round(stats.reviewEfficiency)}% eficacia` },
    ...customVariables.map(cv => ({
      id: cv.id,
      label: cv.label,
      value: 0,
      icon: <Activity size={20} />,
      color: cv.category === 'team' ? 'indigo' : 'emerald',
      detail: `Meta: ${cv.goal} (Custom)`
    }))
  ];

  const mainKRs = allPossibleMetrics.filter(m => selectedKRIds.includes(m.id));
  const activeTracking = allPossibleMetrics.filter(m => selectedTrackingIds.includes(m.id));
  
  const globalProgress = useMemo(() => {
    if (mainKRs.length === 0) return 0;
    return mainKRs.reduce((acc, kr) => acc + kr.value, 0) / mainKRs.length;
  }, [mainKRs]);

  const [newVarData, setNewVarData] = React.useState({ label: '', goal: '', category: 'team' as 'team' | 'client' });

  const handleCreateVar = () => {
    if (!newVarData.label) return;
    const newId = `custom-${Date.now()}`;
    setCustomVariables(prev => [...prev, { ...newVarData, id: newId }]);
    setNewVarData({ label: '', goal: '', category: 'team' });
    setIsCreatingVar(false);
  };

  const toggleSelection = (id: string, type: 'kr' | 'tracking') => {
    const setter = type === 'kr' ? setSelectedKRIds : setSelectedTrackingIds;
    const current = type === 'kr' ? selectedKRIds : selectedTrackingIds;
    const max = type === 'kr' ? 3 : 2;
    
    if (current.includes(id)) {
      if (current.length > 1) setter(current.filter(i => i !== id));
    } else {
      if (current.length < max) setter([...current, id]);
    }
  };

  const KRCard: React.FC<{ kr: any }> = ({ kr }) => {
    return (
      <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[32px] border border-slate-100 hover:border-blue-200 transition-all shadow-sm hover:shadow-xl hover:shadow-blue-50/50 group flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-4 mb-6">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 shadow-lg bg-${kr.color}-50 text-${kr.color}-600`}>
              {kr.icon}
            </div>
            <div>
              <h4 className="text-sm font-black text-[#1E293B] uppercase italic leading-none">{kr.label}</h4>
              <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mt-1">META TRIMESTRAL</p>
            </div>
          </div>
          
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[24px] font-black text-[#0F172A] italic">{Math.round(kr.value)}%</span>
              <div className="flex items-center gap-1 text-[10px] font-black text-emerald-500 uppercase tracking-widest">
                 <TrendingUp size={12} />
                 {kr.detail}
              </div>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden font-semibold">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(kr.value, 100)}%` }}
                className={`h-full bg-${kr.color}-600 transition-all`}
              />
            </div>
            <p className="text-[8px] font-black text-slate-300 uppercase tracking-widest text-right">Cálculo basado en datos reales</p>
          </div>
        </div>

        {/* Action Controls for specific tracking variables */}
        {kr.id === 'landing' && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100 font-semibold">
            <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider">Estado:</span>
            <button 
              onClick={(e) => { e.stopPropagation(); setIsLandingPageReady(!isLandingPageReady); }}
              className={`px-3 py-1.5 rounded-xl text-[8px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-sm ${isLandingPageReady ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-800'}`}
            >
              {isLandingPageReady ? 'Completado' : 'Marcar como Lista'}
            </button>
          </div>
        )}
        {kr.id === 'reportes' && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100 font-semibold">
            <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider">Planificación:</span>
            <button 
              onClick={(e) => { e.stopPropagation(); setOpenModalId('reportes'); }}
              className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-[8px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-sm"
            >
              Gestionar
            </button>
          </div>
        )}

        {kr.id === 'anunciadas' && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100 font-semibold">
            <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider">Pauta Ads:</span>
            <button 
              onClick={(e) => { e.stopPropagation(); setOpenModalId('anunciadas'); }}
              className="px-3 py-1.5 bg-pink-600 hover:bg-pink-700 text-white rounded-xl text-[8px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-sm"
            >
              Seleccionar
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-3 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-8 sm:space-y-12">
      {/* Header */}
      <section>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 mb-6 sm:mb-12">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-blue-600 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-blue-100 shrink-0">
              <Target size={22} className="sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-4xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">Objetivos de Rendimiento</h1>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.15em] sm:tracking-[0.2em] mt-1">Panel de Control de OKRs y Métricas en Tiempo Real</p>
            </div>
          </div>

          {/* Removed okrCategory toggle */}
        </div>

        {/* Global Objective Card */}
        <div className="bg-white rounded-3xl sm:rounded-[48px] border border-slate-100 shadow-sm overflow-hidden mb-8 sm:mb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
            {/* Left side: Objectives */}
            <div className="lg:col-span-8 p-5 sm:p-8 lg:p-12 space-y-6 sm:space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 group">
                <div className="space-y-1 min-w-0">
                  <div className={`inline-flex px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-[0.2em] mb-2 bg-emerald-500 text-white`}>
                    Metas Cliente
                  </div>
                  {isEditing ? (
                    <input 
                      value={currentQData.title}
                      onChange={(e) => updateQData({ title: e.target.value })}
                      className="w-full bg-slate-50 border-b-2 border-blue-500 text-2xl sm:text-3xl font-black italic uppercase tracking-tighter focus:outline-none py-1"
                      autoFocus
                    />
                  ) : (
                    <h2 className="text-2xl sm:text-3xl font-black italic uppercase tracking-tighter text-[#0F172A] break-words">{currentQData.title}</h2>
                  )}
                  <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.3em]">Horizonte: {activeQuarter}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button 
                    onClick={() => setIsEditing(!isEditing)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-full text-[8px] font-black uppercase tracking-widest text-slate-600 transition-all flex items-center gap-2"
                  >
                    <FileText size={12} /> {isEditing ? 'Guardar' : 'Editar OKR'}
                  </button>
                  <button 
                    onClick={() => setIsSelectorOpen('targets')}
                    className="px-4 py-2 bg-slate-900 hover:bg-black rounded-full text-[8px] font-black uppercase tracking-widest text-white transition-all shadow-lg shadow-slate-200"
                  >
                    Metas Manuales
                  </button>
                </div>
              </div>

              <div className="bg-slate-50/50 p-5 sm:p-8 rounded-3xl sm:rounded-[32px] border border-slate-100/50 min-h-[120px] sm:min-h-[140px] flex flex-col justify-center">
                {isEditing ? (
                  <textarea 
                    value={currentQData.desc}
                    onChange={(e) => updateQData({ desc: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-2xl p-4 text-[#1E293B] font-medium leading-relaxed focus:ring-2 focus:ring-blue-500 focus:outline-none h-32"
                  />
                ) : (
                  <p className="text-[#1E293B] font-medium leading-relaxed text-base sm:text-xl italic text-slate-700">
                    "{currentQData.desc}"
                  </p>
                )}
              </div>
            </div>

            {/* Right side: Minimal Progress Percentage */}
            <div className="lg:col-span-4 bg-[#0F172A] p-6 sm:p-10 lg:p-12 flex flex-col items-center justify-center relative overflow-hidden text-center">
              <div className="absolute top-0 right-0 p-4 text-white/5 pointer-events-none">
                 <Target size={240} />
              </div>
              
              <div className="relative z-10 w-full">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-blue-500/20 rounded-full border border-blue-500/20 mb-4 sm:mb-6">
                  <span className="text-[9px] font-black text-blue-400 uppercase tracking-widest leading-none">Progreso General Q</span>
                </div>
                
                <div className="flex flex-col items-center justify-center">
                  <span className="text-6xl sm:text-8xl lg:text-[120px] font-black text-white italic tracking-tighter leading-none mb-2 tabular-nums">
                    {Math.round(globalProgress)}%
                  </span>
                  
                  <div className="w-full max-w-[200px] h-3 bg-white/10 rounded-full overflow-hidden shadow-inner mt-4">
                    <motion.div 
                      key={globalProgress}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.round(globalProgress)}%` }}
                      className="h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>


      {/* KR Section: LARGER CARDS */}
      <section className="space-y-6 sm:space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 sm:px-4">
          <div className="flex items-center gap-3">
            <div className="w-2 h-8 bg-blue-600 rounded-full shrink-0" />
            <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Key Results Prioritarios</h3>
          </div>
          <button 
            onClick={() => setIsSelectorOpen('kr')}
            className="px-6 py-2.5 sm:py-2 bg-blue-600 text-white rounded-full text-[10px] font-black uppercase tracking-widest transition-all shadow-lg shadow-blue-200 hover:scale-105 active:scale-95 w-full sm:w-auto text-center"
          >
            Configurar KR
          </button>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-8">
          {mainKRs.map(kr => (
            <div key={kr.id} className="bg-white p-5 sm:p-8 md:p-10 rounded-3xl sm:rounded-[48px] border-2 border-slate-100 shadow-sm hover:shadow-2xl hover:shadow-blue-100/50 transition-all hover:-translate-y-2 group flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-8">
                  <div className={`w-16 h-16 rounded-[24px] flex items-center justify-center transition-transform group-hover:rotate-6 bg-${kr.color}-50 text-${kr.color}-600`}>
                    {React.cloneElement(kr.icon as React.ReactElement<{ size?: number }>, { size: 32 })}
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Estado Actual</span>
                    <div className={`px-3 py-1 rounded-full inline-block text-[8px] font-black uppercase tracking-widest ${kr.value >= 100 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                      {kr.value >= 100 ? 'Completado' : 'En Progreso'}
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <div>
                    <h4 className="text-[11px] font-black text-[#0F172A] uppercase tracking-widest mb-2 leading-tight">{kr.label}</h4>
                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{kr.detail}</p>
                  </div>

                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-5xl font-black text-[#0F172A] italic tracking-tighter">{Math.round(kr.value)}%</span>
                    <TrendingUp size={24} className="text-emerald-500 opacity-60" />
                  </div>

                  <div className="h-4 bg-slate-50 rounded-full overflow-hidden border border-slate-100">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(kr.value, 100)}%` }}
                      className={`h-full bg-${kr.color}-600 rounded-full`}
                    />
                  </div>
                </div>
              </div>

              {/* Action Controls for specific key results */}
              {kr.id === 'reportes' && (
                <div className="mt-6 pt-6 border-t border-slate-100 space-y-3 text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider font-semibold">Cumplimiento Mensual:</span>
                    <button 
                      onClick={(e) => { e.stopPropagation(); setOpenModalId('reportes'); }}
                      className="text-[8px] font-black uppercase tracking-widest text-[#0F172A] hover:text-purple-600 transition-colors"
                    >
                      Pantalla Completa ↗
                    </button>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {getQuarterMonths(activeQuarter).map(month => {
                      const reportsKey = `${activeClientId || 'all'}_${activeQuarter}`;
                      const currentCompletedMonths = completedReportMonths[reportsKey] || [];
                      const isChecked = currentCompletedMonths.includes(month);
                      return (
                        <label 
                          key={month} 
                          onClick={(e) => e.stopPropagation()} 
                          className="flex items-center gap-2.5 cursor-pointer select-none group text-slate-700 hover:text-purple-700 transition-colors py-1.5 px-3 bg-slate-50 hover:bg-purple-50/40 rounded-xl border border-slate-200/40"
                        >
                          <input 
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              const next = isChecked 
                                ? currentCompletedMonths.filter(m => m !== month)
                                : [...currentCompletedMonths, month];
                              setCompletedReportMonths(prev => ({
                                ...prev,
                                [reportsKey]: next
                              }));
                            }}
                            className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 w-4 h-4 cursor-pointer"
                          />
                          <span className="text-[10px] font-black uppercase tracking-wider">{month.split(' ')[0]}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {kr.id === 'anunciadas' && (
                <div className="flex items-center justify-between mt-6 pt-6 border-t border-slate-100">
                  <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider font-semibold">Propiedades:</span>
                  <button 
                    onClick={(e) => { e.stopPropagation(); setOpenModalId('anunciadas'); }}
                    className="px-4 py-2 bg-pink-600 hover:bg-pink-700 text-white rounded-xl text-[9px] font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95 shadow-md shadow-pink-100"
                  >
                    Marcar pauta
                  </button>
                </div>
              )}
            </div>
          ))}
          {mainKRs.length < 3 && (
            <button 
              onClick={() => setIsSelectorOpen('kr')}
              className="bg-slate-50 rounded-[48px] border-4 border-dashed border-slate-200 flex flex-col items-center justify-center text-slate-300 hover:text-blue-500 hover:border-blue-200 transition-all min-h-[360px]"
            >
              <LayoutGrid size={48} className="mb-4 opacity-40" />
              <span className="text-sm font-black uppercase tracking-widest">Elegir Key Result</span>
            </button>
          )}
        </div>
      </section>

      {/* Tracking Vars Section */}
      <section className="space-y-6 sm:space-y-8 pt-8 sm:pt-12 border-t-2 border-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Variables de Seguimiento</h3>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Monitoreo Salud Operativa</p>
          </div>
          <div className="flex flex-wrap gap-2.5 sm:gap-4 w-full sm:w-auto">
            <button 
              onClick={() => setIsCreatingVar(true)}
              className="flex-1 sm:flex-initial px-5 sm:px-6 py-2.5 sm:py-2 bg-white border-2 border-slate-900 rounded-full text-[9px] font-black text-[#0F172A] uppercase tracking-widest hover:bg-[#0F172A] hover:text-white transition-all shadow-sm text-center"
            >
              Nueva Variable
            </button>
            <button 
              onClick={() => setIsSelectorOpen('tracking')}
              className="flex-1 sm:flex-initial px-5 sm:px-6 py-2.5 sm:py-2 bg-slate-100 hover:bg-slate-200 rounded-full text-[9px] font-black text-slate-500 uppercase tracking-widest transition-all text-center"
            >
              Panel Setup
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-8">
          {activeTracking.map((kr) => (
            <KRCard key={kr.id} kr={kr} />
          ))}
        </div>
      </section>

      {/* Targets Selector Modal */}
      {isSelectorOpen === 'targets' && (
        <div className="fixed inset-0 bg-[#0F172A]/80 backdrop-blur-md z-[120] flex items-center justify-center p-2.5 sm:p-6">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white w-full max-w-lg rounded-3xl sm:rounded-[40px] max-h-[92dvh] overflow-y-auto flex flex-col shadow-2xl"
          >
            <div className="p-5 sm:p-8 bg-slate-50 border-b border-slate-100 flex justify-between items-center gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-black italic uppercase tracking-tighter text-[#0F172A]">Objetivos Reales Q</h3>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Define las metas numéricas para este periodo</p>
              </div>
              <button onClick={() => setIsSelectorOpen(null)} className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center shrink-0">✕</button>
            </div>
            
            <div className="p-5 sm:p-8 space-y-4 sm:space-y-6 max-h-[55vh] overflow-y-auto overscroll-contain custom-scrollbar">
              {[
                { key: 'cartera', label: 'Cartera Activa (Total Contactos)', icon: <Users size={16} /> },
                { key: 'propiedades_en_cartera', label: 'Meta Propiedades en Cartera', icon: <LayoutGrid size={16} /> },
                { key: 'propiedades_anunciadas', label: 'Meta Propiedades Anunciadas', icon: <Share2 size={16} /> },
                { key: 'captaciones', label: 'Meta Captaciones Logradas', icon: <Target size={16} /> },
                { key: 'vistas', label: 'Meta Visualizaciones', icon: <TrendingUp size={16} /> },
                { key: 'likes', label: 'Meta Likes', icon: <Activity size={16} /> },
                { key: 'interact', label: 'Meta Interacciones', icon: <MousePointer2 size={16} /> },
                { key: 'posteos', label: 'Meta Publicaciones', icon: <Share2 size={16} /> },
              ].map(target => (
                <div key={target.key} className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 sm:gap-8 p-3.5 sm:p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="text-blue-600 shrink-0">{target.icon}</div>
                    <span className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest">{target.label}</span>
                  </div>
                  <input 
                    type="number"
                    value={currentQData.targets[target.key] !== undefined ? currentQData.targets[target.key] : 0}
                    onChange={(e) => setTarget(target.key, parseInt(e.target.value) || 0)}
                    className="w-20 sm:w-24 bg-white border border-slate-200 rounded-lg p-2 text-right font-black focus:outline-none focus:ring-2 focus:ring-blue-500 ml-auto shrink-0"
                  />
                </div>
              ))}
            </div>

            <div className="p-5 sm:p-8 bg-[#0F172A] flex justify-end shrink-0">
              <button 
                onClick={() => setIsSelectorOpen(null)}
                className="w-full sm:w-auto px-8 py-3 bg-blue-600 text-white rounded-full text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-transform shadow-lg shadow-blue-900 text-center"
              >
                Guardar Objetivos
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Selector Modal */}
      {isSelectorOpen && (
        <div className="fixed inset-0 bg-[#0F172A]/80 backdrop-blur-md z-[100] flex items-center justify-center p-2.5 sm:p-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white w-full max-w-2xl rounded-3xl sm:rounded-[40px] max-h-[92dvh] overflow-y-auto flex flex-col shadow-2xl"
          >
            <div className="p-5 sm:p-8 bg-slate-50 border-b border-slate-100 flex justify-between items-center gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-black italic uppercase tracking-tighter text-[#0F172A]">
                  Seleccionar {isSelectorOpen === 'kr' ? 'Key Results' : 'Variables'}
                </h3>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Elige hasta 3 para visualizar</p>
              </div>
              <button 
                onClick={() => setIsSelectorOpen(null)}
                className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50 transition-colors shrink-0"
              >
                ✕
              </button>
            </div>
            
            <div className="p-5 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 overflow-y-auto max-h-[60vh]">
              {allPossibleMetrics.map(m => {
                const isSelected = isSelectorOpen === 'kr' 
                  ? selectedKRIds.includes(m.id) 
                  : selectedTrackingIds.includes(m.id);
                
                const limit = isSelectorOpen === 'kr' ? 3 : 2;
                const currentCount = isSelectorOpen === 'kr' ? selectedKRIds.length : selectedTrackingIds.length;
                const isDisabled = !isSelected && currentCount >= limit;

                return (
                  <button
                    key={m.id}
                    disabled={isDisabled}
                    onClick={() => {
                      if (isSelectorOpen === 'kr' || isSelectorOpen === 'tracking') {
                        toggleSelection(m.id, isSelectorOpen);
                      }
                    }}
                    className={`flex items-center gap-3 sm:gap-4 p-4 sm:p-5 rounded-2xl sm:rounded-[24px] border-2 transition-all text-left group ${
                      isSelected 
                        ? `bg-${m.color}-50 border-${m.color}-200` 
                        : isDisabled ? "opacity-20 grayscale border-slate-50 cursor-not-allowed" : "bg-white border-slate-100 hover:border-slate-200 opacity-60 hover:opacity-100"
                    }`}
                  >
                    <div className={`p-2 rounded-xl bg-white shadow-sm text-${m.color}-600 shrink-0`}>
                      {m.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase text-[#0F172A]">{m.label}</p>
                      <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">{m.detail}</p>
                    </div>
                  </button>
                );
              })}

              <button
                className="flex items-center gap-3 sm:gap-4 p-4 sm:p-5 rounded-2xl sm:rounded-[24px] border-2 border-dashed border-slate-200 bg-slate-50 opacity-60 hover:opacity-100 hover:border-slate-300 transition-all text-left group"
              >
                <div className="p-2 rounded-xl bg-white shadow-sm text-slate-400 shrink-0">
                  <UserPlus size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase text-slate-400 italic leading-none">Crear Nueva Variable</p>
                  <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mt-1">(Próximamente)</p>
                </div>
              </button>
            </div>

            <div className="p-5 sm:p-8 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0">
              <button 
                onClick={() => setIsSelectorOpen(null)}
                className="w-full sm:w-auto px-8 py-3 bg-[#0F172A] text-white rounded-full text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-transform text-center"
              >
                Confirmar Selección
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Create Variable Modal */}
      {isCreatingVar && (
        <div className="fixed inset-0 bg-[#0F172A]/90 backdrop-blur-xl z-[110] flex items-center justify-center p-2.5 sm:p-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white w-full max-w-md rounded-3xl sm:rounded-[48px] max-h-[92dvh] overflow-y-auto flex flex-col shadow-2xl border border-slate-100"
          >
            <div className="p-5 sm:p-8 md:p-10 bg-slate-50 border-b border-slate-100 flex justify-between items-center gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-black italic uppercase tracking-tighter text-[#0F172A]">Nueva Variable</h3>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Define una métrica de seguimiento</p>
              </div>
              <button 
                onClick={() => setIsCreatingVar(false)}
                className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50 transition-colors shrink-0"
              >
                ✕
              </button>
            </div>
            
            <div className="p-5 sm:p-8 md:p-10 space-y-6 sm:space-y-8">
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-2">Categoría</label>
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  <button 
                    onClick={() => setNewVarData(d => ({ ...d, category: 'team' }))}
                    className={`py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest border-2 transition-all ${newVarData.category === 'team' ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-100 text-slate-400 hover:border-indigo-100'}`}
                  >
                    Equipo
                  </button>
                  <button 
                    onClick={() => setNewVarData(d => ({ ...d, category: 'client' }))}
                    className={`py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest border-2 transition-all ${newVarData.category === 'client' ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-100 text-slate-400 hover:border-emerald-100'}`}
                  >
                    Cliente
                  </button>
                </div>
              </div>

              <div className="space-y-4 sm:space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-2">Nombre de Variable</label>
                  <input 
                    placeholder="Ej: Engagement Rate"
                    value={newVarData.label}
                    onChange={(e) => setNewVarData(d => ({ ...d, label: e.target.value }))}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-4 text-[#0F172A] font-black uppercase italic tracking-tighter focus:bg-white focus:border-blue-500 transition-all outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-2">Meta Mensual</label>
                  <input 
                    placeholder="Ej: > 5% o 200 units"
                    value={newVarData.goal}
                    onChange={(e) => setNewVarData(d => ({ ...d, goal: e.target.value }))}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-4 text-[#1E293B] font-medium focus:bg-white focus:border-blue-500 transition-all outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-8 md:p-10 bg-slate-50 border-t border-slate-100 shrink-0">
              <button 
                onClick={handleCreateVar}
                className="w-full py-4 bg-[#0F172A] text-white rounded-[24px] text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-xl shadow-slate-200"
              >
                Crear Metrica
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Reportes del Mes Modal */}
      {openModalId === 'reportes' && (
        <div className="fixed inset-0 bg-[#0F172A]/80 backdrop-blur-md z-[120] flex items-center justify-center p-2.5 sm:p-6">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white w-full max-w-md rounded-3xl sm:rounded-[40px] max-h-[92dvh] overflow-y-auto flex flex-col shadow-2xl border border-slate-100 text-left"
          >
            <div className="p-5 sm:p-8 bg-slate-50 border-b border-slate-100 flex justify-between items-center gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-black italic uppercase tracking-tighter text-[#0F172A]">Reportes del Periodo</h3>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Aprobaciones Mensuales de Reportes del Q</p>
              </div>
              <button 
                onClick={() => setOpenModalId(null)} 
                className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 transition-colors text-xs font-bold shrink-0"
              >
                ✕
              </button>
            </div>
            
            <div className="p-5 sm:p-8 space-y-5 sm:space-y-6">
              <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Marcar meses entregados y validados:</span>
              <div className="space-y-3 bg-slate-50 border border-slate-200/50 p-4 sm:p-6 rounded-3xl">
                {getQuarterMonths(activeQuarter).map(month => {
                  const reportsKey = `${activeClientId || 'all'}_${activeQuarter}`;
                  const currentCompletedMonths = completedReportMonths[reportsKey] || [];
                  const isChecked = currentCompletedMonths.includes(month);
                  return (
                    <label 
                      key={month} 
                      className="flex items-center gap-4 cursor-pointer select-none group text-slate-700 hover:text-purple-700 transition-colors p-3.5 bg-white border border-slate-100 hover:border-purple-200 rounded-2xl shadow-sm"
                    >
                      <input 
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          const next = isChecked 
                            ? currentCompletedMonths.filter(m => m !== month)
                            : [...currentCompletedMonths, month];
                          setCompletedReportMonths(prev => ({
                            ...prev,
                            [reportsKey]: next
                          }));
                        }}
                        className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 w-5 h-5 cursor-pointer shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-black uppercase tracking-wider">{month}</span>
                        <span className="text-[8px] font-bold text-slate-400 uppercase tracking-wider">{isChecked ? '✓ Entregado y Revisado por el Cliente' : '○ Reporte Pendiente'}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="p-5 sm:p-8 bg-[#0F172A] flex justify-end shrink-0">
              <button 
                onClick={() => setOpenModalId(null)}
                className="w-full sm:w-auto px-8 py-3 bg-purple-600 text-white rounded-full text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-transform text-center"
              >
                Cerrar Pantalla
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Propiedades Anunciadas selector modal */}
      {openModalId === 'anunciadas' && (
        <div className="fixed inset-0 bg-[#0F172A]/80 backdrop-blur-md z-[120] flex items-center justify-center p-2.5 sm:p-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white w-full max-w-lg rounded-3xl sm:rounded-[40px] max-h-[92dvh] overflow-y-auto flex flex-col shadow-2xl border border-slate-100 text-left"
          >
            <div className="p-5 sm:p-8 bg-slate-50 border-b border-slate-100 flex justify-between items-center gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-black italic uppercase tracking-tighter text-[#0F172A]">Propiedades en Pauta</h3>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Activar Ads para propiedades</p>
              </div>
              <button 
                onClick={() => setOpenModalId(null)} 
                className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50 transition-colors text-xs font-bold shrink-0"
              >
                ✕
              </button>
            </div>
            
            <div className="p-5 sm:p-8 space-y-3 sm:space-y-4 max-h-[50vh] overflow-y-auto">
              {properties.filter(p => {
                const s = p.status?.toLowerCase();
                return s !== 'vendido';
              }).length === 0 ? (
                <p className="text-xs text-slate-400 italic text-center py-8">No hay propiedades activas disponibles para pautar.</p>
              ) : (
                properties.filter(p => {
                  const s = p.status?.toLowerCase();
                  return s !== 'vendido';
                }).map(prop => {
                  const isAdvertised = advertisedIds.includes(prop.id);
                  return (
                    <label 
                      key={prop.id} 
                      className="flex items-center gap-4 cursor-pointer select-none group text-slate-700 hover:text-pink-700 transition-colors p-3 bg-slate-50 hover:bg-pink-50/50 border border-slate-200/40 rounded-2xl"
                    >
                      <input 
                        type="checkbox"
                        checked={isAdvertised}
                        onChange={() => {
                          const next = isAdvertised 
                            ? advertisedIds.filter(id => id !== prop.id)
                            : [...advertisedIds, prop.id];
                          updateAdvertised(next);
                        }}
                        className="rounded border-slate-300 text-pink-600 focus:ring-pink-500 w-5 h-5 cursor-pointer shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-black uppercase tracking-wider truncate">{prop.name}</span>
                        <span className="text-[9px] font-bold text-slate-550 italic uppercase tracking-wide">Estado: {prop.status} • Categoría: {prop.category}</span>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="p-5 sm:p-8 bg-[#0F172A] flex justify-end shrink-0">
              <button 
                onClick={() => setOpenModalId(null)}
                className="w-full sm:w-auto px-8 py-3 bg-pink-600 text-white rounded-full text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-transform text-center"
              >
                Confirmar
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};

export default ObjectivesModule;
