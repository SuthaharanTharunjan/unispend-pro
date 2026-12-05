/**
 * UniSpend Pro — Classic Multi-File Production Builder
 *
 * Compiles the modular source in `src/` into clean, browser-ready classic files:
 *   - assets/app.css    (Compiled Tailwind v4 + 5 Dark/Light themes + embedded Phosphor WOFF2 fonts)
 *   - assets/charts.js  (Chart.js vendor bundle exposing window.Chart)
 *   - assets/app.js     (Readable, debug-friendly classic IIFE bundle of src/js/*)
 *
 * Output works identically across:
 *   1. PC double-click via file:// (zero ES module CORS errors, zero Node.js needed)
 *   2. GitHub Pages from branch root or dist/ (relative ./ paths, subpath safe)
 *   3. Local dev/preview servers (http://localhost:3000)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { build as viteBuild } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT, 'assets');
const DIST_DIR = path.join(ROOT, 'dist');
const DIST_ASSETS_DIR = path.join(DIST_DIR, 'assets');
const TMP_CSS_OUT = path.join(ROOT, '.tmp-css-build');

const PHOSPHOR_FONTS = [
  {
    family: 'Phosphor-Bold',
    file: path.join(ROOT, 'node_modules/@phosphor-icons/web/src/bold/Phosphor-Bold.woff2'),
  },
  {
    family: 'Phosphor-Fill',
    file: path.join(ROOT, 'node_modules/@phosphor-icons/web/src/fill/Phosphor-Fill.woff2'),
  },
  {
    family: 'Phosphor-Duotone',
    file: path.join(ROOT, 'node_modules/@phosphor-icons/web/src/duotone/Phosphor-Duotone.woff2'),
  },
];

function inlinePhosphorFonts(cssText) {
  let out = cssText;
  for (const font of PHOSPHOR_FONTS) {
    if (!fs.existsSync(font.file)) {
      throw new Error(`Missing Phosphor font file: ${font.file}`);
    }
    const b64 = fs.readFileSync(font.file).toString('base64');
    const dataUri = `data:font/woff2;base64,${b64}`;
    // Replace the full @font-face block for this family with a clean single WOFF2 data URI
    const blockRe = new RegExp(
      `@font-face\\s*\\{[^}]*font-family:\\s*["']?${font.family}["']?[^}]*\\}`,
      'g'
    );
    const replacement = `@font-face {\n  font-family: "${font.family}";\n  src: url("${dataUri}") format("woff2");\n  font-weight: normal;\n  font-style: normal;\n  font-display: swap;\n}`;
    if (!blockRe.test(out)) {
      throw new Error(`Could not find @font-face block for ${font.family} in compiled CSS`);
    }
    out = out.replace(blockRe, replacement);
  }
  return out;
}

async function compileStyles() {
  fs.rmSync(TMP_CSS_OUT, { recursive: true, force: true });

  await viteBuild({
    root: ROOT,
    base: './',
    logLevel: 'silent',
    plugins: [tailwindcss()],
    build: {
      outDir: TMP_CSS_OUT,
      emptyOutDir: true,
      cssMinify: false,
      assetsInlineLimit: 0,
      rollupOptions: {
        input: path.join(ROOT, 'src/styles/main.css'),
        output: {
          assetFileNames: '[name][extname]',
        },
      },
    },
  });

  const compiledCssPath = path.join(TMP_CSS_OUT, 'main.css');
  if (!fs.existsSync(compiledCssPath)) {
    throw new Error('Tailwind/Vite CSS compilation did not emit main.css');
  }

  let css = fs.readFileSync(compiledCssPath, 'utf8');
  css = inlinePhosphorFonts(css);

  const banner =
    '/* UniSpend Pro — Compiled Stylesheet (Tailwind v4 + 5 Dark/Light Themes + Embedded Phosphor Duotone Fonts) */\n' +
    '/* Source files: src/styles/*.css — Rebuild with `npm run build` */\n\n';

  fs.rmSync(TMP_CSS_OUT, { recursive: true, force: true });
  return banner + css;
}

