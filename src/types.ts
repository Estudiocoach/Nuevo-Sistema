/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type InteractionType = 'storyView' | 'comment' | 'dm' | 'engagement' | 'phoneShare' | 'responded_welcome' | 'service_inquiry' | 'storyReaction' | string;

export interface Interaction {
  id: string;
  followerId: string;
  type: InteractionType;
  contentId?: string;
  timestamp: string;
  score: number;
}

export interface Follower {
  id: string;
  clientId: string;
  username: string;
  totalScore: number;
  lastInteractionDate: string;
  history: Interaction[];
}

export interface OrganicFollow {
  id: string;
  clientId: string;
  username: string;
  followDate: string;
  week: number;
  month: string;
  status: 'followed' | 'responded' | 'interacted' | 'converted';
  notes?: string;
  scoreBonusApplied?: boolean;
  isTrash?: boolean;
}

export type PropertyStatus = 'Por Ingresar' | 'Prelisting' | 'Producido' | 'Reservado' | 'Vendido' | 'Fuera de comercialización';
export type PropertyCategory = 'Tipo A+' | 'Tipo A' | 'Tipo B' | 'Tipo C';
export type CampaignStatus = 'Pendiente' | 'En Edición' | 'Review' | 'Aprobado' | 'Modificando' | 'Revisar' | 'Publicado' | 'Crudo' | 'Hecho';

export type Quarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export type Platform = 'TikTok' | 'Instagram' | 'Marketplace' | 'General' | 'Anuncios' | 'Facebook';

export interface PropertyMetric {
  id: string;
  month: string; // e.g., "Mayo 2024"
  interactions: number;
  clicks: number;
  saves: number;
  leads: number;
  views?: number;
  shares?: number;
  platform?: Platform;
  evidenceUrl?: string;
}

export interface PropertyLog {
  id: string;
  text: string;
  timestamp: string; // ISO string or formatted for display
  user: string;
  type?: 'comment' | 'action';
  contactId?: string;
  contactName?: string;
}

export interface MarketingChecklist {
  colocarCartel: boolean;
  produccionFotos: boolean;
  publicarPortales: boolean;
  marketplace: boolean;
  pautaPublicitaria: boolean;
  reportesQuincenales: boolean;
  featReportesDate?: string;
  reporteMensual1: boolean;
  reporteMensual2: boolean;
  reporteMensual3: boolean;
  featReporte1Date?: string;
  featReporte2Date?: string;
  featReporte3Date?: string;
}

export interface PropertyChecklist {
  historia: boolean;
  carrusel: boolean;
  catalogoWpp: boolean;
  videoHorizontal: boolean;
  expedienteDrive: boolean;
  // Deprecated fields kept for compatibility during migration if needed, but will be removed from UI
  paraColegas?: boolean;
  reel?: boolean;
  marketPlace?: boolean;
  anuncios?: boolean;
  foto?: boolean;
}

export interface PropertyMonthlyReport {
  monthNumber: number;
  monthLabel: string;
  ready: boolean;
  createdAt: string;
  views?: number;
  interactions?: number;
  clicks?: number;
  leads?: number;
  notes?: string;
  metricId?: string;
}

export interface PropertyChangeEvent {
  id: string;
  type: 'baja' | 'renovacion' | 'fuera_comercializacion' | 'reactivacion' | 'informe' | 'vendido' | 'reservado';
  title: string;
  description: string;
  timestamp: string;
  user: string;
}

export interface Property {
  id: string;
  name: string;
  category: PropertyCategory;
  status: PropertyStatus;
  loadingDate: string; // Fecha de Carga
  exclusivityDays: number; // Días totales de exclusividad
  exclusivityEndDate?: string; // Fecha real exacta de cierre/vencimiento (YYYY-MM-DD)
  checklist: PropertyChecklist;
  marketingChecklist?: MarketingChecklist;
  checklistLinks?: Record<string, string>;
  expedienteLink?: string;
  metrics: PropertyMetric[];
  logs: PropertyLog[];
  lastUpdated: string;
  documents?: DocumentRef[];
  clientId: string;
  quarter: Quarter;
  publicLink?: string;
  imageUrl?: string;
  isDecommissioned?: boolean;
  decommissionedAt?: string;
  decommissionReason?: string;
  soldAt?: string;
  saleNotes?: string;
  reservedAt?: string;
  negotiationNotes?: string;
  monthlyReports?: PropertyMonthlyReport[];
  changeHistory?: PropertyChangeEvent[];
  market15DaysAlertResolvedStart?: string;
  exclusivity15DaysAlertResolvedEnd?: string;
}

