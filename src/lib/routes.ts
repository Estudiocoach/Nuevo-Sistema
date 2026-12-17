import { AppModule } from '../types';

export const MODULE_PATHS: Record<AppModule, string> = {
  prioridades: '/Prioridades',
  notifications: '/Notificaciones',
  calendar: '/Calendario',
  filmmaker: '/Producciones',
  editor: '/Edicion-de-Video',
  diseno: '/Diseno-Grafico',
  publicador: '/Publicacion',
  stats: '/Reportes',
  seguimiento_organico: '/Seguimiento-Organico',
  community_manager: '/Sobre-la-Audiencia',
  cercania: '/Cercania',
  estadisticas_organico: '/Estadisticas-Organico',
  properties: '/Cartera-Activa',
  cliente: '/Plan-de-MKT',
  brand: '/ADN-de-Marca',
  anuncios: '/Ads-y-Campana',
  landing: '/Landing-Pages',
  property_landings: '/Landings-Propiedades',
  pixel_guide: '/Guia-Pixel',
  finance: '/Contable',
  cobranzas: '/Cobranzas',
  liquidaciones_equipo: '/Liquidaciones',
  dashboard_contable: '/Dashboard-Contable',
  admin: '/Administracion',
  users: '/Equipo-y-Roles',
  profile: '/Mi-Cuenta',
  crm: '/CRM',
  appointments: '/Citas',
  help: '/Guia-Usuario',
  auditoria_actividad: '/Auditoria-Actividad',
  clientes_unicos: '/Clientes-Unicos',
  migracion_trimestres: '/Migracion-Trimestres',
  celulas_trabajo: '/Celulas-Trabajo',
  cierre_anio: '/Cierre-de-Ano',
  archivo_historico: '/Archivo-Historico',
};

const normalizeSlug = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');

const ROUTE_LOOKUP: Record<string, AppModule> = (() => {
  const map: Record<string, AppModule> = {};

  (Object.entries(MODULE_PATHS) as [AppModule, string][]).forEach(([mod, path]) => {
    map[normalizeSlug(path.replace(/^\/+/, ''))] = mod;
    map[normalizeSlug(mod)] = mod;
  });

  // Helpful short/natural aliases
  const aliases: Record<string, AppModule> = {
    calendario: 'calendar',
    prioridades: 'prioridades',
    notificaciones: 'notifications',
    producciones: 'filmmaker',
    edicion: 'editor',
    'edicion-video': 'editor',
    diseno: 'diseno',
    'diseno-grafico': 'diseno',
    publicacion: 'publicador',
    publicador: 'publicador',
    reporte: 'stats',
    reportes: 'stats',
    'seguimiento-organico': 'seguimiento_organico',
    audiencia: 'community_manager',
    'sobre-la-audiencia': 'community_manager',
    cercania: 'cercania',
    'estadisticas-organico': 'estadisticas_organico',
    cartera: 'properties',
    'cartera-activa': 'properties',
    propiedades: 'properties',
    'plan-de-mkt': 'cliente',
    'plan-mkt': 'cliente',
    adn: 'brand',
    'adn-de-marca': 'brand',
    marca: 'brand',
    anuncios: 'anuncios',
    ads: 'anuncios',
    'ads-y-campana': 'anuncios',
    landings: 'landing',
    'landing-pages': 'landing',
    'landings-propiedades': 'property_landings',
    'landings-propiedades-seo': 'property_landings',
    pixel: 'pixel_guide',
    'guia-pixel': 'pixel_guide',
    'guia-pixel-y-resenas': 'pixel_guide',
    contable: 'finance',
    finanzas: 'finance',
    cobranzas: 'cobranzas',
    cobranza: 'cobranzas',
    'gantt-clientes': 'cobranzas',
    liquidaciones: 'liquidaciones_equipo',
    'liquidaciones-equipo': 'liquidaciones_equipo',
    'pagos-equipo': 'liquidaciones_equipo',
    'gantt-equipo': 'liquidaciones_equipo',
    'dashboard-contable': 'dashboard_contable',
    'dashboard-finanzas': 'dashboard_contable',
    administracion: 'admin',
    admin: 'admin',
    equipo: 'users',
    usuarios: 'users',
    'equipo-y-roles': 'users',
    'mi-cuenta': 'profile',
    cuenta: 'profile',
    perfil: 'profile',
    crm: 'crm',
    citas: 'appointments',
    guia: 'help',
    ayuda: 'help',
    'guia-usuario': 'help',
    'manual-del-cliente': 'help',
    'auditoria-actividad': 'auditoria_actividad',
    'auditoria-de-actividad': 'auditoria_actividad',
    auditoria: 'auditoria_actividad',
    'clientes-unicos': 'clientes_unicos',
    'clientes-unicos-demanda': 'clientes_unicos',
    migracion: 'migracion_trimestres',
    'migracion-datos': 'migracion_trimestres',
    'migracion-de-datos': 'migracion_trimestres',
    'migracion-trimestres': 'migracion_trimestres',
    'migracion-de-trimestres': 'migracion_trimestres',
    celulas: 'celulas_trabajo',
    'celulas-trabajo': 'celulas_trabajo',
    'celulas-de-trabajo': 'celulas_trabajo',
    'cierre-ano': 'cierre_anio',
    'cierre-de-ano': 'cierre_anio',
    'cierre-anio': 'cierre_anio',
    archivo: 'archivo_historico',
    'archivo-historico': 'archivo_historico',
    'archivo-historico-anual': 'archivo_historico',
  };

  Object.entries(aliases).forEach(([slug, mod]) => {
    map[normalizeSlug(slug)] = mod;
  });

  return map;
})();

export const getPathForModule = (module: AppModule): string => {
  return MODULE_PATHS[module] || '/Prioridades';
};

export const resolveModuleFromPath = (pathname?: string): AppModule | null => {
  const rawPath = pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  if (!rawPath || rawPath === '/') return null;

  const trimmed = rawPath.replace(/^\/+/, '');
  if (!trimmed) return null;

  const firstSegment = trimmed.split('/')[0];
  let decoded = firstSegment;
  try {
    decoded = decodeURIComponent(firstSegment);
  } catch {
    decoded = firstSegment;
  }

  const normalized = normalizeSlug(decoded);

  // Exclude non-module routes (including public property landings /propiedades/:slug)
  if (/^\/propiedades?\/.+/i.test(rawPath)) {
    return null;
  }
  if (
    normalized === 'login' ||
    normalized === 'tarjeta' ||
    normalized === 'propiedad' ||
    normalized === 'landing' ||
    normalized === 'servicios' ||
    normalized === 'servicios-de-la-agencia' ||
    normalized === 'pedir-servicios' ||
    normalized === 'contratar' ||
    normalized === 'productos' ||
    normalized === 'precios' ||
    normalized === 'blog' ||
    normalized.startsWith('casas-en-venta-en-')
  ) {
    return null;
  }

  return ROUTE_LOOKUP[normalized] || null;
};
