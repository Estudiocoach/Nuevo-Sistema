const fs = require('fs');
const glob = require('glob');
const path = require('path');

const files = glob.sync('src/**/*.tsx');
let patched = false;
for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  if (content.match(/<Star\b/) || content.match(/\bicon:\s*Star\b/) || content.match(/\bStar\b.*lucide-react/)) {
    const importMatch = content.match(/import\s+{([^}]*)}\s+from\s+['"]lucide-react['"]/);
    if (importMatch) {
      const imports = importMatch[1].split(',').map(s => s.trim());
      if (!imports.includes('Star')) {
        console.log(`Patching ${file}`);
        imports.push('Star');
        content = content.replace(importMatch[0], `import { ${imports.join(', ')} } from 'lucide-react'`);
        fs.writeFileSync(file, content);
        patched = true;
      }
    } else {
        console.log(`No lucide-react import found in ${file}`);
    }
  }
}
if (!patched) console.log('Nothing patched.');