async function buildVendorCharts() {
  const result = await esbuild.build({
    stdin: {
      contents: `import Chart from 'chart.js/auto';\nif (typeof window !== 'undefined') { window.Chart = Chart; }\n`,
      resolveDir: ROOT,
      loader: 'js',
    },
    bundle: true,
    format: 'iife',
    minify: true,
    target: ['es2018', 'chrome70', 'safari13'],
    write: false,
    banner: {
      js: '/* UniSpend Pro — Chart.js Vendor Bundle (Classic Offline-Safe IIFE) */',
    },
  });
  return result.outputFiles[0].text;
}

async function buildAppScript() {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/js/main.js')],
    bundle: true,
    format: 'iife',
    minify: false,
    keepNames: true,
    legalComments: 'inline',
    target: ['es2018', 'chrome70', 'safari13'],
    write: false,
    plugins: [
      {
        name: 'externalize-css-and-charts',
        setup(build) {
          // CSS is loaded via <link rel="stylesheet" href="./assets/app.css" />
          build.onResolve({ filter: /\.css$/ }, () => ({
            path: 'ignored-css',
            namespace: 'noop',
          }));
          build.onLoad({ filter: /.*/, namespace: 'noop' }, () => ({
            contents: '',
            loader: 'js',
          }));
          // Chart.js is loaded cleanly via ./assets/charts.js (window.Chart)
          build.onResolve({ filter: /^chart\.js(\/.*)?$/ }, () => ({
            path: 'chart-global',
            namespace: 'chart-shim',
          }));
          build.onLoad({ filter: /.*/, namespace: 'chart-shim' }, () => ({
            contents:
              'const ChartGlobal = typeof window !== "undefined" ? window.Chart : null;\n' +
              'export const Chart = ChartGlobal;\n' +
              'export default ChartGlobal;\n',
            loader: 'js',
          }));
        },
      },
    ],
    banner: {
      js:
        '/* ==========================================================================\n' +
        '   UniSpend Pro — Readable Classic Application Bundle (Offline & Web Ready)\n' +
        '   Source modules: src/js/* — Edit source modules and run `npm run build`.\n' +
        '   ========================================================================== */',
    },
  });
  return result.outputFiles[0].text;
}

async function main() {
  const start = Date.now();
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_ASSETS_DIR, { recursive: true });

  const [cssText, chartsJs, appJs] = await Promise.all([
    compileStyles(),
    buildVendorCharts(),
    buildAppScript(),
  ]);

  // Write runnable classic files directly at project root (`./assets/`) for PC double-click & GitHub Pages root
  fs.writeFileSync(path.join(ASSETS_DIR, 'app.css'), cssText, 'utf8');
  fs.writeFileSync(path.join(ASSETS_DIR, 'charts.js'), chartsJs, 'utf8');
  fs.writeFileSync(path.join(ASSETS_DIR, 'app.js'), appJs, 'utf8');

  // Mirror cleanly into `dist/` for standard static hosts & AI Studio build verification
  fs.writeFileSync(path.join(DIST_ASSETS_DIR, 'app.css'), cssText, 'utf8');
  fs.writeFileSync(path.join(DIST_ASSETS_DIR, 'charts.js'), chartsJs, 'utf8');
  fs.writeFileSync(path.join(DIST_ASSETS_DIR, 'app.js'), appJs, 'utf8');
  fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(DIST_DIR, 'index.html'));

  const kb = n => `${(Buffer.byteLength(n, 'utf8') / 1024).toFixed(1)} KB`;
  console.log(
    `Built UniSpend Pro classic multi-file bundle in ${Date.now() - start}ms:\n` +
      `  assets/app.css    (${kb(cssText)})\n` +
      `  assets/charts.js  (${kb(chartsJs)})\n` +
      `  assets/app.js     (${kb(appJs)})\n` +
      `  dist/             (mirrored for static hosting)`
  );
}

main().catch(err => {
  console.error('Build failed:', err);
  process.exit(1);
});
