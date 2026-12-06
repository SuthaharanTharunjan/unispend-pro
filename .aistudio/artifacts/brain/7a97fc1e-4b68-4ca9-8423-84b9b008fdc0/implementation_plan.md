# Overview Hero Personalization, Bento Cleanup & Theme-Reactive Spend Bar

This refinement streamlines the Overview workspace by removing the three visual bento showcase cards (Cashflow Wave, Activity by Day, and Category Mix & Balance), upgrading the hero heading to a personalized **"Welcome back, [Username]"** greeting editable in settings, and making the selected segmented spend allocation bar dynamically react to the active theme's accent colors across all 7 themes in Dark and Light modes.

## User Review & Critical Decisions

> [!IMPORTANT]
> All scope choices below reflect your confirmed preferences. Review and approve to apply these targeted changes cleanly while keeping all existing financial data, cloud sync, themes, and single-file offline behavior intact.

- **Confirmed Decision 1 — Editable Username Greeting**: Replace `"Campus Wealth, Overview"` with `"Welcome back, <username>"` defaulting to `"Student"`, editable directly from Customization Studio (and via a subtle quick-edit tap on the username itself) and persisted in saved preferences (including Cloud Sync & encrypted vault backups).
- **Confirmed Decision 2 — Complete Removal of the 3 Showcase Cards**: Permanently remove the **Cashflow Wave**, **Activity by Day**, and **Category Mix & Balance** cards from the Overview tab, along with their dead markup, Chart.js spline logic, unused helper functions, and Customization Studio visibility toggle so the Overview page stays fast, minimal, and focused.
- **Confirmed Decision 3 — Theme-Reactive Segmented Spend Bar**: Replace the hardcoded violet gradients and stripes inside the selected segmented spend bar (`#heroSegBarsRow`) with semantic theme tokens (`--usp-accent`, `--usp-accent-strong`, `--usp-accent-2`, and `--usp-accent-border`) so switching between Noir Violet, Obsidian Gold, Mint, Cobalt, Stark, Ironman, or Cyberpunk immediately re-colors the bar in both Dark and Light modes.

---

## 1. Overview & Core Concept

- **What It Does**: Declutters the Overview landing experience so your liquid balance, segmented spend bar, wallet accounts, Today's Safe Pocket, Magic Bar, and recent activity sit immediately above the fold without visual bloat, while adding a warm personal greeting and full theme harmony.
- **Target Audience / Persona**: University students using UniSpend Pro daily on desktop and mobile who want an ultra-clean, distraction-free luxury financial cockpit that adapts cleanly to whichever of the 7 themes they choose.
- **Key Value**: Faster first paint, cleaner vertical hierarchy on mobile and desktop, personalized greeting that syncs across devices, and true theme cohesion on the hero spend bar.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Personalized Greeting**: On load, the hero `<h2>` reads `Welcome back, Student` (with `"Student"` styled in the muted editorial contrast tone). Clicking/tapping the username opens a clean in-app prompt or focuses the **Display Name** input in Customization Studio so the user can change it anytime (trimmed to 32 characters, defaulting gracefully back to `"Student"` if cleared).
  2. **Theme-Reactive Spend Allocation Bar**: When switching themes or toggling Dark/Light mode, the primary solid spend block shifts to a rich gradient driven by `--usp-accent-strong` -> `--usp-accent` with matching glow, the secondary striped micro-tick block renders in the theme's accent color (`--usp-accent` / `--usp-accent-2`), and the remaining "Other" striped block stays balanced in high-contrast muted ticks.
  3. **Streamlined Overview Flow**: Immediately below the Hero Balance & Wallet Band, the user flows straight into Today's Safe Pocket, the Magic Bar + 1-Tap Chips, Quick Expense Entry, and Recent Activity — with zero unused chart canvases or orphan settings toggles left behind.
- **Visual Identity & Theme**:
  - *Aesthetic Direction*: High-contrast luxury editorial minimalism matching the Loud / Fitonist aesthetic.
  - *Color Palette & Mood*: Driven exclusively by semantic CSS tokens (`--usp-accent`, `--usp-accent-strong`, `--usp-accent-2`, `--usp-accent-border`, `--usp-text-primary`, `--usp-text-muted`) across all 7 themes in both Dark and Light modes — zero hardcoded violet hex codes in the spend bar.
  - *Typography & Hierarchy*: Display greeting in `Plus Jakarta Sans` (`700`, tight `-0.03em` tracking) with the muted contrast span for the user's name, paired with `JetBrains Mono` tabular figures for balances and percentages.
