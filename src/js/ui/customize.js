/**
 * Customization Studio: Classic + 4 Alternative Themes (Dark & Light),
 * Active Categories / Campus Fee Hiding, Layout Sections, Density, Help Hints,
 * PIN Lock Settings & Safe One-Click Reset Customizations.
 *
 * @module src/js/ui/customize.js
 */

import { UNIVERSITY_CATEGORIES } from '../config/constants.js';
import {
  buildDefaultPreferences,
  isCategoryHidden,
  saveState,
  store,
  VALID_THEME_IDS,
} from '../state/store.js';
import { $, escapeHTML, nextOpTs } from '../core/utils.js';
import {
  disablePinLock,
  enableOrUpdatePin,
  isPinEnabled,
  openSecureDialog,
  syncHeaderLockButton,
} from '../core/security.js';
import { applyFilters, populateCategoryDropdowns, showToast } from './renderers.js';
import { renderAnalyticsTab } from '../features/analytics.js';

export const THEME_PRESETS = [
  {
    id: 'classic',
    name: 'UniSpend Classic',
    tag: 'Original Default',
    darkBg: '#070b14',
    darkAccent: '#38bdf8',
    lightBg: '#f4f7fb',
    lightAccent: '#0284c7',
  },
  {
    id: 'emerald',
    name: 'Emerald Mint',
    tag: 'Fresh Campus',
    darkBg: '#05110e',
    darkAccent: '#34d399',
    lightBg: '#f2fbf7',
    lightAccent: '#059669',
  },
  {
    id: 'violet',
    name: 'Royal Violet',
    tag: 'Deep Indigo',
    darkBg: '#0b0816',
    darkAccent: '#a78bfa',
    lightBg: '#f7f4fc',
    lightAccent: '#7c3aed',
  },
  {
    id: 'amber',
    name: 'Warm Amber',
    tag: 'Study Glow',
    darkBg: '#120d07',
    darkAccent: '#fbbf24',
    lightBg: '#fdf9f2',
    lightAccent: '#d97706',
  },
  {
    id: 'slate',
    name: 'Graphite Slate',
    tag: 'Minimal Pro',
    darkBg: '#0b0d10',
    darkAccent: '#cbd5e1',
    lightBg: '#f6f7f9',
    lightAccent: '#334155',
  },
];

const THEME_META_COLORS = {
  classic: { dark: '#070b14', light: '#f4f7fb' },
  emerald: { dark: '#05110e', light: '#f2fbf7' },
  violet: { dark: '#0b0816', light: '#f7f4fc' },
  amber: { dark: '#120d07', light: '#fdf9f2' },
  slate: { dark: '#0b0d10', light: '#f6f7f9' },
};

/**
 * Apply all persisted preferences (theme, dark/light mode, density, visible sections, help hints) to the DOM.
 */
export function applyPreferencesToDOM() {
  const prefs = store.state.preferences || buildDefaultPreferences(1000);
  const theme = VALID_THEME_IDS.includes(prefs.theme) ? prefs.theme : 'classic';
  const colorMode = prefs.colorMode === 'light' ? 'light' : 'dark';
  const density = prefs.density === 'compact' ? 'compact' : 'comfortable';

  const html = document.documentElement;
  html.setAttribute('data-theme', theme);
  html.setAttribute('data-density', density);
  html.classList.toggle('dark', colorMode === 'dark');
  html.classList.toggle('light', colorMode === 'light');

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme && THEME_META_COLORS[theme]) {
    metaTheme.setAttribute('content', THEME_META_COLORS[theme][colorMode]);
  }

  // Dashboard section visibility
  const hs = prefs.hiddenSections || {};
  $('sectionWalletBar')?.classList.toggle('hidden', Boolean(hs.walletBar));
  $('sectionSafePocket')?.classList.toggle('hidden', Boolean(hs.safePocket));
  $('sectionMagicBar')?.classList.toggle('hidden', Boolean(hs.magicBar));
  $('overviewTopInsightBanner')?.classList.toggle('hidden', Boolean(hs.topInsight));

  // Sync header Light/Dark mode quick icon
  const modeIcon = $('headerModeIcon');
  if (modeIcon) {
    modeIcon.className = colorMode === 'dark' ? 'ph-duotone ph-moon-stars text-base' : 'ph-duotone ph-sun text-base';
  }

  // Sync header Help Hints toggle state
  const hintsOn = prefs.helpHintsEnabled !== false;
  const pcHintBtn = $('headerHintsToggleBtn');
  if (pcHintBtn) {
    pcHintBtn.classList.toggle('text-sky-300', hintsOn);
    pcHintBtn.classList.toggle('border-sky-500/35', hintsOn);
    pcHintBtn.classList.toggle('bg-sky-500/15', hintsOn);
    pcHintBtn.classList.toggle('text-slate-400', !hintsOn);
    pcHintBtn.classList.toggle('border-slate-700', !hintsOn);
    pcHintBtn.classList.toggle('bg-slate-800/90', !hintsOn);
    pcHintBtn.setAttribute('aria-pressed', hintsOn ? 'true' : 'false');
  }
  const pcHintIcon = $('headerHintsIcon');
  if (pcHintIcon) {
    pcHintIcon.className = hintsOn ? 'ph-duotone ph-question text-base' : 'ph-duotone ph-question text-base opacity-50';
  }

  syncHeaderLockButton();

  // If Analytics charts are visible, re-render so chart text/grid adapt to Dark/Light
  if (store.activeTab === 'analytics') {
    renderAnalyticsTab();
  } else {
    store.dirtyTabs.analytics = true;
  }
}

