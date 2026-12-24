import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Activity,
  Archive,
  ArrowRightLeft,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Compass,
  CreditCard,
  Film,
  FolderArchive,
  Globe,
  HelpCircle,
  Home,
  Layers,
  Layout,
  LogOut,
  Menu,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Send,
  Shield,
  ShoppingBag,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  User as UserIcon,
  Users,
  Video,
  X,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';

import { auth, db, ensureFirestoreOnline, firebaseDatabaseId, firebaseProjectId } from './services/firebase';
import {
  clearAllFsCaches,
  FS_TTL_LISTS,
  FS_TTL_MEDIUM,
  FS_TTL_OPERATIONAL,
  FS_TTL_SHORT,
  FS_TTL_STATIC,
  getDocSmart,
  getDocsSmart,
  invalidateFsCache,
  readCachedBatch,
  writeFsCache,
} from './services/firestoreCache';
import { googleCalendarService } from './services/googleCalendarService';
import {
  AgencyContact,
  AgentLandingPage,
  AppModule,
  AppNotification,
  CalendarContent,
  CalendarSprint,
  Campaign,
  CampaignStatus,
  Client,
  ClientAgreement,
  Contact,
  ContentComment,
  ContentFormat,
  ContentMetrics,
  CustomRole,
  ElementValue,
  FinancialService,
  Follower,
  InteractionType,
  LandingLead,
  NeighborhoodPillarPage,
  OrganicFollow,
  Property,
  PropertyLandingPage,
  Quarter,
  QuarterSettings,
  Shooting,
  SingleClientOrder,
  StoryItem,
  Task,
  TeamOutput,
  TeamPayout,
  User,
  WorkCell,
} from './types';
import { logCalendarActivity } from './lib/activityLogger';
import { parseCalendarFallback } from './lib/calendarImport';
import {
  countCampaignContents,
  deduplicateSprintsList,
  matchesCampaignClient,
  matchesCampaignQuarter,
  mergeDuplicateCampaigns,
} from './lib/campaignUtils';
import { handleFirestoreError, OperationType } from './lib/firestoreErrors';
import { moduleLoaders, preloadGlobalModals, preloadModuleChunk, retryDynamicImport } from './lib/modulePreloaders';
import {
  buildLandingLeadSystemAlerts,
  buildPropertySystemAlerts,
  createAndNotify,
  createNotificationOnce,
  getAudienceLoadedNotification,
  getPropertyCreatedNotification,
  getWeeklyFollowCompletedNotification,
  isSystemAlertComment,
  parseTimestamp,
} from './lib/notificationService';
import {
  broadcastPushNotification,
  showDeviceNotification,
  syncExistingPushSubscription,
} from './lib/pushService';
import { findPublicNeighborhoodPillar, findPublicPropertyLanding } from './lib/propertyLandingsService';
import { getPathForModule, resolveModuleFromPath } from './lib/routes';
import {
  applyAgentLandingSeoToDocument,
  applyPropertySeoToDocument,
  restoreDefaultDocumentSeo,
} from './lib/seoUtils';
import Logo from './components/ui/Logo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AuthPortal } from './components/AuthPortal';

const AgencyWebApp = lazy(() => retryDynamicImport(() => import('./agency-web/AgencyWebApp')));
const PublicServiceOrderView = lazy(() =>
  retryDynamicImport(() => import('./components/PublicServiceOrderView').then((m) => ({ default: m.PublicServiceOrderView })))
);
const PublicLandingView = lazy(() => retryDynamicImport(() => import('./components/PublicLandingView')));
const PropertyShowcase = lazy(() => retryDynamicImport(() => import('./components/PropertyShowcase')));
const NeighborhoodPillarPublicView = lazy(() => retryDynamicImport(() => import('./components/NeighborhoodPillarPublicView')));

const PrioridadesModule = lazy(moduleLoaders.PrioridadesModule);
const HelpModule = lazy(moduleLoaders.HelpModule);
const GravityMapModule = lazy(moduleLoaders.GravityMapModule);
const CampaignDndProvider = lazy(moduleLoaders.CampaignDndProvider);
const FinancePasscodeGate = lazy(moduleLoaders.FinancePasscodeGate);
const StatsPerformanceModals = lazy(moduleLoaders.StatsPerformanceModals);
const PropertyModule = lazy(moduleLoaders.PropertyModule);
const AdsModule = lazy(moduleLoaders.AdsModule);
const BrandModule = lazy(moduleLoaders.BrandModule);
const MetaPixelGuideModule = lazy(moduleLoaders.MetaPixelGuideModule);
const ContentModal = lazy(moduleLoaders.ContentModal);
const CRMModule = lazy(moduleLoaders.CRMModule);
const ContactCalendar = lazy(moduleLoaders.ContactCalendar);
const CommunityManagerModule = lazy(moduleLoaders.CommunityManagerModule);
const OrganicStatsModule = lazy(moduleLoaders.OrganicStatsModule);
const OrganicFollowUpModule = lazy(moduleLoaders.OrganicFollowUpModule);
const UserManagement = lazy(moduleLoaders.UserManagement);
const NotificationsModule = lazy(moduleLoaders.NotificationsModule);
const FilmmakerModule = lazy(moduleLoaders.FilmmakerModule);
const FinanceModule = lazy(moduleLoaders.FinanceModule);
const LandingModule = lazy(moduleLoaders.LandingModule);
const PropertyLandingsModule = lazy(moduleLoaders.PropertyLandingsModule);
const UserProfileModal = lazy(moduleLoaders.UserProfileModal);
const AdminDashboardView = lazy(moduleLoaders.AdminDashboardView);
const StatsOverviewView = lazy(moduleLoaders.StatsOverviewView);
const ClientPlanView = lazy(moduleLoaders.ClientPlanView);
const ProfileView = lazy(moduleLoaders.ProfileView);
const CalendarStrategyView = lazy(moduleLoaders.CalendarStrategyView);
const PublisherView = lazy(moduleLoaders.PublisherView);
const ProductionQueueView = lazy(moduleLoaders.ProductionQueueView);
const WorkspaceModals = lazy(moduleLoaders.WorkspaceModals);
const AuditoriaActividadModule = lazy(moduleLoaders.AuditoriaActividadModule);
const ClientesUnicosModule = lazy(moduleLoaders.ClientesUnicosModule);
const DataMigrationModule = lazy(moduleLoaders.DataMigrationModule);
const CelulasTrabajoModule = lazy(moduleLoaders.CelulasTrabajoModule);
const YearClosingModule = lazy(moduleLoaders.YearClosingModule);
const AnnualArchiveModule = lazy(moduleLoaders.AnnualArchiveModule);
const ContactFormModal = lazy(moduleLoaders.ContactFormModal);
const CalendarTemplateModal = lazy(() =>
  retryDynamicImport(() => import('./components/CalendarTemplateModal').then((m) => ({ default: m.CalendarTemplateModal })))
);

const DEFAULT_QUARTER_SETTINGS: QuarterSettings = {
  activeYear: 2026,
  Q1: { start: '2026-01-01', end: '2026-03-31' },
  Q2: { start: '2026-04-01', end: '2026-06-30' },
  Q3: { start: '2026-07-01', end: '2026-09-30' },
  Q4: { start: '2026-10-01', end: '2026-12-31' },
  defaultQuarter: 'Q2',
};

const DEFAULT_ROLE_PERMISSIONS: Record<string, AppModule[]> = {
  admin: [
    'prioridades',
    'notifications',
    'calendar',
    'filmmaker',
    'editor',
    'diseno',
    'publicador',
    'stats',
    'community_manager',
    'seguimiento_organico',
    'cercania',
    'estadisticas_organico',
    'properties',
    'cliente',
    'brand',
    'anuncios',
    'landing',
    'property_landings',
    'pixel_guide',
    'crm',
    'appointments',
    'clientes_unicos',
    'cobranzas',
    'liquidaciones_equipo',
    'dashboard_contable',
    'finance',
    'admin',
    'celulas_trabajo',
    'migracion_trimestres',
    'auditoria_actividad',
    'cierre_anio',
    'archivo_historico',
    'users',
    'profile',
    'help',
  ],
  administrativo: [
    'prioridades',
    'notifications',
    'calendar',
    'properties',
    'clientes_unicos',
    'cobranzas',
    'liquidaciones_equipo',
    'dashboard_contable',
    'finance',
    'admin',
    'celulas_trabajo',
    'migracion_trimestres',
    'auditoria_actividad',
    'cierre_anio',
    'archivo_historico',
    'users',
    'profile',
    'help',
  ],
  director: [
    'prioridades',
    'notifications',
    'calendar',
    'filmmaker',
    'editor',
    'diseno',
    'publicador',
    'stats',
    'community_manager',
    'seguimiento_organico',
    'cercania',
    'estadisticas_organico',
    'properties',
    'cliente',
    'brand',
    'anuncios',
    'landing',
    'property_landings',
    'pixel_guide',
    'crm',
    'appointments',
    'clientes_unicos',
    'cobranzas',
    'liquidaciones_equipo',
    'dashboard_contable',
    'finance',
    'celulas_trabajo',
    'auditoria_actividad',
    'archivo_historico',
    'profile',
    'help',
  ],
  asistente: [
    'prioridades',
    'notifications',
    'calendar',
    'properties',
    'crm',
    'appointments',
    'clientes_unicos',
    'brand',
    'profile',
    'help',
  ],
  editor: ['prioridades', 'notifications', 'editor', 'calendar', 'brand', 'profile', 'help'],
  designer: ['prioridades', 'notifications', 'diseno', 'calendar', 'brand', 'profile', 'help'],
  cm: [
    'prioridades',
    'notifications',
    'publicador',
    'calendar',
    'stats',
    'community_manager',
    'seguimiento_organico',
    'cercania',
    'estadisticas_organico',
    'brand',
    'profile',
    'help',
  ],
  filmmaker: ['prioridades', 'notifications', 'filmmaker', 'calendar', 'properties', 'brand', 'profile', 'help'],
  client: [
    'notifications',
    'cliente',
    'stats',
    'properties',
    'brand',
    'anuncios',
    'crm',
    'appointments',
    'landing',
    'property_landings',
    'profile',
    'help',
  ],
};

function getCurrentQuarterFromDate(): Quarter {
  const m = new Date().getMonth();
  if (m <= 2) return 'Q1';
  if (m <= 5) return 'Q2';
  if (m <= 8) return 'Q3';
  return 'Q4';
}

function getAllMonthsList(): string[] {
  return [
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
}

function sanitizePublicServicePayload(service: FinancialService) {
  return {
    id: service.id,
    name: service.name || 'Servicio',
    price: Number(service.price ?? service.basePrice ?? 0),
    description: service.description || '',
    isPublicActive: service.isPublicActive !== false,
    updatedAt: new Date().toISOString(),
  };
}

function cleanFirestoreData<T>(value: T): T {
  if (value === undefined) return null as T;
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => cleanFirestoreData(item)) as unknown as T;
  }
  const cleaned: Record<string, unknown> = {};
  Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
    if (v !== undefined) {
      cleaned[k] = cleanFirestoreData(v);
    }
  });
  return cleaned as T;
}

const FullscreenSpinner: React.FC<{ label?: string }> = ({ label = 'Cargando módulo...' }) => (
  <div className="min-h-[45vh] flex flex-col items-center justify-center gap-3 text-slate-500">
    <div className="w-8 h-8 border-2 border-slate-200 border-t-[#0F172A] rounded-full animate-spin" />
    <p className="text-xs font-bold uppercase tracking-widest">{label}</p>
  </div>
);

type PublicRouteState =
  | { kind: 'none' }
  | { kind: 'service_order' }
  | { kind: 'agency_web' }
  | { kind: 'login' }
  | { kind: 'property'; property: PropertyLandingPage }
  | { kind: 'pillar'; pillar: NeighborhoodPillarPage; properties: PropertyLandingPage[] }
  | { kind: 'agent_landing'; landing: Partial<AgentLandingPage> };

const AGENCY_PUBLIC_PATHS = new Set([
  '/',
  '/servicios',
  '/servicios-de-la-agencia',
  '/productos',
  '/precios',
  '/blog',
]);

