/**
 * Hardened CORS-Safe GitHub Gist Cloud Sync, Auto-Discovery, 3-Way Merge & Encrypted Device Pairing
 * - Strict https://api.github.com/gists allowlist & hex Gist ID validation
 * - Safe JSON parsing stripping __proto__/constructor/prototype
 * - 5 MB remote vault payload cap & sanitized user-facing error messages
 * - Optional Session-Only Token mode (keeps PAT out of localStorage)
 * - AES-256-GCM passphrase-encrypted Device Pairing Keys (`unispend_pair_v2:`)
 *
 * @module src/js/features/cloudSync.js
 */

import { CURRENCIES, STORAGE_KEY_SYNC } from '../config/constants.js';
import { applyFilters, openSyncModal, showToast, syncCurrencyLabels } from '../ui/renderers.js';
import { sanitizeLoadedState, sanitizePreferences, saveState, store } from '../state/store.js';
import { applyPreferencesToDOM } from '../ui/customize.js';
import { $, copyTextSafe, safeStorageGet } from '../core/utils.js';
import {
  MAX_REMOTE_VAULT_BYTES,
  buildGitHubGistUrl,
  createEncryptedPairingBundle,
  decryptEncryptedPairingBundle,
  isPlausibleGitHubToken,
  isValidGitHubGistId,
  openSecureDialog,
  safeJsonParse,
  sanitizeApiError,
  stripDangerousKeys,
} from '../core/security.js';

const SESSION_TOKEN_KEY = 'unispend_pro_session_token_v1';
let isSyncInFlight = false;

export async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function extractCleanGistId(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s) return '';
  const urlMatch = s.match(/gist\.github\.com\/(?:[^/]+\/)?([a-fA-F0-9]{16,40})/);
  if (urlMatch && isValidGitHubGistId(urlMatch[1])) return urlMatch[1];
  const candidate = s.replace(/^https?:\/\/[^/]+\//i, '').split(/[?#/\s]/).filter(Boolean).pop() || '';
  return isValidGitHubGistId(candidate) ? candidate : '';
}

export function cleanGitHubToken(rawToken) {
  return String(rawToken || '').trim().replace(/^Bearer\s+/i, '').replace(/\s+/g, '');
}

export function handleSyncInputAutoDetect(inputEl) {
  if (!inputEl) return;
  const val = inputEl.value.trim();
  if (/^unispend_pair(_v2)?:/i.test(val)) {
    if ($('pairingKeyInput')) $('pairingKeyInput').value = val;
    inputEl.value = '';
    applyDevicePairingKey();
  }
}

export function toggleSessionOnlyToken(checked) {
  store.syncConfig.sessionOnlyToken = Boolean(checked);
  saveSyncConfig();
  showToast(
    store.syncConfig.sessionOnlyToken
      ? 'Session-Only Token enabled: your GitHub token will not be saved to localStorage.'
      : 'Remember Token enabled: token stored locally for automatic sync.',
    'info'
  );
}

export function loadSyncConfig() {
  try {
    const raw = safeStorageGet(STORAGE_KEY_SYNC) || safeStorageGet('unispend_pro_sync_cfg_v4');
    if (raw) {
      const parsed = safeJsonParse(raw);
      if (parsed && typeof parsed === 'object') {
        store.syncConfig = {
          mode: parsed.mode === 'gist' ? 'gist' : 'none',
          gistToken: typeof parsed.gistToken === 'string' ? parsed.gistToken : '',
          gistId: typeof parsed.gistId === 'string' ? parsed.gistId : '',
          gistFileName: typeof parsed.gistFileName === 'string' ? parsed.gistFileName : 'unispend_pro_vault.json',
          lastSyncedAt: Number.isFinite(Number(parsed.lastSyncedAt)) ? Number(parsed.lastSyncedAt) : null,
          sessionOnlyToken: Boolean(parsed.sessionOnlyToken),
        };
      }
    }
    if (store.syncConfig.sessionOnlyToken) {
      try {
        const sessTok = sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
        store.syncConfig.gistToken = cleanGitHubToken(sessTok);
      } catch (_) {}
    }
  } catch (_) {}

  if (store.syncConfig.gistId) store.syncConfig.gistId = extractCleanGistId(store.syncConfig.gistId);
  if (store.syncConfig.gistToken) store.syncConfig.gistToken = cleanGitHubToken(store.syncConfig.gistToken);
  if ($('gistTokenInput')) $('gistTokenInput').value = store.syncConfig.gistToken || '';
  if ($('gistIdInput')) $('gistIdInput').value = store.syncConfig.gistId || '';
  if ($('sessionOnlyTokenToggle')) $('sessionOnlyTokenToggle').checked = Boolean(store.syncConfig.sessionOnlyToken);
  updateSyncStatusUI();
}

