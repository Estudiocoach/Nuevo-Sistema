const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const oldCode = `                <ContentPlanningModule 
                  clientId={activeClientId || 'all'} 
                  campaigns={(activeClientId === 'all' || !activeClientId) ? allCampaigns : allCampaigns.filter(c => c.clientId === activeClientId)}
                  isAdmin={isAdmin}
                  clients={clients}
                />`;

const newCode = `                <ContentPlanningModule 
                  clientId={activeClientId || 'all'} 
                  campaigns={(activeClientId === 'all' || !activeClientId) ? allCampaigns.filter(c => c.quarter === activeQuarter) : allCampaigns.filter(c => c.clientId === activeClientId && c.quarter === activeQuarter)}
                  isAdmin={isAdmin}
                  clients={clients}
                />`;

code = code.replace(oldCode, newCode);
fs.writeFileSync('src/App.tsx', code);
