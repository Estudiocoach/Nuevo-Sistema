import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { clearAllFsCaches, invalidateFsCache } from '../services/firestoreCache';
import { cleanObject, handleFirestoreError, OperationType } from './firestoreErrors';
import { logCalendarActivity } from './activityLogger';
import { matchesCampaignClient, matchesCampaignQuarter } from './campaignUtils';
import {
  AdCampaign,
  AgencyContact,
  AnnualArchiveAudienceMonthBreakdown,
  AnnualArchiveAudienceSummary,
  AnnualArchiveChunk,
  AnnualArchiveLoadedData,
  AnnualArchiveManifest,
  AnnualArchiveModuleKey,
  AnnualArchivePreservedSummary,
  AnnualArchiveReferenceContext,
  AnnualArchiveSnapshot,
  AppNotification,
  CalendarContent,
  CalendarSprint,
  Campaign,
  Client,
  ClientAgreement,
  Contact,
  ElementValue,
  FinancialService,
  Follower,
  LandingLead,
  MeetingMinute,
  OrganicFollow,
  Property,
  Quarter,
  QuarterSettings,
  Shooting,
  SingleClientOrder,
  Task,
  TeamOutput,
  TeamPayout,
  User,
  WeeklyReport,
  WorkCell,
} from '../types';

const MAX_CHUNK_BYTES = 450_000; // Safe margin well under Firestore's 1MB document cap

const MONTH_LABELS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const CLOSED_PROPERTY_STATUSES = new Set<string>(['Vendido', 'Fuera de comercialización']);

const textEncoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function getByteSize(obj: unknown): number {
  const json = JSON.stringify(obj);
  if (textEncoder) {
    return textEncoder.encode(json).length;
  }
  return json.length * 2;
}

export function isClosedPropertyForArchive(prop: Property): boolean {
  return Boolean(prop.isDecommissioned) || CLOSED_PROPERTY_STATUSES.has(prop.status);
}

function createEmptyMonthBuckets(year: number): AnnualArchiveAudienceMonthBreakdown[] {
  return MONTH_LABELS.map((label, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    return {
      monthIndex: idx + 1,
      monthKey: `${year}-${num}`,
      monthLabel: label,
      interactionsCount: 0,
      uniqueFollowersCount: 0,
      totalPoints: 0,
      organicFollowsCount: 0,
      organicConvertedCount: 0,
      topActions: {},
    };
  });
}

function parseMonthNumberFromFollowLabel(monthStr?: string, followDate?: string): number | null {
  if (monthStr) {
    const lower = monthStr.toLowerCase();
    const idx = MONTH_LABELS.findIndex((m) => lower.includes(m.toLowerCase()));
    if (idx >= 0) return idx + 1;
  }
  if (followDate) {
    const m = followDate.match(/^\d{4}-(\d{2})/);
    if (m) {
      const parsed = Number(m[1]);
      if (parsed >= 1 && parsed <= 12) return parsed;
    }
  }
  return null;
}

function parseMonthNumberFromIso(ts?: string): number | null {
  if (!ts) return null;
  const match = ts.match(/^\d{4}-(\d{2})/);
  if (match) {
    const n = Number(match[1]);
    if (n >= 1 && n <= 12) return n;
  }
  const d = new Date(ts);
  if (!Number.isNaN(d.getTime())) {
    return d.getMonth() + 1;
  }
  return null;
}

