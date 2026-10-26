const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

code = code.replace(
  "import { collection, onSnapshot, addDoc, deleteDoc, doc, updateDoc, query, where } from 'firebase/firestore';",
  "import { collection, onSnapshot, addDoc, deleteDoc, doc, updateDoc, query, where, setDoc } from 'firebase/firestore';"
);

fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
