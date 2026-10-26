const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

// 1. Update Props
const oldProps = `interface Props {
  clientId: string;
  campaigns: Campaign[];
}

export const ContentPlanningModule: React.FC<Props> = ({ clientId, campaigns }) => {`;

const newProps = `interface Props {
  clientId: string;
  campaigns: Campaign[];
  isAdmin?: boolean;
  clients?: any[];
}

export const ContentPlanningModule: React.FC<Props> = ({ clientId, campaigns, isAdmin = false, clients = [] }) => {
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [allProcessPlans, setAllProcessPlans] = useState<(ContentPlan & { clientName: string })[]>([]);`;

code = code.replace(oldProps, newProps);

// 2. Add handleOpenAdminModal
const oldLoadLocal = `  // Load from local storage
  const loadLocalPlans = () => {`;

const newLoadLocal = `  const handleOpenAdminModal = () => {
    if (!clients) return;
    const allFound: (ContentPlan & { clientName: string })[] = [];
    clients.forEach(client => {
      const data = localStorage.getItem(\`ais_content_plans_\${client.id}\`);
      if (data) {
        try {
          const parsed = JSON.parse(data) as ContentPlan[];
          parsed.forEach(p => {
            if (p.status === 'En proceso') {
              allFound.push({ ...p, clientName: client.name });
            }
          });
        } catch(e) {}
      }
    });
    setAllProcessPlans(allFound.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    setIsAdminModalOpen(true);
  };

  const handleExportAdminPlans = () => {
    if (allProcessPlans.length === 0) {
      toast.error('No hay planificaciones en proceso');
      return;
    }
    
    let csv = 'Cliente,Planificacion,Fecha,Estado,Contenidos\\n';
    allProcessPlans.forEach(plan => {
      csv += \`"\${plan.clientName}","\${plan.name}","\${new Date(plan.createdAt).toLocaleDateString()}","\${plan.status}","\${plan.contentIds.length}"\\n\`;
    });
    
    const blob = new Blob(['\\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'Planificaciones_En_Proceso.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Load from local storage
  const loadLocalPlans = () => {`;

code = code.replace(oldLoadLocal, newLoadLocal);

// 3. Update the view to include the admin button
const oldViewBtn = `      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black text-[#0F172A] uppercase tracking-tight italic">Planificación de Contenido</h2>
          <p className="text-sm text-slate-500 mt-1">Crea y gestiona tus planificaciones semanales</p>
        </div>
        <button 
          onClick={() => {`;

const newViewBtn = `      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-[#0F172A] uppercase tracking-tight italic">Planificación de Contenido</h2>
          <p className="text-sm text-slate-500 mt-1">Crea y gestiona tus planificaciones semanales</p>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <button 
              onClick={handleOpenAdminModal}
              className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-slate-900/20"
            >
              <Eye size={18} />
              En Proceso (Global)
            </button>
          )}
        <button 
          onClick={() => {`;

code = code.replace(oldViewBtn, newViewBtn);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
