const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldImport = `import { Campaign, CalendarContent, ContentPlan } from '../types';`;
const newImport = `import { Campaign, CalendarContent, ContentPlan } from '../types';\nimport { getStatusColor } from '../lib/statusStyles';`;
code = code.replace(oldImport, newImport);

// Replace hardcoded colors in renderContentList
const oldHardcoded1 = `<span className={\`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full \${content.status === 'Crudo' ? 'bg-orange-100 text-orange-600' : content.status === 'En Edición' ? 'bg-yellow-100 text-yellow-600' : 'bg-green-100 text-green-600'}\`}>`;
const newHardcoded1 = `<span className={\`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full \${getStatusColor(content.status)}\`}>`;
code = code.replaceAll(oldHardcoded1, newHardcoded1);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
