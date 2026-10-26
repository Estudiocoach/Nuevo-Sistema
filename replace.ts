import fs from 'fs';

let code = fs.readFileSync('src/App.tsx', 'utf8');

const importTarget = `import { PropertyModule } from './components/PropertyModule';`;
const importReplacement = `import { PropertyModule } from './components/PropertyModule';\nimport { ContentModal } from './components/ContentModal';`;
code = code.replace(importTarget, importReplacement);

const startMarker = '<motion.div \\n                  key="selected-content-modal"';
// Let's use a regex to replace the entire AnimatePresence block for selectedContent
const regex = /<motion\.div\s*key="selected-content-modal"[\s\S]*?(?=<\/AnimatePresence>\s*<AnimatePresence>\s*\{isFeedbackModalOpen)/;

const replacement = `<div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40 backdrop-blur-sm">
                  <ContentModal 
                    selectedContent={selectedContent}
                    setSelectedContent={setSelectedContent}
                    updateContentField={updateContentField}
                    updateContentFields={updateContentFields}
                    updateContentMetrics={updateContentMetrics}
                    approveContent={approveContent}
                    isAdmin={isAdmin}
                    isClient={isClient}
                    isPublisher={isPublisher}
                    isEditor={isEditor}
                    isDesigner={isDesigner}
                    isStats={isStats}
                    properties={properties}
                    setIsFeedbackModalOpen={setIsFeedbackModalOpen}
                  />
                </div>
              )}
            `;

if (regex.test(code)) {
    code = code.replace(regex, replacement);
    fs.writeFileSync('src/App.tsx', code);
    console.log('Replacement success');
} else {
    console.log('Regex match not found!');
}
