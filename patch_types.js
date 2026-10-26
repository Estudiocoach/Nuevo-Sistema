const fs = require('fs');
let file = fs.readFileSync('src/types.ts', 'utf8');
file = file.replace(/  cpm\?: number;\n/g, '');
file = file.replace(/  thruPlays\?: number;\n/g, '');
fs.writeFileSync('src/types.ts', file);
