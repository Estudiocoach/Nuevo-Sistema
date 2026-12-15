import { addDoc, collection, doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../services/firebase";
import { AgencyContact, CalendarContent, Client, LandingLead, Property } from "../types";
import { broadcastPushNotification } from "./pushService";

export interface CreateAndNotifyInput {
  title: string;
  body: string;
  type?: string;
  roles?: string[];
  clientId?: string;
  target?: string;
  propertyId?: string;
  isProperty?: boolean;
  isStatistic?: boolean;
  isContent?: boolean;
  quarter?: string;
  userId?: string;
  authorId?: string;
  includeSelf?: boolean;
  targetUserIds?: string[];
}

export async function createAndNotify(input: CreateAndNotifyInput): Promise<string | null> {
  const nowIso = new Date().toISOString();
  const payloadDoc: Record<string, any> = {
    title: input.title,
    body: input.body,
    type: input.type || "sistema",
    read: false,
    isResolved: false,
    createdAt: nowIso,
  };

  if (input.roles && input.roles.length > 0) payloadDoc.roles = input.roles;
  if (input.clientId) payloadDoc.clientId = input.clientId;
  if (input.target) payloadDoc.target = input.target;
  if (input.propertyId) payloadDoc.propertyId = input.propertyId;
  if (input.isProperty !== undefined) payloadDoc.isProperty = input.isProperty;
  if (input.isStatistic !== undefined) payloadDoc.isStatistic = input.isStatistic;
  if (input.isContent !== undefined) payloadDoc.isContent = input.isContent;
  if (input.quarter) payloadDoc.quarter = input.quarter;
  if (input.userId) payloadDoc.userId = input.userId;
  if (input.authorId) payloadDoc.authorId = input.authorId;

  try {
    const docRef = await addDoc(collection(db, "notifications"), payloadDoc);
    void broadcastPushNotification({
      title: input.title,
      body: input.body,
      url: "/Notificaciones",
      tag: `notif-${docRef.id}`,
      roles: input.roles,
      clientId: input.clientId,
      includeSelf: input.includeSelf,
      targetUserIds: input.targetUserIds,
    });
    return docRef.id;
  } catch (err) {
    console.warn("Could not save notification doc:", err);
    return null;
  }
}

export async function createNotificationOnce(
  deterministicId: string,
  input: CreateAndNotifyInput
): Promise<{ created: boolean; docData?: Record<string, any> }> {
  const cleanId = deterministicId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  const nowIso = new Date().toISOString();
  const payloadDoc: Record<string, any> = {
    title: input.title,
    body: input.body,
    type: input.type || "sistema",
    read: false,
    isResolved: false,
    createdAt: nowIso,
  };

  if (input.roles && input.roles.length > 0) payloadDoc.roles = input.roles;
  if (input.clientId) payloadDoc.clientId = input.clientId;
  if (input.target) payloadDoc.target = input.target;
  if (input.propertyId) payloadDoc.propertyId = input.propertyId;
  if (input.isProperty !== undefined) payloadDoc.isProperty = input.isProperty;
  if (input.isStatistic !== undefined) payloadDoc.isStatistic = input.isStatistic;
  if (input.isContent !== undefined) payloadDoc.isContent = input.isContent;
  if (input.quarter) payloadDoc.quarter = input.quarter;
  if (input.userId) payloadDoc.userId = input.userId;
  if (input.authorId) payloadDoc.authorId = input.authorId;

  try {
    const ref = doc(db, "notifications", cleanId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { created: false };
    }
    await setDoc(ref, payloadDoc);
    void broadcastPushNotification({
      title: input.title,
      body: input.body,
      url: "/Notificaciones",
      tag: `notif-${cleanId}`,
      roles: input.roles,
      clientId: input.clientId,
      includeSelf: input.includeSelf,
      targetUserIds: input.targetUserIds,
    });
    return { created: true, docData: { id: cleanId, ...payloadDoc } };
  } catch (err) {
    console.warn("Could not save deterministic notification doc:", err);
    return { created: false };
  }
}

export const parsePropertyCalendarDate = (dateStr?: string): Date => {
  if (dateStr) {
    const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      d.setHours(0, 0, 0, 0);
      return d;
    }
    const parsed = new Date(dateStr);
    if (!isNaN(parsed.getTime())) {
      parsed.setHours(0, 0, 0, 0);
      return parsed;
    }
  }
  const fallback = new Date();
  fallback.setHours(0, 0, 0, 0);
  return fallback;
};