export function saveSyncConfig() {
  try {
    const persisted = {
      mode: store.syncConfig.mode,
      gistId: store.syncConfig.gistId,
      gistFileName: store.syncConfig.gistFileName || 'unispend_pro_vault.json',
      lastSyncedAt: store.syncConfig.lastSyncedAt,
      sessionOnlyToken: Boolean(store.syncConfig.sessionOnlyToken),
      gistToken: store.syncConfig.sessionOnlyToken ? '' : (store.syncConfig.gistToken || ''),
    };
    localStorage.setItem(STORAGE_KEY_SYNC, JSON.stringify(persisted));

    if (store.syncConfig.sessionOnlyToken) {
      if (store.syncConfig.gistToken) {
        sessionStorage.setItem(SESSION_TOKEN_KEY, store.syncConfig.gistToken);
      } else {
        sessionStorage.removeItem(SESSION_TOKEN_KEY);
      }
    } else {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch (_) {}
  updateSyncStatusUI();
}

export function updateSyncStatusUI(transientState = null) {
  const pill = $('syncStatusPill');
  const icon = $('syncStatusIcon');
  const text = $('syncStatusText');
  const dot = $('headerSyncDot');
  const label = $('headerVaultLabel');
  const gistBadge = $('gistSyncStatusBadge');
  const lastSyncEl = $('lastSyncTimestampLabel');
  const banner = $('modalSyncBanner');
  const bannerTitle = $('modalSyncBannerTitle');
  const topSyncIcon = $('topSyncNowIcon');
  const mobSyncIcon = $('mobSyncNowIcon');
  const modalSyncIcon = $('modalQuickSyncIcon');

  const timeStr = store.syncConfig.lastSyncedAt
    ? new Date(store.syncConfig.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  if (transientState === 'syncing') {
    if (pill) pill.className = 'flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30 transition';
    if (icon) icon.className = 'ph-duotone ph-arrows-clockwise text-sm animate-spin';
    if (text) text.textContent = 'SYNCING...';
    if (topSyncIcon) topSyncIcon.className = 'ph-duotone ph-arrows-clockwise text-base animate-spin';
    if (mobSyncIcon) mobSyncIcon.className = 'ph-duotone ph-arrows-clockwise text-base animate-spin';
    if (modalSyncIcon) modalSyncIcon.className = 'ph-duotone ph-arrows-clockwise animate-spin';
    return;
  }

  if (topSyncIcon) topSyncIcon.className = 'ph-duotone ph-arrows-clockwise text-base';
  if (mobSyncIcon) mobSyncIcon.className = 'ph-duotone ph-arrows-clockwise text-base';
  if (modalSyncIcon) modalSyncIcon.className = 'ph-duotone ph-arrows-clockwise';

  if (transientState === 'pending') {
    if (pill) pill.className = 'flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 transition';
    if (icon) icon.className = 'ph-duotone ph-cloud-arrow-up text-sm';
    if (text) text.textContent = 'QUEUED';
    if (dot) dot.className = 'absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-amber-400 ring-2 ring-slate-950';
    if (bannerTitle) bannerTitle.textContent = 'Offline — Changes Queued';
    return;
  }

  if (transientState === 'error') {
    if (pill) pill.className = 'flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 transition';
    if (icon) icon.className = 'ph-duotone ph-warning-circle text-sm';
    if (text) text.textContent = 'SYNC ERROR';
    if (dot) dot.className = 'absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-rose-500 ring-2 ring-slate-950';
    if (bannerTitle) bannerTitle.textContent = 'Sync Error — Check Token/ID';
    return;
  }

  if (store.syncConfig.mode === 'gist' && store.syncConfig.gistToken && store.syncConfig.gistId) {
    if (pill) pill.className = 'flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition';
    if (icon) icon.className = 'ph-duotone ph-cloud-check text-sm';
    if (text) text.textContent = store.syncConfig.sessionOnlyToken ? 'SYNC (TEMP)' : 'SYNCED';
    if (dot) dot.className = 'absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-slate-950';
    if (label) label.textContent = `Vault: ${store.syncConfig.gistId.slice(0, 8)}…`;
    if (gistBadge) gistBadge.textContent = `${store.syncConfig.gistId.slice(0, 7)}…`;
    if (banner) banner.className = 'p-3.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 flex items-center justify-between gap-3';
    if (bannerTitle) bannerTitle.textContent = store.syncConfig.sessionOnlyToken ? 'Synced (Session-Only Token)' : 'Synced with GitHub Gist';
    if (lastSyncEl) lastSyncEl.textContent = timeStr ? `Last synced at ${timeStr}` : 'Connected & ready';
  } else {
    if (pill) pill.className = 'flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition';
    if (icon) icon.className = 'ph-duotone ph-cloud-arrow-up text-sm';
    if (text) text.textContent = 'LOCAL MODE';
    if (dot) dot.className = 'absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-amber-400 ring-2 ring-slate-950';
    if (label) label.textContent = store.syncConfig.sessionOnlyToken && store.syncConfig.gistId ? 'Re-enter Session Token' : 'Local Mode';
    if (gistBadge) gistBadge.textContent = store.syncConfig.gistId ? 'Needs Token' : 'Unlinked';
    if (banner) banner.className = 'p-3.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 flex items-center justify-between gap-3';
    if (bannerTitle) bannerTitle.textContent = store.syncConfig.sessionOnlyToken && store.syncConfig.gistId ? 'Session Token Expired' : 'Local Mode';
    if (lastSyncEl) lastSyncEl.textContent = 'Connect a free GitHub Gist below to sync devices';
  }
}

export function mergeCollectionById(localArr, remoteArr, combinedDeletedMap) {
  const map = new Map();
  const isDeleted = item => {
    const delTs = combinedDeletedMap[item.id];
    return delTs !== undefined && delTs >= (item.updatedAt || 0);
  };
  (localArr || []).forEach(item => {
    if (item && item.id && !isDeleted(item)) map.set(item.id, item);
  });
  (remoteArr || []).forEach(remoteItem => {
    if (!remoteItem || !remoteItem.id || isDeleted(remoteItem)) return;
    const existing = map.get(remoteItem.id);
    if (!existing || (remoteItem.updatedAt || 0) >= (existing.updatedAt || 0)) {
      map.set(remoteItem.id, remoteItem);
    }
  });
  return Array.from(map.values());
}

export function isUntouchedDefaultState() {
  const noExp = (store.state.expenses || []).length === 0;
  const noInc = (store.state.incomes || []).length === 0;
  const noIou = (store.state.ious || []).length === 0;
  const noRec = (store.state.recurring || []).length === 0;
  const noGoal = (store.state.goals || []).length === 0;
  const allDefPresets = (store.state.presets || []).every(p => (p.updatedAt || 1000) <= 1000);
  const noDeletions =
    (!store.state.deletedIds || store.state.deletedIds.length === 0) &&
    (!store.state.deletedMap || Object.keys(store.state.deletedMap).length === 0);
  return (
    noExp &&
    noInc &&
    noIou &&
    noRec &&
    noGoal &&
    allDefPresets &&
    noDeletions &&
    (store.state.budgets?.updatedAt || 1000) <= 1000 &&
    (store.state.wallet?.updatedAt || 1000) <= 1000 &&
    (store.state.currencyUpdatedAt || 1000) <= 1000
  );
}

export function hasUserEditsInPayload(payload) {
  if (!payload || typeof payload !== 'object') return false;
  return Boolean(
    (payload.currencyUpdatedAt || 0) > 1000 ||
      (payload.budgets && (payload.budgets.updatedAt || 0) > 1000) ||
      (payload.wallet && (payload.wallet.updatedAt || 0) > 1000) ||
      (Array.isArray(payload.expenses) && payload.expenses.length > 0) ||
      (Array.isArray(payload.incomes) && payload.incomes.length > 0) ||
      (Array.isArray(payload.ious) && payload.ious.length > 0) ||
      (Array.isArray(payload.recurring) && payload.recurring.length > 0) ||
      (Array.isArray(payload.goals) && payload.goals.length > 0) ||
      (Array.isArray(payload.presets) && payload.presets.some(p => (p.updatedAt || 0) > 1000)) ||
      (Array.isArray(payload.deletedIds) && payload.deletedIds.length > 0) ||
      (payload.deletedMap && Object.keys(payload.deletedMap).length > 0)
  );
}

export function mergeRemoteVaultPayload(rawRemoteData, showNotification = false, replaceMode = false) {
  if (!rawRemoteData || typeof rawRemoteData !== 'object') return false;
  const remoteData = stripDangerousKeys(rawRemoteData);
  if (!remoteData || typeof remoteData !== 'object') return false;

  const remoteHasUserEdits = hasUserEditsInPayload(remoteData);
  const localIsClean = isUntouchedDefaultState();
  const stripLocal = replaceMode || (localIsClean && remoteHasUserEdits);
  const stripRemote = !replaceMode && !localIsClean && !remoteHasUserEdits;

  const combinedDeletedMap = {};
  const addTombstone = (id, ts) => {
    if (!id || id === '__proto__' || id === 'constructor' || id === 'prototype') return;
    combinedDeletedMap[id] = Math.max(combinedDeletedMap[id] || 0, Number(ts) || 0);
  };
  if (!replaceMode) {
    Object.entries(store.state.deletedMap || {}).forEach(([id, ts]) => addTombstone(id, ts));
    (store.state.deletedIds || []).forEach(id => addTombstone(id, 1500));
  }
  Object.entries(remoteData.deletedMap || {}).forEach(([id, ts]) => addTombstone(id, ts));
  (remoteData.deletedIds || []).forEach(id => addTombstone(id, 1500));
  store.state.deletedMap = combinedDeletedMap;
  store.state.deletedIds = Object.keys(combinedDeletedMap).slice(-300);

  const remoteCurrTs = remoteData.currencyUpdatedAt || 0;
  if (
    remoteData.currency &&
    CURRENCIES[remoteData.currency] &&
    (replaceMode || stripLocal || remoteCurrTs > (store.state.currencyUpdatedAt || 0))
  ) {
    store.state.currency = remoteData.currency;
    store.state.currencyUpdatedAt = remoteCurrTs || Date.now();
    if ($('currencySelector')) $('currencySelector').value = store.state.currency;
  }

  const baseExpenses = stripLocal ? [] : store.state.expenses;
  const baseIncomes = stripLocal ? [] : store.state.incomes;
  const baseIous = stripLocal ? [] : store.state.ious;
  const baseRecurring = stripLocal ? [] : store.state.recurring;
  const baseGoals = stripLocal ? [] : store.state.goals;
  const basePresets = stripLocal ? [] : store.state.presets;

  const remExpenses = stripRemote ? [] : remoteData.expenses;
  const remIncomes = stripRemote ? [] : remoteData.incomes;
  const remIous = stripRemote ? [] : remoteData.ious;
  const remRecurring = stripRemote ? [] : remoteData.recurring || remoteData.recurringBills || [];
  const remGoals = stripRemote ? [] : remoteData.goals;
  const remPresets = stripRemote ? [] : remoteData.presets;

  store.state.expenses = mergeCollectionById(baseExpenses, remExpenses, combinedDeletedMap);
  store.state.incomes = mergeCollectionById(baseIncomes, remIncomes, combinedDeletedMap);
  store.state.ious = mergeCollectionById(baseIous, remIous, combinedDeletedMap);

  const mergedRec = mergeCollectionById(baseRecurring, remRecurring, combinedDeletedMap);
  const localRecMap = new Map((baseRecurring || []).map(r => [r.id, r]));
  const remoteRecMap = new Map((remRecurring || []).map(r => [r.id, r]));
  mergedRec.forEach(r => {
    const lr = localRecMap.get(r.id);
    const rr = remoteRecMap.get(r.id);
    if (lr || rr) {
      const unionMonths = Array.from(
        new Set([
          ...(lr && Array.isArray(lr.paidMonths) ? lr.paidMonths : lr && lr.lastLoggedMonth ? [lr.lastLoggedMonth] : []),
          ...(rr && Array.isArray(rr.paidMonths) ? rr.paidMonths : rr && rr.lastLoggedMonth ? [rr.lastLoggedMonth] : []),
        ])
      )
        .filter(Boolean)
        .sort();
      r.paidMonths = unionMonths;
      r.lastLoggedMonth = unionMonths[unionMonths.length - 1] || '';
    }
  });
  store.state.recurring = mergedRec;
  store.state.goals = mergeCollectionById(baseGoals, remGoals, combinedDeletedMap);
  if (Array.isArray(remPresets) && remPresets.length > 0) {
    store.state.presets = mergeCollectionById(basePresets, remPresets, combinedDeletedMap);
  }

  // Purge tombstones older than a live restored/undone item
  [store.state.expenses, store.state.incomes, store.state.ious, store.state.recurring, store.state.goals, store.state.presets].forEach(arr => {
    (arr || []).forEach(item => {
      if (item && item.id && combinedDeletedMap[item.id] !== undefined && (item.updatedAt || 0) > combinedDeletedMap[item.id]) {
        delete combinedDeletedMap[item.id];
      }
    });
  });
  const sortedDel = Object.entries(combinedDeletedMap)
    .sort((a, b) => (a[1] || 0) - (b[1] || 0))
    .slice(-500);
  store.state.deletedMap = Object.fromEntries(sortedDel);
  store.state.deletedIds = sortedDel.map(e => e[0]);

  if (remoteData.budgets && (replaceMode || stripLocal || (remoteData.budgets.updatedAt || 0) >= (store.state.budgets.updatedAt || 0))) {
    store.state.budgets = remoteData.budgets;
  }

  if (remoteData.preferences && typeof remoteData.preferences === 'object') {
    const remPrefs = sanitizePreferences(remoteData.preferences);
    if (replaceMode || stripLocal || (remPrefs.updatedAt || 0) > (store.state.preferences?.updatedAt || 0)) {
      store.state.preferences = remPrefs;
    }
  }

  if (remoteHasUserEdits || remoteData.onboardingCompleted === true) {
    store.state.onboardingCompleted = true;
  }

  if (remoteData.wallet && !stripRemote) {
    const localHist = stripLocal ? [] : Array.isArray(store.state.wallet?.history) ? store.state.wallet.history : [];
    const remoteHist = Array.isArray(remoteData.wallet.history) ? remoteData.wallet.history : [];
    const histMap = new Map();
    localHist.forEach(h => {
      if (h && h.id) histMap.set(h.id, h);
    });
    remoteHist.forEach(h => {
      if (h && h.id) histMap.set(h.id, h);
    });
    const mergedHist = Array.from(histMap.values())
      .sort((a, b) => {
        const tsDiff = (b.ts || 0) - (a.ts || 0);
        return tsDiff !== 0 ? tsDiff : String(b.date || '').localeCompare(String(a.date || ''));
      })
      .slice(0, 15);

    const baseTransfers = stripLocal ? [] : Array.isArray(store.state.wallet?.transfers) ? store.state.wallet.transfers : [];
    const remTransfers = Array.isArray(remoteData.wallet.transfers) ? remoteData.wallet.transfers : [];
    const mergedTransfers = mergeCollectionById(baseTransfers, remTransfers, combinedDeletedMap);

    if (replaceMode || stripLocal) {
      const rCash = Number(remoteData.wallet.cashBaseUSD) || 0;
      const rBank = Number(remoteData.wallet.bankBaseUSD) || 0;
      store.state.wallet = {
        ...remoteData.wallet,
        cashBaseUSD: Number(rCash.toFixed(8)),
        bankBaseUSD: Number(rBank.toFixed(8)),
        baselineCashUSD: Number((remoteData.wallet.baselineCashUSD ?? rCash).toFixed(8)),
        baselineBankUSD: Number((remoteData.wallet.baselineBankUSD ?? rBank).toFixed(8)),
        baselineUpdatedAt: remoteData.wallet.baselineUpdatedAt || remoteData.wallet.updatedAt || 1000,
        ops: Array.isArray(remoteData.wallet.ops) ? remoteData.wallet.ops : [],
        absorbedOpIds: Array.isArray(remoteData.wallet.absorbedOpIds) ? remoteData.wallet.absorbedOpIds : [],
        transfers: mergedTransfers,
        history: mergedHist,
      };
    } else {
      const localBaseTs = store.state.wallet?.baselineUpdatedAt || 1000;
      const remoteBaseTs = remoteData.wallet.baselineUpdatedAt || 1000;
      const useRemoteBase =
        remoteBaseTs > localBaseTs ||
        (remoteBaseTs === localBaseTs && (remoteData.wallet.updatedAt || 0) >= (store.state.wallet?.updatedAt || 0));
      const chosenBaseTs = useRemoteBase ? remoteBaseTs : localBaseTs;
      const chosenWallet = useRemoteBase ? remoteData.wallet : store.state.wallet;
      const otherWallet = useRemoteBase ? store.state.wallet : remoteData.wallet;
      const otherBaseTs = useRemoteBase ? localBaseTs : remoteBaseTs;

      const remoteHasOps = Array.isArray(remoteData.wallet.ops) && remoteData.wallet.ops.length > 0;
      const localHasOps = Array.isArray(store.state.wallet?.ops) && store.state.wallet.ops.length > 0;

      let baseCash =
        Number(
          useRemoteBase
            ? remoteData.wallet.baselineCashUSD !== undefined && (remoteHasOps || remoteBaseTs > 1000)
              ? remoteData.wallet.baselineCashUSD
              : remoteData.wallet.cashBaseUSD
            : store.state.wallet?.baselineCashUSD !== undefined && (localHasOps || localBaseTs > 1000)
              ? store.state.wallet.baselineCashUSD
              : store.state.wallet?.cashBaseUSD
        ) || 0;
      let baseBank =
        Number(
          useRemoteBase
            ? remoteData.wallet.baselineBankUSD !== undefined && (remoteHasOps || remoteBaseTs > 1000)
              ? remoteData.wallet.baselineBankUSD
              : remoteData.wallet.bankBaseUSD
            : store.state.wallet?.baselineBankUSD !== undefined && (localHasOps || localBaseTs > 1000)
              ? store.state.wallet.baselineBankUSD
              : store.state.wallet?.bankBaseUSD
        ) || 0;

      const chosenAbsorbedSet = new Set(Array.isArray(chosenWallet?.absorbedOpIds) ? chosenWallet.absorbedOpIds : []);
      const combinedAbsorbedSet = new Set([
        ...(Array.isArray(store.state.wallet?.absorbedOpIds) ? store.state.wallet.absorbedOpIds : []),
        ...(Array.isArray(remoteData.wallet?.absorbedOpIds) ? remoteData.wallet.absorbedOpIds : []),
      ]);

      const opMap = new Map();
      (chosenWallet?.ops || []).forEach(op => {
        if (op && op.id && (op.ts || 0) > chosenBaseTs && !combinedAbsorbedSet.has(op.id)) {
          opMap.set(op.id, op);
        }
      });
      (otherWallet?.ops || []).forEach(op => {
        if (!op || !op.id) return;
        if ((op.ts || 0) > chosenBaseTs && !combinedAbsorbedSet.has(op.id)) {
          opMap.set(op.id, op);
        } else if ((op.ts || 0) > otherBaseTs && (op.ts || 0) <= chosenBaseTs && !chosenAbsorbedSet.has(op.id)) {
          if (op.account === 'cash') baseCash += Number(op.deltaUSD) || 0;
          else if (op.account === 'bank') baseBank += Number(op.deltaUSD) || 0;
          combinedAbsorbedSet.add(op.id);
        }
      });

      const mergedOps = Array.from(opMap.values()).sort((a, b) => (a.ts || 0) - (b.ts || 0));

      let calcCash = baseCash;
      let calcBank = baseBank;
      mergedOps.forEach(op => {
        if (op.account === 'cash') calcCash += Number(op.deltaUSD) || 0;
        else if (op.account === 'bank') calcBank += Number(op.deltaUSD) || 0;
      });

      store.state.wallet = {
        cashBaseUSD: Number(calcCash.toFixed(8)),
        bankBaseUSD: Number(calcBank.toFixed(8)),
        baselineCashUSD: Number(baseCash.toFixed(8)),
        baselineBankUSD: Number(baseBank.toFixed(8)),
        baselineUpdatedAt: chosenBaseTs,
        ops: mergedOps,
        absorbedOpIds: Array.from(combinedAbsorbedSet).slice(-600),
        transfers: mergedTransfers,
        history: mergedHist,
        updatedAt: Math.max(store.state.wallet?.updatedAt || 0, remoteData.wallet.updatedAt || 0),
      };
    }
  }

  sanitizeLoadedState();
  saveState(false);
  applyPreferencesToDOM();
  syncCurrencyLabels();
  applyFilters();
  if (showNotification) showToast(`Synced & merged (${store.state.expenses.length} expenses)!`, 'success');
  return true;
}

export async function findExistingVaultGist(token) {
  try {
    const listUrl = buildGitHubGistUrl('', '?per_page=60');
    const res = await fetchWithTimeout(
      listUrl,
      {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + token,
        },
      },
      10000
    );
    if (!res.ok) return null;
    const gists = safeJsonParse(await res.text());
    if (!Array.isArray(gists)) return null;
    for (const g of gists) {
      if (g && g.files && (g.files['unispend_pro_vault.json'] || g.description === 'UniSpend Pro Cloud Sync Vault')) {
        if (isValidGitHubGistId(g.id)) return g.id;
      }
    }
  } catch (_) {}
  return null;
}

export async function connectAndSyncGist(forceNew = false) {
  if (isSyncInFlight) return;
  const rawGistInput = $('gistIdInput')?.value?.trim() || '';
  const token = cleanGitHubToken($('gistTokenInput')?.value);
  let gistId = extractCleanGistId(rawGistInput);

  if ($('gistTokenInput')) $('gistTokenInput').value = token;
  if ($('gistIdInput')) $('gistIdInput').value = gistId;

  if (!token) {
    showToast('Please paste your GitHub Personal Access Token (with gist scope).', 'warning');
    return;
  }
  if (!isPlausibleGitHubToken(token)) {
    showToast('That token format does not look like a valid GitHub Personal Access Token.', 'warning');
    return;
  }
  if (rawGistInput && !gistId) {
    showToast('Invalid Gist ID or URL. Paste a valid GitHub Gist ID or leave blank to auto-create.', 'warning');
    return;
  }

  const sessionOnly = $('sessionOnlyTokenToggle')
    ? Boolean($('sessionOnlyTokenToggle').checked)
    : Boolean(store.syncConfig.sessionOnlyToken);

  isSyncInFlight = true;
  updateSyncStatusUI('syncing');
  try {
    if (!gistId && !forceNew) {
      const discoveredId = await findExistingVaultGist(token);
      if (discoveredId) {
        gistId = discoveredId;
        if ($('gistIdInput')) $('gistIdInput').value = gistId;
        showToast(`Found existing Cloud Vault (${gistId.slice(0, 8)}…)! Syncing now...`, 'info');
      }
    }

    if (!gistId) {
      const createUrl = buildGitHubGistUrl();
      const createRes = await fetchWithTimeout(
        createUrl,
        {
          method: 'POST',
          cache: 'no-store',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: 'Bearer ' + token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            description: 'UniSpend Pro Cloud Sync Vault',
            public: false,
            files: {
              'unispend_pro_vault.json': { content: JSON.stringify(store.state, null, 2) },
            },
          }),
        },
        12000
      );
      if (!createRes.ok) {
        const err = new Error('GitHub create failed');
        err.httpStatus = createRes.status;
        throw err;
      }
      const createdData = safeJsonParse(await createRes.text());
      if (!createdData || !isValidGitHubGistId(createdData.id)) {
        throw new Error('Unexpected response while creating Gist.');
      }
      gistId = createdData.id;
      if ($('gistIdInput')) $('gistIdInput').value = gistId;
      store.syncConfig = {
        mode: 'gist',
        gistToken: token,
        gistId,
        gistFileName: 'unispend_pro_vault.json',
        lastSyncedAt: Date.now(),
        sessionOnlyToken: sessionOnly,
      };
      saveSyncConfig();
      isSyncInFlight = false;
      showToast('Created private Cloud Vault! Use Encrypted Pairing Key to link other devices.', 'success');
    } else {
      const prevSyncConfig = { ...store.syncConfig };
      store.syncConfig = {
        mode: 'gist',
        gistToken: token,
        gistId,
        gistFileName: store.syncConfig.gistFileName || 'unispend_pro_vault.json',
        lastSyncedAt: store.syncConfig.lastSyncedAt,
        sessionOnlyToken: sessionOnly,
      };
      isSyncInFlight = false;
      const ok = await syncWithCloud(true);
      if (!ok) {
        store.syncConfig = prevSyncConfig;
        saveSyncConfig();
        updateSyncStatusUI('error');
      }
    }
  } catch (err) {
    isSyncInFlight = false;
    updateSyncStatusUI('error');
    showToast(sanitizeApiError(err, err?.httpStatus || null), 'warning');
  }
}