export interface CampaignPost {
  id: string;
  propertyName: string;
  type: 'Reel' | 'Carrusel' | 'Foto' | 'Doc';
  status: CampaignStatus;
  lastComment?: string;
  driveUrl?: string;
}

export type ContentFormat = 'Reel' | 'Carrusel' | 'Foto' | 'Doc' | 'YouTube' | 'TikTok' | 'Historia' | 'Catálogo WhatsApp' | 'Video Horizontal';

export interface ContentComment {
  id: string;
  author: string;
  role: UserRole;
  text: string;
  timestamp: string;
  isResolved?: boolean;
}

export interface ContentMetrics {
  views: number;
  reach?: number;
  likes: number;
  comments?: number; // Used for Post Comments or Story Replies
  follows?: number;
  interactions: number;
  shares: number;
  clicks: number; // Used for Link Clicks
  saves?: number;
  profileVisits?: number;
  navigation?: number;
  stickerTaps?: number;
  // Specific splits for aggregates
  feedReach?: number;
  feedViews?: number;
  feedLikes?: number;
  feedShares?: number;
  feedSaves?: number;
  feedComments?: number;
  feedClicks?: number;
  feedFollows?: number;
  storiesReach?: number;
  storiesViews?: number;
  storiesLikes?: number;
  storiesShares?: number;
  storiesSaves?: number;
  storiesReplies?: number;
  storiesClicks?: number;
  storiesFollows?: number;
}

export interface DailyPerformance {
  name: string;
  views: number;
  reach: number;
  feedViews: number;
  feedReach: number;
  feedLikes: number;
  feedShares: number;
  feedSaves: number;
  feedComments: number;
  feedClicks: number;
  feedFollows: number;
  storiesViews: number;
  storiesReach: number;
  storiesLikes: number;
  storiesShares: number;
  storiesSaves: number;
  storiesReplies: number;
  storiesFollows: number;
  storiesClicks: number;
  likes: number;
  shares: number;
  saves: number;
  follows: number;
  comments: number;
  clicks: number;
  profileVisits?: number;
  navigation?: number;
  stickerTaps?: number;
  replies?: number;
}

export interface StatusEntry {
  status: CampaignStatus | string;
  timestamp: string;
}

export interface ContentChecklistItem {
  id: string;
  label: string;
  completed: boolean;
  completedAt?: string;
}

export interface CalendarContent {
  id: string;
  title: string;
  format: ContentFormat;
  status: CampaignStatus;
  videoStatus?: CampaignStatus;
  coverStatus?: CampaignStatus;
  videoDriveUrl?: string;
  coverDriveUrl?: string;
  propertyId?: string;
  createdAt: string;
  publishDate?: string;
  deliveryDate?: string;
  driveFinalUrl?: string;
  photosProcessUrl?: string;
  coverCopy?: string;
  coverImageUrl?: string;
  descriptionCopy?: string;
  designCopy?: string;
  script?: string;
  visualReferences?: string;
  feedbackNotes?: string;
  elementValueId?: string; // Link to ElementValue for financial tracking
  memberId?: string; // Assigned team member for this piece
  feedbackResolved?: boolean;
  versionLinks?: string[];
  comments?: ContentComment[];
  feedbackHistory?: ContentComment[];
  metrics?: ContentMetrics;
  statusHistory?: StatusEntry[];
  contentChecklist?: ContentChecklistItem[];
  // Shooting fields
  shootingId?: string;
  shootingDate?: string;
  shootingLocation?: string;
  rawContentUrl?: string;
  shootingObservations?: string;
  isPriority?: boolean;
  deliveryCompleted?: boolean;
  publishCompleted?: boolean;
  clientId?: string;
  companyId?: string;
  notes?: string;
}

export interface FinancialService {
  id: string;
  name: string;
  description?: string;
  isPublicActive?: boolean;
  cost?: number; // Costo para el equipo
  price?: number; // Precio cobrado al cliente
  basePrice?: number; // Legacy field
  projections: {
    Q1: number;
    Q2: number;
    Q3: number;
    Q4: number;
  };
}

