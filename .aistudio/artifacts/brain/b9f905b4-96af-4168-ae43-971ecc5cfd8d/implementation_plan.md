# UniSpend Pro — Standards-Based Mobile/PC Proportions, Click-Shrink & Header Fixes, Light Liquid Glass, Pop-Up Motion, Sci-Fi Themes & Installable GitHub Pages PWA

This revision locks button dimensions and text sizing to **Apple HIG**, **Material Design 3**, **WCAG 2.2 AA**, and an **8pt spatial grid**, fixes the click-to-shrink bug on the **Cash / Bank** Quick Log & Magic Bar buttons across both PC and mobile, eliminates PC header fallback/dead-space issues with a deterministic `900px` desktop breakpoint, brings the grouped **Tools** dropdown to a single-row mobile bar, adds zero-lag **Light Liquid Glass** (with toggle) plus **Iron Man Mark Crimson**, **Stark Arc HUD**, and **Cyberpunk Neon**, extends smooth 60fps transitions to every pop-up, and makes the GitHub Pages app installable as a PWA.

## User Review & Critical Decisions

> [!IMPORTANT]
> Your latest feedback (fixing the Cash/Bank button shrink on click in PC & mobile, eliminating PC header fallback/dead space, and grounding mobile text & button dimensions in recognized industry design standards) is integrated below. Review and approve to begin implementation.

- **Added Revision 1 (Dimension-Locked Toggle Buttons — PC & Mobile)**: Fix the root cause where clicking Cash / Bank / Aid buttons overwrote their base button sizing classes and font weights, causing visible button shrinking on both PC and mobile. Every state toggle now swaps semantic colors only while keeping height, padding, and width 100% locked.
- **Added Revision 2 (Apple HIG + Material Design 3 + WCAG 2.2 + 8pt Grid Standards)**: Standardize all mobile touch targets (`40px` compact segmented controls, `44px` standard buttons, `48px` primary CTAs, `8px` grid spacing) and establish a clear mobile type scale (`11–12px` caption floor, `13–14px` buttons & body, fluid `clamp()` tabular currency KPIs with zero `...` truncation in both markup and dynamic JS updates).
- **Added Revision 3 (Zero-Dead-Space PC Header & Deterministic `900px` Desktop Trigger)**: Replace font-sensitive `64rem` breakpoints with fixed-pixel `@media (min-width: 900px)` rules across both the 1-row 3-zone header and primary desktop grids so Windows 125%–150% DPI scaling or Brave font preferences never trigger the mobile/tablet header or leave dead strips.
- **Confirmed Choices Preserved**: Minimal GitHub Pages PWA companion files + in-app **Install App** UI (keeping local `file://` double-click working); built-in zero-lag **Light Liquid Glass** + Customization Studio toggle; **Stark Arc HUD**, **Iron Man Mark Crimson**, and **Cyberpunk Neon** themes (8 total in Dark & Light); universal 1-row header + compact **Tools** dropdown on both mobile & PC; GPU-composited pop-up transitions everywhere.

---

## 1. Overview & Core Concept

- **What It Does**: Establishes rock-solid dimensional consistency across every button, toggle, and financial readout on mobile and PC using Apple HIG, Material Design 3, and 8pt Grid principles; eliminates accidental mobile-header fallback and dead space on desktop browsers; adds silky 60fps transitions to every pop-up surface; layers an optional zero-lag Light Liquid Glass finish across all 8 Dark/Light themes; and makes the GitHub Pages app installable offline as a standalone PWA.
- **Target Audience / Persona**: University students using UniSpend Pro daily on budget/older Android phones, iPhones, and scaled Windows laptops (Brave, Chrome, Safari) via GitHub Pages or local file.
- **Key Value**: Buttons never shrink when clicked or deform awkwardly across rows, critical currency figures like `Rs. 120,245` never get cut off with `...`, PC always opens directly into the balanced 1-row desktop bar, older phones run effortlessly at 60fps, and the app installs onto any home screen in one tap.

---

## 2. User Experience & Visual Design

