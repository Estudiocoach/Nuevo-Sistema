import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../services/firebase';
import { getDocsSmart, FS_TTL_OPERATIONAL } from '../services/firestoreCache';
import { Clock, RefreshCcw, Edit3, AlertCircle, CheckCircle2 } from 'lucide-react';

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
}

export const ActivityLogsReport = () => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  const loadLogs = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const q = query(
        collection(db, 'activity_logs'),
        orderBy('timestamp', 'desc'),
        limit(40)
      );
      const rawDocs = await getDocsSmart<ActivityLog>(q, 'activity_logs_40', {
        ttlMs: FS_TTL_OPERATIONAL,
        forceRefresh,
      });
      setLogs([...rawDocs].reverse());
      setHasLoaded(true);
    } catch (error) {
      console.error("Error fetching activity logs:", error);
    } finally {
      setLoading(false);
    }
  };

  const metrics = useMemo(() => {
    const contentLogs = new Map<string, ActivityLog[]>();
    
    // Group logs by content
    logs.forEach(log => {
      if (log.entityType === 'content') {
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

    const now = new Date().getTime();

    contentLogs.forEach(cLogs => {
      let createdTime: number | null = null;
      let lastTime: number | null = null;
      let currentState: string = 'Pendiente'; // default assumption
      let publishedTime: number | null = null;

      // Track time spent in this content
      const timeInState: Record<string, number> = {
        'Pendiente': 0,
        'En Edición': 0,
        'Modificando': 0,
        'Revisar': 0
      };

      cLogs.forEach(log => {
        const logTime = new Date(log.timestamp).getTime();
        
        if (log.action === 'CREATE') {
          createdTime = logTime;
          lastTime = logTime;
          currentState = 'Pendiente';
        } else if (log.action === 'STATUS_CHANGE') {
          // If we haven't set a lastTime, assume the old status started when the piece was created (if we have it) 
          // or at the log time (best effort fallback)
          if (!lastTime) {
            lastTime = logTime;
            currentState = log.details.oldValue || 'Pendiente';
          }

          const duration = logTime - lastTime;
          if (timeInState[currentState] !== undefined) {
             timeInState[currentState] += duration;
          }

          currentState = log.details.newValue;
          lastTime = logTime;

          if (currentState === 'En Edición') countEdicion++;
          if (currentState === 'Modificando') countModificando++;
          if (currentState === 'Revisar') countRevisar++;

          if (currentState === 'Publicado' && createdTime && !publishedTime) {
            publishedTime = logTime;
          }
        }
      });

      // Add time until now for current state if not published done
      if (lastTime && currentState !== 'Publicado' && currentState !== 'Aprobado') {
        const duration = now - lastTime;
        if (timeInState[currentState] !== undefined) {
          timeInState[currentState] += duration;
        }
      }

      // Aggregate averages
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

  // Reverse logs for UI (newest first)
  const displayLogs = [...logs].reverse();

  return (
    <div className="space-y-8">
       
       <div className="bg-[#0F172A] rounded-2xl p-6 text-white pb-8 relative overflow-hidden">
         <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500 rounded-full mix-blend-multiply filter blur-3xl opacity-20 -translate-y-1/2 translate-x-1/3" />
         
         <div className="relative z-10 flex flex-col md:flex-row items-center gap-6 justify-between mb-8">
            <div className="flex items-center gap-4">
               <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center">
                  <Clock className="text-blue-400" size={24} />
               </div>
               <div>
                  <h3 className="text-xl font-black italic tracking-tight uppercase">Tiempos Promedio</h3>
                  <p className="text-sm text-slate-400 font-medium">Ciclo de vida del contenido</p>
               </div>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl px-6 py-4 text-center">
               <p className="text-xs text-slate-400 uppercase tracking-widest font-bold mb-1">Creación ➔ Publicado</p>
               <p className="text-3xl font-black text-emerald-400">{metrics.avgCreateToPublish}</p>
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
         <h3 className="text-lg font-black uppercase tracking-tight text-[#0F172A] mb-4 flex items-center gap-2">
            <RefreshCcw size={18} className="text-blue-500" />
            Ingresos a Estados (Volumen)
         </h3>
         <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
           <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 flex items-center gap-4">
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
         <div className="flex items-center justify-between mb-4">
           <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest">Registro Histórico Detallado (Últimos 40)</h5>
           <button
             type="button"
             onClick={() => loadLogs(hasLoaded)}
             disabled={loading}
             className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
           >
             <RefreshCcw size={12} className={loading ? 'animate-spin' : ''} />
             {hasLoaded ? 'Actualizar' : 'Cargar Últimos 40 Logs'}
           </button>
         </div>
         {!hasLoaded && !loading ? (
           <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-2">
             <p className="text-xs font-bold text-slate-600">
               Para optimizar el consumo de Firebase, los logs de actividad se cargan bajo demanda.
             </p>
             <button
               type="button"
               onClick={() => loadLogs(false)}
               className="px-4 py-2 bg-[#0F172A] text-white rounded-lg text-[10px] font-black uppercase tracking-wider hover:bg-slate-800 transition-colors cursor-pointer"
             >
               Cargar Métricas y Últimos 40 Logs
             </button>
           </div>
         ) : (
           <div className="h-64 overflow-y-auto pr-2 space-y-2 custom-scrollbar">
             {loading ? <p className="text-xs text-slate-400">Cargando logs...</p> : 
              displayLogs.length === 0 ? <p className="text-xs text-slate-400">No hay registros aún.</p> :
              displayLogs.map(log => (
             <div key={log.id} className="p-4 bg-white border border-slate-100 rounded-xl flex flex-col md:flex-row md:items-center justify-between text-xs gap-3">
               <div className="flex flex-col">
                  <span className="font-bold text-[#0F172A] uppercase tracking-wide mb-1">
                     {log.action === 'STATUS_CHANGE' ? `Cambio Estado: ${log.details.oldValue || '---'} ➔ ${log.details.newValue}` : 
                      log.action === 'CREATE' ? 'Pieza de contenido creada' : log.action}
                  </span>
                  <span className="text-slate-500 font-medium">Contenido: <span className="font-bold text-slate-700">{log.targetName || log.targetId}</span></span>
               </div>
               <div className="flex flex-col items-start md:items-end gap-1">
                 <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                   {log.userName}
                 </span>
                 <span className="text-[10px] font-bold text-slate-400 bg-slate-50 px-2 py-1 rounded">
                   {new Date(log.timestamp).toLocaleString()}
                 </span>
               </div>
             </div>
           ))}
           </div>
         )}
       </div>
    </div>
  );
};