export function setThemePreset(themeId, notify = false) {
  if (!VALID_THEME_IDS.includes(themeId)) return;
  if (!store.state.preferences) store.state.preferences = buildDefaultPreferences(nextOpTs());
  store.state.preferences.theme = themeId;
  store.state.preferences.updatedAt = nextOpTs();
  applyPreferencesToDOM();
  saveState(true);
  renderCustomizeModal();
  if (notify) {
    const found = THEME_PRESETS.find(t => t.id === themeId);
    showToast(`Theme switched to ${found ? found.name : themeId}`, 'info');
  }
}

export function setColorMode(mode, notify = false) {
  const next = mode === 'light' ? 'light' : 'dark';
  if (!store.state.preferences) store.state.preferences = buildDefaultPreferences(nextOpTs());
  store.state.preferences.colorMode = next;
  store.state.preferences.updatedAt = nextOpTs();
  applyPreferencesToDOM();
  saveState(true);
  renderCustomizeModal();
  if (notify) {
    showToast(`Switched to ${next === 'light' ? 'Light' : 'Dark'} mode`, 'info');
  }
}

export function toggleColorMode() {
  const cur = store.state.preferences?.colorMode === 'light' ? 'light' : 'dark';
  setColorMode(cur === 'dark' ? 'light' : 'dark', true);
}

export function toggleHelpHints(notify = true) {
  if (!store.state.preferences) store.state.preferences = buildDefaultPreferences(nextOpTs());
  const next = store.state.preferences.helpHintsEnabled === false;
  store.state.preferences.helpHintsEnabled = next;
  store.state.preferences.updatedAt = nextOpTs();
  applyPreferencesToDOM();
  saveState(true);
  renderCustomizeModal();
  if (notify) {
    showToast(
      next
        ? 'Button Help Hints enabled (hover on PC or long-press on mobile).'
        : 'Button Help Hints muted.',
      'info'
    );
  }
}

export function toggleCategoryVisibility(catId) {
  if (!store.state.preferences) store.state.preferences = buildDefaultPreferences(nextOpTs());
  const hidden = Array.isArray(store.state.preferences.hiddenCategories)
    ? [...store.state.preferences.hiddenCategories]
    : [];
  const idx = hidden.indexOf(catId);
  if (idx > -1) {
    hidden.splice(idx, 1);
  } else {
    if (hidden.length >= UNIVERSITY_CATEGORIES.length - 1) {
      showToast('Keep at least one active category enabled.', 'warning');
      return;
    }
    hidden.push(catId);
  }
  store.state.preferences.hiddenCategories = hidden;
  store.state.preferences.updatedAt = nextOpTs();
  saveState(true);
  populateCategoryDropdowns();
  applyFilters();
  renderCustomizeModal();
}

export function applyCampusFeePreset(presetKey) {
  if (presetKey === 'free_hostel') {
    toggleCategoryVisibility('Dorm / Housing & Rent');
    const nowHidden = isCategoryHidden('Dorm / Housing & Rent');
    showToast(
      nowHidden
        ? 'Hid "Dorm / Housing & Rent" for Free Hostel / At-Home setup.'
        : 'Restored "Dorm / Housing & Rent" category.',
      'info'
    );
  } else if (presetKey === 'free_tuition') {
    toggleCategoryVisibility('Tuition & Academic Fees');
    const nowHidden = isCategoryHidden('Tuition & Academic Fees');
    showToast(
      nowHidden
        ? 'Hid "Tuition & Academic Fees" for Tuition-Free / Covered setup.'
        : 'Restored "Tuition & Academic Fees" category.',
      'info'
    );
  }
}

