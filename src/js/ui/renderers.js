/**
 * UI Renderers, Ledger Filtering, Modals, Theme/Currency Sync & Notifications
 * @module src/js/ui/renderers.js
 */

import { renderAnalyticsTab } from '../features/analytics.js';
import { updateSyncStatusUI } from '../features/cloudSync.js';
import { CURRENCIES, UNIVERSITY_CATEGORIES } from '../config/constants.js';
import { updateDashboard } from '../features/dashboard.js';
import { createRecoverySnapshot, exportToCSV } from '../features/dataShield.js';
import { handleAmountMathPreview, renderQuickPresetChips } from '../features/expenses.js';
import {
  buildDefaultBudgets,
  getActiveCategories,
  invalidateStaleToasts,
  isCategoryHidden,
  markDeleted,
  saveState,
  store,
  unmarkDeleted,
} from '../state/store.js';
import { analyzeAndRenderInsights } from '../features/insights.js';
import { renderStudentHub, runAffordabilityCheck, updateSplitPreview } from '../features/studentHub.js';
import { syncCustomSelects } from './customSelect.js';
import { clampFiniteNumber, openSecureDialog } from '../core/security.js';
import {
  $,
  escapeHTML,
  formatMoney,
  fromUSD,
  getCurrentYearMonth,
  getLocalISODate,
  nextOpTs,
  toUSD,
} from '../core/utils.js';
import { openWalletModal } from '../features/wallet.js';
import { adjustWalletBalance, getWalletAccountForPayment, renderAccountBadgeHTML } from '../state/walletEngine.js';
let filteredExpenses = [];

let searchDebounceTimer = null;

export function handleSearchInputDebounced() {
if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
searchDebounceTimer = setTimeout(applyFilters, 150);
}

export function applyFilters() {
const timeVal = $('timeFilter').value;
const catVal = $('categoryFilter').value;
const payVal = $('paymentFilter') ? $('paymentFilter').value : 'all';
const searchVal = $('searchInput').value.trim().toLowerCase();
const sortVal = $('sortFilter').value;
const todayLocal = new Date(getLocalISODate() + 'T00:00:00');
const currentYM = getCurrentYearMonth();

filteredExpenses = store.state.expenses.filter(item => {
if (timeVal !== 'all') {
if (timeVal === 'current_month') {
if (!String(item.date || '').startsWith(currentYM)) return false;
} else {
const itemDate = new Date(item.date + 'T00:00:00');
const diffDays = Math.round((todayLocal - itemDate) / (1000 * 60 * 60 * 24));
if (timeVal === 'last_30' && (diffDays < 0 || diffDays > 30)) return false;
if (timeVal === 'last_90' && (diffDays < 0 || diffDays > 90)) return false;
}
}
if (catVal !== 'all' && item.category !== catVal) return false;
if (payVal !== 'all' && getWalletAccountForPayment(item.payment) !== payVal) return false;
if (searchVal) {
const hay = `${item.description} ${item.category} ${item.notes || ''} ${item.payment || ''}`.toLowerCase();
if (!hay.includes(searchVal)) return false;
}
return true;
});

filteredExpenses.sort((a, b) => {
if (sortVal === 'date_desc') return b.date.localeCompare(a.date);
if (sortVal === 'date_asc') return a.date.localeCompare(b.date);
if (sortVal === 'amount_desc') return b.baseUSD - a.baseUSD;
if (sortVal === 'amount_asc') return a.baseUSD - b.baseUSD;
return 0;
});

updateDashboard();
}

export function resetLedgerFilters() {
$('searchInput').value = '';
$('categoryFilter').value = 'all';
if ($('paymentFilter')) $('paymentFilter').value = 'all';
$('sortFilter').value = 'date_desc';
$('timeFilter').value = 'all';
applyFilters();
showToast('Reset all ledger filters.', 'info');
}

