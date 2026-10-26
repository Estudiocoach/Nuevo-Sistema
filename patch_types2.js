const fs = require('fs');
let file = fs.readFileSync('src/types.ts', 'utf8');
file = file.replace(/  videoPlays3s\?: number;\n/g, '  videoPlays3s?: number;\n  thruPlays?: number;\n');
fs.writeFileSync('src/types.ts', file);
