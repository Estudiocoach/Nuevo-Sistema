const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

code = code.replace(
  "return allContents.filter(c => c.status === 'Crudo' || c.status === 'En Edición');",
  "return allContents.filter(c => c.status !== 'Publicado' && c.status !== 'Hecho');"
);

// update the text saying "en edición o crudo"
code = code.replace(
  "Crea tu primera planificación seleccionando contenido en edición o crudo.",
  "Crea tu primera planificación seleccionando el contenido disponible para la cuenta."
);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
