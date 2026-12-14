import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Upload, Check, AlertCircle } from 'lucide-react';
import { StoryItem, CalendarSprint, Quarter } from '../types';
import { standardizeDate } from '../lib/dateUtils';

interface ImportedStoryMetric {
  views: number;
  reach: number;
  likes: number;
  shares: number;
  profileVisits: number;
  replies: number;
  navigation: number;
  linkClicks: number;
  stickerTaps: number;
  follows: number;
  saves: number;
  time: string;
  date: string;
  description: string;
}

interface StoriesImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  sprints: CalendarSprint[];
  onImport: (data: { metrics: ImportedStoryMetric, weekId: string, sprintId: string, publishDate: string }[], dailyMetrics: Record<string, ImportedStoryMetric>) => void;
  activeQuarter?: Quarter;
}

export const StoriesImportModal: React.FC<StoriesImportModalProps> = ({ isOpen, onClose, sprints, onImport, activeQuarter = 'Q2' }) => {
  const [csvData, setCsvData] = useState<string>('');
  const [parsedMetrics, setParsedMetrics] = useState<ImportedStoryMetric[]>([]);
  const [rawAggregates, setRawAggregates] = useState<Record<string, ImportedStoryMetric>>({});
  const [error, setError] = useState<string | null>(null);
  const [userAssignments, setUserAssignments] = useState<Record<number, string>>({}); // metric index -> weekId (sprintId-weekNum)

  const getWeekForDate = (dateStr: string) => {
    const standardized = standardizeDate(dateStr, activeQuarter as Quarter);
    if (!standardized) return '';
    
    // standardized is YYYY-MM-DD
    const [y, m, d] = standardized.split('-').map(Number);
    
    // Validate quarter
    const qMonths: Record<Quarter, number[]> = {
      'Q1': [1, 2, 3],
      'Q2': [4, 5, 6],
      'Q3': [7, 8, 9],
      'Q4': [10, 11, 12]
    };

    if (!qMonths[activeQuarter as Quarter].includes(m)) return '';

    // Relative month in quarter (0, 1, or 2)
    const startMonth = qMonths[activeQuarter as Quarter][0];
    const targetMonthIdx = m - startMonth;
    
    // Map date to week 1 or 2
    const targetWeekNum = d <= 15 ? 1 : 2;

    if (targetMonthIdx >= 0 && targetMonthIdx < sprints.length) {
      const s = sprints[targetMonthIdx];
      return `${s.id}-${targetWeekNum}`;
    }

    return '';
  };

  const parseCsv = (data: string) => {
    const parseCSVRows = (text: string) => {
      const rows: string[][] = [];
      let currentRow: string[] = [];
      let currentField = '';
      let inQuotes = false;

      for (let i = 0; i < text.length; i++) {
        const char = text[i];
        const nextChar = text[i + 1];

        if (char === '"') {
          if (inQuotes && nextChar === '"') {
            currentField += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (char === ',' && !inQuotes) {
          currentRow.push(currentField.trim());
          currentField = '';
        } else if ((char === '\r' || char === '\n') && !inQuotes) {
          if (char === '\r' && nextChar === '\n') i++;
          if (currentRow.length > 0 || currentField !== '') {
            currentRow.push(currentField.trim());
            rows.push(currentRow);
            currentRow = [];
            currentField = '';
          }
        } else {
          currentField += char;
        }
      }
      if (currentRow.length > 0 || currentField !== '') {
        currentRow.push(currentField.trim());
        rows.push(currentRow);
      }
      return rows;
    };

    const rows = parseCSVRows(data);
    if (rows.length < 2) {
      setError('El archivo parece estar vacío o mal formado.');
      return;
    }

    const dailyAggregates: Record<string, ImportedStoryMetric> = {};
    
    for (let i = 1; i < rows.length; i++) {
      const parts = rows[i];
      if (parts.length < 18) continue;

      try {
        const parseNum = (s: string) => {
          if (!s) return 0;
          // Robust parsing: remove all non-numeric characters (except maybe dots/commas)
          // For raw metrics in Meta, they are always integers. 
          // We remove everything that isn't a digit to be safe against separators.
          return parseInt(s.toString().replace(/[^0-9]/g, ''), 10) || 0;
        };
        
        const dateStr = parts[6];
        if (!dateStr) continue;

        // Meta Story Exports sometimes include multiple rows for the same story (e.g., daily breakdown).
        // We only want the "Total" row to avoid double/triple counting.
        // Index 10 is "Fecha" column which usually says "Total" for the aggregate row.
        if (parts[10] && parts[10] !== 'Total' && parts[10] !== 'Fecha') continue;

        const standardized = standardizeDate(dateStr, activeQuarter as Quarter, true);
        if (!standardized) continue;

        if (!dailyAggregates[standardized]) {
          dailyAggregates[standardized] = {
            date: dateStr,
            time: 'Acumulado Diario',
            views: 0,
            reach: 0,
            likes: 0,
            shares: 0,
            profileVisits: 0,
            replies: 0,
            navigation: 0,
            linkClicks: 0,
            stickerTaps: 0,
            follows: 0,
            saves: 0,
            description: `Historias vinculadas del ${dateStr.split(' ')[0]}`
          };
        }

        const agg = dailyAggregates[standardized];
        // Correct Mapping based on Meta Business Suite Export (21 columns):
        // 11: Visualizaciones
        // 12: Alcance
        // 13: Me gusta
        // 14: Veces que se compartió
        // 15: Respuestas
        // 16: Navegación
        // 17: Visitas al perfil
        // 18: Seguimientos
        // 19: Clics en el enlace
        // 20: Toques en stickers
        
        agg.views += parseNum(parts[11]);
        agg.reach += parseNum(parts[12]);
        agg.likes += parseNum(parts[13]);
        agg.shares += parseNum(parts[14]);
        agg.replies += parseNum(parts[15]);
        agg.navigation += parseNum(parts[16]);
        agg.profileVisits += parseNum(parts[17]);
        agg.follows += parseNum(parts[18]);
        agg.linkClicks += parseNum(parts[19]);
        agg.stickerTaps += parseNum(parts[20]);
      } catch (e) {
        console.error('Failed to parse line:', parts);
      }
    }

    const newMetrics = Object.values(dailyAggregates).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const initialAssignments: Record<number, string> = {};
    
    newMetrics.forEach((m, idx) => {
      initialAssignments[idx] = getWeekForDate(m.date);
    });

    setParsedMetrics(newMetrics);
    setRawAggregates(dailyAggregates);
    setUserAssignments(initialAssignments);
    setError(newMetrics.length === 0 ? 'No se pudieron procesar las métricas de historias. Verifica el formato.' : null);
  };

  const handleImport = () => {
    if (parsedMetrics.length === 0) return;
    
    const importData = parsedMetrics.map((m, i) => {
      const assignedWeekId = userAssignments[i];
      if (!assignedWeekId) return null;

      const [sprintId] = assignedWeekId.split('-');
      return {
        metrics: m,
        weekId: assignedWeekId,
        sprintId: sprintId,
        publishDate: m.date
      };
    }).filter(item => item !== null);

    if (importData.length === 0) {
      setError('Debes asignar al menos una historia a una semana del calendario.');
      return;
    }

    onImport(importData as any, rawAggregates);
    onClose();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        setCsvData(text);
        parseCsv(text);
      };
      reader.readAsText(file);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-2.5 sm:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={onClose}>
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white rounded-3xl sm:rounded-[40px] p-4 sm:p-8 md:p-10 w-full max-w-4xl max-h-[92dvh] overflow-y-auto custom-scrollbar shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start sm:items-center gap-3 mb-6 sm:mb-8">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-black italic uppercase tracking-tighter">Importar Métricas Historias</h2>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Sincroniza el rendimiento de tus stories</p>
          </div>
          <button onClick={onClose} className="p-2.5 sm:p-3 bg-slate-100 rounded-full hover:bg-red-50 hover:text-red-500 transition-all shrink-0"><X size={20} /></button>
        </div>
        
        <div className="grid gap-6">
          <label className="border-4 border-dashed border-slate-200 rounded-3xl sm:rounded-[32px] p-6 sm:p-12 flex flex-col items-center justify-center text-center cursor-pointer hover:border-sky-400 hover:bg-sky-50/10 transition-all group">
            <Upload size={40} className="text-slate-400 mb-3 sm:mb-4 group-hover:scale-110 transition-all" />
            <p className="text-base sm:text-lg font-bold text-slate-600">Subir Export de Historias (CSV)</p>
            <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
          </label>
            
          {error && <div className="p-4 bg-red-50 text-red-600 rounded-2xl flex items-center gap-2 font-bold text-xs uppercase italic tracking-widest"><AlertCircle size={16} /> {error}</div>}
          
          {parsedMetrics.length > 0 && (
            <div className="mt-4 sm:mt-6 space-y-6 sm:space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-black italic uppercase tracking-tighter text-slate-900 border-b-2 border-sky-500 pb-2">Asignación de Historias ({activeQuarter})</h3>
                <span className="text-[10px] font-black py-1 px-3 bg-sky-100 text-sky-600 rounded-full uppercase tracking-widest">{parsedMetrics.length} Días Detectados</span>
              </div>
              
              <div className="space-y-4 sm:space-y-6 max-h-[500px] overflow-y-auto px-1 sm:px-2 custom-scrollbar">
                {parsedMetrics.map((m, i) => (
                  <div key={i} className="bg-slate-50 rounded-[24px] p-4 sm:p-6 border border-slate-100 group hover:shadow-xl hover:bg-white transition-all">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="flex gap-4 items-center">
                        <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-white flex items-center justify-center text-[10px] font-black italic">
                          {m.date.split('/')[1]}
                        </div>
                        <div>
                          <p className="text-[10px] font-black text-slate-900">{m.date} - {m.time}</p>
                          <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest max-w-[200px] truncate">{m.description || 'Sin descripción'}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 flex-1">
                        <div className="text-right hidden lg:block mr-4">
                           <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Métricas</p>
                           <p className="text-[10px] font-black text-slate-900 italic">{m.views.toLocaleString()} V | {m.likes} L</p>
                        </div>
                        <div className="flex-1">
                          <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest mb-1 ml-1 italic">Asignar a Calendario:</p>
                          <select 
                            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-[10px] font-black uppercase focus:ring-2 focus:ring-sky-500 outline-none"
                            value={userAssignments[i] || ''}
                            onChange={(e) => setUserAssignments({...userAssignments, [i]: e.target.value})}
                          >
                            <option value="">No Vincular</option>
                            {sprints.map((s, sIdx) => (
                              <React.Fragment key={s.id}>
                                <option value={`${s.id}-1`}>{s.name || `Sprint ${s.number ?? sIdx + 1}`} - Semana 1</option>
                                <option value={`${s.id}-2`}>{s.name || `Sprint ${s.number ?? sIdx + 1}`} - Semana 2</option>
                              </React.Fragment>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              
              <div className="p-6 bg-[#0F172A]/5 rounded-[32px] border border-dashed border-slate-200">
                 <div className="flex items-center justify-between font-black text-[10px] uppercase tracking-widest italic text-slate-500">
                    <span>Historias a Vincular:</span>
                    <span className="text-sky-600">{Object.values(userAssignments).filter(v => v !== '').length} Seleccionadas</span>
                 </div>
              </div>
              
              <button 
                onClick={handleImport}
                className="w-full py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase italic tracking-widest text-xs hover:bg-emerald-600 transition-all shadow-xl shadow-slate-200"
              >
                Confirmar y Sincronizar Historias
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
