import { AppModule } from '../types';

export const moduleLoaders = {
  PrioridadesModule: () => import('../components/PrioridadesModule').then((m) => ({ default: m.PrioridadesModule })),
  HelpModule: () => import('../components/HelpModule').then((m) => ({ default: m.HelpModule })),
  GravityMapModule: () => import('../components/GravityMapModule').then((m) => ({ default: m.GravityMapModule })),
  CampaignDndProvider: () => import('../components/CampaignDndProvider').then((m) => ({ default: m.CampaignDndProvider })),
  FinancePasscodeGate: () => import('../components/FinancePasscodeGate').then((m) => ({ default: m.FinancePasscodeGate })),
  StatsPerformanceModals: () => import('../components/StatsPerformanceModals').then((m) => ({ default: m.StatsPerformanceModals })),
  PropertyModule: () => import('../components/PropertyModule').then((m) => ({ default: m.PropertyModule })),
  AdsModule: () => import('../components/AdsModule').then((m) => ({ default: m.AdsModule })),
  BrandModule: () => import('../components/BrandModule').then((m) => ({ default: m.BrandModule })),
  MetaPixelGuideModule: () => import('../components/MetaPixelGuideModule').then((m) => ({ default: m.MetaPixelGuideModule })),
  ContentModal: () => import('../components/ContentModal').then((m) => ({ default: m.ContentModal })),
  CRMModule: () => import('../components/CRMModule').then((m) => ({ default: m.CRMModule })),
  ContactFormModal: () => import('../components/CRMModule').then((m) => ({ default: m.ContactFormModal })),
  ContactCalendar: () => import('../components/ContactCalendar').then((m) => ({ default: m.ContactCalendar })),
  CommunityManagerModule: () => import('../components/CommunityManagerModule').then((m) => ({ default: m.CommunityManagerModule })),
  OrganicStatsModule: () => import('../components/OrganicStatsModule').then((m) => ({ default: m.OrganicStatsModule })),
  OrganicFollowUpModule: () => import('../components/OrganicFollowUpModule').then((m) => ({ default: m.OrganicFollowUpModule })),
  UserManagement: () => import('../components/UserManagement').then((m) => ({ default: m.UserManagement })),
  NotificationsModule: () => import('../components/NotificationsModule').then((m) => ({ default: m.NotificationsModule })),
  FilmmakerModule: () => import('../components/FilmmakerModule').then((m) => ({ default: m.FilmmakerModule })),
  FinanceModule: () => import('../components/FinanceModule'),
  LandingModule: () => import('../components/LandingModule'),
  PropertyLandingsModule: () => import('../components/PropertyLandingsModule'),
  UserProfileModal: () => import('../components/UserProfileModal').then((m) => ({ default: m.UserProfileModal })),
  AdminDashboardView: () => import('../components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView })),
  StatsOverviewView: () => import('../components/StatsOverviewView').then((m) => ({ default: m.StatsOverviewView })),
  ClientPlanView: () => import('../components/ClientPlanView').then((m) => ({ default: m.ClientPlanView })),
  ProfileView: () => import('../components/ProfileView').then((m) => ({ default: m.ProfileView })),
  CalendarStrategyView: () => import('../components/CalendarStrategyView').then((m) => ({ default: m.CalendarStrategyView })),
  PublisherView: () => import('../components/ProductionWorkspaceView').then((m) => ({ default: m.PublisherView })),
  ProductionQueueView: () => import('../components/ProductionWorkspaceView').then((m) => ({ default: m.ProductionQueueView })),
  WorkspaceModals: () => import('../components/WorkspaceModals').then((m) => ({ default: m.WorkspaceModals })),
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
    default:
      break;
  }
}

export function preloadGlobalModals(): void {
  runPreload('ContentModal', moduleLoaders.ContentModal);
  runPreload('WorkspaceModals', moduleLoaders.WorkspaceModals);
  runPreload('UserProfileModal', moduleLoaders.UserProfileModal);
}
