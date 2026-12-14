import React, { useState, useMemo } from 'react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer 
} from 'recharts';
import { 
  Eye, Activity, Heart, Share2, Bookmark, MessageCircle, 
  TrendingUp, Upload, Target 
} from 'lucide-react';
import { DailyPerformance, CalendarContent, ContentMetrics } from '../types';

interface FeedPerformanceSectionProps {
  data: DailyPerformance[];
  posts?: CalendarContent[];
  onOpenImport: () => void;
}

const METRICS = {
  views: { color: '#3B82F6', label: 'Visualizaciones', icon: <Eye size={14} /> },
  reach: { color: '#6366F1', label: 'Alcance', icon: <Activity size={14} /> },
  likes: { color: '#EC4899', label: 'Likes', icon: <Heart size={14} /> },
  shares: { color: '#8B5CF6', label: 'Compartidas', icon: <Share2 size={14} /> },
  saves: { color: '#F59E0B', label: 'Guardados', icon: <Bookmark size={14} /> },
  comments: { color: '#10B981', label: 'Comentarios', icon: <MessageCircle size={14} /> },
  clicks: { color: '#F43F5E', label: 'Clicks/Leads', icon: <Target size={14} /> },
  follows: { color: '#06B6D4', label: 'Seguimientos', icon: <TrendingUp size={14} /> },
};

