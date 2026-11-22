import { RoleManagement } from "./components/RoleManagement";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { collection, onSnapshot, setDoc, doc, query, where, updateDoc, addDoc, deleteDoc, getDoc, getDocs, getDocFromServer, getDocsFromServer, limit, writeBatch } from 'firebase/firestore';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut, signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { Toaster, toast } from 'sonner';
import { getMessaging, onMessage } from 'firebase/messaging';

// Add to your existing imports
import { app, auth, db, messaging, requestNotificationPermission, isDevEnvironment, getColName } from './services/firebase';
import { getDocsSmart, getDocSmart, invalidateFsCache, clearAllFsCaches, FS_TTL_STATIC, FS_TTL_OPERATIONAL, FS_TTL_SHORT } from './services/firestoreCache';
import { ClientChatModule } from './components/ClientChatModule';
import { getDaysInQuarter, standardizeDate } from './lib/dateUtils';

import { 
  LayoutDashboard, 
  LineChart,
  Users, 
  Settings, 
  Bell,
  Trash2, 
  Calendar, 
  ClipboardCheck, 
  Home, 
  Layers, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  AlertTriangle,
  MessageSquare,
  Eye,
  ExternalLink,
  Plus,
  X,
  Upload,
  FolderPlus,
  Folder,
  CheckCircle,
  FileSpreadsheet,
  Palette,
  Star,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  BarChart3,
  Share2,
  Sparkles,
  MousePointerClick,
  Table2,
  Handshake,
  CalendarDays,
  LogOut,
  Menu,
  Camera,
  DollarSign,
  Play,
  PlayCircle,
  Video,
  FileText,
  Activity,
  Shield,
  ChevronRight,
  Zap,
  User as UserIcon,
  Unlock,
  Key,
  ShieldCheck,
  Globe,
  Smartphone,
  BookOpen,
  Rocket,
  Save,
  Check,
  FileCheck,
  Presentation,
  Fingerprint,
  Compass,
  Megaphone,
  ListTree,
  Search,
  Kanban,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  BarChart, 
  Bar, 
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { 
  DndContext, 
  DragOverlay, 
  closestCenter, 
  KeyboardSensor, 
  PointerSensor, 
  useSensor, 
  useSensors,
  DragEndEvent,
  DragStartEvent,
  useDroppable
} from '@dnd-kit/core';
import { 
  arrayMove, 
  SortableContext, 
  sortableKeyboardCoordinates, 
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import { HelpModule } from './components/HelpModule';
import { GravityMapModule } from './components/GravityMapModule';

const DraggableContent: React.FC<{ 
  id: string, 
  content: CalendarContent, 
  onClick: () => void, 
  onDelete: (e: React.MouseEvent) => void, 
  isAdmin: boolean, 
  onUpdateStatus?: (status: string) => void,
  viewType?: 'calendar' | 'publicador' | 'produccion'
}> = ({ content, onClick, onDelete, isAdmin, onUpdateStatus, viewType = 'calendar' }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: content.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    zIndex: isDragging ? 100 : undefined,
  };

  const statuses = ['Pendiente', 'Crudo', 'En Edición', 'Revisar', 'Modificando', 'Aprobado', 'Publicado'];

  const countdownDelivery = getCountdown(content.deliveryDate, content.status);
  const countdownPublish = getCountdown(content.publishDate, content.status);

  const formatDateShort = (dateString: string | undefined) => {
    if (!dateString) return null;
    const date = new Date(dateString + 'T12:00:00'); // Force noon to avoid timezone shift
    if (isNaN(date.getTime())) return null;
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
  };

  return (
    <div 
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className="flex items-center justify-between p-3 rounded-xl bg-[#F8FAFC] border border-[#F1F5F9] group-hover:bg-white transition-all cursor-grab active:cursor-grabbing hover:border-[#2563EB] hover:shadow-sm"
    >
      <div className="flex items-center gap-3 max-w-[65%]">
        <div className={`w-8 h-8 flex-shrink-0 rounded-lg flex items-center justify-center font-bold text-[10px] text-white ${
          content.format === 'Reel' ? 'bg-purple-500' : 
          content.format === 'Carrusel' ? 'bg-blue-500' : 'bg-slate-400'
        }`}>
          {content.format[0]}
        </div>
        <div className="overflow-hidden">
          <p className="text-sm font-bold text-[#1E293B] truncate">{content.title}</p>
          <div className="flex flex-col gap-0.5">
            <div className="flex flex-wrap gap-1.5 items-center">
              <p className="text-[10px] text-[#64748B] font-black uppercase tracking-widest">{content.format}</p>
              
              {onUpdateStatus && viewType === 'calendar' ? (
                <select
                  value={content.status || 'Pendiente'}
                  onChange={(e) => onUpdateStatus(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border outline-none cursor-pointer appearance-none ${getStatusColor(content.status || 'Pendiente')}`}
                >
                  {statuses.map(s => (
                    <option key={s} value={s} className="bg-white text-slate-800">{s}</option>
                  ))}
                </select>
              ) : onUpdateStatus && viewType === 'publicador' ? (
                <select
                  value={content.status || 'Pendiente'}
                  onChange={(e) => onUpdateStatus(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border outline-none cursor-pointer appearance-none ${getStatusColor(content.status || 'Pendiente')}`}
                >
                  <option value="Aprobado" className="bg-white text-slate-800">Aprobado</option>
                  <option value="Publicado" className="bg-white text-slate-800">Publicado</option>
                </select>
              ) : (
                <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border ${getStatusColor(content.status || 'Pendiente')}`}>
                  {content.status || 'Pendiente'}
                </span>
              )}
              
              {viewType === 'calendar' && (
                <div className="flex gap-1">
                  {content.deliveryDate && (
                    <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded-full border bg-blue-50 text-blue-500 border-blue-100 flex items-center gap-1">
                      {formatDateShort(content.deliveryDate)}
                    </span>
                  )}
                  {content.publishDate && (
                    <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded-full border bg-purple-50 text-purple-500 border-purple-100 flex items-center gap-1">
                      {formatDateShort(content.publishDate)}
                    </span>
                  )}
                </div>
              )}

              {viewType === 'publicador' && content.publishDate && (
                <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded-full border bg-purple-50 text-purple-500 border-purple-100 flex items-center gap-1">
                  {formatDateShort(content.publishDate)}
                </span>
              )}

              {viewType === 'produccion' && countdownDelivery && (
                <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                  countdownDelivery === 'Vencido' ? 'bg-red-50 text-red-500 border-red-100' : 
                  countdownDelivery === 'Hoy' || countdownDelivery === 'Mañana' ? 'bg-amber-50 text-amber-600 border-amber-100' :
                  'bg-blue-50 text-blue-500 border-blue-100'
                }`}>
                  <Clock size={8} /> {countdownDelivery === 'Vencido' ? 'V!' : countdownDelivery.replace('Faltan ', '').replace(' días', 'd').replace(' día', 'd')}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        {isAdmin && (
          <button 
            onClick={onDelete}
            className="p-2 text-[#94A3B8] hover:text-red-500 transition-colors rounded-lg hover:bg-red-50"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
};

const DroppableWeek = ({ id, children, className }: { id: string, children: React.ReactNode, className?: string, key?: React.Key }) => {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={`${className} ${isOver ? 'ring-2 ring-blue-500 bg-blue-50/10' : ''}`}>
      {children}
    </div>
  );
};

const SortableSprintCard: React.FC<{
  sprint: CalendarSprint;
  onView: () => void;
  onDelete: () => void;
}> = ({ sprint, onView, onDelete }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: sprint.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 100 : undefined,
  };

  return (
    <div 
      ref={setNodeRef} 
      style={style}
      className={`flex items-center gap-4 bg-white p-6 rounded-3xl border-2 transition-all group ${isDragging ? 'shadow-2xl scale-[1.02] border-blue-400 z-50' : 'border-transparent bg-slate-50 hover:border-blue-100'}`}
    >
      <div {...attributes} {...listeners} className="p-2 cursor-grab active:cursor-grabbing hover:bg-white rounded-xl transition-colors shrink-0">
        <ListTree size={20} className="text-slate-400 group-hover:text-blue-500" />
      </div>

      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-black text-[#0F172A] uppercase italic leading-none truncate">{sprint.name}</h4>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button 
          onClick={onView}
          className="p-3 bg-white border border-slate-200 rounded-2xl text-slate-400 hover:text-blue-600 hover:border-blue-200 transition-all shadow-sm"
          title="Ver contenido"
        >
          <Eye size={18} />
        </button>
        <button 
          onClick={onDelete}
          className="p-3 bg-white border border-slate-200 rounded-2xl text-slate-400 hover:text-red-500 hover:border-red-200 transition-all shadow-sm"
          title="Eliminar Sprint"
        >
          <Trash2 size={18} />
        </button>
      </div>
    </div>
  );
};

import { Property, MarketingChecklist, CampaignPost, DashboardStats, CalendarSprint, CalendarContent, ContentFormat, Client, Campaign, ContentComment, ContentMetrics, Quarter, User, Contact, UserRole, AppModule, QuarterSettings, Task, Shooting, MeetingMinute, StoryItem, AppNotification, FinancialService, ClientAgreement, TeamOutput, TeamPayout, ElementValue, LandingLead, AgentLandingPage, Follower, Interaction, InteractionType, CampaignStatus, OrganicFollow, ShowcaseProperty, PropertyLandingPage, NeighborhoodPillarPage, StatusEntry, ContentChecklistItem } from './types';
import { PropertyModule } from './components/PropertyModule';
import { AdsModule } from './components/AdsModule';
import { BrandModule } from './components/BrandModule';
import { MetaPixelGuideModule } from './components/MetaPixelGuideModule';
import { TaskModule } from './components/TaskModule';
import { ContentModal } from './components/ContentModal';
import { ContentRankingModal } from './components/ContentRankingModal';
import { PerformanceModal } from './components/PerformanceModal';
import { StoriesPerformanceModal } from './components/StoriesPerformanceModal';
import { StoriesRankingModal } from './components/StoriesRankingModal';
import { StoriesImportModal } from './components/StoriesImportModal';
import PublicLandingView from './components/PublicLandingView';
import PropertyShowcase from './components/PropertyShowcase';
import NeighborhoodPillarPublicView from './components/NeighborhoodPillarPublicView';
import PropertyLandingsModule from './components/PropertyLandingsModule';
import { findPublicNeighborhoodPillar, findPublicPropertyLanding } from './lib/propertyLandingsService';
import { applyNeighborhoodPillarSeoToDocument, applyPropertySeoToDocument } from './lib/seoUtils';
import { AccountReportModal } from './components/AccountReportModal';
import { StoriesReportModal } from './components/StoriesReportModal';
import { MktPlanReportModal } from './components/MktPlanReportModal';
import { CRMReportModal } from './components/CRMReportModal';
import { CalendarTemplateModal } from './components/CalendarTemplateModal';
import { CRMModule, ContactFormModal } from './components/CRMModule';
import { ContactCalendar } from './components/ContactCalendar';
import { CommunityManagerModule } from './components/CommunityManagerModule';
import { OrganicStatsModule } from './components/OrganicStatsModule';
import { OrganicFollowUpModule } from './components/OrganicFollowUpModule';
import { UserManagement } from './components/UserManagement';
import { NotificationsModule, isSystemAlertComment, parseTimestamp } from './components/NotificationsModule';
import { StoryProposalSection } from './components/StoryProposalSection';
import { FilmmakerModule } from './components/FilmmakerModule';
import { PerformanceImportModal } from './components/PerformanceImportModal';
import { getStatusColor } from './lib/statusStyles';
import FinanceModule from './components/FinanceModule';
import LandingModule from './components/LandingModule';
import { ContentCalendar } from './components/ContentCalendar';
import { ContentKanban } from './components/ContentKanban';
import { FeedPerformanceSection } from './components/FeedPerformanceSection';
import { StoriesPerformanceSection } from './components/StoriesPerformanceSection';
import { UserProfileModal } from './components/UserProfileModal';
import Logo from './components/ui/Logo';
import AgencyLanding from './components/AgencyLanding';
import { generateScriptSuggestion } from './services/aiService';
import { getNotificationForStatusChange, getPropertyCreatedNotification, getStatsUpdatedNotification, getPropertyChecklistItemValidatedNotification, getPropertyChecklistCompletedNotification, buildPropertySystemAlerts } from './lib/notificationService';
import { logCalendarActivity } from './lib/activityLogger';
import { LANDING_DEFAULT_CONFIG, AGENT_LANDING_DEFAULT_CONFIG } from './constants/landingDefaults';

import { ActivityLogsReport } from './components/ActivityLogsReport';
import { DataMigrationModule } from './components/DataMigrationModule';
import { PrioridadesModule } from './components/PrioridadesModule';

interface CustomRole {
  id: string;
  name: string;
  permissions: AppModule[];
  createdAt?: string;
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  }
}

let hasShownQuotaError = false;
function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errMessage = error instanceof Error ? error.message : String(error);
  const isQuotaExceeded = errMessage.includes('quota') || errMessage.includes('Quota') || errMessage.includes('resource-exhausted') || errMessage.includes('8 RESOURCE_EXHAUSTED') || errMessage.includes('Quota limit exceeded');

  const errInfo: FirestoreErrorInfo = {
    error: errMessage,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  };

  if (isQuotaExceeded) {
    if (operationType === OperationType.GET) {
      console.warn(`Firestore GET quota reached for [${path}]. Using local storage fallback.`);
      return;
    }
    if (!hasShownQuotaError) {
      toast.error('Límite de cuota diaria de base de datos alcanzado. Usando modo local.', { duration: 8000 });
      hasShownQuotaError = true;
    }
    return;
  }

  console.error('Firestore Error: ', JSON.stringify(errInfo));
  
  if (operationType === OperationType.WRITE || operationType === OperationType.UPDATE || operationType === OperationType.CREATE || operationType === OperationType.DELETE) {
    toast.error('Error al guardar datos. Revisa tu conexión.');
  }
}

// Helper to deeply clean undefined values which Firestore doesn't support
const cleanObject = (obj: Record<string, unknown> | unknown[] | unknown): any => {
  if (Array.isArray(obj)) return obj.map(item => cleanObject(item));
  if (obj !== null && typeof obj === 'object') {
    const cleaned: any = {};
    Object.keys(obj).forEach(key => {
      if (obj[key] !== undefined) {
        cleaned[key] = cleanObject(obj[key]);
      }
    });
    return cleaned;
  }
  return obj;
};

const getCountdown = (dateString: string | undefined, status?: CampaignStatus | 'Completado' | 'En Progreso'): string | null => {
  if (status === 'Publicado' || status === 'Completado') return null;
  if (!dateString) return null;
  const target = new Date(dateString + 'T00:00:00'); // Use local midnight
  if (isNaN(target.getTime())) return null;
  
  const now = new Date();
  now.setHours(0, 0, 0, 0); // Normalize now to midnight for day comparison
  
  const diffTime = target.getTime() - now.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays < 0) return 'Vencido';
  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Mañana';
  return `Faltan ${diffDays} días`;
};

interface StatCardProps {
  label: string;
  value: string | number;
  detail: string;
  progress: number;
  color: string;
}

const StatCard: React.FC<StatCardProps> = ({ label, value, detail, progress, color }) => {
  return (
    <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">{label}</p>
          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }}></div>
        </div>
        <div className="flex items-baseline gap-2">
          <h3 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">{value}</h3>
          <span className="text-xs font-bold text-slate-500">{detail}</span>
        </div>
      </div>
      <div className="mt-6">
        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden p-0.5">
          <div 
            className="h-full rounded-full transition-all duration-500" 
            style={{ width: `${Math.min(100, Math.max(0, progress || 0))}%`, backgroundColor: color }}
          ></div>
        </div>
        <div className="flex justify-between items-center mt-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Progreso</span>
          <span className="text-[10px] font-black text-slate-700">{Math.round(progress || 0)}%</span>
        </div>
      </div>
    </div>
  );
};

import { ProfileView } from './components/ProfileView';