export function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [publicRoute, setPublicRoute] = useState<PublicRouteState>({ kind: 'none' });
  const [resolvingPublicRoute, setResolvingPublicRoute] = useState<boolean>(true);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [resetPasswordCode, setResetPasswordCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'resetPassword' ? params.get('oobCode') : null;
  });

  const [pendingDeepLinkCardId, setPendingDeepLinkCardId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const m = window.location.pathname.match(/^\/tarjeta\/([^/]+)/i);
    if (m?.[1]) return decodeURIComponent(m[1]);
    return new URLSearchParams(window.location.search).get('tarjeta');
  });

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState<AppModule>(() => {
    const resolved = resolveModuleFromPath();
    return resolved || 'prioridades';
  });
  const [financeInitialTab, setFinanceInitialTab] = useState<'gantt' | 'team_gantt' | 'dashboard' | 'billing' | 'payouts' | 'services'>('gantt');
  const [financeUnlocked, setFinanceUnlocked] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('finance_unlocked') === 'true';
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };
  const [isClientPickerOpen, setIsClientPickerOpen] = useState(false);
  const [isSelectingQuickAccess, setIsSelectingQuickAccess] = useState(false);
  const [quickAccessTab, setQuickAccessTab] = useState<AppModule | null>(() => {
    if (typeof window === 'undefined') return 'calendar';
    return (localStorage.getItem('ec_quick_access_tab') as AppModule) || 'calendar';
  });
  const [isUserProfileOpen, setIsUserProfileOpen] = useState(false);
  const [isCalendarConnecting, setIsCalendarConnecting] = useState(false);
  const [refreshingData, setRefreshingData] = useState(false);
  const [loadingShell, setLoadingShell] = useState(false);
  const [realtimeReady, setRealtimeReady] = useState(false);

  // Core app collections state
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [customRoles, setCustomRoles] = useState<CustomRole[]>([]);
  const [rolePermissions, setRolePermissions] = useState<Record<string, AppModule[]>>(DEFAULT_ROLE_PERMISSIONS);
  const [quarterSettings, setQuarterSettings] = useState<QuarterSettings>(DEFAULT_QUARTER_SETTINGS);
  const activeYear = Number(quarterSettings.activeYear) || 2026;
  const [activeQuarter, setActiveQuarter] = useState<Quarter>(() => {
    if (typeof window === 'undefined') return getCurrentQuarterFromDate();
    return (localStorage.getItem('ec_active_quarter') as Quarter) || getCurrentQuarterFromDate();
  });

  const [allClients, setAllClients] = useState<Client[]>([]);
  const [activeClientId, setActiveClientId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('ec_active_client_id') || null;
  });

  const [allCampaigns, setAllCampaigns] = useState<Campaign[]>([]);
  const [allProperties, setAllProperties] = useState<Property[]>([]);
  const [allContacts, setAllContacts] = useState<Contact[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [allShootings, setAllShootings] = useState<Shooting[]>([]);
  const [allFollowers, setAllFollowers] = useState<Follower[]>([]);
  const [allOrganicFollows, setAllOrganicFollows] = useState<OrganicFollow[]>([]);
  const [allNotifications, setAllNotifications] = useState<AppNotification[]>([]);
  const [allLeads, setAllLeads] = useState<LandingLead[]>([]);
  const [allAgencyContacts, setAllAgencyContacts] = useState<AgencyContact[]>([]);
  const audienceNotifiedClientsRef = useRef<Set<string>>(new Set());
  const weeklyFollowNotifiedRef = useRef<Set<string>>(new Set());

  // Finance & Clientes Únicos collections
  const [allServices, setAllServices] = useState<FinancialService[]>([]);
  const [allAgreements, setAllAgreements] = useState<ClientAgreement[]>([]);
  const [allTeamOutputs, setAllTeamOutputs] = useState<TeamOutput[]>([]);
  const [allPayouts, setAllPayouts] = useState<TeamPayout[]>([]);
  const [allElementValues, setAllElementValues] = useState<ElementValue[]>([]);
  const [allSingleClientOrders, setAllSingleClientOrders] = useState<SingleClientOrder[]>([]);
  const [allWorkCells, setAllWorkCells] = useState<WorkCell[]>([]);

  // Content & calendar workspace state
  const [selectedContent, setSelectedContent] = useState<CalendarContent | null>(null);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    sprintId: string;
    weekNumber: number;
    contentId: string;
  } | null>(null);
  const [addingToWeek, setAddingToWeek] = useState<{ sprintId: string; weekNumber: number } | null>(null);
  const [deleteSprintConfirmation, setDeleteSprintConfirmation] = useState<string | null>(null);
  const [selectedStorySprint, setSelectedStorySprint] = useState<string | null>(null);
  const [collapsedSprints, setCollapsedSprints] = useState<string[]>([]);
  const [calendarViewMode, setCalendarViewMode] = useState<'weeks' | 'calendar' | 'kanban'>('weeks');
  const [calendarSearchQuery, setCalendarSearchQuery] = useState('');
  const [productionViewMode, setProductionViewMode] = useState<'list' | 'kanban'>('list');
  const [productionStatusFilter, setProductionStatusFilter] = useState('all');
  const [productionFormatFilter, setProductionFormatFilter] = useState('all');

  // Stats modals state
  const [isRankingModalOpen, setIsRankingModalOpen] = useState(false);
  const [isPerformanceModalOpen, setIsPerformanceModalOpen] = useState(false);
  const [isStoriesRankingModalOpen, setIsStoriesRankingModalOpen] = useState(false);
  const [isStoriesPerformanceModalOpen, setIsStoriesPerformanceModalOpen] = useState(false);
  const [isStoriesImportModalOpen, setIsStoriesImportModalOpen] = useState(false);

  // CRM / Property deep-link state
  const [selectedContactModal, setSelectedContactModal] = useState<Contact | null>(null);
  const [focusedPropertyId, setFocusedPropertyId] = useState<string | null>(null);
  const [focusedContactId, setFocusedContactId] = useState<string | null>(null);

  const syncedPublicServicesSessionRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const seenCommentKeysRef = useRef<Set<string>>(new Set());
  const seenLeadIdsRef = useRef<Set<string>>(new Set());
  const seenAgencyContactIdsRef = useRef<Set<string>>(new Set());
  const notifiedEventsSessionRef = useRef<Set<string>>(new Set());
  const allClientsRef = useRef<Client[]>([]);
  allClientsRef.current = allClients;
  const allCampaignsRef = useRef<Campaign[]>([]);
  allCampaignsRef.current = allCampaigns;
  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;
  const activeTabRef = useRef<AppModule>(activeTab);
  activeTabRef.current = activeTab;
  const loadedUserIdRef = useRef<string | null>(null);
  const financeLoadedForUserRef = useRef<string | null>(null);
  const financeRefreshInFlightRef = useRef(false);

  // Listen to browser navigation events
  useEffect(() => {
    const onPopState = () => {
      const nextPath = window.location.pathname;
      setPathname(nextPath);
      const resolvedMod = resolveModuleFromPath(nextPath);
      if (resolvedMod) {
        setActiveTab(resolvedMod);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Resolve public standalone routes
  useEffect(() => {
    let cancelled = false;
    const raw = pathname || '/';
    const normalized = raw.toLowerCase().replace(/\/+$/, '') || '/';

    if (normalized === '/pedir-servicios' || normalized === '/contratar') {
      setPublicRoute({ kind: 'service_order' });
      setResolvingPublicRoute(false);
      document.title = 'Contratar Servicios a Demanda · Estudio Coach';
      return;
    }

    if (normalized === '/login') {
      setPublicRoute({ kind: 'login' });
      setResolvingPublicRoute(false);
      return;
    }

    const propMatch = raw.match(/^\/propiedades?\/([^/]+)/i);
    if (propMatch?.[1]) {
      setResolvingPublicRoute(true);
      findPublicPropertyLanding(decodeURIComponent(propMatch[1]))
        .then((prop) => {
          if (cancelled) return;
          if (prop) {
            applyPropertySeoToDocument(prop);
            setPublicRoute({ kind: 'property', property: prop });
          } else {
            setPublicRoute({ kind: 'agency_web' });
          }
          setResolvingPublicRoute(false);
        })
        .catch(() => {
          if (!cancelled) {
            setPublicRoute({ kind: 'agency_web' });
            setResolvingPublicRoute(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    if (normalized.startsWith('/casas-en-venta-en-')) {
      const slug = normalized.replace(/^\/+/, '');
      setResolvingPublicRoute(true);
      findPublicNeighborhoodPillar(slug)
        .then((result) => {
          if (cancelled) return;
          if (result) {
            setPublicRoute({
              kind: 'pillar',
              pillar: result.pillar,
              properties: result.properties,
            });
          } else {
            setPublicRoute({ kind: 'agency_web' });
          }
          setResolvingPublicRoute(false);
        })
        .catch(() => {
          if (!cancelled) {
            setPublicRoute({ kind: 'agency_web' });
            setResolvingPublicRoute(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    const landingMatch = raw.match(/^\/landing\/([^/]+)/i);
    if (landingMatch?.[1]) {
      const slug = decodeURIComponent(landingMatch[1]);
      setResolvingPublicRoute(true);
      getDocs(query(collection(db, 'landings'), where('slug', '==', slug), limit(1)))
        .then((snap) => {
          if (cancelled) return;
          if (!snap.empty) {
            const landingData = { ...(snap.docs[0].data() as AgentLandingPage), id: snap.docs[0].id };
            applyAgentLandingSeoToDocument(landingData);
            setPublicRoute({ kind: 'agent_landing', landing: landingData });
          } else {
            setPublicRoute({ kind: 'agency_web' });
          }
          setResolvingPublicRoute(false);
        })
        .catch(() => {
          if (!cancelled) {
            setPublicRoute({ kind: 'agency_web' });
            setResolvingPublicRoute(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    if (AGENCY_PUBLIC_PATHS.has(normalized)) {
      restoreDefaultDocumentSeo();
      setPublicRoute({ kind: 'agency_web' });
      setResolvingPublicRoute(false);
      return;
    }

    // Internal module or unknown slug: check if it matches an internal module
    const resolvedMod = resolveModuleFromPath(raw);
    if (resolvedMod || normalized.startsWith('/tarjeta/')) {
      setPublicRoute({ kind: 'none' });
      setResolvingPublicRoute(false);
      return;
    }

    // Fallback: check custom root agent landing slug e.g. /nombre-asesor
    const rootSlug = normalized.replace(/^\/+/, '');
    if (rootSlug && !rootSlug.includes('/')) {
      setResolvingPublicRoute(true);
      getDocs(query(collection(db, 'landings'), where('slug', '==', rootSlug), limit(1)))
        .then((snap) => {
          if (cancelled) return;
          if (!snap.empty) {
            const landingData = { ...(snap.docs[0].data() as AgentLandingPage), id: snap.docs[0].id };
            applyAgentLandingSeoToDocument(landingData);
            setPublicRoute({ kind: 'agent_landing', landing: landingData });
          } else {
            setPublicRoute({ kind: 'none' });
          }
          setResolvingPublicRoute(false);
        })
        .catch(() => {
          if (!cancelled) {
            setPublicRoute({ kind: 'none' });
            setResolvingPublicRoute(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    setPublicRoute({ kind: 'none' });
    setResolvingPublicRoute(false);
    return undefined;
  }, [pathname]);

  // Helper: sync sanitized public_services collection without exposing cost
  const syncPublicServiceToFirestore = useCallback(async (service: FinancialService) => {
    try {
      const payload = sanitizePublicServicePayload(service);
      await setDoc(doc(db, 'public_services', service.id), payload);
      invalidateFsCache('public_services');
    } catch (err) {
      console.warn('Could not sync public_services doc:', err);
    }
  }, []);

  // Firebase Auth listener & resilient profile hydration
  useEffect(() => {
    setPersistence(auth, browserLocalPersistence).catch(() => {});

    const readCachedUser = (uid: string): User | null => {
      try {
        const raw = localStorage.getItem(`ec_auth_user_${uid}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as User;
        return parsed?.id ? parsed : null;
      } catch {
        return null;
      }
    };

    const writeCachedUser = (userObj: User) => {
      try {
        localStorage.setItem(`ec_auth_user_${userObj.id}`, JSON.stringify(userObj));
      } catch {
        // Ignore storage quota errors
      }
    };

    const parseRestValue = (val: any): any => {
      if (!val || typeof val !== 'object') return val;
      if ('stringValue' in val) return val.stringValue;
      if ('integerValue' in val) return Number(val.integerValue);
      if ('doubleValue' in val) return Number(val.doubleValue);
      if ('booleanValue' in val) return Boolean(val.booleanValue);
      if ('nullValue' in val) return null;
      if ('timestampValue' in val) return val.timestampValue;
      if ('arrayValue' in val) return (val.arrayValue?.values || []).map(parseRestValue);
      if ('mapValue' in val) {
        const out: Record<string, any> = {};
        const fields = val.mapValue?.fields || {};
        Object.keys(fields).forEach((k) => {
          out[k] = parseRestValue(fields[k]);
        });
        return out;
      }
      return null;
    };

    const fetchUserViaRest = async (fbUser: { uid: string; getIdToken: () => Promise<string> }): Promise<User | null> => {
      try {
        const token = await fbUser.getIdToken();
        const url = `https://firestore.googleapis.com/v1/projects/${firebaseProjectId}/databases/${firebaseDatabaseId}/documents/users/${encodeURIComponent(fbUser.uid)}`;
        const resp = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(6000),
        });
        if (!resp.ok) return null;
        const docJson: any = await resp.json();
        const fields = docJson?.fields;
        if (!fields) return null;
        const parsed: Record<string, any> = {};
        Object.keys(fields).forEach((k) => {
          parsed[k] = parseRestValue(fields[k]);
        });
        return { ...(parsed as User), id: parsed.id || fbUser.uid };
      } catch {
        return null;
      }
    };

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        loadedUserIdRef.current = null;
        financeLoadedForUserRef.current = null;
        setRealtimeReady(false);
        setLoadingShell(false);
        setAuthUser(null);
        setAuthReady(true);
        return;
      }

      const cachedProfile = readCachedUser(fbUser.uid);
      const emailLower = (fbUser.email || '').toLowerCase();
      const isPrimaryAdminEmail = emailLower === 'administracion@estudiocoach.com';

      // Hydrate immediately from cached profile so returning users don't wait on network
      if (cachedProfile) {
        setAuthUser(cachedProfile);
        setAuthReady(true);
      }

      try {
        const uidDocRef = doc(db, 'users', fbUser.uid);
        let profile: User | null = null;

        try {
          profile = await getDocSmart<User>(uidDocRef, `user_profile_${fbUser.uid}`, {
            ttlMs: FS_TTL_SHORT,
          });
        } catch (firstErr: any) {
          const msg = String(firstErr?.message || '');
          if (msg.includes('offline') || msg.includes('unavailable')) {
            await ensureFirestoreOnline();
            try {
              const snap = await getDoc(uidDocRef);
              profile = snap.exists() ? ({ ...(snap.data() as User), id: snap.id } as User) : null;
            } catch {
              profile = await fetchUserViaRest(fbUser);
            }
          } else {
            throw firstErr;
          }
        }

        // Pre-created user lookup by email
        if (!profile && fbUser.email) {
          const allUsersSnap = await getDocs(collection(db, 'users'));
          const matchedDoc = allUsersSnap.docs.find(
            (d) => ((d.data() as User).email || '').toLowerCase() === emailLower
          );

          if (matchedDoc) {
            const matchedData = matchedDoc.data() as User;
            const nextRole = matchedData.role || (isPrimaryAdminEmail ? 'admin' : 'editor');

            // Only non-privileged users can self-create their UID doc directly under security rules,
            // while primary admin or admins can migrate any role.
            if (isPrimaryAdminEmail || !['admin', 'administrativo', 'director'].includes(nextRole)) {
              const migratedUser: User = {
                ...matchedData,
                id: fbUser.uid,
                name: matchedData.name || fbUser.displayName || fbUser.email.split('@')[0],
                email: fbUser.email,
                role: nextRole,
                avatar: matchedData.avatar || fbUser.photoURL || '',
              };
              await setDoc(uidDocRef, cleanFirestoreData(migratedUser));
              invalidateFsCache(['users', `user_profile_${fbUser.uid}`]);
              if (matchedDoc.id !== fbUser.uid) {
                try {
                  await deleteDoc(doc(db, 'users', matchedDoc.id));
                } catch {
                  // Ignore if not permitted
                }
              }
              profile = migratedUser;
            } else {
              profile = { ...matchedData, id: matchedDoc.id };
            }
          }
        }

        // First-time fallback profile creation
        if (!profile) {
          const fallbackUser: User = {
            id: fbUser.uid,
            name: cachedProfile?.name || fbUser.displayName || fbUser.email?.split('@')[0] || 'Usuario',
            email: fbUser.email || cachedProfile?.email || '',
            role: isPrimaryAdminEmail ? 'admin' : cachedProfile?.role || 'editor',
            avatar: cachedProfile?.avatar || fbUser.photoURL || '',
          };
          try {
            await setDoc(uidDocRef, cleanFirestoreData(fallbackUser));
            invalidateFsCache(['users', `user_profile_${fbUser.uid}`]);
          } catch (persistErr) {
            console.warn('Could not persist initial user profile:', persistErr);
          }
          profile = fallbackUser;
        }

        writeCachedUser(profile);
        if (!cachedProfile || JSON.stringify(cachedProfile) !== JSON.stringify(profile)) {
          setAuthUser(profile);
        }
        setLoginError('');
      } catch (err) {
        if (!cachedProfile) {
          console.warn('Using offline auth profile fallback due to Firestore connectivity issue:', err);
          const offlineUser: User = {
            id: fbUser.uid,
            name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Usuario',
            email: fbUser.email || '',
            role: isPrimaryAdminEmail ? 'admin' : 'editor',
            avatar: fbUser.photoURL || '',
          };
          setAuthUser(offlineUser);
        }
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  const isPrimaryAdmin =
    (authUser?.email || '').toLowerCase() === 'administracion@estudiocoach.com';
  const isAdmin = isPrimaryAdmin || authUser?.role === 'admin' || authUser?.role === 'administrativo';
  const isDirector = isAdmin || authUser?.role === 'director';
  const isEditor = authUser?.role === 'editor';
  const isDesigner = authUser?.role === 'designer';
  const isPublisher = authUser?.role === 'cm';
  const isClient = authUser?.role === 'client';
  const isFinanceStaff =
    isPrimaryAdmin ||
    ['admin', 'administrativo', 'director'].includes((authUser?.role || '').toLowerCase());
  const isInternalStaff = Boolean(authUser && authUser.role !== 'client');

  const allowedModules = useMemo<AppModule[]>(() => {
    if (!authUser) return [];
    if (isAdmin) return DEFAULT_ROLE_PERMISSIONS.admin;
    if (authUser.allowedModules && authUser.allowedModules.length > 0) {
      return authUser.allowedModules;
    }
    const custom = customRoles.find((r) => r.id === authUser.role);
    if (custom?.permissions?.length) return custom.permissions;
    return rolePermissions[authUser.role] || DEFAULT_ROLE_PERMISSIONS[authUser.role] || ['prioridades', 'profile', 'help'];
  }, [authUser, isAdmin, customRoles, rolePermissions]);

  const canAccessClientesUnicos = isFinanceStaff || allowedModules.includes('clientes_unicos');
  const canAccessCobranzas =
    isFinanceStaff || allowedModules.includes('cobranzas') || allowedModules.includes('finance');
  const canAccessLiquidacionesEquipo =
    isFinanceStaff || allowedModules.includes('liquidaciones_equipo') || allowedModules.includes('finance');
  const canAccessDashboardContable =
    isFinanceStaff || allowedModules.includes('dashboard_contable') || allowedModules.includes('finance');
  const canAccessFinance =
    canAccessCobranzas || canAccessLiquidacionesEquipo || canAccessDashboardContable;

  // Persist selected tab & route sync when authenticated inside app
  const handleTabSelect = useCallback(
    (tab: AppModule, opts?: { replace?: boolean }) => {
      setActiveTab(tab);
      setIsSidebarOpen(false);
      preloadModuleChunk(tab);
      if (typeof window !== 'undefined' && publicRoute.kind === 'none') {
        const targetPath = getPathForModule(tab);
        if (window.location.pathname !== targetPath) {
          if (opts?.replace) {
            window.history.replaceState({}, '', targetPath);
          } else {
            window.history.pushState({}, '', targetPath);
          }
          setPathname(targetPath);
        }
      }
    },
    [publicRoute.kind]
  );

  const applySettingsDocs = useCallback((settingsData: Array<any>) => {
    const rolePermDoc = settingsData.find((d) => d.id === 'role_permissions' || d.id === 'permissions');
    if (rolePermDoc) {
      const mergedPerms: Record<string, AppModule[]> = { ...DEFAULT_ROLE_PERMISSIONS };
      Object.entries(rolePermDoc).forEach(([k, v]) => {
        if (k !== 'id' && Array.isArray(v)) {
          if (k === 'admin') {
            mergedPerms[k] = DEFAULT_ROLE_PERMISSIONS.admin;
          } else {
            const list = [...(v as AppModule[])];
            if (
              list.includes('finance') &&
              !list.includes('cobranzas') &&
              !list.includes('liquidaciones_equipo') &&
              !list.includes('dashboard_contable')
            ) {
              list.push('cobranzas', 'liquidaciones_equipo', 'dashboard_contable');
            }
            if (list.length > 0 && !list.includes('profile')) {
              list.push('profile');
            }
            mergedPerms[k] = Array.from(new Set(list));
          }
        }
      });
      setRolePermissions(mergedPerms);
    }

    const quarterDoc = settingsData.find((d) => d.id === 'quarters');
    if (quarterDoc) {
      setQuarterSettings((prev) => ({
        ...prev,
        ...quarterDoc,
      }));
    }
  }, []);

  const loadFinanceCollections = useCallback(
    async (forceRefresh = false) => {
      if (!authUser || (!isFinanceStaff && !canAccessClientesUnicos && !canAccessFinance)) return;
      if (financeRefreshInFlightRef.current) return;
      financeRefreshInFlightRef.current = true;

      try {
        const safeGet = async <T extends object>(
          colName: string,
          cacheKey: string,
          ttlMs: number
        ): Promise<Array<T & { id: string }>> => {
          try {
            return await getDocsSmart<T>(collection(db, colName), cacheKey, {
              ttlMs,
              forceRefresh,
            });
          } catch (err) {
            console.warn(`Failed reading collection [${colName}]:`, err);
            return [];
          }
        };

        const [servicesData, ordersData, agreementsData, payoutsData] = await Promise.all([
          safeGet<FinancialService>('services', 'services', FS_TTL_STATIC),
          safeGet<SingleClientOrder>('single_client_orders', 'single_client_orders', FS_TTL_OPERATIONAL),
          isFinanceStaff ? safeGet<ClientAgreement>('agreements', 'agreements', FS_TTL_OPERATIONAL) : Promise.resolve([]),
          isFinanceStaff ? safeGet<TeamPayout>('payouts', 'payouts', FS_TTL_OPERATIONAL) : Promise.resolve([]),
        ]);

        setAllServices(servicesData);
        setAllSingleClientOrders(ordersData);
        setAllAgreements(agreementsData);
        setAllPayouts(payoutsData);
        financeLoadedForUserRef.current = authUser.id;

        // Sync sanitized public_services in background at most once per 24h so it never blocks startup
        if (isFinanceStaff && !syncedPublicServicesSessionRef.current && servicesData.length > 0) {
          syncedPublicServicesSessionRef.current = true;
          const lastSyncAt = Number(localStorage.getItem('ec_public_services_synced_at') || '0');
          const dayMs = 24 * 60 * 60 * 1000;
          if (forceRefresh || Date.now() - lastSyncAt > dayMs) {
            window.setTimeout(async () => {
              try {
                const pubSnap = await getDocs(collection(db, 'public_services'));
                const existingPubMap = new Map(pubSnap.docs.map((d) => [d.id, d.data()]));
                await Promise.all(
                  servicesData
                    .filter((srv) => {
                      const pub = existingPubMap.get(srv.id) as Record<string, unknown> | undefined;
                      const expectedPrice = Number(srv.price ?? srv.basePrice ?? 0);
                      return (
                        !pub ||
                        pub.name !== srv.name ||
                        Number(pub.price ?? 0) !== expectedPrice ||
                        (pub.description || '') !== (srv.description || '') ||
                        (pub.isPublicActive !== false) !== (srv.isPublicActive !== false)
                      );
                    })
                    .map((srv) => syncPublicServiceToFirestore(srv))
                );
                localStorage.setItem('ec_public_services_synced_at', String(Date.now()));
              } catch {
                // Ignore silent background sync failure
              }
            }, 5000);
          }
        }
      } finally {
        financeRefreshInFlightRef.current = false;
      }
    },
    [authUser, canAccessClientesUnicos, canAccessFinance, isFinanceStaff, syncPublicServiceToFirestore]
  );

  // Load workspace data progressively:
  // Step 0: instant single-transaction IndexedDB hydration (stale-while-revalidate)
  // Step 1: priority shell (users, clients, roles, settings) — unblocked by heavy collections or live streams
  // Step 2: operational core + active module's needed data (realtime listeners also attach now)
  // Step 3: deferred secondary/directory collections & finance in background
  const loadWorkspaceData = useCallback(
    async (forceRefresh = false) => {
      const currentAuth = authUserRef.current;
      if (!currentAuth) return;

      const userIsAdmin =
        (currentAuth.email || '').toLowerCase() === 'administracion@estudiocoach.com' ||
        currentAuth.role === 'admin' ||
        currentAuth.role === 'administrativo';
      const userIsInternal = currentAuth.role !== 'client';
      const userIsFinance =
        (currentAuth.email || '').toLowerCase() === 'administracion@estudiocoach.com' ||
        ['admin', 'administrativo', 'director'].includes((currentAuth.role || '').toLowerCase());

      if (forceRefresh) {
        setRefreshingData(true);
        clearAllFsCaches();
        await ensureFirestoreOnline();
      } else if (allClientsRef.current.length === 0) {
        setLoadingShell(true);
      }

      const safeGet = async <T extends object>(
        colName: string,
        cacheKey: string,
        ttlMs: number
      ): Promise<Array<T & { id: string }>> => {
        try {
          return await getDocsSmart<T>(collection(db, colName), cacheKey, {
            ttlMs,
            forceRefresh,
          });
        } catch (err) {
          console.warn(`Failed reading collection [${colName}]:`, err);
          return [];
        }
      };

      try {
        // Step 0: Single-transaction IndexedDB hydration for instant first paint on repeat visits
        if (!forceRefresh) {
          try {
            const cacheKeys = [
              'users',
              'clients',
              'roles',
              'settings',
              'campaigns',
              'properties',
              'contacts',
              'tasks',
              'shootings',
              'notifications',
              ...(userIsInternal
                ? ['followers', 'organic_follows', 'leads', 'element_values', 'team_output', 'work_cells']
                : []),
              ...(userIsAdmin ? ['agency_contacts'] : []),
              'services',
              'single_client_orders',
              ...(userIsFinance ? ['agreements', 'payouts'] : []),
            ];
            const cached = await readCachedBatch(cacheKeys);
            const pick = <T,>(k: string): T[] | null => {
              const entry = cached[k];
              if (!entry) return null;
              return entry.empty ? [] : Array.isArray(entry.data) ? (entry.data as T[]) : null;
            };

            const cachedUsers = pick<User>('users');
            const cachedClients = pick<Client>('clients');
            const cachedRoles = pick<CustomRole>('roles');
            const cachedSettings = pick<any>('settings');
            const cachedCampaigns = pick<Campaign>('campaigns');
            const cachedProperties = pick<Property>('properties');
            const cachedContacts = pick<Contact>('contacts');
            const cachedTasks = pick<Task>('tasks');
            const cachedShootings = pick<Shooting>('shootings');
            const cachedNotifs = pick<AppNotification>('notifications');
            const cachedFollowers = pick<Follower>('followers');
            const cachedOrganic = pick<OrganicFollow>('organic_follows');
            const cachedLeads = pick<LandingLead>('leads');
            const cachedAgency = pick<AgencyContact>('agency_contacts');
            const cachedElemVals = pick<ElementValue>('element_values');
            const cachedOutputs = pick<TeamOutput>('team_output');
            const cachedWorkCells = pick<WorkCell>('work_cells');
            const cachedServices = pick<FinancialService>('services');
            const cachedOrders = pick<SingleClientOrder>('single_client_orders');
            const cachedAgreements = pick<ClientAgreement>('agreements');
            const cachedPayouts = pick<TeamPayout>('payouts');

            if (cachedUsers) setAllUsers(cachedUsers);
            if (cachedClients) setAllClients(cachedClients);
            if (cachedRoles) setCustomRoles(cachedRoles);
            if (cachedSettings) applySettingsDocs(cachedSettings);
            if (cachedCampaigns) setAllCampaigns(mergeDuplicateCampaigns(cachedCampaigns, cachedClients || []));
            if (cachedProperties) setAllProperties(cachedProperties);
            if (cachedContacts) setAllContacts(cachedContacts);
            if (cachedTasks) setAllTasks(cachedTasks);
            if (cachedShootings) setAllShootings(cachedShootings);
            if (cachedNotifs) setAllNotifications(cachedNotifs);
            if (cachedFollowers) setAllFollowers(cachedFollowers);
            if (cachedOrganic) setAllOrganicFollows(cachedOrganic);
            if (cachedLeads) setAllLeads(cachedLeads);
            if (cachedAgency) setAllAgencyContacts(cachedAgency);
            if (cachedElemVals) setAllElementValues(cachedElemVals);
            if (cachedOutputs) setAllTeamOutputs(cachedOutputs);
            if (cachedWorkCells) setAllWorkCells(cachedWorkCells);
            if (cachedServices) setAllServices(cachedServices);
            if (cachedOrders) setAllSingleClientOrders(cachedOrders);
            if (cachedAgreements) setAllAgreements(cachedAgreements);
            if (cachedPayouts) setAllPayouts(cachedPayouts);

            if (cachedClients && cachedClients.length > 0) {
              setLoadingShell(false);
            }
          } catch {
            // Non-fatal: proceed to network fetch
          }
        }

        // Step 1: Priority shell (tiny collections, zero contention with heavy lists or onSnapshot streams)
        const [usersData, clientsData, rolesData, settingsData] = await Promise.all([
          safeGet<User>('users', 'users', FS_TTL_SHORT),
          safeGet<Client>('clients', 'clients', FS_TTL_STATIC),
          safeGet<CustomRole>('roles', 'roles', FS_TTL_STATIC),
          safeGet<any>('settings', 'settings', FS_TTL_STATIC),
        ]);

        setAllUsers(usersData);
        setAllClients(clientsData);
        setCustomRoles(rolesData);
        applySettingsDocs(settingsData);
        setLoadingShell(false);
        // Release realtime listeners only after shell data arrives so they don't starve users/clients
        setRealtimeReady(true);

        // Step 2: Operational wave (+ prioritize whichever collection the active tab needs right now)
        const tab = activeTabRef.current;
        const needsContactsNow = tab === 'crm' || tab === 'appointments' || tab === 'anuncios';
        const needsFollowersNow = tab === 'cercania';
        const needsOrganicNow = tab === 'estadisticas_organico' || tab === 'seguimiento_organico';
        const needsWorkCellsNow = tab === 'celulas_trabajo';
        const needsFinanceNow =
          tab === 'finance' ||
          tab === 'cobranzas' ||
          tab === 'liquidaciones_equipo' ||
          tab === 'dashboard_contable' ||
          tab === 'clientes_unicos';

        const wave2Tasks: Promise<void>[] = [
          safeGet<Property>('properties', 'properties', FS_TTL_OPERATIONAL).then((d) => setAllProperties(d)),
          safeGet<Task>('tasks', 'tasks', FS_TTL_OPERATIONAL).then((d) => setAllTasks(d)),
          safeGet<Shooting>('shootings', 'shootings', FS_TTL_OPERATIONAL).then((d) => setAllShootings(d)),
        ];

        // On forceRefresh, explicitly re-fetch the realtime-backed collections too
        if (forceRefresh) {
          wave2Tasks.push(
            safeGet<Campaign>('campaigns', 'campaigns', FS_TTL_MEDIUM).then((d) =>
              setAllCampaigns(mergeDuplicateCampaigns(d, clientsData))
            ),
            safeGet<AppNotification>('notifications', 'notifications', FS_TTL_OPERATIONAL).then((d) =>
              setAllNotifications(d)
            )
          );
          if (userIsInternal) {
            wave2Tasks.push(
              safeGet<LandingLead>('leads', 'leads', FS_TTL_OPERATIONAL).then((d) => setAllLeads(d))
            );
          }
          if (userIsAdmin) {
            wave2Tasks.push(
              safeGet<AgencyContact>('agency_contacts', 'agency_contacts', FS_TTL_OPERATIONAL).then((d) =>
                setAllAgencyContacts(d)
              )
            );
          }
        }

        if (needsContactsNow) {
          wave2Tasks.push(safeGet<Contact>('contacts', 'contacts', FS_TTL_LISTS).then((d) => setAllContacts(d)));
        }
        if (needsFollowersNow && userIsInternal) {
          wave2Tasks.push(safeGet<Follower>('followers', 'followers', FS_TTL_LISTS).then((d) => setAllFollowers(d)));
        }
        if (needsOrganicNow && userIsInternal) {
          wave2Tasks.push(
            safeGet<OrganicFollow>('organic_follows', 'organic_follows', FS_TTL_LISTS).then((d) =>
              setAllOrganicFollows(d)
            )
          );
        }
        if (needsWorkCellsNow && userIsInternal) {
          wave2Tasks.push(
            safeGet<WorkCell>('work_cells', 'work_cells', FS_TTL_STATIC).then((d) => setAllWorkCells(d)),
            safeGet<TeamOutput>('team_output', 'team_output', FS_TTL_OPERATIONAL).then((d) => setAllTeamOutputs(d))
          );
        }
        if (needsFinanceNow) {
          wave2Tasks.push(loadFinanceCollections(forceRefresh));
        }

        await Promise.all(wave2Tasks);

        // Step 3: Deferred background wave for remaining heavy directories & secondary data
        const wave3Tasks: Promise<void>[] = [];
        if (!needsContactsNow) {
          wave3Tasks.push(safeGet<Contact>('contacts', 'contacts', FS_TTL_LISTS).then((d) => setAllContacts(d)));
        }
        if (userIsInternal) {
          if (!needsFollowersNow) {
            wave3Tasks.push(safeGet<Follower>('followers', 'followers', FS_TTL_LISTS).then((d) => setAllFollowers(d)));
          }
          if (!needsOrganicNow) {
            wave3Tasks.push(
              safeGet<OrganicFollow>('organic_follows', 'organic_follows', FS_TTL_LISTS).then((d) =>
                setAllOrganicFollows(d)
              )
            );
          }
          wave3Tasks.push(
            safeGet<ElementValue>('element_values', 'element_values', FS_TTL_STATIC).then((d) =>
              setAllElementValues(d)
            )
          );
          if (!needsWorkCellsNow) {
            wave3Tasks.push(
              safeGet<TeamOutput>('team_output', 'team_output', FS_TTL_OPERATIONAL).then((d) =>
                setAllTeamOutputs(d)
              ),
              safeGet<WorkCell>('work_cells', 'work_cells', FS_TTL_STATIC).then((d) => setAllWorkCells(d))
            );
          }
        }
        if (!needsFinanceNow && (userIsFinance || canAccessClientesUnicos || canAccessFinance)) {
          wave3Tasks.push(loadFinanceCollections(forceRefresh));
        }

        if (wave3Tasks.length > 0) {
          await Promise.all(wave3Tasks);
        }

        preloadGlobalModals();
      } finally {
        setLoadingShell(false);
        setRefreshingData(false);
      }
    },
    [applySettingsDocs, canAccessClientesUnicos, canAccessFinance, loadFinanceCollections]
  );

  // Trigger full workspace load once per signed-in user ID (never re-run on role/permission updates)
  const isStandaloneRoute =
    publicRoute.kind === 'service_order' ||
    publicRoute.kind === 'property' ||
    publicRoute.kind === 'pillar' ||
    publicRoute.kind === 'agent_landing';

  useEffect(() => {
    const uid = authUser?.id;
    if (!uid || isStandaloneRoute) return;
    if (loadedUserIdRef.current === uid) return;
    loadedUserIdRef.current = uid;
    void loadWorkspaceData(false);
  }, [authUser?.id, isStandaloneRoute, loadWorkspaceData]);

  // If finance access flips true after roles/settings arrive, fetch ONLY finance collections
  useEffect(() => {
    const uid = authUser?.id;
    if (!uid || isStandaloneRoute || !realtimeReady) return;
    if (!(isFinanceStaff || canAccessClientesUnicos || canAccessFinance)) return;
    if (financeLoadedForUserRef.current === uid) return;
    void loadFinanceCollections(false);
  }, [
    authUser?.id,
    isStandaloneRoute,
    realtimeReady,
    isFinanceStaff,
    canAccessClientesUnicos,
    canAccessFinance,
    loadFinanceCollections,
  ]);

  const playNotificationChime = useCallback(() => {
    try {
      if (localStorage.getItem('ec_notif_sound_muted') === '1') return;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(988, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      // Ignore browser autoplay restrictions before interaction
    }
  }, []);

  const notifySignedInUser = useCallback(
    (opts: { key: string; title: string; body: string; kind: 'comment' | 'alert' }) => {
      if (!opts.key || notifiedEventsSessionRef.current.has(opts.key)) return;
      notifiedEventsSessionRef.current.add(opts.key);
      playNotificationChime();

      const openNotifications = () => {
        setActiveTab('notifications');
        setIsSidebarOpen(false);
        preloadModuleChunk('notifications');
        if (typeof window !== 'undefined') {
          const targetPath = getPathForModule('notifications');
          if (window.location.pathname !== targetPath) {
            window.history.pushState({}, '', targetPath);
            setPathname(targetPath);
          }
        }
      };

      toast(opts.title, {
        description: opts.body,
        duration: 7000,
        action: {
          label: 'Ver',
          onClick: openNotifications,
        },
      });

      void showDeviceNotification({
        title: opts.title,
        body: opts.body,
        tag: opts.key,
        url: '/Notificaciones',
        onClick: openNotifications,
      });
    },
    [playNotificationChime]
  );

  // Sync existing Web Push subscription for logged-in user and handle SW notification clicks
  useEffect(() => {
    const uid = authUser?.id;
    const isStandalonePublic =
      publicRoute.kind === 'service_order' ||
      publicRoute.kind === 'property' ||
      publicRoute.kind === 'pillar' ||
      publicRoute.kind === 'agent_landing';
    if (!uid || isStandalonePublic) return;

    void syncExistingPushSubscription();
  }, [authUser?.id, publicRoute.kind]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OPEN_NOTIFICATIONS') {
        setActiveTab('notifications');
        setIsSidebarOpen(false);
        preloadModuleChunk('notifications');
        if (typeof window !== 'undefined') {
          const targetPath = getPathForModule('notifications');
          if (window.location.pathname !== targetPath) {
            window.history.pushState({}, '', targetPath);
            setPathname(targetPath);
          }
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, []);

  // Real-time listeners for new notifications, card comments/alerts, and landing page leads
  useEffect(() => {
    const uid = authUser?.id;
    if (!uid || isStandaloneRoute || !realtimeReady) return;

    seenNotifIdsRef.current = new Set();
    seenCommentKeysRef.current = new Set();
    seenLeadIdsRef.current = new Set();
    seenAgencyContactIdsRef.current = new Set();

    let notifInitial = true;
    let campaignsInitial = true;
    let leadsInitial = true;
    let agencyInitial = true;

    const getScopedClientIds = (): Set<string> | null => {
      const user = authUserRef.current;
      if (!user) return new Set();
      if (isAdmin || user.role === 'director') return null;
      const ids = new Set<string>(user.assignedClientIds || []);
      allClientsRef.current.forEach((c) => {
        if ((c.assignedUsers || []).includes(user.id)) ids.add(c.id);
      });
      if (ids.size === 0 && user.role !== 'client') return null;
      return ids;
    };

    const isNotifForCurrentUser = (n: AppNotification): boolean => {
      const user = authUserRef.current;
      if (!user) return false;
      if (n.read || n.isResolved) return false;
      if (n.authorId && n.authorId === user.id && !n.includeSelf) return false;
      if (Array.isArray(n.roles) && n.roles.length > 0 && !isAdmin && !n.roles.includes(user.role)) {
        return false;
      }
      if (n.clientId) {
        const scoped = getScopedClientIds();
        if (scoped && !scoped.has(n.clientId)) {
          const matchedClient = allClientsRef.current.find(
            (c) =>
              c.id === n.clientId ||
              (c.name && c.name.toLowerCase() === n.clientId?.toLowerCase()) ||
              (c.fantasyName && c.fantasyName.toLowerCase() === n.clientId?.toLowerCase())
          );
          if (!matchedClient || !scoped.has(matchedClient.id)) return false;
        }
      }
      return true;
    };

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(80)),
      (snap) => {
        const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AppNotification));
        if (notifInitial) {
          notifInitial = false;
          docs.forEach((n) => seenNotifIdsRef.current.add(n.id));
        } else {
          docs.forEach((n) => {
            if (!seenNotifIdsRef.current.has(n.id)) {
              seenNotifIdsRef.current.add(n.id);
              if (n.type !== 'comentario' && (n as any).type !== 'comment' && isNotifForCurrentUser(n)) {
                notifySignedInUser({
                  key: `notif:${n.id}`,
                  title: n.title || 'Nueva alerta del sistema',
                  body: n.body || '',
                  kind: 'alert',
                });
              }
            }
          });
        }
        setAllNotifications(docs);
        writeFsCache('notifications', docs);
      },
      () => {
        // Fallback already handled by loadWorkspaceData
      }
    );

    const CUTOFF_MS = new Date('2026-10-15T00:00:00Z').getTime();
    const collectCommentEntries = (rawCamps: Campaign[]) => {
      const entries: Array<{
        key: string;
        author: string;
        text: string;
        title: string;
        clientId: string;
        isSystem: boolean;
        isResolved: boolean;
      }> = [];
      rawCamps.forEach((camp) => {
        (camp.sprints || []).forEach((sp) => {
          (sp.weeks || []).forEach((wk) => {
            (wk.contents || []).forEach((ct) => {
              const pushComm = (comm: ContentComment, fallbackKey: string) => {
                const key = comm.id || fallbackKey;
                const ts = parseTimestamp(comm.timestamp);
                const resolved = comm.isResolved === true || (ts > 0 && ts < CUTOFF_MS);
                entries.push({
                  key,
                  author: comm.author || 'Usuario',
                  text: comm.text || '',
                  title: ct.title || 'Pieza de Contenido',
                  clientId: camp.clientId,
                  isSystem: isSystemAlertComment(comm),
                  isResolved: resolved,
                });
              };
              (ct.comments || []).forEach((c, idx) => pushComm(c, `${ct.id}-c-${idx}-${c.timestamp}`));
              (ct.feedbackHistory || []).forEach((c, idx) => pushComm(c, `${ct.id}-fb-${idx}-${c.timestamp}`));
              if (ct.feedbackNotes && ct.feedbackNotes.trim()) {
                const noteTs = parseTimestamp(ct.createdAt);
                entries.push({
                  key: `${ct.id}-note-${ct.feedbackNotes.slice(0, 40)}`,
                  author: 'Observación en Tarjeta',
                  text: ct.feedbackNotes,
                  title: ct.title || 'Pieza de Contenido',
                  clientId: camp.clientId,
                  isSystem: false,
                  isResolved: ct.feedbackResolved === true || (noteTs > 0 && noteTs < CUTOFF_MS),
                });
              }
            });
          });
        });
      });
      return entries;
    };

    const unsubCampaigns = onSnapshot(
      query(collection(db, 'campaigns'), limit(80)),
      (snap) => {
        const rawCamps = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Campaign));
        const entries = collectCommentEntries(rawCamps);
        if (campaignsInitial) {
          campaignsInitial = false;
          entries.forEach((e) => seenCommentKeysRef.current.add(e.key));
        } else {
          const currentName = (authUserRef.current?.name || '').trim().toLowerCase();
          const scopedClients = getScopedClientIds();
          entries.forEach((e) => {
            if (!seenCommentKeysRef.current.has(e.key)) {
              seenCommentKeysRef.current.add(e.key);
              if (e.isResolved) return;
              if (scopedClients && !scopedClients.has(e.clientId)) return;
              if (e.author.trim().toLowerCase() === currentName) return;
              const clientObj = allClientsRef.current.find((c) => c.id === e.clientId);
              const clientLabel = clientObj?.fantasyName || clientObj?.name || 'Cuenta';
              notifySignedInUser({
                key: `comment:${e.key}`,
                title: e.isSystem
                  ? `${clientLabel} • Alerta en Tarjeta`
                  : `${clientLabel} • Nuevo comentario de ${e.author}`,
                body: `${e.title}: ${e.text}`,
                kind: e.isSystem ? 'alert' : 'comment',
              });
            }
          });
        }
        setAllCampaigns(mergeDuplicateCampaigns(rawCamps, allClientsRef.current));
        writeFsCache('campaigns', rawCamps);
      },
      () => {
        // Fallback already handled by loadWorkspaceData
      }
    );

    const unsubLeads = isInternalStaff
      ? onSnapshot(
          query(collection(db, 'leads'), limit(50)),
          (snap) => {
            const leadsDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as LandingLead));
            if (leadsInitial) {
              leadsInitial = false;
              leadsDocs.forEach((l) => seenLeadIdsRef.current.add(l.id));
            } else {
              const scopedClients = getScopedClientIds();
              leadsDocs.forEach((l) => {
                if (!seenLeadIdsRef.current.has(l.id)) {
                  seenLeadIdsRef.current.add(l.id);
                  if (l.alertResolved || (l.status && l.status !== 'nuevo')) return;
                  if (scopedClients && l.clientId && !scopedClients.has(l.clientId)) return;
                  const clientObj = allClientsRef.current.find((c) => c.id === l.clientId);
                  const clientLabel = clientObj?.fantasyName || clientObj?.name || 'Landing Agente';
                  notifySignedInUser({
                    key: `lead:${l.id}`,
                    title: `${clientLabel} • Nuevo Lead desde Landing Page`,
                    body: `${l.name || 'Nuevo contacto'} completó el formulario de la landing.`,
                    kind: 'alert',
                  });
                }
              });
            }
            setAllLeads(leadsDocs);
            writeFsCache('leads', leadsDocs);
          },
          () => {}
        )
      : undefined;

    const unsubAgency = isAdmin
      ? onSnapshot(
          query(collection(db, 'agency_contacts'), limit(50)),
          (snap) => {
            const contactDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AgencyContact));
            if (agencyInitial) {
              agencyInitial = false;
              contactDocs.forEach((c) => seenAgencyContactIdsRef.current.add(c.id));
            } else {
              contactDocs.forEach((c) => {
                if (!seenAgencyContactIdsRef.current.has(c.id)) {
                  seenAgencyContactIdsRef.current.add(c.id);
                  if (c.alertResolved || (c.status && c.status !== 'nuevo')) return;
                  notifySignedInUser({
                    key: `agency:${c.id}`,
                    title: 'Landing Web Agencia • Nuevo Formulario Completado',
                    body: `${c.fullName || 'Nuevo usuario'} completó el formulario web.`,
                    kind: 'alert',
                  });
                }
              });
            }
            setAllAgencyContacts(contactDocs);
            writeFsCache('agency_contacts', contactDocs);
          },
          () => {}
        )
      : undefined;

    return () => {
      unsubNotifs();
      unsubCampaigns();
      unsubLeads?.();
      unsubAgency?.();
    };
  }, [authUser?.id, isAdmin, isInternalStaff, isStandaloneRoute, realtimeReady, notifySignedInUser]);

  // Scoped clients visible to current user
  const visibleClients = useMemo(() => {
    if (!authUser) return [];
    if (isAdmin || isDirector) return allClients;
    const assignedIds = new Set(authUser.assignedClientIds || []);
    const matched = allClients.filter(
      (c) => assignedIds.has(c.id) || (c.assignedUsers || []).includes(authUser.id)
    );
    return matched.length > 0 ? matched : isInternalStaff ? allClients : [];
  }, [authUser, allClients, isAdmin, isDirector, isInternalStaff]);

  useEffect(() => {
    if (!visibleClients.length) return;
    if (!activeClientId || (activeClientId !== 'all' && !visibleClients.some((c) => c.id === activeClientId))) {
      const nextId = isClient ? visibleClients[0].id : 'all';
      setActiveClientId(nextId);
      localStorage.setItem('ec_active_client_id', nextId);
    }
  }, [visibleClients, activeClientId, isClient]);

  useEffect(() => {
    if (activeQuarter) {
      localStorage.setItem('ec_active_quarter', activeQuarter);
    }
  }, [activeQuarter]);

  const selectedClientObj = useMemo(
    () => (activeClientId && activeClientId !== 'all' ? visibleClients.find((c) => c.id === activeClientId) || null : null),
    [visibleClients, activeClientId]
  );

  const clientFilteredCampaigns = useMemo(() => {
    return allCampaigns.filter(
      (c) =>
        matchesCampaignQuarter(c, activeQuarter) &&
        (!activeClientId || activeClientId === 'all' || matchesCampaignClient(c, activeClientId, allClients))
    );
  }, [allCampaigns, activeQuarter, activeClientId, allClients]);

  const visibleSprints = useMemo<CalendarSprint[]>(() => {
    return deduplicateSprintsList(clientFilteredCampaigns.flatMap((c) => c.sprints || []));
  }, [clientFilteredCampaigns]);

  const activePrimaryCampaign = clientFilteredCampaigns[0] || null;

  const allClientContents = useMemo<CalendarContent[]>(() => {
    return visibleSprints.flatMap((s) => (s.weeks || []).flatMap((w) => w.contents || []));
  }, [visibleSprints]);

  const filteredProperties = useMemo(() => {
    if (!activeClientId || activeClientId === 'all') return allProperties;
    const norm = (v?: string) => (v || '').trim().toLowerCase();
    const selectedNames = new Set(
      [selectedClientObj?.id, selectedClientObj?.name, selectedClientObj?.fantasyName]
        .map(norm)
        .filter(Boolean)
    );
    return allProperties.filter((p) => {
      if (p.clientId === activeClientId) return true;
      const propCid = norm(p.clientId);
      return propCid ? selectedNames.has(propCid) : false;
    });
  }, [allProperties, activeClientId, selectedClientObj]);

  const filteredContacts = useMemo(() => {
    return allContacts.filter(
      (c) =>
        (!activeClientId || activeClientId === 'all' || c.clientId === activeClientId) &&
        (!c.quarter || c.quarter === activeQuarter)
    );
  }, [allContacts, activeClientId, activeQuarter]);

  const filteredShootings = useMemo(() => {
    return allShootings.filter(
      (s) =>
        (!activeClientId || activeClientId === 'all' || s.clientId === activeClientId) &&
        (!s.quarter || s.quarter === activeQuarter)
    );
  }, [allShootings, activeClientId, activeQuarter]);

  const filteredFollowers = useMemo(() => {
    return allFollowers.filter((f) => !activeClientId || activeClientId === 'all' || f.clientId === activeClientId);
  }, [allFollowers, activeClientId]);

  const filteredOrganicFollows = useMemo(() => {
    return allOrganicFollows.filter(
      (o) => !activeClientId || activeClientId === 'all' || o.clientId === activeClientId
    );
  }, [allOrganicFollows, activeClientId]);

  const filteredLeads = useMemo(() => {
    return allLeads.filter((l) => !activeClientId || activeClientId === 'all' || l.clientId === activeClientId);
  }, [allLeads, activeClientId]);

  // Deep link handler for /tarjeta/:id
  useEffect(() => {
    if (!authUser || !pendingDeepLinkCardId || allCampaigns.length === 0) return;
    for (const camp of allCampaigns) {
      for (const sp of camp.sprints || []) {
        for (const wk of sp.weeks || []) {
          const found = (wk.contents || []).find((c) => c.id === pendingDeepLinkCardId);
          if (found) {
            setSelectedContent(found);
            setPendingDeepLinkCardId(null);
            return;
          }
        }
      }
    }
  }, [authUser, pendingDeepLinkCardId, allCampaigns]);

  // Auth Handlers
  const handleEmailLogin = async (email: string, password: string) => {
    try {
      setLoginError('');
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setShowAuthModal(false);
      if (publicRoute.kind === 'login' || publicRoute.kind === 'agency_web') {
        handleTabSelect(resolveModuleFromPath(window.location.pathname) || 'prioridades', { replace: true });
      }
    } catch (err: any) {
      const msg =
        err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password'
          ? 'Email o contraseña incorrectos.'
          : err?.message || 'Error al iniciar sesión.';
      setLoginError(msg);
      throw err;
    }
  };

  const handleGoogleLogin = async () => {
    try {
      setLoginError('');
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setShowAuthModal(false);
      if (publicRoute.kind === 'login' || publicRoute.kind === 'agency_web') {
        handleTabSelect(resolveModuleFromPath(window.location.pathname) || 'prioridades', { replace: true });
      }
    } catch (err: any) {
      const msg = err?.message || 'No se pudo iniciar sesión con Google.';
      setLoginError(msg);
      toast.error(msg);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      sessionStorage.removeItem('finance_unlocked');
      setFinanceUnlocked(false);
      setAuthUser(null);
      window.history.pushState({}, '', '/');
      setPathname('/');
    } catch {
      toast.error('Error al cerrar sesión');
    }
  };

  // --- Campaign & Content CRUD ---
  const persistCampaignSprints = useCallback(
    async (campaign: Campaign, nextSprints: CalendarSprint[]): Promise<boolean> => {
      const cleanSprints = deduplicateSprintsList(nextSprints);
      const updated = { ...campaign, sprints: cleanSprints };
      const previousCampaigns = allCampaignsRef.current;
      const nextCampaigns = previousCampaigns.map((c) => (c.id === campaign.id ? updated : c));
      allCampaignsRef.current = nextCampaigns;
      setAllCampaigns(nextCampaigns);
      try {
        await setDoc(doc(db, 'campaigns', campaign.id), cleanFirestoreData(updated));
        invalidateFsCache('campaigns');
        return true;
      } catch (err) {
        allCampaignsRef.current = previousCampaigns;
        setAllCampaigns(previousCampaigns);
        handleFirestoreError(err, OperationType.WRITE, `campaigns/${campaign.id}`);
        return false;
      }
    },
    []
  );

  const handleSyncPrimaryCampaignSprints = useCallback(
    async (nextSprints: CalendarSprint[]) => {
      const cleanNext = deduplicateSprintsList(nextSprints);
      if (clientFilteredCampaigns.length > 1) {
        const sprintOwnerMap = new Map<string, string>();
        for (const camp of clientFilteredCampaigns) {
          for (const sp of camp.sprints || []) {
            if (sp?.id && !sprintOwnerMap.has(sp.id)) {
              sprintOwnerMap.set(sp.id, camp.id);
            }
          }
        }
        const buckets = new Map<string, CalendarSprint[]>();
        for (const camp of clientFilteredCampaigns) {
          buckets.set(camp.id, []);
        }
        for (const sp of cleanNext) {
          const ownerId = sprintOwnerMap.get(sp.id);
          if (ownerId && buckets.has(ownerId)) {
            buckets.get(ownerId)!.push(sp);
          } else if (activeClientId && activeClientId !== 'all' && activePrimaryCampaign) {
            buckets.get(activePrimaryCampaign.id)!.push(sp);
          }
        }
        const hasUnownedNewSprint = cleanNext.some((sp) => !sprintOwnerMap.has(sp.id));
        if (hasUnownedNewSprint && (!activeClientId || activeClientId === 'all')) {
          toast.error('Selecciona una cuenta cliente específica para crear un sprint.');
        }
        await Promise.all(
          clientFilteredCampaigns.map(async (camp) => {
            const campNext = buckets.get(camp.id) || [];
            if (JSON.stringify(camp.sprints || []) !== JSON.stringify(campNext)) {
              await persistCampaignSprints(camp, campNext);
            }
          })
        );
        return;
      }

      if (activePrimaryCampaign) {
        await persistCampaignSprints(activePrimaryCampaign, cleanNext);
        return;
      }
      if (!activeClientId || activeClientId === 'all') {
        toast.error('Selecciona una cuenta cliente específica para crear un sprint.');
        return;
      }
      const newCamp: Campaign = {
        id: `campaign_${activeClientId}_${activeQuarter}`,
        clientId: activeClientId,
        name: `${selectedClientObj?.name || 'Cliente'} ${activeQuarter}`,
        quarter: activeQuarter,
        sprints: cleanNext,
      };
      setAllCampaigns((prev) => [...prev, newCamp]);
      try {
        await setDoc(doc(db, 'campaigns', newCamp.id), cleanFirestoreData(newCamp));
        invalidateFsCache('campaigns');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `campaigns/${newCamp.id}`);
      }
    },
    [clientFilteredCampaigns, activePrimaryCampaign, activeClientId, activeQuarter, selectedClientObj, persistCampaignSprints]
  );

  const handleUpdateContentFields = useCallback(
    async (contentId: string, updates: Partial<CalendarContent>) => {
      let targetCamp: Campaign | null = null;
      let targetContent: CalendarContent | null = null;

      for (const camp of allCampaignsRef.current) {
        for (const sp of camp.sprints || []) {
          for (const wk of sp.weeks || []) {
            const c = (wk.contents || []).find((x) => x.id === contentId);
            if (c) {
              targetCamp = camp;
              targetContent = c;
              break;
            }
          }
          if (targetCamp) break;
        }
        if (targetCamp) break;
      }

      if (!targetCamp || !targetContent) return;

      const updatedContent: CalendarContent = { ...targetContent, ...updates };
      if (updates.status && updates.status !== targetContent.status) {
        const entry = { status: updates.status, timestamp: new Date().toISOString() };
        updatedContent.statusHistory = [...(targetContent.statusHistory || []), entry];
      }

      const nextSprints = (targetCamp.sprints || []).map((sp) => ({
        ...sp,
        weeks: (sp.weeks || []).map((wk) => ({
          ...wk,
          contents: (wk.contents || []).map((c) => (c.id === contentId ? updatedContent : c)),
        })),
      }));

      setSelectedContent((prev) => (prev?.id === contentId ? updatedContent : prev));
      const saved = await persistCampaignSprints(targetCamp, nextSprints);
      if (!saved) {
        setSelectedContent((prev) => (prev?.id === contentId ? targetContent : prev));
        return;
      }

      // Keep TeamOutput in sync when marked "Aprobado" or "Publicado" and assigned to a team member
      if (
        (updates.status === 'Aprobado' || updates.status === 'Publicado' || updatedContent.status === 'Aprobado' || updatedContent.status === 'Publicado') &&
        updatedContent.memberId
      ) {
        const currentMonthName = getAllMonthsList()[new Date().getMonth()];
        const existingOut = allTeamOutputs.find(
          (o) => o.contentId === updatedContent.id && o.memberId === updatedContent.memberId
        );
        if (!existingOut) {
          const fmtLower = (updatedContent.format || '').trim().toLowerCase();
          const ev =
            allElementValues.find((e) => e.id === updatedContent.elementValueId) ||
            allElementValues.find((e) => (e.name || '').trim().toLowerCase() === fmtLower) ||
            allElementValues.find((e) => {
              const n = (e.name || '').trim().toLowerCase();
              if (fmtLower === 'youtube' || fmtLower === 'video horizontal') {
                return n.includes('youtube') || n.includes('yt') || n.includes('video horizontal');
              }
              return fmtLower ? n.includes(fmtLower) : false;
            });
          const newOut: TeamOutput = {
            id: `out-${updatedContent.id}-${updatedContent.memberId}`,
            memberId: updatedContent.memberId,
            clientId: targetCamp.clientId,
            serviceId: ev?.id || updatedContent.elementValueId || '',
            contentId: updatedContent.id,
            month: currentMonthName,
            completionDate: new Date().toISOString(),
            status: 'Aprobado',
            notes: updatedContent.title,
            finalTeamPayment: ev?.value || 0,
          };
          setAllTeamOutputs((prev) => [...prev, newOut]);
          try {
            await setDoc(doc(db, 'team_output', newOut.id), cleanFirestoreData(newOut));
            invalidateFsCache('team_output');
          } catch {
            // Non-blocking
          }
        }
      }

      if (authUser && updates.status && updates.status !== targetContent.status) {
        void logCalendarActivity(
          'STATUS_CHANGE',
          'content',
          updatedContent.id,
          updatedContent.title,
          { oldValue: targetContent.status, newValue: updates.status },
          authUser.id,
          authUser.name,
          targetCamp.clientId
        );
      }

      // Broadcast Web Push when feedbackHistory gets a new entry (e.g. card move or filmmaker feedback)
      if (
        !Array.isArray(updates.comments) &&
        Array.isArray(updates.feedbackHistory) &&
        updates.feedbackHistory.length > (targetContent.feedbackHistory || []).length
      ) {
        const latest = updates.feedbackHistory[updates.feedbackHistory.length - 1];
        if (latest && latest.text) {
          const clientObj = allClients.find((c) => c.id === targetCamp!.clientId);
          const clientLabel = clientObj?.fantasyName || clientObj?.name || 'Cuenta';
          const isSys = isSystemAlertComment(latest);
          void broadcastPushNotification({
            title: isSys
              ? `${clientLabel} • Alerta en Tarjeta`
              : `${clientLabel} • Nuevo comentario de ${latest.author || 'Usuario'}`,
            body: `${updatedContent.title || 'Pieza'}: ${latest.text}`,
            url: '/Notificaciones',
            tag: `fb-${latest.id || updatedContent.id}`,
            clientId: targetCamp.clientId,
          });
        }
      }
    },
    [allClients, allTeamOutputs, allElementValues, authUser, persistCampaignSprints]
  );

  const handleCreateContentFromModule = useCallback(
    async (payload: {
      title: string;
      format: ContentFormat;
      clientId: string;
      memberId?: string;
      status?: CampaignStatus;
      deliveryDate?: string;
      publishDate?: string;
      elementValueId?: string;
      driveFinalUrl?: string;
      targetMonth?: string;
    }) => {
      const targetClientId =
        payload.clientId && payload.clientId !== 'all'
          ? payload.clientId
          : activeClientId && activeClientId !== 'all'
            ? activeClientId
            : visibleClients[0]?.id || allClients[0]?.id || '';

      if (!targetClientId) {
        toast.error('Selecciona una cuenta cliente para crear el contenido.');
        return;
      }

      const matchingCampaigns = allCampaigns
        .filter(
          (c) =>
            matchesCampaignClient(c, targetClientId, allClients) &&
            matchesCampaignQuarter(c, activeQuarter)
        )
        .sort((a, b) => countCampaignContents(b) - countCampaignContents(a));

      const targetCamp = matchingCampaigns[0] || null;
      const nowIso = new Date().toISOString();
      const targetStatus: CampaignStatus = payload.status || 'Pendiente';

      let statusTimestamp = nowIso;
      if (payload.targetMonth) {
        const allMonths = getAllMonthsList();
        const mIdx = allMonths.findIndex(
          (m) => m.toLowerCase() === payload.targetMonth!.trim().toLowerCase()
        );
        if (mIdx >= 0) {
          const yr = new Date().getFullYear();
          const mm = String(mIdx + 1).padStart(2, '0');
          statusTimestamp = new Date(`${yr}-${mm}-15T12:00:00.000Z`).toISOString();
        }
      }

      const newPiece: CalendarContent = {
        id: `cnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: payload.title.trim(),
        format: payload.format,
        status: targetStatus,
        memberId: payload.memberId || undefined,
        deliveryDate: payload.deliveryDate || undefined,
        publishDate: payload.publishDate || undefined,
        elementValueId: payload.elementValueId || undefined,
        driveFinalUrl: payload.driveFinalUrl || undefined,
        clientId: targetClientId,
        createdAt: statusTimestamp,
        statusHistory: [{ status: targetStatus, timestamp: statusTimestamp }],
      };

      if (!targetCamp) {
        const clientObj = allClients.find((c) => c.id === targetClientId);
        const newCamp: Campaign = {
          id: `campaign_${targetClientId}_${activeQuarter}`,
          clientId: targetClientId,
          name: `${clientObj?.name || 'Cliente'} ${activeQuarter}`,
          quarter: activeQuarter,
          sprints: [
            {
              id: `sprint-${Date.now()}`,
              name: 'Sprint 1',
              goal: `Producción ${activeQuarter}`,
              weeks: [{ weekNumber: 1, contents: [newPiece] }],
            },
          ],
        };
        setAllCampaigns((prev) => [...prev, newCamp]);
        try {
          await setDoc(doc(db, 'campaigns', newCamp.id), cleanFirestoreData(newCamp));
          invalidateFsCache('campaigns');
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `campaigns/${newCamp.id}`);
        }
      } else {
        const existingSprints =
          targetCamp.sprints && targetCamp.sprints.length > 0
            ? targetCamp.sprints
            : [
                {
                  id: `sprint-${Date.now()}`,
                  name: 'Sprint 1',
                  goal: `Producción ${activeQuarter}`,
                  weeks: [{ weekNumber: 1, contents: [] }],
                },
              ];

        const nextSprints = existingSprints.map((sp, spIdx) => {
          if (spIdx !== 0) return sp;
          const weeks =
            sp.weeks && sp.weeks.length > 0
              ? sp.weeks
              : [{ weekNumber: 1, contents: [] }];
          return {
            ...sp,
            weeks: weeks.map((wk, wkIdx) =>
              wkIdx === 0 ? { ...wk, contents: [...(wk.contents || []), newPiece] } : wk
            ),
          };
        });

        await persistCampaignSprints(targetCamp, nextSprints);
      }

      if ((targetStatus === 'Aprobado' || targetStatus === 'Publicado') && newPiece.memberId) {
        const allMonths = getAllMonthsList();
        const fallbackMonth = allMonths[new Date().getMonth()];
        const fmtLower = (newPiece.format || '').trim().toLowerCase();
        const ev =
          allElementValues.find((e) => e.id === newPiece.elementValueId) ||
          allElementValues.find((e) => (e.name || '').trim().toLowerCase() === fmtLower) ||
          allElementValues.find((e) => {
            const n = (e.name || '').trim().toLowerCase();
            if (fmtLower === 'youtube' || fmtLower === 'video horizontal') {
              return n.includes('youtube') || n.includes('yt') || n.includes('video horizontal');
            }
            return fmtLower ? n.includes(fmtLower) : false;
          });
        const newOut: TeamOutput = {
          id: `out-${newPiece.id}-${newPiece.memberId}`,
          memberId: newPiece.memberId,
          clientId: targetClientId,
          serviceId: ev?.id || newPiece.elementValueId || '',
          contentId: newPiece.id,
          month: payload.targetMonth || fallbackMonth,
          completionDate: newPiece.deliveryDate || nowIso,
          status: 'Aprobado',
          notes: newPiece.title,
          finalTeamPayment: ev?.value || 0,
        };
        setAllTeamOutputs((prev) => [...prev, newOut]);
        try {
          await setDoc(doc(db, 'team_output', newOut.id), cleanFirestoreData(newOut));
          invalidateFsCache('team_output');
        } catch {
          // Non-blocking
        }
      }

      if (authUser) {
        void logCalendarActivity(
          'CREATE',
          'content',
          newPiece.id,
          newPiece.title,
          { newValue: `${newPiece.format} (${targetStatus})` },
          authUser.id,
          authUser.name,
          targetClientId
        );
      }
    },
    [
      activeClientId,
      activeQuarter,
      allCampaigns,
      allClients,
      allElementValues,
      authUser,
      persistCampaignSprints,
      visibleClients,
    ]
  );

  const handleUpdateContentField = useCallback(
    async (contentId: string, field: keyof CalendarContent, value: unknown) => {
      await handleUpdateContentFields(contentId, { [field]: value } as Partial<CalendarContent>);
    },
    [handleUpdateContentFields]
  );

  const handleUpdateMultipleContent = useCallback(
    async (updatesMap: Record<string, Partial<CalendarContent>>) => {
      const targetIds = Object.keys(updatesMap);
      if (targetIds.length === 0) return;
      const targetIdSet = new Set(targetIds);
      const nowIso = new Date().toISOString();

      const modifiedCampaigns: Campaign[] = [];
      const selectedUpdates: Record<string, CalendarContent> = {};

      for (const camp of allCampaigns) {
        let campChanged = false;
        const nextSprints = (camp.sprints || []).map((sp) => ({
          ...sp,
          weeks: (sp.weeks || []).map((wk) => ({
            ...wk,
            contents: (wk.contents || []).map((c) => {
              if (!targetIdSet.has(c.id)) return c;
              const updates = updatesMap[c.id];
              if (!updates) return c;
              campChanged = true;
              const updatedContent: CalendarContent = { ...c, ...updates };
              if (updates.status && updates.status !== c.status) {
                updatedContent.statusHistory = [
                  ...(c.statusHistory || []),
                  { status: updates.status, timestamp: nowIso },
                ];
              }
              selectedUpdates[c.id] = updatedContent;
              return updatedContent;
            }),
          })),
        }));

        if (campChanged) {
          modifiedCampaigns.push({
            ...camp,
            sprints: deduplicateSprintsList(nextSprints),
          });
        }
      }

      if (modifiedCampaigns.length === 0) return;

      const modifiedById = new Map(modifiedCampaigns.map((c) => [c.id, c]));
      setAllCampaigns((prev) => prev.map((c) => modifiedById.get(c.id) || c));
      setSelectedContent((prev) => (prev && selectedUpdates[prev.id] ? selectedUpdates[prev.id] : prev));

      await Promise.all(
        modifiedCampaigns.map(async (updatedCamp) => {
          try {
            await setDoc(doc(db, 'campaigns', updatedCamp.id), cleanFirestoreData(updatedCamp));
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `campaigns/${updatedCamp.id}`);
            throw err;
          }
        })
      );
      invalidateFsCache('campaigns');
    },
    [allCampaigns]
  );

  const handleUpdateContentDate = useCallback(
    async (contentId: string, newDate: string) => {
      await handleUpdateContentFields(contentId, { publishDate: newDate });
    },
    [handleUpdateContentFields]
  );

  const handleUpdateSprintField = useCallback(
    async (
      sprintId: string,
      field: 'name' | 'goal' | 'startDate' | 'endDate' | 'status',
      value: string
    ) => {
      for (const camp of clientFilteredCampaigns) {
        if ((camp.sprints || []).some((s) => s.id === sprintId)) {
          const nextSprints = camp.sprints.map((s) =>
            s.id === sprintId ? { ...s, [field]: value } : s
          );
          await persistCampaignSprints(camp, nextSprints);
          return;
        }
      }
    },
    [clientFilteredCampaigns, persistCampaignSprints]
  );

  const handleUpdateStoriesForSprint = useCallback(
    async (
      sprintId: string,
      stories: StoryItem[],
      status?: 'Draft' | 'Sent' | 'Approved' | 'Review'
    ) => {
      for (const camp of clientFilteredCampaigns) {
        if ((camp.sprints || []).some((s) => s.id === sprintId)) {
          const nextSprints = camp.sprints.map((s) =>
            s.id === sprintId
              ? { ...s, storyProposals: stories, ...(status ? { storiesStatus: status } : {}) }
              : s
          );
          await persistCampaignSprints(camp, nextSprints);
          return;
        }
      }
    },
    [clientFilteredCampaigns, persistCampaignSprints]
  );

  const handleAddCommentToContent = useCallback(
    async (campaignId: string, contentId: string, text: string, authorName?: string) => {
      const targetCamp = allCampaigns.find((c) => c.id === campaignId) || clientFilteredCampaigns.find((camp) =>
        camp.sprints.some((sp) => sp.weeks.some((wk) => wk.contents.some((ct) => ct.id === contentId)))
      );
      if (!targetCamp || !authUser) return;
      const newComment: ContentComment = {
        id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author: authorName || authUser.name,
        role: authUser.role,
        text,
        timestamp: new Date().toISOString(),
        isResolved: false,
      };
      const nextSprints = targetCamp.sprints.map((sp) => ({
        ...sp,
        weeks: sp.weeks.map((wk) => ({
          ...wk,
          contents: wk.contents.map((ct) =>
            ct.id === contentId
              ? { ...ct, comments: [...(ct.comments || []), newComment] }
              : ct
          ),
        })),
      }));
      await persistCampaignSprints(targetCamp, nextSprints);
      setSelectedContent((prev) =>
        prev?.id === contentId
          ? { ...prev, comments: [...(prev.comments || []), newComment] }
          : prev
      );

      let pieceTitle = 'Pieza de Contenido';
      for (const sp of nextSprints) {
        for (const wk of sp.weeks || []) {
          const found = (wk.contents || []).find((ct) => ct.id === contentId);
          if (found?.title) {
            pieceTitle = found.title;
            break;
          }
        }
      }
      const clientObj = allClients.find((c) => c.id === targetCamp.clientId);
      const clientLabel = clientObj?.fantasyName || clientObj?.name || 'Cuenta';
      void broadcastPushNotification({
        title: `${clientLabel} • Nuevo comentario de ${newComment.author}`,
        body: `${pieceTitle}: ${text}`,
        url: '/Notificaciones',
        tag: `comment-${newComment.id}`,
        clientId: targetCamp.clientId,
      });
    },
    [allCampaigns, allClients, clientFilteredCampaigns, authUser, persistCampaignSprints]
  );

  const handleToggleResolveComment = useCallback(
    async (campaignId: string, contentId: string, commentId: string, isResolved: boolean) => {
      const targetCamp =
        allCampaigns.find((c) => c.id === campaignId) ||
        allCampaigns.find((camp) =>
          (camp.sprints || []).some((sp) =>
            (sp.weeks || []).some((wk) => (wk.contents || []).some((ct) => ct.id === contentId))
          )
        );
      if (!targetCamp) return;

      const nextSprints = targetCamp.sprints.map((sp) => ({
        ...sp,
        weeks: sp.weeks.map((wk) => ({
          ...wk,
          contents: wk.contents.map((ct) =>
            ct.id === contentId
              ? {
                  ...ct,
                  comments: (ct.comments || []).map((cm) =>
                    cm.id === commentId ? { ...cm, isResolved } : cm
                  ),
                }
              : ct
          ),
        })),
      }));
      await persistCampaignSprints(targetCamp, nextSprints);
      setSelectedContent((prev) =>
        prev?.id === contentId
          ? {
              ...prev,
              comments: (prev.comments || []).map((cm) =>
                cm.id === commentId ? { ...cm, isResolved } : cm
              ),
            }
          : prev
      );
    },
    [allCampaigns, persistCampaignSprints]
  );

  // --- Finance & Clientes Únicos Handlers ---
  const handleAddService = async (serviceData: Partial<FinancialService>) => {
    const id = serviceData.id || `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newService: FinancialService = {
      id,
      name: serviceData.name || 'Nuevo Servicio',
      description: serviceData.description || '',
      isPublicActive: serviceData.isPublicActive !== false,
      cost: Number(serviceData.cost || 0),
      price: Number(serviceData.price || 0),
      projections: serviceData.projections || { Q1: 0, Q2: 0, Q3: 0, Q4: 0 },
    };
    setAllServices((prev) => [...prev, newService]);
    try {
      await setDoc(doc(db, 'services', id), cleanFirestoreData(newService));
      await syncPublicServiceToFirestore(newService);
      invalidateFsCache(['services', 'public_services']);
      toast.success('Servicio creado');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `services/${id}`);
    }
  };

  const handleUpdateService = async (service: FinancialService) => {
    setAllServices((prev) => prev.map((s) => (s.id === service.id ? service : s)));
    try {
      await setDoc(doc(db, 'services', service.id), cleanFirestoreData(service));
      await syncPublicServiceToFirestore(service);
      invalidateFsCache(['services', 'public_services']);
      toast.success('Servicio actualizado');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `services/${service.id}`);
    }
  };

  const handleDeleteService = async (id: string) => {
    setAllServices((prev) => prev.filter((s) => s.id !== id));
    try {
      await deleteDoc(doc(db, 'services', id));
      try {
        await deleteDoc(doc(db, 'public_services', id));
      } catch {
        // Ignore if not present
      }
      invalidateFsCache(['services', 'public_services']);
      toast.success('Servicio eliminado');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `services/${id}`);
    }
  };

  const handleAddSingleClientOrder = async (orderData: Partial<SingleClientOrder>) => {
    const id = orderData.id || `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newOrder: SingleClientOrder = {
      id,
      clientId: orderData.clientId || 'external',
      clientName: orderData.clientName || 'Cliente',
      clientCompany: orderData.clientCompany || '',
      clientPhone: orderData.clientPhone || '',
      clientEmail: orderData.clientEmail || '',
      month: orderData.month || getAllMonthsList()[new Date().getMonth()],
      quarter: orderData.quarter || activeQuarter,
      items: orderData.items || [],
      totalAmount: Number(orderData.totalAmount || 0),
      status: orderData.status || 'Pendiente',
      source: orderData.source || 'internal',
      notes: orderData.notes || '',
      createdAt: orderData.createdAt || new Date().toISOString(),
    };
    setAllSingleClientOrders((prev) => [newOrder, ...prev]);
    try {
      await setDoc(doc(db, 'single_client_orders', id), cleanFirestoreData(newOrder));
      invalidateFsCache('single_client_orders');
      if (isInternalStaff) {
        void createAndNotify({
          title: `Nuevo pedido Clientes Únicos: ${newOrder.clientName}`,
          body: `${newOrder.month} · $${newOrder.totalAmount.toLocaleString()}`,
          type: 'sistema',
          roles: ['admin', 'administrativo', 'director'],
          authorId: authUser?.id,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `single_client_orders/${id}`);
      throw err;
    }
  };

  const handleUpdateSingleClientOrder = async (order: SingleClientOrder) => {
    setAllSingleClientOrders((prev) => prev.map((o) => (o.id === order.id ? order : o)));
    try {
      await setDoc(doc(db, 'single_client_orders', order.id), cleanFirestoreData(order));
      invalidateFsCache('single_client_orders');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `single_client_orders/${order.id}`);
      throw err;
    }
  };

  const handleDeleteSingleClientOrder = async (orderId: string) => {
    const prevOrders = allSingleClientOrders;
    setAllSingleClientOrders((prev) => prev.filter((o) => o.id !== orderId));
    try {
      await deleteDoc(doc(db, 'single_client_orders', orderId));
      invalidateFsCache('single_client_orders');
    } catch (err) {
      setAllSingleClientOrders(prevOrders);
      handleFirestoreError(err, OperationType.DELETE, `single_client_orders/${orderId}`);
      throw err;
    }
  };

  const handleSaveWorkCell = async (cell: WorkCell, syncClientUsers: boolean) => {
    const prevCells = allWorkCells;
    const exists = prevCells.some((c) => c.id === cell.id);
    setAllWorkCells((prev) =>
      exists ? prev.map((c) => (c.id === cell.id ? cell : c)) : [...prev, cell]
    );
    try {
      await setDoc(doc(db, 'work_cells', cell.id), cleanFirestoreData(cell));
      invalidateFsCache('work_cells');

      if (syncClientUsers && cell.clientIds.length > 0 && cell.memberIds.length > 0) {
        const targetClients = allClients.filter((c) => cell.clientIds.includes(c.id));
        const updatedClientsMap = new Map<string, Client>();
        await Promise.all(
          targetClients.map(async (client) => {
            const mergedAssigned = Array.from(
              new Set([...(client.assignedUsers || []), ...cell.memberIds])
            ).slice(0, 50);
            await updateDoc(doc(db, 'clients', client.id), { assignedUsers: mergedAssigned });
            updatedClientsMap.set(client.id, { ...client, assignedUsers: mergedAssigned });
          })
        );
        if (updatedClientsMap.size > 0) {
          setAllClients((prev) => prev.map((c) => updatedClientsMap.get(c.id) || c));
          invalidateFsCache('clients');
        }
      }

      toast.success(exists ? `Célula "${cell.name}" actualizada` : `Célula "${cell.name}" creada`);
    } catch (err) {
      setAllWorkCells(prevCells);
      handleFirestoreError(err, OperationType.WRITE, `work_cells/${cell.id}`);
      toast.error('No se pudo guardar la célula de trabajo');
      throw err;
    }
  };

  const handleDeleteWorkCell = async (cellId: string) => {
    const prevCells = allWorkCells;
    setAllWorkCells((prev) => prev.filter((c) => c.id !== cellId));
    try {
      await deleteDoc(doc(db, 'work_cells', cellId));
      invalidateFsCache('work_cells');
      toast.success('Célula de trabajo eliminada');
    } catch (err) {
      setAllWorkCells(prevCells);
      handleFirestoreError(err, OperationType.DELETE, `work_cells/${cellId}`);
      toast.error('No se pudo eliminar la célula de trabajo');
      throw err;
    }
  };

  const handleAddElementValue = async (elData: Partial<ElementValue>) => {
    const id = elData.id || `el-${Date.now()}`;
    const el: ElementValue = {
      id,
      name: elData.name || 'Elemento',
      value: Number(elData.value || 0),
      category: elData.category || 'General',
      isActive: true,
    };
    setAllElementValues((prev) => [...prev, el]);
    await setDoc(doc(db, 'element_values', id), cleanFirestoreData(el));
    invalidateFsCache('element_values');
    toast.success('Elemento agregado');
  };

  const handleUpdateElementValue = async (el: ElementValue) => {
    setAllElementValues((prev) => prev.map((x) => (x.id === el.id ? el : x)));
    await setDoc(doc(db, 'element_values', el.id), cleanFirestoreData(el));
    invalidateFsCache('element_values');
    toast.success('Elemento actualizado');
  };

  const handleDeleteElementValue = async (id: string) => {
    setAllElementValues((prev) => prev.filter((x) => x.id !== id));
    await deleteDoc(doc(db, 'element_values', id));
    invalidateFsCache('element_values');
    toast.success('Elemento eliminado');
  };

  const handleAddAgreement = async (aggData: Partial<ClientAgreement>) => {
    const id = aggData.id || `agg-${Date.now()}`;
    const agg: ClientAgreement = {
      id,
      clientId: aggData.clientId || '',
      serviceId: aggData.serviceId || '',
      isSigned: Boolean(aggData.isSigned),
      quarter: aggData.quarter || activeQuarter,
      monthlyFees: aggData.monthlyFees || {},
      paymentStatus: aggData.paymentStatus || {},
      renewalDate: aggData.renewalDate || '',
      discount: Number(aggData.discount || 0),
      description: aggData.description || '',
      commitmentChecklist: aggData.commitmentChecklist || [],
    };
    setAllAgreements((prev) => [...prev, agg]);
    await setDoc(doc(db, 'agreements', id), cleanFirestoreData(agg));
    invalidateFsCache('agreements');
    toast.success('Acuerdo registrado');
  };

  const handleUpdateAgreement = async (agg: ClientAgreement) => {
    setAllAgreements((prev) => prev.map((a) => (a.id === agg.id ? agg : a)));
    await setDoc(doc(db, 'agreements', agg.id), cleanFirestoreData(agg));
    invalidateFsCache('agreements');
    toast.success('Acuerdo actualizado');
  };

  const handleDeleteAgreement = async (id: string) => {
    setAllAgreements((prev) => prev.filter((a) => a.id !== id));
    await deleteDoc(doc(db, 'agreements', id));
    invalidateFsCache('agreements');
    toast.success('Acuerdo comercial eliminado');
  };

  const handleUpdateOutput = async (output: TeamOutput) => {
    setAllTeamOutputs((prev) => {
      const exists = prev.some((o) => o.id === output.id);
      return exists ? prev.map((o) => (o.id === output.id ? output : o)) : [...prev, output];
    });
    await setDoc(doc(db, 'team_output', output.id), cleanFirestoreData(output));
    invalidateFsCache('team_output');
  };

  const handleApprovePayout = async (payout: TeamPayout) => {
    const approved = { ...payout, isApproved: true };
    setAllPayouts((prev) => {
      const exists = prev.some((p) => p.id === approved.id);
      return exists ? prev.map((p) => (p.id === approved.id ? approved : p)) : [...prev, approved];
    });
    await setDoc(doc(db, 'payouts', approved.id), cleanFirestoreData(approved));
    invalidateFsCache('payouts');
    toast.success('Liquidación confirmada');
  };

  // --- Property / CRM / Shooting / Follower CRUD ---
  const handleAddProperty = async (prop: Property) => {
    const resolvedClientId =
      prop.clientId ||
      (activeClientId && activeClientId !== 'all' ? activeClientId : visibleClients[0]?.id || '');
    const propToSave: Property = {
      ...prop,
      id: prop.id || `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clientId: resolvedClientId,
      quarter: prop.quarter || activeQuarter,
    };

    setAllProperties((prev) => [propToSave, ...prev]);
    try {
      await setDoc(doc(db, 'properties', propToSave.id), cleanFirestoreData(propToSave));
      invalidateFsCache('properties');
      toast.success('Propiedad guardada');
    } catch (err) {
      setAllProperties((prev) => prev.filter((p) => p.id !== propToSave.id));
      handleFirestoreError(err, OperationType.WRITE, `properties/${propToSave.id}`);
      toast.error('No se pudo guardar la propiedad');
      return;
    }

    const clientObj = allClients.find((c) => c.id === propToSave.clientId);
    const clientLabel = clientObj?.fantasyName || clientObj?.name;
    const baseNotif = getPropertyCreatedNotification(propToSave.name);
    const notifInput = {
      ...baseNotif,
      title: clientLabel ? `${clientLabel} • ${baseNotif.title}` : baseNotif.title,
      clientId: propToSave.clientId,
      propertyId: propToSave.id,
      isProperty: true,
      quarter: propToSave.quarter,
      target: propToSave.id,
      authorId: authUser?.id,
    };
    void createAndNotify(notifInput).then((notifId) => {
      if (notifId) {
        setAllNotifications((prev) => [
          {
            id: notifId,
            title: notifInput.title,
            body: notifInput.body,
            type: 'sistema',
            read: false,
            isResolved: false,
            createdAt: new Date().toISOString(),
            roles: notifInput.roles,
            clientId: notifInput.clientId,
            propertyId: notifInput.propertyId,
            isProperty: true,
            quarter: notifInput.quarter,
            target: notifInput.target,
          },
          ...prev,
        ]);
        invalidateFsCache('notifications');
      }
    });
  };

  const handleUpdateProperty = async (prop: Property) => {
    setAllProperties((prev) => prev.map((p) => (p.id === prop.id ? prop : p)));
    await setDoc(doc(db, 'properties', prop.id), cleanFirestoreData(prop));
    invalidateFsCache('properties');
  };

  const handleDeleteProperty = async (id: string) => {
    setAllProperties((prev) => prev.filter((p) => p.id !== id));
    await deleteDoc(doc(db, 'properties', id));
    invalidateFsCache('properties');
  };

  const handleAddContact = async (contact: Contact) => {
    const payload: Contact = {
      ...contact,
      id: contact.id || `cnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clientId: contact.clientId || (activeClientId && activeClientId !== 'all' ? activeClientId : visibleClients[0]?.id || ''),
      quarter: contact.quarter || activeQuarter,
    };
    setAllContacts((prev) => [...prev, payload]);
    await setDoc(doc(db, 'contacts', payload.id), cleanFirestoreData(payload));
    invalidateFsCache('contacts');
  };

  const handleUpdateContact = async (contact: Contact, silent?: boolean) => {
    setAllContacts((prev) => prev.map((c) => (c.id === contact.id ? contact : c)));
    await setDoc(doc(db, 'contacts', contact.id), cleanFirestoreData(contact));
    invalidateFsCache('contacts');
    if (!silent) toast.success('Contacto guardado');
  };

  const handleDeleteContact = async (id: string) => {
    setAllContacts((prev) => prev.filter((c) => c.id !== id));
    await deleteDoc(doc(db, 'contacts', id));
    invalidateFsCache('contacts');
  };

  const handleDeleteMultipleContacts = async (ids: string[]) => {
    setAllContacts((prev) => prev.filter((c) => !ids.includes(c.id)));
    await Promise.all(ids.map((id) => deleteDoc(doc(db, 'contacts', id))));
    invalidateFsCache('contacts');
  };

  const handleImportBulkContacts = async (imported: Contact[]) => {
    const clientId = activeClientId && activeClientId !== 'all' ? activeClientId : visibleClients[0]?.id || '';
    const enriched = imported.map((c) => ({
      ...c,
      id: c.id || `cnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clientId: c.clientId || clientId,
      quarter: c.quarter || activeQuarter,
    }));
    setAllContacts((prev) => [...prev, ...enriched]);
    await Promise.all(enriched.map((c) => setDoc(doc(db, 'contacts', c.id), cleanFirestoreData(c))));
    invalidateFsCache('contacts');
  };

  const handleAddShooting = async (shooting: Shooting) => {
    const prevShootings = allShootings;
    setAllShootings((prev) => [shooting, ...prev]);
    try {
      await setDoc(doc(db, 'shootings', shooting.id), cleanFirestoreData(shooting));
      invalidateFsCache('shootings');
    } catch (err) {
      setAllShootings(prevShootings);
      handleFirestoreError(err, OperationType.WRITE, `shootings/${shooting.id}`);
      toast.error('No se pudo guardar la jornada.');
      throw err;
    }
  };

  const handleUpdateShooting = async (shooting: Shooting) => {
    const prevShootings = allShootings;
    setAllShootings((prev) => prev.map((s) => (s.id === shooting.id ? shooting : s)));
    try {
      await setDoc(doc(db, 'shootings', shooting.id), cleanFirestoreData(shooting));
      invalidateFsCache('shootings');
    } catch (err) {
      setAllShootings(prevShootings);
      handleFirestoreError(err, OperationType.WRITE, `shootings/${shooting.id}`);
      toast.error('No se pudo actualizar la jornada.');
      throw err;
    }
  };

  const handleDeleteShooting = async (id: string) => {
    const prevShootings = allShootings;
    setAllShootings((prev) => prev.filter((s) => s.id !== id));
    try {
      await deleteDoc(doc(db, 'shootings', id));
      invalidateFsCache('shootings');
    } catch (err) {
      setAllShootings(prevShootings);
      handleFirestoreError(err, OperationType.DELETE, `shootings/${id}`);
      toast.error('No se pudo eliminar la jornada.');
      throw err;
    }
  };

  const handleAddFollowerInteraction = async (
    username: string,
    type: InteractionType,
    source?: 'audience' | 'organic'
  ) => {
    const cleanUsername = username.trim().replace(/^@/, '');
    if (!cleanUsername) return;
    const cId = activeClientId && activeClientId !== 'all' ? activeClientId : visibleClients[0]?.id || 'global';
    const scoreMap: Record<string, number> = {
      phoneShare: 30,
      service_inquiry: 20,
      started_following: 15,
      dm: 10,
      responded_welcome: 10,
      comment: 5,
      engagement: 5,
      storyReaction: 2,
      storyView: 1,
      no_follow: -1,
    };
    const score = scoreMap[type] ?? 1;
    const now = new Date().toISOString();
    const existing = allFollowers.find(
      (f) => f.username.toLowerCase() === cleanUsername.toLowerCase() && f.clientId === cId
    );
    const interaction = {
      id: `int-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      followerId: existing?.id || '',
      type,
      timestamp: now,
      score,
    };
    if (existing) {
      const updated: Follower = {
        ...existing,
        totalScore: (existing.totalScore || 0) + score,
        lastInteractionDate: now,
        history: [...(existing.history || []), { ...interaction, followerId: existing.id }],
      };
      setAllFollowers((prev) => prev.map((f) => (f.id === existing.id ? updated : f)));
      await setDoc(doc(db, 'followers', existing.id), cleanFirestoreData(updated));
    } else {
      const newId = `fol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const created: Follower = {
        id: newId,
        clientId: cId,
        username: cleanUsername,
        totalScore: score,
        lastInteractionDate: now,
        history: [{ ...interaction, followerId: newId }],
      };
      setAllFollowers((prev) => [created, ...prev]);
      await setDoc(doc(db, 'followers', newId), cleanFirestoreData(created));
    }
    invalidateFsCache('followers');

    // One-time notification when data is loaded in "Sobre la audiencia"
    if (source === 'audience' && !audienceNotifiedClientsRef.current.has(cId)) {
      const notifId = `notif_audience_loaded_${cId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      audienceNotifiedClientsRef.current.add(cId);
      if (!allNotifications.some((n) => n.id === notifId)) {
        const clientObj = allClients.find((c) => c.id === cId);
        const clientLabel = clientObj?.fantasyName || clientObj?.name;
        const baseNotif = getAudienceLoadedNotification(clientLabel);
        void createNotificationOnce(notifId, {
          ...baseNotif,
          type: 'sistema',
          isStatistic: true,
          clientId: cId,
          quarter: activeQuarter,
          authorId: authUser?.id,
        }).then((res) => {
          if (res.created && res.docData) {
            setAllNotifications((prev) =>
              prev.some((n) => n.id === res.docData!.id) ? prev : [res.docData as AppNotification, ...prev]
            );
            invalidateFsCache('notifications');
          }
        });
      }
    }
  };

  const handleDeleteFollower = async (id: string) => {
    setAllFollowers((prev) => prev.filter((f) => f.id !== id));
    await deleteDoc(doc(db, 'followers', id));
    invalidateFsCache('followers');
  };

  const notifyWeeklyOrganicFollowCompleted = useCallback(
    async (cId: string, month: string, week: number, count: number) => {
      const notifId = `notif_org_week_${cId}_${month}_W${week}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      if (weeklyFollowNotifiedRef.current.has(notifId) || allNotifications.some((n) => n.id === notifId)) {
        return;
      }
      weeklyFollowNotifiedRef.current.add(notifId);
      const clientObj = allClients.find((c) => c.id === cId);
      const clientLabel = clientObj?.fantasyName || clientObj?.name;
      const baseNotif = getWeeklyFollowCompletedNotification(month, week, count, clientLabel);
      const res = await createNotificationOnce(notifId, {
        ...baseNotif,
        type: 'sistema',
        isStatistic: true,
        clientId: cId,
        quarter: activeQuarter,
        target: `${month}__W${week}`,
        authorId: authUser?.id,
      });
      if (res.created && res.docData) {
        setAllNotifications((prev) =>
          prev.some((n) => n.id === res.docData!.id) ? prev : [res.docData as AppNotification, ...prev]
        );
        invalidateFsCache('notifications');
      }
    },
    [allClients, allNotifications, activeQuarter, authUser?.id]
  );

  const handleAddOrganicFollows = async (items: Omit<OrganicFollow, 'id' | 'clientId'>[]) => {
    const cId = activeClientId && activeClientId !== 'all' ? activeClientId : visibleClients[0]?.id || 'global';
    const created: OrganicFollow[] = items.map((item) => ({
      ...item,
      id: `org-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      clientId: cId,
    }));
    const nextOrganicList = [...created, ...allOrganicFollows];
    setAllOrganicFollows(nextOrganicList);
    await Promise.all(created.map((o) => setDoc(doc(db, 'organic_follows', o.id), cleanFirestoreData(o))));
    invalidateFsCache('organic_follows');

    // Auto-detect weekly organic follow completion (25 non-trash follows per week)
    const touchedWeeks = new Map<string, { month: string; week: number }>();
    created.forEach((o) => {
      if (!o.isTrash && o.month && o.week) {
        touchedWeeks.set(`${o.month}__W${o.week}`, { month: o.month, week: o.week });
      }
    });
    touchedWeeks.forEach(({ month, week }) => {
      const weekCount = nextOrganicList.filter(
        (o) => o.clientId === cId && o.month === month && o.week === week && !o.isTrash
      ).length;
      if (weekCount >= 25) {
        void notifyWeeklyOrganicFollowCompleted(cId, month, week, weekCount);
      }
    });
  };

  const handleDeleteOrganicFollow = async (id: string) => {
    setAllOrganicFollows((prev) => prev.filter((o) => o.id !== id));
    await deleteDoc(doc(db, 'organic_follows', id));
    invalidateFsCache('organic_follows');
  };

  const handleUpdateOrganicFollowStatus = async (id: string, status: OrganicFollow['status']) => {
    const target = allOrganicFollows.find((o) => o.id === id);
    if (!target) return;
    const updated = { ...target, status };
    setAllOrganicFollows((prev) => prev.map((o) => (o.id === id ? updated : o)));
    await setDoc(doc(db, 'organic_follows', id), cleanFirestoreData(updated));
    invalidateFsCache('organic_follows');
  };

  const handleUpdateOrganicFollowTrash = async (id: string, isTrash: boolean) => {
    const target = allOrganicFollows.find((o) => o.id === id);
    if (!target) return;
    const updated = { ...target, isTrash };
    setAllOrganicFollows((prev) => prev.map((o) => (o.id === id ? updated : o)));
    await setDoc(doc(db, 'organic_follows', id), cleanFirestoreData(updated));
    invalidateFsCache('organic_follows');
  };

  // --- Navigation Metadata & Sidebar Menu ---
  const moduleMeta: Record<AppModule, { label: string; icon: React.ReactNode }> = {
    prioridades: { label: 'Prioridades', icon: <Star size={16} /> },
    notifications: { label: 'Notificaciones', icon: <Bell size={16} /> },
    calendar: { label: 'Calendario', icon: <Calendar size={16} /> },
    filmmaker: { label: 'Producciones', icon: <Video size={16} /> },
    editor: { label: 'Edición de Video', icon: <Film size={16} /> },
    diseno: { label: 'Diseño Gráfico', icon: <Palette size={16} /> },
    publicador: { label: 'Publicación', icon: <Send size={16} /> },
    stats: { label: 'Reportes', icon: <BarChart3 size={16} /> },
    community_manager: { label: 'Sobre Audiencia', icon: <Users size={16} /> },
    seguimiento_organico: { label: 'Seg. Orgánico', icon: <Target size={16} /> },
    cercania: { label: 'Cercanía', icon: <Compass size={16} /> },
    estadisticas_organico: { label: 'Stats Orgánico', icon: <TrendingUp size={16} /> },
    properties: { label: 'Cartera Activa', icon: <Home size={16} /> },
    cliente: { label: 'Plan de MKT', icon: <ClipboardCheck size={16} /> },
    brand: { label: 'ADN de Marca', icon: <Sparkles size={16} /> },
    anuncios: { label: 'Ads & Campañas', icon: <Activity size={16} /> },
    landing: { label: 'Landing Pages', icon: <Layout size={16} /> },
    property_landings: { label: 'Landings SEO', icon: <Globe size={16} /> },
    pixel_guide: { label: 'Guía Pixel', icon: <BookOpen size={16} /> },
    crm: { label: 'CRM', icon: <Briefcase size={16} /> },
    appointments: { label: 'Citas', icon: <Calendar size={16} /> },
    clientes_unicos: { label: 'Clientes Únicos', icon: <ShoppingBag size={16} /> },
    cobranzas: { label: 'Cobranzas', icon: <CreditCard size={16} /> },
    liquidaciones_equipo: { label: 'Liquidaciones & Equipo', icon: <Users size={16} /> },
    dashboard_contable: { label: 'Dashboard Contable', icon: <TrendingUp size={16} /> },
    finance: { label: 'Cobranzas', icon: <CreditCard size={16} /> },
    admin: { label: 'Administración', icon: <Shield size={16} /> },
    celulas_trabajo: { label: 'Células de Trabajo', icon: <Layers size={16} /> },
    migracion_trimestres: { label: 'Migración Trimestres', icon: <ArrowRightLeft size={16} /> },
    auditoria_actividad: { label: 'Auditoría de Actividad', icon: <Clock size={16} /> },
    cierre_anio: { label: 'Cierre de Año', icon: <Archive size={16} /> },
    archivo_historico: { label: 'Archivo Histórico', icon: <FolderArchive size={16} /> },
    users: { label: 'Equipo y Roles', icon: <Users size={16} /> },
    profile: { label: 'Mi Cuenta', icon: <UserIcon size={16} /> },
    help: { label: 'Guía Usuario', icon: <HelpCircle size={16} /> },
  };

  const navGroups: { title: string; items: AppModule[] }[] = [
    {
      title: 'Gestión Diaria',
      items: ['prioridades', 'notifications'],
    },
    {
      title: 'Gestión Contenido',
      items: ['calendar', 'filmmaker', 'editor', 'diseno', 'publicador', 'stats'],
    },
    {
      title: 'Orgánico & Growth',
      items: ['community_manager', 'seguimiento_organico', 'cercania', 'estadisticas_organico'],
    },
    {
      title: 'Activos',
      items: ['properties', 'cliente', 'brand'],
    },
    {
      title: 'Inbound Marketing',
      items: ['anuncios', 'landing', 'property_landings', 'pixel_guide'],
    },
    {
      title: 'Finanzas',
      items: ['clientes_unicos', 'cobranzas', 'liquidaciones_equipo', 'dashboard_contable'],
    },
    {
      title: 'Dirección',
      items: ['admin', 'celulas_trabajo', 'migracion_trimestres', 'auditoria_actividad', 'cierre_anio', 'archivo_historico'],
    },
    {
      title: 'RRHH',
      items: ['crm', 'appointments', 'users', 'profile', 'help'],
    },
  ];

  const unreadNotifications = useMemo(() => {
    const scopedNotifications = allNotifications.filter((n) => {
      if (n.type === 'comentario' || (n as any).type === 'comment') return false;
      if (Array.isArray(n.roles) && n.roles.length > 0 && authUser && !isAdmin && !n.roles.includes(authUser.role)) {
        return false;
      }
      if (selectedClientObj) {
        const matchClient =
          n.clientId === selectedClientObj.id ||
          (selectedClientObj.name && n.clientId?.toLowerCase() === selectedClientObj.name.toLowerCase()) ||
          (selectedClientObj.fantasyName && n.clientId?.toLowerCase() === selectedClientObj.fantasyName.toLowerCase());
        if (!matchClient) return false;
      }
      if (activeQuarter && (n as any).quarter && (n as any).quarter !== activeQuarter) return false;
      return !n.read && !n.isResolved;
    }).length;

    const scopedPropAlerts = buildPropertySystemAlerts(
      selectedClientObj ? allProperties.filter((p) => p.clientId === selectedClientObj.id) : allProperties,
      visibleClients
    ).filter((a) => !a.isResolved).length;

    const scopedLeadAlerts = buildLandingLeadSystemAlerts(
      selectedClientObj ? allLeads.filter((l) => l.clientId === selectedClientObj.id) : allLeads,
      selectedClientObj ? [] : allAgencyContacts,
      visibleClients
    ).filter((a) => !a.isResolved).length;

    const CUTOFF_MS = new Date('2026-10-15T00:00:00Z').getTime();
    let pendingCardCommentsAndAlerts = 0;
    const scopedCamps = (selectedClientObj ? clientFilteredCampaigns : allCampaigns).filter(
      (camp) => !activeQuarter || matchesCampaignQuarter(camp, activeQuarter)
    );
    scopedCamps.forEach((camp) => {
      if (!selectedClientObj && !isAdmin && !isDirector) {
        const belongsToVisible = visibleClients.some((vc) => matchesCampaignClient(camp, vc.id, visibleClients, vc));
        if (!belongsToVisible) return;
      }
      (camp.sprints || []).forEach((sp) => {
        (sp.weeks || []).forEach((wk) => {
          (wk.contents || []).forEach((ct) => {
            const seenInCard = new Set<string>();
            (ct.comments || []).forEach((comm, idx) => {
              const id = comm.id || `${ct.id}-c-${idx}-${comm.timestamp}`;
              const ts = parseTimestamp(comm.timestamp);
              const resolved = comm.isResolved === true || (ts > 0 && ts < CUTOFF_MS);
              if (!resolved && !seenInCard.has(id)) {
                seenInCard.add(id);
                pendingCardCommentsAndAlerts += 1;
              }
            });
            (ct.feedbackHistory || []).forEach((comm, idx) => {
              const id = comm.id || `${ct.id}-fb-${idx}-${comm.timestamp}`;
              const ts = parseTimestamp(comm.timestamp);
              const resolved = comm.isResolved === true || (ts > 0 && ts < CUTOFF_MS);
              if (!resolved && !seenInCard.has(id)) {
                seenInCard.add(id);
                pendingCardCommentsAndAlerts += 1;
              }
            });
            if (ct.feedbackNotes && ct.feedbackNotes.trim() !== '') {
              const noteTs = parseTimestamp(ct.createdAt);
              const resolved = ct.feedbackResolved === true || (noteTs > 0 && noteTs < CUTOFF_MS);
              if (!resolved) {
                pendingCardCommentsAndAlerts += 1;
              }
            }
          });
        });
      });
    });

    return scopedNotifications + scopedPropAlerts + scopedLeadAlerts + pendingCardCommentsAndAlerts;
  }, [
    allNotifications,
    allProperties,
    allLeads,
    allAgencyContacts,
    allCampaigns,
    clientFilteredCampaigns,
    visibleClients,
    selectedClientObj,
    activeQuarter,
    authUser,
    isAdmin,
    isDirector,
  ]);

  useEffect(() => {
    const isStandalonePublic =
      publicRoute.kind === 'service_order' ||
      publicRoute.kind === 'property' ||
      publicRoute.kind === 'pillar' ||
      publicRoute.kind === 'agent_landing';
    if (!authUser || isStandalonePublic) return;
    document.title =
      unreadNotifications > 0
        ? `(${unreadNotifications}) Estudio Coach — Sistema Operativo`
        : 'Estudio Coach — Sistema Operativo';
  }, [unreadNotifications, authUser, publicRoute.kind]);

  // --- Render standalone public routes BEFORE workspace gate ---
  if (resolvingPublicRoute) {
    return (
      <>
        <Toaster position="top-right" richColors />
        <FullscreenSpinner label="Cargando Estudio Coach..." />
      </>
    );
  }

  if (publicRoute.kind === 'service_order') {
    return (
      <Suspense fallback={<FullscreenSpinner label="Cargando catálogo de servicios..." />}>
        <Toaster position="top-right" richColors />
        <PublicServiceOrderView
          onOrderCreated={(newOrder) => {
            setAllSingleClientOrders((prev) => [newOrder, ...prev]);
          }}
        />
      </Suspense>
    );
  }

  if (publicRoute.kind === 'property') {
    return (
      <Suspense fallback={<FullscreenSpinner label="Cargando propiedad..." />}>
        <Toaster position="top-right" richColors />
        <PropertyShowcase
          property={publicRoute.property}
          clientId={publicRoute.property.clientId}
          hideCloseButton
          onClose={() => {
            window.location.href = '/';
          }}
        />
      </Suspense>
    );
  }

  if (publicRoute.kind === 'pillar') {
    return (
      <Suspense fallback={<FullscreenSpinner label="Cargando guía de barrio..." />}>
        <Toaster position="top-right" richColors />
        <NeighborhoodPillarPublicView pillar={publicRoute.pillar} properties={publicRoute.properties} />
      </Suspense>
    );
  }

  if (publicRoute.kind === 'agent_landing') {
    return (
      <Suspense fallback={<FullscreenSpinner label="Cargando landing..." />}>
        <Toaster position="top-right" richColors />
        <PublicLandingView config={publicRoute.landing} />
      </Suspense>
    );
  }

  if (publicRoute.kind === 'agency_web' && !authUser) {
    return (
      <Suspense fallback={<FullscreenSpinner label="Cargando Estudio Coach..." />}>
        <Toaster position="top-right" richColors />
        <AgencyWebApp
          onLoginClick={() => {
            setShowAuthModal(true);
          }}
        />
        <AuthPortal
          mode="modal"
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          onExitToWeb={() => setShowAuthModal(false)}
          loginError={loginError}
          setLoginError={setLoginError}
          resetPasswordCode={resetPasswordCode}
          setResetPasswordCode={setResetPasswordCode}
          onSubmitLogin={handleEmailLogin}
          onGoogleLogin={handleGoogleLogin}
          hasPendingDeepLink={Boolean(pendingDeepLinkCardId)}
        />
      </Suspense>
    );
  }

  if (!authReady) {
    return (
      <>
        <Toaster position="top-right" richColors />
        <FullscreenSpinner label="Verificando sesión..." />
      </>
    );
  }

  if (!authUser || publicRoute.kind === 'login') {
    return (
      <>
        <Toaster position="top-right" richColors />
        <AuthPortal
          mode="page"
          isOpen
          onExitToWeb={() => {
            window.history.pushState({}, '', '/');
            setPathname('/');
          }}
          loginError={loginError}
          setLoginError={setLoginError}
          resetPasswordCode={resetPasswordCode}
          setResetPasswordCode={setResetPasswordCode}
          onSubmitLogin={handleEmailLogin}
          onGoogleLogin={handleGoogleLogin}
          hasPendingDeepLink={Boolean(pendingDeepLinkCardId)}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex overflow-x-clip max-w-full">
      <Toaster position="top-right" richColors />

      {/* Mobile Sidebar Backdrop */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen ${
          isSidebarCollapsed ? 'w-72 lg:w-20' : 'w-72'
        } bg-[#0F172A] text-white flex flex-col shrink-0 transition-all duration-300 ease-in-out ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className={`p-4 sm:p-5 flex items-center ${isSidebarCollapsed ? 'lg:justify-center' : 'justify-between'} justify-between border-b border-white/10`}>
          <div className="flex items-center gap-3 overflow-hidden">
            <Logo className="w-9 h-9 sm:w-10 sm:h-10 shrink-0" showText={!isSidebarCollapsed} variant="light" />
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              title={isSidebarCollapsed ? "Desplegar menú lateral" : "Plegar menú lateral"}
              aria-label={isSidebarCollapsed ? "Desplegar menú lateral" : "Plegar menú lateral"}
            >
              {isSidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <nav className={`flex-1 overflow-y-auto ${isSidebarCollapsed ? 'px-2' : 'px-4'} py-5 space-y-5 custom-scrollbar`}>
          {navGroups.map((group, groupIdx) => {
            const visibleItems = group.items.filter((item) => {
              if (item === 'clientes_unicos') return canAccessClientesUnicos;
              if (item === 'cobranzas') return canAccessCobranzas;
              if (item === 'liquidaciones_equipo') return canAccessLiquidacionesEquipo;
              if (item === 'dashboard_contable') return canAccessDashboardContable;
              if (item === 'finance') return canAccessFinance;
              return allowedModules.includes(item);
            });
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.title} className="space-y-1.5">
                {isSidebarCollapsed ? (
                  groupIdx > 0 && <div className="h-px bg-white/10 my-2 mx-2" />
                ) : (
                  <p className="px-3 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 truncate">
                    {group.title}
                  </p>
                )}
                {visibleItems.map((mod) => {
                  const meta = moduleMeta[mod];
                  const isActive = activeTab === mod;
                  
                  if (isSidebarCollapsed) {
                    return (
                      <button
                        key={mod}
                        type="button"
                        onMouseEnter={() => preloadModuleChunk(mod)}
                        onClick={() => handleTabSelect(mod)}
                        title={meta.label}
                        className={`w-full flex items-center justify-center p-3 rounded-xl transition-all cursor-pointer relative group ${
                          isActive
                            ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="shrink-0">{meta.icon}</span>
                        {mod === 'notifications' && unreadNotifications > 0 && (
                          <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-[#0F172A]" />
                        )}
                      </button>
                    );
                  }

                  return (
                    <button
                      key={mod}
                      type="button"
                      onMouseEnter={() => preloadModuleChunk(mod)}
                      onClick={() => handleTabSelect(mod)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3 truncate">
                        <span className="shrink-0">{meta.icon}</span>
                        <span className="truncate">{meta.label}</span>
                      </span>
                      {mod === 'notifications' && unreadNotifications > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black tabular-nums">
                          {unreadNotifications}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {isSidebarCollapsed ? (
          <div className="p-3 border-t border-white/10 space-y-3 flex flex-col items-center">
            <button
              type="button"
              onClick={() => setIsUserProfileOpen(true)}
              title={`${authUser.name} (${authUser.role})`}
              className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-sm shrink-0 overflow-hidden hover:ring-2 hover:ring-blue-400 transition-all cursor-pointer"
            >
              {authUser.avatar ? (
                <img src={authUser.avatar} alt={authUser.name} className="w-full h-full object-cover" />
              ) : (
                (authUser.name || 'U').charAt(0).toUpperCase()
              )}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              title="Cerrar sesión"
              className="p-2.5 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 transition-colors cursor-pointer"
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <div className="p-4 border-t border-white/10 space-y-2">
            <button
              type="button"
              onClick={() => setIsUserProfileOpen(true)}
              className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/10 transition-colors text-left cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-sm shrink-0 overflow-hidden">
                {authUser.avatar ? (
                  <img src={authUser.avatar} alt={authUser.name} className="w-full h-full object-cover" />
                ) : (
                  (authUser.name || 'U').charAt(0).toUpperCase()
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{authUser.name}</p>
                <p className="text-[10px] text-slate-400 uppercase tracking-wider truncate">{authUser.role}</p>
              </div>
            </button>

            <div className="flex items-center gap-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={handleSignOut}
                className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut size={14} />
                Salir
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Workspace Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-2.5 w-full min-w-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 text-[#0F172A] shrink-0 cursor-pointer"
              aria-label="Abrir menú lateral"
            >
              <Menu size={18} />
            </button>
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="hidden lg:flex items-center justify-center p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer shrink-0"
              title={isSidebarCollapsed ? "Desplegar menú lateral" : "Plegar menú lateral"}
              aria-label={isSidebarCollapsed ? "Desplegar menú lateral" : "Plegar menú lateral"}
            >
              {isSidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
            <span className="text-xs font-black uppercase tracking-wider sm:tracking-widest text-[#0F172A] truncate">
              {moduleMeta[activeTab]?.label || 'Estudio Coach'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end min-w-0">
            {/* Client Selector */}
            <button
              type="button"
              onClick={() => setIsClientPickerOpen(true)}
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-blue-300 text-xs font-bold text-[#0F172A] transition-colors cursor-pointer min-w-0 max-w-[175px] sm:max-w-[260px]"
            >
              <Building2 size={14} className="text-blue-600 shrink-0" />
              <span className="truncate">
                {loadingShell && allClients.length === 0
                  ? 'Cargando cuentas...'
                  : activeClientId === 'all' || !activeClientId
                    ? 'Todas las cuentas'
                    : selectedClientObj?.fantasyName || selectedClientObj?.name || 'Cuenta'}
              </span>
              <ChevronDown size={14} className="text-slate-400 shrink-0" />
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Active Year + Quarter Selector */}
              <div className="flex items-center bg-slate-100 p-0.5 sm:p-1 rounded-xl border border-slate-200/60 shrink-0">
                <span className="hidden md:inline-block px-2 py-1 text-[10px] font-black text-slate-500 border-r border-slate-200/80 mr-0.5 tabular-nums">
                  {activeYear}
                </span>
                {(['Q1', 'Q2', 'Q3', 'Q4'] as Quarter[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setActiveQuarter(q)}
                    className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                      activeQuarter === q
                        ? 'bg-white text-blue-600 shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>

              {quickAccessTab && allowedModules.includes(quickAccessTab) && (
                <button
                  type="button"
                  onClick={() => handleTabSelect(quickAccessTab)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setIsSelectingQuickAccess(true);
                  }}
                  title="Acceso rápido (clic derecho para personalizar)"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-blue-600 text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {moduleMeta[quickAccessTab]?.icon}
                  <span>{moduleMeta[quickAccessTab]?.label}</span>
                </button>
              )}

              {allowedModules.includes('notifications') && (
                <button
                  type="button"
                  onMouseEnter={() => preloadModuleChunk('notifications')}
                  onClick={() => handleTabSelect('notifications')}
                  className={`relative p-2 rounded-xl border transition-colors shrink-0 cursor-pointer ${
                    activeTab === 'notifications'
                      ? 'border-blue-300 bg-blue-50 text-blue-600'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                  }`}
                  title="Centro de Notificaciones y Comentarios"
                  aria-label="Centro de Notificaciones y Comentarios"
                >
                  <Bell size={15} className={unreadNotifications > 0 ? 'text-blue-600' : ''} />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center ring-2 ring-white tabular-nums">
                      {unreadNotifications > 99 ? '99+' : unreadNotifications}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => loadWorkspaceData(true)}
                disabled={refreshingData}
                className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors shrink-0 cursor-pointer"
                title="Sincronizar datos desde Firebase"
              >
                <RefreshCw size={15} className={refreshingData ? 'animate-spin text-blue-600' : ''} />
              </button>
            </div>
          </div>
        </header>

        {/* Active Module Content */}
        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full min-w-0 mx-auto">
          <Suspense fallback={<FullscreenSpinner />}>
            {activeTab === 'prioridades' && (
              <PrioridadesModule
                clients={visibleClients}
                campaigns={clientFilteredCampaigns}
                allCampaigns={allCampaigns}
                users={allUsers}
                currentUser={authUser}
                isAdmin={isAdmin}
                activeQuarter={activeQuarter}
                activeClientId={activeClientId}
                client={selectedClientObj || undefined}
                onUpdateContentFields={handleUpdateContentFields}
                onNavigateToContent={(contentId) => {
                  const found = allCampaigns
                    .flatMap((c) => c.sprints || [])
                    .flatMap((s) => s.weeks || [])
                    .flatMap((w) => w.contents || [])
                    .find((c) => c.id === contentId);
                  if (found) setSelectedContent(found);
                }}
                onRequestAllClientsCampaigns={() => {
                  setActiveClientId('all');
                }}
              />
            )}

            {activeTab === 'notifications' && (
              <NotificationsModule
                notifications={allNotifications}
                clients={visibleClients}
                campaigns={allCampaigns}
                tasks={allTasks}
                properties={allProperties}
                leads={allLeads}
                agencyContacts={allAgencyContacts}
                currentUser={authUser}
                activeQuarter={activeQuarter}
                client={selectedClientObj || undefined}
                onUpdateNotification={async (id, upd) => {
                  setAllNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, ...upd } : n)));
                  await updateDoc(doc(db, 'notifications', id), cleanFirestoreData(upd));
                  invalidateFsCache('notifications');
                }}
                onResolvePropertyAlert={async (propertyId, alertKind, resolutionKey, resolved) => {
                  const field =
                    alertKind === 'exclusivity_15d'
                      ? 'exclusivity15DaysAlertResolvedEnd'
                      : 'market15DaysAlertResolvedStart';
                  const value = resolved ? resolutionKey : '';
                  setAllProperties((prev) =>
                    prev.map((p) => (p.id === propertyId ? { ...p, [field]: value } : p))
                  );
                  await updateDoc(doc(db, 'properties', propertyId), { [field]: value });
                  invalidateFsCache('properties');
                }}
                onResolveLandingAlert={async (leadSource, leadId, resolved) => {
                  if (leadSource === 'agent_landing') {
                    setAllLeads((prev) =>
                      prev.map((l) => (l.id === leadId ? { ...l, alertResolved: resolved } : l))
                    );
                    await updateDoc(doc(db, 'leads', leadId), { alertResolved: resolved });
                    invalidateFsCache('leads');
                  } else {
                    setAllAgencyContacts((prev) =>
                      prev.map((c) => (c.id === leadId ? { ...c, alertResolved: resolved } : c))
                    );
                    await updateDoc(doc(db, 'agency_contacts', leadId), { alertResolved: resolved });
                    invalidateFsCache('agency_contacts');
                  }
                }}
                onSelectLandingLead={(leadSource, leadClientId) => {
                  if (leadSource === 'agent_landing') {
                    if (leadClientId) setActiveClientId(leadClientId);
                    handleTabSelect('landing');
                  }
                }}
                onResolveAllNotifications={async () => {
                  const pendingIds = allNotifications
                    .filter((n) => n.type !== 'comentario' && (n as any).type !== 'comment' && (!n.read || !n.isResolved))
                    .map((n) => n.id);
                  setAllNotifications((prev) =>
                    prev.map((n) =>
                      n.type !== 'comentario' && (n as any).type !== 'comment'
                        ? { ...n, read: true, isResolved: true }
                        : n
                    )
                  );
                  await Promise.allSettled(
                    pendingIds.map((id) =>
                      updateDoc(doc(db, 'notifications', id), { read: true, isResolved: true })
                    )
                  );
                  invalidateFsCache('notifications');
                }}
                onNavigateToContent={(contentId) => {
                  const found = allCampaigns
                    .flatMap((c) => c.sprints || [])
                    .flatMap((s) => s.weeks || [])
                    .flatMap((w) => w.contents || [])
                    .find((c) => c.id === contentId);
                  if (found) setSelectedContent(found);
                }}
                onSelectProperty={(prop) => {
                  setFocusedPropertyId(prop.id);
                  handleTabSelect('properties');
                }}
                onToggleResolveComment={handleToggleResolveComment}
                onAddCommentToContent={handleAddCommentToContent}
              />
            )}

            {(activeTab === 'calendar' ||
              activeTab === 'editor' ||
              activeTab === 'diseno' ||
              activeTab === 'publicador') && (
              <CampaignDndProvider
                sprints={visibleSprints}
                isDirector={isDirector}
                currentUser={authUser}
                onSyncCampaignSprints={handleSyncPrimaryCampaignSprints}
              >
                {activeTab === 'calendar' && (
                  <CalendarStrategyView
                    activeQuarter={activeQuarter}
                    activeClientId={activeClientId}
                    clients={visibleClients}
                    selectedClientObj={selectedClientObj}
                    users={allUsers}
                    currentUser={authUser}
                    isAdmin={isAdmin}
                    isDirector={isDirector}
                    isEditor={isEditor}
                    isDesigner={isDesigner}
                    isPublisher={isPublisher}
                    isClient={isClient}
                    sprints={visibleSprints}
                    visibleSprints={visibleSprints}
                    collapsedSprints={collapsedSprints}
                    setCollapsedSprints={setCollapsedSprints}
                    calendarViewMode={calendarViewMode}
                    setCalendarViewMode={setCalendarViewMode}
                    calendarSearchQuery={calendarSearchQuery}
                    setCalendarSearchQuery={setCalendarSearchQuery}
                    onSyncCampaignSprints={handleSyncPrimaryCampaignSprints}
                    onUpdateContentDate={handleUpdateContentDate}
                    onUpdateContentField={handleUpdateContentField}
                    onUpdateSprintField={handleUpdateSprintField}
                    onUpdateStoriesForSprint={handleUpdateStoriesForSprint}
                    onSelectContent={setSelectedContent}
                    onOpenAddingToWeek={setAddingToWeek}
                    onRequestDeleteContent={setDeleteConfirmation}
                    onRequestDeleteSprint={setDeleteSprintConfirmation}
                    onOpenTemplateModal={() => setIsTemplateModalOpen(true)}
                    onOpenImportModal={() => setIsImportModalOpen(true)}
                  />
                )}

                {activeTab === 'publicador' && (
                  <PublisherView
                    visibleSprints={visibleSprints}
                    collapsedSprints={collapsedSprints}
                    setCollapsedSprints={setCollapsedSprints}
                    activeQuarter={activeQuarter}
                    users={allUsers}
                    selectedClientObj={selectedClientObj}
                    isDirector={isDirector}
                    currentUser={authUser}
                    onSelectContent={setSelectedContent}
                    onUpdateContentDate={handleUpdateContentDate}
                    onUpdateContentField={handleUpdateContentField}
                    onUpdateStoriesForSprint={handleUpdateStoriesForSprint}
                  />
                )}

                {(activeTab === 'editor' || activeTab === 'diseno') && (
                  <ProductionQueueView
                    activeTab={activeTab}
                    visibleSprints={visibleSprints}
                    collapsedSprints={collapsedSprints}
                    setCollapsedSprints={setCollapsedSprints}
                    productionViewMode={productionViewMode}
                    setProductionViewMode={setProductionViewMode}
                    productionStatusFilter={productionStatusFilter}
                    setProductionStatusFilter={setProductionStatusFilter}
                    productionFormatFilter={productionFormatFilter}
                    setProductionFormatFilter={setProductionFormatFilter}
                    isAdmin={isAdmin}
                    isDirector={isDirector}
                    isPublisher={isPublisher}
                    isDesigner={isDesigner}
                    users={allUsers}
                    onSelectContent={setSelectedContent}
                    onOpenFeedbackModal={() => setIsFeedbackModalOpen(true)}
                    onMarkAsPublished={(contentId) =>
                      handleUpdateContentField(contentId, 'status', 'Publicado')
                    }
                  />
                )}
              </CampaignDndProvider>
            )}

            {activeTab === 'filmmaker' && (
              <FilmmakerModule
                clients={visibleClients}
                allCampaigns={allCampaigns}
                properties={allProperties}
                shootings={filteredShootings}
                users={allUsers}
                activeQuarter={activeQuarter}
                activeClientId={activeClientId}
                currentUser={authUser}
                onClientPickerOpen={() => setIsClientPickerOpen(true)}
                onAddShooting={handleAddShooting}
                onUpdateShooting={handleUpdateShooting}
                onDeleteShooting={handleDeleteShooting}
                onUpdateContent={handleUpdateContentFields}
                onUpdateMultipleContent={handleUpdateMultipleContent}
              />
            )}

            {activeTab === 'stats' && (
              <>
                <StatsOverviewView
                  allCampaigns={allCampaigns}
                  allClientSprints={visibleSprints}
                  activeClientId={activeClientId}
                  activeQuarter={activeQuarter}
                  onSelectContent={setSelectedContent}
                  onOpenImport={() => setIsImportModalOpen(true)}
                  onOpenStoriesImport={() => setIsStoriesImportModalOpen(true)}
                  onOpenRankingModal={() => setIsRankingModalOpen(true)}
                  onOpenStoriesRankingModal={() => setIsStoriesRankingModalOpen(true)}
                />
                <StatsPerformanceModals
                  allClientSprints={visibleSprints}
                  visibleSprints={visibleSprints}
                  campaigns={clientFilteredCampaigns}
                  allCampaigns={allCampaigns}
                  allClients={allClients}
                  selectedClientObj={selectedClientObj}
                  activeClientId={activeClientId}
                  activeQuarter={activeQuarter}
                  isRankingModalOpen={isRankingModalOpen}
                  onCloseRankingModal={() => setIsRankingModalOpen(false)}
                  isPerformanceModalOpen={isPerformanceModalOpen}
                  onClosePerformanceModal={() => setIsPerformanceModalOpen(false)}
                  isStoriesRankingModalOpen={isStoriesRankingModalOpen}
                  onCloseStoriesRankingModal={() => setIsStoriesRankingModalOpen(false)}
                  isStoriesPerformanceModalOpen={isStoriesPerformanceModalOpen}
                  onCloseStoriesPerformanceModal={() => setIsStoriesPerformanceModalOpen(false)}
                  isStoriesImportModalOpen={isStoriesImportModalOpen}
                  onCloseStoriesImportModal={() => setIsStoriesImportModalOpen(false)}
                  onOpenStoriesImportModal={() => setIsStoriesImportModalOpen(true)}
                  onOpenStoriesPerformanceModal={() => setIsStoriesPerformanceModalOpen(true)}
                  isImportModalOpen={isImportModalOpen}
                  onCloseImportModal={() => setIsImportModalOpen(false)}
                  onOpenImportModal={() => setIsImportModalOpen(true)}
                  onOpenPerformanceModal={() => setIsPerformanceModalOpen(true)}
                  onSelectContent={setSelectedContent}
                  onSetImporting={setIsImporting}
                  onCampaignsUpdated={(updates) => {
                    setAllCampaigns((prev) =>
                      prev.map((c) => (updates[c.id] ? { ...c, ...updates[c.id] } : c))
                    );
                  }}
                />
              </>
            )}

            {activeTab === 'community_manager' && (
              <CommunityManagerModule
                followers={filteredFollowers}
                onAddInteraction={(username, type) => handleAddFollowerInteraction(username, type, 'audience')}
                onDeleteFollower={handleDeleteFollower}
                isAdmin={isAdmin}
                activeQuarter={activeQuarter}
                activeYear={activeYear}
                activeClientId={activeClientId || undefined}
                activeClientName={selectedClientObj?.fantasyName || selectedClientObj?.name}
              />
            )}

            {activeTab === 'seguimiento_organico' && (
              <OrganicFollowUpModule
                followers={filteredFollowers}
                organicFollows={filteredOrganicFollows}
                onAddOrganicFollows={handleAddOrganicFollows}
                onDeleteOrganicFollow={handleDeleteOrganicFollow}
                onUpdateOrganicFollowStatus={handleUpdateOrganicFollowStatus}
                onUpdateOrganicFollowTrash={handleUpdateOrganicFollowTrash}
                onAddInteraction={(username, type) => handleAddFollowerInteraction(username, type, 'organic')}
                completedWeeks={allNotifications
                  .filter((n) => n.id.startsWith('notif_org_week_') && typeof n.target === 'string')
                  .map((n) => n.target as string)}
                onCompleteWeek={async (month, week, count) => {
                  const cId =
                    activeClientId && activeClientId !== 'all'
                      ? activeClientId
                      : visibleClients[0]?.id || 'global';
                  await notifyWeeklyOrganicFollowCompleted(cId, month, week, count);
                  toast.success(`Semana W${week} (${month}) marcada como terminada y notificada.`);
                }}
                isAdmin={isAdmin}
                activeQuarter={activeQuarter}
                activeYear={activeYear}
                activeClientId={activeClientId || undefined}
                activeClientName={selectedClientObj?.fantasyName || selectedClientObj?.name}
              />
            )}

            {activeTab === 'cercania' && <GravityMapModule followers={filteredFollowers} />}

            {activeTab === 'estadisticas_organico' && (
              <OrganicStatsModule
                followers={filteredFollowers}
                organicFollows={filteredOrganicFollows}
                activeQuarter={activeQuarter}
                activeYear={activeYear}
                activeClientId={activeClientId || undefined}
                activeClientName={selectedClientObj?.fantasyName || selectedClientObj?.name}
              />
            )}

            {activeTab === 'properties' && (
              <PropertyModule
                properties={filteredProperties}
                contacts={filteredContacts}
                onUpdateProperty={handleUpdateProperty}
                onAddProperty={handleAddProperty}
                onDeleteProperty={handleDeleteProperty}
                onViewContact={(contactId) => {
                  setFocusedContactId(contactId);
                  handleTabSelect('crm');
                }}
                activeQuarter={activeQuarter}
                allContents={allClientContents}
                onContentClick={setSelectedContent}
                initialPropertyId={focusedPropertyId}
                activeClientId={activeClientId || undefined}
                clients={visibleClients}
                currentUser={authUser}
              />
            )}

            {activeTab === 'cliente' && (
              <ClientPlanView
                clients={visibleClients}
                activeClientId={activeClientId}
                sprints={visibleSprints}
                visibleSprints={visibleSprints}
                onSelectStorySprint={setSelectedStorySprint}
                onSelectContent={setSelectedContent}
              />
            )}

            {activeTab === 'brand' && (
              <BrandModule
                activeClientId={activeClientId || visibleClients[0]?.id || ''}
                clients={visibleClients}
                activeQuarter={activeQuarter}
                users={allUsers}
                onSelectClient={setActiveClientId}
              />
            )}

            {activeTab === 'anuncios' && (
              <AdsModule
                currentUser={authUser}
                clients={visibleClients}
                globalContacts={filteredContacts}
                globalMatriz={allContacts}
                properties={filteredProperties}
                activeClientId={activeClientId}
                onClientPickerOpen={() => setIsClientPickerOpen(true)}
                onAddContact={handleAddContact}
                onUpdateContact={(c) => handleUpdateContact(c)}
                onDeleteContact={handleDeleteContact}
                onDeleteMultipleContacts={handleDeleteMultipleContacts}
                onImportBulk={handleImportBulkContacts}
                onAddFromMatriz={() => {}}
              />
            )}

            {activeTab === 'landing' && (
              <LandingModule
                clients={visibleClients}
                activeClientId={activeClientId}
                leads={filteredLeads}
                activeQuarter={activeQuarter}
                onUpdateLeadStatus={async (leadId, status) => {
                  setAllLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status } : l)));
                  await updateDoc(doc(db, 'leads', leadId), { status });
                  invalidateFsCache('leads');
                }}
                onDeleteLead={async (leadId) => {
                  setAllLeads((prev) => prev.filter((l) => l.id !== leadId));
                  await deleteDoc(doc(db, 'leads', leadId));
                  invalidateFsCache('leads');
                }}
                onNavigateToPropertyLandings={() => handleTabSelect('property_landings')}
              />
            )}

            {activeTab === 'property_landings' && (
              <PropertyLandingsModule
                clients={visibleClients}
                activeClientId={activeClientId}
                properties={filteredProperties}
                activeQuarter={activeQuarter}
                onNavigateToAgentLanding={() => handleTabSelect('landing')}
                onClientChange={setActiveClientId}
              />
            )}

            {activeTab === 'pixel_guide' && <MetaPixelGuideModule />}

            {activeTab === 'crm' && (
              <CRMModule
                contacts={filteredContacts}
                matrizDeDatos={allContacts}
                properties={filteredProperties}
                followers={filteredFollowers}
                clients={visibleClients}
                activeClientId={activeClientId}
                currentUser={authUser}
                onClientPickerOpen={() => setIsClientPickerOpen(true)}
                onAddContact={handleAddContact}
                onUpdateContact={handleUpdateContact}
                onDeleteContact={handleDeleteContact}
                onDeleteMultipleContacts={handleDeleteMultipleContacts}
                onImportBulk={handleImportBulkContacts}
                onAddFromMatriz={() => {}}
                initialContactId={focusedContactId}
              />
            )}

            {activeTab === 'appointments' && (
              <ContactCalendar
                contacts={filteredContacts}
                currentUser={authUser}
                onOpenContact={setSelectedContactModal}
                onUpdateAppointment={(contactId, appointmentId, newDate) => {
                  const target = allContacts.find((c) => c.id === contactId);
                  if (!target) return;
                  const updated: Contact = {
                    ...target,
                    appointments: (target.appointments || []).map((a) =>
                      a.id === appointmentId ? { ...a, date: newDate } : a
                    ),
                  };
                  void handleUpdateContact(updated);
                }}
              />
            )}

            {activeTab === 'clientes_unicos' && (
              <ClientesUnicosModule
                clients={allClients}
                services={allServices}
                orders={allSingleClientOrders}
                activeQuarter={activeQuarter}
                onAddOrder={handleAddSingleClientOrder}
                onUpdateOrder={handleUpdateSingleClientOrder}
                onDeleteOrder={handleDeleteSingleClientOrder}
                onNavigateToTab={(tab) => {
                  if (tab === 'finance:billing') {
                    setFinanceInitialTab('billing');
                    handleTabSelect('cobranzas');
                  } else if (tab === 'finance:dashboard') {
                    setFinanceInitialTab('dashboard');
                    handleTabSelect('dashboard_contable');
                  } else if (tab === 'finance') {
                    setFinanceInitialTab('gantt');
                    handleTabSelect('cobranzas');
                  } else {
                    handleTabSelect(tab as AppModule);
                  }
                }}
              />
            )}

            {(activeTab === 'cobranzas' ||
              activeTab === 'liquidaciones_equipo' ||
              activeTab === 'dashboard_contable' ||
              activeTab === 'finance') && (
              financeUnlocked ? (
                <FinanceModule
                  section={
                    activeTab === 'liquidaciones_equipo'
                      ? 'equipo_pagos'
                      : activeTab === 'dashboard_contable'
                        ? 'dashboard'
                        : 'cobranzas'
                  }
                  clients={allClients}
                  users={allUsers}
                  services={allServices}
                  agreements={allAgreements}
                  outputs={allTeamOutputs}
                  payouts={allPayouts}
                  elementValues={allElementValues}
                  campaigns={allCampaigns}
                  singleClientOrders={allSingleClientOrders}
                  activeQuarter={activeQuarter}
                  selectedClientId={activeClientId || 'all'}
                  initialTab={
                    activeTab === 'liquidaciones_equipo'
                      ? (financeInitialTab === 'payouts' ? 'payouts' : 'team_gantt')
                      : activeTab === 'dashboard_contable'
                        ? 'dashboard'
                        : (['gantt', 'billing', 'services'].includes(financeInitialTab) ? financeInitialTab : 'gantt')
                  }
                  onAddService={handleAddService}
                  onUpdateService={handleUpdateService}
                  onDeleteService={handleDeleteService}
                  onAddElementValue={handleAddElementValue}
                  onAddAgreement={handleAddAgreement}
                  onUpdateAgreement={handleUpdateAgreement}
                  onUpdateOutput={handleUpdateOutput}
                  onUpdateElement={handleUpdateElementValue}
                  onDeleteElement={handleDeleteElementValue}
                  onApprovePayout={handleApprovePayout}
                  onUpdateSingleClientOrder={handleUpdateSingleClientOrder}
                  onDeleteSingleClientOrder={handleDeleteSingleClientOrder}
                  onDeleteAgreement={handleDeleteAgreement}
                  onNavigateToContent={(contentId) => {
                    const found = allCampaigns
                      .flatMap((c) => c.sprints || [])
                      .flatMap((s) => s.weeks || [])
                      .flatMap((w) => w.contents || [])
                      .find((c) => c.id === contentId);
                    if (found) setSelectedContent(found);
                  }}
                  onNavigateToClientesUnicos={() => handleTabSelect('clientes_unicos')}
                  onTabChange={(t) =>
                    setFinanceInitialTab(t as 'gantt' | 'team_gantt' | 'dashboard' | 'billing' | 'payouts' | 'services')
                  }
                />
              ) : (
                <FinancePasscodeGate onUnlock={() => setFinanceUnlocked(true)} />
              )
            )}

            {activeTab === 'admin' && (
              <AdminDashboardView
                isAdmin={isAdmin}
                clients={visibleClients}
                allClients={allClients}
                allCampaigns={allCampaigns}
                activeClientId={activeClientId}
                activeQuarter={activeQuarter}
                setActiveQuarter={setActiveQuarter}
                quarterSettings={quarterSettings}
                setQuarterSettings={async (qs) => {
                  const prevQs = quarterSettings;
                  setQuarterSettings(qs);
                  try {
                    await setDoc(doc(db, 'settings', 'quarters'), cleanFirestoreData(qs));
                    invalidateFsCache('settings');
                  } catch (err) {
                    setQuarterSettings(prevQs);
                    handleFirestoreError(err, OperationType.WRITE, 'settings/quarters');
                    throw err;
                  }
                }}
                onResetAllTeamsLocal={() => loadWorkspaceData(true)}
                onCampaignsReloaded={(raw) => {
                  invalidateFsCache('campaigns');
                  setAllCampaigns(mergeDuplicateCampaigns(raw, allClients));
                }}
              />
            )}

            {activeTab === 'celulas_trabajo' && (
              <CelulasTrabajoModule
                workCells={allWorkCells}
                clients={allClients}
                users={allUsers}
                campaigns={allCampaigns}
                agreements={allAgreements}
                outputs={allTeamOutputs}
                payouts={allPayouts}
                services={allServices}
                elementValues={allElementValues}
                singleClientOrders={allSingleClientOrders}
                properties={allProperties}
                leads={allLeads}
                organicFollows={allOrganicFollows}
                contacts={allContacts}
                activeQuarter={activeQuarter}
                canEdit={isFinanceStaff}
                onSaveCell={handleSaveWorkCell}
                onDeleteCell={handleDeleteWorkCell}
              />
            )}

            {activeTab === 'migracion_trimestres' && (
              <DataMigrationModule
                clients={allClients}
                allCampaigns={allCampaigns}
                allProperties={allProperties}
                activeQuarter={activeQuarter}
                isAdmin={isAdmin}
                currentUser={authUser}
                onMigrationComplete={() => loadWorkspaceData(true)}
              />
            )}

            {activeTab === 'auditoria_actividad' && (
              <AuditoriaActividadModule
                clients={allClients}
                users={allUsers}
                allCampaigns={allCampaigns}
                campaigns={clientFilteredCampaigns}
                activeQuarter={activeQuarter}
                activeClientId={activeClientId}
                client={selectedClientObj || undefined}
              />
            )}

            {activeTab === 'cierre_anio' && (
              <YearClosingModule
                activeYear={activeYear}
                quarterSettings={quarterSettings}
                isAdmin={isAdmin}
                currentUser={{ id: authUser.id, name: authUser.name }}
                onYearRolloverComplete={async (nextQs) => {
                  setQuarterSettings(nextQs);
                  setActiveQuarter(nextQs.defaultQuarter || 'Q1');
                  await loadWorkspaceData(true);
                }}
                onNavigateToArchive={() => handleTabSelect('archivo_historico')}
              />
            )}

            {activeTab === 'archivo_historico' && (
              <AnnualArchiveModule
                activeYear={activeYear}
                clients={allClients}
                currentUser={{ id: authUser.id, name: authUser.name }}
                onMigrationComplete={async () => {
                  await loadWorkspaceData(true);
                }}
              />
            )}

            {activeTab === 'users' && (
              <UserManagement
                users={allUsers}
                clients={allClients}
                calendarContents={allClientContents}
                rolePermissions={rolePermissions}
                onResetDefaultRolePermissions={async () => {
                  const prevPerms = rolePermissions;
                  const nextPerms: Record<string, AppModule[]> = { ...DEFAULT_ROLE_PERMISSIONS };
                  setRolePermissions(nextPerms);
                  try {
                    await setDoc(doc(db, 'settings', 'role_permissions'), cleanFirestoreData(nextPerms));
                    invalidateFsCache('settings');
                    toast.success('Permisos predeterminados restaurados para todos los roles');
                  } catch (err) {
                    setRolePermissions(prevPerms);
                    handleFirestoreError(err, OperationType.WRITE, 'settings/role_permissions');
                    throw err;
                  }
                }}
                customRoles={customRoles}
                onAddUser={async (userData) => {
                  const id = userData.id || `usr-${Date.now()}`;
                  const userObj: User = { ...userData, id };
                  const prevUsers = allUsers;
                  setAllUsers((prev) => [...prev, userObj]);
                  try {
                    await setDoc(doc(db, 'users', id), cleanFirestoreData(userObj));
                    invalidateFsCache('users');
                    toast.success(`Usuario ${userObj.name} creado`);
                  } catch (err) {
                    setAllUsers(prevUsers);
                    handleFirestoreError(err, OperationType.WRITE, `users/${id}`);
                    throw err;
                  }
                }}
                onUpdateUser={async (userObj) => {
                  const prevUsers = allUsers;
                  setAllUsers((prev) => prev.map((u) => (u.id === userObj.id ? userObj : u)));
                  try {
                    await setDoc(doc(db, 'users', userObj.id), cleanFirestoreData(userObj));
                    if (authUser?.id === userObj.id) {
                      setAuthUser(userObj);
                    }
                    invalidateFsCache(['users', `user_profile_${userObj.id}`]);
                    toast.success(`Perfil de ${userObj.name} actualizado`);
                  } catch (err) {
                    setAllUsers(prevUsers);
                    handleFirestoreError(err, OperationType.WRITE, `users/${userObj.id}`);
                    throw err;
                  }
                }}
                onDeleteUser={async (userId) => {
                  const prevUsers = allUsers;
                  setAllUsers((prev) => prev.filter((u) => u.id !== userId));
                  try {
                    await deleteDoc(doc(db, 'users', userId));
                    invalidateFsCache(['users', `user_profile_${userId}`]);
                    toast.success('Miembro eliminado');
                  } catch (err) {
                    setAllUsers(prevUsers);
                    handleFirestoreError(err, OperationType.DELETE, `users/${userId}`);
                    throw err;
                  }
                }}
                onUpdateRolePermissions={async (role, modules) => {
                  const prevPerms = rolePermissions;
                  const updated = { ...rolePermissions, [role]: modules };
                  setRolePermissions(updated);
                  try {
                    await setDoc(doc(db, 'settings', 'role_permissions'), cleanFirestoreData(updated));
                    invalidateFsCache('settings');
                    toast.success('Permisos del rol actualizados');
                  } catch (err) {
                    setRolePermissions(prevPerms);
                    handleFirestoreError(err, OperationType.WRITE, 'settings/role_permissions');
                    throw err;
                  }
                }}
                onAddCustomRole={async (role) => {
                  const id = role.id || `role-${Date.now()}`;
                  const nextRole: CustomRole = {
                    ...role,
                    id,
                    createdAt: role.createdAt || new Date().toISOString(),
                  };
                  const prevRoles = customRoles;
                  setCustomRoles((prev) => [...prev, nextRole]);
                  try {
                    await setDoc(doc(db, 'roles', id), cleanFirestoreData(nextRole));
                    invalidateFsCache('roles');
                    toast.success(`Rol "${nextRole.name}" creado`);
                  } catch (err) {
                    setCustomRoles(prevRoles);
                    handleFirestoreError(err, OperationType.WRITE, `roles/${id}`);
                    throw err;
                  }
                }}
                onDeleteCustomRole={async (roleId) => {
                  const prevRoles = customRoles;
                  setCustomRoles((prev) => prev.filter((r) => r.id !== roleId));
                  try {
                    await deleteDoc(doc(db, 'roles', roleId));
                    invalidateFsCache('roles');
                    toast.success('Rol personalizado eliminado');
                  } catch (err) {
                    setCustomRoles(prevRoles);
                    handleFirestoreError(err, OperationType.DELETE, `roles/${roleId}`);
                    throw err;
                  }
                }}
                onAddClient={async (client) => {
                  const clientObj: Client = {
                    ...client,
                    id: client.id || `cli-${Date.now()}`,
                  };
                  const prevClients = allClients;
                  setAllClients((prev) => [...prev, clientObj]);
                  try {
                    await setDoc(doc(db, 'clients', clientObj.id), cleanFirestoreData(clientObj));
                    invalidateFsCache('clients');
                    toast.success(`Marca ${clientObj.name} creada`);
                  } catch (err) {
                    setAllClients(prevClients);
                    handleFirestoreError(err, OperationType.WRITE, `clients/${clientObj.id}`);
                    throw err;
                  }
                }}
                onUpdateClient={async (client) => {
                  const prevClients = allClients;
                  setAllClients((prev) => prev.map((c) => (c.id === client.id ? client : c)));
                  try {
                    await setDoc(doc(db, 'clients', client.id), cleanFirestoreData(client));
                    invalidateFsCache('clients');
                    toast.success(`Marca ${client.name} actualizada`);
                  } catch (err) {
                    setAllClients(prevClients);
                    handleFirestoreError(err, OperationType.WRITE, `clients/${client.id}`);
                    throw err;
                  }
                }}
              />
            )}

            {activeTab === 'profile' && <ProfileView user={authUser} onSignOut={handleSignOut} />}

            {activeTab === 'help' && <HelpModule />}
          </Suspense>
        </main>
      </div>

      {/* Global Modals */}
      <Suspense fallback={null}>
        {selectedContent && (
          <ContentModal
            selectedContent={selectedContent}
            setSelectedContent={setSelectedContent}
            updateContentField={handleUpdateContentField}
            updateContentFields={handleUpdateContentFields}
            updateContentMetrics={async (id, metrics: ContentMetrics) => {
              await handleUpdateContentFields(id, { metrics });
            }}
            approveContent={(id) => handleUpdateContentField(id, 'status', 'Aprobado')}
            isAdmin={isAdmin}
            isClient={isClient}
            isPublisher={isPublisher}
            isEditor={isEditor}
            isDesigner={isDesigner}
            isStats={activeTab === 'stats'}
            canEditParameters={isAdmin || isDirector}
            properties={filteredProperties}
            elementValues={allElementValues}
            users={allUsers}
            shootings={filteredShootings}
            setIsFeedbackModalOpen={setIsFeedbackModalOpen}
            currentUser={authUser}
            activeClientId={activeClientId}
            clients={visibleClients}
          />
        )}

        <WorkspaceModals
          selectedContent={selectedContent}
          isFeedbackModalOpen={isFeedbackModalOpen}
          onCloseFeedbackModal={() => setIsFeedbackModalOpen(false)}
          isProductionView={activeTab === 'editor' || activeTab === 'diseno'}
          onResolveComment={(commentId) => {
            if (!selectedContent || !activePrimaryCampaign) return;
            const target = (selectedContent.comments || []).find((c) => c.id === commentId);
            void handleToggleResolveComment(
              activePrimaryCampaign.id,
              selectedContent.id,
              commentId,
              !target?.isResolved
            );
          }}
          onAddComment={async (text) => {
            if (!selectedContent || !activePrimaryCampaign) return;
            await handleAddCommentToContent(activePrimaryCampaign.id, selectedContent.id, text);
          }}
          isImportModalOpen={isImportModalOpen}
          onCloseImportModal={() => setIsImportModalOpen(false)}
          isImporting={isImporting}
          onDownloadTemplate={async () => {
            setIsTemplateModalOpen(true);
          }}
          onFileUpload={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              setIsImporting(true);
              const xlsx = await import('xlsx');
              const buf = await file.arrayBuffer();
              const wb = xlsx.read(buf);
              const rows = xlsx.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);
              const parsed = parseCalendarFallback(rows);
              if (parsed.sprints.length > 0) {
                await handleSyncPrimaryCampaignSprints([...visibleSprints, ...parsed.sprints]);
                toast.success('Calendario importado correctamente');
                setIsImportModalOpen(false);
              } else {
                toast.error('No se detectaron contenidos válidos en el archivo');
              }
            } catch {
              toast.error('Error al leer el archivo');
            } finally {
              setIsImporting(false);
            }
          }}
          deleteConfirmation={deleteConfirmation}
          onCloseDeleteConfirmation={() => setDeleteConfirmation(null)}
          onConfirmDeleteContent={async () => {
            if (!deleteConfirmation) return;
            const matchingCamps = allCampaigns.filter((camp) =>
              (camp.sprints || []).some(
                (sp) =>
                  sp.id === deleteConfirmation.sprintId &&
                  sp.weeks.some((wk) => wk.contents.some((c) => c.id === deleteConfirmation.contentId))
              )
            );
            const targets = matchingCamps.length > 0 ? matchingCamps : activePrimaryCampaign ? [activePrimaryCampaign] : [];
            for (const camp of targets) {
              const nextSprints = (camp.sprints || []).map((sp) =>
                sp.id === deleteConfirmation.sprintId
                  ? {
                      ...sp,
                      weeks: sp.weeks.map((wk) =>
                        wk.weekNumber === deleteConfirmation.weekNumber
                          ? {
                              ...wk,
                              contents: wk.contents.filter((c) => c.id !== deleteConfirmation.contentId),
                            }
                          : wk
                      ),
                    }
                  : sp
              );
              await persistCampaignSprints(camp, nextSprints);
            }
            setDeleteConfirmation(null);
            toast.success('Pieza eliminada');
          }}
          addingToWeek={addingToWeek}
          onCloseAddingToWeek={() => setAddingToWeek(null)}
          onCreateContent={async (title: string, format: ContentFormat) => {
            if (!addingToWeek) return;
            const targetCamp =
              clientFilteredCampaigns.find((camp) =>
                (camp.sprints || []).some((sp) => sp.id === addingToWeek.sprintId)
              ) || activePrimaryCampaign;
            if (!targetCamp) return;
            const newPiece: CalendarContent = {
              id: `cnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title,
              format,
              status: 'Pendiente',
              createdAt: new Date().toISOString(),
              clientId: targetCamp.clientId,
            };
            const nextSprints = (targetCamp.sprints || []).map((sp) =>
              sp.id === addingToWeek.sprintId
                ? {
                    ...sp,
                    weeks: sp.weeks.map((wk) =>
                      wk.weekNumber === addingToWeek.weekNumber
                        ? { ...wk, contents: [...wk.contents, newPiece] }
                        : wk
                    ),
                  }
                : sp
            );
            await persistCampaignSprints(targetCamp, nextSprints);
            setAddingToWeek(null);
            toast.success('Pieza creada');
          }}
          deleteSprintConfirmation={deleteSprintConfirmation}
          onCloseDeleteSprintConfirmation={() => setDeleteSprintConfirmation(null)}
          onConfirmDeleteSprint={async () => {
            if (!deleteSprintConfirmation) return;
            const matchingCamps = clientFilteredCampaigns.filter((camp) =>
              (camp.sprints || []).some((s) => s.id === deleteSprintConfirmation)
            );
            const targets = matchingCamps.length > 0 ? matchingCamps : activePrimaryCampaign ? [activePrimaryCampaign] : [];
            for (const camp of targets) {
              const nextSprints = (camp.sprints || []).filter(
                (s) => s.id !== deleteSprintConfirmation
              );
              await persistCampaignSprints(camp, nextSprints);
            }
            setDeleteSprintConfirmation(null);
            toast.success('Sprint eliminado');
          }}
          selectedStorySprint={selectedStorySprint}
          onCloseStorySprint={() => setSelectedStorySprint(null)}
          sprints={visibleSprints}
          onUpdateStoriesForSprint={handleUpdateStoriesForSprint}
          isClientPickerOpen={isClientPickerOpen}
          onCloseClientPicker={() => setIsClientPickerOpen(false)}
          clients={visibleClients}
          activeClientId={activeClientId}
          allowSelectAll={!isClient}
          onSelectClient={(id) => {
            setActiveClientId(id);
            localStorage.setItem('ec_active_client_id', id);
            setIsClientPickerOpen(false);
          }}
          isSelectingQuickAccess={isSelectingQuickAccess}
          onCloseQuickAccess={() => setIsSelectingQuickAccess(false)}
          availableQuickAccessModules={allowedModules}
          quickAccessTab={quickAccessTab}
          setQuickAccessTab={(mod) => {
            setQuickAccessTab(mod);
            if (mod) localStorage.setItem('ec_quick_access_tab', mod);
            setIsSelectingQuickAccess(false);
          }}
          getQuickAccessInfo={(mod) => moduleMeta[mod] || { label: mod, icon: <Star size={16} /> }}
        />

        {isTemplateModalOpen && (
          <CalendarTemplateModal
            isOpen={isTemplateModalOpen}
            onClose={() => setIsTemplateModalOpen(false)}
          />
        )}

        {selectedContactModal && (
          <ContactFormModal
            contact={selectedContactModal}
            properties={filteredProperties}
            followers={filteredFollowers}
            onClose={() => setSelectedContactModal(null)}
            onSave={async (updatedContact) => {
              await handleUpdateContact(updatedContact);
              setSelectedContactModal(null);
            }}
          />
        )}

        {isUserProfileOpen && (
          <UserProfileModal
            isOpen={isUserProfileOpen}
            onClose={() => setIsUserProfileOpen(false)}
            user={authUser}
            onUpdate={(updatedUser: User) => setAuthUser(updatedUser)}
            hasCalendar={Boolean(googleCalendarService.getTokens(authUser.id))}
            handleConnectCalendar={async () => {
              try {
                setIsCalendarConnecting(true);
                await googleCalendarService.connectCalendar(authUser.id);
                toast.success('Google Calendar conectado');
              } catch {
                toast.error('Error al conectar Google Calendar');
              } finally {
                setIsCalendarConnecting(false);
              }
            }}
            isConnecting={isCalendarConnecting}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;