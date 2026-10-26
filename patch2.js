const fs = require('fs');
let code = fs.readFileSync('src/components/ContentModal.tsx', 'utf8');

code = code.replace(
  "{effectiveCanEditParams ? (\n                <input \n                  type=\"text\"\n                  value={localTitle}",
  "{canEditCopy ? (\n                <input \n                  type=\"text\"\n                  value={localTitle}"
);

fs.writeFileSync('src/components/ContentModal.tsx', code);
