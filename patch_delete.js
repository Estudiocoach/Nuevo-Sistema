const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldDelete = `  const handleDelete = async (id: string) => {
    if (!confirm('¿Estás seguro de borrar esta planificación?')) return;
    try {
      await deleteDoc(doc(db, 'content_plans', id));
      toast.success('Eliminado');
    } catch (e: any) {
      toast.error('Error al eliminar');
    }
  };`;

const newDelete = `  const handleDelete = async (id: string) => {
    if (!confirm('¿Estás seguro de borrar esta planificación?')) return;
    try {
      const updatedPlans = plans.filter(p => p.id !== id);
      saveLocalPlans(updatedPlans);
      toast.success('Planificación eliminada');
    } catch (e: any) {
      toast.error('Error al eliminar');
    }
  };`;

code = code.replace(oldDelete, newDelete);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
