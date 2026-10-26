const fs = require('fs');
let file = fs.readFileSync('src/components/AdsModule.tsx', 'utf8');
file = file.replace(/error: \(error\) => \{/, "error: (error: any) => {");
fs.writeFileSync('src/components/AdsModule.tsx', file);