export const FeedPerformanceSection: React.FC<FeedPerformanceSectionProps> = ({ data, posts = [], onOpenImport }) => {
  const [activeMetric, setActiveMetric] = useState<keyof typeof METRICS>('views');

  const totals = useMemo(() => {
    return data.reduce((acc, curr) => ({
      views: acc.views + (curr.feedViews || 0),
      reach: acc.reach + (curr.feedReach || 0),
      likes: acc.likes + (curr.feedLikes || 0),
      shares: acc.shares + (curr.feedShares || 0),
      saves: acc.saves + (curr.feedSaves || 0),
      comments: acc.comments + (curr.feedComments || 0),
      clicks: acc.clicks + (curr.feedClicks || 0),
      follows: acc.follows + (curr.feedFollows || 0),
    }), {
      views: 0, reach: 0, likes: 0, shares: 0, saves: 0, comments: 0, clicks: 0, follows: 0
    });
  }, [data]);

  // Build chart data directly from each individual post (unit by unit) if available
  const chartData = useMemo(() => {
    const sourcePosts = posts.filter(p => p.status === 'Publicado' || !!p.metrics);
    
    if (sourcePosts.length === 0) {
      // Fallback to active daily data if no posts passed
      const activeDays = data.filter(d => {
        let value = 0;
        switch(activeMetric) {
          case 'views': value = d.feedViews || 0; break;
          case 'reach': value = d.feedReach || 0; break;
          case 'likes': value = d.feedLikes || 0; break;
          case 'shares': value = d.feedShares || 0; break;
          case 'saves': value = d.feedSaves || 0; break;
          case 'comments': value = d.feedComments || 0; break;
          case 'clicks': value = d.feedClicks || 0; break;
          case 'follows': value = d.feedFollows || 0; break;
          default: value = (d as any)[activeMetric] || 0;
        }
        return value > 0;
      });
      const source = activeDays.length > 0 ? activeDays : data;
      return source.map(d => ({ name: d.name, value: (d as any)[activeMetric] || 0 }));
    }

    // Map each post as a distinct unit on the chart X-axis
    return sourcePosts.map((p, idx) => {
      const m: Partial<ContentMetrics> = p.metrics || {};
      let value = 0;
      switch(activeMetric) {
        case 'views': value = m.views || 0; break;
        case 'reach': value = m.reach || 0; break;
        case 'likes': value = m.likes || 0; break;
        case 'shares': value = m.shares || 0; break;
        case 'saves': value = m.saves || 0; break;
        case 'comments': value = m.comments || 0; break;
        case 'clicks': value = m.clicks || 0; break;
        case 'follows': value = m.follows || 0; break;
        default: value = (m as any)[activeMetric] || 0;
      }
      const shortName = p.title 
        ? (p.title.length > 12 ? p.title.substring(0, 12) + '...' : p.title) 
        : `Post ${idx + 1}`;
      return { 
        name: shortName, 
        fullName: p.title || `Post ${idx + 1}`,
        date: p.publishDate || '',
        format: p.format || 'Feed',
        value 
      };
    });
  }, [posts, data, activeMetric]);

  const avgValue = useMemo(() => {
    const sum = chartData.reduce((acc, curr) => acc + curr.value, 0);
    return (sum / (chartData.length || 1)).toFixed(1);
  }, [chartData]);

  const maxValue = useMemo(() => {
    return Math.max(...chartData.map(d => d.value), 0);
  }, [chartData]);

  return (
    <div className="bg-white rounded-3xl sm:rounded-[40px] border border-slate-200 shadow-sm overflow-hidden flex flex-col h-full">
      {/* Header */}
      <div className="p-4 sm:p-8 border-b border-slate-100">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 mb-6 sm:mb-8">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                <Activity size={20} />
              </div>
              <h3 className="text-lg sm:text-xl font-black text-slate-900 uppercase italic tracking-tighter">Performance Feed (Por Posteo)</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">Análisis detallado de cada publicación como unidad de rendimiento.</p>
          </div>
          
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button 
              onClick={onOpenImport}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
            >
              <Upload size={14} />
              Importar Feed
            </button>
          </div>
        </div>

        {/* Metric Selectors */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {(Object.entries(METRICS) as [keyof typeof METRICS, typeof METRICS['views']][]).map(([key, config]) => {
            const isActive = activeMetric === key;
            const value = totals[key];
            
            return (
              <button
                key={key}
                onClick={() => setActiveMetric(key)}
                className={`flex flex-col items-center justify-center p-4 rounded-3xl border-2 transition-all group ${
                  isActive 
                    ? 'border-indigo-600 bg-indigo-50/50 shadow-sm' 
                    : 'border-slate-100 hover:border-slate-200 bg-white'
                }`}
              >
                <div className={`mb-3 p-2 rounded-xl transition-colors ${
                  isActive ? 'bg-indigo-600 text-white' : 'bg-slate-50 text-slate-400 group-hover:bg-slate-100'
                }`}>
                  {config.icon}
                </div>
                <span className={`text-[9px] font-black uppercase tracking-widest mb-1 ${
                  isActive ? 'text-indigo-600' : 'text-slate-400'
                }`}>
                  {config.label}
                </span>
                <span className={`text-sm font-black italic tracking-tight ${
                  isActive ? 'text-indigo-900' : 'text-slate-600'
                }`}>
                  {value.toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart Section */}
      <div className="p-4 sm:p-8 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 sm:gap-8 h-full">
          {/* Main Chart */}
          <div className="lg:col-span-3 min-w-0">
            <div className="h-[260px] sm:h-[400px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorMetric" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={METRICS[activeMetric].color} stopOpacity={0.15}/>
                      <stop offset="95%" stopColor={METRICS[activeMetric].color} stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis 
                    dataKey="name" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 10, fontWeight: 700, fill: '#64748B' }}
                    dy={10}
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                    height={50}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 10, fontWeight: 700, fill: '#64748B' }}
                  />
                  <Tooltip 
                    contentStyle={{ borderRadius: '20px', border: 'none', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}
                    labelStyle={{ fontWeight: 800, color: '#1E293B', marginBottom: '4px' }}
                    formatter={(val: any) => [val.toLocaleString(), METRICS[activeMetric].label]}
                    labelFormatter={(label, payload) => {
                      const item = payload?.[0]?.payload;
                      return item ? `${item.fullName} (${item.date || 'Sin fecha'})` : label;
                    }}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="value" 
                    name={METRICS[activeMetric].label}
                    stroke={METRICS[activeMetric].color} 
                    strokeWidth={4} 
                    fillOpacity={1} 
                    fill="url(#colorMetric)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Quick Stats Sidebar */}
          <div className="flex flex-col gap-6">
            <div className="bg-slate-50 rounded-3xl p-6">
              <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Promedio por Posteo</h4>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black text-slate-900 italic">{avgValue}</span>
                <span className="text-xs font-bold text-slate-500 uppercase">{METRICS[activeMetric].label}</span>
              </div>
            </div>
            
            <div className="bg-indigo-50 rounded-3xl p-6">
              <h4 className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-4">Pico Máximo</h4>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black text-indigo-600 italic">{maxValue.toLocaleString()}</span>
                <span className="text-xs font-bold text-indigo-400 uppercase">{METRICS[activeMetric].label}</span>
              </div>
            </div>

            <div className="mt-auto">
              <div className="p-6 rounded-3xl border-2 border-dashed border-slate-100 flex flex-col items-center justify-center text-center">
                <TrendingUp size={24} className="text-slate-300 mb-3" />
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-relaxed">
                  Mostrando {chartData.length} contenidos individuales analizados
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
