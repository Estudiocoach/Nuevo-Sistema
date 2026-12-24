import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  X, Plus, CheckCircle2, Clock, MessageSquare, 
  TrendingUp, ExternalLink, ClipboardCheck, Layers, FolderPlus, Folder, Send,
  Link2, Check
} from 'lucide-react';
import { CalendarContent, Property, ContentMetrics, Shooting, ElementValue, User, CampaignStatus, ContentComment, Client } from '../types';
import { getStatusColor } from '../lib/statusStyles';
import { createAndNotify } from '../lib/notificationService';
import { getFilteredUsersForContent, getContentCardUrl, copyContentCardLink } from '../lib/campaignUtils';
import { toast } from 'sonner';

interface ContentModalProps {
  selectedContent: CalendarContent;
  setSelectedContent: (c: CalendarContent | null) => void;
  updateContentField: (id: string, field: keyof CalendarContent, value: any) => Promise<void> | void;
  updateContentFields: (id: string, updates: Partial<CalendarContent>) => Promise<void> | void;
  updateContentMetrics: (id: string, metrics: ContentMetrics) => void;
  approveContent: (id: string) => Promise<void> | void;
  isAdmin: boolean;
  isClient: boolean;
  isPublisher: boolean;
  isEditor: boolean;
  isDesigner: boolean;
  isStats: boolean;
  canEditParameters?: boolean;
  properties: Property[];
  elementValues: ElementValue[];
  users: User[];
  shootings?: Shooting[];
  setIsFeedbackModalOpen: (open: boolean) => void;
  currentUser?: User | null;
  activeClientId?: string | null;
  clients?: Client[];
}

