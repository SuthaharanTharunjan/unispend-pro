/**
 * Hardened Data Shield (5-Slot Recovery Snapshots, Auto-CSV, CSV Parser & Encrypted/Plain JSON Vault)
 * - 5 MB upload size cap for CSV and JSON files
 * - Safe JSON parsing blocking prototype pollution
 * - AES-256-GCM encrypted `.enc.json` vault export and automatic detection on import
 * - Multi-friend split-bill `linkedIouIds` reconciliation on CSV import
 *
 * @module src/js/features/dataShield.js
 */

import { mergeRemoteVaultPayload } from './cloudSync.js';
import { CURRENCIES, normalizeCategoryName, normalizeExpenseType } from '../config/constants.js';
import { applyFilters, showToast, syncCurrencyLabels } from '../ui/renderers.js';
import {
  invalidateStaleToasts,
  markDeleted,
  sanitizeId,
  saveState,
  store,
  unmarkDeleted,
} from '../state/store.js';
import {
  $,
  escapeHTML,
  fromUSD,
  getLocalISODate,
  makeId,
  nextOpTs,
  toUSD,
} from '../core/utils.js';
import { adjustWalletBalance, canonicalPaymentLabel, getWalletAccountForPayment } from '../state/walletEngine.js';
import {
  clampFiniteNumber,
  decryptPayloadWithPassphrase,
  encryptPayloadWithPassphrase,
  openSecureDialog,
  safeJsonParse,
  validateUploadFileSize,
} from '../core/security.js';

function getExpLinkedIds(exp) {
  if (!exp) return [];
  if (Array.isArray(exp.linkedIouIds) && exp.linkedIouIds.length > 0) {
    return Array.from(new Set(exp.linkedIouIds.filter(Boolean)));
  }
  return exp.linkedIouId ? [exp.linkedIouId] : [];
}

export function createRecoverySnapshot(reasonLabel) {
  if (!store.state.expenses || store.state.expenses.length === 0) return;
  const snap = {
    id: 'SNAP-' + makeId('S'),
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    reason: reasonLabel,
    count: store.state.expenses.length,
    backup: JSON.parse(
      JSON.stringify({
        currency: store.state.currency,
        budgets: store.state.budgets,
        wallet: store.state.wallet,
        expenses: store.state.expenses,
        incomes: store.state.incomes,
        ious: store.state.ious,
        recurring: store.state.recurring,
        goals: store.state.goals,
        presets: store.state.presets,
      })
    ),
  };
  store.state.snapshots.unshift(snap);
  store.state.snapshots = store.state.snapshots.slice(0, 5);
  saveState(false);
  renderRecoverySnapshots();
}