export default function App() {
  // --- 1. ALL USESTATE HOOKS ---
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(true);
  const [firestoreQuotaError, setFirestoreQuotaError] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<any>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [isRecoverMode, setIsRecoverMode] = useState(false);
  const [recoverEmailSent, setRecoverEmailSent] = useState(false);
  const [resetPasswordCode, setResetPasswordCode] = useState<string | null>(null);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importText, setImportText] = useState('');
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
      if (t === 'overview' || t === 'planificacion') return 'prioridades';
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
    if (!saved || saved === 'overview' || saved === 'planificacion') return 'prioridades';
    if (saved === 'youtube') return 'editor';
    return saved as AppModule;
  });
  const [quickAccessTab, setQuickAccessTab] = useState<AppModule | null>(() => {
    const saved = localStorage.getItem('quickAccessTab');
    if (!saved) return null;
    if (saved === 'overview' || saved === 'planificacion') return 'prioridades';
    if (saved === 'youtube') return 'editor';
    return saved as AppModule;
  });
  const [isSelectingQuickAccess, setIsSelectingQuickAccess] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [activeQuarter, setActiveQuarter] = useState<Quarter>(() => (localStorage.getItem('activeQuarter') as Quarter) || 'Q2');
  const isAdminTab = activeTab === 'admin';
  const isCalendar = activeTab === 'calendar';
  const isProduction = activeTab === 'production';
  const isStats = activeTab === 'stats';
  
  const [currentUser, setCurrentUser] = useState<User>({ id: '', name: 'Cargando...', email: '', role: 'guest' as UserRole, allowedModules: [] });

  const currentUserRole = (currentUser?.role || 'guest').toLowerCase();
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
              import('firebase/firestore').then(({ addDoc, collection }) => {
                 addDoc(collection(db, 'notifications'), {
                   ...notification,
                   clientId: updated.clientId,
                   propertyId: updated.id,
                   read: false,
                   createdAt: new Date().toISOString()
                 });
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
            import('firebase/firestore').then(({ addDoc, collection }) => {
               addDoc(collection(db, 'notifications'), {
                 ...notification,
                 clientId: updated.clientId,
                 propertyId: updated.id,
                 read: false,
                 createdAt: new Date().toISOString()
               });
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
         import('firebase/firestore').then(({ addDoc, collection }) => {
            addDoc(collection(db, 'notifications'), {
                ...notification,
                clientId: updated.clientId, // Add clientId
                propertyId: updated.id,
                isStatistic: true,
                read: false,
                createdAt: new Date().toISOString()
            });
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
  const [activeAgencySubTab, setActiveAgencySubTab] = useState<'preview' | 'editor'>('preview');
  const [agencyLandingConfig, setAgencyLandingConfig] = useState<any>(null);
  const [tempAgencyLandingConfig, setTempAgencyLandingConfig] = useState<any>(null);
  const [isSavingLanding, setIsSavingLanding] = useState(false);
  
  // --- 1.5 DERIVED (FILTERED) STATE ---
  const belongsToAnyClient = useCallback((clientId: string, clientList: Client[]) => {
      if (currentUser.role === 'admin' || currentUser.role === 'director') return true;
      if (currentUser.assignedClientIds?.includes(clientId)) return true;
      
      const client = (clientList || []).find(c => c.id === clientId);
      if (client?.assignedUsers?.includes(currentUser.id)) return true;
      
      return false;
  }, [currentUser]);

  const clients = useMemo(() => {
    return allClients.filter(c => {
      if (currentUser.role === 'admin' || currentUser.role === 'director') return true;
      if (currentUser.assignedClientIds?.includes(c.id)) return true;
      if (c.assignedUsers?.includes(currentUser.id)) return true;
      return false;
    });
  }, [allClients, currentUser]);

  const campaigns = useMemo(() => {
    // Deduplicate to avoid multiple campaigns per client/quarter
    const dedupedMap = new Map<string, Campaign>();
    
    // Process only campaigns for the current active quarter to be more efficient
    const relevantCampaigns = allCampaigns.filter(c => c.quarter === activeQuarter);
    
    relevantCampaigns.forEach(camp => {
      if (!camp.clientId) return;
      
      const key = `${camp.clientId}_${camp.quarter}`;
      const existing = dedupedMap.get(key);
      
      // Tie-breaker logic: 
      // 1. If we have a campaign starting with 'campaign_', prefer it over others
      // 2. If both have same ID format, keep the latest one (this assumes allCampaigns order)
      if (!existing || camp.id.startsWith('campaign_')) {
        dedupedMap.set(key, camp);
      }
    });
    
    const processed = Array.from(dedupedMap.values());
      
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
    admin: ['prioridades', 'calendar', 'tasks', 'properties', 'anuncios', 'seguimiento_organico', 'estadisticas_organico', 'community_manager', 'editor', 'filmmaker', 'diseno', 'publicador', 'cliente', 'chat_cliente', 'cercania', 'landing', 'property_landings', 'brand', 'pixel_guide', 'finance', 'agency-web', 'users', 'admin', 'stats', 'help', 'notifications'],
    editor: ['prioridades', 'calendar', 'tasks', 'properties', 'editor', 'filmmaker', 'brand', 'notifications', 'help'],
    designer: ['prioridades', 'calendar', 'tasks', 'properties', 'diseno', 'brand', 'notifications', 'help'],
    cm: ['prioridades', 'calendar', 'tasks', 'properties', 'publicador', 'community_manager', 'seguimiento_organico', 'estadisticas_organico', 'chat_cliente', 'cercania', 'stats', 'brand', 'notifications', 'help'],
    client: ['prioridades', 'calendar', 'tasks', 'properties', 'cliente', 'chat_cliente', 'stats', 'notifications', 'help'],
    filmmaker: ['prioridades', 'calendar', 'tasks', 'properties', 'filmmaker', 'notifications', 'help'],
    director: ['prioridades', 'calendar', 'tasks', 'properties', 'anuncios', 'seguimiento_organico', 'estadisticas_organico', 'community_manager', 'editor', 'filmmaker', 'diseno', 'publicador', 'cliente', 'chat_cliente', 'cercania', 'landing', 'property_landings', 'brand', 'pixel_guide', 'finance', 'stats', 'notifications', 'help'],
    asistente: ['prioridades', 'calendar', 'tasks', 'properties', 'notifications', 'help'],
    administrativo: ['prioridades', 'calendar', 'tasks', 'properties', 'finance', 'users', 'admin', 'notifications', 'help']
  };

  const [rolePermissions, setRolePermissions] = useState<Record<UserRole, AppModule[]>>(DEFAULT_ROLE_PERMISSIONS);
  
  const [activeClientId, setActiveClientId] = useState<string | null>(() => localStorage.getItem('activeClientId'));

  const selectedClientObj = useMemo(() => {
    if (!activeClientId || activeClientId === 'all') {
      return clients[0] || allClients[0] || null;
    }
    return allClients.find(c => 
      c.id === activeClientId || 
      (c.name && c.name.toLowerCase() === activeClientId.toLowerCase()) || 
      (c.fantasyName && c.fantasyName.toLowerCase() === activeClientId.toLowerCase())
    ) || clients.find(c => 
      c.id === activeClientId || 
      (c.name && c.name.toLowerCase() === activeClientId.toLowerCase()) || 
      (c.fantasyName && c.fantasyName.toLowerCase() === activeClientId.toLowerCase())
    ) || clients[0] || allClients[0] || null;
  }, [allClients, clients, activeClientId]);

  const isMatchCurrentClient = useCallback((itemClientId?: string | null) => {
    if (!itemClientId) return false;
    if (activeClientId && activeClientId !== 'all' && itemClientId === activeClientId) return true;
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
  const [newContentData, setNewContentData] = useState<{ title: string, format: ContentFormat }>({ title: '', format: 'Reel' });
  
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');
  const [isClientPickerOpen, setIsClientPickerOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [editingSprintId, setEditingSprintId] = useState<string | null>(null);
  const [editingSprintGoalId, setEditingSprintGoalId] = useState<string | null>(null);
  const [calendarViewMode, setCalendarViewMode] = useState<'weeks' | 'calendar' | 'kanban'>('weeks');
  const [publisherViewMode, setPublisherViewMode] = useState<'list' | 'calendar'>('list');
  const [tempSprintName, setTempSprintName] = useState('');
  const [tempSprintGoal, setTempSprintGoal] = useState('');
  const [isRankingExpanded, setIsRankingExpanded] = useState(false);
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
  
  const [aiInput, setAiInput] = useState('');
  const [aiOutput, setAiOutput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [movingSprintIndex, setMovingSprintIndex] = useState<number | null>(null);
  const [collapsedSprints, setCollapsedSprints] = useState<string[]>([]);
  const [isReorderingSprints, setIsReorderingSprints] = useState(false);
  const [editingContentId, setEditingContentId] = useState<string | null>(null);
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
      const clientCampaigns = campaigns.filter(c => c.clientId === activeClientId && c.quarter === activeQuarter);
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
      
      toast.success('Datos reiniciados correctamente para el trimestre');
    } catch (error) {
      console.error('Error resetting data:', error);
      toast.error('Error al reiniciar datos');
    } finally {
      setIsGeneratingReport(false);
    }
  }, [campaigns, activeClientId, activeQuarter]);

  const isMigratingRef = React.useRef(false);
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
        invalidateFsCache(['users', 'user_self_']);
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

  // Ensure activeClientId always points to a specific client (avoid 'all')
  useEffect(() => {
    if ((activeClientId === 'all' || !activeClientId) && allClients.length > 0) {
      const firstAllowed = allClients.find(c => {
        if (currentUser.role === 'admin' || currentUser.role === 'director') return true;
        if (currentUser.assignedClientIds?.includes(c.id)) return true;
        if (c.assignedUsers?.includes(currentUser.id)) return true;
        return false;
      }) || allClients[0];
      if (firstAllowed) {
        setActiveClientId(firstAllowed.id);
        localStorage.setItem('activeClientId', firstAllowed.id);
      }
    }
  }, [activeClientId, allClients, currentUser]);

  const cleanedOldNotifsRef = useRef(false);
  const cleanedTestCommentsRef = useRef(false);
  const loadedModulesRef = useRef<Set<string>>(new Set());
  const loadedAgencyLandingRef = useRef(false);
  const [syncTick, setSyncTick] = useState(0);
  const [isSyncingDb, setIsSyncingDb] = useState(false);

  const handleForceSyncAll = useCallback(() => {
    setIsSyncingDb(true);
    clearAllFsCaches();
    loadedModulesRef.current.clear();
    loadedAgencyLandingRef.current = false;
    setSyncTick(t => t + 1);
    toast.success('Sincronizando datos actualizados con la base de datos...');
    setTimeout(() => setIsSyncingDb(false), 1200);
  }, []);

  // Reset lazy-load tracking when user signs out
  useEffect(() => {
    if (!isAuthenticated) {
      loadedModulesRef.current.clear();
      cleanedOldNotifsRef.current = false;
      cleanedTestCommentsRef.current = false;
    }
  }, [isAuthenticated]);

  // Subscribe only to bounded UNREAD notifications & batch-resolve pre-15/10/2026 items once
  useEffect(() => {
    if (!isAuthenticated) return;

    const cutoffDate = new Date('2026-10-15T00:00:00Z').getTime();
    const q = query(collection(db, 'notifications'), where('read', '==', false), limit(150));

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

      if (toCleanupIds.length > 0 && !cleanedOldNotifsRef.current) {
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

      setAppNotifications(validNotifications);
    }, (error) => {
      console.warn('Silent error handling notifications:', error);
    });
    return () => unsub();
  }, [isAuthenticated]);

  useEffect(() => {
    // If current tab is not allowed, switch to first allowed tab
    if (!isModuleAllowed(activeTab)) {
        let firstChoices: AppModule[] = ['admin', 'calendar', 'users', 'editor', 'diseno', 'publicador', 'cliente', 'stats', 'properties'];
        if (currentUser.role === 'client') {
           firstChoices = ['cliente', 'landing', 'properties', 'stats', 'calendar', 'prioridades', 'help'];
        }
        const allowed = firstChoices.find(m => isModuleAllowed(m));
        if (allowed) setActiveTab(allowed);
    }
  }, [currentUser, rolePermissions, activeTab]);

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
  }, [isAuthenticated, authUser, syncTick, resolveAuthUserDocument]);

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
          getDocsSmart<Client>(collection(db, 'clients'), 'clients', { ttlMs: FS_TTL_STATIC }),
          getDocsSmart<CustomRole>(collection(db, 'roles'), 'roles', { ttlMs: FS_TTL_STATIC }),
          getDocSmart<QuarterSettings>(doc(db, 'settings', 'quarters'), 'settings_quarters', { ttlMs: FS_TTL_STATIC }),
          getDocSmart<Record<UserRole, AppModule[]>>(doc(db, 'settings', 'rolePermissions'), 'settings_rolePermissions', { ttlMs: FS_TTL_STATIC })
        ]);

        if (cancelled) return;

        setAllClients(allC);
        if (allC.length > 0 && !activeClientId) {
          const firstAllowed = allC.find(c => {
            if (currentUser.role === 'admin' || currentUser.role === 'director') return true;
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
          setRolePermissions({
            ...DEFAULT_ROLE_PERMISSIONS,
            ...rolePermsData
          });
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
  }, [isAuthenticated, currentUser.id, syncTick]);

  // Quarter-scoped realtime listeners ONLY for active workspace collections (campaigns & tasks)
  useEffect(() => {
    if (!isAuthenticated || !currentUser.id) return;

    const campaignsQ = query(collection(db, 'campaigns'), where('quarter', '==', activeQuarter));
    const unsubCamps = onSnapshot(campaignsQ, (snap) => {
      setAllCampaigns(snap.docs.map(d => ({ id: d.id, ...d.data() }) as Campaign));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'campaigns'));

    const tasksQ = query(collection(db, 'tasks'), where('quarter', '==', activeQuarter));
    const unsubTasks = onSnapshot(tasksQ, (snap) => {
      setAllTasks(snap.docs.map(d => ({ id: d.id, ...d.data() }) as Task));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'tasks'));

    return () => {
      unsubCamps();
      unsubTasks();
    };
  }, [isAuthenticated, currentUser.id, activeQuarter]);

  // Lazy-load secondary collections ONLY when the user opens a tab/modal that consumes them
  useEffect(() => {
    if (!isAuthenticated || !currentUser.id) return;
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

    ensureCollection('properties', async () => {
      const allProps = await getDocsSmart<Property>(
        collection(db, 'properties'),
        'properties',
        { ttlMs: FS_TTL_OPERATIONAL }
      );
      if (!cancelled) {
        setAllProperties(allProps);
      }
    });

    if (['tasks', 'cliente'].includes(activeTab) || Boolean(selectedTask)) {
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

    if (['filmmaker', 'admin', 'tasks', 'calendar'].includes(activeTab) || Boolean(selectedContent)) {
      ensureCollection('shootings', async () => {
        const docs = await getDocsSmart<Shooting>(collection(db, 'shootings'), 'shootings', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) setAllShootings(docs);
      });
    }

    if (['finance'].includes(activeTab)) {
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

    if (['finance', 'calendar', 'editor', 'diseno', 'publicador'].includes(activeTab) || Boolean(selectedContent)) {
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
      ensureCollection('contacts', async () => {
        const allC = await getDocsSmart<Contact>(collection(db, 'contacts'), 'contacts', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) {
          setAllContacts(allC);
          setMatrizDeDatos(allC);
        }
      });
    }

    if (['landing'].includes(activeTab)) {
      ensureCollection('leads', async () => {
        const docs = await getDocsSmart<LandingLead>(collection(db, 'leads'), 'leads', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) setAllLeads(docs);
      });
    }

    if (['community_manager', 'estadisticas_organico', 'cercania', 'seguimiento_organico', 'crm'].includes(activeTab)) {
      ensureCollection('followers', async () => {
        const docs = await getDocsSmart<Follower>(collection(db, 'followers'), 'followers', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) setAllFollowers(docs);
      });
    }

    if (['seguimiento_organico', 'estadisticas_organico', 'community_manager'].includes(activeTab)) {
      ensureCollection('organic_follows', async () => {
        const docs = await getDocsSmart<OrganicFollow>(collection(db, 'organic_follows'), 'organic_follows', { ttlMs: FS_TTL_OPERATIONAL });
        if (!cancelled) setAllOrganicFollows(docs);
      });
    }

    return () => { cancelled = true; };
  }, [isAuthenticated, currentUser.id, activeTab, activeQuarter, Boolean(selectedContent), Boolean(selectedTask), syncTick]);

  // Load agency landing config on-demand (public landing view OR agency-web tab) via cache-first getDocSmart
  useEffect(() => {
    const shouldFetchAgencyConfig =
      (!isAuthenticated && !isPublicLanding) ||
      (isAuthenticated && activeTab === 'agency-web');

    if (!shouldFetchAgencyConfig || loadedAgencyLandingRef.current) return;
    loadedAgencyLandingRef.current = true;

    getDocSmart<any>(doc(db, 'agency_landing_config', 'default'), 'agency_landing_config_default', { ttlMs: FS_TTL_STATIC })
      .then((data) => {
        let dataToSet = LANDING_DEFAULT_CONFIG;
        if (data) {
          dataToSet = {
            ...LANDING_DEFAULT_CONFIG,
            ...data,
            hero: { ...LANDING_DEFAULT_CONFIG.hero, ...(data.hero || {}) },
            brands: { ...LANDING_DEFAULT_CONFIG.brands, ...(data.brands || {}) },
            showreel: { ...LANDING_DEFAULT_CONFIG.showreel, ...(data.showreel || {}) },
            about: { ...LANDING_DEFAULT_CONFIG.about, ...(data.about || {}) },
            portfolio: { ...LANDING_DEFAULT_CONFIG.portfolio, ...(data.portfolio || {}) },
            services: { ...LANDING_DEFAULT_CONFIG.services, ...(data.services || {}) },
            values: { ...LANDING_DEFAULT_CONFIG.values, ...(data.values || {}) },
            contact: { ...LANDING_DEFAULT_CONFIG.contact, ...(data.contact || {}) },
          };
        }
        setAgencyLandingConfig(dataToSet);
        if (currentUser.email === 'administracion@estudiocoach.com' && (!dataToSet.values || !dataToSet.values.items || dataToSet.values.items.length < 3)) {
          const resetData = { ...dataToSet, values: LANDING_DEFAULT_CONFIG.values };
          setAgencyLandingConfig(resetData);
          setTempAgencyLandingConfig(resetData);
        } else {
          setTempAgencyLandingConfig((prev: AgentLandingPage | null) => prev ? prev : dataToSet);
        }
      })
      .catch((error) => {
        loadedAgencyLandingRef.current = false;
        handleFirestoreError(error, OperationType.GET, 'agency_landing_config/default');
        setAgencyLandingConfig(LANDING_DEFAULT_CONFIG);
        setTempAgencyLandingConfig(prev => prev ? prev : LANDING_DEFAULT_CONFIG);
      });
  }, [isAuthenticated, isPublicLanding, activeTab, currentUser.email, syncTick]);

  const handleUpdateLandingConfig = async (newConfig: AgentLandingPage) => {
    try {
      const cleanedConfig = cleanObject(newConfig);
      await setDoc(doc(db, 'agency_landing_config', 'default'), cleanedConfig);
      invalidateFsCache('agency_landing_config_default');
      setAgencyLandingConfig(cleanedConfig);
      toast.success("Cambios guardados correctamente");
    } catch (error) {
      console.error("Error updating config:", error);
      handleFirestoreError(error, OperationType.WRITE, 'agency_landing_config/default');
      toast.error("Error al guardar los cambios");
    }
  };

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
    const handlePopState = (e: PopStateEvent) => {
      const anyModalOpen = !!(
        selectedContent || deleteConfirmation || deleteSprintConfirmation || 
        addingToWeek || isFeedbackModalOpen || isClientPickerOpen || 
        isTemplateModalOpen || editingSprintId || editingSprintGoalId || 
        isRankingModalOpen || isImportModalOpen
      );

      if (anyModalOpen) {
        setSelectedContent(null);
        setDeleteConfirmation(null);
        setDeleteSprintConfirmation(null);
        setAddingToWeek(null);
        setIsFeedbackModalOpen(false);
        setIsClientPickerOpen(false);
        setIsTemplateModalOpen(false);
        setEditingSprintId(null);
        setEditingSprintGoalId(null);
        setIsRankingModalOpen(false);
        setIsImportModalOpen(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    selectedContent, deleteConfirmation, deleteSprintConfirmation, addingToWeek,
    isFeedbackModalOpen, isClientPickerOpen, isTemplateModalOpen,
    editingSprintId, editingSprintGoalId, isRankingModalOpen, isImportModalOpen
  ]);

  useEffect(() => {
    const anyModalOpen = !!(
      selectedContent || deleteConfirmation || deleteSprintConfirmation || 
      addingToWeek || isFeedbackModalOpen || isClientPickerOpen || 
      isTemplateModalOpen || editingSprintId || editingSprintGoalId || 
      isRankingModalOpen || isImportModalOpen
    );

    if (anyModalOpen) {
      window.history.pushState({ modal: true }, "");
    }
  }, [
    !!selectedContent, !!deleteConfirmation, !!deleteSprintConfirmation, !!addingToWeek,
    isFeedbackModalOpen, isClientPickerOpen, isTemplateModalOpen,
    !!editingSprintId, !!editingSprintGoalId, isRankingModalOpen, isImportModalOpen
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
      const allActiveCamps = campaigns.filter(c => c.quarter === activeQuarter);
      // We need to flatten sprints from all campaigns
      // To avoid ID collisions, we could prefix sprint IDs with clientId, or just ensure they are unique
      const combinedSprints: CalendarSprint[] = [];
      allActiveCamps.forEach(camp => {
        (camp.sprints || []).forEach(sprint => {
          // Add clientId to sprint name for context
          const cName = clients.find(c => c.id === camp.clientId)?.name || 'Cliente';
          combinedSprints.push({
            ...sprint,
            id: `${camp.clientId}_${sprint.id}`, // Ensure unique IDs in global view
            name: `${cName} - ${sprint.name}`
          });
        });
      });
      setSprints(combinedSprints);
    } else {
      const clientCamps = [...campaigns]
        .filter(c => c.clientId === activeClientId && c.quarter === activeQuarter)
        .sort((a, b) => (b.id?.startsWith('campaign_') ? 1 : 0) - (a.id?.startsWith('campaign_') ? 1 : 0));
      const allMatchingSprints = clientCamps.flatMap(c => c.sprints || []);
      
      // Log for debugging (will show in developer console)
      if (clientCamps.length > 0) {
        console.log(`Loading ${allMatchingSprints.length} sprints across ${clientCamps.length} campaign docs for client ${activeClientId} (${activeQuarter})`);
      } else if (campaigns.length > 0) {
        console.warn(`No campaign found for client ${activeClientId} in ${activeQuarter}, total campaigns in memory: ${campaigns.length}`);
      }
      
      // Deduplicate sprints and contents globally by ID across all sprints & weeks
      const seenSprintIds = new Set<string>();
      const seenGlobalContentIds = new Set<string>();
      const dedupedSprints = allMatchingSprints.filter(s => {
        if (seenSprintIds.has(s.id)) return false;
        seenSprintIds.add(s.id);
        return true;
      }).map(sprint => ({
        ...sprint,
        weeks: (sprint.weeks || []).map(week => ({
          ...week,
          contents: (week.contents || []).filter(c => {
            if (seenGlobalContentIds.has(c.id)) return false;
            seenGlobalContentIds.add(c.id);
            return true;
          })
        }))
      }));
      
      setSprints(dedupedSprints);
    }
  }, [campaigns, activeClientId, activeQuarter, clients]);

  // --- AUTO-BACKUP SYSTEM ---
  const sprintsRef = React.useRef(sprints);
  useEffect(() => {
    sprintsRef.current = sprints;
  }, [sprints]);

  // Only runs every 30 minutes and strictly for admin users
  useEffect(() => {
    if (!isAuthenticated || currentUser.role !== 'admin' || sprints.length === 0) return;

    const performBackup = async () => {
      const currentSprints = sprintsRef.current;
      if (!currentSprints || currentSprints.length === 0) return;

      try {
        const backupRef = doc(db, 'backups', 'latest_calendar_backup');
        await setDoc(backupRef, {
          data: currentSprints,
          updatedAt: new Date().toISOString(),
          backupBy: currentUser.email || 'system'
        });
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
    if (currentUser.role === 'admin' || (currentUser.email || '').toLowerCase().trim() === 'administracion@estudiocoach.com') return true;
    
    // 1. Direct custom per-user permissions override role defaults when configured
    if (Array.isArray(currentUser.allowedModules) && currentUser.allowedModules.length > 0) {
      if (module === 'property_landings') {
        return currentUser.allowedModules.includes('property_landings') || currentUser.allowedModules.includes('landing');
      }
      return currentUser.allowedModules.includes(module);
    }

    // 2. Check custom dynamic roles
    const customRole = allRoles.find(r => r.id === currentUser.role);
    if (customRole) {
      if (module === 'property_landings') {
        return customRole.permissions.includes('property_landings') || customRole.permissions.includes('landing');
      }
      return customRole.permissions.includes(module);
    }

    // 3. Fallback to default role permissions
    const rolePerms = rolePermissions[currentUser.role] || [];
    if (module === 'property_landings') {
      return rolePerms.includes('property_landings') || rolePerms.includes('landing');
    }
    return rolePerms.includes(module);
  }, [currentUser, allRoles, rolePermissions]);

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
      ? allCampaigns.filter(c => c.quarter === activeQuarter)
      : allCampaigns.filter(c => c.clientId === activeClientId && c.quarter === activeQuarter);
    
    return (relevantCampaigns || []).flatMap(c => c?.sprints || []);
  }, [allCampaigns, activeClientId, activeQuarter]);

  const dailyPerformanceData = useMemo(() => {
    const dailyData: Record<string, any> = {};
    const quarterDays = getDaysInQuarter(activeQuarter);
    
    // Initialize with all days of the quarter (YYYY-MM-DD)
    quarterDays.forEach(date => {
      const [y, m, d] = date.split('-').map(Number);
      dailyData[date] = { 
        date, 
        sortDate: new Date(y, m - 1, d), 
        views: 0, 
        reach: 0,
        feedViews: 0,
        feedReach: 0,
        feedLikes: 0,
        feedShares: 0,
        feedSaves: 0,
        feedComments: 0,
        feedFollows: 0,
        feedClicks: 0,
        storiesViews: 0,
        storiesReach: 0,
        storiesLikes: 0,
        storiesShares: 0,
        storiesSaves: 0,
        storiesReplies: 0,
        storiesFollows: 0,
        storiesClicks: 0,
        likes: 0,
        shares: 0,
        saves: 0,
        follows: 0,
        comments: 0,
        clicks: 0,
        profileVisits: 0,
        navigation: 0,
        stickerTaps: 0,
        replies: 0
      };
    });
    
    // Get ALL campaigns for the client in this quarter to avoid "gaps" if multiple campaigns exist
    const campaignsToProcess = (activeClientId === 'all' || !activeClientId)
      ? allCampaigns.filter(c => c.quarter === activeQuarter)
      : allCampaigns.filter(c => c.clientId === activeClientId && c.quarter === activeQuarter);

    // Deduplicate to avoid summing same client data multiple times if duplicate campaign docs exist
    // This is the primary cause of "too high" metrics if multiple campaign records are present
    const dedupedMap = new Map<string, Campaign>();
    campaignsToProcess.forEach(camp => {
      const key = `${camp.clientId}_${camp.quarter}`;
      // Prioritize campaigns with more data or consistent ID pattern
      if (!dedupedMap.has(key) || camp.id.startsWith('campaign_')) {
        dedupedMap.set(key, camp);
      }
    });
    const relevantCampaigns = Array.from(dedupedMap.values());

    relevantCampaigns.forEach(campaign => {
      // 1. Add raw daily metrics first (they provide the most complete "Account" view)
      if (campaign.dailyMetrics) {
        Object.entries(campaign.dailyMetrics as Record<string, ContentMetrics>).forEach(([date, metrics]) => {
          if (dailyData[date]) {
            dailyData[date].views += (metrics.views || 0);
            dailyData[date].reach += (metrics.reach || 0);
            dailyData[date].feedViews += (metrics.feedViews || metrics.views || 0);
            dailyData[date].feedReach += (metrics.feedReach || metrics.reach || 0);
            dailyData[date].storiesViews += (metrics.storiesViews || 0);
            dailyData[date].storiesReach += (metrics.storiesReach || 0);
            
            // Likes, shares, etc
            dailyData[date].likes += (metrics.likes || 0);
            dailyData[date].shares += (metrics.shares || 0);
            dailyData[date].saves += (metrics.saves || 0);
            dailyData[date].follows += (metrics.follows || 0);
            dailyData[date].comments += (metrics.comments || 0);
            dailyData[date].clicks += (metrics.clicks || 0);
            
            // Split metrics if available, or fallback to global if it's the only source
            dailyData[date].feedLikes += (metrics.feedLikes || 0);
            dailyData[date].feedShares += (metrics.feedShares || 0);
            dailyData[date].feedSaves += (metrics.feedSaves || 0);
            dailyData[date].feedComments += (metrics.feedComments || 0);
            dailyData[date].feedFollows += (metrics.feedFollows || 0);
            dailyData[date].feedClicks += (metrics.feedClicks || 0);
            
            dailyData[date].storiesLikes += (metrics.storiesLikes || 0);
            dailyData[date].storiesShares += (metrics.storiesShares || 0);
            dailyData[date].storiesSaves += (metrics.storiesSaves || 0);
            dailyData[date].storiesReplies += (metrics.storiesReplies || 0);
            dailyData[date].storiesFollows += (metrics.storiesFollows || 0);
            dailyData[date].storiesClicks += (metrics.storiesClicks || 0);
            
            dailyData[date].profileVisits += (metrics.profileVisits || 0);
            dailyData[date].navigation += (metrics.navigation || 0);
            dailyData[date].stickerTaps += (metrics.stickerTaps || 0);
            dailyData[date].replies += (metrics.storiesReplies || metrics.comments || 0);
          }
        });
      }

      // 2. Add individual content metrics for posts NOT already covered by dailyMetrics 
      const daysWithGlobalMetrics = new Set(Object.keys(campaign.dailyMetrics || {}));

      (campaign.sprints || []).forEach(s => {
        s.weeks.forEach(w => {
          // Feed Posts
          w.contents.forEach(content => {
            if (!content.publishDate) return;
            const date = standardizeDate(content.publishDate, activeQuarter);
            if (date && dailyData[date] && !daysWithGlobalMetrics.has(date)) {
              const m = content.metrics;
              dailyData[date].views += (m?.views || 0);
              dailyData[date].reach += (m?.reach || 0);
              dailyData[date].feedViews += (m?.views || 0);
              dailyData[date].feedReach += (m?.reach || 0);
              
              dailyData[date].likes += (m?.likes || 0);
              dailyData[date].feedLikes += (m?.likes || 0);
              
              dailyData[date].shares += (m?.shares || 0);
              dailyData[date].feedShares += (m?.shares || 0);
              
              dailyData[date].saves += (m?.saves || 0);
              dailyData[date].feedSaves += (m?.saves || 0);
              
              dailyData[date].follows += (m?.follows || 0);
              dailyData[date].feedFollows += (m?.follows || 0);
              
              dailyData[date].comments += (m?.comments || 0);
              dailyData[date].feedComments += (m?.comments || 0);
              
              dailyData[date].clicks += (m?.clicks || 0);
              dailyData[date].feedClicks += (m?.clicks || 0);
            }
          });

          // Stories
          const stories = w.storyProposals || [];
          stories.forEach(story => {
            if (!story.publishDate) return;
            const date = standardizeDate(story.publishDate, activeQuarter);
            if (date && dailyData[date] && !daysWithGlobalMetrics.has(date)) {
              const m = story.metrics;
              dailyData[date].views += (m?.views || 0);
              dailyData[date].reach += (m?.reach || 0);
              dailyData[date].storiesViews += (m?.views || 0);
              dailyData[date].storiesReach += (m?.reach || 0);
              
              dailyData[date].likes += (m?.likes || 0);
              dailyData[date].storiesLikes += (m?.likes || 0);
              
              dailyData[date].shares += (m?.shares || 0);
              dailyData[date].storiesShares += (m?.shares || 0);
              
              dailyData[date].saves += (m?.saves || 0);
              dailyData[date].storiesSaves += (m?.saves || 0);
              
              dailyData[date].follows += (m?.follows || 0);
              dailyData[date].storiesFollows += (m?.follows || 0);
              
              dailyData[date].comments += (m?.comments || 0);
              dailyData[date].storiesReplies += (m?.comments || 0);
              
              dailyData[date].replies += (m?.comments || 0);
              dailyData[date].profileVisits += (m?.profileVisits || 0);
              dailyData[date].navigation += (m?.navigation || 0);
              dailyData[date].stickerTaps += (m?.stickerTaps || 0);
              
              dailyData[date].clicks += (m?.clicks || 0);
              dailyData[date].storiesClicks += (m?.clicks || 0);
            }
          });
        });
      });
    });

    return Object.values(dailyData)
      .sort((a, b) => a.sortDate.getTime() - b.sortDate.getTime())
      .map(d => {
        const [y, m, day] = d.date.split('-');
        return {
          name: `${day}/${m}`, // DD/MM for display
          views: d.views,
          reach: d.reach,
          feedViews: d.feedViews,
          feedReach: d.feedReach,
          feedLikes: d.feedLikes,
          feedShares: d.feedShares,
          feedSaves: d.feedSaves,
          feedComments: d.feedComments,
          feedFollows: d.feedFollows,
          feedClicks: d.feedClicks,
          storiesViews: d.storiesViews,
          storiesReach: d.storiesReach,
          storiesLikes: d.storiesLikes,
          storiesShares: d.storiesShares,
          storiesSaves: d.storiesSaves,
          storiesReplies: d.storiesReplies,
          storiesFollows: d.storiesFollows,
          storiesClicks: d.storiesClicks,
          likes: d.likes,
          shares: d.shares,
          saves: d.saves,
          follows: d.follows,
          comments: d.comments,
          clicks: d.clicks,
          profileVisits: d.profileVisits,
          navigation: d.navigation,
          stickerTaps: d.stickerTaps,
          replies: d.replies,
          fullDate: d.date
        };
      });
  }, [allCampaigns, activeClientId, activeQuarter]);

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
        [role]: modules
      });
      invalidateFsCache('settings_rolePermissions');
    } catch (error) {
      console.error('Error al actualizar permisos:', error);
      toast.error('Error de permisos en el servidor. Verifique su rol administrativo.');
      throw error;
    }
  };

  const handleAddTask = async (task: Task) => {
    // Ensure we use assigneeIds in state to match the updated type
    setAllTasks(prev => [task, ...prev]);
    await setDoc(doc(db, 'tasks', task.id), task);
      toast.success("Datos guardados correctamente");
  };

  const handleUpdateTask = async (task: Task) => {
    setAllTasks(prev => prev.map(t => t.id === task.id ? task : t));
    await setDoc(doc(db, 'tasks', task.id), task, { merge: true });
      toast.success("Datos guardados correctamente");
  };

  const handleUpdateTasks = async (tasksToUpdate: Task[]) => {
    if (tasksToUpdate.length === 0) return;
    const map = new Map(tasksToUpdate.map(t => [t.id, t]));
    setAllTasks(prev => prev.map(t => map.get(t.id) || t));
    const { doc, writeBatch } = await import('firebase/firestore');
    const batch = writeBatch(db);
    tasksToUpdate.forEach(t => {
      batch.set(doc(db, 'tasks', t.id), t, { merge: true });
    });
    await batch.commit();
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
    const { deleteDoc, doc } = await import('firebase/firestore');
    await deleteDoc(doc(db, 'tasks', id));
  };

  const handleDeleteTasks = async (ids: string[]) => {
    setAllTasks(prev => prev.filter(t => !ids.includes(t.id)));
    const { deleteDoc, doc, writeBatch } = await import('firebase/firestore');
    const batch = writeBatch(db);
    ids.forEach(id => {
      batch.delete(doc(db, 'tasks', id));
    });
    await batch.commit();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsAuthChecking(true);
    const normalizedEmail = loginEmail.toLowerCase().trim();
    try {
      let cred;
      try {
        cred = await signInWithEmailAndPassword(auth, normalizedEmail, loginPassword);
      } catch (signInErr: any) {
        // Only auto-provision Firebase Auth credentials if the email is pre-authorized in Firestore (or primary admin / empty workspace)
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
            cred = await createUserWithEmailAndPassword(auth, normalizedEmail, loginPassword);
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
      await signOut(auth);
    } catch (err) {
      console.error(err);
    }
  };

  const saveLandingChanges = async () => {
    if (!tempAgencyLandingConfig) return;
    setIsSavingLanding(true);
    await handleUpdateLandingConfig(tempAgencyLandingConfig);
    setIsSavingLanding(false);
  };

  const syncCampaignSprints = async (nextSprints: CalendarSprint[]) => {
    if (!activeClientId || activeClientId === 'all') return;

    // 1. Deduplicate by ID
    const seenSprintIds = new Set<string>();
    const cleanedSprints = nextSprints.filter(s => {
      if (seenSprintIds.has(s.id)) return false;
      seenSprintIds.add(s.id);
      return true;
    }).map(sprint => ({
      ...sprint,
      weeks: (sprint.weeks || []).map(week => {
        const seenContentIds = new Set<string>();
        return {
          ...week,
          contents: (week.contents || []).filter(c => {
            if (seenContentIds.has(c.id)) return false;
            seenContentIds.add(c.id);
            return true;
          })
        };
      })
    }));

    setSprints(cleanedSprints);
    
    // Use a deterministic ID based on client and quarter to prevent duplicates
    const deterministicId = `campaign_${activeClientId}_${activeQuarter.replace(/\s+/g, '_')}`;
    
    const campaignData: Campaign = {
      id: deterministicId,
      clientId: activeClientId,
      name: `Campaña ${activeQuarter}`,
      quarter: activeQuarter,
      sprints: cleanedSprints
    };

    try {
      console.log(`Syncing campaign for client ${activeClientId} using ID: ${deterministicId}`);
      await setDoc(doc(db, 'campaigns', deterministicId), cleanObject(campaignData), { merge: true });
      toast.success("Datos guardados correctamente");
    } catch (error) {
      console.error("Error syncing campaign to Firestore:", error);
    }
  };

  const moveSprintToIndex = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) {
      setMovingSprintIndex(null);
      return;
    }
    const nextSprints = [...sprints];
    const [movedSprint] = nextSprints.splice(fromIndex, 1);
    nextSprints.splice(toIndex, 0, movedSprint);
    syncCampaignSprints(nextSprints);
    setMovingSprintIndex(null);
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

  const handleImportCalendar = async (jsonToImport?: Record<string, unknown>) => {
    const textToImport = jsonToImport ? JSON.stringify(jsonToImport) : importText;
    if (!textToImport || !activeClientId) return;
    if (activeClientId === 'all') {
      toast.error('Por favor, selecciona un cliente específico antes de importar. No se puede importar en la vista general.');
      return;
    }
    
    setIsImporting(true);
    
    // Direct fallback logic - AI Disabled
    const data = parseCalendarFallback(jsonToImport ? jsonToImport : JSON.parse(textToImport));
    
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
      setImportText('');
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
      const jsonObjects = utils.sheet_to_json(worksheet, { range: headerRowIdx, raw: false, defval: "" });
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

    const { doc, setDoc } = await import('firebase/firestore');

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

    const batch = writeBatch(db);
    newFollowDocs.forEach(item => {
      batch.set(doc(db, 'organic_follows', item.id), item);
    });
    await batch.commit();
    invalidateFsCache('organic_follows');

    for (const [key, count] of Object.entries(additions)) {
      const [month, weekStr] = key.split('_');
      const week = parseInt(weekStr);
      const filteredFollows = allOrganicFollows.filter(o =>
        o.clientId === activeClientId &&
        o.month === month &&
        o.week === week
      );
      const previousCount = filteredFollows.length;

      if (previousCount < 25 && (previousCount + count) >= 25) {
        await addDoc(collection(db, 'notifications'), {
          title: 'Objetivo de CM Alcanzado',
          body: `El CM ha cumplido el objetivo de seguir a 25 personas en la semana ${week} de ${month}`,
          type: 'comentario',
          roles: ['client', 'director'],
          clientId: activeClientId,
          read: false,
          createdAt: new Date().toISOString()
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
    
    const { setDoc, doc } = await import('firebase/firestore');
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
    
    const { writeBatch } = await import('firebase/firestore');
    const batch = writeBatch(db);
    processedContacts.forEach(c => {
      const ref = doc(db, 'contacts', c.id);
      batch.set(ref, c);
    });
    await batch.commit();
    invalidateFsCache('contacts');
    
    const message = availableSpace <= 0 
      ? "Límite excedido. Los contactos se guardaron solo en la Matriz de Datos."
      : newContacts.length > availableSpace 
        ? `Se agregaron ${contactsToCRM.length} contactos al CRM y ${newContacts.length} a la Matriz de Datos.`
        : `Se agregaron ${newContacts.length} contactos exitosamente.`;
    toast.info(message);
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
    // 1. Calculate next sprints from current state
    const nextSprints = sprints.map(s => ({
      ...s,
      weeks: s.weeks.map(w => ({
        ...w,
        contents: w.contents.map(c => {
          if (c.id === contentId) {
            // Track status history if status is changing
            let updatedHistory = [...(c.statusHistory || [])];
            if (updates.status && updates.status !== c.status) {
              updatedHistory.push({
                status: updates.status,
                timestamp: new Date().toISOString()
              });
              
              // Trigger notification
              const notification = getNotificationForStatusChange(c, c.status || 'Pendiente', updates.status);
              if (notification) {
                addDoc(collection(db, 'notifications'), {
                  ...notification,
                  clientId: activeClientId,
                  target: c.id,
                  isContent: true,
                  read: false,
                  createdAt: new Date().toISOString()
                });
              }

              // Log status change
              if (currentUser) {
                logCalendarActivity(
                  'STATUS_CHANGE', 
                  'content', 
                  c.id, 
                  c.title, 
                  { oldValue: c.status || 'Pendiente', newValue: updates.status }, 
                  currentUser.id, 
                  currentUser.name,
                  activeClientId !== 'all' ? activeClientId : c.memberId // best effort for clientId
                );
              }
            } else if (currentUser && updates.propertyId && updates.propertyId !== c.propertyId) {
              // Log linking a property (skip noisy generic UPDATE writes to save database quota)
              logCalendarActivity(
                'ASSOCIATE_CONTENT', 
                'property', 
                updates.propertyId, 
                c.title, 
                { note: 'Pieza de contenido asociada a la propiedad' }, 
                currentUser.id, 
                currentUser.name,
                activeClientId !== 'all' ? activeClientId : undefined
              );
            }

            const updatedContent = { 
              ...c, 
              ...updates,
              statusHistory: updatedHistory 
            };
            if (selectedContent?.id === contentId) setSelectedContent(updatedContent);
            return updatedContent;
          }
          return c;
        })
      }))
    }));

    // Update local state for fast UI
    setSprints(nextSprints);
    setAllCampaigns(prev => prev.map(camp => {
      const hasContent = (camp.sprints || []).some(s => (s.weeks || []).some(w => (w.contents || []).some(c => c.id === contentId)));
      if (!hasContent) return camp;
      return {
        ...camp,
        sprints: (camp.sprints || []).map(s => ({
          ...s,
          weeks: (s.weeks || []).map(w => ({
            ...w,
            contents: (w.contents || []).map(c => {
              if (c.id !== contentId) return c;
              const updatedHistory = [...(c.statusHistory || [])];
              if (updates.status && updates.status !== c.status) {
                updatedHistory.push({ status: updates.status, timestamp: new Date().toISOString() });
              }
              return { ...c, ...updates, statusHistory: updatedHistory };
            })
          }))
        }))
      };
    }));

    // 2. Sync to Firestore
    let updatedContentFromPool: CalendarContent | undefined;

    if (activeClientId !== 'all') {
      syncCampaignSprints(nextSprints);
    } else {
      // In 'all' mode, we find the specific campaign that owns this content
      const poolToSearch = allCampaigns.length > 0 ? allCampaigns : campaigns;
      const targetCampFound = poolToSearch.find(camp => 
        (camp.sprints || []).some(s => (s.weeks || []).some(w => (w.contents || []).some(c => c.id === contentId)))
      );
      if (targetCampFound) {
        const updatedCamp = {
          ...targetCampFound,
          sprints: (targetCampFound.sprints || []).map(s => ({
            ...s,
            weeks: (s.weeks || []).map(w => ({
              ...w,
              contents: (w.contents || []).map(c => {
                if (c.id === contentId) {
                  let updatedHistory = [...(c.statusHistory || [])];
                  if (updates.status && updates.status !== c.status) {
                    updatedHistory.push({
                      status: updates.status,
                      timestamp: new Date().toISOString()
                    });
                  }
                  const nextItem: CalendarContent = { ...c, ...updates, statusHistory: updatedHistory };
                  updatedContentFromPool = nextItem;
                  return nextItem;
                }
                return c;
              })
            }))
          }))
        };
        setAllCampaigns(prev => prev.map(camp => camp.id === updatedCamp.id ? updatedCamp : camp));
        try {
          await setDoc(doc(db, 'campaigns', updatedCamp.id), updatedCamp, { merge: true });
          toast.success("Datos guardados correctamente");
        } catch (error) {
          console.error("Error updating campaign document:", error);
        }
      }
    }

    // 3. FINANCIAL SYNC: Only write to team_output when a billing-relevant field actually changed
    const finalContentState =
      updatedContentFromPool ||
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
        const targetCamp = (allCampaigns.length > 0 ? allCampaigns : campaigns).find(camp => 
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
    // Update local state for fast UI across all modules
    setAllCampaigns(prev => prev.map(camp => {
      let campHasUpdates = false;
      const nextCampSprints = camp.sprints.map(s => ({
        ...s,
        weeks: s.weeks.map(w => ({
          ...w,
          contents: w.contents.map(c => {
            if (updatesMap[c.id]) {
              campHasUpdates = true;
              return { ...c, ...updatesMap[c.id] };
            }
            return c;
          })
        }))
      }));

      if (!campHasUpdates) return camp;
      return { ...camp, sprints: nextCampSprints };
    }));

    // Update selected content if it was one of the updated ones
    if (selectedContent && updatesMap[selectedContent.id]) {
      setSelectedContent({ ...selectedContent, ...updatesMap[selectedContent.id] });
    }

    // Calculate nextSprints for current view sync
    const nextSprints = sprints.map(s => ({
      ...s,
      weeks: s.weeks.map(w => ({
        ...w,
        contents: w.contents.map(c => updatesMap[c.id] ? { ...c, ...updatesMap[c.id] } : c)
      }))
    }));

    setSprints(nextSprints);

    // 2. Sync to Firestore
    if (activeClientId !== 'all') {
      syncCampaignSprints(nextSprints);
    } else {
      // Group updates by campaign to minimize writes
      const campaignUpdates: Record<string, any> = {};
      
      Object.keys(updatesMap).forEach(contentId => {
        const targetCamp = campaigns.find(camp => 
          camp.sprints.some(sp => sp.weeks.some(w => w.contents.some(c => c.id === contentId)))
        );
        if (targetCamp) {
          if (!campaignUpdates[targetCamp.id]) {
            campaignUpdates[targetCamp.id] = { ...targetCamp };
          }
          
          campaignUpdates[targetCamp.id].sprints = campaignUpdates[targetCamp.id].sprints.map((sp: any) => ({
            ...sp,
            weeks: sp.weeks.map((w: CalendarWeek) => ({
              ...w,
              contents: w.contents.map((c: CalendarContent) => updatesMap[c.id] ? { ...c, ...updatesMap[c.id] } : c)
            }))
          }));
        }
      });

      for (const campId of Object.keys(campaignUpdates)) {
        try {
          await setDoc(doc(db, 'campaigns', campId), campaignUpdates[campId], { merge: true });
      toast.success("Datos guardados correctamente");
        } catch (error) {
          console.error(`Error updating campaign ${campId}:`, error);
        }
      }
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

  const addContent = () => {
    if (!addingToWeek || !newContentData.title) return;
    const { sprintId, weekNumber } = addingToWeek;
    
    // Default "receta" checklist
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
      title: newContentData.title,
      format: newContentData.format,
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
    setNewContentData({ title: '', format: 'Reel' });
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
    const { deleteDoc, doc } = await import('firebase/firestore');
    await deleteDoc(doc(db, 'properties', id));
    invalidateFsCache('properties');
  };

  const addComment = async () => {
    if (!selectedContent || !newCommentText.trim()) return;
    
    const isDirectorOnly = currentUserRole === 'director' && !isAdmin;
    const role = isAdmin ? 'admin' : (isDirectorOnly ? 'director' : (isDesigner ? 'designer' : (isClient ? 'client' : 'editor')));
    const author = (currentUser?.name && currentUser.name.trim() !== 'Cargando...') 
      ? currentUser.name 
      : (isAdmin ? 'Admin' : (isDirectorOnly ? 'Director' : (isDesigner ? 'Diseñador' : (isClient ? 'Cliente' : 'Editor'))));

    const newComment: ContentComment = {
      id: Math.random().toString(36).substr(2, 9),
      author,
      role: role as any,
      text: newCommentText,
      timestamp: new Date().toISOString(),
      isResolved: false
    };

    const updatedComments = [...(selectedContent.comments || []), newComment];
    
    const updates: Partial<CalendarContent> = { comments: updatedComments };
    if (isClient) {
      updates.status = 'Modificando';
      updates.feedbackNotes = newCommentText;
      updates.feedbackResolved = false;
    }
    
    updateContentFields(selectedContent.id, updates);

    // Also trigger notification for cards
    try {
      await addDoc(collection(db, 'notifications'), {
        title: `Nuevo comentario en ${selectedContent.title}`,
        body: `${author}: "${newCommentText}"`,
        type: 'comment',
        clientId: activeClientId,
        target: selectedContent.id,
        read: false,
        createdAt: new Date().toISOString()
      });
    } catch (e) {
      console.warn("Could not create notification for new comment:", e);
    }

    setNewCommentText('');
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

      setAllCampaigns(prev => prev.map(c => c.id === campaign.id ? { ...c, sprints: updatedSprints } : c));
      if (campaign.clientId === activeClientId) {
        setSprints(updatedSprints);
      }

      toast.success(isResolved ? "Comentario marcado como resuelto" : "Comentario reabierto (pendiente)");
    } catch (err) {
      console.error("Error toggling resolve comment:", err);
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
      console.error("Error al resolver todos los comentarios:", err);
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

      await addDoc(collection(db, 'notifications'), {
        title: `Respuesta en ${cardTitle}`,
        body: `${author}: "${text}"`,
        type: 'comment',
        clientId: campaign.clientId,
        target: contentId,
        read: false,
        createdAt: new Date().toISOString()
      });

      setAllCampaigns(prev => prev.map(c => c.id === campaign.id ? { ...c, sprints: updatedSprints } : c));
      if (campaign.clientId === activeClientId) {
        setSprints(updatedSprints);
      }

      toast.success("Respuesta enviada a la tarjeta");
    } catch (err) {
      console.error("Error adding reply to card:", err);
      toast.error("Error al enviar la respuesta");
    }
  };

  // Clean up any test comments (Sofia & Santiago) once per session
  useEffect(() => {
    if (!isAuthenticated || allCampaigns.length === 0 || cleanedTestCommentsRef.current) return;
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

    // Clean test notifications
    appNotifications.forEach(notif => {
      const isTestNotif = 
        (notif.body?.includes('Sofía:') || notif.body?.includes('Santiago:')) &&
        (notif.body?.includes('tipografía en la segunda lámina') || notif.body?.includes('corte del Reel'));
      if (isTestNotif) {
        deleteDoc(doc(db, 'notifications', notif.id)).catch(err => console.warn('Could not delete test notif:', err));
      }
    });
  }, [isAuthenticated, allCampaigns.length, appNotifications.length]);

  const handleAiGenerate = async () => {
    if (!aiInput) return;
    setIsGenerating(true);
    const suggestion = await generateScriptSuggestion('Propiedad Activa', 'Premium', aiInput);
    setAiOutput(suggestion);
    setIsGenerating(false);
  };

  // --- Modals ---
  const renderSprintMoveModal = () => {
    if (movingSprintIndex === null) return null;
    
    return (
      <div className="fixed inset-0 bg-[#0F172A]/80 backdrop-blur-md z-[100] flex items-center justify-center p-6" onClick={() => setMovingSprintIndex(null)}>
        <motion.div 
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bg-white w-full max-w-lg rounded-[48px] overflow-hidden shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-10 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none mb-1">Reposicionar Sprint</h3>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Selecciona el nuevo destino para el Sprint {movingSprintIndex + 1}</p>
            </div>
            <button onClick={() => setMovingSprintIndex(null)} className="p-4 bg-slate-100 rounded-full hover:bg-slate-200 transition-all">
              <X size={20} />
            </button>
          </div>
          
          <div className="p-8 max-h-[60vh] overflow-y-auto custom-scrollbar">
            <div className="space-y-4">
              {/* Option to move to very beginning */}
              <button 
                onClick={() => moveSprintToIndex(movingSprintIndex, 0)}
                className="w-full p-6 bg-slate-50 border-2 border-transparent hover:border-blue-600 rounded-3xl flex items-center justify-between group transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="text-[10px] font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-lg uppercase tracking-widest italic">Inicio</div>
                  <span className="font-black text-[#1E293B] uppercase italic">Posición 1</span>
                </div>
                <ArrowRight size={18} className="text-slate-300 group-hover:text-blue-600 transform group-hover:translate-x-1 transition-all" />
              </button>

              {visibleSprints.map((s, idx) => {
                if (idx === movingSprintIndex) return null;
                // Destination index calculation: 
                // If moving down (idx > movingSprintIndex), destination is idx
                // If moving up (idx < movingSprintIndex), destination is idx + 1
                const destIdx = idx < movingSprintIndex ? idx + 1 : idx;
                
                return (
                  <button 
                    key={s.id}
                    onClick={() => moveSprintToIndex(movingSprintIndex, destIdx)}
                    className="w-full p-6 bg-slate-50 border-2 border-transparent hover:border-blue-600 rounded-3xl flex items-center justify-between group transition-all"
                  >
                    <div className="flex items-center gap-4">
                       <div className="text-[10px] font-black text-slate-400 bg-white border border-slate-200 px-3 py-1 rounded-lg uppercase tracking-widest italic">Mover después de</div>
                       <span className="font-black text-[#1E293B] uppercase italic">{s.name.split(':')[0] || `Sprint ${idx + 1}`}</span>
                    </div>
                    <ArrowRight size={18} className="text-slate-300 group-hover:text-blue-600 transform group-hover:translate-x-1 transition-all" />
                  </button>
                );
              })}
            </div>
          </div>
          
          <div className="p-8 bg-slate-50/50 border-t border-slate-100">
             <button 
               onClick={() => setMovingSprintIndex(null)}
               className="w-full py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-[0.2em] text-[10px] hover:bg-slate-800 transition-all shadow-xl"
             >
               Cancelar Movimiento
             </button>
          </div>
        </motion.div>
      </div>
    );
  };

  const renderQuickAccessSelectionModal = () => {
    if (!isSelectingQuickAccess) return null;
    
    const availableModules: AppModule[] = [
      'prioridades', 'tasks', 'notifications', 'calendar', 'filmmaker', 'editor', 'diseno',
      'publicador', 'stats', 'community_manager', 'estadisticas_organico', 'cercania',
      'seguimiento_organico', 'landing', 'pixel_guide', 'anuncios', 'chat_cliente',
      'cliente', 'brand', 'properties', 'admin', 'finance', 'agency-web', 'users', 'help'
    ].filter(m => isModuleAllowed(m as AppModule)) as AppModule[];

    return (
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[150] flex items-center justify-center p-4" onClick={() => setIsSelectingQuickAccess(false)}>
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white w-full max-w-lg rounded-[32px] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        >
          <div className="p-6 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white/80 backdrop-blur-sm z-10">
            <div>
              <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter flex items-center gap-2">
                <Star className="text-amber-400" size={24} /> Mi Elección
              </h3>
              <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold mt-1">
                Selecciona tu módulo de acceso rápido
              </p>
            </div>
            <button onClick={() => setIsSelectingQuickAccess(false)} className="p-2 bg-slate-100 text-slate-500 rounded-xl hover:bg-slate-200 transition-colors">
              <X size={20} />
            </button>
          </div>
          
          <div className="p-6 overflow-y-auto custom-scrollbar">
             <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {availableModules.map(module => {
                  const info = getQuickAccessInfo(module);
                  const isSelected = quickAccessTab === module;
                  return (
                    <button
                      key={module}
                      onClick={() => {
                        setQuickAccessTab(module);
                        localStorage.setItem('quickAccessTab', module);
                        setIsSelectingQuickAccess(false);
                      }}
                      className={`p-4 rounded-2xl flex items-center gap-3 transition-all text-left group border-2 ${isSelected ? 'border-amber-400 bg-amber-50' : 'border-slate-100 bg-white hover:border-amber-200 hover:bg-amber-50/30'}`}
                    >
                      <div className={`p-2 rounded-xl transition-all ${isSelected ? 'bg-amber-400 text-white shadow-md' : 'bg-slate-100 text-slate-500 group-hover:bg-amber-100 group-hover:text-amber-600'}`}>
                        {info.icon}
                      </div>
                      <div>
                        <p className={`text-xs font-black uppercase tracking-wider ${isSelected ? 'text-amber-700' : 'text-[#0F172A]'}`}>{info.label}</p>
                        <p className="text-[9px] text-slate-400 font-bold uppercase mt-0.5">Módulo Principal</p>
                      </div>
                      {isSelected && <div className="ml-auto flex items-center justify-center w-6 h-6 bg-amber-400 text-white rounded-full shadow-sm"><Check size={12} className="stroke-[3]" /></div>}
                    </button>
                  );
                })}
             </div>
          </div>
          {quickAccessTab && (
            <div className="p-4 border-t border-slate-100 bg-slate-50 text-center">
              <button 
                onClick={() => {
                  setQuickAccessTab(null);
                  localStorage.removeItem('quickAccessTab');
                  setIsSelectingQuickAccess(false);
                }}
                className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-red-500 transition-colors py-2 px-4"
              >
                Remover Acceso Rápido
              </button>
            </div>
          )}
        </motion.div>
      </div>
    );
  };

  if (isAuthChecking || (isAuthenticated && !isDataLoaded)) {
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
    if (isFetchingLanding) {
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
          </motion.div>
        </div>
      );
    }
    if (publicPropertyConfig) {
      return (
        <>
          <Toaster position="bottom-right" richColors />
          <PropertyShowcase
            property={publicPropertyConfig}
            clientId={publicPropertyConfig.clientId}
            hideCloseButton
            onClose={() => {
              window.location.href = '/';
            }}
          />
        </>
      );
    }
    if (publicPillarData) {
      return (
        <>
          <Toaster position="bottom-right" richColors />
          <NeighborhoodPillarPublicView
            pillar={publicPillarData.pillar}
            properties={publicPillarData.properties}
          />
        </>
      );
    }
    if (publicConfig) {
      return (
        <>
          <Toaster position="bottom-right" richColors />
          <PublicLandingView config={publicConfig} />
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
        <div className="min-h-screen w-full bg-[#0F172A] flex items-center justify-center p-6 relative overflow-hidden font-sans">
           {/* Animated Background Decoration */}
           <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
              <motion.div 
                animate={{ 
                  scale: [1, 1.2, 1],
                  rotate: [0, 90, 0],
                  opacity: [0.1, 0.2, 0.1]
                }}
                transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
                className="absolute top-[-20%] right-[-10%] w-[80%] h-[80%] bg-blue-500/20 blur-[150px] rounded-full" 
              />
              <motion.div 
                animate={{ 
                  scale: [1, 1.3, 1],
                  opacity: [0.1, 0.3, 0.1]
                }}
                transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
                className="absolute bottom-[-15%] left-[-10%] w-[70%] h-[70%] bg-blue-800/20 blur-[120px] rounded-full" 
              />
           </div>

           <motion.div 
                initial={{ opacity: 0, scale: 0.9, y: 30 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className="bg-white/95 backdrop-blur-3xl p-10 md:p-16 rounded-[64px] shadow-[0_48px_120px_-20px_rgba(0,0,0,0.6)] w-full max-w-xl relative z-10 border border-white/50"
              >
                <div className="text-center mb-14">
                  <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.2, type: "spring" }}
                  >
                    <Logo className="w-28 h-28 mx-auto mb-10 drop-shadow-2xl" />
                  </motion.div>
                  <h1 className="text-4xl md:text-5xl font-black text-[#0F172A] italic tracking-tighter uppercase leading-none">Estudio Coach</h1>
                  <div className="h-1 w-12 bg-blue-600 mx-auto mt-8 mb-8 rounded-full" />
                  <p className="text-slate-500 text-[12px] font-black uppercase tracking-[0.4em] italic opacity-70">
                    {isRecoverMode ? 'Recuperar Cuenta' : 'Portal de Gestión Integrada'}
                  </p>
                </div>

                {!isRecoverMode ? (
                  <form onSubmit={async (e) => {
                    e.preventDefault();
                    await handleLogin(e);
                    if (auth.currentUser) {
                      setIsLoginModalOpen(false);
                      setIsDirectLogin(false);
                      setIsLoginPage(false);
                      window.history.pushState({}, '', '/');
                    }
                  }} className="space-y-8">
                    <div className="space-y-3">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-6 italic">Email Institucional</label>
                      <input 
                        type="email" 
                        value={loginEmail}
                        onChange={e => setLoginEmail(e.target.value)}
                        className="w-full bg-slate-100/50 border border-transparent rounded-[32px] px-8 py-6 text-xl font-bold text-[#0F172A] placeholder-slate-400 outline-none focus:ring-4 focus:ring-blue-600/10 focus:border-blue-600 transition-all shadow-inner"
                        placeholder="ejemplo@estudiocoach.com"
                        required
                      />
                    </div>
                    <div className="space-y-3">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-6 italic">Contraseña</label>
                      <input 
                        type="password" 
                        value={loginPassword}
                        onChange={e => setLoginPassword(e.target.value)}
                        className="w-full bg-slate-100/50 border border-transparent rounded-[32px] px-8 py-6 text-xl font-bold text-[#0F172A] placeholder-slate-400 outline-none focus:ring-4 focus:ring-blue-600/10 focus:border-blue-600 transition-all shadow-inner"
                        placeholder="••••••••"
                        required
                      />
                    </div>

                    {loginError && (
                      <motion.div 
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="text-[11px] text-rose-500 bg-rose-50 p-6 rounded-[32px] border border-rose-100 font-bold flex flex-col gap-4"
                      >
                         <div className="flex items-start gap-4">
                           <AlertCircle size={20} className="shrink-0 text-rose-500" />
                           <span>{loginError}</span>
                         </div>
                         {((loginError.includes("Contraseña") || loginError.includes("incorrecta") || loginError.includes("credential")) && loginEmail.toLowerCase().trim() === 'administracion@estudiocoach.com') && (
                           <div className="mt-2 pt-4 border-t border-rose-200/50 flex flex-col gap-2">
                             <p className="text-slate-600 font-medium leading-relaxed">¿Has reconectado la base de datos y tu contraseña no coincide? Haz clic abajo para enviarte instantáneamente un correo de recuperación a <strong>administracion@estudiocoach.com</strong>:</p>
                             <button
                               type="button"
                               onClick={async (e) => {
                                 e.preventDefault();
                                 try {
                                   const { sendPasswordResetEmail } = await import('firebase/auth');
                                   await sendPasswordResetEmail(auth, 'administracion@estudiocoach.com');
                                   toast.success("¡Correo de recuperación enviado con éxito!");
                                   setLoginError("Te hemos enviado un enlace de recuperación a administracion@estudiocoach.com. Revisa tu buzón.");
                                 } catch (err: unknown) {
                                   toast.error("Error al enviar: " + err.message);
                                 }
                               }}
                               className="bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[9px] py-3 px-5 rounded-xl transition-all self-start italic shadow-md shadow-blue-200 mt-1"
                             >
                               Enviar Enlace de Recuperación
                             </button>
                           </div>
                         )}
                      </motion.div>
                    )}

                    <div className="pt-4 space-y-4">
                      <button type="submit" className="w-full bg-[#0F172A] text-white py-8 rounded-[32px] font-black uppercase tracking-[0.25em] text-sm hover:bg-blue-600 transition-all shadow-2xl shadow-blue-900/30 active:scale-[0.98] italic">
                        Acceder al Sistema
                      </button>

                      <div className="relative my-6 py-2">
                        <div className="absolute inset-0 flex items-center">
                          <div className="w-full border-t border-slate-100" />
                        </div>
                        <div className="relative flex justify-center">
                          <span className="bg-white px-4 text-[9px] uppercase font-black text-slate-300 tracking-widest">O accede sin contraseña</span>
                        </div>
                      </div>

                      <button 
                        type="button" 
                        onClick={async () => {
                          await handleGoogleLogin();
                          if (auth.currentUser) {
                            setIsLoginModalOpen(false);
                            setIsDirectLogin(false);
                            setIsLoginPage(false);
                            window.history.pushState({}, '', '/');
                          }
                        }}
                        className="w-full bg-[#F8FAFC] border border-slate-200 text-[#0F172A] py-5 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-slate-50 transition-all"
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                        Ingresar con Google
                      </button>
                    </div>
                    
                    <div className="pt-8 flex flex-col gap-6 items-center">
                      <button 
                        type="button"
                        onClick={() => setIsRecoverMode(true)}
                        className="text-slate-400 text-[10px] font-black uppercase tracking-widest hover:text-blue-600 transition-colors italic group"
                      >
                        <span className="border-b border-transparent group-hover:border-blue-600/30 pb-1">¿No recuerdas tu acceso? Haz clic aquí</span>
                      </button>
                      
                      <button 
                        type="button"
                        onClick={() => {
                          setIsDirectLogin(false);
                          setIsLoginPage(false);
                          window.location.href = '/';
                        }}
                        className="text-slate-400 text-[10px] font-black uppercase tracking-widest hover:text-[#0F172A] transition-colors italic underline underline-offset-8 decoration-slate-200"
                      >
                        Salir / Volver a la Web Principal
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-8">
                    {resetPasswordCode ? (
                       <div className="space-y-10">
                        <div className="text-center">
                          <div className="w-24 h-24 bg-blue-600 text-white rounded-[40px] flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-blue-200">
                            <Unlock size={48} />
                          </div>
                          <h3 className="text-[#0F172A] font-black uppercase italic tracking-tighter text-3xl leading-tight">Configurar Nueva<br/>Contraseña</h3>
                        </div>

                        <div className="space-y-8">
                          <div className="space-y-3">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block ml-6 italic">Ingresa tu nueva clave</label>
                            <input 
                              type="password" 
                              value={loginPassword}
                              onChange={e => setLoginPassword(e.target.value)}
                              className="w-full bg-slate-100/50 border border-transparent rounded-[32px] px-8 py-6 text-xl font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all shadow-inner"
                              placeholder="Mínimo 6 caracteres"
                              required
                            />
                          </div>

                          {loginError && (
                            <div className="text-[11px] text-rose-500 bg-rose-50 p-6 rounded-[32px] border border-rose-100 font-bold">
                              {loginError}
                            </div>
                          )}

                          <button 
                            disabled={isResettingPassword}
                            onClick={async () => {
                              if (!loginPassword || loginPassword.length < 6) {
                                setLoginError('La contraseña debe tener al menos 6 caracteres.');
                                return;
                              }
                              setIsResettingPassword(true);
                              setLoginError('');
                              try {
                                const { confirmPasswordReset } = await import('firebase/auth');
                                await confirmPasswordReset(auth, resetPasswordCode, loginPassword);
                                toast.success("Contraseña actualizada con éxito");
                                setResetPasswordCode(null);
                                setIsRecoverMode(false);
                                setLoginPassword('');
                              } catch (e: unknown) {
                                setLoginError(e.message);
                              } finally {
                                setIsResettingPassword(false);
                              }
                            }}
                            className="w-full bg-blue-600 text-white py-8 rounded-[32px] font-black uppercase tracking-widest text-sm hover:bg-[#0F172A] transition-all shadow-2xl shadow-blue-100 italic"
                          >
                            {isResettingPassword ? 'Guardando...' : 'Guardar y Entrar'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-10">
                        <div className="text-center">
                          <h3 className="text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter">Recuperar Acceso</h3>
                          <p className="text-slate-400 text-[11px] font-bold uppercase tracking-widest mt-4">
                            {recoverEmailSent ? 'Hemos enviado un correo seguro' : 'Ingresa tu email institucional para resetear tu clave'}
                          </p>
                        </div>
                        {recoverEmailSent ? (
                          <motion.div 
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="bg-emerald-50/50 p-12 rounded-[56px] border border-emerald-100 text-center"
                          >
                            <div className="w-20 h-20 bg-emerald-500 text-white rounded-[32px] flex items-center justify-center mx-auto mb-8 shadow-xl shadow-emerald-200">
                              <Bell size={40} />
                            </div>
                            <p className="text-sm text-emerald-950 font-bold leading-relaxed mb-10">Te hemos enviado un enlace de recuperación. Revisa tu buzón y sigue los pasos.</p>
                            <button onClick={() => setIsRecoverMode(false)} className="text-emerald-700 text-[10px] font-black uppercase tracking-[0.2em] hover:opacity-70 transition-all border-b-2 border-emerald-200 pb-2 italic">Volver al Portal</button>
                          </motion.div>
                        ) : (
                          <form onSubmit={async (e) => {
                            e.preventDefault();
                            setLoginError('');
                            try {
                              const { sendPasswordResetEmail } = await import('firebase/auth');
                              await sendPasswordResetEmail(auth, loginEmail);
                              setRecoverEmailSent(true);
                            } catch (err: unknown) {
                              setLoginError(err.message);
                            }
                          }} className="space-y-8">
                            <div className="space-y-3">
                               <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-6 italic px-2">Correo de Recuperación</label>
                               <input 
                                 type="email" 
                                 value={loginEmail}
                                 onChange={e => setLoginEmail(e.target.value)}
                                 className="w-full bg-slate-100/50 border border-transparent rounded-[32px] px-8 py-6 text-lg font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all shadow-inner"
                                 placeholder="tu@estudiocoach.com"
                                 required
                               />
                            </div>
                            {loginError && <div className="text-[11px] text-rose-500 font-bold px-6">{loginError}</div>}
                            <div className="pt-6">
                               <button type="submit" className="w-full bg-blue-600 text-white py-8 rounded-[32px] font-black uppercase tracking-widest text-sm shadow-2xl shadow-blue-100 italic hover:bg-[#0F172A] transition-all">Enviar Enlace de Reseteo</button>
                            </div>
                            <button type="button" onClick={() => setIsRecoverMode(false)} className="w-full text-slate-400 text-[10px] font-black uppercase tracking-widest hover:text-blue-600 transition-all italic underline underline-offset-8 decoration-slate-200">Cancelar y Regresar</button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                )}
           </motion.div>
           
           <div className="absolute bottom-12 left-0 w-full text-center z-10">
              <p className="text-[11px] font-black text-white/20 uppercase tracking-[1em] italic">Estudio Coach © {new Date().getFullYear()} / Secure Access Portal</p>
           </div>
        </div>
      );
    }

    return (
      <>
        <AgencyLanding 
          onLogin={() => {
            window.history.pushState(null, '', '/login');
            setIsLoginPage(true);
          }} 
          brands={users.filter(u => u.role === 'client')}
          config={agencyLandingConfig}
        />
        
        {/* Login Modal Overlay */}
        <AnimatePresence>
          {isLoginModalOpen && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsLoginModalOpen(false)}
                className="absolute inset-0 bg-[#0F172A]/80 backdrop-blur-md"
              />
              
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="bg-white p-10 rounded-[40px] shadow-2xl w-full max-w-md relative z-10"
              >
                <button 
                  onClick={() => setIsLoginModalOpen(false)}
                  className="absolute top-6 right-6 p-2 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <X size={20} />
                </button>

                <div className="text-center mb-10">
                  <Logo className="w-20 h-20 mx-auto mb-6" />
                  <h1 className="text-3xl font-black text-[#0F172A] italic tracking-tighter uppercase">Estudio Coach</h1>
                  <p className="text-slate-400 mt-2 text-xs font-black uppercase tracking-widest">
                    {isRecoverMode ? 'Recuperar Acceso' : 'Sistema de Gestión / login'}
                  </p>
                </div>

                {!isRecoverMode ? (
                  <form onSubmit={async (e) => {
                    e.preventDefault();
                    await handleLogin(e);
                    if (auth.currentUser) setIsLoginModalOpen(false);
                  }} className="space-y-4 mb-6">
                    <div>
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-4">Email</label>
                      <input 
                        type="email" 
                        value={loginEmail}
                        onChange={e => setLoginEmail(e.target.value)}
                        className="w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl px-5 py-4 text-[#0F172A] placeholder-slate-300 outline-none focus:border-blue-600 transition-colors"
                        placeholder="usuario@estudiocoach.com"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-4">Contraseña</label>
                      <input 
                        type="password" 
                        value={loginPassword}
                        onChange={e => setLoginPassword(e.target.value)}
                        className="w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl px-5 py-4 text-[#0F172A] placeholder-slate-300 outline-none focus:border-blue-600 transition-colors"
                        placeholder="••••••••"
                        required
                      />
                    </div>

                    {loginError && (
                      <div className="text-[11px] text-rose-500 bg-rose-100/50 p-4 rounded-2xl border border-rose-200 font-bold mb-6 animate-shake">
                        <div className="flex items-center gap-2 mb-2">
                          <AlertCircle size={14} />
                          <span>{loginError}</span>
                        </div>
                        {(loginError.includes('contraseña') || loginError.includes('cuenta')) && (
                          <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-rose-200">
                            <button 
                              type="button"
                              onClick={() => {
                                setLoginError('');
                                setIsRecoverMode(true);
                              }}
                              className="w-full bg-rose-600 text-white py-3 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-[#0F172A] transition-all shadow-lg shadow-rose-200"
                            >
                              Resetear Contraseña ahora
                            </button>
                            <p className="text-[10px] text-rose-800 font-bold italic text-center px-4">
                              Tu cuenta existe, pero la contraseña es incorrecta. Pulsa el botón para recibir un email de recuperación.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    <button type="submit" className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-[#0F172A] transition-all shadow-xl shadow-blue-100 mt-4">
                      Ingresar al Sistema
                    </button>
                    
                    <button 
                      type="button"
                      onClick={() => setIsRecoverMode(true)}
                      className="w-full text-slate-400 text-[10px] font-black uppercase tracking-widest mt-2 hover:text-blue-600 transition-colors"
                    >
                      ¿Problemas para acceder? Recuperar cuenta
                    </button>
                  </form>
                ) : (
                  <div className="space-y-6">
                    {resetPasswordCode ? (
                      <div className="space-y-6">
                        <div className="text-center">
                          <div className="w-16 h-16 bg-blue-500 text-white rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-100">
                            <Unlock size={32} />
                          </div>
                          <h3 className="text-[#0F172A] font-black uppercase italic tracking-tighter text-lg">Nueva Contraseña</h3>
                          <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mt-1">Ingresa tu nueva clave de acceso</p>
                        </div>

                        <div className="space-y-4">
                          <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-4">Nueva Contraseña</label>
                            <input 
                              type="password" 
                              value={loginPassword}
                              onChange={e => setLoginPassword(e.target.value)}
                              className="w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl px-5 py-4 text-[#0F172A] placeholder-slate-300 outline-none focus:border-blue-600 transition-colors"
                              placeholder="••••••••"
                              required
                            />
                          </div>

                          {loginError && (
                            <div className="text-[11px] text-rose-500 bg-rose-50 p-3 rounded-xl border border-rose-100 font-bold">
                              {loginError}
                            </div>
                          )}

                          <button 
                            disabled={isResettingPassword}
                            onClick={async () => {
                              if (!loginPassword || loginPassword.length < 6) {
                                setLoginError('La contraseña debe tener al menos 6 caracteres.');
                                return;
                              }
                              setIsResettingPassword(true);
                              setLoginError('');
                              try {
                                const { confirmPasswordReset } = await import('firebase/auth');
                                await confirmPasswordReset(auth, resetPasswordCode, loginPassword);
                                toast.success("Contraseña actualizada. Ahora puedes iniciar sesión.");
                                setResetPasswordCode(null);
                                setIsRecoverMode(false);
                                setLoginPassword('');
                                // Clean URL
                                window.history.replaceState({}, document.title, window.location.pathname);
                              } catch (err: unknown) {
                                console.error(err);
                                setLoginError('Error al resetear: ' + err.message);
                              } finally {
                                setIsResettingPassword(false);
                              }
                            }}
                            className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-[#0F172A] transition-all shadow-xl shadow-blue-100 disabled:opacity-50"
                          >
                            {isResettingPassword ? 'Cambiando...' : 'Guardar Nueva Contraseña'}
                          </button>
                        </div>
                      </div>
                    ) : recoverEmailSent ? (
                      <div className="text-center p-6 bg-emerald-50 rounded-[32px] border border-emerald-100">
                        <div className="w-16 h-16 bg-emerald-500 text-white rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-100">
                          <Check size={32} />
                        </div>
                        <h3 className="text-emerald-900 font-black uppercase italic tracking-tighter text-lg">¡Email Enviado!</h3>
                        <p className="text-emerald-600 text-xs font-medium mt-2 leading-relaxed">
                          Revisa tu bandeja de entrada (y spam) para seguir el enlace de recuperación.
                        </p>
                        <button 
                          onClick={() => {
                            setRecoverEmailSent(false);
                            setIsRecoverMode(false);
                          }}
                          className="mt-6 w-full py-3 bg-emerald-500 text-white rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-emerald-600 transition-colors"
                        >
                          Volver al Login
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-4">
                          <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-4">Email de Recuperación</label>
                            <input 
                              type="email" 
                              value={loginEmail}
                              onChange={e => setLoginEmail(e.target.value)}
                              className="w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl px-5 py-4 text-[#0F172A] placeholder-slate-300 outline-none focus:border-blue-600 transition-colors"
                              placeholder="tuemail@ejemplo.com"
                              required
                            />
                          </div>
                          
                          {loginError && (
                            <div className="text-[11px] text-rose-500 bg-rose-50 p-3 rounded-xl border border-rose-100 font-bold">
                              {loginError}
                            </div>
                          )}

                          <button 
                            onClick={async () => {
                              if (!loginEmail) {
                                setLoginError('Por favor ingresa tu email.');
                                return;
                              }
                              setLoginError('');
                              try {
                                const { sendPasswordResetEmail } = await import('firebase/auth');
                                await sendPasswordResetEmail(auth, loginEmail, {
                                  url: window.location.origin, 
                                  handleCodeInApp: true
                                });
                                setRecoverEmailSent(true);
                              } catch (err: unknown) {
                                setLoginError('Error: ' + err.message);
                              }
                            }}
                            className="w-full bg-[#0F172A] text-white py-4 rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-blue-600 transition-all shadow-xl mt-4"
                          >
                            Enviar Instrucciones
                          </button>
                        </div>
                        
                        <button 
                          type="button"
                          onClick={() => {
                            setIsRecoverMode(false);
                            setLoginError('');
                          }}
                          className="w-full text-slate-400 text-[10px] font-black uppercase tracking-widest hover:text-blue-600 transition-colors"
                        >
                          ← Volver al Login
                        </button>
                      </>
                    )}
                  </div>
                )}

                <div className="relative mb-6">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-100" />
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-white px-4 text-[10px] uppercase font-black text-slate-300">O utiliza tu cuenta Google</span>
                  </div>
                </div>

                <button 
                  type="button" 
                  onClick={async () => {
                    await handleGoogleLogin();
                    if (auth.currentUser) setIsLoginModalOpen(false);
                  }}
                  className="w-full bg-[#F8FAFC] border border-slate-200 text-[#0F172A] py-4 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-slate-50 transition-all"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  Ingresar con Google
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </>
    );
  }

  if (loading) {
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
    setSprints([]); // Clear current sprints to prevent data leakage while loading new client
    localStorage.setItem('activeClientId', clientId);
  };

  const calcQuarterProgress = () => {
    const qSettings = quarterSettings[activeQuarter];
    if (!qSettings || !qSettings.start || !qSettings.end) return { dayText: 'Día -/-', perc: 0 };
    
    // Use simple date math treating the strings as UTC to avoid offsets 
    const start = new Date(qSettings.start + 'T00:00:00Z');
    const end = new Date(qSettings.end + 'T23:59:59Z');
    const now = new Date();
    
    // Calculate total days
    const totalMs = end.getTime() - start.getTime();
    if (totalMs <= 0) return { dayText: 'Día -/-', perc: 0 };
    const totalDays = Math.max(1, Math.ceil(totalMs / (1000 * 60 * 60 * 24)));
    
    // Calculate current day
    let currentMs = now.getTime() - start.getTime();
    if (currentMs < 0) currentMs = 0;
    if (currentMs > totalMs) currentMs = totalMs;
    
    const currentDay = Math.ceil(currentMs / (1000 * 60 * 60 * 24));
    const perc = Math.round((currentDay / totalDays) * 100);
    
    return { dayText: `Día ${currentDay}/${totalDays}`, perc };
  };

  const currentQuarterData = calcQuarterProgress();

  const renderQuarterSelector = () => (
    <div className="mb-0 px-1">
      <label className="text-[10px] font-black text-slate-400 uppercase mb-3 block tracking-[0.2em] italic ml-2">Temporal</label>
      <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100/50 rounded-[20px] border border-slate-200/50 backdrop-blur-sm">
        {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => (
          <button
            key={q}
            onClick={() => {
              setActiveQuarter(q);
              setSprints([]); // Clear current sprints to prevent data leakage between quarters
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
      case 'tasks': return { label: 'To do List', icon: <ClipboardCheck size={20} /> };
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
      case 'chat_cliente': return { label: 'Chat del Cliente', icon: <MessageSquare size={18} /> };
      case 'brand': return { label: 'ADN de Marca', icon: <Fingerprint size={18} /> };
      case 'properties': return { label: 'Cartera Activa', icon: <Presentation size={18} /> };
      case 'prioridades': return { label: 'Prioridades', icon: <Zap size={20} /> };
      case 'admin': return { label: 'Administración', icon: <LayoutDashboard size={20} /> };
      case 'finance': return { label: 'Contable', icon: <DollarSign size={20} /> };
      case 'agency-web': return { label: 'Web Agencia', icon: <Globe size={18} /> };
      case 'users': return { label: 'Equipo y Roles', icon: <Users size={20} /> };
      default: return { label: String(module), icon: <Activity size={20} /> };
    }
  };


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
                <option value="prioridades">Prioridades</option>
                <option value="calendar">Calendario</option>
                <option value="tasks">To do List</option>
                <option value="properties">Cartera Activa</option>
                <option value="finance">Módulo Contable</option>
                <option value="agency-web">Web Agencia</option>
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
                onClick={() => { setActiveTab(quickAccessTab); setIsMobileMenuOpen(false); }} 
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

       {(isModuleAllowed('prioridades') || isModuleAllowed('tasks') || isModuleAllowed('notifications')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Espacio de Trabajo</label>
          <div className="space-y-1">
            {isModuleAllowed('prioridades') && <NavItem icon={<Zap size={20} />} label="Prioridades" active={activeTab === 'prioridades'} onClick={() => { setActiveTab('prioridades'); setIsMobileMenuOpen(false); }} />}
            {isModuleAllowed('tasks') && <NavItem icon={<ClipboardCheck size={20} />} label="To do List" active={activeTab === 'tasks'} onClick={() => { setActiveTab('tasks'); setIsMobileMenuOpen(false); }} />}
            {isModuleAllowed('notifications') && (
              <NavItem 
                icon={<Bell size={20} />} 
                label="Notificaciones" 
                active={activeTab === 'notifications'} 
                badge={pendingNotificationsBadge > 0 ? pendingNotificationsBadge : undefined}
                onClick={() => { setActiveTab('notifications'); setIsMobileMenuOpen(false); }} 
              />
            )}
          </div>
      </div>
      )}

      {(isModuleAllowed('calendar') || isModuleAllowed('filmmaker') || isModuleAllowed('editor') || isModuleAllowed('diseno') || isModuleAllowed('publicador') || isModuleAllowed('stats')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Contenido</label>
          <div className="space-y-1">
              {isModuleAllowed('calendar') && <NavItem icon={<Calendar size={20} />} label="Calendario" active={activeTab === 'calendar'} onClick={() => { setActiveTab('calendar'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('filmmaker') && <NavItem icon={<Camera size={18} />} label="Producciones" active={activeTab === 'filmmaker'} onClick={() => { setActiveTab('filmmaker'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('editor') && <NavItem icon={<MousePointerClick size={18} />} label="Edición de Video" active={activeTab === 'editor'} onClick={() => { setActiveTab('editor'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('diseno') && <NavItem icon={<Palette size={18} />} label="Diseño Grafico" active={activeTab === 'diseno'} onClick={() => { setActiveTab('diseno'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('publicador') && <NavItem icon={<Share2 size={18} />} label="Publicación" active={activeTab === 'publicador'} onClick={() => { setActiveTab('publicador'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('stats') && <NavItem icon={<TrendingUp size={18} />} label={`Reporte ${activeQuarter}`} active={activeTab === 'stats'} onClick={() => { setActiveTab('stats'); setIsMobileMenuOpen(false); }} />}
          </div>
      </div>
      )}

      {(isModuleAllowed('community_manager') || isModuleAllowed('seguimiento_organico')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Social Media</label>
          <div className="space-y-1">
              {isModuleAllowed('seguimiento_organico') && <NavItem icon={<Compass size={20} />} label="Seguimiento Orgánico" active={activeTab === 'seguimiento_organico'} onClick={() => { setActiveTab('seguimiento_organico'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('community_manager') && <NavItem icon={<Users size={20} />} label="Sobre la audiencia" active={activeTab === 'community_manager'} onClick={() => { setActiveTab('community_manager'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('community_manager') && <NavItem icon={<Star size={18} />} label="Cercanía" active={activeTab === 'cercania'} onClick={() => { setActiveTab('cercania'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('community_manager') && <NavItem icon={<LineChart size={20} />} label="Estadísticas Orgánico" active={activeTab === 'estadisticas_organico'} onClick={() => { setActiveTab('estadisticas_organico'); setIsMobileMenuOpen(false); }} />}
          </div>
      </div>
      )}
      
      {(isModuleAllowed('anuncios') || isModuleAllowed('landing') || isModuleAllowed('property_landings') || isModuleAllowed('pixel_guide')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Captación y Relaciones</label>
          <div className="space-y-1">
              {isModuleAllowed('anuncios') && <NavItem icon={<Megaphone size={18} />} label="Ads y Campaña" active={activeTab === 'anuncios'} onClick={() => { setActiveTab('anuncios'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('landing') && <NavItem icon={<Sparkles size={18} />} label="Landing Pages" active={activeTab === 'landing'} onClick={() => { setActiveTab('landing'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('property_landings') && <NavItem icon={<Video size={18} />} label="Landings Propiedades (SEO)" active={activeTab === 'property_landings'} onClick={() => { setActiveTab('property_landings'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('pixel_guide') && <NavItem icon={<Globe size={18} />} label="Guía Pixel y Reseñas" active={activeTab === 'pixel_guide'} onClick={() => { setActiveTab('pixel_guide'); setIsMobileMenuOpen(false); }} />}
          </div>
      </div>
      )}

      {(isModuleAllowed('properties') || isModuleAllowed('cliente') || isModuleAllowed('brand') || isModuleAllowed('chat_cliente')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Cliente</label>
          <div className="space-y-1">
              {isModuleAllowed('properties') && <NavItem icon={<Presentation size={18} />} label="Cartera Activa" active={activeTab === 'properties'} onClick={() => { setActiveTab('properties'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('cliente') && <NavItem icon={<Rocket size={18} />} label="Plan de MKT" active={activeTab === 'cliente'} onClick={() => { setActiveTab('cliente'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('brand') && <NavItem icon={<Fingerprint size={18} />} label="ADN de Marca" active={activeTab === 'brand'} onClick={() => { setActiveTab('brand'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('chat_cliente') && <NavItem icon={<MessageSquare size={18} />} label="Chat del Cliente" active={activeTab === 'chat_cliente'} onClick={() => { setActiveTab('chat_cliente'); setIsMobileMenuOpen(false); }} />}
          </div>
      </div>
      )}

      {(isModuleAllowed('finance') || isModuleAllowed('admin') || isModuleAllowed('agency-web')) && (
      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Administración</label>
          <div className="space-y-1">
              {isModuleAllowed('finance') && <NavItem icon={<DollarSign size={20} />} label="Contable" active={activeTab === 'finance'} onClick={() => { setActiveTab('finance'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('admin') && <NavItem icon={<LayoutDashboard size={20} />} label="Administración" active={activeTab === 'admin'} onClick={() => { setActiveTab('admin'); setIsMobileMenuOpen(false); }} />}
              {isModuleAllowed('agency-web') && <NavItem icon={<Globe size={18} />} label="Web Agencia" active={activeTab === 'agency-web'} onClick={() => { setActiveTab('agency-web'); setIsMobileMenuOpen(false); }} />}
          </div>
      </div>
      )}

      <div className="mb-10 pt-2">
          <label className="text-[9px] font-black text-slate-400 uppercase mb-4 block tracking-[0.3em] italic pl-3 opacity-50">Capital Humano</label>
          <div className="space-y-1">
              {isModuleAllowed('users') && <NavItem icon={<Users size={20} />} label="Equipo y Roles" active={activeTab === 'users'} onClick={() => { setActiveTab('users'); setIsMobileMenuOpen(false); }} />}
              <NavItem icon={<UserIcon size={18} />} label="Mi Cuenta" active={activeTab === 'profile'} onClick={() => { setActiveTab('profile'); setIsMobileMenuOpen(false); }} />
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
        <header className="h-auto min-h-20 lg:min-h-24 py-5 lg:py-0 lg:h-24 bg-white/80 backdrop-blur-xl border-b border-[#E2E8F0] flex flex-col lg:flex-row items-start lg:items-center justify-between px-5 lg:px-10 flex-shrink-0 gap-5 lg:gap-0 sticky top-0 z-30 shadow-sm border-t lg:border-t-0 border-t-blue-500/10">
          <div className="flex flex-col lg:flex-row items-start lg:items-center gap-4 w-full lg:w-auto">
            <div className="flex items-center gap-4 w-full lg:w-auto">
              <button 
                className="w-12 h-12 flex items-center justify-center bg-[#0F172A] text-white rounded-[16px] shadow-lg shadow-slate-200 transition-all active:scale-95"
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              >
                <Menu size={22} />
              </button>
              <div className="flex-1 lg:flex-none">
                <h2 className="text-lg lg:text-2xl font-black text-[#0F172A] leading-tight flex items-center gap-3 italic uppercase tracking-tighter">
                  {activeTab === 'prioridades' ? 'Prioridades' :
                   activeTab === 'help' ? 'Guía Usuario' :
                   activeTab === 'admin' ? 'Supervisión Maestra' : 
                   activeTab === 'finance' ? 'Gestión Financiera' :
                   activeTab === 'calendar' ? `Hoja de Ruta ${activeQuarter}` : 
                   activeTab === 'diseno' ? 'Laboratorio de Diseño' : 
                   activeTab === 'stats' ? 'Auditoría de Resultados' :
                   'Control Operativo'}
                </h2>
                <p className="text-[10px] lg:text-xs text-slate-400 font-black uppercase tracking-[0.2em] mt-1 italic">
                  {activeTab === 'prioridades' ? 'Prioridades Operativas y Avances Reales' :
                   activeTab === 'finance' ? 'MRR, Costos de Equipo y Rentabilidad' :
                   activeTab === 'calendar' ? 'Campaña Estratégica • Coach Digital' : 
                   activeTab === 'diseno' ? 'Producción de Identidad Visual' : 
                   activeTab === 'stats' ? 'Análisis de retorno inmobiliario' :
                   'Plataforma Operativa Coach 2026'}
                </p>
              </div>
            </div>

            {/* Global Brand Selector in Header */}
            {clients.length > 0 && (activeTab !== 'finance' || financeSubTab === 'payouts') && (
              <button 
                onClick={() => setIsClientPickerOpen(true)}
                className="flex items-center gap-3 px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition-all group shrink-0"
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
          <div className="flex items-center gap-3 w-full lg:w-auto">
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
              type="button"
              onClick={handleForceSyncAll}
              disabled={isSyncingDb}
              title="Actualizar datos desde el servidor (limpiar caché local)"
              className="flex items-center gap-2 px-3 py-2 bg-slate-50 hover:bg-blue-50 text-slate-500 hover:text-blue-600 border border-slate-200 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={isSyncingDb ? 'animate-spin text-blue-600' : ''} />
              <span className="hidden xl:inline">{isSyncingDb ? 'Sincronizando...' : 'Sincronizar'}</span>
            </button>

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
            <div className={activeTab === 'chat_cliente' ? "w-full max-w-full space-y-8" : "max-w-7xl mx-auto space-y-8"}>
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

            {activeTab === 'chat_cliente' && (
              <ClientChatModule 
                activeClientId={activeClientId}
                selectedClientObj={selectedClientObj}
                activeQuarter={activeQuarter}
                currentUser={currentUser}
                allUsers={users}
                allClients={allClients}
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

            {activeTab === 'agency-web' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h2 className="text-3xl font-black text-[#0F172A] italic tracking-tighter uppercase">Web Agencia</h2>
                    <p className="text-slate-400 text-xs font-black uppercase tracking-widest mt-1">Gestión de Presencia Digital</p>
                  </div>
                  <div className="flex gap-2 p-1 bg-slate-100 rounded-2xl">
                    <button 
                      onClick={() => setActiveAgencySubTab('preview')}
                      className={`px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${activeAgencySubTab === 'preview' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                    >
                      Vista Previa
                    </button>
                    <button 
                      onClick={() => setActiveAgencySubTab('editor')}
                      className={`px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${activeAgencySubTab === 'editor' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                    >
                      Editor de Secciones
                    </button>
                  </div>
                  <button 
                    onClick={saveLandingChanges}
                    disabled={isSavingLanding}
                    className={`
                      flex items-center gap-3 px-8 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl transition-all duration-300
                      ${isSavingLanding 
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200' 
                        : 'bg-indigo-600 text-white hover:bg-[#0F172A] hover:-translate-y-0.5 active:translate-y-0 shadow-indigo-100'}
                    `}
                  >
                    {isSavingLanding ? (
                      <>
                        <div className="w-3 h-3 border-2 border-slate-300 border-t-slate-500 rounded-full animate-spin" />
                        <span>Guardando...</span>
                      </>
                    ) : (
                      <>
                        <Save size={14} />
                        <span>Guardar Cambios</span>
                      </>
                    )}
                  </button>
                </div>

                {activeAgencySubTab === 'preview' ? (
                  <div className="relative group">
                    <div className="absolute top-6 right-6 z-50 flex flex-col gap-3">
                       <div className="px-5 py-3 bg-[#0F172A]/90 backdrop-blur-md rounded-2xl text-[10px] font-black text-white uppercase tracking-widest border border-white/10 flex items-center gap-3 shadow-2xl transition-all group-hover:scale-105">
                          <Eye size={14} className="text-blue-400" /> 
                          <span>Vista de Borrador</span>
                       </div>
                       <a 
                        href="/" 
                        target="_blank"
                        className="px-5 py-3 bg-white/90 backdrop-blur-md rounded-2xl text-[10px] font-black text-[#0F172A] uppercase tracking-widest border border-slate-200 flex items-center gap-3 shadow-xl hover:bg-white transition-all hover:scale-105"
                       >
                          <Globe size={14} className="text-slate-400" />
                          <span>Ver Sitio Público</span>
                       </a>
                    </div>
                    <div className="overflow-hidden rounded-[40px] border border-slate-200 shadow-2xl bg-white h-[80vh] overflow-y-auto relative custom-scrollbar">
                      <AgencyLanding config={tempAgencyLandingConfig} />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Hero Section Editor */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-3 mb-4">
                        <Sparkles className="text-blue-600" size={24} />
                        <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Hero Section</h3>
                      </div>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Título Principal (Italic Uppercase)</label>
                          <textarea 
                            value={tempAgencyLandingConfig?.hero?.title || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, hero: { ...(tempAgencyLandingConfig?.hero || {}), title: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-black uppercase italic tracking-tighter outline-none focus:border-blue-600 transition-colors"
                            rows={3}
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Subtítulo Descriptivo</label>
                          <textarea 
                            value={tempAgencyLandingConfig?.hero?.subtitle || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, hero: { ...(tempAgencyLandingConfig?.hero || {}), subtitle: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-bold text-slate-600 uppercase tracking-tight outline-none focus:border-blue-600 transition-colors"
                            rows={3}
                          />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Imagen de Fondo (Banner)</label>
                            <input 
                              type="text"
                              value={tempAgencyLandingConfig?.hero?.bgImage || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, hero: { ...(tempAgencyLandingConfig?.hero || {}), bgImage: e.target.value }})}
                              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-bold text-blue-600 outline-none focus:border-blue-600"
                              placeholder="URL de la imagen"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Imagen Principal Hero</label>
                            <input 
                              type="text"
                              value={tempAgencyLandingConfig?.hero?.mainImage || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, hero: { ...(tempAgencyLandingConfig?.hero || {}), mainImage: e.target.value }})}
                              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-bold text-blue-600 outline-none focus:border-blue-600"
                              placeholder="URL de la imagen"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="pt-4 flex justify-end">
                        <span className="text-[10px] font-black text-slate-400 uppercase flex items-center gap-1 italic">
                          <Clock size={12} /> Edición local sin guardar
                        </span>
                      </div>
                    </div>

                    {/* 2. Callout Editor (Frase Impacto) */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-3 mb-4">
                        <MessageSquare className="text-blue-600" size={24} />
                        <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Frase de Impacto</h3>
                      </div>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Texto de la Frase</label>
                          <textarea 
                            value={tempAgencyLandingConfig?.callout?.text || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, callout: { ...(tempAgencyLandingConfig?.callout || {}), text: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-black uppercase italic outline-none focus:border-blue-600"
                            rows={3}
                            placeholder="Esto es lo que hacemos..."
                          />
                        </div>
                      </div>
                    </div>

                    {/* 3. Showcase Properties (Cine Inmobiliario) Editor */}
                    <div className="lg:col-span-2 p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <Camera className="text-blue-600" size={24} />
                          <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Cine Inmobiliario (Showcase)</h3>
                        </div>
                        <div className="flex items-center gap-4">
                           <div className="flex flex-col items-end mr-4">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Título de Sección</label>
                            <input 
                              type="text"
                              value={tempAgencyLandingConfig?.showcase?.title || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, showcase: { ...(tempAgencyLandingConfig?.showcase || {}), title: e.target.value }})}
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1 text-[10px] font-black uppercase italic outline-none focus:border-blue-600 w-64"
                              placeholder="Cine Inmobiliario."
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-h-[850px] overflow-y-auto pr-4 custom-scrollbar">
                        {[...Array(10)].map((_, idx: number) => {
                          const showcaseItems = tempAgencyLandingConfig?.showcase?.items || (Array.isArray(tempAgencyLandingConfig?.showcase) ? tempAgencyLandingConfig.showcase : []);
                          const prop = showcaseItems[idx] || {
                            id: `slot-${idx}`,
                            name: '',
                            location: '',
                            description: '',
                            mainVideoUrl: '',
                            horizontalVideoUrl: '',
                            thumbnail: '',
                            photos: [],
                            reels: [],
                            specs: { area: '', rooms: '', bathrooms: '', extra: '' },
                            producerName: '',
                            year: ''
                          };

                          const updateProp = (field: string, value: string | number | boolean | null) => {
                            const newItems = [...showcaseItems];
                            if (!newItems[idx]) {
                               newItems[idx] = { ...prop, id: Date.now().toString() + idx };
                            }
                            
                            if (field.includes('.')) {
                               const [f, sub] = field.split('.');
                               newItems[idx][f] = { ...newItems[idx][f], [sub]: value };
                            } else {
                               newItems[idx][field] = value;
                            }
                            setTempAgencyLandingConfig({...tempAgencyLandingConfig, showcase: { ...(tempAgencyLandingConfig?.showcase || {}), items: newItems }});
                          };

                          return (
                          <div key={idx} className={`p-8 rounded-[40px] border transition-all space-y-6 relative group ${prop.name ? 'bg-slate-50 border-slate-200' : 'bg-slate-50/30 border-dashed border-slate-200 opacity-60 hover:opacity-100'}`}>
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black text-slate-300 uppercase tracking-[0.3em]">Cine Contenido #{idx + 1}</span>
                                {prop.name && (
                                  <button 
                                    onClick={() => {
                                      const newItems = showcaseItems.filter((_: unknown, i: number) => i !== idx);
                                      setTempAgencyLandingConfig({...tempAgencyLandingConfig, showcase: { ...(tempAgencyLandingConfig?.showcase || {}), items: newItems }});
                                    }}
                                    className="text-slate-300 hover:text-red-500 transition-colors"
                                  >
                                    <X size={16} />
                                  </button>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Nombre Comercial</label>
                                  <input 
                                    value={prop.name}
                                    placeholder="Nombre de la Propiedad"
                                    onChange={(e) => updateProp('name', e.target.value)}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-4 text-xs font-black uppercase italic outline-none shadow-sm"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Ubicación</label>
                                  <input 
                                    value={prop.location}
                                    placeholder="Ciudad, Provincia"
                                    onChange={(e) => updateProp('location', e.target.value)}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-4 text-xs font-black outline-none shadow-sm"
                                  />
                                </div>
                            </div>

                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Descripción (El Porqué Seleccionamos)</label>
                              <textarea 
                                value={prop.description}
                                onChange={(e) => updateProp('description', e.target.value)}
                                className="w-full bg-white border border-slate-100 rounded-xl p-4 text-xs font-medium italic outline-none shadow-sm resize-none"
                                rows={3}
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Miniatura Vertical (Thumbnail)</label>
                                  <input 
                                    value={prop.thumbnail}
                                    onChange={(e) => updateProp('thumbnail', e.target.value)}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-4 text-[10px] text-blue-600 font-bold outline-none shadow-sm"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Video Horizontal Principal</label>
                                  <input 
                                    value={prop.horizontalVideoUrl || prop.mainVideoUrl || ''}
                                    onChange={(e) => {
                                      updateProp('horizontalVideoUrl', e.target.value);
                                      updateProp('mainVideoUrl', e.target.value);
                                    }}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-4 text-[10px] text-blue-600 font-bold outline-none shadow-sm"
                                  />
                                </div>
                            </div>

                            <div className="space-y-4">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2 block border-b border-slate-200 pb-2">Galería de Fotos (Individualizada - Máx 10)</label>
                              <div className="grid grid-cols-2 gap-2">
                                {[...Array(10)].map((_, pIdx) => (
                                  <div key={pIdx} className="space-y-1">
                                    <div className="flex items-center justify-between px-2">
                                      <span className="text-[7px] font-black text-slate-300 uppercase">Foto {pIdx + 1}</span>
                                    </div>
                                    <input 
                                      value={prop.photos?.[pIdx] || ''}
                                      onChange={(e) => {
                                        const sparsePhotos = [...Array(10)].map((_, i) => i === pIdx ? e.target.value : (prop.photos?.[i] || ''));
                                        updateProp('photos', sparsePhotos);
                                      }}
                                      placeholder="https://..."
                                      className="w-full bg-white border border-slate-100 rounded-lg p-2 text-[9px] text-slate-600 outline-none shadow-sm"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-4">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2 block border-b border-slate-200 pb-2">Viral Micro Content / Reels (Individualizada - Máx 10)</label>
                              <div className="grid grid-cols-2 gap-2">
                                {[...Array(10)].map((_, rIdx) => (
                                  <div key={rIdx} className="space-y-1">
                                    <div className="flex items-center justify-between px-2">
                                      <span className="text-[7px] font-black text-slate-300 uppercase">Reel {rIdx + 1}</span>
                                    </div>
                                    <input 
                                      value={prop.reels?.[rIdx] || ''}
                                      onChange={(e) => {
                                        const sparseReels = [...Array(10)].map((_, i) => i === rIdx ? e.target.value : (prop.reels?.[i] || ''));
                                        updateProp('reels', sparseReels);
                                      }}
                                      placeholder="https://..."
                                      className="w-full bg-white border border-slate-100 rounded-lg p-2 text-[9px] text-slate-600 outline-none shadow-sm"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Nombre del Productor</label>
                                  <input 
                                    value={prop.producerName || ''}
                                    onChange={(e) => updateProp('producerName', e.target.value)}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-4 text-xs font-black uppercase outline-none shadow-sm"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Año de Producción</label>
                                  <input 
                                    value={prop.year || ''}
                                    onChange={(e) => updateProp('year', e.target.value)}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-4 text-xs font-black outline-none shadow-sm"
                                  />
                                </div>
                            </div>

                            <div className="grid grid-cols-4 gap-4">
                              <div className="space-y-1">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">m²</label>
                                <input 
                                  value={prop.specs?.area || ''}
                                  onChange={(e) => updateProp('specs.area', e.target.value)}
                                  className="w-full bg-white border border-slate-100 rounded-xl p-2 text-xs font-black outline-none"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Amb.</label>
                                <input 
                                  value={prop.specs?.rooms || ''}
                                  onChange={(e) => updateProp('specs.rooms', e.target.value)}
                                  className="w-full bg-white border border-slate-100 rounded-xl p-2 text-xs font-black outline-none"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Baños</label>
                                <input 
                                  value={prop.specs?.bathrooms || ''}
                                  onChange={(e) => updateProp('specs.bathrooms', e.target.value)}
                                  className="w-full bg-white border border-slate-100 rounded-xl p-2 text-xs font-black outline-none"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Extra</label>
                                <input 
                                  value={prop.specs?.extra || ''}
                                  onChange={(e) => updateProp('specs.extra', e.target.value)}
                                  className="w-full bg-white border border-slate-100 rounded-xl p-2 text-xs font-black outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        );
                        })}
                      </div>
                    </div>
                    {/* 4. About Us Editor */}
                    <div className="lg:col-span-2 p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-3 mb-4">
                        <Users className="text-blue-600" size={24} />
                        <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Sección Sobre Nosotros (Estudio Coach)</h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Título Sección</label>
                            <input 
                              type="text"
                              value={tempAgencyLandingConfig?.about?.title || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, about: { ...(tempAgencyLandingConfig?.about || {}), title: e.target.value }})}
                              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-black uppercase italic outline-none focus:border-blue-600"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Descripción Principal</label>
                            <textarea 
                              value={tempAgencyLandingConfig?.about?.description || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, about: { ...(tempAgencyLandingConfig?.about || {}), description: e.target.value }})}
                              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-medium text-slate-600 outline-none focus:border-blue-600"
                              rows={4}
                            />
                          </div>
                        </div>
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Nuestra Misión</label>
                            <textarea 
                              value={tempAgencyLandingConfig?.about?.mission || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, about: { ...(tempAgencyLandingConfig?.about || {}), mission: e.target.value }})}
                              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-medium text-slate-600 outline-none focus:border-blue-600 md:h-[110px]"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Nuestra Visión</label>
                            <textarea 
                              value={tempAgencyLandingConfig?.about?.vision || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, about: { ...(tempAgencyLandingConfig?.about || {}), vision: e.target.value }})}
                              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-medium text-slate-600 outline-none focus:border-blue-600 md:h-[110px]"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 5. Services Editor */}
                    <div className="lg:col-span-2 p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <Palette className="text-blue-600" size={24} />
                          <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Nuestros Servicios</h3>
                        </div>
                        <div className="flex items-center gap-4">
                           <div className="flex flex-col items-end mr-4">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Título Sección</label>
                            <input 
                              type="text"
                              value={tempAgencyLandingConfig?.services?.title || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), title: e.target.value }})}
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1 text-[10px] font-black uppercase italic outline-none focus:border-blue-600 w-48"
                            />
                          </div>
                          <button 
                            onClick={() => {
                              const currentItems = tempAgencyLandingConfig?.services?.items || [];
                              const newItems = [...currentItems, { id: Date.now().toString(), title: 'Nuevo Servicio', desc: 'Descripción...', icon: 'Zap' }];
                              setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), items: newItems }});
                            }}
                            className="p-2 bg-blue-600 text-white rounded-xl hover:bg-[#0F172A] transition-all"
                          >
                            <Plus size={20} />
                          </button>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                        {(tempAgencyLandingConfig?.services?.items || []).map((service: { title: string; description: string; icon?: string }, idx: number) => (
                          <div key={service.id || idx} className="p-6 bg-slate-50 rounded-3xl border border-slate-200 space-y-4 relative group">
                            <button 
                              onClick={() => {
                                const currentItems = tempAgencyLandingConfig?.services?.items || [];
                                const newItems = currentItems.filter((_: unknown, i: number) => i !== idx);
                                setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), items: newItems }});
                              }}
                              className="absolute top-4 right-4 text-slate-300 hover:text-red-500 transition-colors"
                            >
                              <X size={16} />
                            </button>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Icono (Lucide name)</label>
                              <input 
                                value={service.icon}
                                onChange={(e) => {
                                  let newItems = [...(tempAgencyLandingConfig?.services?.items || [])];
                                  newItems[idx].icon = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-black uppercase outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Título</label>
                              <input 
                                value={service.title}
                                onChange={(e) => {
                                  let newItems = [...(tempAgencyLandingConfig?.services?.items || [])];
                                  newItems[idx].title = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-black uppercase outline-none font-black italic"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Descripción</label>
                              <textarea 
                                value={service.desc}
                                onChange={(e) => {
                                  let newItems = [...(tempAgencyLandingConfig?.services?.items || [])];
                                  newItems[idx].desc = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-medium outline-none resize-none"
                                rows={3}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 6. Showreel Editor (Esto Somos) */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-3 mb-4">
                        <Video className="text-blue-600" size={24} />
                        <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Showreel Video (Esto somos)</h3>
                      </div>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">URL de YouTube Embed</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.showreel?.videoUrl || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, showreel: { ...(tempAgencyLandingConfig?.showreel || {}), videoUrl: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-bold text-blue-600 outline-none focus:border-blue-600 transition-colors"
                            placeholder="https://www.youtube.com/embed/..."
                          />
                        </div>
                      </div>
                    </div>

                    {/* 7. Values Editor */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <Zap className="text-yellow-500" size={24} />
                          <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Valores que nos Definen</h3>
                        </div>
                      </div>
                      <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                        {(tempAgencyLandingConfig?.values?.items || []).map((v: { title: string; description: string; icon?: string }, idx: number) => (
                          <div key={v.id || idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                            <div className="grid grid-cols-2 gap-3">
                              <input 
                                value={v.icon || 'Zap'}
                                placeholder="Icono"
                                onChange={(e) => {
                                  const newItems = [...(tempAgencyLandingConfig?.values?.items || [])];
                                  newItems[idx].icon = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, values: { ...(tempAgencyLandingConfig?.values || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl px-3 py-2 text-xs font-bold outline-none"
                              />
                              <input 
                                value={v.title}
                                placeholder="Título"
                                onChange={(e) => {
                                  const newItems = [...(tempAgencyLandingConfig?.values?.items || [])];
                                  newItems[idx].title = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, values: { ...(tempAgencyLandingConfig?.values || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl px-3 py-2 text-xs font-black uppercase outline-none font-black italic"
                              />
                            </div>
                            <textarea 
                              value={v.desc}
                              placeholder="Descripción"
                              onChange={(e) => {
                                const newItems = [...(tempAgencyLandingConfig?.values?.items || [])];
                                newItems[idx].desc = e.target.value;
                                setTempAgencyLandingConfig({...tempAgencyLandingConfig, values: { ...(tempAgencyLandingConfig?.values || {}), items: newItems }});
                              }}
                              className="w-full bg-white border border-slate-100 rounded-xl px-3 py-2 text-[10px] font-medium outline-none resize-none"
                              rows={2}
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 8. Portfolio Editor (Galería de Contenidos) */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="space-y-6">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-3">
                            <Play className="text-red-600" size={24} />
                            <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Galería de Contenidos (Virales)</h3>
                          </div>
                          <button 
                            onClick={() => {
                              const currentItems = tempAgencyLandingConfig?.portfolio?.items || (Array.isArray(tempAgencyLandingConfig?.portfolio) ? tempAgencyLandingConfig.portfolio : []);
                              const newItems = [...currentItems, { id: Date.now().toString(), title: 'Nuevo Video', views: '0', videoUrl: '', img: 'https://images.unsplash.com/photo-1611162617474-5b21e879e113?auto=format&fit=crop&q=80&w=1074' }];
                              setTempAgencyLandingConfig({...tempAgencyLandingConfig, portfolio: { ...(tempAgencyLandingConfig?.portfolio || {}), items: newItems }});
                            }}
                            className="p-2 bg-blue-600 text-white rounded-xl hover:bg-[#0F172A] transition-all"
                          >
                            <Plus size={20} />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Header Pequeño</label>
                            <input 
                              value={tempAgencyLandingConfig?.portfolio?.header || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, portfolio: { ...(tempAgencyLandingConfig?.portfolio || {}), header: e.target.value }})}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-[10px] font-black uppercase outline-none"
                              placeholder="Content Gallery"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Título Principal</label>
                            <input 
                              value={tempAgencyLandingConfig?.portfolio?.title || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, portfolio: { ...(tempAgencyLandingConfig?.portfolio || {}), title: e.target.value }})}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-[10px] font-black uppercase italic outline-none"
                              placeholder="Logramos que te vean."
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-h-[850px] overflow-y-auto pr-2 custom-scrollbar mt-6">
                        {[...Array(10)].map((_, idx: number) => {
                          const portfolioItems = tempAgencyLandingConfig?.portfolio?.items || (Array.isArray(tempAgencyLandingConfig?.portfolio) ? tempAgencyLandingConfig.portfolio : []);
                          const video = portfolioItems[idx] || { id: `vid-${idx}`, title: '', views: '', videoUrl: '', img: '' };

                          const updateVideo = (field: string, value: string | number | boolean | null) => {
                            const newItems = [...portfolioItems];
                            if (!newItems[idx]) {
                               newItems[idx] = { ...video, id: Date.now().toString() + idx };
                            }
                            newItems[idx][field] = value;
                            setTempAgencyLandingConfig({...tempAgencyLandingConfig, portfolio: { ...(tempAgencyLandingConfig?.portfolio || {}), items: newItems }});
                          };

                          return (
                            <div key={idx} className={`p-6 rounded-3xl border transition-all space-y-4 relative group ${video.title ? 'bg-slate-50 border-slate-200' : 'bg-slate-50/30 border-dashed border-slate-200 opacity-60 hover:opacity-100'}`}>
                             <div className="flex items-center justify-between px-2">
                                <span className="text-[8px] font-black text-slate-300 uppercase tracking-widest">Portfolio Item #{idx + 1}</span>
                                {video.title && (
                                  <button 
                                    onClick={() => {
                                      const newItems = portfolioItems.filter((_: unknown, i: number) => i !== idx);
                                      setTempAgencyLandingConfig({...tempAgencyLandingConfig, portfolio: { ...(tempAgencyLandingConfig?.portfolio || {}), items: newItems }});
                                    }}
                                    className="text-slate-300 hover:text-red-500 transition-colors"
                                  >
                                    <X size={14} />
                                  </button>
                                )}
                             </div>
                             <div className="grid grid-cols-2 gap-4">
                               <div className="space-y-1">
                                 <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Título</label>
                                 <input 
                                   value={video.title}
                                   placeholder="Ej: Viral Reel #1"
                                   onChange={(e) => updateVideo('title', e.target.value)}
                                   className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-bold outline-none shadow-sm"
                                 />
                               </div>
                               <div className="space-y-1">
                                 <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Visualizaciones</label>
                                 <input 
                                   value={video.views}
                                   placeholder="Ej: 2.4M"
                                   onChange={(e) => updateVideo('views', e.target.value)}
                                   className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-bold outline-none shadow-sm"
                                 />
                               </div>
                             </div>
                             <div className="space-y-1">
                               <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">URL Instagram / Link</label>
                               <input 
                                 value={video.videoUrl}
                                 onChange={(e) => updateVideo('videoUrl', e.target.value)}
                                 className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-bold outline-none shadow-sm"
                                 placeholder="https://instagram.com/p/..."
                               />
                             </div>
                             <div className="space-y-1">
                               <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none">Imagen Miniatura</label>
                               <input 
                                 value={video.img}
                                 onChange={(e) => updateVideo('img', e.target.value)}
                                 className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-bold outline-none shadow-sm"
                                 placeholder="https://images.unsplash.com/..."
                               />
                             </div>
                          </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 9. Brands Editor (Aliados) */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <Handshake className="text-blue-600" size={24} />
                          <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Aliados (Marcas)</h3>
                        </div>
                      </div>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Título Aliados</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.brands?.title || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, brands: { ...(tempAgencyLandingConfig?.brands || {}), title: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-black uppercase italic outline-none focus:border-blue-600"
                            placeholder="Aliados en el éxito"
                          />
                        </div>
                        <p className="text-[10px] text-slate-400 italic px-4">Gestiona las marcas editando los perfiles de los clientes en la sección inferior (Gestión de Perfiles).</p>
                      </div>
                    </div>

                    {/* 10. Contact Editor */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-3 mb-4">
                        <MessageSquare className="text-blue-600" size={24} />
                        <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Sección Final de Contacto</h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Título Final</label>
                          <textarea 
                            value={tempAgencyLandingConfig?.contact?.title || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, contact: { ...tempAgencyLandingConfig.contact, title: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-black uppercase italic outline-none focus:border-blue-600"
                            rows={3}
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Subtítulo Final</label>
                          <textarea 
                            value={tempAgencyLandingConfig?.contact?.subtitle || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, contact: { ...tempAgencyLandingConfig.contact, subtitle: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-medium text-slate-600 outline-none focus:border-blue-600"
                            rows={3}
                          />
                        </div>
                      </div>
                    </div>

                    {/* 11. Social Media Editor */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-3 mb-4">
                        <Globe className="text-blue-600" size={24} />
                        <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Redes Sociales y Legal</h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Instagram URL</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.social?.instagram || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, social: { ...tempAgencyLandingConfig.social, instagram: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-bold text-blue-600 outline-none focus:border-blue-600"
                            placeholder="https://instagram.com/..."
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">TikTok URL</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.social?.tiktok || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, social: { ...tempAgencyLandingConfig.social, tiktok: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-bold text-blue-600 outline-none focus:border-blue-600"
                            placeholder="https://tiktok.com/@..."
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">LinkedIn URL</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.social?.linkedin || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, social: { ...tempAgencyLandingConfig.social, linkedin: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-bold text-blue-600 outline-none focus:border-blue-600"
                            placeholder="https://linkedin.com/in/..."
                          />
                        </div>
                      </div>

                      <div className="pt-6 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Dirección Oficina</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.contact?.address || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, contact: { ...(tempAgencyLandingConfig?.contact || {}), address: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-medium text-slate-600 outline-none focus:border-blue-600"
                            placeholder="Buenos Aires, Argentina"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Email Público</label>
                          <input 
                            type="email"
                            value={tempAgencyLandingConfig?.contact?.email || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, contact: { ...(tempAgencyLandingConfig?.contact || {}), email: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-medium text-slate-600 outline-none focus:border-blue-600"
                            placeholder="hola@estudiocoach.com"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">WhatsApp / Teléfono</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.contact?.phone || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, contact: { ...(tempAgencyLandingConfig?.contact || {}), phone: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-medium text-slate-600 outline-none focus:border-blue-600"
                            placeholder="+54 11 ..."
                          />
                        </div>
                      </div>

                      <div className="pt-6 border-t border-slate-100 space-y-6">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 mb-2 block">Descargo Legal (Disclaimer)</label>
                          <textarea 
                            value={tempAgencyLandingConfig?.legal?.disclaimer || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, legal: { ...(tempAgencyLandingConfig?.legal || {}), disclaimer: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-medium text-slate-500 text-[10px] outline-none focus:border-blue-600"
                            rows={3}
                            placeholder="Texto legal que aparecerá al final de la página..."
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4 mb-2 block">Información de Empresa (Copyright/Registro)</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.legal?.companyInfo || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, legal: { ...(tempAgencyLandingConfig?.legal || {}), companyInfo: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-black uppercase text-slate-400 text-[10px] outline-none focus:border-blue-600"
                            placeholder="© 2026 ESTUDIO COACH. TODOS LOS DERECHOS RESERVADOS."
                          />
                        </div>
                      </div>
                    </div>

                    {/* 12. Management of Perfiles (Clients) */}
                    <div className="lg:col-span-2 p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-3 mb-4">
                        <Users className="text-indigo-600" size={24} />
                        <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Gestión de Perfiles de Clientes (Marcas)</h3>
                      </div>
                      <p className="text-xs text-slate-500 font-medium italic">Edita fotos y links aquí. Los usuarios con rol 'client' aparecerán automáticamente en la landing de la agencia como aliados.</p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {allUsers.filter(u => u.role === "client").map((client: User) => (
                           <div key={client.id} className="p-6 bg-slate-50 rounded-3xl border border-slate-200 space-y-4">
                              <div className="flex items-center gap-4 mb-2">
                                <img src={client.avatar || 'https://via.placeholder.com/100'} className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm" alt={client.fantasyName || client.name} />
                                <div>
                                  <h4 className="text-sm font-black text-[#0F172A] uppercase italic leading-none">{client.fantasyName || client.name}</h4>
                                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-1">Nombre Oficial: {client.name}</p>
                                </div>
                              </div>
                              <div className="space-y-3">
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">URL Foto Perfil (Avatar)</label>
                                  <input 
                                    type="text"
                                    value={client.avatar || ''}
                                    onChange={(e) => {
                                      const newAvatar = e.target.value;
                                      setAllUsers(prev => prev.map(u => u.id === client.id ? { ...u, avatar: newAvatar } : u));
                                    }}
                                    onBlur={async (e) => {
                                      const newAvatar = e.target.value;
                                      try {
                                        await updateDoc(doc(db, 'users', client.id), { avatar: newAvatar });
                                        invalidateFsCache(['users', `user_self_${client.id}`]);
                                        toast.success("Actualizado correctamente");
                                      } catch (error) { console.error('Error updates:', error); }
                                    }}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-2 text-[10px] font-bold outline-none"
                                    placeholder="https://..."
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Link de Instagram</label>
                                  <input 
                                    type="text"
                                    value={client.instagram || ''}
                                    onChange={(e) => {
                                      const newInstagram = e.target.value;
                                      setAllUsers(prev => prev.map(u => u.id === client.id ? { ...u, instagram: newInstagram } : u));
                                    }}
                                    onBlur={async (e) => {
                                      const newInstagram = e.target.value;
                                      try {
                                        await updateDoc(doc(db, 'users', client.id), { instagram: newInstagram });
                                        invalidateFsCache(['users', `user_self_${client.id}`]);
                                        toast.success("Actualizado correctamente");
                                      } catch (error) { console.error('Error updates:', error); }
                                    }}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-2 text-[10px] font-bold outline-none"
                                    placeholder="https://..."
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Nombre Fantasía</label>
                                  <input 
                                    type="text"
                                    value={client.fantasyName || ''}
                                    onChange={(e) => {
                                      const newFantasy = e.target.value;
                                      setAllUsers(prev => prev.map(u => u.id === client.id ? { ...u, fantasyName: newFantasy } : u));
                                    }}
                                    onBlur={async (e) => {
                                      const newFantasy = e.target.value;
                                      try {
                                        await updateDoc(doc(db, 'users', client.id), { fantasyName: newFantasy });
                                        invalidateFsCache(['users', `user_self_${client.id}`]);
                                        toast.success("Actualizado correctamente");
                                      } catch (error) { console.error('Error updates:', error); }
                                    }}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-2 text-[10px] font-bold outline-none"
                                    placeholder="Nombre Fantasía"
                                  />
                                </div>
                              </div>
                           </div>
                        ))}
                      </div>
                    </div>

                    {/* Brands Section Editor */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <Users className="text-blue-600" size={24} />
                          <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Sección Marcas</h3>
                        </div>
                        <button 
                          onClick={() => {
                            const currentItems = tempAgencyLandingConfig?.brands?.items || [];
                            const newItems = [...currentItems, { id: Date.now().toString(), name: 'Nueva Marca', avatar: '', instagram: '' }];
                            setTempAgencyLandingConfig({...tempAgencyLandingConfig, brands: { ...(tempAgencyLandingConfig?.brands || {}), items: newItems }});
                          }}
                          className="p-2 bg-blue-600 text-white rounded-xl hover:bg-[#0F172A] transition-all"
                        >
                          <Plus size={20} />
                        </button>
                      </div>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Título Aliados</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.brands?.title || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, brands: { ...(tempAgencyLandingConfig?.brands || {}), title: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-black uppercase italic outline-none focus:border-blue-600"
                            placeholder="Aliados en el éxito"
                          />
                        </div>
                        
                        <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                          {(tempAgencyLandingConfig?.brands?.items || []).map((brand: { name: string; logoUrl: string }, idx: number) => (
                            <div key={brand.id || idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 relative group">
                              <button 
                                onClick={() => {
                                  const currentItems = tempAgencyLandingConfig?.brands?.items || [];
                                  const newItems = currentItems.filter((_: unknown, i: number) => i !== idx);
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, brands: { ...(tempAgencyLandingConfig?.brands || {}), items: newItems }});
                                }}
                                className="absolute top-2 right-2 text-slate-300 hover:text-red-500 transition-colors"
                              >
                                <X size={14} />
                              </button>
                              <div className="grid grid-cols-2 gap-3">
                                <input 
                                  value={brand.name}
                                  placeholder="Nombre"
                                  onChange={(e) => {
                                    const newItems = [...(tempAgencyLandingConfig?.brands?.items || [])];
                                    newItems[idx].name = e.target.value;
                                    setTempAgencyLandingConfig({...tempAgencyLandingConfig, brands: { ...(tempAgencyLandingConfig?.brands || {}), items: newItems }});
                                  }}
                                  className="w-full bg-white border border-slate-100 rounded-xl px-3 py-2 text-xs font-bold outline-none"
                                />
                                <input 
                                  value={brand.fantasyName || ''}
                                  placeholder="Nombre Fantasía"
                                  onChange={(e) => {
                                    const newItems = [...(tempAgencyLandingConfig?.brands?.items || [])];
                                    newItems[idx].fantasyName = e.target.value;
                                    setTempAgencyLandingConfig({...tempAgencyLandingConfig, brands: { ...(tempAgencyLandingConfig?.brands || {}), items: newItems }});
                                  }}
                                  className="w-full bg-white border border-slate-100 rounded-xl px-3 py-2 text-xs font-bold outline-none"
                                />
                                <input 
                                  value={brand.instagram}
                                  placeholder="Instagram URL"
                                  onChange={(e) => {
                                    const newItems = [...(tempAgencyLandingConfig?.brands?.items || [])];
                                    newItems[idx].instagram = e.target.value;
                                    setTempAgencyLandingConfig({...tempAgencyLandingConfig, brands: { ...(tempAgencyLandingConfig?.brands || {}), items: newItems }});
                                  }}
                                  className="w-full bg-white border border-slate-100 rounded-xl px-3 py-2 text-xs font-bold outline-none"
                                />
                              </div>
                              <input 
                                value={brand.avatar}
                                placeholder="URL Logo (Circular)"
                                onChange={(e) => {
                                  const newItems = [...(tempAgencyLandingConfig?.brands?.items || [])];
                                  newItems[idx].avatar = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, brands: { ...(tempAgencyLandingConfig?.brands || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl px-3 py-2 text-xs font-bold outline-none"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>


                    {/* Values Editor */}
                    <div className="lg:col-span-2 p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <Zap className="text-yellow-500" size={24} />
                          <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Valores que nos Definen</h3>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="flex flex-col items-end mr-4">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Título Sección</label>
                            <input 
                              type="text"
                              value={tempAgencyLandingConfig?.values?.title || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, values: { ...(tempAgencyLandingConfig?.values || {}), title: e.target.value }})}
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1 text-[10px] font-black uppercase italic outline-none focus:border-blue-600 w-48"
                            />
                          </div>
                          <button 
                            onClick={() => {
                              const currentItems = tempAgencyLandingConfig?.values?.items || (Array.isArray(tempAgencyLandingConfig?.values) ? tempAgencyLandingConfig.values : []);
                              const newItems = [...currentItems, { id: Date.now().toString(), icon: 'Zap', title: 'Nuevo Valor', desc: 'Descripción del valor...' }];
                              setTempAgencyLandingConfig({...tempAgencyLandingConfig, values: { ...(tempAgencyLandingConfig?.values || {}), items: newItems }});
                            }}
                            className="p-2 bg-blue-600 text-white rounded-xl hover:bg-[#0F172A] transition-all"
                          >
                            <Plus size={20} />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {(tempAgencyLandingConfig?.values?.items || (Array.isArray(tempAgencyLandingConfig?.values) ? tempAgencyLandingConfig.values : [])).map((val: { title: string; description: string; icon?: string }, idx: number) => (
                          <div key={val.id || idx} className="p-6 bg-slate-50 rounded-3xl border border-slate-200 space-y-4 relative group">
                            <button 
                                onClick={() => {
                                  const currentItems = tempAgencyLandingConfig?.values?.items || (Array.isArray(tempAgencyLandingConfig?.values) ? tempAgencyLandingConfig.values : []);
                                  const newItems = currentItems.filter((_: unknown, i: number) => i !== idx);
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, values: { ...(tempAgencyLandingConfig?.values || {}), items: newItems }});
                                }}
                                className="absolute top-4 right-4 text-slate-300 hover:text-red-500 transition-colors"
                            >
                                <X size={16} />
                            </button>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Ícono (Zap, Brain, Target, Rocket)</label>
                              <input 
                                value={val.icon}
                                onChange={(e) => {
                                  let newItems = [...(tempAgencyLandingConfig?.values?.items || (Array.isArray(tempAgencyLandingConfig?.values) ? tempAgencyLandingConfig.values : []))];
                                  newItems[idx].icon = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, values: { ...(tempAgencyLandingConfig?.values || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-black uppercase outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Título</label>
                              <input 
                                value={val.title}
                                onChange={(e) => {
                                  let newItems = [...(tempAgencyLandingConfig?.values?.items || (Array.isArray(tempAgencyLandingConfig?.values) ? tempAgencyLandingConfig.values : []))];
                                  newItems[idx].title = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, values: { ...(tempAgencyLandingConfig?.values || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-black uppercase outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Descripción</label>
                              <textarea 
                                value={val.desc}
                                onChange={(e) => {
                                  let newItems = [...(tempAgencyLandingConfig?.values?.items || (Array.isArray(tempAgencyLandingConfig?.values) ? tempAgencyLandingConfig.values : []))];
                                  newItems[idx].desc = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, values: { ...(tempAgencyLandingConfig?.values || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-medium outline-none resize-none"
                                rows={3}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Services Editor */}
                    <div className="lg:col-span-2 p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <Rocket className="text-blue-600" size={24} />
                          <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Nuestros Servicios</h3>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="flex flex-col items-end mr-4">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Título Sección</label>
                            <input 
                              type="text"
                              value={tempAgencyLandingConfig?.services?.title || ''}
                              onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), title: e.target.value }})}
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1 text-[10px] font-black uppercase italic outline-none focus:border-blue-600 w-48"
                            />
                          </div>
                          <button 
                            onClick={() => {
                              const currentItems = tempAgencyLandingConfig?.services?.items || [];
                              const newItems = [...currentItems, { title: 'Nuevo Servicio', icon: 'Brain', desc: 'Descripción corta...' }];
                              setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), items: newItems }});
                            }}
                            className="p-2 bg-blue-600 text-white rounded-xl hover:bg-[#0F172A] transition-all"
                          >
                            <Plus size={20} />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {(tempAgencyLandingConfig?.services?.items || []).map((service: { title: string; description: string; icon?: string }, idx: number) => (
                          <div key={idx} className="p-6 bg-slate-50 rounded-3xl border border-slate-200 space-y-4 relative group">
                            <button 
                                onClick={() => {
                                  const currentItems = tempAgencyLandingConfig?.services?.items || [];
                                  const newItems = currentItems.filter((_: unknown, i: number) => i !== idx);
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), items: newItems }});
                                }}
                                className="absolute top-4 right-4 text-slate-300 hover:text-red-500 transition-colors"
                            >
                                <X size={16} />
                            </button>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Ícono (Brain, Video, Zap, LineChart, Smartphone, Rocket)</label>
                              <input 
                                value={service.icon}
                                onChange={(e) => {
                                  let newItems = [...(tempAgencyLandingConfig?.services?.items || [])];
                                  newItems[idx].icon = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-black uppercase outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Título</label>
                              <input 
                                value={service.title}
                                onChange={(e) => {
                                  let newItems = [...(tempAgencyLandingConfig?.services?.items || [])];
                                  newItems[idx].title = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-black uppercase outline-none font-black italic"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Descripción</label>
                              <textarea 
                                value={service.desc}
                                onChange={(e) => {
                                  let newItems = [...(tempAgencyLandingConfig?.services?.items || [])];
                                  newItems[idx].desc = e.target.value;
                                  setTempAgencyLandingConfig({...tempAgencyLandingConfig, services: { ...(tempAgencyLandingConfig?.services || {}), items: newItems }});
                                }}
                                className="w-full bg-white border border-slate-100 rounded-xl p-3 text-xs font-medium outline-none resize-none"
                                rows={3}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Contact Editor */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-3 mb-4">
                        <MessageSquare className="text-blue-600" size={24} />
                        <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Sección Final de Contacto</h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Título Final</label>
                          <textarea 
                            value={tempAgencyLandingConfig?.contact?.title || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, contact: { ...tempAgencyLandingConfig.contact, title: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-black uppercase italic outline-none focus:border-blue-600"
                            rows={3}
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Subtítulo Final</label>
                          <textarea 
                            value={tempAgencyLandingConfig?.contact?.subtitle || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, contact: { ...tempAgencyLandingConfig.contact, subtitle: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-medium text-slate-600 outline-none focus:border-blue-600"
                            rows={3}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Social Media Editor */}
                    <div className="p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-3 mb-4">
                        <Globe className="text-blue-600" size={24} />
                        <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Redes Sociales (Footer)</h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Instagram URL</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.social?.instagram || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, social: { ...tempAgencyLandingConfig.social, instagram: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-bold text-blue-600 outline-none focus:border-blue-600"
                            placeholder="https://instagram.com/..."
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">TikTok URL</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.social?.tiktok || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, social: { ...tempAgencyLandingConfig.social, tiktok: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-bold text-blue-600 outline-none focus:border-blue-600"
                            placeholder="https://tiktok.com/@..."
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">LinkedIn URL</label>
                          <input 
                            type="text"
                            value={tempAgencyLandingConfig?.social?.linkedin || ''}
                            onChange={(e) => setTempAgencyLandingConfig({...tempAgencyLandingConfig, social: { ...tempAgencyLandingConfig.social, linkedin: e.target.value }})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 font-bold text-blue-600 outline-none focus:border-blue-600"
                            placeholder="https://linkedin.com/in/..."
                          />
                        </div>
                      </div>
                    </div>

                    {/* Perfiles de Clientes (Brands) Editor */}
                    <div className="lg:col-span-2 p-10 bg-white rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                      <div className="flex items-center gap-3 mb-4">
                        <Users className="text-indigo-600" size={24} />
                        <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Gestión de Perfiles Clientes (Brands)</h3>
                      </div>
                      <p className="text-xs text-slate-500 font-medium">Estos perfiles aparecen en la sección de marcas de la landing. Puedes editar sus fotos y links de Instagram aquí.</p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {allUsers.filter(u => u.role === "client").map((client: User) => (
                           <div key={client.id} className="p-6 bg-slate-50 rounded-3xl border border-slate-200 space-y-4">
                              <div className="flex items-center gap-4 mb-2">
                                <img src={client.avatar || 'https://via.placeholder.com/100'} className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm" alt={client.fantasyName || client.name} />
                                <div>
                                  <h4 className="text-sm font-black text-[#0F172A] uppercase italic leading-none">{client.fantasyName || client.name}</h4>
                                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-1">Nombre Oficial: {client.name}</p>
                                </div>
                              </div>
                              <div className="space-y-3">
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">URL Foto Perfil (Avatar)</label>
                                  <input 
                                    type="text"
                                    value={client.avatar || ''}
                                    onChange={(e) => {
                                      const newAvatar = e.target.value;
                                      setAllUsers(prev => prev.map(u => u.id === client.id ? { ...u, avatar: newAvatar } : u));
                                    }}
                                    onBlur={async (e) => {
                                      const newAvatar = e.target.value;
                                      try {
                                        await updateDoc(doc(db, 'users', client.id), { avatar: newAvatar });
                                        invalidateFsCache(['users', `user_self_${client.id}`]);
                                        toast.success("Actualizado correctamente");
                                      } catch (error) {
                                        console.error('Error updating avatar:', error);
                                      }
                                    }}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-2 text-[10px] font-bold outline-none"
                                    placeholder="https://..."
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Link de Instagram</label>
                                  <input 
                                    type="text"
                                    value={client.instagram || ''}
                                    onChange={(e) => {
                                      const newInstagram = e.target.value;
                                      setAllUsers(prev => prev.map(u => u.id === client.id ? { ...u, instagram: newInstagram } : u));
                                    }}
                                    onBlur={async (e) => {
                                      const newInstagram = e.target.value;
                                      try {
                                        await updateDoc(doc(db, 'users', client.id), { instagram: newInstagram });
                                        invalidateFsCache(['users', `user_self_${client.id}`]);
                                        toast.success("Actualizado correctamente");
                                      } catch (error) {
                                        console.error('Error updating instagram:', error);
                                      }
                                    }}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-2 text-[10px] font-bold outline-none"
                                    placeholder="https://instagram.com/..."
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Nombre Fantasía</label>
                                  <input 
                                    type="text"
                                    value={client.fantasyName || ''}
                                    onChange={(e) => {
                                      const newFantasy = e.target.value;
                                      setAllUsers(prev => prev.map(u => u.id === client.id ? { ...u, fantasyName: newFantasy } : u));
                                    }}
                                    onBlur={async (e) => {
                                      const newFantasy = e.target.value;
                                      try {
                                        await updateDoc(doc(db, 'users', client.id), { fantasyName: newFantasy });
                                        invalidateFsCache(['users', `user_self_${client.id}`]);
                                        toast.success("Actualizado correctamente");
                                      } catch (error) {
                                        console.error('Error updating fantasy name:', error);
                                      }
                                    }}
                                    className="w-full bg-white border border-slate-100 rounded-xl p-2 text-[10px] font-bold outline-none"
                                    placeholder="Nombre Fantasía"
                                  />
                                </div>
                              </div>
                           </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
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
            <UserProfileModal 
              isOpen={isProfileModalOpen}
              onClose={() => setIsProfileModalOpen(false)}
              user={currentUser}
              onUpdate={(updated) => {
                setCurrentUser(updated);
                setAllUsers(prev => prev.map(u => u.id === updated.id ? updated : u));
              }}
            />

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

            <AnimatePresence>
              {isFeedbackModalOpen && selectedContent && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
                  onClick={() => setIsFeedbackModalOpen(false)}
                >
                  <motion.div 
                    initial={{ scale: 0.9, y: 30 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: 0.9, y: 30 }}
                    className="bg-white rounded-[32px] shadow-2xl w-full max-w-lg overflow-hidden border border-[#E2E8F0]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="p-8 max-h-[90vh] flex flex-col">
                      <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-[#2563EB]/10 rounded-xl flex items-center justify-center">
                            <MessageSquare className="text-[#2563EB]" />
                          </div>
                          <div>
                            <h4 className="text-xl font-bold text-[#0F172A]">Historial de Feedback</h4>
                            <p className="text-xs text-[#64748B]">{selectedContent.title}</p>
                          </div>
                        </div>
                        <button onClick={() => setIsFeedbackModalOpen(false)} className="text-[#94A3B8] hover:text-[#0F172A] p-2 hover:bg-[#F8FAFC] rounded-full transition-all">
                          <X size={24} />
                        </button>
                      </div>

                      <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 mb-6 pr-2 min-h-[300px]">
                        <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl text-center mb-4">
                          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">Tarjeta creada el: {selectedContent.createdAt || 'N/A'}</p>
                        </div>
                        {(!selectedContent.comments || selectedContent.comments.length === 0) ? (
                          <div className="h-full flex flex-col items-center justify-center text-center py-12 px-8">
                            <div className="w-16 h-16 bg-[#F8FAFC] rounded-full flex items-center justify-center mb-4">
                              <MessageSquare className="text-[#94A3B8] opacity-30" size={32} />
                            </div>
                            <p className="text-[#64748B] text-sm italic">No hay comentarios en este contenido aún.</p>
                          </div>
                        ) : (
                          [...(selectedContent.comments || [])]
                            .sort((a, b) => {
                              const timeA = Date.parse(a.timestamp) || new Date(a.timestamp).getTime() || 0;
                              const timeB = Date.parse(b.timestamp) || new Date(b.timestamp).getTime() || 0;
                              return timeB - timeA;
                            })
                            .map((comment) => (
                            <div 
                              key={comment.id} 
                              className={`p-4 rounded-2xl border transition-all ${
                                comment.isResolved 
                                  ? 'bg-emerald-50/50 border-emerald-100 opacity-75' 
                                  : 'bg-[#F8FAFC] border-[#E2E8F0]'
                              }`}
                            >
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    comment.role === 'admin' ? 'bg-[#2563EB] text-white' : 'bg-slate-200 text-slate-600'
                                  }`}>
                                    {comment.author}
                                  </span>
                                  <span className="text-[10px] text-[#94A3B8]">{comment.timestamp}</span>
                                </div>
                                {isProductionView && !comment.isResolved && (
                                  <button 
                                    onClick={() => resolveComment(comment.id)}
                                    className="text-[10px] font-bold text-emerald-600 hover:bg-emerald-100 px-2 py-1 rounded-lg transition-all"
                                  >
                                    Marcar Resuelto
                                  </button>
                                )}
                                {comment.isResolved && (
                                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                                    <CheckCircle size={12} /> Resuelto
                                  </span>
                                )}
                              </div>
                              <p className={`text-sm leading-relaxed ${comment.isResolved ? 'text-emerald-900/60 line-through' : 'text-[#334155]'}`}>
                                {comment.text}
                              </p>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="pt-6 border-t border-[#F1F5F9] space-y-3">
                        <textarea 
                          value={newCommentText}
                          onChange={(e) => setNewCommentText(e.target.value)}
                          placeholder="Escribe un comentario o respuesta..."
                          className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-4 py-3 text-sm outline-none focus:border-[#2563EB] min-h-[80px] resize-none"
                        />
                        <button 
                          onClick={addComment}
                          disabled={!newCommentText.trim()}
                          className="w-full py-3 bg-[#2563EB] text-white rounded-2xl text-sm font-bold disabled:opacity-50 hover:bg-blue-600 transition-all shadow-lg shadow-blue-100"
                        >
                          Enviar Comentario
                        </button>
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {isImportModalOpen && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
                  onClick={() => setIsImportModalOpen(false)}
                >
                  <motion.div 
                    initial={{ scale: 0.9, y: 30 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: 0.9, y: 30 }}
                    className="bg-white rounded-[32px] shadow-2xl w-full max-w-lg overflow-hidden border border-[#E2E8F0]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="p-8">
                      <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600">
                            <Upload size={20} />
                          </div>
                          <div>
                            <h4 className="text-xl font-bold text-[#0F172A]">Importar Modelo</h4>
                            <p className="text-xs text-[#64748B]">Sube un archivo Excel/CSV o pega el texto.</p>
                          </div>
                        </div>
                        <button onClick={() => setIsImportModalOpen(false)} className="text-[#94A3B8] hover:text-[#0F172A]">
                          <X size={24} />
                        </button>
                      </div>

                      <div className="mb-8 relative">
                        <div className="flex justify-end mb-2">
                           <button onClick={handleDownloadTemplate} className="text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition-colors uppercase tracking-wider">
                             Descargar Modelo XLSX
                           </button>
                        </div>
                        <label className="block w-full border-2 border-dashed border-[#E2E8F0] rounded-2xl p-10 text-center hover:border-emerald-500 hover:bg-emerald-50 cursor-pointer transition-all">
                          <span className="text-sm font-bold text-[#64748B] flex flex-col items-center gap-4">
                            <Upload size={32} className="text-emerald-500"/>
                            {isImporting ? 'Procesando archivo...' : 'Sube tu archivo .XLSX con la planificación'}
                          </span>
                          <input 
                            type="file" 
                            accept=".xlsx, .xls, .csv" 
                            className="hidden" 
                            onChange={handleFileUpload} 
                            disabled={isImporting}
                          />
                        </label>
                      </div>

                      <div className="flex gap-3">
                        <button 
                          onClick={() => setIsImportModalOpen(false)}
                          className="w-full py-4 bg-white border border-[#E2E8F0] rounded-2xl text-sm font-bold text-[#0F172A] hover:bg-slate-50 transition-all"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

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

            <AnimatePresence>
              {deleteConfirmation && (
                <motion.div 
                  key="delete-content-modal"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
                  onClick={() => setDeleteConfirmation(null)}
                >
                  <motion.div 
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden p-8 text-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6">
                      <Trash2 className="text-red-500" size={32} />
                    </div>
                    <h4 className="text-xl font-bold text-[#0F172A] mb-2 font-sans">¿Eliminar contenido?</h4>
                    <p className="text-sm text-[#64748B] mb-8">Esta acción no se puede deshacer y borrará todos los datos asociados.</p>
                    <div className="flex gap-3">
                      <button 
                        onClick={() => setDeleteConfirmation(null)}
                        className="flex-1 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-bold text-[#0F172A] hover:bg-[#F1F5F9] transition-all"
                      >
                        Cancelar
                      </button>
                      <button 
                        onClick={deleteContent}
                        className="flex-1 py-3 bg-red-500 rounded-xl text-sm font-bold text-white hover:bg-red-600 transition-all shadow-lg shadow-red-200"
                      >
                        Eliminar
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {addingToWeek && (
                <motion.div 
                  key="add-content-modal"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
                  onClick={() => setAddingToWeek(null)}
                >
                  <motion.div 
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden p-8"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <h4 className="text-xl font-bold text-[#0F172A] mb-6">Agregar Nuevo Contenido</h4>
                    
                    <div className="space-y-4 mb-8">
                      <div>
                        <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Título del Contenido</label>
                        <input 
                          autoFocus
                          type="text"
                          value={newContentData.title}
                          onChange={(e) => setNewContentData({ ...newContentData, title: e.target.value })}
                          placeholder="Ej: Tour Propiedad X"
                          className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-sm font-bold text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100 shadow-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Formato</label>
                        <div className="grid grid-cols-2 gap-2">
                          {(['Reel', 'Carrusel', 'Foto', 'YouTube', 'Historia', 'Catálogo WhatsApp'] as const).map((fmt) => (
                            <button
                              key={fmt}
                              onClick={() => setNewContentData({ ...newContentData, format: fmt })}
                              className={`py-2 rounded-lg text-xs font-bold transition-all border ${
                                newContentData.format === fmt 
                                  ? 'bg-[#2563EB] text-white border-[#2563EB]' 
                                  : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-[#2563EB]'
                              }`}
                            >
                              {fmt}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <button 
                        onClick={() => setAddingToWeek(null)}
                        className="flex-1 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-bold text-[#0F172A] hover:bg-[#F1F5F9] transition-all"
                      >
                        Cancelar
                      </button>
                      <button 
                        onClick={addContent}
                        disabled={!newContentData.title}
                        className="flex-1 py-3 bg-[#2563EB] rounded-xl text-sm font-bold text-white hover:bg-blue-600 transition-all shadow-lg shadow-blue-200 disabled:opacity-50 disabled:shadow-none"
                      >
                        Crear
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {deleteSprintConfirmation && (
                <motion.div 
                  key="delete-sprint-modal"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
                  onClick={() => setDeleteSprintConfirmation(null)}
                >
                  <motion.div 
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden p-8 text-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6">
                      <Trash2 className="text-red-500" size={32} />
                    </div>
                    <h4 className="text-xl font-bold text-[#0F172A] mb-2 font-sans">¿Eliminar Sprint completo?</h4>
                    <p className="text-sm text-[#64748B] mb-8">Esta acción eliminará el sprint y las dos semanas de contenidos asociadas. No se puede deshacer.</p>
                    <div className="flex gap-3">
                      <button 
                        onClick={() => setDeleteSprintConfirmation(null)}
                        className="flex-1 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-bold text-[#0F172A] hover:bg-[#F1F5F9] transition-all"
                      >
                        Cancelar
                      </button>
                      <button 
                        onClick={deleteSprint}
                        className="flex-1 py-3 bg-red-500 rounded-xl text-sm font-bold text-white hover:bg-red-600 transition-all shadow-lg shadow-red-200"
                      >
                        Eliminar Sprint
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {selectedStorySprint && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-[#0F172A]/80 backdrop-blur-xl"
                  onClick={() => setSelectedStorySprint(null)}
                >
                  <motion.div 
                    initial={{ scale: 0.9, y: 40 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: 0.9, y: 40 }}
                    className="bg-white rounded-[40px] shadow-2xl w-full max-w-2xl overflow-hidden border border-white/20 p-10"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between mb-8">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-pink-100 rounded-2xl flex items-center justify-center text-pink-600">
                          <Sparkles size={28} />
                        </div>
                        <div>
                          <h3 className="text-2xl font-black text-[#0F172A] tracking-tighter uppercase italic">Propuesta de Historias</h3>
                          <p className="text-[#64748B] font-medium text-sm">Sprint • Revisa y aprueba la estrategia.</p>
                        </div>
                      </div>
                      <button onClick={() => setSelectedStorySprint(null)} className="bg-[#F1F5F9] text-[#64748B] p-3 rounded-2xl hover:text-[#0F172A] transition-all">
                        <X size={24} />
                      </button>
                    </div>

                    <div className="max-h-[60vh] overflow-y-auto custom-scrollbar px-2">
                       {(() => {
                         const sprint = sprints.find(s => s.id === selectedStorySprint);
                         if (!sprint) return null;
                         
                         return (
                           <StoryProposalSection 
                             stories={sprint.storyProposals}
                             status={sprint.storiesStatus}
                             isAdmin={false}
                             isClient={true}
                             isDesigner={false}
                             isPublisher={false}
                             onUpdateStories={(stories, status) => {
                               updateStoriesForSprint(sprint.id, stories, status);
                               if (status === 'Approved' || status === 'Review') {
                                 // Close automatically after decision? Maybe better experience.
                                 // But client might want to see them approved.
                               }
                             }}
                           />
                         );
                       })()}
                    </div>
                    
                    <div className="mt-8 pt-8 border-t border-slate-100 flex justify-end">
                       <button 
                         onClick={() => setSelectedStorySprint(null)}
                         className="px-8 py-4 bg-slate-100 text-slate-600 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-slate-200 transition-all"
                       >
                         Cerrar Vista
                       </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {isClientPickerOpen && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[70] flex items-center justify-center p-6 bg-[#0F172A]/80 backdrop-blur-xl"
                  onClick={() => setIsClientPickerOpen(false)}
                >
                  <motion.div 
                    initial={{ scale: 0.9, y: 40 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: 0.9, y: 40 }}
                    className="bg-white md:rounded-[40px] shadow-2xl w-full h-full md:h-auto max-w-4xl md:max-h-[85vh] flex flex-col overflow-hidden border border-white/20 p-6 md:p-10"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between mb-8 flex-shrink-0">
                      <div>
                        <h3 className="text-2xl md:text-3xl font-black text-[#0F172A] tracking-tighter uppercase italic">Seleccionar Cuenta</h3>
                        <p className="text-xs md:text-sm text-[#64748B] font-medium">Elige la marca que deseas supervisar en el portal.</p>
                      </div>
                      <button onClick={() => setIsClientPickerOpen(false)} className="bg-[#F1F5F9] text-[#64748B] p-3 rounded-2xl hover:text-[#0F172A] transition-all">
                        <X size={24} />
                      </button>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 overflow-y-auto custom-scrollbar p-1 pb-10">
                      {clients.map(client => (
                        <button
                          key={client.id}
                          onClick={() => {
                            handleClientSwitch(client.id);
                            setIsClientPickerOpen(false);
                          }}
                          className={`group relative p-6 rounded-[32px] border-2 transition-all text-left flex flex-col items-center justify-center text-center gap-4 ${
                            activeClientId === client.id 
                            ? 'border-[#2563EB] bg-blue-50/50 ring-4 ring-blue-50' 
                            : 'border-[#F1F5F9] bg-[#F8FAFC] hover:border-[#2563EB]/30 hover:bg-white hover:shadow-xl'
                          }`}
                        >
                          <div className="w-20 h-20 rounded-2xl bg-white shadow-md flex items-center justify-center overflow-hidden border border-[#F1F5F9] group-hover:scale-105 transition-transform">
                            {client.logo ? (
                              <img src={client.logo} alt={client.name} className="w-full h-full object-cover" />
                            ) : (
                              <Users size={32} className="text-[#94A3B8]" />
                            )}
                          </div>
                          <div>
                            <h4 className={`font-black text-sm uppercase tracking-tight line-clamp-1 ${activeClientId === client.id ? 'text-[#2563EB]' : 'text-[#0F172A]'}`}>
                              {client.fantasyName || client.name}
                            </h4>
                            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest">{client.industry}</p>
                          </div>
                          {activeClientId === client.id && (
                            <div className="absolute top-4 right-4 text-[#2563EB]">
                              <CheckCircle size={20} />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </motion.div>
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
                  onUpdateContact={async (c, silent) => {
                    const oldContact = allContacts.find(o => o.id === c.id);
                    const noteAdded = !silent && (c.notes?.length || 0) > (oldContact?.notes?.length || 0);
                    
                    setAllContacts(allContacts.map(old => old.id === c.id ? c : old));
                    setMatrizDeDatos(matrizDeDatos.map(old => old.id === c.id ? c : old));
                    const { setDoc, doc, addDoc, collection } = await import('firebase/firestore');
                    await setDoc(doc(db, 'contacts', c.id), c, { merge: true });
                    invalidateFsCache('contacts');
                    toast.success("Datos guardados correctamente");

                    if (noteAdded) {
                      await addDoc(collection(db, 'notifications'), {
                        title: 'Novedades en CRM',
                        body: `Se ha agregado una nota al contacto ${c.name}`,
                        type: 'comentario',
                        roles: ['client', 'director'],
                        clientId: c.clientId,
                        read: false,
                        createdAt: new Date().toISOString()
                      });
                      toast.info(`Notificación enviada por nueva nota en ${c.name}`);
                    }
                  }}
                  onDeleteContact={async (id) => {
                    setAllContacts(allContacts.filter(c => id !== c.id));
                    setMatrizDeDatos(matrizDeDatos.filter(c => id !== c.id));
                    const { deleteDoc, doc } = await import('firebase/firestore');
                    await deleteDoc(doc(db, 'contacts', id));
                    invalidateFsCache('contacts');
                  }}
                  onDeleteMultipleContacts={async (ids) => {
                    setAllContacts(allContacts.filter(c => !ids.includes(c.id)));
                    setMatrizDeDatos(matrizDeDatos.filter(c => !ids.includes(c.id)));
                    const { writeBatch, doc } = await import('firebase/firestore');
                    const batch = writeBatch(db);
                    ids.forEach(id => {
                      batch.delete(doc(db, 'contacts', id));
                    });
                    await batch.commit();
                    invalidateFsCache('contacts');
                  }}
                  onImportBulk={handleImportBulkContacts}
                  onAddFromMatriz={handleAddFromMatriz}
                  onNotifyBulkNotes={async (count) => {
                    const { addDoc, collection } = await import('firebase/firestore');
                    await addDoc(collection(db, 'notifications'), {
                      title: 'Actualización Masiva de CRM',
                      body: `Se han agregado notas a un grupo de ${count} contactos`,
                      type: 'comentario',
                      roles: ['client', 'director'],
                      clientId: activeClientId,
                      read: false,
                      createdAt: new Date().toISOString()
                    });
                    toast.success('Notificación masiva enviada correctamente');
                  }}
                />
              </div>
            )}

            {activeTab === 'appointments' && (
              <div className="bg-white rounded-[40px] shadow-sm border border-slate-100 overflow-hidden h-[80vh]">
                <ContactCalendar
                  contacts={contacts.filter(c => isMatchCurrentClient(c.clientId))}
                  currentUser={currentUser || undefined}
                  onOpenContact={(c) => {
                    // Open contact in CRM if needed, or just show details
                  }}
                  onUpdateAppointment={async (contactId, appId, newDate) => {
                    const contact = allContacts.find(c => c.id === contactId);
                    if (contact && contact.appointments) {
                      const updatedApps = contact.appointments.map(a => 
                        a.id === appId ? { ...a, date: newDate } : a
                      );
                      const updatedContact = { ...contact, appointments: updatedApps };
                      setAllContacts(allContacts.map(old => old.id === contactId ? updatedContact : old));
                      const { setDoc, doc } = await import('firebase/firestore');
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
                  const { setDoc, doc } = await import('firebase/firestore');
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
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-12 pb-20"
              >
                {/* Header Administration */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 text-[#0F172A]">
                  <div className="flex items-center gap-6">
                    <div className="w-16 h-16 bg-[#0F172A] rounded-[24px] flex items-center justify-center shadow-xl shadow-slate-900/10">
                        <Shield className="text-white" size={32} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">
                            Control <span className="text-blue-600">Operativo</span>
                        </h2>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] mt-2 italic">Configuración y Auditoría Técnica</p>
                    </div>
                  </div>

                  {isAdmin && (
                    <button
                      onClick={async () => {
                        if (confirm('¿Estás seguro de que quieres restablecer TODOS los equipos de TODOS los clientes? Esta acción no se puede deshacer.')) {
                          try {
                            const { doc, writeBatch } = await import('firebase/firestore');
                            for (let i = 0; i < allClients.length; i += 400) {
                              const batch = writeBatch(db);
                              allClients.slice(i, i + 400).forEach(client => {
                                batch.update(doc(db, 'clients', client.id), { assignedUsers: [] });
                              });
                              await batch.commit();
                            }
                            invalidateFsCache('clients');
                            setAllClients(prev => prev.map(c => ({ ...c, assignedUsers: [] })));
                            toast.success('Todos los equipos han sido restablecidos a 0.');
                          } catch (error) {
                            console.error('Error resetting teams:', error);
                            toast.error('Error al restablecer los equipos.');
                          }
                        }
                      }}
                      className="px-4 py-2 bg-red-50 text-red-600 border border-red-100 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-red-100 transition-all flex items-center gap-2"
                    >
                      <Trash2 size={14} />
                      Restablecer Equipos
                    </button>
                  )}
                </div>

                {/* Stat Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <StatCard 
                    label="DISPONIBILIDAD TOTAL" 
                    value={`${properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId) && ['Producido', 'Reservado', 'Vendido'].includes(p.status)).length}/${properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId)).length}`} 
                    detail="Unidades con Producción Completa" 
                    progress={(properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId) && ['Producido', 'Reservado', 'Vendido'].includes(p.status)).length / Math.max(1, properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId)).length)) * 100} 
                    color="#2563EB" 
                  />
                  <StatCard 
                    label="PROCESO DE CARGA" 
                    value={`${properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId) && Object.values(p.checklist).every(v => v)).length}/${properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId)).length}`} 
                    detail="Listas para Comercialización" 
                    progress={(properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId) && Object.values(p.checklist).every(v => v)).length / Math.max(1, properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId)).length)) * 100} 
                    color="#10B981" 
                  />
                  
                  {/* Selector de Q Activo Global (Admin Only) */}
                  <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Trimestre Predeterminado</p>
                        <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full uppercase tracking-wider">Admin</span>
                      </div>
                      <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">Q de Entrada App</h3>
                      <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider font-bold">Q actual para nuevos ingresos: <span className="text-blue-600 font-extrabold">{quarterSettings.defaultQuarter || 'Q2'}</span></p>
                    </div>
                    <div className="mt-4">
                      <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-[18px] border border-slate-200">
                        {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => {
                          const isDefault = (quarterSettings.defaultQuarter || 'Q2') === q;
                          return (
                            <button
                              key={q}
                              type="button"
                              onClick={async () => {
                                if (!isAdmin) {
                                  toast.error('Acceso restringido a administradores');
                                  return;
                                }
                                try {
                                  const updatedSettings = {
                                    ...quarterSettings,
                                    defaultQuarter: q
                                  };
                                  const { setDoc, doc } = await import('firebase/firestore');
                                  await setDoc(doc(db, 'settings', 'quarters'), updatedSettings, { merge: true });
      toast.success("Datos guardados correctamente");
                                  setQuarterSettings(updatedSettings);
                                  setActiveQuarter(q);
                                  toast.success(`Trimestre predeterminado global configurado en ${q}`);
                                } catch (error) {
                                  console.error('Error actualizando Q predeterminado:', error);
                                  toast.error('Error al guardar configuración');
                                }
                              }}
                              className={`py-2 rounded-[12px] text-[10px] font-black transition-all ${
                                isDefault 
                                  ? 'bg-[#0F172A] text-white shadow-sm ring-1 ring-[#0F172A]/50' 
                                  : 'text-slate-400 hover:text-[#0F172A] hover:bg-white/40'
                              }`}
                            >
                              {q}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Migrador de Datos entre Trimestres */}
                <div className="pt-8">
                  <DataMigrationModule 
                    clients={allClients}
                    allCampaigns={allCampaigns}
                    allProperties={allProperties}
                    activeQuarter={activeQuarter}
                    isAdmin={isAdmin}
                    currentUser={currentUser}
                  />
                </div>

                <div className="pt-8">
                  <h3 className="font-bold text-[#0F172A] flex items-center gap-2 mb-6 text-xl tracking-tight italic uppercase">
                     <Home size={20} className="text-[#2563EB]" />
                     Auditoría Operativa de Propiedades
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                    <div className="bg-emerald-50 border border-emerald-100 p-6 rounded-2xl">
                      <div className="flex items-center gap-3 mb-2">
                        <CheckCircle className="text-emerald-600" size={20} />
                        <h4 className="font-black text-sm text-emerald-900 uppercase">Propiedades Listas</h4>
                      </div>
                      <p className="text-4xl font-black text-emerald-600 italic tracking-tighter">
                        {properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId) && ['Producido', 'Reservado', 'Vendido'].includes(p.status) && Object.values(p.checklist).every(v => v)).length}
                      </p>
                      <p className="text-xs text-emerald-700 font-medium">Contenido producido y entregado al 100%.</p>
                    </div>
                    <div className="bg-amber-50 border border-amber-100 p-6 rounded-2xl">
                      <div className="flex items-center gap-3 mb-2">
                        <AlertCircle className="text-amber-600" size={20} />
                        <h4 className="font-black text-sm text-amber-900 uppercase">Pendientes Críticos</h4>
                      </div>
                      <p className="text-4xl font-black text-amber-600 italic tracking-tighter">
                        {properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId) && (!['Producido', 'Reservado', 'Vendido'].includes(p.status) || !Object.values(p.checklist).every(v => v))).length}
                      </p>
                      <p className="text-xs text-amber-700 font-medium">Expedientes en Prelisting o con activos faltantes.</p>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-[#E2E8F0] table-shadow overflow-hidden overflow-x-auto">
                    <div className="px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex justify-between items-center">
                      <h4 className="font-bold text-xs uppercase text-[#64748B]">Auditoría de Actividad</h4>
                    </div>
                    <div className="p-6">
                      <ActivityLogsReport />
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-[#E2E8F0] table-shadow overflow-hidden overflow-x-auto">
                    <div className="px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex justify-between items-center">
                      <h4 className="font-bold text-xs uppercase text-[#64748B]">Estado de Propiedades (Anual)</h4>
                      <div className="flex gap-2 items-center">
                         <span className="text-[10px] text-[#94A3B8]">Filtrar por Cliente:</span>
                         <select 
                           value={activeClientId || ''} 
                           onChange={(e) => setActiveClientId(e.target.value || null)}
                           className="text-[10px] bg-white border border-[#E2E8F0] rounded px-2 py-0.5 outline-none"
                         >
                            <option value="">Todos los Clientes</option>
                            {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                         </select>
                      </div>
                    </div>
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-[#F8FAFC]">
                          <th className="px-6 py-4 text-left text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">Propiedad / Cliente</th>
                          <th className="px-6 py-4 text-center text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">Producción</th>
                          <th className="px-6 py-4 text-center text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">Material Entregado</th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">Piezas Faltantes</th>
                          <th className="px-6 py-4 text-right text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {properties.filter(p => !p.isDecommissioned && (!activeClientId || activeClientId === 'all' || p.clientId === activeClientId)).map((p) => {
                          const isProduced = ['Producido', 'Reservado', 'Vendido'].includes(p.status);
                          const totalChecklist = Object.values(p.checklist).length;
                          const completedChecklist = Object.values(p.checklist).filter(Boolean).length;
                          const missing = Object.entries(p.checklist).filter(([_, v]) => !v).map(([k, _]) => k);
                          const client = allClients.find(c => c.id === p.clientId);

                          return (
                            <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                              <td className="px-6 py-5">
                                <div className="font-bold text-[#1E293B]">{p.name}</div>
                                <div className="text-[10px] text-[#94A3B8] font-medium">{client?.name || '---'}</div>
                                <div className={`text-[9px] font-black uppercase tracking-widest mt-1 ${isProduced ? 'text-emerald-600' : 'text-amber-600'}`}>
                                  {p.status}
                                </div>
                              </td>
                              <td className="px-6 py-5 text-center">
                                {isProduced ? (
                                  <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.1em]">
                                    <CheckCircle size={12} /> OK
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.1em]">
                                    <Clock size={12} /> Pend.
                                  </span>
                                )}
                              </td>
                              <td className="px-6 py-5 text-center">
                                <div className="flex flex-col items-center">
                                  <div className="w-24 bg-[#F1F5F9] rounded-full h-1.5 mb-1">
                                    <div className="bg-blue-600 h-1.5 rounded-full" style={{ width: `${(completedChecklist/totalChecklist)*100}%` }} />
                                  </div>
                                  <span className="text-[10px] font-bold text-[#64748B]">{completedChecklist}/{totalChecklist}</span>
                                </div>
                              </td>
                              <td className="px-6 py-5">
                                <div className="flex flex-wrap gap-1 max-w-[250px]">
                                  {missing.length === 0 ? (
                                    <span className="text-[9px] font-bold text-emerald-600 italic">Auditoría completa</span>
                                  ) : (
                                    missing.slice(0, 4).map(m => (
                                      <span key={m} className="text-[8px] bg-red-50 text-red-500 border border-red-100 px-2 py-0.5 rounded uppercase font-black">
                                        {m}
                                      </span>
                                    ))
                                  )}
                                  {missing.length > 4 && <span className="text-[8px] text-[#94A3B8] font-bold">+{missing.length - 4}</span>}
                                </div>
                              </td>
                              <td className="px-6 py-5 text-right">
                                <button 
                                  onClick={() => setSelectedProperty(p)}
                                  className="text-[10px] font-black uppercase text-blue-600 hover:underline"
                                >
                                  Ver Detalles
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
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
                  onUpdateContact={async (c, silent) => {
                    const oldContact = allContacts.find(o => o.id === c.id);
                    const noteAdded = !silent && (c.notes?.length || 0) > (oldContact?.notes?.length || 0);

                    setAllContacts(allContacts.map(old => old.id === c.id ? c : old));
                    setMatrizDeDatos(matrizDeDatos.map(old => old.id === c.id ? c : old));
                    const { setDoc, doc, addDoc, collection } = await import('firebase/firestore');
                    await setDoc(doc(db, 'contacts', c.id), c, { merge: true });
                    invalidateFsCache('contacts');
                    toast.success("Datos guardados correctamente");

                    if (noteAdded) {
                      await addDoc(collection(db, 'notifications'), {
                        title: 'Novedades en CRM',
                        body: `Se ha agregado una nota al contacto ${c.name}`,
                        type: 'comentario',
                        roles: ['client', 'director'],
                        clientId: c.clientId,
                        read: false,
                        createdAt: new Date().toISOString()
                      });
                      toast.info(`Notificación enviada por nueva nota en ${c.name}`);
                    }
                  }}
                  onDeleteContact={async (id) => {
                    setAllContacts(allContacts.filter(c => id !== c.id));
                    setMatrizDeDatos(matrizDeDatos.filter(c => id !== c.id));
                    const { deleteDoc, doc } = await import('firebase/firestore');
                    await deleteDoc(doc(db, 'contacts', id));
                    invalidateFsCache('contacts');
                  }}
                  onDeleteMultipleContacts={async (ids) => {
                    setAllContacts(allContacts.filter(c => !ids.includes(c.id)));
                    setMatrizDeDatos(matrizDeDatos.filter(c => !ids.includes(c.id)));
                    const { writeBatch, doc } = await import('firebase/firestore');
                    const batch = writeBatch(db);
                    ids.forEach(id => {
                      batch.delete(doc(db, 'contacts', id));
                    });
                    await batch.commit();
                    invalidateFsCache('contacts');
                  }}
                  onImportBulk={handleImportBulkContacts}
                  onAddFromMatriz={handleAddFromMatriz}
                  onNotifyBulkNotes={async (count: number) => {
                    const { addDoc, collection } = await import('firebase/firestore');
                    await addDoc(collection(db, 'notifications'), {
                      title: 'Actualización Masiva de CRM',
                      body: `Se han agregado notas a un grupo de ${count} contactos`,
                      type: 'comentario',
                      roles: ['client', 'director'],
                      clientId: activeClientId,
                      read: false,
                      createdAt: new Date().toISOString()
                    });
                    toast.success('Notificación masiva enviada correctamente');
                  }}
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
                  contacts={allContacts}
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
                    addDoc(collection(db, 'notifications'), {
                        ...notification,
                        clientId: propToStore.clientId,
                        isProperty: true,
                        read: false,
                        createdAt: new Date().toISOString()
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

            {(activeTab === 'tasks' || !!selectedTask) && (
              <div className={`space-y-10 pb-20 ${activeTab === 'tasks' ? '' : 'hidden'}`}>
                <TaskModule 
                  tasks={tasks}
                  clients={clients}
                  minutes={minutes.filter(m => isMatchCurrentClient(m.clientId))}
                  users={users.filter(u => u.role !== 'client')}
                  activeClientId={(!activeClientId || activeClientId === 'all') ? (selectedClientObj?.id || '') : activeClientId}
                  activeQuarter={activeQuarter}
                  onUpdateTask={handleUpdateTask}
                  onUpdateTasks={handleUpdateTasks}
                  onAddTask={handleAddTask}
                  onDeleteTask={handleDeleteTask}
                  onDeleteTasks={handleDeleteTasks}
                  onAddMinute={handleAddMinute}
                  onUpdateMinute={handleUpdateMinute}
                  currentUser={currentUser}
                  externalSelectedTask={selectedTask}
                  onCloseExternalTask={() => setSelectedTask(null)}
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
              <motion.div 
                key="calendar-tab"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-10 pb-20"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-12">
                  <div className="flex-1">
                    <h3 className="text-3xl font-black text-[#0F172A] tracking-tighter uppercase italic leading-none mb-1">Estrategia de <span className="text-blue-600">Contenidos</span></h3>
                    <p className="text-xs font-black text-[#64748B] uppercase tracking-[0.2em] italic">Organización del Trimestre {activeQuarter}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                    <div className="flex p-1 bg-slate-100 rounded-2xl border border-slate-200">
                      <button 
                        onClick={() => setCalendarViewMode('weeks')}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${calendarViewMode === 'weeks' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                      >
                        <Layers size={14} /> Sprints
                      </button>
                      <button 
                        onClick={() => setCalendarViewMode('calendar')}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${calendarViewMode === 'calendar' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                      >
                        <Calendar size={14} /> Calendario
                      </button>
                      <button 
                        onClick={() => setCalendarViewMode('kanban')}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${calendarViewMode === 'kanban' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                      >
                        <Kanban size={14} /> Kanban
                      </button>
                    </div>
                    {currentUser.role === 'admin' && (
                      <div className="flex items-center gap-3">
                        <button 
                          onClick={() => setIsTemplateModalOpen(true)}
                          className="flex-1 sm:flex-none bg-purple-600 text-white px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-purple-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-purple-200"
                        >
                          <Table2 size={14} />
                          Modelo
                        </button>
                        <button 
                          onClick={() => setIsImportModalOpen(true)}
                          className="flex-1 sm:flex-none bg-emerald-600 text-white px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-200"
                        >
                          <Upload size={14} />
                          Importar
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {calendarViewMode === 'calendar' ? (
                  <ContentCalendar 
                    sprints={visibleSprints}
                    onOpenContent={(content) => {
                      setSelectedContent(content);
                    }}
                    onUpdateContentDate={handleUpdateContentDate}
                    view="calendar"
                  />
                ) : calendarViewMode === 'kanban' ? (
                  <ContentKanban
                    sprints={visibleSprints}
                    onOpenContent={(content) => {
                      setSelectedContent(content);
                    }}
                    onUpdateContentSprint={(contentId, targetSprintId) => {
                      let sourceContent: CalendarContent | null = null;
                      sprints.forEach(s => {
                        s.weeks.forEach(w => {
                          const found = w.contents.find(c => c.id === contentId);
                          if (found) sourceContent = found;
                        });
                      });
                      if (!sourceContent) return;

                      const nextSprints = sprints.map(s => {
                        const cleanedWeeks = s.weeks.map(w => ({
                          ...w,
                          contents: w.contents.filter(c => c.id !== contentId)
                        }));
                        if (s.id === targetSprintId) {
                          if (cleanedWeeks.length === 0) {
                            cleanedWeeks.push({ weekNumber: 1, contents: [sourceContent!] });
                          } else {
                            cleanedWeeks[0] = {
                              ...cleanedWeeks[0],
                              contents: [...cleanedWeeks[0].contents, sourceContent!]
                            };
                          }
                        }
                        return { ...s, weeks: cleanedWeeks };
                      });
                      syncCampaignSprints(nextSprints);
                      toast.success('Contenido movido de sprint');
                    }}
                    onUpdateContentStatus={(contentId, newStatus) => {
                      updateContentField(contentId, 'status', newStatus);
                    }}
                    onAddContentToSprint={(sprintId) => {
                      setAddingToWeek({ sprintId, weekNumber: 1 });
                    }}
                    searchQuery={calendarSearchQuery}
                    isDirector={isDirector}
                    isAdmin={currentUser.role === 'admin'}
                  />
                ) : (
                  <>
                    {/* Contextual Client Selector (Modal Trigger) */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white p-6 md:p-8 rounded-[32px] border-2 border-slate-100 shadow-sm mb-12">
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center overflow-hidden shadow-inner shrink-0">
                          {clients.find(c => c.id === activeClientId)?.logo ? (
                            <img src={clients.find(c => c.id === activeClientId)?.logo} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <Users size={24} className="text-[#2563EB]" />
                          )}
                        </div>
                        <div className="overflow-hidden">
                          <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-1">Campaña Estratégica Activa</p>
                          <h4 className="text-lg md:text-xl font-black text-[#0F172A] uppercase italic leading-none truncate">{clients.find(c => c.id === activeClientId)?.name || 'Sin Selección'}</h4>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                        <button 
                          onClick={() => {
                            const nextSprintNum = sprints.length + 1;
                            const newSprintId = `sprint_${activeClientId}_${Date.now()}`;
                            const newSprint: CalendarSprint = {
                              id: newSprintId,
                              name: `Sprint ${nextSprintNum}: Nuevo Objetivo`,
                              goal: 'Definir objetivo estratégico',
                              weeks: [
                                { weekNumber: (nextSprintNum * 2) - 1, contents: [] },
                                { weekNumber: (nextSprintNum * 2), contents: [] }
                              ]
                            };
                            syncCampaignSprints([...sprints, newSprint]);
                          }}
                          className="flex-1 sm:flex-none justify-center bg-[#0F172A] text-white px-8 py-4 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] hover:scale-105 transition-all flex items-center gap-2 shadow-xl shadow-slate-200"
                        >
                          <Plus size={14} />
                          Nuevo Sprint
                        </button>
                        <button 
                          onClick={() => setIsReorderingSprints(true)}
                          className="flex-1 sm:flex-none justify-center bg-blue-600 text-white px-8 py-4 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] hover:scale-105 transition-all flex items-center gap-2 shadow-xl shadow-blue-200"
                        >
                          <ListTree size={14} />
                          Reordenar Sprints
                        </button>
                      </div>
                    </div>

                    {/* Buscador de Contenidos por Título */}
                    <div className="bg-white p-6 md:p-8 rounded-[32px] border-2 border-slate-100 shadow-sm mb-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="flex-1">
                        <p className="text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em] mb-1">Filtrar Calendario</p>
                        <h4 className="text-lg md:text-xl font-black text-[#0F172A] uppercase italic leading-none">Buscar por Título</h4>
                        <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider font-bold">Encuentra piezas de contenido y sprints en tiempo real</p>
                      </div>
                      <div className="relative flex-1 max-w-xl w-full">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                          type="text"
                          placeholder="ESCRIBE EL TÍTULO DEL CONTENIDO..."
                          value={calendarSearchQuery}
                          onChange={(e) => setCalendarSearchQuery(e.target.value)}
                          className="w-full bg-slate-50 hover:bg-slate-100/50 border-2 border-slate-100 focus:border-blue-500 rounded-2xl pl-12 pr-10 py-3.5 text-xs font-black uppercase text-[#0F172A] placeholder-slate-400 focus:outline-none transition-all duration-300"
                        />
                        {calendarSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setCalendarSearchQuery('')}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 font-extrabold text-sm transition-colors"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-16">
                  {visibleSprints.map((sprint, sIndex) => {
                    const isCollapsed = collapsedSprints.includes(sprint.id);
                    const toggleCollapse = () => {
                      if (isCollapsed) {
                        setCollapsedSprints(collapsedSprints.filter(id => id !== sprint.id));
                      } else {
                        setCollapsedSprints([...collapsedSprints, sprint.id]);
                      }
                    };

                    return (
                    <div key={sprint.id} id={sprint.id} className="relative group/sprint">
                      <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-4 flex-1">
                          <button 
                            onClick={toggleCollapse}
                            className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-lg hover:scale-110 transition-transform shadow-lg shadow-slate-200 cursor-pointer ${isCollapsed ? 'bg-blue-600' : 'bg-[#0F172A]'}`}
                            title={isCollapsed ? "Expandir Sprint" : "Comprimir Sprint"}
                          >
                            {isCollapsed ? <ChevronDown size={20} /> : sIndex + 1}
                          </button>
                          <div className="flex-1">
                            {editingSprintId === sprint.id ? (
                              <input 
                                autoFocus
                                value={tempSprintName}
                                onChange={(e) => setTempSprintName(e.target.value)}
                                onBlur={() => {
                                  if (tempSprintName.trim()) {
                                    updateSprintField(sprint.id, 'name', tempSprintName);
                                  }
                                  setEditingSprintId(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    if (tempSprintName.trim()) {
                                      updateSprintField(sprint.id, 'name', tempSprintName);
                                    }
                                    setEditingSprintId(null);
                                  }
                                  if (e.key === 'Escape') setEditingSprintId(null);
                                }}
                                className="text-lg font-bold text-[#0F172A] bg-[#F1F5F9] border-none outline-none rounded px-2 py-1 w-full mb-1"
                              />
                            ) : (
                              <h4 
                                className="text-lg font-bold text-[#0F172A] cursor-pointer hover:text-[#2563EB] transition-colors flex items-center gap-2 group/title"
                                onClick={() => {
                                  if (isDirector || currentUser.role === 'cm') {
                                    setEditingSprintId(sprint.id);
                                    setTempSprintName(sprint.name);
                                  }
                                }}
                              >
                                {sprint.name}
                                { (isDirector || currentUser.role === 'cm') && <Palette size={14} className="opacity-0 group-hover/title:opacity-100 transition-opacity" />}
                              </h4>
                            )}

                            <div className="flex flex-col gap-2 mt-1">
                              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                                {editingSprintGoalId === sprint.id ? (
                                  <input 
                                    autoFocus
                                    value={tempSprintGoal}
                                    onChange={(e) => setTempSprintGoal(e.target.value)}
                                    onBlur={() => {
                                      if (tempSprintGoal.trim()) {
                                        updateSprintField(sprint.id, 'goal', tempSprintGoal);
                                      }
                                      setEditingSprintGoalId(null);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        if (tempSprintGoal.trim()) {
                                          updateSprintField(sprint.id, 'goal', tempSprintGoal);
                                        }
                                        setEditingSprintGoalId(null);
                                      }
                                      if (e.key === 'Escape') setEditingSprintGoalId(null);
                                    }}
                                    className="text-xs font-semibold text-blue-600 bg-blue-50 border-none outline-none rounded px-2 w-full max-w-md uppercase tracking-widest py-1"
                                  />
                                ) : (
                                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                                    <p 
                                      className="text-xs font-semibold text-blue-600 uppercase tracking-widest cursor-pointer hover:text-[#0F172A] transition-colors flex items-center gap-2 group/goal"
                                      onClick={() => {
                                        if (isAdmin) {
                                          setEditingSprintGoalId(sprint.id);
                                          setTempSprintGoal(sprint.goal);
                                        }
                                      }}
                                    >
                                      Objetivo: {sprint.goal}
                                      { (isDirector || currentUser.role === 'cm') && <Palette size={12} className="opacity-0 group-hover/goal:opacity-100 transition-opacity" />}
                                    </p>
                                    
                                    <div className="flex items-center gap-3">
                                      <div className={`flex items-center gap-1.5 p-1 px-2.5 rounded-xl border transition-colors ${(isDirector || currentUser.role === 'cm') ? 'bg-slate-100/80 border-slate-200/50 hover:bg-slate-100' : 'bg-slate-50/50 border-slate-200/30'}`}>
                                        <Calendar size={10} className="text-slate-400" />
                                        <div className="flex items-center gap-1">
                                          {(isDirector || currentUser.role === 'cm') ? (
                                            <>
                                              <input 
                                                type="date"
                                                value={sprint.startDate || ''}
                                                onChange={(e) => updateSprintField(sprint.id, 'startDate', e.target.value)}
                                                className="text-[9px] font-bold text-slate-600 bg-transparent border-none outline-none w-20 p-0 cursor-pointer"
                                              />
                                              <span className="text-[9px] font-bold text-slate-400">→</span>
                                              <input 
                                                type="date"
                                                value={sprint.endDate || ''}
                                                onChange={(e) => updateSprintField(sprint.id, 'endDate', e.target.value)}
                                                className="text-[9px] font-bold text-slate-600 bg-transparent border-none outline-none w-20 p-0 cursor-pointer"
                                              />
                                            </>
                                          ) : (
                                            <span className="text-[9px] font-bold text-slate-500">{sprint.startDate || 'S/D'} → {sprint.endDate || 'S/D'}</span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        {(() => {
                                          const countdownValue = getCountdown(sprint.endDate, sprint.status as any);
                                          if (!countdownValue) return null;
                                          return (
                                            <div className={`flex items-center gap-1 px-3 py-1 rounded-full border w-fit ${
                                              countdownValue === 'Vencido' ? 'bg-red-50 text-red-600 border-red-100' : 
                                              countdownValue === 'Hoy' || countdownValue === 'Mañana' ? 'bg-amber-50 text-amber-600 border-amber-100' :
                                              'bg-emerald-50 text-emerald-600 border-emerald-100'
                                            }`}>
                                              <Clock size={10} />
                                              <span className="text-[9px] font-black uppercase tracking-wider">
                                                {countdownValue === 'Vencido' ? 'Sprint Vencido' : `Días restantes: ${countdownValue.replace('Faltan ', '')}`}
                                              </span>
                                            </div>
                                          );
                                        })()}
                                        <select
                                          value={sprint.status || 'En Progreso'}
                                          onChange={(e) => updateSprintField(sprint.id, 'status', e.target.value)}
                                          disabled={!(isAdmin || isDirector || currentUser.role === 'cm')}
                                          className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border outline-none cursor-pointer appearance-none text-center ${
                                            sprint.status === 'Completado' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                                          }`}
                                        >
                                          <option value="En Progreso">En Progreso</option>
                                          <option value="Completado">Completado</option>
                                        </select>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                        
                        {(isDirector || currentUser.role === 'cm') && (
                          <button 
                            onClick={() => setDeleteSprintConfirmation(sprint.id)}
                            className="p-3 text-[#94A3B8] hover:text-red-500 transition-all rounded-xl hover:bg-red-50 opacity-0 group-hover:opacity-100"
                            title="Eliminar Sprint"
                          >
                            <Trash2 size={20} />
                          </button>
                        )}
                      </div>

                      <AnimatePresence>
                        {!isCollapsed && (
                          <motion.div 
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="mb-8">
                              <StoryProposalSection 
                                stories={sprint.storyProposals}
                                status={sprint.storiesStatus}
                                isAdmin={isAdmin}
                                isClient={isClient}
                                isDesigner={isDesigner}
                                isPublisher={isPublisher}
                                onUpdateStories={(stories, status) => updateStoriesForSprint(sprint.id, stories, status)}
                              />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                              {sprint.weeks.map((week) => (
                                <DroppableWeek 
                                  key={week.weekNumber} 
                                  id={`week-${sprint.id}-${week.weekNumber}`}
                                  className="bg-white rounded-2xl border border-[#E2E8F0] p-6 table-shadow group hover:border-[#2563EB] transition-all"
                                >
                            <div className="flex items-center justify-between mb-6">
                              <span className="text-sm font-bold text-[#0F172A]">Semana {week.weekNumber}</span>
                              <span className="text-[10px] font-bold text-[#64748B] uppercase bg-[#F8FAFC] px-2 py-1 rounded">
                                {week.contents.length} Piezas
                              </span>
                            </div>

                            <div className="space-y-3">
                              
                              <div className="pt-4 space-y-3">
                                <SortableContext items={week.contents.map(c => c.id)} strategy={verticalListSortingStrategy}>
                                  {week.contents.map((content) => (
                                    <DraggableContent 
                                      key={content.id}
                                      id={content.id}
                                      content={content}
                                      isAdmin={isEditor || isDesigner || isPublisher || isClient}
                                      onUpdateStatus={(newStatus) => updateContentField(content.id, 'status', newStatus)}
                                      onClick={() => setSelectedContent(content)}
                                      viewType="calendar"
                                      onDelete={(e) => {
                                        e.stopPropagation();
                                        setDeleteConfirmation({ sprintId: sprint.id, weekNumber: week.weekNumber, contentId: content.id });
                                      }}
                                    />
                                  ))}
                                </SortableContext>

                                {week.contents.length < 7 && (
                                  <button 
                                    onClick={() => setAddingToWeek({ sprintId: sprint.id, weekNumber: week.weekNumber })}
                                    className="w-full py-3 border-2 border-dashed border-[#E2E8F0] rounded-xl flex items-center justify-center gap-2 text-[#64748B] hover:border-[#2563EB] hover:text-[#2563EB] hover:bg-blue-50/30 transition-all text-xs font-bold"
                                  >
                                    <Plus size={14} />
                                    Agregar Contenido ({week.contents.length}/7)
                                  </button>
                                )}
                              </div>
                            </div>
                          </DroppableWeek>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
            })}
          </div>
        </>
      )}
    </motion.div>
  )}

  <AnimatePresence>
    {isReorderingSprints && (
      <div className="fixed inset-0 z-[70] bg-[#0F172A]/80 backdrop-blur-md flex items-center justify-center p-6">
        <motion.div 
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0 }}
          className="bg-white w-full max-w-2xl rounded-[40px] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-8 border-b border-slate-100 flex items-center justify-between shrink-0">
            <div>
              <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none mb-1">Organizar Estrategia</h3>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Reordena o gestiona los sprints de la campaña</p>
            </div>
            <button onClick={() => setIsReorderingSprints(false)} className="p-3 bg-slate-100 rounded-full hover:bg-slate-200 transition-all">
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleSprintDragEnd}
            >
              <SortableContext
                items={visibleSprints.map(s => s.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-4">
                  {visibleSprints.map((sprint) => (
                    <SortableSprintCard 
                      key={sprint.id}
                      sprint={sprint}
                      onView={() => {
                        setIsReorderingSprints(false);
                        setCollapsedSprints(collapsedSprints.filter(id => id !== sprint.id));
                        setTimeout(() => {
                          const element = document.getElementById(sprint.id);
                          if (element) {
                            element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }
                        }, 100);
                      }}
                      onDelete={() => setDeleteSprintConfirmation(sprint.id)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        </motion.div>
      </div>
    )}
  </AnimatePresence>

            {/* PUBLISHER VIEW (Updated to Sprint Format) */}
                 {activeTab === 'publicador' && (
               <motion.div 
                 initial={{ opacity: 0, y: 10 }}
                 animate={{ opacity: 1, y: 0 }}
                 className="space-y-10 pb-20"
               >
                 <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-12">
                   <div>
                     <h3 className="text-xl font-bold text-[#0F172A] italic uppercase">Panel de Publicación (CM)</h3>
                     <p className="text-sm text-[#64748B]">Contenido aprobado listo para ser distribuido.</p>
                   </div>
                   <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-2xl border border-slate-200">
                     <button 
                       onClick={() => setPublisherViewMode('list')}
                       className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${publisherViewMode === 'list' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                     >
                       <Layers size={14} /> Lista
                     </button>
                     <button 
                       onClick={() => setPublisherViewMode('calendar')}
                       className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${publisherViewMode === 'calendar' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                     >
                       <Calendar size={14} /> Calendario
                     </button>
                   </div>
                 </div>

                 {publisherViewMode === 'calendar' ? (
                   <ContentCalendar 
                     sprints={visibleSprints}
                     onOpenContent={(content) => {
                       setSelectedContent(content);
                     }}
                     onUpdateContentDate={handleUpdateContentDate}
                     view="publicador"
                   />
                 ) : (
                  <div className="space-y-12">
                    {visibleSprints.map((sprint, sIdx) => {
                      const isCollapsed = collapsedSprints.includes(sprint.id);
                      const toggleCollapse = () => {
                        if (isCollapsed) {
                          setCollapsedSprints(collapsedSprints.filter(id => id !== sprint.id));
                        } else {
                          setCollapsedSprints([...collapsedSprints, sprint.id]);
                        }
                      };

                      return (
                      <div key={sprint.id}>
                        <div className="flex items-center gap-4 mb-6">
                           <button 
                             onClick={toggleCollapse}
                             className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-xs hover:scale-110 transition-transform shadow-lg shadow-slate-200 cursor-pointer shrink-0 ${isCollapsed ? 'bg-blue-600' : 'bg-[#0F172A]'}`}
                             title={isCollapsed ? "Expandir Sprint" : "Comprimir Sprint"}
                           >
                             {isCollapsed ? <ChevronDown size={16} /> : sIdx + 1}
                           </button>
                           <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest leading-none">{sprint.name}</h4>
                        </div>
                        
                        <AnimatePresence>
                          {!isCollapsed && (
                            <motion.div 
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="overflow-hidden"
                            >
                              <div className="mb-8">
                                <StoryProposalSection 
                                  stories={sprint.storyProposals}
                                  status={sprint.storiesStatus}
                                  isAdmin={false}
                                  isClient={false}
                                  isDesigner={false}
                                  isPublisher={true}
                                  onUpdateStories={(stories, status) => updateStoriesForSprint(sprint.id, stories, status)}
                                />
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-12">
                                {sprint.weeks.map(week => (
                                  <div key={week.weekNumber} className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
                              <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">Semana {week.weekNumber}</h5>
                              
                              <div className="space-y-3 mt-6">
                                <SortableContext items={week.contents.map(c => c.id)} strategy={verticalListSortingStrategy}>
                                  {week.contents.filter(c => c.status === 'Aprobado' || c.status === 'Publicado').map(content => (
                                    <DraggableContent 
                                      key={content.id}
                                      id={content.id}
                                      content={content}
                                      isAdmin={isDirector || currentUser.role === 'cm'}
                                      onClick={() => setSelectedContent(content)}
                                      viewType="publicador"
                                      onUpdateStatus={(newStatus) => updateContentField(content.id, 'status', newStatus)}
                                      onDelete={() => {}}
                                    />
                                  ))}
                                </SortableContext>
                              </div>
                            </div>
                           ))}
                               </div>
                             </motion.div>
                           )}
                         </AnimatePresence>
                       </div>
                     )})}
                  </div>
                 )}
               </motion.div>
             )}

            {isProductionView && activeTab !== 'filmmaker' && activeTab !== 'publicador' && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-8 pb-10"
              >
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-6">
                  <div>
                    <h3 className="text-xl md:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Cola de Producción {activeTab === 'diseno' ? 'Diseño' : 'Edición'}</h3>
                    <p className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mt-1 italic">Instrucciones y entregas para el equipo de {activeTab === 'diseno' ? 'diseño de arte' : 'edición de video'}.</p>
                  </div>
                  <div className="flex items-center gap-2 bg-[#F1F5F9] p-1 rounded-2xl border border-[#E2E8F0] shrink-0">
                    <button 
                      onClick={() => setProductionViewMode('list')}
                      className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${productionViewMode === 'list' ? 'bg-[#0F172A] text-white shadow-lg' : 'text-[#64748B] hover:bg-white/50'}`}
                    >
                      Lista
                    </button>
                    <button 
                      onClick={() => setProductionViewMode('kanban')}
                      className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${productionViewMode === 'kanban' ? 'bg-[#0F172A] text-white shadow-lg' : 'text-[#64748B] hover:bg-white/50'}`}
                    >
                      Kanban
                    </button>
                  </div>
                </div>

                {/* Status Filter UI */}
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mr-2 py-2">Estado:</span>
                    {['all', 'Pendiente', 'Crudo', 'En Edición', 'Revisar', 'Modificando', 'Aprobado', 'Publicado'].map(status => (
                      <button
                        key={status}
                        onClick={() => setProductionStatusFilter(status)}
                        className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${
                          productionStatusFilter === status 
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm' 
                            : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-blue-300'
                        }`}
                      >
                        {status === 'all' ? 'Todos' : status}
                      </button>
                    ))}
                  </div>

                  {activeTab === 'diseno' && (
                    <div className="flex flex-wrap items-center gap-2 ml-4">
                      <span className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mr-2 py-2">Formato:</span>
                      {['all', 'Reel', 'Carrusel'].map(format => (
                        <button
                          key={format}
                          onClick={() => setProductionFormatFilter(format)}
                          className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${
                            productionFormatFilter === format 
                              ? 'bg-purple-600 text-white border-purple-600 shadow-sm' 
                              : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-purple-300'
                          }`}
                        >
                          {format === 'all' ? 'Todos' : format}
                        </button>
                      ))}
                    </div>
                  )}

                  {activeTab === 'editor' && (
                    <div className="flex flex-wrap items-center gap-2 ml-4">
                      <span className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mr-2 py-2">Formato:</span>
                      {['all', 'Reel', 'YouTube'].map(format => (
                        <button
                          key={format}
                          onClick={() => setProductionFormatFilter(format)}
                          className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${
                            productionFormatFilter === format 
                              ? 'bg-purple-600 text-white border-purple-600 shadow-sm' 
                              : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-purple-300'
                          }`}
                        >
                          {format === 'all' ? 'Todos' : format}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Contextual Client Selector (Modal Trigger) */}
                {(() => {
                  const allContents = (visibleSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => (w?.contents || []).map(c => ({...c, sprintName: s?.name, weekNum: w?.weekNumber}))));
                  const filteredContents = allContents
                      .filter(c => {
                        // Directives and Publisher see all statuses in specialized portals
                        if (isAdmin || isDirector || isPublisher) return true;
                        
                        // For others, filter by productionStatusFilter or defaults
                        if (productionStatusFilter === 'Aprobado' || productionStatusFilter === 'Publicado') return true;
                        return c.status !== 'Aprobado' && c.status !== 'Publicado';
                      })
                      .filter(c => {
                        if (productionStatusFilter === 'all') return true;
                        if (productionStatusFilter === 'Revisar' && c.status === 'Review') return true;
                        return c.status === productionStatusFilter;
                      })
                      .filter(c => {
                        if (activeTab === 'diseno') {
                          if (productionFormatFilter !== 'all') return c.format === productionFormatFilter;
                          return c.format === 'Reel' || c.format === 'Carrusel' || c.format === 'Foto';
                        }
                        if (activeTab === 'editor') {
                          if (productionFormatFilter === 'Reel') return c.format === 'Reel' || c.format === 'TikTok';
                          if (productionFormatFilter === 'YouTube') return c.format === 'YouTube';
                          return c.format === 'Reel' || c.format === 'TikTok' || c.format === 'YouTube';
                        }
                        return true;
                      })


                  if (filteredContents.length === 0) {
                    return (
                      <div className="h-64 flex flex-col items-center justify-center bg-white border-2 border-dashed border-[#E2E8F0] rounded-3xl text-[#94A3B8] mt-4">
                        {activeTab === 'diseno' ? <Palette size={48} className="mb-4 opacity-20" /> : <ClipboardCheck size={48} className="mb-4 opacity-20" />}
                        <p className="font-semibold text-center italic">No hay piezas de {activeTab === 'diseno' ? 'Diseño' : 'Edición'} asignadas aún.</p>
                      </div>
                    );
                  }

                  if (productionViewMode === 'kanban') {
                    const filteredSprints = visibleSprints.map(s => ({
                      ...s,
                      weeks: s.weeks.map(w => ({
                        ...w,
                        contents: w.contents.filter(c => filteredContents.some(fc => fc.id === c.id))
                      }))
                    }));

                    return (
                      <div className="grid grid-cols-1 gap-12 mt-4">
                        {filteredSprints.map((sprint, sIdx) => {
                          const hasPieces = sprint.weeks.some(w => w.contents.length > 0);
                          if (!hasPieces && (productionStatusFilter !== 'all' || productionFormatFilter !== 'all')) return null;

                          const isCollapsed = collapsedSprints.includes(sprint.id);
                          const toggleCollapse = () => {
                            if (isCollapsed) {
                              setCollapsedSprints(collapsedSprints.filter(id => id !== sprint.id));
                            } else {
                              setCollapsedSprints([...collapsedSprints, sprint.id]);
                            }
                          };

                          return (
                            <div key={sprint.id} className="relative group/sprint">
                              <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-4 flex-1">
                                  <button 
                                    onClick={toggleCollapse}
                                    className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-lg hover:scale-110 transition-transform shadow-lg shadow-slate-200 cursor-pointer ${isCollapsed ? 'bg-blue-600' : 'bg-[#0F172A]'}`}
                                    title={isCollapsed ? "Expandir Sprint" : "Comprimir Sprint"}
                                  >
                                    {isCollapsed ? <ChevronDown size={20} /> : sIdx + 1}
                                  </button>
                                  <div className="flex-1">
                                    <h4 className="text-lg font-bold text-[#0F172A]">
                                      {sprint.name}
                                    </h4>
                                    <div className="flex flex-col gap-2 mt-1">
                                      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                                        <p className="text-xs font-semibold text-blue-600 uppercase tracking-widest">
                                          Objetivo: {sprint.goal}
                                        </p>
                                        {sprint.startDate && sprint.endDate && (
                                          <div className="flex items-center gap-1.5 p-1 px-2.5 rounded-xl border bg-slate-50/50 border-slate-200/30">
                                            <Calendar size={10} className="text-slate-400" />
                                            <span className="text-[9px] font-bold text-slate-500">{sprint.startDate} → {sprint.endDate}</span>
                                          </div>
                                        )}
                                        {sprint.status && (
                                          <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border ${
                                            sprint.status === 'Completado' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                                          }`}>
                                            {sprint.status}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>

                               <AnimatePresence>
                                 {!isCollapsed && (
                                   <motion.div 
                                     initial={{ height: 0, opacity: 0 }}
                                     animate={{ height: 'auto', opacity: 1 }}
                                     exit={{ height: 0, opacity: 0 }}
                                     className="overflow-hidden"
                                   >
                                     <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                                {sprint.weeks.map((week) => (
                                  <div 
                                    key={week.weekNumber}
                                    className="bg-white rounded-[32px] border border-slate-100 p-6 shadow-sm hover:border-[#2563EB] transition-all"
                                  >
                                    <div className="flex items-center justify-between mb-6">
                                      <span className="text-sm font-bold text-[#0F172A]">Semana {week.weekNumber}</span>
                                      <span className="text-[10px] font-bold text-[#64748B] uppercase bg-[#F8FAFC] px-2 py-1 rounded">
                                        {week.contents.length} Piezas
                                      </span>
                                    </div>

                                    <div className="space-y-3">
                                      {week.contents.map((content) => (
                                        <div 
                                          key={content.id}
                                          onClick={() => {
                                            setSelectedContent(content);
                                            setIsFeedbackModalOpen(true);
                                          }}
                                          className="flex items-center justify-between p-4 rounded-2xl bg-[#F8FAFC] border border-[#F1F5F9] hover:bg-white hover:border-[#2563EB] hover:shadow-md transition-all cursor-pointer group"
                                        >
                                          <div className="flex items-center gap-3 min-w-0 flex-1">
                                            <div className={`w-10 h-10 flex-shrink-0 rounded-2xl flex items-center justify-center font-black text-xs text-white ${
                                              content.format === 'Reel' || content.format === 'TikTok' ? 'bg-gradient-to-br from-purple-500 to-indigo-600' : 
                                              content.format === 'YouTube' ? 'bg-gradient-to-br from-rose-500 to-red-600' :
                                              content.format === 'Carrusel' ? 'bg-gradient-to-br from-blue-500 to-blue-700' : 'bg-slate-500'
                                            }`}>
                                              {content.format === 'YouTube' ? 'YT' : content.format[0]}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                              <p className="text-sm font-extrabold text-[#1E293B] truncate leading-tight group-hover:text-blue-600 transition-colors">{content.title}</p>
                                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                <span className="text-[8px] text-[#64748B] font-black uppercase tracking-widest">{content.format}</span>
                                                <span className="text-[8px] text-[#64748B] opacity-50">•</span>
                                                <span className={`text-[8px] px-2 py-0.5 rounded-full text-[8px] font-black uppercase ${getStatusColor(content.status)}`}>
                                                  {content.status}
                                                </span>
                                              </div>
                                            </div>
                                          </div>

                                          <div className="text-right flex flex-col items-end gap-1 ml-4 shrink-0">
                                            {(() => {
                                              const countdownValue = getCountdown(content.publishDate, content.status);
                                              if (!countdownValue) return null;
                                              return (
                                                <span className={`text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${
                                                  countdownValue === 'Vencido' ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-slate-100 text-[#64748B]'
                                                }`}>
                                                  {countdownValue === 'Vencido' ? 'Vencido' : countdownValue.replace('Faltan ', '').replace('días', 'd').replace('día', 'd')}
                                                </span>
                                              );
                                            })()}
                                          </div>
                                        </div>
                                      ))}

                                      {week.contents.length === 0 && (
                                        <div className="py-8 text-center text-xs text-slate-400 italic bg-slate-50/50 rounded-2xl border border-dashed border-slate-100/50">
                                          Sin piezas para mostrar
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))}
                                     </div>
                                   </motion.div>
                                 )}
                               </AnimatePresence>
                             </div>
                           );
                        })}
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 gap-6 mt-4">
                      {filteredContents.map((content) => (
                        <div 
                          key={content.id}
                          onClick={() => setSelectedContent(content)}
                          className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-6 hover:border-[#2563EB] transition-all cursor-pointer group shadow-sm"
                        >
                          <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
                            <div className={`w-16 h-16 rounded-[24px] flex items-center justify-center font-black text-lg text-white shadow-lg shrink-0 ${
                              content.format === 'Reel' ? 'bg-gradient-to-br from-purple-500 to-indigo-600 shadow-purple-100' : 
                              content.format === 'YouTube' ? 'bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-100' :
                              content.format === 'Carrusel' ? 'bg-gradient-to-br from-blue-500 to-blue-700 shadow-blue-100' : 'bg-slate-500 shadow-slate-100'
                            }`}>
                              {content.format === 'YouTube' ? 'YT' : content.format[0]}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 mb-3">
                                <h4 className="font-black text-xl text-[#0F172A] italic uppercase tracking-tighter leading-none">{content.title} {isDesigner && content.format === 'Reel' && <span className="text-[10px] text-[#2563EB] bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100 font-black uppercase whitespace-nowrap">Portada Requerida</span>}</h4>
                                <span className={`text-[10px] px-3 py-1 rounded-full font-black uppercase tracking-widest shadow-sm ${getStatusColor(content.status)}`}>
                                  {content.status === 'Review' ? 'Revisar' : content.status}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 text-[10px] font-black uppercase tracking-widest text-[#64748B]">
                                <span className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-100"><Layers size={14} className="text-slate-400" /> {content.sprintName}</span>
                                {(() => {
                                  const countdown = getCountdown(content.deliveryDate, content.status);
                                  return (
                                    <span className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border ${countdown === 'Vencido' ? 'bg-red-50 text-red-600 border-red-100' : 'bg-blue-50 text-[#2563EB] border-blue-100'}`}>
                                      <Clock size={14} /> {countdown ? `${countdown.replace('Faltan ', '').replace(' días', 'd').replace(' día', 'd')}` : `---`}
                                    </span>
                                  );
                                })()}
                                <span className="bg-[#0F172A] text-white px-2.5 py-1.5 rounded-xl border border-slate-100">{content.format}</span>
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-6 border-t sm:border-t-0 pt-4 sm:pt-0">
                            <div className="text-center md:text-right md:mr-4">
                              <p className="text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-1 italic">Instrucciones</p>
                              <p className={`text-xs font-black uppercase ${content.descriptionCopy ? 'text-[#0F172A]' : 'text-amber-600'} italic`}>
                                {(() => {
                                  if (content.status === 'Pendiente') return 'Esperando los crudos';
                                  if (content.status === 'Revisar') return 'Esperando revisión cliente';
                                  if (content.status === 'Modificando') return 'Esperando terminar cambios';
                                  if (content.status === 'En Edición') return 'En edición de video';
                                  if (content.status === 'Review') return 'En revisión interna';
                                  if (content.status === 'Aprobado') return 'Listo para publicar';
                                  if (content.status === 'Publicado') return 'Publicado';
                                  if (content.status === 'Crudo') return 'Crudos cargados';
                                  if (content.status === 'Hecho') return 'Finalizado';
                                  return content.descriptionCopy ? 'Listas para Acción' : 'Pendientes Admin';
                                })()}
                              </p>
                            </div>
                            {isPublisher ? (
                              content.status === 'Aprobado' || content.status === 'Publicado' ? (
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    markAsPublished(content.id);
                                  }}
                                  disabled={content.status === 'Publicado'}
                                  className={`px-8 py-4 rounded-[20px] text-[10px] font-black uppercase tracking-widest transition-all shadow-xl shadow-slate-100 italic ${
                                    content.status === 'Publicado' ? 'bg-emerald-500 text-white' : 'bg-[#0F172A] text-white hover:bg-blue-600'
                                  }`}
                                >
                                  {content.status === 'Publicado' ? 'PUBLICADO' : 'PUBLICAR AHORA'}
                                </button>
                              ) : (
                                <div className="flex flex-col items-stretch">
                                  {(() => {
                                    const pubDate = content.publishDate ? new Date(content.publishDate + 'T12:00:00') : new Date();
                                    const daysSincePub = Math.floor((new Date().getTime() - pubDate.getTime()) / (1000 * 3600 * 24));
                                    const canSubmitStats = daysSincePub >= 10;
                                    return (
                                      <button 
                                        disabled={!canSubmitStats}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedContent(content);
                                        }}
                                        className={`px-8 py-4 rounded-[20px] text-[10px] font-black uppercase tracking-widest transition-all italic ${
                                          canSubmitStats 
                                            ? 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-xl shadow-emerald-100' 
                                            : 'bg-emerald-50 text-emerald-600 border border-emerald-100 cursor-not-allowed'
                                        }`}
                                      >
                                        {canSubmitStats ? 'SUBIR MÉTRICAS' : `PUBLICADO (${10 - daysSincePub}D P/ MÉTRICAS)`}
                                      </button>
                                    );
                                  })()}
                                </div>
                              )
                            ) : (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedContent(content);
                                }}
                                className="bg-[#0F172A] text-white px-8 py-4 rounded-[20px] text-[10px] font-black uppercase tracking-widest hover:bg-[#2563EB] transition-all shadow-xl shadow-slate-900/10 italic"
                              >
                                CARGAR AVANCE
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </motion.div>
            )}

            {activeTab === 'cliente' && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="pb-20"
              >
                {/* 1. HERO SECTION - ATMOSPHERIC (Recipe 7 influence) */}
                <div className="relative h-[240px] rounded-[32px] overflow-hidden mb-10 bg-[#0F172A] flex items-center px-12 group shadow-2xl">
                  <div className="absolute inset-0 opacity-40">
                    <div className="absolute inset-0 bg-gradient-to-r from-blue-600/30 to-purple-600/30 blur-2xl transform scale-150 rotate-12" />
                    <div className="absolute top-0 right-0 w-64 h-64 bg-blue-400/20 rounded-full blur-3xl animate-pulse" />
                  </div>
                  
                  <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between w-full gap-6">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="px-2 py-1 bg-blue-500/20 border border-blue-400/30 rounded text-[10px] font-bold text-blue-300 uppercase tracking-[0.2em]">Campaña Activa</span>
                        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      </div>
                      <h2 className="text-4xl md:text-5xl font-black text-white tracking-tighter leading-none italic uppercase flex items-center gap-4">
                        {clients.find(c => c.id === activeClientId)?.name || 'Tu Estrategia'}
                      </h2>
                      <p className="text-blue-100/60 font-medium max-w-md">Visualización maestra de contenido y aprobaciones en tiempo real.</p>
                    </div>
                    
                    <div className="flex gap-4">
                      <div className="bg-white/5 backdrop-blur-md border border-white/10 p-4 rounded-2xl min-w-[140px]">
                        <p className="text-[10px] font-bold text-blue-200/50 uppercase mb-1">Publicado</p>
                        <div className="flex items-end gap-1">
                          <span className="text-3xl font-black text-white leading-none">
                            {Math.round(((sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])).filter(c => c.status === 'Publicado').length / 
                             Math.max(1, (sprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])).length)) * 100)}%
                          </span>
                        </div>
                      </div>
                      <div className="bg-white/5 backdrop-blur-md border border-white/10 p-4 rounded-2xl min-w-[140px]">
                        <p className="text-[10px] font-bold text-blue-200/50 uppercase mb-1">Total Piezas</p>
                        <span className="text-3xl font-black text-white leading-none">
                          {(visibleSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])).length}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-12">
                  <div className="lg:col-span-12 space-y-12">
                    {visibleSprints.map((sprint, sprintIdx) => (
                      <div key={sprint.id} className="relative">
                        {/* SPRINT LARGE TRACKER */}
                        <div className="flex items-start gap-10">
                          <div className="hidden md:block pt-2">
                             <span className="text-8xl font-black text-[#E2E8F0] leading-none opacity-50 italic select-none">
                              {String(sprintIdx + 1).padStart(2, '0')}
                             </span>
                          </div>
                          
                          <div className="flex-1 space-y-8">
                            <div className="border-b-2 border-[#1E293B] pb-4 flex items-end justify-between">
                              <h3 className="text-2xl font-black text-[#1E293B] uppercase tracking-tight italic">{sprint.name}</h3>
                              <span className="text-xs font-bold text-[#64748B] mb-1">
                                {sprint.weeks.reduce((acc, w) => acc + w.contents.length, 0)} Piezas Totales
                              </span>
                            </div>

                            {sprint.storiesStatus === 'Sent' && (
                               <button 
                                onClick={() => setSelectedStorySprint(sprint.id)}
                                className="w-full p-5 bg-gradient-to-br from-pink-50 to-blue-50 border-2 border-pink-100 rounded-3xl hover:shadow-lg transition-all text-left flex items-center justify-between group mb-6"
                               >
                                 <div className="flex items-center gap-4">
                                   <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center text-pink-500 group-hover:scale-110 transition-transform">
                                     <Sparkles size={24} />
                                   </div>
                                   <div>
                                     <p className="text-[10px] font-black text-pink-600 uppercase tracking-[0.2em] mb-1 italic">NUEVA PROPUESTA</p>
                                     <h5 className="font-black text-[#0F172A] text-lg uppercase italic tracking-tighter">Pack de Historias</h5>
                                   </div>
                                 </div>
                                 <div className="flex flex-col items-end gap-1">
                                    <span className="text-[10px] font-black bg-blue-600 text-white px-2 py-0.5 rounded italic">REVISAR</span>
                                    <span className="text-[8px] font-bold text-slate-400">Estrategia del Sprint</span>
                                 </div>
                               </button>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              {sprint.weeks.map((week) => (
                                <div key={week.weekNumber} className="group">
                                  <div className="flex items-center gap-3 mb-4">
                                    <div className="text-[10px] font-black bg-[#1E293B] text-white px-2 py-0.5 rounded">W-{week.weekNumber}</div>
                                    <div className="h-px flex-1 bg-[#E2E8F0]" />
                                  </div>

                                  <div className="space-y-4">

                                    {week.contents.map((content) => (
                                      <div 
                                        key={content.id}
                                        onClick={() => setSelectedContent(content)}
                                        className={`p-5 rounded-3xl border-2 transition-all cursor-pointer relative overflow-hidden group shadow-sm hover:shadow-xl ${
                                          content.status === 'Aprobado' ? 'bg-white border-[#DCFCE7] hover:border-emerald-500' :
                                          (content.status === 'Review' || content.status === 'Revisar') ? 'bg-white border-[#2563EB] hover:bg-blue-50' :
                                          content.status === 'Modificando' ? 'bg-white border-amber-300 hover:bg-amber-50' :
                                          'bg-white border-[#F1F5F9] hover:border-[#E2E8F0]'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-4">
                                          <div className="flex items-center gap-4">
                                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black shadow-inner transform -rotate-3 transition-transform group-hover:rotate-0 ${
                                              content.format === 'Reel' ? 'bg-purple-600 text-white' : 
                                              content.format === 'Carrusel' ? 'bg-blue-600 text-white' : 'bg-[#1E293B] text-white'
                                            }`}>
                                              {content.format[0]}
                                            </div>
                                            <div>
                                              <p className="text-xs font-bold text-[#64748B] uppercase tracking-wide mb-1">{content.format}</p>
                                              <h5 className="font-black text-[#1E293B] leading-tight text-lg line-clamp-1">{content.title}</h5>
                                              {(() => {
                                                const pDate = content.publishDate ? new Date(content.publishDate + 'T12:00:00') : null;
                                                const formattedPDate = pDate && !isNaN(pDate.getTime()) ? `${String(pDate.getDate()).padStart(2, '0')}/${String(pDate.getMonth() + 1).padStart(2, '0')}` : null;
                                                if (!formattedPDate) return null;
                                                return (
                                                  <div className="flex flex-col gap-0.5 mt-1">
                                                    <p className="text-[10px] font-black uppercase tracking-widest text-purple-600">
                                                      🚀 {formattedPDate}
                                                    </p>
                                                  </div>
                                                );
                                              })()}
                                            </div>
                                          </div>
                                          <div className="flex flex-col items-end gap-2">
                                            <div className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest shadow-md ${getStatusColor(content.status)}`}>
                                              {content.status === 'Review' ? 'Revisar' : content.status}
                                            </div>
                                            {content.status === 'Review' && (
                                              <div className="hidden md:flex gap-1">
                                                <div className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-bounce" style={{ animationDelay: '0s' }} />
                                                <div className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-bounce" style={{ animationDelay: '0.1s' }} />
                                                <div className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-bounce" style={{ animationDelay: '0.2s' }} />
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'brand' && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="pb-20"
              >
                <div className="relative h-[200px] rounded-[32px] overflow-hidden mb-10 bg-[#0F172A] flex items-center px-12 group shadow-2xl">
                  <div className="absolute inset-0 opacity-40">
                    <div className="absolute inset-0 bg-gradient-to-r from-emerald-600/30 to-blue-600/30 blur-2xl transform scale-150 rotate-12" />
                  </div>
                  
                  <div className="relative z-10">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="px-2 py-1 bg-emerald-500/20 border border-emerald-400/30 rounded text-[10px] font-bold text-emerald-300 uppercase tracking-[0.2em]">Manual de Marca</span>
                      <Fingerprint size={16} className="text-emerald-400" />
                    </div>
                    <h2 className="text-4xl md:text-5xl font-black text-white tracking-tighter leading-none italic uppercase">
                      ADN de Marca
                    </h2>
                    <p className="text-emerald-100/60 font-medium max-w-md mt-2">Lineamientos, logos, colores y recursos visuales unificados.</p>
                  </div>
                </div>

                <BrandModule 
                  activeClientId={activeClientId || 'all'}
                  clients={clients}
                  activeQuarter={activeQuarter}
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
                onSelectTask={(task) => {
                  setSelectedTask(task);
                  setActiveTab('tasks');
                  if (task.clientId) setActiveClientId(task.clientId);
                  if (task.quarter) setActiveQuarter(task.quarter);
                }}
              />
            )}

            {isStats && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-8 pb-10"
              >
                {/* Overview Stat Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {(() => {
                    // Aggregated content across all campaigns for the client/quarter
                    const relevantCampaigns = (activeClientId === 'all' || !activeClientId)
                      ? allCampaigns.filter(c => c.quarter === activeQuarter)
                      : allCampaigns.filter(c => c.clientId === activeClientId && c.quarter === activeQuarter);

                    const totals = dailyPerformanceData.reduce((acc, d) => ({
                      views: acc.views + (d.views || 0),
                      reach: acc.reach + (d.reach || 0),
                      feedViews: acc.feedViews + (d.feedViews || 0),
                      feedReach: acc.feedReach + (d.feedReach || 0),
                      storiesViews: acc.storiesViews + (d.storiesViews || 0),
                      storiesReach: acc.storiesReach + (d.storiesReach || 0),
                      likes: acc.likes + (d.likes || 0),
                      shares: acc.shares + (d.shares || 0),
                      saves: acc.saves + (d.saves || 0),
                      follows: acc.follows + (d.follows || 0),
                    }), { views: 0, reach: 0, feedViews: 0, feedReach: 0, storiesViews: 0, storiesReach: 0, likes: 0, shares: 0, saves: 0, follows: 0 });
                    
                    const totalViews = totals.views;
                    const totalReach = totals.reach;
                    const totalLikes = totals.likes;
                    const totalShares = totals.shares;
                    const totalSaves = totals.saves;
                    const totalFollows = totals.follows;
                    const avgEr = totalViews > 0 ? ((totalLikes + totalShares + totalSaves) / totalViews * 100).toFixed(1) : '0';

                    return (
                      <>
                        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
                          <div className="absolute top-0 right-0 w-24 h-24 bg-blue-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
                          <div className="relative z-10">
                            <Eye size={20} className="text-blue-600 mb-4" />
                            <div className="flex justify-between items-end">
                              <div>
                                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Views Feed</p>
                                <h4 className="text-2xl font-black text-[#0F172A] italic tracking-tighter">{totals.feedViews.toLocaleString()}</h4>
                              </div>
                              <div className="text-right">
                                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Stories</p>
                                <h4 className="text-2xl font-black text-sky-500 italic tracking-tighter">{totals.storiesViews.toLocaleString()}</h4>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
                          <div className="absolute top-0 right-0 w-24 h-24 bg-slate-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
                          <div className="relative z-10">
                            <Activity size={20} className="text-slate-600 mb-4" />
                            <div className="flex justify-between items-end">
                              <div>
                                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Alcance Feed</p>
                                <h4 className="text-2xl font-black text-[#0F172A] italic tracking-tighter">{totals.feedReach.toLocaleString()}</h4>
                              </div>
                              <div className="text-right">
                                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Stories</p>
                                <h4 className="text-2xl font-black text-cyan-500 italic tracking-tighter">{totals.storiesReach.toLocaleString()}</h4>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
                          <div className="absolute top-0 right-0 w-24 h-24 bg-pink-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
                          <div className="relative z-10">
                            <Star size={20} className="text-pink-600 mb-4" />
                            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Likes Acumulados</p>
                            <h4 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">{totalLikes.toLocaleString()}</h4>
                          </div>
                        </div>
                        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
                          <div className="absolute top-0 right-0 w-24 h-24 bg-purple-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
                          <div className="relative z-10">
                            <Share2 size={20} className="text-purple-600 mb-4" />
                            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Compartidas</p>
                            <h4 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">{totalShares.toLocaleString()}</h4>
                          </div>
                        </div>
                        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
                          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
                          <div className="relative z-10">
                            <CheckCircle2 size={20} className="text-amber-600 mb-4" />
                            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Guardados</p>
                            <h4 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">{totalSaves.toLocaleString()}</h4>
                          </div>
                        </div>
                        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
                          <div className="absolute top-0 right-0 w-24 h-24 bg-teal-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
                          <div className="relative z-10">
                            <Users size={20} className="text-teal-600 mb-4" />
                            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Seguimientos</p>
                            <h4 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">{totalFollows.toLocaleString()}</h4>
                          </div>
                        </div>
                        <div className="bg-white p-6 rounded-[32px] border border-[#E2E8F0] shadow-sm relative overflow-hidden group">
                          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-50/50 rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
                          <div className="relative z-10">
                            <TrendingUp size={20} className="text-emerald-600 mb-4" />
                            <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest mb-1">Tasa de Engagement</p>
                            <h4 className="text-3xl font-black text-[#0F172A] italic tracking-tighter">{avgEr}%</h4>
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Performance Feed Section */}
                <FeedPerformanceSection 
                  data={dailyPerformanceData}
                  posts={(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])).filter(c => c.status === 'Publicado' || !!c.metrics)}
                  onOpenImport={() => setIsImportModalOpen(true)}
                />

                {/* Performance Stories Section */}
                <StoriesPerformanceSection 
                  data={dailyPerformanceData}
                  stories={(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.storyProposals || [])).filter(s => !!s.metrics)}
                  onOpenImport={() => setIsStoriesImportModalOpen(true)}
                />

                {/* Main Performance Chart - LIKES */}
                <div className="bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between mb-10">
                    <div>
                      <h4 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tighter">Engagement por Likes</h4>
                      <p className="text-sm text-[#64748B] font-medium">Crecimiento diario de reacciones positivas en el contenido.</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-pink-500" />
                        <span className="text-[10px] font-bold text-[#64748B] uppercase">Likes Acumulados</span>
                      </div>
                    </div>
                  </div>

                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart 
                        data={dailyPerformanceData}
                        margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="colorLikesGraph" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#EC4899" stopOpacity={0.1}/>
                            <stop offset="95%" stopColor="#EC4899" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                        <XAxis 
                          dataKey="name" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fontSize: 10, fontWeight: 700, fill: '#64748B' }}
                          dy={10}
                        />
                        <YAxis hide />
                        <Tooltip 
                          contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                          labelStyle={{ fontWeight: 800, color: '#1E293B', marginBottom: '4px' }}
                        />
                        <Area type="monotone" dataKey="likes" name="Likes" stroke="#EC4899" strokeWidth={3} fillOpacity={1} fill="url(#colorLikesGraph)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Content Rank Table */}
                <div className="bg-white rounded-[40px] border border-[#E2E8F0] shadow-sm overflow-hidden">
                  <div className="p-8 border-b border-[#F1F5F9] flex items-center justify-between">
                    <div>
                      <h4 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tighter">Ranking de Contenido</h4>
                      <p className="text-sm text-[#64748B] font-medium">Métricas individuales filtradas por mejor rendimiento.</p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-[#F8FAFC]">
                          <th className="px-8 py-4 text-left text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Contenido</th>
                          <th className="px-4 py-4 text-center text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Formato</th>
                          <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Views</th>
                          <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Likes</th>
                          <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Engagement</th>
                          <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Clicks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []))
                          .filter(c => c.status === 'Publicado' || !!c.metrics)
                          .sort((a, b) => (b.metrics?.views || 0) - (a.metrics?.views || 0))
                          .slice(0, isRankingExpanded ? undefined : 5)
                          .map((content) => (
                          <tr key={content.id} className="hover:bg-slate-50 transition-colors group cursor-pointer" onClick={() => setSelectedContent(content)}>
                            <td className="px-8 py-5">
                              <div className="flex items-center gap-3">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-white font-black text-[10px] shadow-sm transform group-hover:scale-110 transition-transform ${
                                  content.format === 'Reel' ? 'bg-purple-600' :
                                  content.format === 'Carrusel' ? 'bg-blue-600' : 'bg-[#1E293B]'
                                }`}>
                                  {content.format[0]}
                                </div>
                                <span className="text-sm font-black text-[#0F172A] uppercase tracking-tight">{content.title}</span>
                              </div>
                            </td>
                            <td className="px-4 py-5 text-center">
                              <span className="text-[10px] font-bold text-[#64748B] bg-[#F1F5F9] px-2 py-1 rounded-md uppercase">{content.format}</span>
                            </td>
                            <td className="px-4 py-5 text-right font-black text-sm text-[#0F172A] italic">
                              {(content.metrics?.views || 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-5 text-right font-bold text-sm text-[#64748B]">
                              {(content.metrics?.likes || 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-5 text-right">
                              <div className="flex flex-col items-end">
                                <span className="font-black text-emerald-600 text-sm italic">
                                  {(((content.metrics?.likes || 0) + (content.metrics?.shares || 0)) / Math.max(1, content.metrics?.views || 0) * 100).toFixed(1)}%
                                </span>
                                <span className="text-[9px] font-bold text-[#94A3B8] uppercase">Engagement</span>
                              </div>
                            </td>
                            <td className="px-4 py-5 text-right">
                              <div className="flex items-center justify-end gap-1 font-bold text-[#2563EB] text-sm">
                                {content.metrics?.clicks || 0} <MousePointerClick size={12} className="opacity-40" />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || [])).filter(c => c.status === 'Publicado' || !!c.metrics).length > 5 && (
                    <div className="p-4 bg-[#F8FAFC] border-t border-[#F1F5F9] text-center">
                      <button 
                        onClick={() => setIsRankingModalOpen(true)}
                        className="text-xs font-bold text-[#2563EB] uppercase tracking-widest hover:underline"
                      >
                        Ver Todo el Contenido
                      </button>
                    </div>
                  )}
                </div>

                {/* Stories Rank Table */}
                <div className="bg-white rounded-[40px] border border-[#E2E8F0] shadow-sm overflow-hidden">
                  <div className="p-8 border-b border-[#F1F5F9] flex items-center justify-between">
                    <div>
                      <h4 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tighter">Ranking de Historias</h4>
                      <p className="text-sm text-[#64748B] font-medium">Análisis de alcance y engagement en Stories.</p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-[#F8FAFC]">
                          <th className="px-8 py-4 text-left text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Historia</th>
                          <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Views</th>
                          <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Alcance</th>
                          <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">Respuestas</th>
                          <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">S. Taps</th>
                          <th className="px-4 py-4 text-right text-[10px] font-black text-[#64748B] uppercase tracking-[0.2em]">ER%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.storyProposals || []))
                          .filter(s => !!s.metrics)
                          .sort((a, b) => (b.metrics?.views || 0) - (a.metrics?.views || 0))
                          .slice(0, 5)
                          .map((story, i) => (
                          <tr key={story.id || i} className="hover:bg-slate-50 transition-colors group">
                            <td className="px-8 py-5">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-sky-600 flex items-center justify-center text-white font-black text-[10px] shadow-sm transform group-hover:scale-110 transition-transform">
                                  S
                                </div>
                                <div className="flex flex-col">
                                  <span className="text-sm font-black text-[#0F172A] uppercase tracking-tight line-clamp-1">{story.title || 'Historia'}</span>
                                  <span className="text-[8px] font-bold text-slate-400">{story.publishDate}</span>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-5 text-right font-black text-sm text-[#0F172A] italic">
                              {(story.metrics?.views || 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-5 text-right font-bold text-sm text-[#64748B]">
                              {(story.metrics?.reach || 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-5 text-right font-bold text-sm text-[#64748B]">
                              {(story.metrics?.comments || 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-5 text-right font-bold text-sm text-[#64748B]">
                              {(story.metrics?.stickerTaps || 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-5 text-right">
                              <span className="font-black text-sky-600 text-sm italic">
                                {(((story.metrics?.likes || 0) + (story.metrics?.comments || 0) + (story.metrics?.shares || 0) + (story.metrics?.clicks || 0)) / Math.max(1, story.metrics?.views || 0) * 100).toFixed(1)}%
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.storyProposals || [])).filter(s => !!s.metrics).length > 5 && (
                    <div className="p-4 bg-[#F8FAFC] border-t border-[#F1F5F9] text-center">
                      <button 
                        onClick={() => setIsStoriesRankingModalOpen(true)}
                        className="text-xs font-bold text-sky-600 uppercase tracking-widest hover:underline"
                      >
                        Ver Ranking de Historias Todo
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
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
                <PerformanceModal 
                  isOpen={isPerformanceModalOpen}
                  onClose={() => setIsPerformanceModalOpen(false)}
                  sprints={allClientSprints}
                  contents={(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []))}
                  activeQuarter={activeQuarter}
                  onOpenImport={() => setIsImportModalOpen(true)}
                />

                <StoriesRankingModal 
                  isOpen={isStoriesRankingModalOpen}
                  onClose={() => setIsStoriesRankingModalOpen(false)}
                  stories={(allClientSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.storyProposals || [])).filter(s => !!s.metrics)}
                />

                <StoriesPerformanceModal 
                  isOpen={isStoriesPerformanceModalOpen}
                  onClose={() => setIsStoriesPerformanceModalOpen(false)}
                  sprints={allClientSprints}
                  onOpenImport={() => setIsStoriesImportModalOpen(true)}
                  activeQuarter={activeQuarter}
                />

                <StoriesImportModal 
                  isOpen={isStoriesImportModalOpen}
                  onClose={() => setIsStoriesImportModalOpen(false)}
                  sprints={visibleSprints}
                  activeQuarter={activeQuarter}
                  onImport={async (importedData: AdCampaign[], dailyAggregates: AdPerformanceItem[]) => {
                    setIsImporting(true);
                    try {
                      // Logic now groups by week/sprint identified in the modal
                      const updatesByCampaign: Record<string, { sprints: CalendarSprint[], dailyMetrics: DailyPerformance[] }> = {};
                      
                      // Find the "main" campaign for this client/quarter to store global metrics
                      const mainCampaign = (activeClientId === 'all' || !activeClientId)
                        ? campaigns.find(c => true)
                        : campaigns.find(c => c.clientId === activeClientId);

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
                                const existingIndex = existingProposals.findIndex((sp: CalendarContent) => sp.publishDate === metrics.date);
                                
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

                <PerformanceImportModal 
                  isOpen={isImportModalOpen}
                  onClose={() => setIsImportModalOpen(false)}
                  posts={(visibleSprints || []).flatMap(s => (s?.weeks || []).flatMap(w => w?.contents || []))}
                  activeQuarter={activeQuarter}
                  onImport={async (importedData: AdCampaign[], dailyAggregates: AdPerformanceItem[]) => {
                    // importedData: { metrics: ImportedMetric, postId: string }[]
                    setIsImporting(true);
                    try {
                      // Group by campaign to avoid multiple updates on the same doc
                      const updatesByCampaign: Record<string, { sprints: CalendarSprint[], dailyMetrics: DailyPerformance[] }> = {};

                      // Find the "main" campaign for this client/quarter to store global metrics
                      const mainCampaign = (activeClientId === 'all' || !activeClientId)
                        ? campaigns.find(c => true)
                        : campaigns.find(c => c.clientId === activeClientId);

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
            </DndContext>
          </div>
        </main>
      </div>
    );
};