export function ContentModal({
  selectedContent,
  setSelectedContent,
  updateContentField,
  updateContentFields,
  updateContentMetrics,
  approveContent,
  isAdmin,
  isClient,
  isPublisher,
  isEditor,
  isDesigner,
  isStats,
  canEditParameters = false,
  properties,
  elementValues,
  users,
  shootings,
  setIsFeedbackModalOpen,
  currentUser,
  activeClientId,
  clients
}: ContentModalProps) {
  // Local state for ALL editable fields (buffered until the modal is closed)
  const [localTitle, setLocalTitle] = React.useState(selectedContent.title);
  const [localScript, setLocalScript] = React.useState(selectedContent.script || '');
  const [localCoverCopy, setLocalCoverCopy] = React.useState(selectedContent.coverCopy || '');
  const [localDescCopy, setLocalDescCopy] = React.useState(selectedContent.descriptionCopy || '');
  const [localDesignCopy, setLocalDesignCopy] = React.useState(selectedContent.designCopy || '');
  const [localRawUrl, setLocalRawUrl] = React.useState(selectedContent.rawContentUrl || selectedContent.photosProcessUrl || '');
  const [localFinalUrl, setLocalFinalUrl] = React.useState(selectedContent.driveFinalUrl || '');
  const [localCoverUrl, setLocalCoverUrl] = React.useState(selectedContent.coverDriveUrl || '');
  const [localStatus, setLocalStatus] = React.useState(selectedContent.status);
  const [localFormat, setLocalFormat] = React.useState(selectedContent.format);
  const [localPropertyId, setLocalPropertyId] = React.useState(selectedContent.propertyId || '');
  const [localMemberId, setLocalMemberId] = React.useState(selectedContent.memberId || '');
  const [localCreatedAt, setLocalCreatedAt] = React.useState(selectedContent.createdAt ? selectedContent.createdAt.slice(0, 10) : '');
  const [localDeliveryDate, setLocalDeliveryDate] = React.useState(selectedContent.deliveryDate || '');
  const [localPublishDate, setLocalPublishDate] = React.useState(selectedContent.publishDate || '');
  const [localDeliveryCompleted, setLocalDeliveryCompleted] = React.useState(selectedContent.deliveryCompleted || false);
  const [localPublishCompleted, setLocalPublishCompleted] = React.useState(selectedContent.publishCompleted || false);
  const [localMetrics, setLocalMetrics] = React.useState(selectedContent.metrics || { views: 0, likes: 0, interactions: 0, shares: 0, clicks: 0 });
  const [newCommentText, setNewCommentText] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);

  const shareUrl = getContentCardUrl(selectedContent.id);
  const handleCopyCardLink = async () => {
    const ok = await copyContentCardLink(selectedContent.id);
    if (ok) {
      setLinkCopied(true);
      toast.success('Link de la tarjeta copiado al portapapeles');
      setTimeout(() => setLinkCopied(false), 2000);
    } else {
      toast.error('No se pudo copiar el link');
    }
  };

  // Synchronize local state whenever selectedContent ID changes
  React.useEffect(() => {
    setLocalTitle(selectedContent.title);
    setLocalScript(selectedContent.script || '');
    setLocalCoverCopy(selectedContent.coverCopy || '');
    setLocalDescCopy(selectedContent.descriptionCopy || '');
    setLocalDesignCopy(selectedContent.designCopy || '');
    setLocalRawUrl(selectedContent.rawContentUrl || selectedContent.photosProcessUrl || '');
    setLocalFinalUrl(selectedContent.driveFinalUrl || '');
    setLocalCoverUrl(selectedContent.coverDriveUrl || '');
    setLocalStatus(selectedContent.status);
    setLocalFormat(selectedContent.format);
    setLocalPropertyId(selectedContent.propertyId || '');
    setLocalMemberId(selectedContent.memberId || '');
    setLocalCreatedAt(selectedContent.createdAt ? selectedContent.createdAt.slice(0, 10) : '');
    setLocalDeliveryDate(selectedContent.deliveryDate || '');
    setLocalPublishDate(selectedContent.publishDate || '');
    setLocalDeliveryCompleted(selectedContent.deliveryCompleted || false);
    setLocalPublishCompleted(selectedContent.publishCompleted || false);
    setLocalMetrics(selectedContent.metrics || { views: 0, likes: 0, interactions: 0, shares: 0, clicks: 0 });
    setLinkCopied(false);
  }, [selectedContent.id]);

  React.useEffect(() => {
    setLocalStatus(selectedContent.status);
  }, [selectedContent.status]);

  const buildPendingUpdates = (extraUpdates?: Partial<CalendarContent>): Partial<CalendarContent> => {
    const updates: Partial<CalendarContent> = {};

    if (localTitle.trim() && localTitle.trim() !== selectedContent.title) updates.title = localTitle.trim();
    if (localScript !== (selectedContent.script || '')) updates.script = localScript;
    if (localCoverCopy !== (selectedContent.coverCopy || '')) updates.coverCopy = localCoverCopy;
    if (localDescCopy !== (selectedContent.descriptionCopy || '')) updates.descriptionCopy = localDescCopy;
    if (localDesignCopy !== (selectedContent.designCopy || '')) updates.designCopy = localDesignCopy;
    if (localRawUrl !== (selectedContent.rawContentUrl || selectedContent.photosProcessUrl || '')) {
      updates.rawContentUrl = localRawUrl;
      updates.photosProcessUrl = localRawUrl;
    }
    if (localFinalUrl !== (selectedContent.driveFinalUrl || '')) updates.driveFinalUrl = localFinalUrl;
    if (localCoverUrl !== (selectedContent.coverDriveUrl || '')) updates.coverDriveUrl = localCoverUrl;
    if (localStatus !== selectedContent.status) updates.status = localStatus as any;
    if (localFormat !== selectedContent.format) updates.format = localFormat as any;
    if (localPropertyId !== (selectedContent.propertyId || '')) updates.propertyId = localPropertyId;
    if (localMemberId !== (selectedContent.memberId || '')) updates.memberId = localMemberId;
    if (localCreatedAt && localCreatedAt !== (selectedContent.createdAt ? selectedContent.createdAt.slice(0, 10) : '')) {
      updates.createdAt = new Date(localCreatedAt).toISOString();
    }
    if (localDeliveryDate !== (selectedContent.deliveryDate || '')) updates.deliveryDate = localDeliveryDate;
    if (localPublishDate !== (selectedContent.publishDate || '')) updates.publishDate = localPublishDate;
    if (localDeliveryCompleted !== !!selectedContent.deliveryCompleted) updates.deliveryCompleted = localDeliveryCompleted;
    if (localPublishCompleted !== !!selectedContent.publishCompleted) updates.publishCompleted = localPublishCompleted;
    if (JSON.stringify(localMetrics) !== JSON.stringify(selectedContent.metrics || {})) {
      updates.metrics = localMetrics;
    }

    return extraUpdates ? { ...updates, ...extraUpdates } : updates;
  };

  // SINGLE UNIFIED SAVE FUNCTION: Called when closing or finalizing the card modal
  const handleSaveAndClose = async (extraUpdates?: Partial<CalendarContent>) => {
    const updates = buildPendingUpdates(extraUpdates);

    if (Object.keys(updates).length > 0) {
      await updateContentFields(selectedContent.id, updates);
    }

    // Google Photos automated thumbnail extraction
    if (localFinalUrl && (localFinalUrl.includes('photos.app.goo.gl') || localFinalUrl.includes('photos.google.com'))) {
      try {
        const response = await fetch(`/api/google-photos/info?url=${encodeURIComponent(localFinalUrl)}`);
        const contentType = response.headers.get('content-type');
        if (response.ok && contentType && contentType.includes('application/json')) {
          const data = await response.json();
          if (data.coverUrl) {
            await updateContentField(selectedContent.id, 'coverImageUrl', data.coverUrl);
          }
        }
      } catch (err) {
        console.error("Error fetching google photos info:", err);
      }
    }

    setSelectedContent(null);
  };

  // Prevent background scrolling while modal is open
  React.useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Close and save on Escape key
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSaveAndClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSaveAndClose]);

  const handleAddComment = async () => {
    if (!newCommentText.trim()) return;
    const role = isAdmin ? 'admin' : (isDesigner ? 'designer' : (isClient ? 'client' : (isEditor ? 'editor' : 'publisher')));
    const author = (currentUser?.name && currentUser.name.trim() !== 'Cargando...') ? currentUser.name : (isAdmin ? 'Admin' : 'Usuario');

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
    setNewCommentText('');

    try {
      await createAndNotify({
        title: `Nuevo comentario en ${localTitle || selectedContent.title}`,
        body: `${author}: "${newCommentText}"`,
        type: 'comment',
        clientId: activeClientId || undefined,
        target: selectedContent.id,
        authorId: currentUser?.id,
      });
    } catch (e) {
      console.warn("Could not create notification:", e);
    }
  };

  const handleToggleResolveComment = (commentId: string) => {
    const updatedComments = (selectedContent.comments || []).map(c => 
      c.id === commentId ? { ...c, isResolved: !c.isResolved } : c
    );
    updateContentField(selectedContent.id, 'comments', updatedComments);
  };

  // Role permissions
  const isAprobado = localStatus === 'Aprobado' || localStatus === 'Publicado';
  const effectiveCanEditParams = isAdmin || canEditParameters;
  const isAssignedPublisher =
    isPublisher &&
    Boolean(currentUser?.id && (selectedContent.memberId === currentUser.id || localMemberId === currentUser.id));
  const canEditProductionLinks =
    isAdmin ||
    isEditor ||
    isDesigner ||
    isAssignedPublisher ||
    (isPublisher && (localFormat === 'Historia' || localFormat === 'Catálogo WhatsApp'));
  const canEditCopy = (effectiveCanEditParams || isClient || isPublisher || isEditor || isDesigner) && !isAprobado;
  const canEditScript = (effectiveCanEditParams || isClient || isPublisher) && !isAprobado;
  
  const parentShooting = shootings?.find(s => s.id === selectedContent.shootingId);
  const displayShootingDate = selectedContent.shootingDate || parentShooting?.date;
  const displayShootingLocation = selectedContent.shootingLocation || parentShooting?.location;
  const displayShootingObservations = selectedContent.shootingObservations || parentShooting?.observations;

  return (
    <div 
      className="fixed inset-0 z-[200] flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-[#0F172A]/80 backdrop-blur-sm"
      onClick={() => { void handleSaveAndClose(); }}
    >
      <motion.div 
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="bg-[#F8FAFC] md:rounded-[40px] shadow-2xl w-full h-full md:h-[92vh] md:max-w-6xl overflow-hidden border border-[#E2E8F0] flex flex-col relative"
        onClick={(e) => e.stopPropagation()}
      >
      {/* 1. TITLE AT THE VERY TOP */}
      <div className="flex items-center justify-between gap-2.5 p-3.5 sm:p-6 md:p-8 border-b border-slate-200 bg-white sticky top-0 z-[30] shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-4 md:gap-6 flex-1 min-w-0">
           <div className={`w-10 h-10 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-2xl md:rounded-[20px] flex items-center justify-center text-white shadow-xl shrink-0 ${
              localFormat === 'Reel' || localFormat === 'TikTok' ? 'bg-purple-600' :
              localFormat === 'YouTube' || localFormat === 'Video Horizontal' ? 'bg-red-600' :
              localFormat === 'Carrusel' ? 'bg-blue-600' : 'bg-[#0F172A]'
           }`}>
             <Layers size={20} className="sm:w-6 sm:h-6" />
           </div>
           <div className="flex-1 min-w-0">
              {canEditCopy ? (
                <input 
                  type="text"
                  value={localTitle}
                  onChange={(e) => setLocalTitle(e.target.value)}
                  placeholder="Escribe el título de la tarjeta..."
                  className="w-full text-base sm:text-lg md:text-2xl font-black text-[#0F172A] bg-white border border-slate-300 focus:border-blue-500 rounded-xl px-2.5 sm:px-3 py-1 outline-none shadow-xs uppercase italic tracking-tighter truncate placeholder:text-slate-400"
                />
              ) : (
                <h4 className="text-base sm:text-lg md:text-2xl font-black text-[#0F172A] px-1 sm:px-2 sm:-ml-2 uppercase italic tracking-tighter truncate">{localTitle || selectedContent.title}</h4>
              )}
              <div className="flex items-center gap-2 sm:gap-3 mt-1 px-1 sm:px-2 sm:-ml-2">
                 <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest italic truncate">{localFormat}</span>
                 <div className="w-1 h-1 rounded-full bg-slate-200 shrink-0" />
                 <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest truncate">ID: {selectedContent.id.slice(0, 6)}</span>
              </div>
           </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={handleCopyCardLink}
            className={`px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-full text-[11px] font-black uppercase tracking-wider italic flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer border ${
              linkCopied
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-200'
            }`}
            title="Copiar enlace directo de esta tarjeta"
          >
            {linkCopied ? <Check size={15} /> : <Link2 size={15} />}
            <span className="hidden sm:inline">{linkCopied ? 'Link copiado' : 'Copiar link'}</span>
          </button>
          <button 
            onClick={() => { void handleSaveAndClose(); }} 
            className="p-2.5 sm:p-3 bg-slate-100 text-[#0F172A] hover:bg-slate-200 rounded-full transition-all cursor-pointer shrink-0"
            title="Guardar y Cerrar"
          >
            <X size={18} className="sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain custom-scrollbar flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        
        {/* LEFT COLUMN */}
        <div className="flex-1 p-4 sm:p-6 md:p-10 space-y-6 sm:space-y-10 min-w-0">
          
          {isStats ? (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4">
              <div className="p-8 md:p-12 bg-white rounded-[40px] border-4 border-purple-50 shadow-2xl shadow-purple-100/50">
                <div className="flex items-center gap-4 mb-10">
                  <div className="w-14 h-14 rounded-2xl bg-purple-600 flex items-center justify-center text-white shadow-lg">
                    <TrendingUp size={28} />
                  </div>
                  <div>
                    <h5 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tighter leading-none">Matriz de Rendimiento</h5>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Impacto comercial generado</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {(['views', 'likes', 'interactions', 'shares', 'clicks'] as const).map((metricKey) => (
                    <div key={metricKey} className="group">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3 block px-1">
                        {metricKey === 'views' ? 'Alcance (Views)' : 
                         metricKey === 'likes' ? 'Valoración (Likes)' : 
                         metricKey === 'interactions' ? 'Diálogo (Coment.)' :
                         metricKey === 'shares' ? 'Difusión (Shares)' : 'Conversión (Leads)'}
                      </label>
                      <input 
                        type="number"
                        disabled={!isAdmin}
                        value={localMetrics[metricKey] || ''}
                        onChange={(e) => {
                          setLocalMetrics(prev => ({
                            ...prev,
                            [metricKey]: parseInt(e.target.value) || 0
                          }));
                        }}
                        placeholder="0"
                        className="w-full bg-slate-50 border-2 border-slate-200 focus:border-purple-600 rounded-[20px] px-8 py-5 text-lg font-black text-[#0F172A] outline-none transition-all shadow-inner"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4">
              
              {/* 1. LAS 2 FECHAS Y SUS CHECKBOXES DE COMPLETADO */}
              <div className="bg-white p-6 md:p-8 rounded-[32px] border border-slate-200 shadow-sm space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-black text-xs">01</div>
                  <h3 className="text-sm font-black text-[#0F172A] uppercase tracking-tighter">Fechas y Control de Entrega</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Fecha de Entrega */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-black text-slate-700 uppercase tracking-wider italic">Entrega</label>
                      <label className="flex items-center gap-1.5 cursor-pointer text-[10px] font-bold text-slate-600">
                        <input 
                          type="checkbox"
                          checked={localDeliveryCompleted}
                          onChange={(e) => setLocalDeliveryCompleted(e.target.checked)}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        Completado
                      </label>
                    </div>
                    <input 
                      type="date"
                      disabled={!effectiveCanEditParams}
                      value={localDeliveryDate}
                      onChange={(e) => setLocalDeliveryDate(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] outline-none"
                      onClick={(e) => (e.target as any).showPicker?.()}
                    />
                  </div>

                  {/* Fecha de Publicación */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-black text-slate-700 uppercase tracking-wider italic">Publicación</label>
                      <label className="flex items-center gap-1.5 cursor-pointer text-[10px] font-bold text-slate-600">
                        <input 
                          type="checkbox"
                          checked={localPublishCompleted}
                          onChange={(e) => setLocalPublishCompleted(e.target.checked)}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        Completado
                      </label>
                    </div>
                    <input 
                      type="date"
                      disabled={!effectiveCanEditParams}
                      value={localPublishDate}
                      onChange={(e) => setLocalPublishDate(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] outline-none"
                      onClick={(e) => (e.target as any).showPicker?.()}
                    />
                  </div>
                </div>
              </div>

              {/* 3. COMENTARIOS DIRECTOS */}
              <section className="bg-white p-6 md:p-8 rounded-[32px] border border-slate-200 shadow-sm space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <MessageSquare size={20} className="text-blue-600" />
                    <h3 className="text-sm font-black text-[#0F172A] uppercase tracking-tighter">Comentarios y Feedback</h3>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-3 py-1 rounded-full">
                    {(selectedContent.comments || []).length} comentarios
                  </span>
                </div>

                {/* Lista de Comentarios */}
                <div className="space-y-4 max-h-[250px] overflow-y-auto pr-2 custom-scrollbar">
                  {(!selectedContent.comments || selectedContent.comments.length === 0) ? (
                    <p className="text-xs text-slate-400 italic text-center py-6">No hay comentarios aún. Escribe el primero abajo.</p>
                  ) : (
                    selectedContent.comments.map((comment, idx) => (
                      <div key={comment.id || idx} className={`p-4 rounded-[20px] border transition-all space-y-2 ${comment.isResolved ? 'bg-emerald-50/50 border-emerald-200' : 'bg-slate-50 border-slate-100'}`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest">{comment.author}</span>
                            {comment.isResolved && (
                              <span className="text-[8px] font-black bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full uppercase">Resuelto</span>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-[9px] font-bold text-slate-400">{new Date(comment.timestamp).toLocaleString()}</span>
                            <button 
                              onClick={() => handleToggleResolveComment(comment.id)}
                              className={`px-3 py-1 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all ${
                                comment.isResolved 
                                  ? 'bg-emerald-600 text-white shadow-md' 
                                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                              }`}
                            >
                              {comment.isResolved ? '✓ Resuelto' : 'Marcar Resuelto'}
                            </button>
                          </div>
                        </div>
                        <p className={`text-xs font-medium leading-relaxed ${comment.isResolved ? 'text-emerald-900 line-through opacity-80' : 'text-[#0F172A]'}`}>{comment.text}</p>
                      </div>
                    ))
                  )}
                </div>

                {/* Input para nuevo comentario */}
                <div className="flex gap-3 pt-2 border-t border-slate-100">
                  <input 
                    type="text"
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleAddComment(); }}
                    placeholder="Escribe un comentario u observación..."
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 text-xs font-bold text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-blue-500"
                  />
                  <button 
                    onClick={handleAddComment}
                    className="px-6 py-3 bg-blue-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-blue-700 transition-all flex items-center gap-2 shadow-lg shadow-blue-200 cursor-pointer"
                  >
                    <Send size={14} /> Enviar
                  </button>
                </div>
              </section>

              {/* 4. BRIEFING ESTRATÉGICO */}
              <section className="space-y-6 pt-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-black text-xs">02</div>
                  <h3 className="text-sm font-black text-[#0F172A] uppercase tracking-tighter">Briefing Estratégico</h3>
                </div>
                
                {localFormat === 'Reel' || localFormat === 'YouTube' || localFormat === 'TikTok' || localFormat === 'Video Horizontal' ? (
                  <div className="space-y-6">
                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-blue-600 uppercase mb-3 block tracking-[0.2em] italic">Guion de Producción (Script)</label>
                      <textarea 
                        disabled={!canEditScript}
                        value={localScript}
                        onChange={(e) => setLocalScript(e.target.value)}
                        placeholder="Describe los ganchos, el cuerpo y el CTA del video..."
                        className="w-full bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-2xl p-5 outline-none resize-none min-h-[160px] text-xs font-bold text-[#0F172A] placeholder:text-slate-400 leading-relaxed custom-scrollbar shadow-xs"
                      ></textarea>
                    </div>

                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-slate-400 uppercase mb-3 block tracking-[0.2em]">Copy de la Portada</label>
                      <textarea 
                        disabled={!canEditCopy}
                        value={localCoverCopy}
                        onChange={(e) => setLocalCoverCopy(e.target.value)}
                        placeholder="Texto de alto impacto para el diseño..."
                        className="w-full bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-2xl p-5 outline-none resize-none min-h-[100px] text-xs font-bold text-[#0F172A] placeholder:text-slate-400 leading-relaxed shadow-xs"
                      ></textarea>
                    </div>

                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-slate-400 uppercase mb-3 block tracking-[0.2em]">Copy de Leyenda (IG/FB)</label>
                      <textarea 
                        disabled={!canEditCopy}
                        value={localDescCopy}
                        onChange={(e) => setLocalDescCopy(e.target.value)}
                        placeholder="El pie de foto que invita a la acción..."
                        className="w-full bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-2xl p-5 outline-none resize-none min-h-[100px] text-xs font-bold text-[#0F172A] placeholder:text-slate-400 leading-relaxed shadow-xs"
                      ></textarea>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-blue-600 uppercase mb-3 block tracking-[0.2em] italic">Copy de la Portada</label>
                      <textarea 
                        disabled={!canEditCopy}
                        value={localCoverCopy}
                        onChange={(e) => setLocalCoverCopy(e.target.value)}
                        placeholder="Texto de alto impacto para la portada..."
                        className="w-full bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-2xl p-5 outline-none resize-none min-h-[100px] text-xs font-bold text-[#0F172A] placeholder:text-slate-400 leading-relaxed shadow-xs"
                      ></textarea>
                    </div>

                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-blue-600 uppercase mb-3 block tracking-[0.2em] italic">Cuerpo del Diseño (Imágenes/Carrusel)</label>
                      <textarea 
                        disabled={!canEditCopy}
                        value={localDesignCopy}
                        onChange={(e) => setLocalDesignCopy(e.target.value)}
                        placeholder="Define el texto que debe ir incrustado en el diseño..."
                        className="w-full bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-2xl p-5 outline-none resize-none min-h-[120px] text-xs font-bold text-[#0F172A] placeholder:text-slate-400 leading-relaxed shadow-xs"
                      ></textarea>
                    </div>

                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-slate-400 uppercase mb-3 block tracking-[0.2em]">Copy de Leyenda (IG/FB)</label>
                      <textarea 
                        disabled={!canEditCopy}
                        value={localDescCopy}
                        onChange={(e) => setLocalDescCopy(e.target.value)}
                        placeholder="Redacta el texto que acompañará a la pieza visual..."
                        className="w-full bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-2xl p-5 outline-none resize-none min-h-[120px] text-xs font-bold text-[#0F172A] placeholder:text-slate-400 leading-relaxed shadow-xs"
                      ></textarea>
                    </div>
                  </div>
                )}
              </section>

              {/* 5. ASIGNACIÓN DE CUENTA / RESPONSABLE, INMUEBLE Y FORMATO */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
                <div className="p-5 bg-white rounded-[24px] border border-slate-200 shadow-sm">
                   <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block italic">Responsable de Contenido</label>
                   <select 
                     value={localMemberId} 
                     onChange={(e) => setLocalMemberId(e.target.value)}
                     disabled={!effectiveCanEditParams && !isEditor && !isDesigner && !isPublisher && !isAdmin}
                     className="w-full text-[10px] font-black text-[#0F172A] bg-white outline-none cursor-pointer uppercase italic"
                   >
                     <option value="" className="bg-white text-[#0F172A]">Sin Asignar (Genérico)</option>
                     {getFilteredUsersForContent(localFormat, selectedContent.clientId || activeClientId || undefined, clients || [], users, localMemberId).map(u => (
                       <option key={u.id} value={u.id} className="bg-white text-[#0F172A]">
                         {u.name || u.email} ({u.role === 'cm' ? 'CM' : u.role})
                       </option>
                     ))}
                   </select>
                </div>
                <div className="p-5 bg-white rounded-[24px] border border-slate-200 shadow-sm">
                   <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block italic">Inmueble</label>
                   <select 
                     value={localPropertyId} 
                     onChange={(e) => setLocalPropertyId(e.target.value)}
                     disabled={!effectiveCanEditParams && !isEditor && !isDesigner && !isAssignedPublisher}
                     className="w-full text-[10px] font-black text-[#0F172A] bg-white outline-none cursor-pointer uppercase italic"
                   >
                     <option value="" className="bg-white text-[#0F172A]">Genérico</option>
                     {properties.map(p => <option key={p.id} value={p.id} className="bg-white text-[#0F172A]">{p.name}</option>)}
                   </select>
                </div>
                <div className="p-5 bg-white rounded-[24px] border border-slate-200 shadow-sm">
                   <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block italic">Formato</label>
                   {effectiveCanEditParams ? (
                     <select 
                       value={localFormat} 
                       onChange={(e) => setLocalFormat(e.target.value as any)}
                       className="w-full text-[10px] font-black text-[#0F172A] bg-white outline-none cursor-pointer uppercase italic"
                     >
                       {['Reel', 'Carrusel', 'Foto', 'YouTube', 'TikTok', 'Doc', 'Historia', 'Catálogo WhatsApp', 'Video Horizontal'].map(fmt => <option key={fmt} value={fmt} className="bg-white text-[#0F172A]">{fmt}</option>)}
                     </select>
                   ) : (
                     <div className="text-[10px] font-black text-[#0F172A] uppercase italic">{localFormat}</div>
                   )}
                </div>
              </div>

            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Estado y Compartido arriba de Links */}
        <div className="w-full lg:w-[420px] bg-[#F1F5F9] md:bg-transparent shrink-0 p-6 md:p-10 space-y-8">
          
          {/* ESTADO DE LA PIEZA Y FECHA DE COMPARTIDO */}
          <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200 space-y-6">
            <h4 className="text-xs font-black text-[#0F172A] uppercase italic tracking-wider">Estado y Compartido</h4>
            
            <div className="space-y-4">
              {/* Estado */}
              <div className="space-y-1.5">
                <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest italic">Estado de la Pieza</label>
                {effectiveCanEditParams ? (
                  <select
                    value={localStatus === 'Review' ? 'Revisar' : localStatus}
                    onChange={(e) => {
                      const nextStatus = e.target.value as CampaignStatus;
                      setLocalStatus(nextStatus);
                      void updateContentFields(selectedContent.id, { status: nextStatus });
                    }}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider italic shadow-sm border-none appearance-none cursor-pointer ${getStatusColor(localStatus)}`}
                  >
                    {['Pendiente', 'Crudo', 'En Edición', 'Revisar', 'Modificando', 'Aprobado', 'Publicado'].map(s => (
                      <option key={s} value={s} className="bg-white text-[#0F172A]">{s}</option>
                    ))}
                  </select>
                ) : (
                  <div className={`w-full py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider italic shadow-sm text-center ${getStatusColor(localStatus)}`}>
                    {localStatus === 'Review' ? 'Revisar' : localStatus}
                  </div>
                )}
              </div>

              {/* Fecha de Compartido */}
              <div className="space-y-1.5">
                <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest italic">Fecha de Compartido</label>
                <input 
                  type="date"
                  disabled={!effectiveCanEditParams}
                  value={localCreatedAt}
                  onChange={(e) => setLocalCreatedAt(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-[#0F172A] outline-none"
                  onClick={(e) => (e.target as any).showPicker?.()}
                />
              </div>

              {/* Link directo de la tarjeta */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest italic">Link Directo de la Tarjeta</label>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="flex-1 min-w-0 bg-transparent text-[11px] font-bold text-slate-600 outline-none truncate"
                  />
                  <button
                    type="button"
                    onClick={handleCopyCardLink}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider italic flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                      linkCopied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#0F172A] hover:bg-blue-600 text-white'
                    }`}
                  >
                    {linkCopied ? <Check size={12} /> : <Link2 size={12} />}
                    {linkCopied ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* LOS 3 LINKS */}
          <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200 space-y-6">
            <h4 className="text-xs font-black text-[#0F172A] uppercase italic tracking-wider">Links de los Contenidos</h4>
            
            <div className="space-y-4">
              {/* Link 1: Crudos */}
              {localFormat !== 'Historia' && localFormat !== 'Catálogo WhatsApp' && (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    <Folder size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest block">Crudos</label>
                    <input 
                      type="text"
                      disabled={!canEditProductionLinks}
                      value={localRawUrl}
                      onChange={(e) => setLocalRawUrl(e.target.value)}
                      placeholder="Link de crudos..."
                      className="w-full bg-transparent text-xs font-bold text-[#0F172A] placeholder:text-slate-400 outline-none truncate"
                    />
                  </div>
                  {localRawUrl && (
                    <a href={localRawUrl} target="_blank" rel="noopener noreferrer" className="p-2 bg-black text-white rounded-xl">
                      <ExternalLink size={14}/>
                    </a>
                  )}
                </div>
              )}

              {/* Link 2: Final / Google Photos / Catálogo */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={18} />
                </div>
                <div className="flex-1 min-w-0">
                  <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest block">
                    {localFormat === 'Historia' ? 'Google Photos' : localFormat === 'Catálogo WhatsApp' ? 'Drive Catálogo' : 'Video Final / Arte'}
                  </label>
                  <input 
                    type="text"
                    disabled={!canEditProductionLinks}
                    value={localFinalUrl}
                    onChange={(e) => setLocalFinalUrl(e.target.value)}
                    placeholder="Link final..."
                    className="w-full bg-transparent text-xs font-bold text-[#0F172A] placeholder:text-slate-400 outline-none truncate"
                  />
                </div>
                {localFinalUrl && (
                  <a href={localFinalUrl} target="_blank" rel="noopener noreferrer" className="p-2 bg-black text-white rounded-xl">
                    <ExternalLink size={14}/>
                  </a>
                )}
              </div>

              {/* Link 3: Portada */}
              {localFormat !== 'Historia' && localFormat !== 'Catálogo WhatsApp' && (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    <Layers size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest block">Portada</label>
                    <input 
                      type="text"
                      disabled={!canEditProductionLinks}
                      value={localCoverUrl}
                      onChange={(e) => setLocalCoverUrl(e.target.value)}
                      placeholder="Link de portada..."
                      className="w-full bg-transparent text-xs font-bold text-[#0F172A] placeholder:text-slate-400 outline-none truncate"
                    />
                  </div>
                  {localCoverUrl && (
                    <a href={localCoverUrl} target="_blank" rel="noopener noreferrer" className="p-2 bg-black text-white rounded-xl">
                      <ExternalLink size={14}/>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* DETALLES DE GRABACIÓN */}
          {(localFormat === 'Reel' || localFormat === 'TikTok' || localFormat === 'YouTube' || localFormat === 'Video Horizontal') && (
            <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200 space-y-4">
              <div className="flex items-center gap-3">
                <Clock size={18} className="text-amber-600" />
                <h4 className="text-xs font-black text-[#0F172A] uppercase italic tracking-wider">Detalles de Grabación</h4>
              </div>

              <div className="space-y-3 bg-amber-50/40 p-5 rounded-2xl border border-amber-100">
                <div>
                  <label className="text-[8px] font-black text-amber-700 uppercase tracking-widest">Jornada</label>
                  <p className="text-xs font-bold text-[#0F172A]">
                    {parentShooting?.name || (displayShootingDate ? `Programado: ${displayShootingDate}` : 'Sin jornada asignada')}
                  </p>
                </div>
                <div>
                  <label className="text-[8px] font-black text-amber-700 uppercase tracking-widest">Locación</label>
                  <p className="text-xs font-bold text-[#0F172A]">{displayShootingLocation || 'Por definir'}</p>
                </div>
                <div>
                  <label className="text-[8px] font-black text-amber-700 uppercase tracking-widest">Observaciones</label>
                  <p className="text-xs text-slate-600 italic">{displayShootingObservations || 'Sin observaciones'}</p>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* FOOTER ACTIONS */}
      <div className="p-4 sm:p-6 bg-white border-t border-slate-200 sticky bottom-0 z-[40] shrink-0">
         <div className="max-w-md mx-auto w-full flex flex-col gap-3">
            {!isStats && (!isPublisher || isAssignedPublisher) && (
              <>
                {isClient && (localStatus === 'Review' || localStatus === 'Revisar') ? (
                  <button 
                    onClick={async () => {
                      setLocalStatus('Aprobado');
                      await handleSaveAndClose({ status: 'Aprobado' });
                    }}
                    className="w-full flex items-center justify-center gap-3 py-4 bg-emerald-600 rounded-2xl text-sm font-black text-white hover:bg-emerald-700 transition-all shadow-lg cursor-pointer"
                  >
                    <CheckCircle2 size={20} /> CONSOLIDAR Y APROBAR PIEZA
                  </button>
                ) : (isDesigner || isEditor || (isAssignedPublisher && !isAprobado)) && localStatus !== 'Revisar' && localStatus !== 'Review' ? (
                  <button 
                    onClick={async () => {
                      setLocalStatus('Revisar' as any);
                      await handleSaveAndClose({
                        status: 'Revisar',
                        feedbackResolved: true,
                      });
                    }}
                    className="w-full flex items-center justify-center gap-3 py-4 bg-blue-600 rounded-2xl text-sm font-black text-white hover:bg-blue-700 transition-all shadow-lg cursor-pointer"
                  >
                    🚀 SOLICITAR REVISIÓN TÉCNICA
                  </button>
                ) : null}
              </>
            )}
            
            <button 
              onClick={() => { void handleSaveAndClose(); }}
              className="w-full py-4 bg-[#0F172A] hover:bg-slate-800 rounded-2xl text-xs font-black text-white uppercase tracking-widest italic cursor-pointer shadow-md transition-all flex items-center justify-center gap-2"
            >
              <span>{isStats ? 'Finalizar Análisis y Guardar' : 'Guardar Cambios y Cerrar'}</span>
            </button>
         </div>
      </div>
    </motion.div>
  </div>
);
}
