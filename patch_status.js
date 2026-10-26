const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldUpdate = `  const handleUpdate = async () => {
    if (!selectedPlan) return;
    try {
      console.log('Actualizando plan local:', selectedPlan.id, planName, selectedContentIds);
      
      const updatedPlan = { ...selectedPlan, name: planName, contentIds: selectedContentIds };
      const updatedPlans = plans.map(p => p.id === selectedPlan.id ? updatedPlan : p);
      saveLocalPlans(updatedPlans);
      
      toast.success('Planificación actualizada');
      setIsEditing(false);
      setSelectedPlan(updatedPlan);
    } catch (e: any) {
      toast.error(\`Error local: \${e.message || 'Error al actualizar'}\`); console.error(e);
    }
  };`;

const newUpdate = oldUpdate + `

  const handleUpdateStatus = async (status: 'Pendiente' | 'En proceso' | 'Completado') => {
    if (!selectedPlan) return;
    try {
      const updatedPlan = { ...selectedPlan, status };
      const updatedPlans = plans.map(p => p.id === selectedPlan.id ? updatedPlan : p);
      saveLocalPlans(updatedPlans);
      setSelectedPlan(updatedPlan);
      toast.success(\`Planificación marcada como: \${status}\`);
    } catch (e: any) {
      toast.error('Error al actualizar estado');
    }
  };
`;

code = code.replace(oldUpdate, newUpdate);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