export function renderRecentList() {
const listEl = $('recentTransactionsList');
const recent = filteredExpenses.slice(0, 6);
if (recent.length === 0) {
listEl.innerHTML = `<p class="text-xs text-slate-400 py-6 text-center">No expenses logged yet. Tap a 1-Tap Chip above!</p>`;
return;
}

listEl.innerHTML = recent.map(exp => {
const catObj = UNIVERSITY_CATEGORIES.find(c => c.id === exp.category) || UNIVERSITY_CATEGORIES[17];
const amt = fromUSD(exp.baseUSD);
const acc = getWalletAccountForPayment(exp.payment);
const accBadge = renderAccountBadgeHTML(acc, exp.id, 'switchExpAccount');
return `
<div class="py-3 flex items-center justify-between gap-2.5 group">
<div class="flex items-center gap-3 min-w-0">
<div class="usp-icon-badge w-10 h-10 sm:w-9 sm:h-9 bg-slate-800/90 shrink-0" style="color: ${catObj.color}">
<i class="ph-duotone ${catObj.icon} text-lg"></i>
</div>
<div class="min-w-0">
<div class="flex items-center gap-1.5 flex-wrap">
<p class="text-sm font-semibold text-white truncate">${escapeHTML(exp.description)}</p>
${accBadge}
</div>
<p class="text-xs text-slate-400 truncate mt-0.5">${escapeHTML(exp.date)} • ${escapeHTML(exp.category)}</p>
</div>
</div>
<div class="flex items-center gap-1 shrink-0">
<span class="font-mono text-sm font-bold text-white mr-1">${formatMoney(amt)}</span>
<button data-action="repeatExpense" data-id="${escapeHTML(exp.id)}" class="p-2 sm:p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/15 transition" data-help="Log this exact expense again for today and deduct from the same account">
<i class="ph-bold ph-arrows-clockwise text-sm sm:text-xs"></i>
</button>
<button data-action="editExpense" data-id="${escapeHTML(exp.id)}" class="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-sky-400 hover:bg-slate-800 transition" data-help="Open this expense in the form to change its amount, date, category, or account">
<i class="ph-bold ph-pencil-simple text-sm sm:text-xs"></i>
</button>
<button data-action="deleteExpense" data-id="${escapeHTML(exp.id)}" class="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition" data-help="Delete this expense and refund the deducted amount back to your Wallet or Bank">
<i class="ph-bold ph-trash text-sm sm:text-xs"></i>
</button>
</div>
</div>
`;
}).join('');
}

