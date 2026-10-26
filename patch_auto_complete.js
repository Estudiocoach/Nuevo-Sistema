const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const anchor = `  // Extract all eligible content ("Crudo" and "En Edición") from campaigns
  const eligibleContents = useMemo(() => {
    return allContents.filter(c => c.status !== 'Publicado' && c.status !== 'Hecho');
  }, [allContents]);`;

const newCode = anchor + `

  // Auto-complete plan if all its contents are "Hecho" or "Publicado"
  useEffect(() => {
    if (plans.length === 0) return;
    
    let updated = false;
    const newPlans = plans.map(plan => {
      if (plan.status !== 'Completado' && plan.contentIds.length > 0) {
        const planContents = allContents.filter(c => plan.contentIds.includes(c.id));
        if (planContents.length === plan.contentIds.length && planContents.every(c => c.status === 'Hecho' || c.status === 'Publicado')) {
          updated = true;
          return { ...plan, status: 'Completado' as const };
        }
      }
      return plan;
    });

    if (updated) {
      saveLocalPlans(newPlans);
      // Also update selectedPlan if it's currently open
      if (selectedPlan && newPlans.find(p => p.id === selectedPlan.id)?.status === 'Completado') {
        setSelectedPlan(newPlans.find(p => p.id === selectedPlan.id) || null);
      }
    }
  }, [allContents, plans]);
`;

code = code.replace(anchor, newCode);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
