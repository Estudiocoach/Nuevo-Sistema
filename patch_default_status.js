const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldCreate = `      const newPlan: ContentPlan = {
        id: 'plan_' + Date.now() + Math.random().toString(36).substr(2, 9),
        clientId,
        name: planName,
        createdAt: new Date().toISOString(),
        contentIds: selectedContentIds
      };`;

const newCreate = `      const newPlan: ContentPlan = {
        id: 'plan_' + Date.now() + Math.random().toString(36).substr(2, 9),
        clientId,
        name: planName,
        createdAt: new Date().toISOString(),
        contentIds: selectedContentIds,
        status: 'Pendiente'
      };`;

code = code.replace(oldCreate, newCreate);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