export function renderExpenseLedger() {
const tbody = $('expenseTableBody');
const mobileContainer = $('mobileLedgerCards');
const emptyState = $('emptyTableState');

let filteredTotal = 0;
let cashSubtotal = 0;
let bankSubtotal = 0;
for (let i = 0; i < filteredExpenses.length; i++) {
const amt = fromUSD(filteredExpenses[i].baseUSD);
filteredTotal += amt;
const acc = getWalletAccountForPayment(filteredExpenses[i].payment);
if (acc === 'cash') cashSubtotal += amt;
else if (acc === 'bank') bankSubtotal += amt;
}
const avgAmt = filteredExpenses.length > 0 ? (filteredTotal / filteredExpenses.length) : 0;
if ($('ledgerFilteredCount')) $('ledgerFilteredCount').textContent = `${filteredExpenses.length} items`;
if ($('ledgerFilteredSubtotal')) $('ledgerFilteredSubtotal').textContent = formatMoney(filteredTotal);
if ($('ledgerFilteredAvg')) $('ledgerFilteredAvg').textContent = formatMoney(avgAmt);
if ($('ledgerCashSum')) $('ledgerCashSum').textContent = `💵 Cash: ${formatMoney(cashSubtotal)}`;
if ($('ledgerBankSum')) $('ledgerBankSum').textContent = `🏦 Bank: ${formatMoney(bankSubtotal)}`;

if (filteredExpenses.length === 0) {
tbody.innerHTML = '';
mobileContainer.innerHTML = '';
emptyState.classList.remove('hidden');
return;
}
emptyState.classList.add('hidden');

// Render ONLY the visible viewport layout (cuts DOM work by 50% on old mobile browsers)
const isMobileViewport = window.innerWidth < 640;

if (isMobileViewport) {
const mobileHtmlArr = [];
for (let i = 0; i < filteredExpenses.length; i++) {
const exp = filteredExpenses[i];
const amt = fromUSD(exp.baseUSD);
const catObj = UNIVERSITY_CATEGORIES.find(c => c.id === exp.category) || UNIVERSITY_CATEGORIES[17];
const acc = getWalletAccountForPayment(exp.payment);
const accBadge = renderAccountBadgeHTML(acc, exp.id, 'switchExpAccount');

const typeBadge = exp.type === 'Essential'
? `<span class="text-[10px] px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30">Need</span>`
: exp.type === 'Recurring'
? `<span class="text-[10px] px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30">Sub</span>`
: `<span class="text-[10px] px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30">Want</span>`;

mobileHtmlArr.push(`
<div class="py-3.5 flex items-start justify-between gap-3">
<div class="flex items-start gap-3 min-w-0">
<div class="usp-icon-badge w-10 h-10 bg-slate-800/95 shrink-0 mt-0.5" style="color: ${catObj.color}">
<i class="ph-duotone ${catObj.icon} text-xl"></i>
</div>
<div class="min-w-0">
<p class="text-sm font-bold text-white truncate">${escapeHTML(exp.description)}</p>
<div class="flex items-center gap-1.5 flex-wrap mt-1">
${accBadge}
${typeBadge}
</div>
<p class="text-xs text-slate-400 truncate mt-1">${escapeHTML(exp.category)}</p>
<p class="text-xs font-mono text-slate-500 mt-0.5">${escapeHTML(exp.date)}${exp.notes ? ' • ' + escapeHTML(exp.notes) : ''}</p>
</div>
</div>
<div class="flex flex-col items-end gap-2 shrink-0">
<span class="font-mono text-sm font-extrabold text-white">${formatMoney(amt)}</span>
<div class="flex items-center gap-1.5">
<button data-action="repeatExpense" data-id="${escapeHTML(exp.id)}" class="min-h-[34px] min-w-[34px] px-2 py-1 rounded-lg bg-slate-800 text-emerald-400 text-xs font-bold" title="Repeat Today">↻</button>
<button data-action="editExpense" data-id="${escapeHTML(exp.id)}" class="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 text-sky-400 text-xs font-semibold">Edit</button>
<button data-action="deleteExpense" data-id="${escapeHTML(exp.id)}" class="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 text-rose-400 text-xs font-semibold">Del</button>
</div>
</div>
</div>
`);
}
mobileContainer.innerHTML = mobileHtmlArr.join('');
return;
}

const desktopHtmlArr = [];
for (let i = 0; i < filteredExpenses.length; i++) {
const exp = filteredExpenses[i];
const amt = fromUSD(exp.baseUSD);
const catObj = UNIVERSITY_CATEGORIES.find(c => c.id === exp.category) || UNIVERSITY_CATEGORIES[17];
const acc = getWalletAccountForPayment(exp.payment);
const accBadge = renderAccountBadgeHTML(acc, exp.id, 'switchExpAccount');

const typeBadge = exp.type === 'Essential'
? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">Need</span>`
: exp.type === 'Recurring'
? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">Sub</span>`
: `<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">Want</span>`;

desktopHtmlArr.push(`
<tr class="hover:bg-slate-800/40 transition">
<td class="py-2.5 px-2.5 font-mono text-[11px] text-slate-300 whitespace-nowrap">${escapeHTML(exp.date)}</td>
<td class="py-2.5 px-2.5">
<div class="flex items-center gap-1.5">
<span class="usp-icon-badge w-7 h-7 bg-slate-800 shrink-0" style="color: ${catObj.color}">
<i class="ph-duotone ${catObj.icon} text-sm"></i>
</span>
<span class="text-xs font-medium text-slate-200 truncate">${escapeHTML(exp.category)}</span>
</div>
</td>
<td class="py-2.5 px-2.5">
<p class="text-xs font-medium text-white">${escapeHTML(exp.description)}</p>
${exp.notes ? `<p class="text-[10px] text-slate-400">${escapeHTML(exp.notes)}</p>` : ''}
</td>
<td class="py-2.5 px-2.5 whitespace-nowrap">${accBadge}</td>
<td class="py-2.5 px-2.5 whitespace-nowrap">${typeBadge}</td>
<td class="py-2.5 px-2.5 text-right font-mono font-semibold text-white whitespace-nowrap">${formatMoney(amt)}</td>
<td class="py-2.5 px-2.5 text-right whitespace-nowrap">
<div class="flex items-center justify-end gap-1">
<button data-action="repeatExpense" data-id="${escapeHTML(exp.id)}" class="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800" data-help="Log this exact expense again for today">
<i class="ph-bold ph-arrows-clockwise"></i>
</button>
<button data-action="editExpense" data-id="${escapeHTML(exp.id)}" class="p-1.5 rounded-lg text-slate-400 hover:text-sky-400 hover:bg-slate-800" data-help="Edit this expense's details and resync your wallet">
<i class="ph-bold ph-pencil-simple"></i>
</button>
<button data-action="deleteExpense" data-id="${escapeHTML(exp.id)}" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800" data-help="Delete this expense and refund its wallet deduction">
<i class="ph-bold ph-trash"></i>
</button>
</div>
</td>
</tr>
`);
}

tbody.innerHTML = desktopHtmlArr.join('');
}

