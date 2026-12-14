import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Download, Users, FileText, Check, Award, Sparkles, 
  Phone, MessageSquare, MessageCircle, Star, Calendar, TrendingUp, ShieldAlert, UserCheck, BarChart2
} from 'lucide-react';
import { Follower, OrganicFollow, Quarter } from '../types';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { addLogoToPDF } from '../lib/pdfUtils';

interface OrganicReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  followers: Follower[];
  organicFollows: OrganicFollow[];
  selectedMonth: string;
  activeQuarter: Quarter;
  clientName?: string;
  classifyUser: (username: string) => { category: 'B2B' | 'Mujer' | 'Hombre' | 'Ambiguo'; reason: string };
  monthsInQuarter: { key: string; label: string; num: string }[];
}

export const OrganicReportModal: React.FC<OrganicReportModalProps> = ({
  isOpen,
  onClose,
  followers,
  organicFollows,
  selectedMonth,
  activeQuarter,
  clientName = 'Estudio Coach',
  classifyUser,
  monthsInQuarter
}) => {
  // Filter organic follows by selected month or quarter
  const scopedOrganicFollows = useMemo(() => {
    const validMonthLabels = selectedMonth === 'all'
      ? monthsInQuarter.map(m => m.label)
      : [monthsInQuarter.find(m => m.key === selectedMonth)?.label || ''];

    return organicFollows.filter(o => validMonthLabels.includes(o.month));
  }, [organicFollows, selectedMonth, monthsInQuarter]);

  // Filter followers / interactions by selected month or quarter
  const validMonthPrefixes = useMemo(() => {
    return selectedMonth === 'all'
      ? monthsInQuarter.map(m => m.key)
      : [selectedMonth];
  }, [selectedMonth, monthsInQuarter]);

  const scopedFollowers = useMemo(() => {
    return followers.map(f => {
      const scopedHistory = (f.history || []).filter(h => {
        if (!h.timestamp) return false;
        const prefix = h.timestamp.substring(0, 7);
        return validMonthPrefixes.includes(prefix);
      });
      const scopedScore = scopedHistory.reduce((acc, h) => acc + (h.score || 0), 0);
      return {
        ...f,
        history: scopedHistory,
        totalScore: scopedScore
      };
    }).filter(f => f.history.length > 0 || f.totalScore > 0);
  }, [followers, validMonthPrefixes]);

  // Calculated metrics
  const reportData = useMemo(() => {
    const personasSeguidas = scopedOrganicFollows.length;
    
    // Devoluciones de Follow (Seguidores mutuos / convertidos)
    const devueltosFollowList = scopedOrganicFollows
      .filter(o => o.status === 'converted' || o.status === 'responded' || scopedFollowers.some(f => f.username.toLowerCase() === o.username.toLowerCase()))
      .map(o => o.username);

    const devueltosFollow = devueltosFollowList.length;
    const noAceptados = scopedOrganicFollows.filter(o => o.isTrash || (o.status === 'followed' && !o.notes?.includes('convert'))).length;
    
    const personasInteractuaron = scopedFollowers.length;

    const hasAction = (f: Follower, type: string) => f.history?.some(h => h.type === type);

    const dmUsers = scopedFollowers.filter(f => hasAction(f, 'dm')).map(f => f.username);
    const welcomeUsers = scopedFollowers.filter(f => hasAction(f, 'responded_welcome')).map(f => f.username);
    const serviceUsers = scopedFollowers.filter(f => hasAction(f, 'service_inquiry')).map(f => f.username);
    const phoneUsers = scopedFollowers.filter(f => hasAction(f, 'phoneShare')).map(f => f.username);
    const storyReactionUsers = scopedFollowers.filter(f => hasAction(f, 'storyReaction')).map(f => f.username);
    const commentUsers = scopedFollowers.filter(f => hasAction(f, 'comment')).map(f => f.username);
    const engagementUsers = scopedFollowers.filter(f => hasAction(f, 'engagement')).map(f => f.username);

    // Funnel metrics calculation
    const totalAudience = Math.max(1, scopedFollowers.length);
    const interaccionesUnicas = scopedFollowers.filter(f => ['storyReaction', 'comment', 'engagement'].some(type => hasAction(f, type))).length;
    const conversacionesUnicas = scopedFollowers.filter(f => ['dm', 'responded_welcome'].some(type => hasAction(f, type))).length;
    const consultasServicio = scopedFollowers.filter(f => hasAction(f, 'service_inquiry')).length;
    const dejaronCelular = scopedFollowers.filter(f => hasAction(f, 'phoneShare')).length;

    const funnelMetrics = [
      { stage: 'Audiencia Total', desc: 'Comunidad completa o base de datos base', volume: totalAudience, percentage: 100 },
      { stage: 'Interacciones Totales', desc: 'Reacción a historias + Comentario de posts + Stickers/Preguntas', volume: interaccionesUnicas, percentage: Number(((interaccionesUnicas / totalAudience) * 100).toFixed(1)) },
      { stage: 'Conversaciones Totales', desc: 'Mensajes directos recibidos + Respuestas a bienvenida', volume: conversacionesUnicas, percentage: Number(((conversacionesUnicas / totalAudience) * 100).toFixed(1)) },
      { stage: 'Consultaron por Servicio', desc: 'Preguntas explícitas sobre servicios inmobiliarios o coaching', volume: consultasServicio, percentage: Number(((consultasServicio / totalAudience) * 100).toFixed(1)) },
      { stage: 'Dejaron su Celular', desc: 'Prospección cualificada, listos para llamada / Booking', volume: dejaronCelular, percentage: Number(((dejaronCelular / totalAudience) * 100).toFixed(1)) }
    ];

    // Multi-action outstanding users (participated in >= 2 distinct action rows)
    const multiActionUsers = scopedFollowers.filter(f => {
      const actions = ['dm', 'responded_welcome', 'service_inquiry', 'phoneShare', 'storyReaction', 'comment', 'engagement'];
      const performed = actions.filter(type => hasAction(f, type));
      return performed.length >= 2;
    }).map(f => {
      const actions = [
        { id: 'dm', label: 'DM' },
        { id: 'responded_welcome', label: 'Bienvenida' },
        { id: 'service_inquiry', label: 'Servicio' },
        { id: 'phoneShare', label: 'Celular' },
        { id: 'storyReaction', label: 'Reacción Hist.' },
        { id: 'comment', label: 'Comentario' },
        { id: 'engagement', label: 'Encuestas/Stickers' }
      ].filter(a => hasAction(f, a.id)).map(a => a.label);

      return { username: f.username, actions, score: f.totalScore };
    });

    // Helper to calculate historical Top 10 for previous months
    const getPreviousTop10History = (username: string) => {
      const priorMonthPrefixes = monthsInQuarter
        .map(m => m.key)
        .filter(prefix => selectedMonth === 'all' ? false : prefix < selectedMonth);

      if (priorMonthPrefixes.length === 0) {
        return { wasInTop10: false, lastRank: null, lastMonth: null };
      }

      for (const priorPrefix of priorMonthPrefixes.reverse()) {
        const priorMonthFollowers = followers.map(f => {
          const priorHistory = (f.history || []).filter(h => h.timestamp?.substring(0, 7) === priorPrefix);
          const priorScore = priorHistory.reduce((acc, h) => acc + (h.score || 0), 0);
          return { username: f.username, score: priorScore };
        }).filter(f => f.score > 0).sort((a, b) => b.score - a.score);

        const rankIndex = priorMonthFollowers.findIndex(f => f.username.toLowerCase() === username.toLowerCase());
        if (rankIndex >= 0 && rankIndex < 10) {
          const priorMonthObj = monthsInQuarter.find(m => m.key === priorPrefix);
          return {
            wasInTop10: true,
            lastRank: rankIndex + 1,
            lastMonth: priorMonthObj?.label || priorPrefix
          };
        }
      }

      return { wasInTop10: false, lastRank: null, lastMonth: null };
    };

    // Top 10 interactions with historical comparison
    const top10 = [...scopedFollowers]
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, 10)
      .map((f, idx) => {
        const historyCheck = getPreviousTop10History(f.username);
        return {
          rank: idx + 1,
          username: f.username,
          score: f.totalScore,
          ...historyCheck
        };
      });

    // Engagement calculation
    const totalInteractionsCount = scopedFollowers.reduce((acc, f) => acc + f.history.length, 0);
    const audienceBase = Math.max(1, personasSeguidas + personasInteractuaron);
    const engagementRate = ((totalInteractionsCount / audienceBase) * 100).toFixed(2);

    // Demography
    let b2b = 0, mujer = 0, hombre = 0, ambiguo = 0;
    scopedFollowers.forEach(f => {
      const cls = classifyUser(f.username);
      if (cls.category === 'B2B') b2b++;
      else if (cls.category === 'Mujer') mujer++;
      else if (cls.category === 'Hombre') hombre++;
      else ambiguo++;
    });

    const demoTotal = scopedFollowers.length;

    return {
      personasSeguidas,
      devueltosFollow,
      devueltosFollowList,
      noAceptados,
      personasInteractuaron,
      dmUsers,
      welcomeUsers,
      serviceUsers,
      phoneUsers,
      storyReactionUsers,
      commentUsers,
      engagementUsers,
      funnelMetrics,
      multiActionUsers,
      top10,
      engagementRate,
      totalInteractionsCount,
      demography: {
        total: demoTotal,
        b2b: { count: b2b, percent: ((b2b / Math.max(1, demoTotal)) * 100).toFixed(1) },
        mujer: { count: mujer, percent: ((mujer / Math.max(1, demoTotal)) * 100).toFixed(1) },
        hombre: { count: hombre, percent: ((hombre / Math.max(1, demoTotal)) * 100).toFixed(1) },
        ambiguo: { count: ambiguo, percent: ((ambiguo / Math.max(1, demoTotal)) * 100).toFixed(1) }
      }
    };
  }, [scopedOrganicFollows, scopedFollowers, classifyUser, followers, monthsInQuarter, selectedMonth]);

  const handleExportPDF = async () => {
    try {
      const doc = new jsPDF();
      const periodLabel = selectedMonth === 'all' 
        ? `Trimestre ${activeQuarter}` 
        : (monthsInQuarter.find(m => m.key === selectedMonth)?.label || selectedMonth);

      // Header background
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 45, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(20);
      doc.text("REPORTE MENSUAL DE ESTADÍSTICAS ORGÁNICAS", 20, 22);

      doc.setFontSize(10);
      doc.text(`CLIENTE: ${clientName}`, 20, 31);
      doc.text(`PERIODO: ${periodLabel}`, 20, 37);

      await addLogoToPDF(doc, 165, 8, 30, 30);

      let currentY = 55;

      // 1. Resumen General del Mes
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(13);
      doc.text("1. RESUMEN DE ACTIVIDAD ORGÁNICA", 20, currentY);

      autoTable(doc, {
        startY: currentY + 5,
        head: [['Métrica Clave', 'Total']],
        body: [
          ['Personas seguidas en el mes', reportData.personasSeguidas.toString()],
          ['Personas que interactuaron con la cuenta', reportData.personasInteractuaron.toString()],
          ['Devoluciones de Follow (Seguidores mutuos)', reportData.devueltosFollow.toString()],
          ['No aceptados / Sin respuesta', reportData.noAceptados.toString()],
          ['Engagement Rate Calculado', `${reportData.engagementRate}%`],
        ],
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59] }
      });

      currentY = (doc as any).lastAutoTable.finalY + 12;

      // 2. Funnel de Conversión (Métricas)
      doc.setFontSize(13);
      doc.text("2. FUNNEL DE CONVERSIÓN", 20, currentY);

      autoTable(doc, {
        startY: currentY + 5,
        head: [['Etapa del Embudo', 'Volumen', 'Conversión (%)']],
        body: reportData.funnelMetrics.map(item => [
          item.stage,
          item.volume.toString(),
          `${item.percentage}%`
        ]),
        theme: 'striped',
        headStyles: { fillColor: [14, 165, 233] }
      });

      currentY = (doc as any).lastAutoTable.finalY + 12;

      if (currentY > 220) {
        doc.addPage();
        currentY = 20;
      }

      // 3. Detalle Individual de Acciones e Interacciones
      doc.setFontSize(13);
      doc.text("3. DETALLE INDIVIDUAL DE ACCIONES E INTERACCIONES", 20, currentY);

      autoTable(doc, {
        startY: currentY + 5,
        head: [['Tipo de Acción', 'Cantidad', 'Nombres de Todas las Personas Individualizadas']],
        body: [
          ['Mensajes Directos (DM)', reportData.dmUsers.length.toString(), reportData.dmUsers.map(u => `@${u}`).join(', ') || 'Ninguno'],
          ['Consultaron por Servicio', reportData.serviceUsers.length.toString(), reportData.serviceUsers.map(u => `@${u}`).join(', ') || 'Ninguno'],
          ['Dejaron Celular / WhatsApp', reportData.phoneUsers.length.toString(), reportData.phoneUsers.map(u => `@${u}`).join(', ') || 'Ninguno'],
          ['Respondieron Bienvenida', reportData.welcomeUsers.length.toString(), reportData.welcomeUsers.map(u => `@${u}`).join(', ') || 'Ninguno'],
          ['Reaccionaron a Historias', reportData.storyReactionUsers.length.toString(), reportData.storyReactionUsers.map(u => `@${u}`).join(', ') || 'Ninguno'],
          ['Comentaron Posteos', reportData.commentUsers.length.toString(), reportData.commentUsers.map(u => `@${u}`).join(', ') || 'Ninguno'],
          ['Encuestas y Stickers', reportData.engagementUsers.length.toString(), reportData.engagementUsers.map(u => `@${u}`).join(', ') || 'Ninguno'],
        ],
        theme: 'striped',
        headStyles: { fillColor: [79, 70, 229] },
        columnStyles: { 2: { cellWidth: 100 } }
      });

      currentY = (doc as any).lastAutoTable.finalY + 12;

      if (currentY > 220) {
        doc.addPage();
        currentY = 20;
      }

      // 4. Personas Destacadas con Múltiples Acciones
      doc.setFontSize(13);
      doc.text("4. USUARIOS DESTACADOS (MÁS DE UNA ACCIÓN)", 20, currentY);

      autoTable(doc, {
        startY: currentY + 5,
        head: [['Usuario', 'Acciones / Etapas Realizadas', 'Score']],
        body: reportData.multiActionUsers.map(item => [
          `@${item.username}`,
          item.actions.join(', '),
          `${item.score} pts`
        ]),
        theme: 'grid',
        headStyles: { fillColor: [16, 185, 129] }
      });

      currentY = (doc as any).lastAutoTable.finalY + 12;

      if (currentY > 220) {
        doc.addPage();
        currentY = 20;
      }

      // 5. Top 10 Interacciones con Historial
      doc.setFontSize(13);
      doc.text("5. TOP 10 INTERACCIONES DEL MES E HISTORIAL PREVIO", 20, currentY);

      autoTable(doc, {
        startY: currentY + 5,
        head: [['Ranking', 'Usuario', 'Score', 'Historial Top 10 Previo']],
        body: reportData.top10.map(item => [
          `#${item.rank}`,
          `@${item.username}`,
          `${item.score} pts`,
          item.wasInTop10 ? `Sí (Puesto #${item.lastRank} en ${item.lastMonth})` : 'Primera vez en Top 10'
        ]),
        theme: 'grid',
        headStyles: { fillColor: [14, 165, 233] }
      });

      currentY = (doc as any).lastAutoTable.finalY + 12;

      if (currentY > 220) {
        doc.addPage();
        currentY = 20;
      }

      // 6. Devoluciones de Follow (Seguidores Mutuos)
      doc.setFontSize(13);
      doc.text("6. DEVOLUCIONES DE FOLLOW (SEGUIDORES MUTUOS)", 20, currentY);

      autoTable(doc, {
        startY: currentY + 5,
        head: [['Nº', 'Usuario de Instagram']],
        body: reportData.devueltosFollowList.map((username, idx) => [
          (idx + 1).toString(),
          `@${username}`
        ]),
        theme: 'striped',
        headStyles: { fillColor: [245, 158, 11] }
      });

      currentY = (doc as any).lastAutoTable.finalY + 12;

      if (currentY > 220) {
        doc.addPage();
        currentY = 20;
      }

      // 7. Demografía y Total
      doc.setFontSize(13);
      doc.text("7. SEGMENTACIÓN DEMOGRÁFICA (TOTAL AUDIENCIA ANALIZADA)", 20, currentY);

      autoTable(doc, {
        startY: currentY + 5,
        head: [['Segmento', 'Cantidad', 'Porcentaje']],
        body: [
          ['Empresas (B2B)', reportData.demography.b2b.count.toString(), `${reportData.demography.b2b.percent}%`],
          ['Mujeres', reportData.demography.mujer.count.toString(), `${reportData.demography.mujer.percent}%`],
          ['Hombres', reportData.demography.hombre.count.toString(), `${reportData.demography.hombre.percent}%`],
          ['No Identificados (Ambiguos)', reportData.demography.ambiguo.count.toString(), `${reportData.demography.ambiguo.percent}%`],
          ['TOTAL ANALIZADO', reportData.demography.total.toString(), '100.0%'],
        ],
        theme: 'striped',
        headStyles: { fillColor: [79, 70, 229] }
      });

      doc.save(`Reporte_Organico_${clientName.replace(/\s+/g, '_')}_${selectedMonth}.pdf`);
    } catch (error) {
      console.error('Error generating Organic PDF report:', error);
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
        {/* Modal Header */}
        <div className="p-4 sm:p-6 md:p-8 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/50 shrink-0">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="w-11 h-11 sm:w-14 sm:h-14 bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-200 shrink-0">
              <FileText size={22} className="sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase text-indigo-600 tracking-wider">Reporte Detallado</span>
              <h2 className="text-lg sm:text-2xl font-black text-slate-900 uppercase italic tracking-tight">Estadísticas Orgánicas y Audiencia</h2>
            </div>
          </div>
          <button onClick={onClose} className="p-2.5 sm:p-3 bg-white hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-2xl transition-colors border border-slate-200 cursor-pointer shrink-0">
            <X size={20} />
          </button>
        </div>

        {/* Modal Content Scrollable */}
        <div className="p-4 sm:p-6 md:p-8 overflow-y-auto space-y-6 sm:space-y-8 flex-1">
          
          {/* Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-[#F8FAFC] border border-slate-200/60 p-4 sm:p-5 rounded-3xl">
              <span className="block text-[9px] font-black uppercase text-slate-400 tracking-widest mb-1">Seguidos en el Mes</span>
              <span className="text-xl sm:text-2xl font-black text-slate-900 italic">{reportData.personasSeguidas}</span>
            </div>
            <div className="bg-[#F8FAFC] border border-slate-200/60 p-4 sm:p-5 rounded-3xl">
              <span className="block text-[9px] font-black uppercase text-slate-400 tracking-widest mb-1">Interactuaron</span>
              <span className="text-xl sm:text-2xl font-black text-indigo-600 italic">{reportData.personasInteractuaron}</span>
            </div>
            <div className="bg-[#F8FAFC] border border-slate-200/60 p-4 sm:p-5 rounded-3xl">
              <span className="block text-[9px] font-black uppercase text-slate-400 tracking-widest mb-1">Engagement Rate</span>
              <span className="text-xl sm:text-2xl font-black text-emerald-600 italic">{reportData.engagementRate}%</span>
            </div>
            <div className="bg-[#F8FAFC] border border-slate-200/60 p-4 sm:p-5 rounded-3xl">
              <span className="block text-[9px] font-black uppercase text-slate-400 tracking-widest mb-1">Devolución Follow</span>
              <span className="text-xl sm:text-2xl font-black text-amber-600 italic">{reportData.devueltosFollow}</span>
            </div>
          </div>

          {/* Funnel Metrics Section */}
          <div className="bg-white border border-slate-100 p-4 sm:p-6 rounded-3xl shadow-sm space-y-4">
            <h3 className="text-sm font-black text-slate-900 uppercase italic flex items-center gap-2">
              <BarChart2 size={18} className="text-indigo-600 shrink-0" />
              Métricas del Funnel de Conversión (Embudo)
            </h3>
            <div className="space-y-3">
              {reportData.funnelMetrics.map((item, index) => (
                <div key={item.stage} className="p-4 bg-[#F8FAFC] border border-slate-100 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 sm:pr-4 min-w-0">
                    <span className="text-xs font-black text-slate-900 uppercase italic tracking-tight">{item.stage}</span>
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wide">{item.desc}</p>
                  </div>
                  <div className="flex items-center gap-6 text-left sm:text-right flex-shrink-0">
                    <div>
                      <span className="block text-[7px] font-black text-slate-400 uppercase tracking-widest">Volumen</span>
                      <span className="text-xs font-black text-slate-900 italic">{item.volume}</span>
                    </div>
                    <div className="w-14">
                      <span className="block text-[7px] font-black text-slate-400 uppercase tracking-widest">Conv.</span>
                      <span className="text-xs font-black text-indigo-600 italic">{item.percentage}%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Detailed Lists with ALL individual names */}
          <div className="space-y-4">
            <h3 className="text-base font-black text-slate-900 uppercase italic flex items-center gap-2">
              <Users size={18} className="text-indigo-600" />
              Detalle Individual de Acciones e Interacciones (Nombres Completos)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* DMs */}
              <div className="bg-white border border-slate-100 p-6 rounded-3xl shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 uppercase italic flex items-center gap-2">
                    <MessageSquare size={16} className="text-indigo-600" />
                    Mensajes Directos (DM)
                  </span>
                  <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 rounded-full text-[10px] font-black">{reportData.dmUsers.length}</span>
                </div>
                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  {reportData.dmUsers.length === 0 ? (
                    <p className="text-[10px] text-slate-400 italic">No hay registros</p>
                  ) : (
                    reportData.dmUsers.map((u, i) => (
                      <div key={i} className="text-xs font-bold text-slate-700 bg-slate-50 px-3 py-1.5 rounded-xl italic">
                        @{u}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Service inquiries */}
              <div className="bg-white border border-slate-100 p-6 rounded-3xl shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 uppercase italic flex items-center gap-2">
                    <Star size={16} className="text-amber-600" />
                    Consultaron Servicio
                  </span>
                  <span className="px-2.5 py-0.5 bg-amber-50 text-amber-700 rounded-full text-[10px] font-black">{reportData.serviceUsers.length}</span>
                </div>
                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  {reportData.serviceUsers.length === 0 ? (
                    <p className="text-[10px] text-slate-400 italic">No hay registros</p>
                  ) : (
                    reportData.serviceUsers.map((u, i) => (
                      <div key={i} className="text-xs font-bold text-slate-700 bg-amber-50/50 px-3 py-1.5 rounded-xl italic">
                        @{u}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Phone numbers left */}
              <div className="bg-white border border-slate-100 p-6 rounded-3xl shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 uppercase italic flex items-center gap-2">
                    <Phone size={16} className="text-emerald-600" />
                    Dejaron Celular / WhatsApp
                  </span>
                  <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 rounded-full text-[10px] font-black">{reportData.phoneUsers.length}</span>
                </div>
                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  {reportData.phoneUsers.length === 0 ? (
                    <p className="text-[10px] text-slate-400 italic">No hay registros</p>
                  ) : (
                    reportData.phoneUsers.map((u, i) => (
                      <div key={i} className="text-xs font-bold text-slate-700 bg-emerald-50/50 px-3 py-1.5 rounded-xl italic">
                        @{u}
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>

            {/* Other actions list */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 pt-2">
              <div className="bg-white border border-slate-100 p-5 rounded-3xl shadow-sm space-y-2">
                <span className="text-[11px] font-black text-slate-900 uppercase italic">Resp. Bienvenida ({reportData.welcomeUsers.length})</span>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {reportData.welcomeUsers.map((u, i) => <div key={i} className="text-[10px] font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-lg">@{u}</div>)}
                </div>
              </div>
              <div className="bg-white border border-slate-100 p-5 rounded-3xl shadow-sm space-y-2">
                <span className="text-[11px] font-black text-slate-900 uppercase italic">Reacción Hist. ({reportData.storyReactionUsers.length})</span>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {reportData.storyReactionUsers.map((u, i) => <div key={i} className="text-[10px] font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-lg">@{u}</div>)}
                </div>
              </div>
              <div className="bg-white border border-slate-100 p-5 rounded-3xl shadow-sm space-y-2">
                <span className="text-[11px] font-black text-slate-900 uppercase italic">Comentaron Posts ({reportData.commentUsers.length})</span>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {reportData.commentUsers.map((u, i) => <div key={i} className="text-[10px] font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-lg">@{u}</div>)}
                </div>
              </div>
              <div className="bg-white border border-slate-100 p-5 rounded-3xl shadow-sm space-y-2">
                <span className="text-[11px] font-black text-slate-900 uppercase italic">Encuestas/Stickers ({reportData.engagementUsers.length})</span>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {reportData.engagementUsers.map((u, i) => <div key={i} className="text-[10px] font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-lg">@{u}</div>)}
                </div>
              </div>
            </div>

          </div>

          {/* Outstanding Multi-Action Users Box */}
          <div className="bg-emerald-50/60 border border-emerald-200/80 p-6 rounded-3xl space-y-4">
            <h3 className="text-sm font-black text-emerald-900 uppercase italic flex items-center gap-2">
              <Sparkles size={18} className="text-emerald-600" />
              Personas Destacadas con Múltiples Acciones (Participaron en más de 1 etapa)
            </h3>
            {reportData.multiActionUsers.length === 0 ? (
              <p className="text-xs text-emerald-700/80 italic font-medium">No hay usuarios con múltiples acciones registradas en este período.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {reportData.multiActionUsers.map((u, i) => (
                  <div key={i} className="bg-white p-3.5 rounded-2xl border border-emerald-100 shadow-sm flex items-center justify-between">
                    <div>
                      <span className="font-black text-slate-900 text-xs italic block">@{u.username}</span>
                      <span className="text-[9px] font-bold text-emerald-700 uppercase">{u.actions.join(' • ')}</span>
                    </div>
                    <span className="text-xs font-black text-indigo-600">{u.score} pts</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top 10 & Devoluciones de Follow (Seguidores Mutuos) List */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Top 10 with historical check */}
            <div className="bg-white border border-slate-100 p-6 rounded-3xl shadow-sm space-y-4">
              <h3 className="text-sm font-black text-slate-900 uppercase italic flex items-center gap-2">
                <Award size={18} className="text-indigo-600" />
                Top 10 Interacciones del Mes e Historial Previo
              </h3>
              <div className="space-y-2.5">
                {reportData.top10.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No hay suficientes interacciones registradas.</p>
                ) : (
                  reportData.top10.map(item => (
                    <div key={item.rank} className="p-3.5 bg-slate-50 rounded-2xl space-y-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black text-white ${item.rank <= 3 ? 'bg-amber-500' : 'bg-slate-700'}`}>
                            {item.rank}
                          </span>
                          <span className="font-black text-slate-900 text-xs italic">@{item.username}</span>
                        </div>
                        <span className="text-xs font-black text-indigo-600">{item.score} pts</span>
                      </div>
                      <div className="pl-9">
                        {item.wasInTop10 ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md uppercase">
                            ✨ Top 10 previo: Puesto #{item.lastRank} ({item.lastMonth})
                          </span>
                        ) : (
                          <span className="text-[9px] font-medium text-slate-400 uppercase">
                            Primera vez en el Top 10
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Devoluciones de Follow (Seguidores Mutuos) List Box */}
            <div className="bg-amber-50/60 border border-amber-200/80 p-6 rounded-3xl space-y-4">
              <h3 className="text-sm font-black text-amber-900 uppercase italic flex items-center gap-2">
                <UserCheck size={18} className="text-amber-600" />
                Devoluciones de Follow / Seguidores Mutuos ({reportData.devueltosFollowList.length})
              </h3>
              {reportData.devueltosFollowList.length === 0 ? (
                <p className="text-xs text-amber-700/80 italic font-medium">No hay devoluciones de follow registradas en este período.</p>
              ) : (
                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {reportData.devueltosFollowList.map((username, i) => (
                    <div key={i} className="bg-white p-3 rounded-2xl border border-amber-100 shadow-sm flex items-center justify-between">
                      <span className="font-black text-slate-900 text-xs italic">@{username}</span>
                      <span className="text-[9px] font-bold text-amber-700 uppercase bg-amber-50 px-2 py-0.5 rounded-md">Mutuo / Convertido</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* Demography breakdown with total */}
          <div className="bg-white border border-slate-100 p-6 rounded-3xl shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 uppercase italic flex items-center gap-2">
                <Users size={18} className="text-emerald-600" />
                Cálculo Demográfico
              </h3>
              <span className="px-3 py-1 bg-slate-950 text-white rounded-xl text-[10px] font-black italic">
                Total: {reportData.demography.total} perfiles
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 bg-indigo-50/60 rounded-2xl flex items-center justify-between">
                <span className="text-xs font-black text-indigo-900 uppercase italic">Empresas (B2B)</span>
                <span className="text-xs font-black text-indigo-700">{reportData.demography.b2b.count} ({reportData.demography.b2b.percent}%)</span>
              </div>
              <div className="p-4 bg-pink-50/60 rounded-2xl flex items-center justify-between">
                <span className="text-xs font-black text-pink-900 uppercase italic">Mujeres</span>
                <span className="text-xs font-black text-pink-700">{reportData.demography.mujer.count} ({reportData.demography.mujer.percent}%)</span>
              </div>
              <div className="p-4 bg-blue-50/60 rounded-2xl flex items-center justify-between">
                <span className="text-xs font-black text-blue-900 uppercase italic">Hombres</span>
                <span className="text-xs font-black text-blue-700">{reportData.demography.hombre.count} ({reportData.demography.hombre.percent}%)</span>
              </div>
              <div className="p-4 bg-slate-100 rounded-2xl flex items-center justify-between">
                <span className="text-xs font-black text-slate-700 uppercase italic">No Identificados</span>
                <span className="text-xs font-black text-slate-600">{reportData.demography.ambiguo.count} ({reportData.demography.ambiguo.percent}%)</span>
              </div>
            </div>
          </div>

        </div>

        {/* Modal Footer with PDF Download */}
        <div className="p-4 sm:p-6 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider">
            Reporte listo para exportar a PDF profesional
          </span>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
            <button 
              onClick={onClose}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl text-xs font-black uppercase text-slate-600 hover:bg-slate-200/50 transition-colors cursor-pointer text-center"
            >
              Cerrar
            </button>
            <button
              onClick={handleExportPDF}
              className="w-full sm:w-auto px-6 sm:px-8 py-3.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded-2xl text-xs font-black uppercase tracking-widest italic flex items-center justify-center gap-2 shadow-xl shadow-slate-900/10 cursor-pointer transition-transform active:scale-95"
            >
              <Download size={16} />
              Descargar Reporte PDF
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