export async function syncWithCloud(manualNotify = false) {
  if (store.syncConfig.mode !== 'gist' || !store.syncConfig.gistToken || !store.syncConfig.gistId) {
    if (manualNotify) openSyncModal();
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    store.hasPendingCloudPush = true;
    updateSyncStatusUI('pending');
    if (manualNotify) showToast('Offline — changes saved locally & queued for cloud sync.', 'info');
    return false;
  }
  if (isSyncInFlight) {
    store.hasPendingCloudPush = true;
    return false;
  }
  if (store.syncDebounceTimer) {
    clearTimeout(store.syncDebounceTimer);
    store.syncDebounceTimer = null;
  }

  isSyncInFlight = true;
  updateSyncStatusUI('syncing');
  try {
    const cleanId = extractCleanGistId(store.syncConfig.gistId);
    const cleanTok = cleanGitHubToken(store.syncConfig.gistToken);
    if (!cleanId || !isPlausibleGitHubToken(cleanTok)) {
      throw new Error('Invalid Gist ID or GitHub token.');
    }

    const gistUrl = buildGitHubGistUrl(cleanId);

    // Step 1: Pull latest remote Gist and safely merge into local state
    const getRes = await fetchWithTimeout(
      gistUrl,
      {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + cleanTok,
        },
      },
      12000
    );
    if (!getRes.ok) {
      const err = new Error('GitHub pull failed');
      err.httpStatus = getRes.status;
      throw err;
    }

    const rawText = await getRes.text();
    if (rawText.length > MAX_REMOTE_VAULT_BYTES) {
      throw new Error('Remote vault exceeds the 5 MB safety limit.');
    }
    const gistData = safeJsonParse(rawText);
    let targetFileName = 'unispend_pro_vault.json';
    if (gistData && gistData.files) {
      const fileObj = gistData.files['unispend_pro_vault.json'] || Object.values(gistData.files)[0];
      if (fileObj) {
        if (fileObj.filename) targetFileName = String(fileObj.filename);
        if (typeof fileObj.content === 'string') {
          if (fileObj.content.length > MAX_REMOTE_VAULT_BYTES) {
            throw new Error('Remote vault content exceeds 5 MB safety limit.');
          }
          try {
            const parsedRemote = safeJsonParse(fileObj.content);
            if (parsedRemote && typeof parsedRemote === 'object') {
              mergeRemoteVaultPayload(parsedRemote, false);
            }
          } catch (_) {
            // Skip malformed remote content without crashing sync
          }
        }
      }
    }

    // Step 2: Clear pending flag BEFORE serializing payload
    store.hasPendingCloudPush = false;
    const serializedState = JSON.stringify(store.state);
    const filesPayload = {
      'unispend_pro_vault.json': { content: serializedState },
    };
    if (targetFileName && targetFileName !== 'unispend_pro_vault.json') {
      filesPayload[targetFileName] = { content: serializedState };
    }

    const patchRes = await fetchWithTimeout(
      gistUrl,
      {
        method: 'PATCH',
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + cleanTok,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ files: filesPayload }),
      },
      12000
    );
    if (!patchRes.ok) {
      store.hasPendingCloudPush = true;
      const err = new Error('GitHub push failed');
      err.httpStatus = patchRes.status;
      throw err;
    }

    store.syncConfig.gistId = cleanId;
    store.syncConfig.gistToken = cleanTok;
    store.syncConfig.gistFileName = 'unispend_pro_vault.json';
    store.syncConfig.lastSyncedAt = Date.now();
    saveSyncConfig();
    if (manualNotify) showToast(`Synced & backed up (${store.state.expenses.length} expenses)!`, 'success');
    return true;
  } catch (e) {
    updateSyncStatusUI('error');
    if (manualNotify) {
      showToast(sanitizeApiError(e, e?.httpStatus || null), 'warning');
    }
    return false;
  } finally {
    isSyncInFlight = false;
    if (store.hasPendingCloudPush) {
      if (store.syncDebounceTimer) clearTimeout(store.syncDebounceTimer);
      store.syncDebounceTimer = setTimeout(() => {
        if (store.hasPendingCloudPush && !isSyncInFlight) syncWithCloud(false);
      }, 300);
    }
  }
}