export function handleCurrencyChange(newCurr) {
if (!CURRENCIES[newCurr] || newCurr === store.state.currency) return;
store.state.currency = newCurr;
store.state.currencyUpdatedAt = nextOpTs();
store.noteCounts = {};
const editingId = $('expenseId') ? $('expenseId').value : '';
if (editingId) {
const editingExp = store.state.expenses.find(e => e.id === editingId);
if (editingExp && $('expAmount')) {
$('expAmount').value = fromUSD(editingExp.baseUSD);
}
}
syncCurrencyLabels();
saveState();
applyFilters();
if ($('affordSimInput') && $('affordSimInput').value.trim()) {
runAffordabilityCheck($('affordSimInput').value);
}
if ($('walletModal') && !$('walletModal').classList.contains('hidden')) {
openWalletModal('overview');
}
if ($('budgetModal') && !$('budgetModal').classList.contains('hidden')) {
openBudgetModal();
}
showToast(`Switched to ${CURRENCIES[newCurr].name}`, 'info');
}

export function syncCurrencyLabels() {
const c = CURRENCIES[store.state.currency];
$('formCurrencyLabel').textContent = c.symbol.trim();
$('modalCurrencyBadge').textContent = c.code;
$('insightsCurrencyName').textContent = `${c.code} (${c.symbol.trim()})`;
renderQuickPresetChips();
updateSplitPreview();
handleAmountMathPreview($('expAmount')?.value || '');
}

export function populateCategoryDropdowns() {
const activeCats = getActiveCategories();
const activeIds = new Set(activeCats.map(c => c.id));
const optionsHtml = activeCats.map(cat => `<option value="${escapeHTML(cat.id)}">${escapeHTML(cat.id)}</option>`).join('');

const updateSelectKeepingValue = (el, html, fallbackFirst = true) => {
  if (!el) return;
  const prev = el.value;
  el.innerHTML = html;
  if (prev && Array.from(el.options).some(o => o.value === prev)) {
    el.value = prev;
  } else if (fallbackFirst && el.options.length > 0) {
    el.selectedIndex = 0;
  }
};

updateSelectKeepingValue($('expCategory'), optionsHtml);
updateSelectKeepingValue($('presetCategoryInput'), optionsHtml);
updateSelectKeepingValue($('calQuickCat'), optionsHtml);
updateSelectKeepingValue($('splitCategory'), optionsHtml);
updateSelectKeepingValue($('recCategory'), optionsHtml);

// For ledger filter, include active categories plus any hidden category that still has historical expenses
const loggedHiddenIds = new Set(
  (store.state.expenses || [])
    .map(e => e.category)
    .filter(id => id && !activeIds.has(id))
);
const hiddenOptionsHtml = UNIVERSITY_CATEGORIES
  .filter(c => loggedHiddenIds.has(c.id))
  .map(cat => `<option value="${escapeHTML(cat.id)}">${escapeHTML(cat.id)} (Hidden)</option>`)
  .join('');

const allLabel = activeCats.length === UNIVERSITY_CATEGORIES.length
  ? `All ${activeCats.length} Categories`
  : `All Active Categories (${activeCats.length})`;
updateSelectKeepingValue($('categoryFilter'), `<option value="all">${allLabel}</option>` + optionsHtml + hiddenOptionsHtml, false);

const catCountLabel = $('expCategoryCountLabel');
if (catCountLabel) catCountLabel.textContent = String(activeCats.length);

syncCustomSelects();
}

