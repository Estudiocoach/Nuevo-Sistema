import fs from 'fs';

let content = fs.readFileSync('src/components/AdsModule.tsx', 'utf-8');

// Replace useEffect
const useEffOld = `  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'adCampaigns'), (snapshot) => {
      const camps: AdCampaign[] = [];
      snapshot.forEach((doc) => {
        camps.push(doc.data() as AdCampaign);
      });
      // Filter by activeClientId if needed, or we can filter in the render
      setCampaigns(camps);
    });
    return () => unsubscribe();
  }, []);`;

const useEffNew = `  useEffect(() => {
    const localData = localStorage.getItem('adCampaignsLocal');
    let localCamps: AdCampaign[] = [];
    if (localData) {
        try {
            localCamps = JSON.parse(localData);
        } catch (e) {}
    }
    
    setCampaigns(localCamps);

    // Sube informes locales previos a Firestore uno por uno (estáticos)
    localCamps.forEach(camp => {
        setDoc(doc(db, 'adCampaigns', camp.id), camp, { merge: true }).catch(console.error);
    });

    const unsubscribe = onSnapshot(collection(db, 'adCampaigns'), (snapshot) => {
      const camps: AdCampaign[] = [];
      snapshot.forEach((doc) => {
        camps.push(doc.data() as AdCampaign);
      });
      // Fusiona y actualiza storage local
      setCampaigns(camps);
      localStorage.setItem('adCampaignsLocal', JSON.stringify(camps));
    });
    return () => unsubscribe();
  }, []);`;

content = content.replace(useEffOld, useEffNew);

const onUpdateOld = `               onUpdate={async (c) => {
                   await setDoc(doc(db, 'adCampaigns', c.id), c);
                   setSelectedCampaign(c);
               }}`;

const onUpdateNew = `               onUpdate={async (c) => {
                   setCampaigns(prev => {
                       const updated = prev.map(camp => camp.id === c.id ? c : camp);
                       localStorage.setItem('adCampaignsLocal', JSON.stringify(updated));
                       return updated;
                   });
                   await setDoc(doc(db, 'adCampaigns', c.id), c, { merge: true });
                   setSelectedCampaign(c);
               }}`;

content = content.replace(onUpdateOld, onUpdateNew);

const onSubmitOld = `            onSubmit={async (newCamp) => {
                await setDoc(doc(db, 'adCampaigns', newCamp.id), newCamp);
                setIsCreating(false);
            }}`;

const onSubmitNew = `            onSubmit={async (newCamp) => {
                setCampaigns(prev => {
                    const updated = [...prev, newCamp];
                    localStorage.setItem('adCampaignsLocal', JSON.stringify(updated));
                    return updated;
                });
                await setDoc(doc(db, 'adCampaigns', newCamp.id), newCamp, { merge: true });
                setIsCreating(false);
            }}`;

content = content.replace(onSubmitOld, onSubmitNew);

fs.writeFileSync('src/components/AdsModule.tsx', content, 'utf-8');
