const fs = require('fs');
let file = fs.readFileSync('src/components/AdsModule.tsx', 'utf8');

file = file.replace(/frequency: freqVal > 0 \? freqVal : \(totalReach \? \(totalImpressions \/ totalReach\) : 1\),/, "frequency: totalReach ? (totalImpressions / totalReach) : 1,");
file = file.replace(/cpm: totalCpm,\s+ctr: totalCtr,\s+cpc: totalCpc,/g, '');

fs.writeFileSync('src/components/AdsModule.tsx', file);
