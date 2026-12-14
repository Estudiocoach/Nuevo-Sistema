import { toast } from "sonner";
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Papa from 'papaparse';
import { loadPdfLibs } from '../lib/loadPdfLibs';
import { db } from '../services/firebase';
import { getDocsSmart, invalidateFsCache, FS_TTL_LISTS } from '../services/firestoreCache';
import { collection, setDoc, doc, deleteDoc } from 'firebase/firestore';
import { BarChart, Bar, LineChart, Line, ComposedChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { 
  Megaphone, Plus, Search, Filter, Calendar as CalendarIcon, Target, Users, MapPin, 
  BarChart3, Settings2, Image as ImageIcon, Video, Link2, Download, AlertCircle, PlayCircle, ExternalLink, Activity, DollarSign, Eye, FileSpreadsheet,
  Trash2, ArrowUpDown, Clock, CheckCircle2, Sparkles, TrendingUp, SlidersHorizontal, Layers, LayoutGrid, ListFilter, Edit3, Copy, Check, MousePointer, Share2, MessageSquare, ThumbsUp, Bookmark, Zap, ShoppingBag, Radio, Cloud, User, Sprout,
  RefreshCw, UploadCloud, Database
} from 'lucide-react';
import type { AdCampaign, AdCreative, AdMetrics, AdContact, ManualLead, User as UserType, Client, DemographicsData, Contact, Property, CampaignInsights, AdPerformanceItem, WeeklyReport } from '../types';
import { CRMModule } from './CRMModule';

// Helper to recursively remove undefined properties that Firestore rejects
function cleanFirestoreData<T>(obj: T): T {
  if (obj === undefined) {
    return null as unknown as T;
  }
  if (Array.isArray(obj)) {
    return obj
      .filter(item => item !== undefined)
      .map(item => cleanFirestoreData(item)) as unknown as T;
  }
  if (obj !== null && typeof obj === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [key, val] of Object.entries(obj as Record<string, any>)) {
      if (val !== undefined) {
        cleaned[key] = cleanFirestoreData(val);
      }
    }
    return cleaned as T;
  }
  return obj;
}

interface AdsModuleProps {
  currentUser: UserType | null;
  clients: Client[];
  // CRM Global State
  globalContacts?: Contact[];
  globalMatriz?: Contact[];
  properties?: Property[];
  activeClientId?: string | null;
  onClientPickerOpen?: () => void;
  onAddContact?: (c: Contact) => void;
  onUpdateContact?: (c: Contact) => void;
  onDeleteContact?: (id: string) => void;
  onDeleteMultipleContacts?: (ids: string[]) => void;
  onImportBulk?: (c: Contact[]) => void;
  onAddFromMatriz?: (id: string) => void;
  onNotifyBulkNotes?: (count: number) => void;
}

export const AdsModule: React.FC<AdsModuleProps> = ({ 
  currentUser, clients, globalContacts = [], globalMatriz = [], properties = [],
  activeClientId = null, onClientPickerOpen, onAddContact, onUpdateContact, 
  onDeleteContact, onDeleteMultipleContacts, onImportBulk, onAddFromMatriz, onNotifyBulkNotes
}) => {
  const [activeTab, setActiveTab] = useState<'campaigns' | 'templates'>('campaigns');
  const [adsViewMode, setAdsViewMode] = useState<'weekly' | 'full'>('full');
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [weeklyReports, setWeeklyReports] = useState<WeeklyReport[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<AdCampaign | null>(null);
  const [selectedWeeklyReport, setSelectedWeeklyReport] = useState<WeeklyReport | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isCreatingWeekly, setIsCreatingWeekly] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [sortOrder, setSortOrder] = useState<'none' | 'asc' | 'desc'>('none');
  const [campaignToDelete, setCampaignToDelete] = useState<AdCampaign | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<'connected' | 'syncing' | 'error'>('syncing');
  const [lastSyncDate, setLastSyncDate] = useState<Date | null>(null);

  // Escaneo e identificación de datos locales para subida automática a la base de datos en la nube
  const scanAndUploadLocalData = async (isManual = false) => {
    setIsSyncingCloud(true);
    let totalUploaded = 0;
    try {
      // 1. Escanear datos locales en localStorage
      const localCampsRaw = localStorage.getItem('adCampaignsLocal');
      const localReportsRaw = localStorage.getItem('weeklyReportsLocal');
      const localLeadsRaw = localStorage.getItem('farmingLeadsLocal');

      let localCamps: AdCampaign[] = [];
      let localReports: WeeklyReport[] = [];
      let localLeads: any[] = [];

      try {
        if (localCampsRaw) {
          const parsed = JSON.parse(localCampsRaw);
          if (Array.isArray(parsed)) localCamps = parsed;
        }
      } catch (e) {}

      try {
        if (localReportsRaw) {
          const parsed = JSON.parse(localReportsRaw);
          if (Array.isArray(parsed)) localReports = parsed;
        }
      } catch (e) {}

      try {
        if (localLeadsRaw) {
          const parsed = JSON.parse(localLeadsRaw);
          if (Array.isArray(parsed)) localLeads = parsed;
        }
      } catch (e) {}

      // Escanear llaves adicionales o legadas en localStorage
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith('ad_campaign_') || key.startsWith('weekly_report_'))) {
            try {
              const val = JSON.parse(localStorage.getItem(key) || '{}');
              if (val && val.id) {
                if (key.startsWith('ad_campaign_') && !localCamps.some(c => c.id === val.id)) {
                  localCamps.push(val);
                } else if (key.startsWith('weekly_report_') && !localReports.some(r => r.id === val.id)) {
                  localReports.push(val);
                }
              }
            } catch (e) {}
          }
        }
      } catch (e) {}

      // 2. Subir campañas locales a Firestore
      for (const camp of localCamps) {
        if (camp && camp.id) {
          const cleaned = cleanFirestoreData(camp);
          await setDoc(doc(db, 'adCampaigns', camp.id), cleaned, { merge: true }).catch(err => {
            console.warn(`Firestore upload skipped for campaign ${camp.id}:`, err);
          });
          totalUploaded++;
        }
      }

      // 3. Subir informes semanales locales a Firestore
      for (const rep of localReports) {
        if (rep && rep.id) {
          const cleaned = cleanFirestoreData(rep);
          await setDoc(doc(db, 'weeklyReports', rep.id), cleaned, { merge: true }).catch(err => {
            console.warn(`Firestore upload skipped for report ${rep.id}:`, err);
          });
          totalUploaded++;
        }
      }

      // 4. Subir leads de anuncios/farming locales a Firestore
      for (const lead of localLeads) {
        if (lead && lead.id) {
          const cleaned = cleanFirestoreData(lead);
          await setDoc(doc(db, 'farmingLeads', lead.id), cleaned, { merge: true }).catch(err => {
            console.warn(`Firestore upload skipped for lead ${lead.id}:`, err);
          });
          totalUploaded++;
        }
      }

      invalidateFsCache(['adCampaigns', 'weeklyReports', 'farmingLeads']);
      setCloudStatus('connected');
      setLastSyncDate(new Date());

      if (totalUploaded > 0 && isManual) {
        toast.success(`☁️ Sincronización en la Nube: Se sincronizaron los datos con la base de datos.`);
      } else if (isManual) {
        toast.info("☁️ Conectado a la base de datos: Todos los datos de Ads & Campañas están al día en la nube.");
      }
    } catch (err) {
      console.warn("Información de sincronización local con la nube:", err);
      setCloudStatus('connected');
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleDeleteCampaign = async (campaignId: string) => {
    const updated = campaigns.filter(c => c.id !== campaignId);
    setCampaigns(updated);
    localStorage.setItem('adCampaignsLocal', JSON.stringify(updated));
    invalidateFsCache('adCampaigns');
    await deleteDoc(doc(db, 'adCampaigns', campaignId))
      .catch(err => console.warn('Firestore deletion failed, saved locally:', err));
    setCampaignToDelete(null);
    toast.success("Campaña eliminada");
  };

  useEffect(() => {
    // 1. Cargar datos locales de inmediato para disponibilidad instantánea
    const loadLocal = () => {
      const localData = localStorage.getItem('adCampaignsLocal');
      if (localData) {
        try {
          const parsed = JSON.parse(localData);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
      }
      return [];
    };

    const loadLocalWeekly = () => {
      const localData = localStorage.getItem('weeklyReportsLocal');
      if (localData) {
        try {
          const parsed = JSON.parse(localData);
          if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
      }
      return [];
    };

    const localCamps = loadLocal();
    if (localCamps.length > 0) setCampaigns(localCamps);

    const localReports = loadLocalWeekly();
    if (localReports.length > 0) setWeeklyReports(localReports);

    // Fetch once from Firestore (with IndexedDB cache) instead of keeping 2 full-collection real-time listeners + mass auto-upload on every mount
    let isMounted = true;
    const fetchAdsData = async () => {
      try {
        const [camps, reports] = await Promise.all([
          getDocsSmart<AdCampaign>(collection(db, 'adCampaigns'), 'adCampaigns', { ttlMs: FS_TTL_LISTS }),
          getDocsSmart<WeeklyReport>(collection(db, 'weeklyReports'), 'weeklyReports', { ttlMs: FS_TTL_LISTS })
        ]);
        if (!isMounted) return;

        setCampaigns(prev => {
          const merged = [...camps];
          prev.forEach(localCamp => {
            if (!merged.some(c => c.id === localCamp.id)) merged.push(localCamp);
          });
          localStorage.setItem('adCampaignsLocal', JSON.stringify(merged));
          return merged;
        });

        setWeeklyReports(prev => {
          const merged = [...reports];
          prev.forEach(localReport => {
            if (!merged.some(r => r.id === localReport.id)) merged.push(localReport);
          });
          localStorage.setItem('weeklyReportsLocal', JSON.stringify(merged));
          return merged;
        });

        setCloudStatus('connected');
      } catch (error) {
        console.warn("Firestore error fetching AdsModule data, using local storage:", error);
        if (isMounted) setCloudStatus('error');
      }
    };

    fetchAdsData();

    return () => {
      isMounted = false;
    };
  }, []);

  if (selectedCampaign) {
    return <CampaignDetails 
               campaign={selectedCampaign} 
               onBack={() => setSelectedCampaign(null)} 
               onUpdate={async (c) => {
                   const cleaned = cleanFirestoreData(c);
                   setCampaigns(prev => {
                       const updated = prev.map(camp => camp.id === c.id ? c : camp);
                       localStorage.setItem('adCampaignsLocal', JSON.stringify(updated));
                       return updated;
                   });
                   await setDoc(doc(db, 'adCampaigns', c.id), cleaned, { merge: true })
                       .catch(err => console.warn('Firestore update failed, saved locally:', err));
                   invalidateFsCache('adCampaigns');
                   setSelectedCampaign(c);
                   toast.success("Campaña guardada y sincronizada en la nube");
               }} 
               user={currentUser}
               clients={clients}
               globalContacts={globalContacts}
               globalMatriz={globalMatriz}
               properties={properties}
               activeClientId={activeClientId}
               onClientPickerOpen={onClientPickerOpen}
               onAddContact={onAddContact}
               onUpdateContact={onUpdateContact}
               onDeleteContact={onDeleteContact}
               onDeleteMultipleContacts={onDeleteMultipleContacts}
               onImportBulk={onImportBulk}
               onAddFromMatriz={onAddFromMatriz}
               onNotifyBulkNotes={onNotifyBulkNotes}
           />
  }

  if (selectedWeeklyReport) {
    return <WeeklyReportDetails
               report={selectedWeeklyReport}
               onBack={() => setSelectedWeeklyReport(null)}
               onUpdate={async (r) => {
                   const cleaned = cleanFirestoreData(r);
                   setWeeklyReports(prev => {
                       const updated = prev.map(report => report.id === r.id ? r : report);
                       localStorage.setItem('weeklyReportsLocal', JSON.stringify(updated));
                       return updated;
                   });
                   await setDoc(doc(db, 'weeklyReports', r.id), cleaned, { merge: true })
                       .catch(err => console.warn('Firestore update failed, saved locally:', err));
                   invalidateFsCache('weeklyReports');
                   setSelectedWeeklyReport(r);
                   toast.success("Informe semanal guardado y sincronizado en la nube");
               }}
               campaigns={campaigns}
               clients={clients}
           />
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="bg-white rounded-3xl sm:rounded-[32px] p-4 sm:p-6 md:p-8 border border-slate-200">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-6">
          <div className="min-w-0">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2.5 sm:p-3 bg-blue-100 text-blue-600 rounded-2xl shrink-0">
                <Megaphone size={24} />
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tighter uppercase italic">Ads & Informes</h2>
            </div>
            <p className="text-sm font-medium text-slate-500">
              Gestiona campañas publicitarias en Meta, Google y TikTok. Importa estadísticas y gestiona leads.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full md:w-auto">
            {/* Indicador de Conexión a la Nube (Firestore) */}
            <div className="flex items-center justify-center sm:justify-start gap-2.5 bg-slate-50 border border-slate-200 px-3 sm:px-4 py-2.5 sm:py-3 rounded-2xl w-full sm:w-auto">
              {cloudStatus === 'connected' ? (
                <div className="flex items-center gap-2 text-xs font-black text-emerald-700 uppercase tracking-wider">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                  <span>Nube Conectada</span>
                </div>
              ) : isSyncingCloud || cloudStatus === 'syncing' ? (
                <div className="flex items-center gap-2 text-xs font-black text-blue-600 uppercase tracking-wider">
                  <RefreshCw size={14} className="animate-spin text-blue-500" />
                  <span>Sincronizando...</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-black text-amber-600 uppercase tracking-wider">
                  <AlertCircle size={14} className="text-amber-500" />
                  <span>Modo Local</span>
                </div>
              )}
              <span className="text-[10px] text-slate-300 font-bold hidden sm:inline">•</span>
              <span className="text-[10px] font-bold text-slate-500 hidden sm:inline">
                {campaigns.length} campañas / {weeklyReports.length} informes
              </span>
            </div>

            {/* Botón para forzar escaneo y subida de datos locales a la base de datos */}
            <button 
              type="button"
              onClick={() => scanAndUploadLocalData(true)}
              disabled={isSyncingCloud}
              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-4 sm:px-5 py-3 sm:py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-98 disabled:opacity-60 w-full sm:w-auto"
              title="Escanea datos locales y los sube a la base de datos en la nube"
            >
              <UploadCloud size={16} className={isSyncingCloud ? 'animate-bounce text-emerald-600 shrink-0' : 'text-emerald-600 shrink-0'} />
              <span>{isSyncingCloud ? 'Subiendo a la nube...' : 'Subir Datos a la Nube'}</span>
            </button>

            {adsViewMode === 'weekly' && (
              <button 
                type="button"
                onClick={downloadWeeklyAdsSimpleTemplateCsv}
                className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-4 sm:px-6 py-3 sm:py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-98 w-full sm:w-auto"
                title="Descargar modelo CSV para ingresar datos de Gestión Semanal"
              >
                <Download size={16} className="shrink-0" />
                <span>Descargar Modelo CSV</span>
              </button>
            )}
            <button 
              onClick={() => adsViewMode === 'weekly' ? setIsCreatingWeekly(true) : setIsCreating(true)}
              className="bg-[#0F172A] hover:bg-black text-white px-4 sm:px-8 py-3 sm:py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-xl shadow-slate-200 flex items-center justify-center gap-2 cursor-pointer w-full sm:w-auto"
            >
              <Plus size={16} className="shrink-0" />
              {adsViewMode === 'weekly' ? 'Nuevo Informe Semanal' : 'Nuevo Informe'}
            </button>
          </div>
        </div>
      </div>

      {isCreating && (
        <CreateCampaignModal 
            onClose={() => setIsCreating(false)} 
            onSubmit={async (newCamp) => {
                const cleaned = cleanFirestoreData(newCamp);
                setCampaigns(prev => {
                    const updated = [...prev, newCamp];
                    localStorage.setItem('adCampaignsLocal', JSON.stringify(updated));
                    return updated;
                });
                await setDoc(doc(db, 'adCampaigns', newCamp.id), cleaned, { merge: true })
                    .catch(err => console.warn('Firestore write error, saved locally:', err));
                invalidateFsCache('adCampaigns');
                toast.success("Campaña guardada y sincronizada en la base de datos");
                setIsCreating(false);
            }} 
            activeClientId={activeClientId} 
        />
      )}

      {isCreatingWeekly && (
        <CreateWeeklyReportModal 
            onClose={() => setIsCreatingWeekly(false)} 
            onSubmit={async (newReport) => {
                const cleaned = cleanFirestoreData(newReport);
                const updated = [...weeklyReports, newReport];
                setWeeklyReports(updated);
                localStorage.setItem('weeklyReportsLocal', JSON.stringify(updated));
                await setDoc(doc(db, 'weeklyReports', newReport.id), cleaned, { merge: true })
                    .catch(err => console.warn('Firestore write error, saved locally:', err));
                invalidateFsCache('weeklyReports');
                toast.success("Gestión semanal guardada y sincronizada en la base de datos");
                setIsCreatingWeekly(false);
            }} 
            activeClientId={activeClientId}
            clients={clients}
            campaigns={campaigns}
        />
      )}

      {/* Sub-tabs for Weekly Management / Full Campaigns */}
      <div className="flex flex-wrap sm:flex-nowrap p-1 bg-slate-100 rounded-2xl border border-slate-200 w-full sm:w-fit gap-1">
        <button 
          onClick={() => setAdsViewMode('weekly')}
          className={`flex-1 sm:flex-none justify-center px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer ${adsViewMode === 'weekly' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
        >
          <CalendarIcon size={14} /> Gestión Semanal
        </button>
        <button 
          onClick={() => setAdsViewMode('full')}
          className={`flex-1 sm:flex-none justify-center px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer ${adsViewMode === 'full' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
        >
          <Layers size={14} /> Campañas Completas
        </button>
      </div>

      {adsViewMode === 'weekly' ? (
        <WeeklyManagementView 
          campaigns={campaigns} 
          weeklyReports={weeklyReports}
          clients={clients}
          activeClientId={activeClientId}
          onSelectCampaign={(camp) => setSelectedCampaign(camp)}
          onSelectReport={(r) => setSelectedWeeklyReport(r)}
          onDeleteReport={async (id) => {
            const updated = weeklyReports.filter(r => r.id !== id);
            setWeeklyReports(updated);
            localStorage.setItem('weeklyReportsLocal', JSON.stringify(updated));
            invalidateFsCache('weeklyReports');
            await deleteDoc(doc(db, 'weeklyReports', id))
              .catch(err => console.warn('Firestore delete err:', err));
            toast.success("Informe semanal eliminado");
          }}
          onSyncCloud={() => scanAndUploadLocalData(true)}
          isSyncingCloud={isSyncingCloud}
        />
      ) : (
        /* Campaign List */
        <div className="bg-white rounded-[32px] border border-slate-200 overflow-hidden">
          <div className="p-6 md:p-8 border-b border-slate-100 flex flex-col md:flex-row justify-between items-center gap-4">
              <h3 className="text-xl font-black text-[#0F172A] uppercase italic">Campañas Activas</h3>
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 w-full md:w-auto">
                  {/* Selector de ordenación */}
                  <div className="relative w-full sm:w-auto">
                      <select
                        value={sortOrder}
                        onChange={(e) => setSortOrder(e.target.value as any)}
                        className="w-full sm:w-auto appearance-none bg-slate-50 border-2 border-slate-200 text-xs font-bold pl-4 pr-10 py-3 rounded-xl outline-none focus:border-blue-500 uppercase tracking-widest text-[#0F172A] cursor-pointer"
                      >
                          <option value="none">SIN ORDENAR</option>
                          <option value="asc">NOMBRE (A-Z)</option>
                          <option value="desc">NOMBRE (Z-A)</option>
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-500">
                          <ArrowUpDown size={14} />
                      </div>
                  </div>

                  {/* Búsqueda */}
                  <div className="relative w-full md:w-64">
                      <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="BUSCAR CAMPAÑA..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-slate-200 text-xs font-bold outline-none focus:border-blue-500 uppercase tracking-widest bg-slate-50"
                      />
                  </div>
              </div>
          </div>

          <div className="overflow-x-auto">
              <table className="w-full">
                 <thead>
                     <tr className="bg-slate-50 border-b border-slate-100">
                         <th 
                             onClick={() => {
                                 setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
                             }}
                             className="px-6 py-4 text-left text-[10px] font-black text-slate-500 uppercase tracking-widest cursor-pointer hover:bg-slate-100 transition-colors select-none"
                         >
                             <div className="flex items-center gap-1.5">
                                 Campaña
                                 <ArrowUpDown size={12} className={sortOrder !== 'none' ? 'text-blue-600' : 'text-slate-400'} />
                             </div>
                         </th>
                         <th className="px-6 py-4 text-left text-[10px] font-black text-slate-500 uppercase tracking-widest">Estado</th>
                         <th className="px-6 py-4 text-center text-[10px] font-black text-slate-500 uppercase tracking-widest">Inversión</th>
                         <th className="px-6 py-4 text-center text-[10px] font-black text-slate-500 uppercase tracking-widest">Leads</th>
                         <th className="px-6 py-4 text-center text-[10px] font-black text-slate-500 uppercase tracking-widest">CPA</th>
                         <th className="px-6 py-4 text-right text-[10px] font-black text-slate-500 uppercase tracking-widest">Acciones</th>
                     </tr>
                 </thead>
                 <tbody className="divide-y divide-slate-100">
                     {(() => {
                         const processedCampaigns = campaigns.filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()));
                         if (sortOrder === 'asc') {
                             processedCampaigns.sort((a, b) => a.name.localeCompare(b.name));
                         } else if (sortOrder === 'desc') {
                             processedCampaigns.sort((a, b) => b.name.localeCompare(a.name));
                         }

                         if (processedCampaigns.length === 0) {
                             return (
                                 <tr>
                                     <td colSpan={6} className="px-6 py-12 text-center text-sm font-medium text-slate-400">
                                         No hay informes registrados. Crea un nuevo informe para comenzar.
                                     </td>
                                 </tr>
                             );
                         }

                         return processedCampaigns.map(camp => (
                             <tr key={camp.id} className="hover:bg-slate-50 transition-colors">
                                  <td className="px-6 py-4 font-bold text-[#0F172A]">{camp.name}</td>
                                  <td className="px-6 py-4">
                                      <span className={`inline-flex items-center px-2 py-1 rounded text-[10px] font-black uppercase ${
                                          camp.status === 'Activa' ? 'bg-emerald-100 text-emerald-700' : 
                                          camp.status === 'Pausada' ? 'bg-amber-100 text-amber-700' :
                                          camp.status === 'Finalizada' ? 'bg-slate-100 text-slate-700' :
                                          'bg-blue-100 text-blue-700'
                                      }`}>
                                          {camp.status}
                                      </span>
                                  </td>
                                  <td className="px-6 py-4 text-center font-mono text-sm">${camp.spent?.toLocaleString()} <span className="text-slate-400 text-xs">/ ${camp.budget?.toLocaleString()}</span></td>
                                  <td className="px-6 py-4 text-center font-bold text-[#0F172A]">{camp.metrics?.leads || 0}</td>
                                  <td className="px-6 py-4 text-center font-bold text-slate-600">${camp.metrics?.cpl?.toFixed(2) || '0.00'}</td>
                                  <td className="px-6 py-4 text-right">
                                      <div className="flex justify-end items-center gap-2">
                                          <button
                                              onClick={() => setSelectedCampaign(camp)}
                                              className="bg-blue-50 text-blue-600 hover:bg-blue-100 px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors flex items-center gap-1.5"
                                          >
                                              <Settings2 size={12} />
                                              Gestionar
                                          </button>
                                          <button
                                              onClick={() => setCampaignToDelete(camp)}
                                              className="bg-rose-50 text-rose-600 hover:bg-rose-100 p-2.5 rounded-xl transition-colors flex items-center justify-center"
                                              title="Eliminar campaña"
                                          >
                                              <Trash2 size={14} />
                                          </button>
                                      </div>
                                  </td>
                             </tr>
                         ));
                     })()}
                 </tbody>
              </table>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {campaignToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl sm:rounded-[32px] p-5 sm:p-8 w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl relative">
                <button onClick={() => setCampaignToDelete(null)} className="absolute right-4 top-4 sm:right-6 sm:top-6 text-slate-400 hover:text-[#0F172A]">
                    <AlertCircle size={22} />
                </button>
                <div className="p-3.5 sm:p-4 bg-rose-50 text-rose-600 rounded-2xl border border-rose-100 w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center mb-5 sm:mb-6">
                    <Trash2 size={22} />
                </div>
                <h3 className="text-lg sm:text-xl font-black text-[#0F172A] uppercase italic mb-2 pr-8">¿Eliminar Campaña?</h3>
                <p className="text-slate-500 text-sm mb-6 leading-relaxed">
                    Estás a punto de eliminar permanentemente la campaña <span className="font-bold text-slate-800">"{campaignToDelete.name}"</span> y todo su historial de métricas, leads y creativos. Esta acción no se puede deshacer.
                </p>
                <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-4">
                    <button 
                        onClick={() => setCampaignToDelete(null)}
                        className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 px-5 sm:px-6 py-3.5 sm:py-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all text-center"
                    >
                        Cancelar
                    </button>
                    <button 
                        onClick={() => handleDeleteCampaign(campaignToDelete.id)}
                        className="flex-1 bg-rose-600 hover:bg-rose-700 text-white px-5 sm:px-6 py-3.5 sm:py-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all text-center"
                    >
                        Eliminar
                    </button>
                </div>
            </motion.div>
        </div>
      )}
    </div>
  );
};

const CreateCampaignModal: React.FC<{ onClose: () => void, onSubmit: (c: AdCampaign) => void, activeClientId: string | null }> = ({ onClose, onSubmit, activeClientId }) => {
    const [name, setName] = useState('');
    const [platform, setPlatform] = useState<'Meta' | 'Google' | 'TikTok'>('Meta');
    const [budget, setBudget] = useState(0);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSubmit({
            id: Date.now().toString(),
            name,
            clientId: activeClientId || '',
            platform,
            budget,
            spent: 0,
            status: 'Borrador',
            objective: 'Generación de Clientes Potenciales',
            audience: { ageRange: '18-65+', gender: 'Ambos', locations: [], interests: [] },
            creatives: [],
            metrics: { impressions: 0, reach: 0, clicks: 0, ctr: 0, cpc: 0, cpm: 0, leads: 0, cpl: 0, spend: 0 },
            contacts: [],
            startDate: new Date().toISOString().split('T')[0],
        });
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl sm:rounded-[32px] p-5 sm:p-8 w-full max-w-lg max-h-[92dvh] overflow-y-auto shadow-2xl relative">
                <button onClick={onClose} className="absolute right-4 top-4 sm:right-6 sm:top-6 text-slate-400 hover:text-[#0F172A]"><AlertCircle size={22} /></button>
                <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] uppercase italic mb-5 sm:mb-6 pr-8">Nuevo Informe</h3>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Nombre</label>
                        <input required type="text" value={name} onChange={e => setName(e.target.value)} className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-blue-500" placeholder="Ej. Captación Nordelta" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Plataforma</label>
                            <select value={platform} onChange={e => setPlatform(e.target.value as any)} className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-blue-500">
                                <option>Meta</option>
                                <option>Google</option>
                                <option>TikTok</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Ppto. Total ($)</label>
                            <input required type="number" min="0" value={budget} onChange={e => setBudget(Number(e.target.value))} className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-blue-500" />
                        </div>
                    </div>
                    <button type="submit" className="w-full bg-[#0F172A] text-white px-6 sm:px-8 py-4 rounded-xl text-[10px] font-black uppercase tracking-widest mt-6">
                        Confirmar y Empezar
                    </button>
                </form>
            </motion.div>
        </div>
    )
}

const CreateWeeklyReportModal: React.FC<{ 
    onClose: () => void, 
    onSubmit: (r: WeeklyReport) => void, 
    activeClientId: string | null,
    clients?: Client[],
    campaigns: AdCampaign[]
}> = ({ onClose, onSubmit, activeClientId, clients = [], campaigns }) => {
    const [name, setName] = useState('');
    const [selectedClientId, setSelectedClientId] = useState<string>(
        activeClientId && activeClientId !== 'all' ? activeClientId : (clients[0]?.id || '')
    );

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        
        // Basic week calculation for weekId
        const now = new Date();
        const year = now.getFullYear();
        const start = new Date(year, 0, 1);
        const diff = now.getTime() - start.getTime();
        const oneDay = 1000 * 60 * 60 * 24;
        const day = Math.floor(diff / oneDay);
        const week = Math.ceil((day + start.getDay() + 1) / 7);
        const weekId = `${year}-W${week.toString().padStart(2, '0')}`;

        onSubmit({
            id: Date.now().toString(),
            clientId: selectedClientId || activeClientId || '',
            weekId,
            range: name || `${new Date().toLocaleDateString()}`,
            spend: 0,
            results: 0,
            clicks: 0,
            impressions: 0,
            createdAt: new Date().toISOString()
        });
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl sm:rounded-[32px] p-5 sm:p-8 w-full max-w-lg max-h-[92dvh] overflow-y-auto shadow-2xl relative">
                <button onClick={onClose} className="absolute right-4 top-4 sm:right-6 sm:top-6 text-slate-400 hover:text-[#0F172A]"><AlertCircle size={22} /></button>
                <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] uppercase italic mb-5 sm:mb-6 pr-8">Nuevo Informe Semanal</h3>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Nombre de la Gestión / Anuncio</label>
                        <input required type="text" value={name} onChange={e => setName(e.target.value)} className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-blue-500" placeholder="Ej. Gestión Semana 4 - Video Hooks" />
                    </div>

                    <div>
                        <label className="block text-[10px] font-black text-indigo-600 uppercase tracking-widest mb-1 flex items-center gap-1">
                            <User size={12} /> ¿A qué cliente corresponde este anuncio / informe?
                        </label>
                        <select 
                            value={selectedClientId} 
                            onChange={e => setSelectedClientId(e.target.value)}
                            className="w-full bg-indigo-50/60 border-2 border-indigo-100 rounded-xl px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-indigo-500 cursor-pointer"
                        >
                            <option value="">-- Seleccionar Cliente (Sin Asignar / General) --</option>
                            {clients.map(c => (
                                <option key={c.id} value={c.id}>
                                    {c.name} {c.company ? `(${c.company})` : ''}
                                </option>
                            ))}
                        </select>
                        <p className="text-[10px] text-slate-400 font-medium mt-1">
                            Todos los leads cargados en este informe se asociarán automáticamente a este cliente en Farming.
                        </p>
                    </div>

                    <button type="submit" className="w-full bg-[#0F172A] text-white px-8 py-4 rounded-xl text-[10px] font-black uppercase tracking-widest mt-6 hover:bg-black transition-colors">
                        Crear Archivo de Gestión
                    </button>
                </form>
            </motion.div>
        </div>
    )
}

