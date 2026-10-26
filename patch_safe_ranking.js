const fs = require('fs');
let file = fs.readFileSync('src/components/AdsModule.tsx', 'utf8');
file = file.replace(/const lower = rankingStr\.toLowerCase\(\);/, "const lower = String(rankingStr).toLowerCase();");
fs.writeFileSync('src/components/AdsModule.tsx', file);
