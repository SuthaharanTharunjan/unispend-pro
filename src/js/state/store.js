/**
 * Unified Reactive Application Store, Preferences, Persistence & Tombstone State Manager
 * Starts brand-new users with a clean zero-data workspace (no fake demo records).
 *
 * @module src/js/state/store.js
 */

import { syncWithCloud } from '../features/cloudSync.js';
import {
  CURRENCIES,
  DEFAULT_PRESETS,
  LEGACY_CATEGORY_MAP,
  STORAGE_KEY_UNIFIED,
  UNIVERSITY_CATEGORIES,
  normalizeCategoryName,
  normalizeExpenseType,
} from '../config/constants.js';
import {
  $,
  getLocalISODate,
  makeId,
  nextOpTs,
  safeStorageGet,
  toUSD,
} from '../core/utils.js';
import { clampFiniteNumber, safeJsonParse } from '../core/security.js';
import {
  buildDefaultWallet,
  canonicalPaymentLabel,
  getWalletAccountForPayment,
} from './walletEngine.js';

export const VALID_THEME_IDS = ['classic', 'emerald', 'violet', 'amber', 'slate'];

export function buildDefaultPreferences(ts = 1000) {
  return {
    theme: 'classic',
    colorMode: 'dark',
    hiddenCategories: [],
    hiddenSections: {
      walletBar: false,
      safePocket: false,
      magicBar: false,
      topInsight: false,
    },
    density: 'comfortable',
    helpHintsEnabled: true,
    updatedAt: ts,
  };
}

/**
 * Shared reactive runtime & persisted application store.
 */
export const store = {
  state: {
    currency: 'USD',
    currencyUpdatedAt: 1000,
    autoCsv: false,
    onboardingCompleted: false,
    preferences: buildDefaultPreferences(1000),
    budgets: {
      monthlyTotalUSD: 450,
      categoryLimitsUSD: {},
      updatedAt: 1000,
    },
    wallet: buildDefaultWallet(1000),
    expenses: [],
    incomes: [],
    ious: [],
    recurring: [],
    goals: [],
    presets: [],
    deletedIds: [],
    deletedMap: {},
    snapshots: [],
  },
  calendarViewYear: new Date().getFullYear(),
  calendarViewMonth: new Date().getMonth(),
  selectedCalendarDate: getLocalISODate(),
  magicPayMode: 'cash',
  noteCounts: {},
  syncConfig: {
    mode: 'none',
    gistToken: '',
    gistId: '',
    gistFileName: 'unispend_pro_vault.json',
    lastSyncedAt: null,
    sessionOnlyToken: false,
  },
  activeTab: 'overview',
  latestCategoryTotals: {},
  latestCategoryCounts: {},
  periodCategoryTotals: {},
  periodCategoryCounts: {},
  syncDebounceTimer: null,
  hasPendingCloudPush: false,
  stateResetEpoch: 0,
  latestLivingSpend: 0,
  dirtyTabs: {
    analytics: true,
    insights: true,
    hub: true,
    history: true,
  },
};

export function invalidateStaleToasts() {
  store.stateResetEpoch++;
  const tc = $('toastContainer');
  if (tc) tc.innerHTML = '';
}

export function buildDefaultBudgets(ts = 1000) {
  const limits = {};
  UNIVERSITY_CATEGORIES.forEach(c => {
    limits[c.id] = c.baseLimitUSD;
  });
  return { monthlyTotalUSD: 450, categoryLimitsUSD: limits, updatedAt: ts };
}

export function isRecurringPaid(rec, ym) {
  if (!rec || !ym) return false;
  if (Array.isArray(rec.paidMonths)) return rec.paidMonths.includes(ym);
  return rec.lastLoggedMonth === ym;
}

export function isCategoryHidden(catId) {
  const hidden = store.state.preferences?.hiddenCategories;
  return Array.isArray(hidden) && hidden.includes(catId);
}

