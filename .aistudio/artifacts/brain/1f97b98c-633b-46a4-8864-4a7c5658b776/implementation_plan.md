# UniSpend Pro: Executive Desktop Header, Animated Navigation, Sci-Fi Themes & Mobile Sync/Scale Polish

This update transforms the desktop header into a balanced single-row command bar with zero dead space, introduces fluid sliding-pill and directional tab animations on both PC and mobile, adds **Stark Arc HUD** and **Cyberpunk Neon** themes (Dark & Light), fixes the mobile visibility of the Safe Sync & Merge controls, and calibrates text/icon sizing across both mobile and desktop viewports.

## User Review & Critical Decisions

> [!IMPORTANT]
> All three core design directions below were confirmed during clarification and drive the implementation:

- **Confirmed Decision 1 — Desktop Header Layout**: Replace the awkward two-strip PC header with a **Unified 1-Row Bar** featuring the Brand on the left, animated Navigation Tabs centered, and Wallet + Sync + a grouped **Workspace Tools** popover on the right (eliminating all dead space and preventing brand truncation).
- **Confirmed Decision 2 — New Sci-Fi Themes**: Add **both** **Stark Arc HUD** (dark titanium, Arc Reactor cyan, warm gold accents) and **Cyberpunk Neon** (obsidian midnight, electric cyan, hot magenta accents), each with full Dark and Light mode support.
- **Confirmed Decision 3 — Tab Animations**: Implement a **sliding active tab pill indicator** plus **directional left/right slide-fade content transitions** on both PC and mobile (re-enabling hardware-accelerated tab motion on mobile while respecting reduced-motion preferences).
- **Recommended Default — Mobile Safe Sync & Scaling**: Re-engineer the Cloud Sync mobile bottom sheet with dynamic viewport height (`dvh`), stacked full-width Safe Mode cards (`Load Cloud Vault` vs `Merge Local + Cloud`), and a pinned footer action bar so Sync & Merge controls are always visible; scale mobile text down proportionally (~12–15%) while keeping mobile icons intact, and lift PC text + icons together (~12.5%) for an 8/10 desktop reading feel.

---

## 1. Overview & Core Concept

- **What It Does**: Elevates UniSpend Pro's cross-device ergonomics and visual polish within its single self-contained web application—giving desktop users a sleek, balanced command bar and larger legible UI while giving mobile users tighter, sharper text density, silky tab transitions, and unmistakable access to Safe Cloud Sync and Merge controls.
- **Target Audience / Persona**: University students and budget-conscious power users switching daily between desktop browsers (reviewing analytics, managing wallets, exporting backups) and mobile browsers (quick logging, live pocket checks, and multi-device GitHub Gist syncing).
- **Key Value**: Removes desktop header dead space, fixes mobile Cloud Sync button visibility/scrolling friction, delivers tactile animated feedback on every tab change, and introduces two high-craft sci-fi visual themes alongside the existing 5 themes.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Desktop Navigation & Grouped Tools Flow**:
   - User opens UniSpend Pro on PC (`>= 1024px`) and sees a crisp single-row glass header (`~60px` tall) with zero wasted vertical or horizontal space.
   - Brand (`UniSpend Pro`) and compact live sync badge anchor the left; the 5 navigation tabs sit centered inside a sleek segmented dock; Live Wallet Balance, Quick Sync, and a **Tools** popover trigger anchor the right.
   - Clicking **Tools** opens a clean floating panel directly beneath the button with Currency Selector, Time Period Filter, Monthly Caps, Dark/Light Mode toggle, Customization Studio, Action Help Hints, PIN Lock (when active), and CSV Export—keeping every tool one click away without cluttering the header.
2. **Animated Tab Switching (PC & Mobile)**:
   - Clicking or tapping any tab slides the glowing active pill horizontally to the target tab (`220ms cubic-bezier(0.22, 1, 0.36, 1)`) while the new tab panel enters with a directional slide-fade (sliding from the right when moving forward across tabs, or from the left when moving backward).
