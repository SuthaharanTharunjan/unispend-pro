# UniSpend Pro — PC Modal Scroll Fix, Deep Royal Purple & Matte Mobile Optimization, Full Bug Audit & Repo Cleanup

This upgrade fixes the GitHub Connection modal top/bottom cutoff on PC, deepens the default theme into a richer royal purple on true obsidian black, removes the washed-out grey glass/gradient haze on mobile in favor of crisp matte obsidian cards optimized for low-end phones, aligns all 7 theme names with their actual visual looks, resolves missing utility-style bugs across the app, and cleans up repository clutter while preserving 100% single-file offline HTML and PWA compatibility.

## User Review & Critical Decisions

> [!IMPORTANT]
> All confirmed choices below guide this optimization pass. Click **Proceed** to execute cleanly with zero impact on your saved financial records, Cloud Sync configuration, or offline single-file portability.

- **Confirmed Decision 1 — GitHub Connection Page PC Scroll Fix**: Root-cause analysis revealed the GitHub Gist Cloud Sync modal lacked an active desktop `max-height` rule (its height class was absent from the compiled stylesheet), causing the centered dialog to overflow both the top and bottom of desktop viewports without scrolling. We will enforce viewport-safe height caps and smooth internal scrolling on the GitHub Connection modal and all companion PC modals.
- **Confirmed Decision 2 — Crisp Matte Obsidian on Mobile, Sleek Glass on PC**: Remove the mobile top-surface gradient and milky white glass-sheen overlays that made dark backgrounds look washed-out grey on phones. Mobile (`< 900px`) will render deep true-black backgrounds with crisp matte obsidian cards and zero GPU blur overhead; PC (`>= 900px`) retains sleek translucent glass when enabled.
- **Confirmed Decision 3 — Keep Single Offline HTML & Clean Repo Clutter**: Preserve the self-contained single-file offline HTML + PWA build pipeline, remove unused leftover media clutter from the repository, prune dead tokens/comments, and organize CSS & JS sections cleanly without breaking any feature.

---

## 1. Overview & Core Concept

- **What It Does**: Delivers a comprehensive stability, visual fidelity, and low-end mobile performance pass across the entire UniSpend Pro application.
- **Target Audience / Persona**: University students running UniSpend Pro on both desktop browsers and budget/low-end mobile phones (online via GitHub Pages PWA or offline via local file).
- **Key Value**:
  - Zero cut-off modals on laptop or desktop screens (especially the GitHub Connection dialog).
  - True deep obsidian black and vibrant royal purple on both mobile and desktop screens (no grey washout).
  - Snappier, jitter-free 60fps scrolling and animations on low-end mobile hardware.
  - Intuitive, authentic theme names and a spotless, bug-free codebase.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **GitHub Connection Modal (PC & Mobile)**: Opening Cloud Sync on any laptop/desktop screen height (even compact 720p/768p windows) keeps the header and sticky action footer (`Connect & Load Vault`, `Pull`, `Push`, `Done`) permanently visible while the configuration cards scroll smoothly inside with a clean custom scrollbar.
  2. **True Black Mobile & Richer Royal Purple Default**: Opening the app on mobile presents a pure deep obsidian canvas (`#050508`) with crisp matte cards (`#0E0E14`), crisp subtle borders, and rich royal amethyst accents (`#9333EA` / `#A855F7` / `#7C3AED`) — eliminating the grey gradient band at the top of mobile viewports.
  3. **Theme Selection in Customization Studio**: Every one of the 7 themes displays a clear, honest name and tagline matching its exact color palette (while preserving existing internal theme IDs so saved preferences migrate seamlessly).
- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Deep Obsidian Matte Atelier on mobile; Refined Smoked Obsidian Glass on desktop.
  - *Updated Default Palette (`Obsidian Amethyst`)*:
    - Dark Canvas (`--usp-bg`): `#050508` (deeper true obsidian)
    - Dark Card Surface (`--usp-surface`): `#0E0E14` (rich dark graphite, zero milky overlay on mobile)
    - Rich Royal Purple (`--usp-accent` / `--usp-accent-strong`): `#A855F7` / `#7E22CE` with vibrant violet glow (`rgba(147, 51, 234, 0.22)`) and deeper chart/border accents.
  - *Refined Theme Naming (All 7 Dark & Light Themes)*:
    - **Obsidian Amethyst** *(Rich Royal Purple on Deep Black — Default)*
    - **Obsidian Gold** *(Warm Champagne Gold & Charcoal)*
    - **Emerald Pine** *(Deep Forest & Crisp Mint)*
    - **Midnight Sapphire** *(Deep Navy & Electric Sky)*
    - **Glacier Cyan** *(Deep Ice & Cyan-Gold Precision)*
    - **Crimson & Gold** *(Velvet Burgundy & Warm Amber)*
    - **Neon Orchid** *(Aqua Glow & Electric Magenta)*