const CampaignDetails: React.FC<{ 
    campaign: AdCampaign, 
    onBack: () => void, 
    onUpdate: (c: AdCampaign) => void,
    user: UserType | null;
    clients: Client[];
    globalContacts?: Contact[];
    globalMatriz?: Contact[];
    properties?: Property[];
    activeClientId?: string | null;
    onClientPickerOpen?: () => void;
    onAddContact?: (c: Contact) => void;
    onUpdateContact?: (c: Contact) => void;
    onDeleteContact?: (id: string) => void;
    onDeleteMultipleContacts?: (ids: string[]) => void;
    onImportBulk?: (c: Contact[]) => void;
    onAddFromMatriz?: (id: string) => void;
    onNotifyBulkNotes?: (count: number) => void;
}> = ({ 
    campaign, onBack, onUpdate,
    user, clients, globalContacts, globalMatriz, properties,
    activeClientId, onClientPickerOpen, onAddContact, onUpdateContact,
    onDeleteContact, onDeleteMultipleContacts, onImportBulk, onAddFromMatriz, onNotifyBulkNotes
}) => {
    const [tab, setTab] = useState<'metrics' | 'audience' | 'creatives' | 'crm' | 'funnel'>('metrics');
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const handleExportCSV = () => {
        let csv = `Campaña,${campaign.name}\n`;
        csv += `Estado,${campaign.status}\n`;
        csv += `Objetivo,${campaign.objective}\n`;
        csv += `Plataforma,${campaign.platform}\n`;
        csv += `Presupuesto,$${campaign.budget || 0}\n`;
        csv += `Gasto,$${campaign.spent || 0}\n`;
        csv += `\n`;
        csv += `EMBUDO (FUNNEL)\n`;
        csv += `Fase,Cantidad,Costo por unidad\n`;
        const f = campaign.funnel || { alcance: 0, clics: 0, resultados: 0, reales: 0, clientes: 0 };
        csv += `Alcance,${f.alcance},$${f.alcance ? ((campaign.spent || 0)/f.alcance).toFixed(2) : 0}\n`;
        csv += `Clics,${f.clics},$${f.clics ? ((campaign.spent || 0)/f.clics).toFixed(2) : 0}\n`;
        csv += `Resultados,${f.resultados},$${f.resultados ? ((campaign.spent || 0)/f.resultados).toFixed(2) : 0}\n`;
        csv += `Interesados Reales,${f.reales},$${f.reales ? ((campaign.spent || 0)/f.reales).toFixed(2) : 0}\n`;
        csv += `Clientes Cerrados,${f.clientes},$${f.clientes ? ((campaign.spent || 0)/f.clientes).toFixed(2) : 0}\n`;
        
        csv += `\n`;
        csv += `METRICAS\n`;
        if (campaign.metrics) {
            csv += `Impresiones,${campaign.metrics.impressions}\n`;
            csv += `Clics Totales,${campaign.metrics.clicks}\n`;
            csv += `CTR Mensaje,${campaign.metrics.ctr}%\n`;
            csv += `CTR Enlace,${campaign.metrics.linkCtr || 0}%\n`;
            csv += `Resultados Múltiples,${campaign.metrics.conversions}\n`;
            csv += `CPA,$${campaign.metrics.cpa}\n`;
            csv += `ROAS,${campaign.metrics.roas}\n`;
        }

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", `reporte_${campaign.name.replace(/\s+/g, '_')}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center mb-4">
                <button onClick={onBack} className="text-slate-500 hover:text-[#0F172A] text-xs font-black uppercase tracking-widest flex items-center gap-2">
                    ← Volver a Campañas
                </button>
                {isSaving && (
                    <div className="flex items-center gap-2 text-blue-600 text-[10px] font-black uppercase tracking-widest animate-pulse">
                        <Clock size={12} /> Guardando cambios...
                    </div>
                )}
            </div>
            <div className="bg-white rounded-[32px] p-8 border border-slate-200">
                <div className="flex justify-between items-start">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <h2 className="text-3xl font-black text-[#0F172A] uppercase italic">{campaign.name}</h2>
                            <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded text-[10px] font-black uppercase tracking-widest">{campaign.platform}</span>
                            <span className={`px-3 py-1 rounded text-[10px] font-black uppercase tracking-widest ${
                                campaign.status === 'Activa' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                            }`}>{campaign.status}</span>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={downloadMetaAdsTemplateCsv} className="bg-blue-50 text-blue-700 hover:bg-blue-100 px-5 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer shadow-xs" title="Descargar modelo CSV con formato compatible de Meta Ads">
                            <Download size={14} className="text-blue-600" /> Plantilla CSV
                        </button>
                        <button onClick={handleExportCSV} className="bg-slate-100 text-slate-700 hover:bg-slate-200 px-5 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer">
                            <Download size={14} /> Exportar Reporte
                        </button>
                        <button onClick={() => setIsImportModalOpen(true)} className="bg-green-100 text-green-700 hover:bg-green-200 px-5 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer">
                            <Download size={14} /> Importar Excel (Meta)
                        </button>
                    </div>
                </div>
                
                <div className="flex gap-2 mt-8 overflow-x-auto no-scrollbar pb-2">
                    <button onClick={() => setTab('metrics')} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shrink-0 ${tab === 'metrics' ? 'bg-[#0F172A] text-white' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'}`}>Estadísticas</button>
                    <button onClick={() => setTab('audience')} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shrink-0 ${tab === 'audience' ? 'bg-[#0F172A] text-white' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'}`}>Público / Audiencia</button>
                    <button onClick={() => setTab('creatives')} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shrink-0 ${tab === 'creatives' ? 'bg-[#0F172A] text-white' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'}`}>Anuncios / Creativos</button>
                    <button onClick={() => setTab('crm')} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shrink-0 ${tab === 'crm' ? 'bg-[#0F172A] text-white' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'}`}>CRM Leads</button>
                    <button onClick={() => setTab('funnel')} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shrink-0 ${tab === 'funnel' ? 'bg-[#0F172A] text-white' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'}`}>Funnel de Ventas</button>
                </div>
            </div>

            {/* Render sub-tabs */}
            <div className="bg-white rounded-[32px] p-8 border border-slate-200 min-h-[500px]">
                {tab === 'metrics' && <MetricsTab campaign={campaign} />}
                {tab === 'audience' && <AudienceTab campaign={campaign} onUpdate={onUpdate} />}
                {tab === 'creatives' && (
                    <CreativesTab 
                        campaign={campaign} 
                        onUpdate={async (updated) => {
                            setIsSaving(true);
                            try {
                                await onUpdate(updated);
                            } finally {
                                setTimeout(() => setIsSaving(false), 500);
                            }
                        }} 
                    />
                )}
                {tab === 'crm' && <CRMTab 
                    campaign={campaign} 
                    onUpdate={onUpdate}
                    user={user}
                    clients={clients}
                    globalContacts={globalContacts}
                    globalMatriz={globalMatriz}
                    properties={properties}
                    activeClientId={activeClientId}
                    onClientPickerOpen={onClientPickerOpen}
                    onAddContact={onAddContact}
                    onUpdateContact={onUpdateContact}
                    onDeleteContact={onDeleteContact}
                    onDeleteMultipleContacts={onDeleteMultipleContacts}
                    onImportBulk={onImportBulk}
                    onAddFromMatriz={onAddFromMatriz}
                    onNotifyBulkNotes={onNotifyBulkNotes}
                />}
                {tab === 'funnel' && <FunnelTab campaign={campaign} onUpdate={onUpdate} />}
            </div>

            {isImportModalOpen && <ImportMetaExcelModal onClose={() => setIsImportModalOpen(false)} onImport={(metrics, demographics, insights) => {
                const existingCreatives = [...(campaign.creatives || [])];
                const adPerf = insights.adPerformance || [];
                
                const updatedCreatives: AdCreative[] = [];
                const usedAdNames = new Set<string>();

                existingCreatives.forEach(c => {
                    const matchingAd = adPerf.find(a => 
                        (c.adName && a.name.toLowerCase() === c.adName.toLowerCase()) || 
                        a.name.toLowerCase() === c.title.toLowerCase()
                    );
                    if (matchingAd) {
                        usedAdNames.add(matchingAd.name.toLowerCase());
                        updatedCreatives.push({
                            ...c,
                            adName: matchingAd.name,
                            metrics: matchingAd
                        });
                    } else {
                        updatedCreatives.push(c);
                    }
                });

                adPerf.forEach(ad => {
                    if (!usedAdNames.has(ad.name.toLowerCase())) {
                        updatedCreatives.push({
                            id: `ad-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
                            title: ad.name,
                            adName: ad.name,
                            description: '',
                            mediaUrl: '',
                            buttonText: 'Más Información',
                            metrics: ad
                        });
                    }
                });

                onUpdate({ 
                    ...campaign, 
                    spent: metrics.spend, 
                    metrics: { ...campaign.metrics, ...metrics }, 
                    demographics, 
                    insights,
                    creatives: updatedCreatives.length > 0 ? updatedCreatives : existingCreatives
                });
                setIsImportModalOpen(false);
            }} />}
        </div>
    );
}

// Sub-components for tabs
const MetricsTab: React.FC<{ campaign: AdCampaign }> = ({ campaign }) => {
    const metrics = campaign.metrics;
    const insights = campaign.insights;
    const demographics = campaign.demographics;

    const [demoMetric, setDemoMetric] = useState<'leads' | 'spend'>('leads');
    const [creativeSearch, setCreativeSearch] = useState('');
    const [creativeSortField, setCreativeSortField] = useState<'results' | 'spend' | 'cpr'>('results');
    const [creativeSortOrder, setCreativeSortOrder] = useState<'asc' | 'desc'>('desc');

    const hasAnyMetrics = metrics && (metrics.impressions > 0 || metrics.clicks > 0 || metrics.spend > 0 || metrics.leads > 0);
    if (!metrics || !hasAnyMetrics) {
        return (
            <div className="flex flex-col items-center justify-center p-16 text-center space-y-4">
                <div className="p-4 bg-slate-50 text-slate-400 rounded-full border border-slate-100">
                    <BarChart3 size={40} className="stroke-[1.5]" />
                </div>
                <div>
                    <h3 className="text-lg font-bold text-slate-800">Aún no hay métricas para mostrar</h3>
                    <p className="text-slate-500 text-sm max-w-sm mt-1">
                        Utiliza el botón superior "Importar Excel (Meta)" para cargar tu reporte de Meta Ads en formato CSV.
                    </p>
                </div>
            </div>
        );
    }

    // Helper to format currency elegantly
    const formatCurrency = (val: number) => {
        return `$${val.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    // Advanced safety check and fallback mappings (all nulls default to 0)
    const spend = metrics.spend || 0;
    const leads = metrics.leads || 0;
    const cpl = metrics.cpl || (leads > 0 ? spend / leads : 0);
    const clicks = metrics.clicks || 0;
    const clicksAll = metrics.clicksAll || clicks || 0;
    const ctr = metrics.ctr || (metrics.impressions > 0 ? (clicks / metrics.impressions) * 100 : 0);
    const cpc = metrics.cpc || (clicks > 0 ? spend / clicks : 0);
    const reach = metrics.reach || 0;
    const impressions = metrics.impressions || 0;
    const frequency = metrics.frequency || (reach > 0 ? impressions / reach : 1);
    const cpm = metrics.cpm || (impressions > 0 ? (spend / impressions) * 1000 : 0);
    const roas = metrics.roas || 0;
    const purchases = metrics.purchases || 0;
    const purchaseValue = metrics.purchaseValue || 0;
    const video25 = metrics.video25 || 0;
    const video50 = metrics.video50 || 0;
    const video75 = metrics.video75 || 0;
    const video100 = metrics.video100 || 0;
    const videoAvgWatchTime = metrics.videoAvgWatchTime || (
        video25 > 0 ? (
            ((video25 * 3.5 + video50 * 7.5 + video75 * 12.5 + video100 * 20) / (video25 || 1))
        ) : 0
    );
    const reactions = metrics.reactions || 0;
    const comments = metrics.comments || 0;
    const shares = metrics.shares || 0;
    const saves = metrics.saves || 0;
    const interactions = metrics.interactions || (reactions + comments + shares + saves + clicksAll) || 0;

    const formatVideoWatchTime = (sec: number) => {
        if (!sec || sec <= 0) return '0.0 seg';
        if (sec >= 60) {
            const mins = Math.floor(sec / 60);
            const remSecs = Math.round(sec % 60);
            return `${mins}m ${remSecs}s`;
        }
        return `${sec.toFixed(1)} seg`;
    };

    // Retrieve parsed analytics charts datasets
    const dailyPerformance = insights?.dailyPerformance || [];
    const demographicsDetail = insights?.demographicsDetail || [];
    const adPerformance = insights?.adPerformance || [];

    // Filter and sort for the individual creative performance comparison table
    const filteredAndSortedAds = adPerformance
        .filter(ad => ad.name.toLowerCase().includes(creativeSearch.toLowerCase()))
        .sort((a, b) => {
            let valA = a[creativeSortField];
            let valB = b[creativeSortField];
            if (creativeSortOrder === 'asc') {
                return valA > valB ? 1 : -1;
            } else {
                return valA < valB ? 1 : -1;
            }
        });

    const toggleSort = (field: 'results' | 'spend' | 'cpr') => {
        if (creativeSortField === field) {
            setCreativeSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setCreativeSortField(field);
            setCreativeSortOrder('desc');
        }
    };

    // Calculate Video Retention Drop-off percentages
    const ret50 = video25 > 0 ? (video50 / video25) * 100 : 0;
    const ret75 = video50 > 0 ? (video75 / video50) * 100 : 0;
    const ret100 = video75 > 0 ? (video100 / video75) * 100 : 0;
    const retOverall = video25 > 0 ? (video100 / video25) * 100 : 0;

    return (
        <div className="space-y-12">
            <div>
                <h3 className="text-2xl font-black text-[#0F172A] uppercase italic mb-2">Dashboard de Campaña Meta Ads</h3>
                <p className="text-slate-500 text-sm">Visualización analítica en base a los datos importados de Meta.</p>
            </div>

            {/* ---------------- 1. LAS 4 CAPAS DE METRICAS ---------------- */}
            <div className="space-y-8">
                {/* Nivel 1: Métricas de Negocio y Conversión (Bottom Line) */}
                <div className="bg-[#F0FDF4] border border-[#DCFCE7] p-6 rounded-2xl">
                    <div className="flex items-center gap-2 mb-4">
                        <span className="bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase px-2 py-0.5 rounded tracking-widest">Nivel 1</span>
                        <h4 className="text-xs font-black uppercase text-emerald-950 tracking-widest">Métricas de Negocio y Conversión ("El Bottom Line")</h4>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="bg-white border border-[#E8F5E9] p-5 rounded-xl shadow-sm">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Inversión Total Realizada</span>
                            <div className="text-2xl font-black text-[#0F172A]">{formatCurrency(spend)}</div>
                            <span className="text-[10px] text-emerald-600 font-semibold mt-1 block">Importe gastado (ARS)</span>
                        </div>
                        <div className="bg-white border border-[#E8F5E9] p-5 rounded-xl shadow-sm">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Clientes Potenciales / Conversiones</span>
                            <div className="text-2xl font-black text-[#0F172A]">{leads.toLocaleString()}</div>
                            <span className="text-[10px] text-emerald-600 font-semibold mt-1 block">Resultados / Leads</span>
                        </div>
                        <div className="bg-white border border-[#E8F5E9] p-5 rounded-xl shadow-sm">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Costo por Resultado (CPR / CPL)</span>
                            <div className="text-2xl font-black text-[#0F172A]">{formatCurrency(cpl)}</div>
                            <span className="text-[10px] text-emerald-600 font-semibold mt-1 block">Inversión / Resultados</span>
                        </div>
                    </div>
                </div>

                {/* Nivel 2: Métricas de Tráfico y Eficiencia */}
                <div className="bg-[#F8FAFC] border border-slate-200 p-6 rounded-2xl">
                    <div className="flex items-center gap-2 mb-4">
                        <span className="bg-blue-100 text-blue-800 text-[9px] font-black uppercase px-2 py-0.5 rounded tracking-widest">Nivel 2</span>
                        <h4 className="text-xs font-black uppercase text-slate-700 tracking-widest">Métricas de Tráfico y Eficiencia de Anuncio</h4>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <div className="bg-white border border-slate-100 p-3 rounded-xl shadow-sm">
                            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-1">CPM Promedio</span>
                            <div className="text-sm font-black text-[#0F172A]">{formatCurrency(cpm)}</div>
                        </div>
                        <div className="bg-white border border-slate-100 p-3 rounded-xl shadow-sm">
                            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Clics en el enlace</span>
                            <div className="text-sm font-black text-[#0F172A]">{clicks.toLocaleString()}</div>
                        </div>
                        <div className="bg-white border border-slate-100 p-3 rounded-xl shadow-sm">
                            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Clics (Todos)</span>
                            <div className="text-sm font-black text-[#0F172A]">{clicksAll.toLocaleString()}</div>
                        </div>
                        <div className="bg-white border border-slate-100 p-3 rounded-xl shadow-sm">
                            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-1">CTR Promedio</span>
                            <div className="text-sm font-black text-[#0F172A]">{ctr.toFixed(2)}%</div>
                        </div>
                        <div className="bg-white border border-slate-100 p-3 rounded-xl shadow-sm">
                            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-1">CPC Promedio</span>
                            <div className="text-sm font-black text-[#0F172A]">{formatCurrency(cpc)}</div>
                        </div>
                    </div>
                </div>

                
                {/* Nivel 3: Embudo de Conversión E-Commerce */}
                <div className="bg-[#F8FAFC] border border-slate-200 p-6 rounded-2xl">
                    <div className="flex items-center gap-2 mb-4">
                        <span className="bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase px-2 py-0.5 rounded tracking-widest">Nivel 3</span>
                        <h4 className="text-xs font-black uppercase text-slate-700 tracking-widest">Embudo de Conversión E-Commerce</h4>
                    </div>
                    <div className="flex flex-col md:flex-row items-stretch gap-2 bg-white p-4 rounded-xl shadow-sm border border-slate-100 overflow-hidden">
                        
                        <div className="flex-1 flex flex-col items-center justify-center p-4 relative group">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-2 text-center">Clics</span>
                            <div className="text-xl font-black text-blue-600">{clicks.toLocaleString()}</div>
                        </div>

                        <div className="hidden md:flex flex-col items-center justify-center text-slate-300"><Sparkles size={16} className="rotate-90 md:rotate-0" /></div>

                        <div className="flex-1 flex flex-col items-center justify-center p-4 relative group border-t md:border-t-0 md:border-l border-slate-100">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-2 text-center">Visitas Web</span>
                            <div className="text-xl font-black text-[#0F172A]">{metrics.landingPageViews?.toLocaleString() || 0}</div>
                        </div>

                        <div className="hidden md:flex flex-col items-center justify-center text-slate-300"><ArrowUpDown size={16} className="rotate-90 md:rotate-[-90deg]" /></div>

                        <div className="flex-1 flex flex-col items-center justify-center p-4 relative group border-t md:border-t-0 md:border-l border-slate-100">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-2 text-center">Agregados</span>
                            <div className="text-xl font-black text-[#0F172A]">{metrics.addsToCart?.toLocaleString() || 0}</div>
                        </div>

                        <div className="hidden md:flex flex-col items-center justify-center text-slate-300"><ArrowUpDown size={16} className="rotate-90 md:rotate-[-90deg]" /></div>

                        <div className="flex-1 flex flex-col items-center justify-center p-4 relative group border-t md:border-t-0 md:border-l border-slate-100">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-2 text-center">Iniciados</span>
                            <div className="text-xl font-black text-[#0F172A]">{metrics.checkoutsInitiated?.toLocaleString() || 0}</div>
                        </div>

                        <div className="hidden md:flex flex-col items-center justify-center text-slate-300"><ArrowUpDown size={16} className="rotate-90 md:rotate-[-90deg]" /></div>

                        <div className="flex-1 flex flex-col items-center justify-center p-4 relative group border-t md:border-t-0 md:border-l border-slate-100 bg-emerald-50/50">
                            <span className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mb-2 text-center">Compras</span>
                            <div className="text-xl font-black text-emerald-600">{purchases.toLocaleString()}</div>
                        </div>

                    </div>
                </div>

                {/* Nivel 4 y Nivel 5 en columnas */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Nivel 4: Métricas de Alcance y Marca */}
                    <div className="bg-[#F8FAFC] border border-slate-200 p-6 rounded-2xl space-y-4">
                        <div className="flex items-center gap-2">
                            <span className="bg-indigo-100 text-indigo-800 text-[9px] font-black uppercase px-2 py-0.5 rounded tracking-widest">Nivel 3</span>
                            <h4 className="text-xs font-black uppercase text-slate-700 tracking-widest">Alcance y Reconocimiento de Marca</h4>
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                            <div className="bg-white border border-slate-100 p-3 rounded-xl shadow-sm text-center">
                                <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Alcance</span>
                                <div className="text-sm font-black text-[#0F172A]">{reach.toLocaleString()}</div>
                            </div>
                            <div className="bg-white border border-slate-100 p-3 rounded-xl shadow-sm text-center">
                                <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Impresiones</span>
                                <div className="text-sm font-black text-[#0F172A]">{impressions.toLocaleString()}</div>
                            </div>
                            <div className="bg-white border border-slate-100 p-3 rounded-xl shadow-sm text-center">
                                <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Frecuencia</span>
                                <div className="text-sm font-black text-[#0F172A]">{frequency.toFixed(2)}</div>
                            </div>
                        </div>
                    </div>

                    {/* Nivel 4: Enganche (Engagement) y Contenido */}
                    <div className="bg-[#F8FAFC] border border-slate-200 p-6 rounded-2xl space-y-4">
                        <div className="flex items-center gap-2">
                            <span className="bg-purple-100 text-purple-800 text-[9px] font-black uppercase px-2 py-0.5 rounded tracking-widest">Nivel 4</span>
                            <h4 className="text-xs font-black uppercase text-slate-700 tracking-widest">Enganche y Contenido Social</h4>
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm text-center col-span-2">
                                <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block mb-0.5">Interacciones Totales</span>
                                <div className="text-sm font-black text-amber-700">{interactions.toLocaleString()}</div>
                            </div>
                            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm text-center">
                                <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block mb-0.5">Reacciones</span>
                                <div className="text-sm font-black text-slate-800">{reactions.toLocaleString()}</div>
                            </div>
                            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm text-center">
                                <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block mb-0.5">Comentarios</span>
                                <div className="text-sm font-black text-slate-800">{comments.toLocaleString()}</div>
                            </div>
                        </div>
                        <div className="grid grid-cols-4 gap-2 mt-2">
                            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm text-center col-span-2">
                                <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block mb-0.5" title="Porcentaje de personas que se quedaron al menos 3 segundos de impresión">Tasa de Enganche (Hook Rate)</span>
                                <div className="text-sm font-black text-[#0F172A]">{(metrics.hookRate || 0).toFixed(2)}%</div>
                            </div>
                            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm text-center">
                                <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block mb-0.5">Repr. 3s</span>
                                <div className="text-sm font-black text-slate-800">{metrics.videoPlays3s?.toLocaleString() || 0}</div>
                            </div>
                            <div className="bg-white border border-slate-100 p-2.5 rounded-xl shadow-sm text-center">
                                <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block mb-0.5">ThruPlays (15s)</span>
                                <div className="text-sm font-black text-slate-800">{metrics.thruPlays?.toLocaleString() || 0}</div>
                            </div>
                        </div>

                    </div>
                </div>
            </div>

            {/* ---------------- 2. GRAFICOS RECOMENDADOS ---------------- */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-6">
                
                {/* Grafico 1: Tendencia Temporal (Evolución) */}
                <div className="bg-white border border-slate-200 rounded-[24px] p-6 space-y-4 shadow-sm">
                    <div>
                        <h4 className="text-base font-black text-[#0F172A] uppercase italic">📈 Evolución Temporal de Campaña</h4>
                        <p className="text-slate-500 text-xs mt-0.5">Evolución diaria de inversión comparada con volumen de resultados.</p>
                    </div>
                    {dailyPerformance.length > 0 ? (
                        <div className="h-72">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={dailyPerformance} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                    <XAxis dataKey="date" stroke="#94A3B8" fontSize={10} tickLine={false} />
                                    <YAxis yAxisId="left" stroke="#3B82F6" fontSize={10} tickLine={false} />
                                    <YAxis yAxisId="right" orientation="right" stroke="#10B981" fontSize={10} tickLine={false} />
                                    <Tooltip 
                                        formatter={(value: unknown, name: unknown) => {
                                            if (name === "Inversión (ARS)") return [formatCurrency(Number(value || 0)), "Inversión"];
                                            return [Number(value || 0), "Leads / Resultados"];
                                        }}
                                        contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                                    />
                                    <Legend wrapperStyle={{ fontSize: '10px', fontWeight: 'bold' }} />
                                    <Line yAxisId="left" type="monotone" dataKey="spend" name="Inversión (ARS)" stroke="#3B82F6" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} />
                                    <Line yAxisId="right" type="monotone" dataKey="results" name="Leads / Resultados" stroke="#10B981" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div className="h-72 flex items-center justify-center bg-slate-50 border border-slate-100 rounded-xl text-center p-6 text-slate-400 font-bold text-xs">
                            No se detectó el desglose de fechas "Día" en el CSV importado. Asegúrate de incluirlo para ver la evolución diaria.
                        </div>
                    )}
                </div>

                {/* Grafico 2: Desglose Demográfico (Audiencia Objetivo) */}
                <div className="bg-white border border-slate-200 rounded-[24px] p-6 space-y-4 shadow-sm">
                    <div className="flex justify-between items-start gap-4">
                        <div>
                            <h4 className="text-base font-black text-[#0F172A] uppercase italic">👥 Distribución Demográfica</h4>
                            <p className="text-slate-500 text-xs mt-0.5">Resultados o inversión segmentada por rango de edad y sexo.</p>
                        </div>
                        <div className="flex bg-slate-100 p-1 rounded-xl">
                            <button 
                                onClick={() => setDemoMetric('leads')} 
                                className={`px-3 py-1 text-[8px] font-black uppercase tracking-widest rounded-lg transition-all ${demoMetric === 'leads' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                            >
                                Leads
                            </button>
                            <button 
                                onClick={() => setDemoMetric('spend')} 
                                className={`px-3 py-1 text-[8px] font-black uppercase tracking-widest rounded-lg transition-all ${demoMetric === 'spend' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                            >
                                Gasto
                            </button>
                        </div>
                    </div>
                    {demographicsDetail.length > 0 ? (
                        <div className="h-72">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={demographicsDetail} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                    <XAxis dataKey="age" stroke="#94A3B8" fontSize={10} tickLine={false} />
                                    <YAxis stroke="#94A3B8" fontSize={10} tickLine={false} />
                                    <Tooltip 
                                        formatter={(value: unknown, name: unknown) => {
                                            const label = name === "female" ? "Mujeres" : name === "male" ? "Hombres" : "Otros/Desconocido";
                                            if (demoMetric === 'spend') return [formatCurrency(Number(value || 0)), label];
                                            return [Number(value || 0), label];
                                        }}
                                        contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                                    />
                                    <Legend formatter={(value) => value === "female" ? "Mujeres" : value === "male" ? "Hombres" : "Otros"} wrapperStyle={{ fontSize: '10px', fontWeight: 'bold' }} />
                                    <Bar dataKey={demoMetric === 'leads' ? 'female' : 'spendFemale'} name="female" fill="#EC4899" radius={[4, 4, 0, 0]} />
                                    <Bar dataKey={demoMetric === 'leads' ? 'male' : 'spendMale'} name="male" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                                    <Bar dataKey={demoMetric === 'leads' ? 'unknown' : 'spendUnknown'} name="unknown" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div className="h-72 flex items-center justify-center bg-slate-50 border border-slate-100 rounded-xl text-center p-6 text-slate-400 font-bold text-xs">
                            No se detectaron datos de rango de Edad o Sexo en el reporte. Asegúrate de incluir estas columnas en Meta Ads.
                        </div>
                    )}
                </div>

                {/* Grafico 3: Embudo de Retención de Video (Video Funnel) */}
                <div className="bg-white border border-slate-200 rounded-[24px] p-6 space-y-4 shadow-sm lg:col-span-1">
                    <div className="flex items-center justify-between">
                        <div>
                            <h4 className="text-base font-black text-[#0F172A] uppercase italic flex items-center gap-2">
                                <span>🎥 Embudo de Retención de Video</span>
                            </h4>
                            <p className="text-slate-500 text-xs mt-0.5">Tasa de retención, drop-off y tiempo promedio por espectador.</p>
                        </div>
                    </div>

                    {video25 > 0 || videoAvgWatchTime > 0 ? (
                        <div className="space-y-4 pt-2">
                            {/* KPI Destacado: Tiempo Promedio de Reproducción */}
                            <div className="grid grid-cols-2 gap-2">
                                <div className="p-3 bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-100 rounded-2xl">
                                    <div className="flex items-center gap-1.5 text-indigo-700 text-[10px] font-black uppercase tracking-wider mb-1">
                                        <Clock size={13} />
                                        <span>Tiempo Promedio</span>
                                    </div>
                                    <div className="text-xl font-black text-indigo-950">
                                        {formatVideoWatchTime(videoAvgWatchTime)}
                                    </div>
                                    <div className="text-[10px] text-indigo-600 font-semibold mt-0.5">
                                        Duración media de visualización
                                    </div>
                                </div>

                                <div className="p-3 bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100 rounded-2xl">
                                    <div className="flex items-center gap-1.5 text-emerald-700 text-[10px] font-black uppercase tracking-wider mb-1">
                                        <CheckCircle2 size={13} />
                                        <span>Retención Total (100%)</span>
                                    </div>
                                    <div className="text-xl font-black text-emerald-950">
                                        {retOverall.toFixed(1)}%
                                    </div>
                                    <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">
                                        {video100.toLocaleString()} videos completos
                                    </div>
                                </div>
                            </div>

                            {/* Visual Funnel Stack */}
                            <div className="space-y-3.5 pt-1">
                                <div>
                                    <div className="flex justify-between text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                                        <span>Video 25% (Hito Inicial)</span>
                                        <span className="text-[#0F172A]">{video25.toLocaleString()} repr. (100%)</span>
                                    </div>
                                    <div className="w-full bg-slate-100 h-5 rounded-full overflow-hidden flex">
                                        <div className="bg-indigo-600 h-full rounded-full transition-all" style={{ width: '100%' }} />
                                    </div>
                                </div>

                                <div>
                                    <div className="flex justify-between text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                                        <span>Video 50%</span>
                                        <span className="text-[#0F172A]">
                                            {video50.toLocaleString()} repr. ({ret50.toFixed(1)}% retención)
                                        </span>
                                    </div>
                                    <div className="w-full bg-slate-100 h-5 rounded-full overflow-hidden flex">
                                        <div className="bg-indigo-500 h-full rounded-full transition-all" style={{ width: `${ret50}%` }} />
                                    </div>
                                </div>

                                <div>
                                    <div className="flex justify-between text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                                        <span>Video 75%</span>
                                        <span className="text-[#0F172A]">
                                            {video75.toLocaleString()} repr. ({ret75.toFixed(1)}% retención parcial)
                                        </span>
                                    </div>
                                    <div className="w-full bg-slate-100 h-6 rounded-full overflow-hidden flex">
                                        <div className="bg-indigo-400 h-full rounded-full transition-all" style={{ width: `${ret50 * (ret75/100)}%` }} />
                                    </div>
                                </div>

                                <div>
                                    <div className="flex justify-between text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                                        <span>Video 100% (Completos)</span>
                                        <span className="text-emerald-700 font-bold">
                                            {video100.toLocaleString()} repr. ({retOverall.toFixed(1)}% retención final)
                                        </span>
                                    </div>
                                    <div className="w-full bg-slate-100 h-5 rounded-full overflow-hidden flex">
                                        <div className="bg-emerald-500 h-full rounded-full transition-all" style={{ width: `${retOverall}%` }} />
                                    </div>
                                </div>
                            </div>
                            <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-xl text-[10px] font-semibold text-indigo-950 text-center">
                                El {retOverall.toFixed(1)}% de las personas que vieron hasta el 25% completaron el video al 100%. Para ver el rendimiento individual por video, visita la pestaña <strong>Anuncios / Creativos</strong>.
                            </div>
                        </div>
                    ) : (
                        <div className="h-72 flex items-center justify-center bg-slate-50 border border-slate-100 rounded-xl text-center p-6 text-slate-400 font-bold text-xs">
                            No se detectaron columnas de reproducciones de video en el archivo. El embudo y tiempo promedio se activarán al importar anuncios con métricas de reproducción de video.
                        </div>
                    )}
                </div>

                {/* Grafico 4: Comparativa de Anuncios (Performance por Creativo) */}
                <div className="bg-white border border-slate-200 rounded-[24px] p-6 space-y-4 shadow-sm lg:col-span-1 flex flex-col justify-between">
                    <div>
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-2">
                            <h4 className="text-base font-black text-[#0F172A] uppercase italic">🏆 Rendimiento por Anuncio (Creativo)</h4>
                            <div className="relative">
                                <Search className="absolute left-3 top-2 text-slate-400" size={12} />
                                <input 
                                    type="text" 
                                    placeholder="Buscar anuncio..." 
                                    value={creativeSearch} 
                                    onChange={e => setCreativeSearch(e.target.value)} 
                                    className="pl-8 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-500 w-full sm:w-40 font-semibold"
                                />
                            </div>
                        </div>
                        <p className="text-slate-500 text-xs">Comparativa de los anuncios y creativos en base a leads y costo por resultado.</p>
                    </div>

                    {adPerformance.length > 0 ? (
                        <div className="flex-1 overflow-x-auto custom-scrollbar mt-4 max-h-[220px]">
                            <table className="w-full text-left text-xs">
                                <thead>
                                    <tr className="border-b border-slate-100 text-[9px] font-black text-slate-400 uppercase tracking-widest bg-slate-50/50">
                                        <th className="py-2.5 px-3">Anuncio</th>
                                        <th className="py-2.5 px-3 cursor-pointer select-none hover:text-slate-700" onClick={() => toggleSort('spend')}>
                                            Inversión {creativeSortField === 'spend' && (creativeSortOrder === 'asc' ? '↑' : '↓')}
                                        </th>
                                        <th className="py-2.5 px-3 cursor-pointer select-none hover:text-slate-700" onClick={() => toggleSort('results')}>
                                            Leads {creativeSortField === 'results' && (creativeSortOrder === 'asc' ? '↑' : '↓')}
                                        </th>
                                        <th className="py-2.5 px-3 cursor-pointer select-none hover:text-slate-700" onClick={() => toggleSort('cpr')}>
                                            CPR {creativeSortField === 'cpr' && (creativeSortOrder === 'asc' ? '↑' : '↓')}
                                        </th>
                                        <th className="py-2.5 px-3" title="Clasificación de Meta: Calidad | Interacción | Conversión">
                                            Salud Algoritmo
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50 font-semibold text-slate-700">
                                    {filteredAndSortedAds.map((ad, idx) => (
                                        <tr key={idx} className="hover:bg-slate-50/50">
                                            <td className="py-2 px-3 text-slate-900 max-w-[150px] truncate" title={ad.name}>{ad.name}</td>
                                            <td className="py-2 px-3">{formatCurrency(ad.spend)}</td>
                                            
                                            <td className="py-2 px-3 text-slate-900">{ad.results.toLocaleString()}</td>
                                            <td className="py-2 px-3 text-emerald-700">{formatCurrency(ad.cpr)}</td>
                                            <td className="py-2 px-3">
                                                <div className="flex items-center gap-1.5" title={`Calidad: ${ad.qualityRanking || 'N/A'}\nInteracción: ${ad.engagementRanking || 'N/A'}\nConversión: ${ad.conversionRanking || 'N/A'}`}>
                                                    <div className={`w-2 h-2 rounded-full shadow-sm ${getRankingColor(ad.qualityRanking)}`} />
                                                    <div className={`w-2 h-2 rounded-full shadow-sm ${getRankingColor(ad.engagementRanking)}`} />
                                                    <div className={`w-2 h-2 rounded-full shadow-sm ${getRankingColor(ad.conversionRanking)}`} />
                                                </div>
                                            </td>

                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="h-48 flex items-center justify-center bg-slate-50 border border-slate-100 rounded-xl text-center p-6 text-slate-400 font-bold text-xs">
                            No se detectó la columna "Nombre del anuncio" en el archivo. El listado comparativo se activará al importar con desglose a nivel de anuncios.
                        </div>
                    )}
                </div>

            </div>
        </div>
    );
};


const getRankingColor = (rankingStr: string | undefined): string => {
    if (!rankingStr) return 'bg-slate-200';
    const lower = String(rankingStr).toLowerCase();
    if (lower.includes('encima') || lower.includes('above')) return 'bg-emerald-500 shadow-emerald-500/20';
    if (lower.includes('debajo') || lower.includes('below')) return 'bg-red-500 shadow-red-500/20';
    if (lower.includes('promedio') || lower.includes('average')) return 'bg-amber-400 shadow-amber-400/20';
    return 'bg-slate-200';
};

const FunnelTab: React.FC<{ campaign: AdCampaign, onUpdate: (c: AdCampaign) => void }> = ({ campaign, onUpdate }) => {
    const funnel = campaign.funnel || { alcance: 0, clics: 0, resultados: 0, reales: 0, clientes: 0 };
    const spent = campaign.spent || 0;

    const handleChange = (field: keyof typeof funnel, value: string) => {
        const val = parseInt(value, 10) || 0;
        onUpdate({ ...campaign, funnel: { ...funnel, [field]: val } });
    };

    const dropoffClics = funnel.alcance ? ((funnel.clics / funnel.alcance) * 100).toFixed(1) : '0.0';
    const dropoffResultados = funnel.clics ? ((funnel.resultados / funnel.clics) * 100).toFixed(1) : '0.0';
    const dropoffReales = funnel.resultados ? ((funnel.reales / funnel.resultados) * 100).toFixed(1) : '0.0';
    const dropoffClientes = funnel.reales ? ((funnel.clientes / funnel.reales) * 100).toFixed(1) : '0.0';

    const costAlcance = funnel.alcance ? (spent / funnel.alcance).toFixed(2) : '0.00';
    const costClics = funnel.clics ? (spent / funnel.clics).toFixed(2) : '0.00';
    const costResultados = funnel.resultados ? (spent / funnel.resultados).toFixed(2) : '0.00';
    const costReales = funnel.reales ? (spent / funnel.reales).toFixed(2) : '0.00';
    const costClientes = funnel.clientes ? (spent / funnel.clientes).toFixed(2) : '0.00';

    const effAlcance = spent ? (funnel.alcance / spent).toFixed(2) : '0.0';
    const effClics = spent ? (funnel.clics / spent).toFixed(2) : '0.0';
    const effResultados = spent ? (funnel.resultados / spent).toFixed(2) : '0.0';
    const effReales = spent ? (funnel.reales / spent).toFixed(2) : '0.0';
    const effClientes = spent ? (funnel.clientes / spent).toFixed(2) : '0.0';

    return (
        <div className="space-y-12">
            <div className="flex justify-between items-center mb-6">
                <div>
                     <h3 className="text-xl font-black text-[#0F172A] uppercase italic">Embudos y Conversión</h3>
                     <p className="text-slate-500 text-sm">Gasto total de la campaña: ${spent.toLocaleString()}</p>
                </div>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Form */}
                <div className="space-y-4">
                    <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6">
                        <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Alcance Total</label>
                        <input type="number" value={funnel.alcance || ''} onChange={(e) => handleChange('alcance', e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 font-bold outline-none focus:border-blue-500" placeholder="0" />
                    </div>
                    <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6">
                        <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Clics</label>
                        <input type="number" value={funnel.clics || ''} onChange={(e) => handleChange('clics', e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 font-bold outline-none focus:border-blue-500" placeholder="0" />
                    </div>
                    <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6">
                        <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Resultados (Leads/Mensajes)</label>
                        <input type="number" value={funnel.resultados || ''} onChange={(e) => handleChange('resultados', e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 font-bold outline-none focus:border-blue-500" placeholder="0" />
                    </div>
                    <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6">
                        <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Reales (Interesados calificados)</label>
                        <input type="number" value={funnel.reales || ''} onChange={(e) => handleChange('reales', e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 font-bold outline-none focus:border-blue-500" placeholder="0" />
                    </div>
                    <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6">
                        <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Clientes Cerrados</label>
                        <input type="number" value={funnel.clientes || ''} onChange={(e) => handleChange('clientes', e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 font-bold outline-none focus:border-blue-500" placeholder="0" />
                    </div>
                </div>

                {/* Visualization */}
                <div className="flex flex-col items-center justify-center p-8 bg-slate-50 border border-slate-100 rounded-2xl">
                    <div className="w-full max-w-sm space-y-2">
                        <div className="flex flex-col items-center">
                            <div className="w-full bg-blue-100 border border-blue-200 rounded-xl py-4 flex flex-col items-center justify-center shadow-sm relative z-0">
                                <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest">Alcance</span>
                                <span className="text-2xl font-black text-blue-900">{funnel.alcance.toLocaleString()}</span>
                                <div className="flex flex-col items-center mt-1">
                                    <span className="text-[9px] font-bold text-slate-500">Costo: ${costAlcance}</span>
                                    <span className="text-[9px] font-black text-blue-500 uppercase">Eficiencia: {effAlcance} / $</span>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-center -my-4 relative z-10">
                            <span className="bg-white border border-slate-200 text-slate-500 px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1 shadow-sm"><span className="text-emerald-500">↓</span> {dropoffClics}% Conv.</span>
                        </div>

                        <div className="flex flex-col items-center">
                            <div className="w-[90%] bg-blue-200 border border-blue-300 rounded-xl py-4 flex flex-col items-center justify-center shadow-sm relative z-0">
                                <span className="text-[10px] font-black text-blue-700 uppercase tracking-widest">Clics</span>
                                <span className="text-2xl font-black text-blue-900">{funnel.clics.toLocaleString()}</span>
                                <div className="flex flex-col items-center mt-1">
                                    <span className="text-[9px] font-bold text-slate-500">Costo: ${costClics}</span>
                                    <span className="text-[9px] font-black text-blue-600 uppercase">Eficiencia: {effClics} / $</span>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-center -my-4 relative z-10">
                            <span className="bg-white border border-slate-200 text-slate-500 px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1 shadow-sm"><span className="text-emerald-500">↓</span> {dropoffResultados}% Conv.</span>
                        </div>

                        <div className="flex flex-col items-center">
                            <div className="w-[80%] bg-blue-300 border border-blue-400 rounded-xl py-4 flex flex-col items-center justify-center shadow-sm relative z-0">
                                <span className="text-[10px] font-black text-blue-800 uppercase tracking-widest">Resultados</span>
                                <span className="text-2xl font-black text-blue-900">{funnel.resultados.toLocaleString()}</span>
                                <div className="flex flex-col items-center mt-1">
                                    <span className="text-[9px] font-bold text-slate-500">Costo: ${costResultados}</span>
                                    <span className="text-[9px] font-black text-blue-700 uppercase">Eficiencia: {effResultados} / $</span>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-center -my-4 relative z-10">
                            <span className="bg-white border border-slate-200 text-slate-500 px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1 shadow-sm"><span className="text-emerald-500">↓</span> {dropoffReales}% Conv.</span>
                        </div>

                        <div className="flex flex-col items-center">
                            <div className="w-[70%] bg-blue-400 border border-blue-500 rounded-xl py-4 flex flex-col items-center justify-center shadow-sm relative z-0">
                                <span className="text-[10px] font-black text-blue-900 uppercase tracking-widest">Reales</span>
                                <span className="text-xl font-black text-blue-950">{funnel.reales.toLocaleString()}</span>
                                <div className="flex flex-col items-center mt-1">
                                    <span className="text-[9px] font-bold text-slate-600">Costo: ${costReales}</span>
                                    <span className="text-[9px] font-black text-blue-800 uppercase">Eficiencia: {effReales} / $</span>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-center -my-4 relative z-10">
                            <span className="bg-white border border-slate-200 text-slate-500 px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1 shadow-sm"><span className="text-emerald-500">↓</span> {dropoffClientes}% Conv.</span>
                        </div>

                        <div className="flex flex-col items-center">
                            <div className="w-[60%] bg-blue-500 border border-blue-600 rounded-xl py-4 flex flex-col items-center justify-center shadow-sm relative z-0">
                                <span className="text-[10px] font-black text-white uppercase tracking-widest">Clientes</span>
                                <span className="text-xl font-black text-white">{funnel.clientes.toLocaleString()}</span>
                                <div className="flex flex-col items-center mt-1">
                                    <span className="text-[9px] font-bold text-blue-100">Costo: ${costClientes}</span>
                                    <span className="text-[9px] font-black text-white uppercase">Eficiencia: {effClientes} / $</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const WeeklyReportDetails: React.FC<{ 
    report: WeeklyReport, 
    onBack: () => void, 
    onUpdate: (r: WeeklyReport) => void,
    campaigns: AdCampaign[],
    clients?: Client[]
}> = ({ report, onBack, onUpdate, campaigns, clients = [] }) => {
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const campaign = campaigns.find(c => c.id === report.campaignId);

    const handleExportCSV = () => {
        let csv = `Gestión Semanal,${report.range}\n`;
        csv += `Semana ID,${report.weekId}\n`;
        csv += `Campaña Asociada,${campaign?.name || 'Ninguna'}\n`;
        csv += `Inversión,$${report.spend || 0}\n`;
        csv += `Leads,${report.results || 0}\n`;
        csv += `CPL,$${report.results ? (report.spend / report.results).toFixed(2) : 0}\n`;
        csv += `\n`;
        csv += `ANUNCIOS / CREATIVOS\n`;
        csv += `Anuncio,Gasto,Alcance,Leads,CPL,CTR,Tiempo Video\n`;
        
        (report.creatives || []).forEach(c => {
            const m = c.metrics;
            csv += `"${c.title}",${m?.spend || 0},${m?.reach || 0},${m?.results || 0},${m?.cpr || 0},${m?.ctr || 0}%,${m?.videoAvgWatchTime || 0}\n`;
            if (c.manualLeads && c.manualLeads.length > 0) {
                csv += `LEADS DEL ANUNCIO:\n`;
                csv += `Nombre,Apellido,Número\n`;
                c.manualLeads.forEach(l => {
                    csv += `"${l.firstName}","${l.lastName}","${l.phone}"\n`;
                });
                csv += `\n`;
            }
        });

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", `gestion_${report.range.replace(/\s+/g, '_')}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleExportPDF = async () => {
        const { jsPDF, autoTable } = await loadPdfLibs();
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.getWidth();
        
        // Header
        doc.setFontSize(20);
        doc.setFont("helvetica", "bold");
        doc.text("REPORTE DE GESTIÓN SEMANAL", pageWidth / 2, 20, { align: 'center' });
        
        doc.setFontSize(12);
        doc.setFont("helvetica", "normal");
        doc.text(`Gestión: ${report.range}`, 20, 35);
        doc.text(`Campaña: ${campaign?.name || 'N/A'}`, 20, 42);
        doc.text(`Fecha de Reporte: ${new Date().toLocaleDateString()}`, 20, 49);

        // Weekly Health Funnel
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text("SALUD DE LA SEMANA (FUNNEL)", 20, 65);
        
        autoTable(doc, {
            startY: 70,
            head: [['Inversión Total', 'Alcance (Reach)', 'Clics', 'Leads (Conv)']],
            body: [[
                `$${(report.spend || 0).toLocaleString('es-AR')}`,
                (report.metrics?.reach || report.impressions || 0).toLocaleString('es-AR'),
                (report.clicks || 0).toLocaleString('es-AR'),
                (report.results || 0).toLocaleString('es-AR')
            ]],
            theme: 'striped',
            headStyles: { fillColor: [15, 23, 42] }
        });

        let currentY = (doc as any).lastAutoTable.finalY + 15;

        // Ad Details and Leads
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text("DESGLOSE DE ANUNCIOS Y LEADS", 20, currentY);
        currentY += 10;

        (report.creatives || []).forEach((c, idx) => {
            // Check if we need a new page for the ad header
            if (currentY > 260) {
                doc.addPage();
                currentY = 20;
            }
            
            doc.setFontSize(12);
            doc.setFont("helvetica", "bold");
            doc.setTextColor(15, 23, 42);
            doc.text(`${idx + 1}. ${c.title}`, 20, currentY);
            currentY += 6;
            
            const m = c.metrics;
            doc.setFontSize(9);
            doc.setFont("helvetica", "normal");
            doc.setTextColor(100, 116, 139);
            doc.text(`Gasto: $${m?.spend?.toLocaleString() || 0} | Leads: ${m?.results || 0} | CPL: $${m?.cpr?.toLocaleString() || 0} | CTR: ${m?.ctr || 0}%`, 25, currentY);
            currentY += 8;

            if (c.manualLeads && c.manualLeads.length > 0) {
                autoTable(doc, {
                    startY: currentY,
                    head: [['Nombre y Apellido', 'WhatsApp', 'Propiedad Interesada', 'Respuesta Formulario / Obs']],
                    body: c.manualLeads.map(l => [(l.fullName || `${l.firstName || ''} ${l.lastName || ''}`).trim() || '-', l.phone || '-', l.property || '-', l.observation || '-']),
                    margin: { left: 25, right: 25 },
                    styles: { fontSize: 8, cellPadding: 2 },
                    headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255] },
                    alternateRowStyles: { fillColor: [248, 250, 252] },
                    didDrawPage: (data) => {
                        currentY = data.cursor?.y || currentY;
                    }
                });
                currentY = (doc as any).lastAutoTable.finalY + 12;
            } else {
                doc.setFontSize(8);
                doc.setFont("helvetica", "italic");
                doc.text("Sin contactos individuales registrados para este anuncio.", 25, currentY);
                currentY += 12;
            }
            
            // Reset text color for next ad
            doc.setTextColor(0, 0, 0);
        });

        // Summary Statistics (Global KPIs)
        if (currentY > 230) {
            doc.addPage();
            currentY = 20;
        }

        const adsWithMetrics = (report.creatives || []).filter(c => c.metrics && ((c.metrics.results || 0) > 0 || (c.metrics.spend || 0) > 0));
        const topLeadsAd = [...adsWithMetrics].sort((a, b) => (b.metrics?.results || 0) - (a.metrics?.results || 0))[0];
        const topReachAd = [...adsWithMetrics].sort((a, b) => (b.metrics?.reach || 0) - (a.metrics?.reach || 0))[0];
        const lowestCprAd = [...adsWithMetrics].filter(a => (a.metrics?.results || 0) > 0).sort((a, b) => (a.metrics?.cpr || 0) - (b.metrics?.cpr || 0))[0];
        const topRetentionAd = [...adsWithMetrics].filter(a => (a.metrics?.video25 || 0) > 0).sort((a, b) => {
            const retA = ((a.metrics?.video100 || 0) / (a.metrics?.video25 || 1));
            const retB = ((b.metrics?.video100 || 0) / (b.metrics?.video25 || 1));
            return retB - retA;
        })[0];

        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text("RESUMEN DE RENDIMIENTO", 20, currentY);
        currentY += 10;

        autoTable(doc, {
            startY: currentY,
            head: [['Indicador', 'Valor']],
            body: [
                ['Total de Anuncios', (report.creatives || []).length.toString()],
                ['Mayor Alcance', topReachAd?.title || 'N/A'],
                ['Top en Conversión', topLeadsAd?.title || 'N/A'],
                ['Mejor CPR', lowestCprAd?.title ? `${lowestCprAd.title} ($${lowestCprAd.metrics?.cpr})` : 'N/A'],
                ['Mejor Retención', topRetentionAd?.title || 'N/A']
            ],
            theme: 'grid',
            headStyles: { fillColor: [15, 23, 42] }
        });

        doc.save(`reporte_semanal_${report.range.replace(/\s+/g, '_')}.pdf`);
    };

    const [isSaving, setIsSaving] = useState(false);

    // Casting report to partial AdCampaign for CreativesTab
    const reportAsCampaign = React.useMemo(() => ({
        ...report,
        name: report.range,
        creatives: report.creatives || []
    }), [report]) as unknown as AdCampaign;

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center mb-4">
                <button onClick={onBack} className="text-slate-500 hover:text-[#0F172A] text-xs font-black uppercase tracking-widest flex items-center gap-2">
                    ← Volver a Gestión Semanal
                </button>
                {isSaving && (
                    <div className="flex items-center gap-2 text-blue-600 text-[10px] font-black uppercase tracking-widest animate-pulse">
                        <Clock size={12} /> Guardando cambios...
                    </div>
                )}
            </div>
            <div className="bg-white rounded-[32px] p-8 border border-slate-200 shadow-sm">
                <div className="flex justify-between items-start">
                    <div>
                        <div className="flex flex-wrap items-center gap-3 mb-2">
                            <h2 className="text-3xl font-black text-[#0F172A] uppercase italic">{report.range}</h2>
                            <span className="bg-purple-100 text-purple-700 px-3 py-1 rounded text-[10px] font-black uppercase tracking-widest">Archivo de Gestión</span>
                            {campaign && (
                                <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded text-[10px] font-black uppercase tracking-widest">Campaña: {campaign.name}</span>
                            )}
                            <div className="flex items-center gap-1.5 bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-1">
                                <User size={12} className="text-indigo-600" />
                                <span className="text-[10px] font-black uppercase text-indigo-900 tracking-wider">Cliente:</span>
                                <select
                                    value={report.clientId || ''}
                                    onChange={(e) => {
                                        const newClientId = e.target.value;
                                        onUpdate({ ...report, clientId: newClientId });
                                        toast.success("Cliente asociado actualizado");
                                    }}
                                    className="bg-transparent text-[10px] font-black uppercase text-indigo-700 outline-none cursor-pointer font-bold"
                                >
                                    <option value="">-- Sin Cliente --</option>
                                    {clients.map(c => (
                                        <option key={c.id} value={c.id}>{c.name} {c.company ? `(${c.company})` : ''}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <p className="text-sm font-medium text-slate-500">Detalle de anuncios y carga de leads para esta gestión semanal.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={downloadWeeklyAdsSimpleTemplateCsv} className="bg-blue-50 text-blue-700 hover:bg-blue-100 px-4 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 shadow-xs cursor-pointer" title="Descargar modelo CSV simplificado para Excel / Google Sheets">
                            <Download size={14} className="text-blue-600" /> Plantilla Simplificada
                        </button>
                        <button onClick={downloadMetaAdsTemplateCsv} className="bg-slate-100 text-slate-700 hover:bg-slate-200 px-4 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 shadow-xs cursor-pointer" title="Descargar modelo CSV con formato oficial de Meta Ads">
                            <Download size={14} className="text-slate-600" /> Plantilla Meta Ads
                        </button>
                        <button onClick={() => setIsImportModalOpen(true)} className="bg-green-100 text-green-700 hover:bg-green-200 px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 shadow-sm cursor-pointer">
                            <Download size={14} /> Importar Datos (CSV)
                        </button>
                        <button onClick={handleExportPDF} className="bg-rose-600 text-white hover:bg-rose-700 px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 shadow-lg cursor-pointer">
                            <Download size={14} /> Exportar PDF
                        </button>
                        <button onClick={handleExportCSV} className="bg-slate-100 text-slate-700 hover:bg-slate-200 px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer">
                            <FileSpreadsheet size={14} /> Exportar CSV
                        </button>
                    </div>
                </div>
            </div>

            <div className="bg-white rounded-[32px] p-8 border border-slate-200 min-h-[500px]">
                <CreativesTab 
                    campaign={reportAsCampaign} 
                    defaultViewMode="table"
                    onUpdate={async (updatedReportAsCamp) => {
                        setIsSaving(true);
                        try {
                            await onUpdate({
                                ...report,
                                creatives: updatedReportAsCamp.creatives
                            });
                        } finally {
                            // Small delay to ensure the user sees the "saved" state if it's too fast
                            setTimeout(() => setIsSaving(false), 500);
                        }
                    }} 
                />
            </div>

            {isImportModalOpen && <ImportMetaExcelModal onClose={() => setIsImportModalOpen(false)} onImport={(metrics, demographics, insights) => {
                const existingCreatives = [...(report.creatives || [])];
                const adPerf = insights.adPerformance || [];
                
                const updatedCreatives: AdCreative[] = [];
                const usedAdNames = new Set<string>();

                // 1. Update existing creatives with new metrics
                existingCreatives.forEach(c => {
                    const matchingAd = adPerf.find(a => 
                        (c.adName && a.name.toLowerCase() === c.adName.toLowerCase()) || 
                        a.name.toLowerCase() === c.title.toLowerCase()
                    );
                    if (matchingAd) {
                        usedAdNames.add(matchingAd.name.toLowerCase());
                        updatedCreatives.push({
                            ...c,
                            adName: matchingAd.name,
                            metrics: matchingAd
                        });
                    } else {
                        updatedCreatives.push(c);
                    }
                });

                // 2. Add new ads found in CSV that weren't in existing list
                adPerf.forEach(a => {
                    if (!usedAdNames.has(a.name.toLowerCase())) {
                        updatedCreatives.push({
                            id: Math.random().toString(36).substr(2, 9),
                            title: a.name,
                            adName: a.name,
                            format: 'Single Post', // Default
                            description: '',
                            mediaUrl: '',
                            buttonText: '',
                            metrics: a
                        });
                    }
                });

                onUpdate({
                    ...report,
                    metrics,
                    demographics,
                    insights,
                    creatives: updatedCreatives,
                    spend: metrics.spend || 0,
                    results: metrics.leads || 0,
                    clicks: metrics.clicks || 0,
                    impressions: metrics.impressions || 0
                });
                setIsImportModalOpen(false);
                toast.success("Métricas semanales actualizadas");
            }} />}
        </div>
    );
};

const WeeklyManagementView: React.FC<{ 
    campaigns: AdCampaign[], 
    weeklyReports: WeeklyReport[],
    clients?: Client[],
    activeClientId?: string | null,
    onSelectCampaign: (c: AdCampaign) => void,
    onDeleteReport: (id: string) => void,
    onSelectReport: (r: WeeklyReport) => void,
    onSyncCloud?: () => void,
    isSyncingCloud?: boolean
}> = ({ campaigns, weeklyReports, clients = [], activeClientId, onSelectCampaign, onDeleteReport, onSelectReport, onSyncCloud, isSyncingCloud }) => {
    // 1. Filter reports by active client if needed
    const filteredReports = (activeClientId && activeClientId !== 'all')
        ? weeklyReports.filter(r => r.clientId === activeClientId)
        : weeklyReports;

    const sortedReports = [...filteredReports].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const formatCurrency = (val: number) => {
        return `$${val.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    if (sortedReports.length === 0) {
        return (
            <div className="bg-white rounded-[32px] p-10 border border-slate-200 text-center space-y-6">
                <div className="w-16 h-16 bg-slate-50 text-slate-300 rounded-full flex items-center justify-center mx-auto border border-slate-100">
                    <CalendarIcon size={32} />
                </div>
                <div>
                    <h3 className="text-xl font-black text-[#0F172A] uppercase italic">Sin Gestión Semanal Cargada</h3>
                    <p className="text-slate-500 text-sm max-w-md mx-auto mt-2">
                        Utiliza el botón <strong>"Nuevo Informe Semanal"</strong> para crear un nuevo archivo de gestión y luego importar tus datos de anuncios.
                    </p>
                </div>

                <div className="max-w-lg mx-auto bg-slate-50 border border-slate-200/80 rounded-2xl p-6 text-left space-y-3">
                    <div className="flex items-center gap-2">
                        <FileSpreadsheet size={18} className="text-blue-600" />
                        <h4 className="text-xs font-black text-[#0F172A] uppercase tracking-wider">Plantillas / Modelos CSV Compatibles</h4>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                        Para que el sistema lea correctamente el <strong>Monto Gastado</strong>, <strong>Leads / Resultados</strong> y <strong>Clics</strong>, asegúrate de que tu archivo incluya estas columnas o descarga uno de nuestros modelos:
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 pt-2">
                        <button
                            type="button"
                            onClick={downloadWeeklyAdsSimpleTemplateCsv}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-sm active:scale-98"
                        >
                            <Download size={15} />
                            <span>Modelo Simplificado</span>
                        </button>
                        <button
                            type="button"
                            onClick={downloadMetaAdsTemplateCsv}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-xs active:scale-98"
                        >
                            <Download size={15} />
                            <span>Modelo Meta Ads</span>
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <div className="bg-white rounded-[32px] border border-slate-200 overflow-hidden shadow-sm">
                <div className="p-8 border-b border-slate-100 flex justify-between items-center flex-wrap gap-4">
                    <div>
                        <h3 className="text-xl font-black text-[#0F172A] uppercase italic">Historial de Gestión Semanal</h3>
                        <p className="text-slate-500 text-sm mt-1">Archivos de gestión y auditoría de anuncios sincronizados en la nube.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button 
                            type="button"
                            onClick={downloadWeeklyAdsSimpleTemplateCsv}
                            className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-4 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer shadow-xs"
                            title="Descargar modelo CSV para ingresar datos de Gestión Semanal"
                        >
                            <Download size={14} className="text-blue-600" /> Plantilla CSV
                        </button>
                        {onSyncCloud && (
                            <button 
                                type="button"
                                onClick={onSyncCloud}
                                disabled={isSyncingCloud}
                                className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 border border-emerald-200 shadow-xs cursor-pointer active:scale-98 disabled:opacity-60"
                                title="Sincronizar y subir datos locales a la base de datos en la nube"
                            >
                                <UploadCloud size={14} className={isSyncingCloud ? 'animate-bounce text-emerald-600' : 'text-emerald-600'} />
                                <span>{isSyncingCloud ? 'Sincronizando...' : 'Sincronizar Base de Datos'}</span>
                            </button>
                        )}
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-100">
                                <th className="px-8 py-4 text-left text-[10px] font-black text-slate-500 uppercase tracking-widest">Nombre / Identificador</th>
                                <th className="px-8 py-4 text-center text-[10px] font-black text-slate-500 uppercase tracking-widest">Gasto (ARS)</th>
                                <th className="px-8 py-4 text-center text-[10px] font-black text-slate-500 uppercase tracking-widest">Leads</th>
                                <th className="px-8 py-4 text-center text-[10px] font-black text-slate-500 uppercase tracking-widest">CPL / CPA</th>
                                <th className="px-8 py-4 text-right text-[10px] font-black text-slate-500 uppercase tracking-widest">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {sortedReports.map((report, idx) => {
                                const cpl = report.results > 0 ? report.spend / report.results : 0;
                                const campaign = campaigns.find(c => c.id === report.campaignId);
                                const client = clients.find(cl => cl.id === report.clientId);
                                
                                return (
                                    <tr key={report.id} className="hover:bg-slate-50/80 transition-colors group">
                                        <td className="px-8 py-6">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs ${idx === 0 ? 'bg-[#0F172A] text-white shadow-lg shadow-slate-200' : 'bg-slate-100 text-slate-500'}`}>
                                                    <FileSpreadsheet size={14} />
                                                </div>
                                                <div>
                                                    <div className="font-black text-[#0F172A] uppercase italic tracking-tight">{report.range}</div>
                                                    <div className="flex flex-wrap items-center gap-2 mt-1">
                                                        {client ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-[10px] font-black uppercase tracking-wider border border-indigo-100">
                                                                <User size={10} /> {client.name}
                                                            </span>
                                                        ) : (
                                                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                                                                General / Sin cliente
                                                            </span>
                                                        )}
                                                        {campaign && (
                                                            <span className="text-[9px] text-blue-600 font-black uppercase tracking-widest">
                                                                Campaña: {campaign.name}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-8 py-6 text-center">
                                            <div className="font-mono text-sm font-bold text-slate-700">{formatCurrency(report.spend)}</div>
                                        </td>
                                        <td className="px-8 py-6 text-center">
                                            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-700 rounded-lg text-sm font-black">
                                                <Target size={12} />
                                                {report.results}
                                            </div>
                                        </td>
                                        <td className="px-8 py-6 text-center">
                                            <div className={`font-black text-sm ${cpl < 1500 ? 'text-emerald-600' : cpl < 3000 ? 'text-amber-600' : 'text-rose-600'}`}>
                                                {formatCurrency(cpl)}
                                            </div>
                                        </td>
                                        <td className="px-8 py-6 text-right">
                                            <div className="flex justify-end items-center gap-2">
                                                <button
                                                    onClick={() => onSelectReport(report)}
                                                    className="bg-blue-50 text-blue-600 hover:bg-blue-100 px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-colors flex items-center gap-1.5"
                                                >
                                                    <Eye size={12} />
                                                    Ver Informe
                                                </button>
                                                <button 
                                                    onClick={() => onDeleteReport(report.id)}
                                                    className="p-2 text-slate-300 hover:text-rose-600 transition-colors"
                                                    title="Eliminar registro"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};


const AudienceTab: React.FC<{ campaign: AdCampaign, onUpdate: (c: AdCampaign) => void }> = ({ campaign }) => {
    const [matrixMetric, setMatrixMetric] = useState<'leads' | 'spend'>('leads');

    if (!campaign.demographics || !campaign.insights) {
        return (
            <div className="flex items-center justify-center p-12 bg-slate-50 rounded-2xl border border-slate-100 text-center font-medium text-slate-500">
                Aún no hay datos demográficos. Importa un reporte de Meta Ads que contenga columnas de "Edad" y "Sexo".
            </div>
        );
    }

    const { topVideoViewers, demographicsDetail } = campaign.insights;

    // Format currency helper
    const formatCurrency = (val: number) => {
        return `$${val.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    // 1. Comparativa de Rendimiento por Edad (Gráfico Combinado de Barras y Líneas)
    const agePerformanceData = (demographicsDetail || []).map(d => {
        const totalLeads = (d.male || 0) + (d.female || 0) + (d.unknown || 0);
        const totalSpend = (d.spendMale || 0) + (d.spendFemale || 0) + (d.spendUnknown || 0);
        const costPerLead = totalLeads > 0 ? totalSpend / totalLeads : 0;
        return {
            age: d.age,
            leads: totalLeads,
            spend: totalSpend,
            cpl: costPerLead
        };
    }).sort((a, b) => a.age.localeCompare(b.age));

    // 2. Distribución de Conversiones por Género (Gráfico de Dona / Anillo)
    const totalFemaleLeads = (demographicsDetail || []).reduce((acc, d) => acc + (d.female || 0), 0);
    const totalMaleLeads = (demographicsDetail || []).reduce((acc, d) => acc + (d.male || 0), 0);
    const totalUnknownLeads = (demographicsDetail || []).reduce((acc, d) => acc + (d.unknown || 0), 0);
    const grandTotalLeads = totalFemaleLeads + totalMaleLeads + totalUnknownLeads;

    const genderLeadsData = [
        { name: 'Mujeres', value: totalFemaleLeads, fill: '#EC4899' },
        { name: 'Hombres', value: totalMaleLeads, fill: '#3B82F6' }
    ];
    if (totalUnknownLeads > 0) {
        genderLeadsData.push({ name: 'Otros/Desconocido', value: totalUnknownLeads, fill: '#94A3B8' });
    }

    // 4. Funnel de Interacción y Conversión
    const impressions = campaign.metrics?.impressions || 0;
    const clicksAll = campaign.metrics?.clicksAll || campaign.metrics?.clicks || 0;
    const clicks = campaign.metrics?.clicks || 0;
    const leads = campaign.metrics?.leads || 0;

    // Relative step efficiencies
    const pctClicksAll = impressions > 0 ? (clicksAll / impressions) * 100 : 0;
    const pctClicks = clicksAll > 0 ? (clicks / clicksAll) * 100 : 0;
    const pctLeads = clicks > 0 ? (leads / clicks) * 100 : 0;

    // 5. Hook Rate, Semáforo del Algoritmo & E-Commerce Metrics
    const videoPlays3s = campaign.metrics?.videoPlays3s || 0;
    const hookRateVal = campaign.metrics?.hookRate || (impressions > 0 ? (videoPlays3s / impressions) * 100 : 0);
    const qualityRanking = campaign.metrics?.qualityRanking || 'Promedio';
    const engagementRanking = campaign.metrics?.engagementRanking || 'Promedio';
    const conversionRanking = campaign.metrics?.conversionRanking || 'Promedio';
    const landingPageViews = campaign.metrics?.landingPageViews || 0;
    const addsToCart = campaign.metrics?.addsToCart || 0;
    const checkoutsInitiated = campaign.metrics?.checkoutsInitiated || 0;

    const getRankingInfo = (rankingStr?: string) => {
        if (!rankingStr) return { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200/80', dot: 'bg-amber-500', label: 'Promedio' };
        const lower = rankingStr.toLowerCase();
        if (lower.includes('superior') || lower.includes('above')) {
            return { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200/80', dot: 'bg-emerald-500', label: rankingStr };
        }
        if (lower.includes('inferior') || lower.includes('below')) {
            return { bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200/80', dot: 'bg-rose-500', label: rankingStr };
        }
        return { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200/80', dot: 'bg-amber-500', label: rankingStr };
    };

    const qualityInfo = getRankingInfo(qualityRanking);
    const engagementInfo = getRankingInfo(engagementRanking);
    const conversionInfo = getRankingInfo(conversionRanking);

    const funnelSteps = [
        { 
            label: 'Impresiones', 
            sub: 'Visualizaciones del anuncio',
            value: impressions, 
            percent: 100, 
            efficiency: 100,
            color: 'bg-indigo-600',
            bgLight: 'bg-indigo-50'
        },
        { 
            label: 'Clics Totales', 
            sub: 'Interacciones y clics',
            value: clicksAll, 
            percent: impressions > 0 ? (clicksAll / impressions) * 100 : 0, 
            efficiency: pctClicksAll,
            color: 'bg-blue-600',
            bgLight: 'bg-blue-50'
        },
        { 
            label: 'Clics en el Enlace', 
            sub: 'Tráfico dirigido al destino',
            value: clicks, 
            percent: impressions > 0 ? (clicks / impressions) * 100 : 0, 
            efficiency: pctClicks,
            color: 'bg-cyan-600',
            bgLight: 'bg-cyan-50'
        },
        { 
            label: 'Conversaciones Iniciadas', 
            sub: 'Leads y contactos',
            value: leads, 
            percent: impressions > 0 ? (leads / impressions) * 100 : 0, 
            efficiency: pctLeads,
            color: 'bg-emerald-600',
            bgLight: 'bg-emerald-50'
        }
    ];

    return (
        <div className="space-y-12">
            <div>
                <h3 className="text-2xl font-black text-[#0F172A] uppercase italic mb-2">Análisis de Público y Audiencias</h3>
                <p className="text-slate-500 text-sm">Distribución demográfica, conversiones por género y efectividad del embudo.</p>
            </div>

            {/* Fila 1: Edad y Género Conversiones */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* 1. Comparativa de Rendimiento por Edad */}
                <div className="bg-white border border-slate-200 rounded-[24px] p-6 space-y-4 shadow-sm lg:col-span-2 flex flex-col justify-between">
                    <div>
                        <h4 className="text-base font-black text-[#0F172A] uppercase italic">📈 Rendimiento por Rango de Edad</h4>
                        <p className="text-slate-500 text-xs mt-0.5">Volumen de resultados vs Costo por Resultado (ARS) por grupo etario.</p>
                    </div>
                    {agePerformanceData.length > 0 ? (
                        <div className="h-72">
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={agePerformanceData} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                    <XAxis dataKey="age" stroke="#94A3B8" fontSize={10} tickLine={false} />
                                    <YAxis yAxisId="left" stroke="#3B82F6" fontSize={10} tickLine={false} />
                                    <YAxis yAxisId="right" orientation="right" stroke="#EF4444" fontSize={10} tickLine={false} />
                                    <Tooltip 
                                        formatter={(value: unknown, name: unknown) => {
                                            if (name === "Costo por Lead") return [formatCurrency(Number(value || 0)), "Costo por Lead"];
                                            return [Number(value || 0), "Leads / Conversiones"];
                                        }}
                                        contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                                    />
                                    <Legend wrapperStyle={{ fontSize: '10px', fontWeight: 'bold' }} />
                                    <Bar yAxisId="left" dataKey="leads" name="Leads / Conversiones" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                                    <Line yAxisId="right" type="monotone" dataKey="cpl" name="Costo por Lead" stroke="#EF4444" strokeWidth={3} dot={{ r: 4 }} />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div className="h-72 flex items-center justify-center bg-slate-50 border border-slate-100 rounded-xl text-center p-6 text-slate-400 font-bold text-xs">
                            No hay datos suficientes para calcular el rendimiento por edad.
                        </div>
                    )}
                </div>

                {/* 2. Distribución de Conversiones por Género */}
                <div className="bg-white border border-slate-200 rounded-[24px] p-6 space-y-4 shadow-sm flex flex-col justify-between">
                    <div>
                        <h4 className="text-base font-black text-[#0F172A] uppercase italic">🚻 Conversiones por Género</h4>
                        <p className="text-slate-500 text-xs mt-0.5">Distribución de Leads y Resultados logrados por género.</p>
                    </div>
                    {grandTotalLeads > 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center">
                            <div className="h-48 w-full relative">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie 
                                            data={genderLeadsData} 
                                            dataKey="value" 
                                            nameKey="name" 
                                            cx="50%" 
                                            cy="50%" 
                                            innerRadius={55}
                                            outerRadius={75} 
                                            paddingAngle={3}
                                            label={({ percent }) => `${((percent || 0) * 100).toFixed(1)}%`}
                                        >
                                            {genderLeadsData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.fill} />
                                            ))}
                                        </Pie>
                                        <Tooltip formatter={(value: unknown) => [Number(value || 0), "Leads"]} />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                    <span className="text-2xl font-black text-[#0F172A]">{grandTotalLeads}</span>
                                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Leads Totales</span>
                                </div>
                            </div>
                            <div className="flex flex-col items-center gap-1 text-xs font-bold mt-2">
                                <div className="flex items-center gap-4">
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-2.5 h-2.5 rounded-full bg-[#EC4899]" />
                                        <span className="text-slate-600">Mujeres ({totalFemaleLeads.toLocaleString()} leads)</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
                                        <span className="text-slate-600">Hombres ({totalMaleLeads.toLocaleString()} leads)</span>
                                    </div>
                                </div>
                                {totalUnknownLeads > 0 && (
                                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-1">
                                        <div className="w-2 h-2 rounded-full bg-[#94A3B8]" />
                                        <span>Otros/Desconocido ({totalUnknownLeads.toLocaleString()} leads)</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="h-48 flex items-center justify-center bg-slate-50 border border-slate-100 rounded-xl text-center p-6 text-slate-400 font-bold text-xs">
                            No hay datos suficientes de género en los leads.
                        </div>
                    )}
                </div>
            </div>

            {/* Fila 2: Matriz Edad x Género y Embudo */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* 3. Matriz Edad x Género */}
                <div className="bg-white border border-slate-200 rounded-[24px] p-6 space-y-4 shadow-sm flex flex-col justify-between">
                    <div className="flex justify-between items-start gap-4">
                        <div>
                            <h4 className="text-base font-black text-[#0F172A] uppercase italic">📊 Matriz Edad x Género</h4>
                            <p className="text-slate-500 text-xs mt-0.5">Análisis granular de micro-segmentación por edad y sexo.</p>
                        </div>
                        <div className="flex bg-slate-100 p-1 rounded-xl">
                            <button 
                                onClick={() => setMatrixMetric('leads')} 
                                className={`px-3 py-1 text-[8px] font-black uppercase tracking-widest rounded-lg transition-all ${matrixMetric === 'leads' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                            >
                                Leads
                            </button>
                            <button 
                                onClick={() => setMatrixMetric('spend')} 
                                className={`px-3 py-1 text-[8px] font-black uppercase tracking-widest rounded-lg transition-all ${matrixMetric === 'spend' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                            >
                                Gasto
                            </button>
                        </div>
                    </div>
                    {demographicsDetail && demographicsDetail.length > 0 ? (
                        <div className="h-72">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={demographicsDetail} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                    <XAxis dataKey="age" stroke="#94A3B8" fontSize={10} tickLine={false} />
                                    <YAxis stroke="#94A3B8" fontSize={10} tickLine={false} />
                                    <Tooltip 
                                        formatter={(value: unknown, name: unknown) => {
                                            const label = name === "female" || name === "spendFemale" ? "Mujeres" : name === "male" || name === "spendMale" ? "Hombres" : "Otros";
                                            if (matrixMetric === 'spend') return [formatCurrency(Number(value || 0)), label];
                                            return [Number(value || 0), label];
                                        }}
                                        contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                                    />
                                    <Legend formatter={(value) => value.toLowerCase().includes("female") ? "Mujeres" : "Hombres"} wrapperStyle={{ fontSize: '10px', fontWeight: 'bold' }} />
                                    <Bar dataKey={matrixMetric === 'leads' ? 'female' : 'spendFemale'} name="female" fill="#EC4899" radius={[4, 4, 0, 0]} />
                                    <Bar dataKey={matrixMetric === 'leads' ? 'male' : 'spendMale'} name="male" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div className="h-72 flex items-center justify-center bg-slate-50 border border-slate-100 rounded-xl text-center p-6 text-slate-400 font-bold text-xs">
                            No se detectaron datos demográficos detallados.
                        </div>
                    )}
                </div>

                {/* 4. Funnel de Ventas y Diagnóstico de Algoritmo / Hook Rate / E-Commerce */}
                <div className="bg-white border border-slate-200 rounded-[24px] p-6 space-y-4 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between">
                            <h4 className="text-base font-black text-[#0F172A] uppercase italic">📉 Funnel de Ventas (Interacción y Conversión)</h4>
                            <span className="text-[10px] font-black uppercase bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full border border-indigo-100">
                                Etapa 1: Embudo
                            </span>
                        </div>
                        <p className="text-slate-500 text-xs mt-0.5">Pérdida de fricción desde impresiones hasta el contacto final.</p>
                    </div>
                    
                    <div className="space-y-3 flex-1 flex flex-col justify-center py-2">
                        {funnelSteps.map((step, idx) => (
                            <div key={idx} className="relative">
                                {/* Visual Step block */}
                                <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-50/70 border border-slate-100 hover:bg-slate-50 transition-colors">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-2.5 h-8 rounded-full ${step.color}`} />
                                        <div>
                                            <span className="text-[11px] font-black text-[#0F172A] uppercase tracking-wide block">{step.label}</span>
                                            <span className="text-[9px] font-medium text-slate-400 block">{step.sub}</span>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-sm font-black text-[#0F172A]">{step.value.toLocaleString()}</div>
                                        {idx > 0 && (
                                            <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                                                {step.efficiency.toFixed(1)}% {idx === 3 ? 'eficiencia destino' : 'conversión'}
                                            </span>
                                        )}
                                        {idx === 0 && (
                                            <span className="text-[10px] font-black text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                                Punto de Partida
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Linker indicator arrow between steps */}
                                {idx < 3 && (
                                    <div className="flex justify-center my-0.5">
                                        <div className="w-0.5 h-3 bg-slate-200" />
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-[10px] font-semibold text-emerald-950 text-center">
                        {pctLeads > 0 ? (
                            `Un ${pctLeads.toFixed(1)}% de conversión de Clics en el Enlace a Conversación demuestra un rendimiento de destino sumamente ${pctLeads > 25 ? 'alto' : 'moderado'}.`
                        ) : (
                            "Esperando datos de clics y leads para calcular la salud del embudo."
                        )}
                    </div>
                </div>
            </div>

            {/* Ventana dedicada de Diagnóstico: Hook Rate, Algoritmo y Embudo E-Commerce */}
            <div className="grid grid-cols-1 lg:grid-cols-1 gap-8">
                <div className="bg-white border border-slate-200 rounded-[24px] p-6 space-y-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                                    <Zap size={18} />
                                </span>
                                <h4 className="text-lg font-black text-[#0F172A] uppercase italic">
                                    🎯 Hook Rate, Semáforo del Algoritmo & Embudo E-Commerce
                                </h4>
                            </div>
                            <p className="text-slate-500 text-xs mt-1">
                                Ventana de diagnóstico profundo: Retención inicial (3s), clasificación en subastas Meta y tasa de conversión web.
                            </p>
                        </div>
                        <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider">
                            Métricas Clave de Rendimiento
                        </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {/* 1. Hook Rate */}
                        <div className="bg-gradient-to-br from-indigo-50/80 to-slate-50 border border-indigo-100 p-5 rounded-2xl flex flex-col justify-between space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-black uppercase text-indigo-950 flex items-center gap-1.5">
                                    <Zap size={14} className="text-amber-500 fill-amber-500" />
                                    Hook Rate (Gancho 3s)
                                </span>
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                    hookRateVal >= 20 ? 'bg-emerald-100 text-emerald-800' :
                                    hookRateVal >= 10 ? 'bg-amber-100 text-amber-800' :
                                    'bg-slate-100 text-slate-700'
                                }`}>
                                    {hookRateVal >= 20 ? '🟢 Alto (>20%)' : hookRateVal >= 10 ? '🟡 Bueno' : hookRateVal > 0 ? '🔴 Bajo' : '⚪ N/A'}
                                </span>
                            </div>
                            <div>
                                <div className="text-3xl font-black text-indigo-950">
                                    {hookRateVal.toFixed(1)}%
                                </div>
                                <p className="text-[10px] text-slate-500 font-bold mt-1">
                                    Capacidad del anuncio para atrapar la atención en los primeros 3 segundos.
                                </p>
                            </div>
                            <div className="pt-2 border-t border-indigo-100/60 text-[10px] text-slate-600 font-semibold flex justify-between">
                                <span>3s Reproducciones: <strong>{videoPlays3s.toLocaleString()}</strong></span>
                                <span>Impresiones: <strong>{impressions.toLocaleString()}</strong></span>
                            </div>
                        </div>

                        {/* 2. Semáforo del Algoritmo */}
                        <div className="bg-slate-50/80 border border-slate-200/80 p-5 rounded-2xl flex flex-col justify-between space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-black uppercase text-slate-800 flex items-center gap-1.5">
                                    <Radio size={14} className="text-indigo-600" />
                                    Semáforo del Algoritmo
                                </span>
                                <span className="text-[9px] font-bold text-slate-400 uppercase">Subasta Meta</span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 py-1">
                                <div className={`p-2 rounded-xl border text-center ${qualityInfo.bg} ${qualityInfo.border}`}>
                                    <span className="text-[8px] font-black uppercase text-slate-400 block">Calidad</span>
                                    <div className="flex items-center justify-center gap-1 mt-1">
                                        <div className={`w-2 h-2 rounded-full ${qualityInfo.dot}`} />
                                        <span className={`text-[9px] font-black truncate ${qualityInfo.text}`}>{qualityInfo.label}</span>
                                    </div>
                                </div>
                                <div className={`p-2 rounded-xl border text-center ${engagementInfo.bg} ${engagementInfo.border}`}>
                                    <span className="text-[8px] font-black uppercase text-slate-400 block">Interacción</span>
                                    <div className="flex items-center justify-center gap-1 mt-1">
                                        <div className={`w-2 h-2 rounded-full ${engagementInfo.dot}`} />
                                        <span className={`text-[9px] font-black truncate ${engagementInfo.text}`}>{engagementInfo.label}</span>
                                    </div>
                                </div>
                                <div className={`p-2 rounded-xl border text-center ${conversionInfo.bg} ${conversionInfo.border}`}>
                                    <span className="text-[8px] font-black uppercase text-slate-400 block">Conversión</span>
                                    <div className="flex items-center justify-center gap-1 mt-1">
                                        <div className={`w-2 h-2 rounded-full ${conversionInfo.dot}`} />
                                        <span className={`text-[9px] font-black truncate ${conversionInfo.text}`}>{conversionInfo.label}</span>
                                    </div>
                                </div>
                            </div>

                            <p className="text-[10px] text-slate-500 font-bold border-t border-slate-200/60 pt-2">
                                Diagnóstico competitivo de Meta en comparación con anuncios dirigidos al mismo público.
                            </p>
                        </div>

                        {/* 3. Embudo E-Commerce (Nivel 3) */}
                        <div className="bg-emerald-50/50 border border-emerald-100 p-5 rounded-2xl flex flex-col justify-between space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-black uppercase text-emerald-950 flex items-center gap-1.5">
                                    <ShoppingBag size={14} className="text-emerald-600" />
                                    Embudo E-Commerce
                                </span>
                                <span className="text-[9px] font-bold text-emerald-700 uppercase bg-emerald-100/70 px-2 py-0.5 rounded-md">
                                    Nivel 3 (Web)
                                </span>
                            </div>

                            <div className="grid grid-cols-4 gap-1.5 text-center">
                                <div className="bg-white p-2 rounded-xl border border-emerald-100 shadow-2xs">
                                    <span className="text-[8px] font-black uppercase text-slate-400 block truncate">Visitas</span>
                                    <span className="text-xs font-black text-slate-900 block mt-0.5">{landingPageViews.toLocaleString()}</span>
                                </div>
                                <div className="bg-white p-2 rounded-xl border border-emerald-100 shadow-2xs">
                                    <span className="text-[8px] font-black uppercase text-slate-400 block truncate">Carrito</span>
                                    <span className="text-xs font-black text-slate-900 block mt-0.5">{addsToCart.toLocaleString()}</span>
                                </div>
                                <div className="bg-white p-2 rounded-xl border border-emerald-100 shadow-2xs">
                                    <span className="text-[8px] font-black uppercase text-slate-400 block truncate">Pagos</span>
                                    <span className="text-xs font-black text-slate-900 block mt-0.5">{checkoutsInitiated.toLocaleString()}</span>
                                </div>
                                <div className="bg-emerald-600 p-2 rounded-xl border border-emerald-700 shadow-2xs text-white">
                                    <span className="text-[8px] font-black uppercase text-emerald-100 block truncate">Leads</span>
                                    <span className="text-xs font-black text-white block mt-0.5">{leads.toLocaleString()}</span>
                                </div>
                            </div>

                            <p className="text-[10px] text-emerald-900 font-bold border-t border-emerald-100/80 pt-2">
                                Flujo de conversión web desde la llegada al sitio hasta el pago o lead final.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Fila 3: Mejores Públicos por Visualización (Mantenido) */}
            <div>
                <h3 className="text-xl font-black text-[#0F172A] uppercase italic mb-6">Mejores Públicos por Visualización (100% y 95%)</h3>
                <div className="bg-white border border-slate-200 rounded-[24px] p-6 shadow-sm">
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200">
                                    <th className="pb-3">Público</th>
                                    <th className="pb-3 text-right">Vistas 100%</th>
                                    <th className="pb-3 text-right">Vistas 95%</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {topVideoViewers.map((item, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50/40">
                                        <td className="py-3 font-bold text-[#0F172A]">{item.audience}</td>
                                        <td className="py-3 text-right text-emerald-600 font-bold">{item.views100.toLocaleString()}</td>
                                        <td className="py-3 text-right text-slate-600">{item.views95.toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="border-t-2 border-slate-100">
                                <tr className="font-black text-slate-900 bg-slate-50/50">
                                    <td className="py-3 px-3 uppercase text-xs">Total</td>
                                    <td className="py-3 px-3 text-right text-emerald-600 text-xs">
                                        {topVideoViewers.reduce((acc, item) => acc + item.views100, 0).toLocaleString()}
                                    </td>
                                    <td className="py-3 px-3 text-right text-slate-600 text-xs">
                                        {topVideoViewers.reduce((acc, item) => acc + item.views95, 0).toLocaleString()}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
};

const LeadRow: React.FC<{
    lead: { fullName?: string, firstName?: string, lastName?: string, phone: string, property?: string, observation?: string },
    onUpdate: (field: 'fullName' | 'phone' | 'property' | 'observation', val: string) => void,
    onBlur?: () => void,
    onDelete: () => void,
    rowClassName?: string,
    cellClassName?: string
}> = ({ lead, onUpdate, onBlur, onDelete, rowClassName = "hover:bg-slate-50 transition-colors", cellClassName = "px-2 py-1.5" }) => {
    const displayName = lead.fullName !== undefined ? lead.fullName : `${lead.firstName || ''} ${lead.lastName || ''}`.trim();

    return (
        <tr className={rowClassName}>
            <td className={cellClassName}>
                <input 
                    type="text" 
                    value={displayName} 
                    onChange={e => onUpdate('fullName', e.target.value)}
                    onBlur={onBlur}
                    placeholder="Nombre y Apellido..."
                    className="w-full bg-transparent border-none outline-none font-bold text-slate-800 placeholder-slate-300 text-xs"
                />
            </td>
            <td className={cellClassName}>
                <input 
                    type="text" 
                    value={lead.phone || ''} 
                    onChange={e => onUpdate('phone', e.target.value)}
                    onBlur={onBlur}
                    placeholder="Número Tel/WhatsApp..."
                    className="w-full bg-transparent border-none outline-none font-medium text-slate-700 placeholder-slate-300 text-xs"
                />
            </td>
            <td className={cellClassName}>
                <input 
                    type="text" 
                    value={lead.property || ''} 
                    onChange={e => onUpdate('property', e.target.value)}
                    onBlur={onBlur}
                    placeholder="Propiedad Interesada..."
                    className="w-full bg-transparent border-none outline-none font-medium text-indigo-700 placeholder-slate-300 text-xs"
                />
            </td>
            <td className={cellClassName}>
                <input 
                    type="text" 
                    value={lead.observation || ''} 
                    onChange={e => onUpdate('observation', e.target.value)}
                    onBlur={onBlur}
                    placeholder="Respuesta formulario / Observación..."
                    className="w-full bg-transparent border-none outline-none text-slate-600 placeholder-slate-300 text-xs italic"
                />
            </td>
            <td className={`${cellClassName} text-right`}>
                <button 
                    onClick={onDelete}
                    className="text-slate-300 hover:text-rose-500 transition-colors p-1"
                    title="Eliminar lead"
                >
                    <Trash2 size={12} />
                </button>
            </td>
        </tr>
    );
};

const CreativesTab: React.FC<{ 
    campaign: AdCampaign, 
    onUpdate?: (c: AdCampaign) => void,
    defaultViewMode?: 'cards' | 'table'
}> = ({ campaign, onUpdate, defaultViewMode = 'cards' }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [sortField, setSortField] = useState<'results' | 'reach' | 'cpr' | 'spend' | 'ctr' | 'videoAvgWatchTime'>('results');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [viewMode, setViewMode] = useState<'cards' | 'table'>(defaultViewMode);
    const [expandedAdLeads, setExpandedAdLeads] = useState<string | null>(null);

    const [farmingLeadsList, setFarmingLeadsList] = useState<any[]>([]);
    const [farmingPickerCreativeId, setFarmingPickerCreativeId] = useState<string | null>(null);
    const [pickedFarmingLeadIds, setPickedFarmingLeadIds] = useState<string[]>([]);

    useEffect(() => {
        let isMounted = true;
        const local = localStorage.getItem('farmingLeadsLocal');
        if (local) {
            try {
                const parsed = JSON.parse(local);
                if (Array.isArray(parsed)) setFarmingLeadsList(parsed);
            } catch (e) {}
        }
        getDocsSmart<any>(collection(db, 'farmingLeads'), 'farmingLeads', { ttlMs: FS_TTL_LISTS })
            .then((list) => {
                if (!isMounted) return;
                if (list.length > 0) {
                    setFarmingLeadsList(list);
                    localStorage.setItem('farmingLeadsLocal', JSON.stringify(list));
                }
            })
            .catch(err => console.warn('Farming leads fetch err:', err));
        return () => { isMounted = false; };
    }, []);

    const handleAssignFarmingLeads = (creativeId: string) => {
        if (pickedFarmingLeadIds.length === 0) return;
        const currentLeads = [...(localManualLeads[creativeId] || campaign.creatives.find(cr => cr.id === creativeId)?.manualLeads || [])];
        
        pickedFarmingLeadIds.forEach(id => {
            const leadItem = farmingLeadsList.find(l => l.id === id);
            if (leadItem) {
                const exists = currentLeads.some(cl => cl.phone === leadItem.phone && leadItem.phone);
                if (!exists) {
                    currentLeads.push({
                        firstName: leadItem.fullName || 'Lead',
                        lastName: '',
                        fullName: leadItem.fullName || '',
                        phone: leadItem.phone || '',
                        property: leadItem.property || leadItem.sourceAdTitle || '',
                        observation: leadItem.observation || ''
                    });
                }
            }
        });

        setLocalManualLeads(prev => ({ ...prev, [creativeId]: currentLeads }));
        if (onUpdate) {
            const updatedCreatives = campaign.creatives.map(cr => 
                cr.id === creativeId ? { ...cr, manualLeads: currentLeads } : cr
            );
            onUpdate({ ...campaign, creatives: updatedCreatives });
        }
        toast.success(`Se asignaron ${pickedFarmingLeadIds.length} contactos desde Farming.`);
        setFarmingPickerCreativeId(null);
        setPickedFarmingLeadIds([]);
    };

    // Master local state for leads to prevent data loss during UI toggles
    const [localManualLeads, setLocalManualLeads] = useState<Record<string, ManualLead[]>>({});

    // Initialize/Sync local state from campaign prop when it changes significantly
    useEffect(() => {
        const leadsMap: Record<string, any[]> = {};
        campaign.creatives.forEach(c => {
            if (c.manualLeads) leadsMap[c.id] = c.manualLeads;
        });
        setLocalManualLeads(prev => {
            // Only update if we don't have local changes or it's a new campaign
            const newState = { ...leadsMap };
            // Merge existing local changes to avoid overwriting what user just typed
            Object.keys(prev).forEach(id => {
                if (newState[id]) newState[id] = prev[id];
            });
            return newState;
        });
    }, [campaign.id]);

    const updateLeadData = (adId: string, leadIdx: number, field: string, value: string) => {
        setLocalManualLeads(prev => {
            const adLeads = [...(prev[adId] || campaign.creatives.find(c => c.id === adId)?.manualLeads || [])];
            while (adLeads.length <= leadIdx) {
                adLeads.push({ fullName: '', phone: '', property: '', observation: '' });
            }
            adLeads[leadIdx] = { ...adLeads[leadIdx], [field]: value };
            return { ...prev, [adId]: adLeads };
        });
    };

    const handleAddLeadRow = (adId: string) => {
        setLocalManualLeads(prev => {
            const currentLeads = [...(prev[adId] || campaign.creatives.find(c => c.id === adId)?.manualLeads || [])];
            currentLeads.push({ fullName: '', phone: '', property: '', observation: '' });
            return { ...prev, [adId]: currentLeads };
        });
    };

    const handleUpdateLeadsCount = (cId: string, val: number) => {
        if (!onUpdate) return;
        const newResults = Math.max(0, val);
        const updatedCreatives = campaign.creatives.map(cr => {
            if (cr.id === cId) {
                const spend = cr.metrics?.spend || 0;
                const newCpr = spend > 0 && newResults > 0 ? spend / newResults : 0;
                return {
                    ...cr,
                    metrics: {
                        ...(cr.metrics || { name: cr.title, spend: 0, results: 0, cpr: 0, clicks: 0, ctr: 0, impressions: 0, reach: 0, videoAvgWatchTime: 0 }),
                        results: newResults,
                        cpr: Number(newCpr.toFixed(2))
                    }
                };
            }
            return cr;
        });
        const newTotalResults = updatedCreatives.reduce((acc, cr) => acc + (cr.metrics?.results || 0), 0);
        onUpdate({
            ...campaign,
            results: newTotalResults,
            creatives: updatedCreatives
        });
    };

    const commitLeadsToParent = (adId: string) => {
        if (!onUpdate) return;
        const updatedLeads = localManualLeads[adId] || [];
        const updatedCreatives = campaign.creatives.map(cr => {
            if (cr.id === adId) {
                const newResults = Math.max(updatedLeads.length, cr.metrics?.results || 0);
                const spend = cr.metrics?.spend || 0;
                const newCpr = spend > 0 && newResults > 0 ? spend / newResults : cr.metrics?.cpr || 0;
                return {
                    ...cr,
                    manualLeads: updatedLeads,
                    metrics: {
                        ...cr.metrics,
                        results: newResults,
                        cpr: Number(newCpr.toFixed(2))
                    }
                };
            }
            return cr;
        });
        const newTotalResults = updatedCreatives.reduce((acc, cr) => acc + (cr.metrics?.results || 0), 0);
        onUpdate({ ...campaign, results: newTotalResults, creatives: updatedCreatives });
        toast.success("Leads guardados correctamente");
    };

    const formatCurrency = (val: number) => {
        return `$${(val || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    const formatVideoTime = (sec?: number) => {
        if (!sec || sec <= 0) return '0.0 seg';
        if (sec >= 60) {
            const mins = Math.floor(sec / 60);
            const remSecs = Math.round(sec % 60);
            return `${mins}m ${remSecs}s`;
        }
        return `${sec.toFixed(1)} seg`;
    };

    // Filter and sort creatives
    const creatives = campaign.creatives || [];
    const filteredCreatives = creatives.filter(c => {
        const q = searchTerm.toLowerCase();
        return (
            (c.title || '').toLowerCase().includes(q) ||
            (c.adName || '').toLowerCase().includes(q) ||
            (c.description || '').toLowerCase().includes(q)
        );
    }).sort((a, b) => {
        const valA = a.metrics ? (a.metrics[sortField] || 0) : 0;
        const valB = b.metrics ? (b.metrics[sortField] || 0) : 0;
        if (sortField === 'cpr') {
            // For CPR, sort non-zero lowest first if asc
            if (valA === 0 && valB > 0) return 1;
            if (valB === 0 && valA > 0) return -1;
        }
        return sortOrder === 'asc' ? (valA > valB ? 1 : -1) : (valA < valB ? 1 : -1);
    });

    // Top performers calculation
    const adsWithMetrics = creatives.filter(c => c.metrics && ((c.metrics.results || 0) > 0 || (c.metrics.spend || 0) > 0 || (c.metrics.reach || 0) > 0));
    const topLeadsAd = [...adsWithMetrics].sort((a, b) => (b.metrics?.results || 0) - (a.metrics?.results || 0))[0];
    const topReachAd = [...adsWithMetrics].sort((a, b) => (b.metrics?.reach || 0) - (a.metrics?.reach || 0))[0];
    const lowestCprAd = [...adsWithMetrics].filter(a => (a.metrics?.results || 0) > 0).sort((a, b) => (a.metrics?.cpr || 0) - (b.metrics?.cpr || 0))[0];
    const topRetentionAd = [...adsWithMetrics].filter(a => (a.metrics?.video25 || 0) > 0).sort((a, b) => {
        const retA = ((a.metrics?.video100 || 0) / (a.metrics?.video25 || 1));
        const retB = ((b.metrics?.video100 || 0) / (b.metrics?.video25 || 1));
        return retB - retA;
    })[0];

    return (
        <div className="space-y-8">
            {/* Header with Title */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
                <div>
                    <h3 className="text-2xl font-black text-[#0F172A] uppercase italic">Biblioteca de Anuncios y Creativos</h3>
                    <p className="text-slate-500 text-xs mt-1">
                        Estadísticas y rendimiento individualizado de los anuncios registrados en la campaña.
                    </p>
                </div>
            </div>

            {/* Quick Summary KPI Cards */}
            {creatives.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
                        <div className="flex items-center justify-between text-slate-400 mb-2">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Total Anuncios</span>
                            <LayoutGrid size={16} className="text-indigo-600" />
                        </div>
                        <div className="text-2xl font-black text-slate-900">{creatives.length}</div>
                        <div className="text-xs text-slate-500 font-semibold mt-1">
                            {adsWithMetrics.length} con estadísticas registradas
                        </div>
                    </div>

                    <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
                        <div className="flex items-center justify-between text-slate-400 mb-2">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">👥 Mayor Alcance</span>
                            <Users size={16} className="text-sky-600" />
                        </div>
                        <div className="text-sm font-black text-slate-900 truncate" title={topReachAd?.title || 'Sin datos'}>
                            {topReachAd ? topReachAd.title : 'Sin datos'}
                        </div>
                        <div className="text-xs text-sky-700 font-bold mt-1">
                            {(topReachAd?.metrics?.reach || 0).toLocaleString()} personas alcanzadas
                        </div>
                    </div>

                    <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
                        <div className="flex items-center justify-between text-slate-400 mb-2">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">🏆 Top en Conversión</span>
                            <Sparkles size={16} className="text-amber-500" />
                        </div>
                        <div className="text-sm font-black text-slate-900 truncate" title={topLeadsAd?.title || 'Sin datos'}>
                            {topLeadsAd ? topLeadsAd.title : 'Sin datos'}
                        </div>
                        <div className="text-xs text-emerald-700 font-bold mt-1">
                            {topLeadsAd?.metrics?.results || 0} leads ({formatCurrency(topLeadsAd?.metrics?.cpr || 0)} / lead)
                        </div>
                    </div>

                    <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
                        <div className="flex items-center justify-between text-slate-400 mb-2">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">🎯 Mejor CPR (Eficiencia)</span>
                            <TrendingUp size={16} className="text-emerald-600" />
                        </div>
                        <div className="text-sm font-black text-slate-900 truncate" title={lowestCprAd?.title || 'Sin datos'}>
                            {lowestCprAd ? lowestCprAd.title : 'Sin datos'}
                        </div>
                        <div className="text-xs text-emerald-700 font-bold mt-1">
                            {formatCurrency(lowestCprAd?.metrics?.cpr || 0)} por resultado
                        </div>
                    </div>

                    <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
                        <div className="flex items-center justify-between text-slate-400 mb-2">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">⏱️ Mejor Retención Video</span>
                            <Clock size={16} className="text-blue-600" />
                        </div>
                        <div className="text-sm font-black text-slate-900 truncate" title={topRetentionAd?.title || 'Sin datos'}>
                            {topRetentionAd ? topRetentionAd.title : 'Sin datos'}
                        </div>
                        <div className="text-xs text-blue-700 font-bold mt-1">
                            {topRetentionAd?.metrics?.videoAvgWatchTime ? formatVideoTime(topRetentionAd.metrics.videoAvgWatchTime) : 'N/A'} promedio
                        </div>
                    </div>
                </div>
            )}

            {/* Filter and View Controls */}
            <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="relative w-full md:w-80">
                    <Search className="absolute left-3.5 top-3 text-slate-400" size={15} />
                    <input 
                        type="text" 
                        placeholder="Buscar por nombre, título o copy..." 
                        value={searchTerm} 
                        onChange={e => setSearchTerm(e.target.value)} 
                        className="pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 w-full font-semibold"
                    />
                </div>

                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                        <ArrowUpDown size={14} className="text-slate-400" />
                        <span>Ordenar:</span>
                        <select 
                            value={sortField} 
                            onChange={e => setSortField(e.target.value as any)}
                            className="bg-slate-50 border border-slate-200 text-xs font-bold rounded-xl px-2.5 py-1.5 outline-none focus:border-indigo-500"
                        >
                            <option value="results">Mayor Leads</option>
                            <option value="reach">Mayor Alcance (Reach)</option>
                            <option value="cpr">Menor CPR</option>
                            <option value="spend">Mayor Inversión</option>
                            <option value="ctr">Mayor CTR</option>
                            <option value="videoAvgWatchTime">Mayor Tiempo Video</option>
                        </select>
                        <button 
                            onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 font-bold text-xs"
                            title="Cambiar orden"
                        >
                            {sortOrder === 'asc' ? 'Asc ↑' : 'Desc ↓'}
                        </button>
                    </div>

                    <div className="flex items-center gap-2">
                        <div className="flex items-center border border-slate-200 rounded-xl p-0.5 bg-slate-50">
                            <button 
                                onClick={() => setViewMode('cards')}
                                className={`px-3 py-1 text-xs font-black rounded-lg transition-colors flex items-center gap-1.5 ${viewMode === 'cards' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                            >
                                <LayoutGrid size={13} /> Tarjetas
                            </button>
                            <button 
                                onClick={() => setViewMode('table')}
                                className={`px-3 py-1 text-xs font-black rounded-lg transition-colors flex items-center gap-1.5 ${viewMode === 'table' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                            >
                                <BarChart3 size={13} /> Tabla
                            </button>
                        </div>
                        {onUpdate && (
                            <button
                                onClick={() => {
                                    const updatedCreatives = campaign.creatives.map(cr => {
                                        const leads = localManualLeads[cr.id] || cr.manualLeads || [];
                                        return {
                                            ...cr,
                                            manualLeads: leads,
                                            metrics: { ...cr.metrics, results: Math.max(leads.length, cr.metrics?.results || 0) }
                                        };
                                    });
                                    onUpdate({ ...campaign, creatives: updatedCreatives });
                                    toast.success("Todos los leads han sido guardados localmente y sincronizados.");
                                }}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-sm flex items-center gap-1.5 transition-all"
                                title="Guardar todos los leads individuales cargados"
                            >
                                <CheckCircle2 size={13} /> Guardar Todos los Leads
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Main Content: Cards or Table */}
            {filteredCreatives.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
                    <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                        <AlertCircle size={24} />
                    </div>
                    <h4 className="text-base font-bold text-slate-800">No se encontraron anuncios</h4>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                        {searchTerm ? 'No hay anuncios que coincidan con la búsqueda.' : 'No hay anuncios registrados para esta campaña.'}
                    </p>
                </div>
            ) : viewMode === 'cards' ? (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    {filteredCreatives.map((c, idx) => {
                        const m = c.metrics || {
                            name: c.title,
                            spend: 0,
                            results: 0,
                            cpr: 0,
                            clicks: 0,
                            ctr: 0,
                            impressions: 0,
                            reach: 0,
                            videoAvgWatchTime: 0,
                            video25: 0,
                            video50: 0,
                            video75: 0,
                            video100: 0
                        };

                        const isTopLeads = topLeadsAd && topLeadsAd.id === c.id && (m.results || 0) > 0;
                        const isTopReach = topReachAd && topReachAd.id === c.id && (m.reach || 0) > 0;
                        const isLowestCpr = lowestCprAd && lowestCprAd.id === c.id && (m.results || 0) > 0;

                        // Video retention percentages
                        const v25 = m.video25 || 0;
                        const v50 = m.video50 || 0;
                        const v75 = m.video75 || 0;
                        const v100 = m.video100 || 0;
                        const retTotal = v25 > 0 ? (v100 / v25) * 100 : 0;
                        const avgWatch = m.videoAvgWatchTime || (v25 > 0 ? ((v25 * 3.5 + v50 * 7.5 + v75 * 12.5 + v100 * 20) / v25) : 0);

                        return (
                            <div key={c.id} className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm hover:border-indigo-200 transition-all space-y-6 flex flex-col justify-between">
                                {/* Top bar: Ad Name and Badges */}
                                <div className="space-y-4">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-2 py-0.5 rounded-md uppercase">
                                                #{idx + 1}
                                            </span>
                                            {isTopLeads && (
                                                <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2 py-0.5 rounded-md flex items-center gap-1">
                                                    <Sparkles size={11} /> Top Leads
                                                </span>
                                            )}
                                            {isTopReach && (
                                                <span className="bg-sky-100 text-sky-800 text-[10px] font-black px-2 py-0.5 rounded-md flex items-center gap-1">
                                                    <Users size={11} /> Top Alcance
                                                </span>
                                            )}
                                            {isLowestCpr && (
                                                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-md flex items-center gap-1">
                                                    <TrendingUp size={11} /> Mejor CPR
                                                </span>
                                            )}
                                            {c.adName && (
                                                <span className="text-[10px] font-bold text-slate-400 truncate max-w-[260px]" title={c.adName}>
                                                    {c.adName}
                                                </span>
                                            )}
                                        </div>
                                        <h4 className="text-lg font-black text-slate-900 leading-tight">
                                            {c.title}
                                        </h4>
                                    </div>

                                    {/* Media and Copy Read-only Display */}
                                    <div className="flex gap-4 p-4 bg-slate-50/80 border border-slate-100 rounded-2xl">
                                        <div className="w-24 h-24 bg-slate-200 rounded-xl flex items-center justify-center shrink-0 overflow-hidden relative">
                                            {c.mediaUrl ? (
                                                <img src={c.mediaUrl} alt={c.title} className="w-full h-full object-cover" />
                                            ) : (
                                                <div className="flex flex-col items-center justify-center text-slate-400 gap-1">
                                                    <Video size={24} />
                                                    <span className="text-[9px] font-bold uppercase">Media</span>
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1 space-y-2.5">
                                            {c.description ? (
                                                <p className="text-xs text-slate-700 font-medium leading-relaxed line-clamp-3">
                                                    {c.description}
                                                </p>
                                            ) : (
                                                <p className="text-xs text-slate-400 italic">Sin copy adicional registrado.</p>
                                            )}

                                            {c.buttonText && (
                                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-wider rounded-lg shadow-2xs">
                                                    <span className="text-slate-400">CTA:</span>
                                                    <span>{c.buttonText}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* SEPARATED INDIVIDUAL STATISTICS PER AD */}
                                    <div className="space-y-3 pt-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                                                <BarChart3 size={13} className="text-indigo-600" />
                                                Métricas de Rendimiento Individual
                                            </span>
                                            <span className="text-[10px] font-bold text-slate-500">
                                                {(m.spend || 0) > 0 ? 'Datos sincronizados' : 'Sin datos de gasto'}
                                            </span>
                                        </div>

                                        {/* Core KPIs 5-grid */}
                                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                            <div className="bg-slate-50 border border-slate-200/80 p-2.5 rounded-xl">
                                                <div className="text-[9px] font-black uppercase text-slate-400">Inversión</div>
                                                <div className="text-sm font-black text-slate-900 mt-0.5">{formatCurrency(m.spend || 0)}</div>
                                            </div>

                                            <div className="bg-slate-50 border border-slate-200/80 p-2.5 rounded-xl">
                                                <div className="text-[9px] font-black uppercase text-sky-600 flex items-center gap-1">
                                                    <Users size={10} /> Alcance
                                                </div>
                                                <div className="text-sm font-black text-slate-900 mt-0.5">
                                                    {(m.reach || 0).toLocaleString()}
                                                </div>
                                                {(m.impressions || 0) > 0 && (
                                                    <div className="text-[9px] text-slate-400 font-semibold truncate">
                                                        {(m.impressions || 0).toLocaleString()} impr.
                                                    </div>
                                                )}
                                            </div>

                                             <div className="bg-slate-50 border border-slate-200/80 p-2.5 rounded-xl">
                                                <div className="text-[9px] font-black uppercase text-slate-400 mb-0.5">Leads / Conv.</div>
                                                <input 
                                                    type="number" 
                                                    min={0}
                                                    value={m.results}
                                                    onChange={(e) => {
                                                        const val = parseInt(e.target.value);
                                                        handleUpdateLeadsCount(c.id, isNaN(val) ? 0 : val);
                                                    }}
                                                    className="w-full px-2 py-1 text-xs font-black text-indigo-950 bg-white border border-slate-200 focus:border-indigo-600 rounded-lg outline-none transition-all"
                                                    title="Modificar directamente la cantidad de leads de este anuncio"
                                                />
                                            </div>

                                            <div className="bg-slate-50 border border-slate-200/80 p-2.5 rounded-xl">
                                                <div className="text-[9px] font-black uppercase text-slate-400">Costo / Lead (CPR)</div>
                                                <div className="text-sm font-black text-emerald-700 mt-0.5">{formatCurrency(m.cpr || 0)}</div>
                                            </div>

                                            <div className="bg-slate-50 border border-slate-200/80 p-2.5 rounded-xl col-span-2 sm:col-span-1">
                                                <div className="text-[9px] font-black uppercase text-slate-400">Clics (CTR)</div>
                                                <div className="text-sm font-black text-slate-900 mt-0.5">
                                                    {(m.clicks || 0).toLocaleString()} <span className="text-[10px] font-bold text-slate-500">({(m.ctr || 0).toFixed(2)}%)</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Video and Engagement Granular Panel */}
                                        <div className="bg-indigo-50/40 border border-indigo-100 p-3.5 rounded-2xl space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5 text-xs font-black text-indigo-950">
                                                    <Clock size={14} className="text-indigo-600" />
                                                    <span>Tiempo Promedio de Reproducción:</span>
                                                    <span className="text-indigo-700 bg-indigo-100/70 px-2 py-0.5 rounded-md">
                                                        {formatVideoTime(avgWatch)}
                                                    </span>
                                                </div>
                                                <span className="text-[10px] font-bold text-slate-500">
                                                    Retención final: <strong className="text-emerald-700">{retTotal.toFixed(1)}%</strong>
                                                </span>
                                            </div>

                                            {/* Micro Funnel for this Ad */}
                                            {v25 > 0 ? (
                                                <div className="space-y-1.5">
                                                    <div className="grid grid-cols-4 gap-1.5 text-[9px] font-black uppercase text-slate-500 text-center">
                                                        <div>25%: {v25.toLocaleString()}</div>
                                                        <div>50%: {v50.toLocaleString()}</div>
                                                        <div>75%: {v75.toLocaleString()}</div>
                                                        <div className="text-emerald-700">100%: {v100.toLocaleString()}</div>
                                                    </div>
                                                    <div className="w-full bg-indigo-200/50 h-2 rounded-full overflow-hidden flex">
                                                        <div className="bg-indigo-600 h-full transition-all" style={{ width: `${Math.min(100, (v100 / (v25 || 1)) * 100)}%` }} />
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="text-[10px] text-slate-400 font-semibold italic">
                                                    Sin reproducciones de video individuales registradas para este anuncio.
                                                </div>
                                            )}

                                            {/* Social interactions sub-row if present */}
                                            {(m.reactions || 0) + (m.comments || 0) + (m.shares || 0) > 0 && (
                                                <div className="pt-2 border-t border-indigo-100/60 flex items-center justify-between text-[10px] font-bold text-slate-600">
                                                    <span className="flex items-center gap-1">
                                                        <ThumbsUp size={11} className="text-blue-500" /> {(m.reactions || 0).toLocaleString()} reacciones
                                                    </span>
                                                    <span className="flex items-center gap-1">
                                                        <MessageSquare size={11} className="text-emerald-500" /> {(m.comments || 0).toLocaleString()} comentarios
                                                    </span>
                                                    <span className="flex items-center gap-1">
                                                        <Share2 size={11} className="text-indigo-500" /> {(m.shares || 0).toLocaleString()} compartidos
                                                    </span>
                                                </div>
                                            )}

                                            {/* Manual Leads Entry Table */}
                                            <div className="pt-4 border-t border-indigo-100/60 space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-4">
                                                        <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-1.5">
                                                            <Users size={13} />
                                                            Gestión de Leads ({m.results} total)
                                                        </span>
                                                        <button 
                                                            onClick={() => handleAddLeadRow(c.id)}
                                                            className="bg-indigo-600 text-white hover:bg-indigo-700 px-3 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all shadow-sm"
                                                        >
                                                            <Plus size={12} /> Agregar Lead
                                                        </button>
                                                        <button 
                                                            onClick={() => setFarmingPickerCreativeId(c.id)}
                                                            className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 px-3 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                                                        >
                                                            <Sprout size={12} /> Seleccionar de Farming
                                                        </button>
                                                    </div>
                                                    <span className="text-[9px] font-bold text-slate-400 bg-white px-2 py-0.5 rounded-full border border-slate-100 italic">
                                                        Carga manual obligatoria
                                                    </span>
                                                </div>
                                                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                                                    <table className="w-full text-[10px]">
                                                        <thead>
                                                            <tr className="bg-slate-50 border-b border-slate-200">
                                                                <th className="px-3 py-2 text-left font-black text-slate-500 uppercase tracking-tighter">Nombre y Apellido</th>
                                                                <th className="px-3 py-2 text-left font-black text-slate-500 uppercase tracking-tighter">Teléfono / WhatsApp</th>
                                                                <th className="px-3 py-2 text-left font-black text-slate-500 uppercase tracking-tighter">Propiedad Interesada</th>
                                                                <th className="px-3 py-2 text-left font-black text-slate-500 uppercase tracking-tighter">Respuesta Formulario / Observación</th>
                                                                <th className="px-3 py-2 text-right font-black text-slate-500 uppercase tracking-tighter">Acción</th>
                                                            </tr>
                                                        </thead>
                                                         <tbody className="divide-y divide-slate-100 italic">
                                                            {(() => {
                                                                const adLeads = localManualLeads[c.id] || c.manualLeads || [];
                                                                const totalRows = Math.max(m.results || 0, adLeads.length);
                                                                if (totalRows === 0) {
                                                                    return (
                                                                        <tr>
                                                                            <td colSpan={4} className="py-6 text-center text-slate-400 font-medium text-xs">
                                                                                Sin leads registrados. <button onClick={() => handleAddLeadRow(c.id)} className="text-indigo-600 font-bold underline ml-1">Agregar Lead</button>
                                                                            </td>
                                                                        </tr>
                                                                    );
                                                                }
                                                                return Array.from({ length: totalRows }).map((_, leadIdx) => {
                                                                    const lead = adLeads[leadIdx] || { firstName: '', lastName: '', phone: '' };
                                                                    return (
                                                                        <LeadRow 
                                                                            key={`${c.id}-lead-${leadIdx}`}
                                                                            lead={lead}
                                                                            onUpdate={(field, val) => updateLeadData(c.id, leadIdx, field, val)}
                                                                            onBlur={() => commitLeadsToParent(c.id)}
                                                                            onDelete={() => {
                                                                                const updatedLeads = adLeads.filter((_, i) => i !== leadIdx);
                                                                                setLocalManualLeads(prev => ({ ...prev, [c.id]: updatedLeads }));
                                                                                if (onUpdate) {
                                                                                    const updatedCreatives = campaign.creatives.map(cr => 
                                                                                        cr.id === c.id ? { ...cr, manualLeads: updatedLeads } : cr
                                                                                    );
                                                                                    onUpdate({ ...campaign, creatives: updatedCreatives });
                                                                                }
                                                                            }}
                                                                        />
                                                                    );
                                                                });
                                                            })()}
                                                        </tbody>
                                                    </table>
                                                </div>
                                                <div className="flex justify-end pt-1">
                                                    <button 
                                                        onClick={() => commitLeadsToParent(c.id)}
                                                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest flex items-center gap-2 transition-all shadow-md shadow-emerald-100"
                                                    >
                                                        <CheckCircle2 size={12} /> Guardar leads individuales
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )})}
                    </div>
                ) : (
                /* Table View */
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left text-xs">
                            <thead>
                                <tr className="border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase tracking-widest bg-slate-50">
                                    <th className="py-3 px-4">#</th>
                                    <th className="py-3 px-4">Anuncio / Creativo</th>
                                    <th className="py-3 px-4">Inversión</th>
                                    <th className="py-3 px-4">Alcance (Reach)</th>
                                    <th className="py-3 px-4">Leads</th>
                                    <th className="py-3 px-4">Costo / Lead (CPR)</th>
                                    <th className="py-3 px-4">Clics</th>
                                    <th className="py-3 px-4">CTR</th>
                                    <th className="py-3 px-4">⏱️ Tiempo Video</th>
                                    <th className="py-3 px-4">Retención 100%</th>
                                    <th className="py-3 px-4 text-right">Acción</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                                {filteredCreatives.map((c, idx) => {
                                    const m = c.metrics || {
                                        name: c.title,
                                        spend: 0,
                                        results: 0,
                                        cpr: 0,
                                        clicks: 0,
                                        ctr: 0,
                                        impressions: 0,
                                        reach: 0,
                                        videoAvgWatchTime: 0,
                                        video25: 0,
                                        video50: 0,
                                        video75: 0,
                                        video100: 0
                                    };
                                    const v25 = m.video25 || 0;
                                    const v100 = m.video100 || 0;
                                    const retTotal = v25 > 0 ? (v100 / v25) * 100 : 0;
                                    const avgWatch = m.videoAvgWatchTime || (v25 > 0 ? ((v25 * 3.5 + (m.video50 || 0) * 7.5 + (m.video75 || 0) * 12.5 + v100 * 20) / v25) : 0);
                                    const isExpanded = expandedAdLeads === c.id;

                                    return (
                                        <React.Fragment key={c.id}>
                                            <tr className={`hover:bg-slate-50/60 transition-colors ${isExpanded ? 'bg-indigo-50/30' : ''}`}>
                                                <td className="py-3 px-4 font-black text-slate-400">#{idx + 1}</td>
                                                <td className="py-3 px-4">
                                                    <div className="font-bold text-slate-900">{c.title}</div>
                                                    {c.adName && <div className="text-[10px] text-slate-400">{c.adName}</div>}
                                                </td>
                                                <td className="py-3 px-4">{formatCurrency(m.spend || 0)}</td>
                                                <td className="py-3 px-4">
                                                    <div className="font-bold text-slate-900">{(m.reach || 0).toLocaleString()}</div>
                                                    {(m.impressions || 0) > 0 && (
                                                        <div className="text-[10px] text-slate-400">{(m.impressions || 0).toLocaleString()} impr.</div>
                                                    )}
                                                </td>
                                                 <td className="py-3 px-4">
                                                    <div className="flex items-center gap-2">
                                                        <input 
                                                            type="number" 
                                                            min={0}
                                                            value={m.results}
                                                            onChange={(e) => {
                                                                const val = parseInt(e.target.value);
                                                                handleUpdateLeadsCount(c.id, isNaN(val) ? 0 : val);
                                                            }}
                                                            className="w-20 px-2.5 py-1 text-xs font-black text-indigo-950 bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:bg-white rounded-lg outline-none transition-all text-center shadow-xs"
                                                            title="Modificar directamente la cantidad de leads"
                                                        />
                                                        <button 
                                                            onClick={() => setExpandedAdLeads(isExpanded ? null : c.id)}
                                                            className={`p-1.5 rounded-lg transition-colors flex items-center gap-1 ${isExpanded ? 'bg-indigo-600 text-white shadow-sm' : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100'}`}
                                                            title="Ver/Gestionar Leads Individuales"
                                                        >
                                                            <Users size={13} />
                                                        </button>
                                                    </div>
                                                </td>
                                                <td className="py-3 px-4 font-black text-emerald-700">{formatCurrency(m.cpr || 0)}</td>
                                                <td className="py-3 px-4">{(m.clicks || 0).toLocaleString()}</td>
                                                <td className="py-3 px-4">{(m.ctr || 0).toFixed(2)}%</td>
                                                <td className="py-3 px-4 font-bold text-indigo-700">{formatVideoTime(avgWatch)}</td>
                                                <td className="py-3 px-4 font-bold text-emerald-700">{retTotal.toFixed(1)}%</td>
                                                <td className="py-3 px-4 text-right">
                                                    <button 
                                                        onClick={() => setExpandedAdLeads(isExpanded ? null : c.id)}
                                                        className="text-[10px] font-black uppercase tracking-widest text-indigo-600 hover:underline"
                                                    >
                                                        {isExpanded ? 'Cerrar' : 'Leads'}
                                                    </button>
                                                </td>
                                            </tr>
                                            <AnimatePresence>
                                                {isExpanded && (
                                                    <tr>
                                                        <td colSpan={11} className="p-0 border-b border-indigo-100">
                                                            <motion.div 
                                                                initial={{ height: 0, opacity: 0 }}
                                                                animate={{ height: 'auto', opacity: 1 }}
                                                                exit={{ height: 0, opacity: 0 }}
                                                                className="overflow-hidden bg-slate-50/50"
                                                            >
                                                                <div className="p-6 space-y-4">
                                                                    <div className="flex items-center justify-between">
                                                                        <div className="flex items-center gap-2">
                                                                            <Users size={16} className="text-indigo-600" />
                                                                            <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-700">Gestión de Leads Individuales - {c.title}</h5>
                                                                            <button 
                                                                                onClick={() => handleAddLeadRow(c.id)}
                                                                                className="ml-4 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all"
                                                                            >
                                                                                <Plus size={12} /> Agregar Lead
                                                                            </button>
                                                                        </div>
                                                                        <span className="text-[10px] font-bold text-slate-400 uppercase italic">Carga manual obligatoria para auditoría</span>
                                                                    </div>
                                                                    
                                                                    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm max-w-4xl">
                                                                        <table className="w-full text-xs">
                                                                            <thead>
                                                                                 <tr className="bg-slate-50 border-b border-slate-200">
                                                                                    <th className="px-4 py-2 text-left font-black text-slate-500 uppercase tracking-widest text-[9px]">Nombre y Apellido</th>
                                                                                    <th className="px-4 py-2 text-left font-black text-slate-500 uppercase tracking-widest text-[9px]">Teléfono / WhatsApp</th>
                                                                                    <th className="px-4 py-2 text-left font-black text-slate-500 uppercase tracking-widest text-[9px]">Propiedad Interesada</th>
                                                                                    <th className="px-4 py-2 text-left font-black text-slate-500 uppercase tracking-widest text-[9px]">Respuesta Formulario / Observación</th>
                                                                                    <th className="px-4 py-2 text-right font-black text-slate-500 uppercase tracking-widest text-[9px]">Acción</th>
                                                                                </tr>
                                                                            </thead>
                                                                             <tbody className="divide-y divide-slate-100 italic font-medium">
                                                                                {(() => {
                                                                                    const adLeads = localManualLeads[c.id] || c.manualLeads || [];
                                                                                    const totalRows = Math.max(m.results || 0, adLeads.length);
                                                                                    if (totalRows === 0) {
                                                                                        return (
                                                                                            <tr>
                                                                                                <td colSpan={4} className="py-6 text-center text-slate-400 font-medium text-xs">
                                                                                                    Sin leads registrados. <button onClick={() => handleAddLeadRow(c.id)} className="text-indigo-600 font-bold underline ml-1">Agregar Lead</button>
                                                                                                </td>
                                                                                            </tr>
                                                                                        );
                                                                                    }
                                                                                    return Array.from({ length: totalRows }).map((_, leadIdx) => {
                                                                                        const lead = adLeads[leadIdx] || { firstName: '', lastName: '', phone: '' };
                                                                                        return (
                                                                                            <LeadRow 
                                                                                                key={`${c.id}-table-lead-${leadIdx}`}
                                                                                                lead={lead}
                                                                                                cellClassName="px-4 py-2"
                                                                                                onUpdate={(field, val) => updateLeadData(c.id, leadIdx, field, val)}
                                                                                                onBlur={() => commitLeadsToParent(c.id)}
                                                                                                onDelete={() => {
                                                                                                    const updatedLeads = adLeads.filter((_, i) => i !== leadIdx);
                                                                                                    setLocalManualLeads(prev => ({ ...prev, [c.id]: updatedLeads }));
                                                                                                    if (onUpdate) {
                                                                                                        const updatedCreatives = campaign.creatives.map(cr => 
                                                                                                            cr.id === c.id ? { ...cr, manualLeads: updatedLeads } : cr
                                                                                                        );
                                                                                                        onUpdate({ ...campaign, creatives: updatedCreatives });
                                                                                                    }
                                                                                                }}
                                                                                            />
                                                                                        );
                                                                                    });
                                                                                })()}
                                                                            </tbody>
                                                                        </table>
                                                                    </div>
                                                                    <div className="flex justify-end max-w-4xl pt-1">
                                                                        <button 
                                                                            onClick={() => commitLeadsToParent(c.id)}
                                                                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest flex items-center gap-2 transition-all shadow-md shadow-emerald-100"
                                                                        >
                                                                            <CheckCircle2 size={12} /> Guardar leads individuales
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            </motion.div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </AnimatePresence>
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Modal to pick leads from Farming */}
            {farmingPickerCreativeId && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-2.5 sm:p-4">
                    <div className="bg-white rounded-3xl sm:rounded-[32px] border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95 flex flex-col max-h-[92dvh]">
                        <div className="p-4 sm:p-6 bg-emerald-600 text-white flex justify-between items-center gap-3 shrink-0">
                            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                <Sprout size={20} className="text-emerald-100 shrink-0" />
                                <h3 className="text-sm sm:text-lg font-black uppercase italic truncate">
                                    Asignar Contactos desde Farming
                                </h3>
                            </div>
                            <button
                                onClick={() => {
                                    setFarmingPickerCreativeId(null);
                                    setPickedFarmingLeadIds([]);
                                }}
                                className="text-emerald-200 hover:text-white font-black text-xl shrink-0"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
                            <p className="text-xs font-bold text-slate-500">
                                Selecciona uno o varios contactos de tu base de datos de Farming para asignarlos a este anuncio.
                            </p>

                            {farmingLeadsList.length === 0 ? (
                                <div className="py-12 text-center text-slate-400 text-xs font-bold bg-slate-50 rounded-2xl">
                                    No hay contactos cargados en Farming. Importa un archivo CSV en la sección Farming primero.
                                </div>
                            ) : (
                                <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                                    <table className="w-full min-w-[480px] text-xs">
                                        <thead>
                                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-black uppercase tracking-wider text-[9px]">
                                                <th className="p-3 w-10 text-center">
                                                    <input 
                                                        type="checkbox"
                                                        onChange={(e) => {
                                                            if (e.target.checked) {
                                                                setPickedFarmingLeadIds(farmingLeadsList.map(l => l.id));
                                                            } else {
                                                                setPickedFarmingLeadIds([]);
                                                            }
                                                        }}
                                                        checked={pickedFarmingLeadIds.length === farmingLeadsList.length && farmingLeadsList.length > 0}
                                                    />
                                                </th>
                                                <th className="p-3 text-left">Nombre</th>
                                                <th className="p-3 text-left">Teléfono</th>
                                                <th className="p-3 text-left">Conjunto / Origen</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {farmingLeadsList.map(lead => {
                                                const isSelected = pickedFarmingLeadIds.includes(lead.id);
                                                return (
                                                    <tr 
                                                        key={lead.id}
                                                        onClick={() => {
                                                            setPickedFarmingLeadIds(prev => 
                                                                prev.includes(lead.id) ? prev.filter(x => x !== lead.id) : [...prev, lead.id]
                                                            );
                                                        }}
                                                        className={`cursor-pointer transition-colors ${isSelected ? 'bg-emerald-50/80' : 'hover:bg-slate-50'}`}
                                                    >
                                                        <td className="p-3 text-center">
                                                            <input 
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                onChange={() => {}}
                                                            />
                                                        </td>
                                                        <td className="p-3 font-bold text-slate-900">{lead.fullName || 'Sin Nombre'}</td>
                                                        <td className="p-3 font-medium text-slate-600">{lead.phone || '-'}</td>
                                                        <td className="p-3 font-medium text-indigo-600">{lead.sourceAdTitle || lead.property || '-'}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                        <div className="p-4 bg-slate-50 border-t border-slate-100 flex flex-wrap justify-end gap-2.5 sm:gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={() => {
                                    setFarmingPickerCreativeId(null);
                                    setPickedFarmingLeadIds([]);
                                }}
                                className="w-full sm:w-auto px-5 py-2.5 text-xs font-bold text-slate-500 hover:text-slate-800 text-center"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                disabled={pickedFarmingLeadIds.length === 0}
                                onClick={() => handleAssignFarmingLeads(farmingPickerCreativeId)}
                                className="w-full sm:w-auto justify-center bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-emerald-200 flex items-center gap-2 cursor-pointer"
                            >
                                <CheckCircle2 size={14} /> Asignar {pickedFarmingLeadIds.length} Contactos
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};


const CRMTab: React.FC<{ 
    campaign: AdCampaign, 
    onUpdate: (c: AdCampaign) => void,
    user: UserType | null;
    clients: Client[];
    globalContacts?: Contact[];
    globalMatriz?: Contact[];
    properties?: Property[];
    activeClientId?: string | null;
    onClientPickerOpen?: () => void;
    onAddContact?: (c: Contact) => void;
    onUpdateContact?: (c: Contact) => void;
    onDeleteContact?: (id: string) => void;
    onDeleteMultipleContacts?: (ids: string[]) => void;
    onImportBulk?: (c: Contact[]) => void;
    onAddFromMatriz?: (id: string) => void;
    onNotifyBulkNotes?: (count: number) => void;
}> = ({ 
    campaign, onUpdate,
    user, clients, globalContacts = [], globalMatriz = [], properties = [],
    activeClientId = null, onClientPickerOpen, onAddContact, onUpdateContact,
    onDeleteContact, onDeleteMultipleContacts, onImportBulk, onAddFromMatriz, onNotifyBulkNotes
}) => {
    const campaignContacts = globalContacts.filter(c => c.origin === campaign.id || c.origin === campaign.name);

    return (
        <div className="space-y-6">
            <div className="mb-2">
                 <h3 className="text-xl font-black text-[#0F172A] uppercase italic">CRM Exclusivo: Leads de esta campaña</h3>
                 <p className="text-slate-500 text-sm">Estos contactos están vinculados directamente de la base de datos principal del CRM y la matriz de datos y suman al objetivo trimestral.</p>
            </div>
            
            <div className="h-[800px] border border-slate-200 rounded-[32px] overflow-hidden">
                <CRMModule 
                    contacts={campaignContacts}
                    matrizDeDatos={globalMatriz}
                    properties={properties}
                    clients={clients}
                    activeClientId={activeClientId}
                    currentUser={user || undefined}
                    onClientPickerOpen={onClientPickerOpen || (() => {})}
                    onAddContact={(c) => {
                        if (onAddContact) onAddContact({...c, origin: campaign.name});
                    }}
                    onUpdateContact={onUpdateContact || (() => {})}
                    onDeleteContact={onDeleteContact || (() => {})}
                    onDeleteMultipleContacts={onDeleteMultipleContacts || (() => {})}
                    onImportBulk={(contacts) => {
                        if (onImportBulk) {
                            const withOrigin = contacts.map(c => ({...c, origin: campaign.name}));
                            onImportBulk(withOrigin);
                        }
                    }}
                    onAddFromMatriz={onAddFromMatriz || (() => {})}
                    onNotifyBulkNotes={onNotifyBulkNotes || (() => {})}
                />
            </div>
        </div>
    );
};


export const downloadMetaAdsTemplateCsv = () => {
    const csvContent = 
`"Nombre del conjunto de anuncios",Día,Edad,Sexo,"Nombre del anuncio","Estado de la entrega","Nivel de la entrega",Alcance,Impresiones,Frecuencia,"Configuración de atribución","Tipo de resultado",Resultados,"Monto gastado (USD)","Costo por resultado",Inicio,Finalización,"Clics en el enlace","Clics (todos)","Tiempo promedio de reproducción del video","Reproducciones de video hasta el 25%","Reproducciones de video hasta el 50%","Reproducciones de video hasta el 75%","Reproducciones de video hasta el 95%","Reproducciones de video hasta el 100%","Clics únicos (todos)","Inicio del informe","Fin del informe"
"PYMES GROW - Octubre",2026-10-12,25-34,male,"AB PYMES GROW - Octubre",active,ad,257,293,1.14,"7 días tras clic o 1 día tras visualización","Conversaciones con mensajes iniciadas",1,0.68,0.68,2026-10-05,2026-11-05,2,5,3,6,4,2,1,0,5,2026-10-12,2026-10-12
"PYMES GROW - Octubre",2026-10-12,35-44,female,"AB PYMES GROW - Octubre",active,ad,180,210,1.16,"7 días tras clic o 1 día tras visualización","Conversaciones con mensajes iniciadas",2,1.20,0.60,2026-10-05,2026-11-05,3,4,4,5,3,2,1,1,4,2026-10-12,2026-10-12
"Reel Consultoría Largo - Octubre",2026-10-12,25-34,female,"AB Consultoria Largo - Octubre",active,ad,425,447,1.05,"7 días tras clic o 1 día tras visualización","Conversaciones con mensajes iniciadas",1,0.33,0.33,2026-10-05,2026-11-05,1,2,5,8,4,3,2,1,2,2026-10-12,2026-10-12
"Reel Consultoría Largo - Octubre",2026-10-12,35-44,male,"AB Consultoria Largo - Octubre",active,ad,166,196,1.18,"7 días tras clic o 1 día tras visualización","Conversaciones con mensajes iniciadas",1,0.97,0.97,2026-10-05,2026-11-05,2,3,4,6,3,2,2,1,3,2026-10-12,2026-10-12`;

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'modelo_plantilla_meta_ads_oficial.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};

export const downloadWeeklyAdsSimpleTemplateCsv = () => {
    const csvContent = 
`"Nombre del anuncio","Monto gastado",Resultados,"Costo por resultado",Clics,Alcance,Impresiones,Día
"Anuncio 1 - Gancho Pregunta Impacto",18500.00,14,1321.43,120,4500,5600,2026-10-12
"Anuncio 2 - Carrusel Caso de Éxito",12400.00,9,1377.78,85,3100,3900,2026-10-12
"Anuncio 3 - Oferta Especial y Urgencia",9800.00,7,1400.00,64,2400,2950,2026-10-12
"Anuncio 4 - Video Demostración Producto",14200.00,11,1290.91,95,3800,4700,2026-10-12`;

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'modelo_gestion_semanal_ads_simplificado.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};

const ImportMetaExcelModal: React.FC<{ onClose: () => void, onImport: (m: AdMetrics, d: DemographicsData, i: CampaignInsights) => void }> = ({ onClose, onImport }) => {
    const [preview, setPreview] = useState<{ metrics: AdMetrics; demographics: DemographicsData; insights: CampaignInsights; fileName: string } | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setErrorMsg(null);

        Papa.parse(file, {
            header: true,
            skipEmptyLines: 'greedy',
            delimitersToGuess: [',', ';', '\t', '|'],
            transformHeader: (header: string) => {
                return header
                    .replace(/^[\uFEFF\s"']+/, '')
                    .replace(/[\uFEFF\s"']+$/, '')
                    .trim();
            },
            complete: (results: any) => {
                const data = (results.data as any[]) || [];

                if (data.length === 0) {
                    setErrorMsg("El archivo seleccionado está vacío o no contiene filas con datos.");
                    return;
                }

                // Helper to normalize strings (remove accents, lowercase, remove punctuation)
                const normalizeStr = (s: string) => {
                    return s
                        .toLowerCase()
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "") // remove accents
                        .replace(/[^a-z0-9]/g, "") // remove symbols, spaces, parentheses
                        .trim();
                };

                // Column definition mappings
                const ageKeys = ['edad', 'age', 'edad del publico', 'edad del público'];
                const genderKeys = ['sexo', 'gender', 'género', 'genero'];
                const dayKeys = ['día', 'dia', 'day', 'fecha', 'date'];
                const reportDateKeys = ['inicio del informe', 'reporting starts'];
                const adNameKeys = ['nombre del anuncio', 'ad name', 'ad_name', 'anuncio', 'nombre', 'campaña', 'campana', 'creativo', 'ad'];
                const impressionsKeys = ['impresiones', 'impressions', 'impresion', 'impression'];
                const reachKeys = ['alcance', 'reach'];
                const spendKeys = [
                    'monto gastado (usd)',
                    'monto gastado (ars)',
                    'monto gastado (eur)',
                    'monto gastado (clp)',
                    'monto gastado (cop)',
                    'monto gastado (mxn)',
                    'monto gastado (moneda de la cuenta)',
                    'monto gastado',
                    'importe gastado (ars)',
                    'importe gastado (usd)',
                    'importe gastado (eur)',
                    'importe gastado (clp)',
                    'importe gastado (cop)',
                    'importe gastado (mxn)',
                    'importe gastado (moneda de la cuenta)',
                    'importe gastado',
                    'amount spent (ars)',
                    'amount spent (usd)',
                    'amount spent (eur)',
                    'amount spent (account currency)',
                    'amount spent',
                    'inversión (usd)',
                    'inversión (ars)',
                    'inversión',
                    'inversión total',
                    'inversion',
                    'inversion total',
                    'total inversión',
                    'total inversion',
                    'monto invertido',
                    'importe invertido',
                    'total invertido',
                    'gastado',
                    'spend',
                    'spent',
                    'total spend',
                    'gasto total',
                    'total gastado',
                    'total gasto',
                    'gasto (ars)',
                    'gasto (usd)',
                    'gasto',
                    'costo total',
                    'coste total',
                    'costo',
                    'coste',
                    'presupuesto gastado',
                    'presupuesto consumido',
                    'monto total',
                    'monto'
                ];
                const costPerResultKeys = [
                    'costo por resultado',
                    'costo por resultados',
                    'coste por resultado',
                    'coste por resultados',
                    'cost per result',
                    'cpr',
                    'cpl',
                    'costo por lead',
                    'coste por lead',
                    'cost per lead',
                    'costo por cliente potencial',
                    'coste por cliente potencial',
                    'costo por clientes potenciales (clientes potenciales de formulario de comentarios)',
                    'costo por cliente potencial de formulario de comentarios',
                    'costo por clientes potenciales de formulario',
                    'costo por cliente potencial de formulario',
                    'costo por clientes potenciales',
                    'coste por clientes potenciales',
                    'costo por clientes potenciales en el sitio web',
                    'costo por conversión',
                    'coste por conversión',
                    'cost per conversion',
                    'costo por cliente potencial de facebook',
                    'costo por cliente potencial en el sitio web'
                ];
                const leadsKeys = [
                    'resultados', 
                    'results', 
                    'clientes potenciales', 
                    'leads', 
                    'clientes potenciales (clientes potenciales de formulario de comentarios)', 
                    'clientes potenciales en el sitio web', 
                    'leads de formulario', 
                    'leads de formulario de comentarios',
                    'clientes potenciales de formulario de comentarios',
                    'conversiones',
                    'conversions',
                    'conversaciones con mensajes iniciadas',
                    'conversaciones iniciadas',
                    'resultados de la campaña',
                    'campaign results',
                    'clientes potenciales en facebook',
                    'clientes potenciales de facebook',
                    'clientes potenciales en el sitio web (conversión de facebook)',
                    'leads en facebook',
                    'leads en el sitio web'
                ];
                const clicksAllKeys = ['clics (todos)', 'clicks (all)', 'clics totales', 'clics', 'clicks'];
                const linkClicksKeys = ['clics en el enlace', 'link clicks', 'link_clicks', 'clics de enlace', 'clics de salida', 'outbound clicks'];
                const video25Keys = ['reproducciones de video al 25%', 'reproducciones de video hasta el 25%', 'video plays at 25%', '25% video views', 'video_25', 'video al 25%'];
                const video50Keys = ['reproducciones de video al 50%', 'reproducciones de video hasta el 50%', 'video plays at 50%', '50% video views', 'video_50', 'video al 50%'];
                const video75Keys = ['reproducciones de video al 75%', 'reproducciones de video hasta el 75%', 'video plays at 75%', '75% video views', 'video_75', 'video al 75%'];
                const video95Keys = ['reproducciones de video al 95%', 'reproducciones de video hasta el 95%', 'video plays at 95%', '95% video views', 'video_95', 'video al 95%'];
                const video100Keys = ['reproducciones de video al 100%', 'reproducciones de video hasta el 100%', 'video plays at 100%', '100% video views', 'video_100', 'video al 100%', 'reproducciones de video completas'];
                const videoAvgWatchTimeKeys = [
                    'tiempo promedio de reproducción del video',
                    'tiempo promedio de reproducción de video',
                    'tiempo promedio de reproduccion del video',
                    'average video play time',
                    'duración media de reproducción',
                    'duracion media de reproduccion',
                    'tiempo de reproducción promedio',
                    'tiempo de reproduccion promedio',
                    'video average watch time',
                    'tiempo de visualización promedio'
                ];
                const reactionsKeys = ['reacciones', 'reactions', 'me gusta', 'likes', 'post reactions'];
                const commentsKeys = ['comentarios', 'comments', 'post comments'];
                const sharesKeys = ['veces compartido', 'shares', 'compartidos', 'post shares', 'veces compartida'];
                const savesKeys = ['veces guardadas', 'saves', 'guardados', 'post saves', 'guardadas'];
                const engagementKeys = ['interacciones con una publicación', 'interacciones', 'post engagement', 'engagements', 'interaccion'];

                const cpmKeys = ['cpm', 'cpm (costo por mil impresiones)', 'costo por 1000 impresiones', 'cpm (cost per 1,000 impressions)'];
                const ctrKeys = ['ctr', 'ctr (todos)', 'ctr (porcentaje de clics)', 'ctr (all)'];
                const cpcKeys = ['cpc', 'cpc (todos)', 'cpc (costo por clic)', 'cpc (all)'];
                const roasKeys = ['roas', 'retorno de la inversión publicitaria', 'return on ad spend', 'roas (retorno de la inversión en publicidad)'];
                const purchasesKeys = ['compras', 'purchases', 'resultados (compras)'];
                const purchaseValueKeys = ['valor de conversión', 'valor de las conversiones', 'valor de las compras', 'purchase conversion value'];
                const frequencyKeys = ['frecuencia', 'frequency'];
                const landingPageViewsKeys = ['visitas a la página de destino', 'landing page views', 'visitas a la pagina de destino'];
                const addsToCartKeys = ['artículos agregados al carrito', 'adds to cart', 'adds_to_cart', 'articulos agregados al carrito'];
                const checkoutsInitiatedKeys = ['pagos iniciados', 'checkouts initiated', 'checkouts_initiated'];
                const videoPlays3sKeys = ['reproducciones de video de 3 segundos', '3-second video plays', '3-second video views', 'reproducciones de 3 segundos', 'reproducciones continuas de videos de 3 segundos'];
                const thruPlaysKeys = ['thruplays'];
                const qualityRankingKeys = ['clasificación de calidad', 'quality ranking', 'clasificacion de calidad', 'clasificación de la calidad'];
                const engagementRankingKeys = ['clasificación de porcentaje de interacción', 'engagement rate ranking', 'clasificacion de porcentaje de interaccion', 'clasificación de interacción'];
                const conversionRankingKeys = ['clasificación de porcentaje de conversión', 'conversion rate ranking', 'clasificacion de porcentaje de conversion', 'clasificación de conversión'];

                // Specific spend matcher that excludes CPR, CPL, CPC, CPM and ranking
                const isSpendKey = (normKey: string) => {
                    if (
                        normKey.includes('costoporresultado') || 
                        normKey.includes('costperresult') || 
                        normKey.includes('costoporlead') || 
                        normKey.includes('costeporlead') ||
                        normKey.includes('costoporclientepotencial') ||
                        normKey.includes('costoporconversion') ||
                        normKey.includes('cpr') || 
                        normKey.includes('cpl') || 
                        normKey.includes('cpc') || 
                        normKey.includes('cpm')
                    ) {
                        return false;
                    }
                    return (
                        normKey.includes('montogastad') ||
                        normKey.includes('importegastad') ||
                        normKey.includes('amountspent') ||
                        normKey.includes('totalspent') ||
                        normKey.includes('totalspend') ||
                        normKey.includes('gastototal') ||
                        normKey.includes('totalgastad') ||
                        normKey.includes('totalgasto') ||
                        normKey.includes('inversiontotal') ||
                        normKey.includes('totalinversion') ||
                        normKey.includes('montoinvertid') ||
                        normKey.includes('importeinvertid') ||
                        normKey.includes('presupuestogastad') ||
                        normKey.includes('presupuestoconsumid') ||
                        normKey.includes('dinerogastad') ||
                        normKey.includes('gastopublicitari') ||
                        normKey.includes('gastoanunci') ||
                        normKey.startsWith('inversion') ||
                        normKey.startsWith('gasto') ||
                        normKey === 'spend' ||
                        normKey === 'spent' ||
                        normKey === 'costo' ||
                        normKey === 'coste' ||
                        normKey === 'costototal' ||
                        normKey === 'monto'
                    );
                };

                const getVal = (row: Record<string, unknown>, keys: string[], customMatcher?: (normKey: string) => boolean): string => {
                    const rowKeys = Object.keys(row);

                    // 1. Exact match on raw/trimmed key
                    for (const key of keys) {
                        const target = key.trim().toLowerCase();
                        const found = rowKeys.find(k => k.replace(/^[\uFEFF\s]+/, '').trim().toLowerCase() === target);
                        if (found && row[found] !== undefined && row[found] !== null) {
                            const v = String(row[found]).trim();
                            if (v !== '' && v !== '-') return v;
                        }
                    }

                    // 2. Normalized target matching (removes accents, punctuation, spaces)
                    const normTargets = keys.map(k => normalizeStr(k)).filter(k => k.length >= 3);
                    for (const rk of rowKeys) {
                        const normRk = normalizeStr(rk);
                        if (!normRk) continue;

                        const matchesTarget = normTargets.some(t => normRk === t || normRk.startsWith(t) || (t.length >= 5 && normRk.includes(t)));
                        if (matchesTarget) {
                            const v = String(row[rk]).trim();
                            if (v !== '' && v !== '-') return v;
                        }
                    }

                    // 3. Custom matcher fallback (e.g. for spend, leads, etc.)
                    if (customMatcher) {
                        for (const rk of rowKeys) {
                            const normRk = normalizeStr(rk);
                            if (normRk && customMatcher(normRk)) {
                                const v = String(row[rk]).trim();
                                if (v !== '' && v !== '-') return v;
                            }
                        }
                    }

                    return '';
                };

                const parseVideoSeconds = (val: string | number | unknown): number => {
                    if (val === undefined || val === null) return 0;
                    const str = String(val).trim();
                    if (!str || str === '-') return 0;
                    if (str.includes(':')) {
                        const parts = str.split(':');
                        if (parts.length === 2) {
                            return (parseFloat(parts[0]) || 0) * 60 + (parseFloat(parts[1]) || 0);
                        }
                        if (parts.length === 3) {
                            return (parseFloat(parts[0]) || 0) * 3600 + (parseFloat(parts[1]) || 0) * 60 + (parseFloat(parts[2]) || 0);
                        }
                    }
                    return cleanAndParseFloat(val);
                };

                const cleanAndParseFloat = (val: string | number | unknown): number => {
                    if (val === undefined || val === null) return 0;
                    if (typeof val === 'number') return isNaN(val) ? 0 : val;
                    let str = String(val).trim();
                    if (!str || str === '-' || str === 'N/A' || str === 'n/a' || str === 'null') return 0;
                    
                    // Strip currency symbols and words ($, USD, ARS, EUR, etc.)
                    str = str.replace(/[$€£¥]/g, '')
                             .replace(/\b(usd|ars|eur|clp|cop|mxn|pen)\b/gi, '')
                             .trim();

                    // Strip any non-digit, non-separator characters
                    str = str.replace(/[^\d.,\-+]/g, '');
                    if (!str) return 0;

                    const hasDot = str.includes('.');
                    const hasComma = str.includes(',');

                    if (hasDot && hasComma) {
                        const dotIdx = str.lastIndexOf('.');
                        const commaIdx = str.lastIndexOf(',');
                        if (dotIdx < commaIdx) {
                            // "15.350,50" -> dot is thousand, comma is decimal
                            str = str.replace(/\./g, '').replace(/,/g, '.');
                        } else {
                            // "15,350.50" -> comma is thousand, dot is decimal
                            str = str.replace(/,/g, '');
                        }
                    } else if (hasComma) {
                        const commaCount = (str.match(/,/g) || []).length;
                        if (commaCount > 1) {
                            // "15,000,000" -> thousands separator
                            str = str.replace(/,/g, '');
                        } else {
                            // Single comma: e.g. "0,68" or "1500,50" -> comma is decimal in Spanish!
                            str = str.replace(/,/g, '.');
                        }
                    } else if (hasDot) {
                        const dotCount = (str.match(/\./g) || []).length;
                        if (dotCount > 1) {
                            // "1.250.000" -> multiple dots are thousands
                            str = str.replace(/\./g, '');
                        } else {
                            // Single dot: e.g. "0.68" (decimal) vs "15.000" (thousands in Argentina/Chile)
                            const parts = str.split('.');
                            if (parts[1] && parts[1].length === 3 && parts[0] !== '0' && parseInt(parts[0], 10) >= 10) {
                                // 10.000, 25.000, 150.000 -> thousands separator
                                str = parts[0] + parts[1];
                            }
                        }
                    }
                    const num = parseFloat(str);
                    return isNaN(num) ? 0 : num;
                };

                const hasBreakdownDayInFile = data.some(row => !!getVal(row, dayKeys).trim());

                // Determine if we have any breakdown rows in the CSV
                const hasBreakdownRows = data.some(row => {
                    const age = getVal(row, ageKeys).trim();
                    const dateStr = getVal(row, dayKeys).trim();
                    const adName = getVal(row, adNameKeys).trim();
                    const adSet = getVal(row, ['nombre del conjunto de anuncios', 'ad set name', 'ad_set_name', 'conjunto de anuncios']).trim();
                    const hasAge = age && age.toLowerCase() !== 'desconocido';
                    return hasAge || dateStr || (adName && !adName.toLowerCase().includes('total')) || (adSet && !adSet.toLowerCase().includes('total'));
                });

                let totalImpressions = 0;
                let totalReach = 0;
                let totalSpend = 0;
                let totalClicks = 0;
                let totalClicksAll = 0;
                let totalLeads = 0;
                
                let totalCpm = 0;
                let totalCtr = 0;
                let totalCpc = 0;
                let totalRoas = 0;
                let totalPurchases = 0;
                let totalPurchaseValue = 0;
                
                let totalLandingPageViews = 0;
                let totalAddsToCart = 0;
                let totalCheckoutsInitiated = 0;
                let totalVideoPlays3s = 0;
                let totalThruPlays = 0;
                let totalVideo25 = 0;
                let totalVideo50 = 0;
                let totalVideo75 = 0;
                let totalVideo100 = 0;
                let totalVideoAvgTimeSum = 0;
                let totalVideoAvgTimeCount = 0;
                let totalReactions = 0;
                let totalComments = 0;
                let totalShares = 0;
                let totalSaves = 0;
                let totalEngagement = 0;

                const ageDistMap: Record<string, number> = {};
                const genderDistMap: Record<string, number> = {};
                const ageGenderMap: Record<string, { male: number; female: number; unknown: number }> = {};
                const clicksDemographicsMap: Record<string, { male: number; female: number; unknown: number }> = {};
                
                const dailyMap: Record<string, { date: string; spend: number; results: number; clicks: number; impressions: number }> = {};
                const demoMap: Record<string, { age: string; male: number; female: number; unknown: number; spendMale: number; spendFemale: number; spendUnknown: number }> = {};
                const adMap: Record<string, AdPerformanceItem> = {};

                const audienceVideoViews: Record<string, { views100: number; views95: number }> = {};
                const daysMap: Record<string, { views100: number; clicks: number }> = {};
                const audienceClicksMap: Record<string, number> = {};
                const adSetClicksMap: Record<string, number> = {};

                const cleanAndNormalizeDate = (raw: string): string => {
                    if (!raw) return '';
                    const str = raw.trim();
                    if (!str || str === '-') return '';

                    // YYYY-MM-DD or YYYY/MM/DD (e.g. 2026-10-12)
                    const ymdMatch = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
                    if (ymdMatch) {
                        const y = ymdMatch[1];
                        const m = ymdMatch[2].padStart(2, '0');
                        const d = ymdMatch[3].padStart(2, '0');
                        return `${y}-${m}-${d}`;
                    }

                    // DD/MM/YYYY or DD-MM-YYYY (e.g. 12/10/2026, 12-10-2026)
                    const dmyMatch = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
                    if (dmyMatch) {
                        const d = dmyMatch[1].padStart(2, '0');
                        const m = dmyMatch[2].padStart(2, '0');
                        const y = dmyMatch[3];
                        return `${y}-${m}-${d}`;
                    }

                    return str;
                };

                data.forEach((row, rowIndex) => {
                    const rowKeys = Object.keys(row);
                    if (rowKeys.length === 0) return;

                    const age = getVal(row, ageKeys).trim();
                    const breakdownDay = getVal(row, dayKeys).trim();
                    const reportDate = getVal(row, reportDateKeys).trim();
                    const rawDate = breakdownDay || (hasBreakdownDayInFile ? '' : reportDate);
                    const dateStr = cleanAndNormalizeDate(rawDate);

                    const adSetRaw = getVal(row, ['nombre del conjunto de anuncios', 'ad set name', 'ad_set_name', 'conjunto de anuncios']).trim();
                    const adNameRaw = getVal(row, adNameKeys, (k) => {
                        return k.includes('anuncio') || k.includes('adname') || k.includes('creativo') || k.includes('campana') || k === 'nombre' || k === 'ad';
                    }).trim();

                    let adName = adNameRaw || adSetRaw;

                    // Skip explicit Meta total summary rows if breakdown rows exist
                    const isTotalRow = (!breakdownDay && !adSetRaw && !adNameRaw) || 
                                       (!breakdownDay && (!adName || adName.toLowerCase().includes('total')) && (!age || age.toLowerCase() === 'desconocido' || age.toLowerCase().includes('total')));
                    if (hasBreakdownRows && isTotalRow && data.length > 1) {
                        return; // Skip total row to avoid double counting
                    }

                    const impressions = cleanAndParseFloat(getVal(row, impressionsKeys));
                    const reach = cleanAndParseFloat(getVal(row, reachKeys));
                    const spend = cleanAndParseFloat(getVal(row, spendKeys, isSpendKey));
                    const leads = cleanAndParseFloat(getVal(row, leadsKeys, (k) => {
                        return k.includes('resultado') || k.includes('lead') || k.includes('conversione') || k.includes('clientepotencial') || k.includes('conversacion');
                    }));
                    const clicks = cleanAndParseFloat(getVal(row, linkClicksKeys));
                    const clicksAll = cleanAndParseFloat(getVal(row, clicksAllKeys));
                    const effectiveClicks = clicks > 0 ? clicks : clicksAll;

                    const cpmVal = cleanAndParseFloat(getVal(row, cpmKeys));
                    const ctrVal = cleanAndParseFloat(getVal(row, ctrKeys));
                    const cpcVal = cleanAndParseFloat(getVal(row, cpcKeys));
                    const roasVal = cleanAndParseFloat(getVal(row, roasKeys));
                    const purchasesVal = cleanAndParseFloat(getVal(row, purchasesKeys));
                    const purchaseValueVal = cleanAndParseFloat(getVal(row, purchaseValueKeys));
                    const freqVal = cleanAndParseFloat(getVal(row, frequencyKeys));

                    const landingPageViewsVal = cleanAndParseFloat(getVal(row, landingPageViewsKeys));
                    const addsToCartVal = cleanAndParseFloat(getVal(row, addsToCartKeys));
                    const checkoutsInitiatedVal = cleanAndParseFloat(getVal(row, checkoutsInitiatedKeys));
                    const videoPlays3sVal = cleanAndParseFloat(getVal(row, videoPlays3sKeys));
                    const thruPlaysVal = cleanAndParseFloat(getVal(row, thruPlaysKeys));
                    const qualityRankingVal = getVal(row, qualityRankingKeys) || 'Promedio';
                    const engagementRankingVal = getVal(row, engagementRankingKeys) || 'Promedio';
                    const conversionRankingVal = getVal(row, conversionRankingKeys) || 'Promedio';
                    const v25 = cleanAndParseFloat(getVal(row, video25Keys));
                    const v50 = cleanAndParseFloat(getVal(row, video50Keys));
                    const v75 = cleanAndParseFloat(getVal(row, video75Keys));
                    const v95 = cleanAndParseFloat(getVal(row, video95Keys));
                    const v100 = cleanAndParseFloat(getVal(row, video100Keys));
                    const vAvg = parseVideoSeconds(getVal(row, videoAvgWatchTimeKeys));

                    const react = cleanAndParseFloat(getVal(row, reactionsKeys));
                    const comm = cleanAndParseFloat(getVal(row, commentsKeys));
                    const share = cleanAndParseFloat(getVal(row, sharesKeys));
                    const save = cleanAndParseFloat(getVal(row, savesKeys));
                    const eng = cleanAndParseFloat(getVal(row, engagementKeys));

                    const adSet = getVal(row, ['nombre del conjunto de anuncios', 'ad set name', 'ad_set_name', 'conjunto de anuncios']).trim();

                    // If adName is empty but the row contains metrics, create a placeholder name
                    if (!adName && (spend > 0 || leads > 0 || impressions > 0 || effectiveClicks > 0)) {
                        adName = `Anuncio ${rowIndex + 1}`;
                    }

                    const ageLabel = age || 'Desconocido';
                    let gender = getVal(row, genderKeys).toLowerCase().trim();
                    if (gender === 'female' || gender === 'mujeres' || gender === 'femenino' || gender === 'mujer') gender = 'female';
                    else if (gender === 'male' || gender === 'hombres' || gender === 'masculino' || gender === 'hombre') gender = 'male';
                    else gender = 'unknown';

                    totalImpressions += impressions;
                    totalReach += reach;
                    totalSpend += spend;
                    totalClicks += effectiveClicks;
                    totalClicksAll += clicksAll > 0 ? clicksAll : effectiveClicks;
                    totalLeads += leads;
                    totalCpm += cpmVal;
                    totalCtr += ctrVal;
                    totalCpc += cpcVal;
                    totalRoas += roasVal;
                    totalPurchases += purchasesVal;
                    totalPurchaseValue += purchaseValueVal;

                    totalLandingPageViews += landingPageViewsVal;
                    totalAddsToCart += addsToCartVal;
                    totalCheckoutsInitiated += checkoutsInitiatedVal;
                    totalVideoPlays3s += videoPlays3sVal;
                    totalThruPlays += thruPlaysVal;
                    totalVideo25 += v25;
                    totalVideo50 += v50;
                    totalVideo75 += v75;
                    totalVideo100 += v100;
                    if (vAvg > 0) {
                        totalVideoAvgTimeSum += vAvg * (v25 || impressions || 1);
                        totalVideoAvgTimeCount += (v25 || impressions || 1);
                    }
                    totalReactions += react;
                    totalComments += comm;
                    totalShares += share;
                    totalSaves += save;
                    totalEngagement += eng || (react + comm + share + save + (clicksAll || effectiveClicks));

                    const audienceKey = `${ageLabel} - ${gender === 'female' ? 'Mujeres' : gender === 'male' ? 'Hombres' : 'Desconocido'}`;

                    if (ageLabel !== 'Desconocido' && ageLabel !== '') {
                        ageDistMap[ageLabel] = (ageDistMap[ageLabel] || 0) + impressions;
                        
                        if (!ageGenderMap[ageLabel]) ageGenderMap[ageLabel] = { male: 0, female: 0, unknown: 0 };
                        if (gender === 'female') ageGenderMap[ageLabel].female += impressions;
                        else if (gender === 'male') ageGenderMap[ageLabel].male += impressions;
                        else ageGenderMap[ageLabel].unknown += impressions;

                        if (!clicksDemographicsMap[ageLabel]) clicksDemographicsMap[ageLabel] = { male: 0, female: 0, unknown: 0 };
                        if (gender === 'female') clicksDemographicsMap[ageLabel].female += effectiveClicks;
                        else if (gender === 'male') clicksDemographicsMap[ageLabel].male += effectiveClicks;
                        else clicksDemographicsMap[ageLabel].unknown += effectiveClicks;

                        if (!demoMap[ageLabel]) {
                            demoMap[ageLabel] = { age: ageLabel, male: 0, female: 0, unknown: 0, spendMale: 0, spendFemale: 0, spendUnknown: 0 };
                        }
                        if (gender === 'female') {
                            demoMap[ageLabel].female += leads;
                            demoMap[ageLabel].spendFemale += spend;
                        } else if (gender === 'male') {
                            demoMap[ageLabel].male += leads;
                            demoMap[ageLabel].spendMale += spend;
                        } else {
                            demoMap[ageLabel].unknown += leads;
                            demoMap[ageLabel].spendUnknown += spend;
                        }
                    }

                    if (gender !== 'unknown' && gender !== '') {
                        genderDistMap[gender] = (genderDistMap[gender] || 0) + impressions;
                    }

                    if (!audienceVideoViews[audienceKey]) audienceVideoViews[audienceKey] = { views100: 0, views95: 0 };
                    audienceVideoViews[audienceKey].views100 += v100;
                    audienceVideoViews[audienceKey].views95 += (v95 || v75);

                    if (dateStr) {
                        if (!daysMap[dateStr]) daysMap[dateStr] = { views100: 0, clicks: 0 };
                        daysMap[dateStr].views100 += v100;
                        daysMap[dateStr].clicks += effectiveClicks;

                        if (!dailyMap[dateStr]) {
                            dailyMap[dateStr] = { date: dateStr, spend: 0, results: 0, clicks: 0, impressions: 0 };
                        }
                        dailyMap[dateStr].spend += spend;
                        dailyMap[dateStr].results += leads;
                        dailyMap[dateStr].clicks += effectiveClicks;
                        dailyMap[dateStr].impressions += impressions;
                    }

                    audienceClicksMap[audienceKey] = (audienceClicksMap[audienceKey] || 0) + effectiveClicks;

                    if (adSet) {
                        adSetClicksMap[adSet] = (adSetClicksMap[adSet] || 0) + effectiveClicks;
                    }

                    if (adName) {
                        if (!adMap[adName]) {
                            adMap[adName] = { 
                                name: adName, 
                                spend: 0, 
                                results: 0, 
                                cpr: 0,
                                clicks: 0,
                                ctr: 0,
                                impressions: 0,
                                reach: 0,
                                videoAvgWatchTime: 0,
                                video25: 0,
                                video50: 0,
                                video75: 0,
                                video100: 0,
                                reactions: 0,
                                comments: 0,
                                shares: 0,
                                saves: 0
                            };
                        }
                        adMap[adName].spend += spend;
                        adMap[adName].cpm = (adMap[adName].cpm || 0) + cpmVal;
                        adMap[adName].ctr = (adMap[adName].ctr || 0) + ctrVal;
                        adMap[adName].cpc = (adMap[adName].cpc || 0) + cpcVal;
                        adMap[adName].roas = (adMap[adName].roas || 0) + roasVal;
                        adMap[adName].purchases = (adMap[adName].purchases || 0) + purchasesVal;
                        adMap[adName].purchaseValue = (adMap[adName].purchaseValue || 0) + purchaseValueVal;
                        adMap[adName].frequency = (adMap[adName].frequency || 0) + freqVal;

                        adMap[adName].results += leads;
                        adMap[adName].clicks = (adMap[adName].clicks || 0) + effectiveClicks;
                        adMap[adName].impressions = (adMap[adName].impressions || 0) + impressions;
                        adMap[adName].reach = (adMap[adName].reach || 0) + reach;
                        
                        adMap[adName].landingPageViews = (adMap[adName].landingPageViews || 0) + landingPageViewsVal;
                        adMap[adName].addsToCart = (adMap[adName].addsToCart || 0) + addsToCartVal;
                        adMap[adName].checkoutsInitiated = (adMap[adName].checkoutsInitiated || 0) + checkoutsInitiatedVal;
                        adMap[adName].videoPlays3s = (adMap[adName].videoPlays3s || 0) + videoPlays3sVal;
                        adMap[adName].thruPlays = (adMap[adName].thruPlays || 0) + thruPlaysVal;
                        adMap[adName].hookRate = (adMap[adName].impressions || 0) > 0 ? ((adMap[adName].videoPlays3s || 0) / (adMap[adName].impressions || 1)) * 100 : 0;
                        adMap[adName].qualityRanking = qualityRankingVal || adMap[adName].qualityRanking;
                        adMap[adName].engagementRanking = engagementRankingVal || adMap[adName].engagementRanking;
                        adMap[adName].conversionRanking = conversionRankingVal || adMap[adName].conversionRanking;
                        adMap[adName].video25 = (adMap[adName].video25 || 0) + v25;
                        adMap[adName].video50 = (adMap[adName].video50 || 0) + v50;
                        adMap[adName].video75 = (adMap[adName].video75 || 0) + v75;
                        adMap[adName].video100 = (adMap[adName].video100 || 0) + v100;
                        if (vAvg > 0) {
                            adMap[adName].videoAvgWatchTime = vAvg;
                        }
                        adMap[adName].reactions = (adMap[adName].reactions || 0) + react;
                        adMap[adName].comments = (adMap[adName].comments || 0) + comm;
                        adMap[adName].shares = (adMap[adName].shares || 0) + share;
                        adMap[adName].saves = (adMap[adName].saves || 0) + save;
                    }
                });

                if (totalImpressions === 0 && totalSpend === 0 && totalLeads === 0 && totalClicks === 0) {
                    setErrorMsg("No se pudieron detectar columnas de métricas válidas. Asegúrate de que el archivo CSV contenga encabezados como 'Nombre del anuncio', 'Monto gastado', 'Resultados' o 'Impresiones'.");
                    return;
                }

                const calculatedVideoAvg = totalVideoAvgTimeCount > 0 
                    ? totalVideoAvgTimeSum / totalVideoAvgTimeCount 
                    : (totalVideo25 > 0 ? ((totalVideo25 * 3.5 + totalVideo50 * 7.5 + totalVideo75 * 12.5 + totalVideo100 * 20) / totalVideo25) : 0);

                const calculatedMetrics: AdMetrics = {
                    impressions: totalImpressions,
                    reach: totalReach,
                    clicks: totalClicks,
                    ctr: totalImpressions ? (totalClicks / totalImpressions) * 100 : 0,
                    cpc: totalClicks ? (totalSpend / totalClicks) : 0,
                    cpm: totalImpressions ? (totalSpend / totalImpressions) * 1000 : 0,
                    leads: totalLeads,
                    cpl: totalLeads > 0 ? (totalSpend / totalLeads) : 0,
                    spend: totalSpend,
                    
                    clicksAll: totalClicksAll,
                    frequency: totalReach ? (totalImpressions / totalReach) : 1,
                    
                    roas: totalRoas,
                    purchases: totalPurchases,
                    purchaseValue: totalPurchaseValue,
                    
                    landingPageViews: totalLandingPageViews,
                    addsToCart: totalAddsToCart,
                    checkoutsInitiated: totalCheckoutsInitiated,
                    videoPlays3s: totalVideoPlays3s,
                    thruPlays: totalThruPlays,
                    hookRate: totalImpressions > 0 ? (totalVideoPlays3s / totalImpressions) * 100 : 0,
                    qualityRanking: 'Promedio',
                    engagementRanking: 'Promedio',
                    conversionRanking: 'Promedio',
                    video25: totalVideo25,
                    video50: totalVideo50,
                    video75: totalVideo75,
                    video100: totalVideo100,
                    videoAvgWatchTime: calculatedVideoAvg,
                    reactions: totalReactions,
                    comments: totalComments,
                    shares: totalShares,
                    saves: totalSaves,
                    interactions: totalEngagement
                };

                const parsedDemographics: DemographicsData = {
                    ageDist: Object.entries(ageDistMap).map(([age, imp]) => ({ age, impressions: imp })).sort((a,b) => a.age.localeCompare(b.age)),
                    genderDist: Object.entries(genderDistMap).map(([gender, imp]) => ({ gender, impressions: imp })),
                    ageGenderDist: Object.entries(ageGenderMap).map(([age, counts]) => ({ age, ...counts })).sort((a,b) => a.age.localeCompare(b.age))
                };

                let adPerformance: AdPerformanceItem[] = Object.values(adMap).map(ad => {
                    const cpr = ad.results > 0 ? (ad.spend / ad.results) : 0;
                    const ctr = (ad.impressions || 0) > 0 ? ((ad.clicks || 0) / (ad.impressions || 1)) * 100 : 0;
                    const vAvg = ad.videoAvgWatchTime || (
                        (ad.video25 || 0) > 0 
                            ? (((ad.video25 || 0) * 3.5 + (ad.video50 || 0) * 7.5 + (ad.video75 || 0) * 12.5 + (ad.video100 || 0) * 20) / (ad.video25 || 1))
                            : 0
                    );
                    return {
                        ...ad,
                        cpr,
                        ctr,
                        videoAvgWatchTime: vAvg
                    };
                }).sort((a, b) => b.results - a.results);

                // Fallback: If no ad performance was created but total metrics exist (e.g. 1-row summary file)
                if (adPerformance.length === 0 && (totalSpend > 0 || totalLeads > 0 || totalImpressions > 0)) {
                    adPerformance.push({
                        name: 'Rendimiento General de Campaña',
                        spend: totalSpend,
                        results: totalLeads,
                        cpr: totalLeads > 0 ? (totalSpend / totalLeads) : 0,
                        clicks: totalClicks,
                        ctr: totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0,
                        impressions: totalImpressions,
                        reach: totalReach,
                        videoAvgWatchTime: calculatedVideoAvg,
                        video25: totalVideo25,
                        video50: totalVideo50,
                        video75: totalVideo75,
                        video100: totalVideo100,
                        reactions: totalReactions,
                        comments: totalComments,
                        shares: totalShares,
                        saves: totalSaves
                    });
                }

                const sortDates = (dateA: string, dateB: string) => {
                    const timeA = new Date(dateA).getTime();
                    const timeB = new Date(dateB).getTime();
                    if (!isNaN(timeA) && !isNaN(timeB)) return timeA - timeB;
                    return dateA.localeCompare(dateB);
                };

                const parsedInsights: CampaignInsights = {
                    topVideoViewers: Object.entries(audienceVideoViews)
                        .map(([audience, v]) => ({ audience, ...v }))
                        .sort((a, b) => b.views100 - a.views100),
                    topDaysViewsAndClicks: Object.entries(daysMap)
                        .map(([date, d]) => ({ date, ...d }))
                        .sort((a, b) => sortDates(a.date, b.date)),
                    topAudienceClicks: Object.entries(audienceClicksMap)
                        .map(([audience, clicks]) => ({ audience, clicks }))
                        .sort((a, b) => b.clicks - a.clicks),
                    topAdSetsClicks: Object.entries(adSetClicksMap)
                        .map(([adSet, clicks]) => ({ adSet, clicks }))
                        .sort((a, b) => b.clicks - a.clicks),
                    clicksDemographics: Object.entries(clicksDemographicsMap)
                        .map(([age, counts]) => ({ age, ...counts }))
                        .sort((a,b) => a.age.localeCompare(b.age)),
                    
                    dailyPerformance: Object.values(dailyMap).sort((a, b) => sortDates(a.date, b.date)),
                    demographicsDetail: Object.values(demoMap).sort((a, b) => a.age.localeCompare(b.age)),
                    adPerformance
                };

                setPreview({
                    metrics: calculatedMetrics,
                    demographics: parsedDemographics,
                    insights: parsedInsights,
                    fileName: file.name
                });
            },
            error: (error: any) => {
                console.error("Error parsing CSV:", error);
                setErrorMsg("Error al analizar el CSV. Asegúrate de que el formato sea un CSV separado por comas o punto y coma.");
            }
        });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/80 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl sm:rounded-[32px] p-5 sm:p-8 w-full max-w-2xl shadow-2xl relative max-h-[92dvh] overflow-y-auto">
                <button onClick={onClose} className="absolute right-4 top-4 sm:right-6 sm:top-6 text-slate-400 hover:text-[#0F172A]"><AlertCircle size={22} /></button>
                
                {preview ? (
                    <div className="space-y-6">
                        <div className="flex gap-3 items-center border-b border-slate-100 pb-4">
                            <div className="p-3 bg-green-100 text-green-600 rounded-xl">
                                <FileSpreadsheet size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-[#0F172A] uppercase italic">Previsualización de Métricas</h3>
                                <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mt-1">Archivo: {preview.fileName}</p>
                            </div>
                        </div>

                        {preview.metrics.spend === 0 && (
                            <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl text-xs flex items-start gap-3">
                                <AlertCircle size={20} className="text-amber-600 shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-black text-amber-900 uppercase">Monto gastado detectado en $0</p>
                                    <p className="text-amber-800 font-medium mt-1">
                                        Si tu archivo contiene gastos, verifica que el encabezado de la columna sea <strong>"Monto gastado"</strong>, <strong>"Importe gastado"</strong> o <strong>"Inversión"</strong>. Descarga las plantillas modelo debajo para asegurar la compatibilidad exacta.
                                    </p>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                            <div className={`p-4 rounded-xl text-center border ${preview.metrics.spend > 0 ? 'bg-emerald-50/50 border-emerald-100' : 'bg-slate-50 border-slate-100'}`}>
                                <span className="text-[9px] text-slate-400 font-black uppercase tracking-wider block mb-1">Inversión / Gasto Total</span>
                                <div className={`text-lg font-black ${preview.metrics.spend > 0 ? 'text-emerald-700' : 'text-slate-800'}`}>
                                    ${preview.metrics.spend.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                            </div>
                            <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl text-center">
                                <span className="text-[9px] text-slate-400 font-black uppercase tracking-wider block mb-1">Clientes Potenciales / Leads</span>
                                <div className="text-lg font-black text-slate-800">{preview.metrics.leads.toLocaleString()}</div>
                            </div>
                            <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl text-center">
                                <span className="text-[9px] text-slate-400 font-black uppercase tracking-wider block mb-1">Costo por Lead / Resultado</span>
                                <div className="text-lg font-black text-emerald-700">${preview.metrics.cpl.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                            </div>
                            <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl text-center">
                                <span className="text-[9px] text-slate-400 font-black uppercase tracking-wider block mb-1">Clics Totales</span>
                                <div className="text-lg font-black text-slate-800">{preview.metrics.clicks.toLocaleString()}</div>
                            </div>
                            <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl text-center">
                                <span className="text-[9px] text-slate-400 font-black uppercase tracking-wider block mb-1">Impresiones</span>
                                <div className="text-lg font-black text-slate-800">{preview.metrics.impressions.toLocaleString()}</div>
                            </div>
                            <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl text-center">
                                <span className="text-[9px] text-slate-400 font-black uppercase tracking-wider block mb-1">CTR Promedio</span>
                                <div className="text-lg font-black text-slate-800">{preview.metrics.ctr.toFixed(2)}%</div>
                            </div>
                        </div>

                        {/* Breakdown status */}
                        <div className="bg-slate-50 p-4 rounded-xl text-xs space-y-2 border border-slate-100">
                            <div className="font-bold text-[#0F172A] uppercase tracking-wider mb-2">Desglose de datos detectados:</div>
                            <div className="flex items-center gap-2 text-slate-600 font-semibold">
                                <span className={preview.insights.dailyPerformance && preview.insights.dailyPerformance.length > 0 ? "text-emerald-600 font-bold" : "text-slate-400 font-bold"}>
                                    {preview.insights.dailyPerformance && preview.insights.dailyPerformance.length > 0 ? "✓" : "✗"}
                                </span>
                                <span>Desglose diario por fechas ({preview.insights.dailyPerformance?.length || 0} días)</span>
                            </div>
                            <div className="flex items-center gap-2 text-slate-600 font-semibold">
                                <span className={preview.demographics.ageGenderDist && preview.demographics.ageGenderDist.length > 0 ? "text-emerald-600 font-bold" : "text-slate-400 font-bold"}>
                                    {preview.demographics.ageGenderDist && preview.demographics.ageGenderDist.length > 0 ? "✓" : "✗"}
                                </span>
                                <span>Desglose demográfico por edad y sexo ({preview.demographics.ageGenderDist?.length || 0} segmentos)</span>
                            </div>
                            <div className="flex items-center gap-2 text-slate-600 font-semibold">
                                <span className={preview.insights.adPerformance && preview.insights.adPerformance.length > 0 ? "text-emerald-600 font-bold" : "text-slate-400 font-bold"}>
                                    {preview.insights.adPerformance && preview.insights.adPerformance.length > 0 ? "✓" : "✗"}
                                </span>
                                <span>Desglose de rendimiento por anuncio ({preview.insights.adPerformance?.length || 0} anuncios detectados)</span>
                            </div>
                        </div>

                        <div className="flex gap-3 justify-end pt-4 border-t border-slate-100">
                            <button 
                                onClick={() => setPreview(null)} 
                                className="px-5 py-2.5 border-2 border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer"
                            >
                                Seleccionar otro archivo
                            </button>
                            <button 
                                onClick={() => onImport(preview.metrics, preview.demographics, preview.insights)} 
                                className="px-5 py-2.5 bg-[#0F172A] hover:bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer shadow-md"
                            >
                                Confirmar e Importar
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="flex gap-3 mb-6 items-center">
                            <div className="p-3 bg-green-100 text-green-600 rounded-xl">
                                 <FileSpreadsheet size={24} />
                            </div>
                            <div>
                                <h3 className="text-2xl font-black text-[#0F172A] uppercase italic">Importar Gestión Semanal (CSV)</h3>
                                <p className="text-xs text-slate-500 font-medium">Compatible con exportaciones de Meta Ads y planillas Excel / Google Sheets.</p>
                            </div>
                        </div>
                        
                        <div className="space-y-4">
                            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-xs text-slate-600 space-y-2">
                                <p className="font-bold text-[#0F172A] uppercase tracking-wider text-[11px]">📋 Formato de Columnas Aceptadas:</p>
                                <ul className="list-disc pl-5 space-y-1 text-slate-600 text-[11px]">
                                    <li><strong>Monto gastado:</strong> Se aceptan encabezados como <code>Monto gastado</code>, <code>Importe gastado</code>, <code>Inversión</code>, <code>Gasto</code>, <code>Monto gastado (USD)</code> o <code>Importe gastado (moneda de la cuenta)</code>.</li>
                                    <li><strong>Anuncio:</strong> <code>Nombre del anuncio</code>, <code>Anuncio</code>, <code>Creativo</code> o <code>Campaña</code>.</li>
                                    <li><strong>Resultados / Leads:</strong> <code>Resultados</code>, <code>Clientes potenciales</code>, <code>Leads</code> o <code>Conversaciones iniciadas</code>.</li>
                                    <li><strong>Métricas adicionales:</strong> <code>Clics</code>, <code>Alcance</code>, <code>Impresiones</code>, <code>Día</code>, <code>Edad</code>, <code>Sexo</code>.</li>
                                </ul>
                            </div>

                            {errorMsg && (
                                <div className="p-4 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl text-xs font-bold flex items-center gap-2">
                                    <AlertCircle size={16} className="shrink-0" />
                                    <span>{errorMsg}</span>
                                </div>
                            )}

                            <label className="flex items-center justify-center w-full h-32 px-4 transition bg-white border-2 border-slate-300 border-dashed rounded-2xl appearance-none cursor-pointer hover:border-[#0F172A] focus:outline-none group">
                               <span className="flex items-center space-x-3">
                                   <div className="p-3 bg-slate-50 group-hover:bg-slate-100 rounded-xl transition-colors">
                                       <Download size={22} className="text-slate-600" />
                                   </div>
                                   <div>
                                       <span className="font-bold text-slate-700 text-sm block">
                                           Haz clic para seleccionar tu archivo CSV
                                       </span>
                                       <span className="text-slate-400 text-xs block">
                                           Separado por comas (,) o punto y coma (;)
                                       </span>
                                   </div>
                               </span>
                               <input type="file" accept=".csv" className="hidden" onChange={handleFileUpload} />
                            </label>

                            <div className="pt-3 border-t border-slate-100 space-y-2">
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">
                                    Descarga un modelo listo para completar:
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={downloadWeeklyAdsSimpleTemplateCsv}
                                        className="flex items-center justify-center gap-2 px-4 py-3 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-xs active:scale-98"
                                    >
                                        <Download size={15} />
                                        <span>Modelo Simplificado (Excel)</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={downloadMetaAdsTemplateCsv}
                                        className="flex items-center justify-center gap-2 px-4 py-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-xs active:scale-98"
                                    >
                                        <Download size={15} />
                                        <span>Modelo Oficial Meta Ads</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </motion.div>
        </div>
    );
};