import { toast } from 'sonner';
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  Plus,
  List,
  LayoutGrid,
  Phone,
  Mail,
  Calendar,
  User as UserIcon,
  Trash2,
  Edit2,
  CheckCircle2,
  Coffee,
  Target,
  Zap,
  Handshake,
  ChevronRight,
  ChevronLeft,
  MoreHorizontal,
  Camera,
  Info,
  History,
  FileText,
  ClipboardList,
  X as XIcon,
  ExternalLink,
  Table2,
  Loader2,
  ChevronDown,
  CalendarDays,
  GripVertical,
  Send,
  MessageSquare,
  Star,
  Download,
} from "lucide-react";
import { loadPdfLibs } from '../lib/loadPdfLibs';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
  closestCorners,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Contact,
  ContactNote,
  DocumentRef,
  Property,
  Client,
  Follower,
  ContactAppointment,
  AppointmentCategory,
  User,
} from "../types";
import { uploadFile } from "../lib/storage";
import { ContactCalendar } from "./ContactCalendar";
import { BulkCommentsModal } from "./BulkCommentsModal";
import {
  ORIGIN_OPTIONS,
  CLIENT_TYPE_OPTIONS,
  FREQUENCY_OPTIONS,
  WANTS_OPTIONS,
  CIVIL_STATUS_OPTIONS,
  RESOURCES_OPTIONS,
  RATING_OPTIONS,
} from "../constants";

const parseCustomTimestamp = (ts: string): number => {
  if (!ts) return 0;
  let parsed = Date.parse(ts);
  if (!isNaN(parsed)) return parsed;

  try {
    const parts = ts.split(/[\s,]+/);
    if (parts.length >= 2) {
      const datePart = parts[0]; // "d/m/yyyy"
      const timePart = parts[1]; // "hh:mm:ss"
      const dParts = datePart.split('/');
      if (dParts.length === 3) {
        const day = parseInt(dParts[0], 10);
        const month = parseInt(dParts[1], 10) - 1;
        const year = parseInt(dParts[2], 10);
        
        const tParts = timePart.split(':');
        const hour = tParts[0] ? parseInt(tParts[0], 10) : 0;
        const min = tParts[1] ? parseInt(tParts[1], 10) : 0;
        const sec = tParts[2] ? parseInt(tParts[2], 10) : 0;
        
        return new Date(year, month, day, hour, min, sec).getTime();
      }
    }
  } catch (e) {
    // fallback
  }

  return 0;
};

const getContactLastUpdateTime = (c: Contact): number => {
  let latestTime = 0;
  
  if (c.notes && c.notes.length > 0) {
    c.notes.forEach(note => {
      const t = parseCustomTimestamp(note.timestamp);
      if (t > latestTime) {
        latestTime = t;
      }
    });
  }

  if (c.lastContact) {
    const t = Date.parse(c.lastContact);
    if (!isNaN(t) && t > latestTime) {
      latestTime = t;
    }
  }

  return latestTime;
};

export const getContactLastUpdatedLabel = (contact: Contact): string => {
  if (contact.origin === "Importación Masiva" && contact.notes && contact.notes.length === 1) {
    return "Ingreso masivo";
  }

  if (contact.notes && contact.notes.length > 0) {
    const sortedNotes = [...contact.notes].sort((a, b) => {
      const tA = parseCustomTimestamp(a.timestamp);
      const tB = parseCustomTimestamp(b.timestamp);
      return tB - tA; // most recent first
    });
    const latestNote = sortedNotes[0];
    if (latestNote && latestNote.timestamp) {
      return `Última nota: ${latestNote.timestamp}`;
    }
  }
  
  if (contact.lastContact) {
    return `Último contacto: ${contact.lastContact}`;
  }
  
  return "Sin actualizaciones";
};

interface CRMModuleProps {
  contacts: Contact[];
  matrizDeDatos: Contact[];
  properties: Property[];
  followers?: Follower[];
  clients: Client[];
  activeClientId: string | null;
  currentUser?: User;
  onClientPickerOpen: () => void;
  onAddContact: (contact: Contact) => void;
  onUpdateContact: (contact: Contact, silent?: boolean) => void;
  onDeleteContact: (id: string) => void;
  onDeleteMultipleContacts: (ids: string[]) => void;
  onImportBulk: (contacts: Contact[]) => void;
  onAddFromMatriz: (id: string) => void;
  onNotifyBulkNotes?: (count: number) => void;
  initialContactId?: string | null;
}

