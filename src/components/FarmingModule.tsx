import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import Papa from 'papaparse';
import { 
  Sprout, Search, Filter, Plus, Download, MessageSquare, Phone, Building, 
  Calendar, CheckCircle2, User, RefreshCw, Trash2, Edit3, ExternalLink, 
  Tag, Clock, Layers, Sparkles, ChevronRight, Share2, FileSpreadsheet, Send
} from 'lucide-react';
import { db } from '../services/firebase';
import { getDocSmart, getDocsSmart, invalidateFsCache, FS_TTL_STATIC, FS_TTL_OPERATIONAL } from '../services/firestoreCache';
import { collection, setDoc, doc, deleteDoc, writeBatch } from 'firebase/firestore';
import { WeeklyReport, AdCampaign, Property, User as UserType, ManualLead } from '../types';

export interface FarmingLeadItem extends ManualLead {
  id: string;
  clientId?: string;
  sourceReportRange?: string;
  sourceAdTitle?: string;
  sourceCampaignName?: string;
  status: 'Nuevo' | 'Contactado' | 'En Seguimiento' | 'Cita Programada' | 'Cerrado' | 'Descartado';
  createdAt: string;
}

interface FarmingModuleProps {
  currentUser: UserType | null;
  weeklyReports?: WeeklyReport[];
  campaigns?: AdCampaign[];
  properties?: Property[];
  activeClientId?: string | null;
}