3. **Theme Switching (7 Total Themes, Dark & Light)**:
   - User opens the Customization Studio (or Onboarding setup) and picks **Stark Arc HUD** or **Cyberpunk Neon** (or any of the 5 existing themes), instantaneously updating background atmospheres, card surfaces, active tab sliders, borders, and Light/Dark mode pairings.
4. **Mobile Safe Sync & Merge Flow**:
   - Tapping the Sync status badge on mobile opens a responsive bottom sheet sized to the visible mobile viewport (`90dvh`) with smooth internal scrolling, stacked full-width **Load Cloud Vault (Safe Mode)** and **Merge Local + Cloud** selector cards, and a pinned bottom action bar (`Connect & Load/Merge`, `Pull`, `Push`, `Done`) that never clips off-screen.

### Visual Identity & Theme

- **Aesthetic Direction**: High-precision fintech SaaS dashboard on desktop paired with thumb-first native-feeling density on mobile, now expanded with two distinct sci-fi theme skins that preserve strict contrast and zero fake telemetry clutter.
- **Color Palette & Mood**:
  - **Stark Arc HUD (`stark`)**:
    - *Dark*: Deep obsidian-titanium canvas (`#040911`), brushed dark-alloy glass cards (`rgba(9, 19, 34, 0.90)`), Arc Reactor cyan primary (`--usp-accent: #00e5ff`), Titanium Gold highlights (`#f5b942`), fine holographic hairline borders (`rgba(0, 229, 255, 0.26)`), and subtle geometric corner accent ticks on primary cards.
    - *Light*: Stark Lab Titanium (`#eff6fb`) with crisp white surfaces, deep cobalt-arc accents (`#0284c7`), and warm amber-gold highlights.
  - **Cyberpunk Neon (`cyberpunk`)**:
    - *Dark*: Night-City void obsidian (`#07040f`), deep synth-slate surfaces (`rgba(17, 9, 32, 0.90)`), electric cyan-to-hot-magenta accent gradient (`#00f5d4` → `#ff2a85`), luminous active tab slider glow, and crisp high-contrast off-white text (`#f1f5f9`).
    - *Light*: Neo-Tokyo Daylight (`#f7f3ff`) with bright clean cards and vivid cyan-magenta interactive accents (`#c026d3` → `#0891b2`).
  - **60-30-10 Restraint**: Both new themes reserve neon/arc accents strictly for interactive highlights, active indicators, and key borders so financial figures remain effortlessly scannable at WCAG AA contrast.
- **Typography, Icon & Viewport Scale Calibration**:
  - **Font Stack**: `Plus Jakarta Sans` (display & UI) paired with `JetBrains Mono` (`tabular-nums`) for all currency amounts, dates, and balances.
  - **Mobile (`< 640px`) — Text 6.5–7/10, Icons Preserved**: Reduce mobile text sizing proportionally (~12–15% tighter than current `8/10`, targeting ~`12.5px` body base and crisper card sublabels) while explicitly preserving Phosphor icon visual dimensions (`i[class*="ph-"]`) and maintaining `>= 44px` touch targets and `16px` focused text inputs (preventing browser auto-zoom).
  - **PC Desktop (`>= 1024px`) — Text & Icons 8/10**: Lift the root desktop typography & icon scale uniformly (~`+12.5%` via responsive root `rem` scaling: `17.5px` at `1024px–1439px`, `18px` at `>= 1440px`) so text, icons, KPIs, and nav controls scale together cleanly from `7/10` to an authoritative `8/10`.

### Interactive Feedback & Motion

