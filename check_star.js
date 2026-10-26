const fs = require('fs');
const glob = require('glob');

const files = glob.sync('src/**/*.tsx');
for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  if (content.includes('Star') || content.includes('<Star')) {
    const importMatch = content.match(/import\s+{([^}]*)}\s+from\s+['"]lucide-react['"]/);
    if (importMatch) {
      const imports = importMatch[1].split(',').map(s => s.trim());
      if (!imports.includes('Star')) {
        console.log(`${file} is missing Star import!`);
      }
    } else if (!content.includes('import { Star')) {
       console.log(`${file} might be missing Star import completely!`);
    }
  }
}
