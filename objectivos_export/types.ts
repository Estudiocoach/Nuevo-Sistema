/**
 * Objectives Module - Standalone Types
 */

export type Quarter = 'Q1' | 'Q2' | 'Q3' | 'Q4' | string;
export type CampaignStatus = 'Pendiente' | 'En Edición' | 'Review' | 'Aprobado' | 'Modificando' | 'Revisar' | 'Publicado' | 'Crudo' | 'Hecho' | string;
export type ContentFormat = 'Reel' | 'Carrusel' | 'Foto' | 'Doc' | 'YouTube' | 'TikTok' | 'Historia' | 'Catálogo WhatsApp' | 'Video Horizontal' | string;
export type PropertyStatus = 'Por Ingresar' | 'Prelisting' | 'Producido' | 'Reservado' | 'Vendido' | 'Fuera de comercialización' | string;
export type PropertyCategory = 'Tipo A+' | 'Tipo A' | 'Tipo B' | 'Tipo C' | string;

export interface StatusEntry {
  status: CampaignStatus;
  timestamp: string;
}

export interface ContentMetrics {
  views: number;
  likes: number;
  comments?: number;
  shares: number;
  clicks: number;
  saves?: number;
  interactions?: number;
}

export interface CalendarContent {
  id: string;
  title: string;
  format: ContentFormat;
  status: CampaignStatus;
  createdAt: string;
  month?: string;
  metrics?: ContentMetrics;
  statusHistory?: StatusEntry[];
  propertyId?: string;
}

export interface CalendarWeek {
  weekNumber: number;
  contents: CalendarContent[];
}

export interface CalendarSprint {
  id: string;
  name: string;
  weeks: CalendarWeek[];
  goal: string;
}

export interface Campaign {
  id: string;
  clientId: string;
  name: string;
  quarter: Quarter;
  sprints: CalendarSprint[];
}

export interface Task {
  id: string;
  title: string;
  status: string;
  completedAt?: string;
}

export interface Contact {
  id: string;
  name: string;
  clientType?: string;
  property?: string;
  stage?: string;
}

export interface OrganicFollow {
  id: string;
  clientId: string;
  username: string;
  followDate: string;
  month: string;
  status: string;
}

export interface Interaction {
  id: string;
  followerId: string;
  type: string;
  timestamp: string;
  score: number;
}

export interface PropertyChecklist {
  historia: boolean;
  carrusel: boolean;
  catalogoWpp: boolean;
  videoHorizontal: boolean;
  expedienteDrive: boolean;
}

export interface Property {
  id: string;
  name: string;
  category: PropertyCategory;
  status: PropertyStatus;
  loadingDate: string;
  checklist: PropertyChecklist;
  expedienteLink?: string;
  clientId: string;
  quarter: Quarter;
}
