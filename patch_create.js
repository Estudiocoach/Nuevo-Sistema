const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldCreate = `
    try {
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
    }
`;

const newCreate = `
    try {
      const newPlan: Omit<ContentPlan, 'id'> = {
        clientId: clientId || 'unknown',
        name: planName || 'Planificación Semanal',
        createdAt: new Date().toISOString(),
        contentIds: selectedContentIds || []
      };
      console.log('Guardando plan:', newPlan);
      
      // Intentar addDoc normal
      await addDoc(collection(db, 'content_plans'), newPlan);
      
      toast.success('Planificación creada');
      setIsCreateModalOpen(false);
      setSelectedContentIds([]);
      setPlanName('Planificación Semanal');
    } catch (e: any) {
      console.error('AddDoc failed:', e);
      try {
        // Fallback a setDoc por si hay algun problema de coleccion
        const { doc, setDoc } = require('firebase/firestore');
        const planId = 'plan_' + Date.now() + Math.random().toString(36).substr(2, 9);
        await setDoc(doc(db, 'content_plans', planId), { ...newPlan, id: planId });
        toast.success('Planificación creada (Fallback)');
        setIsCreateModalOpen(false);
        setSelectedContentIds([]);
        setPlanName('Planificación Semanal');
      } catch (fallbackError: any) {
        toast.error(\`Error definitivo: \${fallbackError.message || 'Error al guardar'}\`);
        console.error('Fallback failed:', fallbackError);
      }
    }
`;

code = code.replace(oldCreate, newCreate);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
