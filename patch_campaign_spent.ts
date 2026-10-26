import fs from 'fs';

let content = fs.readFileSync('src/components/AdsModule.tsx', 'utf-8');

const oldImport = `            {isImportModalOpen && <ImportMetaExcelModal onClose={() => setIsImportModalOpen(false)} onImport={(metrics, demographics, insights) => {
                onUpdate({ ...campaign, metrics: { ...campaign.metrics, ...metrics}, demographics, insights });
                setIsImportModalOpen(false);
            }} />}`;

const newImport = `            {isImportModalOpen && <ImportMetaExcelModal onClose={() => setIsImportModalOpen(false)} onImport={(metrics, demographics, insights) => {
                onUpdate({ ...campaign, spent: metrics.spend, metrics: { ...campaign.metrics, ...metrics}, demographics, insights });
                setIsImportModalOpen(false);
            }} />}`;

content = content.replace(oldImport, newImport);

fs.writeFileSync('src/components/AdsModule.tsx', content, 'utf-8');
