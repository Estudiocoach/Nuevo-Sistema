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
  let decodedText;

  // Handle UTF-16 LE BOM (FF FE)
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    decodedText = new TextDecoder('utf-16le').decode(buf.subarray(2));
    changed = true;
  } else if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    // Handle UTF-16 BE BOM (FE FF)
    const swapped = Buffer.allocUnsafe(buf.length - 2);
    for (let i = 2; i + 1 < buf.length; i += 2) {
      swapped[i - 2] = buf[i + 1];
      swapped[i - 1] = buf[i];
    }
    decodedText = new TextDecoder('utf-16le').decode(swapped);
    changed = true;
  } else {
    // Strip UTF-8 BOM if present
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      buf = buf.subarray(3);
      changed = true;
    }

    try {
      decodedText = utf8FatalDecoder.decode(buf);
    } catch {
      decodedText = legacyDecoder.decode(buf);
      changed = true;
    }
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
