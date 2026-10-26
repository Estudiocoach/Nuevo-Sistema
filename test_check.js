const fs = require('fs');
console.log("Check if BulkCommentsModal Props uses onAddContact correctly");
const content = fs.readFileSync('src/components/BulkCommentsModal.tsx', 'utf8');
if (content.includes('onAddContact(newContact);')) {
  console.log('Passed');
} else {
  console.log('Failed');
}
