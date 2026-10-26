const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldFooter = `                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={handleExport}
                        className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 px-4 py-2.5 rounded-xl font-bold transition-all"
                      >
                        <Download size={16} />
                        Exportar
                      </button>
                    </div>
                    <button 
                      onClick={() => setIsEditing(true)}
                      className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-slate-900/20"
                    >
                      <Edit2 size={16} />
                      Editar
                    </button>
                  </>
                )}`;

const newFooter = `                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => handleUpdateStatus('En proceso')}
                        className={\`flex items-center gap-2 \${selectedPlan.status === 'En proceso' ? 'bg-yellow-100 text-yellow-700 ring-2 ring-yellow-400' : 'bg-yellow-50 hover:bg-yellow-100 text-yellow-600'} px-4 py-2.5 rounded-xl font-bold transition-all\`}
                      >
                        En proceso
                      </button>
                      <button 
                        onClick={() => handleUpdateStatus('Completado')}
                        className={\`flex items-center gap-2 \${selectedPlan.status === 'Completado' ? 'bg-green-100 text-green-700 ring-2 ring-green-400' : 'bg-green-50 hover:bg-green-100 text-green-600'} px-4 py-2.5 rounded-xl font-bold transition-all\`}
                      >
                        Completado
                      </button>
                      <button 
                        onClick={handleExport}
                        className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 px-4 py-2.5 rounded-xl font-bold transition-all ml-2"
                      >
                        <Download size={16} />
                        Exportar
                      </button>
                    </div>
                    <button 
                      onClick={() => setIsEditing(true)}
                      className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-slate-900/20"
                    >
                      <Edit2 size={16} />
                      Editar
                    </button>
                  </>
                )}`;

code = code.replace(oldFooter, newFooter);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
