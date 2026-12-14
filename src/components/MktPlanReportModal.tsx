import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Download, 
  Rocket, 
  TrendingUp, 
  Star, 
  Users, 
  Share2, 
  Eye, 
  Activity, 
  CheckCircle,
  BarChart3,
  MousePointerClick,
  FileCheck,
  Upload
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip
} from 'recharts';
import { CalendarSprint, Client, DailyPerformance } from '../types';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { addLogoToPDF } from '../lib/pdfUtils';
import { FeedPerformanceSection } from './FeedPerformanceSection';
import { StoriesPerformanceSection } from './StoriesPerformanceSection';

interface MktPlanReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: Client | undefined;
  sprints: CalendarSprint[];
  dailyPerformanceData: DailyPerformance[];
  onOpenImportFeed: () => void;
  onOpenImportStories: () => void;
}

export const MktPlanReportModal: React.FC<MktPlanReportModalProps> = ({ 
  isOpen, 
  onClose, 
  client, 
  sprints = [],
  dailyPerformanceData = [],
  onOpenImportFeed,
  onOpenImportStories
}) => {
  const allContents = (sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []));
  const allStories = (sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.storyProposals || []));
  
  // Executive Audit Metrics
  const auditStats = useMemo(() => {
    const total = allContents.length;
    const published = allContents.filter(c => c.status === 'Publicado' || (c.metrics && (c.metrics.views || 0) > 0)).length;
    const approved = allContents.filter(c => c.status === 'Aprobado').length;
    const pending = total - published - approved;
    const efficiency = total > 0 ? ((published + approved) / total * 100).toFixed(1) : '0';
    
    return { total, published, approved, pending, efficiency };
  }, [allContents]);

  // Advanced Story Metrics from dailyPerformanceData
  const storyAdvancedMetrics = useMemo(() => {
    return dailyPerformanceData.reduce((acc, curr) => ({
      stickerTaps: acc.stickerTaps + (curr.stickerTaps || 0),
      navigation: acc.navigation + (curr.navigation || 0),
      profileVisits: acc.profileVisits + (curr.profileVisits || 0),
      replies: acc.replies + (curr.storiesReplies || 0),
    }), { stickerTaps: 0, navigation: 0, profileVisits: 0, replies: 0 });
  }, [dailyPerformanceData]);

  // Master Metrics derived from dailyPerformanceData for total accuracy including CSV imports
  const masterTotals = useMemo(() => {
    return dailyPerformanceData.reduce((acc, curr) => ({
      views: acc.views + (curr.views || 0),
      reach: acc.reach + (curr.reach || 0),
      likes: acc.likes + (curr.likes || 0),
      shares: acc.shares + (curr.shares || 0),
      saves: acc.saves + (curr.saves || 0),
      follows: acc.follows + (curr.follows || 0),
      storiesViews: acc.storiesViews + (curr.storiesViews || 0),
      storiesReach: acc.storiesReach + (curr.storiesReach || 0),
    }), {
      views: 0, reach: 0, likes: 0, shares: 0, saves: 0, follows: 0, storiesViews: 0, storiesReach: 0
    });
  }, [dailyPerformanceData]);

  const totalViews = masterTotals.views;
  const totalReach = masterTotals.reach;
  const totalLikes = masterTotals.likes;
  const totalShares = masterTotals.shares;
  const totalSaves = masterTotals.saves;
  const totalFollows = masterTotals.follows;
  const avgEr = totalViews > 0 ? ((totalLikes + totalShares + totalSaves) / totalViews * 100).toFixed(1) : '0';

  const feedRanking = [...allContents]
    .filter(c => c.status === 'Publicado' || !!c.metrics)
    .sort((a, b) => (b.metrics?.views || 0) - (a.metrics?.views || 0))
    .slice(0, 5);

  const storiesRanking = [...allStories]
    .filter(s => s.publishDate && s.metrics)
    .sort((a, b) => (b.metrics?.views || 0) - (a.metrics?.views || 0))
    .slice(0, 5);

  const handleExportPDF = async () => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      
      // Header
      doc.setFillColor(67, 56, 202); // Indigo 700
      doc.rect(0, 0, pageWidth, 50, 'F');
      
      await addLogoToPDF(doc, 15, 10, 20, 20);

      doc.setFontSize(24);
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.text("RESULTADOS PLAN DE MKT", pageWidth / 2, 30, { align: 'center' });
      
      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`${client?.name?.toUpperCase()} | Q2 2026`, pageWidth / 2, 40, { align: 'center' });
      
      // Master Metrics Section
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text("MÉTRICAS MASTER DE CAMPAÑA", 20, 65);

      autoTable(doc, {
        startY: 70,
        head: [['Métrica', 'Valor Acumulado']],
        body: [
          ['Visualizaciones Totales', totalViews.toLocaleString()],
          ['Alcance de Cuenta', totalReach.toLocaleString()],
          ['Interacciones (Likes)', totalLikes.toLocaleString()],
          ['Contenido Compartido', totalShares.toLocaleString()],
          ['Contenido Guardado', totalSaves.toLocaleString()],
          ['Nuevos Seguidores', totalFollows.toLocaleString()],
          ['Engagement Rate Promedio', `${avgEr}%`]
        ],
        theme: 'striped',
        headStyles: { fillColor: [79, 70, 229], textColor: 255 },
        margin: { left: 20, right: 20 }
      });

      // Feed Ranking
      doc.setFontSize(14);
      doc.text("RANKING TOP 5 - FEED (REELS/POSTS)", 20, (doc as any).lastAutoTable.finalY + 15);

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 20,
        head: [['Título', 'Views', 'Likes', 'Engagement']],
        body: feedRanking.map(c => [
          c.title,
          (c.metrics?.views || 0).toLocaleString(),
          (c.metrics?.likes || 0).toLocaleString(),
          `${(((c.metrics?.likes || 0) + (c.metrics?.shares || 0)) / Math.max(1, c.metrics?.views || 0) * 100).toFixed(1)}%`
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: 255 },
        styles: { fontSize: 8 }
      });

      // Stories Ranking
      doc.addPage();
      doc.setFontSize(14);
      doc.text("RANKING TOP 5 - HISTORIAS", 20, 30);

      autoTable(doc, {
        startY: 35,
        head: [['Título', 'Fecha', 'Views', 'Reach']],
        body: storiesRanking.map(s => [
          s.title || 'Sin Título',
          s.publishDate || '--',
          (s.metrics?.views || 0).toLocaleString(),
          (s.metrics?.reach || 0).toLocaleString()
        ]),
        theme: 'grid',
        headStyles: { fillColor: [14, 165, 233], textColor: 255 },
        styles: { fontSize: 8 }
      });

      // Footnote
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`Generado automáticamente el ${new Date().toLocaleString()}`, 20, (doc as any).lastAutoTable.finalY + 20);

      // Executive Audit
      doc.addPage();
      doc.setFontSize(14);
      doc.text("AUDITORÍA DE GESTIÓN (CALENDARIO)", 20, 30);
      
      autoTable(doc, {
        startY: 35,
        head: [['Métrica de Control', 'Valor']],
        body: [
          ['Contenidos Planificados', auditStats.total.toString()],
          ['Contenidos Publicados', auditStats.published.toString()],
          ['Contenidos Aprobados', auditStats.approved.toString()],
          ['Pendientes de Gestión', auditStats.pending.toString()],
          ['Eficacia de Implementación', `${auditStats.efficiency}%`]
        ],
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: 255 }
      });

      // Advanced Stories
      doc.setFontSize(14);
      doc.text("MÉTRICAS AVANZADAS - HISTORIAS", 20, (doc as any).lastAutoTable.finalY + 15);
      
      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 20,
        head: [['Métrica', 'Total Acumulado']],
        body: [
          ['Views en Historias', masterTotals.storiesViews.toLocaleString()],
          ['Alcance en Historias', masterTotals.storiesReach.toLocaleString()],
          ['Toques en Stickers', storyAdvancedMetrics.stickerTaps.toLocaleString()],
          ['Navegación (Atrás/Adelante)', storyAdvancedMetrics.navigation.toLocaleString()],
          ['Visitas al Perfil desde Story', storyAdvancedMetrics.profileVisits.toLocaleString()],
          ['Respuestas (Replies)', storyAdvancedMetrics.replies.toLocaleString()]
        ],
        theme: 'striped',
        headStyles: { fillColor: [14, 165, 233], textColor: 255 }
      });

      doc.save(`Reporte_Integral_Gestion_${client?.name?.replace(/\s+/g, '_') || 'Cliente'}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-[#0F172A]/90 backdrop-blur-2xl" onClick={onClose}>
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="relative w-full h-auto max-h-[92dvh] md:max-h-[90vh] md:max-w-6xl bg-white rounded-3xl md:rounded-[48px] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 bg-[#4338ca] text-white shrink-0">
               <div className="flex items-center gap-3 sm:gap-6 min-w-0">
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shrink-0">
                  <Rocket size={24} className="sm:w-8 sm:h-8" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-3xl font-black uppercase italic tracking-tighter leading-none">Resultados Plan de MKT</h3>
                  <p className="text-[10px] font-bold text-indigo-100/60 uppercase tracking-[0.2em] sm:tracking-[0.3em] mt-1.5 sm:mt-2 truncate">Consolidado Estratégico Q2 - {client?.name}</p>
                </div>
               </div>

               <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 w-full md:w-auto">
                 <button 
                  onClick={onOpenImportFeed}
                  className="flex-1 sm:flex-initial justify-center px-3.5 sm:px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/20 transition-all flex items-center gap-2 text-[9px] font-black uppercase tracking-widest"
                 >
                   <Upload size={14} />
                   <span>Importar Feed</span>
                 </button>
                 <button 
                  onClick={onOpenImportStories}
                  className="flex-1 sm:flex-initial justify-center px-3.5 sm:px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/20 transition-all flex items-center gap-2 text-[9px] font-black uppercase tracking-widest"
                 >
                   <Upload size={14} />
                   <span>Importar Historias</span>
                 </button>
                 <div className="w-px h-8 bg-white/10 mx-2 hidden md:block" />
                 <button onClick={onClose} className="p-2.5 sm:p-3 bg-white/10 text-white hover:bg-white/20 rounded-xl transition-all shrink-0">
                  <X size={20} className="sm:w-6 sm:h-6" />
                 </button>
               </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-10 custom-scrollbar bg-slate-50/50">
              
              {/* Executive Audit Summary */}
              <div className="bg-white p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[40px] border border-slate-200 shadow-sm overflow-hidden relative">
                <div className="absolute top-0 right-0 w-32 h-32 bg-slate-500/5 blur-[50px]" />
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-slate-900 text-white rounded-2xl flex items-center justify-center shadow-lg">
                      <FileCheck size={24} />
                    </div>
                    <div>
                      <h4 className="text-xl font-black text-slate-900 uppercase italic tracking-tighter">Resumen de Auditoría</h4>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Control de Calidad y Posteos</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Eficacia</p>
                      <p className="text-xl font-black text-emerald-600 italic">{auditStats.efficiency}%</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Planificado</p>
                      <p className="text-xl font-black text-slate-900 italic">{auditStats.total}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Publicado</p>
                      <p className="text-xl font-black text-indigo-600 italic">{auditStats.published}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Aprobado</p>
                      <p className="text-xl font-black text-teal-600 italic">{auditStats.approved}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Master Metrics Overview */}
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
                {[
                  { icon: Eye, label: 'Views', value: totalViews, color: 'text-blue-600', bg: 'bg-blue-50' },
                  { icon: Activity, label: 'Alcance', value: totalReach, color: 'text-slate-600', bg: 'bg-slate-50' },
                  { icon: Star, label: 'Likes', value: totalLikes, color: 'text-pink-600', bg: 'bg-pink-50' },
                  { icon: Share2, label: 'Shares', value: totalShares, color: 'text-purple-600', bg: 'bg-purple-50' },
                  { icon: FileCheck, label: 'Saves', value: totalSaves, color: 'text-amber-600', bg: 'bg-amber-50' },
                  { icon: Users, label: 'Seguidores', value: totalFollows, color: 'text-teal-600', bg: 'bg-teal-50' },
                  { icon: TrendingUp, label: 'ER %', value: `${avgEr}%`, color: 'text-emerald-600', bg: 'bg-emerald-50' },
                ].map((stat, i) => (
                  <div key={i} className={`p-4 rounded-3xl ${stat.bg} border border-white shadow-sm flex flex-col items-center text-center`}>
                    <stat.icon size={16} className={`${stat.color} mb-2`} />
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">{stat.label}</p>
                    <h4 className="text-lg font-black text-slate-900 italic tracking-tighter">
                      {typeof stat.value === 'number' ? stat.value.toLocaleString() : stat.value}
                    </h4>
                  </div>
                ))}
              </div>

              {/* Campaign Performance Sections */}
              <div className="space-y-12">
                <FeedPerformanceSection 
                  data={dailyPerformanceData}
                  onOpenImport={onOpenImportFeed}
                />
                
                <StoriesPerformanceSection 
                  data={dailyPerformanceData}
                  onOpenImport={onOpenImportStories}
                />
              </div>

              {/* Rankings Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                {/* Ranking Feed */}
                <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[40px] border border-slate-200 shadow-sm">
                   <div className="flex items-center gap-3 mb-6">
                    <BarChart3 className="text-indigo-600" size={24} />
                    <h5 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tighter">Top 5 Feed</h5>
                  </div>
                  <div className="space-y-4">
                    {feedRanking.map((c, i) => (
                      <div key={i} className="flex items-center justify-between gap-3 p-3.5 sm:p-4 bg-slate-50 rounded-2xl border border-slate-100 hover:scale-[1.02] transition-transform">
                        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                          <span className="text-lg sm:text-xl font-black text-indigo-600 shrink-0">#{i+1}</span>
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-900 uppercase truncate max-w-[140px] sm:max-w-[180px]">{c.title}</p>
                            <p className="text-[9px] font-bold text-slate-400 uppercase">{c.format}</p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-black text-slate-900 italic">{(c.metrics?.views || 0).toLocaleString()} Views</p>
                          <p className="text-[9px] font-bold text-emerald-600 uppercase">
                            {(((c.metrics?.likes || 0) + (c.metrics?.shares || 0)) / Math.max(1, c.metrics?.views || 0) * 100).toFixed(1)}% ER
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Ranking Historias */}
                <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[40px] border border-slate-200 shadow-sm">
                   <div className="flex items-center gap-3 mb-6">
                    <TrendingUp className="text-sky-600" size={24} />
                    <h5 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tighter">Top 5 Historias</h5>
                  </div>
                  <div className="space-y-4">
                    {storiesRanking.map((s, i) => (
                      <div key={i} className="flex items-center justify-between gap-3 p-3.5 sm:p-4 bg-slate-50 rounded-2xl border border-slate-100 hover:scale-[1.02] transition-transform">
                        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                          <span className="text-lg sm:text-xl font-black text-sky-600 shrink-0">#{i+1}</span>
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-900 uppercase truncate max-w-[140px] sm:max-w-[180px]">{s.title || 'Historia'}</p>
                            <p className="text-[9px] font-bold text-slate-400 uppercase">{s.publishDate}</p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-black text-slate-900 italic">{(s.metrics?.views || 0).toLocaleString()} Views</p>
                          <p className="text-[9px] font-bold text-sky-600 uppercase">{(s.metrics?.reach || 0).toLocaleString()} Reach</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Advanced Stories Metrics Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {[
                  { label: 'Toques Stickers', value: storyAdvancedMetrics.stickerTaps, color: 'text-sky-600', bg: 'bg-sky-50' },
                  { label: 'Navegación', value: storyAdvancedMetrics.navigation, color: 'text-indigo-600', bg: 'bg-indigo-50' },
                  { label: 'Visitas Perfil', value: storyAdvancedMetrics.profileVisits, color: 'text-purple-600', bg: 'bg-purple-50' },
                  { label: 'Respuestas', value: storyAdvancedMetrics.replies, color: 'text-blue-600', bg: 'bg-blue-50' },
                ].map((m, i) => (
                  <div key={i} className={`p-6 rounded-[32px] ${m.bg} border border-white shadow-sm`}>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{m.label}</p>
                    <h5 className={`text-2xl font-black ${m.color} italic tracking-tighter`}>{m.value.toLocaleString()}</h5>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 sm:p-6 md:p-8 border-t border-slate-100 bg-white shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex gap-4 w-full sm:w-auto">
                <button 
                  onClick={handleExportPDF}
                  className="w-full sm:w-auto justify-center px-6 sm:px-8 py-3.5 sm:py-4 bg-indigo-600 text-white rounded-2xl font-black uppercase italic tracking-widest text-[10px] hover:bg-indigo-700 transition-all flex items-center gap-2 shadow-lg shadow-indigo-200"
                >
                  <Download size={18} />
                  Descargar Reporte PDF
                </button>
              </div>
              <div className="flex items-center gap-3 text-slate-400 font-bold text-[10px] uppercase tracking-widest">
                <CheckCircle size={14} className="text-emerald-500 shrink-0" />
                <span>Datos Sincronizados Q2 2026</span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
