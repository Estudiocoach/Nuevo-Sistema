import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Database,
  FolderArchive,
  Home,
  Layers,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AnnualArchiveLoadedData,
  AnnualArchiveManifest,
  Campaign,
  Client,
  Quarter,
} from '../types';
import {
  ArchivedQ4PieceRef,
  listArchivedManifests,
  loadArchivedYearFull,
  migrateArchivedQ4PiecesToActiveYear,
} from '../lib/annualArchiveService';

interface AnnualArchiveModuleProps {
  activeYear: number;
  clients: Client[];
  currentUser: { id: string; name: string };
  onMigrationComplete?: () => Promise<void> | void;
}

type ArchiveTab = 'resumen' | 'campanas' | 'finanzas' | 'propiedades' | 'crm' | 'audiencia' | 'migrar_q4';

const ARCHIVE_PASSCODE = '25112605';
const SESSION_KEY = 'annual_archive_unlocked';

export const AnnualArchiveModule: React.FC<AnnualArchiveModuleProps> = ({
  activeYear,
  clients,
  currentUser,
  onMigrationComplete,
}) => {
  // Passcode Gate State
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeError, setPasscodeError] = useState(false);

  // Manifests & On-Demand Loaded Year
  const [manifests, setManifests] = useState<AnnualArchiveManifest[]>([]);
  const [loadingManifests, setLoadingManifests] = useState(false);
  const [selectedYearToLoad, setSelectedYearToLoad] = useState<number | null>(null);

  const [loadingYearData, setLoadingYearData] = useState(false);
  const [loadedData, setLoadedData] = useState<AnnualArchiveLoadedData | null>(null);

  // Read-only filters & tab
  const [activeTab, setActiveTab] = useState<ArchiveTab>('resumen');
  const [clientFilterId, setClientFilterId] = useState<string>('all');
  const [campaignQuarterFilter, setCampaignQuarterFilter] = useState<Quarter>('Q4');
  const [searchTerm, setSearchTerm] = useState('');

  // Q4 Transfer Studio state (distinct Split-Pane UX)
  const [q4BrandFilter, setQ4BrandFilter] = useState<string>('all');
  const [q4StatusMode, setQ4StatusMode] = useState<'incomplete' | 'all'>('incomplete');
  const [q4Search, setQ4Search] = useState('');
  const [queuedMap, setQueuedMap] = useState<Record<string, ArchivedQ4PieceRef>>({});
  const [targetQuarter, setTargetQuarter] = useState<Quarter>('Q1');
  const [targetWeekNumber, setTargetWeekNumber] = useState<number>(1);
  const [targetSprintName, setTargetSprintName] = useState<string>('');
  const [resetStatusToPending, setResetStatusToPending] = useState<boolean>(true);
  const [isMigratingQ4, setIsMigratingQ4] = useState(false);
  const [migrationSuccessSummary, setMigrationSuccessSummary] = useState<{
    migratedCount: number;
    touchedCampaigns: number;
    quarter: Quarter;
  } | null>(null);

  // Fetch lightweight manifest list only after passcode unlock (0 heavy reads!)
  const fetchManifestsList = async () => {
    setLoadingManifests(true);
    try {
      const list = await listArchivedManifests();
      setManifests(list);
      if (list.length > 0 && selectedYearToLoad === null) {
        setSelectedYearToLoad(list[0].year);
      }
    } catch (err) {
      console.error('Error listing archived years:', err);
      toast.error('No se pudieron consultar los años archivados.');
    } finally {
      setLoadingManifests(false);
    }
  };

  useEffect(() => {
    if (unlocked) {
      void fetchManifestsList();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked]);

  const handleLoadSelectedYear = async () => {
    if (!selectedYearToLoad) return;
    setLoadingYearData(true);
    try {
      const data = await loadArchivedYearFull(selectedYearToLoad);
      setLoadedData(data);
      setClientFilterId('all');
      setQueuedMap({});
      setMigrationSuccessSummary(null);
      setTargetSprintName(`Continuación Q4 ${selectedYearToLoad}`);
      toast.success(`Archivo ${selectedYearToLoad} cargado en modo solo lectura.`);
    } catch (err) {
      console.error('Error loading archived year:', err);
      toast.error('No se pudo cargar el archivo histórico seleccionado.');
    } finally {
      setLoadingYearData(false);
    }
  };

  // Client dictionary merging archive snapshot + current active clients
  const clientNameMap = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach((c) => map.set(c.id, c.fantasyName || c.name));
    loadedData?.referenceContext?.clients?.forEach((c) => {
      if (!map.has(c.id)) map.set(c.id, c.fantasyName || c.name);
    });
    return map;
  }, [clients, loadedData]);

  const availableClientsInArchive = useMemo(() => {
    if (!loadedData) return [];
    const ids = new Set<string>();
    loadedData.campaigns.forEach((c) => c.clientId && ids.add(c.clientId));
    loadedData.properties.forEach((p) => p.clientId && ids.add(p.clientId));
    loadedData.single_client_orders.forEach((o) => o.clientId && o.clientId !== 'external' && ids.add(o.clientId));
    return Array.from(ids)
      .map((id) => ({ id, name: clientNameMap.get(id) || id }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [loadedData, clientNameMap]);

  const filterByClient = <T extends { clientId?: string }>(items: T[]): T[] => {
    if (clientFilterId === 'all') return items;
    return items.filter((i) => i.clientId === clientFilterId);
  };

  // Scoped datasets for Read-Only tabs
  const scopedCampaigns = useMemo(
    () => (loadedData ? filterByClient(loadedData.campaigns) : []),
    [loadedData, clientFilterId]
  );

  const scopedProperties = useMemo(
    () => (loadedData ? filterByClient(loadedData.properties) : []),
    [loadedData, clientFilterId]
  );

  const scopedContacts = useMemo(
    () => (loadedData ? filterByClient(loadedData.contacts) : []),
    [loadedData, clientFilterId]
  );

  const scopedPayouts = useMemo(() => {
    if (!loadedData) return [];
    return loadedData.payouts;
  }, [loadedData]);

  const scopedOrders = useMemo(
    () => (loadedData ? filterByClient(loadedData.single_client_orders) : []),
    [loadedData, clientFilterId]
  );

  const scopedOutputs = useMemo(
    () => (loadedData ? filterByClient(loadedData.team_output) : []),
    [loadedData, clientFilterId]
  );

  const summaryStats = useMemo(() => {
    if (!loadedData) return null;
    const allPieces = scopedCampaigns.flatMap((c) =>
      (c.sprints || []).flatMap((s) => (s.weeks || []).flatMap((w) => w.contents || []))
    );
    const publishedPieces = allPieces.filter((p) => p.status === 'Publicado' || p.publishCompleted).length;
    const totalOrdersAmount = scopedOrders.reduce((acc, o) => acc + Number(o.totalAmount || 0), 0);
    const totalPayoutsAmount = scopedPayouts.reduce((acc, p) => acc + Number(p.finalAmount || 0), 0);

    return {
      campaignsCount: scopedCampaigns.length,
      totalPieces: allPieces.length,
      publishedPieces,
      propertiesCount: scopedProperties.length,
      soldPropertiesCount: scopedProperties.filter((p) => p.status === 'Vendido').length,
      contactsCount: scopedContacts.length,
      ordersCount: scopedOrders.length,
      totalOrdersAmount,
      totalPayoutsAmount,
      outputsCount: scopedOutputs.length,
    };
  }, [loadedData, scopedCampaigns, scopedProperties, scopedContacts, scopedOrders, scopedPayouts, scopedOutputs]);

  // Q4 Pieces extraction for Transfer Studio
  const q4SourceGroups = useMemo(() => {
    if (!loadedData) return { byBrand: [] as Array<{ clientId: string; clientName: string; count: number }>, sprints: [] as Array<{ key: string; clientId: string; clientName: string; sprintId: string; sprintName: string; items: ArchivedQ4PieceRef[] }> };

    const q4Campaigns = loadedData.campaigns.filter((c) => c.quarter === 'Q4');
    const brandCounts = new Map<string, { clientId: string; clientName: string; count: number }>();
    const sprintGroups: Array<{
      key: string;
      clientId: string;
      clientName: string;
      sprintId: string;
      sprintName: string;
      items: ArchivedQ4PieceRef[];
    }> = [];

    q4Campaigns.forEach((camp: Campaign) => {
      const cName = clientNameMap.get(camp.clientId) || camp.clientId;
      (camp.sprints || []).forEach((sprint) => {
        const items: ArchivedQ4PieceRef[] = [];
        (sprint.weeks || []).forEach((week) => {
          (week.contents || []).forEach((piece) => {
            const isIncomplete = piece.status !== 'Publicado' && !piece.publishCompleted;
            if (q4StatusMode === 'incomplete' && !isIncomplete) return;

            const existingBrand = brandCounts.get(camp.clientId) || {
              clientId: camp.clientId,
              clientName: cName,
              count: 0,
            };
            existingBrand.count += 1;
            brandCounts.set(camp.clientId, existingBrand);

            if (q4BrandFilter !== 'all' && camp.clientId !== q4BrandFilter) return;

            if (q4Search.trim()) {
              const q = q4Search.trim().toLowerCase();
              const match =
                (piece.title || '').toLowerCase().includes(q) ||
                (piece.format || '').toLowerCase().includes(q) ||
                cName.toLowerCase().includes(q);
              if (!match) return;
            }

            items.push({
              uid: `${camp.id}__${sprint.id}__w${week.weekNumber}__${piece.id}`,
              piece,
              clientId: camp.clientId,
              clientName: cName,
              sprintId: sprint.id,
              sprintName: sprint.name || 'Sprint Q4',
              weekNumber: week.weekNumber || 1,
            });
          });
        });

        if (items.length > 0) {
          sprintGroups.push({
            key: `${camp.id}__${sprint.id}`,
            clientId: camp.clientId,
            clientName: cName,
            sprintId: sprint.id,
            sprintName: sprint.name || 'Sprint Q4',
            items,
          });
        }
      });
    });

    return {
      byBrand: Array.from(brandCounts.values()).sort((a, b) => b.count - a.count),
      sprints: sprintGroups,
    };
  }, [loadedData, clientNameMap, q4BrandFilter, q4StatusMode, q4Search]);

  const queuedList = useMemo(() => Object.values(queuedMap), [queuedMap]);

  const toggleQueueItem = (ref: ArchivedQ4PieceRef) => {
    setQueuedMap((prev) => {
      if (prev[ref.uid]) {
        const copy = { ...prev };
        delete copy[ref.uid];
        return copy;
      }
      return { ...prev, [ref.uid]: ref };
    });
  };

  const queueEntireSprint = (items: ArchivedQ4PieceRef[]) => {
    setQueuedMap((prev) => {
      const next = { ...prev };
      items.forEach((ref) => {
        next[ref.uid] = ref;
      });
      return next;
    });
    toast.success(`${items.length} piezas agregadas a la cola de transferencia.`);
  };

  const handleConfirmQ4Migration = async () => {
    if (!loadedData || queuedList.length === 0) return;
    setIsMigratingQ4(true);
    try {
      const result = await migrateArchivedQ4PiecesToActiveYear({
        archivedYear: loadedData.manifest.year,
        activeYear,
        selectedPieces: queuedList,
        targetQuarter,
        targetSprintName: targetSprintName || `Continuación Q4 ${loadedData.manifest.year}`,
        targetWeekNumber,
        resetStatusToPending,
        clients,
        actor: currentUser,
      });
      setMigrationSuccessSummary({
        migratedCount: result.migratedCount,
        touchedCampaigns: result.touchedCampaigns,
        quarter: targetQuarter,
      });
      setQueuedMap({});
      await onMigrationComplete?.();
      toast.success(`${result.migratedCount} piezas transferidas a ${targetQuarter} ${activeYear}.`);
    } catch (err) {
      console.error('Error migrating Q4 archived pieces:', err);
      toast.error('Error al transferir las piezas al año activo.');
    } finally {
      setIsMigratingQ4(false);
    }
  };

  // --- PASSCODE GATE ---
  if (!unlocked) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4">
        <div className="bg-[#0F172A] text-white p-7 sm:p-10 rounded-3xl shadow-2xl max-w-md w-full text-center border border-slate-800 space-y-6">
          <div className="w-16 h-16 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-2xl mx-auto flex items-center justify-center">
            <Lock size={30} />
          </div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-blue-400">
              Acceso Protegido · Dirección
            </span>
            <h2 className="text-2xl font-black tracking-tight mt-2">Archivo Histórico Anual</h2>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              Ingresa la clave de seguridad para consultar años cerrados en modo solo lectura o transferir contenidos de Q4 al año activo.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (passcodeInput.trim() === ARCHIVE_PASSCODE) {
                try {
                  sessionStorage.setItem(SESSION_KEY, 'true');
                } catch {
                  // Ignore storage restrictions
                }
                setPasscodeError(false);
                setPasscodeInput('');
                setUnlocked(true);
                toast.success('Archivo Histórico desbloqueado');
              } else {
                setPasscodeError(true);
                toast.error('Código incorrecto');
              }
            }}
            className="space-y-4"
          >
            <input
              type="password"
              maxLength={8}
              value={passcodeInput}
              onChange={(e) => {
                setPasscodeInput(e.target.value);
                if (passcodeError) setPasscodeError(false);
              }}
              placeholder="••••••••"
              className={`w-full bg-slate-900 border-2 rounded-2xl px-5 py-3.5 text-center font-mono font-bold text-2xl tracking-[0.4em] text-white outline-none transition-all ${
                passcodeError ? 'border-rose-500' : 'border-slate-800 focus:border-blue-500'
              }`}
              autoFocus
            />
            {passcodeError && (
              <p className="text-xs text-rose-400 font-bold">Código de seguridad incorrecto</p>
            )}
            <button
              type="submit"
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs uppercase tracking-widest rounded-xl transition-colors cursor-pointer"
            >
              Desbloquear Archivo
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-24">
      {/* Top Bar: Year Picker & On-Demand Load Trigger */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
            <FolderArchive size={20} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-black text-[#0F172A] tracking-tight">
                Archivo Histórico Anual
              </h1>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
                Modo Solo Lectura · 0 Lecturas Diarias
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Los años cerrados no se cargan en memoria hasta que elijas un año y presiones <strong>Cargar año archivado</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {loadingManifests ? (
            <div className="inline-flex items-center gap-2 text-xs text-slate-500 px-3 py-2">
              <Loader2 size={14} className="animate-spin" />
              <span>Buscando años...</span>
            </div>
          ) : manifests.length > 0 ? (
            <>
              <select
                value={selectedYearToLoad ?? ''}
                onChange={(e) => setSelectedYearToLoad(Number(e.target.value))}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#0F172A] outline-none focus:border-blue-500 cursor-pointer"
              >
                {manifests.map((m) => (
                  <option key={m.id} value={m.year}>
                    Año {m.year} ({m.status === 'closed' ? 'Cerrado' : 'Verificado'})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleLoadSelectedYear}
                disabled={loadingYearData || !selectedYearToLoad}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {loadingYearData ? <Loader2 size={14} className="animate-spin" /> : <Database size={14} />}
                <span>Cargar año archivado</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={fetchManifestsList}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <RefreshCw size={14} />
              <span>Actualizar lista</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty State when no year loaded yet */}
      {!loadedData && (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-600 mx-auto flex items-center justify-center">
            <Archive size={26} />
          </div>
          {manifests.length === 0 && !loadingManifests ? (
            <>
              <h2 className="text-base font-black text-[#0F172A]">Aún no hay años archivados</h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                Cuando ejecutes el asistente de <strong>Cierre de Año</strong> al finalizar {activeYear}, el historial completo aparecerá aquí disponible para consulta o transferencia de piezas Q4.
              </p>
            </>
          ) : (
            <>
              <h2 className="text-base font-black text-[#0F172A]">
                Selecciona un año y presiona "Cargar año archivado"
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto">
                Por eficiencia, ningún registro histórico se descarga hasta que solicites abrirlo explícitamente.
              </p>
            </>
          )}
        </div>
      )}

      {/* Loaded Archive View */}
      {loadedData && summaryStats && (
        <>
          {/* Secondary Control Strip: Client Filter + Section Tabs */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 xl:pb-0">
              {(
                [
                  { id: 'resumen', label: 'Resumen', icon: <TrendingUp size={14} /> },
                  { id: 'campanas', label: 'Campañas Q1–Q4', icon: <Calendar size={14} /> },
                  { id: 'finanzas', label: 'Finanzas', icon: <CreditCard size={14} /> },
                  { id: 'propiedades', label: 'Propiedades', icon: <Home size={14} /> },
                  { id: 'crm', label: 'CRM & Leads', icon: <Users size={14} /> },
                  { id: 'audiencia', label: 'Audiencia & Org.', icon: <Sparkles size={14} /> },
                  { id: 'migrar_q4', label: `Migrar Q4 → ${activeYear}`, icon: <Layers size={14} /> },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                const isMigrationTab = tab.id === 'migrar_q4';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? isMigrationTab
                          ? 'bg-blue-600 text-white'
                          : 'bg-[#0F172A] text-white'
                        : isMigrationTab
                        ? 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {activeTab !== 'migrar_q4' && (
              <div className="flex items-center gap-2 shrink-0">
                <Building2 size={15} className="text-slate-400 shrink-0" />
                <select
                  value={clientFilterId}
                  onChange={(e) => setClientFilterId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#0F172A] outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="all">Todas las cuentas ({availableClientsInArchive.length})</option>
                  {availableClientsInArchive.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* TAB: RESUMEN */}
          {activeTab === 'resumen' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: `Piezas de Contenido ${loadedData.manifest.year}`,
                    value: summaryStats.totalPieces,
                    sub: `${summaryStats.publishedPieces} publicadas`,
                  },
                  {
                    label: 'Pedidos Clientes Únicos',
                    value: `$${summaryStats.totalOrdersAmount.toLocaleString()}`,
                    sub: `${summaryStats.ordersCount} órdenes`,
                  },
                  {
                    label: 'Liquidaciones Pagadas Equipo',
                    value: `$${summaryStats.totalPayoutsAmount.toLocaleString()}`,
                    sub: `${summaryStats.outputsCount} entregas registradas`,
                  },
                  {
                    label: 'Propiedades en Archivo',
                    value: summaryStats.propertiesCount,
                    sub: `${summaryStats.soldPropertiesCount} vendidas`,
                  },
                ].map((card) => (
                  <div key={card.label} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
                    <div className="text-xs font-semibold text-slate-500">{card.label}</div>
                    <div className="text-2xl font-black text-[#0F172A] tabular-nums">{card.value}</div>
                    <div className="text-[11px] text-slate-400 tabular-nums">{card.sub}</div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700">
                    <ShieldCheck size={15} />
                    <span>Continuidad Operativa Q4 {loadedData.manifest.year} → {activeYear}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    ¿Quedaron piezas planificadas o en edición en Q4 {loadedData.manifest.year} que quieras continuar en {activeYear}?
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('migrar_q4')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Abrir Estudio de Transferencia Q4</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}

          {/* TAB: CAMPAÑAS */}
          {activeTab === 'campanas' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 bg-white border border-slate-200 rounded-xl">
                  {(['Q1', 'Q2', 'Q3', 'Q4'] as Quarter[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setCampaignQuarterFilter(q)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        campaignQuarterFilter === q
                          ? 'bg-[#0F172A] text-white'
                          : 'text-slate-600 hover:text-[#0F172A]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-72">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar pieza por título o formato..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-4">
                {scopedCampaigns
                  .filter((c) => c.quarter === campaignQuarterFilter)
                  .map((camp) => (
                    <div key={camp.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div>
                          <span className="text-[11px] font-bold text-blue-700 uppercase">
                            {clientNameMap.get(camp.clientId) || camp.clientId}
                          </span>
                          <h3 className="text-sm font-black text-[#0F172A]">{camp.name}</h3>
                        </div>
                        <span className="text-xs font-bold text-slate-500 tabular-nums">
                          {(camp.sprints || []).length} sprints
                        </span>
                      </div>
                      <div className="space-y-3">
                        {(camp.sprints || []).map((sprint) => {
                          const contents = (sprint.weeks || [])
                            .flatMap((w) => (w.contents || []).map((item) => ({ ...item, weekNum: w.weekNumber })))
                            .filter((item) => {
                              if (!searchTerm.trim()) return true;
                              const q = searchTerm.toLowerCase();
                              return (
                                (item.title || '').toLowerCase().includes(q) ||
                                (item.format || '').toLowerCase().includes(q)
                              );
                            });
                          if (contents.length === 0) return null;
                          return (
                            <div key={sprint.id} className="space-y-2">
                              <div className="text-xs font-bold text-slate-700">{sprint.name}</div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {contents.map((item) => (
                                  <div
                                    key={item.id}
                                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1 text-xs"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-[#0F172A] truncate">{item.title}</span>
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 shrink-0">
                                        {item.status}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 flex items-center justify-between">
                                      <span>{item.format} · S{item.weekNum}</span>
                                      {item.publishDate && <span className="tabular-nums">{item.publishDate}</span>}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* TAB: FINANZAS */}
          {activeTab === 'finanzas' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#0F172A]">
                    Liquidaciones de Equipo ({scopedPayouts.length})
                  </h3>
                  <span className="text-xs font-black text-[#0F172A] tabular-nums">
                    ${summaryStats.totalPayoutsAmount.toLocaleString()}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                  {scopedPayouts.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">Sin liquidaciones archivadas.</div>
                  ) : (
                    scopedPayouts.map((p) => {
                      const member = loadedData.referenceContext?.users.find((u) => u.id === p.memberId);
                      return (
                        <div key={p.id} className="px-5 py-3 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold text-[#0F172A]">{member?.name || p.memberId}</div>
                            <div className="text-[11px] text-slate-500">
                              {p.month} · {p.totalDeliverables} entregables
                            </div>
                          </div>
                          <span className="font-black text-[#0F172A] tabular-nums">
                            ${Number(p.finalAmount || 0).toLocaleString()}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-[#0F172A]">
                    Pedidos Clientes Únicos ({scopedOrders.length})
                  </h3>
                  <span className="text-xs font-black text-[#0F172A] tabular-nums">
                    ${summaryStats.totalOrdersAmount.toLocaleString()}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                  {scopedOrders.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">Sin órdenes archivadas.</div>
                  ) : (
                    scopedOrders.map((o) => (
                      <div key={o.id} className="px-5 py-3 flex items-center justify-between text-xs gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F172A] truncate">{o.clientName}</div>
                          <div className="text-[11px] text-slate-500">
                            {o.month} ({o.quarter}) · {o.status}
                          </div>
                        </div>
                        <span className="font-black text-[#0F172A] tabular-nums shrink-0">
                          ${Number(o.totalAmount || 0).toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: PROPIEDADES */}
          {activeTab === 'propiedades' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="py-3 px-4 font-bold">Propiedad</th>
                    <th className="py-3 px-3 font-bold">Cuenta</th>
                    <th className="py-3 px-3 font-bold">Categoría</th>
                    <th className="py-3 px-3 font-bold">Estado</th>
                    <th className="py-3 px-4 font-bold">Q</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedProperties.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-bold text-[#0F172A]">{p.name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{clientNameMap.get(p.clientId) || p.clientId}</td>
                      <td className="py-2.5 px-3 text-slate-600">{p.category}</td>
                      <td className="py-2.5 px-3">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {p.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 tabular-nums font-bold text-slate-700">{p.quarter}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB: CRM & LEADS */}
          {activeTab === 'crm' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                <span className="font-black uppercase tracking-wider text-[#0F172A]">
                  Snapshot CRM del {loadedData.manifest.year} ({scopedContacts.length} contactos)
                </span>
                <span className="text-slate-500">Todos los contactos del CRM permanecen vivos en {activeYear}</span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="py-3 px-4 font-bold">Nombre</th>
                    <th className="py-3 px-3 font-bold">Cuenta</th>
                    <th className="py-3 px-3 font-bold">Etapa / Tipo</th>
                    <th className="py-3 px-4 font-bold">Origen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedContacts.slice(0, 150).map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-bold text-[#0F172A]">{c.name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{(c.clientId && clientNameMap.get(c.clientId)) || '-'}</td>
                      <td className="py-2.5 px-3 text-slate-600">{c.stage || c.clientType || '-'}</td>
                      <td className="py-2.5 px-4 text-slate-500">{c.origin || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB: AUDIENCIA & ORGÁNICO */}
          {activeTab === 'audiencia' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                <span className="font-black uppercase tracking-wider text-[#0F172A]">
                  Resumen Mensual de Audiencia & Orgánico {loadedData.manifest.year}
                </span>
                <span className="text-slate-600 font-bold tabular-nums">
                  {(clientFilterId !== 'all' &&
                  loadedData.manifest.audienceMonthlySummary.byClient[clientFilterId]
                    ? loadedData.manifest.audienceMonthlySummary.byClient[clientFilterId].totalPoints
                    : loadedData.manifest.audienceMonthlySummary.totalPoints
                  ).toLocaleString()}{' '}
                  pts acumulados
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="py-3 px-4 font-bold">Mes</th>
                    <th className="py-3 px-3 font-bold text-right">Cuentas Activas</th>
                    <th className="py-3 px-3 font-bold text-right">Interacciones</th>
                    <th className="py-3 px-3 font-bold text-right">Puntos</th>
                    <th className="py-3 px-3 font-bold text-right">Seg. Orgánico</th>
                    <th className="py-3 px-4 font-bold text-right">Convertidos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(clientFilterId !== 'all' &&
                  loadedData.manifest.audienceMonthlySummary.byClient[clientFilterId]
                    ? loadedData.manifest.audienceMonthlySummary.byClient[clientFilterId].byMonth
                    : loadedData.manifest.audienceMonthlySummary.byMonth
                  ).map((m) => (
                    <tr key={m.monthKey} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-bold text-[#0F172A]">
                        {m.monthLabel} {loadedData.manifest.year}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{m.uniqueFollowersCount}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{m.interactionsCount}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold text-blue-700">{m.totalPoints}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{m.organicFollowsCount}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-emerald-700">
                        {m.organicConvertedCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB: ESTUDIO DE TRANSFERENCIA Q4 -> AÑO ACTIVO (DISTINCT SPLIT WORKBENCH UX) */}
          {activeTab === 'migrar_q4' && (
            <div className="space-y-4">
              {migrationSuccessSummary && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-900">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                    <span>
                      <strong>{migrationSuccessSummary.migratedCount} piezas</strong> transferidas a{' '}
                      <strong>
                        {migrationSuccessSummary.quarter} {activeYear}
                      </strong>{' '}
                      en {migrationSuccessSummary.touchedCampaigns} campaña(s) activas.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMigrationSuccessSummary(null)}
                    className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    Ocultar
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT PANE: Source Q4 Explorer */}
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                        Origen · Q4 {loadedData.manifest.year}
                      </span>
                      <h3 className="text-base font-black text-[#0F172A]">
                        Explorador de Piezas Q4 para Continuar
                      </h3>
                    </div>

                    <div className="inline-flex p-1 bg-slate-100 rounded-xl shrink-0">
                      <button
                        type="button"
                        onClick={() => setQ4StatusMode('incomplete')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                          q4StatusMode === 'incomplete'
                            ? 'bg-white text-[#0F172A] shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Solo incompletas
                      </button>
                      <button
                        type="button"
                        onClick={() => setQ4StatusMode('all')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                          q4StatusMode === 'all' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        Todas Q4
                      </button>
                    </div>
                  </div>

                  {/* Brand Quick Chips */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setQ4BrandFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border ${
                        q4BrandFilter === 'all'
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Todas las marcas
                    </button>
                    {q4SourceGroups.byBrand.map((b) => (
                      <button
                        key={b.clientId}
                        type="button"
                        onClick={() => setQ4BrandFilter(b.clientId)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border ${
                          q4BrandFilter === b.clientId
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {b.clientName} ({b.count})
                      </button>
                    ))}
                  </div>

                  {/* Search */}
                  <div className="relative">
                    <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={q4Search}
                      onChange={(e) => setQ4Search(e.target.value)}
                      placeholder="Filtrar piezas Q4 por título, formato o cuenta..."
                      className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* Grouped Q4 Sprint Cards */}
                  <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
                    {q4SourceGroups.sprints.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        No hay piezas de Q4 {loadedData.manifest.year} que coincidan con los filtros actuales.
                      </div>
                    ) : (
                      q4SourceGroups.sprints.map((sg) => (
                        <div key={sg.key} className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-slate-50/40">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                                {sg.clientName}
                              </span>
                              <div className="text-xs font-black text-[#0F172A] truncate">{sg.sprintName}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => queueEntireSprint(sg.items)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-400 text-[11px] font-bold text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Plus size={12} /> Encolar sprint ({sg.items.length})
                            </button>
                          </div>

                          <div className="space-y-1.5">
                            {sg.items.map((ref) => {
                              const isQueued = Boolean(queuedMap[ref.uid]);
                              return (
                                <div
                                  key={ref.uid}
                                  className={`p-2.5 rounded-lg border flex items-center justify-between gap-3 text-xs transition-colors ${
                                    isQueued
                                      ? 'bg-blue-50 border-blue-300'
                                      : 'bg-white border-slate-200 hover:border-slate-300'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-[#0F172A] truncate">{ref.piece.title}</div>
                                    <div className="text-[11px] text-slate-500">
                                      {ref.piece.format} · {ref.piece.status} · S{ref.weekNumber}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => toggleQueueItem(ref)}
                                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                                      isQueued
                                        ? 'bg-blue-600 text-white hover:bg-blue-700'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                    }`}
                                  >
                                    {isQueued ? 'En cola ✓' : '+ Encolar'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* RIGHT PANE: Target Active Year Staging Workbench */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-5 lg:sticky lg:top-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        Destino · Año Activo {activeYear}
                      </span>
                      <h3 className="text-base font-black text-[#0F172A]">
                        Cola de Transferencia ({queuedList.length})
                      </h3>
                    </div>
                    {queuedList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setQueuedMap({})}
                        className="text-xs font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        Vaciar cola
                      </button>
                    )}
                  </div>

                  {/* Destination Config */}
                  <div className="space-y-3.5 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">
                        Trimestre Destino en {activeYear}
                      </label>
                      <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl">
                        {(['Q1', 'Q2', 'Q3', 'Q4'] as Quarter[]).map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => setTargetQuarter(q)}
                            className={`py-2 rounded-lg font-black cursor-pointer ${
                              targetQuarter === q ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
                            }`}
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1">Nombre del Sprint destino</label>
                        <input
                          type="text"
                          value={targetSprintName}
                          onChange={(e) => setTargetSprintName(e.target.value)}
                          placeholder={`Continuación Q4 ${loadedData.manifest.year}`}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-[#0F172A] outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Semana</label>
                        <select
                          value={targetWeekNumber}
                          onChange={(e) => setTargetWeekNumber(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-[#0F172A] outline-none focus:border-blue-500 cursor-pointer"
                        >
                          {[1, 2, 3, 4].map((w) => (
                            <option key={w} value={w}>
                              Semana {w}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resetStatusToPending}
                        onChange={(e) => setResetStatusToPending(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span className="text-xs font-semibold text-slate-700">
                        Reiniciar estado a <strong>Pendiente</strong> al ingresar al año {activeYear}
                      </span>
                    </label>
                  </div>

                  {/* Queued Items Preview */}
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {queuedList.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                        Encola piezas desde la izquierda para preparar la transferencia.
                      </div>
                    ) : (
                      queuedList.map((ref) => (
                        <div
                          key={ref.uid}
                          className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#0F172A] truncate">{ref.piece.title}</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {ref.clientName} · {ref.piece.format}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleQueueItem(ref)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                            aria-label="Quitar de la cola"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmQ4Migration}
                    disabled={queuedList.length === 0 || isMigratingQ4}
                    className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isMigratingQ4 ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        <span>Transfiriendo a {targetQuarter} {activeYear}...</span>
                      </>
                    ) : (
                      <>
                        <span>
                          Transferir {queuedList.length} pieza(s) a {targetQuarter} {activeYear}
                        </span>
                        <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
