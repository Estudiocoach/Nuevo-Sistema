import { execSync } from 'child_process';
try {
  console.log('--- MOUNT ---');
  console.log(execSync('mount').toString());
} catch (e: any) {
  console.error('Error:', e.message);
}
try {
  console.log('--- DF -H ---');
  console.log(execSync('df -h').toString());
} catch (e: any) {
  console.error('Error:', e.message);
}