export function toggleDashboardSection(sectionKey) {
  if (!store.state.preferences) store.state.preferences = buildDefaultPreferences(nextOpTs());
  if (!store.state.preferences.hiddenSections) store.state.preferences.hiddenSections = {};
  store.state.preferences.hiddenSections[sectionKey] = !store.state.preferences.hiddenSections[sectionKey];
  store.state.preferences.updatedAt = nextOpTs();
  applyPreferencesToDOM();
  saveState(true);
  renderCustomizeModal();
}

export function setDisplayDensity(density) {
  if (!store.state.preferences) store.state.preferences = buildDefaultPreferences(nextOpTs());
  store.state.preferences.density = density === 'compact' ? 'compact' : 'comfortable';
  store.state.preferences.updatedAt = nextOpTs();
  applyPreferencesToDOM();
  saveState(true);
  renderCustomizeModal();
}

/**
 * Safely reset ALL customizations to defaults (UniSpend Classic Dark, all categories visible,
 * all dashboard sections visible, Comfortable density, Help Hints ON) WITHOUT deleting any financial records.
 */
export async function resetCustomizationsToDefaults() {
  const res = await openSecureDialog({
    title: 'Reset All Customizations?',
    subtitle:
      'Restores UniSpend Classic Dark theme, unhides all categories/fees, shows all dashboard panels, and re-enables Help Hints. Your expenses, wallet balances, IOUs, bills, and goals stay 100% untouched.',
    mode: 'confirm',
    confirmLabel: 'Reset Customizations',
  });
  if (!res || !res.confirmed) return;

  store.state.preferences = buildDefaultPreferences(nextOpTs());
  applyPreferencesToDOM();
  populateCategoryDropdowns();
  saveState(true);
  applyFilters();
  renderCustomizeModal();
  showToast('Restored default Classic Dark theme & layout. Financial data untouched!', 'success');
}

export async function handleSetupOrChangePin() {
  const res = await openSecureDialog({
    title: isPinEnabled() ? 'Change App PIN Lock' : 'Enable Local PIN Lock',
    subtitle: 'Choose a 4 to 6 digit numeric PIN. Stored as a salted PBKDF2-SHA256 hash—never saved in plaintext.',
    mode: 'pin_setup',
    confirmLabel: isPinEnabled() ? 'Update PIN' : 'Enable PIN',
  });
  if (!res || !res.confirmed || !res.value) return;
  try {
    await enableOrUpdatePin(res.value);
    renderCustomizeModal();
    showToast('PIN Lock enabled! Tap the lock icon in the header anytime to lock.', 'success');
  } catch (err) {
    showToast(err.message || 'Could not set PIN.', 'warning');
  }
}

export async function handleRemovePinLock() {
  if (!isPinEnabled()) return;
  const res = await openSecureDialog({
    title: 'Remove PIN Lock',
    subtitle: 'Enter your current PIN to disable the local lock screen.',
    mode: 'passphrase',
    placeholder: 'Current 4-6 digit PIN',
    confirmLabel: 'Remove PIN',
  });
  if (!res || !res.confirmed || !res.value) return;
  try {
    await disablePinLock(res.value);
    renderCustomizeModal();
    showToast('PIN Lock disabled.', 'info');
  } catch (err) {
    showToast(err.message || 'Incorrect PIN.', 'warning');
  }
}

export function openCustomizeModal() {
  renderCustomizeModal();
  $('customizeModal')?.classList.remove('hidden');
}

export function closeCustomizeModal() {
  $('customizeModal')?.classList.add('hidden');
}

export function renderThemePickerGrid(containerEl, activeTheme, activeMode, clickFnName = 'setThemePreset') {
  if (!containerEl) return;
  const isLight = activeMode === 'light';
  containerEl.innerHTML = THEME_PRESETS.map(t => {
    const isActive = t.id === activeTheme;
    const bg = isLight ? t.lightBg : t.darkBg;
    const accent = isLight ? t.lightAccent : t.darkAccent;
    return `
      <button type="button" onclick="${clickFnName}('${t.id}', true)" class="usp-theme-card ${isActive ? 'is-active' : ''}">
        <div class="flex items-center justify-between gap-2 w-full">
          <div class="flex items-center gap-1.5">
            <span class="w-4 h-4 rounded-full border border-white/20 shrink-0" style="background:${bg}"></span>
            <span class="w-4 h-4 rounded-full border border-white/20 shrink-0" style="background:${accent}"></span>
          </div>
          ${isActive ? `<i class="ph-fill ph-check-circle text-sm" style="color:${accent}"></i>` : ''}
        </div>
        <div>
          <p class="text-xs font-bold text-white leading-tight">${escapeHTML(t.name)}</p>
          <p class="text-[10px] text-slate-400 mt-0.5">${escapeHTML(t.tag)}</p>
        </div>
      </button>
    `;
  }).join('');
}