export function getActiveCategories() {
  const hiddenSet = new Set(
    Array.isArray(store.state.preferences?.hiddenCategories)
      ? store.state.preferences.hiddenCategories
      : []
  );
  const visible = UNIVERSITY_CATEGORIES.filter(c => !hiddenSet.has(c.id));
  return visible.length > 0 ? visible : [UNIVERSITY_CATEGORIES[UNIVERSITY_CATEGORIES.length - 1]];
}

export function sanitizeId(rawId, prefix = 'ID') {
  const clean = String(rawId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return clean || makeId(prefix);
}

export function sanitizePreferences(rawPrefs) {
  const defaults = buildDefaultPreferences(1000);
  if (!rawPrefs || typeof rawPrefs !== 'object') return defaults;
  const theme = VALID_THEME_IDS.includes(rawPrefs.theme) ? rawPrefs.theme : 'classic';
  const colorMode = rawPrefs.colorMode === 'light' ? 'light' : 'dark';
  const density = rawPrefs.density === 'compact' ? 'compact' : 'comfortable';
  const validCatIds = new Set(UNIVERSITY_CATEGORIES.map(c => c.id));
  const rawHidden = Array.isArray(rawPrefs.hiddenCategories) ? rawPrefs.hiddenCategories : [];
  const hiddenCategories = Array.from(new Set(rawHidden.filter(id => validCatIds.has(id))));
  // Always keep at least one category active
  if (hiddenCategories.length >= UNIVERSITY_CATEGORIES.length) {
    hiddenCategories.pop();
  }
  const hs = rawPrefs.hiddenSections && typeof rawPrefs.hiddenSections === 'object' ? rawPrefs.hiddenSections : {};
  return {
    theme,
    colorMode,
    hiddenCategories,
    hiddenSections: {
      walletBar: Boolean(hs.walletBar),
      safePocket: Boolean(hs.safePocket),
      magicBar: Boolean(hs.magicBar),
      topInsight: Boolean(hs.topInsight),
    },
    density,
    helpHintsEnabled: rawPrefs.helpHintsEnabled !== false,
    updatedAt: clampFiniteNumber(rawPrefs.updatedAt, { min: 0, max: 1e15, fallback: 1000 }),
  };
}

export function sanitizeLoadedState() {
  if (!CURRENCIES[store.state.currency]) store.state.currency = 'USD';
  store.state.currencyUpdatedAt = clampFiniteNumber(store.state.currencyUpdatedAt, {
    min: 0,
    max: 1e15,
    fallback: 1000,
  });
  store.state.autoCsv = Boolean(store.state.autoCsv);
  store.state.onboardingCompleted = Boolean(store.state.onboardingCompleted);
  store.state.preferences = sanitizePreferences(store.state.preferences);

  if (!store.state.wallet || typeof store.state.wallet !== 'object') {
    store.state.wallet = buildDefaultWallet();
  }
  store.state.wallet.cashBaseUSD = clampFiniteNumber(store.state.wallet.cashBaseUSD, {
    min: -1e9,
    max: 1e9,
    fallback: 0,
  });
  store.state.wallet.bankBaseUSD = clampFiniteNumber(store.state.wallet.bankBaseUSD, {
    min: -1e9,
    max: 1e9,
    fallback: 0,
  });
  store.state.wallet.baselineCashUSD = clampFiniteNumber(
    store.state.wallet.baselineCashUSD !== undefined
      ? store.state.wallet.baselineCashUSD
      : store.state.wallet.cashBaseUSD,
    { min: -1e9, max: 1e9, fallback: 0 }
  );
  store.state.wallet.baselineBankUSD = clampFiniteNumber(
    store.state.wallet.baselineBankUSD !== undefined
      ? store.state.wallet.baselineBankUSD
      : store.state.wallet.bankBaseUSD,
    { min: -1e9, max: 1e9, fallback: 0 }
  );
  store.state.wallet.baselineUpdatedAt = clampFiniteNumber(
    store.state.wallet.baselineUpdatedAt || store.state.wallet.updatedAt,
    { min: 0, max: 1e15, fallback: 1000 }
  );
  store.state.wallet.updatedAt = clampFiniteNumber(store.state.wallet.updatedAt, {
    min: 0,
    max: 1e15,
    fallback: 1000,
  });
  if (!Array.isArray(store.state.wallet.ops)) store.state.wallet.ops = [];
  if (!Array.isArray(store.state.wallet.absorbedOpIds)) store.state.wallet.absorbedOpIds = [];
  if (!Array.isArray(store.state.wallet.transfers)) store.state.wallet.transfers = [];
  if (!Array.isArray(store.state.wallet.history)) store.state.wallet.history = [];

  if (!Array.isArray(store.state.expenses)) store.state.expenses = [];
  store.state.expenses = store.state.expenses
    .filter(e => e && typeof e === 'object')
    .map(e => {
      e.id = sanitizeId(e.id, 'EXP');
      e.category = normalizeCategoryName(e.category);
      e.type = normalizeExpenseType(e.type);
      const acc = getWalletAccountForPayment(e.payment);
      e.payment = canonicalPaymentLabel(acc);
      e.baseUSD = clampFiniteNumber(e.baseUSD, { min: 0, max: 1e9, fallback: 0 });
      e.description = String(e.description || 'Expense').slice(0, 140);
      e.notes = String(e.notes || '').slice(0, 240);
      if (!e.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(e.date))) e.date = getLocalISODate();
      return e;
    });

  if (!Array.isArray(store.state.recurring)) store.state.recurring = [];
  store.state.recurring = store.state.recurring
    .filter(r => r && typeof r === 'object')
    .map(r => {
      r.id = sanitizeId(r.id, 'REC');
      r.category = normalizeCategoryName(r.category);
      r.baseUSD = clampFiniteNumber(r.baseUSD, { min: 0, max: 1e9, fallback: 0 });
      r.dueDay = Math.min(31, Math.max(1, parseInt(r.dueDay, 10) || 5));
      if (r.account !== 'cash' && r.account !== 'bank') r.account = 'bank';
      if (!Array.isArray(r.paidMonths)) {
        r.paidMonths = r.lastLoggedMonth ? [String(r.lastLoggedMonth)] : [];
      }
      return r;
    });

  if (!Array.isArray(store.state.incomes)) store.state.incomes = [];
  store.state.incomes = store.state.incomes
    .filter(i => i && typeof i === 'object')
    .map(i => {
      i.id = sanitizeId(i.id, 'INC');
      i.baseUSD = clampFiniteNumber(i.baseUSD, { min: 0, max: 1e9, fallback: 0 });
      if (i.account !== 'cash' && i.account !== 'bank') {
        i.account = String(i.source || '').toLowerCase().includes('tutor') ? 'cash' : 'bank';
      }
      if (!i.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(i.date))) i.date = getLocalISODate();
      return i;
    });

  if (!Array.isArray(store.state.ious)) store.state.ious = [];
  store.state.ious = store.state.ious
    .filter(u => u && typeof u === 'object')
    .map(u => {
      u.id = sanitizeId(u.id, 'IOU');
      u.baseUSD = clampFiniteNumber(u.baseUSD, { min: 0, max: 1e9, fallback: 0 });
      u.originalBaseUSD = clampFiniteNumber(
        u.originalBaseUSD !== undefined ? u.originalBaseUSD : u.baseUSD,
        { min: 0, max: 1e9, fallback: u.baseUSD }
      );
      u.direction = u.direction === 'i_owe' ? 'i_owe' : 'owed_to_me';
      if (u.account !== 'cash' && u.account !== 'bank' && u.account !== 'none') u.account = 'cash';
      if (!u.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(u.date))) u.date = getLocalISODate();
      return u;
    });

  if (!Array.isArray(store.state.goals)) store.state.goals = [];
  store.state.goals = store.state.goals
    .filter(g => g && typeof g === 'object')
    .map(g => {
      g.id = sanitizeId(g.id, 'GOAL');
      g.targetUSD = clampFiniteNumber(g.targetUSD, { min: 0.01, max: 1e9, fallback: 100 });
      g.savedUSD = clampFiniteNumber(g.savedUSD, { min: 0, max: g.targetUSD, fallback: 0 });
      return g;
    });

  if (!Array.isArray(store.state.presets) || store.state.presets.length === 0) {
    store.state.presets = JSON.parse(JSON.stringify(DEFAULT_PRESETS));
  }
  store.state.presets = store.state.presets
    .filter(p => p && typeof p === 'object')
    .map(p => {
      p.id = sanitizeId(p.id, 'PRE');
      p.category = normalizeCategoryName(p.category);
      p.baseUSD = clampFiniteNumber(p.baseUSD, { min: 0.01, max: 1e9, fallback: 1 });
      const acc = getWalletAccountForPayment(p.payment);
      p.payment = canonicalPaymentLabel(acc === 'none' ? 'cash' : acc);
      if (p.label === 'Canteen Meal') p.label = 'Cafeteria Meal';
      if (p.label === 'Tuk Ride') {
        p.label = 'Shared Rideshare';
        p.emoji = '🚕';
      }
      if (p.label === 'Night Kottu') {
        p.label = 'Late-Night Takeout';
        p.emoji = '🍕';
      }
      return p;
    });

  if (!store.state.budgets || typeof store.state.budgets !== 'object') {
    store.state.budgets = buildDefaultBudgets();
  }
  store.state.budgets.monthlyTotalUSD = clampFiniteNumber(store.state.budgets.monthlyTotalUSD, {
    min: 1,
    max: 1e9,
    fallback: 450,
  });
  const cleanLimits = {};
  const rawLimits =
    store.state.budgets.categoryLimitsUSD && typeof store.state.budgets.categoryLimitsUSD === 'object'
      ? store.state.budgets.categoryLimitsUSD
      : {};
  UNIVERSITY_CATEGORIES.forEach(c => {
    const legacyKey = Object.keys(LEGACY_CATEGORY_MAP).find(k => LEGACY_CATEGORY_MAP[k] === c.id);
    const val = rawLimits[c.id] !== undefined ? rawLimits[c.id] : legacyKey ? rawLimits[legacyKey] : c.baseLimitUSD;
    cleanLimits[c.id] = clampFiniteNumber(val, { min: 0.01, max: 1e9, fallback: c.baseLimitUSD });
  });
  store.state.budgets.categoryLimitsUSD = cleanLimits;

  // Sanitize tombstones safely (prevent dangerous keys)
  const cleanDeletedMap = {};
  if (store.state.deletedMap && typeof store.state.deletedMap === 'object') {
    for (const [k, v] of Object.entries(store.state.deletedMap)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const safeK = sanitizeId(k, 'DEL');
      cleanDeletedMap[safeK] = clampFiniteNumber(v, { min: 0, max: 1e15, fallback: 1000 });
    }
  }
  store.state.deletedMap = cleanDeletedMap;
  if (!Array.isArray(store.state.deletedIds)) store.state.deletedIds = Object.keys(cleanDeletedMap);
  if (!Array.isArray(store.state.snapshots)) store.state.snapshots = [];
}

