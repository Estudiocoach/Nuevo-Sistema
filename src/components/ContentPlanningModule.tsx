import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';


import { Campaign, CalendarContent, ContentPlan } from '../types';
import { getStatusColor } from '../lib/statusStyles';
import { Plus, X, Eye, Edit2, Trash2, Download, FileText, CheckSquare, Square, Calendar } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toast } from 'sonner';

interface Props {
  clientId: string;
  campaigns: Campaign[];
  isAdmin?: boolean;
  clients?: any[];
}

export const ContentPlanningModule: React.FC<Props> = ({ clientId, campaigns, isAdmin = false, clients = [] }) => {
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [allProcessPlans, setAllProcessPlans] = useState<(ContentPlan & { clientName: string })[]>([]);
  const [plans, setPlans] = useState<ContentPlan[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<ContentPlan | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);

  // For Creation/Editing
  const [selectedContentIds, setSelectedContentIds] = useState<string[]>([]);
  const [planName, setPlanName] = useState('Planificación Semanal');
  const [isEditing, setIsEditing] = useState(false);

  const handleOpenAdminModal = () => {
    if (!clients) return;
    const allFound: (ContentPlan & { clientName: string })[] = [];
    clients.forEach(client => {
      const data = localStorage.getItem(`ais_content_plans_${client.id}`);
      if (data) {
        try {
          const parsed = JSON.parse(data) as ContentPlan[];
          parsed.forEach(p => {
            if (p.status === 'En proceso') {
              allFound.push({ ...p, clientName: client.name });
            }
          });
        } catch(e) {}
      }
    });
    setAllProcessPlans(allFound.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    setIsAdminModalOpen(true);
  };

  const handleExportAdminPlans = () => {
    if (allProcessPlans.length === 0) {
      toast.error('No hay planificaciones en proceso');
      return;
    }
    
    const doc = new jsPDF();
    doc.text('Planificaciones Globales en Proceso', 14, 20);
    
    const tableData = allProcessPlans.map(plan => [
      plan.clientName,
      plan.name,
      new Date(plan.createdAt).toLocaleDateString(),
      plan.status || 'Pendiente',
      plan.contentIds.length.toString()
    ]);
    
    autoTable(doc, {
      startY: 30,
      head: [['Cliente', 'Planificación', 'Fecha', 'Estado', 'Contenidos']],
      body: tableData,
    });
    
    doc.save('Planificaciones_En_Proceso.pdf');
  };

  // Load from local storage
  const loadLocalPlans = () => {
    if (!clientId || clientId === 'all') {
      setPlans([]);
      return;
    }
    const data = localStorage.getItem(`ais_content_plans_${clientId}`);
    if (data) {
      try {
        const parsed = JSON.parse(data);
        setPlans(parsed.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      } catch(e) {
        setPlans([]);
      }
    } else {
      setPlans([]);
    }
  };

  useEffect(() => {
    loadLocalPlans();
  }, [clientId]);
  
  const saveLocalPlans = (newPlans: ContentPlan[]) => {
    localStorage.setItem(`ais_content_plans_${clientId}`, JSON.stringify(newPlans));
    setPlans(newPlans.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
  };

  const allContents = useMemo(() => {
    const contents: CalendarContent[] = [];
    campaigns.forEach(campaign => {
      campaign.sprints?.forEach(sprint => {
        sprint.weeks?.forEach(week => {
          week.contents?.forEach(content => {
            contents.push(content);
          });
        });
      });
    });
    return contents;
  }, [campaigns]);

  // Extract all eligible content ("Crudo" and "En Edición") from campaigns
  const eligibleContents = useMemo(() => {
    return allContents.filter(c => c.status !== 'Publicado' && c.status !== 'Hecho');
  }, [allContents]);

  // Auto-complete plan if all its contents are "Hecho" or "Publicado"
  useEffect(() => {
    if (plans.length === 0) return;
    
    let updated = false;
    const newPlans = plans.map(plan => {
      if (plan.status !== 'Completado' && plan.contentIds.length > 0) {
        const planContents = allContents.filter(c => plan.contentIds.includes(c.id));
        if (planContents.length === plan.contentIds.length && planContents.every(c => c.status === 'Hecho' || c.status === 'Publicado')) {
          updated = true;
          return { ...plan, status: 'Completado' as const };
        }
      }
      return plan;
    });

    if (updated) {
      saveLocalPlans(newPlans);
      // Also update selectedPlan if it's currently open
      if (selectedPlan && newPlans.find(p => p.id === selectedPlan.id)?.status === 'Completado') {
        setSelectedPlan(newPlans.find(p => p.id === selectedPlan.id) || null);
      }
    }
  }, [allContents, plans]);


  // Handle plan creation
  const handleCreate = async () => {
    if (selectedContentIds.length === 0) {
      toast.error('Selecciona al menos un contenido');
      return;
    }
    try {
      const newPlan: ContentPlan = {
        id: 'plan_' + Date.now() + Math.random().toString(36).substr(2, 9),
        clientId,
        name: planName,
        createdAt: new Date().toISOString(),
        contentIds: selectedContentIds,
        status: 'Pendiente'
      };
      console.log('Guardando plan local:', newPlan);
      saveLocalPlans([...plans, newPlan]);
      toast.success('Planificación guardada localmente');
      setIsCreateModalOpen(false);
      setSelectedContentIds([]);
      setPlanName('Planificación Semanal');
    } catch (e: any) {
      toast.error(`Error local: ${e.message || 'Error al crear la planificación'}`); console.error(e);
    }
  };

  // Handle plan update
  const handleUpdate = async () => {
    if (!selectedPlan) return;
    try {
      console.log('Actualizando plan local:', selectedPlan.id, planName, selectedContentIds);
      
      const updatedPlan = { ...selectedPlan, name: planName, contentIds: selectedContentIds };
      const updatedPlans = plans.map(p => p.id === selectedPlan.id ? updatedPlan : p);
      saveLocalPlans(updatedPlans);
      
      toast.success('Planificación actualizada');
      setIsEditing(false);
      setSelectedPlan(updatedPlan);
    } catch (e: any) {
      toast.error(`Error local: ${e.message || 'Error al actualizar'}`); console.error(e);
    }
  };

  const handleUpdateStatus = async (status: 'Pendiente' | 'En proceso' | 'Completado') => {
    if (!selectedPlan) return;
    try {
      const updatedPlan = { ...selectedPlan, status };
      const updatedPlans = plans.map(p => p.id === selectedPlan.id ? updatedPlan : p);
      saveLocalPlans(updatedPlans);
      setSelectedPlan(updatedPlan);
      toast.success(`Planificación marcada como: ${status}`);
    } catch (e: any) {
      toast.error('Error al actualizar estado');
    }
  };


  const handleDelete = async (id: string) => {
    if (!confirm('¿Estás seguro de borrar esta planificación?')) return;
    try {
      const updatedPlans = plans.filter(p => p.id !== id);
      saveLocalPlans(updatedPlans);
      toast.success('Planificación eliminada');
    } catch (e: any) {
      toast.error('Error al eliminar');
    }
  };

  const openViewModal = (plan: ContentPlan) => {
    setSelectedPlan(plan);
    setPlanName(plan.name);
    setSelectedContentIds(plan.contentIds);
    setIsViewModalOpen(true);
    setIsEditing(false);
  };

  const handleExport = () => {
    if (!selectedPlan) return;
    handleExportInternal(selectedPlan);
  };

  const handleExportInternal = (plan: ContentPlan) => {
    const doc = new jsPDF();
    doc.text(`Planificación: ${plan.name}`, 14, 20);
    
    const planContents = allContents.filter(c => plan.contentIds.includes(c.id));
    
    const tableData = planContents.map(c => [
      c.title,
      c.format,
      c.status
    ]);
    
    autoTable(doc, {
      startY: 30,
      head: [['Título', 'Formato', 'Estado']],
      body: tableData,
    });

    doc.save(`${plan.name}.pdf`);
  };

  const toggleContent = (id: string) => {
    if (selectedContentIds.includes(id)) {
      setSelectedContentIds(selectedContentIds.filter(i => i !== id));
    } else {
      setSelectedContentIds([...selectedContentIds, id]);
    }
  };

  const renderContentList = () => {
    // Show eligible contents PLUS any contents that are already selected (in case their status changed)
    const displayContents = isEditing 
      ? allContents.filter(c => eligibleContents.includes(c) || selectedContentIds.includes(c.id))
      : eligibleContents;

    if (displayContents.length === 0) {
      return <div className="text-center py-8 text-slate-500 text-sm">No hay contenido disponible.</div>;
    }

    return (
      <div className="space-y-2 max-h-[60vh] overflow-y-auto custom-scrollbar pr-2">
        {displayContents.map(content => (
          <div 
            key={content.id}
            onClick={() => (isCreateModalOpen || isEditing) && toggleContent(content.id)}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${(isCreateModalOpen || isEditing) ? 'cursor-pointer hover:border-blue-400' : ''} ${selectedContentIds.includes(content.id) ? 'bg-blue-50/50 border-blue-200' : 'bg-white border-slate-200'}`}
          >
            {(isCreateModalOpen || isEditing) && (
              <div className="flex-shrink-0">
                {selectedContentIds.includes(content.id) ? <CheckSquare className="text-blue-500" size={20} /> : <Square className="text-slate-300" size={20} />}
              </div>
            )}
            <div className="flex-1 overflow-hidden">
              <p className="text-sm font-bold text-slate-800 truncate">{content.title}</p>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{content.format}</span>
                <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${getStatusColor(content.status)}`}>
                  {content.status}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="bg-white rounded-[32px] md:rounded-[40px] border-2 border-slate-100 p-5 md:p-7 shadow-sm space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base md:text-lg font-black text-[#0F172A] uppercase tracking-tight italic">
            Planificación de Contenido
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Crea y gestiona tus planificaciones semanales
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleOpenAdminModal}
            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider italic transition-all shadow-sm cursor-pointer"
          >
            <Eye size={16} />
            En Proceso (Global)
          </button>
          <button
            type="button"
            onClick={() => {
              if (clientId === 'all' || !clientId) {
                toast.info('Selecciona una empresa específica arriba para crear una planificación');
                return;
              }
              setSelectedContentIds([]);
              setPlanName('Planificación Semanal');
              setIsCreateModalOpen(true);
            }}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider italic transition-all shadow-sm cursor-pointer"
          >
            <Plus size={16} />
            Nueva Planificación
          </button>
        </div>
      </div>

      {clientId === 'all' || !clientId ? (
        <div className="bg-slate-50/70 border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center flex flex-col items-center">
          <Calendar className="text-slate-300 mb-3" size={36} />
          <h4 className="text-sm font-black text-[#0F172A] mb-1 uppercase tracking-wider italic">Selecciona una marca</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            La planificación de contenidos se gestiona por cliente. Selecciona una cuenta específica para crear o ver sus planificaciones, o revisa las planificaciones en proceso globales arriba.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {plans.map(plan => (
            <div key={plan.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 flex-shrink-0">
                  <Calendar size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800">{plan.name}</h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      {new Date(plan.createdAt).toLocaleDateString()}
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                      {plan.contentIds.length} Contenidos
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${plan.status === 'En proceso' ? 'bg-yellow-100 text-yellow-600' : plan.status === 'Completado' ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-600'}`}>
                      {plan.status || 'Pendiente'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openViewModal(plan)}
                  className="flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  title="Visualizar"
                >
                  <Eye size={14} />
                  Ver Detalles
                </button>
                <button
                  onClick={() => {
                    setSelectedPlan(plan);
                    handleExportInternal(plan);
                  }}
                  className="flex items-center justify-center bg-emerald-50 hover:bg-emerald-100 text-emerald-600 p-2.5 rounded-xl transition-all cursor-pointer"
                  title="Exportar"
                >
                  <Download size={16} />
                </button>
                <button
                  onClick={() => handleDelete(plan.id)}
                  className="flex items-center justify-center bg-rose-50 hover:bg-rose-100 text-rose-500 p-2.5 rounded-xl transition-all cursor-pointer"
                  title="Borrar"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
          {plans.length === 0 && (
            <div className="bg-slate-50/70 border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center">
              <Calendar className="mx-auto text-slate-300 mb-3" size={36} />
              <h4 className="text-sm font-black text-slate-700 mb-1 uppercase italic">Sin planificaciones</h4>
              <p className="text-xs text-slate-500">Crea tu primera planificación seleccionando el contenido disponible para la cuenta.</p>
            </div>
          )}
        </div>
      )}
      {/* Create Modal */}
      <AnimatePresence>
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">Crear Planificación</h3>
                <button onClick={() => setIsCreateModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-2 bg-white rounded-full shadow-sm">
                  <X size={20} />
                </button>
              </div>
              <div className="p-6 flex-1 overflow-hidden flex flex-col">
                <div className="mb-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Nombre de la Planificación</label>
                  <input 
                    type="text" 
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:border-blue-500 outline-none transition-all"
                    placeholder="Ej. Planificación Semanal"
                  />
                </div>
                <div className="flex-1 flex flex-col overflow-hidden">
                  <label className="block text-xs font-bold text-slate-700 mb-3 uppercase tracking-wider">
                    Seleccionar Contenidos <span className="text-slate-400 font-normal">({eligibleContents.length} disponibles)</span>
                  </label>
                  {renderContentList()}
                </div>
              </div>
              <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-600">{selectedContentIds.length} seleccionados</span>
                <button 
                  onClick={handleCreate}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-blue-600/20"
                >
                  Guardar Planificación
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* View/Edit Modal */}
        {isViewModalOpen && selectedPlan && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-4">
                  <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                    {isEditing ? 'Editar Planificación' : selectedPlan.name}
                  </h3>
                  {!isEditing && (
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 bg-white px-3 py-1 rounded-full border border-slate-200">
                      {new Date(selectedPlan.createdAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <button onClick={() => setIsViewModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-2 bg-white rounded-full shadow-sm">
                  <X size={20} />
                </button>
              </div>
              
              <div className="p-6 flex-1 overflow-hidden flex flex-col">
                {isEditing && (
                  <div className="mb-4">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Nombre de la Planificación</label>
                    <input 
                      type="text" 
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:border-blue-500 outline-none transition-all"
                    />
                  </div>
                )}
                
                <div className="flex-1 flex flex-col overflow-hidden">
                  <div className="flex items-center justify-between mb-3">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      {isEditing ? 'Editar Contenidos' : 'Contenidos Incluidos'}
                    </label>
                    {!isEditing && (
                      <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded-lg">
                        {selectedPlan.contentIds.length} elementos
                      </span>
                    )}
                  </div>
                  
                  {isEditing ? (
                    renderContentList()
                  ) : (
                    <div className="space-y-2 max-h-[60vh] overflow-y-auto custom-scrollbar pr-2">
                      {allContents.filter(c => selectedPlan.contentIds.includes(c.id)).map(content => (
                        <div key={content.id} className="flex items-center gap-3 p-3 rounded-xl bg-white border border-slate-200">
                          <div className="flex-1 overflow-hidden">
                            <p className="text-sm font-bold text-slate-800 truncate">{content.title}</p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{content.format}</span>
                              <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${getStatusColor(content.status)}`}>
                                {content.status}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                      {selectedPlan.contentIds.length === 0 && (
                        <div className="text-center py-8 text-slate-500 text-sm">No hay contenidos en esta planificación.</div>
                      )}
                    </div>
                  )}
                </div>
              </div>
              
              <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
                {isEditing ? (
                  <>
                    <button 
                      onClick={() => {
                        setIsEditing(false);
                        setPlanName(selectedPlan.name);
                        setSelectedContentIds(selectedPlan.contentIds);
                      }}
                      className="text-slate-500 hover:text-slate-700 font-bold px-4 py-2"
                    >
                      Cancelar
                    </button>
                    <button 
                      onClick={handleUpdate}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-blue-600/20"
                    >
                      Guardar Cambios
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => handleUpdateStatus('Pendiente')}
                        className={`flex items-center gap-2 ${(!selectedPlan.status || selectedPlan.status === 'Pendiente') ? 'bg-slate-200 text-slate-700 ring-2 ring-slate-400' : 'bg-slate-100 hover:bg-slate-200 text-slate-600'} px-4 py-2.5 rounded-xl font-bold transition-all`}
                      >
                        Pendiente
                      </button>
                      <button 
                        onClick={() => handleUpdateStatus('En proceso')}
                        className={`flex items-center gap-2 ${selectedPlan.status === 'En proceso' ? 'bg-yellow-100 text-yellow-700 ring-2 ring-yellow-400' : 'bg-yellow-50 hover:bg-yellow-100 text-yellow-600'} px-4 py-2.5 rounded-xl font-bold transition-all`}
                      >
                        En proceso
                      </button>
                      <button 
                        onClick={() => handleUpdateStatus('Completado')}
                        className={`flex items-center gap-2 ${selectedPlan.status === 'Completado' ? 'bg-green-100 text-green-700 ring-2 ring-green-400' : 'bg-green-50 hover:bg-green-100 text-green-600'} px-4 py-2.5 rounded-xl font-bold transition-all`}
                      >
                        Completado
                      </button>
                      <button 
                        onClick={handleExport}
                        className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 px-4 py-2.5 rounded-xl font-bold transition-all ml-2"
                      >
                        <Download size={16} />
                        Exportar
                      </button>
                    </div>
                    <button 
                      onClick={() => setIsEditing(true)}
                      className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-slate-900/20"
                    >
                      <Edit2 size={16} />
                      Editar
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}

        {/* Admin Process Plans Modal */}
        {isAdminModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-4">
                  <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                    Planificaciones Globales (En Proceso)
                  </h3>
                  <span className="text-[10px] font-black uppercase tracking-widest text-blue-600 bg-blue-100 px-3 py-1 rounded-full border border-blue-200">
                    {allProcessPlans.length} En total
                  </span>
                </div>
                <button onClick={() => setIsAdminModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-2 bg-white rounded-full shadow-sm">
                  <X size={20} />
                </button>
              </div>
              
              <div className="p-6 flex-1 overflow-auto bg-slate-50/30">
                {allProcessPlans.length === 0 ? (
                  <div className="text-center py-12 text-slate-500">
                    <Calendar className="mx-auto h-12 w-12 text-slate-300 mb-3" />
                    <p className="font-medium text-slate-600">No hay planificaciones en proceso en este momento.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {allProcessPlans.map(plan => (
                      <div key={plan.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-black text-blue-600 uppercase tracking-widest">{plan.clientName}</span>
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                              {new Date(plan.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <h4 className="font-bold text-slate-800 text-sm mb-3">{plan.name}</h4>
                        </div>
                        <div className="flex items-center justify-between mt-2 pt-3 border-t border-slate-100">
                          <span className="text-xs font-medium text-slate-500">
                            {plan.contentIds.length} Contenidos
                          </span>
                          <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-600">
                            En proceso
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
              <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-end">
                <button 
                  onClick={handleExportAdminPlans}
                  disabled={allProcessPlans.length === 0}
                  className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 px-6 py-2.5 rounded-xl font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download size={16} />
                  Exportar Listado Completo
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