- **Compositor-Only Motion**: Sliding tab indicators and directional tab panels animate strictly `transform` (`translate3d`) and `opacity` within `200–220ms` (`cubic-bezier(0.16, 1, 0.3, 1)`), keeping 60fps performance on mid-range mobile devices.
- **Tools Popover Micro-Interaction**: Scales and fades smoothly from the top-right anchor (`150ms`), closes cleanly on click-outside, Escape key, or secondary modal launch.
- **Reduced Motion Compliance**: Respects `@media (prefers-reduced-motion: reduce)` by disabling slide offsets while preserving instant state feedback.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Single-DOM Responsive Controls (Header Row on Mobile → Grouped Tools Popover on PC)**
  - *Chosen Approach*: Keep a single set of `<select id="currencySelector">`, `<select id="timeFilter">`, and utility action buttons in the DOM; render them inline in Mobile Row 2 (`< 1024px`) and inside the sleek floating **Tools** popover panel on PC (`>= 1024px`).
  - *Why*: Eliminates desktop header clutter and dead space while preventing duplicate DOM IDs, broken dropdown syncing, or event-handler drift between mobile and desktop.
  - *Alternatives Considered*: Duplicating controls for mobile vs desktop (rejected due to ID collision risks and state sync overhead) or forcing all 9 controls into one PC row (rejected because it causes crowding and brand truncation at `1024px–1280px`).

- **Decision 2 — Why Mobile Safe Sync & Merge Controls Were Hidden / Hard to Reach**
  - *Root Cause Identified*: On mobile (`<= 768px`), the Cloud Sync modal used `max-height: 90vh` (which extends behind mobile browser toolbars), lacked `min-h-0 flex-1` on its scrollable body, buried the Safe Mode toggle below four tall cards, and laid out the two mode buttons horizontally (`flex gap-2`) where narrow viewports (`360px–390px`) compressed them awkwardly.
  - *Chosen Approach*: Upgrade the sheet container to `90dvh` with proper `min-h-0 flex-1 overflow-y-auto overscroll-contain`, stack the **Load Cloud Vault** and **Merge Local + Cloud** buttons into a full-width 1-column mobile grid (`grid-cols-1 sm:grid-cols-2`), place them visibly above the credential/options fold, and pin the primary **Connect / Pull / Push** buttons in the modal footer.
  - *Why*: Guarantees immediate visibility and reliable thumb-zone tapping on Brave, Chrome, and Safari mobile.

- **Decision 3 — Root `rem` Scaling on Desktop vs Selective Text Scaling on Mobile**
  - *Chosen Approach*: Use responsive root `html { font-size }` lift on `>= 1024px` (`17.5px` / `18px`) so both desktop text and desktop icons grow harmoniously, while on `< 640px` keep root `rem` stable (preserving icon sizes and spacing) and scale mobile text classes down cleanly by ~12–15%.
  - *Why*: Directly satisfies the asymmetric sizing goal ("mobile icons are good, text slightly too big; PC both icons and text slightly too small") without breaking touch-target padding or chart geometry.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     UNISPEND PRO SINGLE-FILE RUNTIME                         │