export const FarmingModule: React.FC<FarmingModuleProps> = ({
  currentUser,
  weeklyReports = [],
  campaigns = [],
  properties = [],
  activeClientId
}) => {
  const [customFarmingLeads, setCustomFarmingLeads] = useState<FarmingLeadItem[]>([]);
  const [internalWeeklyReports, setInternalWeeklyReports] = useState<WeeklyReport[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedProperty, setSelectedProperty] = useState<string>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isImportCsvModalOpen, setIsImportCsvModalOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0 });
  const [editingLead, setEditingLead] = useState<FarmingLeadItem | null>(null);

  // Batch selection state
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [isConfirmDeleteModalOpen, setIsConfirmDeleteModalOpen] = useState(false);

  // Deleted lead IDs list to permanently exclude deleted report and custom leads
  const [deletedLeadIds, setDeletedLeadIds] = useState<string[]>(() => {
    const local = localStorage.getItem('deletedFarmingLeadIdsLocal');
    if (local) {
      try {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return [];
  });

  // Load deleted lead IDs once from Firestore (with IndexedDB cache)
  useEffect(() => {
    let isMounted = true;
    getDocSmart<{ ids?: string[] }>(doc(db, 'settings', 'deletedFarmingLeadIds'), 'settings_deletedFarmingLeadIds', { ttlMs: FS_TTL_STATIC })
      .then((data) => {
        if (!isMounted || !data) return;
        if (Array.isArray(data?.ids)) {
          setDeletedLeadIds(prev => {
            const combined = Array.from(new Set([...prev, ...data.ids!]));
            localStorage.setItem('deletedFarmingLeadIdsLocal', JSON.stringify(combined));
            return combined;
          });
        }
      })
      .catch((err) => console.warn('Firestore deletedFarmingLeadIds read error:', err));
    return () => { isMounted = false; };
  }, []);

  const addDeletedLeadIds = async (idsToAdd: string[]) => {
    const newDeleted = Array.from(new Set([...deletedLeadIds, ...idsToAdd]));
    setDeletedLeadIds(newDeleted);
    localStorage.setItem('deletedFarmingLeadIdsLocal', JSON.stringify(newDeleted));
    invalidateFsCache('settings_deletedFarmingLeadIds');
    await setDoc(doc(db, 'settings', 'deletedFarmingLeadIds'), { ids: newDeleted }, { merge: true })
      .catch(err => console.warn('Firestore set deleted ids error:', err));
  };

  // Form State
  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    property: '',
    observation: '',
    status: 'Nuevo' as FarmingLeadItem['status']
  });

  // Load weekly reports & custom farming leads once from Firestore (with IndexedDB cache)
  useEffect(() => {
    let isMounted = true;
    const loadLocalWeekly = () => {
      const local = localStorage.getItem('weeklyReportsLocal');
      if (local) {
        try {
          const parsed = JSON.parse(local);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
      }
      return [];
    };

    const loadLocal = () => {
      const local = localStorage.getItem('farmingLeadsLocal');
      if (local) {
        try {
          const parsed = JSON.parse(local);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
      }
      return [];
    };

    setInternalWeeklyReports(loadLocalWeekly());
    setCustomFarmingLeads(loadLocal());

    Promise.all([
      getDocsSmart<WeeklyReport>(collection(db, 'weeklyReports'), 'weeklyReports', { ttlMs: FS_TTL_OPERATIONAL }),
      getDocsSmart<FarmingLeadItem>(collection(db, 'farmingLeads'), 'farmingLeads', { ttlMs: FS_TTL_OPERATIONAL })
    ])
      .then(([reports, leads]) => {
        if (!isMounted) return;
        setInternalWeeklyReports(reports);

        setCustomFarmingLeads(prev => {
          const merged = [...leads];
          prev.forEach(p => {
            if (!merged.some(m => m.id === p.id)) merged.push(p);
          });
          localStorage.setItem('farmingLeadsLocal', JSON.stringify(merged));
          return merged;
        });
      })
      .catch((error) => {
        console.warn('Firestore FarmingModule fetch error, using local storage:', error);
      });

    return () => { isMounted = false; };
  }, []);

  // 2. Extract leads from Weekly Reports
  const reportLeads = useMemo(() => {
    const items: FarmingLeadItem[] = [];
    activeReports.forEach(report => {
      if (activeClientId && activeClientId !== 'all' && report.clientId !== activeClientId) {
        return;
      }
      const campaign = campaigns.find(c => c.id === report.campaignId);
      (report.creatives || []).forEach(creative => {
        (creative.manualLeads || []).forEach((lead, idx) => {
          const fullName = (lead.fullName || `${lead.firstName || ''} ${lead.lastName || ''}`).trim();
          if (fullName || lead.phone || lead.property || lead.observation) {
            items.push({
              id: `report-${report.id}-${creative.id}-${idx}`,
              fullName: fullName || 'Sin Nombre',
              phone: lead.phone || '',
              property: lead.property || '',
              observation: lead.observation || '',
              sourceReportRange: report.range,
              sourceAdTitle: creative.title,
              sourceCampaignName: campaign?.name,
              status: lead.status || 'Nuevo',
              createdAt: report.createdAt || new Date().toISOString()
            });
          }
        });
      });
    });
    return items;
  }, [activeReports, campaigns, activeClientId]);

  // Combine custom farming leads & report leads (deduplicating by ID or phone if needed)
  const allFarmingLeads = useMemo(() => {
    const map = new Map<string, FarmingLeadItem>();
    
    // First add report leads
    reportLeads.forEach(item => {
      map.set(item.id, item);
    });

    // Then override or add custom farming leads
    customFarmingLeads.forEach(item => {
      if (!activeClientId || activeClientId === 'all' || item.clientId === activeClientId) {
        map.set(item.id, item);
      }
    });

    return Array.from(map.values())
      .filter(item => !deletedLeadIds.includes(item.id))
      .filter(item => {
        if (!activeClientId || activeClientId === 'all') return true;
        return item.clientId === activeClientId;
      })
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }, [reportLeads, customFarmingLeads, deletedLeadIds, activeClientId]);

  // Filtered Leads
  const filteredLeads = useMemo(() => {
    return allFarmingLeads.filter(lead => {
      const q = searchTerm.toLowerCase();
      const matchesSearch = 
        (lead.fullName || '').toLowerCase().includes(q) ||
        (lead.phone || '').toLowerCase().includes(q) ||
        (lead.property || '').toLowerCase().includes(q) ||
        (lead.observation || '').toLowerCase().includes(q) ||
        (lead.sourceAdTitle || '').toLowerCase().includes(q);

      const matchesStatus = selectedStatus === 'all' || lead.status === selectedStatus;
      const matchesProperty = selectedProperty === 'all' || (lead.property || '').toLowerCase().includes(selectedProperty.toLowerCase());

      return matchesSearch && matchesStatus && matchesProperty;
    });
  }, [allFarmingLeads, searchTerm, selectedStatus, selectedProperty]);

  // Selection helpers
  const isAllSelected = useMemo(() => {
    return filteredLeads.length > 0 && filteredLeads.every(l => selectedLeadIds.includes(l.id));
  }, [filteredLeads, selectedLeadIds]);

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedLeadIds([]);
    } else {
      setSelectedLeadIds(filteredLeads.map(l => l.id));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedLeadIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleConfirmBatchDelete = async () => {
    if (selectedLeadIds.length === 0) return;

    try {
      // Add selected IDs to deleted list
      await addDeletedLeadIds(selectedLeadIds);

      // Delete custom leads from local state & localStorage
      const updatedCustom = customFarmingLeads.filter(l => !selectedLeadIds.includes(l.id));
      setCustomFarmingLeads(updatedCustom);
      localStorage.setItem('farmingLeadsLocal', JSON.stringify(updatedCustom));

      // Delete custom leads from Firestore in chunks via writeBatch
      for (let i = 0; i < selectedLeadIds.length; i += 400) {
        const batch = writeBatch(db);
        selectedLeadIds.slice(i, i + 400).forEach(id => batch.delete(doc(db, 'farmingLeads', id)));
        await batch.commit().catch(err => console.warn('Firestore delete err:', err));
      }
      invalidateFsCache('farmingLeads');

      toast.success(`Se han eliminado ${selectedLeadIds.length} contactos de Farming correctamente`);
      setSelectedLeadIds([]);
      setIsConfirmDeleteModalOpen(false);
    } catch (error) {
      console.error('Error al borrar lote de leads:', error);
      toast.error('Ocurrió un error al intentar eliminar los contactos seleccionados.');
    }
  };

  // Status counters
  const kpis = useMemo(() => {
    const total = allFarmingLeads.length;
    const nuevos = allFarmingLeads.filter(l => l.status === 'Nuevo').length;
    const contactados = allFarmingLeads.filter(l => l.status === 'Contactado' || l.status === 'En Seguimiento').length;
    const citas = allFarmingLeads.filter(l => l.status === 'Cita Programada').length;
    const cerrados = allFarmingLeads.filter(l => l.status === 'Cerrado').length;
    return { total, nuevos, contactados, citas, cerrados };
  }, [allFarmingLeads]);

  // Handle Save / Edit Lead
  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName.trim() && !formData.phone.trim()) {
      toast.error('Por favor ingresa al menos un Nombre o Número de Teléfono');
      return;
    }

    const leadId = editingLead ? editingLead.id : `farm-${Date.now()}`;
    const newLead: FarmingLeadItem = {
      id: leadId,
      clientId: activeClientId || '',
      fullName: formData.fullName.trim(),
      phone: formData.phone.trim(),
      property: formData.property.trim(),
      observation: formData.observation.trim(),
      status: formData.status,
      createdAt: editingLead ? editingLead.createdAt : new Date().toISOString()
    };

    const updated = customFarmingLeads.filter(l => l.id !== leadId);
    updated.unshift(newLead);
    setCustomFarmingLeads(updated);
    localStorage.setItem('farmingLeadsLocal', JSON.stringify(updated));

    await setDoc(doc(db, 'farmingLeads', leadId), newLead, { merge: true })
      .catch(err => console.warn('Firestore update failed, saved locally:', err));
    invalidateFsCache('farmingLeads');

    toast.success(editingLead ? 'Lead actualizado en Farming' : 'Nuevo lead agregado a Farming');
    setIsAddModalOpen(false);
    setEditingLead(null);
    setFormData({ fullName: '', phone: '', property: '', observation: '', status: 'Nuevo' });
  };

  const handleUpdateStatus = async (lead: FarmingLeadItem, newStatus: FarmingLeadItem['status']) => {
    const updatedLead = { ...lead, status: newStatus };
    const updated = customFarmingLeads.filter(l => l.id !== lead.id);
    updated.unshift(updatedLead);
    setCustomFarmingLeads(updated);
    localStorage.setItem('farmingLeadsLocal', JSON.stringify(updated));

    await setDoc(doc(db, 'farmingLeads', lead.id), updatedLead, { merge: true })
      .catch(err => console.warn('Firestore update failed, saved locally:', err));
    invalidateFsCache('farmingLeads');

    toast.success(`Estado de ${lead.fullName} cambiado a ${newStatus}`);
  };

  const handleDeleteLead = async (leadId: string) => {
    if (!window.confirm('¿Estás seguro de eliminar este lead de Farming?')) return;
    
    await addDeletedLeadIds([leadId]);

    const updated = customFarmingLeads.filter(l => l.id !== leadId);
    setCustomFarmingLeads(updated);
    localStorage.setItem('farmingLeadsLocal', JSON.stringify(updated));

    await deleteDoc(doc(db, 'farmingLeads', leadId))
      .catch(err => console.warn('Firestore delete failed, removed locally:', err));
    invalidateFsCache('farmingLeads');

    toast.success('Lead eliminado de Farming');
  };

  const handleDeleteAllLeads = async () => {
    if (allFarmingLeads.length === 0) {
      toast.info('No hay contactos para eliminar.');
      return;
    }

    const confirmFirst = window.confirm(
      `⚠️ ¿ESTÁS SEGURO? Vas a eliminar los ${allFarmingLeads.length} contactos de la base de datos de Farming. Esta acción no se puede deshacer.`
    );
    if (!confirmFirst) return;

    try {
      const allIds = allFarmingLeads.map(l => l.id);
      await addDeletedLeadIds(allIds);

      // Clear custom farming leads in state and localStorage
      const previousCustom = [...customFarmingLeads];
      setCustomFarmingLeads([]);
      localStorage.setItem('farmingLeadsLocal', JSON.stringify([]));

      // Delete custom leads from Firestore in batch chunks
      for (let i = 0; i < previousCustom.length; i += 400) {
        const batch = writeBatch(db);
        previousCustom.slice(i, i + 400).forEach(l => batch.delete(doc(db, 'farmingLeads', l.id)));
        await batch.commit().catch(err => console.warn('Err deleting lead batch:', err));
      }
      invalidateFsCache('farmingLeads');

      toast.success('Todos los contactos de Farming han sido eliminados correctamente.');
    } catch (error) {
      console.error('Error al eliminar todos los leads:', error);
      toast.error('Ocurrió un error al intentar eliminar los contactos.');
    }
  };

  const handleExportCSV = () => {
    let csv = 'Nombre y Apellido,Telefono,Propiedad Interesada,Respuesta Formulario / Observacion,Origen Anuncio,Gestion,Estado,Fecha\n';
    filteredLeads.forEach(l => {
      csv += `"${l.fullName}","${l.phone}","${l.property || ''}","${(l.observation || '').replace(/"/g, '""')}","${l.sourceAdTitle || 'Directo'}","${l.sourceReportRange || 'Farming Directo'}","${l.status}","${new Date(l.createdAt).toLocaleDateString()}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `farming_database_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: 'greedy',
      delimiter: "", // auto-detect comma, semicolon, tab, pipe
      quoteChar: '"',
      transformHeader: (header: string) => header.replace(/^[\uFEFF\s"']+/, '').replace(/[\uFEFF\s"']+$/, '').trim(),
      complete: async (results: any) => {
        const data = (results.data as any[]) || [];
        if (data.length === 0) {
          toast.error('El archivo CSV está vacío o no se pudo leer.');
          return;
        }

        const newLeads: FarmingLeadItem[] = [];
        const nowIso = new Date().toISOString();

        data.forEach((row, idx) => {
          const rowKeys = Object.keys(row);
          if (rowKeys.length === 0) return;

          const findValByKeywords = (possibleKeys: string[]) => {
            for (const k of possibleKeys) {
              const found = rowKeys.find(rk => rk.toLowerCase().includes(k));
              if (found && row[found] !== undefined && row[found] !== null) {
                const val = String(row[found]).trim();
                if (val && val !== '-') return val;
              }
            }
            return '';
          };

          const dateVal = findValByKeywords(['fecha', 'date', 'ingreso']) || (rowKeys[0] ? String(row[rowKeys[0]] ?? row[0]).trim() : '');
          const nameVal = findValByKeywords(['nombre', 'name', 'full_name', 'cliente', 'contacto']) || (rowKeys[1] ? String(row[rowKeys[1]] ?? row[1]).trim() : '');
          const phoneVal = findValByKeywords(['numero', 'número', 'telefono', 'phone', 'whatsapp', 'cel', 'tel']) || (rowKeys[2] ? String(row[rowKeys[2]] ?? row[2]).trim() : '');
          const adSetVal = findValByKeywords(['conjunto', 'anuncio', 'ad_set', 'campaign', 'fuente', 'campaña']) || (rowKeys[3] ? String(row[rowKeys[3]] ?? row[3]).trim() : 'Farming Directo');

          // Skip rows without name and phone
          if (!nameVal && !phoneVal) {
            return;
          }

          const dynamicObservations: string[] = [];
          const fixedKeywords = ['fecha', 'date', 'ingreso', 'nombre', 'name', 'numero', 'número', 'telefono', 'phone', 'whatsapp', 'cel', 'tel', 'conjunto', 'anuncio', 'ad_set', 'campaign', 'fuente', 'campaña'];

          rowKeys.forEach((rk, rkIdx) => {
            if (rkIdx < 4) return;
            const lowerRk = rk.toLowerCase();
            const isFixed = fixedKeywords.some(fk => lowerRk.includes(fk));
            if (!isFixed) {
              const val = row[rk];
              if (val !== undefined && val !== null) {
                const strVal = String(val).trim();
                if (strVal && strVal !== '-' && strVal !== 'null' && strVal !== 'undefined') {
                  dynamicObservations.push(`• ${rk}: ${strVal}`);
                }
              }
            }
          });

          const observation = dynamicObservations.join('\n');
          const leadId = `farm-csv-${Date.now()}-${Math.random().toString(36).substring(2, 7)}-${idx}`;
          const createdAt = dateVal ? (isNaN(Date.parse(dateVal)) ? nowIso : new Date(dateVal).toISOString()) : nowIso;

          newLeads.push({
            id: leadId,
            clientId: activeClientId || '',
            fullName: nameVal || 'Sin Nombre',
            phone: phoneVal || '',
            property: adSetVal || '',
            observation: observation,
            sourceAdTitle: adSetVal || 'Campaña',
            status: 'Nuevo',
            createdAt: createdAt
          });
        });

        if (newLeads.length > 0) {
          const updated = [...newLeads, ...customFarmingLeads];
          setCustomFarmingLeads(updated);
          localStorage.setItem('farmingLeadsLocal', JSON.stringify(updated));

          for (let i = 0; i < newLeads.length; i += 400) {
            const batch = writeBatch(db);
            newLeads.slice(i, i + 400).forEach(l => batch.set(doc(db, 'farmingLeads', l.id), l, { merge: true }));
            await batch.commit().catch(err => console.warn('Firestore err:', err));
          }
          invalidateFsCache('farmingLeads');

          toast.success(`¡Se importaron ${newLeads.length} contactos correctamente desde el CSV!`);
          setIsImportCsvModalOpen(false);
        } else {
          toast.error('No se pudieron procesar leads válidos del archivo CSV. Revisa que el archivo tenga datos y el formato correcto.');
        }
      },
      error: (err: any) => {
        console.error('CSV parse error:', err);
        toast.error('Error al parsear el archivo CSV.');
      }
    });
  };

  const getStatusBadge = (status: FarmingLeadItem['status']) => {
    switch (status) {
      case 'Nuevo':
        return <span className="px-2.5 py-1 bg-sky-100 text-sky-800 rounded-full text-[10px] font-black uppercase tracking-wider">Nuevo</span>;
      case 'Contactado':
        return <span className="px-2.5 py-1 bg-amber-100 text-amber-800 rounded-full text-[10px] font-black uppercase tracking-wider">Contactado</span>;
      case 'En Seguimiento':
        return <span className="px-2.5 py-1 bg-indigo-100 text-indigo-800 rounded-full text-[10px] font-black uppercase tracking-wider">En Seguimiento</span>;
      case 'Cita Programada':
        return <span className="px-2.5 py-1 bg-purple-100 text-purple-800 rounded-full text-[10px] font-black uppercase tracking-wider">Cita Programada</span>;
      case 'Cerrado':
        return <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-black uppercase tracking-wider">Cerrado</span>;
      case 'Descartado':
        return <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-full text-[10px] font-black uppercase tracking-wider">Descartado</span>;
      default:
        return <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-full text-[10px] font-black uppercase tracking-wider">{status}</span>;
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="bg-white rounded-[32px] p-8 border border-slate-200 shadow-xs">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-3 bg-emerald-100 text-emerald-700 rounded-2xl">
                <Sprout size={24} />
              </div>
              <div>
                <h2 className="text-3xl font-black text-[#0F172A] tracking-tighter uppercase italic">Farming</h2>
                <span className="text-xs font-black uppercase tracking-widest text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full">Base de Datos de Anuncios</span>
              </div>
            </div>
            <p className="text-sm font-medium text-slate-500 mt-2">
              Base de datos centralizada de clientes captados a través de formularios de pauta publicitaria e informes semanales.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => setIsImportCsvModalOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-md shadow-emerald-100 flex items-center gap-2"
            >
              <FileSpreadsheet size={15} />
              Importar CSV
            </button>
            <button
              onClick={handleExportCSV}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-6 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2"
            >
              <FileSpreadsheet size={15} />
              Exportar CSV
            </button>
            <button
              onClick={() => {
                setEditingLead(null);
                setFormData({ fullName: '', phone: '', property: '', observation: '', status: 'Nuevo' });
                setIsAddModalOpen(true);
              }}
              className="bg-[#0F172A] hover:bg-black text-white px-7 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg shadow-slate-200 flex items-center gap-2"
            >
              <Plus size={16} />
              Nuevo Lead Farming
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Total Leads Farming</div>
          <div className="text-2xl font-black text-slate-900">{kpis.total}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-widest text-sky-600 mb-1">Nuevos Ingresos</div>
          <div className="text-2xl font-black text-sky-700">{kpis.nuevos}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-widest text-indigo-600 mb-1">En Seguimiento</div>
          <div className="text-2xl font-black text-indigo-700">{kpis.contactados}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-widest text-purple-600 mb-1">Citas Programadas</div>
          <div className="text-2xl font-black text-purple-700">{kpis.citas}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs col-span-2 md:col-span-1">
          <div className="text-[10px] font-black uppercase tracking-widest text-emerald-600 mb-1">Cerrados / Convertidos</div>
          <div className="text-2xl font-black text-emerald-700">{kpis.cerrados}</div>
        </div>
      </div>

      {/* Filters & Controls */}
      <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3.5 top-3.5 text-slate-400" size={16} />
          <input
            type="text"
            placeholder="Buscar por Nombre, Teléfono, Propiedad u Observación..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="pl-10 pr-4 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 w-full font-semibold"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
            <Filter size={14} className="text-slate-400" />
            <span>Estado:</span>
            <select
              value={selectedStatus}
              onChange={e => setSelectedStatus(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-bold rounded-xl px-3 py-2 outline-none focus:border-indigo-500"
            >
              <option value="all">Todos los estados</option>
              <option value="Nuevo">Nuevo</option>
              <option value="Contactado">Contactado</option>
              <option value="En Seguimiento">En Seguimiento</option>
              <option value="Cita Programada">Cita Programada</option>
              <option value="Cerrado">Cerrado</option>
              <option value="Descartado">Descartado</option>
            </select>
          </div>
        </div>
      </div>

      {/* Batch Action Bar */}
      {selectedLeadIds.length > 0 && (
        <div className="bg-[#0F172A] text-white p-4 rounded-2xl flex flex-wrap items-center justify-between gap-4 shadow-xl border border-slate-800 animate-in fade-in">
          <div className="flex items-center gap-3">
            <span className="bg-indigo-600 text-white px-3 py-1 rounded-full text-xs font-black tracking-wider uppercase">
              {selectedLeadIds.length} {selectedLeadIds.length === 1 ? 'Seleccionado' : 'Seleccionados'}
            </span>
            <span className="text-xs font-bold text-slate-300">
              Gestión en lote disponible para la selección actual
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsConfirmDeleteModalOpen(true)}
              className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all shadow-md shadow-rose-900/20"
            >
              <Trash2 size={14} /> Eliminar Seleccionados ({selectedLeadIds.length})
            </button>
            <button
              onClick={() => setSelectedLeadIds([])}
              className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-2 rounded-xl text-xs font-bold transition-all"
            >
              Desmarcar Todos
            </button>
          </div>
        </div>
      )}

      {/* Table of Farming Leads */}
      <div className="bg-white rounded-[32px] border border-slate-200 overflow-hidden shadow-xs">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
          <h3 className="text-lg font-black text-[#0F172A] uppercase italic">Base de Datos Farming ({filteredLeads.length})</h3>
        </div>

        {filteredLeads.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <Sprout size={36} className="mx-auto text-slate-300" />
            <p className="font-bold text-slate-600">No se encontraron leads de farming con los filtros actuales.</p>
            <p className="text-xs">Los leads ingresados en la Gestión Semanal de Anuncios o agregados manualmente aparecerán aquí.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase tracking-widest">
                  <th className="px-4 py-4 w-12 text-center">
                    <input 
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={handleToggleSelectAll}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      title={isAllSelected ? "Desmarcar todos" : "Seleccionar todos los leads visibles"}
                    />
                  </th>
                  <th className="px-6 py-4">Nombre y Apellido</th>
                  <th className="px-6 py-4">Teléfono / WhatsApp</th>
                  <th className="px-6 py-4">Propiedad Interesada</th>
                  <th className="px-6 py-4">Respuesta Formulario / Observaciones</th>
                  <th className="px-6 py-4">Origen Anuncio</th>
                  <th className="px-6 py-4">Estado</th>
                  <th className="px-6 py-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredLeads.map(lead => {
                  const cleanPhone = lead.phone ? lead.phone.replace(/[^0-9]/g, '') : '';
                  const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : null;

                  return (
                    <tr key={lead.id} className={`hover:bg-slate-50/80 transition-colors ${selectedLeadIds.includes(lead.id) ? 'bg-indigo-50/40' : ''}`}>
                      <td className="px-4 py-4 text-center">
                        <input 
                          type="checkbox"
                          checked={selectedLeadIds.includes(lead.id)}
                          onChange={() => handleToggleSelectOne(lead.id)}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                      </td>
                      <td className="px-6 py-4 font-black text-slate-900 text-sm">
                        {lead.fullName}
                      </td>
                      <td className="px-6 py-4">
                        {lead.phone ? (
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-700">{lead.phone}</span>
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 rounded-md transition-colors"
                                title="Abrir WhatsApp"
                              >
                                <Send size={12} />
                              </a>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300 italic">Sin teléfono</span>
                        )}
                      </td>
                      <td className="px-6 py-4 font-bold text-indigo-700">
                        {lead.property ? (
                          <span className="bg-indigo-50 text-indigo-800 px-2.5 py-1 rounded-lg border border-indigo-100 inline-block">
                            <Building size={11} className="inline mr-1 text-indigo-500" />
                            {lead.property}
                          </span>
                        ) : (
                          <span className="text-slate-300 italic">No especificada</span>
                        )}
                      </td>
                      <td className="px-6 py-4 max-w-xs">
                        {lead.observation ? (
                          <div className="bg-slate-50 p-2 rounded-xl text-slate-700 text-xs italic border border-slate-100 truncate" title={lead.observation}>
                            "{lead.observation}"
                          </div>
                        ) : (
                          <span className="text-slate-300 italic">Sin observaciones</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-[10px]">
                        {lead.sourceAdTitle ? (
                          <div>
                            <div className="font-black text-slate-800 uppercase italic truncate max-w-[150px]" title={lead.sourceAdTitle}>
                              {lead.sourceAdTitle}
                            </div>
                            {lead.sourceReportRange && (
                              <div className="text-slate-400 font-bold">{lead.sourceReportRange}</div>
                            )}
                          </div>
                        ) : (
                          <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-black uppercase text-[9px]">Ingreso Directo</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <select
                          value={lead.status}
                          onChange={e => handleUpdateStatus(lead, e.target.value as FarmingLeadItem['status'])}
                          className="bg-slate-50 border border-slate-200 text-[10px] font-black rounded-lg px-2 py-1 outline-none focus:border-indigo-500"
                        >
                          <option value="Nuevo">Nuevo</option>
                          <option value="Contactado">Contactado</option>
                          <option value="En Seguimiento">En Seguimiento</option>
                          <option value="Cita Programada">Cita Programada</option>
                          <option value="Cerrado">Cerrado</option>
                          <option value="Descartado">Descartado</option>
                        </select>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setEditingLead(lead);
                              setFormData({
                                fullName: lead.fullName,
                                phone: lead.phone,
                                property: lead.property || '',
                                observation: lead.observation || '',
                                status: lead.status
                              });
                              setIsAddModalOpen(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 transition-colors"
                            title="Editar Lead"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteLead(lead.id)}
                            className="p-1.5 text-slate-300 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                            title="Eliminar Lead"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Add / Edit Farming Lead */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="p-6 bg-[#0F172A] text-white flex justify-between items-center">
              <div className="flex items-center gap-3">
                <Sprout size={20} className="text-emerald-400" />
                <h3 className="text-lg font-black uppercase italic">
                  {editingLead ? 'Editar Lead Farming' : 'Nuevo Lead de Farming'}
                </h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-white font-black text-xl"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveLead} className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-wider">
                  Nombre y Apellido *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Juan Pérez"
                  value={formData.fullName}
                  onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-wider">
                  Número de Teléfono / WhatsApp *
                </label>
                <input
                  type="text"
                  placeholder="Ej: +54 9 11 1234 5678"
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-wider">
                  Propiedad Interesada
                </label>
                <input
                  type="text"
                  placeholder="Ej: Departamento Las Piedras - Piso 3"
                  value={formData.property}
                  onChange={e => setFormData({ ...formData, property: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-indigo-700 outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-wider">
                  Respuesta del Formulario / Observaciones
                </label>
                <textarea
                  rows={3}
                  placeholder="Escribe lo que respondió en el formulario del anuncio o cualquier nota relevante..."
                  value={formData.observation}
                  onChange={e => setFormData({ ...formData, observation: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-500 mb-1.5 tracking-wider">
                  Estado
                </label>
                <select
                  value={formData.status}
                  onChange={e => setFormData({ ...formData, status: e.target.value as FarmingLeadItem['status'] })}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-indigo-600"
                >
                  <option value="Nuevo">Nuevo</option>
                  <option value="Contactado">Contactado</option>
                  <option value="En Seguimiento">En Seguimiento</option>
                  <option value="Cita Programada">Cita Programada</option>
                  <option value="Cerrado">Cerrado</option>
                  <option value="Descartado">Descartado</option>
                </select>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-5 py-2.5 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-emerald-100"
                >
                  {editingLead ? 'Guardar Cambios' : 'Crear Lead Farming'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Delete Confirmation Modal */}
      {isConfirmDeleteModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-6 bg-rose-600 text-white flex justify-between items-center">
              <div className="flex items-center gap-3">
                <Trash2 size={22} className="text-rose-100" />
                <h3 className="text-lg font-black uppercase italic">
                  Confirmar Eliminación
                </h3>
              </div>
              <button
                onClick={() => setIsConfirmDeleteModalOpen(false)}
                className="text-rose-200 hover:text-white font-black text-xl"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl text-rose-900 text-xs font-bold space-y-1.5">
                <p className="text-sm font-black text-rose-700 flex items-center gap-1.5">
                  <Trash2 size={16} /> ¡Acción Irreversible!
                </p>
                <p>
                  Vas a eliminar permanentemente <strong className="text-rose-950 underline font-black">{selectedLeadIds.length} contactos</strong> seleccionados de la base de datos de Farming.
                </p>
                <p className="text-[11px] text-rose-600 italic">
                  Estos clientes serán removidos de tu listado activo.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsConfirmDeleteModalOpen(false)}
                  className="px-5 py-2.5 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmBatchDelete}
                  className="bg-rose-600 hover:bg-rose-700 text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-rose-200 flex items-center gap-2"
                >
                  <Trash2 size={14} /> Eliminar {selectedLeadIds.length} Leads
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import CSV Modal */}
      {isImportCsvModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-6 bg-emerald-600 text-white flex justify-between items-center">
              <div className="flex items-center gap-3">
                <FileSpreadsheet size={22} className="text-emerald-100" />
                <h3 className="text-lg font-black uppercase italic">
                  Importar Leads a Farming (CSV)
                </h3>
              </div>
              <button
                onClick={() => setIsImportCsvModalOpen(false)}
                className="text-emerald-200 hover:text-white font-black text-xl"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-900 text-xs font-bold space-y-2">
                <p className="font-black text-emerald-800 uppercase tracking-wide">Formato requerido:</p>
                <p>Las primeras 4 columnas deben ser obligatoriamente:</p>
                <div className="bg-white p-2 rounded-xl border border-emerald-200 font-mono text-[11px] text-emerald-950 font-bold">
                  Fecha de Ingreso, Nombre, Número, Conjunto de Anuncios
                </div>
                <p className="text-[11px] text-emerald-700 italic">
                  Todas las columnas siguientes (preguntas del formulario) se combinarán automáticamente en las observaciones y comentarios del contacto.
                </p>
              </div>

              {isImporting ? (
                <div className="py-12 text-center space-y-4">
                  <div className="w-12 h-12 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
                  <div className="space-y-1">
                    <p className="text-sm font-black text-slate-800 uppercase italic">
                      Guardando contactos en Farming...
                    </p>
                    {importProgress.total > 0 && (
                      <p className="text-xs font-bold text-emerald-600">
                        Procesando {importProgress.current} de {importProgress.total} contactos
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
                      Seleccionar archivo CSV
                    </label>
                    <input
                      type="file"
                      accept=".csv, application/vnd.ms-excel, text/csv"
                      onChange={handleFileUpload}
                      className="w-full text-xs text-slate-500 file:mr-4 file:py-3 file:px-6 file:rounded-xl file:border-0 file:text-xs file:font-black file:uppercase file:tracking-wider file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer border border-slate-200 rounded-2xl p-2 bg-slate-50"
                    />
                  </div>

                  <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsImportCsvModalOpen(false)}
                      className="px-5 py-2.5 text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
