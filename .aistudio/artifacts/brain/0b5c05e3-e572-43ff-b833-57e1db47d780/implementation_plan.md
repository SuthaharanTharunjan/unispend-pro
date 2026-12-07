# Dropdown Scroll-Anchoring Fix, Armored Vault Logo & Crisp Vibrant Desktop Backdrops

Fixes desktop dropdown menus so they stay locked directly to their trigger box while scrolling, introduces a custom **Armored Bank Vault dial emblem** across the interface and PWA icons, and replaces the soft-blurred desktop backdrops with three razor-sharp, high-contrast, ultra-vibrant backdrops (**Fluted Prism**, **Liquid Waves**, and **Glass Rings**) that dynamically match all 10 Dark and Light themes.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All core visual and interaction decisions below were confirmed during clarification. Review this blueprint and select **Proceed** to begin implementation, or request any adjustments.

- **App Logo Style (Confirmed)**: **Armored Bank Vault dial emblem** — a precision machined vault chassis with corner security rivets, hinge lugs, perimeter dial ticks, and a 3-spoke locking wheel. Theme-synced inside the app header, and finished in Obsidian Amethyst & brushed platinum across onboarding, PIN lock, and PWA install icons.
- **Desktop Backdrop Presets (Confirmed)**: **All 3 crisp high-contrast sets** — **Fluted Prism** (default), **Liquid Waves**, and **Glass Rings** (plus **Minimal**) — built with razor-sharp specular geometry and dedicated vibrant 3-color chroma palettes for all 10 Dark & Light themes (zero muddy background blur).
- **Dropdown Scroll Behavior (Confirmed)**: **Stay glued to the dropdown box while scrolling** — live viewport tracking keeps every open desktop dropdown (such as University Category) flush against its trigger box as the page or modal scrolls, and cleanly dismisses only if the trigger scrolls off-screen.

---

## 1. Overview & Core Concept

- **What It Delivers**:
  1. **Glued Dropdown Popovers**: Eliminates the floating/detached dropdown bug on desktop by continuously re-anchoring open menus to their trigger's live bounding coordinates during page and modal scrolling, while removing the invisible scroll-blocking desktop backdrop wall.
  2. **Armored Bank Vault Identity**: Replaces the geometric "U" icon with a distinctive, tactile Armored Bank Vault combination dial that communicates financial security at every icon size—from the 16px browser favicon up to the 512px installable PWA icon.
  3. **Crisp High-Chroma Liquid Glass Backdrops**: Eliminates heavy Gaussian blurs in the desktop wallpaper layer so PC Liquid Glass cards refract sharp, luminous light ridges, fluted prism columns, and sculpted glass rings with unmistakable clarity and vibrant color across all 10 themes.
- **Target Audience**: Students and personal finance users running UniSpend Pro on PC (wide desktop viewport with Liquid Glass Studio) and mobile (ultra-fast pure-matte obsidian mode).
- **Key Value**: Fixes a frustrating everyday form-entry bug while making the Liquid Glass aesthetic genuinely crisp, vibrant, and cohesive with the app's financial vault brand.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Opening & Scrolling With a Dropdown (e.g., University Category)**:
   - User clicks **University Category** (or any dropdown in the Expense Form, Filters, Wallet, or Budget modal) on PC.
   - The menu opens flush against the trigger's exact left and bottom edges (automatically flipping above the trigger if near the bottom of the screen), matching or cleanly exceeding the trigger width.
   - As the user scrolls the page or a scrollable modal, the dropdown glides smoothly in lockstep with the trigger box without lagging or drifting. If the trigger scrolls behind the sticky header or past the viewport bottom, the menu closes automatically.
   - Clicking anywhere outside the menu or pressing `Escape` closes it immediately. Mobile (`< 900px`) continues using its fast thumb-friendly bottom sheet.
2. **Switching Crisp Backdrops & Themes in Customize Studio**:
   - User opens **Customize Studio → Desktop Liquid Glass Studio (PC)** and selects between **Fluted Prism**, **Liquid Waves**, **Glass Rings**, or **Minimal**, then tunes clarity with the **Clear ↔ Tinted** slider (`0%–100%`).
   - Switching any of the 10 Dark or Light themes instantly recolors the active backdrop's vibrant 3-color jewel spectrum with zero page reload.

