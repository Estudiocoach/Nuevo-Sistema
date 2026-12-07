import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import { collection, onSnapshot, setDoc, doc, query, where, updateDoc, addDoc, deleteDoc, getDoc, getDocs, getDocFromServer, getDocsFromServer, limit, writeBatch } from 'firebase/firestore';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut, signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { Toaster, toast } from 'sonner';

// Add to your existing imports
import { app, auth, db, isDevEnvironment, getColName } from './services/firebase';
import { getDocsSmart, getDocSmart, invalidateFsCache, clearAllFsCaches, FS_TTL_STATIC, FS_TTL_LISTS, FS_TTL_OPERATIONAL, FS_TTL_MEDIUM, FS_TTL_SHORT } from './services/firestoreCache';
import { getDaysInQuarter, standardizeDate } from './lib/dateUtils';
import {
  deduplicateSprintsList,
  extractCardIdFromLocation,
  getCanonicalCampaignClientId,
  matchesCampaignClient,
  matchesCampaignQuarter,
  mergeDuplicateCampaigns,
  orderSprintsByCompletion,
  resolveCampaignQuarter,
  resolveClientForCampaign,
} from './lib/campaignUtils';
import { getPathForModule, resolveModuleFromPath } from './lib/routes';

const CAMPAIGN_MODULES = new Set<AppModule>([
  'prioridades',
  'calendar',
  'editor',
  'diseno',
  'publicador',
  'filmmaker',
  'stats',
  'cliente',
  'properties',
  'notifications',
  'finance',
  'admin',
  'users',
]);

const STANDARD_ROLES = new Set<string>([
  'admin',
  'editor',
  'designer',
  'cm',
  'client',
  'filmmaker',
  'director',
  'asistente',
  'administrativo',
]);

import { 
  LayoutDashboard, 
  LineChart,
  Users, 
  Settings, 
  Bell,
  Trash2, 
  Calendar, 
  Layers, 
  Clock, 
  Plus,
  X,
  CheckCircle,
  Palette,
  Star,
  ChevronDown,
  TrendingUp,
  Share2,
  Sparkles,
  MousePointerClick,
  Handshake,
  CalendarDays,
  LogOut,
  Menu,
  Camera,
  DollarSign,
  Video,
  Activity,
  Shield,
  ChevronRight,
  Zap,
  User as UserIcon,
  ShieldCheck,
  Globe,
  Rocket,
  Check,
  Presentation,
  Fingerprint,
  Compass,
  Megaphone,
  BookOpen,
  AlertTriangle,
  ExternalLink,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { moduleLoaders, preloadModuleChunk, preloadGlobalModals } from './lib/modulePreloaders';

const HelpModule = lazy(moduleLoaders.HelpModule);
const GravityMapModule = lazy(moduleLoaders.GravityMapModule);

import { OperationType, handleFirestoreError, cleanObject } from './lib/firestoreErrors';

import { Property, MarketingChecklist, CampaignPost, CalendarSprint, CalendarWeek, CalendarContent, ContentFormat, Client, Campaign, ContentComment, ContentMetrics, Quarter, User, Contact, UserRole, CustomRole, AppModule, QuarterSettings, Task, Shooting, MeetingMinute, StoryItem, AppNotification, FinancialService, ClientAgreement, TeamOutput, TeamPayout, ElementValue, LandingLead, AgentLandingPage, Follower, Interaction, InteractionType, CampaignStatus, OrganicFollow, ShowcaseProperty, PropertyLandingPage, NeighborhoodPillarPage, StatusEntry, ContentChecklistItem } from './types';
import { findPublicNeighborhoodPillar, findPublicPropertyLanding } from './lib/propertyLandingsService';
import { applyNeighborhoodPillarSeoToDocument, applyPropertySeoToDocument } from './lib/seoUtils';
import { getStatusColor } from './lib/statusStyles';
import Logo from './components/ui/Logo';
import { getNotificationForStatusChange, getPropertyCreatedNotification, getStatsUpdatedNotification, getPropertyChecklistItemValidatedNotification, getPropertyChecklistCompletedNotification, buildPropertySystemAlerts, isSystemAlertComment, parseTimestamp, createAndNotify } from './lib/notificationService';
import { logCalendarActivity } from './lib/activityLogger';
import { downloadCalendarTemplate, parseCalendarExcelFile, parseCalendarFallback } from './lib/calendarImport';

const PrioridadesModule = lazy(moduleLoaders.PrioridadesModule);
const CampaignDndProvider = lazy(moduleLoaders.CampaignDndProvider);
const FinancePasscodeGate = lazy(moduleLoaders.FinancePasscodeGate);
const StatsPerformanceModals = lazy(moduleLoaders.StatsPerformanceModals);
const PropertyModule = lazy(moduleLoaders.PropertyModule);
const AdsModule = lazy(moduleLoaders.AdsModule);
const BrandModule = lazy(moduleLoaders.BrandModule);
const MetaPixelGuideModule = lazy(moduleLoaders.MetaPixelGuideModule);
const ContentModal = lazy(moduleLoaders.ContentModal);
const PublicLandingView = lazy(() => import('./components/PublicLandingView'));
const PropertyShowcase = lazy(() => import('./components/PropertyShowcase'));
const NeighborhoodPillarPublicView = lazy(() => import('./components/NeighborhoodPillarPublicView'));
const PropertyLandingsModule = lazy(moduleLoaders.PropertyLandingsModule);
const CRMModule = lazy(moduleLoaders.CRMModule);
const ContactFormModal = lazy(moduleLoaders.ContactFormModal);
const ContactCalendar = lazy(moduleLoaders.ContactCalendar);
const CommunityManagerModule = lazy(moduleLoaders.CommunityManagerModule);
const OrganicStatsModule = lazy(moduleLoaders.OrganicStatsModule);
const OrganicFollowUpModule = lazy(moduleLoaders.OrganicFollowUpModule);
const UserManagement = lazy(moduleLoaders.UserManagement);
const NotificationsModule = lazy(moduleLoaders.NotificationsModule);
const FilmmakerModule = lazy(moduleLoaders.FilmmakerModule);
const FinanceModule = lazy(moduleLoaders.FinanceModule);
const LandingModule = lazy(moduleLoaders.LandingModule);
const UserProfileModal = lazy(moduleLoaders.UserProfileModal);
const AgencyWebApp = lazy(() => import('./agency-web/AgencyWebApp'));
const AuthPortal = lazy(() => import('./components/AuthPortal').then(m => ({ default: m.AuthPortal })));
const AdminDashboardView = lazy(moduleLoaders.AdminDashboardView);
const StatsOverviewView = lazy(moduleLoaders.StatsOverviewView);
const ClientPlanView = lazy(moduleLoaders.ClientPlanView);
const ProfileView = lazy(moduleLoaders.ProfileView);
const CalendarStrategyView = lazy(moduleLoaders.CalendarStrategyView);
const PublisherView = lazy(moduleLoaders.PublisherView);
const ProductionQueueView = lazy(moduleLoaders.ProductionQueueView);
const WorkspaceModals = lazy(moduleLoaders.WorkspaceModals);

const ModuleLoaderFallback: React.FC = () => (
  <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
    <div className="w-8 h-8 border-2 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
    <span className="text-[11px] font-bold uppercase tracking-widest">Cargando módulo...</span>
  </div>
);

const ModalOverlayFallback: React.FC = () => (
  <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0F172A]/40 backdrop-blur-sm">
    <div className="bg-white rounded-3xl px-8 py-6 shadow-2xl flex flex-col items-center gap-3 text-slate-500">
      <div className="w-7 h-7 border-2 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
      <span className="text-[11px] font-black uppercase tracking-widest">Abriendo...</span>
    </div>
  </div>
);

const PublicLoaderFallback: React.FC = () => (
  <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 gap-3 text-slate-400">
    <div className="w-8 h-8 border-2 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
    <span className="text-[11px] font-bold uppercase tracking-widest">Cargando...</span>
  </div>
);

interface NavItemProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badge?: number | string;
  href?: string;
  onPreload?: () => void;
  onClick: () => void;
}

