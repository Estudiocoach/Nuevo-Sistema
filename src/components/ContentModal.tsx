import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  X, Plus, CheckCircle2, Clock, MessageSquare, 
  TrendingUp, ExternalLink, ClipboardCheck, Layers, FolderPlus, Folder, Send 
} from 'lucide-react';
import { CalendarContent, Property, ContentMetrics, Shooting, ElementValue, User, CampaignStatus, ContentComment } from '../types';
import { getStatusColor } from '../lib/statusStyles';
import { db } from '../services/firebase';
import { collection, addDoc } from 'firebase/firestore';

interface ContentModalProps {
  selectedContent: CalendarContent;
  setSelectedContent: (c: CalendarContent | null) => void;
  updateContentField: (id: string, field: keyof CalendarContent, value: any) => void;
  updateContentFields: (id: string, updates: Partial<CalendarContent>) => void;
  updateContentMetrics: (id: string, metrics: ContentMetrics) => void;
  approveContent: (id: string) => void;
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
}

const getCountdown = (dateString: string | undefined, status?: CampaignStatus): string | null => {
  if (status === 'Publicado' || status === 'Aprobado' || (status as string) === 'Hecho') return null;
  if (!dateString) return null;
  const target = new Date(dateString + 'T00:00:00');
  if (isNaN(target.getTime())) return null;
  
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const targetMidnight = new Date(target);
  targetMidnight.setHours(0, 0, 0, 0);
  
  const diffTime = targetMidnight.getTime() - now.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays < 0) return 'Vencido';
  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Mañana';
  return `Faltan ${diffDays} días`;
};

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
  activeClientId
}: ContentModalProps) {
  // Local state for debounced/blur-based updates
  const [localTitle, setLocalTitle] = React.useState(selectedContent.title);
  const [localScript, setLocalScript] = React.useState(selectedContent.script || '');
  const [localCoverCopy, setLocalCoverCopy] = React.useState(selectedContent.coverCopy || '');
  const [localDescCopy, setLocalDescCopy] = React.useState(selectedContent.descriptionCopy || '');
  const [localDesignCopy, setLocalDesignCopy] = React.useState(selectedContent.designCopy || '');
  const [localRawUrl, setLocalRawUrl] = React.useState(selectedContent.rawContentUrl || selectedContent.photosProcessUrl || '');
  const [localFinalUrl, setLocalFinalUrl] = React.useState(selectedContent.driveFinalUrl || '');
  const [localCoverUrl, setLocalCoverUrl] = React.useState(selectedContent.coverDriveUrl || '');
  const [newCommentText, setNewCommentText] = useState('');
  
  const typingTimeoutRef = React.useRef<{[key: string]: NodeJS.Timeout}>({});
  const [localMetrics, setLocalMetrics] = React.useState(selectedContent.metrics || { views: 0, likes: 0, interactions: 0, shares: 0, clicks: 0 });

  React.useEffect(() => {
    if (localTitle !== selectedContent.title) setLocalTitle(selectedContent.title);
    if (localScript !== (selectedContent.script || '')) setLocalScript(selectedContent.script || '');
    if (localCoverCopy !== (selectedContent.coverCopy || '')) setLocalCoverCopy(selectedContent.coverCopy || '');
    if (localDescCopy !== (selectedContent.descriptionCopy || '')) setLocalDescCopy(selectedContent.descriptionCopy || '');
    if (localDesignCopy !== (selectedContent.designCopy || '')) setLocalDesignCopy(selectedContent.designCopy || '');
    if (localRawUrl !== (selectedContent.rawContentUrl || selectedContent.photosProcessUrl || '')) setLocalRawUrl(selectedContent.rawContentUrl || selectedContent.photosProcessUrl || '');
    if (localFinalUrl !== (selectedContent.driveFinalUrl || '')) setLocalFinalUrl(selectedContent.driveFinalUrl || '');
    if (localCoverUrl !== (selectedContent.coverDriveUrl || '')) setLocalCoverUrl(selectedContent.coverDriveUrl || '');
    setLocalMetrics(selectedContent.metrics || { views: 0, likes: 0, interactions: 0, shares: 0, clicks: 0 });
  }, [
    selectedContent.title, 
    selectedContent.script, 
    selectedContent.coverCopy, 
    selectedContent.descriptionCopy, 
    selectedContent.designCopy, 
    selectedContent.rawContentUrl, 
    selectedContent.photosProcessUrl, 
    selectedContent.driveFinalUrl, 
    selectedContent.coverDriveUrl, 
    selectedContent.metrics,
    selectedContent.id
  ]);

  const handleLiveChange = (field: keyof CalendarContent, value: string, setter: (val: string) => void) => {
    setter(value);
    if (typingTimeoutRef.current[field]) clearTimeout(typingTimeoutRef.current[field]);
    typingTimeoutRef.current[field] = setTimeout(() => {
      updateContentField(selectedContent.id, field, value);
    }, 500);
  };

  const handleBlur = (field: keyof CalendarContent, value: any) => {
    if (selectedContent[field] !== value) {
      updateContentField(selectedContent.id, field, value);
    }
  };

  const handlePhotosUrlBlur = async (value: string) => {
    handleBlur('driveFinalUrl', value);
    if (!value) return;

    if (value.includes('photos.app.goo.gl') || value.includes('photos.google.com')) {
      try {
        const response = await fetch(`/api/google-photos/info?url=${encodeURIComponent(value)}`);
        if (response.ok) {
          const data = await response.json();
          if (data.coverUrl) {
            updateContentField(selectedContent.id, 'coverImageUrl', data.coverUrl);
          }
        }
      } catch (err) {
        console.error("Error fetching google photos info:", err);
      }
    }
  };

  const handleMetricsBlur = () => {
    updateContentMetrics(selectedContent.id, localMetrics);
  };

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
      await addDoc(collection(db, 'notifications'), {
        title: `Nuevo comentario en ${selectedContent.title}`,
        body: `${author}: "${newCommentText}"`,
        type: 'comment',
        clientId: activeClientId,
        target: selectedContent.id,
        read: false,
        createdAt: new Date().toISOString()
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
  const isAprobado = selectedContent.status === 'Aprobado' || selectedContent.status === 'Publicado';
  const effectiveCanEditParams = isAdmin || canEditParameters;
  const canEditCopy = (effectiveCanEditParams || isClient || isPublisher || isEditor || isDesigner) && !isAprobado;
  const canEditScript = (effectiveCanEditParams || isClient || isPublisher) && !isAprobado;
  
  const parentShooting = shootings?.find(s => s.id === selectedContent.shootingId);
  const displayShootingDate = selectedContent.shootingDate || parentShooting?.date;
  const displayShootingLocation = selectedContent.shootingLocation || parentShooting?.location;
  const displayShootingObservations = selectedContent.shootingObservations || parentShooting?.observations;

  const countdownDelivery = getCountdown(selectedContent.deliveryDate, selectedContent.status);
  const countdownPublish = getCountdown(selectedContent.publishDate, selectedContent.status);

  return (
    <motion.div 
      initial={{ y: "100%", opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: "100%", opacity: 0 }}
      transition={{ type: "spring", damping: 25, stiffness: 200 }}
      className="bg-[#F8FAFC] md:rounded-[40px] shadow-2xl w-full h-full md:h-[92vh] md:max-w-6xl overflow-hidden border border-[#E2E8F0] flex flex-col relative"
      onClick={(e) => e.stopPropagation()}
    >
      {/* 1. TITLE AT THE VERY TOP */}
      <div className="flex items-center justify-between p-6 md:p-8 border-b border-slate-200 bg-white sticky top-0 z-[30] shrink-0">
        <div className="flex items-center gap-4 md:gap-6 flex-1 min-w-0">
           <div className={`w-12 h-12 md:w-14 md:h-14 rounded-[20px] flex items-center justify-center text-white shadow-xl shrink-0 ${
              selectedContent.format === 'Reel' ? 'bg-purple-600' :
              selectedContent.format === 'Carrusel' ? 'bg-blue-600' : 'bg-[#0F172A]'
           }`}>
             <Layers size={24} />
           </div>
           <div className="flex-1 min-w-0">
              {canEditCopy ? (
                <input 
                  type="text"
                  value={localTitle}
                  onChange={(e) => handleLiveChange('title', e.target.value, setLocalTitle)}
                  onBlur={() => handleBlur('title', localTitle)}
                  className="w-full text-lg md:text-2xl font-black text-[#0F172A] bg-transparent border-none outline-none focus:ring-4 focus:ring-blue-100 rounded-xl px-2 -ml-2 uppercase italic tracking-tighter truncate"
                />
              ) : (
                <h4 className="text-lg md:text-2xl font-black text-[#0F172A] px-2 -ml-2 uppercase italic tracking-tighter truncate">{selectedContent.title}</h4>
              )}
              <div className="flex items-center gap-3 mt-0.5 px-2 -ml-2">
                 <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest italic">{selectedContent.format}</span>
                 <div className="w-1 h-1 rounded-full bg-slate-200" />
                 <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">ID: {selectedContent.id.slice(0, 6)}</span>
              </div>
           </div>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setSelectedContent(null)} 
            className="p-3 bg-slate-100 text-[#0F172A] hover:bg-slate-200 rounded-full transition-all"
            title="Cerrar"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain custom-scrollbar flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        
        {/* LEFT COLUMN */}
        <div className="flex-1 p-6 md:p-10 space-y-10">
          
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
                        onBlur={handleMetricsBlur}
                        placeholder="0"
                        className="w-full bg-slate-50 border-2 border-transparent focus:border-purple-600 rounded-[20px] px-8 py-5 text-lg font-black text-[#0F172A] outline-none transition-all shadow-inner"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4">
              
              {/* 2. ESTADO Y FECHAS (Una al lado del otro) */}
              <div className="bg-white p-6 rounded-[28px] border border-slate-200 shadow-sm flex flex-wrap items-center gap-4 justify-between">
                {/* Estado */}
                <div className="flex flex-col gap-1.5 flex-1 min-w-[140px]">
                  <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest italic">Estado de la Pieza</label>
                  {effectiveCanEditParams ? (
                    <select
                      value={selectedContent.status === 'Review' ? 'Revisar' : selectedContent.status}
                      onChange={(e) => updateContentField(selectedContent.id, 'status', e.target.value)}
                      className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider italic shadow-sm border-none appearance-none cursor-pointer ${getStatusColor(selectedContent.status)}`}
                    >
                      {['Pendiente', 'Crudo', 'En Edición', 'Revisar', 'Modificando', 'Aprobado', 'Publicado'].map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  ) : (
                    <div className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider italic shadow-sm text-center ${getStatusColor(selectedContent.status)}`}>
                      {selectedContent.status === 'Review' ? 'Revisar' : selectedContent.status}
                    </div>
                  )}
                </div>

                {/* Fecha de Compartido */}
                <div className="flex flex-col gap-1.5 flex-1 min-w-[120px]">
                  <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest italic">Compartido</label>
                  <input 
                    type="date"
                    disabled={!effectiveCanEditParams}
                    value={selectedContent.createdAt ? selectedContent.createdAt.slice(0, 10) : ''}
                    onChange={(e) => updateContentField(selectedContent.id, 'createdAt', e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-[10px] font-bold text-[#0F172A] outline-none"
                    onClick={(e) => (e.target as any).showPicker?.()}
                  />
                </div>

                {/* Fecha de Muestra */}
                <div className="flex flex-col gap-1.5 flex-1 min-w-[120px]">
                  <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest italic">Muestra</label>
                  <input 
                    type="date"
                    disabled={!effectiveCanEditParams}
                    value={selectedContent.sampleDate || ''}
                    onChange={(e) => updateContentField(selectedContent.id, 'sampleDate', e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-[10px] font-bold text-[#0F172A] outline-none"
                    onClick={(e) => (e.target as any).showPicker?.()}
                  />
                </div>

                {/* Fecha de Entrega */}
                <div className="flex flex-col gap-1.5 flex-1 min-w-[120px]">
                  <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest italic">
                    Entrega {countdownDelivery && <span className="text-red-500">({countdownDelivery})</span>}
                  </label>
                  <input 
                    type="date"
                    disabled={!effectiveCanEditParams}
                    value={selectedContent.deliveryDate || ''}
                    onChange={(e) => updateContentField(selectedContent.id, 'deliveryDate', e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-[10px] font-bold text-[#0F172A] outline-none"
                    onClick={(e) => (e.target as any).showPicker?.()}
                  />
                </div>

                {/* Fecha de Publicación */}
                <div className="flex flex-col gap-1.5 flex-1 min-w-[120px]">
                  <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest italic">
                    Publicación {countdownPublish && <span className="text-emerald-600">({countdownPublish})</span>}
                  </label>
                  <input 
                    type="date"
                    disabled={!effectiveCanEditParams}
                    value={selectedContent.publishDate || ''}
                    onChange={(e) => updateContentField(selectedContent.id, 'publishDate', e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-[10px] font-bold text-[#0F172A] outline-none"
                    onClick={(e) => (e.target as any).showPicker?.()}
                  />
                </div>
              </div>

              {/* 3. COMENTARIOS DIRECTOS (Lectura y escritura en esta vista) */}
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
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 text-xs font-medium text-[#0F172A] outline-none focus:border-blue-500"
                  />
                  <button 
                    onClick={handleAddComment}
                    className="px-6 py-3 bg-blue-600 text-white rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-blue-700 transition-all flex items-center gap-2 shadow-lg shadow-blue-200"
                  >
                    <Send size={14} /> Enviar
                  </button>
                </div>
              </section>

              {/* 4. BRIEFING ESTRATÉGICO (Cada espacio de texto DEBAJO DEL OTRO) */}
              <section className="space-y-6 pt-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-black text-xs">02</div>
                  <h3 className="text-sm font-black text-[#0F172A] uppercase tracking-tighter">Briefing Estratégico</h3>
                </div>
                
                {selectedContent.format === 'Reel' || selectedContent.format === 'YouTube' || selectedContent.format === 'TikTok' ? (
                  <div className="space-y-6">
                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-blue-600 uppercase mb-3 block tracking-[0.2em] italic">Guion de Producción (Script)</label>
                      <textarea 
                        disabled={!canEditScript}
                        value={localScript}
                        onChange={(e) => handleLiveChange('script', e.target.value, setLocalScript)}
                        onBlur={(e) => handleBlur('script', e.target.value)}
                        placeholder="Describe los ganchos, el cuerpo y el CTA del video..."
                        className="w-full bg-slate-50/50 border border-slate-200 rounded-2xl p-5 outline-none resize-none min-h-[140px] text-xs font-medium text-[#0F172A] leading-relaxed custom-scrollbar"
                      ></textarea>
                    </div>

                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-slate-400 uppercase mb-3 block tracking-[0.2em]">Copy de la Portada</label>
                      <textarea 
                        disabled={!canEditCopy}
                        value={localCoverCopy}
                        onChange={(e) => handleLiveChange('coverCopy', e.target.value, setLocalCoverCopy)}
                        onBlur={(e) => handleBlur('coverCopy', e.target.value)}
                        placeholder="Texto de alto impacto para el diseño..."
                        className="w-full bg-slate-50/50 border border-slate-200 rounded-2xl p-5 outline-none resize-none min-h-[100px] text-xs font-bold text-[#0F172A] leading-relaxed"
                      ></textarea>
                    </div>

                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-slate-400 uppercase mb-3 block tracking-[0.2em]">Copy de Leyenda (IG/FB)</label>
                      <textarea 
                        disabled={!canEditCopy}
                        value={localDescCopy}
                        onChange={(e) => handleLiveChange('descriptionCopy', e.target.value, setLocalDescCopy)}
                        onBlur={(e) => handleBlur('descriptionCopy', e.target.value)}
                        placeholder="El pie de foto que invita a la acción..."
                        className="w-full bg-slate-50/50 border border-slate-200 rounded-2xl p-5 outline-none resize-none min-h-[100px] text-xs font-bold text-[#0F172A] leading-relaxed"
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
                        onChange={(e) => handleLiveChange('coverCopy', e.target.value, setLocalCoverCopy)}
                        onBlur={(e) => handleBlur('coverCopy', e.target.value)}
                        placeholder="Texto de alto impacto para la portada..."
                        className="w-full bg-slate-50/50 border border-slate-200 rounded-2xl p-5 outline-none resize-none min-h-[100px] text-xs font-bold text-[#0F172A] leading-relaxed"
                      ></textarea>
                    </div>

                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-blue-600 uppercase mb-3 block tracking-[0.2em] italic">Cuerpo del Diseño (Imágenes/Carrusel)</label>
                      <textarea 
                        disabled={!canEditCopy}
                        value={localDesignCopy}
                        onChange={(e) => handleLiveChange('designCopy', e.target.value, setLocalDesignCopy)}
                        onBlur={(e) => handleBlur('designCopy', e.target.value)}
                        placeholder="Define el texto que debe ir incrustado en el diseño..."
                        className="w-full bg-slate-50/50 border border-slate-200 rounded-2xl p-5 outline-none resize-none min-h-[120px] text-xs font-bold text-[#0F172A] leading-relaxed"
                      ></textarea>
                    </div>

                    <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200">
                      <label className="text-[10px] font-black text-slate-400 uppercase mb-3 block tracking-[0.2em]">Copy de Leyenda (IG/FB)</label>
                      <textarea 
                        disabled={!canEditCopy}
                        value={localDescCopy}
                        onChange={(e) => handleLiveChange('descriptionCopy', e.target.value, setLocalDescCopy)}
                        onBlur={(e) => handleBlur('descriptionCopy', e.target.value)}
                        placeholder="Redacta el texto que acompañará a la pieza visual..."
                        className="w-full bg-slate-50/50 border border-slate-200 rounded-2xl p-5 outline-none resize-none min-h-[120px] text-xs font-bold text-[#0F172A] leading-relaxed"
                      ></textarea>
                    </div>
                  </div>
                )}
              </section>

              {/* 5. ASIGNACIÓN DE CUENTA, INMUEBLE Y FORMATO (Al final) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
                <div className="p-5 bg-white rounded-[24px] border border-slate-200 shadow-sm">
                   <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block italic">Asignación de Cuenta</label>
                   <div className="text-[10px] font-black text-blue-600 uppercase italic tracking-tight">Liquidación por Cuenta</div>
                </div>
                <div className="p-5 bg-white rounded-[24px] border border-slate-200 shadow-sm">
                   <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block italic">Inmueble</label>
                   <select 
                     value={selectedContent.propertyId || ''} 
                     onChange={(e) => updateContentField(selectedContent.id, 'propertyId', e.target.value)}
                     disabled={!effectiveCanEditParams && !isEditor && !isDesigner}
                     className="w-full text-[10px] font-black text-[#0F172A] bg-transparent outline-none cursor-pointer uppercase italic"
                   >
                     <option value="">Genérico</option>
                     {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                   </select>
                </div>
                <div className="p-5 bg-white rounded-[24px] border border-slate-200 shadow-sm">
                   <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block italic">Formato</label>
                   {effectiveCanEditParams ? (
                     <select 
                       value={selectedContent.format} 
                       onChange={(e) => updateContentField(selectedContent.id, 'format', e.target.value)}
                       className="w-full text-[10px] font-black text-[#0F172A] bg-transparent outline-none cursor-pointer uppercase italic"
                     >
                       {['Reel', 'Carrusel', 'Foto', 'YouTube', 'TikTok', 'Doc', 'Historia', 'Catálogo WhatsApp', 'Video Horizontal'].map(fmt => <option key={fmt} value={fmt}>{fmt}</option>)}
                     </select>
                   ) : (
                     <div className="text-[10px] font-black text-[#0F172A] uppercase italic">{selectedContent.format}</div>
                   )}
                </div>
              </div>

            </div>
          )}
        </div>

        {/* RIGHT COLUMN (Sidebar): 3 Links + Recording Details */}
        <div className="w-full lg:w-[420px] bg-[#F1F5F9] md:bg-transparent shrink-0 p-6 md:p-10 space-y-8">
          
          {/* 6. LOS 3 LINKS DE LOS CONTENIDOS */}
          <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-sm border border-slate-200 space-y-6">
            <h4 className="text-xs font-black text-[#0F172A] uppercase italic tracking-wider">Links de los Contenidos</h4>
            
            <div className="space-y-4">
              {/* Link 1: Crudos */}
              {selectedContent.format !== 'Historia' && selectedContent.format !== 'Catálogo WhatsApp' && (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    <Folder size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest block">Crudos</label>
                    <input 
                      type="text"
                      disabled={!isAdmin && !isEditor && !isDesigner}
                      value={localRawUrl}
                      onChange={(e) => setLocalRawUrl(e.target.value)}
                      onBlur={(e) => handleBlur('rawContentUrl', e.target.value)}
                      placeholder="Link de crudos..."
                      className="w-full bg-transparent text-xs font-bold text-[#0F172A] outline-none truncate"
                    />
                  </div>
                  {selectedContent.rawContentUrl && (
                    <a href={selectedContent.rawContentUrl} target="_blank" rel="noopener noreferrer" className="p-2 bg-black text-white rounded-xl">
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
                    {selectedContent.format === 'Historia' ? 'Google Photos' : selectedContent.format === 'Catálogo WhatsApp' ? 'Drive Catálogo' : 'Video Final / Arte'}
                  </label>
                  <input 
                    type="text"
                    disabled={!isAdmin && !isEditor && !isDesigner}
                    value={localFinalUrl}
                    onChange={(e) => setLocalFinalUrl(e.target.value)}
                    onBlur={(e) => selectedContent.format === 'Historia' ? handlePhotosUrlBlur(e.target.value) : handleBlur('driveFinalUrl', e.target.value)}
                    placeholder="Link final..."
                    className="w-full bg-transparent text-xs font-bold text-[#0F172A] outline-none truncate"
                  />
                </div>
                {selectedContent.driveFinalUrl && (
                  <a href={selectedContent.driveFinalUrl} target="_blank" rel="noopener noreferrer" className="p-2 bg-black text-white rounded-xl">
                    <ExternalLink size={14}/>
                  </a>
                )}
              </div>

              {/* Link 3: Portada */}
              {selectedContent.format !== 'Historia' && selectedContent.format !== 'Catálogo WhatsApp' && (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    <Layers size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest block">Portada</label>
                    <input 
                      type="text"
                      disabled={!isAdmin && !isEditor && !isDesigner}
                      value={localCoverUrl}
                      onChange={(e) => setLocalCoverUrl(e.target.value)}
                      onBlur={(e) => handleBlur('coverDriveUrl', e.target.value)}
                      placeholder="Link de portada..."
                      className="w-full bg-transparent text-xs font-bold text-[#0F172A] outline-none truncate"
                    />
                  </div>
                  {selectedContent.coverDriveUrl && (
                    <a href={selectedContent.coverDriveUrl} target="_blank" rel="noopener noreferrer" className="p-2 bg-black text-white rounded-xl">
                      <ExternalLink size={14}/>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 7. DETALLES DE GRABACIÓN */}
          {(selectedContent.format === 'Reel' || selectedContent.format === 'TikTok' || selectedContent.format === 'YouTube') && (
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

          {/* (Modifications section removed entirely per user request) */}

        </div>
      </div>

      {/* FOOTER ACTIONS */}
      <div className="p-6 bg-white border-t border-slate-200 sticky bottom-0 z-[40] shrink-0">
         <div className="max-w-md mx-auto w-full">
            {!isStats && !isPublisher && (
              <div>
                {isClient && (selectedContent.status === 'Review' || selectedContent.status === 'Revisar') ? (
                  <button 
                    onClick={() => approveContent(selectedContent.id)}
                    className="w-full flex items-center justify-center gap-3 py-4 bg-emerald-600 rounded-2xl text-sm font-black text-white hover:bg-emerald-700 transition-all shadow-lg"
                  >
                    <CheckCircle2 size={20} /> CONSOLIDAR Y APROBAR PIEZA
                  </button>
                ) : (isDesigner || isEditor) && selectedContent.status !== 'Revisar' && selectedContent.status !== 'Review' ? (
                  <button 
                    onClick={() => updateContentFields(selectedContent.id, { status: 'Revisar', feedbackResolved: true })}
                    className="w-full flex items-center justify-center gap-3 py-4 bg-blue-600 rounded-2xl text-sm font-black text-white hover:bg-blue-700 transition-all shadow-lg"
                  >
                    🚀 SOLICITAR REVISIÓN TÉCNICA
                  </button>
                ) : (
                   <button 
                    onClick={() => setSelectedContent(null)}
                    className="w-full py-4 bg-[#0F172A] rounded-2xl text-xs font-black text-white uppercase tracking-widest italic"
                  >
                    Cerrar Vista
                  </button>
                )}
              </div>
            )}
            {isStats && (
               <button 
                onClick={() => setSelectedContent(null)}
                className="w-full py-4 bg-[#0F172A] rounded-2xl text-xs font-black text-white uppercase tracking-widest italic"
              >
                Finalizar Análisis
              </button>
            )}
         </div>
      </div>
    </motion.div>
  );
}
