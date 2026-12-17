import { AppModule } from '../types';

const CHUNK_RELOAD_STORAGE_KEY = 'coach_os_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15000;

export function isDynamicImportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Loading chunk') ||
    msg.includes('ChunkLoadError')
  );
}

export async function retryDynamicImport<T>(loader: () => Promise<T>): Promise<T> {
  const delays = [250, 600];
  let lastError: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await loader();
    } catch (err) {
      lastError = err;
      if (!isDynamicImportError(err) || attempt === delays.length) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  }

  if (typeof window !== 'undefined' && isDynamicImportError(lastError)) {
    try {
      const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || '0');
      const now = Date.now();
      if (!lastReload || now - lastReload > CHUNK_RELOAD_COOLDOWN_MS) {
        sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
        window.location.reload();
        return new Promise<T>(() => {});
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
  }

  throw lastError;
}

export const moduleLoaders = {
  PrioridadesModule: () => retryDynamicImport(() => import('../components/PrioridadesModule').then((m) => ({ default: m.PrioridadesModule }))),
  HelpModule: () => retryDynamicImport(() => import('../components/HelpModule').then((m) => ({ default: m.HelpModule }))),
  GravityMapModule: () => retryDynamicImport(() => import('../components/GravityMapModule').then((m) => ({ default: m.GravityMapModule }))),
  CampaignDndProvider: () => retryDynamicImport(() => import('../components/CampaignDndProvider').then((m) => ({ default: m.CampaignDndProvider }))),
  FinancePasscodeGate: () => retryDynamicImport(() => import('../components/FinancePasscodeGate').then((m) => ({ default: m.FinancePasscodeGate }))),
  StatsPerformanceModals: () => retryDynamicImport(() => import('../components/StatsPerformanceModals').then((m) => ({ default: m.StatsPerformanceModals }))),
  PropertyModule: () => retryDynamicImport(() => import('../components/PropertyModule').then((m) => ({ default: m.PropertyModule }))),
  AdsModule: () => retryDynamicImport(() => import('../components/AdsModule').then((m) => ({ default: m.AdsModule }))),
  BrandModule: () => retryDynamicImport(() => import('../components/BrandModule').then((m) => ({ default: m.BrandModule }))),
  MetaPixelGuideModule: () => retryDynamicImport(() => import('../components/MetaPixelGuideModule').then((m) => ({ default: m.MetaPixelGuideModule }))),
  ContentModal: () => retryDynamicImport(() => import('../components/ContentModal').then((m) => ({ default: m.ContentModal }))),
  CRMModule: () => retryDynamicImport(() => import('../components/CRMModule').then((m) => ({ default: m.CRMModule }))),
  ContactFormModal: () => retryDynamicImport(() => import('../components/CRMModule').then((m) => ({ default: m.ContactFormModal }))),
  ContactCalendar: () => retryDynamicImport(() => import('../components/ContactCalendar').then((m) => ({ default: m.ContactCalendar }))),
  CommunityManagerModule: () => retryDynamicImport(() => import('../components/CommunityManagerModule').then((m) => ({ default: m.CommunityManagerModule }))),
  OrganicStatsModule: () => retryDynamicImport(() => import('../components/OrganicStatsModule').then((m) => ({ default: m.OrganicStatsModule }))),
  OrganicFollowUpModule: () => retryDynamicImport(() => import('../components/OrganicFollowUpModule').then((m) => ({ default: m.OrganicFollowUpModule }))),
  UserManagement: () => retryDynamicImport(() => import('../components/UserManagement').then((m) => ({ default: m.UserManagement }))),
  NotificationsModule: () => retryDynamicImport(() => import('../components/NotificationsModule').then((m) => ({ default: m.NotificationsModule }))),
  FilmmakerModule: () => retryDynamicImport(() => import('../components/FilmmakerModule').then((m) => ({ default: m.FilmmakerModule }))),
  FinanceModule: () => retryDynamicImport(() => import('../components/FinanceModule')),
  LandingModule: () => retryDynamicImport(() => import('../components/LandingModule')),
  PropertyLandingsModule: () => retryDynamicImport(() => import('../components/PropertyLandingsModule')),
  UserProfileModal: () => retryDynamicImport(() => import('../components/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))),
  AdminDashboardView: () => retryDynamicImport(() => import('../components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))),
  StatsOverviewView: () => retryDynamicImport(() => import('../components/StatsOverviewView').then((m) => ({ default: m.StatsOverviewView }))),
  ClientPlanView: () => retryDynamicImport(() => import('../components/ClientPlanView').then((m) => ({ default: m.ClientPlanView }))),
  ProfileView: () => retryDynamicImport(() => import('../components/ProfileView').then((m) => ({ default: m.ProfileView }))),
  CalendarStrategyView: () => retryDynamicImport(() => import('../components/CalendarStrategyView').then((m) => ({ default: m.CalendarStrategyView }))),
  PublisherView: () => retryDynamicImport(() => import('../components/ProductionWorkspaceView').then((m) => ({ default: m.PublisherView }))),
  ProductionQueueView: () => retryDynamicImport(() => import('../components/ProductionWorkspaceView').then((m) => ({ default: m.ProductionQueueView }))),
  WorkspaceModals: () => retryDynamicImport(() => import('../components/WorkspaceModals').then((m) => ({ default: m.WorkspaceModals }))),
  AuditoriaActividadModule: () => retryDynamicImport(() => import('../components/AuditoriaActividadModule').then((m) => ({ default: m.AuditoriaActividadModule }))),
  ClientesUnicosModule: () => retryDynamicImport(() => import('../components/ClientesUnicosModule').then((m) => ({ default: m.ClientesUnicosModule }))),
  DataMigrationModule: () => retryDynamicImport(() => import('../components/DataMigrationModule').then((m) => ({ default: m.DataMigrationModule }))),
  CelulasTrabajoModule: () => retryDynamicImport(() => import('../components/CelulasTrabajoModule').then((m) => ({ default: m.CelulasTrabajoModule }))),
  YearClosingModule: () => retryDynamicImport(() => import('../components/YearClosingModule').then((m) => ({ default: m.YearClosingModule }))),
  AnnualArchiveModule: () => retryDynamicImport(() => import('../components/AnnualArchiveModule').then((m) => ({ default: m.AnnualArchiveModule }))),
};

const preloadedKeys = new Set<string>();

function runPreload(key: string, loader: () => Promise<unknown>): void {
  if (preloadedKeys.has(key)) return;
  preloadedKeys.add(key);
  loader().catch(() => {
    preloadedKeys.delete(key);
  });
}

export function preloadModuleChunk(module: AppModule): void {
  switch (module) {
    case 'prioridades':
      runPreload('PrioridadesModule', moduleLoaders.PrioridadesModule);
      break;
    case 'notifications':
      runPreload('NotificationsModule', moduleLoaders.NotificationsModule);
      break;
    case 'calendar':
      runPreload('CampaignDndProvider', moduleLoaders.CampaignDndProvider);
      runPreload('CalendarStrategyView', moduleLoaders.CalendarStrategyView);
      break;
    case 'filmmaker':
      runPreload('FilmmakerModule', moduleLoaders.FilmmakerModule);
      break;
    case 'editor':
    case 'diseno':
      runPreload('CampaignDndProvider', moduleLoaders.CampaignDndProvider);
      runPreload('ProductionQueueView', moduleLoaders.ProductionQueueView);
      break;
    case 'publicador':
      runPreload('CampaignDndProvider', moduleLoaders.CampaignDndProvider);
      runPreload('PublisherView', moduleLoaders.PublisherView);
      break;
    case 'stats':
      runPreload('StatsOverviewView', moduleLoaders.StatsOverviewView);
      runPreload('StatsPerformanceModals', moduleLoaders.StatsPerformanceModals);
      break;
    case 'community_manager':
      runPreload('CommunityManagerModule', moduleLoaders.CommunityManagerModule);
      break;
    case 'estadisticas_organico':
      runPreload('OrganicStatsModule', moduleLoaders.OrganicStatsModule);
      break;
    case 'cercania':
      runPreload('GravityMapModule', moduleLoaders.GravityMapModule);
      break;
    case 'seguimiento_organico':
      runPreload('OrganicFollowUpModule', moduleLoaders.OrganicFollowUpModule);
      break;
    case 'properties':
      runPreload('PropertyModule', moduleLoaders.PropertyModule);
      break;
    case 'cliente':
      runPreload('ClientPlanView', moduleLoaders.ClientPlanView);
      break;
    case 'brand':
      runPreload('BrandModule', moduleLoaders.BrandModule);
      break;
    case 'anuncios':
      runPreload('AdsModule', moduleLoaders.AdsModule);
      break;
    case 'landing':
      runPreload('LandingModule', moduleLoaders.LandingModule);
      break;
    case 'property_landings':
      runPreload('PropertyLandingsModule', moduleLoaders.PropertyLandingsModule);
      break;
    case 'pixel_guide':
      runPreload('MetaPixelGuideModule', moduleLoaders.MetaPixelGuideModule);
      break;
    case 'crm':
      runPreload('CRMModule', moduleLoaders.CRMModule);
      break;
    case 'appointments':
      runPreload('ContactCalendar', moduleLoaders.ContactCalendar);
      break;
    case 'finance':
    case 'cobranzas':
    case 'liquidaciones_equipo':
    case 'dashboard_contable':
      runPreload('FinancePasscodeGate', moduleLoaders.FinancePasscodeGate);
      runPreload('FinanceModule', moduleLoaders.FinanceModule);
      break;
    case 'admin':
      runPreload('AdminDashboardView', moduleLoaders.AdminDashboardView);
      break;
    case 'users':
      runPreload('UserManagement', moduleLoaders.UserManagement);
      break;
    case 'profile':
      runPreload('ProfileView', moduleLoaders.ProfileView);
      break;
    case 'help':
      runPreload('HelpModule', moduleLoaders.HelpModule);
      break;
    case 'auditoria_actividad':
      runPreload('AuditoriaActividadModule', moduleLoaders.AuditoriaActividadModule);
      break;
    case 'clientes_unicos':
      runPreload('ClientesUnicosModule', moduleLoaders.ClientesUnicosModule);
      break;
    case 'migracion_trimestres':
      runPreload('DataMigrationModule', moduleLoaders.DataMigrationModule);
      break;
    case 'celulas_trabajo':
      runPreload('CelulasTrabajoModule', moduleLoaders.CelulasTrabajoModule);
      break;
    case 'cierre_anio':
      runPreload('YearClosingModule', moduleLoaders.YearClosingModule);
      break;
    case 'archivo_historico':
      runPreload('AnnualArchiveModule', moduleLoaders.AnnualArchiveModule);
      break;
    default:
      break;
  }
}

export function preloadGlobalModals(): void {
  runPreload('ContentModal', moduleLoaders.ContentModal);
  runPreload('WorkspaceModals', moduleLoaders.WorkspaceModals);
  runPreload('UserProfileModal', moduleLoaders.UserProfileModal);
}
