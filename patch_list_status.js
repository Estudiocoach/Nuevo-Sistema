const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldList = `                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    {new Date(plan.createdAt).toLocaleDateString()}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                    {plan.contentIds.length} Contenidos
                  </span>
                </div>`;

const newList = `                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    {new Date(plan.createdAt).toLocaleDateString()}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                    {plan.contentIds.length} Contenidos
                  </span>
                  {plan.status && (
                    <>
                      <span className="text-slate-300">•</span>
                      <span className={\`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full \${plan.status === 'En proceso' ? 'bg-yellow-100 text-yellow-600' : plan.status === 'Completado' ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-600'}\`}>
                        {plan.status}
                      </span>
                    </>
                  )}
                </div>`;

code = code.replace(oldList, newList);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
