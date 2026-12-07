# Bug Report Verification & Full-App Zero-Bug Hardening Plan

## 1. Submitted Bug Report — Live Verification Results

Every item in your attached 10-item bug report was tested directly against the current workspace:

| Report # | Reported Issue | Verdict | Verified Details |
| :--- | :--- | :--- | :--- |
| **[1]** | `openSecureDialog` API mismatch breaks 6 security & reset flows | **CONFIRMED TRUE** (Critical) | Destructive confirmations omit confirmation mode and show a passphrase box instead; encrypted backup & pairing-key dialogs drop the second confirmation box, custom placeholders, and 6-character minimum length; cancel label & danger styling are ignored. |
| **[2]** | PIN Lock & Secure Dialog error/cooldown messages permanently hidden | **CONFIRMED TRUE** (Critical) | Both error banners start hidden (`display: none`). Wrong PINs, brute-force cooldown countdowns, mismatched passphrases, and short-passphrase errors set text without revealing the banner. |
| **[3]** | Double `"??"` in GitHub Gist auto-discovery URL | **CONFIRMED TRUE** (Critical) | Auto-discovery passes a leading `"?"` into the URL builder, which adds another `"?"`, creating `...gists??per_page=60` and breaking the 60-gist scan limit. |
| **[4]** | Oversized file uploads display a blank warning toast | **CONFIRMED TRUE** (Medium) | File-size validation returns `reason`, while both JSON vault and CSV import handlers read `message` (`undefined`), showing a blank toast. |
| **[5]** | Service Worker returns `undefined` when offline & uncached | **CONFIRMED TRUE** (Medium) | Offline fallback paths for Google Fonts, HTML navigation (if precache failed), and local static assets can resolve to `undefined`, throwing a Service Worker Response TypeError. |
| **[6]** | `bun.lock` out of sync with `package.json` | **FALSE — Already Synced** | Verified live: the lockfile already matches the current `unispend-pro` package definition cleanly. |
| **[7]** | Missing build verification script | **FALSE — Already Present** | Verified live: the build verification script already exists inside the scripts folder and runs cleanly. |
| **[8]** | Orphan CSS ID selectors (`#affordabilityResultBox`, `#calendarGrid`) | **PARTIALLY TRUE** (Low) | `#affordabilityResultBox` is indeed orphaned (live element is `#affordSimDetails`) and will be fixed; `#calendarGrid` is not present in the stylesheet. |
| **[9]** | Stale theme count & default theme copy | **CONFIRMED TRUE** (Low) | Documentation still lists 5 themes (Classic Dark default) and the Tools tooltip still says 6 themes instead of 7 themes with Obsidian Amethyst as default. |
| **[10]** | AI Studio scaffolding metadata | **EXPECTED — Keep Intact** | `.env.example` is already absent; app metadata is required by the AI Studio preview environment and should remain intact. |

> [!IMPORTANT]
> Out of the 10 reported items, **7 are confirmed real issues** (all will be fixed), **2 are already resolved** in the live workspace, and **1 is required environment metadata**. Beyond the report, our independent full-app audit uncovered **11 additional real bugs** across Cloud Sync, Financial Math, Student Hub, Storage, and Mobile/PC polish — all included below so the final app has zero remaining bugs.

---

## 2. Unified Fix Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                COMPLETE ZERO-BUG FIX & RE-HUNT PIPELINE                 │
├─────────────────────────────────────────────────────────────────────────┤
│  1. Security, PIN &    ──► Fix all 6 dialog callers, enforce 6-char     │
│     Encrypted Backups      double-entry passphrases, reveal PIN &       │
│                            dialog error/cooldown banners, defer startup │
│                            sync until after PIN unlock                  │
│                                                                         │
│  2. GitHub Cloud Sync  ──► Fix double "??" Gist discovery URL, preserve │
│     & Offline PWA          local data on explicit Merge from Local Mode,│
│                            fix stuck sync spinner, guard truncated/bad  │
│                            remote Gists, fix "Vault: Vault:" duplicate  │
│                            prefix, fix Service Worker 503 Response      │
│                            fallback & bump cache version                │
│                                                                         │
│  3. Imports, Math &    ──► Fix blank oversized-file toast, filter       │
│     Financial Forms        settled IOUs out of Student Hub totals, fix  │
│                            recurring bill month regression, add bounds  │
│                            + rounding + toasts to 9+ forms, improve     │
│                            Overview filtered empty state, harden        │
│                            storage quota fallback                       │
│                                                                         │
│  4. CSS, Copy & Repo   ──► Fix orphan #affordabilityResultBox selector, │
│     Polish                 add missing utility/help classes, update 7-  │
│                            theme docs/tooltips, close Tools on lock &   │
│                            onboarding, clean uploaded attachment clutter│
│                                                                         │
│  5. Full Re-Hunt Pass  ──► Run automated logic tests + static DOM/CSS/  │
│                            JS/SW verification + build & lint check      │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. All Confirmed Bugs Included in This Fix Pass