- **Interactive Feedback & Motion**:
  - Hovering the editable username shows a subtle pencil hint and accent underline; saving displays a confirmation toast and updates the heading instantaneously.
  - Hovering or tapping segments in the spend bar retains brightness lift and instant ledger category filtering.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Storing `displayName` inside Preferences**:
  - *Chosen Approach*: Add `displayName` (default `"Student"`, sanitized to max 32 plain-text characters) directly to the persisted `preferences` object.
  - *Why*: Automatically inherits local persistence, Reset Customizations support, JSON Vault export/import, and GitHub Gist Cloud Sync with zero extra storage keys or schema migrations.
  - *Alternatives Considered*: Separate `localStorage` key — rejected because it would not sync across devices or back up cleanly.
- **Decision 2 — Full Code & CSS Pruning of Removed Showcase Cards**:
  - *Chosen Approach*: Remove the entire `#sectionLuxuryVisuals` markup, its dedicated CSS rules (heatmap, treemap, rings), its JS render/resize hooks (`renderOverviewSplineChart`, `renderOverviewHeatmap`, `renderOverviewTreemapAndRings`, `setMixCardMode`, `previewHeatmapCell`), and its Customization Studio toggle.
  - *Why*: Eliminates wasted DOM rendering, memory overhead, and dead Chart.js instances while keeping the single self-contained HTML bundle lean and snappy on mobile.
  - *Alternatives Considered*: Hiding via CSS `display: none` — rejected because it leaves unnecessary work running on every expense update and clutters Customization Studio.
- **Decision 3 — Pure CSS Semantic Token Binding for the Spend Bar**:
  - *Chosen Approach*: Bind `.usp-seg-block-solid` and `.usp-seg-block-striped` directly to `--usp-accent-strong`, `--usp-accent`, and `--usp-accent-border` in CSS rather than computing colors in JS.
  - *Why*: Zero-latency repaint on theme/mode switches with zero flash of unstyled colors, working reliably offline across all browsers.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Persisted Preferences State                          │
│  theme (7 presets) │ colorMode (dark/light) │ displayName ("Student")   │
└──────────────┬────────────────────────────────────────┬─────────────────┘
               │ applies CSS tokens & DOM text          │ updated via
               ▼                                        │
┌──────────────────────────────────────┐   ┌────────────┴─────────────────┐
│  Overview Hero Band (#sectionWallet) │   │  Customization Studio &      │
│  ┌────────────────────────────────┐  │   │  Inline Quick-Edit Prompt    │
│  │ <h2>Welcome back, [Name] ✎</h2>│  │   │  • Display Name text input   │
│  ├────────────────────────────────┤  │   │  • 7 Theme Accent Selectors  │
│  │ Total Balance + Action Pills   │  │   │  • Overview Section Toggles  │
│  ├────────────────────────────────┤  │   │    (Luxury Bento removed)    │
│  │ Segmented Spend Bar            │  │   └──────────────────────────────┘
│  │  • Block 1: Solid Accent Grad  │  │
│  │  • Block 2: Striped Accent     │  │
│  │  • Block 3: Muted Neutral Tick │  │
│  ├────────────────────────────────┤  │
│  │ Dual Wallet Strip + Cap Card   │  │
│  └────────────────────────────────┘  │
└──────────────────────────────────────┘
               │ (Removed: #sectionLuxuryVisuals bento row)
               ▼
┌──────────────────────────────────────┐
│  Today's Safe Pocket → Magic Bar →   │
│  Expense Form & Recent Activity      │
└──────────────────────────────────────┘
```

- **Data Model & State**:
  - `preferences.displayName`: String, sanitized and trimmed (fallback `"Student"` when blank, capped at 32 chars). Preserved in `buildDefaultPreferences`, `sanitizePreferences`, `resetCustomizationsToDefaults`, and Cloud Sync merges.
  - Remove `preferences.hiddenSections.luxuryVisuals` from defaults, sanitizer, DOM application, and Customization Studio modal.
- **Interactive Component & State Mapping**:
  - **Hero `<h2>` Username**: Clicking the username invokes `promptEditDisplayName()` (using the existing in-app secure dialog modal — never `window.prompt`), updating `preferences.displayName`, re-rendering the greeting, and persisting state.
  - **Customization Studio Display Name Input**: Bound input in Customization Studio updates `preferences.displayName` live via `setDisplayName(val)` with immediate header preview and persistence.
  - **Hero Segmented Spend Bar (`#heroSegBarsRow`)**: CSS classes `.usp-seg-block-solid`, `.usp-seg-block-striped`, and `.usp-seg-block-muted` read `--usp-accent-strong`, `--usp-accent`, and `--usp-accent-border` directly from the active `html[data-theme]` + `html.light` token layer; period filter buttons and category-click filtering continue working unchanged.
  - **Dashboard Render Pipeline**: `updateDashboard()` calls a lean `renderHeroSummaryWidgets(...)` that updates only the hero delta badge, period summary, and segmented spend allocation bar, with all Spline Wave / Heatmap / Treemap / Rings code and window exports cleanly removed.