export function buildAudienceMonthlySummary(
  year: number,
  followers: Follower[],
  organicFollows: OrganicFollow[],
  clients: Array<{ id: string; name: string; fantasyName?: string }>
): AnnualArchiveAudienceSummary {
  const globalMonths = createEmptyMonthBuckets(year);
  const globalUniqueByMonth: Array<Set<string>> = Array.from({ length: 12 }, () => new Set<string>());

  const byClient: AnnualArchiveAudienceSummary['byClient'] = {};
  const clientUniqueByMonth = new Map<string, Array<Set<string>>>();

  const ensureClientBucket = (clientId: string) => {
    const safeCid = clientId || 'global';
    if (!byClient[safeCid]) {
      const found = clients.find((c) => c.id === safeCid);
      byClient[safeCid] = {
        clientId: safeCid,
        clientName: found?.fantasyName || found?.name || (safeCid === 'global' ? 'General' : safeCid),
        totalFollowers: 0,
        totalInteractions: 0,
        totalPoints: 0,
        totalOrganicFollows: 0,
        totalOrganicConverted: 0,
        byMonth: createEmptyMonthBuckets(year),
      };
      clientUniqueByMonth.set(
        safeCid,
        Array.from({ length: 12 }, () => new Set<string>())
      );
    }
    return byClient[safeCid];
  };

  let totalInteractions = 0;
  let totalPoints = 0;

  followers.forEach((f) => {
    const cid = f.clientId || 'global';
    const cBucket = ensureClientBucket(cid);
    const cUniqueSets = clientUniqueByMonth.get(cid)!;
    cBucket.totalFollowers += 1;

    const history = Array.isArray(f.history) ? f.history : [];
    if (history.length > 0) {
      history.forEach((h) => {
        const pts = Number(h.score || 0);
        const typeKey = String(h.type || 'interaction');
        totalInteractions += 1;
        totalPoints += pts;
        cBucket.totalInteractions += 1;
        cBucket.totalPoints += pts;

        const mNum = parseMonthNumberFromIso(h.timestamp || f.lastInteractionDate);
        if (mNum && mNum >= 1 && mNum <= 12) {
          const idx = mNum - 1;
          const gMonth = globalMonths[idx];
          gMonth.interactionsCount += 1;
          gMonth.totalPoints += pts;
          gMonth.topActions[typeKey] = (gMonth.topActions[typeKey] || 0) + 1;
          globalUniqueByMonth[idx].add(f.username.toLowerCase());

          const cMonth = cBucket.byMonth[idx];
          cMonth.interactionsCount += 1;
          cMonth.totalPoints += pts;
          cMonth.topActions[typeKey] = (cMonth.topActions[typeKey] || 0) + 1;
          cUniqueSets[idx].add(f.username.toLowerCase());
        }
      });
    } else if ((f.totalScore || 0) !== 0) {
      const pts = Number(f.totalScore || 0);
      totalPoints += pts;
      cBucket.totalPoints += pts;
      const mNum = parseMonthNumberFromIso(f.lastInteractionDate);
      if (mNum && mNum >= 1 && mNum <= 12) {
        const idx = mNum - 1;
        globalMonths[idx].totalPoints += pts;
        globalUniqueByMonth[idx].add(f.username.toLowerCase());
        cBucket.byMonth[idx].totalPoints += pts;
        cUniqueSets[idx].add(f.username.toLowerCase());
      }
    }
  });

  let totalOrganicFollows = 0;
  let totalOrganicConverted = 0;

  organicFollows.forEach((o) => {
    if (o.isTrash) return;
    const cid = o.clientId || 'global';
    const cBucket = ensureClientBucket(cid);
    totalOrganicFollows += 1;
    cBucket.totalOrganicFollows += 1;
    const isConv =
      o.status === 'converted' ||
      followers.some((f) => f.clientId === cid && f.username.toLowerCase() === o.username.toLowerCase() && f.totalScore > 0);
    if (isConv) {
      totalOrganicConverted += 1;
      cBucket.totalOrganicConverted += 1;
    }

    const mNum = parseMonthNumberFromFollowLabel(o.month, o.followDate);
    if (mNum && mNum >= 1 && mNum <= 12) {
      const idx = mNum - 1;
      globalMonths[idx].organicFollowsCount += 1;
      cBucket.byMonth[idx].organicFollowsCount += 1;
      if (isConv) {
        globalMonths[idx].organicConvertedCount += 1;
        cBucket.byMonth[idx].organicConvertedCount += 1;
      }
    }
  });

  globalMonths.forEach((m, idx) => {
    m.uniqueFollowersCount = globalUniqueByMonth[idx].size;
  });

  Object.entries(byClient).forEach(([cid, bucket]) => {
    const sets = clientUniqueByMonth.get(cid);
    if (sets) {
      bucket.byMonth.forEach((m, idx) => {
        m.uniqueFollowersCount = sets[idx].size;
      });
    }
  });

  return {
    totalFollowers: followers.length,
    totalInteractions,
    totalPoints,
    totalOrganicFollows,
    totalOrganicConverted,
    byMonth: globalMonths,
    byClient,
  };
}

async function fetchCollectionRaw<T extends object>(colName: string): Promise<Array<T & { id: string }>> {
  try {
    const snap = await getDocsFromServer(collection(db, colName));
    return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  } catch {
    const snap = await getDocs(collection(db, colName));
    return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  }
}