export interface ElementValue {
  id: string;
  name: string; // e.g., "Reel", "Carrusel"
  value: number; // what is paid to the creator
  category?: string;
  isActive?: boolean;
}

export type PaymentStatus = 'Pendiente' | 'Pagado' | 'Atrasado';

export interface ClientAgreement {
  id: string;
  clientId: string;
  serviceId: string;
  isSigned: boolean;
  quarter?: Quarter;
  year?: number;
  startMonth?: string;
  endMonth?: string;
  activeMonths?: string[];
  status?: 'Activo' | 'Pausado' | 'Finalizado';
  baseMonthlyFee?: number;
  monthlyFees: {
    [month: string]: number; // e.g., "Enero": 1500
  };
  paymentStatus: {
    [month: string]: PaymentStatus;
  };
  renewalDate?: string;
  discount?: number;
  description?: string;
  commitmentChecklist?: {
    text: string;
    completed: boolean;
  }[];
}

export interface TeamOutput {
  id: string;
  memberId: string;
  clientId: string;
  serviceId: string;
  contentId: string; // Ref to CalendarContent
  month?: string; // e.g., "Mayo"
  completionDate: string;
  status: 'Pagado' | 'Hecho' | 'Aprobado' | 'Pendiente';
  notes?: string;
  finalTeamPayment?: number; // Added for individual piece payment tracking
}

export interface TeamPayout {
  id: string;
  memberId: string;
  month: string; // e.g., "mayo-2024"
  baseSalary: number;
  profitSharePercentage?: number;
  totalDeliverables: number;
  bonusAmount: number;
  finalAmount: number;
  isApproved: boolean;
  extraServices?: { serviceId: string, quantity: number }[];
  mobilityAmount?: number;
}

