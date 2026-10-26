import { CalendarContent } from "../types";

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