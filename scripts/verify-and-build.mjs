/**
 * UniSpend Pro — Single-File + PWA Production Verifier & Dist Builder
 *
 * Validates that `index.html` remains 100% self-contained for local file:// opening
 * while mirroring the companion PWA assets (manifest, service worker, icons) to `dist/`
 * for seamless GitHub Pages and static hosting.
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

const PWA_ASSETS = [
  'manifest.webmanifest',
  'sw.js',
  'icon.svg',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
  'apple-touch-icon.png',
];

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

  // Validate classic non-module JS syntax for both embedded scripts and sw.js
  new vm.Script(chartsMatch[1], { filename: 'index.html#unispend-charts' });
  new vm.Script(appMatch[1], { filename: 'index.html#unispend-app' });
  const swPath = path.join(ROOT, 'sw.js');
  if (fs.existsSync(swPath)) {
    new vm.Script(fs.readFileSync(swPath, 'utf8'), { filename: 'sw.js' });
  }
  const headHtml = html.slice(0, html.indexOf('</head>'));
  if (/\b(?:href|src)=["']\/(?!\/)/i.test(headHtml)) {
    throw new Error('Root-relative leading slash path found in <head>; use ./ relative paths for GitHub Pages subpaths');
  }
  const manifestPath = path.join(ROOT, 'manifest.webmanifest');
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const manifestPaths = [
      manifest.id,
      manifest.start_url,
      manifest.scope,
      ...(Array.isArray(manifest.icons) ? manifest.icons.map((ic) => ic && ic.src) : []),
    ].filter((v) => typeof v === 'string');
    const badManifestPath = manifestPaths.find((p) => p.startsWith('/'));
    if (badManifestPath) {
      throw new Error(`Root-relative path "${badManifestPath}" in manifest.webmanifest breaks GitHub Pages subpaths; use ./`);
    }
  }
  if (fs.existsSync(swPath)) {
    const swSrc = fs.readFileSync(swPath, 'utf8');
    const precacheMatch = swSrc.match(/PRECACHE_URLS\s*=\s*\[([^\]]*)\]/);
    if (precacheMatch && /['"]\/(?!\/)/.test(precacheMatch[1])) {
      throw new Error('Root-relative leading slash path found in sw.js PRECACHE_URLS; use ./ relative paths');
    }
  }

  // Mirror self-contained index.html + companion PWA assets into dist/
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html, 'utf8');

  let copiedPwa = 0;
  for (const file of PWA_ASSETS) {
    const src = path.join(ROOT, file);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing required PWA asset: ${file}`);
    }
    fs.copyFileSync(src, path.join(DIST_DIR, file));
    copiedPwa++;
  }

  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Verified & packaged index.html (${kb} KB) + ${copiedPwa} PWA assets -> dist/`);
}

try {
  main();
} catch (err) {
  console.error('Build verification failed:', err.message || err);
  process.exit(1);
}