- **Interactive Feedback & Motion (Low-End Mobile Optimized)**:
  - Restrict mobile animations strictly to GPU-composited `transform` and `opacity` properties (120–140ms curves), stripping expensive `box-shadow`, `filter`, and multi-layer radial gradient repaints on screens `< 900px`.
  - Release `will-change` hints when overlays are idle to conserve mobile GPU memory.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Pure Matte Mobile vs. Translucent Mobile Glass**:
  - *Chosen Approach*: Completely strip translucent white sheen gradients, radial card glow pseudo-elements, and backdrop blur below `900px`; reserve glassmorphism for desktop (`>= 900px`).
  - *Why*: Eliminates both the washed-out grey appearance on mobile OLED/LCD screens and frame drops on low-end mobile GPUs.
  - *Alternatives Considered*: Keeping faint white gradient sheen on mobile — rejected because it washes out true black into murky grey without real blur behind it.
- **Decision 2 — Explicit Semantic CSS Rules for All Modal Heights & Missing Utilities**:
  - *Chosen Approach*: Define rock-solid viewport-safe CSS rules for all modal containers and restore every missing utility class uncovered during our full app audit (such as `max-h-[90vh]`, `sm:flex-1`, `bg-emerald-500/12`, `bg-sky-500/12`, `items-baseline`, `leading-none`, `leading-snug`, `opacity-70`, and responsive padding helpers).
  - *Why*: Guarantees every modal, badge, and responsive layout renders reliably offline without relying on uncompiled utility classes.
- **Decision 3 — Non-Breaking Theme Renaming**:
  - *Chosen Approach*: Update human-facing names and descriptions in the theme catalog while keeping internal theme keys (`noir`, `obsidian`, `mint`, `cobalt`, `stark`, `ironman`, `cyberpunk`) unchanged.
  - *Why*: Zero disruption to users' saved local preferences, encrypted vault backups, or synced GitHub Gist profiles.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌─────────────────────────────────────────────────────────────────────────┐
│             Self-Contained Single-File App + PWA Shell                  │
│   index.html (inline CSS + Chart.js + JS)  +  manifest & sw.js (v18)    │
└──────────────┬──────────────────────────────┬───────────────────────────┘
               │                              │
               ▼                              ▼
┌────────────────────────────────┐  ┌─────────────────────────────────────┐
│  Desktop (>= 900px) Layer      │  │  Mobile (< 900px) Matte Fast Layer  │
│  • Sleek translucent glass     │  │  • Pure deep --usp-bg (#050508)     │
│  • Subtle ambient radial glow  │  │  • Crisp matte cards (0 sheen/blur) │
│  • Viewport-capped modals      │  │  • GPU transform/opacity only       │
│    (max-height: 88dvh, scroll) │  │  • Zero idle will-change / pulses   │
└──────────────┬─────────────────┘  └──────────────────┬──────────────────┘
               └──────────────────┬────────────────────┘
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│               Full App Audit & Hygiene Pass                             │
│  • Fix #syncModal + all PC modals scrolling & sticky footer layout      │
│  • Restore 14 missing utility classes across HTML & JS renderers        │
│  • Prune dead heatmap tokens, stale comments & unused repo media files  │
│  • Verify single-file vm.Script syntax, TypeScript lint & PWA dist      │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - Internal theme identifiers and preference schemas remain 100% backward-compatible with existing local storage and GitHub Gist cloud vaults.
  - Service Worker cache bumps from `v17` to `v18` so installed PWAs cleanly invalidate stale cached assets.
- **Interactive Component & State Mapping**:
  - **GitHub Connection Modal (`#syncModal`) & All PC Modals**: Flex-column shell constrained to `max-height: min(88vh, 88dvh)` on PC with `min-height: 0; flex: 1 1 auto; overflow-y: auto` on the content pane and `flex-shrink: 0` on header/footer so top and bottom edges never clip on any desktop resolution.
  - **Theme & Appearance Engine**: Deepened `noir` (`Obsidian Amethyst`) tokens drive body background, matte mobile surfaces, segmented spend bar, headers, and charts; Customization Studio and Onboarding pickers reflect the updated 7 theme names and swatches.
  - **Repo & Code Hygiene**: Unused uploaded attachment assets are removed from the workspace; dead CSS variables, stale comments, and redundant mobile overrides are consolidated cleanly while preserving every interactive workflow.