export function switchTab(tabName) {
store.activeTab = tabName;
const tabs = ['overview', 'analytics', 'insights', 'hub', 'history'];
tabs.forEach(t => {
const panel = $(`tab-${t}`);
const pcBtn = $(`pc-tab-${t}`);
const mobBtn = $(`mob-tab-${t}`);

if (t === tabName) {
panel.classList.remove('hidden');
if (pcBtn) pcBtn.className = 'usp-tab-active px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-sm whitespace-nowrap';
if (mobBtn) mobBtn.className = 'is-mob-active relative flex flex-col items-center gap-0.5 py-1 px-2.5 rounded-xl text-sky-400 font-semibold transition';
} else {
panel.classList.add('hidden');
if (pcBtn) pcBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition text-slate-400 hover:text-white whitespace-nowrap';
if (mobBtn) mobBtn.className = 'relative flex flex-col items-center gap-0.5 py-1 px-2.5 rounded-xl text-slate-400 font-medium transition';
}
});

// Flush only the newly visible tab if it was marked dirty while hidden
if (tabName === 'analytics') {
requestAnimationFrame(() => {
renderAnalyticsTab();
store.dirtyTabs.analytics = false;
});
} else if (tabName === 'insights' && store.dirtyTabs.insights) {
analyzeAndRenderInsights(store.latestCategoryTotals, store.latestLivingSpend || 0);
} else if (tabName === 'hub' && store.dirtyTabs.hub) {
renderStudentHub();
store.dirtyTabs.hub = false;
} else if (tabName === 'history' && store.dirtyTabs.history) {
renderExpenseLedger();
store.dirtyTabs.history = false;
}
}

export function quickJumpToAddExpense() {
switchTab('overview');
const formEl = $('expenseFormContainer');
if (formEl) {
formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
setTimeout(() => $('expDesc').focus(), 200);
}
}

