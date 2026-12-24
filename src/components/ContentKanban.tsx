import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Layers, 
  PlayCircle, 
  Image as ImageIcon, 
  FileText, 
  Plus, 
  Calendar as CalendarIcon, 
  Clock, 
  Target, 
  CheckCircle2, 
  Zap, 
  Sparkles, 
  Filter, 
  ArrowRight, 
  MoreVertical,
  Film,
  AlertCircle,
  Tag,
  Kanban as KanbanIcon,
  ChevronRight
} from 'lucide-react';
import { CalendarSprint, CalendarContent, CampaignStatus, ContentFormat } from '../types';
import { DndContext, useDraggable, useDroppable, DragEndEvent, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';

interface ContentKanbanProps {
  sprints: CalendarSprint[];
  onOpenContent: (content: CalendarContent) => void;
  onUpdateContentSprint?: (contentId: string, targetSprintId: string) => void;
  onUpdateContentStatus?: (contentId: string, newStatus: CampaignStatus) => void;
  onAddContentToSprint?: (sprintId: string) => void;
  searchQuery?: string;
  isDirector?: boolean;
  isAdmin?: boolean;
}

const formatDate = (dateString?: string) => {
  if (!dateString) return null;
  const date = new Date(dateString + 'T12:00:00');
  if (isNaN(date.getTime())) return null;
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
};

const getCountdown = (dateString?: string, status?: CampaignStatus) => {
  if (status === 'Publicado' || !dateString) return null;
  const target = new Date(dateString + 'T00:00:00');
  if (isNaN(target.getTime())) return null;
  
  const now = new Date();
  const targetMidnight = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  const diffTime = targetMidnight.getTime() - nowMidnight.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays < 0) return { label: 'Vencido', type: 'expired' };
  if (diffDays === 0) return { label: 'Hoy', type: 'today' };
  if (diffDays === 1) return { label: 'Mañana', type: 'tomorrow' };
  return { label: `${diffDays}d`, type: 'publish' };
};

const getFormatIcon = (format: string) => {
  switch (format) {
    case 'Reel': return <PlayCircle size={12} className="text-purple-600" />;
    case 'Carrusel': return <Layers size={12} className="text-blue-600" />;
    case 'Foto': return <ImageIcon size={12} className="text-emerald-600" />;
    case 'Story': return <Film size={12} className="text-amber-600" />;
    default: return <FileText size={12} className="text-slate-600" />;
  }
};

const getFormatBadgeStyle = (format: string) => {
  switch (format) {
    case 'Reel': return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'Carrusel': return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Foto': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Story': return 'bg-amber-50 text-amber-700 border-amber-200';
    default: return 'bg-slate-50 text-slate-700 border-slate-200';
  }
};

const getStatusBadgeStyle = (status: CampaignStatus) => {
  switch (status as string) {
    case 'Publicado': return 'bg-emerald-500/10 text-emerald-700 border-emerald-300';
    case 'Pendiente': return 'bg-slate-100 text-slate-600 border-slate-200';
    case 'Crudo': return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'Revisar': return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Modificando': return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'En Edición': return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'En Producción': return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Aprobado': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    default: return 'bg-blue-50 text-blue-700 border-blue-200';
  }
};

interface DraggableKanbanCardProps {
  content: CalendarContent & { weekNumber?: number };
  sprintId: string;
  allSprints: CalendarSprint[];
  onOpenContent: (content: CalendarContent) => void;
  onUpdateContentSprint?: (contentId: string, targetSprintId: string) => void;
  onUpdateContentStatus?: (contentId: string, newStatus: CampaignStatus) => void;
}

