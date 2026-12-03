import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { Star, Eye, Calendar, Filter, Maximize, ZoomIn, ZoomOut, RotateCcw, UserCircle2, SlidersHorizontal } from 'lucide-react';
import { Follower, Interaction, InteractionType } from '../types';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import { PaginationControls } from './PaginationControls';

const ITEMS_PER_PAGE = 25;

interface GravityMapModuleProps {
  followers: Follower[];
}

export const GravityMapModule: React.FC<GravityMapModuleProps> = ({ followers }) => {
  const [selectedProfile, setSelectedProfile] = useState<Follower | null>(null);
  
  // Absolute max score in followers to limit sliders dynamically
  const absoluteMaxScore = useMemo(() => {
    const scores = followers.map(f => f.totalScore);
    return scores.length > 0 ? Math.max(...scores, 10) : 100;
  }, [followers]);

  // Filters
  const [timeFilter, setTimeFilter] = useState<'all' | '30d' | '7d' | '24h'>('all');
  const [minScore, setMinScore] = useState<number>(0);
  const [maxScoreFilter, setMaxScoreFilter] = useState<number>(100);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Set initial max score filter when followers are loaded
  const [hasInitializedMax, setHasInitializedMax] = useState(false);
  React.useEffect(() => {
    if (followers.length > 0 && !hasInitializedMax) {
      setMaxScoreFilter(absoluteMaxScore);
      setHasInitializedMax(true);
    }
  }, [followers, absoluteMaxScore, hasInitializedMax]);

  const filteredFollowers = useMemo(() => {
    let result = followers.filter(f => f.totalScore > 0);

    // Filter by Time
    if (timeFilter !== 'all') {
      const now = new Date();
      result = result.filter(f => {
        if (!f.lastInteractionDate) return false;
        const lastDate = new Date(f.lastInteractionDate);
        const diffTime = Math.abs(now.getTime() - lastDate.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        if (timeFilter === '30d') return diffDays <= 30;
        if (timeFilter === '7d') return diffDays <= 7;
        if (timeFilter === '24h') return diffDays <= 1;
        return true;
      });
    }

    // Filter by Score
    const min = isNaN(minScore) ? 0 : minScore;
    const max = isNaN(maxScoreFilter) ? 9999 : maxScoreFilter;
    result = result.filter(f => f.totalScore >= min && f.totalScore <= max);
    return result;
  }, [followers, timeFilter, minScore, maxScoreFilter]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [timeFilter, minScore, maxScoreFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredFollowers.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedFollowers = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredFollowers.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredFollowers, safePage]);

  const maxScore = Math.max(...filteredFollowers.map(f => f.totalScore), 10);

  const getZoneInfo = (score: number) => {
    const ratio = score / maxScore;
    if (ratio >= 0.8) return { name: 'Cercanos', color: 'bg-amber-400', ringRadius: '15%', textColor: 'text-amber-900', border: 'border-white', shadow: 'shadow-[0_0_15px_rgba(251,191,36,0.8)]', size: 'w-10 h-10 text-[11px]' };
    if (ratio >= 0.6) return { name: 'Caliente', color: 'bg-orange-500', ringRadius: '30%', textColor: 'text-orange-100', border: 'border-orange-200', shadow: 'shadow-[0_0_12px_rgba(249,115,22,0.6)]', size: 'w-9 h-9 text-[10px]' };
    if (ratio >= 0.4) return { name: 'Tibio', color: 'bg-teal-400', ringRadius: '45%', textColor: 'text-teal-900', border: 'border-white', shadow: 'shadow-[0_0_10px_rgba(45,212,191,0.6)]', size: 'w-8 h-8 text-[10px]' };
    if (ratio >= 0.2) return { name: 'Frío', color: 'bg-blue-400', ringRadius: '65%', textColor: 'text-blue-900', border: 'border-slate-800', shadow: '', size: 'w-7 h-7 text-[9px]' };
    if (ratio >= 0.05) return { name: 'Nuevo', color: 'bg-indigo-400', ringRadius: '80%', textColor: 'text-indigo-900', border: 'border-slate-800', shadow: '', size: 'w-6 h-6 text-[8px]' };
    return { name: 'Espectadores', color: 'bg-slate-600', ringRadius: '95%', textColor: 'text-white', border: 'border-slate-700', shadow: '', size: 'w-4 h-4 text-[6px]' };
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-24 animate-fade-in px-4">
      {/* HEADER BAR */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-slate-100">
        <div>
          <h2 className="text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter">Gravedad de Audiencia</h2>
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Mapa Vectorial de Cercanía e Interacción</p>
        </div>
      </div>

      {/* CONTROL DE FILTROS Y RANGOS */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-xl p-6 md:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest flex items-center gap-2">
              <SlidersHorizontal size={12} /> Filtros de Visualización
            </span>
            <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight mt-1">Configurar Cercanía</h3>
          </div>
          
          {/* Quick Counter */}
          <div className="bg-slate-50 border border-slate-100 rounded-2xl px-4 py-2 flex items-center gap-3">
            <span className="text-xs font-bold text-slate-500 uppercase">Perfiles Activos:</span>
            <span className="bg-blue-600 text-white text-xs font-black px-2.5 py-1 rounded-lg">
              {filteredFollowers.length} de {followers.filter(f => f.totalScore > 0).length}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
          {/* TIME FILTER (3 cols) */}
          <div className="md:col-span-3 space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
              <Calendar size={12} /> Recencia de Interacción
            </label>
            <div className="relative">
              <select
                value={timeFilter}
                onChange={(e) => setTimeFilter(e.target.value as any)}
                className="w-full px-4 py-3 rounded-2xl border-2 border-slate-100 bg-slate-50/50 text-xs font-black text-slate-700 outline-none focus:border-blue-500 cursor-pointer appearance-none transition-all"
              >
                <option value="all">Cualquier Fecha</option>
                <option value="30d">Últimos 30 días</option>
                <option value="7d">Últimos 7 días</option>
                <option value="24h">Últimas 24 horas</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400">
                <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                  <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z"/>
                </svg>
              </div>
            </div>
          </div>

          {/* DUAL SLIDER / RANGES (9 cols) */}
          <div className="md:col-span-9 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              {/* MIN SCORE SLIDER */}
              <div className="bg-slate-50/50 border border-slate-100 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Puntaje Mínimo
                  </label>
                  <span className="bg-blue-50 text-blue-600 text-xs font-black px-2 py-0.5 rounded-lg border border-blue-100">
                    {minScore} pts
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={absoluteMaxScore}
                    value={minScore}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setMinScore(val);
                      if (val > maxScoreFilter) {
                        setMaxScoreFilter(val);
                      }
                    }}
                    className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                  <input
                    type="number"
                    min={0}
                    max={absoluteMaxScore}
                    value={minScore}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(absoluteMaxScore, parseInt(e.target.value) || 0));
                      setMinScore(val);
                      if (val > maxScoreFilter) {
                        setMaxScoreFilter(val);
                      }
                    }}
                    className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg text-center text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* MAX SCORE SLIDER */}
              <div className="bg-slate-50/50 border border-slate-100 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Puntaje Máximo
                  </label>
                  <span className="bg-slate-900 text-white text-xs font-black px-2 py-0.5 rounded-lg border border-slate-800">
                    {maxScoreFilter} pts
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={absoluteMaxScore}
                    value={maxScoreFilter}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setMaxScoreFilter(val);
                      if (val < minScore) {
                        setMinScore(val);
                      }
                    }}
                    className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                  />
                  <input
                    type="number"
                    min={0}
                    max={absoluteMaxScore}
                    value={maxScoreFilter}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(absoluteMaxScore, parseInt(e.target.value) || 0));
                      setMaxScoreFilter(val);
                      if (val < minScore) {
                        setMinScore(val);
                      }
                    }}
                    className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg text-center text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* QUICK PRESETS */}
        <div className="pt-2 border-t border-slate-50 space-y-2">
          <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Filtros Rápidos por Zona:</span>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setMinScore(0);
                setMaxScoreFilter(absoluteMaxScore);
              }}
              className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                minScore === 0 && maxScoreFilter === absoluteMaxScore
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-slate-50 text-slate-600 border border-slate-100 hover:bg-slate-100'
              }`}
            >
              🌌 Mostrar Todos
            </button>
            <button
              onClick={() => {
                setMinScore(40);
                setMaxScoreFilter(absoluteMaxScore);
              }}
              className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                minScore === 40 && maxScoreFilter === absoluteMaxScore
                  ? 'bg-amber-400 text-amber-950 shadow-md'
                  : 'bg-amber-50 text-amber-800 border border-amber-100 hover:bg-amber-100'
              }`}
            >
              🌟 Cercanos (40+ pts)
            </button>
            <button
              onClick={() => {
                setMinScore(30);
                setMaxScoreFilter(39);
              }}
              className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                minScore === 30 && maxScoreFilter === 39
                  ? 'bg-orange-500 text-white shadow-md'
                  : 'bg-orange-50 text-orange-800 border border-orange-100 hover:bg-amber-100'
              }`}
            >
              🔥 Calientes (30-39 pts)
            </button>
            <button
              onClick={() => {
                setMinScore(20);
                setMaxScoreFilter(29);
              }}
              className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                minScore === 20 && maxScoreFilter === 29
                  ? 'bg-teal-400 text-teal-950 shadow-md'
                  : 'bg-teal-50 text-teal-800 border border-teal-100 hover:bg-teal-100'
              }`}
            >
              🍵 Tibios (20-29 pts)
            </button>
            <button
              onClick={() => {
                setMinScore(10);
                setMaxScoreFilter(19);
              }}
              className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                minScore === 10 && maxScoreFilter === 19
                  ? 'bg-blue-400 text-blue-950 shadow-md'
                  : 'bg-blue-50 text-blue-800 border border-blue-100 hover:bg-blue-100'
              }`}
            >
              ❄️ Fríos (10-19 pts)
            </button>
            <button
              onClick={() => {
                setMinScore(1);
                setMaxScoreFilter(9);
              }}
              className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                minScore === 1 && maxScoreFilter === 9
                  ? 'bg-indigo-400 text-indigo-950 shadow-md'
                  : 'bg-indigo-50 text-indigo-800 border border-indigo-100 hover:bg-indigo-100'
              }`}
            >
              🌱 Nuevos (1-9 pts)
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {/* GRAPH CONTAINER */}
        <div className="relative w-full aspect-square md:aspect-video bg-[#0B1120] rounded-[40px] overflow-hidden border border-slate-800 shadow-2xl flex flex-col group mt-4">
          
          {/* ZOOM/PAN INDICATORS - Overlay Controls from react-zoom-pan-pinch */}
          <TransformWrapper
            initialScale={1}
            minScale={0.5}
            maxScale={4}
            wheel={{ step: 0.1 }}
            centerOnInit
            doubleClick={{ disabled: true }}
          >
             {({ zoomIn, zoomOut, resetTransform, centerView }) => (
               <React.Fragment>
                  {/* Floating Controls */}
                  <div className="absolute top-6 right-6 z-40 bg-[#1E293B]/80 backdrop-blur-md rounded-2xl p-1.5 flex flex-col gap-1.5 border border-slate-700/50 shadow-xl opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => zoomIn()} className="p-2 text-slate-300 hover:text-white hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"><ZoomIn size={18}/></button>
                    <button onClick={() => zoomOut()} className="p-2 text-slate-300 hover:text-white hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"><ZoomOut size={18}/></button>
                    <button onClick={() => { resetTransform(); centerView(); }} className="p-2 text-slate-300 hover:text-white hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"><RotateCcw size={18}/></button>
                  </div>
                  
                  {/* Informational overlay */}
                  <div className="absolute top-6 left-6 z-40 text-slate-400 bg-[#1E293B]/60 backdrop-blur-md px-4 py-2 rounded-xl text-[10px] uppercase font-bold tracking-widest border border-slate-700/50 pointer-events-none flex items-center gap-2">
                     <Maximize size={12} className="text-blue-400 animate-pulse"/> Zoom: Scroll | Pan: Arrastrar
                  </div>

                  <TransformComponent wrapperClass="!w-full !h-full" contentClass="!w-full !h-full flex items-center justify-center">
                    <div className="relative w-[150%] md:w-full aspect-square flex items-center justify-center pointer-events-none">
                      <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at center, #38bdf8 1px, transparent 1px)', backgroundSize: '30px 30px' }} />
                      
                      {/* RINGS & ZONES TEXT */}
                      {/* 6. Espectadores */}
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full border border-slate-800 border-dashed" style={{ width: '95%' }}>
                         <span className="absolute top-4 left-1/2 -translate-x-1/2 text-[8px] font-black text-slate-700 uppercase tracking-[0.3em]">6. Espectadores</span>
                      </div>
                      
                      {/* 5. Nuevo */}
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full border border-indigo-500/10 border-dashed" style={{ width: '80%' }}>
                         <span className="absolute top-4 left-1/2 -translate-x-1/2 text-[8px] font-black text-indigo-500/30 uppercase tracking-[0.3em]">5. Nuevos</span>
                      </div>
                      
                      {/* 4. Frío */}
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full border border-blue-500/20 border-dashed" style={{ width: '65%' }}>
                         <span className="absolute top-4 left-1/2 -translate-x-1/2 text-[8px] font-black text-blue-500/40 uppercase tracking-[0.3em]">4. Fríos</span>
                      </div>
                      
                      {/* 3. Tibio */}
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full border border-teal-500/30 border-dashed bg-teal-500/5" style={{ width: '45%' }}>
                         <span className="absolute top-4 left-1/2 -translate-x-1/2 text-[8px] font-black text-teal-400/50 uppercase tracking-[0.3em]">3. Tibios</span>
                      </div>
                      
                      {/* 2. Caliente */}
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full border border-orange-500/40 border-dashed bg-orange-500/10" style={{ width: '30%' }}>
                         <span className="absolute top-4 left-1/2 -translate-x-1/2 text-[8px] font-black text-orange-400/60 uppercase tracking-[0.3em]">2. Calientes</span>
                      </div>
                      
                      {/* 1. Cercanos */}
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full border border-amber-500/50 border-dashed bg-amber-500/20 shadow-[inset_0_0_50px_rgba(251,191,36,0.1)]" style={{ width: '15%' }}>
                         <span className="absolute -top-1 left-1/2 -translate-x-1/2 text-[8px] font-black text-amber-500/80 uppercase tracking-[0.3em]">1. Cercanos</span>
                      </div>
                      
                      {/* CENTER (BRAND / ACCOUNT ICON) */}
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 md:w-16 md:h-16 w-12 h-12 rounded-full bg-gradient-to-br from-indigo-600 to-teal-500 shadow-[0_0_60px_rgba(45,212,191,0.6)] flex items-center justify-center text-white z-20 ring-4 ring-white/10 pointer-events-auto group/center hover:scale-110 transition-transform cursor-help">
                          <UserCircle2 size={32} />
                          <span className="absolute top-[120%] bg-white text-[#0F172A] text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full opacity-0 group-hover/center:opacity-100 transition-opacity whitespace-nowrap shadow-xl">
                            La Cuenta
                          </span>
                      </div>
                  
                      {/* PLACEMENT OF FOLLOWERS */}
                      <div className="absolute inset-0 pointer-events-auto">
                        {filteredFollowers.map((f, i) => {
                          const score = f.totalScore;
                          const zoneInfo = getZoneInfo(score);
                          
                          // Determine radius based on relative score (0 to 1) 
                          // to prevent overlap with the center logo (minimum distance).
                          const ratio = score / maxScore;
                          
                          // baseRadiusPercent corresponds to the % size of the orbit (0-100 logic)
                          // We map ratio (0.0 to 1.0) into (90% to 20%)
                          // 20% visual distance prevents overlap with the brand center logo.
                          let baseRadiusPercent = 90 - (ratio * 70); 

                          // Add some safe jitter so they don't overlap perfectly
                          const jitterR = ((f.username.length * i % 7) - 3.5);
                          let r = baseRadiusPercent + jitterR;
                    
                          // Map from 0-100 (which previously handled up to 100% bounds) 
                          // to actual top/left translations
                          r = r * 0.45;
                          
                          // Deterministic angle
                          let hash = 0;
                          for (let j = 0; j < f.username.length; j++) { hash = f.username.charCodeAt(j) + ((hash << 5) - hash); }
                          const angle = Math.abs((hash * (i+1)) % 360);
                          const rad = (angle * Math.PI) / 180;
                    
                          const x = Math.cos(rad) * r;
                          const y = Math.sin(rad) * r;
                    
                          return (
                            <motion.div
                                key={f.id}
                                initial={{ opacity: 0, scale: 0 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: (i % 30) * 0.03, type: 'spring' }}
                                onClick={(e) => { e.stopPropagation(); setSelectedProfile(f); }}
                                className="absolute top-1/2 left-1/2 cursor-pointer group/planet flex flex-col items-center justify-center hover:z-30 -translate-x-1/2 -translate-y-1/2"
                                style={{
                                  left: `calc(50% + ${x}%)`,
                                  top: `calc(50% + ${y}%)`,
                                }}
                            >
                                <div className={`rounded-full flex items-center justify-center font-black border uppercase transition-transform group-hover/planet:scale-125 ring-white/30 ${zoneInfo.color} ${zoneInfo.shadow} ${zoneInfo.textColor} ${zoneInfo.border} ${zoneInfo.size} ${score >= 20 ? 'ring-2' : ''}`}>
                                  {f.username.substring(0,2)}
                                </div>
                                <div className="absolute top-[110%] left-1/2 -translate-x-1/2 opacity-0 group-hover/planet:opacity-100 transition-opacity bg-[#1E293B] border border-slate-700 shadow-xl flex flex-col items-center rounded-lg p-2 z-50 whitespace-nowrap">
                                   <div className="flex items-center gap-2 mb-1">
                                      <span className="text-white text-xs font-black uppercase tracking-tight">@{f.username}</span>
                                      <span className="bg-slate-800 text-blue-400 text-[10px] font-mono px-1.5 py-0.5 rounded">{score} pts</span>
                                   </div>
                                   <div className={`text-[8px] uppercase tracking-widest font-black ${zoneInfo.textColor.replace('text-', 'text-opacity-80 text-')}`}>
                                      Zona: {zoneInfo.name}
                                   </div>
                                </div>
                            </motion.div>
                          )
                        })}
                      </div>
                    </div>
                  </TransformComponent>
               </React.Fragment>
             )}
          </TransformWrapper>
        </div>
        
        {/* LEGEND */}
        <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 pt-4 px-2">
           <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-2">Zonas:</div>
           <LegendItem color="bg-amber-400" label="1. Cercanos" range="40+ pts" />
           <LegendItem color="bg-orange-500" label="2. Caliente" range="30-39 pts" />
           <LegendItem color="bg-teal-400" label="3. Tibio" range="20-29 pts" />
           <LegendItem color="bg-blue-400" label="4. Frío" range="10-19 pts" />
           <LegendItem color="bg-indigo-400" label="5. Nuevo" range="5-9 pts" />
           <LegendItem color="bg-slate-600" label="6. Espectador" range="<5 pts" />
        </div>
      </div>

      {/* FILTERED CONTACTS LIST (Below Visualizer & Legend) */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-xl p-6 md:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">Listado de Contactos Filtrados</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Haz clic en cualquier contacto para ver su detalle e historial completo</p>
          </div>
          <span className="bg-blue-50 text-blue-700 text-xs font-black px-3 py-1.5 rounded-xl border border-blue-100">
            {filteredFollowers.length} contactos en vista
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {paginatedFollowers.map((f) => {
            const zoneInfo = getZoneInfo(f.totalScore);
            return (
              <div
                key={f.id}
                onClick={() => setSelectedProfile(f)}
                className="p-4 rounded-2xl bg-slate-50/80 hover:bg-blue-50/40 border border-slate-200/70 hover:border-blue-300 transition-all cursor-pointer flex items-center justify-between gap-3 group shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl ${zoneInfo.color} ${zoneInfo.textColor} flex items-center justify-center font-black text-xs uppercase shrink-0 shadow-sm`}>
                    @{f.username.substring(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-black text-[#0F172A] uppercase truncate group-hover:text-blue-600 transition-colors">
                      @{f.username}
                    </h4>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={`text-[8px] font-black uppercase tracking-wider ${zoneInfo.textColor.replace('text-', 'text-opacity-90 text-')}`}>
                        {zoneInfo.name}
                      </span>
                      {f.lastInteractionDate && (
                        <span className="text-[8px] text-slate-400 font-medium">
                          • {new Date(f.lastInteractionDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="bg-white text-slate-800 border border-slate-200 text-xs font-black px-2.5 py-1 rounded-xl shadow-2xs group-hover:border-blue-400 group-hover:text-blue-600 transition-colors">
                    {f.totalScore} pts
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <PaginationControls
          currentPage={safePage}
          totalItems={filteredFollowers.length}
          itemsPerPage={ITEMS_PER_PAGE}
          onPageChange={setCurrentPage}
          itemLabel="personas"
        />

        {filteredFollowers.length === 0 && (
          <div className="py-12 text-center bg-slate-50 rounded-2xl border border-slate-100 text-slate-400 text-xs font-bold uppercase tracking-wider">
            No hay contactos que coincidan con los filtros seleccionados
          </div>
        )}
      </div>
      
      {/* PROFILE DETAILS MODAL */}
      {selectedProfile && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="bg-[#0F172A] p-8 relative overflow-hidden">
              <div className="flex items-center gap-4 mb-4">
                <div className={`w-16 h-16 rounded-2xl ${getZoneInfo(selectedProfile.totalScore).color} flex items-center justify-center text-white text-3xl font-black italic shadow-inner`}>
                  @{selectedProfile.username.substring(0, 1).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-xl font-black text-white uppercase tracking-tight flex items-center gap-2">
                    @{selectedProfile.username}
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                     <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest flex items-center gap-1.5">
                        Puntaje Total: <span className="text-blue-500 text-sm font-black">{selectedProfile.totalScore} pts</span>
                     </p>
                     <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                     <span className={`text-[10px] font-black uppercase tracking-widest ${getZoneInfo(selectedProfile.totalScore).textColor.replace('text-', 'text-opacity-80 text-')}`}>
                       {getZoneInfo(selectedProfile.totalScore).name}
                     </span>
                  </div>
                </div>
              </div>
            </div>
              
            <div className="p-8">
              <div className="space-y-4">
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 pb-2">Últimas interacciones</h4>
                  <div className="max-h-[300px] gap-2 flex flex-col overflow-y-auto pr-2 custom-scrollbar">
                    {selectedProfile.history && selectedProfile.history.length > 0 ? (
                      [...selectedProfile.history].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).map((h: Interaction) => (
                         <div key={h.id} className="bg-slate-50 rounded-xl p-3 flex justify-between items-center text-xs border border-slate-100 transition-hover hover:border-blue-200">
                           <div className="flex flex-col">
                             <span className="font-bold text-slate-700">{
                                h.type === 'phoneShare' ? '📞 Compartió Teléfono' :
                                h.type === 'service_inquiry' ? '❓ Consultó Servicio' :
                                h.type === 'dm' ? '✉️ Respondió DM' :
                                h.type === 'responded_welcome' ? '👋 Respondió Bienvenida' :
                                h.type === 'comment' ? '💬 Comentó Post' :
                                h.type === 'engagement' ? '🔥 Interactuó (Story/Like)' :
                                h.type === 'storyView' ? '👀 Vio Historias' : h.type
                             }</span>
                             <span className="text-[9px] text-slate-400 font-medium">{new Date(h.timestamp).toLocaleDateString()}</span>
                           </div>
                           <span className="font-mono text-blue-500 font-black whitespace-nowrap bg-blue-50 px-2 py-1 rounded-md">+{h.score} pts</span>
                         </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-400 italic bg-slate-50 p-4 rounded-xl text-center border border-slate-100 border-dashed">No hay historial para mostrar.</p>
                    )}
                  </div>
              </div>
              
              <div className="mt-8 flex justify-end">
                <button
                  onClick={() => setSelectedProfile(null)}
                  className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white font-black text-[10px] uppercase tracking-widest rounded-xl transition-all shadow-lg"
                >
                  Cerrar Perfil
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const LegendItem = ({ color, label, range }: { color: string, label: string, range: string }) => (
  <div className="flex items-center gap-2 bg-slate-50 border border-slate-100 px-3 py-1.5 rounded-full shadow-sm">
    <span className={`w-3 h-3 rounded-full ${color} shadow-inner`}></span>
    <span className="text-[9px] uppercase font-black text-slate-600 tracking-wider">
      {label} <span className="text-slate-400 font-bold ml-1">({range})</span>
    </span>
  </div>
);