├──────────────────────────────────────────────────────────────────────────────┤
│  TOP HEADER (<header>)                                                       │
│  ┌───────────────────────┬──────────────────────────┬──────────────────────┐ │
│  │ Zone 1: Brand Anchor  │ Zone 2: Centered Nav     │ Zone 3: Quick Bar    │ │
│  │ • Icon + Sync Dot     │ • Sliding Active Pill    │ • Wallet Balance     │ │
│  │ • "UniSpend Pro"      │ • 5 Concise Tabs         │ • Sync Trigger       │ │
│  │ • Compact Sync Pill   │   (Overview..Ledger)     │ • PIN Lock (if on)   │ │
│  │                       │                          │ • [Tools Popover ▾]  │ │
│  └───────────────────────┴──────────────────────────┴──────────┬───────────┘ │
│                                                                ▼             │
│                                              ┌─────────────────────────────┐ │
│                                              │ PC Tools Popover / Mob Row2 │ │
│                                              │ Currency · Time · Caps      │ │
│                                              │ Mode · Themes · Hints · CSV │ │
│                                              └─────────────────────────────┘ │
├──────────────────────────────────────────────────────────────────────────────┤
│  MAIN VIEWPORT (<main>) — Directional Tab Animator                           │
│  switchTab(next) ──► compare TAB_ORDER index ──► slide-left / slide-right    │
│                  ──► move #pcTabSlider & #mobTabSlider (translate3d)         │
├──────────────────────────────────────────────────────────────────────────────┤
│  THEME ENGINE (7 Presets × Dark/Light)                                       │
│  classic · emerald · violet · amber · slate · [stark] · [cyberpunk]          │
│  CSS Custom Properties (--usp-accent, --usp-accent-grad, HUD borders/glows)  │
├──────────────────────────────────────────────────────────────────────────────┤
│  MOBILE CLOUD SYNC SHEET (#syncModal)                                        │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │ Fixed Header (Title + Close)                                            │ │
│  ├─────────────────────────────────────────────────────────────────────────┤ │
│  │ Scrollable Body (min-h-0 flex-1 overflow-y-auto)                        │ │
│  │  1. Live Sync Status Banner                                             │ │
│  │  2. Safe Sync Mode Grid (1-col mobile / 2-col PC):                      │ │
│  │     [ Load Cloud Vault (Safe) ]  [ Merge Local + Cloud ]                │ │
│  │  3. Token + Gist ID + Session-Only Toggle                               │ │
│  │  4. Encrypted Pairing Key & Data Shield / Switch Account                │ │
│  ├─────────────────────────────────────────────────────────────────────────┤ │
│  │ Sticky Action Footer: [Connect & Load/Merge] [Pull] [Push] [Done]       │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **Theme Preferences (`store.state.preferences`)**: Extend `VALID_THEME_IDS` with `"stark"` and `"cyberpunk"`, keeping full backward compatibility with persisted localStorage states and encrypted GitHub Gist vaults.
- **Navigation State (`store.activeTab`, `previousTabIndex`)**: Track the last active tab index (`0..4`) to compute slide direction (`+1` forward / `-1` backward) on every `switchTab()` call and re-sync slider indicator coordinates on `resize` and badge updates.
- **Tools Popover State (`isDesktopToolsOpen`)**: Lightweight transient UI state controlling `#pcToolsPopover` visibility and `aria-expanded` on `#pcToolsMenuBtn`, automatically closing when clicking outside, pressing `Escape`, or opening any modal (`openBudgetModal`, `openCustomizeModal`, `openWalletModal`, `openSyncModal`).

### Interactive Component & State Mapping

| Interactive Trigger | State Mutation / Action | Visual & Accessibility Feedback |
| :--- | :--- | :--- |
| **PC / Mobile Nav Tab Click** | Updates `store.activeTab`, computes directional delta, triggers lazy tab render | `#pcTabSlider` / `#mobTabSlider` glides via `translate3d`; active panel animates in from left or right |
| **PC `Tools` Button Click** | Toggles `#pcToolsPopover` open/closed (`aria-expanded`) | Smooth scale-fade popover reveal; outside click or `Escape` dismisses cleanly |
| **Stark HUD / Cyberpunk Theme Card** | Sets `preferences.theme`, updates `data-theme`, `meta[name="theme-color"]`, persists & syncs | Instant palette, HUD surface, chart palette, and slider accent update across Dark & Light modes |
| **Mobile Sync Mode Toggle (`Load` / `Merge`)** | Calls `setSyncConnectMode('load' \| 'merge')`, updates active card & footer CTA label | Full-width stacked mobile cards with crisp active accent ring; sticky footer CTA updates immediately |
| **Window Resize / Badge Count Change** | Recomputes active tab pill offset and width via `positionTabSliders()` | Sliding active indicator stays pixel-aligned across breakpoint transitions |