### Visual Identity & Theme

- **Aesthetic Direction**: High-precision optical fintech vault — crisp architectural surfaces, hairline glass bezels, and jewel-toned chromatic light refraction behind translucent obsidian cards (PC only).
- **Color Palette & Mood (Per-Theme 3-Color Vibrant Chroma Tokens)**:
  - Each of the 10 Dark & Light themes receives dedicated high-saturation backdrop tokens (`--usp-bg-c1`, `--usp-bg-c2`, `--usp-bg-c3`, `--usp-bg-hi`) tuned to avoid washed-out grays while preserving strict 4.5:1 text legibility inside glass cards:
    - *Obsidian Amethyst*: Electric Violet · Hyper Magenta · Electric Cyan
    - *Obsidian Gold*: Molten Gold · Solar Tangerine · Warm Champagne
    - *Emerald Pine*: Neon Emerald · Electric Teal · Vivid Lime
    - *Midnight Sapphire*: Electric Sapphire · Glacial Cyan · Indigo Violet
    - *Glacier Cyan*: Arc Cyan · Deep Azure · Solar Gold
    - *Crimson & Gold*: Hyper Crimson · Molten Gold · Electric Orange
    - *Neon Orchid*: Hot Magenta · Cyber Aqua · Ultraviolet
    - *Obsidian Ruby*: Vivid Ruby · Neon Coral · Electric Fuchsia
    - *Obsidian Copper*: Burnished Copper · Amber Flame · Crimson Glow
    - *Obsidian Jade*: Radiant Jade · Aqua Mint · Deep Turquoise
  - Light Mode automatically softens backdrop opacity so dark text over light frosted/tinted glass maintains high contrast.
- **Armored Bank Vault Dial Emblem**:
  - Heavy chamfered vault door silhouette with subtle corner rivets and side hinge lugs.
  - Machined outer combination dial ring with crisp 12-point index ticks.
  - Balanced 3-spoke metallic locking handle with central jewel-lit vault core.
  - Synced to theme accent in the top navigation bar; rendered in Obsidian Amethyst & brushed platinum across onboarding, PIN lock, iOS install guide, favicon, and all PWA icons.
- **Typography & Hierarchy**: Preserves the app's existing typography pairing (`Plus Jakarta Sans` + tabular `JetBrains Mono` for all financial figures and dropdown totals) with zero layout shifts.
- **Interactive Feedback & Motion**:
  - Dropdown anchor updates coalesce inside `requestAnimationFrame` for silky 60fps scroll tracking with zero layout thrash.
  - Zero background blur filters on mobile (`< 900px`): desktop backdrops and Liquid Glass layers stay completely disabled on phones to guarantee fast scrolling and deep pure-black obsidian cards.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Capture-Phase Scroll Anchoring vs. Inline DOM Reparenting for Dropdowns**
  - *Chosen Approach*: Keep the dropdown mounted in the top-level portal (preventing `overflow: hidden` clipping inside glass cards and modals), remove the scroll-blocking desktop backdrop overlay in favor of a lightweight outside-click listener, and run a passive capture-phase scroll + resize tracker coalesced via `requestAnimationFrame`.
  - *Why*: Moving dropdowns inside cards causes them to be sliced off by `overflow: hidden` and modal bounds; live portal tracking solves BOTH clipping and scroll-detachment simultaneously.
  - *Alternatives Considered*: Auto-closing on any scroll event (rejected by user preference in favor of staying glued to the trigger).

- **Decision 2: Zero-Blur Vector Geometry Backdrops vs. Embedded Raster PNG Wallpapers**
  - *Chosen Approach*: Craft **Fluted Prism**, **Liquid Waves**, and **Glass Rings** as razor-sharp procedural vector geometry driven by per-theme CSS custom properties, removing all heavy `feGaussianBlur` filters (`44px`/`52px`) from the backdrop scenes.
  - *Why*: Keeps UniSpend Pro 100% single-file, lightweight, resolution-independent on 4K displays, and dynamically color-matched across all 10 Dark & Light themes without bloating the file with 10+ megabytes of static images.
  - *Alternatives Considered*: Embedding raster wallpapers via CSS `hue-rotate` (rejected because `hue-rotate` produces muddy skin/brown tones on gold, copper, and crimson themes and bloats offline file size).

