import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowRightLeft, 
  Calendar, 
  Home, 
  Shield, 
  Search, 
  CheckSquare, 
  Square, 
  Database, 
  AlertTriangle, 
  ArrowRight, 
  CheckCircle2, 
  Loader2,
  Sparkles,
  Users,
  ChevronRight,
  RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../services/firebase';
import { invalidateFsCache } from '../services/firestoreCache';
import { cleanObject } from '../lib/firestoreErrors';
import { setDoc, doc, collection, getDocs, query, where } from 'firebase/firestore';
import { logCalendarActivity } from '../lib/activityLogger';
import { Property, Campaign, Client, Quarter, CalendarSprint, CalendarContent, CalendarWeek } from '../types';
import { matchesCampaignClient, matchesCampaignQuarter, mergeDuplicateCampaigns } from '../lib/campaignUtils';

interface DataMigrationModuleProps {
  clients: Client[];
  allCampaigns: Campaign[];
  allProperties: Property[];
  activeQuarter: Quarter;
  isAdmin: boolean;
  currentUser: { id: string; name: string };
  onMigrationComplete?: () => void;
}

export const DataMigrationModule: React.FC<DataMigrationModuleProps> = ({
  clients,
  allCampaigns,
  allProperties,
  activeQuarter,
  isAdmin,
  currentUser,
  onMigrationComplete
}) => {
  // States
  const [sourceQuarter, setSourceQuarter] = useState<Quarter>('Q2');
  const [targetQuarter, setTargetQuarter] = useState<Quarter>('Q3');
  const [selectedClientId, setSelectedClientId] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'calendar' | 'properties'>('calendar');
  
  // Selection States
  const [selectedContentIds, setSelectedContentIds] = useState<Set<string>>(new Set());
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<Set<string>>(new Set());
  
  // UI Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [hidePublished, setHidePublished] = useState(true);
  
  // Progress/Loading States
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationLogs, setMigrationLogs] = useState<string[]>([]);
  const [extraCampaigns, setExtraCampaigns] = useState<Campaign[]>([]);
  const [extraProperties, setExtraProperties] = useState<Property[]>([]);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);

  // Fetch source/target quarters on demand when not already present in parent props
  useEffect(() => {
    let isMounted = true;
    const quartersToLoad = [sourceQuarter, targetQuarter].filter(
      q => q && q !== activeQuarter
    );
    if (quartersToLoad.length === 0) return;

    Promise.all([
      getDocs(query(collection(db, 'campaigns'), where('quarter', 'in', quartersToLoad))),
      getDocs(query(collection(db, 'properties'), where('quarter', 'in', quartersToLoad)))
    ]).then(([campSnap, propSnap]) => {
      if (!isMounted) return;
      setExtraCampaigns(campSnap.docs.map(d => ({ id: d.id, ...d.data() } as Campaign)));
      setExtraProperties(propSnap.docs.map(d => ({ id: d.id, ...d.data() } as Property)));
    }).catch(err => console.warn("DataMigration on-demand fetch error:", err));

    return () => { isMounted = false; };
  }, [sourceQuarter, targetQuarter, activeQuarter]);

  const combinedCampaigns = useMemo(() => {
    const map = new Map<string, Campaign>();
    [...allCampaigns, ...extraCampaigns].forEach(c => map.set(c.id, c));
    return Array.from(map.values());
  }, [allCampaigns, extraCampaigns]);

  const combinedProperties = useMemo(() => {
    const map = new Map<string, Property>();
    [...allProperties, ...extraProperties].forEach(p => map.set(p.id, p));
    return Array.from(map.values());
  }, [allProperties, extraProperties]);

  // Prevent same quarter selections
  const handleSourceQuarterChange = (q: Quarter) => {
    setSourceQuarter(q);
    setSelectedContentIds(new Set());
    setSelectedPropertyIds(new Set());
    if (q === targetQuarter) {
      // Set target to next available
      const nextMap: Record<Quarter, Quarter> = {
        'Q1': 'Q2',
        'Q2': 'Q3',
        'Q3': 'Q4',
        'Q4': 'Q1'
      };
      setTargetQuarter(nextMap[q]);
    }
  };

  const handleTargetQuarterChange = (q: Quarter) => {
    if (q === sourceQuarter) {
      toast.error('El trimestre de destino debe ser diferente al de origen');
      return;
    }
    setTargetQuarter(q);
    setSelectedContentIds(new Set());
    setSelectedPropertyIds(new Set());
  };

  // Extract all calendar content pieces eligible from the source Quarter campaigns
  const eligibleContents = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      format: string;
      status: string;
      sprintId: string;
      sprintName: string;
      weekNumber: number;
      clientId: string;
      clientName: string;
      campaignId: string;
      originalObject: CalendarContent;
    }> = [];

    // Filter campaigns by source quarter and client
    const sourceCampaigns = mergeDuplicateCampaigns(
      combinedCampaigns.filter(c =>
        matchesCampaignQuarter(c, sourceQuarter) &&
        (selectedClientId === 'all' || matchesCampaignClient(c, selectedClientId, clients))
      ),
      clients
    );

    sourceCampaigns.forEach(camp => {
      const client = clients.find(cl => cl.id === camp.clientId);
      const clientName = client?.fantasyName || client?.name || 'Cliente sin nombre';

      (camp.sprints || []).forEach(sprint => {
        (sprint.weeks || []).forEach(week => {
          (week.contents || []).forEach(content => {
            // Check status filter
            if (hidePublished && content.status === 'Publicado') {
              return; // Skip published if filter is active
            }

            // Check search text filter
            if (searchQuery) {
              const query = searchQuery.toLowerCase();
              const titleMatch = (content.title || '').toLowerCase().includes(query);
              const formatMatch = (content.format || '').toLowerCase().includes(query);
              const clientMatch = clientName.toLowerCase().includes(query);
              if (!titleMatch && !formatMatch && !clientMatch) {
                return;
              }
            }

            list.push({
              id: content.id,
              title: content.title || 'Sin Título',
              format: content.format || 'Otro',
              status: content.status || 'Pendiente',
              sprintId: sprint.id,
              sprintName: sprint.name,
              weekNumber: week.weekNumber,
              clientId: camp.clientId,
              clientName,
              campaignId: camp.id,
              originalObject: content
            });
          });
        });
      });
    });

    return list;
  }, [combinedCampaigns, sourceQuarter, selectedClientId, clients, searchQuery, hidePublished]);

  // Extract all properties eligible from the source Quarter
  const eligibleProperties = useMemo(() => {
    return combinedProperties.filter(p => {
      const isQuarter = p.quarter === sourceQuarter;
      const isClient = selectedClientId === 'all' || p.clientId === selectedClientId;
      
      if (!isQuarter || !isClient) return false;

      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const client = clients.find(cl => cl.id === p.clientId);
        const clientName = (client?.fantasyName || client?.name || '').toLowerCase();
        const nameMatch = (p.name || '').toLowerCase().includes(query);
        const catMatch = (p.category || '').toLowerCase().includes(query);
        const statusMatch = (p.status || '').toLowerCase().includes(query);
        
        return nameMatch || catMatch || statusMatch || clientName;
      }

      return true;
    });
  }, [combinedProperties, sourceQuarter, selectedClientId, searchQuery, clients]);

  // Handle toggling select state
  const handleToggleContent = (id: string) => {
    const next = new Set(selectedContentIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedContentIds(next);
  };

  const handleToggleProperty = (id: string) => {
    const next = new Set(selectedPropertyIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedPropertyIds(next);
  };

  const handleSelectAll = () => {
    if (activeTab === 'calendar') {
      if (selectedContentIds.size === eligibleContents.length) {
        setSelectedContentIds(new Set());
      } else {
        setSelectedContentIds(new Set(eligibleContents.map(c => c.id)));
      }
    } else {
      if (selectedPropertyIds.size === eligibleProperties.length) {
        setSelectedPropertyIds(new Set());
      } else {
        setSelectedPropertyIds(new Set(eligibleProperties.map(p => p.id)));
      }
    }
  };

  // Perform migration action
  const handleRequestMigration = () => {
    if (!isAdmin) {
      toast.error('Solo los administradores tienen permisos para migrar datos.');
      return;
    }

    if (activeTab === 'calendar' && selectedContentIds.size === 0) {
      toast.error('Por favor, selecciona al menos un contenido para migrar.');
      return;
    }

    if (activeTab === 'properties' && selectedPropertyIds.size === 0) {
      toast.error('Por favor, selecciona al menos una propiedad para migrar.');
      return;
    }

    const msg = activeTab === 'calendar'
      ? `¿Estás seguro de que deseas MOVER ${selectedContentIds.size} piezas de contenido de ${sourceQuarter} a ${targetQuarter}? Se eliminarán de su sprint de origen y se agregarán al sprint "Importados ${sourceQuarter}" de ${targetQuarter}.`
      : `¿Estás seguro de que deseas COPIAR ${selectedPropertyIds.size} propiedades de la cartera de ${sourceQuarter} a ${targetQuarter}? Se mantendrá el original en ${sourceQuarter} y se creará una versión actualizada en ${targetQuarter}.`;

    setConfirmMessage(msg);
  };

  const handleRunMigration = async () => {
    setConfirmMessage(null);
    setIsMigrating(true);
    setMigrationLogs(['Iniciando proceso de migración de datos...']);

    try {
      if (activeTab === 'calendar') {
        const selectedPieces = eligibleContents.filter(item => selectedContentIds.has(item.id));
        setMigrationLogs(prev => [...prev, `Agrupando ${selectedPieces.length} piezas por cliente para sincronizar campañas...`]);

        // Group by Client ID to optimize campaign updates
        const clientGroups: Record<string, typeof selectedPieces> = {};
        selectedPieces.forEach(p => {
          if (!clientGroups[p.clientId]) {
            clientGroups[p.clientId] = [];
          }
          clientGroups[p.clientId].push(p);
        });

        for (const [clientId, pieces] of Object.entries(clientGroups)) {
          const clientName = pieces[0].clientName;
          setMigrationLogs(prev => [...prev, `Procesando campaña de: ${clientName}...`]);

          // 1. Locate source campaign
          const sourceCamp = mergeDuplicateCampaigns(
            combinedCampaigns.filter(c => matchesCampaignClient(c, clientId, clients) && matchesCampaignQuarter(c, sourceQuarter)),
            clients
          )[0];
          if (!sourceCamp) {
            setMigrationLogs(prev => [...prev, `⚠️ Error: No se encontró la campaña origen de ${clientName} en ${sourceQuarter}`]);
            continue;
          }

          // 2. Load or create target campaign
          const deterministicId = `campaign_${clientId}_${targetQuarter.replace(/\s+/g, '_')}`;
          let targetCamp = mergeDuplicateCampaigns(
            combinedCampaigns.filter(c => matchesCampaignClient(c, clientId, clients) && matchesCampaignQuarter(c, targetQuarter)),
            clients
          )[0];
          
          if (!targetCamp) {
            setMigrationLogs(prev => [...prev, `✨ Creando nueva campaña para ${clientName} en ${targetQuarter}...`]);
            targetCamp = {
              id: deterministicId,
              clientId,
              name: `Campaña ${targetQuarter}`,
              quarter: targetQuarter,
              sprints: []
            };
          } else {
            // Deep clone target camp to modify safely
            targetCamp = JSON.parse(JSON.stringify(targetCamp));
          }

          // Ensure sprints array exists
          if (!targetCamp.sprints) targetCamp.sprints = [];

          // Find or create the "Importados Qx" sprint inside the target campaign
          const sprintName = `Importados ${sourceQuarter}`;
          let importedSprint = targetCamp.sprints.find(s => s.name === sprintName);

          if (!importedSprint) {
            setMigrationLogs(prev => [...prev, `📦 Creando sprint "${sprintName}" en el trimestre de destino...`]);
            const newSprint: CalendarSprint = {
              id: `sprint_imported_${sourceQuarter}_${Math.random().toString(36).substr(2, 9)}`,
              name: sprintName,
              goal: `Contenidos trasladados desde el trimestre ${sourceQuarter} para continuar producción`,
              weeks: [
                { weekNumber: 1, contents: [] },
                { weekNumber: 2, contents: [] },
                { weekNumber: 3, contents: [] },
                { weekNumber: 4, contents: [] }
              ],
              startDate: '',
              endDate: '',
              status: 'Planificación'
            };
            importedSprint = newSprint;
            targetCamp.sprints.push(newSprint);
          }

          // Deep clone source campaign to modify safely
          const updatedSourceCamp: Campaign = JSON.parse(JSON.stringify(sourceCamp));

          // Move each content piece
          pieces.forEach(piece => {
            setMigrationLogs(prev => [...prev, `➡️ Moviendo: "${piece.title}" (${piece.format})`]);

            // Remove from source campaign
            let removed = false;
            updatedSourceCamp.sprints = (updatedSourceCamp.sprints || []).map(sprint => {
              sprint.weeks = (sprint.weeks || []).map(week => {
                const initialLength = week.contents.length;
                week.contents = week.contents.filter(c => c.id !== piece.id);
                if (week.contents.length < initialLength) {
                  removed = true;
                }
                return week;
              });
              return sprint;
            });

            if (removed) {
              // Add to the first week of the target sprint
              const targetWeek = importedSprint!.weeks.find(w => w.weekNumber === 1);
              if (targetWeek) {
                // Ensure content list is initialized
                if (!targetWeek.contents) targetWeek.contents = [];
                // Push the copy of content piece
                targetWeek.contents.push(piece.originalObject);
              }
            }
          });

          // Write both campaigns back to Firestore
          setMigrationLogs(prev => [...prev, `💾 Guardando cambios de ${clientName} en Base de Datos...`]);
          
          const cleanSource = cleanObject(JSON.parse(JSON.stringify(updatedSourceCamp)));
          const cleanTarget = cleanObject(JSON.parse(JSON.stringify(targetCamp)));

          await setDoc(doc(db, 'campaigns', updatedSourceCamp.id), cleanSource);
          await setDoc(doc(db, 'campaigns', targetCamp.id), cleanTarget);

          // Log activities in Firestore
          for (const piece of pieces) {
            await logCalendarActivity(
              'STATUS_CHANGE',
              'content',
              piece.id,
              piece.title,
              {
                note: `Pieza migrada desde el trimestre ${sourceQuarter} al trimestre ${targetQuarter} (Sprint: ${sprintName})`
              },
              currentUser.id,
              currentUser.name,
              clientId
            );
          }
        }

        invalidateFsCache(['campaigns', 'activity_logs_recent']);
        onMigrationComplete?.();
        setMigrationLogs(prev => [...prev, '✅ ¡Migración de contenidos completada con éxito!']);
        toast.success(`Se movieron ${selectedContentIds.size} contenidos al trimestre ${targetQuarter} satisfactoriamente.`);
        setSelectedContentIds(new Set());
      } else {
        // Properties active migration (COPY logic)
        const selectedProps = eligibleProperties.filter(p => selectedPropertyIds.has(p.id));
        setMigrationLogs(prev => [...prev, `Iniciando duplicación de ${selectedProps.length} propiedades hacia ${targetQuarter}...`]);

        for (const property of selectedProps) {
          setMigrationLogs(prev => [...prev, `➡️ Copiando propiedad: "${property.name}"`]);
          
          // Generate a new ID for the target quarter to allow coexistence
          const newId = `${property.id}_${targetQuarter.replace(/\s+/g, '')}`;
          
          const updatedProperty: Property = {
            ...property,
            id: newId,
            quarter: targetQuarter,
            lastUpdated: new Date().toISOString()
          };

          // Save as a NEW document in Firestore
          const cleanProp = cleanObject(JSON.parse(JSON.stringify(updatedProperty)));
          await setDoc(doc(db, 'properties', newId), cleanProp);

          // Log activity for the NEW property
          await logCalendarActivity(
            'CREATE',
            'property',
            newId,
            property.name,
            {
              note: `Propiedad importada como copia desde el trimestre ${sourceQuarter}. El registro original permanece en ${sourceQuarter}.`
            },
            currentUser.id,
            currentUser.name,
            property.clientId
          );
        }

        invalidateFsCache(['properties', 'activity_logs_recent']);
        onMigrationComplete?.();
        setMigrationLogs(prev => [...prev, '✅ ¡Copia de cartera activa completada con éxito!']);
        toast.success(`Se copiaron ${selectedPropertyIds.size} propiedades al trimestre ${targetQuarter} satisfactoriamente.`);
        setSelectedPropertyIds(new Set());
      }
    } catch (error: any) {
      console.error('Error in migration execution:', error);
      setMigrationLogs(prev => [...prev, `❌ Error en el proceso: ${error.message || error}`]);
      toast.error('Ocurrió un error al migrar los datos. Revisa la consola o los logs para más detalles.');
    } finally {
      setIsMigrating(false);
    }
  };

  return (
    <div className="bg-slate-50/50 border border-slate-200/50 p-4 sm:p-6 md:p-8 rounded-3xl sm:rounded-[36px] space-y-6 sm:space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 pb-5 sm:pb-6 border-b border-slate-100">
        <div className="flex items-center gap-3.5 sm:gap-5 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-br from-[#0F172A] to-slate-800 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-slate-200 shrink-0">
            <ArrowRightLeft size={24} className="text-blue-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-black text-[#0F172A] italic uppercase tracking-tighter flex flex-wrap items-center gap-x-2">
              <span>Migración de Datos</span> <span className="text-blue-600 font-extrabold">Entre Trimestres</span>
            </h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
              Mueve contenidos de calendario y propiedades conservando todo su estado
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 p-1.5 px-3 bg-slate-100 rounded-xl border border-slate-200 text-[10px] font-black uppercase text-slate-500 self-start md:self-auto">
          <Shield size={12} className="text-slate-400 shrink-0" />
          <span>Acceso Restringido - Administradores</span>
        </div>
      </div>

      {/* Grid de Configuración de Trimestres */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Source Quarter */}
        <div className="bg-white p-6 rounded-[24px] border border-slate-200 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <span className="text-[9px] font-black text-[#64748B] uppercase tracking-[0.25em] block mb-1">Paso 1</span>
            <h4 className="font-extrabold text-[#0F172A] uppercase tracking-tight text-sm">Trimestre Origen</h4>
            <p className="text-[10px] text-slate-400 mt-1">Selecciona el trimestre de donde quieres tomar los datos pendientes.</p>
          </div>
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
            {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSourceQuarterChange(q)}
                className={`py-2 rounded-lg text-[10px] font-black transition-all ${
                  sourceQuarter === q 
                    ? 'bg-[#0F172A] text-white shadow-sm' 
                    : 'text-slate-400 hover:text-slate-800'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Target Quarter */}
        <div className="bg-white p-6 rounded-[24px] border border-slate-200 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <span className="text-[9px] font-black text-[#64748B] uppercase tracking-[0.25em] block mb-1">Paso 2</span>
            <h4 className="font-extrabold text-[#0F172A] uppercase tracking-tight text-sm">Trimestre Destino</h4>
            <p className="text-[10px] text-slate-400 mt-1">Selecciona el trimestre a donde deseas trasladar la información.</p>
          </div>
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
            {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => (
              <button
                key={q}
                type="button"
                disabled={q === sourceQuarter}
                onClick={() => handleTargetQuarterChange(q)}
                className={`py-2 rounded-lg text-[10px] font-black transition-all ${
                  targetQuarter === q 
                    ? 'bg-blue-600 text-white shadow-sm' 
                    : q === sourceQuarter
                      ? 'text-slate-200 cursor-not-allowed'
                      : 'text-slate-400 hover:text-slate-800'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Client Filter */}
        <div className="bg-white p-6 rounded-[24px] border border-slate-200 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <span className="text-[9px] font-black text-[#64748B] uppercase tracking-[0.25em] block mb-1">Paso 3</span>
            <h4 className="font-extrabold text-[#0F172A] uppercase tracking-tight text-sm">Filtro de Clientes</h4>
            <p className="text-[10px] text-slate-400 mt-1">Filtra la lista de elementos para ver solo un cliente específico.</p>
          </div>
          <select
            value={selectedClientId}
            onChange={(e) => {
              setSelectedClientId(e.target.value);
              setSelectedContentIds(new Set());
              setSelectedPropertyIds(new Set());
            }}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-black uppercase text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">TODOS LOS CLIENTES</option>
            {clients.map(c => (
              <option key={c.id} value={c.id}>{c.fantasyName || c.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white p-1.5 sm:p-2 rounded-[22px] border border-slate-200 shadow-sm flex flex-col sm:inline-flex sm:flex-row w-full md:w-auto gap-1">
        <button
          onClick={() => setActiveTab('calendar')}
          className={`flex-1 md:flex-initial px-4 sm:px-6 py-3 rounded-[16px] text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 sm:gap-3 transition-all ${
            activeTab === 'calendar'
              ? 'bg-[#0F172A] text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Calendar size={16} className="shrink-0" />
          <span className="truncate">Calendario Contenidos</span>
          <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold shrink-0 ${activeTab === 'calendar' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
            {eligibleContents.length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('properties')}
          className={`flex-1 md:flex-initial px-4 sm:px-6 py-3 rounded-[16px] text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 sm:gap-3 transition-all ${
            activeTab === 'properties'
              ? 'bg-[#0F172A] text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Home size={16} className="shrink-0" />
          <span className="truncate">Cartera Propiedades</span>
          <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold shrink-0 ${activeTab === 'properties' ? 'bg-[#0F172A] text-white' : 'bg-slate-100 text-slate-500'}`}>
            {eligibleProperties.length}
          </span>
        </button>
      </div>

      {/* Filters inside Selection Area */}
      <div className="bg-white p-4 sm:p-6 rounded-3xl sm:rounded-[28px] border border-slate-200 shadow-sm space-y-5 sm:space-y-6">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="relative w-full md:w-96">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Buscar por título, formato, cliente..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-11 pr-4 py-2.5 text-xs font-bold text-[#0F172A] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 w-full md:w-auto justify-between md:justify-end">
            {activeTab === 'calendar' && (
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={hidePublished}
                  onChange={(e) => setHidePublished(e.target.checked)}
                  className="rounded text-blue-600 border-slate-300 focus:ring-blue-500 w-4 h-4"
                />
                <span className="text-[10px] font-black uppercase text-slate-500 tracking-wide">Ocultar Publicados</span>
              </label>
            )}

            <button
              type="button"
              onClick={handleSelectAll}
              disabled={activeTab === 'calendar' ? eligibleContents.length === 0 : eligibleProperties.length === 0}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-[10px] font-black uppercase text-slate-600 tracking-wider transition-colors flex items-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              {activeTab === 'calendar' 
                ? (eligibleContents.length > 0 && selectedContentIds.size === eligibleContents.length ? 'Desmarcar Todos' : 'Seleccionar Todos')
                : (eligibleProperties.length > 0 && selectedPropertyIds.size === eligibleProperties.length ? 'Desmarcar Todos' : 'Seleccionar Todos')
              }
            </button>
          </div>
        </div>

        {/* List render */}
        <div className="overflow-x-auto border border-slate-100 rounded-2xl max-h-[350px] overflow-y-auto">
          {activeTab === 'calendar' ? (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[9px] font-black uppercase text-[#64748B] border-b border-slate-100 tracking-widest">
                  <th className="p-4 w-12 text-center">Sel</th>
                  <th className="p-4">Cliente</th>
                  <th className="p-4">Pieza de Contenido</th>
                  <th className="p-4">Formato</th>
                  <th className="p-4">Sprint Origen</th>
                  <th className="p-4 text-right">Estado</th>
                </tr>
              </thead>
              <tbody>
                {eligibleContents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 font-bold italic text-xs uppercase">
                      No se encontraron piezas de contenido elegibles en {sourceQuarter} para este filtro.
                    </td>
                  </tr>
                ) : (
                  eligibleContents.map((item) => {
                    const isSelected = selectedContentIds.has(item.id);
                    return (
                      <tr 
                        key={item.id}
                        onClick={() => handleToggleContent(item.id)}
                        className={`border-b border-slate-100 text-xs font-bold transition-all cursor-pointer hover:bg-slate-50/50 ${
                          isSelected ? 'bg-blue-50/20' : ''
                        }`}
                      >
                        <td className="p-4 text-center" onClick={(e) => e.stopPropagation()}>
                          <button 
                            onClick={() => handleToggleContent(item.id)}
                            className="text-slate-400 hover:text-blue-600 transition-colors"
                          >
                            {isSelected ? (
                              <CheckSquare size={18} className="text-blue-600" />
                            ) : (
                              <Square size={18} />
                            )}
                          </button>
                        </td>
                        <td className="p-4 text-[#0F172A] font-black uppercase tracking-tight">{item.clientName}</td>
                        <td className="p-4 text-slate-700 truncate max-w-xs font-extrabold">{item.title}</td>
                        <td className="p-4">
                          <span className="px-2 py-1 bg-slate-100 text-slate-600 text-[9px] font-black uppercase tracking-wider rounded-lg">
                            {item.format}
                          </span>
                        </td>
                        <td className="p-4 text-slate-400 text-[10px]">{item.sprintName} - W{item.weekNumber}</td>
                        <td className="p-4 text-right">
                          <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest ${
                            item.status === 'Publicado' 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : item.status === 'Aprobado'
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}>
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[9px] font-black uppercase text-[#64748B] border-b border-slate-100 tracking-widest">
                  <th className="p-4 w-12 text-center">Sel</th>
                  <th className="p-4">Cliente</th>
                  <th className="p-4">Propiedad</th>
                  <th className="p-4">Categoría</th>
                  <th className="p-4">Carga</th>
                  <th className="p-4 text-right">Estado</th>
                </tr>
              </thead>
              <tbody>
                {eligibleProperties.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 font-bold italic text-xs uppercase">
                      No se encontraron propiedades elegibles en {sourceQuarter} para este filtro.
                    </td>
                  </tr>
                ) : (
                  eligibleProperties.map((prop) => {
                    const isSelected = selectedPropertyIds.has(prop.id);
                    const client = clients.find(c => c.id === prop.clientId);
                    return (
                      <tr 
                        key={prop.id}
                        onClick={() => handleToggleProperty(prop.id)}
                        className={`border-b border-slate-100 text-xs font-bold transition-all cursor-pointer hover:bg-slate-50/50 ${
                          isSelected ? 'bg-blue-50/20' : ''
                        }`}
                      >
                        <td className="p-4 text-center" onClick={(e) => e.stopPropagation()}>
                          <button 
                            onClick={() => handleToggleProperty(prop.id)}
                            className="text-slate-400 hover:text-blue-600 transition-colors"
                          >
                            {isSelected ? (
                              <CheckSquare size={18} className="text-blue-600" />
                            ) : (
                              <Square size={18} />
                            )}
                          </button>
                        </td>
                        <td className="p-4 text-[#0F172A] font-black uppercase tracking-tight">
                          {client?.fantasyName || client?.name || 'Sin Cliente'}
                        </td>
                        <td className="p-4 text-slate-700 font-extrabold">{prop.name}</td>
                        <td className="p-4 text-slate-500 font-extrabold uppercase text-[10px]">{prop.category}</td>
                        <td className="p-4 text-slate-400 text-[10px]">{prop.loadingDate}</td>
                        <td className="p-4 text-right">
                          <span className="px-2 py-0.5 rounded text-[8px] font-black bg-blue-50 text-blue-700 uppercase tracking-widest">
                            {prop.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Summary Box & Run Button */}
      <div className="bg-[#0F172A] p-8 rounded-[32px] text-white flex flex-col md:flex-row md:items-center justify-between gap-8 shadow-xl shadow-slate-900/10">
        <div className="space-y-3">
          <div className="flex items-center gap-3 text-blue-400 text-xs font-black uppercase tracking-widest">
            <Sparkles size={16} />
            <span>Resumen del Proceso de Migración</span>
          </div>
          <h4 className="text-lg font-black italic tracking-tight uppercase">
            Mover de <span className="text-blue-400">{sourceQuarter}</span> a <span className="text-emerald-400">{targetQuarter}</span>
          </h4>
          <p className="text-[11px] text-slate-400 leading-relaxed max-w-2xl font-medium">
            {activeTab === 'calendar' ? (
              <>
                Se transferirán <span className="text-white font-black">{selectedContentIds.size} piezas de contenido</span>. 
                Se eliminarán de las campañas del trimestre origen y se guardarán en un nuevo sprint llamado 
                <span className="text-blue-400 font-extrabold"> &quot;Importados {sourceQuarter}&quot;</span> dentro del trimestre destino, 
                manteniendo todos sus guiones, piezas, checklists y descripciones.
              </>
            ) : (
              <>
                Se creará una copia íntegra de <span className="text-white font-black">{selectedPropertyIds.size} propiedades</span> en el trimestre <span className="text-emerald-400 font-extrabold">{targetQuarter}</span>. 
                Se mantendrá el registro original en <span className="text-blue-400 font-extrabold">{sourceQuarter}</span> conservando todo su avance de Receta de Contenido y estado actual para continuar su comercialización.
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={isMigrating || (activeTab === 'calendar' ? selectedContentIds.size === 0 : selectedPropertyIds.size === 0)}
          onClick={handleRequestMigration}
          className={`px-8 py-4 rounded-[20px] font-black text-xs uppercase tracking-widest transition-all duration-300 flex items-center justify-center gap-3 w-full md:w-auto shadow-lg ${
            isMigrating || (activeTab === 'calendar' ? selectedContentIds.size === 0 : selectedPropertyIds.size === 0)
              ? 'bg-slate-800 text-slate-600 cursor-not-allowed shadow-none'
              : 'bg-blue-600 hover:bg-blue-500 text-white hover:scale-105 active:scale-95 shadow-blue-500/20 cursor-pointer'
          }`}
        >
          {isMigrating ? (
            <>
              <Loader2 className="animate-spin" size={16} />
              Migrando...
            </>
          ) : (
            <>
              Ejecutar Migración ({activeTab === 'calendar' ? selectedContentIds.size : selectedPropertyIds.size})
              <ArrowRight size={16} />
            </>
          )}
        </button>
      </div>

      {confirmMessage && (
        <div className="bg-amber-50 border-2 border-amber-200 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs font-bold text-amber-950 leading-relaxed">{confirmMessage}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0 justify-end">
            <button
              type="button"
              onClick={() => setConfirmMessage(null)}
              className="px-4 py-2 rounded-xl bg-white border border-amber-200 text-amber-900 text-[10px] font-black uppercase tracking-wider cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleRunMigration}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer shadow-sm"
            >
              Confirmar Migración
            </button>
          </div>
        </div>
      )}

      {/* Migration logs console output */}
      <AnimatePresence>
        {migrationLogs.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="bg-slate-900 border border-slate-800 p-6 rounded-[24px] space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Consola de Estado Operativo</span>
              <button 
                onClick={() => setMigrationLogs([])} 
                className="text-[9px] font-black text-slate-400 hover:text-white uppercase transition-colors"
              >
                Limpiar Consola
              </button>
            </div>
            <div className="font-mono text-[10px] text-slate-300 space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
              {migrationLogs.map((log, index) => (
                <div key={index} className="flex items-start gap-2">
                  <span className="text-slate-600 select-none">&gt;</span>
                  <span className={log.startsWith('✅') ? 'text-emerald-400' : log.startsWith('⚠️') ? 'text-amber-400' : log.startsWith('❌') ? 'text-red-400' : 'text-slate-300'}>
                    {log}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
