import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import { collection, onSnapshot, setDoc, doc, query, where, updateDoc, addDoc, deleteDoc, getDoc, getDocs, getDocFromServer, getDocsFromServer, limit, writeBatch } from 'firebase/firestore';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut, signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { Toaster, toast } from 'sonner';
import { getMessaging, onMessage } from 'firebase/messaging';

// Add to your existing imports
import { app, auth, db, messaging, requestNotificationPermission, isDevEnvironment, getColName } from './services/firebase';
import { getDocsSmart, getDocSmart, invalidateFsCache, clearAllFsCaches, FS_TTL_STATIC, FS_TTL_OPERATIONAL, FS_TTL_MEDIUM, FS_TTL_SHORT } from './services/firestoreCache';
import { getDaysInQuarter, standardizeDate } from './lib/dateUtils';
import {
  deduplicateSprintsList,
  getCanonicalCampaignClientId,
  matchesCampaignClient,
  matchesCampaignQuarter,
  mergeDuplicateCampaigns,
  resolveCampaignQuarter,
} from './lib/campaignUtils';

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
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  DndContext, 
  closestCenter, 
  KeyboardSensor, 
  PointerSensor, 
  useSensor, 
  useSensors,
  DragEndEvent,
  DragStartEvent
} from '@dnd-kit/core';
import { 
  arrayMove, 
  sortableKeyboardCoordinates
} from '@dnd-kit/sortable';

const HelpModule = lazy(() => import('./components/HelpModule').then(m => ({ default: m.HelpModule })));
const GravityMapModule = lazy(() => import('./components/GravityMapModule').then(m => ({ default: m.GravityMapModule })));

import { OperationType, handleFirestoreError, cleanObject } from './lib/firestoreErrors';

import { Property, MarketingChecklist, CampaignPost, CalendarSprint, CalendarWeek, CalendarContent, ContentFormat, Client, Campaign, ContentComment, ContentMetrics, Quarter, User, Contact, UserRole, AppModule, QuarterSettings, Task, Shooting, MeetingMinute, StoryItem, AppNotification, FinancialService, ClientAgreement, TeamOutput, TeamPayout, ElementValue, LandingLead, AgentLandingPage, Follower, Interaction, InteractionType, CampaignStatus, OrganicFollow, ShowcaseProperty, PropertyLandingPage, NeighborhoodPillarPage, StatusEntry, ContentChecklistItem } from './types';
import { findPublicNeighborhoodPillar, findPublicPropertyLanding } from './lib/propertyLandingsService';
import { applyNeighborhoodPillarSeoToDocument, applyPropertySeoToDocument } from './lib/seoUtils';
import { getStatusColor } from './lib/statusStyles';
import Logo from './components/ui/Logo';
import { getNotificationForStatusChange, getPropertyCreatedNotification, getStatsUpdatedNotification, getPropertyChecklistItemValidatedNotification, getPropertyChecklistCompletedNotification, buildPropertySystemAlerts, isSystemAlertComment, parseTimestamp } from './lib/notificationService';
import { createAndNotify, syncPushSubscriptionIfGranted, showLocalSystemNotification } from './lib/pushNotifications';
import { logCalendarActivity } from './lib/activityLogger';
import { AGENT_LANDING_DEFAULT_CONFIG } from './constants/landingDefaults';
import { PrioridadesModule } from './components/PrioridadesModule';

const PropertyModule = lazy(() => import('./components/PropertyModule').then(m => ({ default: m.PropertyModule })));
const AdsModule = lazy(() => import('./components/AdsModule').then(m => ({ default: m.AdsModule })));
const BrandModule = lazy(() => import('./components/BrandModule').then(m => ({ default: m.BrandModule })));
const MetaPixelGuideModule = lazy(() => import('./components/MetaPixelGuideModule').then(m => ({ default: m.MetaPixelGuideModule })));
const ContentModal = lazy(() => import('./components/ContentModal').then(m => ({ default: m.ContentModal })));
const ContentRankingModal = lazy(() => import('./components/ContentRankingModal').then(m => ({ default: m.ContentRankingModal })));
const PerformanceModal = lazy(() => import('./components/PerformanceModal').then(m => ({ default: m.PerformanceModal })));
const StoriesPerformanceModal = lazy(() => import('./components/StoriesPerformanceModal').then(m => ({ default: m.StoriesPerformanceModal })));
const StoriesRankingModal = lazy(() => import('./components/StoriesRankingModal').then(m => ({ default: m.StoriesRankingModal })));
const StoriesImportModal = lazy(() => import('./components/StoriesImportModal').then(m => ({ default: m.StoriesImportModal })));
const PublicLandingView = lazy(() => import('./components/PublicLandingView'));
const PropertyShowcase = lazy(() => import('./components/PropertyShowcase'));
const NeighborhoodPillarPublicView = lazy(() => import('./components/NeighborhoodPillarPublicView'));
const PropertyLandingsModule = lazy(() => import('./components/PropertyLandingsModule'));
const CRMModule = lazy(() => import('./components/CRMModule').then(m => ({ default: m.CRMModule })));
const ContactFormModal = lazy(() => import('./components/CRMModule').then(m => ({ default: m.ContactFormModal })));
const ContactCalendar = lazy(() => import('./components/ContactCalendar').then(m => ({ default: m.ContactCalendar })));
const CommunityManagerModule = lazy(() => import('./components/CommunityManagerModule').then(m => ({ default: m.CommunityManagerModule })));
const OrganicStatsModule = lazy(() => import('./components/OrganicStatsModule').then(m => ({ default: m.OrganicStatsModule })));
const OrganicFollowUpModule = lazy(() => import('./components/OrganicFollowUpModule').then(m => ({ default: m.OrganicFollowUpModule })));
const UserManagement = lazy(() => import('./components/UserManagement').then(m => ({ default: m.UserManagement })));
const NotificationsModule = lazy(() => import('./components/NotificationsModule').then(m => ({ default: m.NotificationsModule })));
const FilmmakerModule = lazy(() => import('./components/FilmmakerModule').then(m => ({ default: m.FilmmakerModule })));
const PerformanceImportModal = lazy(() => import('./components/PerformanceImportModal').then(m => ({ default: m.PerformanceImportModal })));
const FinanceModule = lazy(() => import('./components/FinanceModule'));
const LandingModule = lazy(() => import('./components/LandingModule'));
const UserProfileModal = lazy(() => import('./components/UserProfileModal').then(m => ({ default: m.UserProfileModal })));
const AgencyWebApp = lazy(() => import('./agency-web/AgencyWebApp'));
const AuthPortal = lazy(() => import('./components/AuthPortal').then(m => ({ default: m.AuthPortal })));
const AdminDashboardView = lazy(() => import('./components/AdminDashboardView').then(m => ({ default: m.AdminDashboardView })));
const StatsOverviewView = lazy(() => import('./components/StatsOverviewView').then(m => ({ default: m.StatsOverviewView })));
const ClientPlanView = lazy(() => import('./components/ClientPlanView').then(m => ({ default: m.ClientPlanView })));
const ProfileView = lazy(() => import('./components/ProfileView').then(m => ({ default: m.ProfileView })));
const CalendarStrategyView = lazy(() => import('./components/CalendarStrategyView').then(m => ({ default: m.CalendarStrategyView })));
const PublisherView = lazy(() => import('./components/ProductionWorkspaceView').then(m => ({ default: m.PublisherView })));
const ProductionQueueView = lazy(() => import('./components/ProductionWorkspaceView').then(m => ({ default: m.ProductionQueueView })));
const WorkspaceModals = lazy(() => import('./components/WorkspaceModals').then(m => ({ default: m.WorkspaceModals })));

const ModuleLoaderFallback: React.FC = () => (
  <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
    <div className="w-8 h-8 border-2 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
    <span className="text-[11px] font-bold uppercase tracking-widest">Cargando módulo...</span>
  </div>
);

const PublicLoaderFallback: React.FC = () => (
  <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 gap-3 text-slate-400">
    <div className="w-8 h-8 border-2 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
    <span className="text-[11px] font-bold uppercase tracking-widest">Cargando...</span>
  </div>
);