export async function collectYearClosingSnapshot(
  year: number,
  onProgress?: (label: string) => void
): Promise<AnnualArchiveSnapshot> {
  onProgress?.('Leyendo colecciones operativas desde Firestore...');

  const [
    campaigns,
    properties,
    contacts,
    tasks,
    minutes,
    shootings,
    team_output,
    payouts,
    single_client_orders,
    adCampaigns,
    weeklyReports,
    farmingLeads,
    leads,
    agency_contacts,
    notifications,
    activity_logs,
    followers,
    organic_follows,
    clients,
    users,
    services,
    agreements,
    elementValues,
    workCells,
    settingsDocs,
  ] = await Promise.all([
    fetchCollectionRaw<Campaign>('campaigns'),
    fetchCollectionRaw<Property>('properties'),
    fetchCollectionRaw<Contact>('contacts'),
    fetchCollectionRaw<Task>('tasks'),
    fetchCollectionRaw<MeetingMinute>('minutes'),
    fetchCollectionRaw<Shooting>('shootings'),
    fetchCollectionRaw<TeamOutput>('team_output'),
    fetchCollectionRaw<TeamPayout>('payouts'),
    fetchCollectionRaw<SingleClientOrder>('single_client_orders'),
    fetchCollectionRaw<AdCampaign>('adCampaigns'),
    fetchCollectionRaw<WeeklyReport>('weeklyReports'),
    fetchCollectionRaw<Record<string, any>>('farmingLeads'),
    fetchCollectionRaw<LandingLead>('leads'),
    fetchCollectionRaw<AgencyContact>('agency_contacts'),
    fetchCollectionRaw<AppNotification>('notifications'),
    fetchCollectionRaw<Record<string, any>>('activity_logs'),
    fetchCollectionRaw<Follower>('followers'),
    fetchCollectionRaw<OrganicFollow>('organic_follows'),
    fetchCollectionRaw<Client>('clients'),
    fetchCollectionRaw<User>('users'),
    fetchCollectionRaw<FinancialService>('services'),
    fetchCollectionRaw<ClientAgreement>('agreements'),
    fetchCollectionRaw<ElementValue>('element_values'),
    fetchCollectionRaw<WorkCell>('work_cells'),
    fetchCollectionRaw<Record<string, any>>('settings'),
  ]);

  const closedPropertyIdsToDelete: string[] = [];
  const activePropertyIdsKept: string[] = [];

  properties.forEach((p) => {
    if (isClosedPropertyForArchive(p)) {
      closedPropertyIdsToDelete.push(p.id);
    } else {
      activePropertyIdsKept.push(p.id);
    }
  });

  const quarterDoc = settingsDocs.find((d) => d.id === 'quarters') as QuarterSettings | undefined;

  const referenceContext: AnnualArchiveReferenceContext = {
    id: `ctx_${year}`,
    clients: clients.map((c) => ({
      id: c.id,
      name: c.name,
      fantasyName: c.fantasyName,
      company: c.company,
    })),
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      fantasyName: u.fantasyName,
      role: u.role,
    })),
    services: services.map((s) => ({
      id: s.id,
      name: s.name,
      price: s.price ?? s.basePrice,
      cost: s.cost,
    })),
    agreements,
    elementValues,
    quarterSettings: quarterDoc,
  };

  const preservedSummary: AnnualArchivePreservedSummary = {
    clientsCount: clients.length,
    usersCount: users.length,
    activePropertiesKeptCount: activePropertyIdsKept.length,
    closedPropertiesArchivedCount: closedPropertyIdsToDelete.length,
    crmContactsPreservedCount: contacts.length,
    agreementsCount: agreements.length,
    servicesCount: services.length,
    workCellsCount: workCells.length,
    followersCleanedFromActive: true,
    organicFollowsCleanedFromActive: true,
  };

  const audienceMonthlySummary = buildAudienceMonthlySummary(year, followers, organic_follows, clients);

  return {
    year,
    collectedAt: new Date().toISOString(),
    campaigns,
    properties,
    closedPropertyIdsToDelete,
    activePropertyIdsKept,
    contacts,
    tasks,
    minutes,
    shootings,
    team_output,
    payouts,
    single_client_orders,
    adCampaigns,
    weeklyReports,
    farmingLeads,
    leads,
    agency_contacts,
    notifications,
    activity_logs,
    followers,
    organic_follows,
    reference_context: [referenceContext],
    preservedSummary,
    audienceMonthlySummary,
  };
}

function splitModuleIntoChunks<T>(
  year: number,
  moduleKey: AnnualArchiveModuleKey,
  items: T[],
  createdAt: string
): AnnualArchiveChunk<T>[] {
  const sanitizedItems = items.map((item) => cleanObject(item) as T);
  if (sanitizedItems.length === 0) {
    return [];
  }

  const buckets: T[][] = [];
  let currentBucket: T[] = [];
  let currentBytes = 256; // wrapper metadata overhead

  for (const item of sanitizedItems) {
    const itemBytes = getByteSize(item) + 4;
    if (currentBucket.length > 0 && currentBytes + itemBytes > MAX_CHUNK_BYTES) {
      buckets.push(currentBucket);
      currentBucket = [item];
      currentBytes = 256 + itemBytes;
    } else {
      currentBucket.push(item);
      currentBytes += itemBytes;
    }
  }
  if (currentBucket.length > 0) {
    buckets.push(currentBucket);
  }

  return buckets.map((bucket, idx) => {
    const chunkId = `${moduleKey}__chunk_${String(idx + 1).padStart(3, '0')}`;
    const payload: AnnualArchiveChunk<T> = {
      id: chunkId,
      year,
      moduleKey,
      chunkIndex: idx,
      totalChunksForModule: buckets.length,
      itemCount: bucket.length,
      byteSize: getByteSize(bucket),
      items: bucket,
      createdAt,
    };
    return payload;
  });
}