export async function pullFromActiveCloud(manualNotify = false) {
  if (store.syncConfig.mode !== 'gist' || !store.syncConfig.gistToken || !store.syncConfig.gistId) {
    if (manualNotify) openSyncModal();
    return false;
  }
  if (isSyncInFlight) return false;
  if (store.syncDebounceTimer) {
    clearTimeout(store.syncDebounceTimer);
    store.syncDebounceTimer = null;
  }
  isSyncInFlight = true;
  updateSyncStatusUI('syncing');
  try {
    const cleanId = extractCleanGistId(store.syncConfig.gistId);
    const cleanTok = cleanGitHubToken(store.syncConfig.gistToken);
    const gistUrl = buildGitHubGistUrl(cleanId);

    const res = await fetchWithTimeout(
      gistUrl,
      {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + cleanTok,
        },
      },
      12000
    );
    if (!res.ok) {
      const err = new Error('GitHub pull failed');
      err.httpStatus = res.status;
      throw err;
    }
    const rawText = await res.text();
    if (rawText.length > MAX_REMOTE_VAULT_BYTES) {
      throw new Error('Remote vault exceeds the 5 MB safety limit.');
    }
    const data = safeJsonParse(rawText);
    const fileObj = data && data.files && (data.files['unispend_pro_vault.json'] || Object.values(data.files)[0]);
    if (fileObj && typeof fileObj.content === 'string') {
      const parsed = safeJsonParse(fileObj.content);
      if (parsed && typeof parsed === 'object') {
        mergeRemoteVaultPayload(parsed, manualNotify);
        store.syncConfig.lastSyncedAt = Date.now();
        saveSyncConfig();
        return true;
      }
    }
  } catch (e) {
    updateSyncStatusUI('error');
    if (manualNotify) showToast(sanitizeApiError(e, e?.httpStatus || null), 'warning');
  } finally {
    isSyncInFlight = false;
    if (store.hasPendingCloudPush) {
      setTimeout(() => {
        if (store.hasPendingCloudPush && !isSyncInFlight) syncWithCloud(false);
      }, 300);
    }
  }
  return false;
}

