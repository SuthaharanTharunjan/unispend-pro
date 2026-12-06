# Unified Mobile Bottom-Sheet Architecture for Menus, Pickers & Modals

Fix the positioning and animation bugs causing mobile dropdown pickers to stick to the top of the screen, and unify all mobile menus—dropdown select pickers, the Tools menu, and every modal—so they reliably slide up from the bottom edge and remain anchored cleanly to the bottom across all mobile viewports.

## User Review & Critical Decisions

> [!IMPORTANT]
> Confirmed preference from clarification: on mobile (`< 900px`), **every** menu surface—dropdown pickers, the Tools menu, and all modals—will open as a bottom-attached sheet rising from the bottom edge. Desktop (`>= 900px`) popover and centered-modal behavior remains unchanged.

- **Unified Mobile Breakpoint (`< 900px`)**: Align dropdown pickers, the Tools menu, and all modals to the exact same `< 900px` mobile threshold used by the mobile bottom navigation dock, eliminating awkward in-between tablet/large-phone viewports (`640px–899px`) where menus floated at the top.
- **Zero-Drift Bottom Pinning & True Bottom-Up Motion**: Fix inline style leakage (`bottom: auto` persisting from desktop positioning) and replace the downward popover animation on mobile with a dedicated bottom-to-top slide animation (`translate3d(0, 100%, 0)` to `translate3d(0, 0, 0)`).
- **Mobile Tools Bottom Sheet**: Transform the Tools popover on mobile into a full-width, bottom-anchored sheet with a drag handle, sheet header + close button, and tap-to-dismiss backdrop—layered above the bottom navigation dock while allowing nested Currency/Time pickers to open cleanly on top of it.

---

## 1. Overview & Core Concept

- **What It Does**: Guarantees that every menu, selector, and modal opened on mobile rises smoothly from the bottom of the screen and sits flush against the bottom edge (with safe-area inset padding for iPhone/Android gesture bars).
- **Target Audience / Persona**: Mobile UniSpend Pro users tapping selectors, opening Tools, or adjusting wallets/budgets/themes one-handed with their thumb.
- **Key Value**: Eliminates top-screen menu glitches, keeps interactive choices comfortably within thumb reach, and delivers native mobile app polish across every tab.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Dropdown Selectors (Currency, Time Range, Category, Payment, Need Type, Split/IOU/Recurring)**: Tapping any dropdown on mobile smoothly slides a rounded bottom sheet up from `bottom: 0`, anchored to the bottom edge with a handle bar, title, close button, optional search bar, and scrollable options list.
  2. **Tools Menu on Mobile**: Tapping **Tools** in the top header opens a dimmed backdrop and slides the Tools sheet up from the bottom edge above the navigation dock. Tapping Currency or Time Range inside it opens the corresponding selector sheet cleanly on top; tapping the backdrop, close button, or any action button dismisses it smoothly.
  3. **All Modals on Mobile (Wallet, Budget, Cloud Sync, Themes Studio, Onboarding, Partial IOU, Confirmation, iOS Install)**: Every modal anchors flush to `bottom: 0` with rounded top corners and slides cleanly upward on open across all `< 900px` viewports.
- **Visual Identity & Theme**:
  - *Theme Continuity*: Every bottom sheet, handle bar, header border, and close button uses the active `--usp-*` theme tokens across all 6 Dark and Light themes.
  - *Touch & Safe-Area Ergonomics*: Full-width bottom attachment (`left: 0; right: 0; bottom: 0`), `max-height: 78dvh–90dvh` with smooth touch scrolling, and `env(safe-area-inset-bottom)` clearance.
  - *60fps Mobile Motion*: Strictly compositor-only `transform` + `opacity` animations (`200–220ms` ease-out curve) with zero mobile `backdrop-filter` lag and full `prefers-reduced-motion` support.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Reset All Inline Position Coordinates Before Opening Any Picker**
  - *Chosen Approach*: Explicitly clear `top`, `bottom`, `left`, `right`, `width`, and `maxHeight` on the picker panel before applying mobile or desktop positioning, and reinforce bottom pinning in CSS (`top: auto !important; bottom: 0 !important;`).
  - *Why*: Previously, `bottom: auto` set by desktop positioning was never cleared, overriding the mobile CSS rule and forcing the fixed panel to snap to the top of the viewport.
  - *Alternatives Considered*: Creating separate DOM portals for mobile vs. desktop — rejected to avoid duplicating keyboard/search/focus accessibility logic.

