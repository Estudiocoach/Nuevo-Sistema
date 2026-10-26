import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Bell, 
  MessageSquare, 
  CheckCircle2, 
  CheckCircle, 
  Search, 
  Calendar, 
  ExternalLink, 
  Filter, 
  Building2, 
  ArrowRight,
  Clock,
  AlertCircle,
  AlertTriangle,
  Send,
  CornerDownRight,
  User as UserIcon,
  RotateCcw
} from 'lucide-react';
import { AppNotification, Client, Campaign, Task, CalendarContent, ContentComment, User } from '../types';

export interface CardCommentItem {
  id: string;
  campaignId: string;
  contentId: string;
  contentTitle: string;
  clientName: string;
  clientId: string;
  author: string;
  role: string;
  text: string;
  timestamp: string;
  format?: string;
  status?: string;
  isResolved: boolean;
  source: 'comment' | 'feedback' | 'note';
}

interface NotificationsModuleProps {
  notifications: AppNotification[];
  clients: Client[];
  campaigns: Campaign[];
  tasks: Task[];
  currentUser: User | any;
  onUpdateNotification: (id: string, update: Partial<AppNotification>) => void;
  onNavigateToContent: (contentId: string) => void;
  onSelectTask?: (task: Task) => void;
  onToggleResolveComment?: (campaignId: string, contentId: string, commentId: string, isResolved: boolean) => Promise<void> | void;
  onAddCommentToContent?: (campaignId: string, contentId: string, text: string, authorName?: string) => Promise<void> | void;
}

// Universal timestamp parser to guarantee exact chronological descending order (newest first)
export const parseTimestamp = (val?: string): number => {
  if (!val) return 0;
  const parsed = Date.parse(val);
  if (!isNaN(parsed)) return parsed;
  const d = new Date(val);
  if (!isNaN(d.getTime())) return d.getTime();
  return 0;
};

// Generates a deterministic, vibrant avatar color based on any author name
const getAuthorAvatarColor = (name: string): string => {
  if (!name) return 'bg-slate-700';
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colors = [
    'bg-blue-600',
    'bg-indigo-600',
    'bg-purple-600',
    'bg-emerald-600',
    'bg-teal-600',
    'bg-sky-600',
    'bg-violet-600',
    'bg-amber-600'
  ];
  return colors[Math.abs(hash) % colors.length];
};

