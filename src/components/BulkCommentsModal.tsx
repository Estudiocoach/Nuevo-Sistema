import { toast } from 'sonner';
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X as XIcon,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  Search,
  Table2,
  Loader2,
  User,
  Info,
  Calendar,
  Download
} from "lucide-react";
import { Contact, ContactNote } from "../types";

interface BulkCommentsModalProps {
  contacts: Contact[];
  isOpen: boolean;
  onClose: () => void;
  onUpdateContact: (contact: Contact, silent?: boolean) => void;
  onAddContact?: (contact: Contact) => void;
  currentUser?: { name: string };
  onNotifyBulkNotes?: (count: number) => void;
}

interface ParsedRow {
  importedName: string;
  importedNote: string;
  matchedContactId: string; // "none" if not matched or discarded
  matchType: "exact" | "suggested" | "none";
}

const findBestContactMatch = (importedName: string, allContacts: Contact[]): { contact: Contact | null; type: "exact" | "suggested" | "none" } => {
  if (!importedName) return { contact: null, type: "none" };
  const cleanImported = importedName.toLowerCase().trim().replace(/[^a-z0-9 ]/g, "");
  
  if (!cleanImported) return { contact: null, type: "none" };

  // 1. Exact match (case insensitive)
  const exact = allContacts.find(c => c.name.toLowerCase().trim() === importedName.toLowerCase().trim());
  if (exact) return { contact: exact, type: "exact" };

  // 2. Exact match on clean names
  const exactClean = allContacts.find(c => c.name.toLowerCase().trim().replace(/[^a-z0-9 ]/g, "") === cleanImported);
  if (exactClean) return { contact: exactClean, type: "exact" };

  // 3. String overlap match
  const words = cleanImported.split(/\s+/).filter(w => w.length > 2);
  if (words.length === 0) return { contact: null, type: "none" };

  let bestContact: Contact | null = null;
  let bestScore = 0;

  for (const c of allContacts) {
    const cleanC = c.name.toLowerCase().trim().replace(/[^a-z0-9 ]/g, "");
    
    let score = 0;
    for (const w of words) {
      if (cleanC.includes(w)) {
        score += 1;
      }
    }

    // First word match boost (usually first name)
    const firstImported = words[0];
    const firstC = cleanC.split(/\s+/)[0];
    if (firstImported && firstC && firstC === firstImported) {
      score += 0.5;
    }

    if (score > bestScore) {
      bestScore = score;
      bestContact = c;
    }
  }

  // Threshold for suggested match
  if (bestScore >= 1 && bestContact) {
    return { contact: bestContact, type: "suggested" };
  }

  return { contact: null, type: "none" };
};

