import React, { useState, useMemo } from 'react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer 
} from 'recharts';
import { 
  Eye, Activity, Heart, Share2, MessageCircle, 
  TrendingUp, Upload, Target, MousePointer2, Navigation2, 
  User 
} from 'lucide-react';
import { DailyPerformance, CalendarContent, StoryItem, ContentMetrics } from '../types';

interface StoriesPerformanceSectionProps {
  data: DailyPerformance[];
  stories?: Array<CalendarContent | StoryItem>;
  onOpenImport: () => void;
}

const METRICS = {
  views: { color: '#0EA5E9', label: 'Views', icon: <Eye size={14} /> },
  reach: { color: '#06B6D4', label: 'Alcance', icon: <Activity size={14} /> },
  likes: { color: '#EC4899', label: 'Likes', icon: <Heart size={14} /> },
  shares: { color: '#8B5CF6', label: 'Share', icon: <Share2 size={14} /> },
  replies: { color: '#10B981', label: 'Respuestas', icon: <MessageCircle size={14} /> },
  profileVisits: { color: '#6366F1', label: 'Visitas Perfil', icon: <User size={14} /> },
  navigation: { color: '#64748B', label: 'Navegación', icon: <Navigation2 size={14} /> },
  stickerTaps: { color: '#F59E0B', label: 'Sticker Taps', icon: <MousePointer2 size={14} /> },
  follows: { color: '#22C55E', label: 'Follows', icon: <TrendingUp size={14} /> },
};