export async function writeAnnualArchiveWithVerification(
  snapshot: AnnualArchiveSnapshot,
  actor: { id: string; name: string },
  options: {
    archiveAndResetAudience: boolean;
  },
  onProgress?: (progress: { percent: number; label: string }) => void
): Promise<AnnualArchiveManifest> {
  const yearStr = String(snapshot.year);
  const now = new Date().toISOString();

  onProgress?.({ percent: 10, label: 'Preparando paquetes de archivo (< 450 KB por documento)...' });

  const moduleEntries: Array<[AnnualArchiveModuleKey, any[]]> = [
    ['campaigns', snapshot.campaigns],
    ['properties', snapshot.properties],
    ['contacts', snapshot.contacts],
    ['tasks', snapshot.tasks],
    ['minutes', snapshot.minutes],
    ['shootings', snapshot.shootings],
    ['team_output', snapshot.team_output],
    ['payouts', snapshot.payouts],
    ['single_client_orders', snapshot.single_client_orders],
    ['adCampaigns', snapshot.adCampaigns],
    ['weeklyReports', snapshot.weeklyReports],
    ['farmingLeads', snapshot.farmingLeads],
    ['leads', snapshot.leads],
    ['agency_contacts', snapshot.agency_contacts],
    ['notifications', snapshot.notifications],
    ['activity_logs', snapshot.activity_logs],
    ['followers', snapshot.followers],
    ['organic_follows', snapshot.organic_follows],
    ['reference_context', snapshot.reference_context],
  ];

  const allChunks: AnnualArchiveChunk[] = [];
  const moduleCounts: Record<string, number> = {};

  for (const [moduleKey, items] of moduleEntries) {
    moduleCounts[moduleKey] = items.length;
    const chunks = splitModuleIntoChunks(snapshot.year, moduleKey, items, now);
    allChunks.push(...chunks);
  }

  // Remove any previously staged chunks for this year so verification matches 1:1
  try {
    const existingChunksSnap = await getDocs(collection(db, 'annual_archives', yearStr, 'modules'));
    if (!existingChunksSnap.empty) {
      for (let i = 0; i < existingChunksSnap.docs.length; i += 350) {
        const batch = writeBatch(db);
        existingChunksSnap.docs.slice(i, i + 350).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
  } catch {
    // Ignore if archive did not exist yet
  }

  const chunkIndex = allChunks.map((c) => ({
    chunkId: c.id,
    moduleKey: c.moduleKey,
    itemCount: c.itemCount,
    byteSize: c.byteSize || 0,
  }));

  const totalBytes = chunkIndex.reduce((acc, c) => acc + c.byteSize, 0);

  const initialManifest: AnnualArchiveManifest = cleanObject({
    id: yearStr,
    year: snapshot.year,
    closedAt: now,
    closedById: actor.id,
    closedByName: actor.name,
    status: 'backing_up',
    moduleCounts,
    chunkIndex,
    totalChunks: allChunks.length,
    totalBytes,
    preservedSummary: {
      ...snapshot.preservedSummary,
      followersCleanedFromActive: options.archiveAndResetAudience,
      organicFollowsCleanedFromActive: options.archiveAndResetAudience,
    },
    audienceMonthlySummary: snapshot.audienceMonthlySummary,
    options: {
      cleanClosedPropertiesOnly: true,
      preserveAllCrmContacts: true,
      archiveAndResetAudience: options.archiveAndResetAudience,
    },
  });

  try {
    await setDoc(doc(db, 'annual_archives', yearStr), initialManifest);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `annual_archives/${yearStr}`);
    throw err;
  }

  // Write chunks sequentially/in small batches to stay cleanly within write limits
  for (let i = 0; i < allChunks.length; i++) {
    const chunk = allChunks[i];
    const pct = 15 + Math.round(((i + 1) / Math.max(1, allChunks.length)) * 65);
    onProgress?.({
      percent: pct,
      label: `Archivando módulo ${chunk.moduleKey} (${i + 1}/${allChunks.length})...`,
    });
    try {
      await setDoc(doc(db, 'annual_archives', yearStr, 'modules', chunk.id), cleanObject(chunk));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `annual_archives/${yearStr}/modules/${chunk.id}`);
      throw err;
    }
  }

  // Verify completeness from server
  onProgress?.({ percent: 88, label: 'Verificando integridad del archivo en Firestore...' });

  const [serverManifestSnap, serverModulesSnap] = await Promise.all([
    getDocFromServer(doc(db, 'annual_archives', yearStr)),
    getDocsFromServer(collection(db, 'annual_archives', yearStr, 'modules')),
  ]);

  if (!serverManifestSnap.exists()) {
    throw new Error('No se pudo verificar el manifiesto del archivo anual en el servidor.');
  }

  const uploadedChunkMap = new Map<string, AnnualArchiveChunk>();
  serverModulesSnap.docs.forEach((d) => {
    uploadedChunkMap.set(d.id, d.data() as AnnualArchiveChunk);
  });

  for (const expected of chunkIndex) {
    const uploaded = uploadedChunkMap.get(expected.chunkId);
    if (!uploaded) {
      throw new Error(`Falta el paquete archivado ${expected.chunkId} tras la verificación.`);
    }
    const actualCount = Array.isArray(uploaded.items) ? uploaded.items.length : -1;
    if (actualCount !== expected.itemCount) {
      throw new Error(
        `Inconsistencia en ${expected.chunkId}: esperados ${expected.itemCount} registros, verificados ${actualCount}.`
      );
    }
  }

  const verifiedAt = new Date().toISOString();
  const verifiedManifest: AnnualArchiveManifest = cleanObject({
    ...initialManifest,
    status: 'verified',
    verifiedAt,
  });

  await setDoc(doc(db, 'annual_archives', yearStr), verifiedManifest);
  onProgress?.({ percent: 100, label: `Archivo ${yearStr} verificado al 100%` });
  return verifiedManifest;
}