export const CRMModule: React.FC<CRMModuleProps> = ({
  contacts,
  matrizDeDatos,
  properties,
  clients,
  activeClientId,
  currentUser,
  onClientPickerOpen,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  onDeleteMultipleContacts,
  onImportBulk,
  onAddFromMatriz,
  onNotifyBulkNotes,
  followers,
  initialContactId,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");
  const [crmTab, setCrmTab] = useState<"crm" | "matriz">("crm");
  const [addingNoteTo, setAddingNoteTo] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTypeSelectionOpen, setIsTypeSelectionOpen] = useState(false);
  const [selectedProfileType, setSelectedProfileType] = useState<'Comprador' | 'Vendedor' | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isBulkCommentsModalOpen, setIsBulkCommentsModalOpen] = useState(false);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);

  useEffect(() => {
    if (initialContactId) {
      const contact = contacts.find(c => c.id === initialContactId);
      if (contact) {
        setSelectedContact(contact);
        setIsModalOpen(true);
      }
    }
  }, [initialContactId, contacts]);
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [isChartOpen, setIsChartOpen] = useState(false);
  const [filters, setFilters] = useState({
    rating: [] as string[],
    clientType: [] as string[],
    origin: [] as string[],
  });
  const [sortOrder, setSortOrder] = useState<"updated_desc" | "updated_asc" | "created_desc" | "az" | "za" | "score_desc" | "score_asc">("updated_desc");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [activeContactId, setActiveContactId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveContactId(event.active.id as string);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    const activeContact = contacts.find((c) => c.id === activeId);
    if (!activeContact) return;

    const overContact = contacts.find((c) => c.id === overId);
    const overStage = stages.find((s) => s === overId);

    const newStage = overStage || overContact?.stage;

    if (newStage && activeContact.stage !== newStage) {
      onUpdateContact({ ...activeContact, stage: newStage });
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveContactId(null);

    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    const activeContact = contacts.find((c) => c.id === activeId);
    if (!activeContact) return;

    const overStage = stages.find((s) => s === overId);
    const overContact = contacts.find((c) => c.id === overId);
    const newStage = overStage || overContact?.stage;

    if (newStage && activeContact.stage !== newStage) {
      onUpdateContact({ ...activeContact, stage: newStage });
    }
  };

  // Handle native back gestures for internal modals
  React.useEffect(() => {
    const anyModalOpen = isModalOpen || isImportModalOpen || isChartOpen || isBulkCommentsModalOpen;

    const handlePopState = (e: PopStateEvent) => {
      if (anyModalOpen) {
        setIsModalOpen(false);
        setIsImportModalOpen(false);
        setIsChartOpen(false);
        setIsBulkCommentsModalOpen(false);
      }
    };

    if (anyModalOpen) {
      window.history.pushState({ crmModal: true }, "");
      window.addEventListener("popstate", handlePopState);
    }

    return () => window.removeEventListener("popstate", handlePopState);
  }, [isModalOpen, isImportModalOpen, isChartOpen, isBulkCommentsModalOpen]);

  const stages = ["CAFE", "PRE", "ACM", "CAPTACION", "CIERRE"];

  const exportReport = async () => {
    setIsExporting(true);
    try {
      const { jsPDF, autoTable } = await loadPdfLibs();
      const doc = new jsPDF('l', 'mm', 'a4');
      
      // Header
      doc.setFillColor(15, 23, 42); // #0F172A
      doc.rect(0, 0, 297, 40, 'F');
      
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(24);
      doc.setFont('helvetica', 'bold');
      doc.text('REPORTE CRM - COACH INMOBILIARIO', 20, 25);
      
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`Fecha de generación: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, 220, 25);

      const reportContacts = crmTab === "crm" ? contacts : matrizDeDatos;
      const tableData = reportContacts.map(c => [
        c.name || '---',
        c.clientType || '---',
        c.stage || '---',
        c.property || '---',
        c.origin || '---',
        c.rating || '---',
        c.lastContact ? new Date(c.lastContact).toLocaleDateString() : '---',
        c.nextContact ? new Date(c.nextContact).toLocaleDateString() : '---',
      ]);

      autoTable(doc, {
        head: [['Nombre', 'Tipo', 'Etapa', 'Propiedad', 'Origen', 'Rating', 'Últ. Contacto', 'Próx. Contacto']],
        body: tableData,
        startY: 50,
        styles: {
          fontSize: 8,
          cellPadding: 6, // Increased padding
          valign: 'middle',
          font: 'helvetica',
          overflow: 'linebreak',
          lineWidth: 0.1,
          lineColor: [226, 232, 240], // slate-200
        },
        headStyles: {
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          cellPadding: 8,
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252] // slate-50
        },
        columnStyles: {
          0: { fontStyle: 'bold', textColor: [15, 23, 42] }, // Bold name
        },
        margin: { top: 50, left: 15, right: 15 },
        didDrawPage: (data) => {
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          doc.text(`Página ${data.pageNumber}`, 270, 200);
        }
      });

      doc.save(`Reporte_CRM_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (error) {
      console.error('Error exporting report:', error);
    } finally {
      setIsExporting(false);
    }
  };

  const currentContacts = crmTab === "crm" ? contacts : matrizDeDatos;

  const filteredContacts = currentContacts.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.email.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesRating =
      filters.rating.length === 0 || filters.rating.includes(c.rating || "");
    const matchesType =
      filters.clientType.length === 0 ||
      filters.clientType.includes(c.clientType || "");
    const matchesOrigin =
      filters.origin.length === 0 || filters.origin.includes(c.origin || "");

    return matchesSearch && matchesRating && matchesType && matchesOrigin;
  }).sort((a, b) => {
    switch (sortOrder) {
      case "updated_desc": return getContactLastUpdateTime(b) - getContactLastUpdateTime(a);
      case "updated_asc": return getContactLastUpdateTime(a) - getContactLastUpdateTime(b);
      case "created_desc": return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      case "az": return a.name.localeCompare(b.name);
      case "za": return b.name.localeCompare(a.name);
      case "score_desc": return calculateScore(b) - calculateScore(a);
      case "score_asc": return calculateScore(a) - calculateScore(b);
      default: return getContactLastUpdateTime(b) - getContactLastUpdateTime(a);
    }
  });

  const handleUpdateStage = (contactId: string, newStage: string) => {
    const contact = contacts.find((c) => c.id === contactId);
    if (contact) {
      onUpdateContact({ ...contact, stage: newStage });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8 pb-10"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col md:flex-row md:items-center gap-6">
          <div>
            <h2 className="text-4xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none">
              {crmTab === "crm" ? "Pipeline de Ventas" : "Bóveda de Contactos"}
            </h2>
            <p className="text-[#64748B] font-black uppercase tracking-[0.2em] text-[10px] mt-2 italic">
              {crmTab === "crm"
                ? `Gestión del trimestre actual (${contacts.length}/450)`
                : `Archivo histórico total (${matrizDeDatos.length} registros)`}
            </p>
          </div>
          <div className="bg-white p-1 rounded-2xl border border-[#E2E8F0] flex gap-1 h-fit w-full sm:w-auto shrink-0">
            <button
              onClick={() => setCrmTab("crm")}
              className={`flex-1 sm:flex-none px-4 sm:px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${crmTab === "crm" ? "bg-[#0F172A] text-white shadow-lg" : "text-[#64748B] hover:bg-slate-50"}`}
            >
              CRM VIVO
            </button>
            <button
              onClick={() => setCrmTab("matriz")}
              className={`flex-1 sm:flex-none px-4 sm:px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${crmTab === "matriz" ? "bg-[#0F172A] text-white shadow-lg" : "text-[#64748B] hover:bg-slate-50"}`}
            >
              MATRIZ
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full lg:w-auto">
          {/* Filters Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              className={`p-3 bg-white border rounded-2xl transition-all ${isFilterOpen ? "border-blue-500 text-blue-600 shadow-lg" : "border-[#E2E8F0] text-[#64748B] hover:bg-slate-50"}`}
            >
              <ClipboardList size={20} />
            </button>
            <AnimatePresence>
              {isFilterOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-[min(18rem,calc(100vw-2rem))] bg-white rounded-3xl sm:rounded-[32px] border border-[#E2E8F0] shadow-2xl z-[100] p-4 sm:p-6 space-y-5 sm:space-y-6"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-[10px] font-black text-[#0F172A] uppercase tracking-widest italic">
                      Filtros Avanzados
                    </h4>
                    <button
                      onClick={() =>
                        setFilters({ rating: [], clientType: [], origin: [] })
                      }
                      className="text-[8px] font-bold text-blue-600 uppercase"
                    >
                      Limpiar
                    </button>
                  </div>

                  <FilterSection
                    title="Calificación"
                    options={RATING_OPTIONS}
                    selected={filters.rating}
                    toggle={(opt) =>
                      setFilters((prev) => ({
                        ...prev,
                        rating: prev.rating.includes(opt)
                          ? prev.rating.filter((r) => r !== opt)
                          : [...prev.rating, opt],
                      }))
                    }
                  />
                  <FilterSection
                    title="Tipo de Cliente"
                    options={CLIENT_TYPE_OPTIONS}
                    selected={filters.clientType}
                    toggle={(opt) =>
                      setFilters((prev) => ({
                        ...prev,
                        clientType: prev.clientType.includes(opt)
                          ? prev.clientType.filter((r) => r !== opt)
                          : [...prev.clientType, opt],
                      }))
                    }
                  />
                  <FilterSection
                    title="Origen"
                    options={ORIGIN_OPTIONS}
                    selected={filters.origin}
                    toggle={(opt) =>
                      setFilters((prev) => ({
                        ...prev,
                        origin: prev.origin.includes(opt)
                          ? prev.origin.filter((r) => r !== opt)
                          : [...prev.origin, opt],
                      }))
                    }
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="relative">
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as any)}
              className="pl-4 pr-8 py-3 bg-white border border-[#E2E8F0] rounded-2xl outline-none focus:border-[#2563EB] text-[10px] font-black uppercase tracking-widest text-[#64748B] transition-all cursor-pointer appearance-none"
            >
              <option value="updated_desc">Recientes (Actualizado)</option>
              <option value="updated_asc">Antiguos (Actualizado)</option>
              <option value="created_desc">Recientes (Creado)</option>
              <option value="az">Orden (A-Z)</option>
              <option value="za">Orden (Z-A)</option>
              <option value="score_desc">Mayor Score</option>
              <option value="score_asc">Menor Score</option>
            </select>
          </div>
          <div className="bg-white p-1 rounded-2xl border border-[#E2E8F0] flex gap-1">
            <button
              onClick={() => setViewMode("list")}
              className={`p-2 rounded-xl transition-all ${viewMode === "list" ? "bg-[#0F172A] text-white" : "text-[#64748B] hover:bg-slate-50"}`}
            >
              <List size={20} />
            </button>
            <button
              onClick={() => setViewMode("kanban")}
              className={`p-2 rounded-xl transition-all ${viewMode === "kanban" ? "bg-[#0F172A] text-white" : "text-[#64748B] hover:bg-slate-50"}`}
            >
              <LayoutGrid size={20} />
            </button>
          </div>
          <div className="relative flex-1 min-w-[140px] sm:flex-initial">
            <Search
              className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-[#94A3B8]"
              size={18}
            />
            <input
              type="text"
              placeholder="Buscar..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 sm:pl-12 pr-4 sm:pr-6 py-3 bg-white border border-[#E2E8F0] rounded-2xl outline-none focus:border-[#2563EB] w-full sm:w-44 md:w-56 text-sm transition-all"
            />
          </div>

          <AnimatePresence>
            {selectedContactIds.length > 0 && (
              <motion.button
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                onClick={() => {
                  if (
                    confirm(`¿Eliminar ${selectedContactIds.length} contactos?`)
                  ) {
                    onDeleteMultipleContacts(selectedContactIds);
                    setSelectedContactIds([]);
                  }
                }}
                className="flex items-center gap-2 px-4 sm:px-6 py-3 bg-red-500 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] hover:bg-red-600 transition-all shadow-lg shadow-red-500/20"
              >
                <Trash2 size={16} /> Eliminar {selectedContactIds.length}
              </motion.button>
            )}
          </AnimatePresence>

          <button
            onClick={exportReport}
            disabled={isExporting}
            className="flex items-center gap-2 bg-white text-slate-600 border border-slate-200 px-4 sm:px-6 py-3 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-50 transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            {isExporting ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />}
            Exportar
          </button>

          <button
            onClick={() => setIsImportModalOpen(true)}
            className="flex items-center justify-center p-3 border-2 border-[#0F172A] text-[#0F172A] rounded-2xl hover:bg-slate-50 transition-all cursor-pointer"
            title="Importar Bulk"
          >
            <Table2 size={20} />
          </button>
          <button
            onClick={() => setIsBulkCommentsModalOpen(true)}
            className="flex items-center justify-center gap-2 border-2 border-indigo-600 text-indigo-600 px-4 sm:px-5 py-3 rounded-2xl font-black uppercase tracking-widest text-[10px] hover:bg-indigo-50/50 transition-all cursor-pointer shadow-sm max-w-full whitespace-normal text-center leading-tight"
            title="Agregar comentarios en masa"
          >
            <MessageSquare size={16} className="shrink-0" /> <span>Agregar comentarios en masa</span>
          </button>
          <button
            onClick={() => {
              setSelectedContact(null);
              setIsTypeSelectionOpen(true);
            }}
            className="flex items-center justify-center gap-2 bg-[#0F172A] text-white px-5 sm:px-6 py-3 rounded-2xl font-black uppercase tracking-widest text-xs hover:scale-105 transition-all shadow-xl shadow-slate-200 cursor-pointer"
          >
            <Plus size={16} /> Nuevo
          </button>
        </div>
      </div>

      {viewMode === "list" ? (
        <ListView
          contacts={filteredContacts}
          crmTab={crmTab}
          selectedContactIds={selectedContactIds}
          onToggleSelect={(id) =>
            setSelectedContactIds((prev) =>
              prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
            )
          }
          onSelectAll={() => {
            if (selectedContactIds.length === filteredContacts.length) {
              setSelectedContactIds([]);
            } else {
              setSelectedContactIds(filteredContacts.map((c) => c.id));
            }
          }}
          onEdit={(c) => {
            setSelectedContact(c);
            setIsModalOpen(true);
          }}
          onDelete={onDeleteContact}
          onOpenChart={(c) => {
            setSelectedContact(c);
            setIsChartOpen(true);
          }}
          onAddFromMatriz={onAddFromMatriz}
        />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <KanbanView
            contacts={filteredContacts}
            crmTab={crmTab}
            stages={stages}
            onUpdateStage={handleUpdateStage}
            onOpenChart={(c) => {
              setSelectedContact(c);
              setIsChartOpen(true);
            }}
            onAddFromMatriz={onAddFromMatriz}
            onUpdateContact={onUpdateContact}
            selectedContactIds={selectedContactIds}
            onToggleSelect={(id) =>
              setSelectedContactIds((prev) =>
                prev.includes(id)
                  ? prev.filter((i) => i !== id)
                  : [...prev, id],
              )
            }
            addingNoteTo={addingNoteTo}
            setAddingNoteTo={setAddingNoteTo}
            activeContactId={activeContactId}
          />
          <DragOverlay>
            {activeContactId ? (
              <div className="opacity-80 scale-105 pointer-events-none rotate-2">
                <ContactCard
                  contact={contacts.find((c) => c.id === activeContactId)!}
                  crmTab={crmTab}
                  isSelected={selectedContactIds.includes(activeContactId)}
                  isDragging
                />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* Selection Profile Type Modal */}
      <AnimatePresence>
        {isTypeSelectionOpen && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white rounded-[40px] p-10 max-w-xl w-full shadow-2xl"
            >
              <div className="text-center mb-10">
                <h3 className="text-2xl font-black text-slate-900 uppercase italic tracking-tighter">Tipo de Prospecto</h3>
                <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-2">Selecciona el perfil para el registro</p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <button 
                  onClick={() => {
                    setSelectedProfileType('Comprador');
                    setIsTypeSelectionOpen(false);
                    setIsModalOpen(true);
                  }}
                  className="flex flex-col items-center gap-6 p-8 rounded-[32px] border-2 border-slate-100 hover:border-indigo-600 hover:bg-indigo-50/30 transition-all group"
                >
                  <div className="w-20 h-20 bg-indigo-100 text-indigo-600 rounded-3xl flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Handshake size={40} />
                  </div>
                  <div className="text-center">
                    <span className="block text-lg font-black text-slate-900 uppercase italic">Comprador</span>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Busca adquirir un activo</span>
                  </div>
                </button>

                <button 
                  onClick={() => {
                    setSelectedProfileType('Vendedor');
                    setIsTypeSelectionOpen(false);
                    setIsModalOpen(true);
                  }}
                  className="flex flex-col items-center gap-6 p-8 rounded-[32px] border-2 border-slate-100 hover:border-emerald-600 hover:bg-emerald-50/30 transition-all group"
                >
                  <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-3xl flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Zap size={40} />
                  </div>
                  <div className="text-center">
                    <span className="block text-lg font-black text-slate-900 uppercase italic">Vendedor</span>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Busca vender un activo</span>
                  </div>
                </button>
              </div>

              <button 
                onClick={() => setIsTypeSelectionOpen(false)}
                className="mt-10 w-full py-4 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] hover:text-slate-600 transition-colors"
              >
                Cancelar
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Import Modal */}
      <AnimatePresence>
        {isImportModalOpen && (
          <ImportBulkModal
            onClose={() => setIsImportModalOpen(false)}
            onImport={(list) => {
              onImportBulk(list);
              setIsImportModalOpen(false);
            }}
          />
        )}
      </AnimatePresence>

      {/* Contact Modal (Edit/New) */}
      <AnimatePresence>
        {isModalOpen && (
          <ContactFormModal
            contact={selectedContact}
            profileType={selectedProfileType}
            properties={properties}
            followers={followers}
            onClose={() => {
              setIsModalOpen(false);
              setSelectedProfileType(null);
            }}
            onSave={(c) => {
              if (selectedContact) onUpdateContact(c);
              else
                onAddContact({
                  ...c,
                  id: Math.random().toString(36).substr(2, 9),
                });
              setIsModalOpen(false);
            }}
          />
        )}
      </AnimatePresence>

      {/* Expediente Comercial Modal */}
      <AnimatePresence>
        {isChartOpen && selectedContact && (
          <ContactDetailSheet
            contact={selectedContact}
            properties={properties}
            onClose={() => setIsChartOpen(false)}
            onUpdate={onUpdateContact}
          />
        )}
      </AnimatePresence>

      {/* Bulk Comments Modal */}
      <AnimatePresence>
        {isBulkCommentsModalOpen && (
          <BulkCommentsModal
            contacts={contacts}
            isOpen={isBulkCommentsModalOpen}
            onClose={() => setIsBulkCommentsModalOpen(false)}
            onUpdateContact={onUpdateContact}
            onAddContact={onAddContact}
            currentUser={currentUser}
            onNotifyBulkNotes={onNotifyBulkNotes}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
};

/* --- SUB-COMPONENTS --- */

const FilterSection: React.FC<{
  title: string;
  options: string[];
  selected: string[];
  toggle: (opt: string) => void;
}> = ({ title, options, selected, toggle }) => (
  <div className="space-y-3">
    <h5 className="text-[8px] font-black text-slate-400 uppercase tracking-widest">
      {title}
    </h5>
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => (
        <button
          key={opt}
          onClick={() => toggle(opt)}
          className={`px-3 py-1.5 rounded-xl text-[9px] font-bold transition-all border ${
            selected.includes(opt)
              ? "bg-[#0F172A] text-white border-[#0F172A]"
              : "bg-slate-50 text-slate-600 border-[#E2E8F0] hover:bg-slate-100"
          }`}
        >
          {opt}
        </button>
      ))}
    </div>
  </div>
);

const ImportBulkModal: React.FC<{
  onClose: () => void;
  onImport: (contacts: Contact[]) => void;
}> = ({ onClose, onImport }) => {
  const [data, setData] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const { read, utils } = await import("xlsx");
        const wb = read(bstr, { type: "binary" });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawData = utils.sheet_to_json(ws) as any[];

        const newContacts: Contact[] = rawData.map((row) => {
          // Normalize common keys
          const name =
            row.Nombre || row.Name || row.name || row[Object.keys(row)[0]];
          const phone =
            row.Telefono || row.Phone || row.phone || row["Teléfono"] || "";
          const email = row.Email || row.email || "";
          const origin =
            row.Origen ||
            row.Origin ||
            row.origin ||
            row.ORIGEN ||
            "Excel Import";
          const frequency = row.Frecuencia || row.Frequency || "NUEVO";
          const clientType =
            row.Tipo_Cliente || row["Tipo Cliente"] || row.ClientType || "Lead";
          const wants = row.Quiere || row.Producto || row.Wants || "";
          const property = row.Propiedad || row.Property || "";
          const role = row.Rol || row.Role || "";
          const civilStatus =
            row.Estado_Civil || row["Estado Civil"] || row.CivilStatus || "";
          const resources = row.Recursos || row.Resources || "";
          const rating = row.Calificacion || row.Rating || "B";
          const birthday =
            row.Cumpleaños || row.Birthday || row.Fecha_Nacimiento || "";
          const noteText = row.Nota || row.Notas || row.Note || row.Notes || "";

          const notes: ContactNote[] = noteText
            ? [
                {
                  id: Math.random().toString(36).substr(2, 9),
                  text: String(noteText),
                  timestamp: new Date().toISOString(),
                  author: "Importación",
                },
              ]
            : [];

          return {
            id: Math.random().toString(36).substr(2, 9),
            name: String(name || "Sin Nombre"),
            phone: String(phone || ""),
            email: String(email || ""),
            origin: String(origin || "Excel Import"),
            lastContact: new Date().toISOString().split("T")[0],
            limitDate: "",
            nextContact: "",
            frequency: String(frequency),
            clientType: String(clientType),
            wants: String(wants),
            property: String(property),
            role: String(role),
            civilStatus: String(civilStatus),
            resources: String(resources),
            rating: String(rating),
            birthday: String(birthday),
            cafe: false,
            pre: false,
            acm: false,
            captacion: false,
            cierre: false,
            stage: "CAFE",
            notes,
            documents: [],
          };
        });

        onImport(newContacts);
      } catch (err) {
        console.error("Error parsing Excel:", err);
        toast.error("Error al procesar el archivo Excel. Asegúrese de que el formato sea correcto.");
      } finally {
        setIsProcessing(false);
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleProcess = () => {
    const lines = data.split("\n").filter((l) => l.trim().length > 0);
    // Extraer cabecera si parece ser la primera linea
    const startIndex =
      lines[0] && lines[0].toLowerCase().includes("nombre") ? 1 : 0;

    const newContacts: Contact[] = lines.slice(startIndex).map((line) => {
      const parts = line.split(",").map((s) => s.trim());
      const name = parts[0] || "Sin Nombre";
      const phone = parts[1] || "";
      const email = parts[2] || "";
      const origin = parts[3] || "Importado";
      const frequency = parts[4] || "NUEVO";
      const clientType = parts[5] || "Lead";
      const wants = parts[6] || "";
      const property = parts[7] || "";
      const role = parts[8] || "";
      const civilStatus = parts[9] || "";
      const resources = parts[10] || "";
      const rating = parts[11] || "B";
      const birthday = parts[12] || "";
      const noteText = parts.slice(13).join(",") || ""; // Mapear todo lo restante a nota

      const notes: ContactNote[] = noteText
        ? [
            {
              id: Math.random().toString(36).substr(2, 9),
              text: noteText,
              timestamp: new Date().toISOString(),
              author: "Importación",
            },
          ]
        : [];

      return {
        id: Math.random().toString(36).substr(2, 9),
        name: name || "Sin Nombre",
        phone: phone || "",
        email: email || "",
        origin: origin || "Importado",
        lastContact: new Date().toISOString().split("T")[0],
        limitDate: "",
        nextContact: "",
        frequency,
        clientType,
        wants,
        property,
        role,
        civilStatus,
        resources,
        rating,
        birthday,
        cafe: false,
        pre: false,
        acm: false,
        captacion: false,
        cierre: false,
        stage: "CAFE",
        notes,
        documents: [],
      };
    });
    onImport(newContacts);
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-2.5 sm:p-6 bg-[#0F172A]/80 backdrop-blur-xl"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-3xl sm:rounded-[40px] shadow-2xl w-full max-h-[92dvh] md:max-w-2xl p-4 sm:p-6 md:p-10 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6 sm:mb-8 gap-3">
          <div className="min-w-0">
            <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter truncate">
              Importar Prospectos
            </h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
              Carga Masiva desde Excel o CSV
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2.5 sm:p-3 bg-slate-100 hover:bg-slate-200 rounded-2xl text-slate-500 transition-colors shrink-0"
          >
            <XIcon size={20} />
          </button>
        </div>

        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-blue-50/50 p-4 shrink-0 rounded-2xl border border-blue-100">
          <div>
            <h4 className="text-sm font-bold text-blue-900">
              ¿Necesitas el formato correcto?
            </h4>
            <p className="text-[10px] text-blue-600 mt-1">
              Descarga el modelo en CSV para asegurar una carga exitosa.
            </p>
          </div>
          <button
            onClick={() => {
              const csvContent =
                "Nombre,Telefono,Email,Origen,Frecuencia,Tipo_Cliente,Quiere,Propiedad,Rol,Estado_Civil,Recursos,Calificacion,Cumpleaños,Nota\nJuan Perez,12345678,juan@ejemplo.com,Referido,NUEVO,Lead,Terreno,Lote Sur,Comprador,Soltero,$ En Mano,A,1990-05-14,Excelente prospecto busca comprar este año\nMaria Garcia,87654321,maria@ejemplo.com,Redes Sociales,TRIMESTRAL,Inversor Historico,Casa,Centro,Vendedor,Casado,Buscando Credito,B,1985-11-20,Me contactó por la casa del centro";
              const blob = new Blob([csvContent], {
                type: "text/csv;charset=utf-8;",
              });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.setAttribute("href", url);
              link.setAttribute("download", "modelo_contactos.csv");
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }}
            className="flex items-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-blue-500/20"
          >
            Descargar Modelo
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain space-y-6">
          <div className="p-8 border-2 border-dashed border-slate-100 rounded-[32px] flex flex-col items-center justify-center gap-4 bg-slate-50/50 hover:bg-slate-50 transition-all group relative">
            <input
              type="file"
              accept=".xlsx, .xls, .csv"
              onChange={handleFileUpload}
              className="absolute inset-0 opacity-0 cursor-pointer"
              disabled={isProcessing}
            />
            <div className="w-16 h-16 bg-white rounded-2xl shadow-sm flex items-center justify-center text-blue-600 group-hover:scale-110 transition-transform">
              {isProcessing ? (
                <Loader2 size={32} className="animate-spin" />
              ) : (
                <Table2 size={32} />
              )}
            </div>
            <div className="text-center">
              <p className="text-sm font-black text-[#0F172A] uppercase italic">
                Subir Archivo Excel
              </p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                Arrastra tu archivo .xlsx aquí (.xlsx, .xls, .csv)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 py-2">
            <div className="flex-1 h-px bg-slate-100" />
            <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest italic">
              O pega texto directo
            </span>
            <div className="flex-1 h-px bg-slate-100" />
          </div>

          <p className="text-[11px] text-slate-500 font-bold uppercase tracking-wide leading-relaxed">
            Pega los datos del portapapeles. Formato:{" "}
            <code className="bg-slate-50 px-2 py-0.5 border border-slate-100 rounded text-blue-600">
              Nombre, Teléfono, Email, Origen
            </code>{" "}
            (un interesado por línea).
          </p>
          <textarea
            className="w-full h-48 bg-slate-50 border-2 border-[#F1F5F9] rounded-[32px] p-6 text-sm font-medium outline-none focus:border-blue-200 custom-scrollbar"
            placeholder="Ejemplo:&#10;Juan Perez, 11223344, juan@mail.com, Instagram&#10;Maria Lopez, 55667788, maria@mail.com, TikTok"
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        </div>
        <div className="flex flex-col md:flex-row gap-4 mt-8">
          <button
            onClick={onClose}
            className="w-full md:flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black uppercase text-xs tracking-widest order-2 md:order-1"
          >
            Cancelar
          </button>
          <button
            onClick={handleProcess}
            className="w-full md:flex-1 py-4 bg-[#0F172A] text-white rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl shadow-slate-200 transition-all hover:scale-105 order-1 md:order-2"
          >
            Procesar e Importar
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const ListView: React.FC<{
  contacts: Contact[];
  crmTab: "crm" | "matriz";
  selectedContactIds: string[];
  onToggleSelect: (id: string) => void;
  onSelectAll: () => void;
  onEdit: (c: Contact) => void;
  onDelete: (id: string) => void;
  onOpenChart: (c: Contact) => void;
  onAddFromMatriz: (id: string) => void;
}> = ({
  contacts,
  crmTab,
  selectedContactIds,
  onToggleSelect,
  onSelectAll,
  onEdit,
  onDelete,
  onOpenChart,
  onAddFromMatriz,
}) => (
  <div className="bg-white rounded-3xl border border-[#E2E8F0] shadow-sm overflow-hidden">
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-[#F8FAFC]">
            <th className="px-4 py-4 text-left border-b border-[#E2E8F0] w-12">
              <button
                onClick={onSelectAll}
                className={`w-5 h-5 rounded-md border-2 transition-all flex items-center justify-center ${selectedContactIds.length === contacts.length && contacts.length > 0 ? "bg-blue-600 border-blue-600" : "border-slate-300 bg-white"}`}
              >
                {selectedContactIds.length === contacts.length &&
                  contacts.length > 0 && (
                    <CheckCircle2 size={12} className="text-white" />
                  )}
              </button>
            </th>
            <th className="px-6 py-4 text-left text-[10px] font-black text-[#64748B] uppercase tracking-widest border-b border-[#E2E8F0]">
              Nombre / Datos
            </th>
            <th className="px-6 py-4 text-left text-[10px] font-black text-[#64748B] uppercase tracking-widest border-b border-[#E2E8F0]">
              Último / Próximo C.
            </th>
            <th className="px-6 py-4 text-left text-[10px] font-black text-[#64748B] uppercase tracking-widest border-b border-[#E2E8F0]">
              Estado / Flujo
            </th>
            <th className="px-6 py-4 text-left text-[10px] font-black text-[#64748B] uppercase tracking-widest border-b border-[#E2E8F0]">
              Detalles
            </th>
            <th className="px-6 py-4 text-center text-[10px] font-black text-[#64748B] uppercase tracking-widest border-b border-[#E2E8F0]">
              Acciones
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F1F5F9]">
          {contacts.map((contact) => (
            <tr
              key={contact.id}
              className={`hover:bg-slate-50 transition-colors cursor-pointer ${selectedContactIds.includes(contact.id) ? "bg-blue-50/50" : ""}`}
              onClick={() => onOpenChart(contact)}
            >
              <td className="px-4 py-5" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => onToggleSelect(contact.id)}
                  className={`w-5 h-5 rounded-md border-2 transition-all flex items-center justify-center ${selectedContactIds.includes(contact.id) ? "bg-blue-600 border-blue-600" : "border-slate-300 bg-white"}`}
                >
                  {selectedContactIds.includes(contact.id) && (
                    <CheckCircle2 size={12} className="text-white" />
                  )}
                </button>
              </td>
              <td className="px-6 py-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 overflow-hidden flex items-center justify-center border border-slate-200">
                    {contact.avatar ? (
                      <img
                        src={contact.avatar}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-black italic">
                        {contact.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .substr(0, 2)
                          .toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 font-bold text-[#1E293B] flex-wrap">
                      <span>{contact.name}</span>
                      <div className="flex items-center gap-0.5" title={`${calculateScore(contact)}/6 Estrellas`}>
                        {Array.from({ length: 6 }).map((_, i) => (
                          <Star
                            key={i}
                            size={12}
                            className={
                              i < calculateScore(contact)
                                ? "text-amber-500 fill-amber-500"
                                : "text-slate-200"
                            }
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-indigo-600 font-bold uppercase tracking-wider mt-1.5 bg-indigo-50/50 w-fit px-2 py-1 rounded-lg">
                      <History size={11} className="text-indigo-500" />
                      <span>{getContactLastUpdatedLabel(contact)}</span>
                    </div>
                  </div>
                </div>
              </td>
              <td className="px-6 py-5">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-slate-500">
                    U: {contact.lastContact}
                  </span>
                  <span className="text-[10px] font-bold text-blue-600">
                    P: {contact.nextContact}
                  </span>
                </div>
              </td>
              <td className="px-6 py-5">
                <div className="flex gap-1.5">
                  {contact.cafe && (
                    <Coffee size={14} className="text-amber-500" />
                  )}
                  {contact.pre && (
                    <Target size={14} className="text-blue-500" />
                  )}
                  {contact.acm && <Zap size={14} className="text-purple-500" />}
                  {contact.captacion && (
                    <CheckCircle2 size={14} className="text-emerald-500" />
                  )}
                  {contact.cierre && (
                    <Handshake size={14} className="text-[#0F172A]" />
                  )}
                </div>
              </td>
              <td className="px-6 py-5">
                <div className="text-[10px] text-slate-500 space-y-0.5">
                  <p>
                    <span className="font-bold uppercase text-[8px]">
                      Origen:
                    </span>{" "}
                    {contact.origin}
                  </p>
                  <p>
                    <span className="font-bold uppercase text-[8px]">
                      Quiere:
                    </span>{" "}
                    {contact.wants}
                  </p>
                  {contact.rating && (
                    <p>
                      <span className="font-bold uppercase text-[8px]">
                        Calif:
                      </span>{" "}
                      <span className="font-black text-blue-600">
                        {contact.rating}
                      </span>
                    </p>
                  )}
                </div>
              </td>
              <td className="px-6 py-5" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-center gap-2">
                  {crmTab === "matriz" && (
                    <button
                      onClick={() => onAddFromMatriz(contact.id)}
                      className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all"
                      title="Agregar al CRM"
                    >
                      <Plus size={16} />
                    </button>
                  )}
                  <button
                    onClick={() => onEdit(contact)}
                    className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
                  >
                    <Edit2 size={16} />
                  </button>
                  <button
                    onClick={() => {
                      if (confirm("¿Eliminar de ésta vista?"))
                        onDelete(contact.id);
                    }}
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const KanbanView: React.FC<{
  contacts: Contact[];
  crmTab: "crm" | "matriz";
  stages: string[];
  onUpdateStage: (id: string, s: string) => void;
  onOpenChart: (c: Contact) => void;
  onAddFromMatriz: (id: string) => void;
  onUpdateContact: (c: Contact) => void;
  selectedContactIds: string[];
  onToggleSelect: (id: string) => void;
  addingNoteTo: string | null;
  setAddingNoteTo: (id: string | null) => void;
  activeContactId: string | null;
}> = ({
  contacts,
  crmTab,
  stages,
  onUpdateStage,
  onOpenChart,
  onAddFromMatriz,
  onUpdateContact,
  selectedContactIds,
  onToggleSelect,
  addingNoteTo,
  setAddingNoteTo,
  activeContactId,
}) => {
  const [quickNote, setQuickNote] = useState("");

  const handleAddQuickNote = (contact: Contact) => {
    if (!quickNote.trim()) return;
    const note: ContactNote = {
      id: Math.random().toString(36).substr(2, 9),
      text: quickNote,
      timestamp: new Date().toLocaleString(),
      author: "Admin",
    };
    onUpdateContact({
      ...contact,
      notes: [note, ...(contact.notes || [])],
    });
    setAddingNoteTo(null);
    setQuickNote("");
  };

  return (
    <div className="flex gap-6 overflow-x-auto pb-6 scroll-smooth custom-scrollbar">
      {stages.map((stage) => {
        const stageContacts = contacts.filter((c) => c.stage === stage);
        return (
          <SortableStageColumn
            key={stage}
            id={stage}
            title={stage}
            contacts={stageContacts}
            crmTab={crmTab}
            onOpenChart={onOpenChart}
            onAddFromMatriz={onAddFromMatriz}
            onUpdateContact={onUpdateContact}
            selectedContactIds={selectedContactIds}
            onToggleSelect={onToggleSelect}
            addingNoteTo={addingNoteTo}
            setAddingNoteTo={setAddingNoteTo}
          />
        );
      })}
    </div>
  );
};

export const ContactFormModal: React.FC<{
  contact: Contact | null;
  profileType?: "Comprador" | "Vendedor" | null;
  properties: Property[];
  followers?: Follower[];
  onClose: () => void;
  onSave: (c: Contact) => void;
}> = ({ contact, profileType, properties, followers, onClose, onSave }) => {
  const [formData, setFormData] = useState<Contact>(
    contact || {
      id: "",
      name: "",
      phone: "",
      email: "",
      lastContact: new Date().toISOString().split("T")[0],
      limitDate: "",
      nextContact: "",
      origin: "ADS IG",
      frequency: "NUEVO",
      clientType: profileType || "Lead",
      wants: profileType === "Vendedor" ? "Vender" : "Terreno",
      property: "",
      role: profileType || "Comprador",
      civilStatus: "SOLTERO",
      resources: "$ EN MANO",
      rating: "B",
      cafe: false,
      pre: false,
      acm: false,
      captacion: false,
      cierre: false,
      stage: "CAFE",
      birthday: "",
      avatar: "",
      appointments: [],
      notes: [],
      documents: [],
      budgetMin: "",
      budgetMax: "",
      remaxClient: false,
      scoreDesea: false,
      scoreNecesita: false,
      scoreUrgencia: false,
      scoreRealista: false,
      scoreCapacidad: false,
      preferredZone: "",
      bedroomsCount: "",
      propertyAge: "",
      visitedPreviously: "NO",
      isExclusive: "NO",
    },
  );
  const [isUploading, setIsUploading] = useState(false);

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-6 bg-[#0F172A]/90 backdrop-blur-xl"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="bg-white rounded-3xl md:rounded-[48px] shadow-2xl w-full md:max-w-4xl max-h-[92dvh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-6 md:p-10 border-b border-slate-100 flex items-center justify-between gap-3 sticky top-0 bg-white z-10">
          <div className="min-w-0">
            <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-none truncate">
              {contact
                ? "Edición de Perfil Comercial"
                : "Registro de Nuevo Prospecto"}
            </h3>
            <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mt-2 italic">
              Procesamiento de Identidad Inmobiliaria
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2.5 sm:p-4 bg-slate-50 hover:bg-slate-100 rounded-2xl transition-all text-slate-400 shrink-0"
          >
            <XIcon size={22} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 md:p-10 custom-scrollbar bg-white">
          <div className="flex flex-col md:flex-row items-center gap-6 sm:gap-10 mb-8 sm:mb-14 p-5 sm:p-10 bg-slate-50/50 rounded-3xl sm:rounded-[48px] border border-slate-100 shadow-inner">
            <div className="w-40 h-40 rounded-[48px] bg-white border-8 border-white shadow-2xl flex items-center justify-center overflow-hidden relative group shrink-0 ring-1 ring-slate-100">
              {formData.avatar ? (
                <img
                  src={formData.avatar}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#0F172A] to-[#1E293B] flex items-center justify-center">
                  <Camera size={44} className="text-white/20" />
                </div>
              )}
              <label className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center cursor-pointer backdrop-blur-sm">
                {isUploading ? (
                  <Loader2 size={36} className="text-white animate-spin" />
                ) : (
                  <Plus size={36} className="text-white" />
                )}
                <input
                  type="file"
                  className="hidden"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      try {
                        setIsUploading(true);
                        const url = await uploadFile(
                          file,
                          `contacts/temp/${Date.now()}`,
                        );
                        setFormData({ ...formData, avatar: url });
                      } catch (err) {
                        console.error("Error al subir imagen:", err);
                        toast.error("Error al subir imagen");
                      } finally {
                        setIsUploading(false);
                      }
                    }
                  }}
                  disabled={isUploading}
                />
              </label>
            </div>
            <div className="text-center md:text-left">
              <span className="text-[9px] font-black text-blue-600 uppercase tracking-[0.3em] mb-2 block italic">
                Módulo de Identidad
              </span>
              <h4 className="text-2xl font-black text-[#0F172A] uppercase italic tracking-tight mb-3">
                Retrato del Interesado
              </h4>
              <p className="text-xs text-[#64748B] font-bold uppercase tracking-widest leading-relaxed max-w-sm opacity-60">
                Personaliza el seguimiento visual para optimizar la conversión
                comercial.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 md:gap-10">
            <div className="space-y-8">
              <Input
                label="Nombre del Interesado"
                value={formData.name}
                onChange={(v) => setFormData({ ...formData, name: v })}
              />
              <Input
                label="Teléfono / WhatsApp"
                value={formData.phone}
                onChange={(v) => setFormData({ ...formData, phone: v })}
              />
              <Input
                label="Correo Electrónico"
                value={formData.email}
                onChange={(v) => setFormData({ ...formData, email: v })}
              />
              <Input
                label="Fecha de Nacimiento"
                type="date"
                value={formData.birthday || ""}
                onChange={(v) => setFormData({ ...formData, birthday: v })}
              />
              <div className="space-y-2">
                <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                  Audiencia Instagram (Vincular)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    list="instagram-followers-list"
                    value={formData.instagramUsername || ""}
                    onChange={(e) => setFormData({ ...formData, instagramUsername: e.target.value })}
                    placeholder="Escribe el @usuario"
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3 outline-none font-bold text-sm focus:border-blue-200 transition-all font-black uppercase italic"
                  />
                  <datalist id="instagram-followers-list">
                    {followers?.map(f => (
                      <option key={f.id} value={f.username} />
                    ))}
                  </datalist>
                </div>
              </div>
            </div>

            <div className="space-y-8">
              <div className="space-y-2 px-2">
                <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                  Procedencia (Origen)
                </label>
                <select
                  value={formData.origin}
                  onChange={(e) =>
                    setFormData({ ...formData, origin: e.target.value })
                  }
                  className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3.5 outline-none font-bold text-sm focus:border-blue-200 transition-all appearance-none"
                >
                  {ORIGIN_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 px-2">
                <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                  Clasificación Lead
                </label>
                <select
                  value={formData.clientType}
                  onChange={(e) =>
                    setFormData({ ...formData, clientType: e.target.value })
                  }
                  className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3.5 outline-none font-bold text-sm focus:border-blue-200 transition-all appearance-none"
                >
                  {CLIENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 px-2">
                <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                  Nivel de Seguimiento
                </label>
                <select
                  value={formData.frequency}
                  onChange={(e) =>
                    setFormData({ ...formData, frequency: e.target.value })
                  }
                  className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3.5 outline-none font-bold text-sm focus:border-blue-200 transition-all appearance-none"
                >
                  {FREQUENCY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 px-2">
                <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                  Tipo de Producto Buscado
                </label>
                <select
                  value={formData.wants}
                  onChange={(e) =>
                    setFormData({ ...formData, wants: e.target.value })
                  }
                  className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3.5 outline-none font-bold text-sm focus:border-blue-200 transition-all appearance-none"
                >
                  {WANTS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-8">
              <div className="space-y-2 px-2">
                <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                  Inmueble de Interés Principal
                </label>
                <select
                  value={formData.property || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, property: e.target.value })
                  }
                  className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3.5 outline-none font-bold text-sm focus:border-blue-200 transition-all appearance-none"
                >
                  <option value="">Indicar Propiedad...</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 px-2">
                <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                  Perfil Familiar / Civil
                </label>
                <select
                  value={formData.civilStatus}
                  onChange={(e) =>
                    setFormData({ ...formData, civilStatus: e.target.value })
                  }
                  className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3.5 outline-none font-bold text-sm focus:border-blue-200 transition-all appearance-none"
                >
                  {CIVIL_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 px-2">
                <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                  Capacidad de Inversión
                </label>
                <select
                  value={formData.resources}
                  onChange={(e) =>
                    setFormData({ ...formData, resources: e.target.value })
                  }
                  className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3.5 outline-none font-bold text-sm focus:border-blue-200 transition-all appearance-none"
                >
                  {RESOURCES_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 px-2">
                <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                  Calificación Potencial
                </label>
                <select
                  value={formData.rating}
                  onChange={(e) =>
                    setFormData({ ...formData, rating: e.target.value })
                  }
                  className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3.5 outline-none font-bold text-sm focus:border-blue-200 transition-all appearance-none"
                >
                  {RATING_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Presupuesto Mínimo y Máximo */}
            <div className="lg:col-span-3 pt-6 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-8">
              <Input
                label="Presupuesto Mínimo"
                value={formData.budgetMin || ""}
                onChange={(v) => setFormData({ ...formData, budgetMin: v })}
              />
              <Input
                label="Presupuesto Máximo"
                value={formData.budgetMax || ""}
                onChange={(v) => setFormData({ ...formData, budgetMax: v })}
              />
            </div>

            {/* Puntuador de Leads Section */}
            <div className="lg:col-span-3 pt-6 border-t border-slate-100 space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-black text-[#0F172A] uppercase tracking-tight">
                    Puntuador de Leads
                  </h4>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                    Suma estrellas según las condiciones que cumple el cliente
                  </p>
                </div>
                {/* Real-time stars based on scoring */}
                <div className="flex items-center gap-1 bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-2xl">
                  {Array.from({ length: 6 }).map((_, i) => {
                    const activeStars = calculateScore(formData);
                    return (
                      <Star
                        key={i}
                        size={20}
                        className={
                          i < activeStars
                            ? "text-amber-400 fill-amber-400 scale-110 drop-shadow-sm transition-transform duration-200"
                            : "text-slate-200"
                        }
                      />
                    );
                  })}
                  <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest ml-2 bg-white px-2 py-1 border border-slate-100 rounded-lg">
                    {calculateScore(formData)} / 6
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <BinarySelector
                  label="Cliente Remax SI"
                  value={!!formData.remaxClient}
                  onChange={(v) => setFormData({ ...formData, remaxClient: v })}
                />
                <BinarySelector
                  label="Desea"
                  value={!!formData.scoreDesea}
                  onChange={(v) => setFormData({ ...formData, scoreDesea: v })}
                />
                <BinarySelector
                  label="Necesita"
                  value={!!formData.scoreNecesita}
                  onChange={(v) =>
                    setFormData({ ...formData, scoreNecesita: v })
                  }
                />
                <BinarySelector
                  label="Tiene urgencia"
                  value={!!formData.scoreUrgencia}
                  onChange={(v) =>
                    setFormData({ ...formData, scoreUrgencia: v })
                  }
                />
                <BinarySelector
                  label="Es realista"
                  value={!!formData.scoreRealista}
                  onChange={(v) =>
                    setFormData({ ...formData, scoreRealista: v })
                  }
                />
                <BinarySelector
                  label="Tiene capacidad"
                  value={!!formData.scoreCapacidad}
                  onChange={(v) =>
                    setFormData({ ...formData, scoreCapacidad: v })
                  }
                />
              </div>
            </div>

            {/* Criterios de Nueva Búsqueda Section */}
            <div className="lg:col-span-3 pt-6 border-t border-slate-100 space-y-6">
              <div>
                <h4 className="text-sm font-black text-[#0F172A] uppercase tracking-tight">
                  Criterio de Búsqueda
                </h4>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                  Definición de preferencias inmobiliarias preliminares
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8">
                <Input
                  label="Zona Preferencial"
                  value={formData.preferredZone || ""}
                  onChange={(v) =>
                    setFormData({ ...formData, preferredZone: v })
                  }
                />
                <Input
                  label="Cantidad de Dormitorios"
                  value={formData.bedroomsCount || ""}
                  onChange={(v) =>
                    setFormData({ ...formData, bedroomsCount: v })
                  }
                />
                <Input
                  label="Antigüedad del Inmueble"
                  value={formData.propertyAge || ""}
                  onChange={(v) => setFormData({ ...formData, propertyAge: v })}
                />

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                    ¿Visitó previamente?
                  </label>
                  <select
                    value={formData.visitedPreviously || "NO"}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        visitedPreviously: e.target.value,
                      })
                    }
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3 outline-none font-black uppercase italic text-sm focus:border-blue-200 transition-all appearance-none"
                  >
                    <option value="SÍ">SÍ</option>
                    <option value="NO">NO</option>
                    <option value="PENDIENTE">PENDIENTE</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
                    ¿Es Exclusiva?
                  </label>
                  <select
                    value={formData.isExclusive || "NO"}
                    onChange={(e) =>
                      setFormData({ ...formData, isExclusive: e.target.value })
                    }
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3 outline-none font-black uppercase italic text-sm focus:border-blue-200 transition-all appearance-none"
                  >
                    <option value="SÍ">SÍ (CON EXCLUSIVA)</option>
                    <option value="NO">NO (SIN EXCLUSIVA)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="lg:col-span-3 grid grid-cols-2 lg:grid-cols-5 gap-4 pt-6 border-t border-slate-100">
              <Check
                label="Café (Contacto)"
                checked={formData.cafe}
                onChange={(v) => setFormData({ ...formData, cafe: v })}
              />
              <Check
                label="Preventa"
                checked={formData.pre}
                onChange={(v) => setFormData({ ...formData, pre: v })}
              />
              <Check
                label="Análisis (ACM)"
                checked={formData.acm}
                onChange={(v) => setFormData({ ...formData, acm: v })}
              />
              <Check
                label="Captación"
                checked={formData.captacion}
                onChange={(v) => setFormData({ ...formData, captacion: v })}
              />
              <Check
                label="Cierre"
                checked={formData.cierre}
                onChange={(v) => setFormData({ ...formData, cierre: v })}
              />
            </div>
          </div>
        </div>

        <div className="p-6 md:p-10 border-t border-slate-100 bg-white sticky bottom-0 z-10 flex flex-col md:flex-row gap-4">
          <button
            onClick={onClose}
            className="w-full md:flex-1 py-5 md:py-6 bg-slate-50 text-slate-400 rounded-3xl font-black uppercase tracking-[0.2em] text-[10px] order-2 md:order-1 hover:bg-slate-100 transition-all"
          >
            Cancelar Acción
          </button>
          <button
            onClick={() => onSave(formData)}
            className="w-full md:flex-1 py-5 md:py-6 bg-[#0F172A] text-white rounded-3xl font-black uppercase tracking-[0.2em] text-[10px] shadow-2xl shadow-blue-900/20 transition-all hover:scale-[1.02] order-1 md:order-2 active:scale-95 italic"
          >
            Resguardar Perfil Comercial
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export const ContactDetailSheet: React.FC<{
  contact: Contact;
  properties: Property[];
  onClose: () => void;
  onUpdate: (c: Contact) => void;
}> = ({ contact, properties, onClose, onUpdate }) => {
  const [activeTab, setActiveTab] = useState<"info" | "history" | "agenda">(
    "info",
  );
  const [isEditing, setIsEditing] = useState(false);
  const [editedContact, setEditedContact] = useState<Contact>(contact);
  const [newNote, setNewNote] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [newDocName, setNewDocName] = useState("");
  const [newDocUrl, setNewDocUrl] = useState("");

  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const [appCategory, setAppCategory] = useState<AppointmentCategory>("cafe");
  const [appDate, setAppDate] = useState("");
  const [appNotes, setAppNotes] = useState("");

  const [isNextContactModalOpen, setIsNextContactModalOpen] = useState(false);
  const [tempNextDate, setTempNextDate] = useState(contact.nextContact || "");

  const handleAddAppointment = () => {
    if (!appDate) return;
    const newApp: ContactAppointment = {
      id: Math.random().toString(36).substr(2, 9),
      category: appCategory,
      date: appDate,
      notes: appNotes,
      status: "Programada",
      createdAt: new Date().toISOString(),
    };
    const updated = {
      ...editedContact,
      appointments: [newApp, ...(editedContact.appointments || [])],
      // Also update the boolean markers if it's a specific action
      cafe: appCategory === "cafe" ? true : editedContact.cafe,
      pre: appCategory === "precalificacion" ? true : editedContact.pre,
      acm: appCategory === "acm" ? true : editedContact.acm,
      captacion: appCategory === "captacion" ? true : editedContact.captacion,
      cierre: appCategory === "cierre" ? true : editedContact.cierre,
    };
    setEditedContact(updated);
    onUpdate(updated);
    setIsAppointmentModalOpen(false);
    setAppDate("");
    setAppNotes("");
  };

  const handleQuickUpdate = (part: Partial<Contact>) => {
    const updated = { ...editedContact, ...part };
    setEditedContact(updated);
    onUpdate(updated);
  };

  const handleSave = () => {
    onUpdate(editedContact);
    setIsEditing(false);
  };

  const handleAddNote = () => {
    if (!newNote.trim()) return;
    const note: ContactNote = {
      id: Math.random().toString(36).substr(2, 9),
      text: newNote,
      timestamp: new Date().toLocaleString(),
      author: "Admin",
    };
    const updated = {
      ...editedContact,
      notes: [note, ...(editedContact.notes || [])],
    };
    setEditedContact(updated);
    onUpdate(updated);
    setNewNote("");
  };

  const handleSubmitDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (newDocName && newDocUrl) {
      const doc: DocumentRef = {
        id: Math.random().toString(36).substr(2, 9),
        name: newDocName,
        url: newDocUrl,
        type: newDocUrl.includes("drive.google") ? "Drive" : "Link",
        uploadedAt: new Date().toLocaleDateString(),
      };
      const updated = {
        ...editedContact,
        documents: [doc, ...(editedContact.documents || [])],
      };
      setEditedContact(updated);
      onUpdate(updated);
      setIsDocModalOpen(false);
      setNewDocName("");
      setNewDocUrl("");
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      const url = await uploadFile(
        file,
        `contacts/${editedContact.id}/${Date.now()}_${file.name}`,
      );
      const updated = { ...editedContact, avatar: url };
      setEditedContact(updated);
      onUpdate(updated);
    } catch (err) {
      console.error("Avatar upload failed:", err);
      toast.error("Error al subir la imagen");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-2.5 sm:p-6 bg-[#0F172A]/90 backdrop-blur-xl"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="bg-[#F8FAFC] w-full md:max-w-6xl rounded-3xl md:rounded-[48px] overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header - Corporate Real Estate Style */}
        <div className="bg-[#0F172A] text-white p-4 sm:p-6 md:p-14 relative overflow-hidden flex-shrink-0">
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-500/10 rounded-full blur-[120px] -mr-40 -mt-40" />

          <div className="flex flex-col md:flex-row items-center md:items-end justify-between relative z-10 gap-8">
            <div className="flex flex-col md:flex-row items-center gap-6 md:gap-10 text-center md:text-left">
              <div className="w-28 h-28 md:w-40 md:h-40 rounded-[40px] md:rounded-[50px] bg-white/10 border-4 border-white/20 overflow-hidden relative group shrink-0 shadow-2xl">
                {editedContact.avatar ? (
                  <img
                    src={editedContact.avatar}
                    className="w-full h-full object-cover"
                    alt="Perfil"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-blue-600 via-indigo-700 to-purple-800 flex items-center justify-center text-white text-3xl md:text-5xl font-black italic">
                    {editedContact.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .substr(0, 2)
                      .toUpperCase()}
                  </div>
                )}
                <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center cursor-pointer backdrop-blur-sm">
                  {isUploading ? (
                    <Loader2 size={32} className="text-white animate-spin" />
                  ) : (
                    <Camera size={32} className="text-white" />
                  )}
                  <input
                    type="file"
                    className="hidden"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    disabled={isUploading}
                  />
                </label>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 md:gap-4 mb-4">
                  <div className="flex items-center gap-2 bg-blue-600/30 border border-blue-400/50 px-3 py-1 rounded-full">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-blue-200">
                      Prospecto Calificado
                    </span>
                  </div>
                  {editedContact.rating && (
                    <span className="bg-white text-[#0F172A] text-[10px] font-black px-3 py-1 rounded-full uppercase italic tracking-tighter">
                      Rating Superior {editedContact.rating}
                    </span>
                  )}
                </div>
                {isEditing ? (
                  <input
                    className="text-3xl md:text-6xl font-black italic tracking-tighter uppercase mb-4 bg-white/10 border-b-2 border-white/30 outline-none w-full text-white text-center md:text-left placeholder:text-white/20"
                    value={editedContact.name}
                    placeholder="Nombre del Cliente"
                    onChange={(e) =>
                      setEditedContact({
                        ...editedContact,
                        name: e.target.value,
                      })
                    }
                  />
                ) : (
                  <h2 className="text-3xl md:text-6xl font-black italic tracking-tighter uppercase mb-4 text-white truncate max-w-2xl leading-none">
                    {editedContact.name}
                  </h2>
                )}
                <div className="flex flex-wrap justify-center md:justify-start gap-4 md:gap-8 text-[11px] md:text-sm font-bold uppercase tracking-widest opacity-70">
                  {isEditing ? (
                    <div className="flex flex-col md:flex-row items-center gap-4 w-full">
                      <input
                        className="w-full md:w-auto bg-white/10 border border-white/20 rounded-xl px-4 py-2 text-white outline-none"
                        value={editedContact.phone}
                        onChange={(e) =>
                          setEditedContact({
                            ...editedContact,
                            phone: e.target.value,
                          })
                        }
                        placeholder="Teléfono"
                      />
                      <input
                        className="w-full md:w-auto bg-white/10 border border-white/20 rounded-xl px-4 py-2 text-white outline-none"
                        value={editedContact.email}
                        onChange={(e) =>
                          setEditedContact({
                            ...editedContact,
                            email: e.target.value,
                          })
                        }
                        placeholder="Email Corporativo"
                      />
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-3">
                        <Phone size={18} className="text-blue-400" />{" "}
                        {editedContact.phone}
                      </div>
                      <div className="flex items-center gap-3">
                        <Mail size={18} className="text-blue-400" />{" "}
                        {editedContact.email}
                      </div>
                      {editedContact.birthday && (
                        <div className="flex items-center gap-3">
                          <Calendar size={18} className="text-blue-400" />{" "}
                          {editedContact.birthday}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4 w-full md:w-auto">
              {isEditing ? (
                <button
                  onClick={handleSave}
                  className="flex-1 md:flex-none bg-blue-500 hover:bg-blue-600 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-2xl shadow-blue-500/40 active:scale-95 transition-all"
                >
                  Guardar Cambios
                </button>
              ) : (
                <button
                  onClick={() => setIsEditing(true)}
                  className="flex-1 md:flex-none bg-white/10 hover:bg-white/20 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest border border-white/20 active:scale-95 transition-all"
                >
                  Refinar Perfil
                </button>
              )}
              <button
                onClick={onClose}
                className="p-4 bg-white/10 hover:bg-white/20 rounded-full transition-all text-white border border-white/10"
              >
                <XIcon size={24} />
              </button>
            </div>
          </div>
        </div>

        {/* Tab Navigation - Polished */}
        <div className="flex overflow-x-auto gap-8 md:gap-14 px-8 md:px-14 pt-8 border-b border-slate-200 flex-shrink-0 no-scrollbar bg-white">
          <TabItem
            label="Perfil Comercial"
            active={activeTab === "info"}
            onClick={() => setActiveTab("info")}
            icon={<Info size={18} />}
          />
          <TabItem
            label="Proceso de Búsqueda"
            active={activeTab === "history"}
            onClick={() => setActiveTab("history")}
            icon={<MessageSquare size={18} />}
          />
          <TabItem
            label="Agenda de Encuentros"
            active={activeTab === "agenda"}
            onClick={() => setActiveTab("agenda")}
            icon={<Calendar size={18} />}
          />
        </div>

        {/* Content Area - Spacious */}
        <div className="flex-1 overflow-y-auto p-8 md:p-14 space-y-14 custom-scrollbar bg-[#F8FAFC]">
          {activeTab === "info" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-14">
              <Section title="Estrategia Comercial">
                <div className="space-y-6">
                  <DataRow
                    label="Tipo de Inversor"
                    value={editedContact.clientType}
                    editable={isEditing}
                    options={CLIENT_TYPE_OPTIONS}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, clientType: v })
                    }
                  />
                  <DataRow
                    label="Aniversario / Cumple"
                    value={editedContact.birthday || ""}
                    type="date"
                    editable={isEditing}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, birthday: v })
                    }
                  />
                  <DataRow
                    label="Producto Deseado"
                    value={editedContact.wants}
                    editable={isEditing}
                    options={WANTS_OPTIONS}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, wants: v })
                    }
                  />
                  <DataRow
                    label="Inmueble Testigo"
                    value={editedContact.property}
                    editable={isEditing}
                    options={properties.map(p => p.name)}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, property: v })
                    }
                  />
                  <DataRow
                    label="Presupuesto Mínimo"
                    value={editedContact.budgetMin || ""}
                    editable={isEditing}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, budgetMin: v })
                    }
                  />
                  <DataRow
                    label="Presupuesto Máximo"
                    value={editedContact.budgetMax || ""}
                    editable={isEditing}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, budgetMax: v })
                    }
                  />
                  <DataRow
                    label="Poder Adquisitivo"
                    value={editedContact.resources}
                    editable={isEditing}
                    options={RESOURCES_OPTIONS}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, resources: v })
                    }
                  />
                  <DataRow
                    label="Núcleo Familiar"
                    value={editedContact.civilStatus || "N/A"}
                    editable={isEditing}
                    options={CIVIL_STATUS_OPTIONS}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, civilStatus: v })
                    }
                  />
                </div>
              </Section>
              <Section title="Vínculo y Procedencia">
                <div className="space-y-6">
                  <DataRow
                    label="Canal de Ingreso"
                    value={editedContact.origin}
                    editable={isEditing}
                    options={ORIGIN_OPTIONS}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, origin: v })
                    }
                  />
                  <DataRow
                    label="Calificación Interna"
                    value={editedContact.rating}
                    editable={isEditing}
                    options={RATING_OPTIONS}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, rating: v })
                    }
                  />
                  <DataRow
                    label="Rol en Negociación"
                    value={editedContact.role}
                    editable={isEditing}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, role: v })
                    }
                  />
                  <DataRow
                    label="Recurrencia"
                    value={editedContact.frequency}
                    editable={isEditing}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, frequency: v })
                    }
                  />

                  {/* Legajo Documental Button */}
                  <div className="pt-4 border-t border-slate-100 flex flex-col gap-2">
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                      Legajo Documental
                    </span>
                    {editedContact.legajoDriveUrl ? (
                      <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 text-emerald-850 p-3.5 rounded-2xl w-full">
                        <CheckCircle2 size={18} className="text-emerald-600 shrink-0 select-none" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[9px] font-black uppercase tracking-wider text-emerald-900 leading-none">
                            LEGAJO REGISTRADO Y VALIDADO 🟢
                          </p>
                          <a 
                            href={editedContact.legajoDriveUrl} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-[11px] font-bold text-emerald-600 hover:underline truncate block mt-1"
                            title={editedContact.legajoDriveUrl}
                          >
                            Abrir enlace de Drive
                          </a>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const newUrl = prompt("Actualizar enlace del Legajo Documental:", editedContact.legajoDriveUrl);
                              if (newUrl !== null) {
                                const updated = { ...editedContact, legajoDriveUrl: newUrl };
                                setEditedContact(updated);
                                onUpdate(updated);
                              }
                            }}
                            className="p-1 px-2.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm("¿Estás seguro de que quieres quitar el Legajo Documental?")) {
                                const updated = { ...editedContact, legajoDriveUrl: "" };
                                setEditedContact(updated);
                                onUpdate(updated);
                              }
                            }}
                            className="p-1 px-2.5 bg-rose-100 hover:bg-rose-200 text-rose-900 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer"
                          >
                            Quitar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const url = prompt("Introduce el enlace de Google Drive / Nube para validar el Legajo Documental:");
                          if (url) {
                            if (!url.startsWith("http://") && !url.startsWith("https://")) {
                              toast.error("Por favor introduce una dirección URL de internet válida.");
                              return;
                            }
                            const updated = { ...editedContact, legajoDriveUrl: url };
                            setEditedContact(updated);
                            onUpdate(updated);
                            toast.success("¡Legajo Documental cargado y validado correctamente!");
                          }
                        }}
                        className="w-full flex items-center justify-center gap-2 bg-slate-50 border-2 border-dashed border-slate-200 text-[#0F172A] py-3.5 px-4 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 transition-all cursor-pointer group"
                      >
                        <FileText size={16} className="text-slate-400 group-hover:text-emerald-600 transition-colors" />
                        Vincular Legajo Documental (Drive)
                      </button>
                    )}
                  </div>
                </div>
              </Section>
              <Section title="Flujo de Cierre (Sales Stage)" fullWidth>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  <StatusBox
                    label="Citas Realizadas"
                    active={editedContact.cafe}
                    onClick={() =>
                      isEditing &&
                      setEditedContact({
                        ...editedContact,
                        cafe: !editedContact.cafe,
                      })
                    }
                    icon={<Coffee size={28} />}
                    count={
                      (editedContact.appointments || []).filter(
                        (a) => a.category === "cafe",
                      ).length
                    }
                  />
                  <StatusBox
                    label="Pre-Calificación"
                    active={editedContact.pre}
                    onClick={() =>
                      isEditing &&
                      setEditedContact({
                        ...editedContact,
                        pre: !editedContact.pre,
                      })
                    }
                    icon={<Target size={28} />}
                    count={
                      (editedContact.appointments || []).filter(
                        (a) => a.category === "precalificacion",
                      ).length
                    }
                  />
                  <StatusBox
                    label="Tasación / ACM"
                    active={editedContact.acm}
                    onClick={() =>
                      isEditing &&
                      setEditedContact({
                        ...editedContact,
                        acm: !editedContact.acm,
                      })
                    }
                    icon={<Zap size={28} />}
                    count={
                      (editedContact.appointments || []).filter(
                        (a) => a.category === "acm",
                      ).length
                    }
                  />
                  <StatusBox
                    label="Captación Activa"
                    active={editedContact.captacion}
                    onClick={() =>
                      isEditing &&
                      setEditedContact({
                        ...editedContact,
                        captacion: !editedContact.captacion,
                      })
                    }
                    icon={<CheckCircle2 size={28} />}
                    count={
                      (editedContact.appointments || []).filter(
                        (a) => a.category === "captacion",
                      ).length
                    }
                  />
                  <StatusBox
                    label="Cierre Firmado"
                    active={editedContact.cierre}
                    onClick={() =>
                      isEditing &&
                      setEditedContact({
                        ...editedContact,
                        cierre: !editedContact.cierre,
                      })
                    }
                    icon={<Handshake size={28} />}
                    count={
                      (editedContact.appointments || []).filter(
                        (a) => a.category === "cierre",
                      ).length
                    }
                  />
                </div>
              </Section>

              <Section title="Puntuador de Leads" fullWidth>
                <div className="bg-white p-8 rounded-[40px] border border-slate-200 shadow-sm space-y-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                    <div>
                      <p className="text-sm font-black text-slate-800 uppercase tracking-tight">
                        Puntuación del Cliente
                      </p>
                      <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">
                        Suma estrellas según las condiciones que cumple el
                        prospecto
                      </p>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-2xl">
                      {Array.from({ length: 6 }).map((_, i) => {
                        const activeStars = calculateScore(editedContact);
                        return (
                          <Star
                            key={i}
                            size={24}
                            className={
                              i < activeStars
                                ? "text-amber-400 fill-amber-400 scale-110 drop-shadow-sm"
                                : "text-slate-200"
                            }
                          />
                        );
                      })}
                      <span className="text-xs font-black text-slate-600 uppercase tracking-widest ml-3 bg-white px-2.5 py-1 border border-slate-100 rounded-lg">
                        {calculateScore(editedContact)} de 6 Estrellas
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                    <BinarySelector
                      label="Cliente Remax SI"
                      value={!!editedContact.remaxClient}
                      onChange={(v) => handleQuickUpdate({ remaxClient: v })}
                    />
                    <BinarySelector
                      label="Desea"
                      value={!!editedContact.scoreDesea}
                      onChange={(v) => handleQuickUpdate({ scoreDesea: v })}
                    />
                    <BinarySelector
                      label="Necesita"
                      value={!!editedContact.scoreNecesita}
                      onChange={(v) => handleQuickUpdate({ scoreNecesita: v })}
                    />
                    <BinarySelector
                      label="Tiene urgencia"
                      value={!!editedContact.scoreUrgencia}
                      onChange={(v) => handleQuickUpdate({ scoreUrgencia: v })}
                    />
                    <BinarySelector
                      label="Es realista"
                      value={!!editedContact.scoreRealista}
                      onChange={(v) => handleQuickUpdate({ scoreRealista: v })}
                    />
                    <BinarySelector
                      label="Tiene capacidad"
                      value={!!editedContact.scoreCapacidad}
                      onChange={(v) => handleQuickUpdate({ scoreCapacidad: v })}
                    />
                  </div>
                </div>
              </Section>
            </div>
          )}

          {activeTab === "history" && (
            <div className="space-y-8 max-w-4xl mx-auto">
              <Section title="Criterio de Búsqueda" fullWidth>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  <DataRow
                    label="Zona Preferencial"
                    value={editedContact.preferredZone || ""}
                    editable={isEditing}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, preferredZone: v })
                    }
                  />
                  <DataRow
                    label="Cantidad de Dormitorios"
                    value={editedContact.bedroomsCount || ""}
                    editable={isEditing}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, bedroomsCount: v })
                    }
                  />
                  <DataRow
                    label="Antigüedad del Inmueble"
                    value={editedContact.propertyAge || ""}
                    editable={isEditing}
                    onChange={(v) =>
                      setEditedContact({ ...editedContact, propertyAge: v })
                    }
                  />

                  <div className="flex justify-between items-center py-2 border-b border-slate-50 last:border-0 font-medium">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">
                      ¿Visitó previamente?
                    </span>
                    {isEditing ? (
                      <select
                        value={editedContact.visitedPreviously || "NO"}
                        onChange={(e) =>
                          setEditedContact({
                            ...editedContact,
                            visitedPreviously: e.target.value,
                          })
                        }
                        className="bg-transparent outline-none border-b border-blue-200 text-sm font-black text-[#0F172A] uppercase italic text-right focus:border-indigo-400"
                      >
                        <option value="SÍ">SÍ</option>
                        <option value="NO">NO</option>
                        <option value="PENDIENTE">PENDIENTE</option>
                      </select>
                    ) : (
                      <span className="text-sm font-black text-[#0F172A] uppercase italic">
                        {editedContact.visitedPreviously || "NO"}
                      </span>
                    )}
                  </div>

                  <div className="flex justify-between items-center py-2 border-b border-slate-50 last:border-0 font-medium">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">
                      ¿Es Exclusiva?
                    </span>
                    {isEditing ? (
                      <select
                        value={editedContact.isExclusive || "NO"}
                        onChange={(e) =>
                          setEditedContact({
                            ...editedContact,
                            isExclusive: e.target.value,
                          })
                        }
                        className="bg-transparent outline-none border-b border-blue-200 text-sm font-black text-[#0F172A] uppercase italic text-right focus:border-indigo-400"
                      >
                        <option value="SÍ">SÍ (CON EXCLUSIVA)</option>
                        <option value="NO">NO (SIN EXCLUSIVA)</option>
                      </select>
                    ) : (
                      <span className="text-sm font-black text-[#0F172A] uppercase italic">
                        {editedContact.isExclusive || "NO"}
                      </span>
                    )}
                  </div>
                </div>
              </Section>
              {/* Proceso de Búsqueda Input (Full Width) */}
              <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6 italic">
                  Proceso de Búsqueda
                </h4>
                <div className="space-y-4">
                  <textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Resumen del proceso de búsqueda o comentarios..."
                    className="w-full bg-slate-50 border border-slate-100 rounded-3xl p-5 text-sm font-medium outline-none focus:border-indigo-200 min-h-[120px] resize-none"
                  />
                  <button
                    onClick={handleAddNote}
                    className="w-full bg-[#0F172A] text-white py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-800 transition-all shadow-lg"
                  >
                    Guardar en Historial
                  </button>
                </div>
              </div>

              {/* Comments History placed directly below the button */}
              <div className="space-y-4">
                <h5 className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-2 italic">
                  Historial de Comentarios
                </h5>
                {(editedContact.notes || []).length === 0 ? (
                  <div className="text-center py-16 text-slate-400 text-xs font-medium border-2 border-dashed border-slate-100 rounded-[32px]">
                    Aún no hay notas en el historial del proceso de búsqueda.
                  </div>
                ) : (
                  (editedContact.notes || []).map((note) => (
                    <div
                      key={note.id}
                      className="p-6 bg-white rounded-3xl border border-slate-100 shadow-sm"
                    >
                      <div className="flex items-center justify-between mb-3 border-b border-slate-50 pb-2">
                        <span className="text-[9px] font-black text-blue-600 uppercase italic tracking-widest">
                          {note.author}
                        </span>
                        <span className="text-[9px] text-slate-400 font-bold">
                          {note.timestamp || (note as any).date}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 font-medium leading-relaxed">
                        {note.text}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === "agenda" && (
            <div className="max-w-4xl mx-auto space-y-8">
              <Section title="Próximas Gestiones de Seguimiento" fullWidth>
                <div className="flex flex-col md:flex-row gap-8">
                  <div
                    onClick={() => setIsNextContactModalOpen(true)}
                    className="flex-1 p-6 rounded-[32px] border flex items-center justify-between transition-all cursor-pointer hover:scale-[1.02] bg-blue-50 border-blue-100 hover:border-blue-300"
                  >
                    <div className="flex-1">
                      <p className="text-[8px] font-black text-blue-400 uppercase leading-none mb-2 tracking-widest">
                        Próximo Contacto (Agendado)
                      </p>
                      <p className="text-2xl font-black text-blue-900 italic tracking-tighter">
                        {editedContact.nextContact || "Pendiente"}
                      </p>
                      <span className="text-[9px] font-bold text-blue-600 uppercase mt-2 block tracking-widest">
                        Click para Calculadora →
                      </span>
                    </div>
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-blue-600 shadow-sm border border-blue-50">
                      <Calendar size={20} />
                    </div>
                  </div>
                  <div className="flex-1 bg-red-50 p-6 rounded-[32px] border border-red-100 flex items-center justify-between group font-medium">
                    <div className="w-full">
                      <p className="text-[8px] font-black text-red-400 uppercase leading-none mb-2 tracking-widest">
                        Fecha Límite (Pipeline)
                      </p>
                      <div className="flex items-center gap-3">
                        <input
                          type="date"
                          value={editedContact.limitDate}
                          onChange={(e) =>
                            setEditedContact({
                              ...editedContact,
                              limitDate: e.target.value,
                            })
                          }
                          onClick={(e) => (e.target as any).showPicker?.()}
                          className={`bg-white/70 border rounded-xl px-4 py-2 w-full font-black text-red-900 outline-none transition-all cursor-pointer ${editedContact.limitDate !== contact.limitDate ? "border-red-400 ring-2 ring-red-100" : "border-red-200"}`}
                        />
                        {editedContact.limitDate !== contact.limitDate && (
                          <button
                            onClick={() =>
                              handleQuickUpdate({
                                limitDate: editedContact.limitDate,
                              })
                            }
                            className="bg-red-600 text-white p-2 rounded-xl shadow-lg hover:scale-110 transition-all shrink-0"
                            title="Confirmar Fecha Límite"
                          >
                            <CheckCircle2 size={18} />
                          </button>
                        )}
                      </div>
                      {editedContact.limitDate !== contact.limitDate && (
                        <span className="text-[8px] font-bold text-red-500 uppercase mt-2 block animate-pulse">
                          Cambio sin confirmar
                        </span>
                      )}
                    </div>
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-red-600 shadow-sm border border-red-50 shrink-0 ml-4 font-medium">
                      <ClipboardList size={20} />
                    </div>
                  </div>
                </div>
              </Section>

              <div className="flex flex-row justify-between items-center gap-4 border-b border-slate-200 pb-6">
                <div>
                  <h4 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                    Agenda de Encuentros
                  </h4>
                  <p className="text-xs text-[#64748B] font-bold uppercase mt-1 italic">
                    Vínculo presencial y estratégico
                  </p>
                </div>
                <button
                  onClick={() => setIsAppointmentModalOpen(true)}
                  className="flex justify-center items-center gap-2 bg-[#0F172A] text-white px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-lg hover:scale-105 transition-all"
                >
                  <Plus size={16} /> Agendar Cita
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {(editedContact.appointments || []).length === 0 ? (
                  <div className="col-span-full py-14 text-center border-2 border-dashed border-slate-200 rounded-[40px] text-slate-400 font-medium">
                    Sin citas agendadas.
                  </div>
                ) : (
                  (editedContact.appointments || []).map((app) => (
                    <div
                      key={app.id}
                      className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm relative overflow-hidden group"
                    >
                      <div
                        className={`absolute top-0 right-0 w-24 h-24 blur-3xl -mr-12 -mt-12 transition-all group-hover:scale-150 ${
                          app.category === "cafe"
                            ? "bg-amber-100"
                            : app.category === "precalificacion"
                              ? "bg-blue-100"
                              : app.category === "acm"
                                ? "bg-purple-100"
                                : app.category === "captacion"
                                  ? "bg-emerald-100"
                                  : "bg-slate-100"
                        }`}
                      />

                      <div className="relative z-10">
                        <div className="flex items-center justify-between mb-4">
                          <div
                            className={`px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest ${
                              app.category === "cafe"
                                ? "bg-amber-50 text-amber-600 border border-amber-100"
                                : app.category === "precalificacion"
                                  ? "bg-blue-50 text-blue-600 border border-blue-100"
                                  : app.category === "acm"
                                    ? "bg-purple-50 text-purple-600 border border-purple-100"
                                    : app.category === "captacion"
                                      ? "bg-emerald-50 text-emerald-600 border border-emerald-100"
                                      : "bg-slate-50 text-slate-600 border border-slate-100"
                            }`}
                          >
                            {app.category}
                          </div>
                          <span className="text-[10px] font-bold text-slate-400 italic">
                            {app.date}
                          </span>
                        </div>
                        <p className="text-sm text-[#0F172A] font-medium leading-relaxed mb-4 min-h-[40px]">
                          {app.notes || "Reunión estratégica"}
                        </p>
                        <div className="flex items-center justify-between border-t border-slate-50 pt-4">
                          <span
                            className={`text-[10px] font-black uppercase tracking-widest ${app.status === "Programada" ? "text-blue-600" : "text-slate-400"}`}
                          >
                            {app.status}
                          </span>
                          <button
                            onClick={() => {
                              const updatedApps = (
                                editedContact.appointments || []
                              ).map((a) =>
                                a.id === app.id
                                  ? { ...a, status: "Realizada" as const }
                                  : a,
                              );
                              const updated = {
                                ...editedContact,
                                appointments: updatedApps,
                              };
                              setEditedContact(updated);
                              onUpdate(updated);
                            }}
                            disabled={app.status === "Realizada"}
                            className="p-2 bg-slate-50 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all disabled:opacity-0"
                          >
                            <CheckCircle2 size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Agregar Documento Modal */}
      <AnimatePresence>
        {isAppointmentModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#0F172A]/80 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-[40px] p-8 w-full max-w-md shadow-2xl relative"
            >
              <button
                onClick={() => setIsAppointmentModalOpen(false)}
                className="absolute top-6 right-6 p-2 bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A] rounded-full transition-all"
              >
                <XIcon size={20} />
              </button>
              <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter mb-6">
                Agendar Nueva Cita
              </h3>

              <div className="space-y-6">
                <div>
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-2">
                    Categoría Estratégica
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        "cafe",
                        "precalificacion",
                        "acm",
                        "captacion",
                        "cierre",
                      ] as AppointmentCategory[]
                    ).map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setAppCategory(cat)}
                        className={`px-4 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border ${
                          appCategory === cat
                            ? "bg-[#0F172A] text-white border-[#0F172A]"
                            : "bg-slate-50 text-slate-500 border-slate-100 hover:bg-slate-100"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-2">
                    Fecha de Encuentro
                  </label>
                  <input
                    type="date"
                    required
                    value={appDate}
                    onChange={(e) => setAppDate(e.target.value)}
                    onClick={(e) => (e.target as any).showPicker?.()}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-5 py-4 focus:outline-none focus:border-[#2563EB] transition-colors font-bold cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-2">
                    Notas / Objetivo
                  </label>
                  <textarea
                    value={appNotes}
                    onChange={(e) => setAppNotes(e.target.value)}
                    placeholder="Ej: Reunión en oficina para firma..."
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-5 py-4 focus:outline-none focus:border-[#2563EB] transition-colors text-sm font-medium min-h-[100px] resize-none"
                  />
                </div>

                <button
                  onClick={handleAddAppointment}
                  className="w-full py-5 bg-blue-600 text-white rounded-3xl font-black uppercase tracking-widest text-xs hover:bg-blue-700 transition-all shadow-xl shadow-blue-500/20 mt-4 italic"
                >
                  Confirmar y Agendar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Calculadora de Próximo Contacto */}
      <AnimatePresence>
        {isNextContactModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#0F172A]/80 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[40px] p-8 w-full max-w-sm shadow-2xl relative border-4 border-blue-100"
            >
              <button
                onClick={() => setIsNextContactModalOpen(false)}
                className="absolute top-6 right-6 p-2 bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A] rounded-full transition-all"
              >
                <XIcon size={20} />
              </button>

              <div className="flex flex-col items-center text-center mb-8">
                <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 mb-4">
                  <CalendarDays size={32} />
                </div>
                <h3 className="text-xl font-black text-[#0F172A] italic uppercase tracking-tighter">
                  Programar Re-Contacto
                </h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                  Calculadora estratégica de seguimiento
                </p>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {[3, 7, 14, 30].map((days) => (
                    <button
                      key={days}
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + days);
                        const dateStr = d.toISOString().split("T")[0];
                        setTempNextDate(dateStr);
                      }}
                      className={`group flex flex-col items-center justify-center p-4 rounded-3xl border-2 transition-all text-center ${
                        tempNextDate ===
                        (() => {
                          const d = new Date();
                          d.setDate(d.getDate() + days);
                          return d.toISOString().split("T")[0];
                        })()
                          ? "bg-blue-600 border-blue-600"
                          : "border-slate-50 bg-slate-50 hover:bg-slate-100 hover:scale-105"
                      }`}
                    >
                      <span
                        className={`text-xl font-black ${
                          tempNextDate ===
                          (() => {
                            const d = new Date();
                            d.setDate(d.getDate() + days);
                            return d.toISOString().split("T")[0];
                          })()
                            ? "text-white"
                            : "text-blue-600"
                        }`}
                      >
                        +{days}
                      </span>
                      <span
                        className={`text-[8px] font-black uppercase tracking-widest ${
                          tempNextDate ===
                          (() => {
                            const d = new Date();
                            d.setDate(d.getDate() + days);
                            return d.toISOString().split("T")[0];
                          })()
                            ? "text-blue-100"
                            : "text-slate-400"
                        }`}
                      >
                        Días
                      </span>
                    </button>
                  ))}
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-3 text-center">
                    Fecha Seleccionada
                  </label>
                  <input
                    type="date"
                    value={tempNextDate}
                    onChange={(e) => setTempNextDate(e.target.value)}
                    onClick={(e) => (e.target as any).showPicker?.()}
                    className="w-full bg-[#F8FAFC] border-2 border-blue-100 rounded-2xl px-5 py-4 focus:outline-none focus:border-[#2563EB] transition-colors font-bold text-center text-blue-900 cursor-pointer"
                  />
                </div>

                <button
                  onClick={() => {
                    if (!tempNextDate) return;
                    handleQuickUpdate({ nextContact: tempNextDate });
                    setIsNextContactModalOpen(false);
                  }}
                  className="w-full py-5 bg-[#0F172A] text-white rounded-3xl font-black uppercase tracking-widest text-xs hover:bg-black transition-all shadow-xl shadow-slate-500/20 mt-4 italic flex items-center justify-center gap-2"
                >
                  <CheckCircle2 size={16} /> Confirmar y Guardar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Agregar Documento Modal */}
      <AnimatePresence>
        {isDocModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#0F172A]/80 backdrop-blur-sm z-[200] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-[40px] p-8 w-full max-w-md shadow-2xl relative"
            >
              <button
                onClick={() => setIsDocModalOpen(false)}
                className="absolute top-6 right-6 p-2 bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A] rounded-full transition-all"
              >
                <XIcon size={20} />
              </button>
              <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter mb-6">
                Añadir Documento Vía Enlace
              </h3>
              <form onSubmit={handleSubmitDoc} className="space-y-4">
                <div>
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-2">
                    Nombre del Documento
                  </label>
                  <input
                    type="text"
                    required
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    placeholder="Ej: Análisis de Riesgo"
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-5 py-4 focus:outline-none focus:border-[#2563EB] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest mb-2">
                    Enlace de Drive / O Nube
                  </label>
                  <input
                    type="url"
                    required
                    value={newDocUrl}
                    onChange={(e) => setNewDocUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-5 py-4 focus:outline-none focus:border-[#2563EB] transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-4 bg-[#2563EB] text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-[#1D4ED8] transition-all shadow-xl shadow-blue-500/20 mt-4"
                >
                  Guardar Enlace
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* Internal UI Helpers - Exported for reuse */
export const Input: React.FC<{
  label: string;
  value: string;
  type?: string;
  onChange: (v: string) => void;
}> = ({ label, value, type = "text", onChange }) => (
  <div className="space-y-2">
    <label className="text-[10px] font-black text-[#64748B] uppercase tracking-widest">
      {label}
    </label>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onClick={(e) => type === "date" && (e.target as any).showPicker?.()}
      className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-3 outline-none font-bold text-sm focus:border-blue-200 transition-all font-black uppercase italic"
    />
  </div>
);

export const Check: React.FC<{
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <button
    onClick={() => onChange(!checked)}
    className={`p-3 rounded-2xl border-2 transition-all flex items-center gap-3 ${checked ? "bg-blue-50 border-blue-200 text-blue-600" : "bg-white border-slate-100 text-slate-400 hover:border-slate-200"}`}
  >
    <div
      className={`w-4 h-4 rounded-md border-2 transition-all ${checked ? "bg-blue-600 border-blue-600" : "border-slate-300"}`}
    />
    <span className="text-[10px] font-black uppercase">{label}</span>
  </button>
);

export const TabItem: React.FC<{
  label: string;
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
}> = ({ label, active, onClick, icon }) => (
  <button
    onClick={onClick}
    className={`pb-4 px-2 flex items-center gap-2 transition-all relative ${active ? "text-[#0F172A]" : "text-slate-400 hover:text-slate-600"}`}
  >
    {icon}
    <span className="text-[10px] font-black uppercase tracking-widest">
      {label}
    </span>
    {active && (
      <motion.div
        layoutId="tab-active"
        className="absolute bottom-0 left-0 right-0 h-1 bg-[#0F172A] rounded-t-full"
      />
    )}
  </button>
);

export const Section: React.FC<{
  title: string;
  children: React.ReactNode;
  fullWidth?: boolean;
}> = ({ title, children, fullWidth }) => (
  <div className={`space-y-6 ${fullWidth ? "md:col-span-2" : ""}`}>
    <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-100 pb-2">
      {title}
    </h4>
    <div className="bg-white p-8 rounded-[40px] border border-slate-200 shadow-sm">
      {children}
    </div>
  </div>
);

export const DataRow: React.FC<{
  label: string;
  value: string;
  type?: string;
  editable?: boolean;
  options?: string[];
  onChange?: (v: string) => void;
}> = ({ label, value, type = "text", editable, options, onChange }) => (
  <div
    className={`flex justify-between items-center py-2 border-b border-slate-50 last:border-0 ${editable ? "bg-blue-50/30 px-2 rounded-lg" : ""}`}
  >
    <span className="text-[10px] font-bold text-slate-500 uppercase">
      {label}
    </span>
    {editable ? (
      options ? (
        <select
          className="text-right text-sm font-black text-[#0F172A] uppercase italic bg-transparent outline-none border-b border-blue-200 cursor-pointer"
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
        >
          <option value="">Seleccionar...</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={type}
          className="text-right text-sm font-black text-[#0F172A] uppercase italic bg-transparent outline-none border-b border-blue-200"
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          onClick={(e) => type === "date" && (e.target as any).showPicker?.()}
        />
      )
    ) : (
      <span className="text-sm font-black text-[#0F172A] uppercase italic">
        {value || "---"}
      </span>
    )}
  </div>
);

export const StatusBox: React.FC<{
  label: string;
  active: boolean;
  icon: React.ReactNode;
  count?: number;
  onClick?: () => void;
}> = ({ label, active, icon, count, onClick }) => (
  <div
    onClick={onClick}
    className={`flex flex-col items-center justify-center p-6 rounded-[32px] border-2 transition-all relative text-center min-h-[140px] ${onClick ? "cursor-pointer hover:scale-105" : ""} ${active ? "bg-emerald-50 border-emerald-500 text-emerald-900" : "bg-slate-50 border-slate-100 text-slate-500"}`}
  >
    {count !== undefined && count > 0 && (
      <div className="absolute top-4 right-4 w-6 h-6 bg-emerald-600 text-white rounded-full flex items-center justify-center text-[10px] font-black shadow-lg">
        {count}
      </div>
    )}
    <div className={`mb-3 ${active ? "text-emerald-600" : "text-slate-400"}`}>
      {icon}
    </div>
    <span className="text-xs font-black uppercase tracking-wider">{label}</span>
  </div>
);

/* --- KANBAN SUB-COMPONENTS --- */

interface SortableStageColumnProps {
  id: string;
  title: string;
  contacts: Contact[];
  crmTab: "crm" | "matriz";
  onOpenChart: (c: Contact) => void;
  onAddFromMatriz: (id: string) => void;
  onUpdateContact: (c: Contact) => void;
  selectedContactIds: string[];
  onToggleSelect: (id: string) => void;
  addingNoteTo: string | null;
  setAddingNoteTo: (id: string | null) => void;
}

const SortableStageColumn: React.FC<SortableStageColumnProps> = ({
  id,
  title,
  contacts,
  crmTab,
  onOpenChart,
  onAddFromMatriz,
  onUpdateContact,
  selectedContactIds,
  onToggleSelect,
  addingNoteTo,
  setAddingNoteTo,
}) => {
  return (
    <div className="flex-shrink-0 w-80 bg-[#F1F5F9]/50 rounded-[32px] p-4 flex flex-col h-[70vh]">
      <div className="flex items-center justify-between px-4 mb-6">
        <h3 className="text-xs font-black text-[#1E293B] uppercase tracking-widest flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
          {title}
        </h3>
        <span className="text-[10px] font-black bg-white text-[#64748B] px-2.5 py-1 rounded-lg border border-[#E2E8F0]">
          {contacts.length}
        </span>
      </div>

      <div className="space-y-4 overflow-y-auto flex-1 pr-2 custom-scrollbar">
        <SortableContext
          items={contacts.map((c) => c.id)}
          strategy={verticalListSortingStrategy}
        >
          {contacts.map((contact) => (
            <SortableContactCard
              key={contact.id}
              contact={contact}
              crmTab={crmTab}
              isSelected={selectedContactIds.includes(contact.id)}
              onToggleSelect={onToggleSelect}
              onClick={() => onOpenChart(contact)}
              onAddFromMatriz={onAddFromMatriz}
              onUpdateContact={onUpdateContact}
              addingNoteTo={addingNoteTo}
              setAddingNoteTo={setAddingNoteTo}
            />
          ))}
        </SortableContext>

        {contacts.length === 0 && (
          <div className="py-12 border-2 border-dashed border-slate-200 rounded-3xl flex flex-col items-center justify-center text-slate-300">
            <LayoutGrid size={24} className="mb-2 opacity-20" />
            <p className="text-[8px] font-black uppercase tracking-widest italic">
              Vacío
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

interface SortableContactCardProps {
  contact: Contact;
  crmTab: "crm" | "matriz";
  isSelected: boolean;
  onToggleSelect: (id: string) => void;
  onClick: () => void;
  onAddFromMatriz: (id: string) => void;
  onUpdateContact: (c: Contact) => void;
  addingNoteTo: string | null;
  setAddingNoteTo: (id: string | null) => void;
}

const SortableContactCard: React.FC<SortableContactCardProps> = ({
  contact,
  crmTab,
  isSelected,
  onToggleSelect,
  onClick,
  onAddFromMatriz,
  onUpdateContact,
  addingNoteTo,
  setAddingNoteTo,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: contact.id,
    disabled: !isSelected, // REQUIRED: select before drag
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    zIndex: isDragging ? 40 : "auto",
  };

  return (
    <div ref={setNodeRef} style={style}>
      <ContactCard
        contact={contact}
        crmTab={crmTab}
        isSelected={isSelected}
        onToggleSelect={onToggleSelect}
        onClick={onClick}
        onAddFromMatriz={onAddFromMatriz}
        onUpdateContact={onUpdateContact}
        addingNoteTo={addingNoteTo}
        setAddingNoteTo={setAddingNoteTo}
        isDragging={isDragging}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
};

interface ContactCardProps {
  contact: Contact;
  crmTab: "crm" | "matriz";
  isSelected: boolean;
  onToggleSelect?: (id: string) => void;
  onClick?: () => void;
  onAddFromMatriz?: (id: string) => void;
  onUpdateContact?: (c: Contact) => void;
  addingNoteTo?: string | null;
  setAddingNoteTo?: (id: string | null) => void;
  isDragging?: boolean;
  dragHandleProps?: Record<string, unknown>;
}

const ContactCard: React.FC<ContactCardProps> = ({
  contact,
  crmTab,
  isSelected,
  onToggleSelect,
  onClick,
  onAddFromMatriz,
  onUpdateContact,
  addingNoteTo,
  setAddingNoteTo,
  isDragging,
  dragHandleProps,
}) => {
  const [quickNote, setQuickNote] = useState("");

  return (
    <div
      onClick={() => {
        if (addingNoteTo === contact.id) return;
        onClick?.();
      }}
      className={`bg-white p-6 rounded-3xl border transition-all cursor-grab active:cursor-grabbing group relative overflow-hidden ${isSelected ? "border-blue-500 ring-2 ring-blue-500/10 shadow-xl" : "border-[#E2E8F0] shadow-sm hover:shadow-xl hover:scale-[1.02]"} ${isDragging ? "rotate-2 shadow-2xl skew-x-1" : ""}`}
    >
      {onToggleSelect && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(contact.id);
          }}
          className={`absolute top-4 left-4 w-5 h-5 rounded-md border-2 transition-all flex items-center justify-center z-10 ${isSelected ? "bg-blue-600 border-blue-600" : "border-slate-300 bg-white opacity-0 group-hover:opacity-100"}`}
        >
          {isSelected && <CheckCircle2 size={12} className="text-white" />}
        </button>
      )}

      {isSelected && dragHandleProps && (
        <div
          onClick={(e) => e.stopPropagation()}
          {...dragHandleProps}
          className="absolute top-4 right-10 text-blue-500 hover:text-blue-700 transition-colors p-1 bg-slate-50 border border-slate-150 rounded cursor-grab active:cursor-grabbing z-20"
          title="Arrastrar elemento"
        >
          <GripVertical size={16} />
        </div>
      )}

      {crmTab === "matriz"
        ? onAddFromMatriz && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onAddFromMatriz(contact.id);
              }}
              className="absolute top-4 right-4 p-2 bg-emerald-50 text-emerald-600 rounded-xl opacity-0 group-hover:opacity-100 transition-all hover:bg-emerald-100"
              title="Agregar al CRM"
            >
              <Plus size={14} />
            </button>
          )
        : onUpdateContact &&
          setAddingNoteTo && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setAddingNoteTo(
                  addingNoteTo === contact.id ? null : contact.id,
                );
                setQuickNote("");
              }}
              className={`absolute top-4 right-4 p-2 rounded-xl transition-all ${addingNoteTo === contact.id ? "bg-amber-100 text-amber-600" : "bg-emerald-50 text-emerald-600 opacity-0 group-hover:opacity-100 hover:bg-emerald-100"}`}
              title="Agregar Comentario Rápido"
            >
              {addingNoteTo === contact.id ? (
                <XIcon size={14} />
              ) : (
                <Plus size={14} />
              )}
            </button>
          )}

      <div
        className={`flex items-center gap-4 mb-4 ${isSelected ? "pl-6" : ""}`}
      >
        <div className="w-12 h-12 rounded-2xl bg-slate-100 overflow-hidden border-2 border-white shadow-sm flex-shrink-0 flex items-center justify-center">
          {contact.avatar ? (
            <img src={contact.avatar} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-black italic">
              {contact.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .substr(0, 2)
                .toUpperCase()}
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-bold text-[#0F172A] leading-tight group-hover:text-blue-600 transition-colors truncate">
            {contact.name}
          </h4>
          <p className="text-[10px] font-bold text-[#64748B] uppercase">
            {contact.clientType}
          </p>
        </div>
      </div>

      <AnimatePresence>
        {addingNoteTo === contact.id && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-4"
            onClick={(e) => e.stopPropagation()}
          >
            <textarea
              autoFocus
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="Escribe una nota rápida..."
              className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-[10px] font-medium text-[#0F172A] outline-none placeholder:text-slate-400 focus:border-blue-300 min-h-[80px] resize-none mb-2"
            />
            <button
              onClick={() => {
                const note: ContactNote = {
                  id: Math.random().toString(36).substr(2, 9),
                  text: quickNote,
                  timestamp: new Date().toLocaleString(),
                  author: "Admin",
                };
                onUpdateContact?.({
                  ...contact,
                  notes: [note, ...(contact.notes || [])],
                });
                setAddingNoteTo?.(null);
                setQuickNote("");
              }}
              className="w-full py-2 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
            >
              <Send size={12} />
              Guardar Nota
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-50">
        <div className="flex gap-1.5 opacity-60">
          {contact.cafe && (
            <div className="w-6 h-6 rounded-lg bg-amber-50 flex items-center justify-center text-amber-500 border border-amber-100">
              <Coffee size={12} />
            </div>
          )}
          {contact.pre && (
            <div className="w-6 h-6 rounded-lg bg-blue-50 flex items-center justify-center text-blue-500 border border-blue-100">
              <Target size={12} />
            </div>
          )}
          {contact.acm && (
            <div className="w-6 h-6 rounded-lg bg-purple-50 flex items-center justify-center text-purple-500 border border-purple-100">
              <Zap size={12} />
            </div>
          )}
          {contact.captacion && (
            <div className="w-6 h-6 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-500 border border-emerald-100">
              <CheckCircle2 size={12} />
            </div>
          )}
          {contact.cierre && (
            <div className="w-6 h-6 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 border border-slate-200">
              <Handshake size={12} />
            </div>
          )}
        </div>

        <div className="flex items-center gap-0.5 bg-amber-50/50 px-2.5 py-1 rounded-full border border-amber-100/30">
          <Star size={10} className="text-amber-500 fill-amber-500" />
          <span className="text-[9px] font-black text-amber-700 tracking-wider">
            {calculateScore(contact)}/6
          </span>
        </div>
      </div>
    </div>
  );
};

export const calculateScore = (c: Partial<Contact>) => {
  let score = 0;
  if (c.remaxClient) score++;
  if (c.scoreDesea) score++;
  if (c.scoreNecesita) score++;
  if (c.scoreUrgencia) score++;
  if (c.scoreRealista) score++;
  if (c.scoreCapacidad) score++;
  return score;
};

export const BinarySelector: React.FC<{
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, value, onChange }) => (
  <div className="flex justify-between items-center bg-[#F8FAFC] border border-[#E2E8F0] p-4 rounded-2xl">
    <span className="text-xs font-bold text-[#64748B] uppercase">{label}</span>
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => onChange(true)}
        className={`px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl transition-all border ${value === true ? "bg-blue-600 border-blue-600 text-white shadow-md" : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"}`}
      >
        SÍ
      </button>
      <button
        type="button"
        onClick={() => onChange(false)}
        className={`px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl transition-all border ${value === false ? "bg-[#94A3B8] border-[#94A3B8] text-white shadow-md" : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"}`}
      >
        NO
      </button>
    </div>
  </div>
);
