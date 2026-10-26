const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

code = code.replace(/catch \(e\) \{/g, "catch (e: any) {");

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