export const BulkCommentsModal: React.FC<BulkCommentsModalProps> = ({
  contacts,
  isOpen,
  onClose,
  onUpdateContact,
  onAddContact,
  currentUser,
  onNotifyBulkNotes
}) => {
  const [step, setStep] = useState<"input" | "validation" | "saving">("input");
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [rowFilters, setRowFilters] = useState<Record<number, string>>({});
  const [alertMsg, setAlertMsg] = useState("");

  useEffect(() => {
    if (!isOpen) {
      setStep("input");
      setParsedRows([]);
      setRowFilters({});
      setAlertMsg("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Process Excel/CSV File Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingFile(true);
    setAlertMsg("");
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const { read, utils } = await import("xlsx");
        const wb = read(bstr, { type: "binary" });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawData = utils.sheet_to_json(ws, { header: 1 }) as any[][];

        if (!rawData || rawData.length === 0) {
          setAlertMsg("El archivo parece estar vacío.");
          setIsProcessingFile(false);
          return;
        }

        const parsedData: ParsedRow[] = [];
        // Skip header row if first elements look like titles, or process all
        let startRowIdx = 0;
        const firstRow = rawData[0];
        if (firstRow && firstRow[0] && String(firstRow[0]).toLowerCase().includes("nombre")) {
          startRowIdx = 1;
        }

        for (let i = startRowIdx; i < rawData.length; i++) {
          const row = rawData[i];
          if (!row || row.length === 0) continue;

          const name = String(row[0] || "").trim();
          const note = String(row[1] || row.slice(1).filter(Boolean).join(", ") || "").trim();

          if (!name && !note) continue;

          const { contact, type } = findBestContactMatch(name, contacts);

          parsedData.push({
            importedName: name,
            importedNote: note,
            matchedContactId: contact ? contact.id : "create_new",
            matchType: type
          });
        }

        if (parsedData.length === 0) {
          setAlertMsg("No se encontraron registros de clientes.");
        } else {
          setParsedRows(parsedData);
          setStep("validation");
        }
      } catch (err) {
        console.error(err);
        setAlertMsg("Ocurrió un error al procesar el archivo Excel.");
      } finally {
        setIsProcessingFile(false);
      }
    };

    reader.readAsBinaryString(file);
  };

  const handleMatchChange = (index: number, contactId: string) => {
    setParsedRows(prev => {
      const copy = [...prev];
      const match = contacts.find(c => c.id === contactId);
      copy[index] = {
        ...copy[index],
        matchedContactId: contactId,
        matchType: match 
          ? (match.name.toLowerCase().trim() === copy[index].importedName.toLowerCase().trim() ? "exact" : "suggested") 
          : "none"
      };
      return copy;
    });
  };

  const handleSaveBulkComments = async () => {
    setStep("saving");
    
    // Add updates sequentially
    let appliedCount = 0;
    for (const row of parsedRows) {
      if (row.matchedContactId === "none" || !row.importedNote.trim()) continue;

      if (row.matchedContactId === "create_new") {
        if (onAddContact) {
          const newNote: ContactNote = {
            id: Math.random().toString(36).substr(2, 9),
            text: row.importedNote,
            timestamp: new Date().toLocaleString(),
            author: currentUser?.name || "Importación Masiva"
          };
          const newContact: Contact = {
            id: Math.random().toString(36).substr(2, 9),
            name: row.importedName || "Sin Nombre",
            phone: "",
            email: "",
            stage: "Lead",
            clientType: "Comprador",
            createdAt: new Date().toISOString(),
            lastContact: new Date().toISOString(),
            limitDate: "",
            nextContact: "",
            origin: "Importación Masiva",
            frequency: "Mensual",
            wants: "",
            property: "",
            role: "Lead",
            resources: "",
            rating: "C",
            cafe: false,
            pre: false,
            acm: false,
            captacion: false,
            cierre: false,
            notes: [newNote],
          };
          onAddContact(newContact);
          appliedCount++;
        }
        continue;
      }

      const targetContact = contacts.find(c => c.id === row.matchedContactId);
      if (!targetContact) continue;

      const newNote: ContactNote = {
        id: Math.random().toString(36).substr(2, 9),
        text: row.importedNote,
        timestamp: new Date().toLocaleString(),
        author: currentUser?.name || "Importación Masiva"
      };

      const updatedContact: Contact = {
        ...targetContact,
        notes: [newNote, ...(targetContact.notes || [])]
      };

      onUpdateContact(updatedContact, true);
      appliedCount++;
    }

    if (appliedCount > 0 && onNotifyBulkNotes) {
      onNotifyBulkNotes(appliedCount);
    }

    // Brief timeout for visual confirmation
    setTimeout(() => {
      toast.success(`¡Se agregaron con éxito ${appliedCount} comentarios de manera masiva!`);
      onClose();
    }, 1000);
  };

  // Helper stats
  const exactMatches = parsedRows.filter(r => r.matchType === "exact").length;
  const suggestedMatches = parsedRows.filter(r => r.matchType === "suggested").length;
  const unmatched = parsedRows.filter(r => r.matchedContactId === "none").length;

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center p-2.5 sm:p-6 bg-[#0F172A]/80 backdrop-blur-xl"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-3xl md:rounded-[40px] shadow-2xl w-full max-h-[92dvh] md:max-w-4xl p-4 sm:p-6 md:p-10 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4 sm:mb-6 shrink-0">
          <div className="min-w-0">
            <span className="text-[10px] bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full font-black uppercase tracking-widest leading-none mb-2 inline-block">
              Historial de Comentarios
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter leading-tight">
              Agregar Comentarios en Masa (CRM)
            </h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
              Asocia novedades a clientes desde planillas de Excel
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2.5 sm:p-3 bg-slate-100 hover:bg-slate-200 rounded-2xl text-slate-500 transition-colors shrink-0"
          >
            <XIcon size={20} />
          </button>
        </div>

        {alertMsg && (
          <div className="mb-4 p-4 bg-rose-50 border border-rose-100 text-rose-700 rounded-2xl flex items-center gap-3 text-xs font-bold leading-relaxed">
            <AlertTriangle size={18} className="shrink-0 text-rose-500" />
            <span>{alertMsg}</span>
          </div>
        )}

        {/* Step 1: Input Data */}
        {step === "input" && (
          <div className="flex-1 overflow-y-auto overscroll-contain space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="p-8 border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-[32px] flex flex-col items-center justify-center gap-4 bg-slate-50/50 hover:bg-indigo-50/20 transition-all group relative h-48 cursor-pointer">
                  <input
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    onChange={handleFileUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    disabled={isProcessingFile}
                  />
                  <div className="w-14 h-14 bg-white rounded-2xl shadow-sm flex items-center justify-center text-indigo-600 group-hover:scale-110 transition-transform">
                    {isProcessingFile ? (
                      <Loader2 size={24} className="animate-spin" />
                    ) : (
                      <Table2 size={24} />
                    )}
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-black text-[#0F172A] uppercase italic">
                      Cargar Planilla Excel / CSV
                    </p>
                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                      El primer campo debe ser Nombre, el segundo la nota/comentario.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="bg-slate-50 p-6 rounded-[32px] border border-slate-200/60 text-xs text-slate-600 space-y-3 h-full flex flex-col justify-center">
                  <h4 className="font-black text-slate-700 uppercase tracking-wider flex items-center gap-2">
                    <Info size={14} className="text-indigo-600" /> Guía de Estructura Excel
                  </h4>
                  <p className="leading-relaxed">
                    Si preparas tu excel, asegúrate de que tenga 2 columnas:
                  </p>
                  <div className="grid grid-cols-2 gap-4 bg-white p-3 rounded-xl border border-slate-100 font-mono text-[9px] font-bold text-slate-500 uppercase text-center">
                    <div>Columna A (Nombre)</div>
                    <div>Columna B (Comentario / Nota)</div>
                  </div>
                  <p className="text-[10px] italic text-slate-400 leading-normal">
                    *El sistema buscará automáticamente qué cliente corresponde en tu CRM para que tú lo confirmes.
                  </p>
                  
                  <button 
                    onClick={async () => {
                      const { utils, writeFile } = await import("xlsx");
                      const ws = utils.aoa_to_sheet([["Nombre", "Comentario / Nota"], ["Ejemplo Cliente 1", "Este es un comentario de prueba"], ["Ejemplo Cliente 2", "Agendó visita"]]);
                      const wb = utils.book_new();
                      utils.book_append_sheet(wb, ws, "Importacion");
                      writeFile(wb, "Modelo_Importacion_Comentarios.xlsx");
                    }}
                    className="mt-4 flex items-center justify-center gap-2 w-full py-2.5 bg-white border border-indigo-200 text-indigo-600 rounded-xl font-bold uppercase text-[10px] tracking-widest hover:bg-indigo-50 transition-colors"
                  >
                    <Download size={14} /> Descargar Modelo de Excel
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col md:flex-row gap-4 mt-6 shrink-0 justify-end">
              <button
                onClick={onClose}
                className="px-8 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl font-black uppercase text-xs tracking-widest"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Validation Panel */}
        {step === "validation" && (
          <div className="flex-1 flex flex-col min-h-0 space-y-4">
            {/* Stat Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 shrink-0 bg-slate-50 p-3 sm:p-4 rounded-2xl sm:rounded-[24px] border border-slate-100">
              <div className="text-center">
                <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest leading-none mb-1">Match Exacto</p>
                <p className="text-lg sm:text-xl font-black text-emerald-600 italic tracking-tighter">{exactMatches} de {parsedRows.length}</p>
              </div>
              <div className="text-center sm:border-x border-slate-200 py-2 sm:py-0 border-y sm:border-y-0">
                <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest leading-none mb-1">Sugerido</p>
                <p className="text-lg sm:text-xl font-black text-amber-600 italic tracking-tighter">{suggestedMatches} de {parsedRows.length}</p>
              </div>
              <div className="text-center">
                <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest leading-none mb-1">Sin Match / Omitidos</p>
                <p className="text-lg sm:text-xl font-black text-rose-600 italic tracking-tighter">{unmatched} omitidos</p>
              </div>
            </div>

            {/* Verification Table */}
            <div className="flex-1 overflow-auto border border-slate-100 rounded-2xl sm:rounded-3xl custom-scrollbar overscroll-contain">
              <table className="w-full min-w-[600px] text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 sticky top-0 backdrop-blur-md z-10 border-b border-slate-100 text-[10px] font-black uppercase tracking-widest text-[#0F172A] italic">
                    <th className="p-4 w-12 text-center text-slate-450">Fila</th>
                    <th className="p-4 w-44">Cliente Planilla</th>
                    <th className="p-4 w-60">Buscar o Asociar CRM</th>
                    <th className="p-4">Nota / Comentario Historial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedRows.map((row, idx) => {
                    const rowFilterText = rowFilters[idx] || "";
                    
                    // Filter matching dropdown options dynamically inside this specific row row!
                    const filteredContacts = contacts.filter(c => 
                      c.name.toLowerCase().includes(rowFilterText.toLowerCase()) ||
                      c.phone?.includes(rowFilterText) ||
                      c.email?.toLowerCase().includes(rowFilterText.toLowerCase())
                    );

                    let badgeColor = "bg-rose-50 text-rose-750 border-rose-100";
                    let badgeLabel = "Sin Coincidencia";
                    if (row.matchType === "exact") {
                      badgeColor = "bg-emerald-50 text-emerald-750 border-emerald-100";
                      badgeLabel = "Exacto 🟢";
                    } else if (row.matchType === "suggested") {
                      badgeColor = "bg-amber-50 text-amber-700 border-amber-100";
                      badgeLabel = "Sugerido 🟡";
                    }
                    if (row.matchedContactId === "none") {
                      badgeColor = "bg-slate-50 text-slate-500 border-slate-200";
                      badgeLabel = "Omitir fila ⚪";
                    } else if (row.matchedContactId === "create_new") {
                      badgeColor = "bg-blue-50 text-blue-700 border-blue-100";
                      badgeLabel = "Crear Nuevo 🔵";
                    }

                    return (
                      <tr key={idx} className={`text-xs hover:bg-slate-50/40 transition-colors ${row.matchedContactId === "none" ? "opacity-60 bg-slate-50/20" : ""}`}>
                        <td className="p-4 text-center font-bold text-slate-400">{idx + 1}</td>
                        <td className="p-4">
                          <p className="font-bold text-[#1E293B]">{row.importedName || "(Vacio)"}</p>
                          <span className={`inline-block text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 mt-1 border rounded-md ${badgeColor}`}>
                            {badgeLabel}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="space-y-1.5 max-w-xs">
                            <input
                              type="text"
                              value={rowFilters[idx] || ""}
                              onChange={(e) => setRowFilters({ ...rowFilters, [idx]: e.target.value })}
                              placeholder="Filtrar clientes..."
                              className="w-full px-2.5 py-1 text-[11px] border border-slate-200 rounded-lg focus:border-indigo-400 focus:outline-none"
                            />
                            <select
                              value={row.matchedContactId}
                              onChange={(e) => handleMatchChange(idx, e.target.value)}
                              className="w-full px-2 py-1.5 text-[11px] border border-slate-200 font-bold tracking-tight rounded-lg text-slate-800 bg-white"
                            >
                              <option value="none">⚠️ Omitir registro (No asociar)</option>
                              <option value="create_new">➕ Crear nuevo contacto</option>
                              {filteredContacts.map(c => (
                                <option key={c.id} value={c.id}>
                                  {c.name} {c.origin ? `[${c.origin}]` : ""}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="p-4 text-slate-600 font-medium break-words leading-relaxed max-w-sm">
                          {row.importedNote || <span className="text-rose-400 italic">(Nota vacía)</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Back & Confirm Action Panel */}
            <div className="flex flex-col md:flex-row gap-3 sm:gap-4 mt-4 sm:mt-6 shrink-0 justify-between items-stretch md:items-center bg-slate-50 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-100">
              <button
                onClick={() => setStep("input")}
                className="w-full md:w-auto px-5 py-3 border border-slate-300 text-slate-600 rounded-2xl font-black uppercase text-[10px] tracking-widest bg-white hover:bg-slate-50"
              >
                ← Volver y Editar
              </button>

              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 w-full md:w-auto">
                <button
                  onClick={onClose}
                  className="w-full sm:w-auto px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl font-black uppercase text-[10px] tracking-widest text-center"
                >
                  Cancelar Todo
                </button>
                <button
                  onClick={handleSaveBulkComments}
                  className="w-full sm:w-auto px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-xl shadow-indigo-200 transition-all hover:scale-105 text-center flex items-center justify-center gap-2"
                >
                  <CheckCircle2 size={14} /> Confirmar {parsedRows.filter(r => r.matchedContactId !== "none").length} Comentarios
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Saving Loader */}
        {step === "saving" && (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-6">
            <Loader2 size={64} className="animate-spin text-indigo-600" />
            <div className="text-center">
              <h4 className="text-lg font-black text-[#0F172A] italic uppercase tracking-tighter">
                Procesando Comentarios Masivos
              </h4>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
                Guardando notas en las fichas de los clientes...
              </p>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