export async function clearAllDataWithProtection() {
if (store.state.expenses.length === 0) return showToast('Ledger is already empty.', 'info');
const res = await openSecureDialog({
  title: 'Clear All Logged Expenses?',
  subtitle: `This will clear ${store.state.expenses.length} expenses and refund their wallet deductions. A protective CSV backup and recovery snapshot will be created automatically first.`,
  confirmLabel: 'Backup & Clear All',
  cancelLabel: 'Keep Expenses',
  danger: true,
});
if (!res || !res.confirmed) return;

invalidateStaleToasts();
createRecoverySnapshot('Before Clear All');
exportToCSV(true, 'protective_backup_before_clear');

const backupCopy = JSON.parse(JSON.stringify(store.state.expenses));
const backupRecurring = JSON.parse(JSON.stringify(store.state.recurring || []));
const backupIous = JSON.parse(JSON.stringify(store.state.ious || []));
let cashRefund = 0, bankRefund = 0;

const getExpLinkedIds = (e) => {
  if (Array.isArray(e.linkedIouIds) && e.linkedIouIds.length > 0) return Array.from(new Set(e.linkedIouIds.filter(Boolean)));
  return e.linkedIouId ? [e.linkedIouId] : [];
};

store.state.expenses.forEach(e => {
markDeleted(e.id);
let refundAmt = Number(e.baseUSD) || 0;
getExpLinkedIds(e).forEach(uid => {
  const iouIdx = (store.state.ious || []).findIndex(u => u.id === uid);
  if (iouIdx > -1) {
    const linkedIou = store.state.ious[iouIdx];
    if (linkedIou && !linkedIou.settled && linkedIou.walletImpactOnCreate !== false) {
      refundAmt += Number(linkedIou.baseUSD) || 0;
    }
    markDeleted(linkedIou.id);
    store.state.ious.splice(iouIdx, 1);
  }
});
if (e.linkedRecurringId && e.linkedRecurringMonth) {
const rec = (store.state.recurring || []).find(r => r.id === e.linkedRecurringId);
if (rec && Array.isArray(rec.paidMonths)) {
rec.paidMonths = rec.paidMonths.filter(m => m !== e.linkedRecurringMonth);
rec.lastLoggedMonth = rec.paidMonths[rec.paidMonths.length - 1] || '';
rec.updatedAt = nextOpTs();
}
}
const acc = getWalletAccountForPayment(e.payment);
if (acc === 'cash') cashRefund += refundAmt;
else if (acc === 'bank') bankRefund += refundAmt;
});
if (cashRefund > 0) adjustWalletBalance('cash', cashRefund, 'Refund: Cleared Ledger', 'refund');
if (bankRefund > 0) adjustWalletBalance('bank', bankRefund, 'Refund: Cleared Ledger', 'refund');
store.state.expenses = [];
saveState();
applyFilters();

let clearUndone = false;
showToast('Cleared ledger & refunded wallet. Protective CSV downloaded!', 'warning', 'Undo Clear', () => {
if (clearUndone) return;
clearUndone = true;
const undoTs = nextOpTs();
const existingExpIds = new Set(store.state.expenses.map(e => e.id));
const existingIouIds = new Set(store.state.ious.map(u => u.id));
const toRestoreExp = backupCopy.filter(e => !existingExpIds.has(e.id));
const toRestoreIous = backupIous.filter(u => !existingIouIds.has(u.id));
if (toRestoreExp.length === 0) return;
const backupIouMap = new Map(backupIous.map(u => [u.id, u]));
let actualCashDeduct = 0, actualBankDeduct = 0;
toRestoreExp.forEach(e => {
e.updatedAt = undoTs;
unmarkDeleted(e.id);
let amt = Number(e.baseUSD) || 0;
getExpLinkedIds(e).forEach(uid => {
  if (!existingIouIds.has(uid)) {
    const li = backupIouMap.get(uid);
    if (li && !li.settled && li.walletImpactOnCreate !== false) {
      amt += Number(li.baseUSD) || 0;
    }
  }
});
const acc = getWalletAccountForPayment(e.payment);
if (acc === 'cash') actualCashDeduct += amt;
else if (acc === 'bank') actualBankDeduct += amt;
});
toRestoreIous.forEach(u => { u.updatedAt = undoTs; unmarkDeleted(u.id); });
store.state.expenses = [...store.state.expenses, ...toRestoreExp];
store.state.ious = [...store.state.ious, ...toRestoreIous];
backupRecurring.forEach(br => {
const curRec = (store.state.recurring || []).find(r => r.id === br.id);
if (curRec) {
curRec.paidMonths = Array.from(new Set([...(curRec.paidMonths || []), ...(br.paidMonths || [])])).sort();
curRec.lastLoggedMonth = curRec.paidMonths[curRec.paidMonths.length - 1] || '';
curRec.updatedAt = undoTs;
}
});
if (actualCashDeduct > 0) adjustWalletBalance('cash', -actualCashDeduct, 'Undo Clear Ledger', 'expense');
if (actualBankDeduct > 0) adjustWalletBalance('bank', -actualBankDeduct, 'Undo Clear Ledger', 'expense');
saveState();
applyFilters();
showToast('Restored all cleared expenses!', 'success');
});
}

export function openSyncModal() {
$('gistTokenInput').value = store.syncConfig.gistToken || '';
$('gistIdInput').value = store.syncConfig.gistId || '';
const sessToggle = $('sessionOnlyTokenToggle');
if (sessToggle) sessToggle.checked = Boolean(store.syncConfig.sessionOnlyToken);
updateSyncStatusUI();
$('syncModal').classList.remove('hidden');
}

export function closeSyncModal() {
$('syncModal').classList.add('hidden');
}

export function openBudgetModal() {
$('modalTotalBudget').value = fromUSD(store.state.budgets.monthlyTotalUSD);
const activeCats = getActiveCategories();
const hiddenCount = UNIVERSITY_CATEGORIES.length - activeCats.length;
const hiddenHint = hiddenCount > 0
  ? `<div class="col-span-1 sm:col-span-2 bg-slate-900/60 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
       <span>${hiddenCount} hidden ${hiddenCount === 1 ? 'category is' : 'categories are'} excluded (e.g. Free Hostel / Tuition).</span>
       <button type="button" onclick="closeBudgetModal(); openCustomizeModal();" class="text-sky-400 hover:underline font-semibold shrink-0">Customize →</button>
     </div>`
  : '';
$('modalCategoryLimitsGrid').innerHTML = activeCats.map(c => {
const limitVal = fromUSD(store.state.budgets.categoryLimitsUSD[c.id] || c.baseLimitUSD);
return `
<div class="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between gap-2">
<div class="flex items-center gap-2 min-w-0">
<i class="ph-bold ${c.icon} text-sm shrink-0" style="color: ${c.color}"></i>
<span class="text-xs font-medium text-slate-200 truncate" title="${escapeHTML(c.id)}">${escapeHTML(c.id)}</span>
</div>
<input type="number" data-cat="${escapeHTML(c.id)}" value="${limitVal}" min="1" step="any"
class="cat-limit-input w-24 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-white text-right focus:outline-none focus:border-sky-500">
</div>
`;
}).join('') + hiddenHint;
$('budgetModal').classList.remove('hidden');
}

