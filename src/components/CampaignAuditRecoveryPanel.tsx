import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  Database,
  FileSearch,
  History,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Video,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../services/firebase';
import { invalidateFsCache } from '../services/firestoreCache';
import { cleanObject } from '../lib/firestoreErrors';
import {
  countCampaignContents,
  countCampaignSprints,
  deduplicateSprintsList,
  matchesCampaignClient,
  resolveCampaignQuarter,
  resolveClientForCampaign,
} from '../lib/campaignUtils';
import { CalendarSprint, Campaign, Client, Quarter, Shooting } from '../types';

interface CampaignAuditRecoveryPanelProps {
  isAdmin: boolean;
  clients: Client[];
  allCampaigns?: Campaign[];
  allShootings?: Shooting[];
  activeClientId: string | null;
  activeQuarter: Quarter;
  onCampaignsReloaded?: (rawCampaigns: Campaign[]) => void;
}

interface RawBackupDoc {
  id: string;
  updatedAt?: string;
  backupBy?: string;
  clientId?: string;
  quarter?: Quarter;
  data?: CalendarSprint[];
  sprints?: CalendarSprint[];
}

interface RawActivityLog {
  id: string;
  action?: string;
  entityType?: string;
  targetId?: string;
  targetName?: string;
  clientId?: string;
  userName?: string;
  timestamp?: string;
  details?: Record<string, any>;
}

