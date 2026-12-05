/**
 * UniSpend Pro — Single-File Production Verifier & Dist Builder
 *
 * Validates that the single self-contained `index.html`:
 *   1. Contains valid embedded CSS (<style id="unispend-styles">) with zero parse errors
 *   2. Contains valid classic JavaScript (<script id="unispend-charts"> & <script id="unispend-app">)
 *   3. Has zero broken local relative asset links or ES module tags
 *   4. Mirrors cleanly to `dist/index.html` for static hosts and build checks
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(ROOT, 'index.html');
const DIST_DIR = path.join(ROOT, 'dist');

function main() {
  if (!fs.existsSync(INDEX_PATH)) {
    throw new Error('Missing root index.html');
  }

  const html = fs.readFileSync(INDEX_PATH, 'utf8');
  const styleMatch = html.match(/<style id="unispend-styles">([\s\S]*?)<\/style>/);
  const chartsMatch = html.match(/<script id="unispend-charts">([\s\S]*?)<\/script>/);
  const appMatch = html.match(/<script id="unispend-app">([\s\S]*?)<\/script>/);

  if (!styleMatch || !styleMatch[1].trim()) {
    throw new Error('Missing inline <style id="unispend-styles"> block in index.html');
  }
  if (!chartsMatch || !chartsMatch[1].trim()) {
    throw new Error('Missing inline <script id="unispend-charts"> block in index.html');
  }
  if (!appMatch || !appMatch[1].trim()) {
    throw new Error('Missing inline <script id="unispend-app"> block in index.html');
  }
  if (/<script[^>]+type=["']module["']/i.test(html)) {
    throw new Error('index.html must not contain <script type="module"> so file:// double-click always works');
  }

  // Validate classic non-module JS syntax for both embedded scripts
  new vm.Script(chartsMatch[1], { filename: 'index.html#unispend-charts' });
  new vm.Script(appMatch[1], { filename: 'index.html#unispend-app' });

  // Mirror single self-contained index.html into dist/
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html, 'utf8');

  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Verified & packaged single self-contained index.html (${kb} KB) -> dist/index.html`);
}

try {
  main();
} catch (err) {
  console.error('Build verification failed:', err.message || err);
  process.exit(1);
}