export async function pushToActiveCloud(manualNotify = false) {
  return syncWithCloud(manualNotify);
}

export function syncNowManual() {
  if (store.syncConfig.mode === 'none' || !store.syncConfig.gistToken || !store.syncConfig.gistId) {
    openSyncModal();
  } else {
    syncWithCloud(true);
  }
}

export function disconnectCloudSync() {
  store.syncConfig = {
    mode: 'none',
    gistToken: '',
    gistId: '',
    gistFileName: 'unispend_pro_vault.json',
    lastSyncedAt: null,
    sessionOnlyToken: false,
  };
  store.hasPendingCloudPush = false;
  try {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
  } catch (_) {}
  saveSyncConfig();
  if ($('gistTokenInput')) $('gistTokenInput').value = '';
  if ($('gistIdInput')) $('gistIdInput').value = '';
  if ($('pairingKeyInput')) $('pairingKeyInput').value = '';
  if ($('sessionOnlyTokenToggle')) $('sessionOnlyTokenToggle').checked = false;
  showToast('Disconnected GitHub Cloud Sync & cleared stored token.', 'info');
}

export function toggleTokenVisibility() {
  const inp = $('gistTokenInput');
  const eye = $('tokenEyeIcon');
  if (!inp || !eye) return;
  if (inp.type === 'password') {
    inp.type = 'text';
    eye.className = 'ph-bold ph-eye-slash text-sm text-sky-400';
  } else {
    inp.type = 'password';
    eye.className = 'ph-bold ph-eye text-sm';
  }
}

