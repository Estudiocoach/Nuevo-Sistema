import { CampaignStatus } from '../types';

export const getStatusColor = (status: CampaignStatus | string): string => {
  const normalizedStatus = status === 'Review' ? 'Revisar' : status;

  switch (normalizedStatus) {
    case 'Pendiente':
      return 'bg-slate-500 text-white shadow-slate-200';
    case 'Crudo':
      return 'bg-cyan-500 text-white shadow-cyan-200';
    case 'En Edición':
      return 'bg-indigo-500 text-white shadow-indigo-200';
    case 'Revisar':
      return 'bg-blue-600 text-white shadow-blue-200';
    case 'Modificando':
      return 'bg-amber-500 text-white shadow-amber-200';
    case 'Aprobado':
      return 'bg-emerald-600 text-white shadow-emerald-200';
    case 'Publicado':
      return 'bg-slate-900 text-white shadow-slate-900/10';
    case 'Hecho':
      return 'bg-emerald-700 text-white shadow-emerald-200';
    default:
      return 'bg-slate-400 text-white shadow-slate-200';
  }
};