export function closeBudgetModal() {
$('budgetModal').classList.add('hidden');
}

export function saveBudgetSettings() {
const total = clampFiniteNumber($('modalTotalBudget').value, { min: 1, max: 1e9, fallback: 0 });
if (total > 0) {
store.state.budgets.monthlyTotalUSD = toUSD(total);
}
document.querySelectorAll('.cat-limit-input').forEach(inp => {
const cat = inp.getAttribute('data-cat');
if (!cat || isCategoryHidden(cat)) return;
const val = clampFiniteNumber(inp.value, { min: 1, max: 1e9, fallback: 0 });
if (val > 0) {
store.state.budgets.categoryLimitsUSD[cat] = toUSD(val);
}
});
store.state.budgets.updatedAt = nextOpTs();
saveState();
closeBudgetModal();
updateDashboard();
showToast(`Budgets saved & synced in ${store.state.currency}!`, 'success');
}

export function resetDefaultBudgets() {
store.state.budgets = buildDefaultBudgets(Date.now());
saveState();
openBudgetModal();
updateDashboard();
showToast(`Restored default thresholds in ${store.state.currency}.`, 'info');
}

export function showToast(message, type = 'info', actionLabel = null, actionCallback = null) {
const container = $('toastContainer');
const toast = document.createElement('div');
const colorMap = {
success: 'border-emerald-500/50 bg-slate-900/95 text-emerald-300',
warning: 'border-amber-500/50 bg-slate-900/95 text-amber-300',
info: 'border-sky-500/50 bg-slate-900/95 text-sky-300'
};
const iconMap = {
success: 'ph-check-circle',
warning: 'ph-warning-circle',
info: 'ph-info'
};

toast.className = `pointer-events-auto flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border shadow-2xl backdrop-blur-md text-xs font-medium transition-all duration-300 ${colorMap[type] || colorMap.info}`;
const leftDiv = document.createElement('div');
leftDiv.className = 'flex items-center gap-2';
leftDiv.innerHTML = `<i class="ph-bold ${iconMap[type] || iconMap.info} text-base shrink-0"></i><span>${escapeHTML(message)}</span>`;
toast.appendChild(leftDiv);

if (actionLabel && typeof actionCallback === 'function') {
const toastEpoch = store.stateResetEpoch;
const actionBtn = document.createElement('button');
actionBtn.className = 'px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-[11px] shrink-0 transition';
actionBtn.textContent = actionLabel;
actionBtn.onclick = () => {
if (toastEpoch !== store.stateResetEpoch) {
toast.remove();
return;
}
actionCallback();
toast.remove();
};
toast.appendChild(actionBtn);
}

container.appendChild(toast);
setTimeout(() => {
toast.style.opacity = '0';
toast.style.transform = 'translateY(10px)';
setTimeout(() => toast.remove(), 300);
}, 3500);
}

export function refreshMidnightDateIfIdle() {
const expDateEl = $('expDate');
const expIdEl = $('expenseId');
const today = getLocalISODate();
if (expDateEl && (!expIdEl || !expIdEl.value)) {
if (expDateEl.value && expDateEl.value < today) {
expDateEl.value = today;
}
}
if (store.selectedCalendarDate && store.selectedCalendarDate < today && store.activeTab !== 'analytics') {
store.selectedCalendarDate = today;
const now = new Date();
store.calendarViewYear = now.getFullYear();
store.calendarViewMonth = now.getMonth();
}
}
