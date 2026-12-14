import { toast } from 'sonner';
import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, FileText, Download, PieChart, CheckCircle2, AlertCircle, TrendingUp, Calendar, User, Eye, Activity, MessageSquare, MousePointerClick } from 'lucide-react';
import { CalendarSprint, Client, DailyPerformance } from '../types';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { addLogoToPDF } from '../lib/pdfUtils';
import { StoriesPerformanceSection } from './StoriesPerformanceSection';

interface StoriesReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: Client | undefined;
  sprints: CalendarSprint[];
  dailyPerformanceData: DailyPerformance[];
  onOpenImport: () => void;
}

export const StoriesReportModal: React.FC<StoriesReportModalProps> = ({ 
  isOpen, 
  onClose, 
  client, 
  sprints = [],
  dailyPerformanceData = [],
  onOpenImport
}) => {
  const allStories = (sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.storyProposals || []));
  const publishedCount = allStories.filter(s => s.status === 'Publicado').length;
  
  const totalViews = allStories.reduce((acc, s) => acc + (s.metrics?.views || 0), 0);
  const totalReach = allStories.reduce((acc, s) => acc + (s.metrics?.reach || 0), 0);
  const totalLikes = allStories.reduce((acc, s) => acc + (s.metrics?.likes || 0), 0);
  const totalReplies = allStories.reduce((acc, s) => acc + (s.metrics?.comments || 0), 0);
  const totalClicks = allStories.reduce((acc, s) => acc + (s.metrics?.clicks || 0), 0);
  
  const avgEngagement = totalViews > 0 ? (((totalLikes + totalReplies + totalClicks) / totalViews) * 100).toFixed(2) : '0';

  const handleExportPDF = async () => {
    try {
      const doc = new jsPDF();
      
      // Header
      doc.setFillColor(14, 165, 233); // Sky 500
      doc.rect(0, 0, 210, 40, 'F');
      
      await addLogoToPDF(doc, 20, 10, 20, 20);

      doc.setFontSize(22);
      doc.setTextColor(255, 255, 255);
      doc.text("ESTUDIO COACH", 45, 25);
      
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text("Reporte Consolidado de Historias", 45, 33);
      
      // Client Info
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text(client?.name?.toUpperCase() || "CLIENTE", 20, 55);
      
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(`Fecha Reporte: ${new Date().toLocaleDateString()}`, 145, 55);

      // Executive Summary
      autoTable(doc, {
        startY: 65,
        head: [['Métrica Historias', 'Valor']],
        body: [
          ['Historias Producidas', allStories.length.toString()],
          ['Publicadas OK', publishedCount.toString()],
          ['Engagement Promedio', `${avgEngagement}%`],
          ['Total Impresiones (Views)', totalViews.toLocaleString()],
          ['Total Alcance (Reach)', totalReach.toLocaleString()],
          ['Interacciones (Likes+Replies)', (totalLikes + totalReplies).toLocaleString()],
          ['Conversión (Clicks)', totalClicks.toLocaleString()]
        ],
        theme: 'striped',
        headStyles: { fillColor: [14, 165, 233], textColor: 255 },
        margin: { left: 20, right: 20 }
      });

      // Details Table
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text("DESGLOSE DE HISTORIAS", 20, (doc as any).lastAutoTable.finalY + 15);

      const tableData = allStories.map(s => [
        s.title || s.copy?.substring(0, 30) || 'Sin Título',
        s.status,
        (s.metrics?.views || 0).toLocaleString(),
        (s.metrics?.reach || 0).toLocaleString(),
        (s.metrics?.likes || 0).toLocaleString(),
        (s.metrics?.comments || 0).toLocaleString()
      ]);

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 20,
        head: [['Pauta/Narrativa', 'Estado', 'Views', 'Reach', 'Likes', 'Replies']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: 255 },
        styles: { fontSize: 8 },
        margin: { left: 20, right: 20 }
      });

      doc.save(`Reporte_Stories_${client?.name?.replace(/\s+/g, '_') || 'Cliente'}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Error al generar el PDF del reporte de historias');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-sky-950/20 backdrop-blur-2xl" onClick={onClose}>
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="relative w-full h-auto max-h-[92dvh] md:max-h-[90vh] md:max-w-5xl bg-white rounded-3xl md:rounded-[48px] shadow-[0_50px_100px_-20px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-6 md:p-10 border-b border-sky-50 flex items-center justify-between gap-3 bg-white shrink-0">
              <div className="flex items-center gap-3 sm:gap-8 min-w-0">
                <div className="w-12 h-12 sm:w-20 sm:h-20 rounded-2xl sm:rounded-[32px] bg-sky-600 flex items-center justify-center text-white shadow-2xl shadow-sky-200 shrink-0">
                  <FileText size={24} className="sm:w-10 sm:h-10" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-none">Reporte de Historias</h3>
                  <p className="text-[10px] font-black text-sky-400 uppercase tracking-[0.2em] sm:tracking-[0.3em] mt-2 sm:mt-3 italic truncate">Consolidado Q2 - {client?.name}</p>
                </div>
              </div>
              <button onClick={onClose} className="p-3 sm:p-4 bg-slate-50 text-slate-400 hover:text-red-500 rounded-2xl sm:rounded-[20px] transition-all shrink-0">
                <X size={20} className="sm:w-6 sm:h-6" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 md:p-10 custom-scrollbar space-y-8 sm:space-y-12">
              
              {/* Executive Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
                 <div className="p-5 sm:p-8 rounded-3xl sm:rounded-[32px] bg-slate-50 border border-slate-100 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-sky-600 shadow-sm mb-4">
                       <Calendar size={20} />
                    </div>
                    <h4 className="text-3xl sm:text-4xl font-black text-slate-900 italic tracking-tighter mb-1">{allStories.length}</h4>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Stories Totales</p>
                 </div>
                 <div className="p-5 sm:p-8 rounded-3xl sm:rounded-[32px] bg-sky-50/50 border border-sky-100 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-sky-600 shadow-sm mb-4">
                       <Eye size={20} />
                    </div>
                    <h4 className="text-3xl sm:text-4xl font-black text-slate-900 italic tracking-tighter mb-1">{totalViews.toLocaleString()}</h4>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Visualizaciones</p>
                 </div>
                 <div className="p-5 sm:p-8 rounded-3xl sm:rounded-[32px] bg-blue-50/50 border border-blue-100 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-blue-600 shadow-sm mb-4">
                       <Activity size={20} />
                    </div>
                    <h4 className="text-3xl sm:text-4xl font-black text-slate-900 italic tracking-tighter mb-1">{totalReach.toLocaleString()}</h4>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Alcance Único</p>
                 </div>
                 <div className="p-5 sm:p-8 rounded-3xl sm:rounded-[32px] bg-emerald-50/50 border border-emerald-100 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-emerald-600 shadow-sm mb-4">
                       <TrendingUp size={20} />
                    </div>
                    <h4 className="text-3xl sm:text-4xl font-black text-slate-900 italic tracking-tighter mb-1">{avgEngagement}%</h4>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Engagement Promedio</p>
                 </div>
              </div>

              {/* Detailed Performance Section */}
              <div className="pt-4">
                <StoriesPerformanceSection 
                  data={dailyPerformanceData}
                  onOpenImport={onOpenImport}
                />
              </div>

              {/* Data Table */}
              <div className="space-y-8">
                 <div className="flex items-center gap-4 border-b-2 border-sky-600 pb-4">
                    <PieChart className="text-sky-600" size={24} />
                    <h5 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tighter">Desglose por Historia</h5>
                 </div>
                 
                 <div className="overflow-x-auto rounded-3xl sm:rounded-[40px] border border-slate-200">
                    <table className="w-full text-left min-w-[540px]">
                       <thead className="bg-[#0F172A] text-white">
                          <tr>
                             <th className="px-6 py-5 text-[9px] font-black uppercase tracking-widest">Narrativa / Título</th>
                             <th className="px-6 py-5 text-right text-[9px] font-black uppercase tracking-widest">Views</th>
                             <th className="px-6 py-5 text-right text-[9px] font-black uppercase tracking-widest">Likes</th>
                             <th className="px-6 py-5 text-right text-[9px] font-black uppercase tracking-widest">Replies</th>
                             <th className="px-6 py-5 text-right text-[9px] font-black uppercase tracking-widest">Navigation</th>
                             <th className="px-6 py-5 text-right text-[9px] font-black uppercase tracking-widest">Interacciones</th>
                          </tr>
                       </thead>
                       <tbody className="divide-y divide-slate-100 italic">
                          {allStories.map((s, i) => (
                             <tr key={s.id || i} className="hover:bg-sky-50/30 transition-colors">
                                <td className="px-6 py-5">
                                   <p className="font-black text-xs text-slate-700 uppercase leading-tight">{s.title || 'Sin Título'}</p>
                                   <p className="text-[9px] text-slate-400 font-bold mt-1 line-clamp-1">{s.copy}</p>
                                </td>
                                <td className="px-6 py-5 text-right font-black text-xs text-slate-600">{(s.metrics?.views || 0).toLocaleString()}</td>
                                <td className="px-6 py-5 text-right font-black text-xs text-sky-600">{(s.metrics?.likes || 0).toLocaleString()}</td>
                                <td className="px-6 py-5 text-right font-black text-xs text-sky-600">{(s.metrics?.comments || 0).toLocaleString()}</td>
                                <td className="px-6 py-5 text-right font-black text-xs text-slate-400">{(s.metrics?.navigation || 0).toLocaleString()}</td>
                                <td className="px-6 py-5 text-right font-black text-xs text-blue-600">
                                   {((s.metrics?.likes || 0) + (s.metrics?.comments || 0) + (s.metrics?.shares || 0) + (s.metrics?.clicks || 0)).toLocaleString()}
                                </td>
                             </tr>
                          ))}
                       </tbody>
                    </table>
                 </div>
              </div>

               {/* Advanced Metrics Grid */}
               <div className="bg-[#0F172A] p-5 sm:p-8 md:p-12 rounded-3xl sm:rounded-[56px] text-white">
                  <h5 className="text-xs font-black text-white/40 uppercase tracking-[0.25em] sm:tracking-[0.4em] mb-6 sm:mb-10">Métricas Secundarias Acumuladas</h5>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-12">
                     <div className="group">
                        <div className="flex items-center gap-3 mb-3 text-sky-500 group-hover:translate-x-1 transition-transform">
                           <MousePointerClick size={16} />
                           <p className="text-[10px] font-black uppercase tracking-widest">Toques Stickers</p>
                        </div>
                        <p className="text-2xl sm:text-4xl font-black italic tracking-tighter">
                          {allStories.reduce((acc, s) => acc + (s.metrics?.stickerTaps || 0), 0).toLocaleString()}
                        </p>
                     </div>
                     <div className="group">
                        <div className="flex items-center gap-3 mb-3 text-blue-500 group-hover:translate-x-1 transition-transform">
                           <TrendingUp size={16} />
                           <p className="text-[10px] font-black uppercase tracking-widest">Seguimientos</p>
                        </div>
                        <p className="text-2xl sm:text-4xl font-black italic tracking-tighter">
                          {allStories.reduce((acc, s) => acc + (s.metrics?.follows || 0), 0).toLocaleString()}
                        </p>
                     </div>
                     <div className="group">
                        <div className="flex items-center gap-3 mb-3 text-emerald-500 group-hover:translate-x-1 transition-transform">
                           <User size={16} />
                           <p className="text-[10px] font-black uppercase tracking-widest">Visitas Perfil</p>
                        </div>
                        <p className="text-2xl sm:text-4xl font-black italic tracking-tighter">
                          {allStories.reduce((acc, s) => acc + (s.metrics?.profileVisits || 0), 0).toLocaleString()}
                        </p>
                     </div>
                     <div className="group">
                        <div className="flex items-center gap-3 mb-3 text-amber-500 group-hover:translate-x-1 transition-transform">
                           <MessageSquare size={16} />
                           <p className="text-[10px] font-black uppercase tracking-widest">Suma Respuestas</p>
                        </div>
                        <p className="text-2xl sm:text-4xl font-black italic tracking-tighter">
                          {totalReplies.toLocaleString()}
                        </p>
                     </div>
                  </div>
               </div>

            </div>

            {/* Bottom Actions */}
            <div className="p-4 sm:p-6 md:p-10 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 shrink-0">
               <div className="flex items-center gap-3 italic font-black text-[10px] text-slate-400 uppercase tracking-widest">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>Reporte Narrativo Generado por Estudio Coach</span>
               </div>
               <button 
                  onClick={handleExportPDF}
                  className="w-full sm:w-auto justify-center px-6 sm:px-12 py-4 sm:py-6 bg-sky-600 text-white rounded-2xl sm:rounded-[28px] font-black uppercase italic tracking-widest text-[10px] hover:bg-sky-700 active:scale-95 transition-all shadow-2xl shadow-sky-200 flex items-center gap-3"
               >
                  <Download size={18} />
                  Download Report PDF
               </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
