const fs = require('fs');
const file = fs.readFileSync('src/components/AdsModule.tsx', 'utf8');
const match = file.match(/const parsedInsights: CampaignInsights = \{([\s\S]*?)\};/);
if(match) console.log(match[0]);