export function restoreSnapshot(snapId) {
  const snap = store.state.snapshots.find(s => s.id === snapId);
  if (!snap || !snap.backup) return;
  invalidateStaleToasts();
  const nowTs = nextOpTs();
  const restored = JSON.parse(JSON.stringify(snap.backup));
  const restoredIds = new Set();
  ['expenses', 'incomes', 'ious', 'recurring', 'goals', 'presets'].forEach(key => {
    (restored[key] || []).forEach(item => {
      if (item && item.id) restoredIds.add(item.id);
    });
  });
  (restored.wallet?.transfers || []).forEach(t => {
    if (t && t.id) restoredIds.add(t.id);
  });
  ['expenses', 'incomes', 'ious', 'recurring', 'goals', 'presets'].forEach(key => {
    (store.state[key] || []).forEach(item => {
      if (item && item.id && !restoredIds.has(item.id)) markDeleted(item.id, nowTs);
    });
  });
  (store.state.wallet?.transfers || []).forEach(t => {
    if (t && t.id && !restoredIds.has(t.id)) markDeleted(t.id, nowTs);
  });
  const preRestoreOpIds = [
    ...(Array.isArray(store.state.wallet?.absorbedOpIds) ? store.state.wallet.absorbedOpIds : []),
    ...(Array.isArray(store.state.wallet?.ops) ? store.state.wallet.ops.map(o => o && o.id).filter(Boolean) : []),
  ];
  Object.assign(store.state, restored);
  const bumpTs = nextOpTs();
  ['expenses', 'incomes', 'ious', 'recurring', 'goals', 'presets'].forEach(key => {
    if (Array.isArray(store.state[key])) {
      store.state[key].forEach(item => {
        if (item) {
          item.updatedAt = bumpTs;
          unmarkDeleted(item.id);
        }
      });
    }
  });
  store.state.currencyUpdatedAt = bumpTs;
  if (store.state.budgets) store.state.budgets.updatedAt = bumpTs;
  if (store.state.wallet) {
    const snapAbsorbed = Array.isArray(store.state.wallet.absorbedOpIds) ? store.state.wallet.absorbedOpIds : [];
    const snapOpIds = Array.isArray(store.state.wallet.ops) ? store.state.wallet.ops.map(o => o && o.id).filter(Boolean) : [];
    store.state.wallet.absorbedOpIds = Array.from(new Set([...preRestoreOpIds, ...snapAbsorbed, ...snapOpIds])).slice(-600);
    if (Array.isArray(store.state.wallet.transfers)) {
      store.state.wallet.transfers.forEach(t => {
        if (t) {
          t.updatedAt = bumpTs;
          unmarkDeleted(t.id);
        }
      });
    } else {
      store.state.wallet.transfers = [];
    }
    store.state.wallet.baselineCashUSD = Number(store.state.wallet.cashBaseUSD) || 0;
    store.state.wallet.baselineBankUSD = Number(store.state.wallet.bankBaseUSD) || 0;
    store.state.wallet.baselineUpdatedAt = bumpTs;
    store.state.wallet.ops = [];
    store.state.wallet.updatedAt = bumpTs;
  }
  if ($('currencySelector')) $('currencySelector').value = store.state.currency;
  syncCurrencyLabels();
  saveState();
  applyFilters();
  showToast(`Restored "${snap.reason}" (${snap.count} items)!`, 'success');
}

