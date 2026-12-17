import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  HardDrive,
  Lock,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { AnnualArchiveManifest, AnnualArchiveSnapshot, QuarterSettings } from '../types';
import {
  collectYearClosingSnapshot,
  downloadArchiveBackupJson,
  executeYearCleanupAndRollover,
  listArchivedManifests,
  writeAnnualArchiveWithVerification,
} from '../lib/annualArchiveService';

interface YearClosingModuleProps {
  activeYear: number;
  quarterSettings: QuarterSettings;
  isAdmin: boolean;
  currentUser: { id: string; name: string };
  onYearRolloverComplete: (nextQuarterSettings: QuarterSettings) => Promise<void> | void;
  onNavigateToArchive?: () => void;
}

type WizardStep = 1 | 2 | 3 | 4;

export const YearClosingModule: React.FC<YearClosingModuleProps> = ({
  activeYear,
  quarterSettings,
  isAdmin,
  currentUser,
  onYearRolloverComplete,
  onNavigateToArchive,
}) => {
  const nextYear = activeYear + 1;

  const [step, setStep] = useState<WizardStep>(1);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState('');
  const [snapshot, setSnapshot] = useState<AnnualArchiveSnapshot | null>(null);
  const [existingArchiveForYear, setExistingArchiveForYear] = useState<AnnualArchiveManifest | null>(null);

  // Configurable option for Audience & Organic
  const [archiveAndResetAudience, setArchiveAndResetAudience] = useState<boolean>(true);

  // Step 2: Backup & Verification state
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [backupProgress, setBackupProgress] = useState<{ percent: number; label: string }>({
    percent: 0,
    label: '',
  });
  const [verifiedManifest, setVerifiedManifest] = useState<AnnualArchiveManifest | null>(null);
  const [jsonDownloadedFile, setJsonDownloadedFile] = useState<string | null>(null);

  // Step 3: Cleanup & Rollover state
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [isClosingYear, setIsClosingYear] = useState(false);
  const [closingProgress, setClosingProgress] = useState<{ percent: number; label: string }>({
    percent: 0,
    label: '',
  });
  const [closingResult, setClosingResult] = useState<{
    deletedRecordsCount: number;
    nextYear: number;
  } | null>(null);

  const handleAnalyzeSnapshot = async () => {
    setIsAnalyzing(true);
    setAnalysisProgress('Consultando colecciones actuales en Firebase...');
    try {
      const [snap, manifests] = await Promise.all([
        collectYearClosingSnapshot(activeYear, (msg) => setAnalysisProgress(msg)),
        listArchivedManifests().catch(() => [] as AnnualArchiveManifest[]),
      ]);
      const match = manifests.find((m) => Number(m.year) === activeYear) || null;
      setExistingArchiveForYear(match);
      setSnapshot(snap);
      setVerifiedManifest(null);
      setJsonDownloadedFile(null);
      setConfirmPhrase('');
      setStep(1);
      toast.success(`Análisis de ${activeYear} completado. No se modificó ningún dato.`);
    } catch (err) {
      console.error('Error analyzing snapshot:', err);
      toast.error('No se pudo analizar el estado de la base de datos.');
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress('');
    }
  };

  const archiveRows = useMemo(() => {
    if (!snapshot) return [];
    const rows = [
      { key: 'campaigns', label: 'Campañas Q1–Q4 (Sprints y Piezas)', count: snapshot.campaigns.length },
      {
        key: 'properties_closed',
        label: 'Propiedades Vendidas / Fuera de comercialización',
        count: snapshot.closedPropertyIdsToDelete.length,
        note: `De ${snapshot.properties.length} totales (${snapshot.activePropertyIdsKept.length} activas siguen vivas)`,
      },
      { key: 'tasks', label: 'Tareas & Prioridades', count: snapshot.tasks.length },
      { key: 'minutes', label: 'Minutas de Reunión', count: snapshot.minutes.length },
      { key: 'shootings', label: 'Rodajes & Producciones', count: snapshot.shootings.length },
      { key: 'team_output', label: 'Entregas de Equipo', count: snapshot.team_output.length },
      { key: 'payouts', label: 'Liquidaciones de Equipo', count: snapshot.payouts.length },
      { key: 'single_client_orders', label: 'Pedidos Clientes Únicos', count: snapshot.single_client_orders.length },
      { key: 'adCampaigns', label: 'Ads & Campañas', count: snapshot.adCampaigns.length },
      { key: 'weeklyReports', label: 'Reportes Semanales Ads', count: snapshot.weeklyReports.length },
      { key: 'farmingLeads', label: 'Farming Leads', count: snapshot.farmingLeads.length },
      { key: 'leads', label: 'Leads de Landings', count: snapshot.leads.length },
      { key: 'agency_contacts', label: 'Consultas de Agencia', count: snapshot.agency_contacts.length },
      { key: 'notifications', label: 'Notificaciones', count: snapshot.notifications.length },
      { key: 'activity_logs', label: 'Auditoría de Actividad', count: snapshot.activity_logs.length },
      {
        key: 'followers',
        label: 'Audiencia & Cercanía (Followers)',
        count: snapshot.followers.length,
        note: archiveAndResetAudience
          ? 'Se archiva y se limpia la base operativa para el nuevo año'
          : 'Se archiva copia histórica y se mantiene en la base activa',
      },
      {
        key: 'organic_follows',
        label: 'Seguimiento Orgánico',
        count: snapshot.organic_follows.length,
        note: archiveAndResetAudience
          ? 'Se archiva y se limpia para iniciar el ciclo nuevo en 0'
          : 'Se archiva copia histórica y se mantiene en la base activa',
      },
    ];
    return rows;
  }, [snapshot, archiveAndResetAudience]);

  const totalToArchiveCount = useMemo(
    () => archiveRows.reduce((sum, r) => sum + r.count, 0),
    [archiveRows]
  );

  const handleBackupToFirestore = async () => {
    if (!snapshot || !isAdmin) return;
    setIsBackingUp(true);
    setBackupProgress({ percent: 5, label: 'Iniciando respaldo en repositorio frío...' });
    try {
      const manifest = await writeAnnualArchiveWithVerification(
        snapshot,
        currentUser,
        { archiveAndResetAudience },
        (prog) => setBackupProgress(prog)
      );
      setVerifiedManifest(manifest);
      toast.success(`Archivo anual ${activeYear} guardado y verificado en Firebase.`);
    } catch (err) {
      console.error('Error backing up annual archive:', err);
      toast.error(err instanceof Error ? err.message : 'Error al respaldar el archivo anual.');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleDownloadJson = () => {
    if (!snapshot) return;
    try {
      const filename = downloadArchiveBackupJson(snapshot);
      setJsonDownloadedFile(filename);
      toast.success(`Respaldo descargado: ${filename}`);
    } catch (err) {
      console.error('Error downloading JSON backup:', err);
      toast.error('No se pudo generar el archivo JSON.');
    }
  };

  const expectedPhrase = `CERRAR ${activeYear}`;
  const isPhraseValid = confirmPhrase.trim().toUpperCase() === expectedPhrase;
  const canProceedToCleanup = Boolean(verifiedManifest && jsonDownloadedFile && isAdmin);

  const handleExecuteClosing = async () => {
    if (!snapshot || !canProceedToCleanup || !isPhraseValid) return;
    setIsClosingYear(true);
    setClosingProgress({ percent: 5, label: 'Verificando integridad final...' });
    try {
      const result = await executeYearCleanupAndRollover(
        snapshot,
        quarterSettings,
        { archiveAndResetAudience },
        (prog) => setClosingProgress(prog)
      );
      setClosingResult({
        deletedRecordsCount: result.deletedRecordsCount,
        nextYear: result.nextQuarterSettings.activeYear || nextYear,
      });
      await onYearRolloverComplete(result.nextQuarterSettings);
      setStep(4);
      toast.success(`Cierre de ${activeYear} completado. Bienvenido al ciclo ${nextYear}.`);
    } catch (err) {
      console.error('Error executing year closing:', err);
      toast.error(err instanceof Error ? err.message : 'Error al ejecutar el cierre anual.');
    } finally {
      setIsClosingYear(false);
    }
  };

  const formatBytes = (bytes?: number) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
            <Archive size={22} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#0F172A]">
                Asistente de Cierre de Año
              </h1>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 tabular-nums whitespace-nowrap">
                Ciclo actual: {activeYear} → {nextYear}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Archiva la operación del año cerrado en almacenamiento frío (0 lecturas en el uso diario), descarga respaldo JSON y reinicia el nuevo año en limpio.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAnalyzeSnapshot}
          disabled={isAnalyzing || isBackingUp || isClosingYear}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-blue-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          {isAnalyzing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
          <span>{snapshot ? `Re-analizar ${activeYear}` : `Analizar Año ${activeYear}`}</span>
        </button>
      </div>

      {/* Role Guard Notice */}
      {!isAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center gap-3 text-amber-900 text-xs sm:text-sm">
          <Lock size={18} className="shrink-0 text-amber-600" />
          <span>
            Estás en modo solo lectura. Solo un usuario <strong>Administrador</strong> puede ejecutar el respaldo y limpieza de cierre anual.
          </span>
        </div>
      )}

      {/* Horizontal Stepper */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { num: 1 as WizardStep, title: '1. Vista Previa & Reglas', desc: 'Conteos exactos y activos protegidos' },
            { num: 2 as WizardStep, title: '2. Respaldo Obligatorio', desc: 'Archivo Firebase + Descarga .JSON' },
            { num: 3 as WizardStep, title: `3. Cierre e Inicio ${nextYear}`, desc: 'Limpieza controlada y nuevo Q1–Q4' },
          ].map((item) => {
            const active = step === item.num;
            const completed = step > item.num;
            const clickable =
              snapshot &&
              !isBackingUp &&
              !isClosingYear &&
              (item.num === 1 ||
                (item.num === 2 && Boolean(snapshot)) ||
                (item.num === 3 && canProceedToCleanup));

            return (
              <button
                key={item.num}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && setStep(item.num)}
                className={`text-left p-3.5 rounded-xl border transition-all flex items-center gap-3 ${
                  active
                    ? 'border-blue-600 bg-blue-50/60'
                    : completed
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : 'border-slate-200 bg-slate-50/50 opacity-75'
                } ${clickable ? 'cursor-pointer hover:border-blue-400' : 'cursor-default'}`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                    completed
                      ? 'bg-emerald-600 text-white'
                      : active
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {completed ? <CheckCircle2 size={16} /> : item.num}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0F172A] truncate">{item.title}</div>
                  <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty Initial State (0 reads until user clicks Analyze) */}
      {!snapshot && (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-700 mx-auto flex items-center justify-center">
            <Database size={26} />
          </div>
          <div className="max-w-lg mx-auto space-y-2">
            <h2 className="text-lg font-black text-[#0F172A]">
              Listo para preparar el cierre de {activeYear} cuando finalice el año
            </h2>
            <p className="text-sm text-slate-500">
              Por seguridad y ahorro de lecturas, este asistente no consulta la base hasta que presiones{' '}
              <strong>Analizar Año {activeYear}</strong>. Analizar es 100% seguro y no borra ni modifica nada.
            </p>
          </div>
          {isAnalyzing && (
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-4 py-2 rounded-lg">
              <Loader2 size={14} className="animate-spin" />
              <span>{analysisProgress}</span>
            </div>
          )}
          <div>
            <button
              type="button"
              onClick={handleAnalyzeSnapshot}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              {isAnalyzing ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              <span>Analizar Registros de {activeYear} (Solo Vista Previa)</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 1: Preview & Retention Rules */}
      {snapshot && step === 1 && (
        <div className="space-y-6">
          {existingArchiveForYear && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-900">
              <ShieldAlert size={18} className="shrink-0 text-amber-600 mt-0.5" />
              <div>
                Ya existe un archivo guardado para <strong>{activeYear}</strong> (estado:{' '}
                <span className="font-bold uppercase">{existingArchiveForYear.status}</span>, actualizado el{' '}
                {new Date(existingArchiveForYear.closedAt).toLocaleString()}). Si ejecutas el Paso 2 se actualizará con los datos vigentes.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Preserved Structural Assets */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    Intactos en {nextYear}
                  </span>
                  <h3 className="text-base font-black text-[#0F172A]">Se Conserva Siempre Activo</h3>
                </div>
                <ShieldCheck size={20} className="text-emerald-600 shrink-0" />
              </div>

              <div className="space-y-2.5">
                {[
                  { label: 'Marcas y Cuentas de Clientes', value: snapshot.preservedSummary.clientsCount },
                  { label: 'Usuarios, Roles y Permisos', value: snapshot.preservedSummary.usersCount },
                  {
                    label: 'Propiedades Activas (Por Ingresar, Prelisting, Producido, Reservado)',
                    value: snapshot.preservedSummary.activePropertiesKeptCount,
                    highlight: true,
                  },
                  {
                    label: 'Todos los Contactos del CRM (100% preservados)',
                    value: snapshot.preservedSummary.crmContactsPreservedCount,
                    highlight: true,
                  },
                  { label: 'Acuerdos Comerciales & Tarifarios', value: snapshot.preservedSummary.agreementsCount + snapshot.preservedSummary.servicesCount },
                  { label: 'Células de Trabajo', value: snapshot.preservedSummary.workCellsCount },
                ].map((row) => (
                  <div
                    key={row.label}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${
                      row.highlight
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <span className="text-xs font-semibold text-slate-700">{row.label}</span>
                    <span className="text-sm font-black text-[#0F172A] tabular-nums shrink-0">{row.value}</span>
                  </div>
                ))}
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
                  Además permanecen intactos: <strong>ADN de Marca</strong>, <strong>Landings & Pilares SEO públicas</strong>,{' '}
                  <strong>Tarifario público</strong> y <strong>Configuración base</strong>.
                </div>
              </div>

              {/* Audience Retention Choice */}
              <div className="pt-2 border-t border-slate-100">
                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer hover:border-blue-300 transition-colors">
                  <input
                    type="checkbox"
                    checked={archiveAndResetAudience}
                    onChange={(e) => setArchiveAndResetAudience(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-[#0F172A]">
                      Archivar y reiniciar Audiencia & Seguimiento Orgánico ({activeYear})
                    </div>
                    <p className="text-slate-500 mt-0.5">
                      Guarda el historial completo ({snapshot.followers.length} seguidores y {snapshot.organic_follows.length} seguimientos) para consultarlo por mes o general desde el botón "Ver año anterior", y limpia las tablas activas para iniciar {nextYear} en 0.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* Archived & Cleaned Modules */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                      Repositorio annual_archives/{activeYear}
                    </span>
                    <h3 className="text-base font-black text-[#0F172A]">Registros a Archivar y Limpiar</h3>
                  </div>
                  <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-slate-100 text-[#0F172A] tabular-nums">
                    {totalToArchiveCount.toLocaleString()} registros
                  </span>
                </div>

                <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto pr-1">
                  {archiveRows.map((row) => (
                    <div key={row.key} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800">{row.label}</div>
                        {row.note && <div className="text-[11px] text-slate-500">{row.note}</div>}
                      </div>
                      <span className="text-xs font-black text-[#0F172A] bg-slate-100 px-2.5 py-1 rounded-md tabular-nums shrink-0">
                        {row.count.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[11px] text-slate-500">
                  Propiedades activas y contactos CRM también se incluyen como copia de lectura en el archivo histórico sin borrarse de la app.
                </p>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  disabled={!isAdmin}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <span>Continuar al Respaldo</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Mandatory Firebase Backup + JSON Download */}
      {snapshot && step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 2A: Firestore Cold Archive */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Paso 2A · Obligatorio</span>
                <h3 className="text-lg font-black text-[#0F172A] mt-0.5">
                  Guardar y Verificar Archivo en Firebase
                </h3>
              </div>
              <HardDrive size={22} className={verifiedManifest ? 'text-emerald-600' : 'text-slate-400'} />
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Los datos se dividen automáticamente en paquetes menores a 450 KB dentro de{' '}
              <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">annual_archives/{activeYear}</code> y luego se verifica desde el servidor que el conteo coincida al 100%.
            </p>

            {(isBackingUp || verifiedManifest) && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-700">
                    {verifiedManifest ? `Verificado (${verifiedManifest.totalChunks || 0} paquetes)` : backupProgress.label}
                  </span>
                  <span className="text-[#0F172A] tabular-nums">
                    {verifiedManifest ? '100%' : `${backupProgress.percent}%`}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      verifiedManifest ? 'bg-emerald-600' : 'bg-blue-600'
                    }`}
                    style={{ width: `${verifiedManifest ? 100 : backupProgress.percent}%` }}
                  />
                </div>
                {verifiedManifest && (
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-emerald-700 font-semibold pt-1">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 size={13} /> Integridad verificada
                    </span>
                    <span className="tabular-nums">Tamaño total: {formatBytes(verifiedManifest.totalBytes)}</span>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleBackupToFirestore}
              disabled={isBackingUp || !isAdmin}
              className={`w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                verifiedManifest
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-[#0F172A] hover:bg-blue-700 text-white'
              }`}
            >
              {isBackingUp ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Archivando y verificando...</span>
                </>
              ) : verifiedManifest ? (
                <>
                  <CheckCircle2 size={15} />
                  <span>Archivo {activeYear} Verificado (Volver a generar si deseas)</span>
                </>
              ) : (
                <>
                  <Database size={15} />
                  <span>Guardar y Verificar Archivo {activeYear}</span>
                </>
              )}
            </button>
          </div>

          {/* 2B: Local JSON Safety Backup */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Paso 2B · Obligatorio</span>
                  <h3 className="text-lg font-black text-[#0F172A] mt-0.5">
                    Descargar Copia de Seguridad (.JSON)
                  </h3>
                </div>
                <FileJson size={22} className={jsonDownloadedFile ? 'text-emerald-600' : 'text-slate-400'} />
              </div>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Descarga un respaldo completo offline en tu computadora antes de habilitar el borrado de datos operativos de {activeYear}.
              </p>

              {jsonDownloadedFile && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
                  <span className="truncate font-semibold">Descargado: {jsonDownloadedFile}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleDownloadJson}
                className="w-full py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download size={15} />
                <span>{jsonDownloadedFile ? 'Descargar .JSON nuevamente' : `Descargar respaldo-anual-${activeYear}.json`}</span>
              </button>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={isBackingUp}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                disabled={!canProceedToCleanup || isBackingUp}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>Ir al Cierre Final</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Final Confirmation & Rollover */}
      {snapshot && step === 3 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 max-w-3xl mx-auto space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert size={24} />
            </div>
            <div>
              <h3 className="text-lg font-black text-[#0F172A]">
                Confirmar Limpieza de {activeYear} e Inicio de {nextYear}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                El archivo histórico de {activeYear} ya está verificado en Firebase y descargaste tu copia JSON. Al confirmar:
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                <Trash2 size={14} className="text-rose-600" /> Limpieza de colecciones activas
              </div>
              <p className="text-slate-600">
                Se limpian campañas, tareas, minutas, rodajes, pagos/liquidaciones, pedidos únicos, ads, logs, notificaciones y propiedades vendidas/baja.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
              <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                <Calendar size={14} className="text-emerald-700" /> Activación del Año {nextYear}
              </div>
              <p className="text-emerald-800">
                El Año Activo pasa a <strong>{nextYear}</strong>, el Q de entrada vuelve a <strong>Q1</strong> y el Cronograma Maestro se actualiza a {nextYear}-01-01 / {nextYear}-12-31. Todos los contactos CRM y propiedades activas siguen intactos.
              </p>
            </div>
          </div>

          {isClosingYear && (
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-blue-900">
                <span className="flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" /> {closingProgress.label}
                </span>
                <span className="tabular-nums">{closingProgress.percent}%</span>
              </div>
              <div className="w-full h-2 bg-blue-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${closingProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#0F172A]">
              Para habilitar el botón final, escribe exactamente:{' '}
              <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-rose-700">{expectedPhrase}</span>
            </label>
            <input
              type="text"
              value={confirmPhrase}
              onChange={(e) => setConfirmPhrase(e.target.value)}
              disabled={isClosingYear}
              placeholder={expectedPhrase}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 font-mono text-sm font-bold text-[#0F172A] outline-none focus:border-rose-500"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(2)}
              disabled={isClosingYear}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Volver al Paso 2
            </button>

            <button
              type="button"
              onClick={handleExecuteClosing}
              disabled={!isPhraseValid || !canProceedToCleanup || isClosingYear}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isClosingYear ? <Loader2 size={15} className="animate-spin" /> : <Archive size={15} />}
              <span>Ejecutar Cierre de {activeYear} e Iniciar {nextYear}</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Completed Summary */}
      {step === 4 && closingResult && (
        <div className="bg-white border border-emerald-200 rounded-2xl p-8 max-w-2xl mx-auto text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center">
            <CheckCircle2 size={32} />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-black text-[#0F172A]">
              Ciclo {closingResult.nextYear} Activado
            </h2>
            <p className="text-sm text-slate-600">
              Se limpiaron <strong className="tabular-nums">{closingResult.deletedRecordsCount.toLocaleString()}</strong> registros operativos del año anterior. Tu aplicación ahora arranca liviana y con 0 lecturas en historial pasado.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {onNavigateToArchive && (
              <button
                type="button"
                onClick={onNavigateToArchive}
                className="px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Ir a Archivo Histórico Anual (y migrar piezas de Q4 si deseas)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
