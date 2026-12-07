# UniSpend Pro

A fast, zero-dependency, single-file personal finance and university expense suite built to run identically when double-clicked locally on your PC, hosted on GitHub Pages, or used on mobile browsers (Brave, Chrome, Safari, Firefox).

## Quick Start

### 1. Open Locally on PC (Zero Setup)
Just download the repository and **double-click `index.html`**. All styles, Phosphor Duotone icons, Chart.js graphs, and application logic are self-contained inside `index.html` — no server, build step, or local companion files required.

### 2. Host on GitHub Pages
1. Push this repository to GitHub (only `index.html` is required at the root).
2. Go to **Settings → Pages → Build and deployment** and deploy from your main branch root (`/`).
3. Open your GitHub Pages URL on PC or phone.

### 3. Optional Local Dev Server
```bash
npm install
npm run dev      # Serves index.html on http://localhost:3000
npm run build    # Validates inline CSS/JS and writes dist/index.html
```

## Key Features

- **Dual Live Wallets**: Track **Physical Cash** and **Bank / QR Pay** separately, with ATM transfers, quick top-ups, balance calibration, and an interactive banknote counter.
- **Magic Bar & 1-Tap Presets**: Log expenses in seconds using natural shorthand or customizable quick-tap chips across university categories.
- **Interactive Calendar & Charts**: Monthly spend calendar, 14-day zero-spend streak pulse, category doughnut chart, spending trend graph, and budget comparison bars.
- **Student Hub**: Split group bills with partial IOU settlement, recurring semester bills, income logging, savings goals, and an affordability simulator.
- **10 Rich Obsidian Dark & Light Themes**: **Obsidian Amethyst** default plus **Obsidian Gold**, **Emerald Pine**, **Midnight Sapphire**, **Glacier Cyan**, **Crimson & Gold**, **Neon Orchid**, **Obsidian Ruby**, **Obsidian Copper**, and **Obsidian Jade** — each with a paired Light Mode, Apple-style optical **Liquid Glass** with crisp, zero-blur theme-synced desktop backdrops (**Fluted Prism**, **Liquid Waves**, **Glass Rings**, **Minimal**) and a **Clear ↔ Tinted** clarity slider on PC (`>= 900px`), ultra-deep pure-matte obsidian cards on mobile (`< 900px`), crisp Phosphor Duotone UI icons, and customizable active campus fees.
- **Multi-Account GitHub Gist Cloud Sync**:
  - **Load Cloud Vault (Safe Mode — Default)**: Cleanly loads exact remote balances when linking a new device or switching to a different GitHub API token / Gist ID without mixing local data or overwriting the remote Gist.
  - **Merge Local + Cloud**: Optional explicit merge with calibrated wallet baseline protection and compact cloud payloads supporting multi-year ledgers (>1 MB truncated Gist auto-fetch & paginated Gist discovery).
  - **AES-256 Device Pairing Keys** & **Session-Only Token Mode** for shared PCs.
- **Multi-Year Privacy & Data Shield**: Schema v2 vault format with rolling shadow-backup auto-recovery, live storage & backup health status, PBKDF2-hashed PIN lock, AES-256-GCM encrypted vault backups, CSV import/export, and isolated recovery snapshots.