export function renderCustomizeModal() {
  const modal = $('customizeModal');
  if (!modal) return;
  const prefs = store.state.preferences || buildDefaultPreferences(1000);
  const isLight = prefs.colorMode === 'light';

  renderThemePickerGrid($('customizeThemeGrid'), prefs.theme, prefs.colorMode, 'setThemePreset');

  const btnDark = $('custModeDarkBtn');
  const btnLight = $('custModeLightBtn');
  if (btnDark && btnLight) {
    btnDark.className = !isLight
      ? 'usp-btn usp-btn-sm flex-1 bg-sky-500 text-white usp-solid-btn'
      : 'usp-btn usp-btn-sm flex-1 bg-slate-800 text-slate-300 border border-slate-700';
    btnLight.className = isLight
      ? 'usp-btn usp-btn-sm flex-1 bg-sky-500 text-white usp-solid-btn'
      : 'usp-btn usp-btn-sm flex-1 bg-slate-800 text-slate-300 border border-slate-700';
  }

  // Quick student campus fee presets
  const freeHostelChk = $('custPresetFreeHostel');
  const freeTuitionChk = $('custPresetFreeTuition');
  if (freeHostelChk) freeHostelChk.checked = isCategoryHidden('Dorm / Housing & Rent');
  if (freeTuitionChk) freeTuitionChk.checked = isCategoryHidden('Tuition & Academic Fees');

  // Full category toggles
  const catGrid = $('customizeCategoriesGrid');
  if (catGrid) {
    catGrid.innerHTML = UNIVERSITY_CATEGORIES.map(c => {
      const hidden = isCategoryHidden(c.id);
      return `
        <button type="button" onclick="toggleCategoryVisibility('${escapeHTML(c.id).replace(/'/g, "\\'")}')"
          class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left transition ${
            hidden
              ? 'bg-slate-950/60 border-slate-800 text-slate-500 opacity-65'
              : 'bg-slate-900/90 border-slate-700/90 text-slate-200 hover:border-sky-500/40'
          }">
          <span class="flex items-center gap-2 min-w-0">
            <i class="ph-bold ${c.icon} text-sm shrink-0" style="color:${hidden ? '#64748b' : c.color}"></i>
            <span class="text-xs font-medium truncate">${escapeHTML(c.id)}</span>
          </span>
          <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
            hidden ? 'bg-slate-800 text-slate-400' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
          } shrink-0">${hidden ? 'Hidden' : 'Active'}</span>
        </button>
      `;
    }).join('');
  }

  // Section visibility checkboxes
  const hs = prefs.hiddenSections || {};
  const mapSec = [
    ['custSecWallet', !hs.walletBar],
    ['custSecPocket', !hs.safePocket],
    ['custSecMagic', !hs.magicBar],
    ['custSecInsight', !hs.topInsight],
  ];
  mapSec.forEach(([id, visible]) => {
    const el = $(id);
    if (el) el.checked = visible;
  });

  // Density buttons
  const dComf = $('custDensityComfortable');
  const dComp = $('custDensityCompact');
  if (dComf && dComp) {
    const isCompact = prefs.density === 'compact';
    dComf.className = !isCompact
      ? 'usp-btn usp-btn-sm flex-1 bg-sky-500 text-white usp-solid-btn'
      : 'usp-btn usp-btn-sm flex-1 bg-slate-800 text-slate-300 border border-slate-700';
    dComp.className = isCompact
      ? 'usp-btn usp-btn-sm flex-1 bg-sky-500 text-white usp-solid-btn'
      : 'usp-btn usp-btn-sm flex-1 bg-slate-800 text-slate-300 border border-slate-700';
  }

  // Help Hints checkbox
  const hintsChk = $('custHelpHintsToggle');
  if (hintsChk) hintsChk.checked = prefs.helpHintsEnabled !== false;

  syncHeaderLockButton();
}
