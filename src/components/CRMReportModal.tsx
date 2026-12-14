import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Download, 
  Users, 
  Activity, 
  Star, 
  TrendingUp, 
  Clock,
  ChevronRight,
  UserPlus,
  MessageSquare
} from 'lucide-react';
import { Contact, Client } from '../types';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { addLogoToPDF } from '../lib/pdfUtils';

interface CRMReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  contacts: Contact[];
  client: Client | null;
}

export const CRMReportModal: React.FC<CRMReportModalProps> = ({
  isOpen,
  onClose,
  contacts,
  client
}) => {
  const stats = useMemo(() => {
    const total = contacts.length;
    const updates = contacts.reduce((acc, c) => acc + (c.notes?.length || 0), 0);
    
    // Calculate new in current quarter if data exists
    const loadedThisQuarter = contacts.filter(c => c.quarter === 'Q2').length;

    const categories = {
      'A+': contacts.filter(c => c.rating === 'A+').length,
      'A': contacts.filter(c => c.rating === 'A').length,
      'B': contacts.filter(c => c.rating === 'B').length,
      'C': contacts.filter(c => c.rating === 'C').length,
      'Otros': contacts.filter(c => !['A+', 'A', 'B', 'C'].includes(c.rating)).length,
    };

    const latestUpdates = (contacts || [])
      .flatMap(c => (c?.notes || []).map(n => ({ ...n, contactName: c?.name })))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 10);

    return { total, updates, categories, latestUpdates, loadedThisQuarter };
  }, [contacts]);

  const handleExportPDF = async () => {
    try {
      const doc = new jsPDF();
      
      // Header
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 45, 'F');
      
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.text("REPORTE DE RELACIONES CRM", 20, 25);
      
      doc.setFontSize(10);
      doc.text(`CLIENTE: ${client?.name || 'Cliente'}`, 20, 33);
      doc.text(`PERIODO: Q2 2024 (Abril - Junio)`, 20, 38);
      
      await addLogoToPDF(doc, 165, 8, 30, 30);

      // Summary Stats
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(14);
      doc.text("1. RESUMEN DE GESTIÓN", 20, 60);

      autoTable(doc, {
        startY: 65,
        head: [['Métrica de Pipeline', 'Total']],
        body: [
          ['Total Base de Datos Activa', stats.total.toString()],
          ['Nuevos Prospectos Cargados (Q2)', stats.loadedThisQuarter.toString()],
          ['Actualizaciones / Notas Registradas', stats.updates.toString()],
          ['Eficacia de Gestión (Actualizaciones por contacto)', (stats.total > 0 ? (stats.updates / stats.total).toFixed(1) : '0')],
        ],
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59] }
      });

      // Categories
      doc.setFontSize(14);
      doc.text("2. DISTRIBUCIÓN POR CATEGORÍA", 20, (doc as any).lastAutoTable.finalY + 15);
      
      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 20,
        head: [['Categoría', 'Cantidad']],
        body: [
          ['A+ (Prioridad Inmediata)', stats.categories['A+'].toString()],
          ['A (Seguimiento Activo)', stats.categories['A'].toString()],
          ['B (Oportunidad Media)', stats.categories['B'].toString()],
          ['C (Long Term)', stats.categories['C'].toString()],
        ],
        theme: 'striped',
        headStyles: { fillColor: [79, 70, 229] }
      });

      // Latest Activity
      doc.addPage();
      doc.setFontSize(14);
      doc.text("3. BITÁCORA DE ÚLTIMAS ACTUALIZACIONES", 20, 25);

      autoTable(doc, {
        startY: 30,
        head: [['Fecha', 'Contacto', 'Resumen de Actividad']],
        body: stats.latestUpdates.map(u => [
          new Date(u.timestamp).toLocaleDateString(),
          u.contactName,
          u.text
        ]),
        theme: 'grid',
        headStyles: { fillColor: [14, 165, 233] },
        columnStyles: {
          2: { cellWidth: 100 }
        }
      });

      doc.save(`Reporte_Relaciones_CRM_${client?.name?.replace(/\s+/g, '_') || 'Cliente'}.pdf`);
    } catch (error) {
      console.error('Error generating CRM PDF:', error);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/80 backdrop-blur-sm p-2.5 sm:p-4 md:p-8" onClick={onClose}>
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-white rounded-3xl sm:rounded-[40px] shadow-2xl w-full max-w-5xl max-h-[92dvh] md:max-h-[90vh] overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/50 shrink-0">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="w-11 h-11 sm:w-14 sm:h-14 bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-200 shrink-0">
              <Users size={22} className="sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg sm:text-2xl font-black text-slate-900 uppercase italic tracking-tighter">Reporte CRM Relaciones</h3>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Control de Gestión y Pipeline Q2</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3 w-full sm:w-auto">
            <button 
              onClick={handleExportPDF}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 bg-slate-900 text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-2xl font-black uppercase italic tracking-widest text-[10px] hover:bg-slate-800 transition-all shadow-xl shadow-slate-200"
            >
              <Download size={16} /> Exportar Reporte
            </button>
            <button onClick={onClose} className="p-2.5 sm:p-3 bg-white border border-slate-200 text-slate-400 hover:text-slate-600 rounded-2xl transition-all shrink-0">
              <X size={20} className="sm:w-6 sm:h-6" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-10 custom-scrollbar">
          
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            <div className="bg-white border border-slate-100 p-5 sm:p-8 rounded-3xl sm:rounded-[32px] shadow-sm">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Base Total</p>
              <h4 className="text-3xl sm:text-4xl font-black text-slate-900 italic tracking-tighter">{stats.total}</h4>
              <p className="text-[9px] text-slate-400 mt-2 font-bold uppercase tracking-widest">Contactos Activos</p>
            </div>

            <div className="bg-indigo-50 border border-indigo-100 p-5 sm:p-8 rounded-3xl sm:rounded-[32px] relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-200/20 blur-[50px]" />
              <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-1">Nuevos Q2</p>
              <h4 className="text-3xl sm:text-4xl font-black text-indigo-900 italic tracking-tighter">{stats.loadedThisQuarter}</h4>
              <p className="text-[9px] text-indigo-400 mt-2 font-bold uppercase tracking-widest">Cargados Abril-Jun</p>
            </div>

            <div className="bg-emerald-50 border border-emerald-100 p-5 sm:p-8 rounded-3xl sm:rounded-[32px] relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-200/20 blur-[50px]" />
              <p className="text-[10px] font-black text-emerald-400 uppercase tracking-widest mb-1">Actualizaciones</p>
              <h4 className="text-3xl sm:text-4xl font-black text-emerald-900 italic tracking-tighter">{stats.updates}</h4>
              <p className="text-[9px] text-emerald-400 mt-2 font-bold uppercase tracking-widest">Notas registradas</p>
            </div>

            <div className="bg-amber-50 border border-amber-100 p-5 sm:p-8 rounded-3xl sm:rounded-[32px] relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-32 h-32 bg-amber-200/20 blur-[50px]" />
              <p className="text-[10px] font-black text-amber-400 uppercase tracking-widest mb-1">Eficacia</p>
              <h4 className="text-3xl sm:text-4xl font-black text-amber-900 italic tracking-tighter">
                {stats.total > 0 ? (stats.updates / stats.total).toFixed(1) : '0'}
              </h4>
              <p className="text-[9px] text-amber-400 mt-2 font-bold uppercase tracking-widest">Updates por contacto</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Categories Grid */}
            <div className="lg:col-span-1 bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[40px] border border-slate-200 shadow-sm">
              <div className="flex items-center gap-3 mb-6 sm:mb-8">
                <Star className="text-amber-500" size={24} />
                <h4 className="text-xl font-black text-slate-900 uppercase italic tracking-tighter">Segmentación</h4>
              </div>
              <div className="space-y-4">
                {[
                  { label: 'Categoría A+', value: stats.categories['A+'], color: 'bg-indigo-600', width: (stats.categories['A+'] / stats.total * 100) || 0 },
                  { label: 'Categoría A', value: stats.categories['A'], color: 'bg-blue-600', width: (stats.categories['A'] / stats.total * 100) || 0 },
                  { label: 'Categoría B', value: stats.categories['B'], color: 'bg-emerald-600', width: (stats.categories['B'] / stats.total * 100) || 0 },
                  { label: 'Categoría C', value: stats.categories['C'], color: 'bg-slate-400', width: (stats.categories['C'] / stats.total * 100) || 0 },
                ].map((cat, i) => (
                  <div key={i} className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest">
                      <span className="text-slate-400">{cat.label}</span>
                      <span className="text-slate-900">{cat.value}</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full ${cat.color} rounded-full`} style={{ width: `${cat.width}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Latest Updates List */}
            <div className="lg:col-span-2 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <Clock className="text-indigo-600" size={24} />
                  <h4 className="text-xl font-black text-slate-900 uppercase italic tracking-tighter">Últimas Actualizaciones</h4>
                </div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Actividad Reciente</span>
              </div>
              <div className="grid grid-cols-1 gap-3">
                {stats.latestUpdates.length > 0 ? stats.latestUpdates.map((update, i) => (
                  <div key={i} className="bg-slate-50 p-4 sm:p-6 rounded-3xl sm:rounded-[28px] border border-slate-100 flex items-start gap-3 sm:gap-4 hover:bg-white hover:shadow-md transition-all group">
                    <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-slate-400 group-hover:text-indigo-600 transition-colors shadow-sm shrink-0">
                      <MessageSquare size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <h5 className="text-sm font-black text-slate-900 uppercase italic tracking-tight truncate">{update.contactName}</h5>
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest shrink-0">
                          {new Date(update.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 font-medium leading-relaxed italic break-words">"{update.text}"</p>
                    </div>
                  </div>
                )) : (
                  <div className="py-16 sm:py-20 text-center bg-slate-50 rounded-3xl sm:rounded-[40px] border border-dashed border-slate-200">
                    <Activity size={48} className="mx-auto text-slate-200 mb-4" />
                    <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">No hay actualizaciones registradas</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-6 md:p-8 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shrink-0">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Generado Automáticamente • Relations CRM v2.0</p>
          <div className="flex items-center gap-2 text-emerald-600 text-[10px] font-black uppercase tracking-widest">
            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
            Datos Sincronizados
          </div>
        </div>
      </motion.div>
    </div>
  );
};
