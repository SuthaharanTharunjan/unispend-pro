# UniSpend Pro — Scroll-Hiding Mobile FAB & True Full-App Theme Integration

This upgrade restores a clean 5-tab mobile bottom dock paired with a sleek bottom-right circular `+` button that smoothly hides while scrolling down, and extends all 6 Dark/Light themes across every tab, chart, calendar, table, and modal so switching themes transforms the entire application end-to-end.

## User Review & Critical Decisions

> [!IMPORTANT]
> All core product preferences were confirmed prior to planning and are locked into this design:

- **Mobile Quick-Add Button**: Remove the center `+` slot from the mobile bottom bar, restore the balanced 5-tab dock (`Home · Calendar · Insights · Hub · Ledger`), and place a compact circular `+` button at the bottom-right that smoothly hides when scrolling down and reappears on scroll up or near the top.
- **Full-App Theme Re-Skin**: Switching among the 6 themes (*Obsidian Gold*, *Nordic Mint*, *Midnight Cobalt*, *Stark Arc HUD*, *Iron Man Mark*, and *Cyberpunk Neon* in both Dark and Light modes) will transform every card, inner subpanel, table header, calendar cell, Chart.js series, primary button, active pill, and modal across all 5 tabs.
- **Deeper Overview Integration**: Elevate the Overview tab alongside Analytics, Insights, Hub, Ledger, and Modals so every page shares one cohesive theme identity instead of falling back to generic slate-and-sky styling.

---

## 1. Overview & Core Concept

- **What It Does**: Eliminates the visual disconnect where Overview looked partially themed while Analytics, Insights, Hub, Ledger, and Modals remained stuck in generic blue-slate, and fixes mobile quick-add ergonomics by moving `+` to an unobtrusive, scroll-aware bottom-right floating circle.
- **Target Audience / Persona**: University students managing daily cash/bank spending, calendars, group bill splits, and budgets across both desktop browsers and installed mobile PWAs.
- **Key Value**: Every screen feels intentionally crafted in the user's chosen theme (Quiet Luxury or Stark/Iron Man/Cyberpunk), while mobile reading stays completely unobstructed during scroll.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Mobile Reading & Quick Add**:
   - The mobile bottom bar shows 5 spacious, evenly spaced tabs (`Home`, `Calendar`, `Insights`, `Hub`, `Ledger`) with crisp single-weight SVG icons and a subtle tonal sliding highlight.
   - Above the bottom-right corner floats a compact `48×48px` circular `+` button styled with the active theme's primary gradient.
   - Scrolling down smoothly slides and fades the `+` button away (compositor-only `transform` + `opacity`) so it never covers numbers or text. Scrolling up slightly, returning near the top, or switching tabs glides it smoothly back into thumb reach.
2. **Instant Full-App Theme Transformation**:
   - Opening **Tools → Themes & Glass** and picking any of the 6 themes immediately re-skins:
     - **Overview**: Wallet cards, Safe Pocket strip, 4 KPI cards & icon chips, Magic Bar & 1-tap chips, Quick Log form, Top Insight banner, and Recent Activity header/actions.
     - **Analytics & Calendar**: Calendar frame, active/today date cells, heat-intensity accent ramps, Day Inspector panel, Weekly/Monthly segmented control, 14-day pulse bar accents, Category Audit table header, and all 3 Chart.js graphs (Essential vs. Optional trend bars, Budget comparison bars, tooltips, and gridlines).
     - **Insights**: Header toolbar, Adjust Caps action, recommendation cards, and inner action callouts.
     - **Student Hub**: Bill Splitter, Direct IOU panel, Recurring Bills, Affordability Simulator, Monthly Incomes, Savings Goals, and all primary submit buttons.
     - **Ledger**: CSV import dropzone, Encrypted Backup / Snapshot panels, search/filter bar, table header, and row hover surfaces.
     - **All Modals**: Sync, Budget Caps, Wallet Manager, Customization Studio, Onboarding Tour, PIN Lock, and confirmation dialogs (headers, footers, inner panels, active modal tabs, and submit buttons).

### Visual Identity & Theme System
- **Aesthetic Direction**: Quiet Luxury Fintech structure (single-elevation cards, whisper-thin `1px` hairlines, generous spacing, tabular numerals, zero thick `border-l-4` stripes, one high-contrast primary CTA per action group) powered by semantic theme tokens.
- **Expanded Theme Token Architecture** (applied identically in Dark and Light modes):
  - *Canvas & Layered Surfaces*: `--usp-bg`, `--usp-surface` (primary cards & modals), `--usp-surface-2` (subpanels, modal headers, table headers, segmented tracks), `--usp-surface-hover`, and `--usp-input-bg`.
  - *Hairlines & Separators*: `--usp-border` and `--usp-border-subtle` (replacing hardcoded `border-slate-800` / `border-sky-500/25` everywhere).
  - *Theme Accents & Gradients*: `--usp-accent`, `--usp-accent-strong`, `--usp-accent-2` (secondary theme accent for dual-tone themes like Stark Arc Gold, Iron Man Crimson/Gold, Cyberpunk Teal/Magenta), `--usp-accent-fg`, `--usp-accent-soft`, `--usp-accent-border`, and `--usp-accent-grad`.
  - *Chart & Calendar Data Tokens*: `--usp-chart-primary`, `--usp-chart-secondary`, `--usp-chart-muted`, `--usp-chart-grid`, `--usp-chart-tooltip` read live by Chart.js whenever the theme or Dark/Light mode changes.