export function copyGistId() {
  const val = extractCleanGistId($('gistIdInput')?.value || store.syncConfig.gistId);
  if (!val) return showToast('Connect & Sync first to generate a valid Gist ID!', 'info');
  copyTextSafe(val);
  showToast(`Copied Gist ID: ${val.slice(0, 10)}…`, 'success');
}

/**
 * Generates an AES-256-GCM passphrase-encrypted Device Pairing Key (`unispend_pair_v2:...`).
 */
export async function copyDevicePairingKey() {
  const token = cleanGitHubToken($('gistTokenInput')?.value || store.syncConfig.gistToken);
  const gistId = extractCleanGistId($('gistIdInput')?.value || store.syncConfig.gistId);
  if (!token || !gistId) return showToast('Connect your Token & Vault Gist first!', 'warning');

  const res = await openSecureDialog({
    title: 'Encrypt Device Pairing Key',
    subtitle: 'Create a temporary passphrase (4+ chars) to encrypt your GitHub token before copying it to your clipboard.',
    inputType: 'password',
    inputPlaceholder: 'Enter pairing passphrase',
    confirmInputPlaceholder: 'Confirm pairing passphrase',
    requireConfirmInput: true,
    minLength: 4,
    confirmLabel: 'Encrypt & Copy Key',
  });
  if (!res || !res.confirmed) return;

  try {
    const encryptedKey = await createEncryptedPairingBundle(token, gistId, res.value);
    copyTextSafe(encryptedKey);
    showToast('Copied AES-256 encrypted Pairing Key! Paste it on your other device & enter the same passphrase.', 'success');
  } catch (err) {
    showToast(err?.message || 'Could not encrypt pairing key.', 'warning');
  }
}