- **Decision 3: Backward-Compatible Backdrop Preference Migration**
  - *Chosen Approach*: Map legacy saved backdrop values (`ribbon` → `waves`, `streaks` → `prism`, `orb` → `rings`) inside preference sanitization.
  - *Why*: Existing local vaults and GitHub Gist cloud backups upgrade cleanly with zero broken states.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Flow

```
┌────────────────────────────────────────────────────────────────────────────┐
│  DESKTOP VIEWPORT (>= 900px) — FIXED COMPOSITOR STACK                      │
│                                                                            │
│  Layer 0 (Fixed, pointer-events: none, hidden on mobile < 900px)           │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ Crisp Theme-Synced Backdrop Canvas (Zero Heavy Blur)                 │  │
│  │  • Fluted Prism : Vertical lenticular prism flutes + 3-color wave    │  │
│  │  • Liquid Waves : Sharp molten metallic ribbons + specular ridges    │  │
│  │  • Glass Rings  : Overlapping sculpted crystal discs + crisp rims    │  │
│  │  • Minimal      : Pure deep obsidian / pearl canvas                  │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                  ▼ refracted cleanly through               │
│  Layer 10 (Scrollable Main Workspace)                                      │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ Sticky Header (Armored Vault Dial Mark) + Liquid Glass Cards         │  │
│  │  • Tinted / Clear optical surface driven by Clear ↔ Tinted slider    │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                  ▲ live bounding-rect sync (rAF)           │
│  Layer 120 (Top-Level Custom Select Portal)                                │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ Desktop Attached Popover (no blocking backdrop; outside pointerdown) │  │
│  │  • Passive capture scroll listener on document + window resize       │  │
│  │  • Ignores internal options-list scroll; auto-closes if off-screen   │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **Preferences State (`preferences.glassBackdrop`)**: Supports `"prism"` (default), `"waves"`, `"rings"`, and `"minimal"`, with automatic migration from legacy keys (`"ribbon"`, `"streaks"`, `"orb"`). Persists to local storage and GitHub Gist cloud sync.
- **PWA & Brand Asset Pipeline**: Regenerate the vector favicon and PNG icon suite (`192×192`, `512×512`, maskable `512×512`, `180×180` Apple touch icon, `32×32` favicon) from the new Armored Bank Vault dial SVG so browser tabs, mobile home screens, and desktop installs stay visually unified.

### Interactive Component & State Mapping

- **Custom Select Portal Controller**:
  - `openPicker` → attaches capture-phase `scroll` listener, `resize`/`visualViewport` listener, and outside `pointerdown` dismissal handler (desktop only), then calls `positionDesktopPopover`.
  - `scheduleDesktopReposition` → ignores scroll events inside the dropdown panel itself, batches recalculation inside `requestAnimationFrame`, snaps `top`/`bottom`/`left`/`width`/`maxHeight` directly to `activeTrigger.getBoundingClientRect()`, and calls `closePicker(false)` if the trigger scrolls behind the header or out of viewport bounds.
  - `closePicker` → detaches all active scroll/outside-pointer listeners cleanly to guarantee zero memory leaks.
- **Customize Studio Backdrop Switcher**:
  - Four interactive buttons (**Fluted Prism**, **Liquid Waves**, **Glass Rings**, **Minimal**) bound to `setGlassBackdrop`, updating `data-backdrop` on the root element, saving state, syncing active button highlights, and automatically recoloring with `setThemePreset` / `setColorMode`.
- **Verification Plan**:
  - Verify live dropdown scroll-tracking math (normal scroll, modal scroll, flip-above near bottom edge, auto-close when off-screen, internal option-list scroll immunity).
  - Verify all SVG gradient/pattern IDs, Phosphor icons, regenerated PWA icon files, preference migration tests, single-file packaging build, and TypeScript/lint checks.