const DraggableKanbanCard: React.FC<DraggableKanbanCardProps> = ({
  content,
  sprintId,
  allSprints,
  onOpenContent,
  onUpdateContentSprint,
  onUpdateContentStatus
}) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: content.id,
  });

  const [showMoveMenu, setShowMoveMenu] = useState(false);

  const style = transform ? {
    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
    zIndex: 100,
  } : undefined;

  const pubCountdown = getCountdown(content.publishDate, content.status);
  const delCountdown = getCountdown(content.deliveryDate, content.status);
  const formattedPublish = formatDate(content.publishDate);
  const formattedDelivery = formatDate(content.deliveryDate);

  const availableStatuses: CampaignStatus[] = [
    'Pendiente',
    'Crudo',
    'En Edición',
    'Revisar',
    'Modificando',
    'Aprobado',
    'Publicado'
  ];

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`group relative bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-grab active:cursor-grabbing ${
        isDragging ? 'opacity-40 scale-95 shadow-xl ring-2 ring-blue-500' : ''
      }`}
    >
      {/* Top Header Row */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-lg border shadow-2xs ${getFormatBadgeStyle(content.format)}`}>
            {getFormatIcon(content.format)}
            {content.format}
          </span>
          {content.weekNumber && (
            <span className="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 border border-slate-200">
              S{content.weekNumber}
            </span>
          )}
          {content.isPriority && (
            <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-700 border border-amber-200 flex items-center gap-0.5">
              ⭐ Prioridad
            </span>
          )}
        </div>

        {/* Status Dropdown */}
        <select
          value={content.status === 'Review' ? 'Revisar' : (content.status || 'Pendiente')}
          onChange={(e) => {
            e.stopPropagation();
            if (onUpdateContentStatus) {
              onUpdateContentStatus(content.id, e.target.value as CampaignStatus);
            }
          }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-lg border focus:outline-none cursor-pointer transition-colors ${getStatusBadgeStyle(content.status)}`}
        >
          {availableStatuses.map((st) => (
            <option key={st} value={st} className="bg-white text-slate-800 font-bold">
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Image Preview if available */}
      {content.coverImageUrl && (
        <div className="w-full h-24 rounded-xl overflow-hidden mb-2.5 bg-slate-100 border border-slate-100">
          <img 
            src={content.coverImageUrl} 
            alt={content.title} 
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        </div>
      )}

      {/* Main Content Title */}
      <div 
        onClick={(e) => {
          e.stopPropagation();
          onOpenContent(content);
        }}
        className="cursor-pointer mb-2 group/title"
      >
        <h5 className="text-xs font-black text-slate-900 leading-snug uppercase italic tracking-tight group-hover/title:text-blue-600 transition-colors line-clamp-2">
          {content.title}
        </h5>
        {content.descriptionCopy && (
          <p className="text-[10px] text-slate-500 font-medium line-clamp-2 mt-1 leading-relaxed">
            {content.descriptionCopy}
          </p>
        )}
      </div>

      {/* Countdown & Dates Row */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100 mt-2 text-[9px] font-bold">
        <div className="flex items-center gap-1.5 text-slate-500">
          {formattedDelivery && (
            <div className="flex items-center gap-1 text-[8px] bg-blue-50/70 text-blue-700 px-1.5 py-0.5 rounded-md border border-blue-100" title="Fecha de Entrega">
              <Clock size={10} className="shrink-0" />
              <span>Entr: {formattedDelivery}</span>
            </div>
          )}
          {formattedPublish && (
            <div className="flex items-center gap-1 text-[8px] bg-purple-50/70 text-purple-700 px-1.5 py-0.5 rounded-md border border-purple-100" title="Fecha de Publicación">
              <CalendarIcon size={10} className="shrink-0" />
              <span>Pub: {formattedPublish}</span>
            </div>
          )}
        </div>

        {pubCountdown && (
          <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded-md border ${
            pubCountdown.type === 'expired' ? 'bg-red-100 text-red-700 border-red-200' :
            pubCountdown.type === 'today' || pubCountdown.type === 'tomorrow' ? 'bg-amber-100 text-amber-700 border-amber-200' :
            'bg-purple-100 text-purple-700 border-purple-200'
          }`}>
            {pubCountdown.label}
          </span>
        )}
      </div>

      {/* Move Sprint Quick Actions Dropdown (for quick navigation without dragging) */}
      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[9px]">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onOpenContent(content);
          }}
          className="text-blue-600 hover:text-blue-800 font-black uppercase tracking-wider flex items-center gap-1 transition-colors"
        >
          Ver Detalles <ChevronRight size={10} />
        </button>

        {allSprints.length > 1 && onUpdateContentSprint && (
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowMoveMenu(!showMoveMenu);
              }}
              className="text-slate-400 hover:text-slate-700 font-bold px-1.5 py-0.5 rounded hover:bg-slate-100 transition-colors flex items-center gap-1"
              title="Mover a otro Sprint"
            >
              Mover
              <MoreVertical size={10} />
            </button>

            {showMoveMenu && (
              <div 
                className="absolute right-0 bottom-6 z-50 w-44 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 text-xs font-bold text-slate-700"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-3 py-1 text-[8px] uppercase font-black text-slate-400 border-b border-slate-100">
                  Mover a Sprint
                </div>
                {allSprints.map((s, idx) => (
                  <button
                    key={s.id}
                    disabled={s.id === sprintId}
                    onClick={() => {
                      onUpdateContentSprint(content.id, s.id);
                      setShowMoveMenu(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-[10px] font-bold uppercase truncate flex items-center justify-between transition-colors ${
                      s.id === sprintId 
                        ? 'bg-slate-50 text-slate-400 cursor-default' 
                        : 'hover:bg-blue-50 hover:text-blue-600'
                    }`}
                  >
                    <span className="truncate">Sprint {idx + 1}: {s.name}</span>
                    {s.id === sprintId && <CheckCircle2 size={10} className="text-slate-400 shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

interface DroppableSprintColumnProps {
  sprint: CalendarSprint;
  sprintIndex: number;
  allSprints: CalendarSprint[];
  onOpenContent: (content: CalendarContent) => void;
  onUpdateContentSprint?: (contentId: string, targetSprintId: string) => void;
  onUpdateContentStatus?: (contentId: string, newStatus: CampaignStatus) => void;
  onAddContentToSprint?: (sprintId: string) => void;
  searchQuery?: string;
}

const DroppableSprintColumn: React.FC<DroppableSprintColumnProps> = ({
  sprint,
  sprintIndex,
  allSprints,
  onOpenContent,
  onUpdateContentSprint,
  onUpdateContentStatus,
  onAddContentToSprint,
  searchQuery = ''
}) => {
  const { isOver, setNodeRef } = useDroppable({
    id: `sprint-${sprint.id}`,
  });

  // Flatten and deduplicate contents from all weeks in this sprint
  const seenSprintContentIds = new Set<string>();
  const allContentsInSprint = sprint.weeks.flatMap((w) =>
    w.contents
      .filter((c) => {
        if (seenSprintContentIds.has(c.id)) return false;
        seenSprintContentIds.add(c.id);
        return true;
      })
      .map((c) => ({ ...c, weekNumber: w.weekNumber }))
  );

  // Filter contents by search query if set
  const filteredContents = searchQuery.trim()
    ? allContentsInSprint.filter(
        (c) =>
          c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.format.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (c.descriptionCopy && c.descriptionCopy.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : allContentsInSprint;

  const publishedCount = allContentsInSprint.filter((c) => c.status === 'Publicado').length;
  const inProgressCount = allContentsInSprint.filter((c) => c.status !== 'Publicado' && c.status !== 'Pendiente').length;

  return (
    <div
      ref={setNodeRef}
      className={`w-80 min-w-[310px] max-w-[350px] shrink-0 bg-slate-50/80 rounded-3xl border-2 transition-all flex flex-col max-h-[750px] shadow-xs ${
        isOver ? 'border-blue-500 bg-blue-50/30 ring-4 ring-blue-500/10' : 'border-slate-200/80 hover:border-slate-300'
      }`}
    >
      {/* Column Header */}
      <div className="p-4 border-b border-slate-200/80 bg-white/70 rounded-t-3xl backdrop-blur-xs">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-[#0F172A] text-white text-xs font-black flex items-center justify-center shadow-sm shrink-0">
              {sprintIndex + 1}
            </span>
            <h4 className="text-sm font-black text-slate-900 uppercase italic tracking-tight truncate max-w-[180px]">
              {sprint.name}
            </h4>
          </div>

          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
            {allContentsInSprint.length} piezas
          </span>
        </div>

        {/* Goal subheader */}
        {sprint.goal && (
          <p className="text-[10px] font-bold text-slate-500 flex items-center gap-1 truncate mb-2">
            <Target size={10} className="text-blue-500 shrink-0" />
            <span className="truncate">{sprint.goal}</span>
          </p>
        )}

        {/* Mini progress bar */}
        {allContentsInSprint.length > 0 && (
          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden flex mt-2">
            <div 
              className="bg-emerald-500 h-full transition-all duration-300" 
              style={{ width: `${(publishedCount / allContentsInSprint.length) * 100}%` }}
              title={`Publicados: ${publishedCount}`}
            />
            <div 
              className="bg-blue-500 h-full transition-all duration-300" 
              style={{ width: `${(inProgressCount / allContentsInSprint.length) * 100}%` }}
              title={`En Proceso: ${inProgressCount}`}
            />
          </div>
        )}
      </div>

      {/* Card Container */}
      <div className="p-3 overflow-y-auto flex-1 flex flex-col gap-3 min-h-[160px] custom-scrollbar">
        {filteredContents.length === 0 ? (
          <div className="h-40 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center text-center p-4 text-slate-400 my-auto">
            <Sparkles size={24} className="mb-2 opacity-50 text-slate-300" />
            <p className="text-xs font-black uppercase tracking-wider text-slate-400">Sin Contenidos</p>
            <p className="text-[10px] font-medium text-slate-400 mt-1">
              {searchQuery ? 'No coincide con la búsqueda' : 'Arrastra tarjetas o haz clic en +'}
            </p>
          </div>
        ) : (
          filteredContents.map((content, idx) => (
            <DraggableKanbanCard
              key={`${sprint.id}-${content.id}-${idx}`}
              content={content}
              sprintId={sprint.id}
              allSprints={allSprints}
              onOpenContent={onOpenContent}
              onUpdateContentSprint={onUpdateContentSprint}
              onUpdateContentStatus={onUpdateContentStatus}
            />
          ))
        )}
      </div>

      {/* Column Footer: Add Card Button */}
      {onAddContentToSprint && (
        <div className="p-3 border-t border-slate-200/80 bg-white/50 rounded-b-3xl">
          <button
            onClick={() => onAddContentToSprint(sprint.id)}
            className="w-full py-2.5 px-3 rounded-xl bg-white border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 text-slate-700 hover:text-blue-700 text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-2xs group"
          >
            <Plus size={14} className="group-hover:scale-125 transition-transform" />
            Agregar Contenido
          </button>
        </div>
      )}
    </div>
  );
};

export const ContentKanban: React.FC<ContentKanbanProps> = ({
  sprints,
  onOpenContent,
  onUpdateContentSprint,
  onUpdateContentStatus,
  onAddContentToSprint,
  searchQuery = '',
  isDirector = false,
  isAdmin = false
}) => {
  const [selectedFormatFilter, setSelectedFormatFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');

  // Sensors for dnd-kit
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;

    const contentId = String(active.id);
    const overId = String(over.id);

    // Target sprint ID detection
    let targetSprintId = '';

    if (overId.startsWith('sprint-')) {
      targetSprintId = overId.replace('sprint-', '');
    } else {
      // Over another content card, find its sprint
      sprints.forEach((s) => {
        if (s.weeks.some((w) => w.contents.some((c) => c.id === overId))) {
          targetSprintId = s.id;
        }
      });
    }

    if (targetSprintId && onUpdateContentSprint) {
      onUpdateContentSprint(contentId, targetSprintId);
    }
  };

  // Filter sprints content according to selected top format/status filters
  const filteredSprints = sprints.map((sprint) => ({
    ...sprint,
    weeks: sprint.weeks.map((w) => ({
      ...w,
      contents: w.contents.filter((c) => {
        const matchesFormat = selectedFormatFilter === 'all' || c.format === selectedFormatFilter;
        const matchesStatus = selectedStatusFilter === 'all' || c.status === selectedStatusFilter;
        return matchesFormat && matchesStatus;
      }),
    })),
  }));

  const allContents = sprints.flatMap((s) => s.weeks.flatMap((w) => w.contents));
  const totalCount = allContents.length;

  const formatsList: ContentFormat[] = ['Reel', 'Carrusel', 'Foto', 'Historia', 'Video Horizontal', 'Catálogo WhatsApp', 'TikTok', 'YouTube', 'Doc'];
  const statusesList: CampaignStatus[] = ['Pendiente', 'Crudo', 'En Edición', 'Revisar', 'Modificando', 'Aprobado', 'Publicado'];

  return (
    <div className="space-y-6">
      {/* Top Filter & Control Bar */}
      <div className="bg-white p-5 rounded-3xl border-2 border-slate-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 shrink-0">
            <KanbanIcon size={20} />
          </div>
          <div>
            <h4 className="text-base font-black text-slate-900 uppercase italic leading-none flex items-center gap-2">
              Tablero Kanban por Sprints
            </h4>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-1">
              {totalCount} Piezas de Contenido Organizadas en {sprints.length} Sprints
            </p>
          </div>
        </div>

        {/* Quick Format & Status Filters */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Format Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200 text-xs">
            <Filter size={12} className="text-slate-400 ml-1.5" />
            <select
              value={selectedFormatFilter}
              onChange={(e) => setSelectedFormatFilter(e.target.value)}
              className="bg-transparent font-bold text-[10px] uppercase text-slate-700 focus:outline-none cursor-pointer pr-2"
            >
              <option value="all">Todos los Formatos</option>
              {formatsList.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200 text-xs">
            <Tag size={12} className="text-slate-400 ml-1.5" />
            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="bg-transparent font-bold text-[10px] uppercase text-slate-700 focus:outline-none cursor-pointer pr-2"
            >
              <option value="all">Todos los Estados</option>
              {statusesList.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          {(selectedFormatFilter !== 'all' || selectedStatusFilter !== 'all') && (
            <button
              onClick={() => {
                setSelectedFormatFilter('all');
                setSelectedStatusFilter('all');
              }}
              className="text-[10px] font-black uppercase text-purple-600 hover:text-purple-800 underline px-1"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Trello Kanban Columns */}
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="flex gap-6 overflow-x-auto pb-6 pt-2 px-1 scroll-smooth custom-scrollbar min-h-[500px] items-start">
          {filteredSprints.map((sprint, index) => (
            <DroppableSprintColumn
              key={sprint.id}
              sprint={sprint}
              sprintIndex={index}
              allSprints={sprints}
              onOpenContent={onOpenContent}
              onUpdateContentSprint={onUpdateContentSprint}
              onUpdateContentStatus={onUpdateContentStatus}
              onAddContentToSprint={onAddContentToSprint}
              searchQuery={searchQuery}
            />
          ))}

          {filteredSprints.length === 0 && (
            <div className="w-full bg-white p-12 rounded-3xl border-2 border-dashed border-slate-200 text-center">
              <p className="text-sm font-black text-slate-500 uppercase">No hay sprints configurados</p>
            </div>
          )}
        </div>
      </DndContext>
    </div>
  );
};