### Industry-Standard Dimension & Typography System (Apple HIG · Material 3 · WCAG 2.2 · 8pt Grid)
- **Button Height & Proportion Standard**:
  - **Header Controls**: Uniform **`36px`** height (`min-w-[36px]`, `12px` radius) across Wallet, Sync, Lock, and Tools on mobile and PC so every header button sits on one crisp optical baseline.
  - **Compact / Segmented Controls** (`Wallet Cash` / `Bank / QR` / `Aid` in Quick Log, Weekly/Monthly trend toggle, theme mode segmented switch): Equal-width grid (`grid-cols-3` for Quick Account) with locked **`40px`** height on mobile (`34px` on PC) and fixed `600` font weight—**zero size jump or width shift on click**.
  - **Standard Action Buttons** (Wallet 2×2 `Add Money` / `ATM Transfer` / `Calibrate` / `Note Counter`, Magic Bar `Cash/Bank` + `Log Now` + `+` row, modal secondary buttons): **`44px`** touch height on mobile (Apple HIG standard), **`38px`** on PC, horizontal padding ≈ 2× vertical padding, aligned on an **`8px`** spacing grid (`gap-2`).
  - **Primary Form CTAs** (`Save Expense`, `Connect & Load Vault`): **`48px`** height on mobile (Material 3 primary CTA standard), **`42px`** on PC.
- **Mobile Typography Scale & Zero-Truncation Policy**:
  - **Caption / Meta Floor (`Label Small`)**: Minimum **`11px–12px`** (retiring tiny `9px` micro-text for important labels).
  - **Buttons & Body (`Label Large` / `Body Medium`)**: **`13px–14px`** (`line-height: 1.4`–`1.45`), focused text inputs locked at **`16px`** to prevent iOS Safari auto-zoom.
  - **Primary Financial Balances (`Headline Small`)**: Fluid **`clamp(1.05rem, 4.3vw, 1.35rem)`** with `font-mono tabular-nums`, removing `truncate` (`...`) from BOTH initial HTML and live JS balance updaters (`Cash`, `Bank / QR`, `Total Liquid`, `Today's Safe Pocket`, KPI totals, Net Cashflow) so full balances always stay legible.

### Key User Flows
1. **Unified 1-Row Top Bar (Zero Dead Space on PC `>= 900px` & Compact Mobile `< 900px`)**:
   - **PC (`>= 900px`)**: Single ~56px row with a 3-column grid (`auto minmax(0, 1fr) auto`)—Zone 1 Brand + inline Sync status left, Zone 2 centered 5-tab animated dock with sliding pill in the middle (smoothly condensing tab padding between `900px` and `1180px` so it never wraps or collapses into mobile mode), Zone 3 **Wallet + Sync + Lock + Tools ▾** right. Zero unused second strip or dead whitespace.
   - **Mobile (`< 900px`)**: Single ~52px row—Brand + compact Sync indicator left, **Wallet + Sync + Lock + Tools ▾** right (keeping total sticky chrome under ~13% of mobile viewport height, comfortably inside the 15% mobile sticky cap). Tapping **Tools ▾** opens the compact floating dropdown panel matching PC.
2. **Dimension-Locked Quick Log & Magic Bar Toggles**:
   - Clicking **Cash / Bank** in the Magic Bar or **Wallet Cash / Bank / QR / Aid** in Quick Log keeps identical button height, padding, and geometry on both PC and mobile, smoothly transitioning only its active color highlight.
3. **Cohesive 60fps Pop-Up & Reveal Transitions Everywhere**:
   - **Tabs**: Sliding active tab pill + directional left/right slide-fade content transition on PC & mobile.
   - **Modals & Mobile Bottom Sheets**: Soft `150ms` backdrop fade paired with `180ms` rise-and-scale on PC and `190ms` upward sheet glide on mobile across all 8 modals (`Sync`, `Wallet`, `Budget`, `Customize`, `Onboarding`, `Partial IOU`, `Secure Prompt`, `PIN Lock`).
   - **Menus, Select Pickers, Toasts & Drawers**: Crisp `160ms` pop-in on the universal **Tools** dropdown and custom select pickers, upward slide-in for toasts, and subtle fade-lift for conditionally shown drawers and alerts (Custom Chip drawer, Due Recurring Banner, Safe Sync Account-Switch hint, Affordability check).
