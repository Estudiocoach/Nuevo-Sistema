const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

// Replace Firebase imports
code = code.replace(
  "import { collection, onSnapshot, addDoc, deleteDoc, doc, updateDoc, query, where, setDoc } from 'firebase/firestore';",
  ""
);
code = code.replace(
  "import { db } from '../services/firebase';",
  ""
);

// Replace useEffect
const oldUseEffect = `  useEffect(() => {
    if (!clientId) return;
    const q = query(collection(db, 'content_plans'), where('clientId', '==', clientId));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs
        .map(d => ({ id: d.id, ...d.data() } as ContentPlan));
      setPlans(data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    }, (err) => {
      console.error('Error fetching content_plans:', err);
    });
    return () => unsub();
  }, [clientId]);`;

const newUseEffect = `  // Load from local storage
  const loadLocalPlans = () => {
    if (!clientId || clientId === 'all') {
      setPlans([]);
      return;
    }
    const data = localStorage.getItem(\`ais_content_plans_\${clientId}\`);
    if (data) {
      try {
        const parsed = JSON.parse(data);
        setPlans(parsed.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      } catch(e) {
        setPlans([]);
      }
    } else {
      setPlans([]);
    }
  };

  useEffect(() => {
    loadLocalPlans();
  }, [clientId]);
  
  const saveLocalPlans = (newPlans: ContentPlan[]) => {
    localStorage.setItem(\`ais_content_plans_\${clientId}\`, JSON.stringify(newPlans));
    setPlans(newPlans.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
  };`;

code = code.replace(oldUseEffect, newUseEffect);

// Replace handleCreate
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

const newCreate = `    try {
      const newPlan: ContentPlan = {
        id: 'plan_' + Date.now() + Math.random().toString(36).substr(2, 9),
        clientId,
        name: planName,
        createdAt: new Date().toISOString(),
        contentIds: selectedContentIds
      };
      console.log('Guardando plan local:', newPlan);
      saveLocalPlans([...plans, newPlan]);
      toast.success('Planificación guardada localmente');
      setIsCreateModalOpen(false);
      setSelectedContentIds([]);
      setPlanName('Planificación Semanal');
    } catch (e: any) {
      toast.error(\`Error local: \${e.message || 'Error al crear la planificación'}\`); console.error(e);
    }`;

code = code.replace(oldCreate, newCreate);

// Replace handleUpdate
const oldUpdate = `    try {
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

const newUpdate = `    try {
      console.log('Actualizando plan local:', selectedPlan.id, planName, selectedContentIds);
      
      const updatedPlan = { ...selectedPlan, name: planName, contentIds: selectedContentIds };
      const updatedPlans = plans.map(p => p.id === selectedPlan.id ? updatedPlan : p);
      saveLocalPlans(updatedPlans);
      
      toast.success('Planificación actualizada');
      setIsEditing(false);
      setSelectedPlan(updatedPlan);
    } catch (e: any) {
      toast.error(\`Error local: \${e.message || 'Error al actualizar'}\`); console.error(e);
    }`;

code = code.replace(oldUpdate, newUpdate);

// Replace handleDelete
const oldDelete = `  const handleDelete = async (id: string) => {
    if (!confirm('¿Estás seguro de borrar esta planificación?')) return;
    try {
      await deleteDoc(doc(db, 'content_plans', id));
      toast.success('Planificación eliminada');
      if (selectedPlan?.id === id) {
        setIsViewModalOpen(false);
      }
    } catch (e: any) {
      toast.error(\`Error: \${e.message || 'Error al borrar'}\`); console.error(e);
    }
  };`;

const newDelete = `  const handleDelete = async (id: string) => {
    if (!confirm('¿Estás seguro de borrar esta planificación?')) return;
    try {
      const filteredPlans = plans.filter(p => p.id !== id);
      saveLocalPlans(filteredPlans);
      toast.success('Planificación eliminada localmente');
      if (selectedPlan?.id === id) {
        setIsViewModalOpen(false);
      }
    } catch (e: any) {
      toast.error(\`Error local: \${e.message || 'Error al borrar'}\`); console.error(e);
    }
  };`;

code = code.replace(oldDelete, newDelete);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