export function loadUnifiedState() {
  const rawUnified = safeStorageGet(STORAGE_KEY_UNIFIED) || safeStorageGet('unispend_pro_state_v5');
  if (rawUnified) {
    try {
      const parsed = safeJsonParse(rawUnified);
      if (parsed && typeof parsed === 'object') {
        store.state = { ...store.state, ...parsed };
        // Existing users upgrading from an older version skip first-time onboarding automatically
        if (parsed.onboardingCompleted === undefined) {
          store.state.onboardingCompleted = true;
        }
        sanitizeLoadedState();
        saveState(false);
        return;
      }
    } catch (e) {
      console.warn('Failed to parse unified state, checking legacy migration:', e);
    }
  }

  // Check if any legacy keys exist; otherwise initialize a CLEAN zero-data workspace for onboarding
  const legacyCurr =
    safeStorageGet('unispend_pro_currency_v5') ||
    safeStorageGet('unispend_pro_currency_v4') ||
    safeStorageGet('unispend_pro_currency_v2');
  const rawExp =
    safeStorageGet('unispend_pro_expenses_v5') ||
    safeStorageGet('unispend_pro_expenses_v4') ||
    safeStorageGet('unispend_pro_expenses_v2');
  const rawInc = safeStorageGet('unispend_pro_incomes_v5') || safeStorageGet('unispend_pro_incomes_v4');
  const rawIous = safeStorageGet('unispend_pro_ious_v5') || safeStorageGet('unispend_pro_ious_v4');
  const rawRec = safeStorageGet('unispend_pro_recurring_v5');
  const rawGoals = safeStorageGet('unispend_pro_goals_v5') || safeStorageGet('unispend_pro_goals_v4');

  const hasLegacyData = Boolean(legacyCurr || rawExp || rawInc || rawIous || rawRec || rawGoals);

  store.state.currency = legacyCurr && CURRENCIES[legacyCurr] ? legacyCurr : 'USD';
  store.state.autoCsv =
    (safeStorageGet('unispend_pro_autocsv_v5') || safeStorageGet('unispend_pro_autocsv_v4')) === '1';
  store.state.onboardingCompleted = hasLegacyData;
  store.state.preferences = buildDefaultPreferences(1000);
  store.state.budgets = buildDefaultBudgets();
  store.state.wallet = buildDefaultWallet();
  store.state.presets = JSON.parse(JSON.stringify(DEFAULT_PRESETS));
  store.state.expenses = [];
  store.state.incomes = [];
  store.state.ious = [];
  store.state.recurring = [];
  store.state.goals = [];

  if (hasLegacyData) {
    try {
      if (rawExp) {
        const parsedExp = safeJsonParse(rawExp);
        if (Array.isArray(parsedExp)) {
          store.state.expenses = parsedExp.map(e => ({
            id: e.id || 'EXP-' + Date.now().toString(36),
            date: e.date || getLocalISODate(),
            category: e.category || 'Emergency & Miscellaneous',
            description: e.description || 'Expense',
            baseUSD:
              e.baseUSD !== undefined
                ? e.baseUSD
                : e.baseAmountUSD !== undefined
                  ? e.baseAmountUSD
                  : toUSD(e.amount || 0, store.state.currency),
            payment: canonicalPaymentLabel(getWalletAccountForPayment(e.payment || 'Physical Wallet (Cash)')),
            type: e.type || 'Optional',
            notes: e.notes || '',
            updatedAt: e.updatedAt || Date.now(),
          }));
        }
      }

      if (rawInc) {
        const parsedInc = safeJsonParse(rawInc);
        if (Array.isArray(parsedInc)) {
          store.state.incomes = parsedInc.map(i => ({
            id: i.id,
            date: i.date || getLocalISODate(),
            title: i.title,
            source: i.source || i.category || 'Family Allowance',
            account: i.account || 'bank',
            baseUSD:
              i.baseUSD !== undefined
                ? i.baseUSD
                : i.baseAmountUSD !== undefined
                  ? i.baseAmountUSD
                  : toUSD(i.amount || 0, store.state.currency),
            updatedAt: i.updatedAt || 1000,
          }));
        }
      }

      if (rawIous) {
        const parsedIous = safeJsonParse(rawIous);
        if (Array.isArray(parsedIous)) {
          store.state.ious = parsedIous.map(u => ({
            id: u.id,
            date: u.date || getLocalISODate(),
            person: u.person || u.friends || 'Classmate',
            description: u.description || u.desc || 'Shared Bill',
            baseUSD:
              u.baseUSD !== undefined
                ? u.baseUSD
                : u.baseOwedUSD !== undefined
                  ? u.baseOwedUSD
                  : toUSD(u.owedAmount || 0, store.state.currency),
            direction: u.direction || 'owed_to_me',
            account: u.account || 'cash',
            walletImpactOnCreate: Boolean(u.walletImpactOnCreate),
            settled: Boolean(u.settled),
            updatedAt: u.updatedAt || 1000,
          }));
        }
      }

      if (rawRec) {
        const parsedRec = safeJsonParse(rawRec);
        if (Array.isArray(parsedRec)) {
          store.state.recurring = parsedRec.map(r => ({
            id: r.id,
            title: r.title,
            category: r.category,
            account: r.account || 'bank',
            baseUSD:
              r.baseUSD !== undefined
                ? r.baseUSD
                : r.baseAmountUSD !== undefined
                  ? r.baseAmountUSD
                  : toUSD(r.amount || 0, store.state.currency),
            dueDay: r.dueDay || 5,
            lastLoggedMonth: r.lastLoggedMonth || r.lastPaidMonth || '',
            updatedAt: r.updatedAt || 1000,
          }));
        }
      }

      if (rawGoals) {
        const parsedGoals = safeJsonParse(rawGoals);
        if (Array.isArray(parsedGoals)) {
          store.state.goals = parsedGoals.map(g => ({
            id: g.id,
            title: g.title,
            targetUSD:
              g.targetUSD !== undefined
                ? g.targetUSD
                : g.baseTargetUSD !== undefined
                  ? g.baseTargetUSD
                  : toUSD(g.target || 100, store.state.currency),
            savedUSD:
              g.savedUSD !== undefined
                ? g.savedUSD
                : g.baseSavedUSD !== undefined
                  ? g.baseSavedUSD
                  : toUSD(g.saved || 0, store.state.currency),
            updatedAt: g.updatedAt || 1000,
          }));
        }
      }
    } catch (e) {
      store.state.expenses = [];
      store.state.incomes = [];
      store.state.ious = [];
      store.state.recurring = [];
      store.state.goals = [];
      store.state.wallet = buildDefaultWallet();
    }
  }

  sanitizeLoadedState();
  // Only persist immediately if legacy data was migrated; fresh installs persist once setup completes or user interacts
  if (hasLegacyData) {
    saveState(false);
  }
}

