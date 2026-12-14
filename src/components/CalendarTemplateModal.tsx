import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Table2, Download } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function CalendarTemplateModal({ isOpen, onClose }: Props) {
  if (!isOpen) return null;

  const columns = [
    "Semana (1, 2, 3...)",
    "Formato (Reel, Carrusel, Foto)",
    "Título del Contenido",
    "Rubro / Categoría",
    "Copy Portada (Reel/Diseño)",
    "Guion (Script para Reels)",
    "Cuerpo del Diseño (Textos Internos)",
    "Copy Descripción (Caption Social Media)",
    "Fecha de Entrega (YYYY-MM-DD)",
    "Fecha Publicación (YYYY-MM-DD)",
    "Link Drive (Final Video/Diseño)",
    "Link Drive (Portada/Cover)",
    "Link Drive (Recursos/RAW)"
  ];

  const examples = [
    {
      semana: 1,
      formato: "Reel",
      titulo: "Tour Mansión en San Isidro",
      rubro: "Real Estate",
      cover: "Venta: Mansión de Lujo 1000m2",
      script: "[Gancho]: ¿Buscas lujo en el corazón de San Isidro? Descubre esta mansión... [Cuerpo]: 5 cuartos, piscina temperada... [CTA]: Link en bio para agendar.",
      design: "N/A",
      caption: "Conoce esta espectacular propiedad exclusiva en la mejor zona de San Isidro. Contáctanos por DM 📩",
      entrega: "2026-05-15",
      publ: "2026-05-20",
      driveFinal: "https://drive.google.com/file/d/1",
      driveCover: "https://drive.google.com/file/d/2",
      driveRaw: "https://drive.google.com/drive/folders/3"
    },
    {
      semana: 1,
      formato: "Carrusel",
      titulo: "3 Errores al Invertir",
      rubro: "Real Estate / Contable",
      cover: "N/A",
      script: "N/A",
      design: "Pág 1: 3 Errores al invertir en bienes raíces. Pág 2: Error 1: No investigar la zona. Pág 3: Error 2: Ignorar la plusvalía.",
      caption: "No cometas estos errores comunes cuando compras tu primer departamento. 🏗️",
      entrega: "2026-05-18",
      publ: "2026-05-22",
      driveFinal: "https://drive.google.com/file/d/4",
      driveCover: "N/A",
      driveRaw: "https://drive.google.com/drive/folders/5"
    },
    {
      semana: 2,
      formato: "Reel",
      titulo: "Rutina Quema Grasa",
      rubro: "Bienestar / Gimnasio",
      cover: "Quema Grasa en 15 Minutos",
      script: "[Gancho]: ¡Solo 15 minutos para sudar al máximo! [Cuerpo]: 3 rondas: 40s salto de cuerda, 20s burpees... [CTA]: Guarda este reel.",
      design: "N/A",
      caption: "Rutina HIIT rápida para cuando no tienes tiempo. Recuerda hidratarte 💦",
      entrega: "2026-05-20",
      publ: "2026-05-25"
    },
    {
      semana: 2,
      formato: "Foto",
      titulo: "Promoción Consulta Dermatológica",
      rubro: "Médicos / Salud",
      cover: "N/A",
      script: "N/A",
      design: "Texto Imagen: 50% DCTO en tu primera consulta dermatológica este mes de mayo.",
      caption: "Cuida tu piel con los mejores expertos. Etiqueta a un amigo que necesite este descuento ✨",
      entrega: "2026-05-22",
      publ: "2026-05-28"
    },
    {
      semana: 3,
      formato: "Reel",
      titulo: "Presentación Curso Python",
      rubro: "Educación / Cursos",
      cover: "Aprende Python en 30 Días",
      script: "[Gancho]: El lenguaje más demandado del año. [Cuerpo]: Aprende desarrollo web, IA y análisis de datos en nuestro nuevo bootcamp. Inicia desde cero. [CTA]: Comenta 'CURSO'",
      design: "N/A",
      caption: "Nuevas vacantes para el Bootcamp de Python 2026. ¡No te quedes sin aprender a programar! 💻",
      entrega: "2026-05-25",
      publ: "2026-06-01"
    }
  ];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[130] flex items-center justify-center p-2.5 sm:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={onClose}>
        <motion.div 
          initial={{ y: "100%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "100%", opacity: 0 }}
          transition={{ type: "spring", damping: 25, stiffness: 200 }}
          className="bg-white rounded-3xl md:rounded-[40px] shadow-2xl w-full max-h-[92dvh] md:max-w-7xl md:max-h-[92vh] flex flex-col overflow-hidden border border-[#E2E8F0]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-4 sm:p-6 md:p-10 flex flex-col md:flex-row md:items-center justify-between border-b border-[#F1F5F9] shrink-0 gap-4 sm:gap-6">
            <div className="flex items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 sm:gap-6 min-w-0">
                <div className="w-12 h-12 sm:w-16 sm:h-16 bg-purple-600 rounded-2xl sm:rounded-[24px] flex items-center justify-center text-white shadow-xl shadow-purple-200 shrink-0">
                  <Table2 className="w-6 h-6 sm:w-8 sm:h-8" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-2xl md:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-tight">Matriz Modelo de Calendario</h3>
                  <p className="text-[11px] sm:text-xs font-bold text-[#64748B] uppercase tracking-wider sm:tracking-widest mt-1">Estructura para Importación Masiva e IA</p>
                </div>
              </div>
              <button onClick={onClose} className="md:hidden p-2.5 bg-slate-100 text-[#0F172A] hover:bg-slate-200 rounded-full transition-all shrink-0">
                <X size={20} />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button 
                onClick={() => {
                  const csvRows = [];
                  csvRows.push(columns.join(','));
                  examples.forEach(ex => {
                    const row = [
                      ex.semana, ex.formato, `"${ex.titulo}"`, `"${ex.rubro}"`, `"${ex.cover}"`, 
                      `"${ex.script}"`, `"${ex.design}"`, `"${ex.caption}"`, ex.entrega, ex.publ,
                      `"${(ex as any).driveFinal || 'N/A'}"`, `"${(ex as any).driveCover || 'N/A'}"`, `"${(ex as any).driveRaw || 'N/A'}"`
                    ];
                    csvRows.push(row.join(','));
                  });
                  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
                  const url = window.URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'plantilla_calendario_inmobiliario.csv';
                  a.click();
                }}
                className="w-full sm:w-auto flex-1 md:flex-none flex items-center justify-center gap-3 px-6 sm:px-8 py-3.5 sm:py-4 bg-[#0F172A] text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-purple-600 transition-all shadow-xl shadow-slate-200"
              >
                <Download size={18} /> Descargar CSV
              </button>
              <button onClick={onClose} className="hidden md:flex p-4 bg-slate-100 text-[#0F172A] hover:bg-slate-200 rounded-full transition-all shrink-0">
                <X size={24} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 md:p-10 bg-[#F8FAFC] space-y-6 sm:space-y-10 custom-scrollbar">
            <div className="bg-blue-50 p-4 sm:p-6 md:p-10 rounded-3xl sm:rounded-[32px] border-2 border-blue-100 relative overflow-hidden">
              <div className="relative z-10">
                <h4 className="text-sm font-black text-blue-900 uppercase italic tracking-widest mb-4 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                  Protocolo de Llenado Inmobiliario
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-blue-800 font-bold leading-relaxed uppercase tracking-widest opacity-80">
                  <div className="flex gap-4">
                    <span className="text-2xl opacity-30 italic font-black">01</span>
                    <p>Agrupa tus contenidos por Semana para sincronizar con los Sprints del Dashboard.</p>
                  </div>
                  <div className="flex gap-4">
                    <span className="text-2xl opacity-30 italic font-black">02</span>
                    <p>Utiliza formatos (Reel, Carrusel, Foto) para que la IA asigne automáticamente el flujo de trabajo.</p>
                  </div>
                  <div className="flex gap-4">
                    <span className="text-2xl opacity-30 italic font-black">03</span>
                    <p>Los links de Drive deben ser compartidos con permisos para que el equipo creativo acceda.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-[4px] border-white rounded-[40px] overflow-hidden shadow-2xl shadow-slate-200">
              <div className="overflow-x-auto no-scrollbar">
                <table className="w-full text-left bg-white">
                  <thead className="bg-[#0F172A] text-white">
                    <tr>
                      {columns.map((col, idx) => (
                        <th key={idx} className="px-6 py-5 text-[10px] font-black uppercase tracking-widest whitespace-nowrap min-w-[200px] border-r border-white/5">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {examples.map((ex, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-5 text-sm font-black text-slate-800 text-center italic">{ex.semana}</td>
                        <td className="px-6 py-5">
                          <span className="bg-slate-100 text-[#0F172A] text-[9px] font-black px-3 py-1 rounded-full uppercase tracking-widest border border-slate-200">{ex.formato}</span>
                        </td>
                        <td className="px-6 py-5 text-sm font-bold text-[#0F172A] tracking-tight">{ex.titulo}</td>
                        <td className="px-6 py-5">
                          <span className="text-[10px] font-black text-blue-600 uppercase italic tracking-tighter">{ex.rubro}</span>
                        </td>
                        <td className="px-6 py-5 text-xs text-slate-500 font-medium max-w-[250px] truncate">{ex.cover}</td>
                        <td className="px-6 py-5 text-xs text-slate-500 font-medium max-w-[350px] truncate">{ex.script}</td>
                        <td className="px-6 py-5 text-xs text-slate-500 font-medium max-w-[350px] truncate">{ex.design}</td>
                        <td className="px-6 py-5 text-xs text-slate-500 font-medium max-w-[350px] truncate">{ex.caption}</td>
                        <td className="px-6 py-5 text-xs font-black text-[#0F172A] italic">{ex.entrega}</td>
                        <td className="px-6 py-5 text-xs font-black text-[#0F172A] italic">{ex.publ}</td>
                        <td className="px-6 py-5 text-xs font-bold text-blue-600 underline truncate max-w-[150px]">{(ex as any).driveFinal}</td>
                        <td className="px-6 py-5 text-xs font-bold text-blue-600 underline truncate max-w-[150px]">{(ex as any).driveCover}</td>
                        <td className="px-6 py-5 text-xs font-bold text-blue-600 underline truncate max-w-[150px]">{(ex as any).driveRaw}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