export function renderRecoverySnapshots() {
  const bar = $('recoverySnapshotsBar');
  const list = $('snapshotsList');
  if ($('modalSnapshotCountLabel')) {
    $('modalSnapshotCountLabel').textContent = `Recovery Snapshots: ${store.state.snapshots.length}/5 slots`;
  }
  if (!bar || !list) return;
  if (!store.state.snapshots || store.state.snapshots.length === 0) {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  list.innerHTML = store.state.snapshots
    .map(
      s => `
<button type="button" data-action="restoreSnapshot" data-id="${escapeHTML(s.id)}" class="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-mono flex items-center gap-1.5 transition" data-help="Restore your ledger and wallet back to this automatic recovery snapshot">
<i class="ph-bold ph-arrow-arc-left"></i>
<span>${escapeHTML(s.reason)} (${s.count} @ ${escapeHTML(s.timestamp)})</span>
</button>
`
    )
    .join('');
}

export function toggleAutoCsvSetting(checked) {
  store.state.autoCsv = checked;
  if ($('autoCsvToggle')) $('autoCsvToggle').checked = checked;
  if ($('modalAutoCsvToggle')) $('modalAutoCsvToggle').checked = checked;
  saveState(false);
  showToast(checked ? 'Auto-CSV Backup Shield Enabled!' : 'Auto-CSV set to Manual', checked ? 'success' : 'info');
}

export function triggerAutoCsvIfNeeded(forceReason = null) {
  if (forceReason && store.state.expenses.length > 0) {
    exportToCSV(true, forceReason);
  } else if (store.state.autoCsv && store.state.expenses.length > 0) {
    exportToCSV(true, 'autobackup');
  }
}

export function escapeCSVField(val) {
  if (val === null || val === undefined) return '';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return str.includes(',') || str.includes('"') || str.includes('\n') ? '"' + str.replace(/"/g, '""') + '"' : str;
}

export function normalizeImportDate(rawDate) {
  const s = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const isoPrefix = s.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (isoPrefix) return isoPrefix[1];
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) return getLocalISODate(parsed);
  return getLocalISODate();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportToCSV(isSilentAuto = false, customTag = '') {
  if (store.state.expenses.length === 0) {
    if (!isSilentAuto) showToast('No expenses to export!', 'warning');
    return;
  }
  const headers = ['ID', 'Date', 'Category', 'Description', 'Amount', 'Currency', 'Payment', 'Type', 'Notes'];
  const rows = store.state.expenses.map(e => [
    escapeCSVField(e.id),
    escapeCSVField(e.date),
    escapeCSVField(e.category),
    escapeCSVField(e.description),
    escapeCSVField(fromUSD(e.baseUSD)),
    escapeCSVField(store.state.currency),
    escapeCSVField(e.payment),
    escapeCSVField(e.type),
    escapeCSVField(e.notes),
  ]);
  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const suffix = customTag ? `_${customTag}` : '';
  downloadBlob(blob, `unispend_${store.state.currency.toLowerCase()}${suffix}_${getLocalISODate()}.csv`);
  if (!isSilentAuto) showToast(`Exported ${store.state.expenses.length} records to CSV!`, 'success');
}

export function exportFullVaultJSON() {
  const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json;charset=utf-8;' });
  downloadBlob(blob, `unispend_full_vault_${getLocalISODate()}.json`);
  showToast('Exported complete Full JSON Vault (Expenses, Wallet, IOUs, Goals & Preferences)!', 'success');
}

/**
 * Exports an AES-256-GCM passphrase-encrypted `.enc.json` backup vault.
 */
export async function exportEncryptedVaultJSON() {
  const res = await openSecureDialog({
    title: 'Export Encrypted Vault (.enc.json)',
    subtitle: 'Set a passphrase (6+ characters) to encrypt your entire UniSpend Pro vault with AES-256-GCM before downloading.',
    inputType: 'password',
    inputPlaceholder: 'Enter backup passphrase (6+ chars)',
    confirmInputPlaceholder: 'Confirm backup passphrase',
    requireConfirmInput: true,
    minLength: 6,
    confirmLabel: 'Encrypt & Download',
  });
  if (!res || !res.confirmed) return;

  try {
    const envelope = await encryptPayloadWithPassphrase(JSON.stringify(store.state), res.value);
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json;charset=utf-8;' });
    downloadBlob(blob, `unispend_encrypted_vault_${getLocalISODate()}.enc.json`);
    showToast('Downloaded AES-256-GCM encrypted vault (.enc.json)! Keep your passphrase safe.', 'success');
  } catch (err) {
    showToast(err?.message || 'Could not encrypt vault backup.', 'warning');
  }
}

export function handleJSONVaultUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const sizeCheck = validateUploadFileSize(file);
  if (!sizeCheck.ok) {
    showToast(sizeCheck.message, 'warning');
    event.target.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = async function (e) {
    try {
      const parsed = safeJsonParse(String(e.target.result || ''));
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid JSON Vault file.');
      }

      let importedState = parsed;

      // Detect AES-256-GCM encrypted vault envelope
      if (parsed.format === 'unispend_encrypted_v2' && parsed.ct) {
        const res = await openSecureDialog({
          title: 'Decrypt Encrypted Vault',
          subtitle: `Enter the passphrase used to lock "${file.name}".`,
          inputType: 'password',
          inputPlaceholder: 'Enter vault passphrase',
          minLength: 4,
          confirmLabel: 'Decrypt & Restore',
        });
        if (!res || !res.confirmed) return;

        const decryptedText = await decryptPayloadWithPassphrase(parsed, res.value);
        importedState = safeJsonParse(decryptedText);
      }

      if (!importedState || !Array.isArray(importedState.expenses)) {
        throw new Error('File is not a valid UniSpend Pro vault backup.');
      }

      invalidateStaleToasts();
      createRecoverySnapshot('Before Vault Restore');
      mergeRemoteVaultPayload(importedState, true, true);
    } catch (err) {
      showToast(err?.message || 'Invalid JSON Vault file or wrong passphrase.', 'warning');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

export function handleCSVUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  readAndImportCSV(file);
  event.target.value = '';
}

export function handleDragOver(event) {
  event.preventDefault();
  $('csvDropZone')?.classList.add('border-sky-400', 'bg-sky-500/10');
}

export function handleDragLeave(event) {
  event.preventDefault();
  $('csvDropZone')?.classList.remove('border-sky-400', 'bg-sky-500/10');
}

export function handleDrop(event) {
  event.preventDefault();
  $('csvDropZone')?.classList.remove('border-sky-400', 'bg-sky-500/10');
  const file = event.dataTransfer.files && event.dataTransfer.files[0];
  if (!file) return;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.json') || lower.endsWith('.enc.json')) {
    handleJSONVaultUpload({ target: { files: [file], value: '' } });
  } else {
    readAndImportCSV(file);
  }
}

export function parseCSV(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') {
        row.push(cur.trim());
        cur = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cur.trim());
        if (row.some(c => c.length > 0)) rows.push(row);
        row = [];
        cur = '';
      } else {
        cur += ch;
      }
    }
  }
  row.push(cur.trim());
  if (row.some(c => c.length > 0)) rows.push(row);
  return rows;
}

