import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';

const firebaseConfig = {
  projectId: "gen-lang-client-0987250248",
  appId: "1:379061955055:web:fb18d4d9a3b86c9f2b6e1a",
  apiKey: "AIzaSyD-u705CCRJfqOIZcS-CVF0d-BlOUSDu6c",
  authDomain: "gen-lang-client-0987250248.firebaseapp.com",
  storageBucket: "gen-lang-client-0987250248.firebasestorage.app",
  messagingSenderId: "379061955055"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const run = async () => {
    const snap = await getDocs(collection(db, 'properties'));
    let properties = [];
    snap.forEach(doc => {
        properties.push({ id: doc.id, ...doc.data() });
    });
    
    // Sort by views
    const getPropertyTotal = (p, field) => {
        if (!p.metrics) return 0;
        return Object.values(p.metrics).reduce((sum, m) => {
            return sum + (Number(m[field]) || 0);
        }, 0);
    };

    const sorted = properties.map(p => ({
        name: p.name,
        views: getPropertyTotal(p, 'views')
    })).sort((a, b) => b.views - a.views);

    console.log(sorted);
    process.exit(0);
};

run();
