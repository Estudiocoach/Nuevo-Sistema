const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');
code = code.replace(
  "await addDoc(collection(db, 'content_plans'), newPlan);",
  "console.log('Guardando plan:', newPlan);\n      await addDoc(collection(db, 'content_plans'), newPlan);"
);
code = code.replace(
  "await updateDoc(doc(db, 'content_plans', selectedPlan.id), {",
  "console.log('Actualizando plan:', selectedPlan.id, planName, selectedContentIds);\n      await updateDoc(doc(db, 'content_plans', selectedPlan.id), {"
);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
