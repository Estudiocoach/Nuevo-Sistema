const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

code = code.replace(
  "const { doc, setDoc } = require('firebase/firestore');",
  "// ya importados arriba\n        const { setDoc } = await import('firebase/firestore');"
);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
