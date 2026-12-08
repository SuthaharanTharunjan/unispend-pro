# UI Polish, Glass Rings Backdrop Suite & Custom PC Backgrounds

Fix three visual polish issues—the Analytics toggle switch stopping short of the track end, the slight hover bar artifact below the top header, and the jagged dashed edge on the first Ledger import card—while replacing Fluted Prism and Liquid Waves with a curated Glass Rings-style backdrop collection plus local offline custom background upload and a brightness/dim control for PC Liquid Glass.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> Your choices from our quick alignment are locked in below. Review the plan and click **Proceed** to build, or request any tweaks before code changes begin.

- **Confirmed Decision 1 — Desktop Backdrop Lineup**: Replace Fluted Prism and Liquid Waves with **Glass Rings** (new default), **Sculpted Glass**, **Crystal Lenses**, **Custom Image**, and **Minimal**.
- **Confirmed Decision 2 — Custom Background Storage**: Upload any image directly from your device and store it **100% locally offline** (auto-optimized on-device so it loads fast and never bloats cloud Gist sync or browser storage limits).
- **Confirmed Decision 3 — Custom Background Blending**: Pair the existing **Liquid Glass Clarity (Clear ↔ Tinted)** slider with a new **Backdrop Brightness / Dim** slider so bright or high-contrast photos stay legible behind every glass card.

---

## 1. Overview & Core Concept

- **What It Does**: Eliminates three specific desktop UI artifacts across Analytics, the top navigation bar, and the Ledger tab, while upgrading Customize Studio into a crisp optical-glass backdrop studio featuring three curved-glass vector scenes and full custom wallpaper support on desktop.
- **Target Audience / Persona**: Desktop and mobile UniSpend Pro users who want a sleek, distraction-free liquid glass aesthetic on PC with zero visual glitches and uncompromised 60fps speed on mobile.
- **Key Value**: Precision hardware-grade micro-interactions (properly aligned toggles, clean card borders, stable sticky header) paired with personalizable desktop backdrops that keep financial numbers crisp and readable.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Analytics Toggle Switch**: Opening Analytics and toggling *"Focus on Daily Living (Exclude Tuition & Housing)"* now smoothly slides the white thumb all the way to the right edge of the track with symmetric `2px` margins on both ends.
2. **Header Navigation & Hover**: Moving the cursor across navigation tabs, Wallet, Sync, or Tools in the top bar highlights controls cleanly with zero horizontal shading bar or flicker bleeding onto cards underneath.
3. **Ledger Import Dropzone**: Opening the Ledger tab shows the CSV / JSON / Vault import card with a smooth, crisp dashed perimeter and clean rounded corners—free of double-border jaggedness.
4. **Desktop Backdrop & Custom Wallpaper Studio**:
   - Open **Tools → Themes & Glass** on PC (`>= 900px`).
   - Switch instantly between **Glass Rings**, **Sculpted Glass**, **Crystal Lenses**, **Custom**, and **Minimal**.
   - Selecting **Custom** (or clicking **Upload Wallpaper**) opens the native file picker for PNG/JPG/WebP/AVIF images, displays a live thumbnail preview, lets you adjust **Backdrop Brightness / Dim** (`15%`–`100%`) alongside **Liquid Glass Clarity**, and lets you swap or remove the custom wallpaper at any time.

### Visual Identity & Theme
- **Aesthetic Direction**: High-contrast optical sculpted glass on deep obsidian—curved dark lenses, sharp metallic rim caustics, and zero muddy blur blobs.
- **Color Palette & Mood**: All three built-in optical scenes (`Glass Rings`, `Sculpted Glass`, `Crystal Lenses`) bind dynamically to each theme's vibrant 3-color palette (`--usp-bg-c1`, `--usp-bg-c2`, `--usp-bg-c3`, `--usp-bg-hi`) across all 10 Dark and Light themes.
- **Component Styling & Layout**:
  - **Analytics Toggle**: Exact `16px` travel inside the `32px × 16px` pill track for `12px` thumb symmetry (`2px` inset left and right).
  - **Header Glass Plane**: Single unified `backdrop-filter` plane on the sticky header shell with a crisp hairline bottom edge (eliminating nested backdrop-filter compositor seams and vertical button-lift repaint artifacts).
  - **Ledger Dropzone**: Clean `1.5px` anti-aliased dashed border with `background-clip: padding-box` and no conflicting solid `::after` specular rim overlay.
- **Interactive Feedback & Motion**: Instant live preview when dragging either the **Liquid Glass Clarity** or **Backdrop Brightness / Dim** slider, clean toast confirmation on wallpaper upload/removal, and smooth GPU-composited transitions on PC while keeping mobile `< 900px` pure matte obsidian.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Local IndexedDB Storage + Auto-Optimization for Custom Wallpapers**
  - *Chosen Approach*: Downscale uploaded images client-side via offscreen canvas (capped at `1920px` max edge, high-quality WebP/JPEG) and save the resulting asset in a dedicated local IndexedDB store (`unispend_media_v1`) with graceful `localStorage` fallback, keeping custom image binary data completely outside the synced financial ledger JSON.
  - *Why*: Raw desktop photos are often 4–12 MB and would exceed `localStorage` quotas or bloat GitHub Gist cloud sync. Local IndexedDB storage loads instantly offline, handles high-res wallpapers reliably for years, and keeps financial sync payloads lightweight.
  - *Alternatives Considered*: Embedding raw base64 images directly in `localStorage` preferences (rejected due to 5 MB quota failures and sync bloat).