export const formatPropertyCalendarDate = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const getExactCalendarDaysDiff = (from: Date, to: Date): number => {
  const utcFrom = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const utcTo = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((utcTo - utcFrom) / (1000 * 60 * 60 * 24));
};

export const getExclusivityClosingDate = (
  p: Pick<Property, 'loadingDate' | 'exclusivityDays' | 'exclusivityEndDate'>
): Date => {
  if (p.exclusivityEndDate) {
    return parsePropertyCalendarDate(p.exclusivityEndDate);
  }
  const start = parsePropertyCalendarDate(p.loadingDate);
  const closing = new Date(start.getFullYear(), start.getMonth(), start.getDate() + (p.exclusivityDays || 0));
  closing.setHours(0, 0, 0, 0);
  return closing;
};

export interface PropertySystemAlert {
  id: string;
  propertyId: string;
  alertKind: 'exclusivity_15d' | 'market_15d';
  propertyResolutionKey: string;
  daysRemaining?: number;
  daysOnMarket?: number;
  rawProperty: Property;
  isPropertyAlert: true;
  clientId: string;
  clientName: string;
  title: string;
  body: string;
  type: 'sistema';
  read: boolean;
  isResolved: boolean;
  createdAt: string;
  author: string;
}

export const buildPropertySystemAlerts = (
  properties: Property[] = [],
  clients: Client[] = []
): PropertySystemAlert[] => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const alerts: PropertySystemAlert[] = [];

  properties.forEach((prop) => {
    if (!prop || prop.isDecommissioned) return;
    if (prop.status === 'Vendido' || prop.status === 'Fuera de comercialización') return;

    const clientObj = clients.find((c) => c.id === prop.clientId);
    const clientName = clientObj?.fantasyName || clientObj?.name || '';

    const startDate = parsePropertyCalendarDate(prop.loadingDate);
    const startDateStr = formatPropertyCalendarDate(startDate);
    const startDisplay = `${String(startDate.getDate()).padStart(2, '0')}/${String(startDate.getMonth() + 1).padStart(2, '0')}/${startDate.getFullYear()}`;

    const closingDate = getExclusivityClosingDate(prop);
    const closingDateStr = formatPropertyCalendarDate(closingDate);
    const closingDisplay = `${String(closingDate.getDate()).padStart(2, '0')}/${String(closingDate.getMonth() + 1).padStart(2, '0')}/${closingDate.getFullYear()}`;

    const daysRemaining = getExactCalendarDaysDiff(today, closingDate);
    const daysOnMarket = getExactCalendarDaysDiff(startDate, today);

    // 1. Alerta de exclusividad a 15 días (o menos) de vencerse
    if (daysRemaining >= 0 && daysRemaining <= 15) {
      const windowStart = new Date(
        closingDate.getFullYear(),
        closingDate.getMonth(),
        closingDate.getDate() - 15,
        9,
        0,
        0
      );
      const startAt9 = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), 9, 0, 0);
      const todayAt9 = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 9, 0, 0);
      let createdDate = windowStart < startAt9 ? startAt9 : windowStart;
      if (createdDate > todayAt9) createdDate = todayAt9;

      const body =
        daysRemaining === 0
          ? `La exclusividad de "${prop.name}" vence HOY (${closingDisplay}).`
          : daysRemaining === 1
          ? `A "${prop.name}" le falta 1 día para vencer su exclusividad (${closingDisplay}).`
          : `La propiedad "${prop.name}" está a ${daysRemaining} días de vencer su exclusividad (${closingDisplay}).`;

      const isResolved = prop.exclusivity15DaysAlertResolvedEnd === closingDateStr;

      alerts.push({
        id: `prop-expiring-${prop.id}-${closingDateStr}`,
        propertyId: prop.id,
        alertKind: 'exclusivity_15d',
        propertyResolutionKey: closingDateStr,
        daysRemaining,
        rawProperty: prop,
        isPropertyAlert: true,
        clientId: prop.clientId,
        clientName,
        title: clientName ? `${clientName} • Vencimiento de Exclusividad` : 'Vencimiento de Exclusividad',
        body,
        type: 'sistema',
        read: isResolved,
        isResolved,
        createdAt: createdDate.toISOString(),
        author: 'Sistema'
      });
    }

    // 2. Alerta de primeros 15 días transcurridos en el mercado
    if (daysOnMarket >= 15) {
      const milestoneDate = new Date(
        startDate.getFullYear(),
        startDate.getMonth(),
        startDate.getDate() + 15,
        9,
        0,
        0
      );
      const isResolved = prop.market15DaysAlertResolvedStart === startDateStr;

      alerts.push({
        id: `prop-market15-${prop.id}-${startDateStr}`,
        propertyId: prop.id,
        alertKind: 'market_15d',
        propertyResolutionKey: startDateStr,
        daysOnMarket,
        rawProperty: prop,
        isPropertyAlert: true,
        clientId: prop.clientId,
        clientName,
        title: clientName ? `${clientName} • 15 Días en el Mercado` : '15 Días en el Mercado',
        body: `Pasaron los primeros 15 días en el mercado de "${prop.name}" (creada el ${startDisplay} • ${daysOnMarket} días en cartera).`,
        type: 'sistema',
        read: isResolved,
        isResolved,
        createdAt: milestoneDate.toISOString(),
        author: 'Sistema'
      });
    }
  });

  return alerts;
};

