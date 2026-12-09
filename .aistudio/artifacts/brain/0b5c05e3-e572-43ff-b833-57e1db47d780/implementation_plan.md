# App-Wide Tactile Spring Motion & Micro-Interaction Upgrade

Upgrade UniSpend Pro with a cohesive, Apple-inspired spring animation language across modals, sheets, drawers, controls, tab transitions, data lists, calendar cells, progress bars, KPI numeric readouts, and toast notifications—tuned for crisp responsiveness on desktop and faster, lightweight timings on mobile.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All core motion preferences were confirmed during discovery and are locked into this plan. Review the scope below and click **Proceed** to begin implementation, or request any adjustments before code changes start.

- **Confirmed Motion Personality**: **Crisp & tactile Apple-like springs** — subtle micro-overshoot on arrival/hover paired with clean, damped zero-wobble settles on exit and fast tactile press compression.
- **Confirmed Animation Scope (Full Suite)**:
  1. **Modals, drawers, and bottom sheets** — smooth spring entrance *and* graceful animated dismissal instead of abrupt hiding.
  2. **Buttons, toggles, and tab switching** — springy active tab sliders, directional view transitions, tactile button press physics, and snappy toggle switches.
  3. **Ledger rows, calendar days, and progress bars** — smooth entry choreography for visible rows/cards, spring-pop calendar selection, and fluid progress bar transitions with subtle highlight sheen.
  4. **KPI numbers count-up & toast feedback** — smooth tabular numeral rolling on financial value updates plus springy toast entry, auto-dismiss countdown progress bar, and graceful exit.
- **Confirmed Mobile Behavior**: **Match desktop feel with faster mobile timings** — preserves the same physical personality while trimming durations and stagger intervals on viewports below `900px` and keeping all animations strictly GPU-composited (`transform` & `opacity`).

---

## 1. Overview & Core Concept

- **What It Does**: Establishes a unified motion system across UniSpend Pro so every user gesture—switching tabs, opening a modal or mobile bottom sheet, tapping a button or calendar day, logging an expense, or watching budget metrics update—receives immediate, physically grounded visual feedback.
- **Target Audience / Persona**: University students managing daily cash, bank accounts, budgets, bills, and shared expenses on both desktop browsers and mobile PWAs.
- **Key Value**: Transforms static state jumps into clear spatial continuity, making financial updates easier to track at a glance while keeping routine interactions under the 200ms responsiveness feel threshold.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Navigating Between Tabs (Desktop Pill Dock & Mobile Bottom Dock)**:
   - Clicking or tapping a tab glides the active indicator pill with a subtle spring overshoot into its target slot while the incoming tab panel slides smoothly in the travel direction (left-to-right or right-to-left) with zero layout shift.
2. **Opening & Dismissing Modals, Bottom Sheets & Popovers**:
   - On desktop, modals scale up smoothly from `0.95` with a gentle upward float and backdrop fade; on mobile, bottom sheets glide smoothly up from the bottom edge.
   - Closing via `×`, backdrop click, or `Escape` plays a fast, clean reverse exit transition (scale-down/fade on desktop, slide-down on mobile) instead of vanishing instantaneously, while remaining immediately interruptible if reopened mid-close.
3. **Logging Expenses & Watching KPIs Roll**:
   - Adding, editing, or deleting an expense smoothly rolls the Overview KPI currency readouts (Total Spend, Monthly Budget Left, Savable / Mo) from their previous value to the new value over `360ms` (using strict tabular numerals so digits never jitter), smoothly animates budget/goal progress bars to their new width, and pops in a spring-animated toast notification with a subtle countdown progress strip.
4. **Exploring Analytics Calendar & Ledger**:
   - Selecting any day on the Interactive Spend Calendar triggers a crisp spring selection pop on the day cell and smoothly reveals the day's breakdown panel.
   - Switching to the Ledger or applying filters cascades the visible rows/cards into view cleanly (capped to the first few visible items so large ledgers stay instantaneous).

### Visual Identity & Theme
- **Aesthetic Direction**: Refined Apple Liquid Glass on desktop paired with crisp Matte Obsidian (and clean Light mode) surfaces on mobile—preserving all existing color tokens (`--usp-accent`, `--usp-surface`, `--usp-border`), display/body typography (`Plus Jakarta Sans` + `JetBrains Mono` tabular figures), and single-elevation depth.
- **Dark & Light Mode Parity**: Every subtle glow, focus ring, toast error/success accent, and progress bar highlight honors both dark and light modes with full WCAG AA text contrast.

### Interactive Feedback & Motion Choreography
- **Shared Motion Timing Tokens**:
  - *Spring Enter*: `cubic-bezier(0.22, 1.24, 0.36, 1)` (buoyant arrival with gentle overshoot)
  - *Spring Pop (Icons & Indicators)*: `cubic-bezier(0.34, 1.56, 0.64, 1)` (lively accent settle)
  - *Damped Settle / Exit*: `cubic-bezier(0.22, 1, 0.36, 1)` (clean zero-wobble exit)
  - *Tactile Press*: `90ms cubic-bezier(0.2, 0, 0, 1)` (instant physical depress on click/tap)
