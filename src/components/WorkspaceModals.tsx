import React, { Suspense, lazy, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  CheckCircle,
  MessageSquare,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  AppModule,
  CalendarContent,
  CalendarSprint,
  Client,
  ContentFormat,
  StoryItem,
} from '../types';

const StoryProposalSection = lazy(() =>
  import('./StoryProposalSection').then((m) => ({ default: m.StoryProposalSection }))
);

interface WorkspaceModalsProps {
  selectedContent: CalendarContent | null;
  isFeedbackModalOpen: boolean;
  onCloseFeedbackModal: () => void;
  isProductionView: boolean;
  onResolveComment: (commentId: string) => void;
  onAddComment: (text: string) => Promise<void>;

  isImportModalOpen: boolean;
  onCloseImportModal: () => void;
  isImporting: boolean;
  onDownloadTemplate: () => Promise<void>;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;

  deleteConfirmation: { sprintId: string; weekNumber: number; contentId: string } | null;
  onCloseDeleteConfirmation: () => void;
  onConfirmDeleteContent: () => void;

  addingToWeek: { sprintId: string; weekNumber: number } | null;
  onCloseAddingToWeek: () => void;
  onCreateContent: (title: string, format: ContentFormat) => void;

  deleteSprintConfirmation: string | null;
  onCloseDeleteSprintConfirmation: () => void;
  onConfirmDeleteSprint: () => void;

  selectedStorySprint: string | null;
  onCloseStorySprint: () => void;
  sprints: CalendarSprint[];
  onUpdateStoriesForSprint: (
    sprintId: string,
    stories: StoryItem[],
    status?: 'Draft' | 'Sent' | 'Approved' | 'Review'
  ) => void;

  isClientPickerOpen: boolean;
  onCloseClientPicker: () => void;
  clients: Client[];
  activeClientId: string | null;
  onSelectClient: (clientId: string) => void;
  allowSelectAll?: boolean;

  isSelectingQuickAccess: boolean;
  onCloseQuickAccess: () => void;
  availableQuickAccessModules: AppModule[];
  quickAccessTab: AppModule | null;
  setQuickAccessTab: (m: AppModule | null) => void;
  getQuickAccessInfo: (module: AppModule) => { label: string; icon: React.ReactNode };
}