export function readAndImportCSV(file) {
  const sizeCheck = validateUploadFileSize(file);
  if (!sizeCheck.ok) {
    showToast(sizeCheck.message, 'warning');
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    const rows = parseCSV(String(e.target.result || ''));
    if (rows.length < 2) return showToast('CSV file appears empty.', 'warning');

    const imported = [];
    const seenIds = new Set();
    const unescapeCSVFormula = s => String(s || '').replace(/^'(?=[=+\-@\t\r])/, '');
    const headerCols = rows[0].map(h => h.toLowerCase());
    const hasCurrencyCol = headerCols.includes('currency');
    const startIdx = headerCols.includes('amount') || headerCols.includes('category') ? 1 : 0;

    for (let i = startIdx; i < rows.length; i++) {
      const cols = rows[i];
      if (cols.length < 4) continue;
      let id, date, category, description, amount, csvCurr, payment, type, notes;
      let rowCurr = store.state.currency;
      const col4Numeric = /\d/.test(String(cols[4] || ''));
      if (hasCurrencyCol && cols.length >= 6) {
        [id, date, category, description, amount, csvCurr, payment, type, notes] = cols;
        const upperCurr = csvCurr ? csvCurr.trim().toUpperCase() : '';
        if (upperCurr && CURRENCIES[upperCurr]) {
          rowCurr = upperCurr;
          if (i === startIdx) {
            store.state.currency = upperCurr;
            store.state.currencyUpdatedAt = nextOpTs();
            if ($('currencySelector')) $('currencySelector').value = store.state.currency;
            syncCurrencyLabels();
          }
        }
      } else if (cols.length >= 5 && col4Numeric) {
        [id, date, category, description, amount, payment, type, notes] = cols;
      } else {
        [date, category, description, amount] = cols;
      }

      const cleanAmtMatch = String(amount || '')
        .replace(/,/g, '')
        .match(/[-+]?\d*\.?\d+/);
      const parsedAmt = clampFiniteNumber(cleanAmtMatch ? parseFloat(cleanAmtMatch[0]) : NaN, {
        min: 0,
        max: 1e9,
        fallback: 0,
      });
      if (parsedAmt <= 0) continue;
      const finalCategory = normalizeCategoryName(unescapeCSVFormula(category));
      let rowId = sanitizeId(id, 'CSV');
      while (seenIds.has(rowId)) {
        rowId = makeId('CSV');
      }
      seenIds.add(rowId);

      const normalizedDate = normalizeImportDate(date);
      const acc = getWalletAccountForPayment(unescapeCSVFormula(payment) || 'Physical Wallet (Cash)');
      imported.push({
        id: rowId,
        date: normalizedDate,
        category: finalCategory,
        description: unescapeCSVFormula(description).slice(0, 140) || 'Imported CSV Expense',
        baseUSD: toUSD(parsedAmt, rowCurr),
        payment: canonicalPaymentLabel(acc),
        type: normalizeExpenseType(type || 'Optional'),
        notes: unescapeCSVFormula(notes).slice(0, 200),
        updatedAt: nextOpTs(),
      });
    }

    if (imported.length > 0) {
      invalidateStaleToasts();
      createRecoverySnapshot('Before CSV Import');
      const importedById = new Map(imported.map(imp => [imp.id, imp]));
      let oldCashSpent = 0,
        oldBankSpent = 0;

      store.state.expenses.forEach(oldExp => {
        markDeleted(oldExp.id);
        let expImpact = Number(oldExp.baseUSD) || 0;
        const linkedIds = getExpLinkedIds(oldExp);
        if (linkedIds.length > 0) {
          const matchingImp = importedById.get(oldExp.id);
          const preservedIds = [];
          linkedIds.forEach(uid => {
            const iouIdx = (store.state.ious || []).findIndex(u => u.id === uid);
            if (iouIdx > -1) {
              const linkedIou = store.state.ious[iouIdx];
              if (linkedIou && !linkedIou.settled && linkedIou.walletImpactOnCreate !== false) {
                expImpact += Number(linkedIou.baseUSD) || 0;
              }
              if (matchingImp && linkedIou) {
                preservedIds.push(uid);
                const newAcc = getWalletAccountForPayment(matchingImp.payment);
                linkedIou.account = newAcc;
                linkedIou.walletImpactOnCreate = newAcc === 'cash' || newAcc === 'bank';
                linkedIou.updatedAt = nextOpTs();
              } else if (linkedIou) {
                markDeleted(linkedIou.id);
                store.state.ious.splice(iouIdx, 1);
              }
            }
          });
          if (matchingImp && preservedIds.length > 0) {
            matchingImp.linkedIouIds = preservedIds;
            if (preservedIds.length === 1) matchingImp.linkedIouId = preservedIds[0];
          }
        }
        const acc = getWalletAccountForPayment(oldExp.payment);
        if (acc === 'cash') oldCashSpent += expImpact;
        else if (acc === 'bank') oldBankSpent += expImpact;
      });

      let newCashSpent = 0,
        newBankSpent = 0;
      imported.forEach(imp => {
        unmarkDeleted(imp.id);
        let impImpact = Number(imp.baseUSD) || 0;
        getExpLinkedIds(imp).forEach(uid => {
          const linkedIou = (store.state.ious || []).find(u => u.id === uid && !u.settled);
          if (linkedIou && linkedIou.walletImpactOnCreate !== false) {
            impImpact += Number(linkedIou.baseUSD) || 0;
          }
        });
        const acc = getWalletAccountForPayment(imp.payment);
        if (acc === 'cash') newCashSpent += impImpact;
        else if (acc === 'bank') newBankSpent += impImpact;
      });

      adjustWalletBalance('cash', oldCashSpent - newCashSpent, 'CSV Import Wallet Sync', 'calibrate');
      adjustWalletBalance('bank', oldBankSpent - newBankSpent, 'CSV Import Bank Sync', 'calibrate');

      store.state.expenses = imported;
      store.state.onboardingCompleted = true;
      saveState();
      applyFilters();
      showToast(`Imported ${imported.length} records from CSV & updated Wallet/Bank!`, 'success');
    } else {
      showToast('No valid expense rows found in CSV.', 'warning');
    }
  };
  reader.readAsText(file);
}