export interface LandingLeadSystemAlert {
  id: string;
  leadId: string;
  leadSource: 'agent_landing' | 'agency_landing';
  isLandingLeadAlert: true;
  clientId?: string;
  clientName: string;
  quarter?: string;
  title: string;
  body: string;
  type: 'sistema';
  read: boolean;
  isResolved: boolean;
  createdAt: string;
  author: string;
}

export const buildLandingLeadSystemAlerts = (
  leads: LandingLead[] = [],
  agencyContacts: AgencyContact[] = [],
  clients: Client[] = []
): LandingLeadSystemAlert[] => {
  const alerts: LandingLeadSystemAlert[] = [];

  leads.forEach((lead) => {
    if (!lead?.id) return;
    const clientObj = clients.find((c) => c.id === lead.clientId);
    const clientName = clientObj?.fantasyName || clientObj?.name || 'Landing Agente';
    const isResolved = Boolean(lead.alertResolved) || Boolean(lead.status && lead.status !== 'nuevo');
    const contactBits = [lead.phone, lead.email].filter(Boolean).join(' · ');

    alerts.push({
      id: `lead-agent-${lead.id}`,
      leadId: lead.id,
      leadSource: 'agent_landing',
      isLandingLeadAlert: true,
      clientId: lead.clientId,
      clientName,
      quarter: lead.quarter,
      title: `${clientName} • Nuevo Lead desde Landing Page`,
      body: `${lead.name || 'Nuevo contacto'} completó el formulario de la landing${contactBits ? ` (${contactBits})` : ''}.`,
      type: 'sistema',
      read: isResolved,
      isResolved,
      createdAt: lead.date || new Date().toISOString(),
      author: 'Landing Page',
    });
  });

  agencyContacts.forEach((contact) => {
    if (!contact?.id) return;
    const isResolved = Boolean(contact.alertResolved) || Boolean(contact.status && contact.status !== 'nuevo');
    const infoParts = [contact.businessActivity, contact.city, contact.whatsapp || contact.email]
      .filter(Boolean)
      .join(' · ');

    alerts.push({
      id: `lead-agency-${contact.id}`,
      leadId: contact.id,
      leadSource: 'agency_landing',
      isLandingLeadAlert: true,
      clientName: 'Web Agencia',
      title: 'Landing Web Agencia • Nuevo Formulario Completado',
      body: `${contact.fullName || 'Nuevo usuario'} completó el formulario web${infoParts ? ` (${infoParts})` : ''}.`,
      type: 'sistema',
      read: isResolved,
      isResolved,
      createdAt: contact.createdAt || new Date().toISOString(),
      author: 'Landing Web',
    });
  });

  return alerts;
};

export const getNotificationForStatusChange = (
  content: CalendarContent,
  oldStatus: string,
  newStatus: string
): { title: string; body: string; roles: string[] } | null => {
  
  if (oldStatus === newStatus) return null;

  switch (newStatus) {
    case 'Crudo':
      return { 
        title: 'Video Listo', 
        body: `"${content.title}" está listo para editar`,
        roles: ['editor'] 
      };
    case 'En Edición':
      return { 
        title: 'Contenido en Edición', 
        body: `"${content.title}" esta editandose`,
        roles: ['client', 'designer'] 
      };
    case 'Revisar':
      return { 
        title: 'Contenido para Revisar', 
        body: `"${content.title}" esta listo para que lo revises.`,
        roles: ['client'] 
      };
    case 'Modificando':
      return { 
        title: 'Cambios Solicitados', 
        body: `"${content.title}" tiene cambios pendientes.`,
        roles: ['editor', 'designer'] 
      };
    case 'Aprobado':
      return { 
        title: 'Contenido Aprobado', 
        body: `Terminamos con "${content.title}"`,
        roles: ['editor', 'designer', 'admin', 'director'] 
      };
    case 'Publicado':
      return { 
        title: 'Contenido Publicado', 
        body: `"${content.title}" esta listo para publicarse`,
        roles: ['cm', 'admin', 'director'] 
      };
    default:
      return null;
  }
};