- **Mobile Speed Scaling (`< 900px`)**: Shortens modal/sheet, tab transition, and stagger timings by ~25–30% while disabling hover-only lift transforms on touch pointers (`@media (hover: hover) and (pointer: fine)`).
- **Accessibility (`prefers-reduced-motion: reduce`)**: Automatically disables all springs, count-up rolls, staggers, and slide transitions—falling back to instantaneous state updates and crisp opacity/focus indicators.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Graceful Interruptible Modal Exit Transitions**
  - *Chosen Approach*: Introduce a lightweight shared modal close animation controller that applies a brief `is-closing` exit state (`130ms` desktop / `110ms` mobile) before hiding, and cancels the exit immediately if any open handler fires during dismissal.
  - *Why*: Eliminates the jarring "blink off" feel of closing modals and mobile sheets without introducing click-lock bugs or race conditions on rapid open/close sequences.
  - *Alternatives Considered*: Instant hide (feels abrupt compared to the spring entrance); heavy JS animation libraries (adds bundle bloat and violates single-file simplicity).

- **Decision 2: Capped List Stagger & Tabular Number Rolling**
  - *Chosen Approach*: Roll primary KPI numeric figures smoothly via `requestAnimationFrame` only when values meaningfully change (canceling prior frames on rapid updates and snapping immediately under `prefers-reduced-motion`). Cap ledger row entrance staggers to the first 10 visible items (`28ms` step) so long histories never feel sluggish.
  - *Why*: Delivers noticeable tactile delight when logging expenses or switching periods while keeping large datasets fast and jitter-free.
  - *Alternatives Considered*: Animating every row in a 500-item ledger (causes noticeable lag on mobile); animating digits with CSS transforms per character (over-engineered and fragile across multi-currency formatting).

- **Decision 3: Strictly Compositor-Safe Properties & Error Toast Parity**
  - *Chosen Approach*: Drive all new animations exclusively through `transform` and `opacity` (keeping progress bar transitions hardware-friendly), and extend toast styling to include dedicated `error` visuals alongside `success`, `warning`, and `info`, plus a subtle countdown indicator and pause-on-hover behavior.
  - *Why*: Guarantees smooth 60fps performance on mid-range mobile devices while fixing the missing visual distinction for error notifications.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Motion Map

```text
┌──────────────────────────────────────────────────────────────────────┐
│                  Unified Motion Token Layer (CSS)                    │
│  Spring Curves · Mobile Timing Overrides · Reduced-Motion Kill Switch│
└───────────────────────────────┬──────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌───────────────────┐  ┌────────────────────┐  ┌───────────────────────┐
│  Navigation &     │  │  Overlay & Sheet   │  │  Data & Feedback      │
│  Controls Layer   │  │  Lifecycle Layer   │  │  Choreography Layer   │
├───────────────────┤  ├────────────────────┤  ├───────────────────────┤
│ • PC/Mob Tab Pill │  │ • Shared Open/Close│  │ • KPI Count-Up Engine │
│   Spring Glide    │  │   Interruptible    │  │   (rAF + Tabular)     │
│ • Directional Tab │  │   Exit Controller  │  │ • Toast Spring Stack  │
│   Panel Reveal    │  │ • Desktop Spring   │  │   + Countdown Bar     │
│ • Tactile Buttons │  │   Modal Scale/Fade │  │ • Ledger Row Cascade  │
│   Segmented Tabs  │  │ • Mobile Sheet     │  │   (Capped First 10)   │
│   & Toggle Knobs  │  │   Slide Up / Down  │  │ • Calendar Day Pop &  │
│ • Tools Popover & │  │ • Custom Select    │  │   Detail Reveal       │
│   Drawer Springs  │  │   Popover Motion   │  │ • Fluid Budget & Goal │
│                   │  │                    │  │   Progress Bars       │
└───────────────────┘  └────────────────────┘  └───────────────────────┘
```

### Interactive Component & State Mapping
- **Overlay Lifecycle Controller**: Tracks per-modal close timers in a lightweight map; opening a modal clears any pending close timer and removes `.is-closing` before revealing, while closing triggers `.is-closing` and applies `.hidden` cleanly once the short exit animation completes (bypassed immediately if reduced motion is active or during PIN lock for instant privacy).
- **KPI Count-Up State**: Stores each KPI element's last rendered numeric value and active `requestAnimationFrame` handle; switching currencies, logging/deleting expenses, or changing date ranges interpolates smoothly to the exact formatted target string, cancelling any overlapping animation cleanly and snapping immediately on first render or under reduced motion.
- **Toast Feedback Engine**: Renders toasts with spring arrival, semantic icon & border styling (`success`, `warning`, `error`, `info`), an animated auto-dismiss progress bar that pauses while hovered/focused, and a smooth fade-and-slide dismissal.
- **Tab, Calendar & Ledger Triggers**:
  - Tab switches animate both the sliding indicator pill (subtle spring overshoot) and the incoming panel's directional reveal.
  - Calendar day selection applies a brief pop animation to the newly active cell and smoothly reveals the day summary drawer.
  - Ledger renders apply subtle capped staggered entry only on filter/tab transitions (avoiding visual flicker on minor inline edits).
  - Progress bars across Overview budget caps, category spend bars, and Savings Goals animate smoothly when values update.
