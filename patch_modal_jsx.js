const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const endOfFile = `      </AnimatePresence>
    </div>
  );
};`;

const newEndOfFile = `
        {/* Admin Process Plans Modal */}
        {isAdminModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-4">
                  <h3 className="text-xl font-black text-[#0F172A] uppercase italic tracking-tight">
                    Planificaciones Globales (En Proceso)
                  </h3>
                  <span className="text-[10px] font-black uppercase tracking-widest text-blue-600 bg-blue-100 px-3 py-1 rounded-full border border-blue-200">
                    {allProcessPlans.length} En total
                  </span>
                </div>
                <button onClick={() => setIsAdminModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-2 bg-white rounded-full shadow-sm">
                  <X size={20} />
                </button>
              </div>
              
              <div className="p-6 flex-1 overflow-auto bg-slate-50/30">
                {allProcessPlans.length === 0 ? (
                  <div className="text-center py-12 text-slate-500">
                    <Calendar className="mx-auto h-12 w-12 text-slate-300 mb-3" />
                    <p className="font-medium text-slate-600">No hay planificaciones en proceso en este momento.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {allProcessPlans.map(plan => (
                      <div key={plan.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-black text-blue-600 uppercase tracking-widest">{plan.clientName}</span>
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                              {new Date(plan.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <h4 className="font-bold text-slate-800 text-sm mb-3">{plan.name}</h4>
                        </div>
                        <div className="flex items-center justify-between mt-2 pt-3 border-t border-slate-100">
                          <span className="text-xs font-medium text-slate-500">
                            {plan.contentIds.length} Contenidos
                          </span>
                          <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-600">
                            En proceso
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
              <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-end">
                <button 
                  onClick={handleExportAdminPlans}
                  disabled={allProcessPlans.length === 0}
                  className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 px-6 py-2.5 rounded-xl font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download size={16} />
                  Exportar Listado Completo
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};`;

code = code.replace(endOfFile, newEndOfFile);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
