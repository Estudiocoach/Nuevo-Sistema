const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldFooter = `                      <button 
                        onClick={() => handleUpdateStatus('En proceso')}
                        className={\`flex items-center gap-2 \${selectedPlan.status === 'En proceso' ? 'bg-yellow-100 text-yellow-700 ring-2 ring-yellow-400' : 'bg-yellow-50 hover:bg-yellow-100 text-yellow-600'} px-4 py-2.5 rounded-xl font-bold transition-all\`}
                      >
                        En proceso
                      </button>`;

const newFooter = `                      <button 
                        onClick={() => handleUpdateStatus('Pendiente')}
                        className={\`flex items-center gap-2 \${(!selectedPlan.status || selectedPlan.status === 'Pendiente') ? 'bg-slate-200 text-slate-700 ring-2 ring-slate-400' : 'bg-slate-100 hover:bg-slate-200 text-slate-600'} px-4 py-2.5 rounded-xl font-bold transition-all\`}
                      >
                        Pendiente
                      </button>
                      <button 
                        onClick={() => handleUpdateStatus('En proceso')}
                        className={\`flex items-center gap-2 \${selectedPlan.status === 'En proceso' ? 'bg-yellow-100 text-yellow-700 ring-2 ring-yellow-400' : 'bg-yellow-50 hover:bg-yellow-100 text-yellow-600'} px-4 py-2.5 rounded-xl font-bold transition-all\`}
                      >
                        En proceso
                      </button>`;

code = code.replace(oldFooter, newFooter);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