export function downloadArchiveBackupJson(snapshot: AnnualArchiveSnapshot): string {
  const filename = `respaldo-anual-estudio-coach-${snapshot.year}-${new Date().toISOString().slice(0, 10)}.json`;
  const payload = {
    schemaVersion: '1.0',
    exportedAt: new Date().toISOString(),
    year: snapshot.year,
    preservedSummary: snapshot.preservedSummary,
    audienceMonthlySummary: snapshot.audienceMonthlySummary,
    collections: {
      campaigns: snapshot.campaigns,
      properties: snapshot.properties,
      contacts: snapshot.contacts,
      tasks: snapshot.tasks,
      minutes: snapshot.minutes,
      shootings: snapshot.shootings,
      team_output: snapshot.team_output,
      payouts: snapshot.payouts,
      single_client_orders: snapshot.single_client_orders,
      adCampaigns: snapshot.adCampaigns,
      weeklyReports: snapshot.weeklyReports,
      farmingLeads: snapshot.farmingLeads,
      leads: snapshot.leads,
      agency_contacts: snapshot.agency_contacts,
      notifications: snapshot.notifications,
      activity_logs: snapshot.activity_logs,
      followers: snapshot.followers,
      organic_follows: snapshot.organic_follows,
      reference_context: snapshot.reference_context,
    },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

async function deleteCollectionDocIds(colName: string, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  let deleted = 0;
  for (let i = 0; i < ids.length; i += 350) {
    const slice = ids.slice(i, i + 350);
    const batch = writeBatch(db);
    slice.forEach((id) => batch.delete(doc(db, colName, id)));
    await batch.commit();
    deleted += slice.length;
  }
  return deleted;
}

export async function executeYearCleanupAndRollover(
  snapshot: AnnualArchiveSnapshot,
  currentQuarterSettings: QuarterSettings,
  options: {
    archiveAndResetAudience: boolean;
  },
  onProgress?: (progress: { percent: number; label: string }) => void
): Promise<{ nextQuarterSettings: QuarterSettings; deletedRecordsCount: number }> {
  const yearStr = String(snapshot.year);
  const nextYear = snapshot.year + 1;

  // Verify manifest exists and is verified BEFORE touching any active data
  const manifestSnap = await getDocFromServer(doc(db, 'annual_archives', yearStr));
  if (!manifestSnap.exists()) {
    throw new Error('No se encontró el archivo verificado en Firebase. Ejecuta el respaldo antes de limpiar.');
  }
  const manifestData = manifestSnap.data() as AnnualArchiveManifest;
  if (manifestData.status !== 'verified' && manifestData.status !== 'closed') {
    throw new Error('El respaldo anual aún no está verificado. Operación abortada por seguridad.');
  }

  const cleanupPlan: Array<{ colName: string; ids: string[]; label: string }> = [
    { colName: 'campaigns', ids: snapshot.campaigns.map((x) => x.id), label: 'Campañas Q1–Q4' },
    { colName: 'tasks', ids: snapshot.tasks.map((x) => x.id), label: 'Tareas y Prioridades' },
    { colName: 'minutes', ids: snapshot.minutes.map((x) => x.id), label: 'Minutas' },
    { colName: 'shootings', ids: snapshot.shootings.map((x) => x.id), label: 'Rodajes' },
    { colName: 'team_output', ids: snapshot.team_output.map((x) => x.id), label: 'Entregas de Equipo' },
    { colName: 'payouts', ids: snapshot.payouts.map((x) => x.id), label: 'Liquidaciones' },
    { colName: 'single_client_orders', ids: snapshot.single_client_orders.map((x) => x.id), label: 'Clientes Únicos' },
    { colName: 'adCampaigns', ids: snapshot.adCampaigns.map((x) => x.id), label: 'Campañas Ads' },
    { colName: 'weeklyReports', ids: snapshot.weeklyReports.map((x) => x.id), label: 'Reportes Semanales Ads' },
    { colName: 'farmingLeads', ids: snapshot.farmingLeads.map((x) => x.id), label: 'Leads de Farming' },
    { colName: 'leads', ids: snapshot.leads.map((x) => x.id), label: 'Leads de Landings' },
    { colName: 'agency_contacts', ids: snapshot.agency_contacts.map((x) => x.id), label: 'Consultas de Agencia' },
    { colName: 'notifications', ids: snapshot.notifications.map((x) => x.id), label: 'Notificaciones' },
    { colName: 'activity_logs', ids: snapshot.activity_logs.map((x) => x.id), label: 'Auditoría de Actividad' },
    {
      colName: 'properties',
      ids: snapshot.closedPropertyIdsToDelete,
      label: 'Propiedades Vendidas / Fuera de comercialización',
    },
  ];

  if (options.archiveAndResetAudience) {
    cleanupPlan.push(
      { colName: 'followers', ids: snapshot.followers.map((x) => x.id), label: 'Audiencia y Cercanía' },
      { colName: 'organic_follows', ids: snapshot.organic_follows.map((x) => x.id), label: 'Seguimiento Orgánico' }
    );
  }

  let deletedRecordsCount = 0;

  for (let i = 0; i < cleanupPlan.length; i++) {
    const step = cleanupPlan[i];
    const pct = Math.round(((i + 1) / (cleanupPlan.length + 2)) * 90);
    onProgress?.({ percent: pct, label: `Limpiando ${step.label} (${step.ids.length} registros)...` });
    deletedRecordsCount += await deleteCollectionDocIds(step.colName, step.ids);
  }

  onProgress?.({ percent: 94, label: `Activando ciclo operativo ${nextYear} y Cronograma Maestro Q1–Q4...` });

  const nextQuarterSettings: QuarterSettings = cleanObject({
    ...currentQuarterSettings,
    activeYear: nextYear,
    defaultQuarter: 'Q1',
    Q1: { start: `${nextYear}-01-01`, end: `${nextYear}-03-31` },
    Q2: { start: `${nextYear}-04-01`, end: `${nextYear}-06-30` },
    Q3: { start: `${nextYear}-07-01`, end: `${nextYear}-09-30` },
    Q4: { start: `${nextYear}-10-01`, end: `${nextYear}-12-31` },
  });

  await setDoc(doc(db, 'settings', 'quarters'), nextQuarterSettings);
  await updateDoc(doc(db, 'annual_archives', yearStr), {
    status: 'closed',
  });

  clearAllFsCaches();
  previousYearAudienceCache.delete(snapshot.year);
  archivedYearFullCache.delete(snapshot.year);

  onProgress?.({ percent: 100, label: `Ciclo ${nextYear} iniciado correctamente.` });
  return { nextQuarterSettings, deletedRecordsCount };
}

// --- Session caches for on-demand reads (0 reads until explicitly requested) ---
const archivedYearFullCache = new Map<number, AnnualArchiveLoadedData>();
const previousYearAudienceCache = new Map<
  number,
  {
    manifest: AnnualArchiveManifest | null;
    followers: Follower[];
    organicFollows: OrganicFollow[];
  }
>();

export async function listArchivedManifests(): Promise<AnnualArchiveManifest[]> {
  try {
    const snap = await getDocs(collection(db, 'annual_archives'));
    const list = snap.docs.map((d) => ({ ...(d.data() as AnnualArchiveManifest), id: d.id }));
    return list.sort((a, b) => Number(b.year) - Number(a.year));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'annual_archives');
    throw err;
  }
}

export async function loadArchivedYearFull(year: number, forceReload = false): Promise<AnnualArchiveLoadedData> {
  if (!forceReload && archivedYearFullCache.has(year)) {
    return archivedYearFullCache.get(year)!;
  }

  const yearStr = String(year);
  try {
    const [manifestSnap, chunksSnap] = await Promise.all([
      getDoc(doc(db, 'annual_archives', yearStr)),
      getDocs(collection(db, 'annual_archives', yearStr, 'modules')),
    ]);

    if (!manifestSnap.exists()) {
      throw new Error(`No existe un archivo guardado para el año ${year}.`);
    }

    const manifest = { ...(manifestSnap.data() as AnnualArchiveManifest), id: manifestSnap.id };
    const buckets: Record<AnnualArchiveModuleKey, any[]> = {
      campaigns: [],
      properties: [],
      contacts: [],
      tasks: [],
      minutes: [],
      shootings: [],
      team_output: [],
      payouts: [],
      single_client_orders: [],
      adCampaigns: [],
      weeklyReports: [],
      farmingLeads: [],
      leads: [],
      agency_contacts: [],
      notifications: [],
      activity_logs: [],
      followers: [],
      organic_follows: [],
      reference_context: [],
    };

    const sortedChunks = chunksSnap.docs
      .map((d) => d.data() as AnnualArchiveChunk)
      .sort((a, b) => (a.chunkIndex || 0) - (b.chunkIndex || 0));

    sortedChunks.forEach((chunk) => {
      if (chunk.moduleKey && Array.isArray(chunk.items) && buckets[chunk.moduleKey]) {
        buckets[chunk.moduleKey].push(...chunk.items);
      }
    });

    const loaded: AnnualArchiveLoadedData = {
      manifest,
      campaigns: buckets.campaigns as Campaign[],
      properties: buckets.properties as Property[],
      contacts: buckets.contacts as Contact[],
      tasks: buckets.tasks as Task[],
      minutes: buckets.minutes as MeetingMinute[],
      shootings: buckets.shootings as Shooting[],
      team_output: buckets.team_output as TeamOutput[],
      payouts: buckets.payouts as TeamPayout[],
      single_client_orders: buckets.single_client_orders as SingleClientOrder[],
      adCampaigns: buckets.adCampaigns as AdCampaign[],
      weeklyReports: buckets.weeklyReports as WeeklyReport[],
      farmingLeads: buckets.farmingLeads,
      leads: buckets.leads as LandingLead[],
      agency_contacts: buckets.agency_contacts as AgencyContact[],
      notifications: buckets.notifications as AppNotification[],
      activity_logs: buckets.activity_logs,
      followers: buckets.followers as Follower[],
      organic_follows: buckets.organic_follows as OrganicFollow[],
      referenceContext: (buckets.reference_context[0] as AnnualArchiveReferenceContext) || null,
    };

    archivedYearFullCache.set(year, loaded);
    return loaded;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `annual_archives/${yearStr}`);
    throw err;
  }
}