const NavItem: React.FC<NavItemProps> = ({ icon, label, active, badge, href, onPreload, onClick }) => {
  return (
    <a
      href={href || '#'}
      onMouseEnter={onPreload}
      onFocus={onPreload}
      onTouchStart={onPreload}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) {
          return;
        }
        e.preventDefault();
        onClick();
      }}
      className={`w-full flex items-center justify-between px-4 py-3 rounded-[20px] transition-all text-left font-black tracking-tight text-xs uppercase italic group ${
        active
          ? "bg-[#0F172A] text-white shadow-lg shadow-slate-900/10"
          : "text-slate-500 hover:text-[#0F172A] hover:bg-slate-100/70"
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`transition-colors flex-shrink-0 ${
            active ? "text-blue-400" : "text-slate-400 group-hover:text-[#0F172A]"
          }`}
        >
          {icon}
        </div>
        <span className="truncate">{label}</span>
      </div>
      {badge !== undefined && (
        <span className="ml-2 px-2 py-0.5 rounded-full bg-rose-500 text-white font-black text-[9px] tracking-normal shrink-0">
          {badge}
        </span>
      )}
    </a>
  );
};

export default function App() {
  // --- 1. ALL USESTATE HOOKS ---
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(true);
  const [firestoreQuotaError, setFirestoreQuotaError] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<any>(null);
  const [loginError, setLoginError] = useState('');
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [resetPasswordCode, setResetPasswordCode] = useState<string | null>(null);
  
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [selectedStorySprint, setSelectedStorySprint] = useState<string | null>(null);
  const [productionViewMode, setProductionViewMode] = useState<'list' | 'kanban'>('list');
  const [productionStatusFilter, setProductionStatusFilter] = useState<string>('all');
  const [productionFormatFilter, setProductionFormatFilter] = useState<string>('all');
  
  const [activeTab, setActiveTab] = useState<AppModule>(() => {
    const moduleFromUrl = resolveModuleFromPath(window.location.pathname);
    if (moduleFromUrl) {
      sessionStorage.setItem('hasSession', 'true');
      return moduleFromUrl;
    }
    const pendingTab = sessionStorage.getItem('pending_deep_link_tab') as AppModule | null;
    if (pendingTab) {
      sessionStorage.setItem('hasSession', 'true');
      return pendingTab;
    }

    const hasSession = sessionStorage.getItem('hasSession');
    const savedRaw = localStorage.getItem('activeTab') as string | null;
    const quickAccessRaw = localStorage.getItem('quickAccessTab') as string | null;
    const mapLegacyTab = (t: string | null): AppModule | null => {
      if (!t) return null;
      if (t === 'overview' || t === 'planificacion' || t === 'agency-web' || t === 'tasks' || t === 'chat_cliente') return 'prioridades';
      if (t === 'youtube') return 'editor';
      return t as AppModule;
    };
    const saved = mapLegacyTab(savedRaw);
    const quickAccess = mapLegacyTab(quickAccessRaw);
    
    if (!hasSession && quickAccess) {
      sessionStorage.setItem('hasSession', 'true');
      return quickAccess;
    }
    
    sessionStorage.setItem('hasSession', 'true');
    return saved || quickAccess || 'prioridades';
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [rootView, setRootView] = useState<AppModule>(() => {
    const saved = localStorage.getItem('quickAccessTab');
    if (!saved || saved === 'overview' || saved === 'planificacion' || saved === 'agency-web' || saved === 'tasks' || saved === 'chat_cliente') return 'prioridades';
    if (saved === 'youtube') return 'editor';
    return saved as AppModule;
  });
  const [quickAccessTab, setQuickAccessTab] = useState<AppModule | null>(() => {
    const saved = localStorage.getItem('quickAccessTab');
    if (!saved) return null;
    if (saved === 'overview' || saved === 'planificacion' || saved === 'agency-web' || saved === 'tasks' || saved === 'chat_cliente') return 'prioridades';
    if (saved === 'youtube') return 'editor';
    return saved as AppModule;
  });
  const [isSelectingQuickAccess, setIsSelectingQuickAccess] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [activeQuarter, setActiveQuarter] = useState<Quarter>(() => (localStorage.getItem('activeQuarter') as Quarter) || 'Q2');
  const isAdminTab = activeTab === 'admin';
  const isCalendar = activeTab === 'calendar';
  const isStats = activeTab === 'stats';
  
  const [currentUser, setCurrentUser] = useState<User>({ id: '', name: 'Cargando...', email: '', role: 'guest' as UserRole, allowedModules: [] });

  const normalizeUserRole = useCallback((rawRole?: string | null): UserRole => {
    const trimmed = (rawRole || 'guest').trim();
    const lower = trimmed.toLowerCase();
    if (lower === 'cliente' || lower === 'client') return 'client';
    if (lower === 'administrador' || lower === 'admin') return 'admin';
    if (lower === 'director' || lower === 'director creativo') return 'director';
    if (lower === 'diseñador' || lower === 'disenador' || lower === 'designer') return 'designer';
    if (lower === 'community manager' || lower === 'cm') return 'cm';
    if (lower === 'editor') return 'editor';
    if (lower === 'filmmaker') return 'filmmaker';
    if (lower === 'asistente') return 'asistente';
    if (lower === 'administrativo') return 'administrativo';
    return trimmed as UserRole;
  }, []);

  const currentUserRole = normalizeUserRole(currentUser?.role);
  const isAdmin = currentUserRole === 'admin';
  const isDirector = currentUserRole === 'director' || isAdmin;
  const isEditor = currentUserRole === 'editor' || isDirector;
  const isDesigner = currentUserRole === 'designer' || isDirector;
  const isPublisher = currentUserRole === 'cm';
  const isClient = currentUserRole === 'client';
  const isFilmmaker = currentUserRole === 'filmmaker';
  const isProductionView = activeTab === 'editor' || activeTab === 'diseno';

  const [allProperties, setAllProperties] = useState<Property[]>([]);
  const [allClients, setAllClients] = useState<Client[]>([]);
  const [allCampaigns, setAllCampaigns] = useState<Campaign[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [allShootings, setAllShootings] = useState<Shooting[]>([]);
  const [allMinutes, setAllMinutes] = useState<MeetingMinute[]>([]);
  const [allServices, setAllServices] = useState<FinancialService[]>([]);
  const [allAgreements, setAllAgreements] = useState<ClientAgreement[]>([]);
  const [allOutputs, setAllOutputs] = useState<TeamOutput[]>([]);
  const [allLeads, setAllLeads] = useState<LandingLead[]>([]);
  const [allPayouts, setAllPayouts] = useState<TeamPayout[]>([]);
  const [allElementValues, setAllElementValues] = useState<ElementValue[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [allRoles, setAllRoles] = useState<CustomRole[]>([]);
  const [appNotifications, setAppNotifications] = useState<AppNotification[]>([]);

  // Function to handle property updates and log them
  const handlePropertyUpdateWithLogging = async (updated: Property, propertiesList: Property[],  selectPropAsWell: boolean = false) => {
      const oldProp = propertiesList.find(p => p.id === updated.id);
      let finalUpdated = { ...updated };

      // Ensure changeHistory records "Fuera de comercialización" and "Vendido" transitions automatically
      if (
        oldProp &&
        finalUpdated.status === 'Fuera de comercialización' &&
        oldProp.status !== 'Fuera de comercialización' &&
        !finalUpdated.isDecommissioned
      ) {
        const existingHistory = finalUpdated.changeHistory || oldProp.changeHistory || [];
        const alreadyLoggedNow =
          existingHistory[0]?.type === 'fuera_comercializacion' &&
          Date.now() - new Date(existingHistory[0].timestamp).getTime() < 5000;
        if (!alreadyLoggedNow) {
          finalUpdated = {
            ...finalUpdated,
            changeHistory: [
              {
                id: Math.random().toString(36).substr(2, 9),
                type: 'fuera_comercializacion',
                title: 'Fuera de comercialización',
                description: 'La propiedad pasó a estado Fuera de comercialización.',
                timestamp: new Date().toISOString(),
                user: currentUser?.name || 'Admin',
              },
              ...existingHistory,
            ],
          };
        }
      }

      if (
        oldProp &&
        finalUpdated.status === 'Reservado' &&
        oldProp.status !== 'Reservado' &&
        !finalUpdated.isDecommissioned
      ) {
        const existingHistory = finalUpdated.changeHistory || oldProp.changeHistory || [];
        const alreadyLoggedReservation =
          existingHistory[0]?.type === 'reservado' &&
          Date.now() - new Date(existingHistory[0].timestamp).getTime() < 5000;
        const todayStr = new Date().toISOString().split('T')[0];
        finalUpdated = {
          ...finalUpdated,
          reservedAt: finalUpdated.reservedAt || todayStr,
          ...(alreadyLoggedReservation
            ? {}
            : {
                changeHistory: [
                  {
                    id: Math.random().toString(36).substr(2, 9),
                    type: 'reservado',
                    title: 'Propiedad Reservada · En Negociación',
                    description: finalUpdated.negotiationNotes
                      ? `En negociación: ${finalUpdated.negotiationNotes}`
                      : 'La propiedad fue marcada como Reservada y pasó a En Negociación.',
                    timestamp: new Date().toISOString(),
                    user: currentUser?.name || 'Admin',
                  },
                  ...existingHistory,
                ],
              }),
        };
      }

      if (
        oldProp &&
        finalUpdated.status === 'Vendido' &&
        oldProp.status !== 'Vendido' &&
        !finalUpdated.isDecommissioned
      ) {
        const existingHistory = finalUpdated.changeHistory || oldProp.changeHistory || [];
        const alreadyLoggedSale =
          existingHistory[0]?.type === 'vendido' &&
          Date.now() - new Date(existingHistory[0].timestamp).getTime() < 5000;
        const todayStr = new Date().toISOString().split('T')[0];
        finalUpdated = {
          ...finalUpdated,
          soldAt: finalUpdated.soldAt || todayStr,
          ...(alreadyLoggedSale
            ? {}
            : {
                changeHistory: [
                  {
                    id: Math.random().toString(36).substr(2, 9),
                    type: 'vendido',
                    title: 'Propiedad Vendida · Operación Cerrada',
                    description: finalUpdated.saleNotes
                      ? `Operación cerrada: ${finalUpdated.saleNotes}`
                      : 'La propiedad fue marcada como Vendida y pasó a Operaciones Cerradas.',
                    timestamp: new Date().toISOString(),
                    user: currentUser?.name || 'Admin',
                  },
                  ...existingHistory,
                ],
              }),
        };
      }

      setAllProperties(prev => prev.map(p => p.id === finalUpdated.id ? finalUpdated : p));
      if (selectPropAsWell) setSelectedProperty(finalUpdated);
      
      const { setDoc, doc } = await import('firebase/firestore');
      await setDoc(doc(db, "properties", finalUpdated.id), cleanObject(finalUpdated), { merge: true });
      invalidateFsCache('properties');
      toast.success("Propiedad actualizada");
      
      if (oldProp) {
         // 1. Checklist elements (Receta de contenido)
         let checklistsValidated = false;
         Object.keys(updated.checklist).forEach(key => {
           if (updated.checklist[key as keyof Property['checklist']] && !oldProp.checklist[key as keyof Property['checklist']]) {
              checklistsValidated = true;
              logCalendarActivity('VALIDATE', 'property', updated.id, updated.name, {
                item: key,
                note: 'Pieza de la receta de contenido validada como producida'
              }, currentUser?.id || 'system', currentUser?.name || 'Sistema', updated.clientId);
              
              const notification = getPropertyChecklistItemValidatedNotification(updated.name, key);
              void createAndNotify({
                ...notification,
                clientId: updated.clientId,
                propertyId: updated.id,
                authorId: currentUser?.id,
              });
           }
         });

         const allCheckedNow = Object.values(updated.checklist).every(v=>v===true);
         const allCheckedBefore = Object.values(oldProp.checklist).every(v=>v===true);
         if (allCheckedNow && !allCheckedBefore) {
            logCalendarActivity('STATUS_CHANGE', 'property', updated.id, updated.name, {
                note: 'Todas las piezas de la receta de contenido fueron producidas'
            }, currentUser?.id || 'system', currentUser?.name || 'Sistema', updated.clientId);
            
            const notification = getPropertyChecklistCompletedNotification(updated.name);
            void createAndNotify({
              ...notification,
              clientId: updated.clientId,
              propertyId: updated.id,
              authorId: currentUser?.id,
            });
         }

         // 2. Metrics
         if ((updated.metrics?.length || 0) > (oldProp.metrics?.length || 0)) {
             logCalendarActivity('CREATE', 'property', updated.id, updated.name, {
                note: 'Nueva métrica de plataforma registrada'
             }, currentUser?.id || 'system', currentUser?.name || 'Sistema', updated.clientId);
         }

         // 3. Operational History Logs (Bitácora custom entries)
         if ((updated.logs?.length || 0) > (oldProp.logs?.length || 0)) {
             logCalendarActivity('CREATE', 'property', updated.id, updated.name, {
                note: 'Nueva observación / acción agregada al historial operativo'
             }, currentUser?.id || 'system', currentUser?.name || 'Sistema', updated.clientId);
         }

         // 4. Marketing Checklist
         if (updated.marketingChecklist && oldProp.marketingChecklist) {
            Object.keys(updated.marketingChecklist).forEach(key => {
               if (updated.marketingChecklist![key as keyof MarketingChecklist] && !oldProp.marketingChecklist![key as keyof MarketingChecklist]) {
                  logCalendarActivity('ACTION_DONE', 'property', updated.id, updated.name, {
                     actionName: key,
                     note: 'Acción de la bitácora de marketing completada'
                  }, currentUser?.id || 'system', currentUser?.name || 'Sistema', updated.clientId);
               } else if (!updated.marketingChecklist![key as keyof MarketingChecklist] && oldProp.marketingChecklist![key as keyof MarketingChecklist]) {
                  logCalendarActivity('UPDATE', 'property', updated.id, updated.name, {
                     actionName: key,
                     note: 'Acción de la bitácora de marketing despintada (vuelve a pendiente)'
                  }, currentUser?.id || 'system', currentUser?.name || 'Sistema', updated.clientId);
               }
            });
         }
      }

      if (oldProp && JSON.stringify(oldProp.metrics) !== JSON.stringify(updated.metrics)) {
         const notification = getStatsUpdatedNotification(updated.name);
         void createAndNotify({
           ...notification,
           clientId: updated.clientId,
           propertyId: updated.id,
           isStatistic: true,
           authorId: currentUser?.id,
         });
      }
  };
  const [allContacts, setAllContacts] = useState<Contact[]>([]);
  const [matrizDeDatos, setMatrizDeDatos] = useState<Contact[]>([]);
  const [allFollowers, setAllFollowers] = useState<Follower[]>([]);
  const [allOrganicFollows, setAllOrganicFollows] = useState<OrganicFollow[]>([]);
  const [isPublicLanding, setIsPublicLanding] = useState(false);
  const [isFetchingLanding, setIsFetchingLanding] = useState(true);
  const [publicConfig, setPublicConfig] = useState<AgentLandingPage | null>(null);
  const [publicPropertyConfig, setPublicPropertyConfig] = useState<PropertyLandingPage | null>(null);
  const [publicPillarData, setPublicPillarData] = useState<{ pillar: NeighborhoodPillarPage; properties: PropertyLandingPage[] } | null>(null);
  const [selectedLeadForCRM, setSelectedLeadForCRM] = useState<Contact | null>(null);
  const [originalLeadId, setOriginalLeadId] = useState<string | null>(null);
  
  // --- 1.5 DERIVED (FILTERED) STATE ---
  const belongsToAnyClient = useCallback((clientId: string, clientList: Client[]) => {
      if (isAdmin || isDirector) return true;
      if (!clientId) return false;
      const lowerId = clientId.toLowerCase();
      const client = (clientList || []).find(
        c =>
          c.id === clientId ||
          (c.name && c.name.toLowerCase() === lowerId) ||
          (c.fantasyName && c.fantasyName.toLowerCase() === lowerId)
      );
      if (currentUser.assignedClientIds?.includes(clientId) || (client && currentUser.assignedClientIds?.includes(client.id))) {
        return true;
      }
      if (client?.assignedUsers?.includes(currentUser.id)) return true;
      
      return false;
  }, [currentUser, isAdmin, isDirector]);

  const clients = useMemo(() => {
    return allClients.filter(c => {
      if (isAdmin || isDirector) return true;
      if (currentUser.assignedClientIds?.includes(c.id)) return true;
      if (c.assignedUsers?.includes(currentUser.id)) return true;
      return false;
    });
  }, [allClients, currentUser, isAdmin, isDirector]);

  const campaigns = useMemo(() => {
    const relevantCampaigns = allCampaigns.filter(c => matchesCampaignQuarter(c, activeQuarter));
    const processed = mergeDuplicateCampaigns(relevantCampaigns, allClients);

    if (!currentUser.id) return processed;
    return processed.filter(c => belongsToAnyClient(c.clientId, allClients));
  }, [allCampaigns, allClients, currentUser, belongsToAnyClient, activeQuarter]);

  const properties = useMemo(() => {
    // La cartera activa es anual: no depende del filtro de Q
    return !currentUser.id ? allProperties : allProperties.filter(p => belongsToAnyClient(p.clientId, allClients));
  }, [allProperties, allClients, currentUser, belongsToAnyClient]);

  const tasks = useMemo(() => {
    const filtered = !currentUser.id
      ? allTasks
      : allTasks.filter(t =>
          t.createdBy === currentUser.id ||
          t.sharedWithIds?.includes(currentUser.id) ||
          t.assigneeIds?.includes(currentUser.id) ||
          belongsToAnyClient(t.clientId, allClients)
        );
    return filtered.filter(t => t.quarter === activeQuarter);
  }, [allTasks, allClients, currentUser, belongsToAnyClient, activeQuarter]);

  const contacts = useMemo(() => {
    return !currentUser.id ? allContacts : allContacts.filter(c => belongsToAnyClient(c.clientId || '', allClients));
  }, [allContacts, allClients, currentUser, belongsToAnyClient]);

  const users = useMemo(() => {
    const dedupedUsersMap = new Map<string, User>();
    allUsers.forEach(u => {
      if (u.id) dedupedUsersMap.set(u.id, u);
    });
    return Array.from(dedupedUsersMap.values());
  }, [allUsers]);
  const minutes = useMemo(() => {
    const filtered = !currentUser.id ? allMinutes : allMinutes.filter(m => belongsToAnyClient(m.clientId || '', allClients));
    return filtered.filter(m => m.quarter === activeQuarter);
  }, [allMinutes, allClients, currentUser, belongsToAnyClient, activeQuarter]);
  const [quarterSettings, setQuarterSettings] = useState<QuarterSettings>({
    Q1: { start: '2026-01-01', end: '2026-03-31' },
    Q2: { start: '2026-04-01', end: '2026-06-30' },
    Q3: { start: '2026-07-01', end: '2026-09-30' },
    Q4: { start: '2026-10-01', end: '2026-12-31' }
  });
  
  const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, AppModule[]> = {
    admin: ['prioridades', 'calendar', 'properties', 'anuncios', 'seguimiento_organico', 'estadisticas_organico', 'community_manager', 'editor', 'filmmaker', 'diseno', 'publicador', 'cliente', 'cercania', 'landing', 'property_landings', 'brand', 'pixel_guide', 'finance', 'users', 'admin', 'stats', 'help', 'notifications'],
    editor: ['prioridades', 'calendar', 'properties', 'editor', 'filmmaker', 'brand', 'notifications', 'help'],
    designer: ['prioridades', 'calendar', 'properties', 'diseno', 'brand', 'notifications', 'help'],
    cm: ['prioridades', 'calendar', 'properties', 'publicador', 'community_manager', 'seguimiento_organico', 'estadisticas_organico', 'cercania', 'stats', 'brand', 'notifications', 'help'],
    client: ['prioridades', 'calendar', 'properties', 'cliente', 'brand', 'stats', 'notifications', 'help'],
    filmmaker: ['prioridades', 'calendar', 'properties', 'filmmaker', 'brand', 'notifications', 'help'],
    director: ['prioridades', 'calendar', 'properties', 'anuncios', 'seguimiento_organico', 'estadisticas_organico', 'community_manager', 'editor', 'filmmaker', 'diseno', 'publicador', 'cliente', 'cercania', 'landing', 'property_landings', 'brand', 'pixel_guide', 'finance', 'stats', 'notifications', 'help'],
    asistente: ['prioridades', 'calendar', 'properties', 'brand', 'notifications', 'help'],
    administrativo: ['prioridades', 'calendar', 'properties', 'brand', 'finance', 'users', 'admin', 'notifications', 'help']
  };

  const [rolePermissions, setRolePermissions] = useState<Record<UserRole, AppModule[]>>(DEFAULT_ROLE_PERMISSIONS);
  
  const [activeClientId, setActiveClientId] = useState<string | null>(() => localStorage.getItem('activeClientId'));

  const selectedClientObj = useMemo(() => {
    const pool = (isAdmin || isDirector) ? allClients : clients;
    if (!activeClientId || activeClientId === 'all') {
      return pool[0] || clients[0] || null;
    }
    return clients.find(c => 
      c.id === activeClientId || 
      (c.name && c.name.toLowerCase() === activeClientId.toLowerCase()) || 
      (c.fantasyName && c.fantasyName.toLowerCase() === activeClientId.toLowerCase())
    ) || pool.find(c => 
      c.id === activeClientId || 
      (c.name && c.name.toLowerCase() === activeClientId.toLowerCase()) || 
      (c.fantasyName && c.fantasyName.toLowerCase() === activeClientId.toLowerCase())
    ) || pool[0] || null;
  }, [allClients, clients, activeClientId, isAdmin, isDirector]);

  const isMatchCurrentClient = useCallback((itemClientId?: string | null) => {
    if (!itemClientId || itemClientId === 'all') return true;
    if (!activeClientId || activeClientId === 'all') return true;
    if (itemClientId === activeClientId) return true;
    if (selectedClientObj) {
      if (itemClientId === selectedClientObj.id) return true;
      if (selectedClientObj.name && itemClientId.toLowerCase() === selectedClientObj.name.toLowerCase()) return true;
      if (selectedClientObj.fantasyName && itemClientId.toLowerCase() === selectedClientObj.fantasyName.toLowerCase()) return true;
    }
    return false;
  }, [activeClientId, selectedClientObj]);

  const pendingCommentsCount = useMemo(() => {
    const CUTOFF_MS = new Date('2026-10-15T00:00:00Z').getTime();
    const targetCampaigns = campaigns.filter(c => isMatchCurrentClient(c.clientId));
    let count = 0;

    targetCampaigns.forEach(camp => {
      (camp.sprints || []).forEach(sprint => {
        (sprint.weeks || []).forEach(week => {
          (week.contents || []).forEach(content => {
            const seenTexts = new Set<string>();

            (content.comments || []).forEach((comm) => {
              if (isSystemAlertComment(comm)) return;
              const ts = parseTimestamp(comm.timestamp);
              const isPreCutoff = ts > 0 && ts < CUTOFF_MS;
              if (!comm.isResolved && !isPreCutoff) {
                count++;
                if (comm.text) seenTexts.add(comm.text);
              }
            });

            (content.feedbackHistory || []).forEach((comm) => {
              if (isSystemAlertComment(comm)) return;
              if (comm.text && seenTexts.has(comm.text)) return;
              const ts = parseTimestamp(comm.timestamp);
              const isPreCutoff = ts > 0 && ts < CUTOFF_MS;
              if (!comm.isResolved && !isPreCutoff) {
                count++;
                if (comm.text) seenTexts.add(comm.text);
              }
            });

            if (content.feedbackNotes && content.feedbackNotes.trim() !== '' && !seenTexts.has(content.feedbackNotes)) {
              const noteTs = parseTimestamp(content.createdAt);
              const isNotePreCutoff = noteTs > 0 && noteTs < CUTOFF_MS;
              if (!content.feedbackResolved && !isNotePreCutoff) {
                count++;
              }
            }
          });
        });
      });
    });

    return count;
  }, [campaigns, isMatchCurrentClient]);

  const pendingPropertyAlertsCount = useMemo(() => {
    const clientProps = properties.filter(p => isMatchCurrentClient(p.clientId));
    return buildPropertySystemAlerts(clientProps, allClients).filter(a => !a.isResolved).length;
  }, [properties, allClients, isMatchCurrentClient]);

  const pendingNotificationsBadge = pendingCommentsCount + pendingPropertyAlertsCount;

  const [sprints, setSprints] = useState<CalendarSprint[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [selectedContent, setSelectedContent] = useState<CalendarContent | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<{ sprintId: string, weekNumber: number, contentId: string } | null>(null);
  const [deleteSprintConfirmation, setDeleteSprintConfirmation] = useState<string | null>(null);
  const [addingToWeek, setAddingToWeek] = useState<{ sprintId: string, weekNumber: number } | null>(null);
  
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isClientPickerOpen, setIsClientPickerOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [calendarViewMode, setCalendarViewMode] = useState<'weeks' | 'calendar' | 'kanban'>('weeks');
  const [isStoriesRankingModalOpen, setIsStoriesRankingModalOpen] = useState(false);
  const [isRankingModalOpen, setIsRankingModalOpen] = useState(false);
  const [isPerformanceModalOpen, setIsPerformanceModalOpen] = useState(false);
  const [isStoriesPerformanceModalOpen, setIsStoriesPerformanceModalOpen] = useState(false);
  const [isStoriesImportModalOpen, setIsStoriesImportModalOpen] = useState(false);
  const [isStoriesReportModalOpen, setIsStoriesReportModalOpen] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [isAccountReportModalOpen, setIsAccountReportModalOpen] = useState(false);
  const [isMktPlanModalOpen, setIsMktPlanModalOpen] = useState(false);
  const [isCRMReportModalOpen, setIsCRMReportModalOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isDirectLogin, setIsDirectLogin] = useState(false);
  const [isLoginPage, setIsLoginPage] = useState(window.location.pathname === '/login');
  const [pendingCardId, setPendingCardId] = useState<string | null>(() => {
    const fromUrl = extractCardIdFromLocation();
    if (fromUrl) {
      sessionStorage.setItem('pending_deep_link_card_id', fromUrl);
      return fromUrl;
    }
    return sessionStorage.getItem('pending_deep_link_card_id');
  });
  const [pendingSectionTab, setPendingSectionTab] = useState<AppModule | null>(() => {
    const fromUrl = resolveModuleFromPath(window.location.pathname);
    if (fromUrl) {
      sessionStorage.setItem('pending_deep_link_tab', fromUrl);
      return fromUrl;
    }
    const stored = sessionStorage.getItem('pending_deep_link_tab');
    return (stored as AppModule | null) || null;
  });
  const [areCampaignsLoaded, setAreCampaignsLoaded] = useState(false);
  const [areReferenceClientsLoaded, setAreReferenceClientsLoaded] = useState(false);
  const [prioridadesAllClientsRequested, setPrioridadesAllClientsRequested] = useState(false);
  const deepLinkRefreshedIdsRef = useRef<Set<string>>(new Set());
  const prevSelectedContentIdRef = useRef<string | null>(null);
  const prevSyncedTabRef = useRef<AppModule | null>(null);
  const isPopStateTabChangeRef = useRef(false);
  
  const [financeSubTab, setFinanceSubTab] = useState('dashboard');
  const [financeUnlocked, setFinanceUnlocked] = useState<boolean>(() => sessionStorage.getItem('finance_unlocked') === 'true');
  const [collapsedSprints, setCollapsedSprints] = useState<string[]>([]);
  const [crmInitialContactId, setCrmInitialContactId] = useState<string | null>(null);
  const [calendarSearchQuery, setCalendarSearchQuery] = useState('');

  // --- 2. ALL USEEFFECT HOOKS ---
  // Listen for global Firestore quota errors
  useEffect(() => {
    const handleQuotaExceeded = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (sessionStorage.getItem('dismissed_quota_banner') !== 'true') {
        setFirestoreQuotaError(detail?.message || 'Límite de cuotas superado');
      }
    };
    window.addEventListener('firestore-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('firestore-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Forced logout mechanism requested by admin
  useEffect(() => {
    const FORCE_LOGOUT_KEY = 'global_logout_20240512_v3';
    if (!localStorage.getItem(FORCE_LOGOUT_KEY)) {
      signOut(auth).then(() => {
        localStorage.setItem(FORCE_LOGOUT_KEY, 'true');
      });
    }
  }, []);

  // Safety fallback for stuck loading screen
  useEffect(() => {
    if (isAuthenticated && (isAuthChecking || !isDataLoaded || loading)) {
      const timer = setTimeout(() => {
        console.warn("Loading timeout reached: Forcing UI to unlock");
        setIsAuthChecking(false);
        setIsDataLoaded(true);
        setLoading(false);
      }, 12000);
      return () => clearTimeout(timer);
    }
  }, [isAuthenticated, isAuthChecking, isDataLoaded, loading]);

  const handleResetData = useCallback(async () => {
    setIsGeneratingReport(true);
    try {
      // Find all campaigns for this client and quarter
      const clientCampaigns = campaigns.filter(
        c => matchesCampaignClient(c, activeClientId, allClients, selectedClientObj) && matchesCampaignQuarter(c, activeQuarter)
      );
      if (clientCampaigns.length === 0) return;
      
      const updatePromises = clientCampaigns.map(campaign => {
          // Create zeroed data
          const zeroedSprints = campaign.sprints.map(s => ({
              ...s,
              weeks: s.weeks.map(w => ({
                  ...w,
                  contents: w.contents.map(c => ({
                      ...c,
                      metrics: { views: 0, likes: 0, shares: 0, clicks: 0, comments: 0, reach: 0, saves: 0, follows: 0 }
                  })),
                  storyProposals: [],
                  storiesStatus: 'Draft'
              }))
          }));

          return updateDoc(doc(db, 'campaigns', campaign.id), {
              sprints: zeroedSprints,
              dailyMetrics: {}
          });
      });

      await Promise.all(updatePromises);
      invalidateFsCache('campaigns');
      
      toast.success('Datos reiniciados correctamente para el trimestre');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'campaigns');
      toast.error('Error al reiniciar datos');
    } finally {
      setIsGeneratingReport(false);
    }
  }, [campaigns, activeClientId, activeQuarter]);

  const isMigratingRef = React.useRef(false);
  const campaignsSnapshotReadyRef = React.useRef(false);
  const authResolveLockRef = React.useRef<Map<string, Promise<User | null>>>(new Map());

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setIsAuthenticated(!!user);
      if (!user) {
        setCurrentUser({ id: '', name: '', email: '', role: 'guest' as UserRole, allowedModules: [] });
        setIsAuthChecking(false);
        setIsDataLoaded(false);
        setAreReferenceClientsLoaded(false);
        setAreCampaignsLoaded(false);
        setAllCampaigns([]);
        setAllProperties([]);
        setAllTasks([]);
        setAllLeads([]);
        setAllUsers([]);
        setAllRoles([]);
        setAllClients([]);
        setAppNotifications([]);
        setPrioridadesAllClientsRequested(false);
        campaignsSnapshotReadyRef.current = false;
        isMigratingRef.current = false;
        authResolveLockRef.current.clear();
        invalidateFsCache(['users', 'user_self_', 'settings_rolePermissions', 'roles', 'clients', 'properties']);
      }
    });
    return () => unsubscribe();
  }, []);

  // Check for public landing route, login route, module section route, and card deep-link route (/tarjeta/:id or ?card=:id)
  useEffect(() => {
    const handlePathAndParams = () => {
      const path = window.location.pathname;
      const params = new URLSearchParams(window.location.search);
      const cardIdFromUrl = extractCardIdFromLocation();

      if (cardIdFromUrl) {
        sessionStorage.setItem('pending_deep_link_card_id', cardIdFromUrl);
        setPendingCardId(cardIdFromUrl);
        if (!isAuthenticated) {
          setIsDirectLogin(true);
          setIsLoginModalOpen(true);
        }
        return;
      }

      const moduleFromUrl = resolveModuleFromPath(path);
      if (moduleFromUrl) {
        if (!isAuthenticated) {
          sessionStorage.setItem('pending_deep_link_tab', moduleFromUrl);
          setPendingSectionTab(moduleFromUrl);
          setIsDirectLogin(true);
          setIsLoginModalOpen(true);
        } else {
          isPopStateTabChangeRef.current = true;
          prevSyncedTabRef.current = moduleFromUrl;
          setActiveTab(moduleFromUrl);
        }
        return;
      }

      if (path === '/login') {
        setIsLoginPage(true);
        if (!isAuthenticated) {
          setIsDirectLogin(true);
          setIsLoginModalOpen(true);
        }
      } else if (params.get('login') === 'true' && !isAuthenticated) {
        setIsDirectLogin(true);
        setIsLoginModalOpen(true);
      } else if (!isAuthenticated && (sessionStorage.getItem('pending_deep_link_card_id') || sessionStorage.getItem('pending_deep_link_tab'))) {
        setIsDirectLogin(true);
        setIsLoginModalOpen(true);
      } else {
        setIsLoginPage(false);
        setIsDirectLogin(false);
      }
    };

    handlePathAndParams();
    window.addEventListener('popstate', handlePathAndParams);
    return () => window.removeEventListener('popstate', handlePathAndParams);
  }, [isAuthenticated]);

  useEffect(() => {
    const path = window.location.pathname;
    if (path.startsWith('/propiedades/') || path.startsWith('/propiedad/')) {
      const prefix = path.startsWith('/propiedades/') ? '/propiedades/' : '/propiedad/';
      const rawPropSlug = path.split(prefix)[1]?.split('/')[0] || '';
      const propSlug = decodeURIComponent(rawPropSlug).trim();
      setIsPublicLanding(true);
      if (propSlug) {
        findPublicPropertyLanding(propSlug)
          .then((found) => {
            if (found) {
              if (
                found.seo?.commercialStatus === 'vendida' &&
                found.seo?.soldRedirectUrl?.trim()
              ) {
                window.location.replace(found.seo.soldRedirectUrl.trim());
                return;
              }
              setPublicPropertyConfig(found);
              applyPropertySeoToDocument(found, {
                canonicalUrl: `${window.location.origin}/propiedades/${found.slug || propSlug}`,
              });
            } else {
              setPublicPropertyConfig(null);
            }
          })
          .catch((error) => {
            console.error('Error fetching public property landing:', error);
            setPublicPropertyConfig(null);
          })
          .finally(() => {
            setIsFetchingLanding(false);
          });
      } else {
        setPublicPropertyConfig(null);
        setIsFetchingLanding(false);
      }
      return;
    }

    if (path.startsWith('/casas-en-venta-en-')) {
      const pillarSlug = decodeURIComponent(path.replace(/^\/+/, '').split('/')[0] || '').trim();
      setIsPublicLanding(true);
      if (pillarSlug) {
        findPublicNeighborhoodPillar(pillarSlug)
          .then((res) => {
            if (res) {
              setPublicPillarData(res);
              applyNeighborhoodPillarSeoToDocument(res.pillar);
            } else {
              setPublicPillarData(null);
            }
          })
          .catch((error) => {
            console.error('Error fetching neighborhood pillar:', error);
            setPublicPillarData(null);
          })
          .finally(() => {
            setIsFetchingLanding(false);
          });
      } else {
        setPublicPillarData(null);
        setIsFetchingLanding(false);
      }
      return;
    }

    if (path.startsWith('/landing/')) {
      const rawSlug = path.split('/landing/')[1]?.split('/')[0] || '';
      const slug = decodeURIComponent(rawSlug).trim();
      if (slug) {
        setIsPublicLanding(true);
        const q = query(collection(db, 'landings'), where('slug', '==', slug), limit(1));
        getDocs(q)
          .then(async (snap) => {
            if (!snap.empty) {
              const { AGENT_LANDING_DEFAULT_CONFIG } = await import('./constants/landingDefaults');
              const docSnap = snap.docs[0];
              const data = docSnap.data();
              setPublicConfig({
                id: docSnap.id,
                ...AGENT_LANDING_DEFAULT_CONFIG,
                ...data,
                hero: { ...AGENT_LANDING_DEFAULT_CONFIG.hero, ...(data.hero || {}) },
                propertyCatalog: { ...AGENT_LANDING_DEFAULT_CONFIG.propertyCatalog, ...(data.propertyCatalog || {}) },
                ctaBar: { ...AGENT_LANDING_DEFAULT_CONFIG.ctaBar, ...(data.ctaBar || {}) },
                agentProfile: { ...AGENT_LANDING_DEFAULT_CONFIG.agentProfile, ...(data.agentProfile || {}) },
                promotionalVideo: { ...AGENT_LANDING_DEFAULT_CONFIG.promotionalVideo, ...(data.promotionalVideo || {}) },
                footer: { ...AGENT_LANDING_DEFAULT_CONFIG.footer, ...(data.footer || {}) }
              } as any);
            } else {
              setPublicConfig(null);
            }
          })
          .catch((error) => {
            console.error("Error fetching public landing:", error);
          })
          .finally(() => {
            setIsFetchingLanding(false);
          });
      } else {
        setIsPublicLanding(true);
        setPublicConfig(null);
        setIsFetchingLanding(false);
      }
    } else {
      setIsFetchingLanding(false);
    }
  }, []);

  // Ensure activeClientId always points to an authorized specific client (avoid 'all' or stale client from another user)
  useEffect(() => {
    if (!currentUser.id || allClients.length === 0) return;

    const allowedPool = (isAdmin || isDirector) ? allClients : clients;
    const isCurrentValid =
      !!activeClientId &&
      activeClientId !== 'all' &&
      allowedPool.some(
        c =>
          c.id === activeClientId ||
          (c.name && c.name.toLowerCase() === activeClientId.toLowerCase()) ||
          (c.fantasyName && c.fantasyName.toLowerCase() === activeClientId.toLowerCase())
      );

    if (!isCurrentValid && allowedPool.length > 0) {
      const firstAllowed = allowedPool[0];
      setActiveClientId(firstAllowed.id);
      localStorage.setItem('activeClientId', firstAllowed.id);
    }
  }, [activeClientId, allClients, clients, currentUser.id, isAdmin, isDirector]);

  const cleanedOldNotifsRef = useRef(false);
  const cleanedTestCommentsRef = useRef(false);
  const loadedModulesRef = useRef<Set<string>>(new Set());
  const [syncNonce, setSyncNonce] = useState(0);
  const [isManualSyncing, setIsManualSyncing] = useState(false);

  const handleManualSync = useCallback(() => {
    if (isManualSyncing) return;
    setIsManualSyncing(true);
    clearAllFsCaches();
    loadedModulesRef.current.clear();
    campaignsSnapshotReadyRef.current = false;
    setAreCampaignsLoaded(false);
    setAllCampaigns([]);
    setAllProperties([]);
    setAllTasks([]);
    setAllLeads([]);
    setSyncNonce((n) => n + 1);
    toast.success('Sincronizando datos actualizados...');
    setTimeout(() => setIsManualSyncing(false), 1200);
  }, [isManualSyncing]);

  const initialNotifLoadDoneRef = useRef(false);
  const knownNotifIdsRef = useRef<Set<string>>(new Set());
  const allClientsRef = useRef(allClients);
  allClientsRef.current = allClients;
  const belongsToAnyClientRef = useRef(belongsToAnyClient);
  belongsToAnyClientRef.current = belongsToAnyClient;

  // Reset lazy-load tracking when user signs out
  useEffect(() => {
    if (!isAuthenticated) {
      loadedModulesRef.current.clear();
      cleanedOldNotifsRef.current = false;
      cleanedTestCommentsRef.current = false;
      initialNotifLoadDoneRef.current = false;
      knownNotifIdsRef.current.clear();
      setPrioridadesAllClientsRequested(false);
    }
  }, [isAuthenticated]);

  // Subscribe to bounded UNREAD notifications ONLY while viewing /Notificaciones to avoid idle reads across all routes
  useEffect(() => {
    if (!isAuthenticated || activeTab !== 'notifications') return;

    const cutoffDate = new Date('2026-10-15T00:00:00Z').getTime();
    const q = query(collection(db, 'notifications'), where('read', '==', false), limit(25));

    const unsub = onSnapshot(q, (snap) => {
      const toCleanupIds: string[] = [];
      const notifications = snap.docs.map(d => {
        const data = d.data() as any;
        const createdTime = data.createdAt ? new Date(data.createdAt).getTime() : 0;
        const isBeforeCutoff = createdTime > 0 && createdTime < cutoffDate;
        if (isBeforeCutoff && !data.isResolved) {
          toCleanupIds.push(d.id);
        }
        return {
          id: d.id,
          ...data,
          read: isBeforeCutoff ? true : (data.read || false),
          isResolved: isBeforeCutoff ? true : (data.isResolved || false)
        };
      }) as AppNotification[];

      if (isAdmin && toCleanupIds.length > 0 && !cleanedOldNotifsRef.current) {
        cleanedOldNotifsRef.current = true;
        const batch = writeBatch(db);
        toCleanupIds.slice(0, 400).forEach(id => {
          batch.update(doc(db, 'notifications', id), { read: true, isResolved: true });
        });
        batch.commit().catch(() => {});
      }

      const validNotifications = notifications.filter(n => {
        const t = n.createdAt ? new Date(n.createdAt).getTime() : 0;
        if (t > 0 && t < cutoffDate) return false;
        return !n.isResolved && !n.read;
      });

      // Notify in-app on genuinely brand-new unread notifications arriving while viewing /Notificaciones
      if (!initialNotifLoadDoneRef.current) {
        validNotifications.forEach(n => knownNotifIdsRef.current.add(n.id));
        initialNotifLoadDoneRef.current = true;
      } else {
        const nowMs = Date.now();
        validNotifications.forEach((n: any) => {
          if (knownNotifIdsRef.current.has(n.id)) return;
          knownNotifIdsRef.current.add(n.id);

          if (n.authorId && currentUser?.id && n.authorId === currentUser.id) return;
          const createdMs = n.createdAt ? new Date(n.createdAt).getTime() : 0;
          if (createdMs && nowMs - createdMs > 3 * 60 * 1000) return;

          if (n.roles && Array.isArray(n.roles) && n.roles.length > 0 && currentUser?.role) {
            const normalizedRoles = n.roles.map((r: string) => String(r).toLowerCase());
            if (!normalizedRoles.includes(String(currentUser.role).toLowerCase())) return;
          }

          if (n.clientId && n.clientId !== 'all' && !belongsToAnyClientRef.current(n.clientId, allClientsRef.current)) {
            return;
          }

          toast.info(n.title || 'Nueva Notificación', {
            description: n.body || '',
            action: {
              label: 'Ver',
              onClick: () => {
                if (n.clientId && n.clientId !== 'all') setActiveClientId(n.clientId);
                setActiveTab('notifications');
              }
            }
          });
        });
      }

      setAppNotifications(validNotifications);
    }, (error) => {
      console.warn('Silent error handling notifications:', error);
    });
    return () => unsub();
  }, [isAuthenticated, activeTab, isAdmin, currentUser?.id, currentUser?.role]);

  useEffect(() => {
    if (!currentUser?.id || !isDataLoaded) return;
    // If current tab is not allowed, switch to first allowed tab
    if (!isModuleAllowed(activeTab)) {
        let firstChoices: AppModule[] = ['admin', 'calendar', 'users', 'editor', 'diseno', 'publicador', 'cliente', 'stats', 'properties'];
        if (currentUserRole === 'client') {
           firstChoices = ['cliente', 'properties', 'landing', 'stats', 'calendar', 'prioridades', 'help'];
        }
        const allowed = firstChoices.find(m => isModuleAllowed(m));
        if (allowed) setActiveTab(allowed);
    }
  }, [currentUser, currentUserRole, rolePermissions, allRoles, activeTab, isDataLoaded]);

  const PRIMARY_ADMIN_EMAIL = 'administracion@estudiocoach.com';

  // Single-flight atomic resolver for authenticated users (prevents login/onAuthStateChanged race and unsafe admin fallback)
  const resolveAuthUserDocument = useCallback(async (
    fbUser: { uid: string; email?: string | null; displayName?: string | null },
    preferredName?: string
  ): Promise<User | null> => {
    const inFlight = authResolveLockRef.current.get(fbUser.uid);
    if (inFlight) return inFlight;

    const promise = (async (): Promise<User | null> => {
      const uidRef = doc(db, 'users', fbUser.uid);
      const normalizedEmail = (fbUser.email || '').toLowerCase().trim();
      const isPrimaryAdminEmail = normalizedEmail === PRIMARY_ADMIN_EMAIL;

      // 1. Check persistent IndexedDB cache first (15m TTL) to avoid redundant server reads on every F5 reload
      const cachedSelf = await getDocSmart<User>(uidRef, `user_self_${fbUser.uid}`, { ttlMs: FS_TTL_SHORT }).catch(() => null);
      if (cachedSelf) {
        const resolvedRole = (isPrimaryAdminEmail ? 'admin' : (cachedSelf.role || 'editor')) as UserRole;
        const resolvedUser: User = {
          ...cachedSelf,
          id: fbUser.uid,
          email: (cachedSelf.email || normalizedEmail).toLowerCase().trim(),
          role: resolvedRole,
          assignedClientIds: cachedSelf.assignedClientIds || []
        };
        if (isPrimaryAdminEmail && cachedSelf.role !== 'admin') {
          await setDoc(uidRef, { role: 'admin', email: normalizedEmail }, { merge: true });
          invalidateFsCache(`user_self_${fbUser.uid}`);
        }
        return resolvedUser;
      }

      let directSnap;
      try {
        directSnap = await getDocFromServer(uidRef);
      } catch {
        directSnap = await getDoc(uidRef);
      }

      if (directSnap.exists()) {
        const data = directSnap.data() as User;
        const resolvedRole = (isPrimaryAdminEmail ? 'admin' : (data.role || 'editor')) as UserRole;
        const resolvedUser: User = {
          ...data,
          id: fbUser.uid,
          email: (data.email || normalizedEmail).toLowerCase().trim(),
          role: resolvedRole,
          assignedClientIds: data.assignedClientIds || []
        };
        if (isPrimaryAdminEmail && data.role !== 'admin') {
          await setDoc(uidRef, { role: 'admin', email: normalizedEmail }, { merge: true });
          invalidateFsCache(`user_self_${fbUser.uid}`);
        }
        return resolvedUser;
      }

      if (!normalizedEmail) {
        await signOut(auth);
        throw new Error('Tu cuenta no tiene un correo electrónico válido.');
      }

      // 2. Look up pre-created team profile by normalized email (no limit(1) so duplicates are detected too)
      const emailQuery = query(collection(db, 'users'), where('email', '==', normalizedEmail));
      let preUserSnap;
      try {
        preUserSnap = await getDocsFromServer(emailQuery);
      } catch {
        preUserSnap = await getDocs(emailQuery);
      }

      if (!preUserSnap.empty) {
        // Pick canonical doc deterministically (prefer non-uid pre-created doc with explicit non-admin/assigned role if duplicates exist)
        const preDocs = [...preUserSnap.docs];
        const canonicalDoc =
          preDocs.find(d => d.id !== fbUser.uid && (d.data() as any)?.role && (d.data() as any)?.role !== 'admin') ||
          preDocs.find(d => d.id !== fbUser.uid) ||
          preDocs[0];

        const preData = canonicalDoc.data() as User;
        const roleToAssign = (isPrimaryAdminEmail ? 'admin' : (preData.role || 'editor')) as UserRole;
        const nameToAssign = (preData.name || preferredName || fbUser.displayName || normalizedEmail.split('@')[0] || 'Usuario').trim();
        const allowedMods = preData.allowedModules;
        const mergedAssignedClients = Array.from(
          new Set(preDocs.flatMap(d => (d.data() as any)?.assignedClientIds || []))
        );

        const newUserObj: User = {
          id: fbUser.uid,
          name: nameToAssign,
          email: normalizedEmail,
          role: roleToAssign,
          assignedClientIds: mergedAssignedClients,
          ...(preData.avatar ? { avatar: preData.avatar } : {}),
          ...(allowedMods ? { allowedModules: allowedMods } : {})
        };

        // Atomic migration: reassign references, create users/{uid}, and delete legacy pre-created docs in ONE batch
        const batch = writeBatch(db);
        const idsToMigrate = preDocs.map(d => d.id).filter(id => id !== fbUser.uid);

        for (const oldId of idsToMigrate) {
          try {
            const clientsSnap = await getDocs(query(collection(db, 'clients'), where('assignedUsers', 'array-contains', oldId)));
            for (const cDoc of clientsSnap.docs) {
              const cData = cDoc.data();
              batch.set(doc(db, 'clients', cDoc.id), {
                assignedUsers: Array.from(new Set([...(cData.assignedUsers || []).filter((id: string) => id !== oldId), fbUser.uid]))
              }, { merge: true });
            }
          } catch (refErr) {
            console.warn('Client migration skipped for ref:', refErr);
          }

          for (const taskField of ['assigneeIds', 'sharedWithIds', 'acceptedByIds'] as const) {
            try {
              const tasksSnap = await getDocs(query(collection(db, 'tasks'), where(taskField, 'array-contains', oldId)));
              for (const tDoc of tasksSnap.docs) {
                const tData = tDoc.data();
                batch.set(doc(db, 'tasks', tDoc.id), {
                  [taskField]: Array.from(new Set([...(tData[taskField] || []).filter((id: string) => id !== oldId), fbUser.uid]))
                }, { merge: true });
              }
            } catch (refErr) {
              console.warn(`Task migration (${taskField}) skipped for ref:`, refErr);
            }
          }

          try {
            const createdTasksSnap = await getDocs(query(collection(db, 'tasks'), where('createdBy', '==', oldId)));
            for (const tDoc of createdTasksSnap.docs) {
              batch.set(doc(db, 'tasks', tDoc.id), { createdBy: fbUser.uid }, { merge: true });
            }
          } catch (refErr) {
            console.warn('Task createdBy migration skipped for ref:', refErr);
          }

          batch.delete(doc(db, 'users', oldId));
        }

        batch.set(uidRef, cleanObject(newUserObj));
        await batch.commit();

        invalidateFsCache(['users', `user_self_${fbUser.uid}`, 'clients', 'tasks']);
        return newUserObj;
      }

      // 3. No pre-created doc found: ONLY allow admin creation if primary admin email OR server confirms users collection is genuinely empty
      let isEmptyWorkspace = false;
      if (!isPrimaryAdminEmail) {
        try {
          const firstUserServerCheck = await getDocsFromServer(query(collection(db, 'users'), limit(1)));
          isEmptyWorkspace = firstUserServerCheck.empty;
        } catch (serverErr) {
          console.error('Could not verify workspace initialization against server:', serverErr);
          await signOut(auth);
          throw new Error('No se pudo verificar tu cuenta en el servidor. Intenta nuevamente.');
        }
      }

      if (isPrimaryAdminEmail || isEmptyWorkspace) {
        const adminObj: User = {
          id: fbUser.uid,
          name: (preferredName || fbUser.displayName || normalizedEmail.split('@')[0] || 'Admin').trim(),
          email: normalizedEmail,
          role: 'admin',
          assignedClientIds: []
        };
        await setDoc(uidRef, cleanObject(adminObj));
        invalidateFsCache(['users', `user_self_${fbUser.uid}`]);
        return adminObj;
      }

      console.warn('Unauthorized attempt to self-register:', normalizedEmail);
      await signOut(auth);
      throw new Error('Tu cuenta no ha sido autorizada por el administrador.');
    })();

    authResolveLockRef.current.set(fbUser.uid, promise);
    try {
      return await promise;
    } finally {
      authResolveLockRef.current.delete(fbUser.uid);
    }
  }, []);

  // Resolve currentUser directly on boot (full user directory & custom roles are lazy-loaded only on modules that need them)
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    const loadCurrentUserProfile = async () => {
      try {
        if (authUser && !isMigratingRef.current) {
          // Pre-warm static settings in parallel with user resolution so loadReferenceData finds them cached/in-flight
          void getDocSmart<QuarterSettings>(doc(db, 'settings', 'quarters'), 'settings_quarters', { ttlMs: FS_TTL_STATIC }).catch(() => {});
          void getDocSmart<Record<string, any>>(doc(db, 'settings', 'rolePermissions'), 'settings_rolePermissions', { ttlMs: FS_TTL_STATIC }).catch(() => {});
          isMigratingRef.current = true;
          try {
            const resolvedUser = await resolveAuthUserDocument(authUser);
            if (!cancelled && resolvedUser) {
              setCurrentUser(resolvedUser);
              setAllUsers((prev) => (prev.length > 0 ? prev : [resolvedUser]));
              setLoginError('');
            }
          } catch (err: any) {
            console.error('Migration/resolution error during auth boot:', err);
            if (!cancelled) {
              setLoginError(err?.message || 'Error al verificar perfil de usuario.');
            }
            return;
          } finally {
            isMigratingRef.current = false;
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, "users");
      } finally {
        if (!cancelled) {
          setIsAuthChecking(false);
          setIsDataLoaded(true);
          setLoading(false);
        }
      }
    };

    loadCurrentUserProfile();
    return () => { cancelled = true; };
  }, [isAuthenticated, authUser, resolveAuthUserDocument]);

  // Idle-time chunk preloading for global modals and primary workspace modules
  useEffect(() => {
    if (!isAuthenticated || !isDataLoaded) return;

    const warmUp = () => {
      preloadGlobalModals();
      if (activeTab !== 'calendar') preloadModuleChunk('calendar');
      if (activeTab !== 'prioridades') preloadModuleChunk('prioridades');
      if (activeTab !== 'notifications') preloadModuleChunk('notifications');
    };

    const ric = (window as any).requestIdleCallback;
    if (typeof ric === 'function') {
      const id = ric(warmUp, { timeout: 1500 });
      return () => (window as any).cancelIdleCallback?.(id);
    }

    const timer = window.setTimeout(warmUp, 600);
    return () => window.clearTimeout(timer);
  }, [isAuthenticated, isDataLoaded, activeTab]);

  // Cache-first fetch of core reference collections (clients scoped by role, settings cached; custom roles only when needed)
  useEffect(() => {
    if (!isAuthenticated || !currentUser.id) return;
    let cancelled = false;

    const loadReferenceData = async () => {
      try {
        const normalizedCurrentRole = normalizeUserRole(currentUser.role);
        const needsCustomRoleAtBoot = !STANDARD_ROLES.has(normalizedCurrentRole);

        const loadClientsForUser = async (): Promise<Client[]> => {
          if (isAdmin || isDirector) {
            return getDocsSmart<Client>(collection(db, 'clients'), 'clients', { ttlMs: FS_TTL_OPERATIONAL });
          }

          const assignedViaField = await getDocsSmart<Client>(
            query(collection(db, 'clients'), where('assignedUsers', 'array-contains', currentUser.id)),
            `clients_assigned_${currentUser.id}`,
            { ttlMs: FS_TTL_OPERATIONAL }
          );

          const knownIds = new Set(assignedViaField.map((c) => c.id));
          const extraIds = (currentUser.assignedClientIds || []).filter((cid) => cid && !knownIds.has(cid));
          if (extraIds.length === 0) return assignedViaField;

          const extraDocs = await Promise.all(
            extraIds.map((cid) =>
              getDocSmart<Client>(doc(db, 'clients', cid), `clients_doc_${cid}`, { ttlMs: FS_TTL_OPERATIONAL }).catch(() => null)
            )
          );
          const merged = new Map<string, Client>();
          assignedViaField.forEach((c) => merged.set(c.id, c));
          extraDocs.forEach((c) => {
            if (c) merged.set(c.id, c);
          });
          return Array.from(merged.values());
        };

        const [allC, rolesList, quartersData, rolePermsData] = await Promise.all([
          loadClientsForUser(),
          needsCustomRoleAtBoot
            ? getDocsSmart<CustomRole>(collection(db, 'roles'), 'roles', { ttlMs: FS_TTL_OPERATIONAL })
            : Promise.resolve<CustomRole[] | null>(null),
          getDocSmart<QuarterSettings>(doc(db, 'settings', 'quarters'), 'settings_quarters', { ttlMs: FS_TTL_STATIC }),
          getDocSmart<Record<string, any>>(doc(db, 'settings', 'rolePermissions'), 'settings_rolePermissions', { ttlMs: FS_TTL_STATIC })
        ]);

        if (cancelled) return;

        setAllClients(allC);
        if (allC.length > 0 && (!activeClientId || activeClientId === 'all')) {
          const firstAllowed = allC.find(c => {
            if (isAdmin || isDirector) return true;
            if (currentUser.assignedClientIds?.includes(c.id)) return true;
            if (c.assignedUsers?.includes(currentUser.id)) return true;
            return false;
          });
          if (firstAllowed) setActiveClientId(firstAllowed.id);
        }

        if (rolesList) {
          setAllRoles(rolesList);
        }

        if (quartersData) {
          setQuarterSettings(quartersData);
          if (quartersData.defaultQuarter && !sessionStorage.getItem('userSelectedQuarter')) {
            setActiveQuarter(quartersData.defaultQuarter);
          }
        }

        if (rolePermsData) {
          const cleanPerms: Record<UserRole, AppModule[]> = { ...DEFAULT_ROLE_PERMISSIONS };
          Object.entries(rolePermsData).forEach(([key, val]) => {
            if (Array.isArray(val)) {
              cleanPerms[key as UserRole] = val as AppModule[];
            }
          });

          // Migrate legacy settings/rolePermissions saved before 'properties' and 'brand' were added across team roles
          const schemaVersion = typeof rolePermsData._schemaVersion === 'number' ? rolePermsData._schemaVersion : 1;
          if (schemaVersion < 3) {
            const updates: Record<string, any> = { _schemaVersion: 3 };
            const existingClientPerms = Array.isArray(cleanPerms.client) ? cleanPerms.client : DEFAULT_ROLE_PERMISSIONS.client;
            const upgradedClientPerms = Array.from(new Set([...existingClientPerms, 'properties', 'brand'])) as AppModule[];
            cleanPerms.client = upgradedClientPerms;
            updates.client = upgradedClientPerms;

            (['editor', 'designer', 'cm', 'filmmaker', 'director', 'asistente', 'administrativo'] as UserRole[]).forEach((r) => {
              const curr = Array.isArray(cleanPerms[r]) ? cleanPerms[r] : DEFAULT_ROLE_PERMISSIONS[r];
              if (!curr.includes('brand')) {
                const upgraded = Array.from(new Set([...curr, 'brand'])) as AppModule[];
                cleanPerms[r] = upgraded;
                updates[r] = upgraded;
              }
            });

            if (isAdmin) {
              setDoc(doc(db, 'settings', 'rolePermissions'), updates, { merge: true })
                .then(() => invalidateFsCache('settings_rolePermissions'))
                .catch(() => {});
            }
          }

          setRolePermissions(cleanPerms);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'core_reference');
      } finally {
        if (!cancelled) {
          setAreReferenceClientsLoaded(true);
          setLoading(false);
          setIsDataLoaded(true);
        }
      }
    };

    loadReferenceData();
    return () => { cancelled = true; };
  }, [isAuthenticated, currentUser.id, isAdmin, syncNonce]);

  // Lazy, scope-aware load for workspace campaigns (skips non-campaign routes like /CRM, /Citas, /Mi-Cuenta, etc.)
  useEffect(() => {
    if (!isAuthenticated || !currentUser.id || !isDataLoaded || !areReferenceClientsLoaded) return;

    const needsCampaignsForRoute =
      (CAMPAIGN_MODULES.has(activeTab) && (activeTab !== 'finance' || financeUnlocked)) ||
      Boolean(selectedContent) ||
      Boolean(pendingCardId);

    if (!needsCampaignsForRoute) return;

    let cancelled = false;

    const loadCampaigns = async () => {
      try {
        // Already loaded full workspace dataset in memory
        if (loadedModulesRef.current.has('campaign_scope_campaigns_all')) {
          campaignsSnapshotReadyRef.current = true;
          setAreCampaignsLoaded(true);
          return;
        }

        let q: any = collection(db, 'campaigns');
        let cacheKey = 'campaigns_all';

        const needsFullWorkspace = activeTab === 'admin' || activeTab === 'users';
        const needsMultiClientQuarter =
          !needsFullWorkspace &&
          (activeClientId === 'all' ||
            !activeClientId ||
            (activeTab === 'finance' && financeUnlocked) ||
            (activeTab === 'prioridades' && prioridadesAllClientsRequested));

        if (!isAdmin && !isDirector) {
          const allowedKeys = Array.from(
            new Set(
              clients
                .flatMap((c) => [c.id, c.name, c.fantasyName])
                .filter((v): v is string => Boolean(v && String(v).trim()))
                .map((v) => String(v).trim())
            )
          );

          if (allowedKeys.length === 0) {
            if (!cancelled) {
              campaignsSnapshotReadyRef.current = true;
              setAllCampaigns([]);
              setAreCampaignsLoaded(true);
            }
            return;
          }

          if (!needsFullWorkspace && !needsMultiClientQuarter && activeClientId && activeClientId !== 'all') {
            const clientKeys = Array.from(
              new Set(
                [activeClientId, selectedClientObj?.id, selectedClientObj?.name, selectedClientObj?.fantasyName]
                  .filter((v): v is string => Boolean(v && String(v).trim()))
                  .map((v) => String(v).trim())
              )
            ).slice(0, 10);
            const clientScopeId = selectedClientObj?.id || activeClientId;
            if (clientKeys.length > 0) {
              q = query(collection(db, 'campaigns'), where('clientId', 'in', clientKeys));
              cacheKey = `campaigns_client_${clientScopeId}`;
            } else if (allowedKeys.length <= 10) {
              q = query(collection(db, 'campaigns'), where('clientId', 'in', allowedKeys));
              cacheKey = `campaigns_scoped_${currentUser.id}`;
            }
          } else if (allowedKeys.length <= 10) {
            q = query(collection(db, 'campaigns'), where('clientId', 'in', allowedKeys));
            cacheKey = `campaigns_scoped_${currentUser.id}`;
          } else if (!needsFullWorkspace) {
            q = query(collection(db, 'campaigns'), where('quarter', '==', activeQuarter));
            cacheKey = `campaigns_quarter_${activeQuarter}`;
          }
        } else if (!needsFullWorkspace) {
          if (needsMultiClientQuarter) {
            q = query(collection(db, 'campaigns'), where('quarter', '==', activeQuarter));
            cacheKey = `campaigns_quarter_${activeQuarter}`;
          } else if (activeClientId && activeClientId !== 'all') {
            const clientKeys = Array.from(
              new Set(
                [activeClientId, selectedClientObj?.id, selectedClientObj?.name, selectedClientObj?.fantasyName]
                  .filter((v): v is string => Boolean(v && String(v).trim()))
                  .map((v) => String(v).trim())
              )
            ).slice(0, 10);
            const clientScopeId = selectedClientObj?.id || activeClientId;
            if (clientKeys.length > 0) {
              q = query(collection(db, 'campaigns'), where('clientId', 'in', clientKeys));
              cacheKey = `campaigns_client_${clientScopeId}`;
            } else {
              q = query(collection(db, 'campaigns'), where('quarter', '==', activeQuarter));
              cacheKey = `campaigns_quarter_${activeQuarter}`;
            }
          } else {
            q = query(collection(db, 'campaigns'), where('quarter', '==', activeQuarter));
            cacheKey = `campaigns_quarter_${activeQuarter}`;
          }
        }

        const scopeKey = `campaign_scope_${cacheKey}`;
        if (loadedModulesRef.current.has(scopeKey)) {
          campaignsSnapshotReadyRef.current = true;
          setAreCampaignsLoaded(true);
          return;
        }

        // Prevent syncCampaignSprints from creating duplicate docs while a new scope is loading
        campaignsSnapshotReadyRef.current = false;
        const docs = await getDocsSmart<Campaign>(q, cacheKey, { ttlMs: FS_TTL_MEDIUM });
        if (!cancelled) {
          loadedModulesRef.current.add(scopeKey);
          setAllCampaigns((prev) => {
            if (cacheKey === 'campaigns_all') return docs;
            const byId = new Map<string, Campaign>();
            prev.forEach((c) => byId.set(c.id, c));
            docs.forEach((c) => byId.set(c.id, c));
            return Array.from(byId.values());
          });
          campaignsSnapshotReadyRef.current = true;
          setAreCampaignsLoaded(true);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'campaigns');
        if (!cancelled) {
          setAreCampaignsLoaded(true);
        }
      }
    };

    loadCampaigns();
    return () => { cancelled = true; };
  }, [
    isAuthenticated,
    currentUser.id,
    isDataLoaded,
    areReferenceClientsLoaded,
    isAdmin,
    isDirector,
    clients,
    activeTab,
    financeUnlocked,
    activeClientId,
    selectedClientObj,
    activeQuarter,
    prioridadesAllClientsRequested,
    Boolean(selectedContent),
    Boolean(pendingCardId),
    syncNonce,
  ]);

  // Lazy-load secondary collections ONLY when the user opens a tab/modal that consumes them (client-scoped where safe)
  useEffect(() => {
    if (!isAuthenticated || !currentUser.id || !isDataLoaded || !areReferenceClientsLoaded) return;
    let cancelled = false;

    const ensureCollection = async (
      cacheKey: string,
      loader: () => Promise<void>
    ) => {
      if (loadedModulesRef.current.has(cacheKey)) return;
      loadedModulesRef.current.add(cacheKey);
      try {
        await loader();
      } catch (err) {
        loadedModulesRef.current.delete(cacheKey);
        handleFirestoreError(err, OperationType.GET, cacheKey);
      }
    };

    const mergeClientScopedList = <T extends { id: string; clientId?: string }>(
      prev: T[],
      nextDocs: T[],
      keys: string[]
    ): T[] => {
      if (keys.length === 0) return nextDocs;
      const keySet = new Set(keys.map((k) => k.toLowerCase()));
      const nextIds = new Set(nextDocs.map((d) => d.id));
      const kept = prev.filter(
        (item) => !nextIds.has(item.id) && (!item.clientId || !keySet.has(item.clientId.toLowerCase()))
      );
      return [...kept, ...nextDocs];
    };

    const activeClientKeys =
      activeClientId && activeClientId !== 'all'
        ? Array.from(
            new Set(
              [activeClientId, selectedClientObj?.id, selectedClientObj?.name, selectedClientObj?.fantasyName]
                .filter((v): v is string => Boolean(v && String(v).trim()))
                .map((v) => String(v).trim())
            )
          ).slice(0, 10)
        : [];
    const clientScopeId = selectedClientObj?.id || activeClientId || 'all';

    // Load followers only in modules that consume them, scoped to active client when selected
    if (!isClient && ['crm', 'community_manager', 'estadisticas_organico', 'cercania', 'seguimiento_organico'].includes(activeTab)) {
      const fCacheKey = activeClientKeys.length > 0 ? `followers_client_${clientScopeId}` : 'followers_all';
      ensureCollection(fCacheKey, async () => {
        const fQuery =
          activeClientKeys.length > 0
            ? query(collection(db, 'followers'), where('clientId', 'in', activeClientKeys))
            : collection(db, 'followers');
        const docs = await getDocsSmart<Follower>(fQuery, fCacheKey, { ttlMs: FS_TTL_LISTS });
        if (!cancelled) {
          setAllFollowers((prev) => mergeClientScopedList(prev, docs, activeClientKeys));
        }
      });
    }

    // Load organic_follows only in organic tracking/stats tabs, scoped to active client
    if (!isClient && ['estadisticas_organico', 'seguimiento_organico'].includes(activeTab)) {
      const oCacheKey = activeClientKeys.length > 0 ? `organic_follows_client_${clientScopeId}` : 'organic_follows_all';
      ensureCollection(oCacheKey, async () => {
        const oQuery =
          activeClientKeys.length > 0
            ? query(collection(db, 'organic_follows'), where('clientId', 'in', activeClientKeys))
            : collection(db, 'organic_follows');
        const docs = await getDocsSmart<OrganicFollow>(oQuery, oCacheKey, { ttlMs: FS_TTL_LISTS });
        if (!cancelled) {
          setAllOrganicFollows((prev) => mergeClientScopedList(prev, docs, activeClientKeys));
        }
      });
    }

    // Lazy-load properties only in modules that consume property catalog/alerts, scoped by active client when selected
    if (
      ['properties', 'crm', 'appointments', 'anuncios', 'filmmaker', 'landing', 'admin', 'property_landings', 'notifications'].includes(activeTab) ||
      Boolean(selectedContent)
    ) {
      if (!loadedModulesRef.current.has('properties_all')) {
        let propQuery: any = collection(db, 'properties');
        let propCacheKey = 'properties_all';
        let isClientScopedProps = false;

        if (activeTab !== 'admin' && activeClientKeys.length > 0) {
          propQuery = query(collection(db, 'properties'), where('clientId', 'in', activeClientKeys));
          propCacheKey = `properties_client_${clientScopeId}`;
          isClientScopedProps = true;
        } else if (!isAdmin && !isDirector) {
          const allowedKeys = Array.from(
            new Set(
              clients
                .flatMap((c) => [c.id, c.name, c.fantasyName])
                .filter((v): v is string => Boolean(v && String(v).trim()))
                .map((v) => String(v).trim())
            )
          );
          if (allowedKeys.length === 0) {
            setAllProperties([]);
            propCacheKey = '';
          } else if (allowedKeys.length <= 10) {
            propQuery = query(collection(db, 'properties'), where('clientId', 'in', allowedKeys));
            propCacheKey = `properties_scoped_${currentUser.id}`;
          }
        }

        if (propCacheKey) {
          ensureCollection(propCacheKey, async () => {
            const allProps = await getDocsSmart<Property>(propQuery, propCacheKey, { ttlMs: FS_TTL_OPERATIONAL });
            if (!cancelled) {
              setAllProperties((prev) =>
                isClientScopedProps ? mergeClientScopedList(prev, allProps, activeClientKeys) : allProps
              );
            }
          });
        }
      }
    }

    if (activeTab === 'notifications') {
      const taskClientKeys = activeClientKeys.length > 0
        ? Array.from(new Set([...activeClientKeys.slice(0, 9), 'all']))
        : [];
      const tasksCacheKey = taskClientKeys.length > 0 ? `tasks_client_${clientScopeId}` : `tasks_${activeQuarter}`;
      ensureCollection(tasksCacheKey, async () => {
        const tasksQuery =
          taskClientKeys.length > 0
            ? query(collection(db, 'tasks'), where('clientId', 'in', taskClientKeys), limit(200))
            : query(collection(db, 'tasks'), where('quarter', '==', activeQuarter), limit(250));
        const docs = await getDocsSmart<Task>(tasksQuery, tasksCacheKey, { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) {
          setAllTasks((prev) =>
            taskClientKeys.length > 0 ? mergeClientScopedList(prev, docs, taskClientKeys) : docs
          );
        }
      });
    }

    if (['filmmaker', 'admin', 'calendar'].includes(activeTab) || Boolean(selectedContent)) {
      const useAllShootings = activeTab === 'admin' || activeClientKeys.length === 0;
      const shootCacheKey = useAllShootings ? 'shootings_all' : `shootings_client_${clientScopeId}`;
      ensureCollection(shootCacheKey, async () => {
        const shootQuery = useAllShootings
          ? collection(db, 'shootings')
          : query(collection(db, 'shootings'), where('clientId', 'in', activeClientKeys));
        const docs = await getDocsSmart<Shooting>(shootQuery, shootCacheKey, { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) {
          setAllShootings((prev) =>
            useAllShootings ? docs : mergeClientScopedList(prev, docs, activeClientKeys)
          );
        }
      });
    }

    if (!isClient && ['finance'].includes(activeTab)) {
      ensureCollection('services', async () => {
        const docs = await getDocsSmart<FinancialService>(collection(db, 'services'), 'services', { ttlMs: FS_TTL_STATIC });
        if (!cancelled) setAllServices(docs);
      });
      ensureCollection('agreements', async () => {
        const docs = await getDocsSmart<ClientAgreement>(collection(db, 'agreements'), 'agreements', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) setAllAgreements(docs);
      });
      ensureCollection('payouts', async () => {
        const docs = await getDocsSmart<TeamPayout>(collection(db, 'payouts'), 'payouts', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) setAllPayouts(docs);
      });
    }

    if (!isClient && (['finance', 'calendar', 'editor', 'diseno', 'publicador'].includes(activeTab) || Boolean(selectedContent))) {
      ensureCollection('element_values', async () => {
        const docs = await getDocsSmart<ElementValue>(collection(db, 'element_values'), 'element_values', { ttlMs: FS_TTL_STATIC });
        if (!cancelled) setAllElementValues(docs);
      });
      ensureCollection('team_output', async () => {
        const docs = await getDocsSmart<TeamOutput>(collection(db, 'team_output'), 'team_output', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) setAllOutputs(docs);
      });
    }

    if (['crm', 'appointments', 'anuncios', 'properties'].includes(activeTab)) {
      const contactsCacheKey = activeClientKeys.length > 0 ? `contacts_client_${clientScopeId}` : 'contacts_all';
      ensureCollection(contactsCacheKey, async () => {
        const contactsQuery =
          activeClientKeys.length > 0
            ? query(collection(db, 'contacts'), where('clientId', 'in', activeClientKeys))
            : collection(db, 'contacts');
        const allC = await getDocsSmart<Contact>(contactsQuery, contactsCacheKey, { ttlMs: FS_TTL_LISTS });
        if (!cancelled) {
          setAllContacts((prev) => mergeClientScopedList(prev, allC, activeClientKeys));
          setMatrizDeDatos((prev) => mergeClientScopedList(prev, allC, activeClientKeys));
        }
      });
    }

    if (!isClient && ['landing'].includes(activeTab)) {
      const leadsCacheKey = activeClientKeys.length > 0 ? `leads_client_${clientScopeId}` : 'leads_all_bounded';
      ensureCollection(leadsCacheKey, async () => {
        const leadsQuery =
          activeClientKeys.length > 0
            ? query(collection(db, 'leads'), where('clientId', 'in', activeClientKeys), limit(250))
            : query(collection(db, 'leads'), limit(300));
        const docs = await getDocsSmart<LandingLead>(leadsQuery, leadsCacheKey, { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) {
          setAllLeads((prev) =>
            activeClientKeys.length > 0 ? mergeClientScopedList(prev, docs, activeClientKeys) : docs
          );
        }
      });
    }

    // Lazy-load full users directory only in modules/modals that render or assign team members
    const needsUsersDirectory =
      ['prioridades', 'calendar', 'publicador', 'filmmaker', 'users', 'brand'].includes(activeTab) ||
      (activeTab === 'finance' && financeUnlocked) ||
      Boolean(selectedContent);
    if (needsUsersDirectory) {
      const usersScopeKey = activeTab === 'users' ? 'users_manage' : 'users_dir';
      const usersTtl = activeTab === 'users' ? FS_TTL_SHORT : FS_TTL_STATIC;
      if (activeTab === 'users' || !loadedModulesRef.current.has('users_manage')) {
        ensureCollection(usersScopeKey, async () => {
          const dbUsers = await getDocsSmart<User>(collection(db, 'users'), 'users', { ttlMs: usersTtl });
          if (!cancelled && dbUsers.length > 0) {
            setAllUsers(dbUsers);
            const refreshedSelf = dbUsers.find((u) => u.id === currentUser.id);
            if (refreshedSelf) {
              setCurrentUser((prev) => ({
                ...refreshedSelf,
                role: (refreshedSelf.email || '').toLowerCase().trim() === PRIMARY_ADMIN_EMAIL ? 'admin' : refreshedSelf.role
              }));
            }
          }
        });
      }
    }

    // Lazy-load custom roles & full client directory only when visiting Equipo y Roles / Administración
    if (activeTab === 'users') {
      ensureCollection('roles', async () => {
        const rolesList = await getDocsSmart<CustomRole>(collection(db, 'roles'), 'roles', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) setAllRoles(rolesList);
      });
    }

    if (!isAdmin && !isDirector && (activeTab === 'users' || activeTab === 'admin')) {
      ensureCollection('clients_full_manage', async () => {
        const fullClients = await getDocsSmart<Client>(collection(db, 'clients'), 'clients', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled && fullClients.length > 0) setAllClients(fullClients);
      });
    }

    return () => { cancelled = true; };
  }, [isAuthenticated, currentUser.id, isDataLoaded, areReferenceClientsLoaded, isClient, isAdmin, isDirector, clients, activeClientId, selectedClientObj, activeTab, financeUnlocked, activeQuarter, Boolean(selectedContent), Boolean(selectedTask), syncNonce]);

  useEffect(() => {
    const handlePopState = () => {
      const anyModalOpen = !!(
        selectedContent || deleteConfirmation || deleteSprintConfirmation || 
        addingToWeek || isFeedbackModalOpen || isClientPickerOpen || 
        isTemplateModalOpen || isRankingModalOpen || isImportModalOpen || isSelectingQuickAccess
      );

      if (anyModalOpen) {
        setSelectedContent(null);
        setDeleteConfirmation(null);
        setDeleteSprintConfirmation(null);
        setAddingToWeek(null);
        setIsFeedbackModalOpen(false);
        setIsClientPickerOpen(false);
        setIsTemplateModalOpen(false);
        setIsRankingModalOpen(false);
        setIsImportModalOpen(false);
        setIsSelectingQuickAccess(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    selectedContent, deleteConfirmation, deleteSprintConfirmation, addingToWeek,
    isFeedbackModalOpen, isClientPickerOpen, isTemplateModalOpen,
    isRankingModalOpen, isImportModalOpen, isSelectingQuickAccess
  ]);

  // Clear pending section route once authenticated and data is ready
  useEffect(() => {
    if (!isAuthenticated || !isDataLoaded || loading) return;
    if (pendingSectionTab) {
      sessionStorage.removeItem('pending_deep_link_tab');
      setPendingSectionTab(null);
    }
  }, [isAuthenticated, isDataLoaded, loading, pendingSectionTab]);

  // Sync browser URL with the active sidebar section (/Calendario, /Prioridades, etc.)
  useEffect(() => {
    if (!isAuthenticated || !isDataLoaded || loading || isPublicLanding) return;
    if (selectedContent || pendingCardId) return;

    const desiredPath = getPathForModule(activeTab);
    const currentPath = window.location.pathname;

    if (currentPath !== desiredPath) {
      if (isPopStateTabChangeRef.current) {
        isPopStateTabChangeRef.current = false;
        return;
      }
      const isInitialSettlement =
        prevSyncedTabRef.current === null ||
        currentPath === '/' ||
        currentPath === '/login';

      if (isInitialSettlement) {
        window.history.replaceState({ tab: activeTab }, '', desiredPath);
      } else {
        window.history.pushState({ tab: activeTab }, '', desiredPath);
      }
    } else {
      isPopStateTabChangeRef.current = false;
    }
    prevSyncedTabRef.current = activeTab;
  }, [activeTab, isAuthenticated, isDataLoaded, loading, isPublicLanding, selectedContent, pendingCardId]);

  // Sync URL with the active content card (/tarjeta/:id) and restore module path on close
  useEffect(() => {
    if (!isAuthenticated) return;
    const currentId = selectedContent?.id || null;
    const prevId = prevSelectedContentIdRef.current;

    if (currentId && currentId !== prevId) {
      if (extractCardIdFromLocation() !== currentId) {
        window.history.pushState(
          { modal: true, cardId: currentId, tab: activeTab },
          '',
          `/tarjeta/${encodeURIComponent(currentId)}`
        );
      }
    } else if (!currentId && prevId) {
      if (extractCardIdFromLocation()) {
        window.history.replaceState({ tab: activeTab }, '', getPathForModule(activeTab));
      }
    }
    prevSelectedContentIdRef.current = currentId;
  }, [selectedContent?.id, isAuthenticated, activeTab]);

  useEffect(() => {
    const otherModalOpen = !!(
      deleteConfirmation || deleteSprintConfirmation || 
      addingToWeek || isFeedbackModalOpen || isClientPickerOpen || 
      isTemplateModalOpen || isRankingModalOpen || isImportModalOpen || isSelectingQuickAccess
    );

    if (otherModalOpen) {
      window.history.pushState({ modal: true }, "");
    }
  }, [
    !!deleteConfirmation, !!deleteSprintConfirmation, !!addingToWeek,
    isFeedbackModalOpen, isClientPickerOpen, isTemplateModalOpen,
    isRankingModalOpen, isImportModalOpen, isSelectingQuickAccess
  ]);


  useEffect(() => {
    localStorage.setItem('activeClientId', activeClientId || '');
    localStorage.setItem('activeQuarter', activeQuarter);
    localStorage.setItem('activeTab', activeTab);
    setProductionFormatFilter('all');
  }, [activeClientId, activeQuarter, activeTab]);

  useEffect(() => {
    // Detect Firebase Auth Action Codes (Password Reset)
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');

    if (mode === 'resetPassword' && oobCode) {
      setResetPasswordCode(oobCode);
      setIsLoginModalOpen(true);
    }
  }, []);

  // Sync sprints when client or quarter changes
  useEffect(() => {
    if (!activeClientId) return;

    if (activeClientId === 'all') {
      const allActiveCamps = campaigns.filter(c => matchesCampaignQuarter(c, activeQuarter));
      const combinedSprints: CalendarSprint[] = [];
      allActiveCamps.forEach(camp => {
        (camp.sprints || []).forEach(sprint => {
          const cObj = clients.find(c => c.id === camp.clientId) || allClients.find(c => c.id === camp.clientId);
          const cName = cObj?.fantasyName || cObj?.name || 'Cliente';
          combinedSprints.push({
            ...sprint,
            id: `${camp.clientId}_${sprint.id}`,
            name: `${cName} - ${sprint.name}`
          });
        });
      });
      setSprints(combinedSprints);
    } else {
      const clientCamps = campaigns
        .filter(c => matchesCampaignClient(c, activeClientId, allClients, selectedClientObj) && matchesCampaignQuarter(c, activeQuarter));
      const allMatchingSprints = clientCamps.flatMap(c => c.sprints || []);

      if (clientCamps.length > 0) {
        console.log(`Loading ${allMatchingSprints.length} sprints across ${clientCamps.length} campaign docs for client ${activeClientId} (${activeQuarter})`);
      } else if (campaigns.length > 0) {
        console.warn(`No campaign found for client ${activeClientId} in ${activeQuarter}, total campaigns in memory: ${campaigns.length}`);
      }

      setSprints(deduplicateSprintsList(allMatchingSprints));
    }
  }, [campaigns, activeClientId, activeQuarter, clients, allClients, selectedClientObj]);

  // --- AUTO-BACKUP SYSTEM ---
  const sprintsRef = React.useRef(sprints);
  const activeClientIdRef = React.useRef(activeClientId);
  const activeQuarterRef = React.useRef(activeQuarter);
  const lastSeenBackupScopeRef = React.useRef<string>('');
  const lastSeenBackupFingerprintRef = React.useRef<string>('');
  const dirtyBackupFingerprintsRef = React.useRef<Map<string, string>>(new Map());
  const lastBackedUpFingerprintsRef = React.useRef<Map<string, string>>(new Map());

  useEffect(() => {
    activeClientIdRef.current = activeClientId;
    activeQuarterRef.current = activeQuarter;
  }, [activeClientId, activeQuarter]);

  useEffect(() => {
    sprintsRef.current = sprints;
    if (!activeClientId || sprints.length === 0) return;

    const scopeKey = `${activeClientId}::${activeQuarter}`;
    const fingerprint = JSON.stringify(sprints);

    if (lastSeenBackupScopeRef.current === scopeKey) {
      if (lastSeenBackupFingerprintRef.current !== fingerprint) {
        dirtyBackupFingerprintsRef.current.set(scopeKey, fingerprint);
      }
    } else {
      lastSeenBackupScopeRef.current = scopeKey;
    }
    lastSeenBackupFingerprintRef.current = fingerprint;
  }, [sprints, activeClientId, activeQuarter]);

  // Only runs every 30 minutes, strictly for admin users, and skips no-op writes when nothing changed
  useEffect(() => {
    if (!isAuthenticated || currentUser.role !== 'admin' || sprints.length === 0) return;

    const performBackup = async () => {
      const currentSprints = sprintsRef.current;
      const cid = activeClientIdRef.current;
      const q = activeQuarterRef.current;
      if (!currentSprints || currentSprints.length === 0 || !cid) return;

      const scopeKey = `${cid}::${q}`;
      const dirtyFingerprint = dirtyBackupFingerprintsRef.current.get(scopeKey);
      if (!dirtyFingerprint) return;

      const currentFingerprint = JSON.stringify(currentSprints);
      if (lastBackedUpFingerprintsRef.current.get(scopeKey) === currentFingerprint) {
        dirtyBackupFingerprintsRef.current.delete(scopeKey);
        return;
      }

      try {
        const payload = cleanObject({
          data: currentSprints,
          clientId: cid || undefined,
          quarter: q,
          updatedAt: new Date().toISOString(),
          backupBy: currentUser.email || 'system'
        });
        await setDoc(doc(db, 'backups', 'latest_calendar_backup'), payload);
        if (cid && cid !== 'all') {
          await setDoc(doc(db, 'backups', `cal_${cid}_${q}`), payload);
        }
        lastBackedUpFingerprintsRef.current.set(scopeKey, currentFingerprint);
        dirtyBackupFingerprintsRef.current.delete(scopeKey);
      } catch (error) {
        if (!(error instanceof Error && (error.message.includes('quota') || error.message.includes('resource-exhausted')))) {
          console.error('❌ Error en copia de seguridad:', error);
        }
      }
    };

    const interval = setInterval(performBackup, 30 * 60 * 1000);

    return () => {
      clearInterval(interval);
    };
  }, [isAuthenticated, currentUser.email, currentUser.role, sprints.length]);

  // --- 3. HELPER FUNCTIONS ---
  const isModuleAllowed = useCallback((module: AppModule) => {
    if (!currentUser?.id) return false;
    const normalizedRole = normalizeUserRole(currentUser.role);
    if (normalizedRole === 'admin' || (currentUser.email || '').toLowerCase().trim() === 'administracion@estudiocoach.com') return true;
    
    // 1. Direct custom per-user permissions override role defaults when configured
    if (Array.isArray(currentUser.allowedModules) && currentUser.allowedModules.length > 0) {
      if (module === 'property_landings') {
        return currentUser.allowedModules.includes('property_landings') || currentUser.allowedModules.includes('landing');
      }
      return currentUser.allowedModules.includes(module);
    }

    // 2. Check custom dynamic roles (excluding built-in role IDs unless explicitly defined)
    const rawRoleLower = (currentUser.role || '').trim().toLowerCase();
    const customRole = allRoles.find(
      r =>
        r.id === currentUser.role ||
        r.id.toLowerCase() === normalizedRole.toLowerCase() ||
        r.id.toLowerCase() === rawRoleLower ||
        (r.name && r.name.toLowerCase() === rawRoleLower)
    );
    if (customRole) {
      if (module === 'property_landings') {
        return customRole.permissions.includes('property_landings') || customRole.permissions.includes('landing');
      }
      return customRole.permissions.includes(module);
    }

    // 3. Fallback to rolePermissions (with normalized role key & safe default fallback)
    const rolePerms =
      rolePermissions[normalizedRole] ||
      rolePermissions[currentUser.role] ||
      DEFAULT_ROLE_PERMISSIONS[normalizedRole] ||
      [];
    if (module === 'property_landings') {
      return rolePerms.includes('property_landings') || rolePerms.includes('landing');
    }
    return rolePerms.includes(module);
  }, [currentUser, allRoles, rolePermissions, normalizeUserRole]);

  // Resolve and open shared card deep-links (/tarjeta/:id or ?card=:id) once authenticated and campaigns are loaded
  useEffect(() => {
    if (!isAuthenticated || !currentUser.id || !isDataLoaded || !areCampaignsLoaded || !pendingCardId) return;
    let cancelled = false;

    const findInCampaigns = (list: Campaign[]) => {
      for (const camp of list) {
        for (const sprint of camp.sprints || []) {
          for (const week of sprint.weeks || []) {
            const found = (week.contents || []).find((c) => c.id === pendingCardId);
            if (found) {
              return { camp, content: found };
            }
          }
        }
      }
      return null;
    };

    const resolveAndOpenCard = async () => {
      let match = findInCampaigns(allCampaigns);

      // If not found in cached campaigns, do a one-time fresh Firestore fetch in case the card was created recently
      if (!match && !deepLinkRefreshedIdsRef.current.has(pendingCardId)) {
        deepLinkRefreshedIdsRef.current.add(pendingCardId);
        try {
          let q: any = collection(db, 'campaigns');
          let cacheKey = 'campaigns_all';
          if (!isAdmin && !isDirector) {
            const allowedKeys = Array.from(
              new Set(
                clients
                  .flatMap((c) => [c.id, c.name, c.fantasyName])
                  .filter((v): v is string => Boolean(v && String(v).trim()))
                  .map((v) => String(v).trim())
              )
            );
            if (allowedKeys.length === 0) {
              q = null;
            } else if (allowedKeys.length <= 10) {
              q = query(collection(db, 'campaigns'), where('clientId', 'in', allowedKeys));
              cacheKey = `campaigns_scoped_${currentUser.id}`;
            }
          }
          if (q) {
            invalidateFsCache('campaigns');
            const freshDocs = await getDocsSmart<Campaign>(q, cacheKey, { forceRefresh: true, ttlMs: FS_TTL_MEDIUM });
            if (!cancelled) {
              loadedModulesRef.current.add(`campaign_scope_${cacheKey}`);
              setAllCampaigns((prev) => {
                if (cacheKey === 'campaigns_all') return freshDocs;
                const byId = new Map<string, Campaign>();
                prev.forEach((c) => byId.set(c.id, c));
                freshDocs.forEach((c) => byId.set(c.id, c));
                return Array.from(byId.values());
              });
              match = findInCampaigns(freshDocs);
            }
          }
        } catch (err) {
          console.warn('Error refreshing campaigns for card deep-link:', err);
        }
      }

      if (cancelled) return;

      if (!match) {
        toast.error('No se encontró la tarjeta solicitada o no tienes permisos para verla.');
        sessionStorage.removeItem('pending_deep_link_card_id');
        setPendingCardId(null);
        if (extractCardIdFromLocation()) {
          window.history.replaceState({}, '', '/');
        }
        return;
      }

      const { camp, content } = match;
      const resolvedClient = resolveClientForCampaign(camp, allClients);
      const targetClientId = resolvedClient?.id || camp.clientId;

      if (!isAdmin && !isDirector) {
        const hasAccess = clients.some((cl) => matchesCampaignClient(camp, cl.id, clients, cl));
        if (!hasAccess) {
          toast.error('No tienes acceso a la cuenta de esta tarjeta.');
          sessionStorage.removeItem('pending_deep_link_card_id');
          setPendingCardId(null);
          if (extractCardIdFromLocation()) {
            window.history.replaceState({}, '', '/');
          }
          return;
        }
      }

      if (targetClientId) {
        setActiveClientId(targetClientId);
      }
      const targetQuarter = resolveCampaignQuarter(camp);
      if (targetQuarter) {
        setActiveQuarter(targetQuarter);
      }
      if (!isModuleAllowed(activeTab)) {
        const fallbackTab: AppModule = isClient ? 'cliente' : 'calendar';
        if (isModuleAllowed(fallbackTab)) {
          setActiveTab(fallbackTab);
        }
      }

      prevSelectedContentIdRef.current = content.id;
      setSelectedContent(content);
      if (extractCardIdFromLocation() !== content.id) {
        window.history.replaceState({ modal: true, cardId: content.id }, '', `/tarjeta/${encodeURIComponent(content.id)}`);
      }
      sessionStorage.removeItem('pending_deep_link_card_id');
      setPendingCardId(null);
    };

    resolveAndOpenCard();
    return () => { cancelled = true; };
  }, [isAuthenticated, currentUser.id, isDataLoaded, areCampaignsLoaded, pendingCardId, allCampaigns, allClients, clients, isAdmin, isDirector, isClient, activeTab, isModuleAllowed]);

  const isFormatVisibleForUser = useCallback((format: ContentFormat) => {
    // Si estamos en módulos específicos, filtramos por formato obligatoriamente (incluso para admins)
    if (activeTab === 'editor') return ['Reel', 'TikTok', 'YouTube'].includes(format);
    if (activeTab === 'diseno') return ['Carrusel', 'Foto', 'Reel'].includes(format);

    // Comportamiento por defecto para otras pestañas (como calendario global) para roles directivos
    if (isAdmin || isDirector || isPublisher || isClient) return true;
    
    const role = currentUser.role.toLowerCase();
    
    if (role === 'designer') {
      return ['Carrusel', 'Foto', 'Reel'].includes(format);
    }
    
    if (role === 'editor') {
      return ['Reel', 'TikTok', 'YouTube'].includes(format);
    }
    
    return true;
  }, [activeTab, isAdmin, isDirector, isPublisher, isClient, currentUser.role]);

  const visibleSprints = useMemo(() => {
    if (!sprints) return [];
    
    // Si es Admin/Director/Socio y está en el calendario, ve TODO (otherwise apply filters)
    let filteredSprints = sprints;
    if (!(activeTab === 'calendar' && (isAdmin || isDirector || isPublisher || isClient))) {
      filteredSprints = sprints.map(sprint => ({
        ...sprint,
        weeks: sprint.weeks.map(week => ({
          ...week,
          contents: week.contents.filter(content => isFormatVisibleForUser(content.format))
        }))
      }));
    }

    // Filter by calendarSearchQuery if active
    if (calendarSearchQuery.trim()) {
      const query = calendarSearchQuery.toLowerCase();
      filteredSprints = filteredSprints.map(sprint => ({
        ...sprint,
        weeks: sprint.weeks.map(week => ({
          ...week,
          contents: (week.contents || []).filter(content => 
            (content.title || '').toLowerCase().includes(query)
          )
        }))
      })).filter(sprint => 
        // Keep sprint if it has any matching content, or if its own name matches the search
        sprint.name.toLowerCase().includes(query) ||
        sprint.weeks.some(week => (week.contents || []).length > 0)
      );
    }

    return orderSprintsByCompletion(filteredSprints);
  }, [sprints, activeTab, isAdmin, isDirector, isPublisher, isClient, isFormatVisibleForUser, calendarSearchQuery]);

  const allClientSprints = useMemo(() => {
    const relevantCampaigns = (activeClientId === 'all' || !activeClientId)
      ? campaigns.filter(c => matchesCampaignQuarter(c, activeQuarter))
      : campaigns.filter(c => matchesCampaignClient(c, activeClientId, allClients, selectedClientObj) && matchesCampaignQuarter(c, activeQuarter));

    return deduplicateSprintsList((relevantCampaigns || []).flatMap(c => c?.sprints || []));
  }, [campaigns, activeClientId, activeQuarter, allClients, selectedClientObj]);

  const handleAddRole = async (role: CustomRole) => {
    try {
      await setDoc(doc(db, 'roles', role.id), role);
      invalidateFsCache('roles');
      setAllRoles(prev => [...prev.filter(r => r.id !== role.id), role]);
      toast.success(`Rol "${role.name}" creado con éxito`);
    } catch (error) {
      console.error('Error adding role:', error);
      toast.error('Error al crear el rol');
    }
  };

  const handleDeleteRole = async (roleId: string) => {
    try {
      await deleteDoc(doc(db, 'roles', roleId));
      invalidateFsCache('roles');
      setAllRoles(prev => prev.filter(r => r.id !== roleId));
      toast.success('Rol eliminado');
    } catch (error) {
      console.error('Error deleting role:', error);
      toast.error('Error al eliminar el rol');
    }
  };

  const handleUpdateRole = async (role: CustomRole) => {
    try {
      await setDoc(doc(db, 'roles', role.id), role, { merge: true });
      invalidateFsCache('roles');
      setAllRoles(prev => prev.map(r => r.id === role.id ? { ...r, ...role } : r));
      toast.success('Rol actualizado');
    } catch (error) {
      console.error('Error updating role:', error);
      toast.error('Error al actualizar el rol');
    }
  };

  const handleUpdateRolePermissions = async (role: UserRole, modules: AppModule[]): Promise<void> => {
    // 1. Update state locally immediately
    setRolePermissions(prev => ({
      ...prev,
      [role]: modules
    }));
    
    // 2. Persist to Firestore with a slightly safer approach
    try {
      const { setDoc, doc, getDoc } = await import('firebase/firestore');
      const settingsRef = doc(db, 'settings', 'rolePermissions');
      
      const snap = await getDoc(settingsRef);
      const currentData = snap.exists() ? snap.data() : {};
      
      await setDoc(settingsRef, {
        ...currentData,
        [role]: modules,
        _schemaVersion: 2
      });
      invalidateFsCache('settings_rolePermissions');
    } catch (error) {
      console.error('Error al actualizar permisos:', error);
      toast.error('Error de permisos en el servidor. Verifique su rol administrativo.');
      throw error;
    }
  };

  const handleAddTask = async (task: Task) => {
    setAllTasks(prev => [task, ...prev]);
    await setDoc(doc(db, 'tasks', task.id), task);
    invalidateFsCache('tasks');
    toast.success("Datos guardados correctamente");
  };

  const handleUpdateTask = async (task: Task) => {
    setAllTasks(prev => prev.map(t => t.id === task.id ? task : t));
    await setDoc(doc(db, 'tasks', task.id), task, { merge: true });
    invalidateFsCache('tasks');
    toast.success("Datos guardados correctamente");
  };

  const handleUpdateTasks = async (tasksToUpdate: Task[]) => {
    if (tasksToUpdate.length === 0) return;
    const map = new Map(tasksToUpdate.map(t => [t.id, t]));
    setAllTasks(prev => prev.map(t => map.get(t.id) || t));
    const batch = writeBatch(db);
    tasksToUpdate.forEach(t => {
      batch.set(doc(db, 'tasks', t.id), t, { merge: true });
    });
    await batch.commit();
    invalidateFsCache('tasks');
    toast.success("Tareas actualizadas correctamente");
  };

  const handleAddMinute = async (minute: MeetingMinute) => {
    setAllMinutes(prev => [...prev, minute]);
    await setDoc(doc(db, 'minutes', minute.id), minute);
    invalidateFsCache('minutes');
    toast.success("Datos guardados correctamente");
  };

  const handleUpdateMinute = async (minute: MeetingMinute) => {
    setAllMinutes(prev => prev.map(m => m.id === minute.id ? minute : m));
    await setDoc(doc(db, 'minutes', minute.id), minute);
    invalidateFsCache('minutes');
    toast.success("Datos guardados correctamente");
  };

  const handleDeleteTask = async (id: string) => {
    setAllTasks(prev => prev.filter(t => t.id !== id));
    await deleteDoc(doc(db, 'tasks', id));
    invalidateFsCache('tasks');
  };

  const handleDeleteTasks = async (ids: string[]) => {
    setAllTasks(prev => prev.filter(t => !ids.includes(t.id)));
    const batch = writeBatch(db);
    ids.forEach(id => {
      batch.delete(doc(db, 'tasks', id));
    });
    await batch.commit();
    invalidateFsCache('tasks');
  };

  const handleLogin = async (email: string, password: string) => {
    setLoginError('');
    setIsAuthChecking(true);
    const normalizedEmail = email.toLowerCase().trim();
    try {
      let cred;
      try {
        cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
      } catch (signInErr: any) {
        const shouldAttemptProvision =
          signInErr?.code === 'auth/user-not-found' ||
          signInErr?.code === 'auth/invalid-credential' ||
          signInErr?.message?.includes('user-not-found') ||
          signInErr?.message?.includes('INVALID_LOGIN_CREDENTIALS') ||
          normalizedEmail === PRIMARY_ADMIN_EMAIL;

        if (shouldAttemptProvision) {
          let isAuthorizedToCreateAuth = normalizedEmail === PRIMARY_ADMIN_EMAIL;
          if (!isAuthorizedToCreateAuth) {
            const [preSnap, anyUserSnap] = await Promise.all([
              getDocs(query(collection(db, 'users'), where('email', '==', normalizedEmail), limit(1))),
              getDocsFromServer(query(collection(db, 'users'), limit(1))).catch(() => null)
            ]);
            isAuthorizedToCreateAuth = !preSnap.empty || (!!anyUserSnap && anyUserSnap.empty);
          }

          if (!isAuthorizedToCreateAuth) {
            throw new Error('Tu cuenta no ha sido autorizada por el administrador.');
          }

          try {
            cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
          } catch (signUpErr: any) {
            if (signUpErr?.code === 'auth/email-already-in-use') {
              throw new Error('Contraseña incorrecta. Por favor, verifica tus datos de acceso.');
            }
            throw signUpErr;
          }
        } else {
          throw signInErr;
        }
      }

      if (!cred || !cred.user) throw new Error('No se pudo establecer la sesión.');

      const resolvedUser = await resolveAuthUserDocument(cred.user, normalizedEmail.split('@')[0]);
      if (resolvedUser) {
        setCurrentUser(resolvedUser);
        setLoginError('');
      }
    } catch (err: any) {
      console.error('Login Error:', err);
      setLoginError(err?.message || 'Error al iniciar sesión');
      setIsAuthChecking(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoginError('');
    try {
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/calendar.events');
      const result = await signInWithPopup(auth, provider);

      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        localStorage.setItem('google_calendar_token', credential.accessToken);
      }

      const resolvedUser = await resolveAuthUserDocument(result.user, result.user.displayName || undefined);
      if (resolvedUser) {
        setCurrentUser(resolvedUser);
        setLoginError('');
      }
    } catch (err: any) {
      console.error(err);
      setLoginError(err?.message || 'Error al iniciar sesión con Google.');
    }
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem('activeClientId');
      localStorage.removeItem('activeTab');
      sessionStorage.removeItem('pending_deep_link_card_id');
      sessionStorage.removeItem('pending_deep_link_tab');
      setPendingCardId(null);
      setPendingSectionTab(null);
      setSelectedContent(null);
      prevSyncedTabRef.current = null;
      if (window.location.pathname !== '/') {
        window.history.replaceState({}, '', '/');
      }
      clearAllFsCaches();
      setActiveClientId(null);
      await signOut(auth);
    } catch (err) {
      console.error(err);
    }
  };

  const syncCampaignSprints = async (nextSprints: CalendarSprint[]) => {
    if (!activeClientId || activeClientId === 'all') return;
    if (!campaignsSnapshotReadyRef.current) {
      toast.info("Sincronizando campañas desde el servidor, intenta en un segundo.");
      return;
    }

    const cleanedSprints = deduplicateSprintsList(nextSprints);
    setSprints(cleanedSprints);

    const canonicalClientId = selectedClientObj?.id || activeClientId;
    const deterministicId = `campaign_${canonicalClientId}_${activeQuarter.replace(/\s+/g, '_')}`;

    // Find existing campaign docs for this client & quarter so legacy docs aren't shadowed or orphaned
    const matchingExistingDocs = allCampaigns.filter(
      c => matchesCampaignClient(c, canonicalClientId, allClients, selectedClientObj) && matchesCampaignQuarter(c, activeQuarter)
    );
    const mergedExisting = mergeDuplicateCampaigns(matchingExistingDocs, allClients)[0];
    const targetDocId = mergedExisting?.id || deterministicId;

    const campaignData: Campaign = {
      id: targetDocId,
      clientId: canonicalClientId,
      name: mergedExisting?.name || `Campaña ${activeQuarter}`,
      quarter: activeQuarter,
      ...(mergedExisting?.dailyMetrics ? { dailyMetrics: mergedExisting.dailyMetrics } : {}),
      sprints: cleanedSprints
    };

    setAllCampaigns(prev => {
      const targetIds = new Set(matchingExistingDocs.map(d => d.id));
      targetIds.add(targetDocId);
      const updated = prev.map(c => targetIds.has(c.id) ? { ...c, clientId: canonicalClientId, quarter: activeQuarter, sprints: cleanedSprints } : c);
      if (!prev.some(c => c.id === targetDocId)) {
        updated.push(campaignData);
      }
      return updated;
    });

    try {
      const prevSprintsCount = mergedExisting?.sprints?.length || 0;
      if (isAdmin && prevSprintsCount > 0 && cleanedSprints.length < prevSprintsCount) {
        await setDoc(
          doc(db, 'backups', `pre_sync_${canonicalClientId}_${activeQuarter}`),
          cleanObject({
            clientId: canonicalClientId,
            quarter: activeQuarter,
            data: mergedExisting!.sprints,
            updatedAt: new Date().toISOString(),
            backupBy: currentUser.email || 'auto_guard'
          })
        ).catch(() => {});
      }

      await setDoc(doc(db, 'campaigns', targetDocId), cleanObject(campaignData), { merge: true });
      // Keep any duplicate docs for this exact client+quarter in sync so deletions don't resurrect stale items
      const secondaryDocs = matchingExistingDocs.filter(d => d.id !== targetDocId);
      for (const secDoc of secondaryDocs) {
        await updateDoc(doc(db, 'campaigns', secDoc.id), cleanObject({
          clientId: canonicalClientId,
          quarter: activeQuarter,
          sprints: cleanedSprints
        })).catch(() => {});
      }
      invalidateFsCache('campaigns');
      toast.success("Datos guardados correctamente");
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `campaigns/${targetDocId}`);
      toast.error("Error al guardar los datos de la campaña");
    }
  };

  const handleImportCalendar = async (jsonToImport?: Record<string, unknown>[]) => {
    if (!jsonToImport || !activeClientId) return;
    if (activeClientId === 'all') {
      toast.error('Por favor, selecciona un cliente específico antes de importar. No se puede importar en la vista general.');
      return;
    }

    setIsImporting(true);
    const data = parseCalendarFallback(jsonToImport);

    if (data && data.sprints) {
      const processedSprints: CalendarSprint[] = data.sprints.map((s: CalendarSprint) => ({
        ...s,
        id: Math.random().toString(36).substr(2, 9),
        weeks: (s.weeks || []).map((w: CalendarWeek) => ({
          ...w,
          contents: (w.contents || []).map((c: CalendarContent) => ({
            ...c,
            id: Math.random().toString(36).substr(2, 9),
            status: c.status || 'Pendiente',
            createdAt: new Date().toLocaleDateString()
          }))
        }))
      }));

      syncCampaignSprints(processedSprints);
      setIsImportModalOpen(false);
    } else {
      toast.info("No se pudo procesar el formato, incluso con el fallback.");
    }
    setIsImporting(false);
  };

  const handleDownloadTemplate = async () => {
    await downloadCalendarTemplate();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsImporting(true);
      const jsonObjects = await parseCalendarExcelFile(file);
      handleImportCalendar(jsonObjects);
    } catch (error) {
      console.error('Error parsing file:', error);
      toast.error('Error al leer el archivo Excel/CSV.');
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  const handleFollowerInteraction = async (username: string, type: InteractionType) => {
    if (!activeClientId || activeClientId === 'all') {
      toast.error('Por favor selecciona una empresa específica primero.');
      return;
    }
    const scoreMap: Record<InteractionType, number> = {
      storyView: 1,
      storyReaction: 2,
      comment: 5,
      dm: 10,
      engagement: 5,
      phoneShare: 30,
      responded_welcome: 10,
      service_inquiry: 20,
      started_following: 1,
      no_follow: -1
    };

    const points = scoreMap[type] ?? 0;
    const cleanUsername = username.trim().replace(/^@/, '');
    if (!cleanUsername) return;

    const existing = allFollowers.find(f => f.username.toLowerCase() === cleanUsername.toLowerCase() && f.clientId === activeClientId);
    
    const timestampStr = new Date().toISOString();
    const interactionId = Math.random().toString(36).substring(2, 10);

    if (existing) {
      const newInteraction: Interaction = {
        id: interactionId,
        followerId: existing.id,
        type,
        timestamp: timestampStr,
        score: points
      };
      const updatedFollower: Follower = {
        ...existing,
        totalScore: existing.totalScore + points,
        lastInteractionDate: timestampStr,
        history: [...(existing.history || []), newInteraction]
      };
      setAllFollowers(prev => prev.map(f => f.id === existing.id ? updatedFollower : f));
      await setDoc(doc(db, 'followers', existing.id), updatedFollower, { merge: true });
      invalidateFsCache('followers');
      toast.success("Datos guardados correctamente");
    } else {
      const followerId = Math.random().toString(36).substring(2, 12);
      const newInteraction: Interaction = {
        id: interactionId,
        followerId,
        type,
        timestamp: timestampStr,
        score: points
      };
      const newFollower: Follower = {
        id: followerId,
        clientId: activeClientId,
        username: cleanUsername,
        totalScore: points,
        lastInteractionDate: timestampStr,
        history: [newInteraction]
      };
      setAllFollowers(prev => [newFollower, ...prev]);
      await setDoc(doc(db, 'followers', followerId), newFollower);
      invalidateFsCache('followers');
      toast.success("Datos guardados correctamente");
    }
  };

  const handleDeleteFollower = async (followerId: string) => {
    if (!window.confirm("¿Seguro que deseas eliminar este usuario y todo su historial de interacción?")) return;
    setAllFollowers(prev => prev.filter(f => f.id !== followerId));
    await deleteDoc(doc(db, 'followers', followerId));
    invalidateFsCache('followers');
  };

  const handleAddOrganicFollows = async (items: Omit<OrganicFollow, 'id' | 'clientId'>[]) => {
    if (!activeClientId || activeClientId === 'all') {
      toast.error('Por favor selecciona una empresa específica primero.');
      return;
    }

    const additions: Record<string, number> = {};
    const newFollowDocs: OrganicFollow[] = [];
    for (const item of items) {
      const key = `${item.month}_${item.week}`;
      additions[key] = (additions[key] || 0) + 1;
      const id = Math.random().toString(36).substring(2, 12);
      const fullItem = {
        id,
        clientId: activeClientId,
        ...item
      } as OrganicFollow;
      newFollowDocs.push(fullItem);
    }

    setAllOrganicFollows(prev => [...newFollowDocs, ...prev]);

    for (let i = 0; i < newFollowDocs.length; i += 400) {
      const batch = writeBatch(db);
      newFollowDocs.slice(i, i + 400).forEach(item => {
        batch.set(doc(db, 'organic_follows', item.id), item);
      });
      await batch.commit();
    }
    invalidateFsCache('organic_follows');

    for (const [key, count] of Object.entries(additions)) {
      const [month, weekStr] = key.split('_');
      const week = parseInt(weekStr, 10);
      const previousCount = allOrganicFollows.filter(o =>
        o.clientId === activeClientId &&
        o.month === month &&
        o.week === week
      ).length;
      const updatedCount = previousCount + count;

      if (previousCount < 25 && updatedCount >= 25) {
        await createAndNotify({
          title: 'Objetivo de CM Alcanzado',
          body: `El CM ha cumplido el objetivo de seguir a 25 personas en la semana ${week} de ${month}`,
          type: 'comentario',
          roles: ['client', 'director'],
          clientId: activeClientId || undefined,
          authorId: currentUser?.id,
        });
        toast.success(`¡Objetivo semanal cumplido para ${month} Semana ${week}!`);
      }
    }
  };

  const handleDeleteOrganicFollow = async (id: string) => {
    setAllOrganicFollows(prev => prev.filter(o => o.id !== id));
    await deleteDoc(doc(db, 'organic_follows', id));
    invalidateFsCache('organic_follows');
  };

  const handleUpdateOrganicFollowStatus = async (id: string, status: OrganicFollow['status']) => {
    setAllOrganicFollows(prev => prev.map(o => o.id === id ? { ...o, status } : o));
    await updateDoc(doc(db, 'organic_follows', id), { status });
    invalidateFsCache('organic_follows');
    toast.success("Actualizado correctamente");
  };

  const handleUpdateOrganicFollowTrash = async (id: string, isTrash: boolean) => {
    setAllOrganicFollows(prev => prev.map(o => o.id === id ? { ...o, isTrash } : o));
    await updateDoc(doc(db, 'organic_follows', id), { isTrash });
    invalidateFsCache('organic_follows');
    toast.success("Actualizado correctamente");
  };

  const handleAddContact = async (contact: Contact) => {
    let finalClientId = activeClientId;
                    
    // If no active client selected, and user is a client, use their first assigned client
    if (!finalClientId && isClient && currentUser.assignedClientIds && currentUser.assignedClientIds.length > 0) {
      finalClientId = currentUser.assignedClientIds[0];
    }
    
    // If still no client, check if there's only one client the user has access to
    if (!finalClientId) {
      const myClients = allClients.filter(c => belongsToAnyClient(c.id, allClients));
      if (myClients.length === 1) {
        finalClientId = myClients[0].id;
      }
    }

    if (!finalClientId) {
      const firstAllowed = allClients.find(c => belongsToAnyClient(c.id, allClients));
      if (firstAllowed) finalClientId = firstAllowed.id;
    }

    const contactWithAuth = { 
      ...contact, 
      clientId: finalClientId || '', 
      quarter: activeQuarter,
      createdAt: new Date().toISOString()
    };
    
    setAllContacts(prev => [contactWithAuth, ...prev]);
    setMatrizDeDatos(prev => [contactWithAuth, ...prev]);
    
    await setDoc(doc(db, 'contacts', contactWithAuth.id), contactWithAuth);
    invalidateFsCache('contacts');
    toast.success("Datos guardados correctamente");
    
    if (!activeClientId && finalClientId) {
      setActiveClientId(finalClientId);
    }
  };

  const handleAddFromMatriz = async (contactId: string) => {
    const currentQuarterContacts = contacts.filter(c => c.clientId === activeClientId && c.quarter === activeQuarter);
    if (currentQuarterContacts.length >= 450) {
      toast.error("Límite de 450 contactos alcanzado.");
      return;
    }
    const contact = matrizDeDatos.find(c => c.id === contactId);
    if (contact && !contacts.find(c => c.id === contactId && c.quarter === activeQuarter)) {
      const updatedContact = { ...contact, quarter: activeQuarter };
      setAllContacts(prev => [updatedContact, ...prev]);
      await setDoc(doc(db, 'contacts', contactId), updatedContact, { merge: true });
      invalidateFsCache('contacts');
      toast.success("Datos guardados correctamente");
    }
  };

  const handleImportBulkContacts = async (newContacts: Contact[]) => {
    const currentQuarterContacts = contacts.filter(c => c.clientId === activeClientId && c.quarter === activeQuarter);
    const availableSpace = 450 - currentQuarterContacts.length;
    
    const processedContacts = newContacts.map(c => ({ ...c, clientId: activeClientId || '', quarter: activeQuarter }));
    const contactsToCRM = availableSpace > 0 ? processedContacts.slice(0, availableSpace) : [];
    
    if (contactsToCRM.length > 0) {
      setAllContacts(prev => [...contactsToCRM, ...prev]);
    }
    setMatrizDeDatos(prev => [...processedContacts, ...prev]);
    
    for (let i = 0; i < processedContacts.length; i += 400) {
      const batch = writeBatch(db);
      processedContacts.slice(i, i + 400).forEach(c => {
        batch.set(doc(db, 'contacts', c.id), c);
      });
      await batch.commit();
    }
    invalidateFsCache('contacts');
    
    const message = availableSpace <= 0 
      ? "Límite excedido. Los contactos se guardaron solo en la Matriz de Datos."
      : newContacts.length > availableSpace 
        ? `Se agregaron ${contactsToCRM.length} contactos al CRM y ${newContacts.length} a la Matriz de Datos.`
        : `Se agregaron ${newContacts.length} contactos exitosamente.`;
    toast.info(message);
  };

  const handleUpdateContact = async (c: Contact, silent?: boolean) => {
    const oldContact = allContacts.find(o => o.id === c.id);
    const noteAdded = !silent && (c.notes?.length || 0) > (oldContact?.notes?.length || 0);

    setAllContacts(prev => prev.map(old => old.id === c.id ? c : old));
    setMatrizDeDatos(prev => prev.map(old => old.id === c.id ? c : old));
    await setDoc(doc(db, 'contacts', c.id), c, { merge: true });
    invalidateFsCache('contacts');
    toast.success("Datos guardados correctamente");

    if (noteAdded) {
      await createAndNotify({
        title: 'Novedades en CRM',
        body: `Se ha agregado una nota al contacto ${c.name}`,
        type: 'comentario',
        roles: ['client', 'director'],
        clientId: c.clientId,
        authorId: currentUser?.id,
      });
      toast.info(`Notificación enviada por nueva nota en ${c.name}`);
    }
  };

  const handleDeleteContact = async (id: string) => {
    setAllContacts(prev => prev.filter(c => id !== c.id));
    setMatrizDeDatos(prev => prev.filter(c => id !== c.id));
    await deleteDoc(doc(db, 'contacts', id));
    invalidateFsCache('contacts');
  };

  const handleDeleteMultipleContacts = async (ids: string[]) => {
    setAllContacts(prev => prev.filter(c => !ids.includes(c.id)));
    setMatrizDeDatos(prev => prev.filter(c => !ids.includes(c.id)));
    for (let i = 0; i < ids.length; i += 400) {
      const batch = writeBatch(db);
      ids.slice(i, i + 400).forEach(id => {
        batch.delete(doc(db, 'contacts', id));
      });
      await batch.commit();
    }
    invalidateFsCache('contacts');
  };

  const handleNotifyBulkNotes = async (count: number) => {
    await createAndNotify({
      title: 'Actualización Masiva de CRM',
      body: `Se han agregado notas a un grupo de ${count} contactos`,
      type: 'comentario',
      roles: ['client', 'director'],
      clientId: activeClientId || undefined,
      authorId: currentUser?.id,
    });
    toast.success('Notificación masiva enviada correctamente');
  };

  const handleAddShooting = async (shooting: Shooting) => {
    try {
      setAllShootings(prev => [shooting, ...prev.filter(s => s.id !== shooting.id)]);
      await setDoc(doc(db, 'shootings', shooting.id), shooting);
      invalidateFsCache('shootings');
      toast.success("Datos guardados correctamente");
    } catch (err) {
      console.error("Error adding shooting:", err);
    }
  };

  const handleUpdateShooting = async (shooting: Shooting) => {
    try {
      setAllShootings(prev => prev.map(s => s.id === shooting.id ? shooting : s));
      await setDoc(doc(db, 'shootings', shooting.id), shooting);
      invalidateFsCache('shootings');
      toast.success("Datos guardados correctamente");
    } catch (err) {
      console.error("Error updating shooting:", err);
    }
  };

  const handleAddService = async (service: Partial<FinancialService>) => {
    try {
      const id = doc(collection(db, 'services')).id;
      const newService = {
        ...service,
        id,
        projections: service.projections || { Q1: 0, Q2: 0, Q3: 0, Q4: 0 }
      } as FinancialService;
      setAllServices(prev => [newService, ...prev]);
      await setDoc(doc(db, 'services', id), newService);
      invalidateFsCache('services');
      toast.success('Servicio añadido al tarifario');
    } catch (err) {
      console.error("Error adding service:", err);
    }
  };

  const handleUpdateService = async (service: FinancialService) => {
    try {
      setAllServices(prev => prev.map(s => s.id === service.id ? service : s));
      await setDoc(doc(db, 'services', service.id), service);
      invalidateFsCache('services');
      toast.success('Servicio actualizado exitosamente');
    } catch (err) {
      console.error("Error updating service:", err);
    }
  };

  const handleDeleteService = async (id: string) => {
    try {
      setAllServices(prev => prev.filter(s => s.id !== id));
      await deleteDoc(doc(db, 'services', id));
      invalidateFsCache('services');
      toast.success('Servicio eliminado exitosamente');
    } catch (err) {
      console.error("Error deleting service:", err);
    }
  };

  const handleAddElementValue = async (element: Partial<ElementValue>) => {
    try {
      const id = doc(collection(db, 'element_values')).id;
      const newElement = {
        ...element,
        id,
      } as ElementValue;
      setAllElementValues(prev => [newElement, ...prev]);
      await setDoc(doc(db, 'element_values', id), newElement);
      invalidateFsCache('element_values');
      toast.success('Valor de elemento añadido');
    } catch (err) {
      console.error("Error adding element value:", err);
    }
  };

  const handleUpdateElement = async (element: ElementValue) => {
    try {
      setAllElementValues(prev => prev.map(e => e.id === element.id ? element : e));
      await setDoc(doc(db, 'element_values', element.id), element);
      invalidateFsCache('element_values');
      toast.success('Valor de elemento actualizado');
    } catch (err) {
      console.error("Error updating element value:", err);
    }
  };

  const handleDeleteElementValue = async (id: string) => {
    try {
      setAllElementValues(prev => prev.filter(e => e.id !== id));
      await deleteDoc(doc(db, 'element_values', id));
      invalidateFsCache('element_values');
      toast.success('Elemento eliminado del tarifario');
    } catch (err) {
      console.error("Error deleting element value:", err);
    }
  };

  const handleAddAgreement = async (agreement: Partial<ClientAgreement>) => {
    try {
      const id = doc(collection(db, 'agreements')).id;
      const newAgreement = {
        ...agreement,
        id,
      } as ClientAgreement;
      setAllAgreements(prev => [newAgreement, ...prev]);
      await setDoc(doc(db, 'agreements', id), newAgreement);
      invalidateFsCache('agreements');
      toast.success('Nuevo acuerdo registrado');
    } catch (err) {
      console.error("Error adding agreement:", err);
    }
  };

  const handleUpdateAgreement = async (agreement: ClientAgreement) => {
    try {
      setAllAgreements(prev => prev.map(a => a.id === agreement.id ? agreement : a));
      await setDoc(doc(db, 'agreements', agreement.id), agreement);
      invalidateFsCache('agreements');
      toast.success('Acuerdo actualizado');
    } catch (err) {
      console.error("Error updating agreement:", err);
    }
  };

  const handleUpdateOutput = async (output: TeamOutput) => {
    try {
      setAllOutputs(prev => {
        const exists = prev.some(o => o.id === output.id);
        return exists ? prev.map(o => o.id === output.id ? output : o) : [output, ...prev];
      });
      await setDoc(doc(db, 'team_output', output.id), output);
      invalidateFsCache('team_output');
      toast.success('Registro de producción actualizado');
    } catch (err) {
      console.error("Error updating output:", err);
    }
  };

  const handleApprovePayout = async (payout: TeamPayout) => {
    try {
      const updated = { ...payout, isApproved: true };
      setAllPayouts(prev => {
        const exists = prev.some(p => p.id === payout.id);
        return exists ? prev.map(p => p.id === payout.id ? updated : p) : [updated, ...prev];
      });
      await setDoc(doc(db, 'payouts', payout.id), updated);
      invalidateFsCache('payouts');
      toast.success('Liquidación aprobada');
    } catch (err) {
      console.error("Error approving payout:", err);
    }
  };

  const handleDeleteShooting = async (id: string) => {
    try {
      setAllShootings(prev => prev.map(s => s.id === id ? { ...s, isArchived: true } : s));
      await setDoc(doc(db, 'shootings', id), { isArchived: true }, { merge: true });
      invalidateFsCache('shootings');
      toast.success("Datos guardados correctamente");

      const shooting = allShootings.find(s => s.id === id);
      if (shooting && shooting.contentIds.length > 0) {
        const updatesMap: Record<string, Partial<CalendarContent>> = {};
        for (const contentId of shooting.contentIds) {
          updatesMap[contentId] = {
            shootingId: '',
            shootingDate: '',
            shootingLocation: ''
          };
        }
        await updateMultipleContentFields(updatesMap);
      }
    } catch (err) {
      console.error("Error deleting shooting:", err);
    }
  };

  const updateContentMetrics = (contentId: string, metrics: ContentMetrics) => {
    updateContentField(contentId, 'metrics', metrics);
  };

  const updateContentField = (contentId: string, field: keyof CalendarContent, value: CalendarContent[keyof CalendarContent] | string | number | boolean | null) => {
    updateContentFields(contentId, { [field]: value } as Partial<CalendarContent>);
  };

  const updateStoriesForSprint = (sprintId: string, stories: StoryItem[], status?: 'Draft' | 'Sent' | 'Approved' | 'Review') => {
    const nextSprints = sprints.map(s => {
      if (s.id !== sprintId) return s;
      return {
        ...s,
        storyProposals: stories,
        storiesStatus: status || s.storiesStatus
      };
    });
    syncCampaignSprints(nextSprints);
  };

  const updateContentFields = async (contentId: string, updates: Partial<CalendarContent>) => {
    const nowIso = new Date().toISOString();
    let updatedContentForModal: CalendarContent | undefined;
    let foundInSprints = false;

    const applyUpdateToContent = (c: CalendarContent, notifClientId?: string | null, shouldTriggerSideEffects: boolean = false): CalendarContent => {
      const updatedHistory = [...(c.statusHistory || [])];
      if (updates.status && updates.status !== c.status) {
        updatedHistory.push({
          status: updates.status,
          timestamp: nowIso
        });

        if (shouldTriggerSideEffects) {
          const notification = getNotificationForStatusChange(c, c.status || 'Pendiente', updates.status);
          if (notification) {
            void createAndNotify({
              ...notification,
              clientId: notifClientId || activeClientId || undefined,
              target: c.id,
              isContent: true,
              authorId: currentUser?.id,
            });
          }

          if (currentUser) {
            logCalendarActivity(
              'STATUS_CHANGE',
              'content',
              c.id,
              c.title,
              { oldValue: c.status || 'Pendiente', newValue: updates.status },
              currentUser.id,
              currentUser.name,
              notifClientId || (activeClientId !== 'all' ? (activeClientId || undefined) : c.memberId)
            );
          }
        }
      } else if (shouldTriggerSideEffects && currentUser && updates.propertyId && updates.propertyId !== c.propertyId) {
        logCalendarActivity(
          'ASSOCIATE_CONTENT',
          'property',
          updates.propertyId,
          c.title,
          { note: 'Pieza de contenido asociada a la propiedad' },
          currentUser.id,
          currentUser.name,
          notifClientId || (activeClientId !== 'all' ? (activeClientId || undefined) : undefined)
        );
      }

      return {
        ...c,
        ...updates,
        statusHistory: updatedHistory
      };
    };

    // 1. Update local `sprints` only if `contentId` is inside `sprints`
    let triggeredSideEffects = false;
    const nextSprints = sprints.map(s => ({
      ...s,
      weeks: (s.weeks || []).map(w => ({
        ...w,
        contents: (w.contents || []).map(c => {
          if (c.id === contentId) {
            foundInSprints = true;
            const shouldTrigger = !triggeredSideEffects;
            triggeredSideEffects = true;
            const nextItem = applyUpdateToContent(c, selectedClientObj?.id || activeClientId, shouldTrigger);
            updatedContentForModal = nextItem;
            return nextItem;
          }
          return c;
        })
      }))
    }));

    if (foundInSprints) {
      setSprints(nextSprints);
    }

    // 2. Locate ALL campaigns in memory that actually own `contentId`
    const poolToSearch = allCampaigns.length > 0 ? allCampaigns : campaigns;
    const updatedCampaignsToPersist: Campaign[] = [];

    poolToSearch.forEach(camp => {
      let hasContent = false;
      const nextCampSprints = (camp.sprints || []).map(s => ({
        ...s,
        weeks: (s.weeks || []).map(w => ({
          ...w,
          contents: (w.contents || []).map(c => {
            if (c.id !== contentId) return c;
            hasContent = true;
            const shouldTrigger = !triggeredSideEffects;
            triggeredSideEffects = true;
            const nextItem = applyUpdateToContent(c, getCanonicalCampaignClientId(camp, allClients) || camp.clientId, shouldTrigger);
            updatedContentForModal = updatedContentForModal || nextItem;
            return nextItem;
          })
        }))
      }));

      if (hasContent) {
        updatedCampaignsToPersist.push({
          ...camp,
          quarter: resolveCampaignQuarter(camp) || camp.quarter,
          sprints: nextCampSprints
        });
      }
    });

    if (selectedContent?.id === contentId && updatedContentForModal) {
      setSelectedContent(updatedContentForModal);
    }

    if (updatedCampaignsToPersist.length > 0) {
      const updatedMap = new Map(updatedCampaignsToPersist.map(c => [c.id, c]));
      setAllCampaigns(prev => prev.map(camp => updatedMap.get(camp.id) || camp));

      for (const updatedCamp of updatedCampaignsToPersist) {
        try {
          await setDoc(doc(db, 'campaigns', updatedCamp.id), cleanObject(updatedCamp), { merge: true });
          invalidateFsCache('campaigns');
          toast.success("Datos guardados correctamente");
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `campaigns/${updatedCamp.id}`);
        }
      }
    } else if (foundInSprints && activeClientId !== 'all') {
      // Fallback only if content existed solely in optimistic `sprints` state
      await syncCampaignSprints(nextSprints);
    }

    // 3. FINANCIAL SYNC: Only write to team_output when a billing-relevant field actually changed
    const finalContentState =
      updatedContentForModal ||
      (nextSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])).find(c => c.id === contentId);

    if (finalContentState && finalContentState.memberId) {
      const existingOutput = allOutputs.find(o => o.contentId === contentId);

      const elementVal = allElementValues.find(ev => ev.id === finalContentState.elementValueId);
      const teamPayment = elementVal ? elementVal.value : (existingOutput?.finalTeamPayment || 0);
      const nextStatus: TeamOutput['status'] =
        finalContentState.status === 'Crudo' || finalContentState.status === 'Aprobado' || finalContentState.status === 'Publicado'
          ? 'Hecho'
          : 'Pendiente';
      const nextCompletionDate = finalContentState.publishDate || finalContentState.deliveryDate || existingOutput?.completionDate || new Date().toLocaleDateString();

      const hasChanged =
        !existingOutput ||
        existingOutput.memberId !== finalContentState.memberId ||
        existingOutput.status !== nextStatus ||
        existingOutput.finalTeamPayment !== teamPayment ||
        existingOutput.completionDate !== nextCompletionDate;

      if (hasChanged) {
        const targetCamp = updatedCampaignsToPersist[0] || poolToSearch.find(camp =>
          (camp.sprints || []).some(s => (s.weeks || []).some(w => (w.contents || []).some(c => c.id === contentId)))
        );

        const updatedOutput: TeamOutput = existingOutput ? {
          ...existingOutput,
          memberId: finalContentState.memberId,
          status: nextStatus,
          finalTeamPayment: teamPayment,
          completionDate: nextCompletionDate
        } : {
          id: `out-${contentId}`,
          contentId: contentId,
          memberId: finalContentState.memberId,
          clientId: targetCamp?.clientId || '',
          serviceId: '',
          status: nextStatus,
          finalTeamPayment: teamPayment,
          completionDate: nextCompletionDate
        };

        try {
          setAllOutputs(prev => {
            const exists = prev.some(o => o.id === updatedOutput.id);
            return exists ? prev.map(o => o.id === updatedOutput.id ? updatedOutput : o) : [updatedOutput, ...prev];
          });
          await setDoc(doc(db, 'team_output', updatedOutput.id), updatedOutput);
          invalidateFsCache('team_output');
        } catch (err) {
          console.error("Error syncing output:", err);
        }
      }
    }
  };

  const updateMultipleContentFields = async (updatesMap: Record<string, Partial<CalendarContent>>) => {
    const updateKeys = Object.keys(updatesMap);
    if (updateKeys.length === 0) return;

    // 1. Update ONLY affected campaigns directly in allCampaigns & Firestore
    const poolToSearch = allCampaigns.length > 0 ? allCampaigns : campaigns;
    const affectedCampaigns: Campaign[] = [];

    poolToSearch.forEach(camp => {
      let campHasUpdates = false;
      const nextCampSprints = (camp.sprints || []).map(s => ({
        ...s,
        weeks: (s.weeks || []).map(w => ({
          ...w,
          contents: (w.contents || []).map(c => {
            if (updatesMap[c.id]) {
              campHasUpdates = true;
              return { ...c, ...updatesMap[c.id] };
            }
            return c;
          })
        }))
      }));

      if (campHasUpdates) {
        affectedCampaigns.push({
          ...camp,
          quarter: resolveCampaignQuarter(camp) || camp.quarter,
          sprints: nextCampSprints
        });
      }
    });

    if (affectedCampaigns.length > 0) {
      const updatedMap = new Map(affectedCampaigns.map(c => [c.id, c]));
      setAllCampaigns(prev => prev.map(camp => updatedMap.get(camp.id) || camp));
    }

    if (selectedContent && updatesMap[selectedContent.id]) {
      setSelectedContent({ ...selectedContent, ...updatesMap[selectedContent.id] });
    }

    // Update current `sprints` view ONLY if any sprint content matched
    let foundInCurrentSprints = false;
    const nextSprints = sprints.map(s => ({
      ...s,
      weeks: (s.weeks || []).map(w => ({
        ...w,
        contents: (w.contents || []).map(c => {
          if (updatesMap[c.id]) {
            foundInCurrentSprints = true;
            return { ...c, ...updatesMap[c.id] };
          }
          return c;
        })
      }))
    }));

    if (foundInCurrentSprints) {
      setSprints(nextSprints);
    }

    if (affectedCampaigns.length > 0) {
      for (const updatedCamp of affectedCampaigns) {
        try {
          await setDoc(doc(db, 'campaigns', updatedCamp.id), cleanObject(updatedCamp), { merge: true });
          invalidateFsCache('campaigns');
          toast.success("Datos guardados correctamente");
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `campaigns/${updatedCamp.id}`);
        }
      }
    } else if (foundInCurrentSprints && activeClientId !== 'all') {
      await syncCampaignSprints(nextSprints);
    }
  };

  const deleteContent = () => {
    if (!deleteConfirmation) return;
    const { sprintId, weekNumber, contentId } = deleteConfirmation;
    
    const nextSprints = sprints.map(s => {
      if (s.id !== sprintId) return s;
      return {
        ...s,
        weeks: s.weeks.map(w => {
          if (w.weekNumber !== weekNumber) return w;
          return {
            ...w,
            contents: w.contents.filter(c => c.id !== contentId)
          };
        })
      };
    });

    syncCampaignSprints(nextSprints);
    setDeleteConfirmation(null);
  };

  const updateSprintField = (sprintId: string, field: 'name' | 'goal' | 'startDate' | 'endDate' | 'status', value: string) => {
    const mapped = sprints.map(s => s.id === sprintId ? { ...s, [field]: value } : s);
    const nextSprints = field === 'status' ? orderSprintsByCompletion(mapped) : mapped;
    syncCampaignSprints(nextSprints);
  };

  const deleteSprint = () => {
    if (!deleteSprintConfirmation) return;
    const nextSprints = sprints.filter(s => s.id !== deleteSprintConfirmation);
    syncCampaignSprints(nextSprints);
    setDeleteSprintConfirmation(null);
  };

  const handleAddContentFromProperty = (propertyId: string, title: string, format: ContentFormat) => {
    if (visibleSprints.length === 0) {
      toast.error('No hay campañas activas para este trimestre.');
      return;
    }
    const sprintId = visibleSprints[0].id;
    if (visibleSprints[0].weeks.length === 0) {
      toast.error('La campaña no tiene semanas configuradas.');
      return;
    }
    const weekNumber = visibleSprints[0].weeks[0].weekNumber;

    const defaultChecklist: ContentChecklistItem[] = [
      { id: 'script', label: 'Guion redactado', completed: false },
      { id: 'shooting', label: 'Grabación/Recursos', completed: false },
      { id: 'editing', label: 'Edición/Montaje', completed: false },
      { id: 'assets', label: 'Portada y Piezas Gráficas', completed: false },
      { id: 'caption', label: 'Copy y Hashtags', completed: false },
      { id: 'approval', label: 'Aprobación Final', completed: false }
    ];

    const newContent: CalendarContent = {
      id: Math.random().toString(36).substr(2, 9),
      title,
      format,
      status: 'Pendiente',
      propertyId,
      createdAt: new Date().toISOString(),
      statusHistory: [
        { status: 'Pendiente', timestamp: new Date().toISOString() }
      ],
      contentChecklist: defaultChecklist,
      comments: [
        {
          id: 'init-' + Math.random().toString(36).substr(2, 5),
          author: 'Sistema',
          role: 'admin',
          text: `📅 Tarjeta creada el ${new Date().toLocaleDateString()} a las ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          timestamp: new Date().toISOString(),
          isResolved: true
        }
      ]
    };

    const nextSprints = sprints.map(s => {
      if (s.id !== sprintId) return s;
      return {
        ...s,
        weeks: s.weeks.map(w => {
          if (w.weekNumber !== weekNumber) return w;
          return {
            ...w,
            contents: [...w.contents, newContent]
          };
        })
      };
    });

    if (currentUser) {
      logCalendarActivity(
        'CREATE', 
        'content', 
        newContent.id, 
        newContent.title, 
        { 
          format: newContent.format,
          propertyId
        },
        currentUser.id,
        currentUser.name,
        activeClientId || ''
      );
    }
    
    syncCampaignSprints(nextSprints);
    toast.success('Contenido creado y vinculado a la propiedad');
  };

  const addContent = (title: string, format: ContentFormat) => {
    if (!addingToWeek || !title) return;
    const { sprintId, weekNumber } = addingToWeek;
    
    const defaultChecklist: ContentChecklistItem[] = [
      { id: 'script', label: 'Guion redactado', completed: false },
      { id: 'shooting', label: 'Grabación/Recursos', completed: false },
      { id: 'editing', label: 'Edición/Montaje', completed: false },
      { id: 'assets', label: 'Portada y Piezas Gráficas', completed: false },
      { id: 'caption', label: 'Copy y Hashtags', completed: false },
      { id: 'approval', label: 'Aprobación Final', completed: false }
    ];

    const newContent: CalendarContent = {
      id: Math.random().toString(36).substr(2, 9),
      title,
      format,
      status: 'Pendiente',
      createdAt: new Date().toISOString(),
      statusHistory: [
        { status: 'Pendiente', timestamp: new Date().toISOString() }
      ],
      contentChecklist: defaultChecklist,
      comments: [
        {
          id: 'init-' + Math.random().toString(36).substr(2, 5),
          author: 'Sistema',
          role: 'admin',
          text: `📅 Tarjeta creada el ${new Date().toLocaleDateString()} a las ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          timestamp: new Date().toISOString(),
          isResolved: true
        }
      ]
    };

    const nextSprints = sprints.map(s => {
      if (s.id !== sprintId) return s;
      return {
        ...s,
        weeks: s.weeks.map(w => {
          if (w.weekNumber !== weekNumber) return w;
          return {
            ...w,
            contents: [...w.contents, newContent]
          };
        })
      };
    });

    if (currentUser) {
      logCalendarActivity(
        'CREATE', 
        'content', 
        newContent.id, 
        newContent.title, 
        { newValue: newContent }, 
        currentUser.id, 
        currentUser.name,
        activeClientId !== 'all' ? (activeClientId || undefined) : undefined
      );
    }

    syncCampaignSprints(nextSprints);
    setAddingToWeek(null);
  };

  const approveContent = (contentId: string) => {
    updateContentField(contentId, 'status', 'Aprobado');
  };

  const markAsPublished = (contentId: string) => {
    updateContentFields(contentId, {
      status: 'Publicado',
      publishDate: new Date().toISOString(),
      metrics: {
        views: 0,
        likes: 0,
        shares: 0,
        clicks: 0,
        interactions: 0
      }
    });
  };

  const handleUpdateContentDate = (contentId: string, newDate: string) => {
    updateContentField(contentId, 'publishDate', newDate);
  };

  const deleteProperty = async (id: string) => {
    setAllProperties(prev => prev.filter(p => p.id !== id));
    await deleteDoc(doc(db, 'properties', id));
    invalidateFsCache('properties');
  };

  const addComment = async (text: string) => {
    if (!selectedContent || !text.trim()) return;
    
    const isDirectorOnly = currentUserRole === 'director' && !isAdmin;
    const role = isAdmin ? 'admin' : (isDirectorOnly ? 'director' : (isDesigner ? 'designer' : (isClient ? 'client' : 'editor')));
    const author = (currentUser?.name && currentUser.name.trim() !== 'Cargando...') 
      ? currentUser.name 
      : (isAdmin ? 'Admin' : (isDirectorOnly ? 'Director' : (isDesigner ? 'Diseñador' : (isClient ? 'Cliente' : 'Editor'))));

    const newComment: ContentComment = {
      id: Math.random().toString(36).substr(2, 9),
      author,
      role: role as UserRole,
      text,
      timestamp: new Date().toISOString(),
      isResolved: false
    };

    const updatedComments = [...(selectedContent.comments || []), newComment];
    
    const updates: Partial<CalendarContent> = { comments: updatedComments };
    if (isClient) {
      updates.status = 'Modificando';
      updates.feedbackNotes = text;
      updates.feedbackResolved = false;
    }
    
    updateContentFields(selectedContent.id, updates);

    try {
      await createAndNotify({
        title: `Nuevo comentario en ${selectedContent.title}`,
        body: `${author}: "${text}"`,
        type: 'comment',
        clientId: activeClientId || undefined,
        target: selectedContent.id,
        authorId: currentUser?.id,
      });
    } catch (e) {
      console.warn("Could not create notification for new comment:", e);
    }
  };

  const resolveComment = (commentId: string) => {
    if (!selectedContent) return;
    const updatedComments = (selectedContent.comments || []).map(c => 
      c.id === commentId ? { ...c, isResolved: true } : c
    );
    updateContentField(selectedContent.id, 'comments', updatedComments);
  };

  const handleToggleResolveComment = async (campaignId: string, contentId: string, commentId: string, isResolved: boolean) => {
    try {
      const campaign = allCampaigns.find(c => c.id === campaignId) || campaigns.find(c => c.id === campaignId);
      if (!campaign) {
        toast.error("No se encontró la campaña asociada a este comentario.");
        return;
      }

      const updatedSprints = (campaign.sprints || []).map(sprint => ({
        ...sprint,
        weeks: (sprint.weeks || []).map(week => ({
          ...week,
          contents: (week.contents || []).map(content => {
            if (content.id !== contentId) return content;

            const updatedComments = (content.comments || []).map(c => 
              c.id === commentId ? { ...c, isResolved } : c
            );
            const updatedFeedbackHistory = (content.feedbackHistory || []).map(c => 
              c.id === commentId ? { ...c, isResolved } : c
            );

            let feedbackResolved = content.feedbackResolved;
            if (commentId.includes('note')) {
              feedbackResolved = isResolved;
            }

            return {
              ...content,
              comments: updatedComments,
              feedbackHistory: updatedFeedbackHistory,
              feedbackResolved
            };
          })
        }))
      }));

      await updateDoc(doc(db, 'campaigns', campaign.id), {
        sprints: updatedSprints
      });
      invalidateFsCache('campaigns');

      setAllCampaigns(prev => prev.map(c => c.id === campaign.id ? { ...c, sprints: updatedSprints } : c));
      if (matchesCampaignClient(campaign, activeClientId, allClients, selectedClientObj) && matchesCampaignQuarter(campaign, activeQuarter)) {
        setSprints(updatedSprints);
      }

      toast.success(isResolved ? "Comentario marcado como resuelto" : "Comentario reabierto (pendiente)");
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `campaigns/${campaignId}`);
      toast.error("Error al actualizar estado del comentario");
    }
  };

  const handleResolveAllComments = async (campaignIds?: string[]) => {
    try {
      const targetList = allCampaigns.length > 0 ? allCampaigns : campaigns;
      const filtered = targetList.filter(camp => {
        if (campaignIds && campaignIds.length > 0) {
          return campaignIds.includes(camp.id);
        }
        if (activeClientId && activeClientId !== 'all') {
          const matches = camp.clientId === activeClientId ||
                          (selectedClientObj?.name && camp.clientId?.toLowerCase() === selectedClientObj.name.toLowerCase()) ||
                          (selectedClientObj?.fantasyName && camp.clientId?.toLowerCase() === selectedClientObj.fantasyName.toLowerCase());
          if (!matches) return false;
        }
        if (activeQuarter && camp.quarter && camp.quarter !== activeQuarter) return false;
        return true;
      });

      const updatedCampaignsMap = new Map<string, any>();

      for (const campaign of filtered) {
        let hasChanges = false;
        const updatedSprints = (campaign.sprints || []).map(sprint => ({
          ...sprint,
          weeks: (sprint.weeks || []).map(week => ({
            ...week,
            contents: (week.contents || []).map(content => {
              let contentChanged = false;
              const updatedComments = (content.comments || []).map(c => {
                if (!c.isResolved) { contentChanged = true; return { ...c, isResolved: true }; }
                return c;
              });
              const updatedFeedback = (content.feedbackHistory || []).map(c => {
                if (!c.isResolved) { contentChanged = true; return { ...c, isResolved: true }; }
                return c;
              });
              let feedbackResolved = content.feedbackResolved;
              if (content.feedbackNotes && !feedbackResolved) {
                feedbackResolved = true;
                contentChanged = true;
              }
              if (contentChanged) {
                hasChanges = true;
                return {
                  ...content,
                  comments: updatedComments,
                  feedbackHistory: updatedFeedback,
                  feedbackResolved: true
                };
              }
              return content;
            })
          }))
        }));

        if (hasChanges) {
          updatedCampaignsMap.set(campaign.id, updatedSprints);
          try {
            await updateDoc(doc(db, 'campaigns', campaign.id), {
              sprints: updatedSprints
            });
          } catch (e) {
            console.warn(`Could not save campaign ${campaign.id}:`, e);
          }
        }
      }

      if (updatedCampaignsMap.size > 0) {
        invalidateFsCache('campaigns');
        setAllCampaigns(prev => prev.map(c => {
          const updatedSprints = updatedCampaignsMap.get(c.id);
          return updatedSprints ? { ...c, sprints: updatedSprints } : c;
        }));
        const activeCamp = updatedCampaignsMap.get(activeClientId || '');
        if (activeCamp) {
          setSprints(activeCamp);
        }
      }

      toast.success("Todos los comentarios han sido marcados como resueltos");
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'campaigns');
      toast.error("Error al marcar los comentarios como resueltos");
    }
  };

  const handleResolveAllNotifications = async () => {
    try {
      const targetNotifs = appNotifications.filter(n => isMatchCurrentClient(n.clientId));
      setAppNotifications(prev => prev.map(n => isMatchCurrentClient(n.clientId) ? { ...n, read: true, isResolved: true } : n));
      
      await Promise.allSettled(
        targetNotifs.map(n => 
          updateDoc(doc(db, 'notifications', n.id), { read: true, isResolved: true })
            .catch(err => console.warn(`Could not update notif ${n.id}:`, err))
        )
      );
      toast.success("Todas las notificaciones han sido marcadas como resueltas");
    } catch (err) {
      console.error("Error al resolver todas las notificaciones:", err);
      toast.error("Error al resolver notificaciones");
    }
  };

  const handleResolvePropertyAlert = async (
    propertyId: string,
    alertKind: 'exclusivity_15d' | 'market_15d',
    resolutionKey: string,
    resolved: boolean
  ) => {
    const fieldName =
      alertKind === 'exclusivity_15d'
        ? 'exclusivity15DaysAlertResolvedEnd'
        : 'market15DaysAlertResolvedStart';
    const nextVal = resolved ? resolutionKey : '';

    setAllProperties(prev =>
      prev.map(p => (p.id === propertyId ? { ...p, [fieldName]: nextVal } : p))
    );

    try {
      await updateDoc(doc(db, 'properties', propertyId), { [fieldName]: nextVal });
      invalidateFsCache('properties');
    } catch (err) {
      console.warn('Could not persist property alert resolution:', err);
    }
  };

  const handleAddCommentToCard = async (campaignId: string, contentId: string, text: string, authorName?: string) => {
    try {
      const campaign = allCampaigns.find(c => c.id === campaignId) || campaigns.find(c => c.id === campaignId);
      if (!campaign) return;

      const author = authorName || (currentUser?.name && currentUser.name !== 'Cargando...' ? currentUser.name : 'Usuario');
      const role = currentUser?.role || 'editor';

      const newComm: ContentComment = {
        id: 'comm-' + Math.random().toString(36).substring(2, 9),
        author,
        role: role as any,
        text,
        timestamp: new Date().toISOString(),
        isResolved: false
      };

      let cardTitle = 'Contenido';
      const updatedSprints = (campaign.sprints || []).map(sprint => ({
        ...sprint,
        weeks: (sprint.weeks || []).map(week => ({
          ...week,
          contents: (week.contents || []).map(content => {
            if (content.id !== contentId) return content;
            cardTitle = content.title || cardTitle;
            return {
              ...content,
              comments: [...(content.comments || []), newComm],
              feedbackResolved: false
            };
          })
        }))
      }));

      await updateDoc(doc(db, 'campaigns', campaign.id), {
        sprints: updatedSprints
      });
      invalidateFsCache('campaigns');

      await createAndNotify({
        title: `Respuesta en ${cardTitle}`,
        body: `${author}: "${text}"`,
        type: 'comment',
        clientId: campaign.clientId,
        target: contentId,
        authorId: currentUser?.id,
      });

      setAllCampaigns(prev => prev.map(c => c.id === campaign.id ? { ...c, sprints: updatedSprints } : c));
      if (matchesCampaignClient(campaign, activeClientId, allClients, selectedClientObj) && matchesCampaignQuarter(campaign, activeQuarter)) {
        setSprints(updatedSprints);
      }

      toast.success("Respuesta enviada a la tarjeta");
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `campaigns/${campaignId}`);
      toast.error("Error al enviar la respuesta");
    }
  };

  // Clean up any test comments (Sofia & Santiago) once (persisted across reloads for admins)
  useEffect(() => {
    if (!isAuthenticated || !isAdmin || allCampaigns.length === 0 || cleanedTestCommentsRef.current) return;
    if (localStorage.getItem('ec_cleaned_test_comments_v1') === '1') {
      cleanedTestCommentsRef.current = true;
      return;
    }
    cleanedTestCommentsRef.current = true;
    localStorage.setItem('ec_cleaned_test_comments_v1', '1');

    allCampaigns.forEach(camp => {
      let campHasTest = false;
      const cleanedSprints = (camp.sprints || []).map(sprint => ({
        ...sprint,
        weeks: (sprint.weeks || []).map(week => ({
          ...week,
          contents: (week.contents || []).map(content => {
            const isTest = (c: ContentComment) => {
              const a = (c.author || '').toLowerCase();
              return (a.includes('sofia') || a.includes('sofía') || a.includes('santiago')) && (
                c.id?.includes('sofia') ||
                c.id?.includes('santiago') ||
                c.text?.includes('tipografía en la segunda lámina') ||
                c.text?.includes('corte del Reel, acelerar')
              );
            };

            const filteredComments = (content.comments || []).filter(c => !isTest(c));
            const filteredFeedback = (content.feedbackHistory || []).filter(c => !isTest(c));

            if (
              filteredComments.length !== (content.comments || []).length ||
              filteredFeedback.length !== (content.feedbackHistory || []).length
            ) {
              campHasTest = true;
            }

            return {
              ...content,
              comments: filteredComments,
              feedbackHistory: filteredFeedback
            };
          })
        }))
      }));

      if (campHasTest) {
        updateDoc(doc(db, 'campaigns', camp.id), {
          sprints: cleanedSprints
        }).catch(err => console.warn('Could not clean campaign test comments:', err));
      }
    });

    appNotifications.forEach(notif => {
      const isTestNotif = 
        (notif.body?.includes('Sofía:') || notif.body?.includes('Santiago:')) &&
        (notif.body?.includes('tipografía en la segunda lámina') || notif.body?.includes('corte del Reel'));
      if (isTestNotif) {
        deleteDoc(doc(db, 'notifications', notif.id)).catch(err => console.warn('Could not delete test notif:', err));
      }
    });
  }, [isAuthenticated, isAdmin, allCampaigns.length, appNotifications.length]);



  if (isAuthenticated && (isAuthChecking || !isDataLoaded)) {
    return (
      <div className="fixed inset-0 z-[200] bg-white flex flex-col items-center justify-center p-6 text-center">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-12 rounded-[48px] shadow-2xl space-y-8 max-w-sm w-full"
        >
          <div className="relative w-24 h-24 mx-auto">
             <div className="absolute inset-0 border-4 border-blue-500/10 rounded-full" />
             <div className="absolute inset-0 border-4 border-t-blue-600 rounded-full animate-spin" />
             <div className="absolute inset-0 flex items-center justify-center">
                <Logo className="w-12 h-12" />
             </div>
          </div>
          <div>
            <h2 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tighter mb-2 text-center">Configurando Entorno</h2>
            <p className="text-xs text-[#64748B] font-bold uppercase tracking-widest leading-relaxed">Sincronizando base de datos inmobiliaria y perfiles...</p>
          </div>
          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
             <motion.div 
               initial={{ width: 0 }}
               animate={{ width: "100%" }}
               transition={{ duration: 3, repeat: Infinity }}
               className="h-full bg-blue-600" 
             />
          </div>
        </motion.div>
      </div>
    );
  }

  if (isPublicLanding) {
    if (publicPropertyConfig) {
      return (
        <>
          <Toaster position="bottom-right" richColors />
          <Suspense fallback={<PublicLoaderFallback />}>
            <PropertyShowcase
              property={publicPropertyConfig}
              clientId={publicPropertyConfig.clientId}
              hideCloseButton
              onClose={() => {
                window.location.href = '/';
              }}
            />
          </Suspense>
        </>
      );
    }
    if (publicPillarData) {
      return (
        <>
          <Toaster position="bottom-right" richColors />
          <Suspense fallback={<PublicLoaderFallback />}>
            <NeighborhoodPillarPublicView
              pillar={publicPillarData.pillar}
              properties={publicPillarData.properties}
            />
          </Suspense>
        </>
      );
    }
    if (publicConfig) {
      return (
        <>
          <Toaster position="bottom-right" richColors />
          <Suspense fallback={<PublicLoaderFallback />}>
            <PublicLandingView config={publicConfig} />
          </Suspense>
        </>
      );
    }
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <Logo className="w-24 h-24 mb-6" />
        <h1 className="text-2xl font-black text-slate-800 uppercase italic tracking-tighter">Página no encontrada</h1>
        <p className="text-slate-400 font-medium mt-2">La landing page que buscas no existe o ha sido movida.</p>
        <button 
          onClick={() => window.location.href = '/'}
          className="mt-8 px-8 py-4 bg-[#0F172A] text-white rounded-2xl text-[10px] font-black uppercase tracking-widest"
        >
          Ir al Portal Estudio Coach
        </button>
      </div>
    );
  }

  if (!isAuthenticated) {
    const hasPendingLink = Boolean(pendingCardId) || Boolean(pendingSectionTab);
    const pendingMessage = pendingCardId
      ? 'Inicia sesión con tu cuenta para abrir directamente la tarjeta compartida.'
      : 'Inicia sesión con tu cuenta para acceder directamente a esta sección.';

    if (isDirectLogin || isLoginPage) {
      return (
        <Suspense fallback={<PublicLoaderFallback />}>
          <AuthPortal
            mode="page"
            hasPendingDeepLink={hasPendingLink}
            pendingDeepLinkMessage={pendingMessage}
            loginError={loginError}
            setLoginError={setLoginError}
            resetPasswordCode={resetPasswordCode}
            setResetPasswordCode={setResetPasswordCode}
            onSubmitLogin={handleLogin}
            onGoogleLogin={handleGoogleLogin}
            onExitToWeb={() => {
              sessionStorage.removeItem('pending_deep_link_card_id');
              sessionStorage.removeItem('pending_deep_link_tab');
              setPendingCardId(null);
              setPendingSectionTab(null);
              setIsLoginModalOpen(false);
              setIsDirectLogin(false);
              setIsLoginPage(false);
            }}
          />
        </Suspense>
      );
    }

    return (
      <>
        <Suspense fallback={<PublicLoaderFallback />}>
          <AgencyWebApp
            onLoginClick={() => {
              window.history.pushState(null, '', '/login');
              setIsLoginPage(true);
            }}
          />
        </Suspense>

        <AnimatePresence>
          {isLoginModalOpen && (
            <Suspense fallback={null}>
              <AuthPortal
                mode="modal"
                isOpen={isLoginModalOpen}
                hasPendingDeepLink={hasPendingLink}
                pendingDeepLinkMessage={pendingMessage}
                onClose={() => setIsLoginModalOpen(false)}
                loginError={loginError}
                setLoginError={setLoginError}
                resetPasswordCode={resetPasswordCode}
                setResetPasswordCode={setResetPasswordCode}
                onSubmitLogin={handleLogin}
                onGoogleLogin={handleGoogleLogin}
              />
            </Suspense>
          )}
        </AnimatePresence>
      </>
    );
  }

  if (loading && isAuthenticated) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-[#F8FAFC]">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
          className="w-8 h-8 border-4 border-[#2563EB] border-t-transparent rounded-full"
        />
      </div>
    );
  }

  const handleClientSwitch = (clientId: string) => {
    setActiveClientId(clientId);
    localStorage.setItem('activeClientId', clientId);
  };

  const availableQuickAccessModules: AppModule[] = ([
    'prioridades', 'notifications', 'calendar', 'filmmaker', 'editor', 'diseno',
    'publicador', 'stats', 'community_manager', 'estadisticas_organico', 'cercania',
    'seguimiento_organico', 'landing', 'pixel_guide', 'anuncios',
    'cliente', 'brand', 'properties', 'admin', 'finance', 'users', 'help'
  ] as AppModule[]).filter(m => isModuleAllowed(m));

  const renderQuarterSelector = () => (
    <div className="mb-0 px-1">
      <label className="text-[10px] font-black text-slate-400 uppercase mb-3 block tracking-[0.2em] italic ml-2">Temporal</label>
      <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100/50 rounded-[20px] border border-slate-200/50 backdrop-blur-sm">
        {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => (
          <button
            key={q}
            onClick={() => {
              setActiveQuarter(q);
              sessionStorage.setItem('userSelectedQuarter', 'true');
            }}
            className={`py-2 rounded-[14px] text-[10px] font-black transition-all duration-300 ${
              activeQuarter === q 
                ? 'bg-white text-blue-600 shadow-[0_4px_12px_rgba(0,0,0,0.05)] ring-1 ring-slate-200/50' 
                : 'text-slate-400 hover:text-[#0F172A] hover:bg-white/40'
            }`}
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );

  const getQuickAccessInfo = (module: AppModule): { label: string, icon: React.ReactNode } => {
    switch (module) {
      case 'calendar': return { label: 'Calendario', icon: <Calendar size={20} /> };
      case 'stats': return { label: `Reporte ${activeQuarter}`, icon: <TrendingUp size={18} /> };
      case 'filmmaker': return { label: 'Producciones', icon: <Camera size={18} /> };
      case 'editor': return { label: 'Edición de Video', icon: <MousePointerClick size={18} /> };
      case 'diseno': return { label: 'Diseño Grafico', icon: <Palette size={18} /> };
      case 'publicador': return { label: 'Publicación', icon: <Share2 size={18} /> };
      case 'community_manager': return { label: 'Sobre la audiencia', icon: <Users size={20} /> };
      case 'estadisticas_organico': return { label: 'Estadísticas Orgánico', icon: <LineChart size={20} /> };
      case 'cercania': return { label: 'Cercanía', icon: <Star size={18} /> };
      case 'seguimiento_organico': return { label: 'Seguimiento Orgánico', icon: <Compass size={20} /> };
      case 'landing': return { label: 'Landing Pages', icon: <Sparkles size={18} /> };
      case 'property_landings': return { label: 'Landings Propiedades (SEO)', icon: <Video size={18} /> };
      case 'crm': return { label: 'CRM de Relaciones', icon: <Handshake size={20} /> };
      case 'appointments': return { label: 'Citas y Agenda', icon: <CalendarDays size={20} /> };
      case 'cliente': return { label: 'Plan de MKT', icon: <Rocket size={18} /> };
      case 'brand': return { label: 'ADN de Marca', icon: <Fingerprint size={18} /> };
      case 'properties': return { label: 'Cartera Activa', icon: <Presentation size={18} /> };
      case 'prioridades': return { label: 'Prioridades', icon: <Zap size={20} /> };
      case 'admin': return { label: 'Administración', icon: <LayoutDashboard size={20} /> };
      case 'finance': return { label: 'Contable', icon: <DollarSign size={20} /> };
      case 'users': return { label: 'Equipo y Roles', icon: <Users size={20} /> };
      default: return { label: String(module), icon: <Activity size={20} /> };
    }
  };


  const handleNavSelect = (tab: AppModule) => {
    setActiveTab(tab);
    setIsSidebarOpen(false);
    setIsMobileMenuOpen(false);
  };

  const renderNavContent = () => (
    <>
      <div className="mb-0 px-1">
          <label className="text-[10px] font-black text-slate-400 uppercase mb-3 block tracking-[0.2em] italic ml-2">Mi elección</label>
          <div className="px-1 mb-6">
             <select 
               value={rootView}
               onChange={(e) => {
                 const val = e.target.value as AppModule;
                 setRootView(val);
                 localStorage.setItem('quickAccessTab', val);
                 toast.success(`Vista inicial configurada`);
               }}
               className="w-full bg-slate-100/50 border border-slate-200/50 rounded-[18px] px-4 py-3 text-[10px] font-black uppercase italic outline-none focus:border-blue-500 transition-all cursor-pointer backdrop-blur-sm"
             >
                {isModuleAllowed('prioridades') && <option value="prioridades">Prioridades</option>}
                {isModuleAllowed('cliente') && <option value="cliente">Plan de MKT</option>}
                {isModuleAllowed('calendar') && <option value="calendar">Calendario</option>}
                {isModuleAllowed('properties') && <option value="properties">Cartera Activa</option>}
                {isModuleAllowed('finance') && <option value="finance">Módulo Contable</option>}
             </select>
          </div>
      </div>
      <div className="mb-10 pt-2 opacity-30 grayscale pointer-events-none hidden">
        <div className="flex items-center justify-between mb-4 pl-3 pr-4">
          <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.3em] italic opacity-50 block">Legacy Access</label>
        </div>
      </div>
        <div className="space-y-1">
          {quickAccessTab ? (
            <div className="relative group">
              <NavItem 
                icon={getQuickAccessInfo(quickAccessTab).icon} 
                label={getQuickAccessInfo(quickAccessTab).label} 
                active={activeTab === quickAccessTab}
                href={getPathForModule(quickAccessTab)}
                onPreload={() => preloadModuleChunk(quickAccessTab)}
                onClick={() => handleNavSelect(quickAccessTab)} 
              />
              <button
                onClick={(e) => { e.stopPropagation(); setIsSelectingQuickAccess(true); }}
                className="absolute right-4 top-1/2 -translate-y-1/2 p-1.5 bg-slate-100 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                title="Cambiar acceso rápido"
              >
                <Settings size={14} />
              </button>
            </div>
          ) : (
            <div 
              onClick={() => setIsSelectingQuickAccess(true)}
              className="flex items-center gap-3 px-6 py-3 ml-2 mx-4 rounded-xl border-2 border-dashed border-slate-200 text-slate-400 font-bold text-xs uppercase tracking-widest hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50/50 cursor-pointer transition-all"
            >
              <Plus size={16} /> Configurar Acceso
            </div>
          )}
        </div>

       {(isModuleAllowed('prioridades') || isModuleAllowed('notifications')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Espacio de Trabajo</label>
          <div className="space-y-1">
            {isModuleAllowed('prioridades') && <NavItem icon={<Zap size={20} />} label="Prioridades" active={activeTab === 'prioridades'} href={getPathForModule('prioridades')} onPreload={() => preloadModuleChunk('prioridades')} onClick={() => handleNavSelect('prioridades')} />}
            {isModuleAllowed('notifications') && (
              <NavItem 
                icon={<Bell size={20} />} 
                label="Notificaciones" 
                active={activeTab === 'notifications'}
                href={getPathForModule('notifications')}
                onPreload={() => preloadModuleChunk('notifications')}
                badge={pendingNotificationsBadge > 0 ? pendingNotificationsBadge : undefined}
                onClick={() => handleNavSelect('notifications')} 
              />
            )}
          </div>
      </div>
      )}

      {(isModuleAllowed('calendar') || isModuleAllowed('filmmaker') || isModuleAllowed('editor') || isModuleAllowed('diseno') || isModuleAllowed('publicador') || isModuleAllowed('stats')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Contenido</label>
          <div className="space-y-1">
              {isModuleAllowed('calendar') && <NavItem icon={<Calendar size={20} />} label="Calendario" active={activeTab === 'calendar'} href={getPathForModule('calendar')} onPreload={() => preloadModuleChunk('calendar')} onClick={() => handleNavSelect('calendar')} />}
              {isModuleAllowed('filmmaker') && <NavItem icon={<Camera size={18} />} label="Producciones" active={activeTab === 'filmmaker'} href={getPathForModule('filmmaker')} onPreload={() => preloadModuleChunk('filmmaker')} onClick={() => handleNavSelect('filmmaker')} />}
              {isModuleAllowed('editor') && <NavItem icon={<MousePointerClick size={18} />} label="Edición de Video" active={activeTab === 'editor'} href={getPathForModule('editor')} onPreload={() => preloadModuleChunk('editor')} onClick={() => handleNavSelect('editor')} />}
              {isModuleAllowed('diseno') && <NavItem icon={<Palette size={18} />} label="Diseño Grafico" active={activeTab === 'diseno'} href={getPathForModule('diseno')} onPreload={() => preloadModuleChunk('diseno')} onClick={() => handleNavSelect('diseno')} />}
              {isModuleAllowed('publicador') && <NavItem icon={<Share2 size={18} />} label="Publicación" active={activeTab === 'publicador'} href={getPathForModule('publicador')} onPreload={() => preloadModuleChunk('publicador')} onClick={() => handleNavSelect('publicador')} />}
              {isModuleAllowed('stats') && <NavItem icon={<TrendingUp size={18} />} label={`Reporte ${activeQuarter}`} active={activeTab === 'stats'} href={getPathForModule('stats')} onPreload={() => preloadModuleChunk('stats')} onClick={() => handleNavSelect('stats')} />}
          </div>
      </div>
      )}

      {(isModuleAllowed('community_manager') || isModuleAllowed('seguimiento_organico')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Social Media</label>
          <div className="space-y-1">
              {isModuleAllowed('seguimiento_organico') && <NavItem icon={<Compass size={20} />} label="Seguimiento Orgánico" active={activeTab === 'seguimiento_organico'} href={getPathForModule('seguimiento_organico')} onPreload={() => preloadModuleChunk('seguimiento_organico')} onClick={() => handleNavSelect('seguimiento_organico')} />}
              {isModuleAllowed('community_manager') && <NavItem icon={<Users size={20} />} label="Sobre la audiencia" active={activeTab === 'community_manager'} href={getPathForModule('community_manager')} onPreload={() => preloadModuleChunk('community_manager')} onClick={() => handleNavSelect('community_manager')} />}
              {isModuleAllowed('community_manager') && <NavItem icon={<Star size={18} />} label="Cercanía" active={activeTab === 'cercania'} href={getPathForModule('cercania')} onPreload={() => preloadModuleChunk('cercania')} onClick={() => handleNavSelect('cercania')} />}
              {isModuleAllowed('community_manager') && <NavItem icon={<LineChart size={20} />} label="Estadísticas Orgánico" active={activeTab === 'estadisticas_organico'} href={getPathForModule('estadisticas_organico')} onPreload={() => preloadModuleChunk('estadisticas_organico')} onClick={() => handleNavSelect('estadisticas_organico')} />}
          </div>
      </div>
      )}
      
      {(isModuleAllowed('properties') || isModuleAllowed('cliente') || isModuleAllowed('brand')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Cliente</label>
          <div className="space-y-1">
              {isModuleAllowed('properties') && <NavItem icon={<Presentation size={18} />} label="Cartera Activa" active={activeTab === 'properties'} href={getPathForModule('properties')} onPreload={() => preloadModuleChunk('properties')} onClick={() => handleNavSelect('properties')} />}
              {isModuleAllowed('cliente') && <NavItem icon={<Rocket size={18} />} label="Plan de MKT" active={activeTab === 'cliente'} href={getPathForModule('cliente')} onPreload={() => preloadModuleChunk('cliente')} onClick={() => handleNavSelect('cliente')} />}
              {isModuleAllowed('brand') && <NavItem icon={<Fingerprint size={18} />} label="ADN de Marca" active={activeTab === 'brand'} href={getPathForModule('brand')} onPreload={() => preloadModuleChunk('brand')} onClick={() => handleNavSelect('brand')} />}
          </div>
      </div>
      )}

      {(isModuleAllowed('anuncios') || isModuleAllowed('landing') || isModuleAllowed('property_landings') || isModuleAllowed('pixel_guide')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Captación y Relaciones</label>
          <div className="space-y-1">
              {isModuleAllowed('anuncios') && <NavItem icon={<Megaphone size={18} />} label="Ads y Campaña" active={activeTab === 'anuncios'} href={getPathForModule('anuncios')} onPreload={() => preloadModuleChunk('anuncios')} onClick={() => handleNavSelect('anuncios')} />}
              {isModuleAllowed('landing') && <NavItem icon={<Sparkles size={18} />} label="Landing Pages" active={activeTab === 'landing'} href={getPathForModule('landing')} onPreload={() => preloadModuleChunk('landing')} onClick={() => handleNavSelect('landing')} />}
              {isModuleAllowed('property_landings') && <NavItem icon={<Video size={18} />} label="Landings Propiedades (SEO)" active={activeTab === 'property_landings'} href={getPathForModule('property_landings')} onPreload={() => preloadModuleChunk('property_landings')} onClick={() => handleNavSelect('property_landings')} />}
              {isModuleAllowed('pixel_guide') && <NavItem icon={<Globe size={18} />} label="Guía Pixel y Reseñas" active={activeTab === 'pixel_guide'} href={getPathForModule('pixel_guide')} onPreload={() => preloadModuleChunk('pixel_guide')} onClick={() => handleNavSelect('pixel_guide')} />}
          </div>
      </div>
      )}

      {(isModuleAllowed('finance') || isModuleAllowed('admin')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Administración</label>
          <div className="space-y-1">
              {isModuleAllowed('finance') && <NavItem icon={<DollarSign size={20} />} label="Contable" active={activeTab === 'finance'} href={getPathForModule('finance')} onPreload={() => preloadModuleChunk('finance')} onClick={() => handleNavSelect('finance')} />}
              {isModuleAllowed('admin') && <NavItem icon={<LayoutDashboard size={20} />} label="Administración" active={activeTab === 'admin'} href={getPathForModule('admin')} onPreload={() => preloadModuleChunk('admin')} onClick={() => handleNavSelect('admin')} />}
          </div>
      </div>
      )}

      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Capital Humano</label>
          <div className="space-y-1">
              {isModuleAllowed('users') && <NavItem icon={<Users size={20} />} label="Equipo y Roles" active={activeTab === 'users'} href={getPathForModule('users')} onPreload={() => preloadModuleChunk('users')} onClick={() => handleNavSelect('users')} />}
              <NavItem icon={<UserIcon size={18} />} label="Mi Cuenta" active={activeTab === 'profile'} href={getPathForModule('profile')} onPreload={() => preloadModuleChunk('profile')} onClick={() => handleNavSelect('profile')} />
          </div>
      </div>

    </>
  );

  return (
    <div className="flex h-screen bg-[#F8FAFC] overflow-hidden">
      <Toaster position="bottom-right" richColors />
      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-sm z-40 md:hidden" 
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 left-0 z-50 w-[85%] max-w-[320px] bg-white border-r border-[#E2E8F0] flex flex-col shadow-2xl md:hidden"
            >
              <div className="flex-shrink-0 p-8">
                <div className="flex items-center justify-between mb-10">
                  <div className="flex items-center gap-3">
                    <Logo className="w-10 h-10" />
                    <div className="flex flex-col">
                      <span className="font-black text-xl text-[#0F172A] tracking-tighter italic leading-none uppercase">Estudio Coach</span>
                      <span className="text-[7px] font-black text-blue-600 uppercase tracking-[0.3em] mt-1">Portal Digital</span>
                    </div>
                  </div>
                  <button 
                    className="p-2 text-slate-400 hover:text-[#0F172A] transition-colors"
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    <X size={24} />
                  </button>
                </div>
                {renderQuarterSelector()}
              </div>

              <nav className="flex-1 space-y-1.5 overflow-y-auto custom-scrollbar px-6 pb-8">
                {renderNavContent()}
              </nav>

              <div className="mt-auto p-6 bg-slate-100/50 border-t border-slate-100">
                <button 
                  onClick={() => { setActiveTab('help'); setIsMobileMenuOpen(false); }}
                  className="w-full flex items-center justify-center gap-3 p-4 rounded-2xl bg-[#0F172A] text-white shadow-xl shadow-slate-900/10 mb-4 font-black uppercase text-[10px] tracking-widest italic"
                >
                  <BookOpen size={16} /> Manual del Cliente
                </button>
                <button 
                  onClick={() => setIsProfileModalOpen(true)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl bg-white border border-slate-200 shadow-sm mb-4"
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-100 flex-shrink-0 overflow-hidden ring-2 ring-slate-50">
                    {currentUser.avatar ? <img src={currentUser.avatar} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center font-black text-slate-400 text-xs">{currentUser.name[0]}</div>}
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-[10px] font-black text-[#0F172A] truncate uppercase italic">{currentUser.name}</p>
                    <p className="text-[8px] text-blue-600 font-black uppercase tracking-widest">{currentUser.role}</p>
                  </div>
                </button>
                <button 
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 py-3 text-[9px] font-black text-rose-500 bg-transparent rounded-xl uppercase tracking-widest"
                >
                  <LogOut size={14} /> Salir
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
        {/* Desktop Sidebar Navigation */}
        <AnimatePresence>
          {isSidebarOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-sm z-40" 
                onClick={() => setIsSidebarOpen(false)}
              />
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="fixed inset-y-0 left-0 z-50 w-80 bg-white border-r border-[#E2E8F0] flex flex-col shadow-2xl"
              >
                <div className={`flex-shrink-0 p-8 transition-opacity`}>
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-4">
                      <Logo className="w-12 h-12" />
                      <div className="flex flex-col">
                        <span className="font-black text-2xl text-[#0F172A] tracking-tighter italic leading-none">ESTUDIO COACH</span>
                        <span className="text-[8px] font-black text-blue-600 uppercase tracking-[0.3em] mt-1 ml-0.5">Gestor de Contenido</span>
                      </div>
                    </div>
                    <button 
                      className="p-3 text-slate-500 hover:bg-slate-50 rounded-2xl transition-all"
                      onClick={() => setIsSidebarOpen(false)}
                    >
                      <X size={24} />
                    </button>
                  </div>
                  {renderQuarterSelector()}
                </div>

                <nav className={`flex-1 space-y-1.5 overflow-y-auto custom-scrollbar px-5 pb-8 transition-opacity`}>
                  {renderNavContent()}
                </nav>

                <div className={`mt-auto p-5 bg-slate-50/80 border-t border-slate-200/60 backdrop-blur-md transition-opacity`}>
                  <button 
                    onClick={() => setIsProfileModalOpen(true)}
                    className="w-full flex items-center gap-3.5 mb-4 p-2.5 rounded-[24px] bg-white border border-slate-200/60 shadow-sm hover:border-blue-400/50 hover:shadow-lg hover:shadow-blue-500/5 transition-all text-left group"
                  >
                    <div className="w-12 h-12 rounded-[16px] bg-slate-100 flex-shrink-0 overflow-hidden ring-4 ring-slate-50 transition-transform group-hover:scale-105">
                        {currentUser.avatar ? <img src={currentUser.avatar} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center font-black text-slate-400 bg-slate-100 uppercase text-sm">{currentUser.name[0]}</div>}
                    </div>
                    <div className="overflow-hidden flex-1">
                      <p className="text-[11px] font-black text-[#0F172A] truncate uppercase tracking-tight italic leading-tight">{currentUser.name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                        <p className="text-[9px] text-blue-600 font-black uppercase tracking-widest opacity-80">{currentUser.role}</p>
                      </div>
                    </div>
                    <ChevronDown size={14} className="text-slate-300 group-hover:text-blue-500 transition-colors mr-1" />
                  </button>
                  <div className="flex flex-col gap-2 mb-4">
                    <button 
                      onClick={() => { setActiveTab('help'); setIsSidebarOpen(false); }}
                      className="w-full flex items-center justify-center gap-2 py-3 text-[10px] font-black text-blue-600 hover:bg-blue-50 bg-white border border-blue-100 rounded-[18px] transition-all uppercase tracking-widest cursor-pointer"
                    >
                      <BookOpen size={14} />
                      Guia del Portal
                    </button>
                  </div>
                  <button 
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-3 px-4 py-3.5 text-[9px] font-black text-slate-400 hover:text-rose-500 bg-transparent hover:bg-rose-50/50 rounded-[18px] transition-all uppercase tracking-[0.25em]"
                  >
                    <LogOut size={14} />
                    Salir del Portal
                  </button>
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden w-full">
        {isDevEnvironment && (
          <div className="bg-amber-400 text-slate-950 px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-center flex items-center justify-center gap-2 shadow-xs shrink-0">
            <span className="bg-slate-950 text-amber-400 px-2 py-0.5 rounded-md font-extrabold">DESARROLLO</span>
            <span>Entorno de AI Studio con Base de Datos Aislada (No modifica Producción)</span>
          </div>
        )}
        {firestoreQuotaError && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-4 flex items-center justify-between gap-4 flex-shrink-0 animate-fade-in shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
                <AlertTriangle size={18} className="animate-bounce" />
              </div>
              <div>
                <h4 className="text-xs font-black text-amber-900 uppercase tracking-wider">Límite de Lectura de Base de Datos Superado (Cuota Agotada)</h4>
                <p className="text-[10px] text-amber-700 font-medium mt-0.5">
                  El servidor de base de datos ha superado el límite de lectura del plan gratuito para el día de hoy. Las lecturas se restablecerán automáticamente mañana. 
                  Si eres el administrador, puedes habilitar la facturación en la consola de Firebase para evitar límites de cuota:
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <a 
                href="https://console.firebase.google.com/project/gen-lang-client-0987250248/firestore/databases/(default)/data?openUpgradeDialog=true" 
                target="_blank" 
                rel="noreferrer"
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-black uppercase tracking-wider rounded-xl shadow-md shadow-amber-600/10 transition-all flex items-center gap-1.5"
              >
                <span>Habilitar Facturación</span>
                <ExternalLink size={12} />
              </a>
              <button 
                onClick={() => {
                  sessionStorage.setItem('dismissed_quota_banner', 'true');
                  setFirestoreQuotaError(null);
                }} 
                className="p-2 text-amber-500 hover:text-amber-800 hover:bg-amber-100 rounded-xl transition-colors"
                title="Cerrar aviso"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}
        <header className="h-auto min-h-16 lg:min-h-24 py-3 lg:py-0 lg:h-24 bg-white/80 backdrop-blur-xl border-b border-[#E2E8F0] flex flex-col lg:flex-row items-center justify-between px-4 lg:px-10 flex-shrink-0 gap-3 lg:gap-0 sticky top-0 z-30 shadow-sm border-t lg:border-t-0 border-t-blue-500/10">
          <div className="flex items-center justify-between w-full lg:w-auto gap-3">
            <div className="flex items-center gap-3">
              <button 
                className="w-10 h-10 lg:w-12 lg:h-12 flex items-center justify-center bg-[#0F172A] text-white rounded-[14px] lg:rounded-[16px] shadow-lg shadow-slate-200 transition-all active:scale-95 shrink-0"
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              >
                <Menu size={20} />
              </button>
              <div>
                <h2 className="text-base lg:text-2xl font-black text-[#0F172A] leading-tight flex items-center gap-2 italic uppercase tracking-tighter">
                  {activeTab === 'prioridades' ? 'Prioridades' :
                   activeTab === 'properties' ? 'Cartera Activa' :
                   activeTab === 'help' ? 'Guía Usuario' :
                   activeTab === 'admin' ? 'Supervisión Maestra' : 
                   activeTab === 'finance' ? 'Gestión Financiera' :
                   activeTab === 'calendar' ? `Hoja de Ruta ${activeQuarter}` : 
                   activeTab === 'diseno' ? 'Laboratorio de Diseño' : 
                   activeTab === 'stats' ? 'Auditoría de Resultados' :
                   'Control Operativo'}
                </h2>
                <p className="text-[9px] lg:text-xs text-slate-400 font-black uppercase tracking-[0.2em] mt-0.5 italic hidden sm:block">
                  {activeTab === 'prioridades' ? 'Prioridades Operativas y Avances Reales' :
                   activeTab === 'properties' ? 'Gestión de Propiedades y Exclusividades' :
                   activeTab === 'finance' ? 'MRR, Costos de Equipo y Rentabilidad' :
                   activeTab === 'calendar' ? 'Campaña Estratégica • Coach Digital' : 
                   activeTab === 'diseno' ? 'Producción de Identidad Visual' : 
                   activeTab === 'stats' ? 'Análisis de retorno inmobiliario' :
                   'Plataforma Operativa Coach 2026'}
                </p>
              </div>
            </div>

            {/* Mobile Single-Line Compact Bar: Client Selector + Sync + Bell */}
            <div className="flex items-center gap-1.5 lg:hidden">
              {clients.length > 0 && (activeTab !== 'finance' || financeSubTab === 'payouts') && (
                <button 
                  onClick={() => setIsClientPickerOpen(true)}
                  className="flex items-center gap-1 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition-all shrink-0"
                >
                  <div className="w-5 h-5 rounded-md bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-sm">
                    {activeClientId === 'all' ? (
                      <Layers size={10} className="text-[#2563EB]" />
                    ) : clients.find(c => c.id === activeClientId)?.logo ? (
                      <img src={clients.find(c => c.id === activeClientId)?.logo} className="w-full h-full object-cover" alt="" />
                    ) : (
                      <Users size={10} className="text-slate-400" />
                    )}
                  </div>
                  <ChevronDown size={10} className="text-slate-400" />
                </button>
              )}

              <button
                onClick={handleManualSync}
                title="Sincronizar datos desde el servidor"
                className="p-2 text-slate-400 hover:text-blue-600 transition-colors"
                disabled={isManualSyncing}
              >
                <RefreshCw size={18} className={isManualSyncing ? 'animate-spin text-blue-600' : ''} />
              </button>

              <button 
                onMouseEnter={() => preloadModuleChunk('notifications')}
                onClick={() => { setActiveTab('notifications'); }}
                title="Notificaciones"
                className="relative p-2 text-slate-400 hover:text-blue-600 transition-colors"
              >
                <Bell size={20} />
                {pendingNotificationsBadge > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 bg-red-500 text-white text-[8px] font-black rounded-full border-2 border-white flex items-center justify-center">
                    {pendingNotificationsBadge > 99 ? '99+' : pendingNotificationsBadge}
                  </span>
                )}
              </button>
            </div>

            {/* Desktop Brand Selector */}
            {clients.length > 0 && (activeTab !== 'finance' || financeSubTab === 'payouts') && (
              <button 
                onClick={() => setIsClientPickerOpen(true)}
                className="hidden lg:flex items-center gap-3 px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition-all group shrink-0"
              >
                <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-sm">
                  {activeClientId === 'all' ? (
                    <Layers size={14} className="text-[#2563EB]" />
                  ) : clients.find(c => c.id === activeClientId)?.logo ? (
                    <img src={clients.find(c => c.id === activeClientId)?.logo} className="w-full h-full object-cover" alt="" />
                  ) : (
                    <Users size={14} className="text-slate-400" />
                  )}
                </div>
                <div className="text-left hidden sm:block">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Empresa Seleccionada</p>
                        <p className="text-[10px] font-black text-[#0F172A] uppercase italic leading-none">{activeClientId === 'all' ? 'Todas las Cuentas' : (clients.find(c => c.id === activeClientId)?.fantasyName || clients.find(c => c.id === activeClientId)?.name || 'Seleccionar...')}</p>
                </div>
                <ChevronDown size={14} className="text-slate-400 group-hover:text-blue-600 transition-colors" />
              </button>
            )}
          </div>
          <div className="hidden lg:flex items-center gap-3 w-auto">
            {(activeTab === 'calendar' || activeTab === 'editor' || activeTab === 'diseno') && (() => {
              const allCampaignContents = (visibleSprints || []).flatMap(sprint => (sprint?.weeks || []).flatMap(week => week?.contents || []));
              const totalContents = allCampaignContents.length;

              const statusesArr = ['Pendiente', 'Crudo', 'En Edición', 'Revisar', 'Modificando', 'Aprobado', 'Publicado'];
              const statusColors: Record<string, string> = {
                'Pendiente': 'bg-slate-500',
                'Crudo': 'bg-teal-500',
                'En Edición': 'bg-indigo-500',
                'Revisar': 'bg-blue-600',
                'Modificando': 'bg-amber-500',
                'Aprobado': 'bg-emerald-600',
                'Publicado': 'bg-[#0F172A]'
              };

              const statusCounts = allCampaignContents.reduce((acc, content) => {
                const status = (content.status === 'Review' ? 'Revisar' : content.status) || 'Pendiente';
                acc[status] = (acc[status] || 0) + 1;
                return acc;
              }, {} as Record<string, number>);

              if (totalContents === 0) return null;

              return (
                <div className="flex flex-col gap-2 w-full lg:w-96 pl-4 lg:pl-0">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-[#0F172A] italic">
                    <span>Progreso Global de Campaña</span>
                    <span>{totalContents} piezas</span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
                    {statusesArr.map(status => {
                      const count = statusCounts[status] || 0;
                      if (count === 0) return null;
                      const percentage = (count / totalContents) * 100;
                      return (
                        <div 
                          key={status}
                          className={`h-full ${statusColors[status]} transition-all`}
                          style={{ width: `${percentage}%` }}
                          title={`${status}: ${count} (${Math.round(percentage)}%)`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-3 flex-wrap justify-end opacity-80">
                    {statusesArr.map(status => {
                      const count = statusCounts[status] || 0;
                      if (count === 0) return null;
                      const percentage = (count / totalContents) * 100;
                      return (
                        <div key={status} className="flex items-center gap-1">
                          <div className={`w-2 h-2 rounded-full ${statusColors[status]}`} />
                          <span className="text-[8px] font-bold text-slate-500 uppercase tracking-widest">{status} {Math.round(percentage)}%</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <button
              onClick={handleManualSync}
              title="Sincronizar datos desde el servidor"
              disabled={isManualSyncing}
              className="p-2 text-slate-400 hover:text-blue-600 transition-colors ml-2 cursor-pointer"
            >
              <RefreshCw size={20} className={isManualSyncing ? 'animate-spin text-blue-600' : ''} />
            </button>

            <button 
              onClick={() => {
                setActiveTab('notifications');
              }}
              title="Ver comentarios pendientes de resolver"
              className="relative p-2 text-slate-400 hover:text-blue-600 transition-colors ml-1 cursor-pointer"
            >
              <Bell size={24} />
              {pendingNotificationsBadge > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[9px] font-black rounded-full border-2 border-white flex items-center justify-center">
                  {pendingNotificationsBadge > 99 ? '99+' : pendingNotificationsBadge}
                </span>
              )}
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 lg:p-8 bg-[#F8FAFC]">
            <div className="max-w-7xl mx-auto space-y-8">
            <Suspense fallback={<ModuleLoaderFallback />}>
            {activeTab === 'prioridades' && (
              <PrioridadesModule 
                clients={allClients}
                campaigns={allCampaigns.length > 0 ? allCampaigns : campaigns}
                allCampaigns={allCampaigns.length > 0 ? allCampaigns : campaigns}
                users={users}
                currentUser={currentUser}
                isAdmin={isAdmin}
                activeQuarter={activeQuarter}
                activeClientId={activeClientId}
                client={activeClientId === 'all' ? undefined : (selectedClientObj || undefined)}
                onUpdateContentFields={updateContentFields}
                onNavigateToContent={(id) => {
                  const campaignWithContent = (allCampaigns.length > 0 ? allCampaigns : campaigns).find(camp => (camp.sprints || []).some(s => (s.weeks || []).some(w => (w.contents || []).some(c => c.id === id))));
                  const content = (campaignWithContent?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])).find(c => c.id === id);
                  if (content) {
                    if (campaignWithContent?.clientId) {
                      const resolvedClient = resolveClientForCampaign(campaignWithContent, allClients);
                      setActiveClientId(resolvedClient?.id || campaignWithContent.clientId);
                    }
                    const q = resolveCampaignQuarter(campaignWithContent);
                    if (q) setActiveQuarter(q);
                    setSelectedContent(content);
                  }
                }}
                onRequestAllClientsCampaigns={() => setPrioridadesAllClientsRequested(true)}
              />
            )}

            {activeTab === 'help' && (
              <HelpModule />
            )}

            {activeTab === 'landing' && (
              <LandingModule
                clients={clients}
                activeClientId={activeClientId}
                leads={allLeads}
                activeQuarter={activeQuarter}
                onNavigateToPropertyLandings={() => setActiveTab('property_landings')}
                onPassToCRM={(lead) => {
                  const tempContact: Contact = {
                    id: `contact_from_lead_${lead.id}`,
                    name: lead.name,
                    phone: lead.phone,
                    email: lead.email,
                    origin: 'Referidos',
                    lastContact: new Date().toISOString().split('T')[0],
                    limitDate: '',
                    nextContact: '',
                    frequency: 'NUEVO',
                    clientType: 'Lead',
                    wants: lead.additionalData?.propertyName
                      ? `Interesado vía Landing (${lead.additionalData.propertyName})`
                      : 'Interesado vía Landing',
                    property: lead.additionalData?.propertyName || '',
                    role: 'Prospecto',
                    resources: '',
                    rating: 'B',
                    cafe: false,
                    pre: false,
                    acm: false,
                    captacion: false,
                    cierre: false,
                    stage: 'CAFE',
                    clientId: lead.clientId,
                    quarter: activeQuarter,
                    notes: [
                      {
                        id: Math.random().toString(36).substr(2, 9),
                        text: `Lead convertido desde Landing Page. Capturado el: ${lead.date}`,
                        timestamp: new Date().toLocaleString(),
                        author: 'Sistema'
                      }
                    ],
                    documents: [],
                    appointments: []
                  };
                  setSelectedLeadForCRM(tempContact);
                  setOriginalLeadId(lead.id);
                }}
                onUpdateLeadStatus={async (leadId, status) => {
                  try {
                    const target = allLeads.find(l => l.id === leadId);
                    if (!target) return;
                    const updated = { ...target, status };
                    await setDoc(doc(db, 'leads', leadId), updated, { merge: true });
                    invalidateFsCache('leads');
                    setAllLeads(prev => prev.map(l => l.id === leadId ? updated : l));
                    toast.success('Estado del lead actualizado');
                  } catch (err) {
                    console.error('Error updating lead status:', err);
                    toast.error('No se pudo actualizar el estado del lead');
                  }
                }}
                onDeleteLead={async (leadId) => {
                  try {
                    await deleteDoc(doc(db, 'leads', leadId));
                    invalidateFsCache('leads');
                    setAllLeads(prev => prev.filter(l => l.id !== leadId));
                    toast.success('Lead eliminado');
                  } catch (err) {
                    console.error('Error deleting lead:', err);
                    toast.error('No se pudo eliminar el lead');
                  }
                }}
              />
            )}

            {activeTab === 'property_landings' && (
              <PropertyLandingsModule
                clients={clients}
                activeClientId={activeClientId}
                properties={allProperties}
                activeQuarter={activeQuarter}
                onNavigateToAgentLanding={() => setActiveTab('landing')}
                onClientChange={(id) => setActiveClientId(id)}
              />
            )}

            {activeTab === 'crm' && (
              <div className="space-y-10">
                <CRMModule 
                  contacts={contacts.filter(c => isMatchCurrentClient(c.clientId))}
                  matrizDeDatos={matrizDeDatos.filter(c => isMatchCurrentClient(c.clientId))}
                  properties={properties.filter(p => isMatchCurrentClient(p.clientId))}
                  followers={allFollowers.filter(f => isMatchCurrentClient(f.clientId))}
                  clients={clients}
                  activeClientId={activeClientId}
                  currentUser={currentUser || undefined}
                  initialContactId={crmInitialContactId}
                  onClientPickerOpen={() => setIsClientPickerOpen(true)}
                  onAddContact={handleAddContact}
                  onUpdateContact={handleUpdateContact}
                  onDeleteContact={handleDeleteContact}
                  onDeleteMultipleContacts={handleDeleteMultipleContacts}
                  onImportBulk={handleImportBulkContacts}
                  onAddFromMatriz={handleAddFromMatriz}
                  onNotifyBulkNotes={handleNotifyBulkNotes}
                />
              </div>
            )}

            {activeTab === 'appointments' && (
              <div className="bg-white rounded-[40px] shadow-sm border border-slate-100 overflow-hidden h-[80vh]">
                <ContactCalendar
                  contacts={contacts.filter(c => isMatchCurrentClient(c.clientId))}
                  currentUser={currentUser || undefined}
                  onOpenContact={() => {}}
                  onUpdateAppointment={async (contactId, appId, newDate) => {
                    const contact = allContacts.find(c => c.id === contactId);
                    if (contact && contact.appointments) {
                      const updatedApps = contact.appointments.map(a => 
                        a.id === appId ? { ...a, date: newDate } : a
                      );
                      const updatedContact = { ...contact, appointments: updatedApps };
                      setAllContacts(prev => prev.map(old => old.id === contactId ? updatedContact : old));
                      await setDoc(doc(db, 'contacts', contactId), updatedContact, { merge: true });
                      invalidateFsCache('contacts');
                      toast.success('Cita reprogramada');
                    }
                  }}
                />
              </div>
            )}

            {activeTab === 'community_manager' && (
              <CommunityManagerModule 
                followers={allFollowers.filter(f => isMatchCurrentClient(f.clientId))}
                onAddInteraction={handleFollowerInteraction}
                onDeleteFollower={handleDeleteFollower}
                isAdmin={isAdmin}
                activeQuarter={activeQuarter}
                activeClientId={activeClientId || undefined}
              />
            )}

            {activeTab === 'estadisticas_organico' && (
              <OrganicStatsModule 
                followers={allFollowers.filter(f => isMatchCurrentClient(f.clientId))}
                organicFollows={allOrganicFollows.filter(o => isMatchCurrentClient(o.clientId))}
                activeQuarter={activeQuarter}
              />
            )}

            {activeTab === 'cercania' && (
              <GravityMapModule 
                followers={allFollowers.filter(f => isMatchCurrentClient(f.clientId))}
              />
            )}

            {activeTab === 'seguimiento_organico' && (
              <OrganicFollowUpModule 
                followers={allFollowers.filter(f => isMatchCurrentClient(f.clientId))}
                organicFollows={allOrganicFollows.filter(o => isMatchCurrentClient(o.clientId))}
                onAddOrganicFollows={handleAddOrganicFollows}
                onDeleteOrganicFollow={handleDeleteOrganicFollow}
                onUpdateOrganicFollowStatus={handleUpdateOrganicFollowStatus}
                onUpdateOrganicFollowTrash={handleUpdateOrganicFollowTrash}
                onAddInteraction={handleFollowerInteraction}
                isAdmin={isAdmin}
                activeQuarter={activeQuarter}
              />
            )}

            {activeTab === 'finance' && !financeUnlocked && (
              <FinancePasscodeGate onUnlock={() => setFinanceUnlocked(true)} />
            )}

            {activeTab === 'finance' && financeUnlocked && (
              <div className="space-y-4">
                <div className="flex justify-end px-4">
                  <button 
                    onClick={() => {
                      setFinanceUnlocked(false);
                      sessionStorage.removeItem('finance_unlocked');
                      toast.info('Sección contable bloqueada');
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
                  >
                    <Shield size={14} /> Bloquear Sección Contable
                  </button>
                </div>
                <FinanceModule 
                  clients={allClients}
                  users={allUsers}
                  services={allServices}
                  agreements={allAgreements}
                  outputs={allOutputs}
                  payouts={allPayouts}
                  elementValues={allElementValues}
                  campaigns={allCampaigns}
                  activeQuarter={activeQuarter}
                  selectedClientId={activeClientId || 'all'}
                  onAddService={handleAddService}
                  onUpdateService={handleUpdateService}
                  onDeleteService={handleDeleteService}
                  onAddElementValue={handleAddElementValue}
                  onAddAgreement={handleAddAgreement}
                  onUpdateAgreement={handleUpdateAgreement}
                  onUpdateOutput={handleUpdateOutput}
                  onUpdateElement={handleUpdateElement}
                  onDeleteElement={handleDeleteElementValue}
                  onApprovePayout={handleApprovePayout}
                  onTabChange={(tab: string) => {
                    if (tab === 'resumen' || tab === 'equipo' || tab === 'clientes') {
                      setFinanceSubTab(tab);
                    }
                  }}
                />
              </div>
            )}

            {activeTab === 'users' && (
              <UserManagement 
                users={users}
                clients={clients}
                calendarContents={allCampaigns.flatMap(camp => (camp?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])))}
                rolePermissions={rolePermissions}
                quarterSettings={quarterSettings}
                onUpdateQuarterSettings={async (settings) => {
                  await setDoc(doc(db, 'settings', 'quarters'), settings);
                  invalidateFsCache('settings_quarters');
                  toast.success("Datos guardados correctamente");
                  setQuarterSettings(settings);
                }}
                onUpdateUser={async (u) => {
                  const canManageUsers = isAdmin || isModuleAllowed('users');
                  if (!canManageUsers && u.id !== currentUser.id) {
                    toast.error('No tienes permisos para editar otros usuarios.');
                    throw new Error('Permisos insuficientes.');
                  }
                  try {
                    const { setDoc, doc, deleteField, getDoc } = await import('firebase/firestore');
                    let existingUser = allUsers.find(old => old.id === u.id);
                    if (!existingUser) {
                      const snap = await getDoc(doc(db, 'users', u.id));
                      if (snap.exists()) existingUser = snap.data() as User;
                    }

                    const normalizedEmail = (u.email || existingUser?.email || '').toLowerCase().trim();
                    const isPrimaryAdmin = normalizedEmail === PRIMARY_ADMIN_EMAIL;
                    const sanitizedUser: User = {
                      ...u,
                      name: (u.name || existingUser?.name || '').trim(),
                      email: normalizedEmail,
                      role: isPrimaryAdmin
                        ? 'admin'
                        : (!canManageUsers && existingUser ? existingUser.role : ((u.role || existingUser?.role || 'editor') as UserRole)),
                      allowedModules: !canManageUsers && existingUser ? existingUser.allowedModules : u.allowedModules
                    };

                    const toSave = cleanObject(sanitizedUser);
                    if (sanitizedUser.allowedModules === undefined) {
                      toSave.allowedModules = deleteField();
                    }

                    await setDoc(doc(db, 'users', sanitizedUser.id), toSave, { merge: true });
                    invalidateFsCache(['users', `user_self_${sanitizedUser.id}`]);

                    if (existingUser && existingUser.role !== sanitizedUser.role) {
                      logCalendarActivity(
                        'UPDATE',
                        'user',
                        sanitizedUser.id,
                        sanitizedUser.name,
                        {
                          oldValue: existingUser.role,
                          newValue: sanitizedUser.role,
                          email: sanitizedUser.email
                        },
                        currentUser.id,
                        currentUser.name
                      );
                    }

                    toast.success('Datos guardados correctamente');
                    setAllUsers(prev => prev.map(old => old.id === sanitizedUser.id ? sanitizedUser : old));
                    if (sanitizedUser.id === currentUser.id) {
                      setCurrentUser(sanitizedUser);
                    }
                  } catch (error) {
                    handleFirestoreError(error, OperationType.WRITE, `users/${u.id}`);
                    throw error;
                  }
                }}
                onUpdateClient={async (c) => {
                  const { setDoc, doc } = await import('firebase/firestore');
                  // Filter out undefined values
                  const toSave = cleanObject(c);
                  await setDoc(doc(db, 'clients', c.id), toSave, { merge: true });
                  invalidateFsCache('clients');
                  toast.success("Datos guardados correctamente");
                  setAllClients(prev => prev.map(old => old.id === c.id ? c : old));
                }}
                onAddUser={async (u) => {
                  const canManageUsers = isAdmin || isModuleAllowed('users');
                  if (!canManageUsers) {
                    throw new Error('No tienes permisos para crear miembros.');
                  }
                  const normalizedEmail = (u.email || '').toLowerCase().trim();
                  if (!normalizedEmail) {
                    throw new Error('El correo electrónico es obligatorio.');
                  }

                  const localDuplicate = allUsers.find(existing => (existing.email || '').toLowerCase().trim() === normalizedEmail);
                  if (localDuplicate) {
                    throw new Error(`Ya existe un usuario con el email ${normalizedEmail} (${localDuplicate.name}).`);
                  }

                  const { setDoc, doc, getDocs, query, collection, where, limit } = await import('firebase/firestore');
                  const existingSnap = await getDocs(query(collection(db, 'users'), where('email', '==', normalizedEmail), limit(1)));
                  if (!existingSnap.empty) {
                    const existingDoc = existingSnap.docs[0].data() as User;
                    throw new Error(`Ya existe un usuario en la base de datos con el email ${normalizedEmail} (${existingDoc.name}).`);
                  }

                  const sanitizedUser: User = {
                    ...u,
                    name: (u.name || '').trim(),
                    email: normalizedEmail,
                    role: (normalizedEmail === PRIMARY_ADMIN_EMAIL ? 'admin' : (u.role || 'editor')) as UserRole
                  };

                  const toSave = cleanObject(sanitizedUser);
                  await setDoc(doc(db, 'users', sanitizedUser.id), toSave);
                  invalidateFsCache('users');

                  logCalendarActivity(
                    'CREATE',
                    'user',
                    sanitizedUser.id,
                    sanitizedUser.name,
                    {
                      newValue: sanitizedUser.role,
                      email: sanitizedUser.email
                    },
                    currentUser.id,
                    currentUser.name
                  );

                  toast.success('Datos guardados correctamente');
                  setAllUsers(prev => [sanitizedUser, ...prev]);
                }}
                onAddClient={async (c) => {
                  const { setDoc, doc } = await import('firebase/firestore');
                  // Filter out undefined values
                  const toSave = cleanObject(c);
                  await setDoc(doc(db, 'clients', c.id), toSave);
                  invalidateFsCache('clients');
                  toast.success("Datos guardados correctamente");
                  setAllClients(prev => [c, ...prev]);
                }}
                onDeleteUser={async (id) => {
                  const { deleteDoc, doc } = await import('firebase/firestore');
                  await deleteDoc(doc(db, 'users', id));
                  invalidateFsCache(['users', `user_self_${id}`]);
                  setAllUsers(prev => prev.filter(u => u.id !== id));
                }}
                onUpdateRolePermissions={handleUpdateRolePermissions}
                customRoles={allRoles}
                onAddCustomRole={handleAddRole}
                onDeleteCustomRole={handleDeleteRole}
              />
            )}

            {activeTab === 'profile' && currentUser && (
              <ProfileView 
                user={currentUser} 
                onSignOut={() => {
                  signOut(auth);
                  setIsLoginModalOpen(true);
                }} 
              />
            )}

            {activeTab === 'admin' && (
              <AdminDashboardView
                isAdmin={isAdmin}
                currentUser={currentUser}
                clients={clients}
                allClients={allClients}
                allCampaigns={allCampaigns}
                allProperties={allProperties}
                properties={properties}
                activeClientId={activeClientId}
                setActiveClientId={setActiveClientId}
                activeQuarter={activeQuarter}
                setActiveQuarter={setActiveQuarter}
                quarterSettings={quarterSettings}
                setQuarterSettings={setQuarterSettings}
                onResetAllTeamsLocal={() => setAllClients(prev => prev.map(c => ({ ...c, assignedUsers: [] })))}
                onSelectProperty={setSelectedProperty}
                onCampaignsReloaded={(rawCamps) => {
                  loadedModulesRef.current.add('campaign_scope_campaigns_all');
                  setAllCampaigns(rawCamps);
                  invalidateFsCache('campaigns');
                }}
              />
            )}

            {activeTab === 'anuncios' && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-10">
                <AdsModule 
                  currentUser={currentUser} 
                  clients={allClients}
                  globalContacts={allContacts}
                  globalMatriz={matrizDeDatos}
                  properties={(activeClientId === 'all' || !activeClientId) ? properties : properties.filter(p => p.clientId === activeClientId)}
                  activeClientId={activeClientId}
                  onClientPickerOpen={() => setIsClientPickerOpen(true)}
                  onAddContact={handleAddContact}
                  onUpdateContact={handleUpdateContact}
                  onDeleteContact={handleDeleteContact}
                  onDeleteMultipleContacts={handleDeleteMultipleContacts}
                  onImportBulk={handleImportBulkContacts}
                  onAddFromMatriz={handleAddFromMatriz}
                  onNotifyBulkNotes={handleNotifyBulkNotes}
                />
              </motion.div>
            )}

            {activeTab === 'pixel_guide' && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-10">
                <MetaPixelGuideModule />
              </motion.div>
            )}

            {activeTab === 'properties' && (
              <div className="space-y-10">
                <PropertyModule 
                  properties={properties.filter(p => isMatchCurrentClient(p.clientId))} 
                  contacts={contacts.filter(c => isMatchCurrentClient(c.clientId))}
                  onUpdateProperty={(updated) => handlePropertyUpdateWithLogging(updated, properties)}
                  onViewContact={(id) => {
                    const contact = allContacts.find(c => c.id === id);
                    if (contact) {
                      setCrmInitialContactId(id);
                      setActiveTab('crm');
                    }
                  }}
                  onAddProperty={async (newProp) => {
                    let finalClientId = activeClientId;
                    
                    // If no active client selected, and user is a client, use their first assigned client
                    if (!finalClientId && isClient && currentUser.assignedClientIds && currentUser.assignedClientIds.length > 0) {
                      finalClientId = currentUser.assignedClientIds[0];
                    }
                    
                    // If still no client, try to find the client this property SHOULD belong to if it was somehow passed
                    if (!finalClientId && newProp.clientId) {
                      finalClientId = newProp.clientId;
                    }

                    // If still no client, check if there's only one client the user has access to
                    if (!finalClientId) {
                      const myClients = allClients.filter(c => belongsToAnyClient(c.id, allClients));
                      if (myClients.length === 1) {
                        finalClientId = myClients[0].id;
                      }
                    }

                    if (!finalClientId) {
                      // Final fallback to first allowed client if still null
                      const firstAllowed = allClients.find(c => belongsToAnyClient(c.id, allClients));
                      if (firstAllowed) finalClientId = firstAllowed.id;
                    }
                    
                    const propToStore = { 
                      ...newProp, 
                      clientId: finalClientId || '', 
                      quarter: activeQuarter 
                    };
                    setAllProperties(prev => [propToStore, ...prev]);
                    await setDoc(doc(db, 'properties', propToStore.id), propToStore);
                    invalidateFsCache('properties');
                    toast.success("Datos guardados correctamente");
                    
                    logCalendarActivity(
                      'CREATE',
                      'property',
                      propToStore.id,
                      propToStore.name,
                      {
                         type: propToStore.category || '',
                         status: propToStore.status || '',
                         exclusivityTime: propToStore.exclusivityDays ? String(propToStore.exclusivityDays) : '',
                         note: 'Propiedad Registrada'
                      },
                      currentUser?.id || 'system',
                      currentUser?.name || 'Sistema',
                      propToStore.clientId
                    );

                    // Add notification
                    const notification = getPropertyCreatedNotification(propToStore.name);
                    void createAndNotify({
                      ...notification,
                      clientId: propToStore.clientId,
                      isProperty: true,
                      authorId: currentUser?.id,
                    });
                    
                    // If we assigned a client automatically and activeClientId was null, 
                    // we might want to switch to that client to see the property
                    if (!activeClientId && finalClientId) {
                      setActiveClientId(finalClientId);
                    }
                  }}
                  onDeleteProperty={deleteProperty}
                  activeQuarter={activeQuarter}
                  allContents={(visibleSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []))}
                  onContentClick={(content) => {
                    setSelectedContent(content);
                  }}
                  activeClientId={activeClientId || undefined}
                  currentUser={currentUser || undefined}
                  onCreateContent={handleAddContentFromProperty}
                />
              </div>
            )}

            {activeTab === 'filmmaker' && (
              <FilmmakerModule 
                clients={clients}
                users={allUsers}
                allCampaigns={allCampaigns}
                properties={properties.filter(p => isMatchCurrentClient(p.clientId))}
                activeQuarter={activeQuarter}
                activeClientId={activeClientId}
                shootings={allShootings}
                currentUser={currentUser || undefined}
                onClientPickerOpen={() => setIsClientPickerOpen(true)}
                onAddShooting={handleAddShooting}
                onUpdateShooting={handleUpdateShooting}
                onDeleteShooting={handleDeleteShooting}
                onUpdateContent={updateContentFields}
                onUpdateMultipleContent={updateMultipleContentFields}
              />
            )}

            {(activeTab === 'calendar' || activeTab === 'publicador' || isProductionView) && (
              <CampaignDndProvider
                sprints={sprints}
                isDirector={isDirector}
                currentUser={currentUser}
                onSyncCampaignSprints={syncCampaignSprints}
              >
                {activeTab === 'calendar' && (
                  <CalendarStrategyView
                    activeQuarter={activeQuarter}
                    activeClientId={activeClientId}
                    clients={clients}
                    selectedClientObj={selectedClientObj}
                    users={users}
                    currentUser={currentUser}
                    isAdmin={isAdmin}
                    isDirector={isDirector}
                    isEditor={isEditor}
                    isDesigner={isDesigner}
                    isPublisher={isPublisher}
                    isClient={isClient}
                    sprints={sprints}
                    visibleSprints={visibleSprints}
                    collapsedSprints={collapsedSprints}
                    setCollapsedSprints={setCollapsedSprints}
                    calendarViewMode={calendarViewMode}
                    setCalendarViewMode={setCalendarViewMode}
                    calendarSearchQuery={calendarSearchQuery}
                    setCalendarSearchQuery={setCalendarSearchQuery}
                    onSyncCampaignSprints={syncCampaignSprints}
                    onUpdateContentDate={handleUpdateContentDate}
                    onUpdateContentField={updateContentField}
                    onUpdateSprintField={updateSprintField}
                    onUpdateStoriesForSprint={updateStoriesForSprint}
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
                    users={users}
                    selectedClientObj={selectedClientObj}
                    isDirector={isDirector}
                    currentUser={currentUser}
                    onSelectContent={setSelectedContent}
                    onUpdateContentDate={handleUpdateContentDate}
                    onUpdateContentField={updateContentField}
                    onUpdateStoriesForSprint={updateStoriesForSprint}
                  />
                )}

                {isProductionView && (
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
                    onSelectContent={setSelectedContent}
                    onOpenFeedbackModal={() => setIsFeedbackModalOpen(true)}
                    onMarkAsPublished={markAsPublished}
                  />
                )}
              </CampaignDndProvider>
            )}

            {activeTab === 'cliente' && (
              <ClientPlanView
                clients={clients}
                activeClientId={activeClientId}
                sprints={sprints}
                visibleSprints={visibleSprints}
                onSelectStorySprint={setSelectedStorySprint}
                onSelectContent={setSelectedContent}
              />
            )}

            {activeTab === 'brand' && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="pb-20"
              >
                <div className="relative h-[180px] rounded-[32px] overflow-hidden mb-8 bg-[#0F172A] flex items-center px-8 md:px-12 group shadow-2xl">
                  <div className="absolute inset-0 opacity-40">
                    <div className="absolute inset-0 bg-gradient-to-r from-emerald-600/30 to-blue-600/30 blur-2xl transform scale-150 rotate-12" />
                  </div>
                  
                  <div className="relative z-10">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <span className="px-2 py-1 bg-emerald-500/20 border border-emerald-400/30 rounded text-[10px] font-bold text-emerald-300 uppercase tracking-[0.2em]">Manual de Marca</span>
                      {activeClientId !== 'all' && selectedClientObj && (
                        <span className="px-2.5 py-1 bg-white/10 border border-white/15 rounded text-[10px] font-black text-white uppercase tracking-wider">
                          {selectedClientObj.fantasyName || selectedClientObj.name}
                        </span>
                      )}
                      <Fingerprint size={16} className="text-emerald-400" />
                    </div>
                    <h2 className="text-3xl md:text-5xl font-black text-white tracking-tighter leading-none italic uppercase">
                      ADN de Marca
                    </h2>
                    <p className="text-emerald-100/60 font-medium max-w-md mt-2 text-sm">Lineamientos, logos, colores y recursos visuales compartidos con el equipo.</p>
                  </div>
                </div>

                <BrandModule 
                  activeClientId={
                    activeClientId === 'all' || !activeClientId
                      ? (clients.length === 1 ? clients[0].id : 'all')
                      : (selectedClientObj?.id || activeClientId)
                  }
                  clients={clients}
                  activeQuarter={activeQuarter}
                  users={users}
                  onSelectClient={(id) => {
                    setActiveClientId(id);
                    localStorage.setItem('activeClientId', id);
                  }}
                />
              </motion.div>
            )}

            {activeTab === 'notifications' && (
              <NotificationsModule
                notifications={appNotifications.filter(n => isMatchCurrentClient(n.clientId))}
                clients={allClients}
                client={selectedClientObj || undefined}
                campaigns={(allCampaigns.length > 0 ? allCampaigns : campaigns).filter(c => isMatchCurrentClient(c.clientId))}
                tasks={tasks.filter(t => isMatchCurrentClient(t.clientId))}
                properties={properties.filter(p => isMatchCurrentClient(p.clientId))}
                currentUser={currentUser}
                activeQuarter={activeQuarter}
                onUpdateNotification={(id, update) => {
                   updateDoc(doc(db, 'notifications', id), update);
                   setAppNotifications(prev => prev.map(p => p.id === id ? { ...p, ...update } : p));
                }}
                onNavigateToContent={(id) => {
                  const targetList = allCampaigns.length > 0 ? allCampaigns : campaigns;
                  const campaignWithContent = targetList.find(camp => (camp.sprints || []).some(s => (s.weeks || []).some(w => (w.contents || []).some(c => c.id === id))));
                  const content = (campaignWithContent?.sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])).find(c => c.id === id);
                  if (content) {
                    if (campaignWithContent?.clientId) {
                      const resolvedClient = resolveClientForCampaign(campaignWithContent, allClients);
                      setActiveClientId(resolvedClient?.id || campaignWithContent.clientId);
                    }
                    const q = resolveCampaignQuarter(campaignWithContent);
                    if (q) setActiveQuarter(q);
                    setSelectedContent(content);
                  }
                }}
                onSelectProperty={(prop) => {
                  if (prop.clientId && prop.clientId !== activeClientId && activeClientId !== 'all') {
                    setActiveClientId(prop.clientId);
                  }
                  setSelectedProperty(prop);
                }}
                onResolvePropertyAlert={handleResolvePropertyAlert}
                onToggleResolveComment={handleToggleResolveComment}
                onAddCommentToContent={handleAddCommentToCard}
                onResolveAllComments={handleResolveAllComments}
                onResolveAllNotifications={handleResolveAllNotifications}
              />
            )}

            {isStats && (
              <StatsOverviewView
                allCampaigns={allCampaigns}
                allClientSprints={allClientSprints}
                activeClientId={activeClientId}
                activeQuarter={activeQuarter}
                onSelectContent={setSelectedContent}
                onOpenImport={() => setIsImportModalOpen(true)}
                onOpenStoriesImport={() => setIsStoriesImportModalOpen(true)}
                onOpenRankingModal={() => setIsRankingModalOpen(true)}
                onOpenStoriesRankingModal={() => setIsStoriesRankingModalOpen(true)}
              />
            )}

              </Suspense>
              </div>

              {/* Isolated Modal Suspense Boundaries — opening modals never unmounts or flashes the active view */}
              <AnimatePresence>
                {selectedLeadForCRM && (
                  <Suspense fallback={<ModalOverlayFallback />}>
                    <ContactFormModal
                      contact={selectedLeadForCRM}
                      properties={(activeClientId === 'all' || !activeClientId) ? properties : properties.filter(p => p.clientId === activeClientId)}
                      onClose={() => {
                        setSelectedLeadForCRM(null);
                        setOriginalLeadId(null);
                      }}
                      onSave={async (c) => {
                        try {
                          const contactId = c.id.startsWith('contact_from_lead_') ? c.id : `contact_${Date.now()}`;
                          const contactToSave = { ...c, id: contactId };
                          setAllContacts(prev => [contactToSave, ...prev]);

                          const { setDoc, doc } = await import('firebase/firestore');
                          await setDoc(doc(db, 'contacts', contactId), contactToSave);
                          invalidateFsCache('contacts');
                          toast.success("Datos guardados correctamente");

                          if (originalLeadId) {
                            const leadToUpdate = allLeads.find(l => l.id === originalLeadId);
                            if (leadToUpdate) {
                              const updatedLead = { ...leadToUpdate, status: 'contactado' as const };
                              await setDoc(doc(db, 'leads', originalLeadId), updatedLead, { merge: true });
                              invalidateFsCache('leads');
                              toast.success("Datos guardados correctamente");
                              setAllLeads(prev => prev.map(l => l.id === originalLeadId ? updatedLead : l));
                            }
                          }

                          setSelectedLeadForCRM(null);
                          setOriginalLeadId(null);
                          toast.success('Contacto guardado exitosamente en el CRM');
                          setActiveTab('crm');
                        } catch (error) {
                          console.error("Error saving lead as contact:", error);
                          toast.error('Error al guardar el contacto');
                        }
                      }}
                    />
                  </Suspense>
                )}
              </AnimatePresence>

              {isProfileModalOpen && (
                <Suspense fallback={<ModalOverlayFallback />}>
                  <UserProfileModal
                    isOpen={isProfileModalOpen}
                    onClose={() => setIsProfileModalOpen(false)}
                    user={currentUser}
                    onUpdate={(updated: User) => {
                      setCurrentUser(updated);
                      setAllUsers(prev => prev.map(u => u.id === updated.id ? updated : u));
                    }}
                  />
                </Suspense>
              )}

              <AnimatePresence>
                {selectedContent && (
                  <Suspense fallback={<ModalOverlayFallback />}>
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/40 backdrop-blur-sm overflow-hidden">
                      <ContentModal
                        selectedContent={selectedContent}
                        setSelectedContent={setSelectedContent}
                        updateContentField={updateContentField}
                        updateContentFields={updateContentFields}
                        updateContentMetrics={updateContentMetrics}
                        approveContent={approveContent}
                        isAdmin={isAdmin}
                        isClient={isClient}
                        isPublisher={isPublisher}
                        isEditor={isEditor}
                        isDesigner={isDesigner}
                        isStats={isStats}
                        canEditParameters={activeTab === 'calendar' && (isEditor || isDesigner || isPublisher || isClient)}
                        properties={(activeClientId === 'all' || !activeClientId) ? properties : properties.filter(p => p.clientId === activeClientId)}
                        elementValues={allElementValues}
                        users={allUsers}
                        shootings={allShootings}
                        setIsFeedbackModalOpen={setIsFeedbackModalOpen}
                        currentUser={currentUser}
                        activeClientId={activeClientId}
                        clients={allClients}
                      />
                    </div>
                  </Suspense>
                )}
              </AnimatePresence>

              {(isFeedbackModalOpen ||
                isImportModalOpen ||
                Boolean(deleteConfirmation) ||
                Boolean(addingToWeek) ||
                Boolean(deleteSprintConfirmation) ||
                Boolean(selectedStorySprint) ||
                isClientPickerOpen ||
                isSelectingQuickAccess) && (
                <Suspense fallback={<ModalOverlayFallback />}>
                  <WorkspaceModals
                    selectedContent={selectedContent}
                    isFeedbackModalOpen={isFeedbackModalOpen}
                    onCloseFeedbackModal={() => setIsFeedbackModalOpen(false)}
                    isProductionView={isProductionView}
                    onResolveComment={resolveComment}
                    onAddComment={addComment}
                    isImportModalOpen={isImportModalOpen}
                    onCloseImportModal={() => setIsImportModalOpen(false)}
                    isImporting={isImporting}
                    onDownloadTemplate={handleDownloadTemplate}
                    onFileUpload={handleFileUpload}
                    deleteConfirmation={deleteConfirmation}
                    onCloseDeleteConfirmation={() => setDeleteConfirmation(null)}
                    onConfirmDeleteContent={deleteContent}
                    addingToWeek={addingToWeek}
                    onCloseAddingToWeek={() => setAddingToWeek(null)}
                    onCreateContent={addContent}
                    deleteSprintConfirmation={deleteSprintConfirmation}
                    onCloseDeleteSprintConfirmation={() => setDeleteSprintConfirmation(null)}
                    onConfirmDeleteSprint={deleteSprint}
                    selectedStorySprint={selectedStorySprint}
                    onCloseStorySprint={() => setSelectedStorySprint(null)}
                    sprints={sprints}
                    onUpdateStoriesForSprint={updateStoriesForSprint}
                    isClientPickerOpen={isClientPickerOpen}
                    onCloseClientPicker={() => setIsClientPickerOpen(false)}
                    clients={clients}
                    activeClientId={activeClientId}
                    onSelectClient={handleClientSwitch}
                    isSelectingQuickAccess={isSelectingQuickAccess}
                    onCloseQuickAccess={() => setIsSelectingQuickAccess(false)}
                    availableQuickAccessModules={availableQuickAccessModules}
                    quickAccessTab={quickAccessTab}
                    setQuickAccessTab={setQuickAccessTab}
                    getQuickAccessInfo={getQuickAccessInfo}
                  />
                </Suspense>
              )}

              <AnimatePresence>
                {selectedProperty && (
                  <Suspense fallback={<ModalOverlayFallback />}>
                    <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#0F172A]/40 backdrop-blur-sm">
                      <div className="min-h-screen p-4 md:p-8 flex items-center justify-center" onClick={() => setSelectedProperty(null)}>
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95, y: 20 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95, y: 20 }}
                          className="w-full max-w-6xl h-[90vh] md:h-[85vh] flex flex-col bg-[#F8FAFC] rounded-[32px] md:rounded-[48px] shadow-2xl overflow-hidden border border-[#E2E8F0]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <PropertyModule
                            properties={(activeClientId === 'all' || !activeClientId) ? properties : properties.filter(p => p.clientId === activeClientId)}
                            contacts={allContacts}
                            onUpdateProperty={(updated) => handlePropertyUpdateWithLogging(updated, properties, true)}
                            onViewContact={(id) => {
                              const contact = allContacts.find(c => c.id === id);
                              if (contact) {
                                setCrmInitialContactId(id);
                                setActiveTab('crm');
                                setSelectedProperty(null);
                              }
                            }}
                            onAddProperty={() => {}}
                            onDeleteProperty={() => {}}
                            activeQuarter={activeQuarter}
                            allContents={(visibleSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []))}
                            onContentClick={(content) => {
                              setSelectedContent(content);
                            }}
                            initialPropertyId={selectedProperty.id}
                            isModalMode={true}
                            onCloseModal={() => setSelectedProperty(null)}
                            activeClientId={activeClientId || undefined}
                            onCreateContent={handleAddContentFromProperty}
                          />
                        </motion.div>
                      </div>
                    </div>
                  </Suspense>
                )}
              </AnimatePresence>

              {(isRankingModalOpen ||
                isPerformanceModalOpen ||
                isStoriesRankingModalOpen ||
                isStoriesPerformanceModalOpen ||
                isStoriesImportModalOpen ||
                isImportModalOpen) && (
                <Suspense fallback={<ModalOverlayFallback />}>
                  <StatsPerformanceModals
                    allClientSprints={allClientSprints}
                    visibleSprints={visibleSprints}
                    campaigns={campaigns}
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
                    onCampaignsUpdated={(updatesByCampaign) => {
                      setAllCampaigns((prev) =>
                        prev.map((c) => {
                          const updated = updatesByCampaign[c.id];
                          return updated
                            ? { ...c, sprints: updated.sprints, dailyMetrics: updated.dailyMetrics }
                            : c;
                        })
                      );
                    }}
                  />
                </Suspense>
              )}

              {/* Loading Overlay for Import or Report */}
              <AnimatePresence>
                {(isImporting || isGeneratingReport) && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#0F172A]/80 backdrop-blur-md text-center px-6"
                  >
                    <div className="w-20 h-20 border-8 border-t-blue-500 border-blue-500/20 rounded-full animate-spin mb-8 shadow-2xl shadow-blue-500/20"></div>
                    <h3 className="text-3xl font-black text-white italic uppercase tracking-tighter max-w-md">
                      {isImporting ? 'Sincronizando Base de Datos Real...' : 'Procesando Auditoría Digital...'}
                    </h3>
                    <p className="text-xl text-slate-300 font-medium mt-4">
                      Por favor no cierres esta ventana.
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
          </div>
        </main>
      </div>
    );
};