4. **Zero-Lag Light Liquid Glass & 8 Themes (Dark + Light)**:
   - **Light Liquid Glass** (`data-glass="on"` by default, toggleable in Customization Studio): Specular diagonal sheen gradient + crisp luminous `1px` top inner rim highlight + refined translucent hairlines—**zero `backdrop-filter: blur()` on scrolling mobile cards** so older devices maintain effortless 60fps; pairs with subtle frosted translucency on desktop (`>= 900px`).
   - **8 Dark/Light Themes**: 5 core themes (`Classic`, `Emerald Mint`, `Royal Violet`, `Warm Amber`, `Graphite Slate`) + **Stark Arc HUD** (Arc Cyan & Gold), **Iron Man Mark Crimson** (Armored Crimson, Gold & Arc Blue), and **Cyberpunk Neon** (Electric Cyan & Synth Magenta).
5. **Installable GitHub Pages PWA**:
   - In-app **Install App** button inside **Tools** wired to `beforeinstallprompt` (auto-hidden when running in `standalone` mode), guided 2-step **iOS Safari "Share → Add to Home Screen"** modal on iPhone/iPad, and a quiet Offline indicator banner when offline.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Preserve Base Classes on Interactive Toggles Instead of Overwriting `className`**
  - *Chosen Approach*: Refactor `setMagicPayMode` and `updateFormWalletHint` so they keep `usp-btn` base classes and toggle only semantic state classes (or consistent full button class strings with identical height/padding/weight).
  - *Why*: Directly eliminates the live shrinking bug on the Cash/Bank Quick Log & Magic Bar buttons across PC and mobile and prevents horizontal jitter when switching active accounts.
  - *Alternatives Considered*: Band-aid CSS `!important` height overrides would still leave padding and font-weight jitter intact.
- **Decision 2: Fixed-Pixel `900px` Desktop Layout Trigger**
  - *Chosen Approach*: Drive header layout, desktop nav dock visibility, mobile bottom nav hiding, and primary desktop multi-column grids at fixed `@media (min-width: 900px)` / `@media (max-width: 899px)` instead of font-scaled `64rem` (`1024px+`).
  - *Why*: Eliminates PC browsers slipping into mobile/tablet headers on 125%–150% scaled Windows laptops or Brave custom font-size profiles, while preserving tight, dead-space-free single-row proportions from `900px` all the way to ultrawide monitors.
  - *Alternatives Considered*: Keeping `64rem` repeatedly triggers tablet/mobile headers on scaled PC screens.
- **Decision 3: Specular CSS Liquid Glass Without Mobile Card Blur**
  - *Chosen Approach*: Render Liquid Glass on mobile with static specular gradient highlights and `1px` luminous top borders (zero `backdrop-filter` blur on mobile scrolling surfaces), enabling frosted `backdrop-filter` only on desktop (`>= 900px`), plus a clean **Liquid Glass** toggle in Customization Studio.
  - *Why*: Older mobile GPUs drop frames rapidly when blurring overlapping scrollable cards; pure specular CSS delivers the clean liquid-glass aesthetic at zero runtime compositing cost.
- **Decision 4: Relative-Path Network-First PWA for GitHub Pages + Safe `file://` Compatibility**
  - *Chosen Approach*: Use relative `./` manifest paths (`id`, `start_url`, `scope`, icons), generate crisp PNG icons (192px, 512px, padded maskable 512px, 180px Apple Touch Icon), and register a **network-first** Service Worker strictly on `https:` or `localhost` (skipping on `file://`).
  - *Why*: GitHub Pages project repositories live under subpaths where root `/` paths fail; network-first HTML ensures pushed updates show up immediately when online while preserving full offline launch; skipping SW on `file://` keeps direct double-click local usage completely error-free.

---

## 4. Technical Architecture & Data Strategy