export const NotificationsModule: React.FC<NotificationsModuleProps> = ({
  notifications = [],
  clients = [],
  campaigns = [],
  tasks = [],
  currentUser,
  onUpdateNotification,
  onNavigateToContent,
  onSelectTask,
  onToggleResolveComment,
  onAddCommentToContent
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'comment' | 'system' | 'unread'>('all');
  const [selectedClientId, setSelectedClientId] = useState<string>('all');
  
  // Status filter for comments: default to 'unresolved' so user immediately sees pending comments!
  const [commentStatusFilter, setCommentStatusFilter] = useState<'unresolved' | 'all' | 'resolved'>('unresolved');
  const [selectedAuthor, setSelectedAuthor] = useState<string>('all');
  
  // Inline quick-reply state
  const [activeReplyId, setActiveReplyId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  // Extract ALL comments from campaigns (cards) and clients across all sprints and weeks
  // Sorted STRICTLY DESCENDING: Newest comments first, oldest last
  const allCardComments = useMemo(() => {
    const items: CardCommentItem[] = [];

    campaigns.forEach(camp => {
      const client = clients.find(c => c.id === camp.clientId);
      const clientName = client?.fantasyName || client?.name || 'Cliente';
      
      (camp.sprints || []).forEach(sprint => {
        (sprint.weeks || []).forEach(week => {
          (week.contents || []).forEach(content => {
            // 1. Check content.comments
            (content.comments || []).forEach((comm, idx) => {
              items.push({
                id: comm.id || `${content.id}-c-${idx}-${comm.timestamp}`,
                campaignId: camp.id,
                contentId: content.id,
                contentTitle: content.title || 'Pieza de Contenido',
                clientName,
                clientId: camp.clientId,
                author: comm.author || 'Usuario',
                role: comm.role || 'miembro',
                text: comm.text || '',
                timestamp: comm.timestamp || new Date().toISOString(),
                format: content.format,
                status: content.status,
                isResolved: comm.isResolved === true,
                source: 'comment'
              });
            });

            // 2. Check content.feedbackHistory
            (content.feedbackHistory || []).forEach((comm, idx) => {
              // Avoid duplicate if same content and text
              const isDupe = items.some(it => it.contentId === content.id && (it.id === comm.id || it.text === comm.text));
              if (!isDupe) {
                items.push({
                  id: comm.id || `${content.id}-fb-${idx}-${comm.timestamp}`,
                  campaignId: camp.id,
                  contentId: content.id,
                  contentTitle: content.title || 'Pieza de Contenido',
                  clientName,
                  clientId: camp.clientId,
                  author: comm.author || 'Usuario',
                  role: comm.role || 'miembro',
                  text: comm.text || '',
                  timestamp: comm.timestamp || new Date().toISOString(),
                  format: content.format,
                  status: content.status,
                  isResolved: comm.isResolved === true,
                  source: 'feedback'
                });
              }
            });

            // 3. Check content.feedbackNotes (direct client note / request on card)
            if (content.feedbackNotes && content.feedbackNotes.trim() !== '') {
              const isDupe = items.some(it => it.contentId === content.id && it.text === content.feedbackNotes);
              if (!isDupe) {
                items.push({
                  id: `${content.id}-note`,
                  campaignId: camp.id,
                  contentId: content.id,
                  contentTitle: content.title || 'Pieza de Contenido',
                  clientName,
                  clientId: camp.clientId,
                  author: 'Observación en Tarjeta',
                  role: 'cliente',
                  text: content.feedbackNotes,
                  timestamp: content.createdAt || new Date().toISOString(),
                  format: content.format,
                  status: content.status,
                  isResolved: content.feedbackResolved === true,
                  source: 'note'
                });
              }
            }
          });
        });
      });
    });

    // ALWAYS SORT: Newest first (highest timestamp), oldest last
    return items.sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp));
  }, [campaigns, clients]);

  // Unique list of authors for quick filtering from real system contacts
  const authorOptions = useMemo(() => {
    const map = new Map<string, number>();
    allCardComments.forEach(comm => {
      const name = comm.author?.trim();
      if (name) {
        map.set(name, (map.get(name) || 0) + 1);
      }
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [allCardComments]);

  // Counts of comments
  const unresolvedCommentsCount = useMemo(() => {
    return allCardComments.filter(c => !c.isResolved).length;
  }, [allCardComments]);

  const resolvedCommentsCount = useMemo(() => {
    return allCardComments.filter(c => c.isResolved).length;
  }, [allCardComments]);

  // Filtered notifications: also strictly newest first
  const filteredNotifications = useMemo(() => {
    return notifications
      .filter(notif => {
        if (selectedClientId !== 'all' && notif.clientId && notif.clientId !== selectedClientId) {
          return false;
        }
        if (filterType === 'comment' && notif.type !== 'comment') return false;
        if (filterType === 'system' && notif.type !== 'sistema' && notif.type !== 'change') return false;
        if (filterType === 'unread' && notif.read) return false;

        if (searchTerm.trim() !== '') {
          const query = searchTerm.toLowerCase();
          return (
            (notif.title && notif.title.toLowerCase().includes(query)) ||
            (notif.body && notif.body.toLowerCase().includes(query))
          );
        }
        return true;
      })
      .sort((a, b) => parseTimestamp(b.createdAt) - parseTimestamp(a.createdAt));
  }, [notifications, selectedClientId, filterType, searchTerm]);

  // Filtered comments: strictly newest first
  const filteredComments = useMemo(() => {
    return allCardComments
      .filter(comm => {
        if (selectedClientId !== 'all' && comm.clientId !== selectedClientId) return false;
        
        // Resolution status filter
        if (commentStatusFilter === 'unresolved' && comm.isResolved) return false;
        if (commentStatusFilter === 'resolved' && !comm.isResolved) return false;

        // Author filter
        if (selectedAuthor !== 'all' && comm.author.toLowerCase() !== selectedAuthor.toLowerCase()) return false;

        // Search term
        if (searchTerm.trim() !== '') {
          const query = searchTerm.toLowerCase();
          return (
            comm.contentTitle.toLowerCase().includes(query) ||
            comm.text.toLowerCase().includes(query) ||
            comm.author.toLowerCase().includes(query) ||
            comm.clientName.toLowerCase().includes(query) ||
            (comm.format && comm.format.toLowerCase().includes(query)) ||
            (comm.status && comm.status.toLowerCase().includes(query))
          );
        }
        return true;
      })
      .sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp));
  }, [allCardComments, selectedClientId, commentStatusFilter, selectedAuthor, searchTerm]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleSendReply = async (comm: CardCommentItem) => {
    if (!replyText.trim() || !onAddCommentToContent) return;
    setIsSubmittingReply(true);
    try {
      await onAddCommentToContent(
        comm.campaignId,
        comm.contentId,
        replyText.trim(),
        currentUser?.name || 'Usuario'
      );
      setReplyText('');
      setActiveReplyId(null);
    } finally {
      setIsSubmittingReply(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-32">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-slate-200/60 pb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl shadow-sm">
              <Bell size={24} />
            </div>
            <h2 className="text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-none">
              Centro de Notificaciones <span className="text-blue-600">& Comentarios</span>
            </h2>
          </div>
          <p className="text-xs font-black text-slate-400 uppercase tracking-[0.2em] italic ml-1">
            Visualiza alertas del sistema y gestiona todos los comentarios en tarjetas ordenados por fecha reciente
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por contacto, cliente, texto..."
              className="bg-white border border-slate-200 rounded-2xl pl-10 pr-4 py-2.5 text-xs font-bold text-slate-700 placeholder-slate-400 outline-none focus:border-blue-500 shadow-xs w-72 transition-all focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>
      </div>

      {/* Client Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 custom-scrollbar">
        <button
          type="button"
          onClick={() => setSelectedClientId('all')}
          className={`px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all shrink-0 cursor-pointer ${
            selectedClientId === 'all'
              ? 'bg-[#0F172A] text-white shadow-md'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Todas las Marcas ({clients.length})
        </button>
        {clients.map(c => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedClientId(c.id)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all shrink-0 cursor-pointer ${
              selectedClientId === c.id
                ? 'bg-[#0F172A] text-white shadow-md'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="w-5 h-5 rounded-full bg-slate-100 overflow-hidden flex items-center justify-center shrink-0 text-[10px] font-bold text-slate-600">
              {c.logo ? <img src={c.logo} alt={c.name} className="w-full h-full object-cover" /> : (c.fantasyName || c.name)[0]}
            </div>
            {c.fantasyName || c.name}
          </button>
        ))}
      </div>

      {/* Main Container: Single vertical column with Card Comments first, then System Notifications below */}
      <div className="space-y-8">
        
        {/* SECTION 2: Card & Client Comments Stream (First) */}
        <div className="bg-white rounded-[32px] border-2 border-slate-100 p-6 md:p-8 shadow-sm space-y-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl">
                <MessageSquare size={18} />
              </div>
              <div>
                <h3 className="text-lg font-black text-[#0F172A] uppercase italic tracking-tighter flex items-center gap-2">
                  Comentarios en Tarjetas
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {filteredComments.length}
                  </span>
                </h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Primero los más recientes • Al final los más antiguos
                </p>
              </div>
            </div>

            {/* Status counts pills */}
            <div className="flex items-center gap-1.5">
              <span className={`px-2.5 py-1 rounded-xl font-black text-[9px] uppercase tracking-wider flex items-center gap-1.5 ${
                unresolvedCommentsCount > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'
              }`}>
                <span className={`w-2 h-2 rounded-full ${unresolvedCommentsCount > 0 ? 'bg-amber-500 animate-pulse' : 'bg-slate-400'}`} />
                {unresolvedCommentsCount} Pendientes
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-800 font-black text-[9px] uppercase tracking-wider">
                {resolvedCommentsCount} Resueltos
              </span>
            </div>
          </div>

          {/* Filter Bar 1: Status Filter Tabs (Pendientes vs Todos vs Resueltos) */}
          <div className="flex items-center bg-slate-100 p-1.5 rounded-2xl gap-1">
            <button
              type="button"
              onClick={() => setCommentStatusFilter('unresolved')}
              className={`flex-1 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                commentStatusFilter === 'unresolved'
                  ? 'bg-amber-500 text-white shadow-md'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <AlertCircle size={13} />
              <span>Pendientes ({unresolvedCommentsCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setCommentStatusFilter('all')}
              className={`flex-1 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all text-center cursor-pointer ${
                commentStatusFilter === 'all'
                  ? 'bg-[#0F172A] text-white shadow-md'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              Todos ({allCardComments.length})
            </button>
            <button
              type="button"
              onClick={() => setCommentStatusFilter('resolved')}
              className={`flex-1 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                commentStatusFilter === 'resolved'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <CheckCircle size={13} />
              <span>Resueltos ({resolvedCommentsCount})</span>
            </button>
          </div>

          {/* Filter Bar 2: Author Quick Filter from Real System Contacts */}
          {authorOptions.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mr-1 shrink-0">
                Contacto / Autor:
              </span>
              <button
                type="button"
                onClick={() => setSelectedAuthor('all')}
                className={`px-3 py-1 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all shrink-0 cursor-pointer ${
                  selectedAuthor === 'all'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Todos
              </button>
              {authorOptions.map(({ name, count }) => {
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSelectedAuthor(name)}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all shrink-0 cursor-pointer ${
                      selectedAuthor === name
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <UserIcon size={11} />
                    <span>{name}</span>
                    <span className="opacity-70">({count})</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Comments List (Strictly Newest First, Oldest Last) */}
          <div className="space-y-4 overflow-y-auto max-h-[700px] custom-scrollbar pr-1">
            {filteredComments.map(comm => {
              const avatarBg = getAuthorAvatarColor(comm.author);

              return (
                <div
                  key={comm.id}
                  className={`p-5 rounded-2xl border-2 transition-all space-y-3 group ${
                    !comm.isResolved
                      ? 'bg-amber-50/30 border-amber-200/80 hover:border-amber-400 shadow-sm'
                      : 'bg-slate-50/50 border-slate-200/70 opacity-80 hover:opacity-100'
                  }`}
                >
                  {/* Top Bar: Brand, Format, Status, and Resolution Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-black text-[9px] uppercase tracking-wider">
                        {comm.clientName}
                      </span>
                      {comm.format && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 font-black text-[8px] uppercase tracking-wider">
                          {comm.format}
                        </span>
                      )}
                      {comm.status && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[8px] uppercase tracking-wider border border-indigo-100">
                          Estado: {comm.status}
                        </span>
                      )}
                    </div>

                    {/* Unresolved vs Resolved Flag */}
                    <div className="flex items-center gap-2">
                      {!comm.isResolved ? (
                        <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500 text-white font-black text-[9px] uppercase tracking-wider shadow-xs">
                          <AlertCircle size={11} />
                          <span>Pendiente</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-black text-[9px] uppercase tracking-wider">
                          <CheckCircle size={11} />
                          <span>Resuelto</span>
                        </span>
                      )}
                      <span className="text-[9px] font-bold text-slate-400">
                        {comm.timestamp ? new Date(comm.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : ''}
                      </span>
                    </div>
                  </div>

                  {/* Card Title (Clickable) */}
                  <div 
                    onClick={() => onNavigateToContent(comm.contentId)}
                    className="cursor-pointer group/title"
                  >
                    <h4 className="text-sm font-black text-[#0F172A] uppercase italic tracking-tight group-hover/title:text-blue-600 transition-colors flex items-center gap-2">
                      <span>{comm.contentTitle}</span>
                      <ExternalLink size={13} className="opacity-40 group-hover/title:opacity-100 transition-opacity text-blue-600" />
                    </h4>
                  </div>

                  {/* Comment Author Header & Text Bubble */}
                  <div className={`p-4 rounded-2xl border transition-all ${
                    !comm.isResolved
                      ? 'bg-white border-amber-100 shadow-xs'
                      : 'bg-white/80 border-slate-100'
                  }`}>
                    <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-[10px] text-white ${avatarBg}`}>
                          {comm.author[0]?.toUpperCase() || 'U'}
                        </div>
                        <span className="text-xs font-black uppercase tracking-tight text-slate-800">
                          {comm.author}
                        </span>
                        <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-500">
                          {comm.role}
                        </span>
                      </div>
                      
                      {comm.source === 'note' && (
                        <span className="text-[8px] font-black uppercase text-amber-600 bg-amber-50 px-2 py-0.5 rounded">
                          Observación
                        </span>
                      )}
                    </div>

                    <p className={`text-xs leading-relaxed italic ${
                      comm.isResolved ? 'text-slate-500 line-through' : 'text-slate-800 font-medium'
                    }`}>
                      "{comm.text}"
                    </p>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/50">
                    <div className="flex items-center gap-2">
                      {/* Toggle Resolve Button */}
                      {onToggleResolveComment && (
                        <button
                          type="button"
                          onClick={() => onToggleResolveComment(comm.campaignId, comm.contentId, comm.id, !comm.isResolved)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                            !comm.isResolved
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 hover:bg-amber-100 hover:text-amber-800'
                          }`}
                          title={!comm.isResolved ? "Marcar comentario como resuelto" : "Reabrir como pendiente"}
                        >
                          {!comm.isResolved ? (
                            <>
                              <CheckCircle size={13} />
                              <span>Marcar Resuelto</span>
                            </>
                          ) : (
                            <>
                              <RotateCcw size={13} />
                              <span>Reabrir</span>
                            </>
                          )}
                        </button>
                      )}

                      {/* Quick Reply Button */}
                      {onAddCommentToContent && (
                        <button
                          type="button"
                          onClick={() => {
                            if (activeReplyId === comm.id) {
                              setActiveReplyId(null);
                            } else {
                              setActiveReplyId(comm.id);
                              setReplyText('');
                            }
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                            activeReplyId === comm.id
                              ? 'bg-purple-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-purple-50 hover:text-purple-700'
                          }`}
                        >
                          <CornerDownRight size={13} />
                          <span>{activeReplyId === comm.id ? 'Cancelar' : 'Responder'}</span>
                        </button>
                      )}
                    </div>

                    {/* Open Content Card Button */}
                    <button
                      type="button"
                      onClick={() => onNavigateToContent(comm.contentId)}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-wider transition-all shadow-xs cursor-pointer active:scale-95 ml-auto"
                    >
                      <span>Ir a Tarjeta</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>

                  {/* Inline Quick Reply Input Form */}
                  {activeReplyId === comm.id && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="pt-2"
                    >
                      <div className="flex items-center gap-2 bg-white p-2 rounded-xl border border-purple-200 shadow-xs">
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSendReply(comm);
                            }
                          }}
                          placeholder={`Responder a ${comm.author}...`}
                          className="flex-1 bg-slate-50 border-0 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 placeholder-slate-400 outline-none focus:ring-1 focus:ring-purple-400"
                        />
                        <button
                          type="button"
                          onClick={() => handleSendReply(comm)}
                          disabled={!replyText.trim() || isSubmittingReply}
                          className="px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1 shrink-0"
                        >
                          <Send size={12} />
                          <span>{isSubmittingReply ? 'Enviando...' : 'Enviar'}</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </div>
              );
            })}

            {filteredComments.length === 0 && (
              <div className="py-20 text-center bg-slate-50 border border-slate-100 rounded-3xl space-y-3">
                <MessageSquare size={44} className="mx-auto text-slate-300 opacity-60" />
                <h4 className="text-slate-700 text-sm font-black uppercase tracking-wider">
                  {commentStatusFilter === 'unresolved'
                    ? '¡No hay comentarios pendientes!'
                    : 'No hay comentarios para mostrar'}
                </h4>
                <p className="text-slate-400 text-xs font-medium max-w-sm mx-auto">
                  {commentStatusFilter === 'unresolved'
                    ? 'Todas las observaciones en tarjetas han sido resueltas o no se han registrado comentarios aún.'
                    : 'Ajusta los filtros de búsqueda o marca para ver más resultados.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* SECTION 1: System Notifications (Second) */}
        <div className="bg-white rounded-[32px] border-2 border-slate-100 p-6 md:p-8 shadow-sm space-y-6 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                <Bell size={18} />
              </div>
              <div>
                <h3 className="text-lg font-black text-[#0F172A] uppercase italic tracking-tighter">
                  Alertas del Sistema ({filteredNotifications.length})
                </h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Notificaciones ordenadas de más recientes a más antiguas
                </p>
              </div>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  notifications.forEach(n => {
                    if (!n.read) onUpdateNotification(n.id, { read: true });
                  });
                }}
                className="text-[9px] font-black text-blue-600 hover:text-blue-700 uppercase tracking-widest bg-blue-50 px-3 py-1.5 rounded-xl transition-all cursor-pointer"
              >
                Marcar todas leídas
              </button>
            )}
          </div>

          {/* Subfilter pills for notifications */}
          <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-2xl">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`flex-1 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all text-center ${
                filterType === 'all' ? 'bg-[#0F172A] text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Todas ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('unread')}
              className={`flex-1 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all text-center ${
                filterType === 'unread' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              No leídas ({unreadCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('comment')}
              className={`flex-1 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all text-center ${
                filterType === 'comment' ? 'bg-purple-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Comentarios
            </button>
          </div>

          <div className="space-y-3 overflow-y-auto max-h-[700px] custom-scrollbar pr-1">
            {filteredNotifications.map(notif => (
              <div
                key={notif.id}
                onClick={() => {
                  if (notif.isTask && onSelectTask) {
                    onSelectTask(notif.raw);
                  } else if (notif.target) {
                    onNavigateToContent(notif.target);
                  }
                  if (!notif.read) {
                    onUpdateNotification(notif.id, { read: true });
                  }
                }}
                className={`p-4 md:p-5 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-4 group ${
                  notif.read ? 'bg-slate-50/60 border-slate-100 opacity-80' : 'bg-white border-blue-100 shadow-sm hover:border-blue-300'
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  notif.type === 'comment' ? 'bg-blue-50 text-blue-600' :
                  notif.type === 'change' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
                }`}>
                  {notif.type === 'comment' ? <MessageSquare size={18} /> : notif.type === 'change' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest truncate">
                      {notif.title}
                    </span>
                    <span className="text-[9px] font-bold text-slate-400 shrink-0">
                      {notif.createdAt ? new Date(notif.createdAt).toLocaleDateString() : 'Reciente'}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-800 leading-snug group-hover:text-blue-600 transition-colors">
                    {notif.body}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateNotification(notif.id, { read: !notif.read });
                  }}
                  className={`p-2 rounded-xl transition-all shrink-0 ${
                    notif.read ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600'
                  }`}
                  title={notif.read ? "Marcar como no leída" : "Marcar como leída"}
                >
                  <CheckCircle size={16} />
                </button>
              </div>
            ))}

            {filteredNotifications.length === 0 && (
              <div className="py-20 text-center bg-slate-50 border border-slate-100 rounded-3xl">
                <CheckCircle2 size={40} className="mx-auto text-emerald-500 mb-3 opacity-50" />
                <p className="text-slate-400 text-xs font-black uppercase tracking-widest italic">
                  No hay notificaciones para mostrar
                </p>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