export async function loadPreviousYearAudienceOnly(
  year: number,
  forceReload = false
): Promise<{
  manifest: AnnualArchiveManifest | null;
  followers: Follower[];
  organicFollows: OrganicFollow[];
}> {
  if (!forceReload && previousYearAudienceCache.has(year)) {
    return previousYearAudienceCache.get(year)!;
  }

  const yearStr = String(year);
  try {
    const manifestSnap = await getDoc(doc(db, 'annual_archives', yearStr));
    if (!manifestSnap.exists()) {
      const emptyResult = { manifest: null, followers: [], organicFollows: [] };
      previousYearAudienceCache.set(year, emptyResult);
      return emptyResult;
    }

    const manifest = { ...(manifestSnap.data() as AnnualArchiveManifest), id: manifestSnap.id };
    const modulesQuery = query(
      collection(db, 'annual_archives', yearStr, 'modules'),
      where('moduleKey', 'in', ['followers', 'organic_follows'])
    );
    const chunksSnap = await getDocs(modulesQuery);

    const followers: Follower[] = [];
    const organicFollows: OrganicFollow[] = [];

    chunksSnap.docs
      .map((d) => d.data() as AnnualArchiveChunk)
      .sort((a, b) => (a.chunkIndex || 0) - (b.chunkIndex || 0))
      .forEach((chunk) => {
        if (chunk.moduleKey === 'followers' && Array.isArray(chunk.items)) {
          followers.push(...(chunk.items as Follower[]));
        } else if (chunk.moduleKey === 'organic_follows' && Array.isArray(chunk.items)) {
          organicFollows.push(...(chunk.items as OrganicFollow[]));
        }
      });

    const result = { manifest, followers, organicFollows };
    previousYearAudienceCache.set(year, result);
    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `annual_archives/${yearStr}/audience`);
    throw err;
  }
}