export const WorkspaceModals: React.FC<WorkspaceModalsProps> = ({
  selectedContent,
  isFeedbackModalOpen,
  onCloseFeedbackModal,
  isProductionView,
  onResolveComment,
  onAddComment,
  isImportModalOpen,
  onCloseImportModal,
  isImporting,
  onDownloadTemplate,
  onFileUpload,
  deleteConfirmation,
  onCloseDeleteConfirmation,
  onConfirmDeleteContent,
  addingToWeek,
  onCloseAddingToWeek,
  onCreateContent,
  deleteSprintConfirmation,
  onCloseDeleteSprintConfirmation,
  onConfirmDeleteSprint,
  selectedStorySprint,
  onCloseStorySprint,
  sprints,
  onUpdateStoriesForSprint,
  isClientPickerOpen,
  onCloseClientPicker,
  clients,
  activeClientId,
  onSelectClient,
  allowSelectAll = true,
  isSelectingQuickAccess,
  onCloseQuickAccess,
  availableQuickAccessModules,
  quickAccessTab,
  setQuickAccessTab,
  getQuickAccessInfo,
}) => {
  const [newCommentText, setNewCommentText] = useState('');
  const [newContentData, setNewContentData] = useState<{ title: string; format: ContentFormat }>({
    title: '',
    format: 'Reel',
  });

  return (
    <>
      <AnimatePresence>
        {isFeedbackModalOpen && selectedContent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
            onClick={onCloseFeedbackModal}
          >
            <motion.div
              initial={{ scale: 0.9, y: 30 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 30 }}
              className="bg-white rounded-3xl sm:rounded-[32px] shadow-2xl w-full max-w-lg max-h-[92dvh] overflow-hidden border border-[#E2E8F0] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-6 md:p-8 flex-1 overflow-hidden flex flex-col min-h-0">
                <div className="flex items-center justify-between gap-3 mb-4 sm:mb-6">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 bg-[#2563EB]/10 rounded-xl flex items-center justify-center shrink-0">
                      <MessageSquare className="text-[#2563EB]" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-lg sm:text-xl font-bold text-[#0F172A] truncate">Historial de Feedback</h4>
                      <p className="text-xs text-[#64748B] truncate">{selectedContent.title}</p>
                    </div>
                  </div>
                  <button
                    onClick={onCloseFeedbackModal}
                    className="text-[#94A3B8] hover:text-[#0F172A] p-2 hover:bg-[#F8FAFC] rounded-full transition-all shrink-0"
                  >
                    <X size={24} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 mb-4 sm:mb-6 pr-1 sm:pr-2 min-h-[200px] sm:min-h-[260px]">
                  <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl text-center mb-4">
                    <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">
                      Tarjeta creada el: {selectedContent.createdAt || 'N/A'}
                    </p>
                  </div>
                  {!selectedContent.comments || selectedContent.comments.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-12 px-8">
                      <div className="w-16 h-16 bg-[#F8FAFC] rounded-full flex items-center justify-center mb-4">
                        <MessageSquare className="text-[#94A3B8] opacity-30" size={32} />
                      </div>
                      <p className="text-[#64748B] text-sm italic">No hay comentarios en este contenido aún.</p>
                    </div>
                  ) : (
                    [...(selectedContent.comments || [])]
                      .sort((a, b) => {
                        const timeA = Date.parse(a.timestamp) || new Date(a.timestamp).getTime() || 0;
                        const timeB = Date.parse(b.timestamp) || new Date(b.timestamp).getTime() || 0;
                        return timeB - timeA;
                      })
                      .map((comment) => (
                        <div
                          key={comment.id}
                          className={`p-4 rounded-2xl border transition-all ${
                            comment.isResolved
                              ? 'bg-emerald-50/50 border-emerald-100 opacity-75'
                              : 'bg-[#F8FAFC] border-[#E2E8F0]'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  comment.role === 'admin' ? 'bg-[#2563EB] text-white' : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {comment.author}
                              </span>
                              <span className="text-[10px] text-[#94A3B8]">{comment.timestamp}</span>
                            </div>
                            {isProductionView && !comment.isResolved && (
                              <button
                                onClick={() => onResolveComment(comment.id)}
                                className="text-[10px] font-bold text-emerald-600 hover:bg-emerald-100 px-2 py-1 rounded-lg transition-all"
                              >
                                Marcar Resuelto
                              </button>
                            )}
                            {comment.isResolved && (
                              <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                                <CheckCircle size={12} /> Resuelto
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-sm leading-relaxed ${
                              comment.isResolved ? 'text-emerald-900/60 line-through' : 'text-[#334155]'
                            }`}
                          >
                            {comment.text}
                          </p>
                        </div>
                      ))
                  )}
                </div>

                <div className="pt-6 border-t border-[#F1F5F9] space-y-3">
                  <textarea
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    placeholder="Escribe un comentario o respuesta..."
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-4 py-3 text-sm outline-none focus:border-[#2563EB] min-h-[80px] resize-none"
                  />
                  <button
                    onClick={async () => {
                      if (!newCommentText.trim()) return;
                      const txt = newCommentText;
                      setNewCommentText('');
                      await onAddComment(txt);
                    }}
                    disabled={!newCommentText.trim()}
                    className="w-full py-3 bg-[#2563EB] text-white rounded-2xl text-sm font-bold disabled:opacity-50 hover:bg-blue-600 transition-all shadow-lg shadow-blue-100"
                  >
                    Enviar Comentario
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isImportModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
            onClick={onCloseImportModal}
          >
            <motion.div
              initial={{ scale: 0.9, y: 30 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 30 }}
              className="bg-white rounded-3xl sm:rounded-[32px] shadow-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto border border-[#E2E8F0]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 sm:p-8">
                <div className="flex items-center justify-between gap-3 mb-6">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 shrink-0">
                      <Upload size={20} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-lg sm:text-xl font-bold text-[#0F172A]">Importar Modelo</h4>
                      <p className="text-xs text-[#64748B]">Sube un archivo Excel/CSV o pega el texto.</p>
                    </div>
                  </div>
                  <button onClick={onCloseImportModal} className="text-[#94A3B8] hover:text-[#0F172A] shrink-0">
                    <X size={24} />
                  </button>
                </div>

                <div className="mb-6 sm:mb-8 relative">
                  <div className="flex justify-end mb-2">
                    <button
                      onClick={onDownloadTemplate}
                      className="text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition-colors uppercase tracking-wider"
                    >
                      Descargar Modelo XLSX
                    </button>
                  </div>
                  <label className="block w-full border-2 border-dashed border-[#E2E8F0] rounded-2xl p-6 sm:p-10 text-center hover:border-emerald-500 hover:bg-emerald-50 cursor-pointer transition-all">
                    <span className="text-sm font-bold text-[#64748B] flex flex-col items-center gap-4">
                      <Upload size={32} className="text-emerald-500" />
                      {isImporting ? 'Procesando archivo...' : 'Sube tu archivo .XLSX con la planificación'}
                    </span>
                    <input
                      type="file"
                      accept=".xlsx, .xls, .csv"
                      className="hidden"
                      onChange={onFileUpload}
                      disabled={isImporting}
                    />
                  </label>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={onCloseImportModal}
                    className="w-full py-4 bg-white border border-[#E2E8F0] rounded-2xl text-sm font-bold text-[#0F172A] hover:bg-slate-50 transition-all"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deleteConfirmation && (
          <motion.div
            key="delete-content-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
            onClick={onCloseDeleteConfirmation}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden p-5 sm:p-8 text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 className="text-red-500" size={32} />
              </div>
              <h4 className="text-xl font-bold text-[#0F172A] mb-2 font-sans">¿Eliminar contenido?</h4>
              <p className="text-sm text-[#64748B] mb-8">
                Esta acción no se puede deshacer y borrará todos los datos asociados.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={onCloseDeleteConfirmation}
                  className="flex-1 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-bold text-[#0F172A] hover:bg-[#F1F5F9] transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={onConfirmDeleteContent}
                  className="flex-1 py-3 bg-red-500 rounded-xl text-sm font-bold text-white hover:bg-red-600 transition-all shadow-lg shadow-red-200"
                >
                  Eliminar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {addingToWeek && (
          <motion.div
            key="add-content-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
            onClick={onCloseAddingToWeek}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-sm max-h-[92dvh] overflow-y-auto p-5 sm:p-8"
              onClick={(e) => e.stopPropagation()}
            >
              <h4 className="text-xl font-bold text-[#0F172A] mb-6">Agregar Nuevo Contenido</h4>

              <div className="space-y-4 mb-8">
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">
                    Título del Contenido
                  </label>
                  <input
                    autoFocus
                    type="text"
                    value={newContentData.title}
                    onChange={(e) => setNewContentData({ ...newContentData, title: e.target.value })}
                    placeholder="Ej: Tour Propiedad X"
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-sm font-bold text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100 shadow-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Formato</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Reel', 'Carrusel', 'Foto', 'YouTube', 'Historia', 'Catálogo WhatsApp'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        onClick={() => setNewContentData({ ...newContentData, format: fmt })}
                        className={`py-2 rounded-lg text-xs font-bold transition-all border ${
                          newContentData.format === fmt
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-[#2563EB]'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={onCloseAddingToWeek}
                  className="flex-1 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-bold text-[#0F172A] hover:bg-[#F1F5F9] transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    if (!newContentData.title) return;
                    onCreateContent(newContentData.title, newContentData.format);
                    setNewContentData({ title: '', format: 'Reel' });
                  }}
                  disabled={!newContentData.title}
                  className="flex-1 py-3 bg-[#2563EB] rounded-xl text-sm font-bold text-white hover:bg-blue-600 transition-all shadow-lg shadow-blue-200 disabled:opacity-50 disabled:shadow-none"
                >
                  Crear
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deleteSprintConfirmation && (
          <motion.div
            key="delete-sprint-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0F172A]/60 backdrop-blur-md"
            onClick={onCloseDeleteSprintConfirmation}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden p-8 text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 className="text-red-500" size={32} />
              </div>
              <h4 className="text-xl font-bold text-[#0F172A] mb-2 font-sans">¿Eliminar Sprint completo?</h4>
              <p className="text-sm text-[#64748B] mb-8">
                Esta acción eliminará el sprint y las dos semanas de contenidos asociadas. No se puede deshacer.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={onCloseDeleteSprintConfirmation}
                  className="flex-1 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-sm font-bold text-[#0F172A] hover:bg-[#F1F5F9] transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={onConfirmDeleteSprint}
                  className="flex-1 py-3 bg-red-500 rounded-xl text-sm font-bold text-white hover:bg-red-600 transition-all shadow-lg shadow-red-200"
                >
                  Eliminar Sprint
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedStorySprint && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-[#0F172A]/80 backdrop-blur-xl"
            onClick={onCloseStorySprint}
          >
            <motion.div
              initial={{ scale: 0.9, y: 40 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 40 }}
              className="bg-white rounded-3xl sm:rounded-[40px] shadow-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-white/20 p-4 sm:p-8 md:p-10"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 mb-5 sm:mb-8">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 bg-pink-100 rounded-2xl flex items-center justify-center text-pink-600 shrink-0">
                    <Sparkles size={24} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg sm:text-2xl font-black text-[#0F172A] tracking-tighter uppercase italic truncate">
                      Propuesta de Historias
                    </h3>
                    <p className="text-[#64748B] font-medium text-xs sm:text-sm">Sprint • Revisa y aprueba la estrategia.</p>
                  </div>
                </div>
                <button
                  onClick={onCloseStorySprint}
                  className="bg-[#F1F5F9] text-[#64748B] p-2.5 sm:p-3 rounded-2xl hover:text-[#0F172A] transition-all shrink-0"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar px-1 sm:px-2">
                {(() => {
                  const sprint = sprints.find((s) => s.id === selectedStorySprint);
                  if (!sprint) return null;

                  return (
                    <Suspense fallback={null}>
                      <StoryProposalSection
                        stories={sprint.storyProposals}
                        status={sprint.storiesStatus}
                        isAdmin={false}
                        isClient={true}
                        isDesigner={false}
                        isPublisher={false}
                        onUpdateStories={(stories, status) => onUpdateStoriesForSprint(sprint.id, stories, status)}
                      />
                    </Suspense>
                  );
                })()}
              </div>

              <div className="mt-5 sm:mt-8 pt-5 sm:pt-8 border-t border-slate-100 flex justify-end shrink-0">
                <button
                  onClick={onCloseStorySprint}
                  className="w-full sm:w-auto px-8 py-3.5 sm:py-4 bg-slate-100 text-slate-600 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-slate-200 transition-all"
                >
                  Cerrar Vista
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isClientPickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-[#0F172A]/80 backdrop-blur-xl"
            onClick={onCloseClientPicker}
          >
            <motion.div
              initial={{ scale: 0.9, y: 40 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 40 }}
              className="bg-white rounded-3xl md:rounded-[40px] shadow-2xl w-full max-h-[90dvh] md:h-auto max-w-4xl md:max-h-[85vh] flex flex-col overflow-hidden border border-white/20 p-4 sm:p-6 md:p-10"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 mb-5 sm:mb-8 flex-shrink-0">
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-[#0F172A] tracking-tighter uppercase italic truncate">
                    Seleccionar Cuenta
                  </h3>
                  <p className="text-xs md:text-sm text-[#64748B] font-medium">
                    Elige la marca que deseas supervisar en el portal.
                  </p>
                </div>
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  {allowSelectAll && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectClient('all');
                        onCloseClientPicker();
                      }}
                      className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                        activeClientId === 'all' || !activeClientId
                          ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-sm'
                          : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0] hover:border-[#2563EB] hover:text-[#2563EB] hover:bg-blue-50/50'
                      }`}
                    >
                      <Users size={15} />
                      <span>Ver todas las cuentas</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onCloseClientPicker}
                    className="bg-[#F1F5F9] text-[#64748B] p-2.5 sm:p-3 rounded-2xl hover:text-[#0F172A] transition-all shrink-0 cursor-pointer"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 overflow-y-auto custom-scrollbar p-1 pb-10">
                {clients.map((client) => (
                  <button
                    key={client.id}
                    onClick={() => {
                      onSelectClient(client.id);
                      onCloseClientPicker();
                    }}
                    className={`group relative p-6 rounded-[32px] border-2 transition-all text-left flex flex-col items-center justify-center text-center gap-4 ${
                      activeClientId === client.id
                        ? 'border-[#2563EB] bg-blue-50/50 ring-4 ring-blue-50'
                        : 'border-[#F1F5F9] bg-[#F8FAFC] hover:border-[#2563EB]/30 hover:bg-white hover:shadow-xl'
                    }`}
                  >
                    <div className="w-20 h-20 rounded-2xl bg-white shadow-md flex items-center justify-center overflow-hidden border border-[#F1F5F9] group-hover:scale-105 transition-transform">
                      {client.logo ? (
                        <img src={client.logo} alt={client.name} className="w-full h-full object-cover" />
                      ) : (
                        <Users size={32} className="text-[#94A3B8]" />
                      )}
                    </div>
                    <div>
                      <h4
                        className={`font-black text-sm uppercase tracking-tight line-clamp-1 ${
                          activeClientId === client.id ? 'text-[#2563EB]' : 'text-[#0F172A]'
                        }`}
                      >
                        {client.fantasyName || client.name}
                      </h4>
                      <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-widest">{client.industry}</p>
                    </div>
                    {activeClientId === client.id && (
                      <div className="absolute top-4 right-4 text-[#2563EB]">
                        <CheckCircle size={20} />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {isSelectingQuickAccess && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[150] flex items-center justify-center p-4"
          onClick={onCloseQuickAccess}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-[32px] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white/80 backdrop-blur-sm z-10">
              <div>
                <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter flex items-center gap-2">
                  <Star className="text-amber-400" size={24} /> Mi Elección
                </h3>
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold mt-1">
                  Selecciona tu módulo de acceso rápido
                </p>
              </div>
              <button
                onClick={onCloseQuickAccess}
                className="p-2 bg-slate-100 text-slate-500 rounded-xl hover:bg-slate-200 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {availableQuickAccessModules.map((module) => {
                  const info = getQuickAccessInfo(module);
                  const isSelected = quickAccessTab === module;
                  return (
                    <button
                      key={module}
                      onClick={() => {
                        setQuickAccessTab(module);
                        localStorage.setItem('quickAccessTab', module);
                        onCloseQuickAccess();
                      }}
                      className={`p-4 rounded-2xl flex items-center gap-3 transition-all text-left group border-2 ${
                        isSelected
                          ? 'border-amber-400 bg-amber-50'
                          : 'border-slate-100 bg-white hover:border-amber-200 hover:bg-amber-50/30'
                      }`}
                    >
                      <div
                        className={`p-2 rounded-xl transition-all ${
                          isSelected
                            ? 'bg-amber-400 text-white shadow-md'
                            : 'bg-slate-100 text-slate-500 group-hover:bg-amber-100 group-hover:text-amber-600'
                        }`}
                      >
                        {info.icon}
                      </div>
                      <div>
                        <p
                          className={`text-xs font-black uppercase tracking-wider ${
                            isSelected ? 'text-amber-700' : 'text-[#0F172A]'
                          }`}
                        >
                          {info.label}
                        </p>
                        <p className="text-[9px] text-slate-400 font-bold uppercase mt-0.5">Módulo Principal</p>
                      </div>
                      {isSelected && (
                        <div className="ml-auto flex items-center justify-center w-6 h-6 bg-amber-400 text-white rounded-full shadow-sm">
                          <Check size={12} className="stroke-[3]" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            {quickAccessTab && (
              <div className="p-4 border-t border-slate-100 bg-slate-50 text-center">
                <button
                  onClick={() => {
                    setQuickAccessTab(null);
                    localStorage.removeItem('quickAccessTab');
                    onCloseQuickAccess();
                  }}
                  className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-red-500 transition-colors py-2 px-4"
                >
                  Remover Acceso Rápido
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </>
  );
};
