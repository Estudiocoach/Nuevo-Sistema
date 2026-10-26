import re

with open('src/components/PropertyModule.tsx', 'r') as f:
    content = f.read()

pattern = r"\{isEditModalOpen && \([\s\S]*?</form>\s*</motion\.div>\s*</div>\s*\)\}"

replacement = """{isEditModalOpen && (
          <div className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setIsEditModalOpen(false)}>
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white md:rounded-[40px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-xl overflow-hidden p-6 md:p-10 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Editar Propiedad</h3>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Actualizar Información del Activo</p>
                </div>
                <button 
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-3 bg-slate-100 text-[#64748B] rounded-2xl"
                >
                  <XIcon size={24} />
                </button>
              </div>
              <form onSubmit={(e) => {
                  e.preventDefault();
                  if (editLocalModel) {
                    onUpdate(editLocalModel);
                  }
                  setIsEditModalOpen(false);
              }} className="space-y-6 flex-1 overflow-y-auto px-1 custom-scrollbar">
                
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Nombre de la Propiedad</label>
                  <input 
                    type="text"
                    value={editLocalModel?.name || ''}
                    onChange={(e) => setEditLocalModel(prev => prev ? { ...prev, name: e.target.value } : null)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-3 text-sm outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Categoría</label>
                  <select
                    value={editLocalModel?.category || 'Tipo B'}
                    onChange={(e) => setEditLocalModel(prev => prev ? { ...prev, category: e.target.value as any } : null)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-3 text-sm outline-none focus:border-[#2563EB]"
                  >
                    <option value="Tipo A+">Tipo A+</option>
                    <option value="Tipo A">Tipo A</option>
                    <option value="Tipo B">Tipo B</option>
                    <option value="Tipo C">Tipo C</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase mb-1 block">Estado</label>
                  <select
                    value={editLocalModel?.status || 'Prelisting'}
                    onChange={(e) => setEditLocalModel(prev => prev ? { ...prev, status: e.target.value as any } : null)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-3 text-sm outline-none focus:border-[#2563EB]"
                  >
                    <option value="Por Ingresar">Por Ingresar</option>
                    <option value="Prelisting">Prelisting</option>
                    <option value="Producido">Producido</option>
                    <option value="Reservado">Reservado</option>
                    <option value="Vendido">Vendido</option>
                    <option value="Fuera de comercialización">Fuera de comercialización</option>
                  </select>
                </div>
                
                <div className="flex gap-4 mt-6">
                  <button type="submit" className="flex-1 py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 active:scale-95">
                    Guardar Cambios
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {documentingChecklist && (
          <div className="fixed inset-0 z-[140] flex items-center justify-center p-0 md:p-6 bg-[#0F172A]/90 backdrop-blur-xl" onClick={() => setDocumentingChecklist(null)}>
            <motion.div 
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white md:rounded-[40px] shadow-2xl w-full h-full md:h-auto md:max-h-[90vh] md:max-w-md overflow-hidden p-6 md:p-10 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-2xl font-black text-[#0F172A] italic uppercase tracking-tighter">Vincular Entregable</h3>
                  <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mt-1 italic">{documentingChecklist}</p>
                </div>
                <button 
                  onClick={() => setDocumentingChecklist(null)}
                  className="p-3 bg-slate-100 text-[#64748B] rounded-2xl"
                >
                  <XIcon size={24} />
                </button>
              </div>
              <form onSubmit={(e) => {
                  e.preventDefault();
                  
                  const isCompleted = docLinkState.trim().length > 0;
                  
                  onUpdate({
                    ...property,
                    checklist: {
                       ...property.checklist,
                       [documentingChecklist as keyof Property['checklist']]: isCompleted
                    },
                    checklistLinks: {
                       ...(property.checklistLinks || {}),
                       [documentingChecklist]: docLinkState
                    }
                  });
                  setDocumentingChecklist(null);
              }} className="space-y-6 flex-1 overflow-y-auto px-1 custom-scrollbar">
                <div className="space-y-3">
                  <label className="block text-[10px] font-black text-[#64748B] uppercase tracking-widest">Enlace del Contenido</label>
                  <input
                    type="url"
                    value={docLinkState}
                    onChange={(e) => setDocLinkState(e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-[#F8FAFC] border-2 border-[#F1F5F9] rounded-2xl px-5 py-4 font-bold text-sm outline-none focus:border-blue-200 transition-all"
                  />
                  <p className="text-[10px] text-slate-400 font-bold mt-2">Al colocar el enlace, la pieza se marcará automáticamente como producida.</p>
                </div>
                <div className="flex gap-4 mt-6">
                  <button type="submit" className="flex-1 py-5 bg-[#0F172A] text-white rounded-[24px] font-black uppercase tracking-widest text-[10px] hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 active:scale-95">
                    Guardar Link
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}"""

content = re.sub(pattern, replacement, content, count=1)

with open('src/components/PropertyModule.tsx', 'w') as f:
    f.write(content)