/**
 * Applies either an encrypted `unispend_pair_v2:...` key (recommended) or legacy `unispend_pair:...` key.
 */
export async function applyDevicePairingKey() {
  const pairInp = $('pairingKeyInput');
  const raw = pairInp ? pairInp.value.trim() : '';
  if (!raw) return showToast('Paste your unispend_pair_v2:... key first.', 'warning');

  try {
    let token = '';
    let gistId = '';

    if (/^unispend_pair_v2:/i.test(raw)) {
      const res = await openSecureDialog({
        title: 'Decrypt Pairing Key',
        subtitle: 'Enter the passphrase used when generating this encrypted pairing key.',
        inputType: 'password',
        inputPlaceholder: 'Enter pairing passphrase',
        minLength: 4,
        confirmLabel: 'Decrypt & Connect',
      });
      if (!res || !res.confirmed) return;
      const decrypted = await decryptEncryptedPairingBundle(raw, res.value);
      token = cleanGitHubToken(decrypted.token);
      gistId = extractCleanGistId(decrypted.gistId);
    } else if (/^unispend_pair:/i.test(raw)) {
      const b64 = raw.replace(/^unispend_pair:/i, '').replace(/\s+/g, '');
      const decoded = atob(b64);
      const parts = decoded.split('|');
      token = cleanGitHubToken(parts[0]);
      gistId = extractCleanGistId(parts[1]);
      showToast('Imported legacy pairing key. Use the new encrypted key next time for better safety.', 'info');
    } else {
      throw new Error('Unrecognized pairing key format.');
    }

    if (!isPlausibleGitHubToken(token) || !gistId) {
      throw new Error('Pairing key contained an invalid token or Gist ID.');
    }

    if ($('gistTokenInput')) $('gistTokenInput').value = token;
    if ($('gistIdInput')) $('gistIdInput').value = gistId;
    if (pairInp) pairInp.value = '';
    await connectAndSyncGist(false);
  } catch (e) {
    showToast(e?.message || 'Invalid Pairing Key or wrong passphrase.', 'warning');
  }
}