export interface ArchivedQ4PieceRef {
  uid: string;
  piece: CalendarContent;
  clientId: string;
  clientName: string;
  sprintId: string;
  sprintName: string;
  weekNumber: number;
}

export async function migrateArchivedQ4PiecesToActiveYear(params: {
  archivedYear: number;
  activeYear: number;
  selectedPieces: ArchivedQ4PieceRef[];
  targetQuarter: Quarter;
  targetSprintName: string;
  targetWeekNumber: number;
  resetStatusToPending: boolean;
  clients: Client[];
  actor: { id: string; name: string };
}): Promise<{ migratedCount: number; touchedCampaigns: number }> {
  const {
    archivedYear,
    activeYear,
    selectedPieces,
    targetQuarter,
    targetSprintName,
    targetWeekNumber,
    resetStatusToPending,
    clients,
    actor,
  } = params;

  if (selectedPieces.length === 0) {
    return { migratedCount: 0, touchedCampaigns: 0 };
  }

  // Group pieces by clientId
  const byClient = new Map<string, ArchivedQ4PieceRef[]>();
  selectedPieces.forEach((ref) => {
    const bucket = byClient.get(ref.clientId) || [];
    bucket.push(ref);
    byClient.set(ref.clientId, bucket);
  });

  // Read live active campaigns directly so we never overwrite anything added recently
  const activeSnap = await getDocs(collection(db, 'campaigns'));
  const activeCampaigns = activeSnap.docs.map((d) => ({ ...(d.data() as Campaign), id: d.id }));

  let migratedCount = 0;
  let touchedCampaigns = 0;
  const safeWeekNum = Math.min(4, Math.max(1, targetWeekNumber || 1));

  for (const [clientId, refs] of byClient.entries()) {
    const existingCamp = activeCampaigns.find(
      (c) => matchesCampaignQuarter(c, targetQuarter) && matchesCampaignClient(c, clientId, clients)
    );

    const clientObj = clients.find((c) => c.id === clientId);
    const clientName = clientObj?.fantasyName || clientObj?.name || refs[0]?.clientName || 'Cuenta';

    let targetCampaign: Campaign = existingCamp
      ? { ...existingCamp, sprints: [...(existingCamp.sprints || [])] }
      : {
          id: `camp_${clientId}_${targetQuarter}_${Date.now()}`,
          clientId,
          quarter: targetQuarter,
          name: `Plan ${targetQuarter} ${activeYear} — ${clientName}`,
          sprints: [],
        };

    const trimmedSprintName = targetSprintName.trim() || `Continuación Q4 ${archivedYear}`;
    let sprintIdx = targetCampaign.sprints.findIndex(
      (s) => (s.name || '').trim().toLowerCase() === trimmedSprintName.toLowerCase()
    );

    if (sprintIdx === -1) {
      const nextNum = targetCampaign.sprints.length + 1;
      const newSprint: CalendarSprint = {
        id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: trimmedSprintName,
        number: nextNum,
        goal: `Piezas continuadas desde Q4 ${archivedYear}`,
        status: 'Planificación',
        weeks: [1, 2, 3, 4].map((w) => ({ weekNumber: w, contents: [] })),
      };
      targetCampaign.sprints.push(newSprint);
      sprintIdx = targetCampaign.sprints.length - 1;
    }

    const sprint = {
      ...targetCampaign.sprints[sprintIdx],
      weeks: [...(targetCampaign.sprints[sprintIdx].weeks || [])],
    };

    if (sprint.weeks.length === 0) {
      sprint.weeks = [1, 2, 3, 4].map((w) => ({ weekNumber: w, contents: [] }));
    }

    let weekIdx = sprint.weeks.findIndex((w) => Number(w.weekNumber) === safeWeekNum);
    if (weekIdx === -1) {
      sprint.weeks.push({ weekNumber: safeWeekNum, contents: [] });
      weekIdx = sprint.weeks.length - 1;
    }

    const week = {
      ...sprint.weeks[weekIdx],
      contents: [...(sprint.weeks[weekIdx].contents || [])],
    };

    const nowIso = new Date().toISOString();
    for (const itemRef of refs) {
      const newId = `cont_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const clonedPiece: CalendarContent = {
        ...itemRef.piece,
        id: newId,
        clientId,
        status: resetStatusToPending ? 'Pendiente' : itemRef.piece.status,
        videoStatus: resetStatusToPending ? 'Pendiente' : itemRef.piece.videoStatus,
        coverStatus: resetStatusToPending ? 'Pendiente' : itemRef.piece.coverStatus,
        deliveryCompleted: resetStatusToPending ? false : itemRef.piece.deliveryCompleted,
        publishCompleted: resetStatusToPending ? false : itemRef.piece.publishCompleted,
        createdAt: nowIso,
        notes: [itemRef.piece.notes, `[Migrado desde Q4 ${archivedYear} · ${itemRef.sprintName}]`]
          .filter(Boolean)
          .join('\n'),
        statusHistory: [
          {
            status: resetStatusToPending ? 'Pendiente' : itemRef.piece.status,
            timestamp: nowIso,
          },
        ],
      };
      week.contents.push(clonedPiece);
      migratedCount += 1;
    }

    sprint.weeks[weekIdx] = week;
    targetCampaign.sprints[sprintIdx] = sprint;

    await setDoc(doc(db, 'campaigns', targetCampaign.id), cleanObject(targetCampaign));
    touchedCampaigns += 1;

    void logCalendarActivity(
      'CREATE',
      'campaign',
      targetCampaign.id,
      targetCampaign.name,
      {
        oldValue: `Q4 ${archivedYear}`,
        newValue: `${targetQuarter} ${activeYear}`,
        migratedCount: refs.length,
        clientName,
      },
      actor.id,
      actor.name,
      clientId
    );
  }

  invalidateFsCache('campaigns');
  return { migratedCount, touchedCampaigns };
}