const normalizeText = (s?: string | null) =>
  (s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

export const CampaignAuditRecoveryPanel: React.FC<CampaignAuditRecoveryPanelProps> = ({
  isAdmin,
  clients,
  allCampaigns = [],
  allShootings = [],
  activeClientId,
  activeQuarter,
  onCampaignsReloaded,
}) => {
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>(() => {
    if (activeClientId && activeClientId !== 'all') return activeClientId;
    return clients[0]?.id || 'all';
  });
  const [targetQuarter, setTargetQuarter] = useState<Quarter>(activeQuarter || 'Q3');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAllDatabaseDocs, setShowAllDatabaseDocs] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [serverCampaigns, setServerCampaigns] = useState<Campaign[]>(allCampaigns);
  const [serverClients, setServerClients] = useState<Client[]>(clients);
  const [backups, setBackups] = useState<RawBackupDoc[]>([]);
  const [activityLogs, setActivityLogs] = useState<RawActivityLog[]>([]);
  const [shootings, setShootings] = useState<Shooting[]>(allShootings);
  const [fetchErrors, setFetchErrors] = useState<string[]>([]);

  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null);
  const [confirmActionKey, setConfirmActionKey] = useState<string | null>(null);

  useEffect(() => {
    if (activeClientId && activeClientId !== 'all') {
      setSelectedClientFilter(activeClientId);
    }
  }, [activeClientId]);

  useEffect(() => {
    if (activeQuarter) {
      setTargetQuarter(activeQuarter);
    }
  }, [activeQuarter]);

  const runLiveAudit = useCallback(async () => {
    if (!isAdmin) return;
    setIsLoading(true);
    setFetchErrors([]);
    const errors: string[] = [];

    try {
      const [campRes, clientRes, backupRes, logsRes, shootRes] = await Promise.allSettled([
        getDocsFromServer(collection(db, 'campaigns')),
        getDocsFromServer(collection(db, 'clients')),
        getDocsFromServer(query(collection(db, 'backups'), limit(35))),
        getDocsFromServer(query(collection(db, 'activity_logs'), orderBy('timestamp', 'desc'), limit(100))),
        getDocsFromServer(collection(db, 'shootings')),
      ]);

      if (campRes.status === 'fulfilled') {
        const docs = campRes.value.docs.map((d) => ({ id: d.id, ...d.data() } as Campaign));
        setServerCampaigns(docs);
        onCampaignsReloaded?.(docs);
      } else {
        errors.push(`campaigns: ${campRes.reason?.message || 'Error al leer'}`);
      }

      if (clientRes.status === 'fulfilled') {
        setServerClients(clientRes.value.docs.map((d) => ({ id: d.id, ...d.data() } as Client)));
      } else {
        setServerClients(clients);
      }

      if (backupRes.status === 'fulfilled') {
        const bDocs = backupRes.value.docs.map((d) => ({ id: d.id, ...d.data() } as RawBackupDoc));
        bDocs.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        setBackups(bDocs);
      } else {
        errors.push(`backups: ${backupRes.reason?.message || 'Error al leer'}`);
      }

      if (logsRes.status === 'fulfilled') {
        setActivityLogs(logsRes.value.docs.map((d) => ({ id: d.id, ...d.data() } as RawActivityLog)));
      } else {
        errors.push(`activity_logs: ${logsRes.reason?.message || 'Error al leer'}`);
      }

      if (shootRes.status === 'fulfilled') {
        setShootings(shootRes.value.docs.map((d) => ({ id: d.id, ...d.data() } as Shooting)));
      }

      setFetchErrors(errors);
      setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (err: any) {
      toast.error('No se pudo completar la auditoría desde el servidor.');
      setFetchErrors([err?.message || 'Error desconocido']);
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin, clients, onCampaignsReloaded]);

  // Keep in-memory campaigns & shootings mirrored before a manual live server audit runs
  useEffect(() => {
    if (!lastSyncedAt && allCampaigns.length > 0) {
      setServerCampaigns(allCampaigns);
    }
  }, [allCampaigns, lastSyncedAt]);

  useEffect(() => {
    if (!lastSyncedAt && allShootings.length > 0) {
      setShootings(allShootings);
    }
  }, [allShootings, lastSyncedAt]);

  const effectiveClients = serverClients.length > 0 ? serverClients : clients;

  const targetClientObj = useMemo(
    () => effectiveClients.find((c) => c.id === selectedClientFilter) || null,
    [effectiveClients, selectedClientFilter]
  );

  // Detect duplicate client records sharing similar names
  const duplicateClientsForTarget = useMemo(() => {
    if (!targetClientObj) return [];
    const targetNames = [
      normalizeText(targetClientObj.name),
      normalizeText(targetClientObj.fantasyName),
    ].filter(Boolean);
    if (targetNames.length === 0) return [];
    return effectiveClients.filter((c) => {
      if (c.id === targetClientObj.id) return false;
      const n1 = normalizeText(c.name);
      const n2 = normalizeText(c.fantasyName);
      return targetNames.some(
        (tn) => (n1 && (n1 === tn || n1.includes(tn) || tn.includes(n1))) || (n2 && (n2 === tn || n2.includes(tn) || tn.includes(n2)))
      );
    });
  }, [effectiveClients, targetClientObj]);

  // Identify campaigns relevant to filter or orphan campaigns
  const inspectedCampaigns = useMemo(() => {
    const qLower = normalizeText(searchTerm);

    return serverCampaigns
      .map((camp) => {
        const matchedClient = resolveClientForCampaign(camp, effectiveClients);
        const resolvedQ = resolveCampaignQuarter(camp);
        const sprintCount = countCampaignSprints(camp);
        const contentCount = countCampaignContents(camp);
        const isOrphan = !matchedClient;
        const matchesClient =
          selectedClientFilter === 'all' ||
          matchesCampaignClient(camp, selectedClientFilter, effectiveClients, targetClientObj) ||
          duplicateClientsForTarget.some((dc) => matchesCampaignClient(camp, dc.id, effectiveClients, dc));

        const searchableBlob = normalizeText(
          [
            camp.id,
            camp.clientId,
            camp.name,
            camp.quarter,
            matchedClient?.name,
            matchedClient?.fantasyName,
            ...(camp.sprints || []).flatMap((sp) => [
              sp?.name,
              sp?.goal,
              ...(sp?.weeks || []).flatMap((w) => (w?.contents || []).map((c) => c?.title)),
            ]),
          ]
            .filter(Boolean)
            .join(' ')
        );

        const matchesSearch = !qLower || searchableBlob.includes(qLower);

        return {
          camp,
          matchedClient,
          resolvedQ,
          sprintCount,
          contentCount,
          isOrphan,
          matchesClient,
          matchesSearch,
        };
      })
      .filter((row) => {
        if (!row.matchesSearch) return false;
        if (showAllDatabaseDocs) return true;
        return row.matchesClient || row.isOrphan;
      })
      .sort((a, b) => {
        // Prioritize selected client + targetQuarter, then sprintCount desc
        const aTargetQ = a.matchesClient && a.resolvedQ === targetQuarter ? 2 : a.matchesClient ? 1 : 0;
        const bTargetQ = b.matchesClient && b.resolvedQ === targetQuarter ? 2 : b.matchesClient ? 1 : 0;
        if (bTargetQ !== aTargetQ) return bTargetQ - aTargetQ;
        return b.sprintCount - a.sprintCount;
      });
  }, [
    serverCampaigns,
    effectiveClients,
    selectedClientFilter,
    targetClientObj,
    duplicateClientsForTarget,
    searchTerm,
    showAllDatabaseDocs,
    targetQuarter,
  ]);

  const matchingLogs = useMemo(() => {
    const targetNames = [
      normalizeText(targetClientObj?.name),
      normalizeText(targetClientObj?.fantasyName),
    ].filter(Boolean);

    return activityLogs.filter((log) => {
      if (selectedClientFilter !== 'all') {
        const logClientMatches =
          log.clientId === selectedClientFilter ||
          duplicateClientsForTarget.some((d) => d.id === log.clientId);
        const textBlob = normalizeText(
          `${log.targetName || ''} ${JSON.stringify(log.details || {})} ${log.targetId || ''}`
        );
        const nameMentioned = targetNames.some((n) => textBlob.includes(n));
        if (!logClientMatches && !nameMentioned) return false;
      }
      if (searchTerm.trim()) {
        const q = normalizeText(searchTerm);
        const blob = normalizeText(`${log.targetName || ''} ${log.userName || ''} ${log.action || ''} ${JSON.stringify(log.details || {})}`);
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [activityLogs, selectedClientFilter, targetClientObj, duplicateClientsForTarget, searchTerm]);

  const matchingShootings = useMemo(() => {
    return shootings.filter((sh) => {
      if (selectedClientFilter === 'all') return true;
      return (
        sh.clientId === selectedClientFilter ||
        duplicateClientsForTarget.some((d) => d.id === sh.clientId)
      );
    });
  }, [shootings, selectedClientFilter, duplicateClientsForTarget]);

  const handleRestoreSprintsIntoTarget = async (
    sprintsToMerge: CalendarSprint[],
    sourceLabel: string,
    actionKey: string
  ) => {
    if (!isAdmin) return;
    if (!selectedClientFilter || selectedClientFilter === 'all') {
      toast.error('Selecciona primero un cliente específico arriba para restaurar los sprints.');
      return;
    }
    if (!sprintsToMerge || sprintsToMerge.length === 0) {
      toast.error('Este origen no contiene sprints para copiar.');
      return;
    }

    setPendingActionKey(actionKey);
    try {
      const targetDocId = `campaign_${selectedClientFilter}_${targetQuarter}`;
      const existingTargetDocs = serverCampaigns.filter(
        (c) =>
          matchesCampaignClient(c, selectedClientFilter, effectiveClients, targetClientObj) &&
          resolveCampaignQuarter(c) === targetQuarter
      );

      // Save an automatic safety snapshot before mutating
      const currentTargetSprints = existingTargetDocs.flatMap((c) => c.sprints || []);
      if (currentTargetSprints.length > 0) {
        await setDoc(
          doc(db, 'backups', `pre_recovery_${selectedClientFilter}_${targetQuarter}_${Date.now()}`),
          cleanObject({
            clientId: selectedClientFilter,
            quarter: targetQuarter,
            data: currentTargetSprints,
            updatedAt: new Date().toISOString(),
            backupBy: 'audit_recovery',
          })
        );
      }

      const combinedSprints = deduplicateSprintsList([
        ...currentTargetSprints,
        ...JSON.parse(JSON.stringify(sprintsToMerge)),
      ]);

      const preferredDoc =
        existingTargetDocs.find((d) => d.id === targetDocId) || existingTargetDocs[0];
      const finalDocId = preferredDoc?.id || targetDocId;

      const payload: Campaign = {
        id: finalDocId,
        clientId: selectedClientFilter,
        name: preferredDoc?.name || `Campaña ${targetQuarter}`,
        quarter: targetQuarter,
        ...(preferredDoc?.dailyMetrics ? { dailyMetrics: preferredDoc.dailyMetrics } : {}),
        sprints: combinedSprints,
      };

      await setDoc(doc(db, 'campaigns', finalDocId), cleanObject(payload), { merge: true });
      invalidateFsCache(['campaigns', 'backups']);
      toast.success(
        `Se vincularon ${sprintsToMerge.length} sprint(s) desde "${sourceLabel}" a ${targetClientObj?.fantasyName || targetClientObj?.name || selectedClientFilter} (${targetQuarter}).`
      );
      setConfirmActionKey(null);
      await runLiveAudit();
    } catch (err: any) {
      console.error('Error restoring sprints:', err);
      toast.error(`Error al restaurar: ${err?.message || 'Desconocido'}`);
    } finally {
      setPendingActionKey(null);
    }
  };

  if (!isAdmin) return null;

  const targetQCampaigns = inspectedCampaigns.filter(
    (r) => r.matchesClient && r.resolvedQ === targetQuarter && r.sprintCount > 0
  );

  return (
    <div className="bg-white border-2 border-slate-200 rounded-[32px] p-6 md:p-8 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <FileSearch size={22} />
          </div>
          <div>
            <h3 className="text-lg md:text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
              Auditoría y Recuperación <span className="text-blue-600">de Campañas</span>
            </h3>
            <p className="text-[11px] font-bold text-slate-500 mt-0.5">
              Consulta directa al servidor de Firestore (sin caché local) para ubicar sprints huérfanos, de otro Q o en respaldos.
              {lastSyncedAt && <span className="ml-2 text-emerald-600">· Última lectura: {lastSyncedAt}</span>}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={runLiveAudit}
          disabled={isLoading}
          className="px-5 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer shrink-0"
        >
          {isLoading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
          Leer Servidor en Vivo
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-slate-50 p-4 rounded-2xl border border-slate-200/70">
        <div className="md:col-span-4">
          <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
            Cliente a Auditar
          </label>
          <select
            value={selectedClientFilter}
            onChange={(e) => setSelectedClientFilter(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-black uppercase text-[#0F172A] outline-none focus:border-blue-500"
          >
            <option value="all">TODOS LOS CLIENTES</option>
            {effectiveClients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fantasyName || c.name} (ID: {c.id.slice(0, 12)})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
            Trimestre Destino
          </label>
          <div className="grid grid-cols-4 gap-1 p-1 bg-white border border-slate-200 rounded-xl">
            {(['Q1', 'Q2', 'Q3', 'Q4'] as Quarter[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setTargetQuarter(q)}
                className={`py-1.5 rounded-lg text-[10px] font-black transition-all cursor-pointer ${
                  targetQuarter === q ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-3">
          <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
            Buscar Texto (ID, Sprint, Título)
          </label>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Ej: Juli, Sprint 1..."
              className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-xs font-bold text-[#0F172A] outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <button
            type="button"
            onClick={() => setShowAllDatabaseDocs((v) => !v)}
            className={`w-full py-2.5 px-3 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
              showAllDatabaseDocs
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {showAllDatabaseDocs ? 'Viendo Todos' : 'Ver Toda la BD'}
          </button>
        </div>
      </div>

      {!lastSyncedAt && (
        <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl text-xs text-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="font-semibold">
            Modo ahorro de lecturas activo: mostrando campañas ya cargadas en caché. Presiona <strong>&quot;Leer Servidor en Vivo&quot;</strong> solo cuando necesites inspeccionar respaldos (`backups`) y logs directo desde Firestore.
          </span>
        </div>
      )}

      {fetchErrors.length > 0 && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-700">
          Advertencias de lectura: {fetchErrors.join(' · ')}
        </div>
      )}

      {/* Diagnostic Status Summary */}
      <div
        className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          selectedClientFilter !== 'all' && targetQCampaigns.length === 0
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}
      >
        <div className="flex items-start gap-3">
          {selectedClientFilter !== 'all' && targetQCampaigns.length === 0 ? (
            <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck size={20} className="text-emerald-600 shrink-0 mt-0.5" />
          )}
          <div className="text-xs space-y-1">
            <p className="font-black uppercase tracking-wide">
              {selectedClientFilter === 'all'
                ? `Total documentos raw en colección campaigns: ${serverCampaigns.length}`
                : targetQCampaigns.length === 0
                  ? `0 sprints encontrados en el servidor para ${targetClientObj?.fantasyName || targetClientObj?.name || selectedClientFilter} en ${targetQuarter}`
                  : `${targetQCampaigns.reduce((acc, r) => acc + r.sprintCount, 0)} sprint(s) encontrados en el servidor para ${targetClientObj?.fantasyName || targetClientObj?.name} (${targetQuarter})`}
            </p>
            <p className="font-medium opacity-80">
              Revisa abajo si aparecen documentos en otro trimestre (Q1/Q2/Q4), documentos huérfanos sin cliente, copias de respaldo o actividad reciente.
            </p>
          </div>
        </div>
        <div className="text-[11px] font-black uppercase tracking-wider shrink-0 bg-white/70 px-3 py-1.5 rounded-lg border border-black/5">
          Docs totales BD: {serverCampaigns.length} · Backups: {backups.length}
        </div>
      </div>

      {/* Duplicate client alert */}
      {duplicateClientsForTarget.length > 0 && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 space-y-1">
          <p className="font-black uppercase tracking-wide flex items-center gap-2">
            <AlertTriangle size={16} className="text-rose-600" />
            ¡Atención! Se detectaron fichas de cliente duplicadas con nombre similar:
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {[targetClientObj, ...duplicateClientsForTarget].filter(Boolean).map((c) => (
              <span key={c!.id} className="px-2.5 py-1 bg-white border border-rose-200 rounded-lg font-mono text-[11px]">
                {c!.fantasyName || c!.name} → <strong>{c!.id}</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Raw Campaigns Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase tracking-widest text-slate-600 flex items-center gap-2">
            <Database size={14} className="text-blue-600" />
            Documentos Raw en Firestore (`campaigns`) — {inspectedCampaigns.length} visibles
          </h4>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-2xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-[10px] font-black uppercase text-slate-500 tracking-wider border-b border-slate-200">
                <th className="p-3.5">Documento ID</th>
                <th className="p-3.5">Cliente Asignado</th>
                <th className="p-3.5">Trimestre</th>
                <th className="p-3.5">Sprints / Piezas</th>
                <th className="p-3.5 text-right">Recuperación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inspectedCampaigns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400 font-bold">
                    No se encontraron documentos de campaña para este filtro. Prueba activar "Ver Toda la BD".
                  </td>
                </tr>
              ) : (
                inspectedCampaigns.map(({ camp, matchedClient, resolvedQ, sprintCount, contentCount, isOrphan }) => {
                  const actionKey = `camp_${camp.id}`;
                  const isConfirming = confirmActionKey === actionKey;
                  const isPending = pendingActionKey === actionKey;
                  return (
                    <tr key={camp.id} className="hover:bg-slate-50/70">
                      <td className="p-3.5 font-mono text-[11px] text-slate-700 align-top">
                        <div className="font-bold text-[#0F172A] break-all">{camp.id}</div>
                        {camp.name && <div className="text-[10px] font-sans text-slate-400 mt-0.5">{camp.name}</div>}
                      </td>
                      <td className="p-3.5 align-top">
                        {matchedClient ? (
                          <div>
                            <span className="font-black text-[#0F172A] uppercase">
                              {matchedClient.fantasyName || matchedClient.name}
                            </span>
                            <div className="text-[10px] font-mono text-slate-400">clientId: {camp.clientId || '(vacío)'}</div>
                          </div>
                        ) : (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px] font-black uppercase">
                              Sin Cliente / Huérfano
                            </span>
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                              clientId raw: {camp.clientId || '(vacío)'}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 align-top">
                        <div className="flex flex-wrap gap-1 items-center">
                          <span
                            className={`px-2 py-0.5 rounded font-black text-[10px] uppercase ${
                              resolvedQ === targetQuarter
                                ? 'bg-blue-100 text-blue-700'
                                : resolvedQ
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {resolvedQ || 'SIN Q'}
                          </span>
                          {camp.quarter && camp.quarter !== resolvedQ && (
                            <span className="text-[10px] text-slate-400">(raw: {camp.quarter})</span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 align-top">
                        <div className="font-black text-[#0F172A]">
                          {sprintCount} Sprint(s) · {contentCount} Piezas
                        </div>
                        {sprintCount > 0 && (
                          <div className="text-[10px] text-slate-500 mt-1 space-y-0.5 max-w-xs">
                            {(camp.sprints || []).slice(0, 4).map((sp) => (
                              <div key={sp.id} className="truncate">
                                • {sp.name} ({(sp.weeks || []).reduce((a, w) => a + (w.contents?.length || 0), 0)} pzs)
                              </div>
                            ))}
                            {sprintCount > 4 && <div className="italic">+{sprintCount - 4} más...</div>}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 text-right align-top">
                        {sprintCount > 0 && selectedClientFilter !== 'all' ? (
                          isConfirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() =>
                                  handleRestoreSprintsIntoTarget(camp.sprints || [], camp.id, actionKey)
                                }
                                className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black uppercase cursor-pointer"
                              >
                                {isPending ? 'Copiando...' : `Confirmar → ${targetQuarter}`}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmActionKey(null)}
                                className="px-2 py-1.5 bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmActionKey(actionKey)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-[10px] font-black uppercase cursor-pointer"
                              title={`Copiar estos sprints sin borrar los existentes hacia ${targetClientObj?.name} (${targetQuarter})`}
                            >
                              <Link2 size={12} />
                              {isOrphan ? `Vincular a ${targetQuarter}` : `Copiar Sprints a ${targetQuarter}`}
                            </button>
                          )
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">
                            {sprintCount === 0 ? 'Vacío' : 'Elige un cliente'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Backups Section */}
      <div className="space-y-3 pt-2">
        <h4 className="text-xs font-black uppercase tracking-widest text-slate-600 flex items-center gap-2">
          <ArchiveRestore size={14} className="text-emerald-600" />
          Respaldos Automáticos en Firestore (`backups`) — {backups.length}
        </h4>

        {backups.length === 0 ? (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-500 font-medium">
            No se encontraron documentos en la colección `backups`.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {backups.map((b) => {
              const bSprints = Array.isArray(b.data) ? b.data : Array.isArray(b.sprints) ? b.sprints : [];
              const bContents = bSprints.reduce(
                (acc, s) => acc + (s?.weeks || []).reduce((wa, w) => wa + (w?.contents?.length || 0), 0),
                0
              );
              const backupClient = b.clientId
                ? effectiveClients.find((c) => c.id === b.clientId)
                : null;
              const actionKey = `backup_${b.id}`;
              const isConfirming = confirmActionKey === actionKey;
              const isPending = pendingActionKey === actionKey;

              return (
                <div
                  key={b.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#0F172A] truncate">{b.id}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase shrink-0">
                        {bSprints.length} Sprints · {bContents} Pzs
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {b.updatedAt ? new Date(b.updatedAt).toLocaleString() : 'Sin fecha'} · por {b.backupBy || 'sistema'}
                      {backupClient && ` · Cliente: ${backupClient.fantasyName || backupClient.name}`}
                      {b.quarter && ` (${b.quarter})`}
                    </p>
                    {bSprints.length > 0 && (
                      <div className="text-[10px] text-slate-600 pt-1">
                        {bSprints.slice(0, 3).map((sp) => (
                          <div key={sp.id} className="truncate">
                            • {sp.name}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {bSprints.length > 0 && selectedClientFilter !== 'all' && (
                    <div className="flex justify-end">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleRestoreSprintsIntoTarget(bSprints, `backup:${b.id}`, actionKey)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black uppercase cursor-pointer"
                          >
                            {isPending ? 'Restaurando...' : `Confirmar Restauración → ${targetQuarter}`}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmActionKey(null)}
                            className="px-2 py-1.5 bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmActionKey(actionKey)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-black uppercase cursor-pointer"
                        >
                          <ArchiveRestore size={12} />
                          Restaurar en {targetClientObj?.fantasyName || targetClientObj?.name} ({targetQuarter})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Forensic Traces: Activity Logs & Shootings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
        <div className="border border-slate-200 rounded-2xl p-4 space-y-3">
          <h4 className="text-xs font-black uppercase tracking-widest text-slate-600 flex items-center gap-2">
            <History size={14} className="text-purple-600" />
            Rastro en Historial de Actividad ({matchingLogs.length})
          </h4>
          <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
            {matchingLogs.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                Sin movimientos registrados para este cliente en los últimos 100 logs.
              </p>
            ) : (
              matchingLogs.slice(0, 40).map((log) => (
                <div key={log.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px]">
                  <div className="flex items-center justify-between gap-2 font-bold text-[#0F172A]">
                    <span className="truncate">
                      [{log.action}] {log.targetName || log.targetId}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {log.timestamp ? new Date(log.timestamp).toLocaleDateString() : ''}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 truncate mt-0.5">
                    {log.userName || 'Usuario'} {log.details?.note ? `· ${log.details.note}` : ''}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="border border-slate-200 rounded-2xl p-4 space-y-3">
          <h4 className="text-xs font-black uppercase tracking-widest text-slate-600 flex items-center gap-2">
            <Video size={14} className="text-blue-600" />
            Rodajes (`shootings`) asociados ({matchingShootings.length})
          </h4>
          <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
            {matchingShootings.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No hay rodajes vinculados a este cliente.</p>
            ) : (
              matchingShootings.map((sh) => (
                <div key={sh.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px]">
                  <div className="flex items-center justify-between gap-2 font-bold text-[#0F172A]">
                    <span className="truncate">{sh.title || sh.location || 'Rodaje'}</span>
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-[9px] font-black uppercase shrink-0">
                      {sh.quarter || 'Sin Q'} · {sh.status}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Fecha: {sh.date || 'S/D'} · Contenidos vinculados: {(sh.contentIds || []).length}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