export const StoriesPerformanceSection: React.FC<StoriesPerformanceSectionProps> = ({ data, stories = [], onOpenImport }) => {
  const [activeMetric, setActiveMetric] = useState<keyof typeof METRICS>('views');

  const totals = useMemo(() => {
    return data.reduce((acc, curr) => ({
      views: acc.views + (curr.storiesViews || 0),
      reach: acc.reach + (curr.storiesReach || 0),
      likes: acc.likes + (curr.storiesLikes || 0),
      shares: acc.shares + (curr.storiesShares || 0),
      replies: acc.replies + (curr.storiesReplies || 0),
      profileVisits: acc.profileVisits + (curr.profileVisits || 0),
      navigation: acc.navigation + (curr.navigation || 0),
      stickerTaps: acc.stickerTaps + (curr.stickerTaps || 0),
      follows: acc.follows + (curr.storiesFollows || 0),
    }), {
      views: 0, reach: 0, likes: 0, shares: 0, replies: 0, profileVisits: 0, navigation: 0, stickerTaps: 0, follows: 0
    });
  }, [data]);

  const chartData = useMemo(() => {
    const sourceStories = stories.filter(s => !!s.metrics);
    
    if (sourceStories.length === 0) {
      const activeDays = data.filter(d => {
        let value = 0;
        switch(activeMetric) {
          case 'views': value = d.storiesViews || 0; break;
          case 'reach': value = d.storiesReach || 0; break;
          case 'likes': value = d.storiesLikes || 0; break;
          case 'shares': value = d.storiesShares || 0; break;
          case 'replies': value = d.storiesReplies || 0; break;
          case 'profileVisits': value = d.profileVisits || 0; break;
          case 'navigation': value = d.navigation || 0; break;
          case 'stickerTaps': value = d.stickerTaps || 0; break;
          case 'follows': value = d.storiesFollows || 0; break;
          default: value = (d as any)[activeMetric] || 0;
        }
        return value > 0;
      });
      const source = activeDays.length > 0 ? activeDays : data;
      return source.map(d => ({ name: d.name, value: (d as any)[activeMetric] || 0 }));
    }

    return sourceStories.map((s, idx) => {
      const m: Partial<ContentMetrics> = s.metrics || {};
      let value = 0;
      switch(activeMetric) {
        case 'views': value = m.views || 0; break;
        case 'reach': value = m.reach || 0; break;
        case 'likes': value = m.likes || 0; break;
        case 'shares': value = m.shares || 0; break;
        case 'replies': value = m.comments || 0; break;
        case 'profileVisits': value = m.profileVisits || 0; break;
        case 'navigation': value = m.navigation || 0; break;
        case 'stickerTaps': value = m.stickerTaps || 0; break;
        case 'follows': value = m.follows || 0; break;
        default: value = (m as any)[activeMetric] || 0;
      }
      const shortName = s.title 
        ? (s.title.length > 12 ? s.title.substring(0, 12) + '...' : s.title) 
        : `Story ${idx + 1}`;
      return { 
        name: shortName, 
        fullName: s.title || `Story ${idx + 1}`,
        date: s.publishDate || '',
        value 
      };
    });
  }, [stories, data, activeMetric]);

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
      <div className="p-4 sm:p-8 border-b border-slate-100 bg-sky-50/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 mb-6 sm:mb-8">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-2xl bg-sky-100 flex items-center justify-center text-sky-600 shrink-0">
                <Target size={20} />
              </div>
              <h3 className="text-lg sm:text-xl font-black text-slate-900 uppercase italic tracking-tighter">Performance Historias (Por Story)</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">Métricas individuales por cada historia publicada.</p>
          </div>
          
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button 
              onClick={onOpenImport}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-sky-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-sky-600 transition-all shadow-lg shadow-sky-200"
            >
              <Upload size={14} />
              Importar Historias
            </button>
          </div>
        </div>

        {/* Metric Selectors */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-2.5 sm:gap-3">
          {(Object.entries(METRICS) as [keyof typeof METRICS, typeof METRICS['views']][]).map(([key, config]) => {
            const isActive = activeMetric === key;
            const value = totals[key];
            
            return (
              <button
                key={key}
                onClick={() => setActiveMetric(key)}
                className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all group ${
                  isActive 
                    ? 'border-sky-500 bg-white shadow-md sm:scale-105 z-10' 
                    : 'border-slate-100 hover:border-slate-200 bg-white/50'
                }`}
              >
                <div className={`mb-2 p-1.5 rounded-lg transition-colors ${
                  isActive ? 'bg-sky-500 text-white' : 'bg-slate-100 text-slate-400 group-hover:bg-slate-200'
                }`}>
                  {config.icon}
                </div>
                <span className={`text-[8px] font-black uppercase tracking-widest mb-1 ${
                  isActive ? 'text-sky-600' : 'text-slate-400'
                }`}>
                  {config.label}
                </span>
                <span className={`text-xs font-black italic tracking-tight ${
                  isActive ? 'text-slate-900' : 'text-slate-600'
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
                    <linearGradient id="colorMetricStories" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={METRICS[activeMetric].color} stopOpacity={0.2}/>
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
                    fill="url(#colorMetricStories)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Quick Stats Sidebar */}
          <div className="flex flex-col gap-6">
            <div className="bg-sky-50 rounded-3xl p-6 border border-sky-100">
              <h4 className="text-[10px] font-black text-sky-400 uppercase tracking-widest mb-4">Promedio por Story</h4>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black text-sky-600 italic">{avgValue}</span>
                <span className="text-[10px] font-black text-sky-400 uppercase">Avg</span>
              </div>
            </div>
            
            <div className="bg-slate-900 rounded-3xl p-6 text-white">
              <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Pico Máximo</h4>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center">
                  <TrendingUp size={20} className="text-sky-400" />
                </div>
                <div>
                  <p className="text-sm font-black italic tracking-tighter">Impacto Pico</p>
                  <p className="text-xl font-black text-sky-400">{maxValue.toLocaleString()}</p>
                </div>
              </div>
            </div>

            <div className="mt-auto p-6 bg-slate-50 rounded-3xl border border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Historias Analizadas</span>
                <span className="text-[10px] font-bold text-slate-900">{chartData.length}</span>
              </div>
              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                <div className="bg-sky-500 h-full rounded-full" style={{ width: '100%' }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
