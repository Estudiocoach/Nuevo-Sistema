const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldUpdate = `    try {
      console.log('Actualizando plan:', selectedPlan.id, planName, selectedContentIds);
      await updateDoc(doc(db, 'content_plans', selectedPlan.id), {
        name: planName,
        contentIds: selectedContentIds
      });
      toast.success('Planificación actualizada');
      setIsEditing(false);
      // Update local state for view mode
      setSelectedPlan({ ...selectedPlan, name: planName, contentIds: selectedContentIds });
    } catch (e: any) {
      toast.error(\`Error: \${e.message || 'Error al actualizar'}\`); console.error(e);
    }`;

const newUpdate = `    try {
      console.log('Actualizando plan:', selectedPlan.id, planName, selectedContentIds);
      try {
        await updateDoc(doc(db, 'content_plans', selectedPlan.id), {
          name: planName,
          contentIds: selectedContentIds
        });
      } catch(e) {
        console.error("updateDoc fallo, intentando setDoc", e);
        await setDoc(doc(db, 'content_plans', selectedPlan.id), {
          ...selectedPlan,
          name: planName,
          contentIds: selectedContentIds
        });
      }
      toast.success('Planificación actualizada');
      setIsEditing(false);
      // Update local state for view mode
      setSelectedPlan({ ...selectedPlan, name: planName, contentIds: selectedContentIds });
    } catch (e: any) {
      toast.error(\`Error: \${e.message || 'Error al actualizar'}\`); console.error(e);
    }`;

code = code.replace(oldUpdate, newUpdate);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