export interface PropertyFormField {
  id: string;
  label: string;
  type: 'text' | 'email' | 'tel' | 'textarea' | 'select' | 'opciones';
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

export interface PropertyPointOfInterest {
  id: string;
  label: string;
  travelTime: string;
}

export interface PropertyFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface PropertySeoMetadata {
  metaTitle: string;
  metaDescription: string;
  h1Title?: string;
  city?: string;
  neighborhood?: string;
  keyDifferential?: string;
  keywords?: string[];
  ogImageUrl?: string;
  canonicalUrl?: string;
  indexingEnabled?: boolean;
  propertyType?: string;
  operationType?: 'Venta' | 'Alquiler' | 'Alquiler Temporal' | 'Pre-venta';
  price?: string;
  currency?: 'USD' | 'ARS' | 'EUR';
  thumbnailAlt?: string;
  photoAlts?: string[];
  hyperlocalEditorial?: string;
  connectivitySummary?: string;
  pointsOfInterest?: PropertyPointOfInterest[];
  latitude?: string;
  longitude?: string;
  mapEmbedQuery?: string;
  faqs?: PropertyFaqItem[];
  commercialStatus?: 'disponible' | 'reservada' | 'vendida';
  soldRedirectUrl?: string;
}

export interface NeighborhoodPillarPage {
  id: string;
  clientId: string;
  slug: string; // casas-en-venta-en-[barrio]
  neighborhood: string;
  city: string;
  title: string;
  guideText: string;
  coverImage?: string;
  coverImageAlt?: string;
  metaTitle: string;
  metaDescription: string;
  keywords?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ShowcaseProperty {
  id: string;
  clientId?: string;
  linkedPropertyId?: string;
  slug?: string;
  isPublished?: boolean;
  name: string;
  location: string;
  description: string;
  mainVideoUrl: string;
  horizontalVideoUrl: string;
  thumbnail: string;
  photos: string[];
  reels: string[];
  specs: {
    area: string;
    rooms: string;
    bathrooms: string;
    extra?: string;
  };
  directorComment: string;
  producerTestimony: string;
  producerName: string;
  year: string;
  // Per-property custom form fields
  customFormTitle?: string;
  customFormSubtitle?: string;
  customFormButtonText?: string;
  customFormFields?: PropertyFormField[];
  // Per-property SEO positioning
  seo?: PropertySeoMetadata;
  createdAt?: string;
  updatedAt?: string;
}

export type PropertyLandingPage = ShowcaseProperty & {
  clientId: string;
  slug: string;
};

export type UserRole = 'admin' | 'editor' | 'designer' | 'cm' | 'client' | 'filmmaker' | 'director' | 'asistente' | 'administrativo' | string;

export interface CustomRole {
  id: string;
  name: string;
  permissions: AppModule[];
  createdAt?: string;
}

export type AppModule = 'admin' | 'calendar' | 'users' | 'editor' | 'diseno' | 'publicador' | 'cliente' | 'stats' | 'properties' | 'filmmaker' | 'help' | 'finance' | 'cobranzas' | 'liquidaciones_equipo' | 'dashboard_contable' | 'landing' | 'property_landings' | 'brand' | 'community_manager' | 'seguimiento_organico' | 'cercania' | 'anuncios' | 'estadisticas_organico' | 'notifications' | 'pixel_guide' | 'prioridades' | 'crm' | 'appointments' | 'profile' | 'auditoria_actividad' | 'clientes_unicos' | 'migracion_trimestres' | 'celulas_trabajo' | 'cierre_anio' | 'archivo_historico';

export interface WorkCellRoleSlots {
  designerIds: string[];
  editorIds: string[];
  cmIds: string[];
  directorIds: string[];
}

export type WorkCellHistoryEventType =
  | 'client_added'
  | 'client_removed'
  | 'member_added'
  | 'member_removed';

export interface WorkCellHistoryEvent {
  id: string;
  type: WorkCellHistoryEventType;
  effectiveMonth: string;
  entityId: string;
  entityName: string;
  roleLabel?: string;
  note?: string;
  timestamp: string;
}

export interface WorkCellMonthlySnapshot {
  month: string;
  clientIds: string[];
  memberIds: string[];
  roleSlots?: WorkCellRoleSlots;
  billedRevenue: number;
  collectedRevenue: number;
  teamCost?: number;
  netMargin?: number;
  clientRevenues?: Record<string, number>;
  updatedAt: string;
}

export interface WorkCell {
  id: string;
  name: string;
  description?: string;
  status: 'Activa' | 'Inactiva';
  effectiveFromMonth?: string;
  clientIds: string[];
  roleSlots: WorkCellRoleSlots;
  memberIds: string[];
  memberMonthlyCosts?: Record<string, number>;
  targetMonthlyRevenue?: number;
  targetMarginPct?: number;
  targetDeliveryRatePct?: number;
  monthlySnapshots?: Record<string, WorkCellMonthlySnapshot>;
  historyLog?: WorkCellHistoryEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  userId?: string;
  title: string;
  body: string;
  type: 'tarea' | 'comentario' | 'sistema' | 'otro';
  read: boolean;
  link?: string;
  createdAt: string;
  roles?: string[];
  clientId?: string;
  target?: string;
  isProperty?: boolean;
  isStatistic?: boolean;
  isResolved?: boolean;
  quarter?: string;
  propertyId?: string;
  authorId?: string;
  includeSelf?: boolean;
}

export interface User {
  id: string;
  name: string;
  fantasyName?: string;
  email: string;
  password?: string;
  role: UserRole;
  avatar?: string;
  allowedModules?: AppModule[];
  assignedClientIds?: string[];
}

export interface Shooting {
  id: string;
  name?: string;
  title?: string;
  clientId: string;
  quarter: Quarter;
  date: string;
  location: string;
  startTime?: string;
  endTime?: string;
  status: 'Planificada' | 'En Progreso' | 'Completada' | 'Cancelada';
  contentIds: string[]; // List of content IDs to be recorded
  teamMemberIds?: string[];
  observations?: string;
  photosUrl?: string; // Main folder for the session
  isConfirmedByClient?: boolean;
}

export interface ContactNote {
  id: string;
  text: string;
  timestamp: string;
  author: string;
}

export interface DocumentRef {
  id: string;
  name: string;
  url: string;
  type: string;
  uploadedAt: string;
}

export type AppointmentCategory = 'cafe' | 'precalificacion' | 'acm' | 'captacion' | 'cierre';

export interface ContactAppointment {
  id: string;
  category: AppointmentCategory;
  date: string;
  time?: string;
  notes?: string;
  status: 'Programada' | 'Realizada' | 'Cancelada';
  createdAt: string;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  email: string;
  avatar?: string;
  birthday?: string;
  instagramUsername?: string;
  lastContact: string; // Ultimo C
  limitDate: string; // LIMITE
  nextContact: string; // Proximo C
  origin: string; // Origen
  frequency: string; // Frecuencia
  clientType: string; // Tipo de Cliente
  wants: string; // Quiere
  property: string; // Propiedad
  role: string; // ROL
  civilStatus?: string; // Estado Civil
  resources: string; // recursos
  rating: string; // Calificacion (reemplaza 'client')
  cafe: boolean; // CAFE
  pre: boolean; // PRE
  acm: boolean; // ACM
  captacion: boolean; // CAPTACION
  cierre: boolean; // CIERRE
  stage?: string;
  quarter?: Quarter;
  clientId?: string;
  createdAt?: string;
  interactionLogs?: any[];
  notes?: ContactNote[];
  documents?: DocumentRef[];
  appointments?: ContactAppointment[];
  budgetMin?: string;
  budgetMax?: string;
  remaxClient?: boolean;
  scoreDesea?: boolean;
  scoreNecesita?: boolean;
  scoreUrgencia?: boolean;
  scoreRealista?: boolean;
  scoreCapacidad?: boolean;
  preferredZone?: string;
  bedroomsCount?: string;
  propertyAge?: string;
  visitedPreviously?: string;
  isExclusive?: string;
  legajoDriveUrl?: string;
}

export interface Client {
  id: string;
  name: string;
  fantasyName?: string;
  company?: string;
  logo?: string;
  industry?: string;
  assignedUsers?: string[]; // IDs of Users
}

export interface Campaign {
  id: string;
  clientId: string;
  name: string;
  quarter: Quarter;
  sprints: CalendarSprint[];
  dailyMetrics?: Record<string, ContentMetrics>; // Keyed by YYYY-MM-DD
}

export interface StoryItem {
  id: string;
  title: string;
  copy: string;
  status: 'Pendiente' | 'Review' | 'Aprobado' | 'Publicado';
  comments?: string;
  metrics?: ContentMetrics;
  publishDate?: string; // Added for daily tracking
}

export interface CalendarWeek {
  weekNumber: number;
  contents: CalendarContent[];
  storyProposals?: StoryItem[];
}

export interface CalendarSprint {
  id: string;
  name: string;
  number?: number;
  weeks: CalendarWeek[];
  goal: string;
  startDate?: string;
  endDate?: string;
  status?: 'Planificación' | 'En Progreso' | 'Completado';
  isPriority?: boolean;
  storyProposals?: StoryItem[];
  storiesStatus?: 'Draft' | 'Sent' | 'Approved' | 'Review';
}

export interface QuarterSettings {
  activeYear?: number;
  Q1: { start: string; end: string };
  Q2: { start: string; end: string };
  Q3: { start: string; end: string };
  Q4: { start: string; end: string };
  defaultQuarter?: Quarter;
}

export interface DashboardStats {
  totalProperties: number;
  approvedContents: number;
  plannedContents: number;
  teamEfficiency: number;
}

export type TaskStatus = 'Pendiente' | 'En Proceso' | 'Completada';

export interface TaskComment {
  id: string;
  author: string;
  text: string;
  timestamp: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  assigneeIds: string[];
  createdBy?: string;
  createdByName?: string;
  createdAtMs?: number;
  sharedWithIds?: string[];
  acceptedByIds?: string[];
  clientId: string;
  quarter: Quarter;
  createdAt: string;
  dueDate?: string;
  comments: TaskComment[];
  isArchived?: boolean;
  clientName?: string;
  priority?: string;
}

export interface MeetingMinute {
  id: string;
  title: string;
  date: string;
  summary: string;
  details: string;
  decisions: string[];
  tasksCreated: string[]; // Task IDs
  rawNotes?: string;
  clientId: string;
  quarter: string;
}

export interface LandingLead {
  id: string;
  name: string;
  email: string;
  phone: string;
  date: string;
  clientId: string;
  quarter: Quarter;
  sourceLandingId: string;
  status: 'nuevo' | 'contactado' | 'descartado';
  additionalData?: Record<string, string>; // For custom form fields
  alertResolved?: boolean;
}

export interface AgencyContact {
  id: string;
  fullName: string;
  businessActivity?: string;
  city?: string;
  instagram?: string;
  whatsapp?: string;
  email?: string;
  sourcePage?: string;
  status?: string;
  createdAt?: string;
  alertResolved?: boolean;
}

export interface FeaturedLink {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  linkUrl: string;
}

export interface SocialLink {
  platform: 'instagram' | 'facebook' | 'linkedin' | 'whatsapp' | 'web';
  url: string;
}

export interface FormField {
  id: string;
  label: string;
  type: 'text' | 'email' | 'tel' | 'number' | 'textarea' | 'select' | 'opciones';
  placeholder: string;
  required: boolean;
  options?: string[];
}

export interface AgentLandingPage {
  id: string;
  clientId: string;
  slug: string;
  hero: {
    title: string;
    subtitle: string;
    formTitle: string;
    buttonText: string;
    backgroundImageUrl?: string;
    formFields: FormField[];
  };
  featuredLinks: [FeaturedLink, FeaturedLink, FeaturedLink];
  featuredPropertyIds?: string[]; // Max 3 selected property landing IDs
  propertyCatalog: {
    title: string;
    properties: ShowcaseProperty[];
    portalLink: string;
  };
  ctaBar: {
    title: string;
    buttonText: string;
    linkUrl: string;
  };
  agentProfile: {
    title: string;
    photoUrl: string;
    bio: string;
    socialLinks: SocialLink[];
  };
  promotionalVideo: {
    title: string;
    videoId: string;
    description: string;
  };
  footer: {
    leadsButtonText: string;
    bottomText: string;
  };
}

export type BrandAssetType = 'image' | 'file' | 'color' | 'font' | 'text' | 'link';

export interface BrandAsset {
  id: string;
  categoryId: string;
  clientId: string;
  name: string;
  type: BrandAssetType;
  value: string; // URL, Hex color, or text content
  description?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface GooglePhotosAlbum {
  id: string;
  clientId: string;
  name: string;
  coverUrl: string;
  albumUrl: string;
}

export interface BrandCategory {
  id: string;
  clientId: string;
  name: string;
  coverImage: string;
  description?: string;
  order: number;
}

export interface AdPerformanceItem {
  name: string;
  spend: number;
  results: number;
  cpr: number;
  impressions?: number;
  reach?: number;
  clicks?: number;
  clicksAll?: number;
  ctr?: number;
  cpc?: number;
  cpm?: number;
  frequency?: number;
  roas?: number;
  purchases?: number;
  purchaseValue?: number;
  video25?: number;
  video50?: number;
  video75?: number;
  video100?: number;
  videoAvgWatchTime?: number;
  reactions?: number;
  comments?: number;
  shares?: number;
  saves?: number;
  mediaType?: 'video' | 'image' | 'carousel';