- **Typography & Hierarchy**: Existing display/body sans pairing with strict `tabular-nums` monospace figures on every balance, KPI, calendar amount, and ledger cell; clean single-line controls (`whitespace-nowrap shrink-0`).
- **Interactive Feedback & Motion**:
  - Scroll-aware FAB hide/reveal settles in `180ms` using GPU-composited `transform` and `opacity` only (`prefers-reduced-motion` respected).
  - Passive scroll listener with `requestAnimationFrame` throttling guarantees zero scroll jank on older mobile phones.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Scroll-Hiding Bottom-Right Circle FAB vs. Dock-Integrated `+`**
  - *Chosen Approach*: Restore the 5-tab mobile bottom dock and use a compact `48×48px` circular bottom-right FAB that hides automatically on downward scroll and reappears on upward scroll, top-of-page, or tab switch.
  - *Why*: Eliminates the cramped 6-slot bottom bar while solving the original text-overlap annoyance during scrolling. Keeps total mobile sticky chrome well within ergonomic limits.
  - *Alternatives Considered*: Keeping `+` in the bottom bar (rejected by user as visually awkward); placing `+` in the top header (harder one-handed thumb reach on tall phones).

- **Decision 2: Semantic CSS Surface Binding + Targeted Component Tokenization vs. Hardcoded Utility Swaps Alone**
  - *Chosen Approach*: Combine a clean theme-token CSS layer (mapping standard dark/light nested panels, modal headers/footers, table headers, dividers, and focus rings to `--usp-*` tokens) with direct class upgrades on all primary/secondary buttons, calendar states, segmented toggles, KPI icon chips, and live Chart.js theme palettes.
  - *Why*: Prevents any dynamically rendered card (IOUs, recurring bills, goals, calendar days, ledger rows) or modal from leaking generic blue-slate colors when switching themes, while keeping semantic finance colors (emerald income/healthy, amber warning, rose overspend) legible and unambiguous.
  - *Alternatives Considered*: Only restyling static HTML cards (leaves dynamically rendered JS rows, charts, and modals mismatched); tinting semantic positive/negative status colors to match theme hues (hurts financial readability).

- **Decision 3: Live Chart.js & Calendar Theme Re-Rendering**
  - *Chosen Approach*: Expand the chart theme token helper to read computed `--usp-*` CSS variables from the active theme, and trigger clean chart + calendar refreshes whenever the theme or Dark/Light mode changes.
  - *Why*: Makes Analytics feel natively designed for each theme rather than a fixed sky-blue chart embedded inside an Obsidian Gold or Iron Man screen.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Active Theme & Mode State (DOM Root)                 │
│     html[data-theme="obsidian|mint|cobalt|stark|ironman|cyberpunk"]     │
│     html.dark | html.light      +      html[data-glass="on|off"]        │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌───────────────────┐ ┌──────────────────────┐ ┌─────────────────────────┐
│ CSS Token Layer   │ │ Live Canvas & JS UI  │ │ Scroll-Aware Mobile FAB │
│ • --usp-surface*  │ │ • Chart.js theme     │ │ • Passive scroll + rAF  │
│ • --usp-border*   │ │   palette reader     │ │ • Down > 8px -> hide    │
│ • --usp-accent*   │ │ • Calendar selected/ │ │ • Up > 6px / top -> show│
│ • Modals, Tables, │ │   today accents      │ │ • Tab switch -> show    │
│   Subpanels, CTAs │ │ • Dynamic Hub/Ledger │ │ • 5-tab clean mob dock  │
└───────────────────┘ └──────────────────────┘ └─────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│        Unified 5-Tab Workspace & 9 Modals (100% Theme-Cohesive)         │
│  [Overview] · [Analytics & Charts] · [Insights] · [Hub] · [Ledger]      │
│  + Sync · Budget · Wallet · Customize · Onboarding · PIN · Dialogs      │
│  + Offline-Safe Single HTML + PWA Cache Sync (GitHub Pages & file://)   │
└─────────────────────────────────────────────────────────────────────────┘
```

- **State & Persistence**: No breaking schema changes; existing saved theme preferences, legacy theme migrations, wallet balances, and GitHub Gist sync vaults remain 100% compatible.
- **Interactive Component & State Mapping**:
  - **FAB Scroll Controller**: Tracks `lastScrollY` inside a passive scroll handler scheduled via `requestAnimationFrame`; toggles `.is-fab-hidden` on `#mobileQuickAddFab` with hysteresis thresholds (`> 8px` down past `40px` to hide, `< -6px` up or `<= 36px` from top to show) and resets visible on `switchTab()`.
  - **Theme Switch Pipeline (`applyPreferencesToDOM`)**: Updates `data-theme`, `dark`/`light`, and `<meta name="theme-color">`, updates active segmented toggles (`Weekly`/`Monthly`, `Dark`/`Light`, `Density`), and marks/re-renders Chart.js canvases and calendar highlights using live computed `--usp-*` tokens.
  - **PWA Cache Update**: Increments the Service Worker cache name so installed mobile PWAs immediately pick up the new FAB and full-app themes on next launch.