- **Decision 2: Scope Downward Popover Animation Strictly to Desktop & Give Mobile a True Bottom-Up Sheet Animation**
  - *Chosen Approach*: Restrict `uspPopoverIn` (`-6px` downward drop) to `.is-desktop` pickers and desktop Tools popovers (`>= 900px`), while applying `uspSheetUp` (`100%` upward rise from bottom) to all mobile pickers, the mobile Tools sheet, and all mobile modals (`< 900px`).
  - *Why*: Previously, a blanket `.usp-select-panel { animation: uspPopoverIn }` rule overrode mobile's upward transform, causing sheets to drop down from above.

- **Decision 3: Deterministic Z-Index Stack for Nested Mobile Sheets**
  - *Chosen Approach*: Elevate the header stacking context only while the mobile Tools sheet is open (`z-index: 70`), place a dimmed click-to-close backdrop behind it (`z-index: 68`), and place the Select Picker portal at `z-index: 120` (above Tools `z-70`, Modals `z-50`, and Secondary Dialogs `z-110`).
  - *Why*: Prevents the mobile bottom nav bar (`z-40`) or quick-add FAB (`z-41`) from overlapping the Tools sheet, while ensuring dropdown pickers opened from inside Tools or any modal always appear on top.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌─────────────────────────────────────────────────────────────────────────┐
│ Mobile Viewport (< 900px) — Unified Bottom-to-Top Sheet Layer Stack     │
├─────────────────────────────────────────────────────────────────────────┤
│ z-130  Toast Notifications                                              │
│ z-125  Long-Press Help Card (bottom-anchored)                           │
│ z-120  Select Picker Portal (#uspSelectPortal.is-mobile)                │
│        └─ Fixed bottom:0, top:auto, full-width, slides up (uspSheetUp)  │
│ z-110  Confirmation & iOS Install Modals (bottom-aligned flex-end)      │
│ z-70   Tools Bottom Sheet (#uspControlsTray) + Backdrop (z-68)          │
│        └─ Fixed bottom:0, top:auto, handle + close btn, slides up       │
│ z-50   Primary Modals (Wallet, Budget, Sync, Themes, Onboarding, IOU)   │
│        └─ Bottom-aligned flex-end, full-width, slides up (uspSheetUp)   │
│ z-40/41 Mobile Bottom Nav Dock & Quick-Add FAB                          │
│ z-30   Sticky Top Header (normal state)                                 │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Interactive Component & State Mapping**:
  - **Select Picker Lifecycle**: `openPicker()` resets all inline layout coordinates, evaluates `window.innerWidth < 900`, locks body scroll on mobile, applies `is-mobile` bottom-sheet anchoring, and scrolls the currently selected option into view smoothly.
  - **Tools Sheet Lifecycle**: `toggleToolsPopover()` / `closeToolsPopover()` synchronizes `is-open` on `#uspControlsTray`, toggles backdrop visibility and header z-index elevation on mobile, locks background scrolling while open on mobile, and unlocks cleanly on close, tab switch, Escape key, or backdrop tap.
  - **Viewport Resize Safety**: Crossing the `900px` threshold closes open pickers/sheets cleanly so stale desktop coordinates can never leak into mobile mode.
  - **PWA Cache Refresh**: Bump the Service Worker cache version once edits are applied so installed mobile apps immediately load the fixed bottom-sheet behavior.
