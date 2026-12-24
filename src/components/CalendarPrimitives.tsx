import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Clock, Trash2, ListTree, Eye, Link2 } from 'lucide-react';
import { CalendarContent, CalendarSprint, CampaignStatus } from '../types';
import { getStatusColor } from '../lib/statusStyles';
import { copyContentCardLink } from '../lib/campaignUtils';
import { toast } from 'sonner';

export const getCountdown = (
  dateString: string | undefined,
  status?: CampaignStatus | 'Completado' | 'En Progreso'
): string | null => {
  if (status === 'Publicado' || status === 'Completado') return null;
  if (!dateString) return null;
  const target = new Date(dateString + 'T00:00:00');
  if (isNaN(target.getTime())) return null;

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const diffTime = target.getTime() - now.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return 'Vencido';
  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Mañana';
  return `Faltan ${diffDays} días`;
};

export const DraggableContent: React.FC<{
  id: string;
  content: CalendarContent;
  onClick: () => void;
  onDelete: (e: React.MouseEvent) => void;
  isAdmin: boolean;
  onUpdateStatus?: (status: string) => void;
  viewType?: 'calendar' | 'publicador' | 'produccion';
}> = ({ content, onClick, onDelete, isAdmin, onUpdateStatus, viewType = 'calendar' }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: content.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    zIndex: isDragging ? 100 : undefined,
  };

  const statuses = ['Pendiente', 'Crudo', 'En Edición', 'Revisar', 'Modificando', 'Aprobado', 'Publicado'];

  const countdownDelivery = getCountdown(content.deliveryDate, content.status);

  const formatDateShort = (dateString: string | undefined) => {
    if (!dateString) return null;
    const date = new Date(dateString + 'T12:00:00');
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
        <div
          className={`w-8 h-8 flex-shrink-0 rounded-lg flex items-center justify-center font-bold text-[10px] text-white ${
            content.format === 'Reel'
              ? 'bg-purple-500'
              : content.format === 'Carrusel'
                ? 'bg-blue-500'
                : 'bg-slate-400'
          }`}
        >
          {content.format[0]}
        </div>
        <div className="overflow-hidden">
          <p className="text-sm font-bold text-[#1E293B] truncate">{content.title}</p>
          <div className="flex flex-col gap-0.5">
            <div className="flex flex-wrap gap-1.5 items-center">
              <p className="text-[10px] text-[#64748B] font-black uppercase tracking-widest">
                {content.format}
              </p>

              {onUpdateStatus && viewType === 'calendar' ? (
                <select
                  value={content.status === 'Review' ? 'Revisar' : (content.status || 'Pendiente')}
                  onChange={(e) => {
                    e.stopPropagation();
                    onUpdateStatus(e.target.value);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border outline-none cursor-pointer appearance-none ${getStatusColor(content.status || 'Pendiente')}`}
                >
                  {statuses.map((s) => (
                    <option key={s} value={s} className="bg-white text-slate-800">
                      {s}
                    </option>
                  ))}
                </select>
              ) : onUpdateStatus && viewType === 'publicador' ? (
                <select
                  value={content.status === 'Review' ? 'Revisar' : (content.status || 'Pendiente')}
                  onChange={(e) => {
                    e.stopPropagation();
                    onUpdateStatus(e.target.value);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border outline-none cursor-pointer appearance-none ${getStatusColor(content.status || 'Pendiente')}`}
                >
                  <option value="Aprobado" className="bg-white text-slate-800">
                    Aprobado
                  </option>
                  <option value="Publicado" className="bg-white text-slate-800">
                    Publicado
                  </option>
                </select>
              ) : (
                <span
                  className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border ${getStatusColor(content.status || 'Pendiente')}`}
                >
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
                <span
                  className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                    countdownDelivery === 'Vencido'
                      ? 'bg-red-50 text-red-500 border-red-100'
                      : countdownDelivery === 'Hoy' || countdownDelivery === 'Mañana'
                        ? 'bg-amber-50 text-amber-600 border-amber-100'
                        : 'bg-blue-50 text-blue-500 border-blue-100'
                  }`}
                >
                  <Clock size={8} />{' '}
                  {countdownDelivery === 'Vencido'
                    ? 'V!'
                    : countdownDelivery.replace('Faltan ', '').replace(' días', 'd').replace(' día', 'd')}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={async (e) => {
            e.stopPropagation();
            const ok = await copyContentCardLink(content.id);
            if (ok) toast.success('Link de la tarjeta copiado');
            else toast.error('No se pudo copiar el link');
          }}
          title="Copiar link de la tarjeta"
          className="p-2 text-[#94A3B8] hover:text-blue-600 transition-colors rounded-lg hover:bg-blue-50 cursor-pointer"
        >
          <Link2 size={14} />
        </button>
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

export const DroppableWeek = ({
  id,
  children,
  className,
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
  key?: React.Key;
}) => {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={`${className} ${isOver ? 'ring-2 ring-blue-500 bg-blue-50/10' : ''}`}>
      {children}
    </div>
  );
};

export const SortableSprintCard: React.FC<{
  sprint: CalendarSprint;
  onView: () => void;
  onDelete: () => void;
}> = ({ sprint, onView, onDelete }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: sprint.id,
  });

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
      className={`flex items-center gap-4 bg-white p-6 rounded-3xl border-2 transition-all group ${
        isDragging ? 'shadow-2xl scale-[1.02] border-blue-400 z-50' : 'border-transparent bg-slate-50 hover:border-blue-100'
      }`}
    >
      <div
        {...attributes}
        {...listeners}
        className="p-2 cursor-grab active:cursor-grabbing hover:bg-white rounded-xl transition-colors shrink-0"
      >
        <ListTree size={20} className="text-slate-400 group-hover:text-blue-500" />
      </div>

      <div className="flex-1 min-w-0 flex items-center gap-2">
        <h4 className="text-sm font-black text-[#0F172A] uppercase italic leading-none truncate">
          {sprint.name}
        </h4>
        {sprint.status === 'Completado' && (
          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 text-[9px] font-black uppercase tracking-wider shrink-0">
            Completado
          </span>
        )}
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

export interface StatCardProps {
  label: string;
  value: string | number;
  detail: string;
  progress: number;
  color: string;
}

export const StatCard: React.FC<StatCardProps> = ({ label, value, detail, progress, color }) => {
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
