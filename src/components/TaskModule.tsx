import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  CheckCircle2, 
  Clock, 
  Plus, 
  MessageSquare, 
  User as UserIcon, 
  Trash2, 
  Search,
  Filter,
  MoreVertical,
  Calendar,
  ChevronRight,
  TrendingUp,
  X,
  Send,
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
  GripVertical
} from 'lucide-react';
import { Task, TaskStatus, TaskComment, User, Quarter, MeetingMinute, Client } from '../types';
import { GoogleGenAI, Type } from "@google/genai";
import * as mammoth from 'mammoth';
import * as pdfjs from 'pdfjs-dist';
import { googleCalendarService, GoogleCalendarEvent } from '../services/googleCalendarService';
import { toast } from 'sonner';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  defaultDropAnimationSideEffects,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
  closestCorners,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// @ts-ignore
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const SyncQuarterMeetingsModal: React.FC<{
  onClose: () => void;
  clientId: string;
  quarter: string;
  clientName: string;
  currentUser?: User;
}> = ({ onClose, clientId, quarter, clientName, currentUser }) => {
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [isSaving, setIsSaving] = useState(false);

  const handleSync = async (e: React.FormEvent) => {
    e.preventDefault();
    let tokens = googleCalendarService.getTokens(currentUser?.id);

    if (!tokens) {
      try {
        await googleCalendarService.connectCalendar(currentUser?.id as string);
        tokens = googleCalendarService.getTokens(currentUser?.id);
        toast.info('Google Calendar conectado exitosamente.');
      } catch (error: any) {
        toast.error('Error al iniciar autenticación.');
        return;
      }
    }

    try {
      setIsSaving(true);
      const toastId = toast.loading('Agendando reuniones...');
      const events: GoogleCalendarEvent[] = [];

      for (let i = 0; i < 13; i++) {
        const eventDate = new Date(date + 'T12:00:00');
        eventDate.setDate(eventDate.getDate() + (i * 7));
        const formattedDate = eventDate.toISOString().split('T')[0];

        events.push({
          title: `Reunión de Marketing - Semana ${i + 1} (${clientName})`,
          description: `Reunión semanal correspondiente al trimestre ${quarter}.`,
          start: `${formattedDate}T${startTime}:00`,
          end: `${formattedDate}T${endTime}:00`
        });
      }

      await googleCalendarService.syncEvents(tokens, events);
      toast.success('¡Las 13 reuniones han sido agendadas exitosamente!', { id: toastId });
      onClose();
    } catch (error: any) {
      toast.error(`Error: ${error.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  React.useEffect(() => {
    const handleAuthMessage = (event: MessageEvent) => {
      if (event.data?.type === 'GOOGLE_AUTH_SUCCESS') {
        googleCalendarService.saveTokens(event.data.tokens, currentUser?.id);
        toast.success('Cuenta de Google conectada.');
        // No auto-trigger here to avoid form re-submission issues, 
        // user just clicks the button again
      }
    };
    window.addEventListener('message', handleAuthMessage);
    return () => window.removeEventListener('message', handleAuthMessage);
  }, [currentUser]);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-sm" onClick={onClose}>
      <motion.div 
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        className="bg-white rounded-[32px] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col p-8"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">Agendar Trimestre Completo</h3>
          <button type="button" onClick={onClose} className="p-2 bg-slate-100 rounded-xl hover:bg-slate-200"><X size={20} /></button>
        </div>

        <form onSubmit={handleSync} className="space-y-5">
          <div className="bg-blue-50 p-4 border border-blue-100 rounded-2xl mb-4">
            <p className="text-xs text-blue-800 font-medium">Se crearán automáticamente <strong>13 eventos</strong> en tu Google Calendar, comenzando en la fecha base y sumando 7 días por reunión.</p>
          </div>
          
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Fecha 1ra Reunión</label>
            <input 
              type="date"
              required
              value={date}
              onChange={e => setDate(e.target.value)}
              className="w-full bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl px-4 py-3 outline-none focus:border-blue-300 font-bold" 
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Hora de Inicio</label>
              <input 
                type="time"
                required
                value={startTime}
                onChange={e => setStartTime(e.target.value)}
                className="w-full bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl px-4 py-3 outline-none focus:border-blue-300 font-bold" 
              />
            </div>
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Hora de Fin</label>
              <input 
                type="time"
                required
                value={endTime}
                onChange={e => setEndTime(e.target.value)}
                className="w-full bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl px-4 py-3 outline-none focus:border-blue-300 font-bold" 
              />
            </div>
          </div>

          <button 
            type="submit" 
            disabled={isSaving}
            className="w-full py-4 mt-4 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest flex justify-center items-center gap-2 hover:bg-blue-700 disabled:opacity-50 transition-all"
          >
            {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Calendar size={20} />}
            Programar 13 Reuniones
          </button>
        </form>
      </motion.div>
    </div>
  );
};

interface TaskModuleProps {
  tasks: Task[];
  clients?: Client[];
  minutes: MeetingMinute[];
  users: User[];
  activeClientId: string;
  activeQuarter: Quarter;
  onUpdateTask: (task: Task) => void;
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
  onAddTask, 
  onDeleteTask,
  onDeleteTasks,
  onAddMinute,
  onUpdateMinute,
  currentUser,
  externalSelectedTask,
  onCloseExternalTask
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  React.useEffect(() => {
    if (externalSelectedTask) {
      setSelectedTask(externalSelectedTask);
    }
  }, [externalSelectedTask]);

  const handleCloseModal = () => {
    setSelectedTask(null);
    onCloseExternalTask?.();
  };
  const [selectedMinute, setSelectedMinute] = useState<MeetingMinute | null>(null);
  const [isNewTaskModalOpen, setIsNewTaskModalOpen] = useState(false);
  const [isNewMinuteModalOpen, setIsNewMinuteModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('list');
  const [activeView, setActiveView] = useState<'tasks' | 'minutes' | 'meetings'>('tasks');
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveTaskId(event.active.id as string);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    const activeTask = tasks.find(t => t.id === activeId);
    if (!activeTask) return;

    // Determine if over a column or another task
    const overTask = tasks.find(t => t.id === overId);
    const overColumn = statuses.find(s => s === overId);

    const newStatus = overColumn || overTask?.status;

    if (newStatus && activeTask.status !== newStatus) {
      onUpdateTask({ ...activeTask, status: newStatus as TaskStatus });
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTaskId(null);

    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    const activeTask = tasks.find(t => t.id === activeId);
    if (!activeTask) return;

    const overColumn = statuses.find(s => s === overId);
    const overTask = tasks.find(t => t.id === overId);
    const newStatus = overColumn || overTask?.status;

    if (newStatus && activeTask.status !== newStatus) {
      onUpdateTask({ ...activeTask, status: newStatus as TaskStatus });
    }
  };
  
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [aiDraft, setAiDraft] = useState<{ summary: string, details: string, decisions: string[] } | null>(null);
  
  // Google Calendar Integration
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSyncCalendarModalOpen, setIsSyncCalendarModalOpen] = useState(false);

  // Filter tasks by client and quarter
  const filteredTasks = tasks.filter(t => 
    (activeClientId === 'all' || t.clientId === activeClientId) && 
    t.quarter === activeQuarter &&
    !t.isArchived &&
    (activeView === 'meetings' ? t.id.startsWith('meeting-') : !t.id.startsWith('meeting-')) &&
    (t.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
     t.description?.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const statuses: TaskStatus[] = ['Pendiente', 'En Proceso', 'Completada'];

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
    if (selectedTaskIds.size === filteredTasks.length) {
      setSelectedTaskIds(new Set());
    } else {
      setSelectedTaskIds(new Set(filteredTasks.map(t => t.id)));
    }
  };

  const handleBulkDelete = () => {
    if (selectedTaskIds.size === 0) return;
    if (confirm(`¿Estás seguro de eliminar ${selectedTaskIds.size} tareas?`)) {
      if (onDeleteTasks) {
        onDeleteTasks(Array.from(selectedTaskIds));
      } else {
        // Fallback to single deletes if parent doesn't support bulk
        selectedTaskIds.forEach(id => onDeleteTask(id));
      }
      setSelectedTaskIds(new Set());
    }
  };

  const handleDeleteAll = () => {
    if (filteredTasks.length === 0) return;
    if (confirm('¿Estás seguro de eliminar TODAS las tareas de este trimestre?')) {
      const allIds = filteredTasks.map(t => t.id);
      if (onDeleteTasks) {
        onDeleteTasks(allIds);
      } else {
        allIds.forEach(id => onDeleteTask(id));
      }
      setSelectedTaskIds(new Set());
    }
  };

  const handleUpdateStatus = (taskId: string, newStatus: TaskStatus) => {
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      onUpdateTask({ ...task, status: newStatus });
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
      // Try reading as text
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
      1. "resumen": Un resumen ejecutivo conciso.
      2. "detalles": Los detalles importantes discutidos.
      3. "proximosPasos": Una lista de tareas concretas a realizar.

      Texto de la minuta:
      ${text}
    `;

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              details: { type: Type.STRING },
              nextSteps: { 
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: ["summary", "details", "nextSteps"]
          }
        }
      });

      const result = JSON.parse(response.text);
      setAiDraft({
        summary: result.summary,
        details: result.details,
        decisions: result.nextSteps
      });
      // Open modal if not open
      setIsNewMinuteModalOpen(true);
    } catch (error) {
      console.error('AI Processing error:', error);
    }
  };

  const handleAddComment = (taskId: string, text: string) => {
    if (!text.trim() || !currentUser) return;
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      const newComment: TaskComment = {
        id: Math.random().toString(36).substr(2, 9),
        author: currentUser.name,
        text,
        timestamp: new Date().toLocaleString()
      };
      onUpdateTask({
        ...task,
        comments: [...task.comments, newComment]
      });
    }
  };

  const handleArchiveCompleted = () => {
    const completedTasks = filteredTasks.filter(t => t.status === 'Completada');
    completedTasks.forEach(t => {
      onUpdateTask({ ...t, isArchived: true });
    });
  };

  const [isGeneratingMeetings, setIsGeneratingMeetings] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);

  const generateQuarterlyMeetings = async () => {
    setIsGeneratingMeetings(true);
    const startDate = new Date(); // In a real app, this should come from QuarterSettings
    // Find the next Monday or a fixed start
    const day = startDate.getDay();
    const diff = startDate.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is sunday
    const monday = new Date(startDate.setDate(diff));

    for (let i = 0; i < 13; i++) {
        const meetingDate = new Date(monday);
        meetingDate.setDate(monday.getDate() + (i * 7));
        
        const newTask: Task = {
          id: 'meeting-' + Math.random().toString(36).substr(2, 9),
          title: `Reunión de Seguimiento Semanal - Semana ${i + 1}`,
          description: `Sesión estratégica semanal para revisión de objetivos y avances del trimestre ${activeQuarter}.`,
          status: 'Pendiente',
          assigneeIds: [], // To be assigned by user
          clientId: activeClientId || '',
          quarter: activeQuarter,
          createdAt: new Date().toLocaleString(),
          dueDate: meetingDate.toISOString().split('T')[0],
          comments: [],
        };
        await onAddTask(newTask);
    }
    setIsGeneratingMeetings(false);
    setShowGenerateModal(false);
    toast.info('Se han generado las 13 reuniones para el trimestre.');
  };

  return (
    <div className="p-8 pb-32">
      {/* View Switcher */}
      <div className="flex flex-wrap items-center gap-2 mb-10 bg-slate-50 p-1.5 rounded-[28px] border border-slate-200 w-fit max-w-full">
        <button 
          onClick={() => setActiveView('tasks')}
          className={`flex-1 sm:flex-none flex items-center justify-center gap-3 px-6 sm:px-8 py-3 rounded-[24px] text-[10px] font-black uppercase tracking-widest italic transition-all ${
            activeView === 'tasks' ? 'bg-[#0F172A] text-white shadow-xl' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <ClipboardList size={16} />
          Tareas
        </button>
        <button 
          onClick={() => setActiveView('meetings')}
          className={`flex-1 sm:flex-none flex items-center justify-center gap-3 px-6 sm:px-8 py-3 rounded-[24px] text-[10px] font-black uppercase tracking-widest italic transition-all ${
            activeView === 'meetings' ? 'bg-[#0F172A] text-white shadow-xl' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <Calendar size={16} />
          Reuniones Fijas
        </button>
        <button 
          onClick={() => setActiveView('minutes')}
          className={`flex-1 sm:flex-none flex items-center justify-center gap-3 px-6 sm:px-8 py-3 rounded-[24px] text-[10px] font-black uppercase tracking-widest italic transition-all ${
            activeView === 'minutes' ? 'bg-[#0F172A] text-white shadow-xl' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <FileText size={16} />
          Minutas
        </button>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
        <div>
          <h2 className="text-4xl font-black text-[#0F172A] tracking-tight mb-2 uppercase italic">
            {activeView === 'tasks' ? (
              <>Acciones & <span className="text-blue-600">Tareas</span></>
            ) : activeView === 'meetings' ? (
              <>Reuniones <span className="text-blue-600">Calendarizadas</span></>
            ) : (
              <>Historial de <span className="text-blue-600">Minutas</span></>
            )}
          </h2>
          <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px] flex items-center gap-2">
            <Calendar size={12} className="text-blue-600" />
            {activeView === 'tasks' ? 'Flujo operativo' : activeView === 'meetings' ? 'Sesiones fijas del trimestre' : 'Registro de encuentros'} • {activeQuarter}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 w-full lg:w-auto">
          {activeView === 'meetings' && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
              <button 
                onClick={() => setIsSyncCalendarModalOpen(true)}
                className="flex items-center justify-center gap-3 px-8 py-4 bg-emerald-600 text-white rounded-[24px] hover:bg-emerald-700 transition-all font-black uppercase text-[10px] tracking-widest italic shadow-xl shadow-emerald-900/10 disabled:opacity-50"
              >
                <Calendar size={18} />
                Agendar Trimestre en Calendar
              </button>
              <button 
                onClick={() => setShowGenerateModal(true)}
                className="flex items-center justify-center gap-3 px-8 py-4 bg-blue-50 text-blue-600 rounded-[24px] hover:bg-blue-100 transition-all font-black uppercase text-[10px] tracking-widest italic border border-blue-200"
              >
                <Plus size={18} />
                Generar Plan Trimestral (13 Semanas)
              </button>
            </div>
          )}

          <AnimatePresence>
            {showGenerateModal && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#0F172A]/80 backdrop-blur-md"
              >
                <motion.div 
                  initial={{ scale: 0.9, y: 20 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.9, y: 20 }}
                  className="bg-white rounded-[40px] p-10 max-w-lg w-full shadow-2xl border border-white/20 text-center"
                >
                  <div className="w-20 h-20 bg-blue-50 rounded-3xl flex items-center justify-center mx-auto mb-8">
                    <Calendar className="text-blue-600" size={40} />
                  </div>
                  <h3 className="text-2xl font-black text-[#0F172A] uppercase italic tracking-tighter mb-4">Generar Ciclo de Reuniones</h3>
                  <p className="text-slate-500 text-sm mb-8 leading-relaxed">
                    Se crearán automáticamente 13 reuniones semanales para el trimestre <strong>{activeQuarter}</strong> asociadas al cliente seleccionado. Esto te permitirá llevar un control operativo riguroso.
                  </p>
                  <div className="flex gap-4">
                    <button 
                      onClick={() => setShowGenerateModal(false)}
                      disabled={isGeneratingMeetings}
                      className="flex-1 py-4 bg-slate-50 text-[#0F172A] rounded-2xl font-black uppercase text-[10px] tracking-widest hover:bg-slate-100 transition-all"
                    >
                      Cancelar
                    </button>
                    <button 
                      onClick={generateQuarterlyMeetings}
                      disabled={isGeneratingMeetings}
                      className="flex-1 py-4 bg-[#0F172A] text-white rounded-2xl font-black uppercase text-[10px] tracking-widest hover:bg-blue-600 transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-900/20"
                    >
                      {isGeneratingMeetings ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Generando...
                        </>
                      ) : (
                        'Confirmar y Crear'
                      )}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>


          {activeView === 'tasks' && (
            <div className="flex flex-wrap items-center gap-4 w-full sm:w-auto">
              {/* Deletion Controls */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  onClick={selectAllTasks}
                  className="p-3 bg-white border-2 border-slate-100 rounded-xl text-slate-400 hover:text-blue-600 transition-all flex items-center gap-2"
                  title="Seleccionar todo"
                >
                  {selectedTaskIds.size === filteredTasks.length && filteredTasks.length > 0 ? <CheckSquare size={18} /> : <Square size={18} />}
                </button>
                
                {selectedTaskIds.size > 0 && (
                  <button
                    onClick={handleBulkDelete}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3 bg-red-50 text-red-600 border-2 border-red-100 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-red-100 transition-all"
                  >
                    <Trash2 size={16} />
                    Borrar ({selectedTaskIds.size})
                  </button>
                )}

                <button
                  onClick={handleDeleteAll}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3 bg-slate-50 text-slate-400 border-2 border-slate-100 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-100 hover:text-red-500 transition-all"
                >
                  Borrar Todas
                </button>
              </div>

              {/* View Toggle */}
              <div className="flex items-center bg-white border-2 border-slate-100 rounded-[24px] p-1 shadow-sm w-full sm:w-auto">
                <button 
                  onClick={() => setViewMode('kanban')}
                  className={`flex-1 sm:flex-none px-6 py-3 rounded-[20px] text-[10px] font-black uppercase tracking-widest italic transition-all ${
                    viewMode === 'kanban' ? 'bg-[#0F172A] text-white shadow-lg' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  Kanban
                </button>
                <button 
                  onClick={() => setViewMode('list')}
                  className={`flex-1 sm:flex-none px-6 py-3 rounded-[20px] text-[10px] font-black uppercase tracking-widest italic transition-all ${
                    viewMode === 'list' ? 'bg-[#0F172A] text-white shadow-lg' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  Lista
                </button>
              </div>
            </div>
          )}

          <div className="relative group w-full sm:w-auto sm:flex-1 md:flex-none">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 transition-colors" size={18} />
            <input 
              type="text"
              placeholder={activeView === 'tasks' ? "Buscar acción..." : "Buscar minuta..."}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-12 pr-6 py-4 bg-white border-2 border-slate-100 rounded-[24px] text-sm font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all w-full sm:w-64 shadow-sm"
            />
          </div>

          <button 
            onClick={() => activeView === 'tasks' ? setIsNewTaskModalOpen(true) : setIsNewMinuteModalOpen(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-3 px-8 py-4 bg-[#0F172A] text-white rounded-[24px] hover:bg-blue-600 transition-all shadow-xl shadow-blue-900/10 group overflow-hidden relative"
          >
            <div className="absolute inset-0 bg-blue-500 translate-y-full group-hover:translate-y-0 transition-transform" />
            <Plus size={20} className="relative z-10" />
            <span className="text-xs font-black uppercase tracking-widest relative z-10 italic">
              {activeView === 'tasks' ? 'Nueva Tarea' : 'Nueva Minuta'}
            </span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      {activeView === 'tasks' ? (
        viewMode === 'kanban' ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-8 overflow-x-auto pb-8 snap-x scroll-smooth custom-scrollbar">
            {statuses.map(status => {
              const statusTasks = filteredTasks.filter(t => t.status === status);
              return (
                <SortableColumn 
                  key={status}
                  id={status}
                  title={status}
                  tasks={statusTasks}
                  users={users}
                  selectedTaskIds={selectedTaskIds}
                  onToggleSelect={toggleTaskSelection}
                  onSelectTask={setSelectedTask}
                  onStatusCycle={handleUpdateStatus}
                  statuses={statuses}
                />
              );
            })}
          </div>
          <DragOverlay>
            {activeTaskId ? (
              <div className="opacity-80 scale-105 pointer-events-none rotate-2">
                <TaskCard 
                  task={tasks.find(t => t.id === activeTaskId)!}
                  users={users}
                  isSelected={selectedTaskIds.has(activeTaskId)}
                  isDragging
                />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
        ) : (
        <div className="bg-white rounded-[40px] border border-slate-100 overflow-hidden shadow-sm">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-8 py-5 w-12 text-center">
                   <div 
                    onClick={selectAllTasks}
                    className="w-5 h-5 rounded border-2 border-slate-200 flex items-center justify-center cursor-pointer transition-all hover:border-blue-500"
                  >
                    {selectedTaskIds.size === filteredTasks.length && filteredTasks.length > 0 && <Check size={12} strokeWidth={4} className="text-blue-600" />}
                  </div>
                </th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Tarea</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Estado</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Responsable</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest italic">Creada</th>
                <th className="px-8 py-5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filteredTasks.map(task => (
                <tr 
                  key={task.id}
                  onClick={() => setSelectedTask(task)}
                  className={`group hover:bg-slate-50/50 cursor-pointer transition-all ${selectedTaskIds.has(task.id) ? 'bg-blue-50/30' : ''}`}
                >
                  <td className="px-8 py-6 text-center" onClick={(e) => toggleTaskSelection(task.id, e)}>
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
                      selectedTaskIds.has(task.id) ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-200 group-hover:border-blue-400'
                    }`}>
                      <Check size={12} strokeWidth={4} />
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-4">
                      {task.status === 'Completada' ? (
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-500 flex items-center justify-center">
                          <CheckCircle2 size={20} />
                        </div>
                      ) : (
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                          task.status === 'Pendiente' ? 'bg-amber-50 text-amber-500' : 'bg-blue-50 text-blue-500'
                        }`}>
                          <Clock size={20} />
                        </div>
                      )}
                      <div>
                        <h4 className={`text-sm font-black text-[#0F172A] uppercase italic tracking-tighter ${task.status === 'Completada' ? 'line-through text-slate-400' : ''}`}>
                          {task.title}
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          {task.comments.length > 0 && (
                            <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded flex items-center gap-1">
                              <MessageSquare size={10} /> {task.comments.length}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest italic ${
                      task.status === 'Pendiente' ? 'bg-amber-50 text-amber-600' :
                      task.status === 'En Proceso' ? 'bg-blue-50 text-blue-600' :
                      'bg-emerald-100 text-emerald-700'
                    }`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${
                        task.status === 'Pendiente' ? 'bg-amber-400' :
                        task.status === 'En Proceso' ? 'bg-blue-500' :
                        'bg-emerald-500'
                      }`} />
                      {task.status}
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex -space-x-2">
                       {Array.from(new Set(task.assigneeIds || [])).map(userId => {
                          const user = users.find(u => u.id === userId);
                          return (
                            <div key={userId} className="w-8 h-8 rounded-xl bg-slate-100 border-2 border-white flex items-center justify-center text-slate-400 overflow-hidden shadow-sm">
                              {user?.avatar ? (
                                <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
                              ) : (
                                <UserIcon size={14} />
                              )}
                            </div>
                          )
                       })}
                    </div>
                  </td>
                  <td className="px-8 py-6 text-right flex items-center justify-end gap-2">
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTask(task.id);
                      }}
                      className="p-3 text-slate-300 hover:text-red-500 hover:bg-red-50 transition-all rounded-xl opacity-0 group-hover:opacity-100"
                    >
                      <Trash2 size={16} />
                    </button>
                    <button className="p-3 text-slate-300 group-hover:text-blue-600 group-hover:bg-blue-50 transition-all rounded-xl">
                      <ChevronRight size={18} />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredTasks.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-8 py-20 text-center">
                    <div className="flex flex-col items-center gap-4 opacity-20">
                      <TrendingUp size={40} />
                      <p className="text-sm font-black uppercase tracking-widest italic">No se encontraron tareas</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {minutes.length > 0 ? (
            minutes.filter(m => 
              m.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
              m.summary.toLowerCase().includes(searchTerm.toLowerCase())
            ).map(minute => (
              <motion.div
                key={minute.id}
                onClick={() => setSelectedMinute(minute)}
                className="bg-white p-8 rounded-[40px] border-2 border-slate-100 hover:border-blue-200 hover:shadow-xl transition-all cursor-pointer group"
              >
                <div className="flex items-start justify-between mb-6">
                  <div className="w-12 h-12 rounded-[20px] bg-blue-50 text-blue-600 flex items-center justify-center shadow-sm">
                    <FileText size={24} />
                  </div>
                  <div className="text-[10px] font-black text-slate-300 uppercase tracking-widest bg-slate-50 px-3 py-1 rounded-full">
                    {minute.date}
                  </div>
                </div>
                <h4 className="text-lg font-black text-[#0F172A] uppercase italic tracking-tighter mb-3 leading-tight group-hover:text-blue-600 transition-colors">
                  {minute.title}
                </h4>
                <p className="text-xs font-medium text-slate-400 line-clamp-3 mb-6 italic leading-relaxed">
                  {minute.summary}
                </p>
                <div className="flex items-center justify-between pt-6 border-t border-slate-50">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-full uppercase tracking-widest">
                      {minute.decisions.length} Decisiones
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300 group-hover:text-blue-400 transition-colors">
                    <span className="text-[10px] font-black uppercase tracking-widest">Ver Minuta</span>
                    <ArrowUpRight size={14} />
                  </div>
                </div>
              </motion.div>
            ))
          ) : (
            <div className="col-span-full py-32 border-4 border-dashed border-slate-50 rounded-[60px] flex flex-col items-center justify-center text-slate-200">
              <FileText size={64} className="mb-6 opacity-20" />
              <p className="text-sm font-black uppercase tracking-[0.3em] italic">No hay minutas registradas aún</p>
              <button 
                onClick={() => setIsNewMinuteModalOpen(true)}
                className="mt-8 px-8 py-4 bg-slate-50 text-slate-400 rounded-[24px] text-[10px] font-black uppercase tracking-widest hover:bg-blue-50 hover:text-blue-600 transition-all italic border border-slate-200"
              >
                Crear Primera Minuta
              </button>
            </div>
          )}
        </div>
      )}

      {/* Task Detail Modal */}
      <AnimatePresence>
        {selectedTask && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-[#0F172A]/40 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleCloseModal}
              className="absolute inset-0"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-4xl max-h-[85vh] bg-[#F8FAFC] rounded-[48px] shadow-2xl flex flex-col overflow-hidden border border-slate-200"
            >
              {/* Modal Header - ContentModal Style */}
              <div className="flex items-center justify-between p-8 border-b border-slate-100 bg-white sticky top-0 z-[30]">
                <div className="flex items-center gap-6">
                   <div className={`w-14 h-14 rounded-[22px] flex items-center justify-center text-white shadow-xl ${
                      selectedTask.status === 'Completada' ? 'bg-emerald-600' :
                      selectedTask.status === 'En Proceso' ? 'bg-blue-600' : 'bg-amber-500'
                   }`}>
                     {selectedTask.status === 'Completada' ? <CheckCircle size={24} /> : <Clock size={24} />}
                   </div>
                   <div>
                      <h4 className="text-xl font-bold text-[#0F172A] uppercase italic tracking-tight">{selectedTask.title}</h4>
                      <div className="flex items-center gap-3 mt-1">
                         <span className={`text-[10px] font-black uppercase tracking-widest italic ${
                           selectedTask.status === 'Completada' ? 'text-emerald-600' :
                           selectedTask.status === 'En Proceso' ? 'text-blue-600' : 'text-amber-600'
                         }`}>{selectedTask.status}</span>
                         <div className="w-1 h-1 rounded-full bg-slate-200" />
                         <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Acción Id: {selectedTask.id.slice(0, 8)}</span>
                      </div>
                   </div>
                </div>
                <button 
                  onClick={handleCloseModal} 
                  className="p-4 bg-slate-100 text-[#0F172A] hover:bg-slate-200 rounded-full transition-all"
                >
                  <X size={24} />
                </button>
              </div>

              {/* Scrollable Container */}
              <div className="flex-1 overflow-y-auto overscroll-contain custom-scrollbar p-10 space-y-10">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                  {/* Left: Description */}
                  <div className="bg-white p-10 rounded-[40px] shadow-sm border border-slate-100 flex flex-col h-full">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block mb-6 italic">Descripción / Instrucciones</label>
                    <textarea
                      value={selectedTask.description || ''}
                      onChange={(e) => onUpdateTask({ ...selectedTask, description: e.target.value })}
                      placeholder="Sin descripción adicional..."
                      className="flex-1 w-full bg-slate-50 border-2 border-transparent focus:border-blue-200 rounded-[24px] p-8 text-sm font-medium text-[#0F172A] leading-relaxed italic resize-none min-h-[300px] outline-none transition-all shadow-inner"
                    />
                  </div>

                  {/* Right: Info */}
                  <div className="space-y-10">
                    {/* Status & Assignee Actions */}
                    <div className="bg-white p-10 rounded-[40px] shadow-sm border border-slate-100 space-y-10">
                      <div>
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block mb-6 italic">Estado de la Tarea</label>
                        <div className="grid grid-cols-1 gap-3">
                          {statuses.map(s => (
                            <button
                               key={s}
                               onClick={() => handleUpdateStatus(selectedTask.id, s)}
                               className={`w-full p-6 p-y-5 rounded-[22px] text-[10px] font-black uppercase italic tracking-widest transition-all text-left flex items-center justify-between group ${
                                 selectedTask.status === s 
                                   ? 'bg-[#0F172A] text-white shadow-xl' 
                                   : 'bg-slate-50 text-slate-400 hover:bg-slate-100'
                               }`}
                            >
                               {s}
                               {selectedTask.status === s && <CheckCircle size={18} />}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block mb-6 italic">Responsables Asignados</label>
                        <div className="flex flex-wrap gap-2 mb-4 bg-slate-50 p-4 rounded-[22px] min-h-[60px] border-2 border-slate-100 inset-shadow-sm">
                           {Array.from(new Set(selectedTask.assigneeIds || [])).map(uid => (
                             <div key={uid} className="flex items-center gap-2 px-4 py-2 bg-[#0F172A] text-white rounded-xl text-[10px] font-black uppercase tracking-tighter">
                                {users.find(u => u.id === uid)?.name}
                                <button 
                                  onClick={() => onUpdateTask({ ...selectedTask, assigneeIds: selectedTask.assigneeIds.filter(id => id !== uid) })}
                                  className="hover:text-red-400 transition-colors"
                                >
                                  <X size={12} />
                                </button>
                             </div>
                           ))}
                           {(selectedTask.assigneeIds || []).length === 0 && <span className="text-slate-300 text-[10px] font-bold uppercase py-2">Sin responsables asignados</span>}
                        </div>
                        <select
                           onChange={(e) => {
                             if (!e.target.value) return;
                             if (!(selectedTask.assigneeIds || []).includes(e.target.value)) {
                               onUpdateTask({ ...selectedTask, assigneeIds: [...(selectedTask.assigneeIds || []), e.target.value] });
                             }
                             e.target.value = '';
                           }}
                           className="w-full text-[11px] font-black text-[#0F172A] bg-white border-2 border-slate-100 focus:border-blue-500 rounded-[22px] px-8 py-5 outline-none cursor-pointer uppercase italic shadow-sm"
                        >
                          <option value="">+ Añadir Responsable</option>
                          {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom: Comments Section */}
                <div className="bg-white p-10 rounded-[48px] shadow-sm border border-slate-100 space-y-10">
                  <div className="flex items-center justify-between px-2">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-[20px] bg-blue-50 text-blue-600 flex items-center justify-center shadow-sm">
                        <MessageSquare size={24} />
                      </div>
                      <h4 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">Comentarios y Seguimiento</h4>
                    </div>
                    <div className="px-4 py-2 bg-slate-50 rounded-full border border-slate-100">
                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{selectedTask.comments.length} Mensajes</span>
                    </div>
                  </div>

                  <div className="space-y-6 max-h-[500px] overflow-y-auto custom-scrollbar pr-6">
                    {selectedTask.comments.length === 0 ? (
                      <div className="py-24 text-center opacity-20">
                        <MessageSquare size={48} className="mx-auto mb-4" />
                        <p className="text-base font-black uppercase italic tracking-widest">Aún no hay reportes de avance</p>
                      </div>
                    ) : (
                      selectedTask.comments.map((comment) => {
                        const isCurrentUser = currentUser?.name === comment.author;
                        return (
                          <div key={comment.id} className={`flex ${isCurrentUser ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-[75%] space-y-2`}>
                              {!isCurrentUser && (
                                <span className="text-[9px] font-black text-slate-400 uppercase ml-4">{comment.author}</span>
                              )}
                              <div className={`p-6 rounded-[32px] text-sm font-medium leading-relaxed shadow-sm ${
                                isCurrentUser 
                                  ? 'bg-[#0F172A] text-white rounded-tr-none' 
                                  : 'bg-slate-50 text-[#0F172A] rounded-tl-none border border-slate-100'
                              }`}>
                                {comment.text}
                              </div>
                              <p className={`text-[8px] font-black text-slate-300 uppercase italic tracking-[0.1em] px-4 ${isCurrentUser ? 'text-right' : 'text-left'}`}>
                                {comment.timestamp}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Comment Input */}
                  <div className="relative pt-10 border-t border-slate-100">
                    <textarea
                      id="new-comment"
                      placeholder="Describa el avance o actualización de esta tarea..."
                      className="w-full bg-slate-50 border-2 border-transparent focus:border-blue-200 rounded-[32px] px-8 py-6 text-sm font-medium text-[#0F172A] outline-none placeholder:text-slate-300 resize-none min-h-[150px] transition-all shadow-inner"
                    />
                    <button 
                      onClick={() => {
                        const textarea = document.getElementById('new-comment') as HTMLTextAreaElement;
                        handleAddComment(selectedTask.id, textarea.value);
                        textarea.value = '';
                      }}
                      className="absolute bottom-10 right-10 flex items-center gap-3 px-8 py-5 bg-[#0F172A] text-white rounded-[24px] hover:bg-blue-600 transition-all shadow-2xl active:scale-95 group"
                    >
                      <span className="text-[10px] font-black uppercase tracking-widest italic pl-2">Publicar Avance</span>
                      <Send size={18} className="group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-8 bg-white border-t border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-4 text-slate-400">
                  <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center">
                    <UserIcon size={18} />
                  </div>
                  <div>
                    <p className="text-[8px] font-black uppercase tracking-widest">Asignados a</p>
                    <div className="flex -space-x-1">
                      {Array.from(new Set(selectedTask.assigneeIds || [])).map(uid => (
                        <div key={uid} className="text-[10px] font-bold text-[#1E293B] bg-slate-100 px-2 py-0.5 rounded border border-white">
                          {users.find(u => u.id === uid)?.name}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex gap-4">
                  <button 
                    onClick={() => setSelectedTask(null)}
                    className="px-8 py-4 bg-[#0F172A] text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-600 transition-all italic shadow-xl shadow-slate-200"
                  >
                    Finalizar Revisión
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* New Task Modal */}
      <AnimatePresence>
        {isNewTaskModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsNewTaskModalOpen(false)}
              className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-xl bg-white rounded-[48px] shadow-2xl p-12"
            >
              <h3 className="text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter mb-12">Crear Nueva Tarea</h3>
              
              <form onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const resolvedClientId = activeClientId === 'all' ? (formData.get('clientId') as string) : activeClientId;
                const newTask: Task = {
                  id: 'task-' + Math.random().toString(36).substr(2, 9),
                  title: formData.get('title') as string,
                  description: formData.get('description') as string,
                  assigneeIds: Array.from(formData.getAll('assigneeIds') as string[]),
                  status: 'Pendiente',
                  clientId: resolvedClientId,
                  quarter: activeQuarter,
                  createdAt: new Date().toLocaleString(),
                  comments: []
                };
                onAddTask(newTask);
                setIsNewTaskModalOpen(false);
              }} className="space-y-8">
                {activeClientId === 'all' && clients && (
                  <div className="space-y-3">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-4 italic">Marca asignada</label>
                    <select 
                      name="clientId"
                      required
                      className="w-full p-6 bg-slate-50 border-2 border-slate-50 rounded-[28px] text-sm font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all shadow-inner"
                    >
                      <option value="">Selecciona una cuenta</option>
                      {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                )}
                
                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-4 italic">Título de la acción</label>
                  <input 
                    name="title"
                    required
                    autoFocus
                    placeholder="Ej. Revisar contrato de venta"
                    className="w-full p-6 bg-slate-50 border-2 border-slate-50 rounded-[28px] text-sm font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all shadow-inner"
                  />
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-4 italic">Descripción (Opcional)</label>
                  <textarea 
                    name="description"
                    placeholder="Detalles adicionales..."
                    className="w-full p-6 bg-slate-50 border-2 border-slate-50 rounded-[28px] text-sm font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all shadow-inner min-h-[100px] resize-none"
                  />
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-4 italic">Responsables Asignados</label>
                  <select 
                    multiple
                    name="assigneeIds"
                    required
                    className="w-full p-6 bg-slate-50 border-2 border-slate-50 rounded-[28px] text-sm font-black text-[#0F172A] outline-none focus:border-blue-600 transition-all italic shadow-inner uppercase tracking-wider h-32"
                  >
                    {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                  <p className="text-[8px] font-bold text-slate-400 px-4 uppercase tracking-widest">Mantén presionado Ctrl para seleccionar varios</p>
                </div>

                <div className="flex gap-4 pt-6">
                  <button 
                    type="button"
                    onClick={() => setIsNewTaskModalOpen(false)}
                    className="flex-1 py-6 bg-slate-100 text-slate-400 rounded-[28px] text-xs font-black uppercase tracking-widest hover:bg-slate-200 transition-all italic"
                  >
                    Cancelar
                  </button>
                  <button 
                    type="submit"
                    className="flex-3 py-6 bg-[#0F172A] text-white rounded-[28px] text-xs font-black uppercase tracking-widest hover:bg-blue-600 transition-all shadow-xl shadow-blue-900/10 italic"
                  >
                    Guardar Tarea
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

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
              className="relative w-full max-w-2xl bg-white rounded-[48px] shadow-2xl p-10 max-h-[90vh] overflow-y-auto overscroll-contain custom-scrollbar"
            >
                <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                  <h3 className="text-3xl font-black text-[#0F172A] uppercase italic tracking-tighter">Nueva Minuta de Reunión</h3>
                  <button 
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isProcessingFile}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-100 transition-all disabled:opacity-50"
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
                <button onClick={() => setIsNewMinuteModalOpen(false)} className="p-3 bg-slate-100 rounded-full text-slate-400 hover:text-red-500 transition-all">
                  <X size={20} />
                </button>
              </div>
              
              <form onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const resolvedClientId = activeClientId === 'all' ? (formData.get('clientId') as string) : activeClientId;
                const rawDecisions = (formData.get('decisions') as string).split('\n').filter(d => d.trim());
                const selectedAssignees = Array.from(formData.getAll('assigneeIds') as string[]);
                
                const minuteId = 'min-' + Math.random().toString(36).substr(2, 9);
                const tasksCreated: string[] = [];

                // Automatically create tasks for each decision if requested
                if (formData.get('createTasks') === 'on') {
                  rawDecisions.forEach(decision => {
                    const taskId = 'task-' + Math.random().toString(36).substr(2, 9);
                    const newTask: Task = {
                      id: taskId,
                      title: decision,
                      description: `Tarea automática creada desde la minuta: ${formData.get('title')}`,
                      assigneeIds: selectedAssignees,
                      status: 'Pendiente',
                      clientId: resolvedClientId,
                      quarter: activeQuarter,
                      createdAt: new Date().toLocaleString(),
                      comments: []
                    };
                    onAddTask(newTask);
                    tasksCreated.push(taskId);
                  });
                }

                const newMinute: MeetingMinute = {
                  id: minuteId,
                  clientId: resolvedClientId,
                  quarter: activeQuarter,
                  date: formData.get('date') as string,
                  title: formData.get('title') as string,
                  summary: formData.get('summary') as string,
                  details: formData.get('details') as string,
                  decisions: rawDecisions,
                  tasksCreated,
                  rawNotes: formData.get('rawNotes') as string
                };

                onAddMinute(newMinute);
                setAiDraft(null);
                setIsNewMinuteModalOpen(false);
              }} className="space-y-6">
                {activeClientId === 'all' && clients && (
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-2 italic">Marca asignada</label>
                    <select 
                      name="clientId"
                      required
                      className="w-full p-4 bg-slate-50 border-2 border-slate-50 rounded-[20px] text-sm font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all font-black"
                    >
                      <option value="">Selecciona una cuenta</option>
                      {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-2 italic">Título de la Reunión</label>
                    <input 
                      name="title"
                      required
                      defaultValue={aiDraft ? `Resumen: ${new Date().toLocaleDateString()}` : ''}
                      placeholder="Ej. Reunión Mensual de Estrategia"
                      className="w-full p-4 bg-slate-50 border-2 border-slate-50 rounded-[20px] text-sm font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all font-black"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-2 italic">Fecha</label>
                    <input 
                      name="date"
                      type="date"
                      defaultValue={new Date().toISOString().split('T')[0]}
                      required
                      onClick={(e) => (e.target as any).showPicker?.()}
                      className="w-full p-4 bg-slate-50 border-2 border-slate-50 rounded-[20px] text-sm font-bold text-[#0F172A] outline-none focus:border-blue-600 transition-all cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-2 italic">Resumen Ejecutivo</label>
                  <textarea 
                    name="summary"
                    defaultValue={aiDraft?.summary || ''}
                    placeholder="Resumen ejecutivo de lo conversado..."
                    className="w-full p-6 bg-slate-100/50 border-2 border-transparent focus:border-blue-600 rounded-[28px] text-sm font-bold text-[#0F172A] outline-none transition-all min-h-[100px] resize-none italic shadow-inner"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-2 italic">Detalles</label>
                  <textarea 
                    name="details"
                    defaultValue={aiDraft?.details || ''}
                    placeholder="Detalles importantes..."
                    className="w-full p-6 bg-slate-50 border-2 border-transparent focus:border-blue-600 rounded-[28px] text-sm font-medium text-[#0F172A] outline-none transition-all min-h-[120px] resize-none shadow-inner"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-2 italic">Próximos Pasos (Tareas, una por línea)</label>
                  <textarea 
                    name="decisions"
                    defaultValue={aiDraft?.decisions.join('\n') || ''}
                    placeholder="Tarea 1&#10;Tarea 2..."
                    className="w-full p-6 bg-blue-50/30 border-2 border-blue-100 focus:border-blue-600 rounded-[28px] text-sm font-black text-blue-600 outline-none transition-all min-h-[120px] resize-none italic"
                  />
                </div>

                <div className="bg-slate-50 p-6 rounded-[28px] border border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                      <Save size={20} />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-[#0F172A] uppercase italic">Generar Tareas</p>
                      <p className="text-[8px] font-bold text-slate-400 uppercase">Cada decisión será una tarea en el tablero</p>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" name="createTasks" className="sr-only peer" defaultChecked />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block px-2 italic">Asignar Tareas Generadas a:</label>
                  <select 
                    multiple
                    name="assigneeIds"
                    className="w-full p-4 bg-slate-100 border-2 border-transparent focus:border-blue-600 rounded-[20px] text-sm font-black text-[#0F172A] outline-none transition-all italic uppercase tracking-wider h-32"
                  >
                    {users.map(u => <option key={u.id} value={u.id} className="py-2 px-4 rounded-lg hover:bg-blue-50">{u.name}</option>)}
                  </select>
                  <p className="text-[8px] font-bold text-slate-400 px-2 uppercase tracking-widest">Ctrl+Clic para múltiples responsables</p>
                </div>

                <div className="flex gap-4 pt-4">
                  <button 
                    type="button"
                    onClick={() => setIsNewMinuteModalOpen(false)}
                    className="flex-1 py-5 bg-slate-100 text-slate-400 rounded-[24px] text-xs font-black uppercase tracking-widest hover:bg-slate-200 transition-all italic"
                  >
                    Descartar
                  </button>
                  <button 
                    type="submit"
                    className="flex-2 py-5 bg-[#0F172A] text-white rounded-[24px] text-xs font-black uppercase tracking-widest hover:bg-emerald-600 transition-all shadow-xl shadow-blue-900/10 italic"
                  >
                    Guardar Minuta & Crear Tareas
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
              className="relative w-full max-w-3xl bg-white rounded-[48px] shadow-2xl p-12 max-h-[85vh] overflow-y-auto overscroll-contain custom-scrollbar"
            >
              <div className="flex items-center justify-between mb-10 pb-6 border-b border-slate-50">
                <div className="flex items-center gap-6">
                  <div className="w-16 h-16 rounded-[24px] bg-blue-600 text-white flex items-center justify-center shadow-xl">
                    <FileText size={32} />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black text-[#0F172A] uppercase italic tracking-tighter">{selectedMinute.title}</h3>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2 mt-1">
                      <Calendar size={12} className="text-blue-500" />
                      {selectedMinute.date} • {activeQuarter}
                    </p>
                  </div>
                </div>
                <button onClick={() => setSelectedMinute(null)} className="p-4 bg-slate-50 rounded-full text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all">
                  <X size={24} />
                </button>
              </div>

              <div className="space-y-10">
                <div>
                  <label className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] block mb-4 italic pl-1">Resumen Ejecutivo</label>
                  <div className="bg-slate-50 p-8 rounded-[32px] text-sm font-medium text-[#0F172A] leading-relaxed italic border border-slate-100">
                    {selectedMinute.summary}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] block mb-4 italic pl-1">Acuerdos y Decisiones</label>
                  <div className="space-y-3">
                    {selectedMinute.decisions.map((decision, idx) => (
                      <div key={idx} className="flex items-start gap-4 p-4 rounded-[20px] bg-emerald-50/30 border border-emerald-100/50 group">
                        <div className="w-6 h-6 rounded-lg bg-emerald-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                          <CheckCircle size={14} />
                        </div>
                        <p className="text-sm font-bold text-emerald-800 italic">{decision}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedMinute.tasksCreated.length > 0 && (
                  <div>
                    <label className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] block mb-4 italic pl-1">Tareas Generadas</label>
                    <div className="grid grid-cols-1 gap-2">
                       {selectedMinute.tasksCreated.map(taskId => {
                         const task = tasks.find(t => t.id === taskId);
                         if (!task) return null;
                         return (
                           <div key={taskId} className="flex items-center justify-between p-4 bg-white border border-slate-100 rounded-2xl shadow-sm">
                             <div className="flex items-center gap-3">
                               <div className={`w-2 h-2 rounded-full ${task.status === 'Completada' ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                               <span className={`text-xs font-bold ${task.status === 'Completada' ? 'line-through text-slate-300' : 'text-[#0F172A]'}`}>{task.title}</span>
                             </div>
                             <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{task.status}</span>
                           </div>
                         );
                       })}
                    </div>
                  </div>
                )}
                
                {selectedMinute.rawNotes && (
                  <div>
                    <label className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] block mb-4 italic pl-1">Notas Crudas / Transcript</label>
                    <details className="group">
                      <summary className="list-none cursor-pointer p-4 bg-slate-50 rounded-2xl text-[10px] font-black text-slate-400 uppercase tracking-widest text-center hover:bg-slate-100 transition-all">
                        Mostrar Notas Originales
                      </summary>
                      <div className="mt-4 p-6 bg-slate-100/50 rounded-[28px] text-[10px] font-mono text-slate-500 whitespace-pre-wrap leading-relaxed max-h-[200px] overflow-y-auto">
                        {selectedMinute.rawNotes}
                      </div>
                    </details>
                  </div>
                )}
              </div>

              <div className="mt-12 flex justify-end">
                <button 
                  onClick={() => setSelectedMinute(null)}
                  className="px-10 py-5 bg-[#0F172A] text-white rounded-3xl text-sm font-black uppercase tracking-widest hover:bg-blue-600 transition-all italic shadow-xl shadow-slate-200"
                >
                  Cerrar Minuta
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {isSyncCalendarModalOpen && (
        <SyncQuarterMeetingsModal
          onClose={() => setIsSyncCalendarModalOpen(false)}
          clientId={activeClientId}
          quarter={activeQuarter}
          clientName={clients?.find(c => c.id === activeClientId)?.name || 'Todos los clientes'}
          currentUser={currentUser || undefined}
        />
      )}
    </div>
  );
};

/* --- SUB-COMPONENTS --- */

interface SortableColumnProps {
  id: string;
  title: string;
  tasks: Task[];
  users: User[];
  selectedTaskIds: Set<string>;
  onToggleSelect: (id: string, e?: React.MouseEvent) => void;
  onSelectTask: (task: Task) => void;
  onStatusCycle: (id: string, next: TaskStatus) => void;
  statuses: TaskStatus[];
}

const SortableColumn: React.FC<SortableColumnProps> = ({ 
  id, title, tasks, users, selectedTaskIds, onToggleSelect, onSelectTask, onStatusCycle, statuses 
}) => {
  return (
    <div className="flex-shrink-0 w-96 snap-start h-full flex flex-col">
      <div className="flex items-center justify-between px-6 mb-6">
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full ${
            title === 'Pendiente' ? 'bg-amber-400' :
            title === 'En Proceso' ? 'bg-blue-500' :
            'bg-emerald-500'
          }`} />
          <h3 className="text-sm font-black text-[#0F172A] uppercase tracking-widest italic">{title}</h3>
        </div>
        <span className="px-3 py-1 bg-white border border-slate-100 rounded-lg text-[10px] font-black text-slate-400 shadow-sm">
          {tasks.length}
        </span>
      </div>

      <div className="space-y-4 flex-1 min-h-[500px]">
        <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map(task => (
            <SortableTaskCard 
              key={task.id}
              task={task}
              users={users}
              isSelected={selectedTaskIds.has(task.id)}
              onToggleSelect={onToggleSelect}
              onClick={() => onSelectTask(task)}
              onStatusCycle={() => {
                const currentIndex = statuses.indexOf(task.status);
                const nextStatus = statuses[(currentIndex + 1) % statuses.length];
                onStatusCycle(task.id, nextStatus);
              }}
            />
          ))}
        </SortableContext>
        
        {tasks.length === 0 && (
          <div className="py-12 border-4 border-dashed border-slate-50 rounded-[40px] flex flex-col items-center justify-center text-slate-200">
            <TrendingUp size={32} className="mb-4 opacity-20" />
            <p className="text-[10px] font-black uppercase tracking-[0.2em] italic">Sin tareas aquí</p>
          </div>
        )}
      </div>
    </div>
  );
};

interface SortableTaskCardProps {
  task: Task;
  users: User[];
  isSelected: boolean;
  onToggleSelect: (id: string, e?: React.MouseEvent) => void;
  onClick: () => void;
  onStatusCycle: () => void;
}

const SortableTaskCard: React.FC<SortableTaskCardProps> = ({ 
  task, users, isSelected, onToggleSelect, onClick, onStatusCycle 
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ 
    id: task.id,
    disabled: false // allow immediate drag without selection
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    zIndex: isDragging ? 40 : 'auto',
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <TaskCard 
        task={task} 
        users={users} 
        isSelected={isSelected} 
        onToggleSelect={onToggleSelect}
        onClick={onClick}
        onStatusCycle={onStatusCycle}
        isDragging={isDragging}
      />
    </div>
  );
};

interface TaskCardProps {
  task: Task;
  users: User[];
  isSelected: boolean;
  onToggleSelect?: (id: string, e?: React.MouseEvent) => void;
  onClick?: () => void;
  onStatusCycle?: () => void;
  isDragging?: boolean;
}

const TaskCard: React.FC<TaskCardProps> = ({ 
  task, users, isSelected, onToggleSelect, onClick, onStatusCycle, isDragging 
}) => {
  return (
    <div
      onClick={onClick}
      className={`bg-white p-6 rounded-[32px] border-2 transition-all cursor-grab active:cursor-grabbing group shadow-sm hover:shadow-xl hover:border-blue-100 relative ${
        task.status === 'Completada' ? 'opacity-60 grayscale-[0.5]' : ''
      } ${isSelected ? 'border-blue-500 bg-blue-50/20' : 'border-transparent'} ${isDragging ? 'rotate-2 shadow-2xl scale-105' : ''}`}
    >
      {/* Selection Overlay Checkbox */}
      {onToggleSelect && (
        <div 
          onClick={(e) => { e.stopPropagation(); onToggleSelect(task.id, e); }}
          className={`absolute top-4 right-4 w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all z-10 ${
            isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-100 text-transparent opacity-0 group-hover:opacity-100'
          }`}
        >
          <Check size={14} strokeWidth={4} />
        </div>
      )}

      {/* Drag Handle Indicator */}
      {isSelected && (
        <div className="absolute top-4 left-4 text-blue-500 opacity-40 group-hover:opacity-100 transition-opacity">
          <GripVertical size={16} />
        </div>
      )}

      <div className={`flex items-start justify-between mb-2 ${isSelected ? 'pl-6' : ''}`}>
        <div className="flex items-center gap-2 flex-1 pr-8">
          {task.status === 'Completada' && <CheckCircle2 size={14} className="text-emerald-500" />}
          <h4 className={`text-sm font-bold text-[#0F172A] leading-snug ${task.status === 'Completada' ? 'line-through text-slate-400' : ''}`}>
            {task.title}
          </h4>
        </div>
      </div>

      {task.description && (
        <p className="text-[11px] font-medium text-slate-400 line-clamp-2 mb-4 leading-normal italic">
          {task.description}
        </p>
      )}

      <div className="flex items-center justify-between pt-4 border-t border-slate-50">
        <div className="flex -space-x-2">
          {Array.from(new Set(task.assigneeIds || [])).map((userId, idx) => {
            const user = users.find(u => u.id === userId);
            return (
              <div key={userId} className="w-8 h-8 rounded-xl bg-blue-50 border-2 border-white flex items-center justify-center text-blue-600 shadow-sm overflow-hidden z-[idx]">
                {user?.avatar ? (
                  <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-[10px] font-black">{user?.name.charAt(0)}</span>
                )}
              </div>
            );
          })}
          {(task.assigneeIds || []).length === 0 && (
            <div className="w-8 h-8 rounded-xl bg-slate-50 border-2 border-white flex items-center justify-center text-slate-300">
              <UserIcon size={14} />
            </div>
          )}
        </div>
        
        {onStatusCycle && (
          <div className="flex items-center gap-1">
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onStatusCycle();
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${
                task.status === 'Pendiente' ? 'bg-amber-50 text-amber-600 hover:bg-amber-100' :
                task.status === 'En Proceso' ? 'bg-blue-50 text-blue-600 hover:bg-blue-100' :
                'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
              }`}
            >
              {task.status}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