  landingPageViews?: number;
  addsToCart?: number;
  checkoutsInitiated?: number;
  videoPlays3s?: number;
  thruPlays?: number;
  hookRate?: number;
  qualityRanking?: string;
  engagementRanking?: string;
  conversionRanking?: string;

}

export interface ManualLead {
  id?: string;
  clientId?: string;
  fullName?: string;
  phone: string;
  property?: string;
  observation?: string;
  firstName?: string;
  lastName?: string;
  status?: 'Nuevo' | 'Contactado' | 'En Seguimiento' | 'Cita Programada' | 'Cerrado' | 'Descartado';
}

export interface AdCreative {
  id: string;
  title: string;
  description: string;
  mediaUrl: string;
  buttonText: string;
  adName?: string;
  format?: string;
  metrics?: Partial<AdPerformanceItem>;
  manualLeads?: ManualLead[];
}

export interface AdMetrics {
  impressions: number;
  reach: number;
  clicks: number;
  ctr: number;
  linkCtr?: number;
  cpc: number;
  cpm: number;
  leads: number;
  conversions?: number;
  cpa?: number;
  cpl: number;
  spend: number;
  // Advanced metrics
  clicksAll?: number;
  frequency?: number;
  roas?: number;
  purchases?: number;
  purchaseValue?: number;
  video25?: number;
  video50?: number;
  video75?: number;
  video100?: number;
  videoAvgWatchTime?: number; // Tiempo promedio de reproducción en segundos
  videoViews3s?: number;
  reactions?: number;
  comments?: number;
  shares?: number;
  saves?: number;
  interactions?: number;