- **Decision 2 — Single-Plane Header Glass to Eliminate Hover Bar Artifacts**
  - *Chosen Approach*: Keep `backdrop-filter` exclusively on the outer sticky header bar, remove the duplicate nested `backdrop-filter` from the inner pill dock, tighten the bottom shadow to a crisp hairline bevel, and replace vertical `translate3d` hover jumps on header buttons with smooth border/luminance emphasis.
  - *Why*: Nested `backdrop-filter` layers inside a sticky header cause Chromium/Safari compositors to paint a faint rectangular artifact band below the header whenever a child transitions on hover. Flattening to one optical plane eliminates the artifact completely without losing the glass look.
  - *Alternatives Considered*: Disabling glass on the header entirely (rejected because users want a cohesive Liquid Glass desktop shell).

- **Decision 3 — Seamless Migration of Legacy Backdrop Preferences**
  - *Chosen Approach*: Automatically map saved `prism`/`streaks` preferences to **Sculpted Glass**, `waves`/`ribbon` to **Crystal Lenses**, and `orb` to **Glass Rings**, making **Glass Rings** the fresh default.
  - *Why*: Existing vaults upgrade smoothly with zero broken states or blank backgrounds.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Flow
```
┌──────────────────────────────────────────────────────────────────────┐
│                      UniSpend Pro Single-File PWA                    │
├──────────────────────────────┬───────────────────────────────────────┤
│   UI Surface Polish Fixes    │   Desktop Backdrop & Wallpaper Engine │
│                              │                                       │
│ • Analytics Toggle Track     │  ┌──────────────────────────────┐     │
│   (exact 16px thumb travel)  │  │   #uspDesktopBackdrop (PC)   │     │
│                              │  │ 1. Glass Rings (default SVG) │     │
│ • Sticky Header Shell        │  │ 2. Sculpted Glass (SVG)      │     │
│   (single backdrop plane,    │  │ 3. Crystal Lenses (SVG)      │     │
│    hairline bevel, no jump)  │  │ 4. Custom Photo Layer + Dim  │     │
│                              │  └──────────────┬───────────────┘     │
│ • Ledger CSV Dropzone        │                 │                     │
│   (no ::after rim collision, │   ┌─────────────┴──────────────┐      │
│    crisp 1.5px dashed edge)  │   │  Customize Studio Controls │      │
│                              │   │ • 5 Backdrop Mode Buttons  │      │
│                              │   │ • Upload / Preview / Clear │      │
│                              │   │ • Backdrop Dim Slider      │      │
│                              │   │ • Glass Clarity Slider     │      │
│                              │   └─────────────┬──────────────┘      │
│                              │                 │                     │
│                              │   ┌─────────────▼──────────────┐      │
│                              │   │ Local Media Store (IDB)    │      │
│                              │   │ Canvas resize <=1920px     │      │
│                              │   │ Offline-only, never synced │      │
│                              │   └────────────────────────────┘      │
└──────────────────────────────┴───────────────────────────────────────┘
```

### Data Model & State
- **Preferences (`store.state.preferences`)**:
  - `glassBackdrop`: `"rings" | "sculpted" | "lenses" | "custom" | "minimal"` (default `"rings"`).
  - `glassBackdropDim`: integer `15..100` representing backdrop brightness percentage (default `68` so glass cards pop cleanly over custom images).
  - `hasCustomBackdrop`: boolean metadata flag indicating a locally stored wallpaper is available on this device.
- **Local Media Store (IndexedDB `unispend_media_v1`)**:
  - Key `"custom_backdrop_v1"` stores `{ dataUrl, name, width, height, updatedAt }` exclusively on the local device (excluded from JSON/CSV/Gist ledger exports).

### Interactive Component & State Mapping
- **Analytics Focus Toggle**: Checkbox change continues triggering `updateDashboard()`, while the track pseudo-element now translates exactly `16px` (`translate-x-4`) to align flush against the right edge.
- **Backdrop Mode Buttons**: Clicking any preset updates `glassBackdrop`, writes `data-backdrop` to `<html>`, toggles active button state, and persists preferences. Clicking **Custom** without an uploaded image prompts the file picker automatically; with a saved image, switches immediately to the stored wallpaper.
- **Upload & Remove Wallpaper Handlers**: File input validates image MIME type (`image/*`, up to 20 MB source), compresses cleanly via `<canvas>` to `<= 1920px`, saves to IndexedDB, updates the live background layer + studio thumbnail, and sets `glassBackdrop = "custom"`. Removing clears the IndexedDB record, resets the preview, and falls back smoothly to **Glass Rings**.
- **Backdrop Brightness / Dim Slider**: Updates `--usp-bg-dim` live on `input` (zero lag) and commits to state on `change`, modulating the protective contrast scrim over custom images (and overall scene brightness) while working harmoniously with `--usp-lg-dark-alpha` / `--usp-lg-blur` from the Liquid Glass Clarity slider.
