const fs = require('fs');
let file = fs.readFileSync('src/types.ts', 'utf8');
file = file.replace(/  cpc\?: number;\n/, "  cpc?: number;\n  cpm?: number;\n");
fs.writeFileSync('src/types.ts', file);