  landingPageViews?: number;
  addsToCart?: number;
  checkoutsInitiated?: number;
  videoPlays3s?: number;
  thruPlays?: number;
  hookRate?: number;
  qualityRanking?: string;
  engagementRanking?: string;
  conversionRanking?: string;

}

export interface AdContact {
  id: string;
  name: string;
  phone: string;
  email: string;
  status: 'Nuevo' | 'Contactado' | 'En Gestión' | 'Cierre' | 'Perdido';
  source: string;
  notes: string;
  date: string;
}

export interface DemographicsData {
  ageDist: { age: string; impressions: number }[];
  genderDist: { gender: string; impressions: number }[];
  ageGenderDist: { age: string; male: number; female: number; unknown: number }[];
}

export interface CampaignInsights {
  topVideoViewers: { audience: string; views100: number; views95: number }[];
  topDaysViewsAndClicks: { date: string; views100: number; clicks: number }[];
  topAudienceClicks: { audience: string; clicks: number }[];
  topAdSetsClicks: { adSet: string; clicks: number }[];
  clicksDemographics: { age: string; male: number; female: number; unknown: number }[];
  dailyPerformance?: { date: string; spend: number; results: number; clicks: number; impressions: number }[];
  demographicsDetail?: { age: string; male: number; female: number; unknown: number; spendMale: number; spendFemale: number; spendUnknown: number }[];
  adPerformance?: AdPerformanceItem[];
}

export interface FunnelData {
  alcance: number;
  clics: number;
  resultados: number;
  reales: number;
  clientes: number;
  videoAvgWatchTime?: number;
}

export interface ContentPlan {
  id: string;
  clientId: string;
  name: string;
  createdAt: string;
  contentIds: string[];
  status?: 'Pendiente' | 'En proceso' | 'Completado';
}

export interface AdCampaign {
  id: string;
  clientId: string;
  name: string;
  status: 'Activa' | 'Pausada' | 'Borrador' | 'Finalizada';
  objective: string;
  platform: 'Meta' | 'Google' | 'TikTok';
  audience: {
    ageRange: string;
    gender: string;
    locations: string[];
    interests: string[];
  };
  demographics?: DemographicsData;
  insights?: CampaignInsights;
  funnel?: FunnelData;
  creatives: AdCreative[];
  metrics: AdMetrics;
  contacts: AdContact[];
  budget: number;
  spent: number;
  results?: number;
  startDate: string;
  endDate?: string;
}

export interface WeeklyReport {
  id: string;
  clientId: string;
  campaignId?: string;
  weekId: string;
  range: string;
  spend: number;
  results: number;
  clicks: number;
  impressions: number;
  ctr?: number;
  cpc?: number;
  cpl?: number;
  notes?: string;
  creatives?: AdCreative[];
  metrics?: Partial<AdMetrics>;
  demographics?: DemographicsData;
  insights?: CampaignInsights;
  createdAt: string;
}

export interface SingleClientOrder {
  id: string;
  clientId: string;
  clientName: string;
  clientCompany?: string;
  clientEmail?: string;
  clientPhone?: string;
  month: string;
  quarter: Quarter;
  items: {
    serviceId: string;
    serviceName: string;
    unitPrice: number;
    quantity: number;
  }[];
  totalAmount: number;
  status: 'Pendiente' | 'Pagado';
  source?: 'internal' | 'public_form';
  notes?: string;
  createdAt: string;
}

export type AnnualArchiveModuleKey =
  | 'campaigns'
  | 'properties'
  | 'contacts'
  | 'tasks'
  | 'minutes'
  | 'shootings'
  | 'team_output'
  | 'payouts'
  | 'single_client_orders'
  | 'adCampaigns'
  | 'weeklyReports'
  | 'farmingLeads'
  | 'leads'
  | 'agency_contacts'
  | 'notifications'
  | 'activity_logs'
  | 'followers'
  | 'organic_follows'
  | 'reference_context';

export interface AnnualArchiveAudienceMonthBreakdown {
  monthIndex: number; // 1..12
  monthKey: string; // YYYY-MM
  monthLabel: string; // Enero..Diciembre
  interactionsCount: number;
  uniqueFollowersCount: number;
  totalPoints: number;
  organicFollowsCount: number;
  organicConvertedCount: number;
  topActions: Record<string, number>;
}

export interface AnnualArchiveAudienceSummary {
  totalFollowers: number;
  totalInteractions: number;
  totalPoints: number;
  totalOrganicFollows: number;
  totalOrganicConverted: number;
  byMonth: AnnualArchiveAudienceMonthBreakdown[];
  byClient: Record<
    string,
    {
      clientId: string;
      clientName: string;
      totalFollowers: number;
      totalInteractions: number;
      totalPoints: number;
      totalOrganicFollows: number;
      totalOrganicConverted: number;
      byMonth: AnnualArchiveAudienceMonthBreakdown[];
    }
  >;
}

export interface AnnualArchivePreservedSummary {
  clientsCount: number;
  usersCount: number;
  activePropertiesKeptCount: number;
  closedPropertiesArchivedCount: number;
  crmContactsPreservedCount: number;
  agreementsCount: number;
  servicesCount: number;
  workCellsCount: number;
  followersCleanedFromActive: boolean;
  organicFollowsCleanedFromActive: boolean;
}

export interface AnnualArchiveManifest {
  id: string; // e.g., "2026"
  year: number;
  closedAt: string;
  verifiedAt?: string;
  closedById: string;
  closedByName: string;
  status: 'backing_up' | 'verified' | 'closed';
  moduleCounts: Record<string, number>;
  chunkIndex: Array<{
    chunkId: string;
    moduleKey: AnnualArchiveModuleKey;
    itemCount: number;
    byteSize: number;
  }>;
  totalChunks?: number;
  totalBytes?: number;
  preservedSummary: AnnualArchivePreservedSummary;
  audienceMonthlySummary: AnnualArchiveAudienceSummary;
  options?: {
    cleanClosedPropertiesOnly: boolean;
    preserveAllCrmContacts: boolean;
    archiveAndResetAudience: boolean;
  };
}

export interface AnnualArchiveChunk<T = any> {
  id: string;
  year: number;
  moduleKey: AnnualArchiveModuleKey;
  chunkIndex: number;
  totalChunksForModule: number;
  itemCount: number;
  byteSize?: number;
  items: T[];
  createdAt: string;
}

export interface AnnualArchiveReferenceContext {
  id: string;
  clients: Array<{ id: string; name: string; fantasyName?: string; company?: string }>;
  users: Array<{ id: string; name: string; fantasyName?: string; role: string }>;
  services: Array<{ id: string; name: string; price?: number; cost?: number }>;
  agreements: ClientAgreement[];
  elementValues: ElementValue[];
  quarterSettings?: QuarterSettings;
}

export interface AnnualArchiveSnapshot {
  year: number;
  collectedAt: string;
  campaigns: Campaign[];
  properties: Property[];
  closedPropertyIdsToDelete: string[];
  activePropertyIdsKept: string[];
  contacts: Contact[];
  tasks: Task[];
  minutes: MeetingMinute[];
  shootings: Shooting[];
  team_output: TeamOutput[];
  payouts: TeamPayout[];
  single_client_orders: SingleClientOrder[];
  adCampaigns: AdCampaign[];
  weeklyReports: WeeklyReport[];
  farmingLeads: any[];
  leads: LandingLead[];
  agency_contacts: AgencyContact[];
  notifications: AppNotification[];
  activity_logs: any[];
  followers: Follower[];
  organic_follows: OrganicFollow[];
  reference_context: AnnualArchiveReferenceContext[];
  preservedSummary: AnnualArchivePreservedSummary;
  audienceMonthlySummary: AnnualArchiveAudienceSummary;
}

export interface AnnualArchiveLoadedData {
  manifest: AnnualArchiveManifest;
  campaigns: Campaign[];
  properties: Property[];
  contacts: Contact[];
  tasks: Task[];
  minutes: MeetingMinute[];
  shootings: Shooting[];
  team_output: TeamOutput[];
  payouts: TeamPayout[];
  single_client_orders: SingleClientOrder[];
  adCampaigns: AdCampaign[];
  weeklyReports: WeeklyReport[];
  farmingLeads: any[];
  leads: LandingLead[];
  agency_contacts: AgencyContact[];
  notifications: AppNotification[];
  activity_logs: any[];
  followers: Follower[];
  organic_follows: OrganicFollow[];
  referenceContext: AnnualArchiveReferenceContext | null;
}

