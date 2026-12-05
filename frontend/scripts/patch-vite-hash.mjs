import fs from 'node:fs';
import path from 'node:path';

/**
 * Vite's cleanUrl() strips everything after '#' because '#' is treated as a URL hash.
 * When the workspace directory itself contains '#' (e.g. "Project #2"), Vite fails
 * to resolve files inside the directory. This script patches Vite's local node_modules
 * chunk safely only when cwd contains '#'.
 */
const cwd = process.cwd();
if (!cwd.includes('#')) {
  process.exit(0);
}

const chunksDir = path.join(cwd, 'node_modules', 'vite', 'dist', 'node', 'chunks');
if (!fs.existsSync(chunksDir)) {
  process.exit(0);
}

// Escape the folder segment containing '#' so cleanUrl preserves it
const hashSegment = cwd.split(path.sep).find((seg) => seg.includes('#')) || '';
const hashIndex = hashSegment.indexOf('#');
const hashSuffix = hashSegment.slice(hashIndex + 1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Match '?' to end OR '#' to end EXCEPT when '#' starts the workspace folder suffix followed by '/' or end
const replacement = `const postfixRE = /\\?.*$|#(?!${hashSuffix}(?:\\/|$)).*$/;`;
const prevPatchedRegex = /const postfixRE = \/\\?.*?\$\/;/;

for (const file of fs.readdirSync(chunksDir)) {
  if (!file.endsWith('.js')) continue;
  const fullPath = path.join(chunksDir, file);
  const content = fs.readFileSync(fullPath, 'utf8');
  if (content.includes('const postfixRE = /[?#].*$/;')) {
    fs.writeFileSync(fullPath, content.replace('const postfixRE = /[?#].*$/;', replacement), 'utf8');
    console.log(`Patched Vite cleanUrl in ${file} for workspace path containing '#'`);
  } else if (prevPatchedRegex.test(content) && !content.includes(replacement)) {
    fs.writeFileSync(fullPath, content.replace(prevPatchedRegex, replacement), 'utf8');
    console.log(`Updated Vite cleanUrl patch in ${file}`);
  }
}