export const getPropertyCreatedNotification = (propertyName: string): { title: string; body: string; roles: string[] } => {
  return {
    title: 'Nueva Propiedad Creada',
    body: `Se ha creado una nueva propiedad: "${propertyName}"`,
    roles: ['editor', 'designer', 'admin', 'director'] // Excepto CM
  };
};

export const getAudienceLoadedNotification = (clientName?: string): { title: string; body: string; roles: string[] } => {
  return {
    title: clientName ? `${clientName} • Datos en Sobre la Audiencia` : 'Datos Cargados en Sobre la Audiencia',
    body: clientName
      ? `Se cargaron datos por primera vez en "Sobre la audiencia" para ${clientName}.`
      : 'Se cargaron datos por primera vez en la sección "Sobre la audiencia".',
    roles: ['admin', 'director', 'client'],
  };
};

export const getWeeklyFollowCompletedNotification = (
  month: string,
  week: number,
  count: number,
  clientName?: string
): { title: string; body: string; roles: string[] } => {
  return {
    title: clientName
      ? `${clientName} • Seguimiento Semanal Completado (W${week})`
      : `Seguimiento Semanal Completado (W${week})`,
    body: `La Community finalizó el seguimiento semanal de la Semana ${week} (${month}) con ${count} perfiles registrados.`,
    roles: ['admin', 'director', 'client'],
  };
};

export const getPropertyChecklistItemValidatedNotification = (propertyName: string, itemKey: string): { title: string; body: string; roles: string[] } => {
  return {
    title: 'Elemento Producido',
    body: `Un elemento de la receta de contenido de "${propertyName}" ya fue producido.`,
    roles: ['client', 'admin', 'director']
  };
};

export const getPropertyChecklistCompletedNotification = (propertyName: string): { title: string; body: string; roles: string[] } => {
  return {
    title: 'Receta de Contenido Completa',
    body: `Todas las piezas de la receta de contenido de "${propertyName}" han sido producidas.`,
    roles: ['client', 'admin', 'director']
  };
};

export const getStatsUpdatedNotification = (propertyName: string): { title: string; body: string; roles: string[] } => {
  return {
    title: 'Métrica Registrada',
    body: `Se ha registrado una nueva métrica para "${propertyName}"`,
    roles: ['client', 'admin', 'director']
  };
};

export const parseSafeDate = (val?: any): Date | null => {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  if (typeof val === 'number') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;

    const ddmmyyyyRegex = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:[,\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/;
    const match = trimmed.match(ddmmyyyyRegex);
    if (match) {
      const day = parseInt(match[1], 10);
      const month = parseInt(match[2], 10) - 1;
      let year = parseInt(match[3], 10);
      if (year < 100) year += 2000;
      const hours = match[4] ? parseInt(match[4], 10) : 0;
      const minutes = match[5] ? parseInt(match[5], 10) : 0;
      const seconds = match[6] ? parseInt(match[6], 10) : 0;
      const d = new Date(year, month, day, hours, minutes, seconds);
      if (!isNaN(d.getTime())) return d;
    }

    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
};

export const parseTimestamp = (val?: any): number => {
  const d = parseSafeDate(val);
  return d ? d.getTime() : 0;
};

export const isSystemAlertComment = (item: { text?: string; author?: string }): boolean => {
  const text = (item.text || '').trim();
  const author = (item.author || '').trim().toLowerCase();

  if (author === 'sistema' || author === 'system') return true;
  if (text.startsWith('📍') || text.includes('Tarjeta movida')) return true;
  if (text.startsWith('📅') || text.includes('Tarjeta creada')) return true;
  if (text.includes('movida de la Semana') || text.includes('movida a la Semana')) return true;
  if (text.includes('creada el ') && text.includes('a las ')) return true;
  return false;
};