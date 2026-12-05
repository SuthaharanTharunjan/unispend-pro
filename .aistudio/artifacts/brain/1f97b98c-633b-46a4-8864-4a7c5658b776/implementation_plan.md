# UniSpend Pro — 2-Strip PC Header, Sync & Multi-Account Fix, Mobile Typography & Repo Cleanup

Upgrade the desktop top bar into a spacious 2-strip layout so **UniSpend Pro** never truncates on PC screens, fix the critical Cloud Sync bugs that corrupt balances when connecting an existing Gist on a new device or mix data when switching GitHub API tokens/accounts, refine the mobile typography scale so text looks crisp and well-proportioned, complete a full bug sweep, and clean up the repository with a clear README.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> This revised plan incorporates all confirmed choices from clarification **plus** the three critical fixes you just flagged: mobile font proportions, accurate wallet balance sync when linking an existing Gist on a new device, and clean multi-account switching when changing GitHub API credentials.

- **Confirmed Decision 1 — 2-Strip PC Desktop Header**: Top strip hosts **Brand + Sync Status** on the left and **Filters + Action Controls** on the right; a dedicated **Bottom Navigation Strip** directly underneath holds the 5 workspace tabs (`Overview`, `Calendar & Graphs`, `Insights`, `Student Hub`, `Ledger & Backup`). Mobile keeps its compact 2-row header and thumb-friendly bottom tab bar.
- **Confirmed Decision 2 — Safe Existing-Gist Linking & Clean Multi-Account Switching**: Connecting an existing Gist on a new device or switching to a different GitHub Token / Gist ID defaults to **Load Cloud Vault (Replace Local)** via a read-only `GET`—preserving exact remote balances and never mixing previous-account or starter local data into the newly connected Gist.
- **Confirmed Decision 3 — Refined Mobile Typography Scale**: Remove the aggressive mobile `!important` font overrides that inflated small labels/badges to nearly match headings, restoring a crisp, harmonious typographic hierarchy on phones with clean sans-serif display/body rendering and tabular monospace figures.
- **Confirmed Decision 4 — Clean Repository with Preview Support + README**: Remove unused attachments, stale lockfiles, unused environment templates, and extraneous dependencies while keeping the minimal preview/build setup and adding a clean README.
- **Confirmed Decision 5 — Comprehensive 4-Area Bug Sweep**: Fix audited defects across tabs/modals, mobile spacing/scroll, charts/filters/themes/currency, and Cloud Sync/encryption/PIN lock.

---

## 1. Overview & Core Concept

- **What It Does**: Eliminates desktop brand truncation, makes GitHub Gist Cloud Sync 100% reliable across new devices and multiple separate accounts, polishes mobile typography for effortless readability, closes audited UI/state bugs, and leaves a tidy single-file repository ready for PC double-click or GitHub Pages.
- **Target Audience / Persona**: University students using UniSpend Pro across PC and mobile—including users switching between multiple GitHub Gist accounts (e.g., personal vs. shared/test vaults) or setting up a new phone/laptop against an existing cloud backup.
- **Key Value**: Balances stay 100% exact when linking a new device, switching GitHub API tokens cleanly views each account without cross-contamination, mobile text feels native and balanced, and desktop branding reads cleanly at every width.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Desktop PC Navigation (1024px–1920px+)**:
   - **Strip 1**: Full **UniSpend Pro** wordmark (`whitespace-nowrap shrink-0`, never truncated to `UniSp...`) and live sync status pill on the left; Currency selector, Period filter, and compact action buttons (`Sync`, Wallet Cash, `Caps`, Light/Dark, Customize, Help Hints, Lock, `CSV`) on the right.
   - **Strip 2**: Directly below a subtle hairline divider, all 5 workspace navigation tabs (`Overview`, `Calendar & Graphs`, `Insights`, `Student Hub`, `Ledger & Backup`) sit cleanly on one uncluttered strip.
2. **Linking an Existing Gist on a New Device (Zero Balance Drift)**:
   - User opens UniSpend Pro on a new phone or PC, opens **Cloud Sync**, pastes their GitHub Token (and optional Gist ID or Pairing Key), and clicks **Connect & Load Vault**.
   - Instead of merging the new device's starter/default state or overwriting the Gist's older wallet baseline with a fresh `$0` timestamp, the app performs a clean **Load from Cloud (Replace Local)** pull—loading the exact remote Cash/Bank balances, expenses, budgets, preferences, and history verbatim without issuing a destructive `PATCH` on connect.