### A. Confirmed from Your Bug Report (7 Real Bugs)
1. **Full `openSecureDialog` API Alignment**: Pass confirmation mode for **Clear All Logged Expenses** and **Disconnect & Clear Local Workspace**; support custom placeholders, double-entry passphrase confirmation, custom minimum length (6+ chars for encrypted exports and pairing keys), cancel labels, and danger button styling.
2. **Visible Error & Lockout Messages for PIN Lock and Secure Dialogs**: Toggle the visibility class whenever error or cooldown text is set or cleared in PIN unlock, brute-force cooldown countdowns, and all secure dialogs.
3. **Fix Double `"??"` in Gist Auto-Discovery URL**: Strip any leading `"?"` inside the Gist URL builder and pass clean query parameters so all 60 recent Gists are scanned reliably.
4. **Fix Blank Warning Toast on Oversized File Uploads**: Return a consistent error message field and display the actual size-limit reason on both JSON vault and CSV uploads.
5. **Prevent Offline Service Worker TypeErrors**: Ensure every offline fallback path (Google Fonts, HTML navigation, and static assets) always resolves to a valid HTTP `Response` object instead of `undefined`, and bump the Service Worker cache version.
6. **Fix Orphan CSS Selector**: Replace `#affordabilityResultBox` animation and reduced-motion rules with the live `#affordSimDetails` element ID.
7. **Sync Documentation & In-App Copy to 7 Themes**: Update documentation and the Tools button tooltip to accurately describe all 7 themes with Obsidian Amethyst as the default, and update the mobile help card footer to reference Help Hints in Tools.

### B. Additional Real Bugs Found by Independent Full-App Audit (11 Real Bugs)
8. **Honor "Merge Local + Cloud" from Local Mode**: Stop treating first-time connection from Local Mode with explicit **Merge** selected as an account switch that wipes offline entries (while preserving clean-load safety when switching between two *different* connected accounts or choosing **Load Cloud Only**).
9. **Prevent Stuck Sync Spinner**: Always reset the syncing indicator inside a `finally` block when a remote Gist pull finds a missing or unreadable vault file.
10. **Guard Against Truncated (>1 MB) or Corrupt Remote Gists**: Abort pushing over a remote vault if GitHub flags the file as truncated or if remote JSON fails to parse, and warn the user clearly.
11. **Fix Duplicate `"Vault: Vault: ..."` Header Label**: Remove the redundant `"Vault: "` prefix in the sync status updater.
12. **Defer Background Cloud Sync Until After PIN Unlock**: Avoid running startup sync behind the lock screen so status changes and toasts never leak while locked.
13. **Exclude Settled IOUs from Student Hub Totals & Badge**: Filter out settled IOUs so Student Hub totals match the Overview dashboard.
14. **Fix Recurring Bill Month Regression**: Sort paid months before updating `lastLoggedMonth` when undoing a deleted recurring bill or logging a past month from the Calendar.
15. **Add Validation Toasts, Decimal Rounding & Upper Caps Across Financial Forms**: Eliminate silent failures and extreme/malformed number entries across Direct IOU, Recurring Bill, Income, Goal, Custom Preset, Wallet Top-Up/Transfer/Calibrate, Magic Bar, Calendar Quick Log, and Banknote Counter.
16. **Clarify Overview Recent Transactions Empty State Under Active Filters**: When expenses exist but Ledger filters match zero items, explain that filters are active and provide a one-tap **Reset Filters** action.
17. **Harden Storage Quota Exhaustion Recovery**: Add a final snapshot-clearing fallback and user warning toast if browser storage remains full.
18. **Missing Utility/Help Classes, Menu Lifecycle & Clutter Cleanup**: Add missing offline CSS utility and help-popover styles (`pb-2`, `tracking-wide`, help title/footer styles), close the Tools tray when locking the app or opening Onboarding, and remove temporary uploaded attachment files.

---

## 4. Automated Bug-Hunting Re-Verification & Safeguards

After implementing every fix, we will re-run an automated verification suite to prove zero regressions across PC, mobile, math, storage, sync, and offline PWA behavior:

- **Executable Logic Suite**: Test math expression evaluation edge cases, exact split-bill cent distribution, CSV escaping/parsing round-trips, Gist URL generation (verifying zero `"??"`), display-name sanitization, file-size limit messaging, multi-device merge conflict resolution, and all `openSecureDialog` caller contracts.
- **Static & Offline Integrity Suite**: Verify zero duplicate DOM IDs, zero orphan CSS ID selectors, zero missing Tailwind utility classes in the inline stylesheet, valid Service Worker fallback responses, clean JavaScript syntax, and passing build + lint checks.
- **Data-Safety & Privacy Safeguards**: Double-confirmed 6+ character passphrases for encrypted backups and pairing keys, visible brute-force PIN lockout feedback with deferred sync behind the lock screen, and strict overwrite guards against truncated or unreadable cloud vaults.
