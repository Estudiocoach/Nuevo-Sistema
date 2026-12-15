import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../services/firebase';
import { getDocsSmart, FS_TTL_OPERATIONAL } from '../services/firestoreCache';
import { Clock, RefreshCcw, Edit3, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Client, Quarter } from '../types';
import { toast } from 'sonner';

interface ActivityLog {
  id: string;
  action: string;
  entityType: string;
  targetId: string;
  targetName?: string;
  details: any;
  userId: string;
  userName: string;
  timestamp: string;
  clientId?: string;
}

interface ActivityLogsReportProps {
  activeQuarter?: Quarter | string;
  activeClientId?: string | null;
  clients?: Client[];
}

const getQuarterMonthIndices = (quarter?: string) => {
  switch ((quarter || 'Q1').toUpperCase()) {
    case 'Q1': return [0, 1, 2];
    case 'Q2': return [3, 4, 5];
    case 'Q3': return [6, 7, 8];
    case 'Q4': return [9, 10, 11];
    default: return [0, 1, 2];
  }
};

export const ActivityLogsReport: React.FC<ActivityLogsReportProps> = ({
  activeQuarter = 'Q1',
  activeClientId = 'all',
  clients = []
}) => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    setHasLoaded(false);
    setLogs([]);
  }, [activeQuarter, activeClientId]);

  const selectedClientName = useMemo(() => {
    if (!activeClientId || activeClientId === 'all') return 'Todas las cuentas';
    const found = clients.find(c => c.id === activeClientId);
    return found?.fantasyName || found?.name || activeClientId;
  }, [activeClientId, clients]);

  const loadLogs = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const q = query(
        collection(db, 'activity_logs'),
        orderBy('timestamp', 'desc'),
        limit(1000)
      );
      const rawDocs = await getDocsSmart<ActivityLog>(q, 'activity_logs_recent', {
        ttlMs: FS_TTL_OPERATIONAL,
        forceRefresh,
      });

      // Filter by Q and client in memory
      const filtered = rawDocs.filter(log => {
        // Quarter filter
        if (activeQuarter) {
          const logDate = new Date(log.timestamp);
          if (!isNaN(logDate.getTime())) {
            const m = logDate.getMonth();
            const allowedMonths = getQuarterMonthIndices(activeQuarter);
            if (!allowedMonths.includes(m)) return false;
          }
        }

        // Client filter
        if (activeClientId && activeClientId !== 'all') {
          if (!log.clientId) return false;
          if (log.clientId !== activeClientId) {
            const clientObj = clients.find(c => c.id === activeClientId);
            if (clientObj) {
              const matchesName =
                log.clientId.toLowerCase() === (clientObj.name || '').toLowerCase() ||
                log.clientId.toLowerCase() === (clientObj.fantasyName || '').toLowerCase();
              if (!matchesName) return false;
            } else {
              return false;
            }
          }
        }

        return true;
      });

      setLogs([...filtered].reverse());
      setHasLoaded(true);
      toast.success(`Se cargaron ${filtered.length} movimientos para ${selectedClientName} (${activeQuarter})`);
    } catch (error) {
      console.error("Error fetching activity logs:", error);
      toast.error('Error al cargar los movimientos de auditoría');
    } finally {
      setLoading(false);
    }
  };

  const metrics = useMemo(() => {
    const contentLogs = new Map<string, ActivityLog[]>();
    
    logs.forEach(log => {
      if (log.entityType === 'content' && log.targetId) {
        const cLogs = contentLogs.get(log.targetId) || [];
        cLogs.push(log);
        contentLogs.set(log.targetId, cLogs);
      }
    });

    let totalPendienteMs = 0;
    let totalEdicionMs = 0;
    let totalModificandoMs = 0;
    let totalRevisarMs = 0;
    let totalCreateToPublishMs = 0;

    let contentWithPendiente = 0;
    let contentWithEdicion = 0;
    let contentWithModificando = 0;
    let contentWithRevisar = 0;
    let contentPublished = 0;

    let countEdicion = 0;
    let countModificando = 0;
    let countRevisar = 0;

    const now = Date.now();

    contentLogs.forEach(cLogs => {
      let createdTime: number | null = null;
      let lastTime: number | null = null;
      let currentState: string = 'Pendiente';
      let publishedTime: number | null = null;

      const timeInState: Record<string, number> = {
        'Pendiente': 0,
        'En Edición': 0,
        'Modificando': 0,
        'Revisar': 0
      };

      cLogs.forEach(log => {
        const logTime = new Date(log.timestamp).getTime();
        if (isNaN(logTime)) return;
        const details = log.details || {};

        if (log.action === 'CREATE') {
          createdTime = logTime;
          lastTime = logTime;
          currentState = 'Pendiente';
        } else if (log.action === 'STATUS_CHANGE') {
          if (!lastTime) {
            lastTime = logTime;
            currentState = details.oldValue || 'Pendiente';
          }

          const duration = Math.max(0, logTime - lastTime);
          if (timeInState[currentState] !== undefined) {
             timeInState[currentState] += duration;
          }

          currentState = details.newValue || currentState;
          lastTime = logTime;

          if (currentState === 'En Edición') countEdicion++;
          if (currentState === 'Modificando') countModificando++;
          if (currentState === 'Revisar') countRevisar++;

          if (currentState === 'Publicado' && createdTime && !publishedTime) {
            publishedTime = logTime;
          }
        }
      });

      if (lastTime && currentState !== 'Publicado' && currentState !== 'Aprobado') {
        const duration = now - lastTime;
        if (timeInState[currentState] !== undefined) {
          timeInState[currentState] += duration;
        }
      }

      if (timeInState['Pendiente'] > 0) { totalPendienteMs += timeInState['Pendiente']; contentWithPendiente++; }
      if (timeInState['En Edición'] > 0) { totalEdicionMs += timeInState['En Edición']; contentWithEdicion++; }
      if (timeInState['Modificando'] > 0) { totalModificandoMs += timeInState['Modificando']; contentWithModificando++; }
      if (timeInState['Revisar'] > 0) { totalRevisarMs += timeInState['Revisar']; contentWithRevisar++; }
      
      if (publishedTime && createdTime) {
         totalCreateToPublishMs += (publishedTime - createdTime);
         contentPublished++;
      }
    });

    const formatDays = (ms: number, count: number) => {
       if (count === 0) return '0 días';
       const avgMs = ms / count;
       const days = avgMs / (1000 * 60 * 60 * 24);
       return `${days.toFixed(1)} días`;
    };

    return {
      avgPendiente: formatDays(totalPendienteMs, contentWithPendiente),
      avgEdicion: formatDays(totalEdicionMs, contentWithEdicion),
      avgModificando: formatDays(totalModificandoMs, contentWithModificando),
      avgRevisar: formatDays(totalRevisarMs, contentWithRevisar),
      avgCreateToPublish: formatDays(totalCreateToPublishMs, contentPublished),
      countEdicion,
      countModificando,
      countRevisar
    };
  }, [logs]);

  const displayLogs = [...logs].reverse();

  return (
    <div className="space-y-8">
       
       <div className="bg-[#0F172A] rounded-2xl p-4 sm:p-6 text-white pb-6 sm:pb-8 relative overflow-hidden">
         <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500 rounded-full mix-blend-multiply filter blur-3xl opacity-20 -translate-y-1/2 translate-x-1/3" />
         
         <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-4 sm:gap-6 justify-between mb-6 sm:mb-8">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
               <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <Clock className="text-blue-400" size={22} />
               </div>
               <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[10px] font-black uppercase tracking-wider">
                      {activeQuarter || 'Q1'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider truncate">
                      {selectedClientName}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black italic tracking-tight uppercase">Tiempos Promedio</h3>
                  <p className="text-xs sm:text-sm text-slate-400 font-medium">Ciclo de vida del contenido</p>
               </div>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl px-4 sm:px-6 py-3.5 sm:py-4 text-center w-full md:w-auto">
               <p className="text-xs text-slate-400 uppercase tracking-widest font-bold mb-1">Creación ➔ Publicado</p>
               <p className="text-2xl sm:text-3xl font-black text-emerald-400">{metrics.avgCreateToPublish}</p>
            </div>
         </div>

         <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white/5 border border-white/10 p-4 rounded-xl">
               <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black mb-1">En Pendiente</p>
               <p className="text-2xl font-black">{metrics.avgPendiente}</p>
            </div>
            <div className="bg-white/5 border border-white/10 p-4 rounded-xl">
               <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black mb-1">En Edición</p>
               <p className="text-2xl font-black">{metrics.avgEdicion}</p>
            </div>
            <div className="bg-white/5 border border-white/10 p-4 rounded-xl">
               <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black mb-1">En Revisar (Feedback)</p>
               <p className="text-2xl font-black">{metrics.avgRevisar}</p>
            </div>
            <div className="bg-white/5 border border-white/10 p-4 rounded-xl">
               <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black mb-1">Modificando</p>
               <p className="text-2xl font-black">{metrics.avgModificando}</p>
            </div>
         </div>
       </div>

       <div>
          <h3 className="text-base sm:text-lg font-black uppercase tracking-tight text-[#0F172A] mb-4 flex flex-wrap items-center gap-2">
             <RefreshCcw size={18} className="text-blue-500 shrink-0" />
             <span>Ingresos a Estados (Volumen) · {activeQuarter || 'Q1'} ({selectedClientName})</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-slate-50 p-4 sm:p-6 rounded-2xl border border-slate-100 flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center">
                  <Edit3 className="text-slate-600" size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">A Edición</p>
                <p className="text-3xl font-black text-[#0F172A]">{metrics.countEdicion}</p>
              </div>
            </div>
            <div className="bg-amber-50 p-6 rounded-2xl border border-amber-100 flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-amber-200 flex items-center justify-center">
                  <AlertCircle className="text-amber-700" size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase text-amber-600 tracking-widest mb-1">A Modificando</p>
                <p className="text-3xl font-black text-amber-900">{metrics.countModificando}</p>
              </div>
            </div>
            <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100 flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-blue-200 flex items-center justify-center">
                  <CheckCircle2 className="text-blue-600" size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase text-blue-600 tracking-widest mb-1">A Revisar</p>
                <p className="text-3xl font-black text-blue-900">{metrics.countRevisar}</p>
              </div>
            </div>
          </div>
       </div>

       <div className="mt-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest">
              Registro Histórico Detallado ({activeQuarter || 'Q1'} · {selectedClientName})
            </h5>
            <button
              type="button"
              onClick={() => loadLogs(hasLoaded)}
              disabled={loading}
              className="w-full sm:w-auto max-w-full justify-center px-3 py-2 sm:py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer whitespace-normal text-center"
            >
              <RefreshCcw size={12} className={`shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>{hasLoaded ? 'Actualizar Movimientos' : 'Cargar Movimientos del Q y Cliente'}</span>
            </button>
          </div>
          {!hasLoaded && !loading ? (
            <div className="p-4 sm:p-6 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-3">
              <p className="text-xs font-bold text-slate-600">
                Para optimizar el consumo de Firebase, no se cargan datos por defecto. Haz clic para consultar todos los movimientos del trimestre <span className="text-blue-600 font-black">{activeQuarter || 'Q1'}</span> para <span className="text-blue-600 font-black">{selectedClientName}</span>.
              </p>
              <button
                type="button"
                onClick={() => loadLogs(false)}
                className="w-full sm:w-auto max-w-full px-4 py-2.5 bg-[#0F172A] text-white rounded-lg text-[10px] font-black uppercase tracking-wider hover:bg-slate-800 transition-colors cursor-pointer whitespace-normal text-center leading-snug"
              >
                Cargar Movimientos del {activeQuarter || 'Q1'} ({selectedClientName})
              </button>
            </div>
          ) : (
            <div className="h-64 overflow-y-auto pr-2 space-y-2 custom-scrollbar">
              {loading ? <p className="text-xs text-slate-400">Cargando movimientos del trimestre...</p> : 
               displayLogs.length === 0 ? (
                 <div className="p-8 text-center text-slate-400">
                   <p className="text-xs font-bold uppercase">No hay movimientos registrados para {selectedClientName} en {activeQuarter || 'Q1'}.</p>
                 </div>
               ) : (
                 displayLogs.map(log => {
                  const parsedDate = log.timestamp ? new Date(log.timestamp) : null;
                  const formattedTime = parsedDate && !isNaN(parsedDate.getTime()) ? parsedDate.toLocaleString() : 'Fecha desconocida';
                  const details = log.details || {};
                  const statusLabel =
                    log.action === 'STATUS_CHANGE'
                      ? details.newValue
                        ? `Cambio Estado: ${details.oldValue || '---'} ➔ ${details.newValue}`
                        : details.note || 'Cambio de estado / Migración'
                      : log.action === 'CREATE'
                        ? 'Pieza de contenido creada'
                        : log.action || 'Movimiento';

                  return (
                    <div key={log.id} className="p-4 bg-white border border-slate-100 rounded-xl flex flex-col md:flex-row md:items-center justify-between text-xs gap-3">
                      <div className="flex flex-col">
                         <span className="font-bold text-[#0F172A] uppercase tracking-wide mb-1">
                            {statusLabel}
                         </span>
                         <span className="text-slate-500 font-medium">Contenido: <span className="font-bold text-slate-700">{log.targetName || log.targetId || '---'}</span></span>
                      </div>
                      <div className="flex flex-col items-start md:items-end gap-1">
                        <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                          {log.userName || 'Sistema'}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 bg-slate-50 px-2 py-1 rounded">
                          {formattedTime}
                        </span>
                      </div>
                    </div>
                  );
                })
               )}
            </div>
          )}
       </div>
    </div>
  );
};
