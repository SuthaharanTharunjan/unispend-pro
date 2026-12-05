# Clean Multi-File Architecture: Works on PC Double-Click & GitHub Pages

Keep **UniSpend Pro** cleanly separated into readable, easy-to-debug HTML, CSS, and JavaScript files—with **zero** need for a giant single-file HTML blob—while making it work immediately both when **double-clicking `index.html`** directly from a PC folder (`file://`) and when **hosted on GitHub Pages**.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> **Good news — multi-file IS 100% feasible for PC double-click!**
> Multiple files only failed over `file://` before because Vite used ES Modules (`<script type="module">`) and root-slash paths (`/src/...`), which browsers block on `file://`. Switching the runnable output to **classic separated files** (HTML + compiled CSS + classic non-module JS loaded via relative `./` paths) makes multi-file work natively in Chrome, Edge, Firefox, and Safari on double-click **and** on GitHub Pages!

- **Confirmed Goal**: Keep separate HTML, CSS, and JavaScript files that are clean, organized, readable, and easy to maintain/debug—no giant unreadable single-file dump.
- **Confirmed PC Launch**: Double-click `index.html` directly in your PC folder with **no Node.js, no terminal, and no redirects**—opens immediately with full styling, Phosphor Duotone icons, charts, and interactive features.
- **Confirmed Cloud Hosting**: Push to GitHub and enable **GitHub Pages** directly from your branch root (works automatically under `https://<username>.github.io/<repo>/` with zero extra workflow setup required).

---

## 1. Overview & Core Concept

- **What It Does**: Bridges clean modular authoring with zero-friction classic execution. Your source code stays neatly organized into small, focused feature modules (wallet, expenses, student hub, analytics, insights, cloud sync, themes, security), while a fast build step outputs two clean, classic, browser-ready companion files (one compiled stylesheet and one classic JavaScript bundle) directly referenced by `index.html` using relative `./` paths.
- **Target Audience / Persona**: Developers and students who want an organized, easy-to-debug multi-file repository that anyone can still launch on a PC with a simple double-click or host for free on GitHub Pages.
- **Key Value**: Best of both worlds—true multi-file maintainability plus instant offline double-click and effortless GitHub Pages hosting.

---

## 2. User Experience & Visual Design

- **PC Double-Click Flow (Zero Server)**:
  1. Open the downloaded/cloned folder on your PC.
  2. Double-click `index.html`.
  3. The browser loads the companion relative stylesheet (with all 5 Dark/Light themes, responsive layouts, custom pickers, and embedded Phosphor Duotone icon fonts) and the companion classic JavaScript file (including Chart.js and all app features).
  4. The full app renders immediately with zero CORS errors, zero missing icons, and full `localStorage` persistence—even with Wi-Fi turned off.
- **GitHub Pages Hosting Flow (Zero Config)**:
  1. Push the repository to GitHub.
  2. In GitHub repository **Settings → Pages**, choose **Deploy from a branch** (`main` / root).
  3. Because all asset links use clean relative paths (`./`), the site works immediately at `https://<username>.github.io/<repo-name>/` (or any custom domain) with full HTTPS Web Crypto PIN lock and GitHub Gist sync.
- **Visual Identity & Icon Pack**:
  - Keeps `UniSpend Classic Dark` as the default theme alongside all 4 alternative themes (`Emerald`, `Violet`, `Amber`, `Slate`) and Light Mode for every theme.
  - Embeds the Phosphor Duotone, Bold, and Fill icon font glyphs cleanly inside the compiled stylesheet so icons look sharp and identical across Windows, macOS, Android, iOS, and strict `file://` browsers (including Firefox) without external CDN dependencies.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Classic Separated Multi-File Output vs. Giant Single HTML File**
  - *Chosen Approach*: Keep clean, separated HTML, CSS, and JavaScript files (`index.html` + companion compiled stylesheet + companion classic IIFE JavaScript bundle, loaded via standard `<link rel="stylesheet" href="./...">` and `<script defer src="./...">` without `type="module"` or `crossorigin`).
  - *Why*: Classic `<link>` and `<script defer>` tags work 100% natively over `file://` in every browser without CORS restrictions, while keeping HTML, CSS, and JS cleanly separated, fast to inspect in DevTools, and far easier to debug and maintain than a 15,000-line single HTML file.
  - *Alternatives Considered*: Merging everything into one monolithic HTML file—rejected because mixing 2,000+ lines of markup, compiled Tailwind CSS, embedded fonts, Chart.js, and 5,000+ lines of app code into one file makes reading, editing, and debugging painful.

