import { toast } from 'sonner';
import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, FileText, Download, PieChart, CheckCircle2, AlertCircle, TrendingUp, Calendar, User, Upload, Trash2 } from 'lucide-react';
import { CalendarSprint, Client, DailyPerformance } from '../types';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { addLogoToPDF } from '../lib/pdfUtils';
import { FeedPerformanceSection } from './FeedPerformanceSection';

interface AccountReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: Client | undefined;
  sprints: CalendarSprint[];
  dailyPerformanceData: DailyPerformance[];
  onOpenImport: () => void;
  onReset: () => void;
}

export const AccountReportModal: React.FC<AccountReportModalProps> = ({ 
  isOpen, 
  onClose, 
  client, 
  sprints = [],
  dailyPerformanceData = [],
  onOpenImport,
  onReset
}) => {
  const allContents = (sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []));
  const allStories = (sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.storyProposals || []));
  const publishedCount = allContents.filter(c => c.status === 'Publicado').length + 
                         allStories.filter(s => s.status === 'Publicado').length;
  
  // Master Metrics derived from dailyPerformanceData for total accuracy including CSV imports
  const masterTotals = React.useMemo(() => {
    return dailyPerformanceData.reduce((acc, curr) => ({
      views: acc.views + (curr.views || 0),
      likes: acc.likes + (curr.likes || 0),
      shares: acc.shares + (curr.shares || 0),
      clicks: acc.clicks + (curr.clicks || 0),
    }), {
      views: 0, likes: 0, shares: 0, clicks: 0
    });
  }, [dailyPerformanceData]);

  const totalViews = masterTotals.views;
  const totalLikes = masterTotals.likes;
  const totalShares = masterTotals.shares;
  const totalClicks = masterTotals.clicks;
  
  const avgEngagement = totalViews > 0 ? ((totalLikes + totalShares) / totalViews * 100).toFixed(2) : '0';

  const handleExportPDF = async () => {
    try {
      const doc = new jsPDF();
      
      // Header
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 40, 'F');
      
      await addLogoToPDF(doc, 20, 10, 20, 20);

      doc.setFontSize(22);
      doc.setTextColor(255, 255, 255);
      doc.text("ESTUDIO COACH", 45, 25);
      
      doc.setFontSize(10);
      doc.setTextColor(148, 163, 184);
      doc.text("Consolidado de Auditoría Digital", 45, 33);
      
      // Client Info
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text(client?.name?.toUpperCase() || "CLIENTE", 20, 55);
      
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(`Fecha Reporte: ${new Date().toLocaleDateString()}`, 145, 55);

      // Executive Summary Table
      autoTable(doc, {
        startY: 65,
        head: [['Métrica', 'Valor']],
        body: [
          ['Posteos Totales', allContents.length.toString()],
          ['Publicados OK', publishedCount.toString()],
          ['Engagement Promedio', `${avgEngagement}%`],
          ['Total Alcance (Views)', totalViews.toLocaleString()],
          ['Total Reacciones (Likes)', totalLikes.toLocaleString()],
          ['Total Compartidas', totalShares.toLocaleString()],
          ['Interés (Clicks)', totalClicks.toLocaleString()]
        ],
        theme: 'striped',
        headStyles: { fillColor: [37, 99, 235], textColor: 255 },
        margin: { left: 20, right: 20 }
      });

      // Details Table
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text("DESGLOSE POR PIEZA", 20, (doc as any).lastAutoTable.finalY + 15);

      const tableData = allContents.map(c => [
        c.title,
        c.status,
        (c.metrics?.views || 0).toLocaleString(),
        (c.metrics?.likes || 0).toLocaleString(),
        (c.metrics?.shares || 0).toLocaleString(),
        (c.metrics?.clicks || 0).toLocaleString()
      ]);

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 20,
        head: [['Contenido', 'Estado', 'Views', 'Likes', 'Shares', 'Clicks']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: 255 },
        styles: { fontSize: 8 },
        margin: { left: 20, right: 20 }
      });

      doc.save(`Reporte_Auditoria_${client?.name?.replace(/\s+/g, '_') || 'Cliente'}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Error al generar el PDF del reporte');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-[#0F172A]/90 backdrop-blur-2xl" onClick={onClose}>
          <motion.div
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 50, opacity: 0 }}
            className="relative w-full h-auto max-h-[92dvh] md:max-h-[90vh] md:max-w-4xl bg-white rounded-3xl md:rounded-[48px] shadow-[0_50px_100px_-20px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Elegant Header */}
            <div className="p-4 sm:p-6 md:p-10 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 bg-white shrink-0">
              <div className="flex items-center gap-3 sm:gap-6 md:gap-8 min-w-0">
                <div className="w-12 h-12 sm:w-16 sm:h-16 md:w-20 md:h-20 rounded-2xl md:rounded-[32px] bg-blue-600 flex items-center justify-center text-white shadow-2xl shadow-blue-200 shrink-0">
                  <FileText size={24} className="sm:w-8 sm:h-8 md:w-10 md:h-10" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-none">Consolidado de Auditoría</h3>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] sm:tracking-[0.3em] mt-2 sm:mt-3 truncate">Informe de Gestión Digital - {client?.name}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3 w-full md:w-auto">
                <button 
                  onClick={onOpenImport}
                  className="flex-1 sm:flex-initial justify-center px-4 sm:px-6 py-2.5 sm:py-3 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-2xl transition-all flex items-center gap-2 text-[10px] font-black uppercase tracking-widest border border-blue-100 shadow-sm"
                >
                  <Upload size={16} />
                  <span>Importar Métricas</span>
                </button>
                <div className="w-px h-10 bg-slate-100 mx-2 hidden md:block" />
                <button onClick={onClose} className="p-3 sm:p-4 bg-slate-50 text-slate-400 hover:text-red-500 rounded-2xl md:rounded-[20px] transition-all shrink-0">
                  <X size={20} className="sm:w-6 sm:h-6" />
                </button>
              </div>
            </div>

            {/* Scrollable Report Content */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 md:p-10 custom-scrollbar space-y-8 sm:space-y-12">
              
              {/* Executive Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                 <div className="p-5 sm:p-8 rounded-3xl sm:rounded-[32px] bg-slate-50 border border-slate-100 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-blue-600 shadow-sm mb-4">
                       <Calendar size={20} />
                    </div>
                    <h4 className="text-3xl sm:text-4xl font-black text-slate-900 italic tracking-tighter mb-1">{allContents.length}</h4>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Posteos Totales</p>
                 </div>
                 <div className="p-5 sm:p-8 rounded-3xl sm:rounded-[32px] bg-emerald-50/50 border border-emerald-100 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-emerald-600 shadow-sm mb-4">
                       <CheckCircle2 size={20} />
                    </div>
                    <h4 className="text-3xl sm:text-4xl font-black text-slate-900 italic tracking-tighter mb-1">{publishedCount}</h4>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Publicados OK</p>
                 </div>
                 <div className="p-5 sm:p-8 rounded-3xl sm:rounded-[32px] bg-blue-50/50 border border-blue-100 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-blue-600 shadow-sm mb-4">
                       <TrendingUp size={20} />
                    </div>
                    <h4 className="text-3xl sm:text-4xl font-black text-slate-900 italic tracking-tighter mb-1">{avgEngagement}%</h4>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Engagement Promedio</p>
                 </div>
              </div>

              {/* Detailed Performance Section */}
              <div className="pt-4">
                <FeedPerformanceSection 
                  data={dailyPerformanceData}
                  onOpenImport={onOpenImport}
                />
              </div>

              {/* Data Table Sections */}
              <div className="space-y-8">
                 <div className="flex items-center gap-4 border-b-2 border-[#0F172A] pb-4">
                    <PieChart className="text-blue-600" size={24} />
                    <h5 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tighter">Desglose de Métricas por Pieza</h5>
                 </div>
                 
                 <div className="overflow-x-auto rounded-3xl sm:rounded-[32px] border border-slate-200">
                    <table className="w-full text-left min-w-[540px]">
                       <thead className="bg-[#0F172A] text-white">
                          <tr>
                             <th className="px-6 py-4 text-[9px] font-black uppercase tracking-widest">Contenido</th>
                             <th className="px-6 py-4 text-[9px] font-black uppercase tracking-widest">Estado</th>
                             <th className="px-6 py-4 text-right text-[9px] font-black uppercase tracking-widest">Views</th>
                             <th className="px-6 py-4 text-right text-[9px] font-black uppercase tracking-widest">Likes</th>
                             <th className="px-6 py-4 text-right text-[9px] font-black uppercase tracking-widest">Shares</th>
                             <th className="px-6 py-4 text-right text-[9px] font-black uppercase tracking-widest">Lead/Click</th>
                          </tr>
                       </thead>
                       <tbody className="divide-y divide-slate-100 italic">
                           {[...allContents, ...allStories].map(c => (
                             <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                                <td className="px-6 py-4 font-black text-xs text-slate-700 uppercase">
                                  {c.title}
                                  {!('format' in c) && <span className="ml-2 text-[8px] text-purple-500 font-black uppercase italic">(Story)</span>}
                                </td>
                                <td className="px-6 py-4">
                                   <span className={`px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest ${
                                      c.status === 'Publicado' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                                   }`}>
                                      {c.status}
                                   </span>
                                </td>
                                <td className="px-6 py-4 text-right font-black text-xs">{(c.metrics?.views || 0).toLocaleString()}</td>
                                <td className="px-6 py-4 text-right font-black text-xs">{(c.metrics?.likes || 0).toLocaleString()}</td>
                                <td className="px-6 py-4 text-right font-black text-xs">{(c.metrics?.shares || 0).toLocaleString()}</td>
                                <td className="px-6 py-4 text-right font-black text-xs text-blue-600">{(c.metrics?.clicks || 0).toLocaleString()}</td>
                             </tr>
                          ))}
                       </tbody>
                    </table>
                 </div>
              </div>

              {/* Accumulative Stats */}
              <div className="bg-[#F8FAFC] p-5 sm:p-8 md:p-10 rounded-3xl sm:rounded-[40px] border border-slate-200">
                 <h5 className="text-sm font-black text-slate-400 uppercase tracking-[0.2em] sm:tracking-[0.3em] mb-6 sm:mb-8">Acumulados de Gestión</h5>
                 <div className="grid grid-cols-2 md:grid-cols-4 gap-5 sm:gap-8">
                    <div>
                       <p className="text-[9px] font-black text-slate-400 uppercase mb-2">Total Alcance</p>
                       <p className="text-xl sm:text-2xl font-black text-slate-900 italic tracking-tighter">{totalViews.toLocaleString()}</p>
                    </div>
                    <div>
                       <p className="text-[9px] font-black text-slate-400 uppercase mb-2">Total Reacciones</p>
                       <p className="text-xl sm:text-2xl font-black text-slate-900 italic tracking-tighter">{totalLikes.toLocaleString()}</p>
                    </div>
                    <div>
                       <p className="text-[9px] font-black text-slate-400 uppercase mb-2">Total Compartidas</p>
                       <p className="text-xl sm:text-2xl font-black text-slate-900 italic tracking-tighter">{totalShares.toLocaleString()}</p>
                    </div>
                    <div>
                       <p className="text-[9px] font-black text-slate-400 uppercase mb-2">Interés (Clicks)</p>
                       <p className="text-xl sm:text-2xl font-black text-blue-600 italic tracking-tighter">{totalClicks.toLocaleString()}</p>
                    </div>
                 </div>
              </div>

            </div>

            {/* Bottom Actions */}
            <div className="p-4 sm:p-6 md:p-10 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 shrink-0">
               <div className="flex items-center gap-3 italic font-black text-[10px] text-slate-400 uppercase tracking-widest">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>Generado automáticamente por Auditoría Digital</span>
               </div>
                 <div className="flex items-center gap-4 w-full sm:w-auto">
                  <button 
                    onClick={handleExportPDF}
                    className="w-full sm:w-auto justify-center px-6 sm:px-10 py-3.5 sm:py-5 bg-blue-600 text-white rounded-2xl sm:rounded-[24px] font-black uppercase italic tracking-widest text-[10px] hover:scale-105 active:scale-95 transition-all shadow-2xl flex items-center gap-3"
                 >
                    <Download size={18} />
                    Exportar Reporte
                 </button>
               </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
