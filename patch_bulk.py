import re

with open('src/components/BulkCommentsModal.tsx', 'r') as f:
    content = f.read()

# Add Download icon
content = content.replace("  Calendar\n} from \"lucide-react\";", "  Calendar,\n  Download\n} from \"lucide-react\";")

# Remove pastedText state
content = re.sub(r'  const \[pastedText, setPastedText\] = useState\(""\);\n', '', content)

# Remove pastedText clearing
content = re.sub(r'      setPastedText\(""\);\n', '', content)

# Remove handleProcessPastedText function completely
pattern = re.compile(r'  // Process manual copy-paste.*?  // Process Excel/CSV File Upload', re.DOTALL)
content = pattern.sub('  // Process Excel/CSV File Upload', content)

# Find the step 1 render block
step_1_pattern = re.compile(r'\{\/\* Step 1: Input Data \*\/}.*?\{\/\* Step 2: Validation Panel \*\/\}', re.DOTALL)

step_1_replacement = """{/* Step 1: Input Data */}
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

        {/* Step 2: Validation Panel */}"""

content = step_1_pattern.sub(step_1_replacement, content)

with open('src/components/BulkCommentsModal.tsx', 'w') as f:
    f.write(content)

