import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  Plus,
  Trash2,
  Search,
  Calendar,
  X,
  CheckCircle,
  FileText,
  ClipboardList,
  Save,
  ArrowUpRight,
  Upload,
  Loader2,
  Check,
  CheckSquare,
  Square,
  CornerDownLeft,
  Share2,
  Users,
} from 'lucide-react';
import { Task, TaskStatus, User, Quarter, MeetingMinute, Client } from '../types';
import { GoogleGenAI, Type } from '@google/genai';
import * as mammoth from 'mammoth';
import * as pdfjs from 'pdfjs-dist';
import { toast } from 'sonner';

// @ts-ignore
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface TaskModuleProps {
  tasks: Task[];
  clients?: Client[];
  minutes: MeetingMinute[];
  users: User[];
  activeClientId: string;
  activeQuarter: Quarter;
  onUpdateTask: (task: Task) => void;
  onUpdateTasks?: (tasks: Task[]) => void;
  onAddTask: (task: Task) => void;
  onDeleteTask: (id: string) => void;
  onDeleteTasks?: (ids: string[]) => void;
  onAddMinute: (minute: MeetingMinute) => void;
  onUpdateMinute: (minute: MeetingMinute) => void;
  currentUser: User | null;
  externalSelectedTask?: Task | null;
  onCloseExternalTask?: () => void;
}