- **Decision 2: Readable, Debuggable JavaScript Bundle (Not Obfuscated)**
  - *Chosen Approach*: Emit the classic JavaScript bundle cleanly formatted with readable function/module names and section comments (avoiding aggressive single-line minification/mangling) while keeping modular source files as the clean editing source of truth.
  - *Why*: You can set breakpoints, read stack traces, and debug directly in Chrome/Firefox DevTools even when opening `index.html` directly from disk via `file://`.
  - *Alternatives Considered*: Heavy mangled minification—rejected because it hurts readability and debugging when opened locally.

- **Decision 3: Inline Icon Fonts Inside the Compiled CSS**
  - *Chosen Approach*: Embed the Phosphor Duotone/Bold/Fill `.woff2` fonts as data URIs inside the compiled stylesheet while keeping the CSS file itself completely separate from HTML and JS.
  - *Why*: Firefox enforces a strict `file://` cross-file font policy (`privacy.file_unique_origin`) that can hide icon fonts stored in sibling folders when opened locally. Embedding only the icon fonts inside the CSS file guarantees crisp icons in every browser over `file://` and offline, while keeping HTML and JS super clean and fast.
  - *Alternatives Considered*: Loading Phosphor icons from a public CDN—rejected because icons would break when opening the app offline on a PC.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌──────────────────────────────────────────────────────────────────────┐
│                   Clean Modular Source (Easy to Edit)                │
│                                                                      │
│   Styles (Base, Components, Themes, Buttons, Select, Mobile, Print)  │
│   Logic  (Core/Security, State/Wallet, UI/Themes/Hints, Features)    │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │
                        Fast Build Pipeline (1 cmd)
                                   │
          ┌────────────────────────┴────────────────────────┐
          ▼                                                 ▼
┌──────────────────────────────┐         ┌──────────────────────────────┐
│   Compiled Classic Styles    │         │   Compiled Classic Script    │
│ • Tailwind v4 + 5 Themes     │         │ • Classic IIFE (NO module)   │
│ • Responsive & Mobile Polish │         │ • Readable, debug-friendly   │
│ • Embedded Phosphor Duotone  │         │ • Includes Chart.js locally  │
│   fonts (100% offline-safe)  │         │ • Zero CORS blocks on file://│
└──────────────┬───────────────┘         └──────────────┬───────────────┘
               │                                        │
               └──────────────► index.html ◄────────────┘
                           (relative ./ paths)
                                    │
             ┌──────────────────────┼──────────────────────┐
             ▼                      ▼                      ▼
      PC Double-Click         GitHub Pages          Local Dev Preview
     (file:// offline)   (Branch root, HTTPS)      (http://localhost)
```

- **State & Persistence Across Modes**:
  - All financial data (wallets, expenses, split bills, IOUs, recurring bills, goals, theme & category customizations) continues to persist cleanly in browser `localStorage` in both `file://` and `https://` modes.
  - GitHub Gist Cloud Sync works from both GitHub Pages and local PC double-click (GitHub's API supports cross-origin requests).
  - Web Crypto PIN lock and AES-256-GCM encrypted backups run automatically on HTTPS (GitHub Pages) and modern Chromium `file://`, with a clean fallback notice if an older browser restricts `crypto.subtle` on `file://`.
- **Developer Workflow & Verification**:
  - Clean single build command updates the runnable companion CSS and JS files from the modular source and prepares the production output cleanly.
  - Verify zero `type="module"` or `crossorigin` tags remain on `index.html`, all asset references are relative (`./`), icon fonts are embedded offline-safe inside the CSS, and the app builds, lints, and serves cleanly in live preview.