### Unified Header, Standards-Based Controls, Liquid Glass & PWA Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ INSTALLABLE GITHUB PAGES PWA SHELL                                           │
│  • Relative Manifest (./) + 192/512/Maskable/Apple PNG Icons                 │
│  • Network-First Service Worker (HTTPS/localhost only; skipped on file://)   │
│  • In-App Install Button (Tools) + iOS Guide Modal + Offline Indicator       │
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │
                                        ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ STICKY 1-ROW HEADER (Deterministic >=900px PC Trigger • Zero Dead Space)     │
│  ┌────────────────────┐  ┌─────────────────────────┐  ┌───────────────────┐  │
│  │ ZONE 1: BRAND      │  │ ZONE 2: PC DOCK >=900px │  │ ZONE 3: ACTIONS   │  │
│  │ • Icon + SyncDot   │  │ • Sliding Active Pill   │  │ • Wallet (36px)   │  │
│  │ • UniSpend Pro     │  │ • 5 Single-Line Tabs    │  │ • Sync   (36px)   │  │
│  │ • Live Sync Pill   │  │ • Fluid 900-1180px Pad  │  │ • Lock*  (36px)   │  │
│  └────────────────────┘  └─────────────────────────┘  │ • Tools ▾(36px)   │  │
│                                                       └─────────┬─────────┘  │
└─────────────────────────────────────────────────────────────────┼────────────┘
                                                                  │ 160ms pop
                                                                  ▼
                 ┌─────────────────────────────────────────────────────────────┐
                 │ UNIVERSAL FLOATING TOOLS DROPDOWN (PC & Mobile Identical)   │
                 │ • Vault Status + Cloud Sync Link                            │
                 │ • [ Currency Selector ]    [ Time Period Filter ]           │
                 │ • [ Budget Caps ]          [ Dark / Light Mode  ]           │
                 │ • [ Themes & Glass ]       [ Help Hints Toggle  ]           │
                 │ • [ Install App* ]         [ Export CSV Backup  ]           │
                 └─────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────────┐
│ STANDARDS-BASED MOBILE/PC UI, MOTION & VISUAL ENGINE                         │
│  • Dimensions    : 8pt Grid • 40px Segmented • 44px Standard • 48px Primary  │
│  • Click-Lock    : Cash/Bank/Aid & Magic Pay swap colors only (0 shrink)     │
│  • Full Balances : Fluid clamp() tabular numerals (0 "..." truncation)       │
│  • Liquid Glass  : Specular rim + sheen (0 mobile card blur; toggleable)     │
│  • 8 Themes      : 5 Core + Stark Arc HUD + Iron Man Mark + Cyberpunk Neon   │
│  • Pop-Up Motion : Compositor-only (transform/opacity, <=190ms, a11y safe)   │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Interactive Component & State Mapping
- **Single-ID Header & Tools Dropdown**:
  - One `#headerCashQuickLabel`, one `#topSyncNowIcon`, one `#headerLockBtn`, and one `#toolsMenuBtn` unify mobile and PC cleanly with zero duplicate IDs.
  - `toggleToolsPopover()` / `closeToolsPopover()` manages `#uspControlsTray` visibility and `aria-expanded`, auto-closing on outside click (ignoring `.usp-select-portal`), `Escape`, tab switch, or modal open.
- **Dimension-Locked Payment & Filter Toggles**:
  - `setMagicPayMode()` retains `usp-btn usp-btn-md` and consistent geometry when switching between Cash and Bank/QR.
  - `updateFormWalletHint()` applies uniform equal-width segmented styles (`usp-seg-btn`) to `#btnQuickCash`, `#btnQuickBank`, and `#btnQuickAid` with locked weight and height.
  - Live balance updaters (`renderWalletBar`, `updateDashboard`) no longer re-inject `truncate` onto monetary displays.
- **Liquid Glass & 8-Theme Preference State**:
  - `preferences.liquidGlass` (default `true`) drives `html[data-glass="on" | "off"]`, persisted in localStorage and synced via Cloud Sync, wired to a live toggle (`toggleLiquidGlass()`) inside Customization Studio.
  - `THEME_PRESETS`, `THEME_META_COLORS`, and `VALID_THEME_IDS` include `ironman` alongside `stark` and `cyberpunk`, syncing `<meta name="theme-color">` dynamically for installed PWA title bars.
- **PWA Lifecycle & Packaging**:
  - Captures `beforeinstallprompt`, `appinstalled`, `online`, and `offline`; wires `triggerPWAInstall()` to the in-app **Install App** control inside **Tools** with automatic `standalone` suppression and iOS Safari installation instructions.
  - Packages `index.html`, `manifest.webmanifest`, `sw.js`, and all generated PNG/SVG icon assets cleanly into the static output for zero-friction GitHub Pages hosting.
