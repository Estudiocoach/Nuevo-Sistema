const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldCreate = `    try {
      const newPlan: Omit<ContentPlan, 'id'> = {
        clientId,
        name: planName,
        createdAt: new Date().toISOString(),
        contentIds: selectedContentIds
      };
      console.log('Guardando plan:', newPlan);
      await addDoc(collection(db, 'content_plans'), newPlan);
      toast.success('Planificación creada');
      setIsCreateModalOpen(false);
      setSelectedContentIds([]);
      setPlanName('Planificación Semanal');
    } catch (e: any) {
      toast.error(\`Error: \${e.message || 'Error al crear la planificación'}\`); console.error(e);
    }`;

const newCreate = `    try {
      const newPlan: Omit<ContentPlan, 'id'> = {
        clientId,
        name: planName,
        createdAt: new Date().toISOString(),
        contentIds: selectedContentIds
      };
      console.log('Guardando plan:', newPlan);
      await addDoc(collection(db, 'content_plans'), newPlan);
      toast.success('Planificación creada');
      setIsCreateModalOpen(false);
      setSelectedContentIds([]);
      setPlanName('Planificación Semanal');
    } catch (e: any) {
      console.error("Fallo addDoc, intentando fallback", e);
      try {
        const fallbackId = 'plan_' + Date.now();
        await setDoc(doc(db, 'content_plans', fallbackId), {
          clientId,
          name: planName,
          createdAt: new Date().toISOString(),
          contentIds: selectedContentIds,
          id: fallbackId
        });
        toast.success('Planificación creada (Fallback)');
        setIsCreateModalOpen(false);
        setSelectedContentIds([]);
        setPlanName('Planificación Semanal');
      } catch (err2: any) {
        toast.error(\`Error: \${e.message || 'Error al crear la planificación'}\`); console.error(e);
      }
    }`;

code = code.replace(oldCreate, newCreate);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
