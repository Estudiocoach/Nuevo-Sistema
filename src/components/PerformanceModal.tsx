import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, TrendingUp, Activity, Eye, Star, Share2, MousePointerClick, Calendar, CheckSquare, Square, FileSpreadsheet, CheckCircle } from 'lucide-react';
import { CalendarSprint, CalendarContent, Quarter } from '../types';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

import { getDaysInQuarter, standardizeDate } from '../lib/dateUtils';

interface PerformanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  sprints: CalendarSprint[];
  contents: CalendarContent[];
  onOpenImport: () => void;
  activeQuarter?: Quarter;
}

type MetricKey = 'views' | 'reach' | 'likes' | 'shares' | 'clicks' | 'engagement' | 'saves' | 'follows';

export const PerformanceModal: React.FC<PerformanceModalProps> = ({ isOpen, sprints, onClose, contents, onOpenImport, activeQuarter = 'Q2' }) => {
  const [selectedMetrics, setSelectedMetrics] = useState<MetricKey[]>(['views', 'likes']);

  const toggleMetric = (key: MetricKey) => {
    setSelectedMetrics(prev => 
      prev.includes(key) ? prev.filter(m => m !== key) : [...prev, key]
    );
  };

  const chartData = useMemo(() => {
    const dailyData: Record<string, any> = {};
    const quarterDays = getDaysInQuarter(activeQuarter);
    
    // Initialize with all days of the quarter
    quarterDays.forEach(date => {
      const [y, mm, d] = date.split('-').map(Number);
      dailyData[date] = {
        name: date,
        sortDate: new Date(y, mm - 1, d),
        views: 0,
        reach: 0,
        likes: 0,
        shares: 0,
        clicks: 0,
        saves: 0,
        follows: 0,
      };
    });

    contents.forEach(content => {
      if (!content.publishDate || content.status !== 'Publicado') return;
      const date = standardizeDate(content.publishDate, activeQuarter as Quarter);
      if (date && dailyData[date]) {
        dailyData[date].views += (content.metrics?.views || 0);
        dailyData[date].reach += (content.metrics?.reach || 0);
        dailyData[date].likes += (content.metrics?.likes || 0);
        dailyData[date].shares += (content.metrics?.shares || 0);
        dailyData[date].clicks += (content.metrics?.clicks || 0);
        dailyData[date].saves += (content.metrics?.saves || 0);
        dailyData[date].follows += (content.metrics?.follows || 0);
      }
    });

    return Object.values(dailyData)
      .sort((a, b) => a.sortDate.getTime() - b.sortDate.getTime())
      .map(d => {
        const totalViews = Math.max(1, d.views);
        const [y, mm, day] = d.name.split('-');
        return {
          ...d,
          name: `${day}/${mm}`,
          engagement: (((d.likes + d.shares + d.saves) / totalViews) * 100).toFixed(1)
        };
      });
  }, [contents, activeQuarter]);

  const metricsConfig: Record<MetricKey, { color: string, label: string, icon: React.ReactNode }> = {
    views: { color: '#3B82F6', label: 'Visualizaciones', icon: <Eye size={14} /> },
    reach: { color: '#6366F1', label: 'Alcance', icon: <Activity size={14} /> },
    likes: { color: '#EC4899', label: 'Likes', icon: <Star size={14} /> },
    shares: { color: '#A855F7', label: 'Compartidas', icon: <Share2 size={14} /> },
    clicks: { color: '#2563EB', label: 'Clicks/Leads', icon: <MousePointerClick size={14} /> },
    saves: { color: '#F59E0B', label: 'Guardados', icon: <CheckCircle size={14} /> },
    follows: { color: '#10B981', label: 'Seguimientos', icon: <TrendingUp size={14} /> },
    engagement: { color: '#8B5CF6', label: 'Engagement %', icon: <TrendingUp size={14} /> },
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={onClose}>
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="relative w-full h-auto max-h-[92dvh] md:max-h-[90vh] md:max-w-6xl bg-white rounded-3xl md:rounded-[40px] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-8 md:p-12 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white sticky top-0 z-10 shrink-0">
              <div className="flex items-center gap-3 sm:gap-6 min-w-0">
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl sm:rounded-[24px] bg-[#0F172A] flex items-center justify-center text-white shadow-xl shrink-0">
                  <Activity size={24} className="sm:w-8 sm:h-8" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter">Performance & Tendencias</h3>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Dashboard Comparativo de Evolución Semanal</p>
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-3 shrink-0 self-end sm:self-auto">
                <button 
                  onClick={onOpenImport}
                  className="p-3 sm:p-4 bg-blue-600 text-white hover:bg-blue-700 rounded-full transition-all shrink-0"
                  title="Importar datos"
                >
                  <FileSpreadsheet size={20} className="sm:w-6 sm:h-6" />
                </button>
                <button 
                  onClick={onClose}
                  className="p-3 sm:p-4 bg-slate-100 text-[#0F172A] hover:bg-slate-200 rounded-full transition-all shrink-0"
                >
                  <X size={20} className="sm:w-6 sm:h-6" />
                </button>
              </div>
            </div>

            {/* Content area */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-8 md:p-12 custom-scrollbar">
              {/* Metric Selectors */}
              <div className="flex flex-wrap gap-2.5 sm:gap-4 mb-6 sm:mb-10">
                {(Object.keys(metricsConfig) as MetricKey[]).map(key => {
                  const isSelected = selectedMetrics.includes(key);
                  const config = metricsConfig[key];
                  return (
                    <button 
                      key={key}
                      onClick={() => toggleMetric(key)}
                      className={`flex items-center gap-2 sm:gap-3 px-3.5 sm:px-6 py-2.5 sm:py-4 rounded-2xl sm:rounded-[20px] transition-all border-2 ${
                        isSelected 
                          ? 'bg-slate-900 border-slate-900 text-white shadow-xl sm:scale-105' 
                          : 'bg-white border-slate-100 text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                      <span className="text-[10px] font-black uppercase tracking-[0.15em] sm:tracking-[0.2em] italic">{config.label}</span>
                      <div className="ml-1 sm:ml-2 opacity-50">{config.icon}</div>
                    </button>
                  );
                })}
              </div>

              {/* Chart */}
              <div className="h-[260px] sm:h-[450px] w-full bg-slate-50/50 p-3 sm:p-8 rounded-3xl sm:rounded-[32px] border border-slate-100 shadow-inner">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <defs>
                      {(Object.keys(metricsConfig) as MetricKey[]).map(key => (
                        <linearGradient key={`grad-${key}`} id={`grad-${key}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={metricsConfig[key].color} stopOpacity={0.1}/>
                          <stop offset="95%" stopColor={metricsConfig[key].color} stopOpacity={0}/>
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis 
                      dataKey="name" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 9, fontWeight: 800, fill: '#64748B' }}
                      dy={15}
                    />
                    <YAxis 
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 9, fontWeight: 800, fill: '#64748B' }}
                    />
                    <Tooltip 
                      contentStyle={{ borderRadius: '24px', border: 'none', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', padding: '20px' }}
                      labelStyle={{ fontWeight: 900, marginBottom: '10px', textTransform: 'uppercase', fontSize: '12px' }}
                    />
                    {selectedMetrics.map(key => (
                      <Area 
                        key={key}
                        type="monotone" 
                        dataKey={key} 
                        stroke={metricsConfig[key].color} 
                        strokeWidth={4} 
                        fillOpacity={1} 
                        fill={`url(#grad-${key})`} 
                        animationDuration={1500}
                      />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Stats Summary Grid in Modal */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-6 mt-6 sm:mt-10">
                {(Object.keys(metricsConfig) as MetricKey[]).map(key => {
                  const config = metricsConfig[key];
                  const total = chartData.reduce((acc, d) => acc + (parseFloat(d[key]) || 0), 0);
                  const avg = (total / chartData.length).toFixed(1);
                  
                  return (
                    <div key={key} className="p-4 sm:p-6 rounded-2xl sm:rounded-[24px] bg-white border border-slate-100 shadow-sm">
                      <div className="flex items-center gap-2 mb-3">
                         <div style={{ color: config.color }}>{config.icon}</div>
                         <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest leading-none">{config.label}</p>
                      </div>
                      <h4 className="text-lg sm:text-xl font-black text-slate-900 italic tracking-tighter">
                        {key === 'engagement' ? `${avg}%` : total.toLocaleString()}
                      </h4>
                      <p className="text-[7px] font-bold text-slate-300 uppercase mt-1">Total del Periodo</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 sm:p-8 bg-[#0F172A] flex flex-wrap items-center justify-between gap-3 text-white/40 shrink-0">
               <div className="flex items-center gap-4">
                  <Calendar size={16} />
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] italic">Análisis Consolidado del Trimestre</span>
               </div>
               <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-500">Datos Actualizados</span>
               </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