3. **Viewing Different Accounts by Changing GitHub API Token / Gist ID**:
   - Inside the Cloud Sync modal, users can switch to a different GitHub Token or Gist ID at any time.
   - Because each connection tracks the active vault fingerprint (Gist ID + token hash), connecting a **different** account automatically switches in clean **Load Cloud Vault** mode (replacing local workspace with the new account's remote vault and never pushing Account A's data into Account B's Gist).
   - **Disconnect** also provides both **Disconnect (Keep Local Copy)** and **Disconnect & Reset Workspace** so users can cleanly sign out of an account before viewing another.
   - An explicit optional **Merge Local + Cloud** mode remains available strictly when a user intentionally wants to merge offline entries made on the same account.
4. **Crisp Mobile Typography & Spacing (320px–767px)**:
   - Micro-labels, pills, and bottom nav captions return to clean, well-proportioned sizes (`10px–11px`) instead of being forcibly blown up to `12px–13.5px` via `!important` overrides.
   - Headings (`16px–20px`), KPI balances (`tabular-nums` monospace), and body copy (`13px–14px`) follow a clear visual hierarchy with balanced line-heights and comfortable `44px` tap targets, while keeping `16px` strictly on text inputs to prevent iOS Safari zoom.

### Visual Identity & Theme
- **Aesthetic Direction**: Clean personal finance dashboard preserving UniSpend Pro's untouched **Classic Dark** default plus its 4 curated themes (`Emerald`, `Violet`, `Amber`, `Slate`) and full Light Mode counterparts.
- **Typography & Tabular Discipline**: Crisp geometric sans (`Plus Jakarta Sans` with polished native system-UI fallbacks `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`) paired with `JetBrains Mono` (`font-variant-numeric: tabular-nums`) for all financial balances, counters, and ledger figures.
- **Color Palette & Surface Hierarchy**: Deep slate canvas (`#070b14`) in dark mode and soft neutral canvas in light mode, single-elevation glass cards, crisp `1px` hairline dividers between desktop Strip 1 and Strip 2, and semantic status colors (`Emerald`, `Amber`, `Rose`) always paired with explicit labels and Phosphor Duotone icons.

### Interactive Feedback & Motion
- Clear sync mode indicator and non-destructive feedback toast showing whether a vault was **Loaded cleanly from Cloud** vs **Merged & Synced**.
- Fast `<= 200ms` transitions, instant custom dropdown label synchronization on filter/currency changes, and immediate Chart.js redraws when switching Dark/Light mode or currency.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Read-Only Replace-on-Connect for Existing Gists & Account Switches**
  - *Chosen Approach*: When linking an existing Gist on a new device or switching to a different GitHub Token / Gist ID, perform a read-only `GET` and hydrate state cleanly (`replaceMode = true`) without merging local state or immediately `PATCH`ing back over the cloud Gist. Provide an explicit toggle for **Merge Local + Cloud** only when intentionally combining offline edits from the same account.
  - *Why*: Previously, any onboarding click, currency selection, or starter state on a new device caused `isUntouchedDefaultState()` to return `false` and set a newer `baselineUpdatedAt`, causing the new device's `$0` or demo wallet to beat the cloud Gist's real balance—and immediately `PATCH` that wrong balance back to GitHub. Likewise, changing API tokens merged Account A's local `localStorage` straight into Account B's Gist. Replace-on-connect eliminates both bugs completely.
  - *Alternatives Considered*: Keeping automatic bidirectional merge on every connect was rejected because cross-account merges and stale-clock baseline overrides silently corrupt financial balances.

- **Decision 2 — Dedicated 2-Strip Desktop Header**
  - *Chosen Approach*: Split desktop (`>= 1024px`) `<header>` into Strip 1 (Brand + Filters/Actions) and Strip 2 (5 Navigation Tabs) separated by a hairline border.
  - *Why*: Eliminates `UniSp...` truncation on `1024px–1440px` PC screens while preserving instant one-click access to every control.

- **Decision 3 — Balanced Proportional Mobile Typography**
  - *Chosen Approach*: Replace the blunt `@media (max-width: 639px)` `!important` font-size overrides with proportional sizing and a crisp sans/mono font stack (`Plus Jakarta Sans` + native system UI + `JetBrains Mono` tabular figures).
  - *Why*: Removes the awkward, bloated appearance of mobile pills, sub-labels, and bottom navigation captions while keeping inputs zoom-safe and body copy comfortable to read.

- **Decision 4 — Lean Repository with Minimal Preview Config & README**
  - *Chosen Approach*: Delete orphaned screenshot assets, unused lockfiles, unused environment templates, and extraneous dependencies while retaining minimal preview/build validation scripts and adding a clear `README.md`.
  - *Why*: Keeps the repository super clean for GitHub Pages and solo maintenance without breaking live preview or build checks.

---

## 4. Technical Architecture & Data Strategy

### Architecture & Sync Isolation Diagram

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                     Self-Contained Single HTML App                       │
├──────────────────────────────────────────────────────────────────────────┤
│  STICKY HEADER SHELL                                                     │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ Strip 1: [UniSpend Pro (no-wrap) + Sync Pill] <──> [Filters+Tools] │  │
│  ├────────────────────────────────────────────────────────────────────┤  │
│  │ Strip 2 (Desktop >= 1024px): [5 Workspace Navigation Tabs]         │  │
│  └────────────────────────────────────────────────────────────────────┘  │
├──────────────────────────────────────────────────────────────────────────┤
│  CLOUD SYNC & MULTI-ACCOUNT ISOLATION ENGINE                             │
│                                                                          │
│   Connect Existing Gist / New Token?                                     │
│    ├── Different Account OR New Device OR "Load Cloud" selected:         │
│    │     GET Gist ──▶ Clean Replace Local (exact wallet + ledger)        │
│    │     (NO cross-account merge, NO destructive PATCH on connect!)      │
│    │                                                                     │
│    └── Same Account Ongoing Sync / Explicit "Merge Local + Cloud":       │
│          GET Gist ──▶ Safe Wallet & Collection Merge ──▶ PATCH Gist      │
├──────────────────────────────────────────────────────────────────────────┤
│  BUG-HARDENED INTERACTION LAYER                                          │
│   • Custom Selects synced on every programmatic filter/currency reset    │
│   • Charts auto-refresh on Dark/Light, Theme, and Currency switches      │
│   • Single PIN Lock button per viewport + Escape guard while locked      │
│   • Proportional Mobile Typography + Safe-Area Bottom Nav Clearance      │
└──────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State
- **Account Vault Fingerprint**: Store `connectedAccountKey` (the active `gistId` + short non-reversible token prefix/hash) alongside sync settings so the app always knows whether a newly pasted API token or Gist ID is the **same account** or a **different account**.
- **Exact Wallet State Preservation**: In `replaceMode`, hydrate `wallet.cashBaseUSD`, `wallet.bankBaseUSD`, `baselineCashUSD`, `baselineBankUSD`, `baselineUpdatedAt`, `ops`, `absorbedOpIds`, `transfers`, and `history` directly from the remote vault without replaying stale local operations or overriding timestamps. In same-account merge mode, protect against an untouched/zero-balance device overriding an older populated remote baseline.

### Interactive Component & State Mapping
- **Desktop 2-Strip Header**: Removes `lg:flex-nowrap` cramming and `truncate` on `<h1>` on desktop (`whitespace-nowrap shrink-0`); places the 5-tab `<nav>` in Strip 2 (`hidden lg:flex`) beneath a subtle hairline divider.
- **Cloud Sync Modal & Multi-Account Switcher**:
  - Adds a clean **Connection Behavior** selector (`Load Cloud Vault (Recommended)` vs `Merge Local Into Cloud`) that automatically defaults to **Load Cloud Vault** whenever connecting an existing Gist or switching API credentials.
  - Updates `connectAndSyncGist()` so connecting an existing Gist in Load mode performs a clean read-only `GET` + `replaceMode = true` hydration (refreshing currency selector, custom selects, preferences, wallets, and active charts) without pushing local leftovers back to GitHub.
  - Upgrades `disconnectCloudSync()` to offer a clean **Disconnect & Clear Local Data** option alongside **Disconnect (Keep Local)** so switching accounts is frictionless and transparent.
  - Fixes `findExistingVaultGist()` and token-change handling so changing the API token with an empty Gist ID cleanly discovers that new account's own vault rather than reusing the previous account's Gist ID.
- **Mobile Typography & Layout Polish**:
  - Removes the oversized `!important` mobile overrides on `.text-[9px]`, `.text-[10px]`, `.text-[11px]`, `.text-xs`, and `.text-sm`.
  - Updates the font stack to `Plus Jakarta Sans` + clean native system UI + `JetBrains Mono` (`tabular-nums`) and verifies balanced sizing across headers, KPI cards, wallet cards, ledger rows, bottom nav, and modals.
- **Cross-App Bug Sweep**:
  - **Duplicate Mobile Lock Button**: Restricts `#headerLockBtn` strictly to `sm:`+ (`hidden sm:inline-flex` when PIN active) while `#mobHeaderLockBtn` renders strictly inside the mobile-only strip.
  - **Stale Custom Select Labels**: Calls `syncCustomSelects()` inside `resetLedgerFilters()`, `filterLedgerByCategory()`, `handleCurrencyChange()`, `editExpense()`, `resetExpenseForm()`, and `mergeRemoteVaultPayload()` so visible custom dropdown labels always match active state.
  - **Chart & Theme Sync**: Re-renders active Analytics charts whenever `setColorMode()`, `setThemePreset()`, or `handleCurrencyChange()` runs so axis labels, grids, and tooltips immediately reflect the new theme and currency.
  - **PIN Lock Escape Guard**: Blocks `Escape` from closing background modals while `#pinLockOverlay` is visible, and clarifies Web Crypto messaging if opened in a restricted browser context.
- **Repository Cleanup & README**:
  - Removes orphaned screenshot attachments, leftover duplicate lockfiles, unused environment templates, and extraneous dependencies; trims ignore rules; creates a clear `README.md` documenting local double-click usage, GitHub Pages hosting, multi-account Cloud Sync, and security features.
