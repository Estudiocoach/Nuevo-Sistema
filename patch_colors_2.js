const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldHardcoded2 = `<span className={\`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full \${content.status === 'Crudo' ? 'bg-orange-100 text-orange-600' : content.status === 'En Edición' ? 'bg-yellow-100 text-yellow-600' : 'bg-emerald-100 text-emerald-600'}\`}>`;
const newHardcoded2 = `<span className={\`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full \${getStatusColor(content.status)}\`}>`;
code = code.replace(oldHardcoded2, newHardcoded2);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