export const TaskModule: React.FC<TaskModuleProps> = ({
  tasks,
  clients,
  minutes,
  users,
  activeClientId,
  activeQuarter,
  onUpdateTask,
  onUpdateTasks,
  onAddTask,
  onDeleteTask,
  onDeleteTasks,
  onAddMinute,
  currentUser,
  externalSelectedTask,
  onCloseExternalTask,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [draftDescription, setDraftDescription] = useState('');
  const [isShareMenuOpen, setIsShareMenuOpen] = useState(false);

  const [selectedMinute, setSelectedMinute] = useState<MeetingMinute | null>(null);
  const [isNewMinuteModalOpen, setIsNewMinuteModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<'tasks' | 'minutes'>('tasks');
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [quickTaskText, setQuickTaskText] = useState('');
  const quickInputRef = useRef<HTMLInputElement>(null);

  // Minutas: por defecto NO cargar tareas a la lista
  const [addMinuteToTasks, setAddMinuteToTasks] = useState(false);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [aiDraft, setAiDraft] = useState<{ summary: string; details: string; decisions: string[] } | null>(null);

  React.useEffect(() => {
    if (externalSelectedTask) {
      setSelectedTask(externalSelectedTask);
    }
  }, [externalSelectedTask]);

  React.useEffect(() => {
    if (selectedTask) {
      setDraftDescription(selectedTask.description || '');
      setIsShareMenuOpen(false);
    }
  }, [selectedTask?.id]);

  React.useEffect(() => {
    if (activeView === 'tasks' && typeof window !== 'undefined' && window.innerWidth >= 768) {
      const timer = setTimeout(() => {
        quickInputRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [activeView]);

  const flushNotesIfChanged = (task: Task | null) => {
    if (!task) return task;
    if ((task.description || '') !== draftDescription) {
      const updated = { ...task, description: draftDescription };
      onUpdateTask(updated);
      return updated;
    }
    return task;
  };

  const handleCloseModal = () => {
    flushNotesIfChanged(selectedTask);
    setSelectedTask(null);
    setIsShareMenuOpen(false);
    onCloseExternalTask?.();
  };

  const resolvedClientId =
    activeClientId && activeClientId !== 'all'
      ? activeClientId
      : clients?.[0]?.id || '';

  const currentUserId = currentUser?.id || '';

  const isIncomingSharedPending = (t: Task): boolean => {
    if (!currentUserId) return false;
    const isSharedWithMe = (t.sharedWithIds || []).includes(currentUserId);
    const isNotMine = t.createdBy !== currentUserId;
    const isNotAcceptedYet = !(t.acceptedByIds || []).includes(currentUserId);
    return isSharedWithMe && isNotMine && isNotAcceptedYet && t.status !== 'Completada';
  };

  // Tablero único por usuario de la agencia + tareas compartidas con el usuario
  const filteredTasks = tasks
    .map((t, index) => ({ task: t, index }))
    .filter(({ task: t }) => {
      if (t.quarter !== activeQuarter || t.isArchived || t.id.startsWith('meeting-')) {
        return false;
      }
      const isMine = t.createdBy
        ? t.createdBy === currentUserId
        : (t.assigneeIds || []).includes(currentUserId) ||
          ((t.assigneeIds || []).length === 0 && t.clientId === resolvedClientId);
      const isSharedWithMe = (t.sharedWithIds || []).includes(currentUserId);
      if (!isMine && !isSharedWithMe) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      // 1. Tareas compartidas pendientes de aceptar siempre primero
      const aIncoming = isIncomingSharedPending(a.task) ? 1 : 0;
      const bIncoming = isIncomingSharedPending(b.task) ? 1 : 0;
      if (aIncoming !== bIncoming) return bIncoming - aIncoming;

      // 2. Activas arriba, completadas abajo
      const aDone = a.task.status === 'Completada' ? 1 : 0;
      const bDone = b.task.status === 'Completada' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;

      // 3. Último creado arriba
      const aTime = a.task.createdAtMs || 0;
      const bTime = b.task.createdAtMs || 0;
      if (aTime !== bTime) return bTime - aTime;

      // Fallback respetando orden del arreglo (nuevos prepended al inicio)
      return a.index - b.index;
    })
    .map(({ task }) => task);

  const handleQuickCreateTask = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const title = quickTaskText.trim();
    if (!title) return;

    const newTask: Task = {
      id: 'task-' + Math.random().toString(36).substr(2, 9),
      title,
      description: '',
      assigneeIds: currentUserId ? [currentUserId] : [],
      createdBy: currentUserId,
      createdByName: currentUser?.name || '',
      createdAtMs: Date.now(),
      sharedWithIds: [],
      acceptedByIds: [],
      status: 'Pendiente',
      clientId: resolvedClientId,
      quarter: activeQuarter,
      createdAt: new Date().toLocaleString(),
      comments: [],
    };

    setQuickTaskText('');
    await onAddTask(newTask);
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      quickInputRef.current?.focus();
    }
  };

  const toggleTaskSelection = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const newSelection = new Set(selectedTaskIds);
    if (newSelection.has(id)) {
      newSelection.delete(id);
    } else {
      newSelection.add(id);
    }
    setSelectedTaskIds(newSelection);
  };

  const selectAllTasks = () => {
    if (selectedTaskIds.size === filteredTasks.length && filteredTasks.length > 0) {
      setSelectedTaskIds(new Set());
    } else {
      setSelectedTaskIds(new Set(filteredTasks.map((t) => t.id)));
    }
  };

  const handleAcceptSharedTask = (task: Task, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!currentUserId) return;
    const baseTask = selectedTask?.id === task.id ? { ...task, description: draftDescription } : task;
    const nextAccepted = Array.from(new Set([...(baseTask.acceptedByIds || []), currentUserId]));
    const nextAssignees = Array.from(new Set([...(baseTask.assigneeIds || []), currentUserId]));
    const updated: Task = {
      ...baseTask,
      acceptedByIds: nextAccepted,
      assigneeIds: nextAssignees,
    };
    onUpdateTask(updated);
    if (selectedTask?.id === task.id) {
      setSelectedTask(updated);
    }
    toast.success('Tarea compartida aceptada');
  };

  const handleToggleDone = (task: Task, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const baseTask = selectedTask?.id === task.id ? { ...task, description: draftDescription } : task;
    const nextStatus: TaskStatus = baseTask.status === 'Completada' ? 'Pendiente' : 'Completada';
    const updated: Task = { ...baseTask, status: nextStatus };
    onUpdateTask(updated);
    if (selectedTask?.id === task.id) {
      setSelectedTask(updated);
    }
  };

  const handleToggleShareWithUser = (task: Task, targetUser: User) => {
    const baseTask = { ...task, description: draftDescription };
    const currentShared = baseTask.sharedWithIds || [];
    const isAlreadyShared = currentShared.includes(targetUser.id);
    const nextShared = isAlreadyShared
      ? currentShared.filter((id) => id !== targetUser.id)
      : [...currentShared, targetUser.id];
    const nextAccepted = isAlreadyShared
      ? (baseTask.acceptedByIds || []).filter((id) => id !== targetUser.id)
      : baseTask.acceptedByIds || [];

    const updated: Task = {
      ...baseTask,
      sharedWithIds: nextShared,
      acceptedByIds: nextAccepted,
    };
    setSelectedTask(updated);
    onUpdateTask(updated);
    toast.success(
      isAlreadyShared
        ? `Dejaste de compartir con ${targetUser.name}`
        : `Tarea compartida con ${targetUser.name}`
    );
  };

  const handleBulkMarkStatus = async (targetStatus: TaskStatus) => {
    if (selectedTaskIds.size === 0) return;
    const toUpdate = filteredTasks
      .filter((t) => selectedTaskIds.has(t.id) && t.status !== targetStatus)
      .map((t) => ({
        ...t,
        status: targetStatus,
        ...(isIncomingSharedPending(t) && currentUserId
          ? { acceptedByIds: Array.from(new Set([...(t.acceptedByIds || []), currentUserId])) }
          : {}),
      }));

    if (toUpdate.length > 0) {
      if (onUpdateTasks) {
        await onUpdateTasks(toUpdate);
      } else {
        toUpdate.forEach((t) => onUpdateTask(t));
      }
    }
    setSelectedTaskIds(new Set());
  };

  const handleBulkDelete = () => {
    if (selectedTaskIds.size === 0) return;
    if (confirm(`¿Estás seguro de eliminar ${selectedTaskIds.size} tareas?`)) {
      if (onDeleteTasks) {
        onDeleteTasks(Array.from(selectedTaskIds));
      } else {
        selectedTaskIds.forEach((id) => onDeleteTask(id));
      }
      setSelectedTaskIds(new Set());
    }
  };

  const extractTextFromFile = async (file: File): Promise<string> => {
    const extension = file.name.split('.').pop()?.toLowerCase();

    if (extension === 'docx') {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      return result.value;
    } else if (extension === 'pdf') {
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      let fullText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map((item: any) => item.str).join(' ');
        fullText += pageText + '\n';
      }
      return fullText;
    } else {
      return await file.text();
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessingFile(true);
    try {
      const text = await extractTextFromFile(file);
      await processWithAi(text);
    } catch (error) {
      console.error('Error processing file:', error);
      toast.error('Error al procesar el archivo. Inténtalo de nuevo.');
    } finally {
      setIsProcessingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const processWithAi = async (text: string) => {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const prompt = `
      Analiza la siguiente minuta de reunión y extrae la información en formato JSON.
      Identifica:
      1. "summary": Un resumen ejecutivo conciso.
      2. "details": Los detalles importantes discutidos.
      3. "nextSteps": Una lista de tareas concretas a realizar.

      Texto de la minuta:
      ${text}
    `;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              details: { type: Type.STRING },
              nextSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['summary', 'details', 'nextSteps'],
          },
        },
      });

      const result = JSON.parse(response.text || '{}');
      setAiDraft({
        summary: result.summary || '',
        details: result.details || '',
        decisions: result.nextSteps || [],
      });
      setAddMinuteToTasks(false);
      setIsNewMinuteModalOpen(true);
    } catch (error) {
      console.error('AI Processing error:', error);
      toast.error('No se pudo analizar la minuta automáticamente.');
    }
  };

  const openNewMinuteModal = () => {
    setAddMinuteToTasks(false);
    setIsNewMinuteModalOpen(true);
  };

  const selectedTasksList = filteredTasks.filter((t) => selectedTaskIds.has(t.id));
  const hasSelectedPending = selectedTasksList.some((t) => t.status !== 'Completada');
  const hasSelectedCompleted = selectedTasksList.some((t) => t.status === 'Completada');

  const teamMembersToShare = users.filter((u) => u.id !== currentUserId && u.role !== 'client');

  return (
    <div className="p-3 sm:p-6 md:p-8 pb-12 md:pb-24 max-w-5xl mx-auto">
      {/* View Switcher: solo Tareas y Minutas */}
      <div className="flex flex-wrap items-center gap-2 mb-4 md:mb-8 bg-slate-50 p-1.5 rounded-[28px] border border-slate-200 w-fit max-w-full">
        <button
          onClick={() => setActiveView('tasks')}
          className={`flex-1 sm:flex-none flex items-center justify-center gap-2.5 px-5 sm:px-8 py-2.5 md:py-3 rounded-[24px] text-[10px] font-black uppercase tracking-widest italic transition-all cursor-pointer ${
            activeView === 'tasks' ? 'bg-[#0F172A] text-white shadow-xl' : 'text-slate-500 hover:text-[#0F172A]'
          }`}
        >
          <ClipboardList size={16} />
          Tareas
        </button>
        <button
          onClick={() => setActiveView('minutes')}
          className={`flex-1 sm:flex-none flex items-center justify-center gap-2.5 px-5 sm:px-8 py-2.5 md:py-3 rounded-[24px] text-[10px] font-black uppercase tracking-widest italic transition-all cursor-pointer ${
            activeView === 'minutes' ? 'bg-[#0F172A] text-white shadow-xl' : 'text-slate-500 hover:text-[#0F172A]'
          }`}
        >
          <FileText size={16} />
          Minutas
        </button>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-6 mb-4 md:mb-8">
        <div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-[#0F172A] tracking-tight mb-0.5 md:mb-1 uppercase italic">
            {activeView === 'tasks' ? (
              <>
                To Do <span className="text-blue-600">List</span>
              </>
            ) : (
              <>
                Historial de <span className="text-blue-600">Minutas</span>
              </>
            )}
          </h2>
          <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px] flex items-center gap-2">
            <Calendar size={12} className="text-blue-600" />
            {activeView === 'tasks'
              ? `Tablero personal de ${currentUser?.name || 'equipo'}`
              : 'Carga y registro de reuniones'}{' '}
            • {activeQuarter}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <div className="relative group flex-1 md:flex-none">
            <Search
              className="absolute left-3.5 md:left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 transition-colors"
              size={15}
            />
            <input
              type="text"
              placeholder={activeView === 'tasks' ? 'Buscar tarea...' : 'Buscar minuta...'}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 md:pl-11 pr-4 md:pr-5 py-2.5 md:py-3 bg-white border-2 border-slate-200 rounded-2xl text-sm font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all w-full md:w-64 shadow-xs"
            />
          </div>

          {activeView === 'minutes' && (
            <button
              onClick={openNewMinuteModal}
              className="flex items-center justify-center gap-2.5 px-6 py-3.5 bg-[#0F172A] text-white rounded-2xl hover:bg-blue-600 transition-all shadow-lg cursor-pointer"
            >
              <Plus size={18} />
              <span className="text-xs font-black uppercase tracking-widest italic">Cargar Reunión / Minuta</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      {activeView === 'tasks' ? (
        <div className="bg-white rounded-[24px] md:rounded-[32px] border border-slate-200 shadow-sm flex flex-col">
          {/* Top Direct Quick-Add Input Bar (Always sticky at the top on mobile & desktop) */}
          <form
            onSubmit={handleQuickCreateTask}
            className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-5 py-3 sm:py-4 rounded-t-[24px] md:rounded-t-[32px] flex items-center gap-2 sm:gap-3"
          >
            <div className="hidden sm:flex w-8 h-8 rounded-xl bg-blue-50 text-blue-600 items-center justify-center shrink-0">
              <Plus size={18} />
            </div>
            <input
              ref={quickInputRef}
              type="text"
              value={quickTaskText}
              onChange={(e) => setQuickTaskText(e.target.value)}
              placeholder="Agregar nueva tarea..."
              className="flex-1 min-w-0 h-11 md:h-auto bg-slate-50 border-2 border-slate-200 focus:border-blue-600 focus:bg-white rounded-xl md:rounded-2xl px-3.5 md:px-4 md:py-3 text-sm font-bold text-[#0F172A] placeholder:text-slate-400 outline-none transition-all"
            />
            <button
              type="submit"
              disabled={!quickTaskText.trim()}
              className="flex items-center justify-center gap-1.5 min-h-[44px] px-4 md:px-5 bg-[#0F172A] text-white rounded-xl md:rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-blue-600 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>Confirmar</span>
              <CornerDownLeft size={14} className="hidden sm:inline" />
            </button>
          </form>

          {/* Selection / Bulk Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 md:px-5 py-3 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={selectAllTasks}
                className="flex items-center gap-2.5 text-xs font-black text-[#0F172A] uppercase tracking-wider hover:text-blue-600 transition-colors cursor-pointer"
                title="Seleccionar todas"
              >
                {selectedTaskIds.size === filteredTasks.length && filteredTasks.length > 0 ? (
                  <CheckSquare size={18} className="text-blue-600" />
                ) : (
                  <Square size={18} className="text-slate-400" />
                )}
                <span>
                  {selectedTaskIds.size > 0
                    ? `${selectedTaskIds.size} seleccionada${selectedTaskIds.size === 1 ? '' : 's'}`
                    : `Tareas (${filteredTasks.length})`}
                </span>
              </button>
            </div>

            {selectedTaskIds.size > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {hasSelectedPending && (
                  <button
                    type="button"
                    onClick={() => handleBulkMarkStatus('Completada')}
                    className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider hover:bg-emerald-700 transition-all shadow-xs cursor-pointer"
                  >
                    <Check size={14} strokeWidth={3} />
                    Marcar hechas ({selectedTaskIds.size})
                  </button>
                )}
                {hasSelectedCompleted && (
                  <button
                    type="button"
                    onClick={() => handleBulkMarkStatus('Pendiente')}
                    className="flex items-center gap-1.5 px-4 py-2 bg-amber-100 text-amber-800 rounded-xl text-[11px] font-black uppercase tracking-wider hover:bg-amber-200 transition-all cursor-pointer"
                  >
                    Desmarcar hechas
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-red-50 text-red-600 border border-red-200 rounded-xl text-[11px] font-black uppercase tracking-wider hover:bg-red-100 transition-all cursor-pointer"
                >
                  <Trash2 size={14} />
                  Borrar ({selectedTaskIds.size})
                </button>
              </div>
            )}
          </div>

          {/* Google Tasks Style List */}
          <div className="divide-y divide-slate-100 rounded-b-[24px] md:rounded-b-[32px] overflow-hidden">
            {filteredTasks.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-bold text-slate-400">
                  No hay tareas registradas. Escribe una arriba para comenzar.
                </p>
              </div>
            ) : (
              filteredTasks.map((task) => {
                const isSelected = selectedTaskIds.has(task.id);
                const isDone = task.status === 'Completada';
                const isSharedPendingAccept = isIncomingSharedPending(task);
                const senderName =
                  task.createdByName ||
                  users.find((u) => u.id === task.createdBy)?.name ||
                  'un compañero';
                const sharedCount = (task.sharedWithIds || []).length;

                return (
                  <div
                    key={task.id}
                    className={`group flex items-center gap-2.5 sm:gap-3.5 px-3 sm:px-5 py-3 sm:py-3.5 transition-colors ${
                      isSharedPendingAccept
                        ? 'bg-amber-50 border-l-4 border-l-amber-500 hover:bg-amber-100/70'
                        : isSelected
                        ? 'bg-blue-50/50'
                        : isDone
                        ? 'bg-slate-50/60'
                        : 'bg-white hover:bg-slate-50/80'
                    }`}
                  >
                    {/* Left: Multi-select checkbox */}
                    <button
                      type="button"
                      onClick={(e) => toggleTaskSelection(task.id, e)}
                      className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-blue-600 transition-colors shrink-0 cursor-pointer"
                      aria-label="Seleccionar tarea"
                      title="Seleccionar tarea"
                    >
                      {isSelected ? (
                        <CheckSquare size={20} className="text-blue-600" />
                      ) : (
                        <Square
                          size={20}
                          className={
                            isSharedPendingAccept
                              ? 'text-amber-500 group-hover:text-amber-700'
                              : 'text-slate-300 group-hover:text-slate-500'
                          }
                        />
                      )}
                    </button>

                    {/* Center: Task Text (clickable for notes + share modal) */}
                    <button
                      type="button"
                      onClick={() => setSelectedTask(task)}
                      className="flex-1 text-left min-w-0 py-0.5 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className={`text-sm font-bold leading-snug break-words ${
                            isDone ? 'line-through text-slate-400' : 'text-[#0F172A]'
                          }`}
                        >
                          {task.title}
                        </p>
                        {isSharedPendingAccept && (
                          <span className="px-2 py-0.5 bg-amber-500 text-white rounded-md text-[10px] font-black uppercase tracking-wider shrink-0">
                            Compartida por {senderName}
                          </span>
                        )}
                        {!isSharedPendingAccept && task.createdBy === currentUserId && sharedCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[10px] font-black uppercase tracking-wider shrink-0">
                            <Users size={10} />
                            Compartida ({sharedCount})
                          </span>
                        )}
                      </div>
                      {task.description && (
                        <p className="text-[11px] font-medium text-slate-500 truncate max-w-xl mt-0.5">
                          {task.description}
                        </p>
                      )}
                    </button>

                    {/* Right: "Aceptar" (if incoming shared pending) or "Hecho"/"Hecha" */}
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      {isSharedPendingAccept ? (
                        <button
                          type="button"
                          onClick={(e) => handleAcceptSharedTask(task, e)}
                          className="flex items-center gap-1.5 min-h-[38px] px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer bg-amber-500 text-white hover:bg-amber-600 shadow-xs"
                          title="Aceptar tarea compartida"
                        >
                          <Check size={15} strokeWidth={3} />
                          <span>Aceptar</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => handleToggleDone(task, e)}
                          className={`flex items-center gap-1.5 min-h-[38px] px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer border ${
                            isDone
                              ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                              : 'bg-white text-[#0F172A] border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                          title={isDone ? 'Desmarcar como hecha' : 'Marcar como hecha'}
                        >
                          {isDone ? <CheckCircle2 size={15} /> : <Check size={15} />}
                          <span>{isDone ? 'Hecha' : 'Hecho'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteTask(task.id);
                        }}
                        className="hidden sm:inline-flex p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                        title="Eliminar tarea"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {minutes.length > 0 ? (
            minutes
              .filter(
                (m) =>
                  m.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                  m.summary.toLowerCase().includes(searchTerm.toLowerCase())
              )
              .map((minute) => (
                <motion.div
                  key={minute.id}
                  onClick={() => setSelectedMinute(minute)}
                  className="bg-white p-8 rounded-[40px] border-2 border-slate-100 hover:border-blue-200 hover:shadow-xl transition-all cursor-pointer group"
                >
                  <div className="flex items-start justify-between mb-6">
                    <div className="w-12 h-12 rounded-[20px] bg-blue-50 text-blue-600 flex items-center justify-center shadow-sm">
                      <FileText size={24} />
                    </div>
                    <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-50 px-3 py-1 rounded-full">
                      {minute.date}
                    </div>
                  </div>
                  <h4 className="text-lg font-black text-[#0F172A] uppercase italic tracking-tighter mb-3 leading-tight group-hover:text-blue-600 transition-colors">
                    {minute.title}
                  </h4>
                  <p className="text-xs font-medium text-slate-500 line-clamp-3 mb-6 italic leading-relaxed">
                    {minute.summary}
                  </p>
                  <div className="flex items-center justify-between pt-6 border-t border-slate-50">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-full uppercase tracking-widest">
                        {minute.decisions.length} Decisiones
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-400 group-hover:text-blue-600 transition-colors">
                      <span className="text-[10px] font-black uppercase tracking-widest">Ver Minuta</span>
                      <ArrowUpRight size={14} />
                    </div>
                  </div>
                </motion.div>
              ))
          ) : (
            <div className="col-span-full py-24 border-4 border-dashed border-slate-200 rounded-[48px] flex flex-col items-center justify-center text-slate-400 bg-white">
              <FileText size={56} className="mb-4 opacity-40" />
              <p className="text-sm font-black uppercase tracking-[0.2em] italic text-[#0F172A]">
                No hay minutas registradas aún
              </p>
              <button
                onClick={openNewMinuteModal}
                className="mt-6 px-8 py-4 bg-[#0F172A] text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-600 transition-all italic cursor-pointer"
              >
                Cargar Primera Reunión
              </button>
            </div>
          )}
        </div>
      )}

      {/* Task Minimal Modal: solo Notas/Descripción + botones Marcar hecha / Aceptar y Compartir */}
      <AnimatePresence>
        {selectedTask && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-6 bg-[#0F172A]/45 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleCloseModal}
              className="absolute inset-0"
            />
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-xl bg-white rounded-[32px] shadow-2xl border border-slate-200 p-6 md:p-8 flex flex-col gap-5 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-black text-[#0F172A] uppercase tracking-[0.18em]">
                  Notas / Descripción
                </label>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="p-2 bg-slate-100 text-[#0F172A] hover:bg-slate-200 rounded-full transition-all cursor-pointer"
                  aria-label="Cerrar"
                >
                  <X size={18} />
                </button>
              </div>

              <textarea
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                onBlur={() => flushNotesIfChanged(selectedTask)}
                placeholder="Escribe notas o descripción para esta tarea..."
                autoFocus
                className="w-full bg-slate-50 border-2 border-slate-200 focus:border-blue-600 rounded-2xl p-4 text-sm font-medium text-[#0F172A] placeholder:text-slate-400 leading-relaxed resize-none min-h-[200px] outline-none transition-all"
              />

              {/* Action Buttons: Hecha / Aceptar + Compartir */}
              <div className="flex flex-wrap items-center gap-3">
                {isIncomingSharedPending(selectedTask) ? (
                  <button
                    type="button"
                    onClick={() => handleAcceptSharedTask(selectedTask)}
                    className="flex-1 flex items-center justify-center gap-2 px-5 py-3.5 bg-amber-500 text-white hover:bg-amber-600 rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-sm"
                  >
                    <Check size={16} strokeWidth={3} />
                    <span>Aceptar</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleToggleDone(selectedTask)}
                    className={`flex-1 flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                      selectedTask.status === 'Completada'
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-[#0F172A] text-white hover:bg-emerald-600'
                    }`}
                  >
                    {selectedTask.status === 'Completada' ? <CheckCircle2 size={16} /> : <Check size={16} />}
                    <span>{selectedTask.status === 'Completada' ? 'Hecha' : 'Marcar como hecha'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsShareMenuOpen((prev) => !prev)}
                  className={`flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl text-xs font-black uppercase tracking-wider border-2 transition-all cursor-pointer ${
                    isShareMenuOpen || (selectedTask.sharedWithIds || []).length > 0
                      ? 'bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100'
                      : 'bg-white text-[#0F172A] border-slate-200 hover:border-blue-500 hover:bg-slate-50'
                  }`}
                >
                  <Share2 size={16} />
                  <span>
                    Compartir
                    {(selectedTask.sharedWithIds || []).length > 0
                      ? ` (${(selectedTask.sharedWithIds || []).length})`
                      : ''}
                  </span>
                </button>
              </div>

              {/* Team Member Picker for Sharing */}
              {isShareMenuOpen && (
                <div className="border border-slate-200 rounded-2xl bg-slate-50 p-3 space-y-2">
                  <p className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest px-1">
                    Seleccionar miembros del equipo
                  </p>
                  {teamMembersToShare.length === 0 ? (
                    <p className="text-xs font-medium text-slate-500 px-1 py-2">
                      No hay otros miembros del equipo disponibles.
                    </p>
                  ) : (
                    <div className="max-h-52 overflow-y-auto custom-scrollbar divide-y divide-slate-200 bg-white rounded-xl border border-slate-200">
                      {teamMembersToShare.map((member) => {
                        const isShared = (selectedTask.sharedWithIds || []).includes(member.id);
                        return (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => handleToggleShareWithUser(selectedTask, member)}
                            className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                              isShared ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center font-black text-xs text-[#0F172A] overflow-hidden shrink-0">
                                {member.avatar ? (
                                  <img src={member.avatar} alt={member.name} className="w-full h-full object-cover" />
                                ) : (
                                  member.name?.charAt(0).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-black text-[#0F172A] truncate">{member.name}</p>
                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                  {member.role}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider shrink-0 ${
                                isShared
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 text-[#0F172A]'
                              }`}
                            >
                              {isShared ? 'Compartida' : 'Enviar'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* New Minute Modal */}
      <AnimatePresence>
        {isNewMinuteModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsNewMinuteModalOpen(false)}
              className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-2xl bg-white rounded-[48px] shadow-2xl p-8 md:p-10 max-h-[90vh] overflow-y-auto overscroll-contain custom-scrollbar"
            >
              <div className="flex items-center justify-between mb-8">
                <div className="flex flex-wrap items-center gap-4">
                  <h3 className="text-2xl md:text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter">
                    Cargar Reunión / Minuta
                  </h3>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isProcessingFile}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-100 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {isProcessingFile ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                    {isProcessingFile ? 'Procesando...' : 'Importar Doc/PDF'}
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    className="hidden"
                    accept=".pdf,.docx,.doc,text/plain"
                  />
                </div>
                <button
                  onClick={() => setIsNewMinuteModalOpen(false)}
                  className="p-3 bg-slate-100 rounded-full text-[#0F172A] hover:text-red-500 transition-all cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const formData = new FormData(e.currentTarget);
                  const targetClientId =
                    activeClientId && activeClientId !== 'all'
                      ? activeClientId
                      : (formData.get('clientId') as string) || resolvedClientId;
                  const title = (formData.get('title') as string) || '';
                  const rawDecisions = ((formData.get('decisions') as string) || '')
                    .split('\n')
                    .map((d) => d.trim())
                    .filter(Boolean);
                  const selectedAssignees = Array.from(formData.getAll('assigneeIds') as string[]);

                  const minuteId = 'min-' + Math.random().toString(36).substr(2, 9);
                  const tasksCreated: string[] = [];

                  if (addMinuteToTasks) {
                    const itemsToCreate = rawDecisions.length > 0 ? rawDecisions : title ? [title] : [];
                    itemsToCreate.forEach((decision, idx) => {
                      const taskId = 'task-' + Math.random().toString(36).substr(2, 9);
                      const sharedTargets = selectedAssignees.filter((id) => id !== currentUserId);
                      const newTask: Task = {
                        id: taskId,
                        title: decision,
                        description: `Creada desde minuta: ${title}`,
                        assigneeIds: selectedAssignees.length > 0 ? selectedAssignees : currentUserId ? [currentUserId] : [],
                        createdBy: currentUserId,
                        createdByName: currentUser?.name || '',
                        createdAtMs: Date.now() + idx,
                        sharedWithIds: sharedTargets,
                        acceptedByIds: [],
                        status: 'Pendiente',
                        clientId: targetClientId,
                        quarter: activeQuarter,
                        createdAt: new Date().toLocaleString(),
                        comments: [],
                      };
                      onAddTask(newTask);
                      tasksCreated.push(taskId);
                    });
                  }

                  const newMinute: MeetingMinute = {
                    id: minuteId,
                    clientId: targetClientId,
                    quarter: activeQuarter,
                    date: formData.get('date') as string,
                    title,
                    summary: (formData.get('summary') as string) || '',
                    details: (formData.get('details') as string) || '',
                    decisions: rawDecisions,
                    tasksCreated,
                    rawNotes: (formData.get('rawNotes') as string) || '',
                  };

                  onAddMinute(newMinute);
                  setAiDraft(null);
                  setAddMinuteToTasks(false);
                  setIsNewMinuteModalOpen(false);
                }}
                className="space-y-6"
              >
                {activeClientId === 'all' && clients && clients.length > 0 && (
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest block px-2 italic">
                      Marca asignada
                    </label>
                    <select
                      name="clientId"
                      required
                      defaultValue={resolvedClientId}
                      className="w-full p-4 bg-slate-50 border-2 border-slate-200 rounded-[20px] text-sm font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all"
                    >
                      <option value="">Selecciona una cuenta</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest block px-2 italic">
                      Título de la Reunión
                    </label>
                    <input
                      name="title"
                      required
                      defaultValue={aiDraft ? `Resumen: ${new Date().toLocaleDateString()}` : ''}
                      placeholder="Ej. Reunión Mensual de Estrategia"
                      className="w-full p-4 bg-slate-50 border-2 border-slate-200 rounded-[20px] text-sm font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest block px-2 italic">
                      Fecha
                    </label>
                    <input
                      name="date"
                      type="date"
                      defaultValue={new Date().toISOString().split('T')[0]}
                      required
                      onClick={(e) => (e.target as any).showPicker?.()}
                      className="w-full p-4 bg-slate-50 border-2 border-slate-200 rounded-[20px] text-sm font-bold text-[#0F172A] [color-scheme:light] outline-none focus:border-blue-600 transition-all cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest block px-2 italic">
                    Resumen Ejecutivo
                  </label>
                  <textarea
                    name="summary"
                    defaultValue={aiDraft?.summary || ''}
                    placeholder="Resumen ejecutivo de lo conversado..."
                    className="w-full p-5 bg-slate-50 border-2 border-slate-200 focus:border-blue-600 rounded-[24px] text-sm font-bold text-[#0F172A] outline-none transition-all min-h-[90px] resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest block px-2 italic">
                    Detalles
                  </label>
                  <textarea
                    name="details"
                    defaultValue={aiDraft?.details || ''}
                    placeholder="Detalles importantes..."
                    className="w-full p-5 bg-slate-50 border-2 border-slate-200 focus:border-blue-600 rounded-[24px] text-sm font-medium text-[#0F172A] outline-none transition-all min-h-[100px] resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest block px-2 italic">
                    Próximos Pasos / Acuerdos (una línea por ítem)
                  </label>
                  <textarea
                    name="decisions"
                    defaultValue={aiDraft?.decisions.join('\n') || ''}
                    placeholder={'Tarea 1\nTarea 2...'}
                    className="w-full p-5 bg-blue-50/30 border-2 border-blue-200 focus:border-blue-600 rounded-[24px] text-sm font-bold text-[#0F172A] outline-none transition-all min-h-[100px] resize-none"
                  />
                </div>

                {/* Pregunta explícita para cargar a la lista de tareas (Por defecto NO) */}
                <div className="bg-slate-50 p-5 rounded-[24px] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                      <Save size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-black text-[#0F172A] uppercase">
                        ¿Cargar estas acciones a la lista de tareas?
                      </p>
                      <p className="text-[10px] font-bold text-slate-500">
                        Por defecto solo se guarda la minuta sin crear tareas
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white p-1 shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setAddMinuteToTasks(false)}
                      className={`px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                        !addMinuteToTasks ? 'bg-[#0F172A] text-white shadow-xs' : 'text-[#0F172A] hover:bg-slate-100'
                      }`}
                    >
                      No
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddMinuteToTasks(true)}
                      className={`px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                        addMinuteToTasks ? 'bg-emerald-600 text-white shadow-xs' : 'text-[#0F172A] hover:bg-slate-100'
                      }`}
                    >
                      Sí
                    </button>
                  </div>
                </div>

                {addMinuteToTasks && (
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest block px-2 italic">
                      Compartir tareas cargadas con:
                    </label>
                    <select
                      multiple
                      name="assigneeIds"
                      className="w-full p-4 bg-slate-50 border-2 border-slate-200 focus:border-blue-600 rounded-[20px] text-sm font-black text-[#0F172A] outline-none transition-all uppercase tracking-wider h-28"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id} className="py-1.5 px-3">
                          {u.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-[9px] font-bold text-slate-400 px-2 uppercase tracking-widest">
                      Ctrl+Clic para seleccionar varios miembros
                    </p>
                  </div>
                )}

                <div className="flex gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsNewMinuteModalOpen(false)}
                    className="flex-1 py-4 bg-slate-100 text-[#0F172A] rounded-[20px] text-xs font-black uppercase tracking-widest hover:bg-slate-200 transition-all italic cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-2 py-4 bg-[#0F172A] text-white rounded-[20px] text-xs font-black uppercase tracking-widest hover:bg-blue-600 transition-all shadow-xl italic cursor-pointer"
                  >
                    {addMinuteToTasks ? 'Guardar Minuta y Cargar Tareas' : 'Guardar Minuta'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {selectedMinute && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedMinute(null)}
              className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-3xl bg-white rounded-[48px] shadow-2xl p-10 max-h-[85vh] overflow-y-auto overscroll-contain custom-scrollbar"
            >
              <div className="flex items-center justify-between mb-8 pb-6 border-b border-slate-100">
                <div className="flex items-center gap-5">
                  <div className="w-14 h-14 rounded-[20px] bg-blue-600 text-white flex items-center justify-center shadow-xl">
                    <FileText size={28} />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black text-[#0F172A] uppercase italic tracking-tighter">
                      {selectedMinute.title}
                    </h3>
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2 mt-1">
                      <Calendar size={12} className="text-blue-500" />
                      {selectedMinute.date} • {activeQuarter}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedMinute(null)}
                  className="p-3 bg-slate-100 rounded-full text-[#0F172A] hover:text-red-500 transition-all cursor-pointer"
                >
                  <X size={22} />
                </button>
              </div>

              <div className="space-y-8">
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] block mb-3 italic">
                    Resumen Ejecutivo
                  </label>
                  <div className="bg-slate-50 p-6 rounded-[24px] text-sm font-medium text-[#0F172A] leading-relaxed border border-slate-200">
                    {selectedMinute.summary}
                  </div>
                </div>

                {selectedMinute.details && (
                  <div>
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] block mb-3 italic">
                      Detalles
                    </label>
                    <div className="bg-slate-50 p-6 rounded-[24px] text-sm font-medium text-[#0F172A] leading-relaxed border border-slate-200 whitespace-pre-wrap">
                      {selectedMinute.details}
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] block mb-3 italic">
                    Acuerdos y Próximos Pasos
                  </label>
                  <div className="space-y-2.5">
                    {selectedMinute.decisions.map((decision, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-3 p-4 rounded-2xl bg-emerald-50/40 border border-emerald-100"
                      >
                        <div className="w-6 h-6 rounded-lg bg-emerald-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                          <CheckCircle size={14} />
                        </div>
                        <p className="text-sm font-bold text-[#0F172A]">{decision}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedMinute.tasksCreated.length > 0 && (
                  <div>
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] block mb-3 italic">
                      Tareas Cargadas
                    </label>
                    <div className="grid grid-cols-1 gap-2">
                      {selectedMinute.tasksCreated.map((taskId) => {
                        const task = tasks.find((t) => t.id === taskId);
                        if (!task) return null;
                        return (
                          <div
                            key={taskId}
                            className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-2xl shadow-xs"
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-2 h-2 rounded-full ${
                                  task.status === 'Completada' ? 'bg-emerald-500' : 'bg-amber-400'
                                }`}
                              />
                              <span
                                className={`text-xs font-bold ${
                                  task.status === 'Completada' ? 'line-through text-slate-400' : 'text-[#0F172A]'
                                }`}
                              >
                                {task.title}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-10 flex justify-end">
                <button
                  onClick={() => setSelectedMinute(null)}
                  className="px-8 py-4 bg-[#0F172A] text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-blue-600 transition-all italic cursor-pointer"
                >
                  Cerrar Minuta
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
