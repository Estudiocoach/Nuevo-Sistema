import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, CheckCircle2, MessageSquare, Clock, Send, Edit2, CheckCircle, ExternalLink, Trash2, LayoutGrid, Palette, Share2, Star, Plus } from 'lucide-react';
import { StoryItem } from '../types';

interface StoryProposalSectionProps {
  stories?: StoryItem[];
  status?: 'Draft' | 'Sent' | 'Approved' | 'Review';
  isAdmin: boolean;
  isClient: boolean;
  isDesigner: boolean;
  isPublisher: boolean;
  onUpdateStories: (stories: StoryItem[], status?: 'Draft' | 'Sent' | 'Approved' | 'Review') => void;
}

export const StoryProposalSection: React.FC<StoryProposalSectionProps> = ({ 
  stories = [], 
  status = 'Draft',
  isAdmin, 
  isClient, 
  isDesigner, 
  isPublisher,
  onUpdateStories 
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  
  // Ensure we have exactly 1 story item
  const displayStories = [...stories];
  if (displayStories.length === 0) {
    displayStories.push({
      id: `story-sprint-${Date.now()}`,
      title: '',
      copy: '',
      status: 'Pendiente'
    });
  } else if (displayStories.length > 1) {
    // Trim to 1 if there were more before
    displayStories.length = 1;
  }

  const handleUpdateItem = (updates: Partial<StoryItem>) => {
    const newStories = [{ ...displayStories[0], ...updates }];
    onUpdateStories(newStories, status);
  };

  const handleSendProposal = () => {
    onUpdateStories(displayStories, 'Sent');
  };

  const handleClientResolve = (newStatus: 'Approved' | 'Review') => {
    const updatedStories: StoryItem[] = displayStories.map(s => ({
      ...s,
      status: (newStatus === 'Approved' ? 'Aprobado' : 'Review') as StoryItem['status']
    }));
    onUpdateStories(updatedStories, newStatus);
  };

  const isVisibleForDesigner = (storyStatus: string) => storyStatus === 'Aprobado';
  const isVisibleForPublisher = (storyStatus: string) => storyStatus === 'Aprobado' || storyStatus === 'Publicado';

  const story = displayStories[0];
  const canSee = isAdmin || 
               (isClient && status !== 'Draft') ||
               (isDesigner && isVisibleForDesigner(story.status)) ||
               (isPublisher && isVisibleForPublisher(story.status));

  const isApproved = status === 'Approved';
  const isEditable = !isApproved && (isAdmin || isClient || isPublisher);

  return (
    <div className="mt-8 pt-8 border-t border-slate-100">
      <div className="flex flex-col md:flex-row md:items-center justify-between w-full gap-4 mb-6">
        <button 
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex items-center gap-4 transition-all hover:opacity-80 group text-left"
        >
          <div className="w-12 h-12 rounded-2xl bg-pink-100 text-pink-600 flex items-center justify-center shadow-lg shadow-pink-100/50 group-hover:scale-110 transition-transform">
            <Sparkles size={24} />
          </div>
          <div>
            <h4 className="text-sm font-black text-[#0F172A] uppercase tracking-tighter italic">Estrategia de Historias del Sprint</h4>
            <div className="flex items-center gap-3 mt-0.5">
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{story.status === 'Publicado' ? '1/1' : '0/1'} Difundidas</p>
              <div className="w-1 h-1 rounded-full bg-slate-200" />
              <span className={`text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-[0.1em] ${
                status === 'Draft' ? 'bg-slate-100 text-slate-500' :
                status === 'Sent' ? 'bg-blue-600 text-white shadow-lg shadow-blue-100' :
                status === 'Approved' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-100' :
                'bg-amber-500 text-white shadow-lg shadow-amber-100'
              }`}>
                {status === 'Draft' ? 'Borrador' : status === 'Sent' ? 'Enviado' : status === 'Approved' ? 'Aprobado' : 'Ajustes'}
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
            {isAdmin && status === 'Draft' && (
              <button 
                onClick={handleSendProposal}
                className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-700 transition-all shadow-xl shadow-blue-200"
              >
                <Send size={14} /> Lanzar Propuesta
              </button>
            )}
        </div>
      </div>

      <AnimatePresence>
        {isExpanded && canSee && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            {isClient && status === 'Sent' && (
              <div className="bg-[#0F172A] p-8 rounded-[32px] mb-8 mt-2 shadow-2xl shadow-slate-300">
                <div className="flex items-center gap-4 mb-6">
                    <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg">
                        <CheckCircle2 size={24} />
                    </div>
                    <div>
                        <p className="text-sm font-black text-white uppercase italic tracking-tighter">Auditoría de Historias</p>
                        <p className="text-[10px] text-white/50 font-bold uppercase tracking-widest">Revisa la narrativa comercial del sprint</p>
                    </div>
                </div>
                <div className="flex gap-4">
                  <button 
                    onClick={() => handleClientResolve('Review')}
                    className="flex-1 py-4 bg-white/5 hover:bg-white/10 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border border-white/10"
                  >
                    Pedir Ajustes
                  </button>
                  <button 
                    onClick={() => handleClientResolve('Approved')}
                    className="flex-1 py-4 bg-blue-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-700 shadow-xl shadow-blue-500/20 transition-all"
                  >
                    Aprobar Estrategia
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 pt-4">
                  <div className="bg-white border border-slate-100 rounded-[32px] p-6 space-y-4 relative group hover:border-pink-200 hover:shadow-2xl hover:shadow-slate-100 transition-all max-w-2xl">
                    <div className="flex items-center justify-between gap-4">
                       <div className="flex items-center gap-3">
                           <div className="w-8 h-8 rounded-xl bg-pink-50 text-pink-500 flex items-center justify-center text-[10px] font-black italic">
                              1
                           </div>
                           <h5 className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest italic opacity-40">Pieza de Contenido</h5>
                       </div>
                       <StatusBadge status={story.status} />
                    </div>
                    
                    {isEditable ? (
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-2">Título</label>
                          <input 
                            placeholder="Escribe el título de la historia..."
                            value={story.title}
                            onChange={(e) => handleUpdateItem({ title: e.target.value })}
                            className="w-full bg-slate-50 border-2 border-transparent rounded-[18px] px-5 py-3 text-xs font-bold text-[#0F172A] outline-none focus:border-pink-200 focus:bg-white transition-all shadow-inner"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-2">Descripción</label>
                          <textarea 
                            placeholder="Describe la propuesta..."
                            value={story.copy}
                            onChange={(e) => handleUpdateItem({ copy: e.target.value })}
                            className="w-full bg-slate-50 border-2 border-transparent rounded-[22px] px-5 py-4 text-xs font-medium text-[#0F172A] outline-none focus:border-pink-200 focus:bg-white transition-all min-h-[100px] resize-none shadow-inner leading-relaxed"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4 bg-slate-50/50 p-6 rounded-[28px] border border-slate-50">
                        <div>
                          <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Título:</label>
                          <p className="text-xs font-black text-[#0F172A] leading-tight">{story.title || 'Pendiente de Definición'}</p>
                        </div>
                        <div>
                          <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Descripción:</label>
                          <p className="text-xs text-[#475569] font-medium leading-relaxed italic">"{story.copy || 'Sin propuesta definida para esta pieza...'}"</p>
                        </div>
                      </div>
                    )}

                    {/* CM Publishing */}
                    {isPublisher && story.status === 'Aprobado' && (
                       <button 
                        onClick={() => handleUpdateItem({ status: 'Publicado' })}
                        className="w-full py-4 bg-[#0F172A] text-white rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] mt-2 hover:bg-emerald-600 transition-all shadow-xl shadow-slate-200 italic"
                       >
                        Difundir Historia
                       </button>
                    )}

                    {/* Production Indicators for Designer/Admin */}
                    {isVisibleForDesigner(story.status) && (isDesigner || isAdmin) && (
                       <div className="flex items-center gap-3 p-4 bg-blue-50 rounded-2xl border border-blue-100">
                          <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center animate-pulse">
                            <Palette size={14} />
                          </div>
                          <span className="text-[9px] font-black text-blue-800 uppercase tracking-widest italic">Activo listo para Producción Gráfica</span>
                       </div>
                    )}
                  </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const StatusBadge = ({ status }: { status: string }) => {
  const styles = {
    Pendiente: 'bg-slate-100 text-slate-500',
    Review: 'bg-amber-100 text-amber-600',
    Aprobado: 'bg-emerald-100 text-emerald-600',
    Publicado: 'bg-[#0F172A] text-white'
  };
  return <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest ${styles[status as keyof typeof styles]}`}>{status}</span>;
}