interface CustomRole {
  id: string;
  name: string;
  permissions: AppModule[];
  createdAt?: string;
}

interface NavItemProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badge?: number | string;
  onClick: () => void;
}

const NavItem: React.FC<NavItemProps> = ({ icon, label, active, badge, onClick }) => {
  return (
    <button
      onClick={onClick}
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
    </button>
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
  
  const [financeSubTab, setFinanceSubTab] = useState('dashboard');
  const [financeUnlocked, setFinanceUnlocked] = useState<boolean>(() => sessionStorage.getItem('finance_unlocked') === 'true');
  const [financePasscode, setFinancePasscode] = useState('');
  const [financePasscodeError, setFinancePasscodeError] = useState(false);
  
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [collapsedSprints, setCollapsedSprints] = useState<string[]>([]);
  const [crmInitialContactId, setCrmInitialContactId] = useState<string | null>(null);
  const [calendarSearchQuery, setCalendarSearchQuery] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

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
        isMigratingRef.current = false;
        authResolveLockRef.current.clear();
        invalidateFsCache(['users', 'user_self_', 'settings_rolePermissions', 'roles', 'clients', 'properties']);
      }
    });
    return () => unsubscribe();
  }, []);

  // Check for public landing route
  useEffect(() => {
    const handlePathAndParams = () => {
      const path = window.location.pathname;
      const params = new URLSearchParams(window.location.search);
      
      if (path === '/login') {
        setIsLoginPage(true);
        if (!isAuthenticated) {
          setIsDirectLogin(true);
          setIsLoginModalOpen(true);
        }
      } else if (params.get('login') === 'true' && !isAuthenticated) {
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
          .then((snap) => {
            if (!snap.empty) {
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

  const initialNotifLoadDoneRef = useRef(false);
  const knownNotifIdsRef = useRef<Set<string>>(new Set());

  // Reset lazy-load tracking when user signs out
  useEffect(() => {
    if (!isAuthenticated) {
      loadedModulesRef.current.clear();
      cleanedOldNotifsRef.current = false;
      cleanedTestCommentsRef.current = false;
      initialNotifLoadDoneRef.current = false;
      knownNotifIdsRef.current.clear();
    }
  }, [isAuthenticated]);

  // Subscribe only to bounded UNREAD notifications & batch-resolve pre-15/10/2026 items once
  useEffect(() => {
    if (!isAuthenticated) return;

    const cutoffDate = new Date('2026-10-15T00:00:00Z').getTime();
    const q = query(collection(db, 'notifications'), where('read', '==', false), limit(40));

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

      // Notify in-app on genuinely brand-new unread notifications arriving after initial load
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

          if (n.clientId && n.clientId !== 'all' && !belongsToAnyClient(n.clientId, allClients)) {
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
  }, [isAuthenticated, isAdmin, currentUser?.id, currentUser?.role, allClients, belongsToAnyClient]);

  // Keep Web Push subscription synchronized whenever user already granted permission, or prompt if default
  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;

    if (Notification.permission === 'granted') {
      void syncPushSubscriptionIfGranted(currentUser);
    } else if (Notification.permission === 'default') {
      const promptKey = `ec_push_prompted_${currentUser.id}`;
      const alreadyPrompted = localStorage.getItem(promptKey);
      if (!alreadyPrompted) {
        localStorage.setItem(promptKey, '1');
        const timer = setTimeout(() => {
          toast('¡Mantente al día con Estudio Coach!', {
            description: 'Activa las notificaciones push para recibir alertas instantáneas en tu celular y PC.',
            duration: 10000,
            action: {
              label: 'Activar Alertas',
              onClick: () => {
                void subscribeDeviceToPush(currentUser).then((res) => {
                  if (res.ok) {
                    toast.success('¡Notificaciones push activadas correctamente!');
                  } else if (res.reason === 'denied') {
                    toast.error('Las notificaciones están bloqueadas en tu navegador.');
                  }
                });
              }
            }
          });
        }, 2000);
        return () => clearTimeout(timer);
      }
    }
  }, [isAuthenticated, currentUser?.id, currentUser?.role]);

  // Helper to open notification target card or Notificaciones view from Push click
  const openPushNotificationTarget = useCallback((payload: {
    clientId?: string;
    targetContentId?: string;
  }) => {
    if (payload.clientId && payload.clientId !== 'all') {
      setActiveClientId(payload.clientId);
    }
    if (payload.targetContentId) {
      const targetList = allCampaigns.length > 0 ? allCampaigns : campaigns;
      const campaignWithContent = targetList.find(camp =>
        (camp.sprints || []).some(s =>
          (s.weeks || []).some(w =>
            (w.contents || []).some(c => c.id === payload.targetContentId)
          )
        )
      );
      const foundContent = (campaignWithContent?.sprints || [])
        .flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []))
        .find(c => c.id === payload.targetContentId);
      if (foundContent) {
        if (campaignWithContent?.clientId) {
          setActiveClientId(campaignWithContent.clientId);
        }
        setActiveTab('notifications');
        setSelectedContent(foundContent);
        return;
      }
    }
    setActiveTab('notifications');
  }, [allCampaigns, campaigns]);

  // Listen to Service Worker push foreground messages & notification click deep-links
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'OPEN_NOTIFICATION') {
        openPushNotificationTarget({
          clientId: data.clientId,
          targetContentId: data.targetContentId,
        });
      } else if (data.type === 'PUSH_RECEIVED_FOREGROUND' && data.payload) {
        toast.info(data.payload.title || 'Nueva Notificación', {
          description: data.payload.body || '',
          action: {
            label: 'Ver',
            onClick: () =>
              openPushNotificationTarget({
                clientId: data.payload.clientId,
                targetContentId: data.payload.targetContentId,
              }),
          },
        });
      }
    };

    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [openPushNotificationTarget]);

  // Handle cold-start deep link from tapping a mobile/PC OS notification (?openNotif=1)
  useEffect(() => {
    if (!isAuthenticated || !isDataLoaded) return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('openNotif') === '1') {
        const clientId = params.get('clientId') || undefined;
        const targetContentId = params.get('targetContentId') || undefined;
        openPushNotificationTarget({ clientId, targetContentId });
        params.delete('openNotif');
        params.delete('clientId');
        params.delete('targetContentId');
        params.delete('notifId');
        const nextQuery = params.toString();
        const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {}
  }, [isAuthenticated, isDataLoaded, openPushNotificationTarget]);

  // Notify once locally when a property hits 15-day milestone alerts within the last 48h
  useEffect(() => {
    if (!isAuthenticated || !isDataLoaded || !currentUser?.id || properties.length === 0) return;
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;

    const storageKey = `ec_pushed_prop_alerts_v1_${currentUser.id}`;
    let seenIds: Set<string>;
    try {
      seenIds = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]'));
    } catch {
      seenIds = new Set();
    }

    const clientProps = properties.filter(p => belongsToAnyClient(p.clientId, allClients));
    const alerts = buildPropertySystemAlerts(clientProps, allClients).filter(a => !a.isResolved);
    const recentCutoffMs = Date.now() - 48 * 60 * 60 * 1000;
    let changed = false;

    for (const alert of alerts) {
      if (seenIds.has(alert.id)) continue;
      seenIds.add(alert.id);
      changed = true;
      const createdMs = alert.createdAt ? new Date(alert.createdAt).getTime() : 0;
      if (createdMs >= recentCutoffMs) {
        void showLocalSystemNotification({
          title: alert.title,
          body: alert.body,
          tag: alert.id,
          clientId: alert.clientId,
          notificationId: alert.id,
        });
      }
    }

    if (changed) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(Array.from(seenIds).slice(-300)));
      } catch {}
    }
  }, [isAuthenticated, isDataLoaded, currentUser?.id, properties, allClients, belongsToAnyClient]);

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

      // 1. Always verify directly against server first so stale localStorage flags cannot hide an existing editor/designer profile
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

  // Resolve currentUser directly + fetch users via cache-first IndexedDB strategy
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    const loadUserAndDirectory = async () => {
      try {
        if (authUser && !isMigratingRef.current) {
          isMigratingRef.current = true;
          try {
            const resolvedUser = await resolveAuthUserDocument(authUser);
            if (!cancelled && resolvedUser) {
              setCurrentUser(resolvedUser);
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

        // Load user directory via IndexedDB cache-first strategy (TTL 6h)
        const dbUsers = await getDocsSmart<User>(collection(db, 'users'), 'users', { ttlMs: FS_TTL_STATIC });
        if (!cancelled) {
          setAllUsers(dbUsers);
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

    loadUserAndDirectory();
    return () => { cancelled = true; };
  }, [isAuthenticated, authUser, resolveAuthUserDocument]);

  // Keep Equipo y Roles fresh from Firestore whenever entering the users tab
  useEffect(() => {
    if (!isAuthenticated || !currentUser.id || activeTab !== 'users') return;
    let cancelled = false;
    getDocsSmart<User>(collection(db, 'users'), 'users', { forceRefresh: true })
      .then((freshUsers) => {
        if (!cancelled && freshUsers.length > 0) {
          setAllUsers(freshUsers);
          const refreshedSelf = freshUsers.find(u => u.id === currentUser.id);
          if (refreshedSelf) {
            setCurrentUser(prev => ({
              ...refreshedSelf,
              role: (refreshedSelf.email || '').toLowerCase().trim() === PRIMARY_ADMIN_EMAIL ? 'admin' : refreshedSelf.role
            }));
          }
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isAuthenticated, currentUser.id, activeTab]);

  // Cache-first fetch of core reference collections (clients, roles, settings)
  useEffect(() => {
    if (!isAuthenticated || !currentUser.id) return;
    let cancelled = false;

    const loadReferenceData = async () => {
      try {
        const [allC, rolesList, quartersData, rolePermsData] = await Promise.all([
          getDocsSmart<Client>(collection(db, 'clients'), 'clients', { ttlMs: FS_TTL_OPERATIONAL }),
          getDocsSmart<CustomRole>(collection(db, 'roles'), 'roles', { ttlMs: FS_TTL_OPERATIONAL }),
          getDocSmart<QuarterSettings>(doc(db, 'settings', 'quarters'), 'settings_quarters', { ttlMs: FS_TTL_STATIC }),
          getDocSmart<Record<string, any>>(doc(db, 'settings', 'rolePermissions'), 'settings_rolePermissions', { ttlMs: FS_TTL_OPERATIONAL })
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

        setAllRoles(rolesList);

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
          setLoading(false);
          setIsDataLoaded(true);
        }
      }
    };

    loadReferenceData();
    return () => { cancelled = true; };
  }, [isAuthenticated, currentUser.id, isAdmin]);

  // Cache-first load for workspace campaigns (scoped by assigned clients for non-admin/director roles)
  useEffect(() => {
    if (!isAuthenticated || !currentUser.id || !isDataLoaded) return;
    let cancelled = false;

    const loadCampaigns = async () => {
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
            if (!cancelled) {
              campaignsSnapshotReadyRef.current = true;
              setAllCampaigns([]);
            }
            return;
          }
          if (allowedKeys.length <= 10) {
            q = query(collection(db, 'campaigns'), where('clientId', 'in', allowedKeys));
            cacheKey = `campaigns_scoped_${currentUser.id}`;
          }
        }

        const docs = await getDocsSmart<Campaign>(q, cacheKey, { ttlMs: FS_TTL_MEDIUM });
        if (!cancelled) {
          campaignsSnapshotReadyRef.current = true;
          setAllCampaigns(docs);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'campaigns');
      }
    };

    loadCampaigns();
    return () => { cancelled = true; };
  }, [isAuthenticated, currentUser.id, isDataLoaded, isAdmin, isDirector, clients]);

  // Lazy-load secondary collections ONLY when the user opens a tab/modal that consumes them (client-scoped where safe)
  useEffect(() => {
    if (!isAuthenticated || !currentUser.id || !isDataLoaded) return;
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
        const docs = await getDocsSmart<Follower>(fQuery, fCacheKey, { ttlMs: FS_TTL_OPERATIONAL });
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
        const docs = await getDocsSmart<OrganicFollow>(oQuery, oCacheKey, { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) {
          setAllOrganicFollows((prev) => mergeClientScopedList(prev, docs, activeClientKeys));
        }
      });
    }

    // Lazy-load properties only in modules that consume property catalog/alerts
    if (
      ['properties', 'crm', 'appointments', 'anuncios', 'filmmaker', 'calendar', 'cliente', 'landing', 'admin', 'stats', 'property_landings'].includes(activeTab) ||
      Boolean(selectedContent)
    ) {
      let propQuery: any = collection(db, 'properties');
      let propCacheKey = 'properties_all';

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
            setAllProperties(allProps);
          }
        });
      }
    }

    if (activeTab === 'notifications') {
      ensureCollection(`tasks_${activeQuarter}`, async () => {
        const docs = await getDocsSmart<Task>(
          query(collection(db, 'tasks'), where('quarter', '==', activeQuarter)),
          `tasks_${activeQuarter}`,
          { ttlMs: FS_TTL_OPERATIONAL }
        );
        if (!cancelled) setAllTasks(docs);
      });
    }

    if (['cliente'].includes(activeTab)) {
      ensureCollection(`minutes_${activeQuarter}`, async () => {
        const quarterMinutes = await getDocsSmart<MeetingMinute>(
          query(collection(db, 'minutes'), where('quarter', '==', activeQuarter)),
          `minutes_${activeQuarter}`,
          { ttlMs: FS_TTL_OPERATIONAL }
        );
        if (!cancelled) {
          setAllMinutes(prev => {
            const otherQuarters = prev.filter(m => m.quarter !== activeQuarter);
            return [...otherQuarters, ...quarterMinutes];
          });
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
        const allC = await getDocsSmart<Contact>(contactsQuery, contactsCacheKey, { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) {
          setAllContacts((prev) => mergeClientScopedList(prev, allC, activeClientKeys));
          setMatrizDeDatos((prev) => mergeClientScopedList(prev, allC, activeClientKeys));
        }
      });
    }

    if (!isClient && ['landing'].includes(activeTab)) {
      ensureCollection('leads', async () => {
        const docs = await getDocsSmart<LandingLead>(collection(db, 'leads'), 'leads', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) setAllLeads(docs);
      });
    }

    return () => { cancelled = true; };
  }, [isAuthenticated, currentUser.id, isDataLoaded, isClient, isAdmin, isDirector, clients, activeClientId, selectedClientObj, activeTab, activeQuarter, Boolean(selectedContent), Boolean(selectedTask)]);

  useEffect(() => {
    if (!messaging) return;
    const unsubscribe = onMessage(messaging, (payload) => {
      console.log('Foreground push notification:', payload);
      toast.success(payload.notification?.title || 'Nueva Notificación', {
        description: payload.notification?.body || '',
        duration: 5000,
      });
    });
    return () => unsubscribe();
  }, []);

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

  useEffect(() => {
    const anyModalOpen = !!(
      selectedContent || deleteConfirmation || deleteSprintConfirmation || 
      addingToWeek || isFeedbackModalOpen || isClientPickerOpen || 
      isTemplateModalOpen || isRankingModalOpen || isImportModalOpen || isSelectingQuickAccess
    );

    if (anyModalOpen) {
      window.history.pushState({ modal: true }, "");
    }
  }, [
    !!selectedContent, !!deleteConfirmation, !!deleteSprintConfirmation, !!addingToWeek,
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
  useEffect(() => {
    sprintsRef.current = sprints;
  }, [sprints]);

  const activeClientIdRef = React.useRef(activeClientId);
  const activeQuarterRef = React.useRef(activeQuarter);
  useEffect(() => {
    activeClientIdRef.current = activeClientId;
    activeQuarterRef.current = activeQuarter;
  }, [activeClientId, activeQuarter]);

  // Only runs every 30 minutes and strictly for admin users
  useEffect(() => {
    if (!isAuthenticated || currentUser.role !== 'admin' || sprints.length === 0) return;

    const performBackup = async () => {
      const currentSprints = sprintsRef.current;
      const cid = activeClientIdRef.current;
      const q = activeQuarterRef.current;
      if (!currentSprints || currentSprints.length === 0) return;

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
  }, [isAuthenticated, currentUser.email, currentUser.role]);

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

    return filteredSprints;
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

  const handleSprintDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = sprints.findIndex((s) => s.id === active.id);
      const newIndex = sprints.findIndex((s) => s.id === over.id);
      
      const nextSprints = arrayMove(sprints, oldIndex, newIndex) as CalendarSprint[];
      syncCampaignSprints(nextSprints);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragId(null);
    
    if (!over) return;

    const contentId = active.id as string;
    const overId = over.id as string; // This could be a week ID or another content ID

    // Only Admin, Director and CM can move
    if (!isDirector && currentUser.role !== 'cm') {
      toast.info("Solo el Administrador, Director y Community Manager pueden reorganizar contenidos.");
      return;
    }

    // Find source and destination
    let sourceContent: CalendarContent | null = null;
    let sourceSprintId = '';
    let sourceWeekNum = 0;

    sprints.forEach(s => {
      s.weeks.forEach(w => {
        const found = w.contents.find(c => c.id === contentId);
        if (found) {
          sourceContent = found;
          sourceSprintId = s.id;
          sourceWeekNum = w.weekNumber;
        }
      });
    });

    if (!sourceContent) return;

    // Determine target week
    let targetWeekNum = 0;
    let targetSprintId = '';

    // Check if dropped on a week ID (format: week-{sprintId}-{weekNum})
    if (overId.startsWith('week-')) {
      const parts = overId.split('-');
      targetSprintId = parts[1];
      targetWeekNum = parseInt(parts[2]);
    } else {
      // Dropped on another content, find its week
      sprints.forEach(s => {
        s.weeks.forEach(w => {
          if (w.contents.some(c => c.id === overId)) {
            targetSprintId = s.id;
            targetWeekNum = w.weekNumber;
          }
        });
      });
    }

    if (!targetWeekNum || !targetSprintId) return;

    // Handle both move and reorder
    const nextSprints = sprints.map(s => {
      const newWeeks = s.weeks.map(w => {
        // Case 1: Reorder within same week
        if (s.id === sourceSprintId && w.weekNumber === sourceWeekNum && 
            s.id === targetSprintId && w.weekNumber === targetWeekNum) {
          const oldIndex = w.contents.findIndex(c => c.id === contentId);
          const newIndex = w.contents.findIndex(c => c.id === overId);
          if (newIndex !== -1 && oldIndex !== newIndex) {
            return { ...w, contents: arrayMove(w.contents, oldIndex, newIndex) };
          }
          return w;
        }

        // Case 2: Move between weeks
        // Remove from source week
        if (s.id === sourceSprintId && w.weekNumber === sourceWeekNum) {
          return { ...w, contents: w.contents.filter(c => c.id !== contentId) };
        }
        // Add to target week
        if (s.id === targetSprintId && w.weekNumber === targetWeekNum) {
          const moveComment: ContentComment = {
            id: Math.random().toString(36).substr(2, 9),
            author: currentUser.name,
            text: `📍 Tarjeta movida de la Semana ${sourceWeekNum} a la Semana ${targetWeekNum}`,
            timestamp: new Date().toISOString(),
            role: currentUser.role
          };
          const updatedContent = { 
            ...sourceContent!, 
            feedbackHistory: [...(sourceContent!.feedbackHistory || []), moveComment]
          };
          
          // Reorder logic if dropping on another content in target week
          const overIndex = w.contents.findIndex(c => c.id === overId);
          if (overIndex !== -1) {
             const newContents = [...w.contents];
             newContents.splice(overIndex, 0, updatedContent);
             return { ...w, contents: newContents };
          }
          
          return { ...w, contents: [...w.contents, updatedContent] };
        }
        return w;
      });
      return { ...s, weeks: newWeeks };
    });

    syncCampaignSprints(nextSprints);
  };

  const parseCalendarFallback = (json: Record<string, unknown>[]) => {
      if (!Array.isArray(json)) return { sprints: [] };

      // Helper to find column value by prefix or substring match and normalized accents
      const getVal = (row: Record<string, unknown>, ...keys: string[]) => {
          const rowKeys = Object.keys(row);
          // First pass: exact matches
          for (const key of keys) {
              const targetKey = key.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
              const found = rowKeys.find(k => {
                  const normalizedK = k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
                  return normalizedK === targetKey;
              });
              if (found && row[found] !== undefined && row[found] !== null && String(row[found]).trim() !== '') {
                  return String(row[found]).trim();
              }
          }
          
          // Second pass: substring matches
          for (const key of keys) {
              const targetKey = key.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
              const found = rowKeys.find(k => {
                  const normalizedK = k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
                  return normalizedK.includes(targetKey);
              });
              if (found && row[found] !== undefined && row[found] !== null && String(row[found]).trim() !== '') {
                 return String(row[found]).trim();
              }
          }
          return ''; // Try exact generic fallback later if needed
      };

      // Specialty helper for description to avoid matching "Copy Portada"
      const getValDesc = (row: Record<string, unknown>) => {
          const rowKeys = Object.keys(row);
          const targets = ['cuerpo', 'descrip', 'copy desc', 'copy de la descrip'];
          for (const target of targets) {
              const found = rowKeys.find(k => k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(target));
              if (found && row[found] !== undefined && row[found] !== null && String(row[found]).trim() !== '') return String(row[found]).trim();
          }
          // fallback to just "copy" but ensure it's not "copy portada"
          const foundCopy = rowKeys.find(k => {
              const mk = k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
              return mk.includes('copy') && !mk.includes('portada') && !mk.includes('titulo');
          });
          if (foundCopy && row[foundCopy] !== undefined && row[foundCopy] !== null && String(row[foundCopy]).trim() !== '') return String(row[foundCopy]).trim();
          return '';
      };

      // Group by sprints
      const sprintsData: Record<number, any> = {};
      
      json.forEach((row) => {
          const semanaStr = getVal(row, 'semana', 'week');
          if (!semanaStr) return; // Skip rows without week

          const weekNumMatch = semanaStr.match(/\d+/);
          const weekNum = weekNumMatch ? parseInt(weekNumMatch[0]) : 1;
          
          const sprintStr = getVal(row, 'sprint');
          const sprintNumMatch = sprintStr.match(/\d+/);
          const sprintNum = sprintNumMatch ? parseInt(sprintNumMatch[0]) : Math.ceil(weekNum / 2);
          
          if (!sprintsData[sprintNum]) {
            sprintsData[sprintNum] = {
              name: getVal(row, 'nombre del sprint', 'sprint name') || `Sprint ${sprintNum}`,
              goal: getVal(row, 'objetivo del sprint', 'sprint goal', 'objetivo') || 'Objetivo importado',
              weeks: {}
            };
          }
          
          // Update name/goal if present in any row for this sprint
          const rowSprintName = getVal(row, 'nombre del sprint', 'sprint name');
          const rowSprintGoal = getVal(row, 'objetivo del sprint', 'sprint goal', 'objetivo');
          if (rowSprintName) sprintsData[sprintNum].name = rowSprintName;
          if (rowSprintGoal) sprintsData[sprintNum].goal = rowSprintGoal;

          if (!sprintsData[sprintNum].weeks[weekNum]) {
            sprintsData[sprintNum].weeks[weekNum] = [];
          }

          const id = Math.random().toString(36).substr(2, 9);
          sprintsData[sprintNum].weeks[weekNum].push({
              id,
              title: getVal(row, 'titulo del contenido', 'título del contenido', 'portada', 'titulo', 'title', 'tema', 'idea') || 'Sin título',
              format: getVal(row, 'formato', 'format', 'pilar', 'categoria', 'tipo') || 'Reel',
              script: getVal(row, 'guion (script para reel)', 'guion (script para reels)', 'guion', 'script', 'texto') || '',
              descriptionCopy: getVal(row, 'cuerpo de la descripción', 'cuerpo de la descripcion', 'copy de leyenda (ig/fb)', 'copy descripcion', 'texto del posteo') || getValDesc(row),
              deliveryDate: getVal(row, 'fecha de entrega', 'entrega', 'delivery', 'fecha') || '',
              publishDate: getVal(row, 'fecha de publicación', 'fecha publicación', 'fecha de publicacion', 'publicacion', 'publicación', 'publica', 'publish') || '',
              driveFinalUrl: getVal(row, 'link drive (final)', 'drive (final)', 'drive final', 'drive', 'link', 'url') || '',
              coverDriveUrl: getVal(row, 'link drive (portada)', 'drive (portada)', 'drive portada') || '',
              photosProcessUrl: getVal(row, 'link drive (recursos/crudos)', 'drive (recursos', 'recursos', 'crudos') || '',
              coverCopy: getVal(row, 'copy de la portada', 'copy portada') || '',
              designCopy: getVal(row, 'cuerpo del diseño (imágenes/carrusel)', 'cuerpo del diseño', 'cuerpo del diseno', 'cuerpo', 'imágenes/carrusel', 'imagenes') || '',
              propertyId: getVal(row, 'rubro', 'categoria', 'categoría') || undefined,
              status: 'Pendiente',
              createdAt: new Date().toLocaleDateString()
          });
      });

      // Create sprints from the grouped data and sort them
      const sortedSprintNums = Object.keys(sprintsData).map(Number).sort((a, b) => a - b);
      
      const sprints = sortedSprintNums.map(sNum => {
          const sData = sprintsData[sNum];
          const sortedWeekNums = Object.keys(sData.weeks).map(Number).sort((a, b) => a - b);
          
          return {
              id: `s${sNum}_${Math.random().toString(36).substr(2, 5)}`,
              name: sData.name,
              goal: sData.goal,
              weeks: sortedWeekNums.map(wNum => ({
                  weekNumber: wNum,
                  contents: sData.weeks[wNum]
              }))
          };
      });

      return { sprints };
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
      const processedSprints = data.sprints.map((s: CalendarSprint) => ({
        ...s,
        id: Math.random().toString(36).substr(2, 9),
        weeks: (s.weeks || []).map((w: Record<string, any>) => ({
          ...w,
          contents: (w.contents || []).map((c: Record<string, any>) => ({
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
    const { utils, writeFile } = await import('xlsx');
    const ws = utils.aoa_to_sheet([
      [
        'Semana', 'Sprint', 'Formato (Reel/Diseño Fijo/Carrusel)', 'Título del Contenido', 
        'Rubro / Categoría', 'Copy de la Portada', 'Guion (Script para Reel)', 
        'Cuerpo del Diseño (Imágenes/Carrusel)', 'Cuerpo de la Descripción', 
        'Fecha de Entrega', 'Fecha de Publicación', 'Link Drive (Final)', 
        'Link Drive (Portada)', 'Link Drive (Recursos/Crudos)'
      ],
      [
        '1', '1', 'Reel', 'Tips de decoración', 
        'Arquitectura', '', 'Hola, en este reel vamos a...', 
        '', 'Descubre las tendencias de este año...', 
        '2026-05-10', '2026-05-12', 'https://drive.google.com/open?id=...', 
        '', 'https://drive.google.com/open?id=...'
      ],
      [
        '1', '1', 'Carrusel', 'Tendencias anuales', 
        'Diseño', 'Tendencias 2026', '', 
        'P1: Algo, P2: Otro', 'Deslizá para ver las mejores opciones...', 
        '2026-05-11', '2026-05-14', 'https://drive.google.com/open?id=...', 
        'https://drive.google.com/open?id=...', 'https://drive.google.com/open?id=...'
      ]
    ]);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, "Calendario");
    writeFile(wb, "Plantilla_Calendario_Coach.xlsx");
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsImporting(true);
      const { read, utils } = await import('xlsx');
      const data = await file.arrayBuffer();
      const workbook = read(data);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      // Read as arrays to find the header row
      const jsonArrays = utils.sheet_to_json<any[]>(worksheet, { header: 1, raw: false, defval: "" });
      
      let headerRowIdx = 0;
      let maxScore = -1;
      
      for (let i = 0; i < Math.min(30, jsonArrays.length); i++) {
          const row = jsonArrays[i];
          if (!Array.isArray(row)) continue;
          let score = 0;
          const rowStr = row.map(c => String(c).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')).join(' ');
          
          if (rowStr.includes('semana')) score += 2;
          if (rowStr.includes('sprint')) score += 2;
          if (rowStr.includes('titulo') || rowStr.includes('title') || rowStr.includes('portada') || rowStr.includes('idea')) score += 2;
          if (rowStr.includes('formato') || rowStr.includes('format') || rowStr.includes('tipo')) score += 2;
          if (rowStr.includes('guion') || rowStr.includes('script') || rowStr.includes('texto')) score += 2;
          if (rowStr.includes('copy') || rowStr.includes('descrip')) score += 2;
          
          if (score > maxScore) {
              maxScore = score;
              headerRowIdx = i;
          }
      }
      
      // Now re-parse with the actual header row
      const jsonObjects = utils.sheet_to_json<Record<string, unknown>>(worksheet, { range: headerRowIdx, raw: false, defval: "" });
      handleImportCalendar(jsonObjects);
    } catch (error) {
      console.error('Error parsing file:', error);
      toast.error('Error al leer el archivo Excel/CSV.');
    } finally {
      setIsImporting(false);
      // Reset input so the same file can be selected again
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

  const updateContentField = (contentId: string, field: keyof CalendarContent, value: string | number | boolean | null) => {
    updateContentFields(contentId, { [field]: value });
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
              notifClientId || (activeClientId !== 'all' ? activeClientId : c.memberId)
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
          notifClientId || (activeClientId !== 'all' ? activeClientId : undefined)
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
    const nextSprints = sprints.map(s => s.id === sprintId ? { ...s, [field]: value } : s);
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
        activeClientId !== 'all' ? activeClientId : undefined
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
      role: role as any,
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

  // Clean up any test comments (Sofia & Santiago) once per session (admins only)
  useEffect(() => {
    if (!isAuthenticated || !isAdmin || allCampaigns.length === 0 || cleanedTestCommentsRef.current) return;
    cleanedTestCommentsRef.current = true;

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
    if (isDirectLogin || isLoginPage) {
      return (
        <Suspense fallback={<PublicLoaderFallback />}>
          <AuthPortal
            mode="page"
            loginError={loginError}
            setLoginError={setLoginError}
            resetPasswordCode={resetPasswordCode}
            setResetPasswordCode={setResetPasswordCode}
            onSubmitLogin={handleLogin}
            onGoogleLogin={handleGoogleLogin}
            onExitToWeb={() => {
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
            {isModuleAllowed('prioridades') && <NavItem icon={<Zap size={20} />} label="Prioridades" active={activeTab === 'prioridades'} onClick={() => handleNavSelect('prioridades')} />}
            {isModuleAllowed('notifications') && (
              <NavItem 
                icon={<Bell size={20} />} 
                label="Notificaciones" 
                active={activeTab === 'notifications'} 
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
              {isModuleAllowed('calendar') && <NavItem icon={<Calendar size={20} />} label="Calendario" active={activeTab === 'calendar'} onClick={() => handleNavSelect('calendar')} />}
              {isModuleAllowed('filmmaker') && <NavItem icon={<Camera size={18} />} label="Producciones" active={activeTab === 'filmmaker'} onClick={() => handleNavSelect('filmmaker')} />}
              {isModuleAllowed('editor') && <NavItem icon={<MousePointerClick size={18} />} label="Edición de Video" active={activeTab === 'editor'} onClick={() => handleNavSelect('editor')} />}
              {isModuleAllowed('diseno') && <NavItem icon={<Palette size={18} />} label="Diseño Grafico" active={activeTab === 'diseno'} onClick={() => handleNavSelect('diseno')} />}
              {isModuleAllowed('publicador') && <NavItem icon={<Share2 size={18} />} label="Publicación" active={activeTab === 'publicador'} onClick={() => handleNavSelect('publicador')} />}
              {isModuleAllowed('stats') && <NavItem icon={<TrendingUp size={18} />} label={`Reporte ${activeQuarter}`} active={activeTab === 'stats'} onClick={() => handleNavSelect('stats')} />}
          </div>
      </div>
      )}

      {(isModuleAllowed('community_manager') || isModuleAllowed('seguimiento_organico')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Social Media</label>
          <div className="space-y-1">
              {isModuleAllowed('seguimiento_organico') && <NavItem icon={<Compass size={20} />} label="Seguimiento Orgánico" active={activeTab === 'seguimiento_organico'} onClick={() => handleNavSelect('seguimiento_organico')} />}
              {isModuleAllowed('community_manager') && <NavItem icon={<Users size={20} />} label="Sobre la audiencia" active={activeTab === 'community_manager'} onClick={() => handleNavSelect('community_manager')} />}
              {isModuleAllowed('community_manager') && <NavItem icon={<Star size={18} />} label="Cercanía" active={activeTab === 'cercania'} onClick={() => handleNavSelect('cercania')} />}
              {isModuleAllowed('community_manager') && <NavItem icon={<LineChart size={20} />} label="Estadísticas Orgánico" active={activeTab === 'estadisticas_organico'} onClick={() => handleNavSelect('estadisticas_organico')} />}
          </div>
      </div>
      )}
      
      {(isModuleAllowed('anuncios') || isModuleAllowed('landing') || isModuleAllowed('property_landings') || isModuleAllowed('pixel_guide')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Captación y Relaciones</label>
          <div className="space-y-1">
              {isModuleAllowed('anuncios') && <NavItem icon={<Megaphone size={18} />} label="Ads y Campaña" active={activeTab === 'anuncios'} onClick={() => handleNavSelect('anuncios')} />}
              {isModuleAllowed('landing') && <NavItem icon={<Sparkles size={18} />} label="Landing Pages" active={activeTab === 'landing'} onClick={() => handleNavSelect('landing')} />}
              {isModuleAllowed('property_landings') && <NavItem icon={<Video size={18} />} label="Landings Propiedades (SEO)" active={activeTab === 'property_landings'} onClick={() => handleNavSelect('property_landings')} />}
              {isModuleAllowed('pixel_guide') && <NavItem icon={<Globe size={18} />} label="Guía Pixel y Reseñas" active={activeTab === 'pixel_guide'} onClick={() => handleNavSelect('pixel_guide')} />}
          </div>
      </div>
      )}

      {(isModuleAllowed('properties') || isModuleAllowed('cliente') || isModuleAllowed('brand')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Cliente</label>
          <div className="space-y-1">
              {isModuleAllowed('properties') && <NavItem icon={<Presentation size={18} />} label="Cartera Activa" active={activeTab === 'properties'} onClick={() => handleNavSelect('properties')} />}
              {isModuleAllowed('cliente') && <NavItem icon={<Rocket size={18} />} label="Plan de MKT" active={activeTab === 'cliente'} onClick={() => handleNavSelect('cliente')} />}
              {isModuleAllowed('brand') && <NavItem icon={<Fingerprint size={18} />} label="ADN de Marca" active={activeTab === 'brand'} onClick={() => handleNavSelect('brand')} />}
          </div>
      </div>
      )}

      {(isModuleAllowed('finance') || isModuleAllowed('admin')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Administración</label>
          <div className="space-y-1">
              {isModuleAllowed('finance') && <NavItem icon={<DollarSign size={20} />} label="Contable" active={activeTab === 'finance'} onClick={() => handleNavSelect('finance')} />}
              {isModuleAllowed('admin') && <NavItem icon={<LayoutDashboard size={20} />} label="Administración" active={activeTab === 'admin'} onClick={() => handleNavSelect('admin')} />}
          </div>
      </div>
      )}

      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Capital Humano</label>
          <div className="space-y-1">
              {isModuleAllowed('users') && <NavItem icon={<Users size={20} />} label="Equipo y Roles" active={activeTab === 'users'} onClick={() => handleNavSelect('users')} />}
              <NavItem icon={<UserIcon size={18} />} label="Mi Cuenta" active={activeTab === 'profile'} onClick={() => handleNavSelect('profile')} />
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
              onClick={() => {
                setActiveTab('notifications');
              }}
              title="Ver comentarios pendientes de resolver"
              className="relative p-2 text-slate-400 hover:text-blue-600 transition-colors ml-2 cursor-pointer"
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
          <DndContext 
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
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
                      setActiveClientId(campaignWithContent.clientId);
                    }
                    setSelectedContent(content);
                  }
                }}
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
              />
            )}


            {/* GLOBAL MODAL for Leads -> CRM conversion */}
            <AnimatePresence>
              {selectedLeadForCRM && (
                <ContactFormModal 
                  contact={selectedLeadForCRM}
                  properties={(activeClientId === 'all' || !activeClientId) ? properties : properties.filter(p => p.clientId === activeClientId)}
                  onClose={() => {
                      setSelectedLeadForCRM(null);
                      setOriginalLeadId(null);
                  }}
                  onSave={async (c) => {
                    try {
                      // Ensure ID is set properly if it was a temp one
                      const contactId = c.id.startsWith('contact_from_lead_') ? c.id : `contact_${Date.now()}`;
                      const contactToSave = { ...c, id: contactId };
                      
                      // Update local state for fast UI
                      setAllContacts(prev => [contactToSave, ...prev]);
                      
                      const { setDoc, doc } = await import('firebase/firestore');
                      await setDoc(doc(db, 'contacts', contactId), contactToSave);
                      invalidateFsCache('contacts');
                      toast.success("Datos guardados correctamente");
                      
                      // If there was an original lead, update its status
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
              )}
            </AnimatePresence>

            {/* GLOBAL MODAL for user profile */}
            {isProfileModalOpen && (
              <UserProfileModal 
                isOpen={isProfileModalOpen}
                onClose={() => setIsProfileModalOpen(false)}
                user={currentUser}
                onUpdate={(updated) => {
                  setCurrentUser(updated);
                  setAllUsers(prev => prev.map(u => u.id === updated.id ? updated : u));
                }}
              />
            )}

            {/* GLOBAL MODALS - Available in all tabs */}
            <AnimatePresence>
              {selectedContent && (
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
                  />
                </div>
              )}
            </AnimatePresence>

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

            <AnimatePresence>
              {selectedProperty && (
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
                        activeClientId={activeClientId}
                        onCreateContent={handleAddContentFromProperty}
                      />
                    </motion.div>
                  </div>
                </div>
              )}
            </AnimatePresence>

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
                activeClientId={activeClientId}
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
              <div className="flex flex-col items-center justify-center min-h-[60vh] p-6">
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="bg-[#0F172A] text-white p-10 rounded-[40px] shadow-2xl max-w-md w-full text-center border border-slate-800 space-y-6 relative overflow-hidden"
                >
                  <div className="w-20 h-20 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-3xl mx-auto flex items-center justify-center shadow-lg">
                    <ShieldCheck size={40} />
                  </div>

                  <div>
                    <span className="text-[9px] font-black uppercase tracking-[0.3em] text-blue-400 bg-blue-500/10 px-3.5 py-1 rounded-full border border-blue-500/20">
                      ACCESO PROTEGIDO
                    </span>
                    <h3 className="text-2xl font-black italic uppercase tracking-tight mt-3">Módulo Contable</h3>
                    <p className="text-xs text-slate-400 mt-2 font-medium leading-relaxed">
                      Ingresa el código de seguridad de 8 dígitos para acceder a la gestión contable y financiera.
                    </p>
                  </div>

                  <form 
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (financePasscode.trim() === '25112605') {
                        setFinanceUnlocked(true);
                        sessionStorage.setItem('finance_unlocked', 'true');
                        setFinancePasscodeError(false);
                        setFinancePasscode('');
                        toast.success('Acceso contable concedido');
                      } else {
                        setFinancePasscodeError(true);
                        toast.error('Código de acceso incorrecto');
                      }
                    }}
                    className="space-y-4 pt-2"
                  >
                    <div className="relative">
                      <input 
                        type="password"
                        maxLength={8}
                        value={financePasscode}
                        onChange={(e) => {
                          setFinancePasscode(e.target.value);
                          if (financePasscodeError) setFinancePasscodeError(false);
                        }}
                        placeholder="••••••••"
                        className={`w-full bg-slate-900 border-2 rounded-2xl px-5 py-4 text-center font-mono font-bold text-2xl tracking-[0.4em] text-white outline-none transition-all placeholder:text-slate-600 ${
                          financePasscodeError ? 'border-red-500 ring-4 ring-red-500/20' : 'border-slate-800 focus:border-blue-500'
                        }`}
                        autoFocus
                      />
                    </div>

                    {financePasscodeError && (
                      <p className="text-xs text-red-400 font-bold uppercase tracking-wider">Código de acceso incorrecto</p>
                    )}

                    <button 
                      type="submit"
                      className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-[0.2em] rounded-2xl transition-all shadow-lg shadow-blue-600/30 italic cursor-pointer"
                    >
                      Verificar Código
                    </button>
                  </form>
                </motion.div>
              </div>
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
                  selectedClientId={activeClientId}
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
                  onTabChange={(tab: "resumen" | "equipo" | "clientes") => setFinanceSubTab(tab)}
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
                onCampaignsReloaded={(rawCamps) => { setAllCampaigns(rawCamps); invalidateFsCache('campaigns'); }}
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
                         type: propToStore.type || '',
                         status: propToStore.status || '',
                         exclusivityTime: propToStore.exclusivityTime || '',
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
                  activeClientId={activeClientId}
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
                onSprintDragEnd={handleSprintDragEnd}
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

            {isProductionView && activeTab !== 'filmmaker' && activeTab !== 'publicador' && (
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
                      setActiveClientId(campaignWithContent.clientId);
                    }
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

                {/* Ranking Modal */}
                {isRankingModalOpen && (
                  <ContentRankingModal 
                    isOpen={isRankingModalOpen}
                    onClose={() => setIsRankingModalOpen(false)}
                    contents={(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])).filter(c => c.status === 'Publicado' || !!c.metrics)}
                    onSelectContent={setSelectedContent}
                  />
                )}

                {/* Performance Modal */}
                {isPerformanceModalOpen && (
                  <PerformanceModal 
                    isOpen={isPerformanceModalOpen}
                    onClose={() => setIsPerformanceModalOpen(false)}
                    sprints={allClientSprints}
                    contents={(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []))}
                    activeQuarter={activeQuarter}
                    onOpenImport={() => setIsImportModalOpen(true)}
                  />
                )}

                {isStoriesRankingModalOpen && (
                  <StoriesRankingModal 
                    isOpen={isStoriesRankingModalOpen}
                    onClose={() => setIsStoriesRankingModalOpen(false)}
                    stories={(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.storyProposals || [])).filter(s => !!s.metrics)}
                  />
                )}

                {isStoriesPerformanceModalOpen && (
                  <StoriesPerformanceModal 
                    isOpen={isStoriesPerformanceModalOpen}
                    onClose={() => setIsStoriesPerformanceModalOpen(false)}
                    sprints={allClientSprints}
                    onOpenImport={() => setIsStoriesImportModalOpen(true)}
                    activeQuarter={activeQuarter}
                  />
                )}

                {isStoriesImportModalOpen && (
                  <StoriesImportModal 
                    isOpen={isStoriesImportModalOpen}
                  onClose={() => setIsStoriesImportModalOpen(false)}
                  sprints={visibleSprints}
                  activeQuarter={activeQuarter}
                  onImport={async (importedData, dailyAggregates) => {
                    setIsImporting(true);
                    try {
                      // Logic now groups by week/sprint identified in the modal
                      const updatesByCampaign: Record<string, { sprints: CalendarSprint[], dailyMetrics: Record<string, ContentMetrics> }> = {};
                      
                      // Find the "main" campaign for this client/quarter to store global metrics
                      const mainCampaign = (activeClientId === 'all' || !activeClientId)
                        ? campaigns.find(() => true)
                        : campaigns.find(c => matchesCampaignClient(c, activeClientId, allClients, selectedClientObj));

                      if (mainCampaign) {
                        const processedDailyMetrics = { ...(mainCampaign.dailyMetrics || {}) };
                        Object.entries(dailyAggregates).forEach(([date, m]: [string, any]) => {
                          const existing = processedDailyMetrics[date] || {};

                          // Calculate new global metrics by replacing only stories contribution
                          const oldStoriesViews = existing.storiesViews || 0;
                          const oldStoriesReach = existing.storiesReach || 0;
                          const oldStoriesLikes = existing.storiesLikes || 0;
                          const oldStoriesShares = existing.storiesShares || 0;
                          const oldStoriesReplies = existing.storiesReplies || 0;
                          const oldStoriesFollows = existing.storiesFollows || 0;
                          const oldStoriesSaves = existing.storiesSaves || 0;
                          const oldStoriesClicks = existing.storiesClicks || 0;

                          processedDailyMetrics[date] = {
                            ...existing,
                            // Global updates: Global = Global - OldStories + NewStories
                            views: (existing.views || 0) - oldStoriesViews + m.views,
                            reach: (existing.reach || 0) - oldStoriesReach + m.reach,
                            likes: (existing.likes || 0) - oldStoriesLikes + m.likes,
                            shares: (existing.shares || 0) - oldStoriesShares + m.shares,
                            comments: (existing.comments || 0) - oldStoriesReplies + (m.replies || 0),
                            follows: (existing.follows || 0) - oldStoriesFollows + m.follows,
                            saves: (existing.saves || 0) - oldStoriesSaves + m.saves,
                            clicks: (existing.clicks || 0) - oldStoriesClicks + m.linkClicks,
                            
                            // Specific Stories updates
                            storiesViews: m.views,
                            storiesReach: m.reach,
                            storiesLikes: m.likes,
                            storiesShares: m.shares,
                            storiesReplies: m.replies || 0,
                            storiesFollows: m.follows,
                            storiesSaves: m.saves,
                            storiesClicks: m.linkClicks || 0,
                            
                            interactions: (existing.interactions || 0) - (oldStoriesViews + oldStoriesLikes + oldStoriesShares + oldStoriesReplies + oldStoriesSaves) +
                                          (m.views + m.likes + m.shares + (m.replies || 0) + m.saves),
                          };
                        });
                        
                        updatesByCampaign[mainCampaign.id] = { 
                          sprints: JSON.parse(JSON.stringify(mainCampaign.sprints)),
                          dailyMetrics: processedDailyMetrics
                        };
                      }

                      // We need allCampaigns to perform updates
                      for (const item of importedData) {
                        const { metrics, weekId, sprintId } = item;
                        
                        // We find the campaign that owns this sprint
                        const campaign = allCampaigns.find(c => c.sprints.some(s => s.id === sprintId));
                        
                        if (campaign) {
                          if (!updatesByCampaign[campaign.id]) {
                            updatesByCampaign[campaign.id] = {
                              sprints: JSON.parse(JSON.stringify(campaign.sprints)),
                              dailyMetrics: campaign.dailyMetrics || {}
                            };
                          }
                          
                          // Find matching week and sprint to update storyProposals
                          updatesByCampaign[campaign.id].sprints = updatesByCampaign[campaign.id].sprints.map((s: CalendarSprint) => {
                            if (s.id !== sprintId) return s;
                            
                            return {
                              ...s,
                              weeks: s.weeks.map((w: CalendarWeek) => {
                                const fullWeekId = `${s.id}-${w.weekNumber}`;
                                if (fullWeekId !== weekId) return w;
                                
                                // For stories, if we don't have a direct link, we append them as published entries 
                                // to that week's story proposals if we can match a date, or create new entries
                                const existingProposals = w.storyProposals || [];
                                
                                // Find if there's an existing draft to update
                                const existingIndex = existingProposals.findIndex((sp: StoryItem) => sp.publishDate === metrics.date);
                                
                                if (existingIndex >= 0) {
                                  const existing = existingProposals[existingIndex];
                                  existingProposals[existingIndex] = {
                                    ...existing,
                                    status: 'Publicado',
                                    publishDate: metrics.date,
                                    metrics: {
                                      ...existing.metrics,
                                      views: metrics.views,
                                      reach: metrics.reach,
                                      likes: metrics.likes,
                                      shares: metrics.shares,
                                      comments: metrics.replies,
                                      profileVisits: metrics.profileVisits,
                                      navigation: metrics.navigation,
                                      clicks: metrics.linkClicks,
                                      stickerTaps: metrics.stickerTaps,
                                      follows: metrics.follows,
                                      interactions: (metrics.replies || 0) + (metrics.likes || 0) + (metrics.shares || 0) + (metrics.linkClicks || 0)
                                    }
                                  };
                                } else {
                                  // Create new published entry if no draft match found
                                  existingProposals.push({
                                    id: `story-imported-${Date.now()}-${Math.random()}`,
                                    title: `Story Importada ${metrics.date}`,
                                    copy: metrics.description || 'Contenido importado de Meta',
                                    status: 'Publicado',
                                    publishDate: metrics.date,
                                    metrics: {
                                      views: metrics.views,
                                      reach: metrics.reach,
                                      likes: metrics.likes,
                                      shares: metrics.shares,
                                      comments: metrics.replies,
                                      profileVisits: metrics.profileVisits,
                                      navigation: metrics.navigation,
                                      clicks: metrics.linkClicks,
                                      stickerTaps: metrics.stickerTaps,
                                      follows: metrics.follows,
                                      interactions: (metrics.replies || 0) + (metrics.likes || 0) + (metrics.shares || 0) + (metrics.linkClicks || 0)
                                    }
                                  });
                                }
                                
                                return { ...w, storyProposals: existingProposals };
                              })
                            };
                          });
                        }
                      }
                      
                      const updatePromises = Object.entries(updatesByCampaign).map(([campaignId, data]) =>
                        updateDoc(doc(db, 'campaigns', campaignId), {
                          sprints: data.sprints,
                          dailyMetrics: data.dailyMetrics
                        })
                      );
                      await Promise.all(updatePromises);
                      invalidateFsCache('campaigns');
                      setAllCampaigns(prev => prev.map(c => {
                        const updated = updatesByCampaign[c.id];
                        return updated ? { ...c, sprints: updated.sprints, dailyMetrics: updated.dailyMetrics } : c;
                      }));
                      toast.success('Métricas de historias sincronizadas por semana');
                      setIsStoriesImportModalOpen(false);
                      setIsStoriesPerformanceModalOpen(true);
                    } catch (error) {
                      console.error('Error importing story metrics:', error);
                      toast.error('Error al sincronizar historias');
                    } finally {
                      setIsImporting(false);
                    }
                  }}
                />
                )}

                {isImportModalOpen && (
                  <PerformanceImportModal 
                    isOpen={isImportModalOpen}
                  onClose={() => setIsImportModalOpen(false)}
                  posts={(visibleSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []))}
                  activeQuarter={activeQuarter}
                  onImport={async (importedData, dailyAggregates) => {
                    // importedData: { metrics: ImportedMetric, postId: string }[]
                    setIsImporting(true);
                    try {
                      // Group by campaign to avoid multiple updates on the same doc
                      const updatesByCampaign: Record<string, { sprints: CalendarSprint[], dailyMetrics: Record<string, ContentMetrics> }> = {};

                      // Find the "main" campaign for this client/quarter to store global metrics
                      const mainCampaign = (activeClientId === 'all' || !activeClientId)
                        ? campaigns.find(() => true)
                        : campaigns.find(c => matchesCampaignClient(c, activeClientId, allClients, selectedClientObj));

                      if (mainCampaign) {
                        const processedDailyMetrics = { ...(mainCampaign.dailyMetrics || {}) };
                        Object.entries(dailyAggregates).forEach(([date, m]: [string, any]) => {
                          const existing = processedDailyMetrics[date] || {};
                          processedDailyMetrics[date] = {
                            ...existing,
                            views: (existing.views || 0) - (existing.feedViews || existing.views || 0) + m.views,
                            reach: (existing.reach || 0) - (existing.feedReach || existing.reach || 0) + m.reach,
                            feedViews: m.views,
                            feedReach: m.reach,
                            feedLikes: m.likes,
                            feedShares: m.shares,
                            feedComments: m.comments || 0,
                            feedFollows: m.follows,
                            feedSaves: m.saves,
                            feedClicks: m.clicks || 0,

                            // Update global ones
                            likes: (existing.likes || 0) - (existing.feedLikes || existing.likes || 0) + m.likes,
                            shares: (existing.shares || 0) - (existing.feedShares || existing.shares || 0) + m.shares,
                            comments: (existing.comments || 0) - (existing.feedComments || existing.comments || 0) + (m.comments || 0),
                            follows: (existing.follows || 0) - (existing.feedFollows || existing.follows || 0) + m.follows,
                            saves: (existing.saves || 0) - (existing.feedSaves || existing.saves || 0) + (m.saves || 0),
                            clicks: (existing.clicks || 0) - (existing.feedClicks || existing.clicks || 0) + (m.clicks || 0),

                            interactions: (existing.interactions || 0) - 
                                          ((existing.feedViews || existing.views || 0) + (existing.feedLikes || existing.likes || 0) + (existing.feedShares || existing.shares || 0) + (existing.feedComments || existing.comments || 0) + (existing.feedSaves || existing.saves || 0)) +
                                          ((m.views || 0) + (m.likes || 0) + (m.shares || 0) + (m.comments || 0) + (m.saves || 0)),
                          };
                        });
                        
                        updatesByCampaign[mainCampaign.id] = { 
                          sprints: JSON.parse(JSON.stringify(mainCampaign.sprints)),
                          dailyMetrics: processedDailyMetrics
                        };
                      }

                      for (const item of importedData) {
                        const { metrics, postId } = item;
                        
                        // Find the campaign
                        const campaign = allCampaigns.find(c => 
                          c.sprints.some(s => s.weeks.some(w => w.contents.some(cp => cp.id === postId)))
                        );

                        if (campaign) {
                          if (!updatesByCampaign[campaign.id]) {
                            // Use current sprints as base for updates
                            updatesByCampaign[campaign.id] = {
                              sprints: JSON.parse(JSON.stringify(campaign.sprints)),
                              dailyMetrics: campaign.dailyMetrics || {}
                            };
                          }

                          // Update post in the cloned sprints
                          updatesByCampaign[campaign.id].sprints = updatesByCampaign[campaign.id].sprints.map((s: CalendarSprint) => ({
                            ...s,
                            weeks: s.weeks.map((w: CalendarWeek) => ({
                              ...w,
                              contents: w.contents.map((cp: CalendarContent) => {
                                if (cp.id === postId) {
                                  return {
                                    ...cp,
                                    publishDate: metrics.date,
                                    metrics: {
                                      ...cp.metrics,
                                      views: metrics.views,
                                      reach: metrics.reach,
                                      likes: metrics.likes,
                                      comments: metrics.comments,
                                      interactions: metrics.comments + metrics.likes + metrics.shares + (metrics.saves || 0),
                                      shares: metrics.shares,
                                      follows: metrics.follows,
                                      saves: metrics.saves
                                    }
                                  };
                                }
                                return cp;
                              })
                            }))
                          }));
                        }
                      }

                      // Execute updates
                      const updatePromises = Object.entries(updatesByCampaign).map(([campaignId, data]) =>
                        updateDoc(doc(db, 'campaigns', campaignId), {
                          sprints: data.sprints,
                          dailyMetrics: data.dailyMetrics
                        })
                      );

                      await Promise.all(updatePromises);
                      invalidateFsCache('campaigns');
                      setAllCampaigns(prev => prev.map(c => {
                        const updated = updatesByCampaign[c.id];
                        return updated ? { ...c, sprints: updated.sprints, dailyMetrics: updated.dailyMetrics } : c;
                      }));
                      
                      toast.success('Métricas importadas correctamente');
                      setIsImportModalOpen(false);
                      // Return to the performance view
                      setIsPerformanceModalOpen(true);
                    } catch (error) {
                      console.error('Error importing metrics:', error);
                      toast.error('Error al importar métricas');
                    } finally {
                      setIsImporting(false);
                    }
                  }}
                />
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
              </Suspense>
              </div>
            </DndContext>
          </div>
        </main>
      </div>
    );
};

