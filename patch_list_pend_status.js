const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldList = `{plan.status && (
                    <>
                      <span className="text-slate-300">•</span>
                      <span className={\`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full \${plan.status === 'En proceso' ? 'bg-yellow-100 text-yellow-600' : plan.status === 'Completado' ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-600'}\`}>
                        {plan.status}
                      </span>
                    </>
                  )}`;

const newList = `{
                    <>
                      <span className="text-slate-300">•</span>
                      <span className={\`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full \${plan.status === 'En proceso' ? 'bg-yellow-100 text-yellow-600' : plan.status === 'Completado' ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-600'}\`}>
                        {plan.status || 'Pendiente'}
                      </span>
                    </>
                  }`;

code = code.replace(oldList, newList);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
