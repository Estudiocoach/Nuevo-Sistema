const fs = require('fs');
const path = require('path');

const TARGET_EXTENSIONS = /\.(ts|tsx|js|jsx|mjs|mts|cjs|css|html|json)$/i;
const ROOT_FILES = ['index.html', 'server.ts', 'vite.config.mts', 'package.json', 'tsconfig.json'];
const SCAN_DIRS = ['src'];

const utf8FatalDecoder = new TextDecoder('utf-8', { fatal: true });
let legacyDecoder;
try {
  legacyDecoder = new TextDecoder('windows-1252');
} catch {
  legacyDecoder = new TextDecoder('latin1');
}

let fixedCount = 0;

function ensureFileUtf8(filePath) {
  if (!fs.existsSync(filePath)) return;
  let buf = fs.readFileSync(filePath);
  let changed = false;

  // Strip UTF-8 BOM if present
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    buf = buf.subarray(3);
    changed = true;
  }

  let decodedText;
  try {
    decodedText = utf8FatalDecoder.decode(buf);
  } catch {
    decodedText = legacyDecoder.decode(buf);
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(filePath, Buffer.from(decodedText, 'utf8'));
    fixedCount++;
    console.log(`[ensure-utf8] Normalized to UTF-8: ${filePath}`);
  }
}

function walkDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git', '.aistudio'].includes(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(fullPath);
    } else if (TARGET_EXTENSIONS.test(entry.name)) {
      ensureFileUtf8(fullPath);
    }
  }
}

for (const file of ROOT_FILES) {
  ensureFileUtf8(path.resolve(process.cwd(), file));
}
for (const dir of SCAN_DIRS) {
  walkDir(path.resolve(process.cwd(), dir));
}

if (fixedCount > 0) {
  console.log(`[ensure-utf8] Converted ${fixedCount} file(s) to UTF-8 without BOM.`);
}
