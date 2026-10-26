import React, { useMemo, useState, useCallback } from 'react';
import { 
  Building2, 
  ChevronLeft, 
  ChevronRight, 
  Calendar, 
  Clock, 
  Star, 
  Check, 
  ListTodo, 
  Zap,
  Layers
} from 'lucide-react';
import { Client, Campaign, User } from '../types';
import { db } from '../services/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { toast } from 'sonner';

interface PrioridadesModuleProps {
  clients: Client[];
  campaigns: Campaign[];
  allCampaigns?: Campaign[];
  users: User[];
  currentUser: User | null;
  activeQuarter?: string;
  client?: Client | undefined;
  onNavigateToContent?: (contentId: string) => void;
}

const cleanObject = (obj: any): any => {
  if (obj === undefined) return null;
  if (Array.isArray(obj)) {
    return obj
      .filter(item => item !== undefined)
      .map(item => cleanObject(item));
  }
  if (obj !== null && typeof obj === 'object') {
    const cleaned: any = {};
    Object.keys(obj).forEach(key => {
      const val = (obj as any)[key];
      if (val !== undefined) {
        cleaned[key] = cleanObject(val);
      }
    });
    return cleaned;
  }
  return obj;
};

export const PrioridadesModule: React.FC<PrioridadesModuleProps> = ({
  clients,
  campaigns,
  allCampaigns,
  users,
  currentUser,
  activeQuarter,
  client,
  onNavigateToContent
}) => {
  const [selectedSprintId, setSelectedSprintId] = useState<string | null>(null);

  // Active client strictly responds to globally selected client ("Empresa seleccionada")
  const activeSectionClient = useMemo(() => {
    if (client) return client;
    return null;
  }, [client]);

  // Campaign strictly filtered by activeSectionClient and activeQuarter
  const activeSectionCampaign = useMemo(() => {
    if (!activeSectionClient) return null;
    const pool = (allCampaigns && allCampaigns.length > 0) ? allCampaigns : campaigns;
    return pool.find(camp => {
      const matchClient = camp.clientId === activeSectionClient.id || 
                          (activeSectionClient.name && camp.clientId?.toLowerCase() === activeSectionClient.name.toLowerCase()) ||
                          (activeSectionClient.fantasyName && camp.clientId?.toLowerCase() === activeSectionClient.fantasyName.toLowerCase());
      const matchQuarter = !activeQuarter || camp.quarter === activeQuarter;
      return matchClient && matchQuarter;
    }) || null;
  }, [activeSectionClient, allCampaigns, campaigns, activeQuarter]);

  // Reset selected sprint if it doesn't belong to current campaign
  React.useEffect(() => {
    if (selectedSprintId && activeSectionCampaign) {
      const exists = (activeSectionCampaign.sprints || []).some(s => s.id === selectedSprintId);
      if (!exists) setSelectedSprintId(null);
    }
  }, [activeSectionCampaign, selectedSprintId]);

  // Active Sprint
  const activeSectionSprint = useMemo(() => {
    if (!activeSectionCampaign || !activeSectionCampaign.sprints || activeSectionCampaign.sprints.length === 0) return null;
    if (selectedSprintId) {
      const found = activeSectionCampaign.sprints.find(s => s.id === selectedSprintId);
      if (found) return found;
    }
    const prioritySprint = activeSectionCampaign.sprints.find(s => s.isPriority === true);
    if (prioritySprint) return prioritySprint;
    const inProgress = activeSectionCampaign.sprints.find(s => s.status === 'En Progreso');
    return inProgress || activeSectionCampaign.sprints[0];
  }, [activeSectionCampaign, selectedSprintId]);

  const togglePriority = async (contentId: string, campaignId: string) => {
    try {
      const pool = (allCampaigns && allCampaigns.length > 0) ? allCampaigns : campaigns;
      const campaign = pool.find(c => c.id === campaignId);
      if (!campaign) {
        toast.error('No se encontró la campaña');
        return;
      }
      
      const updatedSprints = JSON.parse(JSON.stringify(campaign.sprints));
      let found = false;
      
      updatedSprints.forEach((s: any) => {
        s.weeks.forEach((w: any) => {
          w.contents.forEach((c: any) => {
            if (c.id === contentId) {
              c.isPriority = !c.isPriority;
              found = true;
            }
          });
        });
      });
      
      if (found) {
        const campaignRef = doc(db, 'campaigns', campaignId);
        await updateDoc(campaignRef, cleanObject({ sprints: updatedSprints }));
        toast.success('Prioridad actualizada exitosamente');
      } else {
        toast.error('No se encontró el contenido en la campaña');
      }
    } catch (e) {
      console.error('Error toggling priority:', e);
      toast.error('Error al actualizar prioridad');
    }
  };

  const setPrioritySprintForClient = async (targetClientId: string, targetSprintId: string) => {
    try {
      const pool = (allCampaigns && allCampaigns.length > 0) ? allCampaigns : campaigns;
      const targetCampaign = pool.find(camp => 
        camp.clientId === targetClientId && (camp.quarter === activeQuarter)
      ) || pool.find(camp => camp.clientId === targetClientId);

      if (!targetCampaign) {
        toast.error('No se encontró campaña para este cliente');
        return;
      }
      
      const updatedSprints = (targetCampaign.sprints || []).map((s: any) => ({
        ...s,
        isPriority: s.id === targetSprintId,
        status: s.id === targetSprintId ? 'En Progreso' : (s.status === 'En Progreso' ? 'Completado' : s.status || 'Completado')
      }));
      
      const campaignRef = doc(db, 'campaigns', targetCampaign.id);
      await updateDoc(campaignRef, cleanObject({ sprints: updatedSprints }));
      
      setSelectedSprintId(targetSprintId);
      toast.success('¡Sprint establecido como Prioritario para el Equipo!');
    } catch (e) {
      console.error('Error setting priority sprint:', e);
      toast.error('Error al actualizar el sprint prioritario');
    }
  };

  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'Publicado': return 'bg-emerald-100 text-emerald-600 border border-emerald-200';
      case 'Pendiente': return 'bg-slate-100 text-slate-500 border border-slate-200';
      case 'Crudo': return 'bg-indigo-100 text-indigo-600 border border-indigo-200';
      case 'Revisar': return 'bg-amber-100 text-amber-600 border border-amber-200';
      case 'Modificando': return 'bg-purple-100 text-purple-600 border border-purple-200';
      case 'Aprobado': return 'bg-emerald-100 text-emerald-700 border border-emerald-200';
      case 'En Edición': return 'bg-sky-100 text-sky-600 border border-sky-200';
      default: return 'bg-blue-100 text-blue-600 border border-blue-200';
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] p-6 md:p-8 rounded-[32px] md:rounded-[40px] text-white shadow-lg">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-blue-600/30 border border-blue-400/30 flex items-center justify-center text-blue-400 shrink-0">
            <Zap size={28} className="animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-[9px] font-black uppercase text-blue-300 tracking-wider">
                {activeQuarter || 'Q1'}
              </span>
              <span className="text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                {activeSectionClient?.fantasyName || activeSectionClient?.name || 'Empresa seleccionada'}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black italic uppercase tracking-tight">
              Prioridades del Equipo
            </h1>
            <p className="text-xs text-slate-300 font-medium mt-1">
              Gestiona el foco de trabajo y piezas prioritarias para {activeSectionClient?.fantasyName || activeSectionClient?.name || 'el cliente seleccionado'} en {activeQuarter || 'el Q seleccionado'}.
            </p>
          </div>
        </div>
      </div>

      {/* PRIORIDADES SECTION CONTENT */}
      <section className="bg-white rounded-[32px] md:rounded-[44px] border-2 border-slate-100 p-6 md:p-10 shadow-sm space-y-6">
        {/* COMPACT SPRINT SELECTOR - HORIZONTAL SCROLLABLE BAR */}
        {activeSectionCampaign?.sprints && activeSectionCampaign.sprints.length > 0 ? (
          <div className="space-y-3 bg-slate-50/80 p-4 md:p-5 rounded-[28px] border border-slate-200/70">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-2">
                <Calendar size={14} className="text-blue-600" />
                <span>SPRINTS DE {activeQuarter} ({activeSectionCampaign.sprints.length} DISPONIBLES)</span>
              </div>
              <span className="text-[9px] font-bold text-slate-400 uppercase">
                Desplaza horizontalmente para seleccionar
              </span>
            </div>

            {/* Horizontal Scroll Bar for Sprints */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-1 custom-scrollbar">
              {activeSectionCampaign.sprints.map((sprint, idx) => {
                const isSelected = activeSectionSprint?.id === sprint.id;
                const isTeamPriority = sprint.isPriority || sprint.status === 'En Progreso';
                const totalPieces = (sprint.weeks || []).flatMap(w => w.contents || []).length;
                const priorityPieces = (sprint.weeks || []).flatMap(w => w.contents || []).filter(c => c.isPriority).length;

                return (
                  <button
                    key={sprint.id}
                    type="button"
                    onClick={() => setSelectedSprintId(sprint.id)}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl border transition-all shrink-0 cursor-pointer text-left group ${
                      isSelected
                        ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-md ring-2 ring-blue-500/30'
                        : isTeamPriority
                        ? 'bg-amber-50 text-amber-950 border-amber-300 hover:border-amber-400'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-[10px] shrink-0 ${
                      isSelected ? 'bg-white/20 text-white' : isTeamPriority ? 'bg-amber-200 text-amber-900' : 'bg-slate-100 text-slate-700'
                    }`}>
                      {idx + 1}
                    </span>
                    <div className="min-w-0 pr-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-black uppercase tracking-tight whitespace-nowrap ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                          {sprint.name}
                        </span>
                        {isTeamPriority && (
                          <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider flex items-center gap-0.5 shrink-0 ${
                            isSelected ? 'bg-amber-400 text-amber-950' : 'bg-amber-200 text-amber-900'
                          }`}>
                            <Star size={8} fill="currentColor" /> Foco
                          </span>
                        )}
                      </div>
                      <div className={`text-[9px] font-bold uppercase tracking-wider mt-0.5 flex items-center gap-2 ${
                        isSelected ? 'text-slate-300' : 'text-slate-400'
                      }`}>
                        <span>{totalPieces} piezas</span>
                        {priorityPieces > 0 && <span className="text-amber-500">({priorityPieces} ⭐)</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* SELECTED SPRINT WORKSPACE (WEEKLY VIEW ONLY) */}
        {activeSectionSprint ? (
          <div className="space-y-6">
            {/* Active Sprint Header Info */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50 border border-slate-200/80 p-6 rounded-[28px]">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-[#0F172A] text-white flex items-center justify-center font-black text-xl italic shadow-md shrink-0">
                  {(() => {
                    const idx = activeSectionCampaign?.sprints.findIndex(s => s.id === activeSectionSprint.id);
                    return idx !== undefined && idx !== -1 ? idx + 1 : 1;
                  })()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-lg font-black text-[#0F172A] uppercase italic tracking-tighter">
                      {activeSectionSprint.name}
                    </h4>
                    {(activeSectionSprint.isPriority || activeSectionSprint.status === 'En Progreso') ? (
                      <span className="px-2.5 py-1 bg-amber-100 text-amber-800 border border-amber-300 rounded-full text-[9px] font-black uppercase tracking-wider flex items-center gap-1">
                        <Star size={11} fill="currentColor" className="text-amber-500" />
                        Prioritario del Equipo (En Foco)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full text-[8px] font-black uppercase">
                        {activeSectionSprint.status || 'Planificado'}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mt-0.5">
                    OBJETIVO: {activeSectionSprint.goal || 'Sin Objetivo Definido'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5 p-2 bg-white rounded-xl border border-slate-200 text-[9px] font-black text-slate-500 uppercase tracking-wider shadow-xs">
                  <Calendar size={12} className="text-slate-400" />
                  <span>{activeSectionSprint.startDate || 'S/D'}</span>
                  <span>→</span>
                  <span>{activeSectionSprint.endDate || 'S/D'}</span>
                </div>

                {!(activeSectionSprint.isPriority || activeSectionSprint.status === 'En Progreso') ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeSectionClient) {
                        setPrioritySprintForClient(activeSectionClient.id, activeSectionSprint.id);
                      }
                    }}
                    className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider shadow-md shadow-amber-500/20 active:scale-95 transition-all cursor-pointer"
                  >
                    <Star size={13} />
                    Establecer como Sprint Prioritario
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 bg-amber-100 text-amber-800 border border-amber-300 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase">
                    <Check size={14} className="text-amber-600" />
                    Sprint en Foco para el Equipo
                  </div>
                )}

                <div className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-[10px] font-black uppercase">
                  <ListTodo size={14} />
                  <span>Vista Semanal</span>
                </div>
              </div>
            </div>

            {/* LIST VIEW (DUAL COLUMNS - WEEKLY VIEW ONLY) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {activeSectionSprint.weeks.map((week) => {
                const totalPieces = week.contents.length;
                return (
                  <div 
                    key={week.weekNumber} 
                    className="bg-white rounded-[28px] border-2 border-slate-100 p-6 shadow-sm space-y-4 hover:border-blue-500/20 transition-all"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100/80 pb-3">
                      <span className="text-sm font-black text-[#0F172A] uppercase italic tracking-tighter">
                        Semana {week.weekNumber}
                      </span>
                      <span className="text-[9px] font-black text-slate-400 uppercase bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100/50 tracking-widest leading-none">
                        {totalPieces} {totalPieces === 1 ? 'PIEZA' : 'PIEZAS'}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {week.contents.map((content) => {
                        const isStarred = content.isPriority === true;
                        return (
                          <div
                            key={content.id}
                            onClick={() => onNavigateToContent?.(content.id)}
                            className={`flex items-center justify-between gap-4 p-4 rounded-[20px] border transition-all cursor-pointer group bg-white ${
                              isStarred 
                                ? 'border-amber-200 shadow-sm bg-gradient-to-r from-amber-50/10 to-transparent' 
                                : 'border-[#F1F5F9] hover:border-blue-100 hover:shadow-sm'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 font-black text-xs text-white ${
                                content.format === 'Reel' ? 'bg-purple-500 shadow-md shadow-purple-500/15' :
                                content.format === 'Carrusel' ? 'bg-blue-500 shadow-md shadow-blue-500/15' :
                                content.format === 'Foto' ? 'bg-emerald-500 shadow-md shadow-emerald-500/15' : 'bg-slate-400'
                              }`}>
                                {content.format[0]}
                              </div>
                              <div className="min-w-0 flex-1">
                                <h5 className="text-[11px] font-black text-[#0F172A] uppercase italic tracking-tighter leading-snug truncate group-hover:text-blue-600 transition-colors">
                                  {content.title}
                                </h5>
                                <div className="flex items-center gap-1.5 mt-1 text-[8px] font-black uppercase tracking-widest text-[#64748B] leading-none">
                                  <span>{content.format}</span>
                                  <span className="opacity-45">•</span>
                                  <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${getStatusBadgeColor(content.status)}`}>
                                    {content.status}
                                  </span>
                                  {content.publishDate && (
                                    <>
                                      <span className="opacity-45">•</span>
                                      <span>{content.publishDate}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                togglePriority(content.id, activeSectionCampaign?.id || '');
                              }}
                              className={`flex items-center shrink-0 p-1 rounded-lg transition-transform hover:scale-125 cursor-pointer ${
                                isStarred ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                              }`}
                              title={isStarred ? "Quitar de Prioridades" : "Destacar como Prioridad"}
                            >
                              <Star size={18} fill={isStarred ? "currentColor" : "none"} className="stroke-2" />
                            </button>
                          </div>
                        );
                      })}

                      {week.contents.length === 0 && (
                        <div className="py-8 text-center bg-slate-50 border border-slate-100 border-dashed rounded-[20px]">
                          <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest italic">
                            Sin piezas planificadas para esta semana
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Hint footer bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-[9px] font-black text-slate-400 uppercase tracking-widest italic px-2 pt-2 border-t border-slate-100 shrink-0">
              <div className="flex items-center gap-2">
                <span>Toca la estrella ⭐ para priorizar contenidos individuales del sprint</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span> Reel</span>
                <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> Carrusel</span>
                <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Foto</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-16 bg-slate-50 border border-slate-200 border-dashed rounded-[28px]">
            <Star className="mx-auto w-10 h-10 text-slate-300 mb-3" />
            <h4 className="text-sm font-black text-[#0F172A] uppercase italic tracking-tighter">
              No se encontró un Sprint para {activeSectionClient?.fantasyName || activeSectionClient?.name || 'esta marca'} en {activeQuarter}
            </h4>
            <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
              Esta marca no cuenta con sprints creados en el trimestre {activeQuarter}. Ve al Calendario para generar sus sprints.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
