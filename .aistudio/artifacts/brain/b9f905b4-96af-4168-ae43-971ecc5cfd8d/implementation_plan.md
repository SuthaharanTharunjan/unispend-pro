# Mobile Performance, Snappy Motion & Bug-Fix Plan

## Confirmed Preferences
- **Mobile Animation Feel**: Crisp and snappy `150ms` GPU-composited motion (`transform` and `opacity` only, with zero jitter).
- **Long Ledger Lists on Mobile**: Render the first **50 transactions** immediately and reveal additional batches of 50 with a themed **Load More** button.

---

## Architecture Overview: Zero-Jitter Mobile Pipeline

```
  Touch Input (Tap / Scroll / Tab Switch)
       │
       ├──► Fast UI Response (Instant Frame)
       │      ├─ GPU-only 150ms transform/opacity transitions (no layout thrash)
       │      ├─ O(1) category lookup table (no inner-loop scanning)
       │      └─ Dirty-flag rendering (skip unchanged charts & hidden docks)
       │
       ├──► Bounded Mobile DOM
       │      ├─ Ledger renders 50 cards at a time + Load More button
       │      └─ Heavy backdrop-blur & oversized shadows disabled < 900px
       │
       └──► Deferred Safe Persistence
              ├─ Coalesced background localStorage write (keeps taps instant)
              └─ Guaranteed immediate flush on page hide / tab close / restore
```

---

## Real Bugs Found & Fixes

1. **Mobile Dropdown Picker Closes When Typing to Search**
   - **Cause**: Opening the phone's virtual keyboard fires a window `resize` event (height shrinks), and the picker currently closes on *any* resize.
   - **Fix**: Track viewport width when the picker opens and only dismiss it when the width actually changes (such as rotating the device), never when the virtual keyboard pops up.

2. **Competing Transition + Keyframe Animation Fight on Mobile Sheets**
   - **Cause**: Mobile dropdown sheets simultaneously run a CSS `transform` transition and a `@keyframes` slide-up animation when opening, creating a visible frame stutter/jitter.
   - **Fix**: Unify all mobile sheets, dropdown pickers, the mobile Tools drawer, and modals onto a single smooth `150ms–170ms` GPU `transform` + `opacity` curve (`cubic-bezier(0.22, 1, 0.36, 1)`), eliminating competing animations.

3. **Analytics Tab Rebuilds All 3 Charts on Every Visit**
   - **Cause**: Unlike the History, Insights, and Hub tabs, switching to Analytics ignores its dirty flag and destroys/recreates all 3 charts, the calendar, and the breakdown table every single time—causing a noticeable freeze right in the middle of the tab switch animation.
   - **Fix**: Honor the Analytics dirty flag so charts only redraw when data or filters actually change, and align mobile chart acceleration (disabling slow chart animations and capping pixel density to `1.5x`) cleanly to the `< 900px` mobile breakpoint.

4. **Layout-Thrashing Tab Slider & Hidden Dock Measurements**
   - **Cause**: Switching tabs measures both the desktop and mobile navigation docks even when one is hidden, forces a synchronous layout reflow on every tab switch, and animates `width` (a layout-triggering property) on the mobile bottom tab indicator.
   - **Fix**: Skip hidden navigation docks completely, remove unnecessary synchronous reflows during tab switches, and move the mobile tab indicator purely with GPU `transform` in `150ms`.

5. **Global Scroll Listener Running Work on Every Pixel Scrolled**
   - **Cause**: The floating help-hint dismissal listener captures every scroll event on every scrollable container and touches the DOM even when no hint is open.
   - **Fix**: Add an instant zero-cost early exit so scroll events do zero DOM work whenever no hint or timer is active.

6. **Ghost Desktop Hover Tooltips & Unthemed Accent Icons on Touch Devices**
   - **Cause**: Desktop `mouseover` hint timers still fire after taps on touchscreens, and help-card header icons still use a hardcoded blue accent color.
   - **Fix**: Restrict hover hint timers strictly to fine-pointer desktop devices (`hover: hover` and `pointer: fine`) and apply the active theme's brand accent class to help-card icons.

7. **Leaking Heavy Backdrop Blurs on Tablets & Large Phones (`769px–899px`)**
   - **Cause**: Backdrop blur disabling stopped at `768px` and missed extra-large blur layers (such as the PIN lock overlay), leaving expensive GPU blur passes active on mobile/tablet widths.
   - **Fix**: Disable all backdrop blur layers and trim heavy multi-layer box shadows across the full mobile/tablet range (`< 900px`) so scrolling and sheet transitions stay locked at 60fps.

---

## Mobile Performance & Snappiness Upgrades

- **50-Item Chunked Mobile Ledger + Load More**: Render the first 50 matching transactions on mobile with a themed **Load More (X remaining)** button that appends the next 50 on tap and automatically resets to 50 whenever search or category filters change. Also align mobile ledger card action buttons with themed button styles and comfortable touch targets.
- **O(1) Category Lookups**: Replace repeated inner-loop array searches across the dashboard, recent list, ledger, and calendar with a prebuilt constant-time lookup map.
- **Non-Blocking State Persistence**: Coalesce rapid `localStorage` writes shortly after tap feedback paints so buttons react instantaneously on mobile, while flushing synchronously on `pagehide`, `visibilitychange`, `beforeunload`, and destructive/restore actions so zero data is ever lost.
- **Snappy 150ms GPU Motion Discipline**: Replace broad `transition-all` utilities on hot UI controls with targeted `transform`, `opacity`, and color transitions, and tighten tab transitions, FAB reveal, and sheet motion to crisp `140ms–170ms` GPU animations.
- **PWA Cache Refresh**: Bump the offline service worker cache version so mobile devices pick up every fix immediately.

---

## Verification Plan
- Verify zero syntax or runtime errors across inline scripts and build checks.
- Confirm mobile viewport behavior: virtual keyboard search inside dropdowns stays open, bottom sheets open/close cleanly without jitter, switching to Analytics is instant on revisits, and mobile Ledger paginates smoothly in 50-item chunks.
