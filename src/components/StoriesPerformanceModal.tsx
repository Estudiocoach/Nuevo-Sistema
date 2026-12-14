import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, TrendingUp, Activity, Eye, Star, Share2, MousePointerClick, Calendar, CheckSquare, Square, FileSpreadsheet, CheckCircle, MessageSquare, ArrowRight, MousePointer2, User } from 'lucide-react';
import { CalendarSprint, StoryItem, Quarter } from '../types';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { getDaysInQuarter, standardizeDate } from '../lib/dateUtils';

interface StoriesPerformanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  sprints: CalendarSprint[];
  onOpenImport: () => void;
  activeQuarter?: Quarter;
}

type StoryMetricKey = 'views' | 'reach' | 'likes' | 'shares' | 'replies' | 'profileVisits' | 'navigation' | 'linkClicks' | 'stickerTaps' | 'follows' | 'engagement';

export const StoriesPerformanceModal: React.FC<StoriesPerformanceModalProps> = ({ isOpen, sprints, onClose, onOpenImport, activeQuarter = 'Q2' }) => {
  const [selectedMetrics, setSelectedMetrics] = useState<StoryMetricKey[]>(['views', 'reach']);

  const toggleMetric = (key: StoryMetricKey) => {
    setSelectedMetrics(prev => 
      prev.includes(key) ? prev.filter(m => m !== key) : [...prev, key]
    );
  };

  const chartData = useMemo(() => {
    const dailyData: Record<string, any> = {};
    const quarterDays = getDaysInQuarter(activeQuarter);
    
    // Initialize with all days of the quarter (YYYY-MM-DD)
    quarterDays.forEach(date => {
      const [y, mm, d] = date.split('-').map(Number);
      dailyData[date] = {
        name: date,
        sortDate: new Date(y, mm - 1, d),
        views: 0,
        reach: 0,
        likes: 0,
        shares: 0,
        replies: 0,
        profileVisits: 0,
        navigation: 0,
        linkClicks: 0,
        stickerTaps: 0,
        follows: 0,
      };
    });
    
    // Aggregate by date
    sprints.forEach(s => {
      s.weeks.forEach(w => {
        const stories = w.storyProposals || [];
        stories.forEach(story => {
          if (!story.publishDate) return;
          const date = standardizeDate(story.publishDate, activeQuarter as Quarter); // Returns YYYY-MM-DD
          if (date && dailyData[date]) {
            const m = story.metrics;
            dailyData[date].views += (m?.views || 0);
            dailyData[date].reach += (m?.reach || 0);
            dailyData[date].likes += (m?.likes || 0);
            dailyData[date].shares += (m?.shares || 0);
            dailyData[date].replies += (m?.comments || 0);
            dailyData[date].profileVisits += (m?.profileVisits || 0);
            dailyData[date].navigation += (m?.navigation || 0);
            dailyData[date].linkClicks += (m?.clicks || 0);
            dailyData[date].stickerTaps += (m?.stickerTaps || 0);
            dailyData[date].follows += (m?.follows || 0);
          }
        });
      });
    });

    const sortedData = Object.values(dailyData)
      .sort((a, b) => a.sortDate.getTime() - b.sortDate.getTime())
      .map(d => {
        const totalViews = Math.max(1, d.views);
        const [y, mm, day] = d.name.split('-');
        return {
          ...d,
          name: `${day}/${mm}`, // Show DD/MM for local readability
          engagement: (((d.likes + d.shares + d.replies + d.linkClicks) / totalViews) * 100).toFixed(1)
        };
      });

    return sortedData;
  }, [sprints, activeQuarter]);

  const metricsConfig: Record<StoryMetricKey, { color: string, label: string, icon: React.ReactNode }> = {
    views: { color: '#3B82F6', label: 'Views', icon: <Eye size={14} /> },
    reach: { color: '#6366F1', label: 'Alcance', icon: <Activity size={14} /> },
    likes: { color: '#EC4899', label: 'Likes', icon: <Star size={14} /> },
    shares: { color: '#A855F7', label: 'Shares', icon: <Share2 size={14} /> },
    replies: { color: '#F59E0B', label: 'Respuestas', icon: <MessageSquare size={14} /> },
    profileVisits: { color: '#10B981', label: 'Visitas Perfil', icon: <User size={14} /> },
    navigation: { color: '#64748B', label: 'Navegación', icon: <ArrowRight size={14} /> },
    linkClicks: { color: '#2563EB', label: 'Clics Link', icon: <MousePointerClick size={14} /> },
    stickerTaps: { color: '#F43F5E', label: 'Sticker Taps', icon: <MousePointer2 size={14} /> },
    follows: { color: '#8B5CF6', label: 'Follows', icon: <TrendingUp size={14} /> },
    engagement: { color: '#D946EF', label: 'Engagement %', icon: <Activity size={14} /> },
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-sky-900/20 backdrop-blur-3xl" onClick={onClose}>
          <motion.div
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 50, opacity: 0 }}
            className="relative w-full h-auto max-h-[92dvh] md:max-h-[90vh] md:max-w-6xl bg-white rounded-3xl md:rounded-[48px] shadow-[0_50px_100px_-20px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-8 md:p-12 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white sticky top-0 z-10 shrink-0">
              <div className="flex items-center gap-3 sm:gap-6 min-w-0">
                <div className="w-12 h-12 sm:w-20 sm:h-20 rounded-2xl sm:rounded-[32px] bg-gradient-to-br from-sky-500 to-cyan-600 flex items-center justify-center text-white shadow-2xl shadow-sky-200 shrink-0">
                  <span className="text-xl sm:text-3xl font-black italic tracking-tighter">S</span>
                </div>
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter">Métricas de Historias</h3>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em] sm:tracking-[0.3em] mt-1 sm:mt-2">Seguimiento Narrativo y Engagement Diario</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 sm:gap-4 self-end sm:self-auto shrink-0">
                <button 
                  onClick={onOpenImport}
                  className="p-3 sm:p-5 bg-sky-50 text-sky-600 hover:bg-sky-100 rounded-full transition-all flex items-center gap-2 group"
                >
                  <FileSpreadsheet size={20} className="sm:w-6 sm:h-6" />
                  <span className="text-[10px] font-black uppercase tracking-widest hidden sm:inline-block overflow-hidden w-0 group-hover:w-32 transition-all">Importar Stories</span>
                </button>
                <button 
                  onClick={onClose}
                  className="p-3 sm:p-5 bg-slate-100 text-slate-400 hover:text-red-500 rounded-full transition-all"
                >
                  <X size={20} className="sm:w-6 sm:h-6" />
                </button>
              </div>
            </div>

            {/* Content area */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-8 md:p-12 custom-scrollbar">
              {/* Metric Selectors */}
              <div className="flex flex-wrap gap-2.5 sm:gap-3 mb-6 sm:mb-12">
                {(Object.keys(metricsConfig) as StoryMetricKey[]).map(key => {
                  const isSelected = selectedMetrics.includes(key);
                  const config = metricsConfig[key];
                  return (
                    <button 
                      key={key}
                      onClick={() => toggleMetric(key)}
                      className={`flex items-center gap-2 sm:gap-3 px-3.5 sm:px-6 py-2.5 sm:py-4 rounded-2xl transition-all border ${
                        isSelected 
                          ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-xl sm:translate-y-[-2px]' 
                          : 'bg-white border-slate-100 text-slate-400 hover:border-sky-200 hover:text-sky-600'
                      }`}
                    >
                      {config.icon}
                      <span className="text-[9px] font-black uppercase tracking-widest">{config.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Chart */}
              <div className="h-[260px] sm:h-[450px] w-full bg-slate-50/30 p-3 sm:p-10 rounded-3xl sm:rounded-[48px] border border-slate-100 shadow-inner mb-8 sm:mb-12">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 20, right: 30, left: 10, bottom: 0 }}>
                    <defs>
                      {(Object.keys(metricsConfig) as StoryMetricKey[]).map(key => (
                        <linearGradient key={`story-grad-${key}`} id={`story-grad-${key}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={metricsConfig[key].color} stopOpacity={0.15}/>
                          <stop offset="95%" stopColor={metricsConfig[key].color} stopOpacity={0}/>
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis 
                      dataKey="name" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 10, fontWeight: 800, fill: '#64748B' }}
                      dy={20}
                    />
                    <YAxis 
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fontWeight: 800, fill: '#64748B' }}
                    />
                    <Tooltip 
                      contentStyle={{ borderRadius: '32px', border: 'none', boxShadow: '0 40px 80px -20px rgba(0, 0, 0, 0.4)', padding: '24px' }}
                      labelStyle={{ fontWeight: 900, marginBottom: '12px', textTransform: 'uppercase', fontSize: '14px', letterSpacing: '0.1em' }}
                    />
                    {selectedMetrics.map(key => (
                      <Area 
                        key={key}
                        type="monotone" 
                        dataKey={key} 
                        stroke={metricsConfig[key].color} 
                        strokeWidth={5} 
                        fillOpacity={1} 
                        fill={`url(#story-grad-${key})`} 
                        animationDuration={1500}
                        activeDot={{ r: 8, strokeWidth: 0 }}
                      />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Stats Summary Bento Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-6">
                {(Object.keys(metricsConfig) as StoryMetricKey[]).map(key => {
                  const config = metricsConfig[key];
                  const total = chartData.reduce((acc, d) => acc + (parseFloat(d[key]) || 0), 0);
                  const avg = (total / chartData.length).toFixed(1);
                  
                  return (
                    <div key={key} className="p-4 sm:p-8 rounded-3xl sm:rounded-[40px] bg-white border border-slate-100 shadow-sm hover:shadow-xl hover:border-sky-100 transition-all group overflow-hidden relative">
                      <div className="absolute top-0 right-0 w-20 h-20 bg-slate-50 rounded-bl-full -mr-4 -mt-4 group-hover:bg-sky-50 transition-colors" />
                      <div className="relative z-10">
                        <div className="mb-4" style={{ color: config.color }}>{config.icon}</div>
                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">{config.label}</p>
                        <h4 className="text-xl sm:text-2xl font-black text-slate-900 italic tracking-tighter">
                          {key === 'engagement' ? `${avg}%` : total.toLocaleString()}
                        </h4>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 sm:p-8 md:p-10 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 shrink-0">
               <div className="flex items-center gap-4 italic font-black text-[10px] text-slate-400 uppercase tracking-widest">
                  <Star size={16} className="text-sky-500" />
                  Auditoria de Historias - Consolidado Q2 2026
               </div>
               <div className="flex items-center gap-6">
                  <div className="text-right">
                    <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Estado Auditoría</p>
                    <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Sincronizado OK</p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                    <Calendar size={20} />
                  </div>
               </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
