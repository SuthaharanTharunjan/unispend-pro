# UniSpend Pro

A zero-dependency, single-file personal finance and university expense suite built to run identically when double-clicked locally on your PC (`file://`), hosted statically on GitHub Pages, or installed as a mobile/desktop PWA.

## Repository Structure

```text
.
├── index.html                  # Self-contained app (Tailwind CSS, Phosphor icons, Chart.js, & app logic)
├── manifest.webmanifest        # PWA manifest (relative ./ paths for GitHub Pages subpaths)
├── sw.js                       # Network-first offline Service Worker (never intercepts GitHub API)
├── icon.svg                    # Vector app icon
├── pwa-192x192.png             # Standard PWA icon (192x192)
├── pwa-512x512.png             # Standard PWA icon (512x512)
├── pwa-maskable-512x512.png    # Maskable Android/PWA icon (512x512)
├── apple-touch-icon.png        # iOS home-screen icon
├── scripts/
│   └── verify-and-build.mjs    # Validates classic JS syntax, relative paths, & packages dist/
├── vite.config.ts              # Optional local dev server (base: './')
├── package.json                # Dev, build/verify, and lint scripts
└── tsconfig.json               # TypeScript compiler check config
```

## Quick Start

### 1. Open Locally on PC (Zero Setup)
Download the repository and **double-click `index.html`**. All styles, Phosphor Duotone icons, Chart.js graphs, and application logic are embedded inside `index.html` using classic non-module scripts — no server or build step required.

### 2. Host on GitHub Pages (with PWA & Offline Support)
1. Push the root files (`index.html`, `manifest.webmanifest`, `sw.js`, and the icon files) — or deploy `dist/` produced by `npm run build`.
2. Go to **Settings → Pages → Build and deployment** and deploy from your branch root (`/`) or `dist/`.
3. Open your GitHub Pages URL on PC or phone (supports repository subpaths like `username.github.io/repo-name/`).

### 3. Local Development & Verification
```bash
npm install
npm run dev      # Serves index.html on http://localhost:3000
npm run build    # Validates inline CSS/JS, relative paths, and packages dist/
npm run lint     # Runs TypeScript verification (tsc --noEmit)
```

## Key Features

- **Dual Live Wallets**: Track **Physical Cash** and **Bank / QR Pay** separately with ATM transfers, quick top-ups, balance calibration, and an interactive banknote counter.
- **Magic Bar & 1-Tap Presets**: Log expenses quickly using natural shorthand (`"Cafeteria lunch 8.50+3"`) or customizable 1-tap category chips.
- **Printable Monthly PDF Summary Reports**: Generate print-ready monthly PDF reports or standalone `.html` summaries directly from the Expense Ledger (with PIN-lock print protection and automatic print-buffer cleanup).
- **Interactive Calendar & Analytics**: Monthly spend calendar, 14-day zero-spend streak pulse, category doughnut chart, spending trend graph, and budget cap comparison bars.
- **Student Hub**: Group bill splitting with exact minor-unit remainder handling, partial IOU settlement, recurring semester bills, income tracking, savings goals, and an affordability simulator.
- **10 Obsidian Dark & Light Themes + Liquid Glass**: 10 paired Dark/Light themes with translucent desktop Liquid Glass backdrops (`>= 900px`), crisp matte obsidian mobile layout (`< 900px`), and customizable campus categories.
- **GitHub Gist Cloud Sync**: Safe **Load Cloud Vault** mode (with confirmation + automatic recovery snapshot), optional **Merge Local + Cloud**, paginated Gist discovery, `truncated: true` auto-fetch, `409 Conflict` merge retry, AES-256 device pairing keys, and session-only PAT mode.
- **Privacy & Data Shield**: Schema v2 vault with rolling shadow-backup recovery, PBKDF2-hashed PIN lock, AES-256-GCM encrypted JSON exports, CSV formula-safe import/export, and local recovery snapshots.
