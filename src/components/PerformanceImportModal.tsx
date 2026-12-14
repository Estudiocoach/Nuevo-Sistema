import React, { useState } from 'react';
import { X, Upload, Check, AlertCircle, FileSpreadsheet, Sparkles, ExternalLink, Calendar, Eye, Activity, Heart, Share2, MessageCircle, Bookmark, UserPlus } from 'lucide-react';
import { CalendarContent, Quarter } from '../types';
import { standardizeDate } from '../lib/dateUtils';

export interface ImportedMetric {
  views: number;
  reach: number;
  likes: number;
  shares: number;
  follows: number;
  comments: number;
  saves: number;
  time: string;
  date: string; // Original date string
  standardDate: string; // YYYY-MM-DD
  description: string;
  permalink?: string;
  postType?: string;
  postId?: string;
}

interface PerformanceImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  posts: CalendarContent[];
  onImport: (data: { metrics: ImportedMetric, postId: string }[], dailyMetrics: Record<string, ImportedMetric>) => void;
  activeQuarter?: Quarter;
}

export const PerformanceImportModal: React.FC<PerformanceImportModalProps> = ({ 
  isOpen, 
  onClose, 
  posts, 
  onImport,
  activeQuarter = 'Q3'
}) => {
  const [csvData, setCsvData] = useState<string>('');
  const [parsedMetrics, setParsedMetrics] = useState<ImportedMetric[]>([]);
  const [rawAggregates, setRawAggregates] = useState<Record<string, ImportedMetric>>({});
  const [error, setError] = useState<string | null>(null);
  const [associations, setAssociations] = useState<Record<number, string>>({}); // metric index -> post ID
  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('upload');

  // Published posts or all posts for association
  const availablePosts = posts.length > 0 ? posts : [];

  const parseCsv = (data: string) => {
    // Robust CSV parser that handles newlines and commas inside quotes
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

    // Determine header mapping dynamically
    const headerRow = rows[0].map(h => h.toLowerCase().trim());
    
    const findColIndex = (candidates: string[], fallback: number): number => {
      for (const cand of candidates) {
        const idx = headerRow.findIndex(h => h.includes(cand));
        if (idx !== -1) return idx;
      }
      return fallback;
    };

    const dateColIdx = findColIndex(['hora de publicación', 'fecha de publicación', 'fecha', 'date', 'publish time'], 6);
    const descColIdx = findColIndex(['descripción', 'descripcion', 'description', 'caption', 'texto'], 4);
    const linkColIdx = findColIndex(['enlace permanente', 'enlace', 'permalink', 'url', 'link'], 7);
    const typeColIdx = findColIndex(['tipo de publicación', 'tipo', 'type', 'format'], 8);

    const viewsColIdx = findColIndex(['visualizaciones', 'reproducciones', 'views', 'impressions'], 11);
    const reachColIdx = findColIndex(['alcance', 'reach'], 12);
    const likesColIdx = findColIndex(['me gusta', 'likes', 'reactions'], 13);
    const sharesColIdx = findColIndex(['veces que se ha compartido', 'compartidos', 'shares'], 14);
    const followsColIdx = findColIndex(['seguidores', 'follows'], 15);
    const commentsColIdx = findColIndex(['comentarios', 'comments'], 16);
    const savesColIdx = findColIndex(['veces guardado', 'guardados', 'saves'], 17);

    const parseNum = (s: any) => {
      if (!s) return 0;
      return parseInt(s.toString().replace(/[^0-9]/g, ''), 10) || 0;
    };

    const extractedList: ImportedMetric[] = [];
    const dailyAggregates: Record<string, ImportedMetric> = {};

    // Process data rows
    for (let i = 1; i < rows.length; i++) {
      const parts = rows[i];
      if (parts.length < 8) continue;

      try {
        const rawDate = parts[dateColIdx] || '';
        if (!rawDate) continue;

        // Skip rows that are summary or not post-specific if tagged
        if (parts[10] && parts[10] !== 'Total' && parts[10] !== 'Fecha' && parts[10].includes('Breakdown')) continue;

        const standardized = standardizeDate(rawDate, activeQuarter as Quarter, true);
        if (!standardized) continue;

        const description = parts[descColIdx] || '';
        const permalink = parts[linkColIdx] || '';
        const postType = parts[typeColIdx] || '';

        const views = parseNum(parts[viewsColIdx]);
        const reach = parseNum(parts[reachColIdx]);
        const likes = parseNum(parts[likesColIdx]);
        const shares = parseNum(parts[sharesColIdx]);
        const follows = parseNum(parts[followsColIdx]);
        const comments = parseNum(parts[commentsColIdx]);
        const saves = parseNum(parts[savesColIdx]);

        const metricItem: ImportedMetric = {
          date: rawDate,
          standardDate: standardized,
          time: rawDate.includes(' ') ? rawDate.split(' ')[1] : '',
          views,
          reach,
          likes,
          shares,
          follows,
          comments,
          saves,
          description: description.replace(/[\r\n]+/g, ' ').slice(0, 140),
          permalink,
          postType
        };

        extractedList.push(metricItem);

        // Also build daily aggregates for global chart
        if (!dailyAggregates[standardized]) {
          dailyAggregates[standardized] = {
            date: rawDate,
            standardDate: standardized,
            time: 'Acumulado Diario',
            views: 0,
            reach: 0,
            likes: 0,
            shares: 0,
            follows: 0,
            comments: 0,
            saves: 0,
            description: `Posteos del día ${standardized}`
          };
        }

        const agg = dailyAggregates[standardized];
        agg.views += views;
        agg.reach += reach;
        agg.likes += likes;
        agg.shares += shares;
        agg.follows += follows;
        agg.comments += comments;
        agg.saves += saves;

      } catch (e) {
        console.error('Failed to parse line:', parts, e);
      }
    }

    if (extractedList.length === 0) {
      setError('No se pudieron procesar filas del archivo CSV. Revisa el formato.');
      return;
    }

    // Sort by standard date descending
    extractedList.sort((a, b) => b.standardDate.localeCompare(a.standardDate));

    setParsedMetrics(extractedList);
    setRawAggregates(dailyAggregates);

    // Smart Auto-association
    const initialAssociations: Record<number, string> = {};
    const usedPostIds = new Set<string>();

    extractedList.forEach((m, idx) => {
      // 1. Try matching by date first
      const dateMatches = availablePosts.filter(p => {
        if (!p.publishDate) return false;
        const pDate = standardizeDate(p.publishDate, activeQuarter as Quarter, false);
        return pDate === m.standardDate;
      });

      if (dateMatches.length === 1 && !usedPostIds.has(dateMatches[0].id)) {
        initialAssociations[idx] = dateMatches[0].id;
        usedPostIds.add(dateMatches[0].id);
        return;
      }

      // 2. If multiple or none by date, try description keyword matching
      let bestMatch: CalendarContent | null = null;
      let maxScore = 0;

      availablePosts.forEach(p => {
        if (usedPostIds.has(p.id)) return;
        const pText = `${p.title || ''} ${p.script || ''} ${p.notes || ''}`.toLowerCase();
        const mWords = m.description.toLowerCase().split(/\s+/).filter(w => w.length > 3);
        
        let score = 0;
        mWords.forEach(w => {
          if (pText.includes(w)) score++;
        });

        // Boost score if same date
        if (p.publishDate && standardizeDate(p.publishDate) === m.standardDate) {
          score += 5;
        }

        if (score > maxScore && score >= 2) {
          maxScore = score;
          bestMatch = p;
        }
      });

      if (bestMatch) {
        initialAssociations[idx] = (bestMatch as CalendarContent).id;
        usedPostIds.add((bestMatch as CalendarContent).id);
      } else if (dateMatches.length > 0 && !usedPostIds.has(dateMatches[0].id)) {
        initialAssociations[idx] = dateMatches[0].id;
        usedPostIds.add(dateMatches[0].id);
      }
    });

    setAssociations(initialAssociations);
    setError(null);
  };

  const handleImport = () => {
    const finalData = parsedMetrics.map((m, i) => ({
      metrics: m,
      postId: associations[i]
    })).filter(item => item.postId);

    if (finalData.length === 0) {
      setError('Debes asociar al menos una métrica a un post del sistema.');
      return;
    }

    onImport(finalData, rawAggregates);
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
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl animate-in fade-in">
      <div className="bg-white rounded-3xl sm:rounded-[36px] p-4 sm:p-6 md:p-8 w-full max-w-5xl max-h-[92dvh] overflow-y-auto custom-scrollbar shadow-2xl flex flex-col justify-between">
        
        {/* Header */}
        <div>
          <div className="flex justify-between items-start sm:items-center gap-3 mb-5 sm:mb-6 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 sm:p-3 bg-blue-50 text-blue-600 rounded-2xl shrink-0">
                <FileSpreadsheet size={22} />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl md:text-2xl font-black italic uppercase tracking-tighter text-slate-900 leading-tight">
                  Importar Métricas Meta (Feed & Reels)
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-400 font-bold uppercase tracking-wider">
                  Soporta formato americano (MM/DD/AAAA) de Meta Business Suite
                </p>
              </div>
            </div>
            <button 
              onClick={onClose}
              className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-700 transition-colors shrink-0"
            >
              <X size={20} />
            </button>
          </div>
          
          {/* Method Tabs */}
          {parsedMetrics.length === 0 && (
            <div className="mb-6 flex flex-wrap gap-2 p-1 bg-slate-100 rounded-2xl w-full sm:w-fit">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                  activeTab === 'upload' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Subir Archivo CSV
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('paste')}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                  activeTab === 'paste' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Pegar Texto CSV
              </button>
            </div>
          )}

          {/* Upload or Paste Area */}
          {parsedMetrics.length === 0 && (
            <div className="grid gap-6">
              {activeTab === 'upload' ? (
                <label className="border-3 border-dashed border-slate-200 hover:border-blue-500 bg-slate-50/50 hover:bg-blue-50/30 rounded-[28px] p-6 sm:p-10 flex flex-col items-center justify-center text-center cursor-pointer transition-all group">
                  <div className="p-4 bg-white shadow-md group-hover:scale-110 rounded-2xl text-blue-600 mb-3 transition-transform">
                    <Upload size={36} />
                  </div>
                  <p className="text-base font-black text-slate-800 mb-1">Seleccionar o arrastrar archivo CSV</p>
                  <p className="text-xs text-slate-400 font-medium">Exportado desde Meta Business Suite</p>
                  <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
                </label>
              ) : (
                <div className="space-y-3">
                  <textarea
                    rows={8}
                    placeholder="Pega aquí el contenido completo del archivo CSV exportado de Meta..."
                    value={csvData}
                    onChange={(e) => setCsvData(e.target.value)}
                    className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-mono outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => parseCsv(csvData)}
                    disabled={!csvData.trim()}
                    className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md"
                  >
                    Procesar CSV
                  </button>
                </div>
              )}
            </div>
          )}
              
          {error && (
            <div className="mt-4 p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl flex items-center gap-2 text-xs font-bold">
              <AlertCircle size={16} /> {error}
            </div>
          )}
          
          {/* Post Association List */}
          {parsedMetrics.length > 0 && (
            <div className="mt-2 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-blue-600" />
                  <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                    {parsedMetrics.length} publicaciones detectadas
                  </span>
                  <span className="text-[10px] font-black py-0.5 px-2.5 bg-emerald-100 text-emerald-700 rounded-full">
                    {Object.values(associations).filter(Boolean).length} asociadas automáticamente
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setParsedMetrics([]);
                    setCsvData('');
                    setAssociations({});
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 font-bold underline"
                >
                  Cargar otro archivo
                </button>
              </div>

              <div className="max-h-[380px] overflow-y-auto border border-slate-200 rounded-2xl divide-y divide-slate-100">
                {parsedMetrics.map((m, i) => {
                  const isAssociated = !!associations[i];
                  return (
                    <div key={i} className={`p-3.5 text-xs transition-colors flex flex-col md:flex-row items-start md:items-center justify-between gap-3 ${
                      isAssociated ? 'bg-blue-50/20' : 'bg-white'
                    }`}>
                      {/* Left: CSV Post Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded text-[10px]">
                            {m.standardDate}
                          </span>
                          {m.postType && (
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 bg-slate-100 text-slate-600 rounded">
                              {m.postType}
                            </span>
                          )}
                          {m.permalink && (
                            <a href={m.permalink} target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-blue-600">
                              <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                        <p className="text-slate-700 font-medium truncate max-w-lg" title={m.description}>
                          {m.description || 'Sin descripción'}
                        </p>
                        
                        {/* Metrics Badges */}
                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[10px] font-bold text-slate-500">
                          <span className="flex items-center gap-1 text-sky-600"><Eye size={11} /> {m.views.toLocaleString()}</span>
                          <span className="flex items-center gap-1 text-indigo-600"><Activity size={11} /> {m.reach.toLocaleString()} alc.</span>
                          <span className="flex items-center gap-1 text-rose-500"><Heart size={11} /> {m.likes}</span>
                          <span className="flex items-center gap-1 text-purple-600"><Share2 size={11} /> {m.shares}</span>
                          <span className="flex items-center gap-1 text-emerald-600"><MessageCircle size={11} /> {m.comments}</span>
                          <span className="flex items-center gap-1 text-amber-600"><Bookmark size={11} /> {m.saves}</span>
                          {m.follows > 0 && <span className="flex items-center gap-1 text-teal-600"><UserPlus size={11} /> +{m.follows}</span>}
                        </div>
                      </div>

                      {/* Right: Associate Dropdown */}
                      <div className="w-full md:w-80">
                        <label className="block text-[9px] font-black uppercase text-slate-400 mb-1">
                          Asignar a contenido:
                        </label>
                        <select 
                          className={`w-full p-2 text-xs font-bold rounded-xl border outline-none transition-all ${
                            associations[i] 
                              ? 'border-emerald-300 bg-emerald-50/50 text-emerald-900 focus:border-emerald-500' 
                              : 'border-slate-200 bg-slate-50 text-slate-700 focus:border-blue-500'
                          }`}
                          value={associations[i] || ''}
                          onChange={(e) => setAssociations({ ...associations, [i]: e.target.value })}
                        >
                          <option value="">-- No vincular este post --</option>
                          {availablePosts.map(p => {
                            const datePrefix = p.publishDate ? `[${p.publishDate}] ` : '';
                            return (
                              <option key={p.id} value={p.id}>
                                {datePrefix}{p.title || 'Post sin título'} ({p.format || 'Feed'})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {parsedMetrics.length > 0 && (
          <div className="pt-5 sm:pt-6 border-t border-slate-100 flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 mt-6">
            <span className="text-xs text-slate-400 font-medium">
              Se actualizarán los alcances, visualizaciones, likes, comentarios, compartidas y guardados en los contenidos asociados.
            </span>
            <div className="flex flex-col-reverse sm:flex-row gap-3 w-full md:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-5 py-3 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
              >
                Cancelar
              </button>
              <button 
                type="button"
                onClick={handleImport}
                className="w-full sm:w-auto px-6 sm:px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all shadow-lg shadow-blue-200 flex items-center justify-center gap-2"
              >
                <Check size={16} />
                Guardar y Sincronizar ({Object.values(associations).filter(Boolean).length})
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