export function saveState(triggerCloud = true) {
  try {
    localStorage.setItem(STORAGE_KEY_UNIFIED, JSON.stringify(store.state));
  } catch (e) {
    try {
      if (Array.isArray(store.state.snapshots) && store.state.snapshots.length > 1) {
        store.state.snapshots = store.state.snapshots.slice(0, 1);
        localStorage.setItem(STORAGE_KEY_UNIFIED, JSON.stringify(store.state));
      }
    } catch (e2) {
      console.warn('localStorage quota exceeded:', e2);
    }
  }
  if (triggerCloud && store.syncConfig.mode === 'gist' && store.syncConfig.gistToken && store.syncConfig.gistId) {
    store.hasPendingCloudPush = true;
    if (store.syncDebounceTimer) clearTimeout(store.syncDebounceTimer);
    store.syncDebounceTimer = setTimeout(() => {
      syncWithCloud(false);
    }, 900);
  }
}

export function markDeleted(id, ts = nextOpTs()) {
  if (!id || id === '__proto__' || id === 'constructor' || id === 'prototype') return;
  if (!store.state.deletedMap || typeof store.state.deletedMap !== 'object') store.state.deletedMap = {};
  store.state.deletedMap[id] = Math.max(store.state.deletedMap[id] || 0, ts);
  if (!Array.isArray(store.state.deletedIds)) store.state.deletedIds = [];
  if (!store.state.deletedIds.includes(id)) store.state.deletedIds.push(id);
  if (store.state.deletedIds.length > 500) {
    const sortedEntries = Object.entries(store.state.deletedMap)
      .sort((a, b) => (a[1] || 0) - (b[1] || 0))
      .slice(-500);
    store.state.deletedMap = Object.fromEntries(sortedEntries);
    store.state.deletedIds = sortedEntries.map(e => e[0]);
  }
}

export function unmarkDeleted(id) {
  if (!id) return;
  if (store.state.deletedMap && Object.prototype.hasOwnProperty.call(store.state.deletedMap, id)) {
    delete store.state.deletedMap[id];
  }
  if (Array.isArray(store.state.deletedIds)) {
    store.state.deletedIds = store.state.deletedIds.filter(d => d !== id);
  }
}
