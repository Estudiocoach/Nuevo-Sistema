const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const emptyState = `
      <div className="flex items-center justify-between">
`;

const newEmptyState = `
      {clientId === 'all' || !clientId ? (
        <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-3xl p-12 text-center flex flex-col items-center">
          <Calendar className="text-slate-300 mb-4" size={48} />
          <h3 className="text-xl font-black text-[#0F172A] mb-2 uppercase tracking-tighter">Selecciona una marca</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            La planificación de contenidos se gestiona por cliente. Selecciona una cuenta específica para crear o ver sus planificaciones.
          </p>
        </div>
      ) : (
        <>
      <div className="flex items-center justify-between">
`;

code = code.replace(emptyState, newEmptyState);

// close the fragment before the modal
code = code.replace(
  "      {/* Create Modal */}",
  "        </>\n      )}\n      {/* Create Modal */}"
);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
