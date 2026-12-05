/**
 * Wallet Bar, Quick Top-Up, ATM Transfers, Banknote Counter & Wallet Modal
 * @module src/js/features/wallet.js
 */

import { CURRENCIES } from '../config/constants.js';
import { updateDashboard } from './dashboard.js';
import { showToast } from '../ui/renderers.js';
import { saveState, store } from '../state/store.js';
import {
  $,
  escapeHTML,
  evalMath,
  formatMoney,
  fromUSD,
  getLocalISODate,
  makeId,
  nextOpTs,
  toUSD,
} from '../core/utils.js';
import {
  adjustWalletBalance,
  buildDefaultWallet,
  canonicalPaymentLabel,
  computeLedgerNetBalancesUSD,
  getWalletAccountForPayment,
  recordWalletTransfer,
  setWalletBaseline,
} from '../state/walletEngine.js';
export function renderWalletBar() {
if (!store.state.wallet) store.state.wallet = buildDefaultWallet();
const cashAmt = fromUSD(store.state.wallet.cashBaseUSD);
const bankAmt = fromUSD(store.state.wallet.bankBaseUSD);
const totalLiquid = cashAmt + bankAmt;
const ledgerStats = computeLedgerNetBalancesUSD();

if ($('walletCashDisplay')) {
$('walletCashDisplay').textContent = formatMoney(cashAmt);
$('walletCashDisplay').className = `text-lg sm:text-xl font-extrabold font-mono mt-0.5 truncate ${cashAmt < 0 ? 'text-rose-400' : 'text-emerald-400'}`;
}
if ($('walletBankDisplay')) {
$('walletBankDisplay').textContent = formatMoney(bankAmt);
$('walletBankDisplay').className = `text-lg sm:text-xl font-extrabold font-mono mt-0.5 truncate ${bankAmt < 0 ? 'text-rose-400' : 'text-sky-300'}`;
}
if ($('walletTotalDisplay')) $('walletTotalDisplay').textContent = formatMoney(totalLiquid);
if ($('headerCashQuickLabel')) $('headerCashQuickLabel').textContent = formatMoney(cashAmt);
if ($('headerMobileCashQuickLabel')) $('headerMobileCashQuickLabel').textContent = formatMoney(cashAmt);

if ($('walletCashFlowSub')) {
$('walletCashFlowSub').textContent = `In: ${formatMoney(fromUSD(ledgerStats.cashInUSD))} • Spent: ${formatMoney(fromUSD(ledgerStats.cashOutUSD))}`;
}
if ($('walletBankFlowSub')) {
$('walletBankFlowSub').textContent = `In: ${formatMoney(fromUSD(ledgerStats.bankInUSD))} • Spent: ${formatMoney(fromUSD(ledgerStats.bankOutUSD))}`;
}
if ($('walletAidFlowSub')) {
const aidSpent = fromUSD(ledgerStats.aidOutUSD);
$('walletAidFlowSub').textContent = aidSpent > 0 ? `Campus Aid Logged: ${formatMoney(aidSpent)}` : 'Cash + Bank Available';
}

const lowCashThreshold = fromUSD(4.0);
const badge = $('walletCashStatusBadge');
if (badge) {
if (cashAmt <= 0) {
badge.textContent = '⚠️ Empty Wallet';
badge.className = 'px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 shrink-0 animate-pulse';
} else if (cashAmt < lowCashThreshold) {
badge.textContent = '⚠️ Low Cash • ATM';
badge.className = 'px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0';
} else {
badge.textContent = '✓ Healthy Cash';
badge.className = 'px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0';
}
}

updateFormWalletHint(false);
}

export function updateFormWalletHint(syncMagicMode = false) {
const paySelect = $('expPayment');
const hint = $('formWalletImpactHint');
if (!paySelect || !hint || !store.state.wallet) return;
const acc = getWalletAccountForPayment(paySelect.value);

const btnCash = $('btnQuickCash');
const btnBank = $('btnQuickBank');
const btnAid = $('btnQuickAid');
if (btnCash && btnBank && btnAid) {
btnCash.className = acc === 'cash'
? 'px-2.5 py-1 rounded-lg bg-emerald-500/25 text-emerald-300 border border-emerald-500/50 text-[11px] font-mono font-bold transition shadow-sm'
: 'px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-mono font-medium transition';
btnBank.className = acc === 'bank'
? 'px-2.5 py-1 rounded-lg bg-sky-500/25 text-sky-300 border border-sky-500/50 text-[11px] font-mono font-bold transition shadow-sm'
: 'px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-mono font-medium transition';
btnAid.className = acc === 'none'
? 'px-2 py-1 rounded-lg bg-purple-500/25 text-purple-300 border border-purple-500/50 text-[11px] font-mono font-bold transition shadow-sm'
: 'px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-mono font-medium transition';
}

if (acc === 'cash') {
hint.textContent = `💵 Cash (${formatMoney(fromUSD(store.state.wallet.cashBaseUSD))})`;
hint.className = 'text-[10px] font-mono text-emerald-400';
if (syncMagicMode) setMagicPayMode('cash', false);
} else if (acc === 'bank') {
hint.textContent = `🏦 Bank (${formatMoney(fromUSD(store.state.wallet.bankBaseUSD))})`;
hint.className = 'text-[10px] font-mono text-sky-400';
if (syncMagicMode) setMagicPayMode('bank', false);
} else {
hint.textContent = '🎓 Aid (No Wallet Deduct)';
hint.className = 'text-[10px] font-mono text-purple-300';
}
}

export function setFormPaymentQuick(methodValue) {
const sel = $('expPayment');
if (sel) {
sel.value = canonicalPaymentLabel(getWalletAccountForPayment(methodValue));
updateFormWalletHint(true);
}
}

export function setMagicPayMode(mode, syncForm = true) {
store.magicPayMode = mode === 'bank' ? 'bank' : 'cash';
const btn = $('magicPayModeBtn');
const lbl = $('magicPayModeLabel');
if (btn && lbl) {
if (store.magicPayMode === 'cash') {
lbl.textContent = '💵 Cash';
btn.className = 'px-2.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-xs font-mono font-bold flex items-center gap-1 shrink-0 transition';
} else {
lbl.textContent = '🏦 Bank/QR';
btn.className = 'px-2.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/35 text-xs font-mono font-bold flex items-center gap-1 shrink-0 transition';
}
}
if (syncForm && $('expPayment')) {
$('expPayment').value = store.magicPayMode === 'bank' ? 'Bank / Debit / QR Pay' : 'Physical Wallet (Cash)';
updateFormWalletHint(false);
}
}

export function toggleMagicPayMode() {
setMagicPayMode(store.magicPayMode === 'cash' ? 'bank' : 'cash', true);
}

export function openWalletModal(focusSection = 'overview') {
if (!store.state.wallet) store.state.wallet = buildDefaultWallet();
const cashAmt = fromUSD(store.state.wallet.cashBaseUSD);
const bankAmt = fromUSD(store.state.wallet.bankBaseUSD);

$('walletModalCurrencyBadge').textContent = store.state.currency;
$('modalWalletCashVal').textContent = formatMoney(cashAmt);
$('modalWalletBankVal').textContent = formatMoney(bankAmt);
$('modalWalletTotalVal').textContent = formatMoney(cashAmt + bankAmt);

$('calibrateCashInput').value = cashAmt;
$('calibrateBankInput').value = bankAmt;

const ledgerStats = computeLedgerNetBalancesUSD();
if ($('modalLedgerReconcileSummary')) {
$('modalLedgerReconcileSummary').textContent = `Ledger Cash Net: ${formatMoney(fromUSD(ledgerStats.netCashUSD))} • Ledger Bank Net: ${formatMoney(fromUSD(ledgerStats.netBankUSD))}`;
}

renderBanknoteCounter();
renderWalletHistoryLog();

$('walletModal').classList.remove('hidden');

setTimeout(() => {
if (focusSection === 'topup') $('walletTopUpAmt')?.focus();
else if (focusSection === 'atm') $('walletTransferAmt')?.focus();
else if (focusSection === 'calibrate') $('calibrateCashInput')?.focus();
else if (focusSection === 'counter') $('walletCounterSection')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}, 60);
}

export function closeWalletModal() {
$('walletModal').classList.add('hidden');
}

export function handleWalletTopUp(event) {
event.preventDefault();
const account = $('walletTopUpAccount').value === 'bank' ? 'bank' : 'cash';
const rawAmt = $('walletTopUpAmt').value.trim();
const note = $('walletTopUpNote').value.trim() || (account === 'cash' ? 'Wallet Cash Top-Up' : 'Bank Account Deposit');
const recordInIncomes = $('topUpRecordIncome') ? $('topUpRecordIncome').checked : true;

const evaluated = evalMath(rawAmt);
if (isNaN(evaluated) || evaluated <= 0) {
showToast('Enter a valid positive amount to add.', 'warning');
return;
}
const c = CURRENCIES[store.state.currency];
const amt = Number(evaluated.toFixed(c.decimals));
if (amt <= 0) {
showToast(`Amount is too small for ${store.state.currency} precision.`, 'warning');
return;
}
const baseUSD = toUSD(amt);

adjustWalletBalance(account, baseUSD, `Top-Up: ${note}`, 'inflow');
if (recordInIncomes) {
store.state.incomes.unshift({
id: makeId('INC'),
date: getLocalISODate(),
title: note,
source: account === 'cash' ? 'Family Allowance' : 'Scholarship / Stipend',
account,
baseUSD,
updatedAt: nextOpTs()
});
} else {
recordWalletTransfer('external', account, baseUSD, `Top-Up: ${note}`);
}

$('walletTopUpAmt').value = '';
$('walletTopUpNote').value = '';
saveState();
updateDashboard();
openWalletModal('overview');
showToast(`Added ${formatMoney(amt)} to ${account === 'cash' ? '💵 Wallet Cash' : '🏦 Bank / QR'}!`, 'success');
}

export function handleWalletTransfer(event) {
event.preventDefault();
const dir = $('walletTransferDir').value;
const rawAmt = $('walletTransferAmt').value.trim();
const evaluated = evalMath(rawAmt);
if (isNaN(evaluated) || evaluated <= 0) {
showToast('Enter a valid positive transfer amount.', 'warning');
return;
}
const c = CURRENCIES[store.state.currency];
const amt = Number(evaluated.toFixed(c.decimals));
if (amt <= 0) {
showToast(`Transfer amount is too small for ${store.state.currency} precision.`, 'warning');
return;
}
const baseUSD = toUSD(amt);
const availCashUSD = Number(store.state.wallet?.cashBaseUSD) || 0;
const availBankUSD = Number(store.state.wallet?.bankBaseUSD) || 0;

if (dir === 'cash_to_bank' && baseUSD > availCashUSD + 0.0001) {
showToast(`Cannot deposit ${formatMoney(amt)} — only ${formatMoney(fromUSD(availCashUSD))} cash in wallet.`, 'warning');
return;
}
if (dir === 'bank_to_cash' && baseUSD > availBankUSD + 0.0001) {
showToast(`Cannot withdraw ${formatMoney(amt)} — only ${formatMoney(fromUSD(availBankUSD))} available in Bank.`, 'warning');
return;
}

if (dir === 'bank_to_cash') {
adjustWalletBalance('bank', -baseUSD, `ATM Withdrawal (Bank → Cash)`, 'transfer');
adjustWalletBalance('cash', baseUSD, `ATM Withdrawal (Bank → Wallet)`, 'transfer');
recordWalletTransfer('bank', 'cash', baseUSD, 'ATM Withdrawal (Bank → Cash)');
showToast(`Withdrew ${formatMoney(amt)} from Bank to Physical Wallet Cash!`, 'success');
} else {
adjustWalletBalance('cash', -baseUSD, `Cash Deposit (Wallet → Bank)`, 'transfer');
adjustWalletBalance('bank', baseUSD, `Cash Deposit (Wallet → Bank)`, 'transfer');
recordWalletTransfer('cash', 'bank', baseUSD, 'Cash Deposit (Wallet → Bank)');
showToast(`Deposited ${formatMoney(amt)} from Wallet Cash to Bank!`, 'success');
}

$('walletTransferAmt').value = '';
saveState();
updateDashboard();
openWalletModal('overview');
}

export function handleWalletCalibrate(event) {
event.preventDefault();
const cashVal = evalMath($('calibrateCashInput').value.trim(), true);
const bankVal = evalMath($('calibrateBankInput').value.trim(), true);

if (isNaN(cashVal) || isNaN(bankVal)) {
showToast('Enter valid numbers or math expressions for Wallet and Bank balances.', 'warning');
return;
}
if (cashVal < 0) {
showToast('Physical wallet cash cannot be negative.', 'warning');
return;
}

setWalletBaseline(toUSD(cashVal), toUSD(bankVal), `Calibrated`);

saveState();
updateDashboard();
openWalletModal('overview');
showToast(`Updated Wallet (${formatMoney(cashVal)}) & Bank (${formatMoney(bankVal)})!`, 'success');
}

export function reconcileWalletWithLedger() {
const stats = computeLedgerNetBalancesUSD();
const safeCashUSD = Math.max(0, stats.netCashUSD);
const safeBankUSD = stats.netBankUSD;
setWalletBaseline(safeCashUSD, safeBankUSD, 'Synced with Ledger Net');
saveState();
updateDashboard();
openWalletModal('overview');
showToast(`Synced Wallet Cash (${formatMoney(fromUSD(safeCashUSD))}) & Bank (${formatMoney(fromUSD(safeBankUSD))}) to Ledger!`, 'success');
}

export function renderBanknoteCounter() {
const grid = $('banknoteCounterGrid');
if (!grid) return;
const c = CURRENCIES[store.state.currency] || CURRENCIES.USD;
const notes = c.notes || [100, 50, 20, 10, 5, 1];

grid.innerHTML = notes.map(denom => {
const count = store.noteCounts[denom] || 0;
return `
<div class="bg-slate-950 p-2.5 rounded-xl border border-slate-800 flex flex-col items-center justify-between gap-1.5">
<span class="text-xs font-mono font-extrabold text-amber-300">${escapeHTML(c.symbol.trim())} ${denom}</span>
<div class="flex items-center gap-1.5">
<button type="button" onclick="adjustNoteCount(${denom}, -1)" class="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center">-</button>
<input type="number" min="0" value="${count}" oninput="setNoteCount(${denom}, this.value)"
class="w-11 bg-slate-900 border border-slate-700 rounded-lg py-0.5 text-center text-xs font-mono font-bold text-white focus:outline-none">
<button type="button" onclick="adjustNoteCount(${denom}, 1)" class="w-6 h-6 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-500/30 font-bold text-xs flex items-center justify-center">+</button>
</div>
<span id="noteSubtotal-${denom}" class="text-[10px] font-mono text-slate-400">${formatMoney(denom * count)}</span>
</div>
`;
}).join('');

updateNoteCounterTotal();
}

export function adjustNoteCount(denom, delta) {
store.noteCounts[denom] = Math.max(0, (store.noteCounts[denom] || 0) + delta);
renderBanknoteCounter();
}

export function setNoteCount(denom, val) {
const cnt = Math.max(0, parseInt(val) || 0);
store.noteCounts[denom] = cnt;
const subEl = $(`noteSubtotal-${denom}`);
if (subEl) subEl.textContent = formatMoney(denom * cnt);
updateNoteCounterTotal();
}

export function clearNoteCounter() {
store.noteCounts = {};
renderBanknoteCounter();
}

export function getNoteCounterTotal() {
const c = CURRENCIES[store.state.currency] || CURRENCIES.USD;
const notes = c.notes || [100, 50, 20, 10, 5, 1];
return notes.reduce((sum, d) => sum + d * (store.noteCounts[d] || 0), 0);
}

export function updateNoteCounterTotal() {
const total = getNoteCounterTotal();
if ($('noteCounterTotalLabel')) {
$('noteCounterTotalLabel').textContent = formatMoney(total);
}
}

export function applyNoteCounterToWallet() {
const total = getNoteCounterTotal();
setWalletBaseline(toUSD(total), store.state.wallet.bankBaseUSD || 0, `Note Counter Tally`);
saveState();
updateDashboard();
openWalletModal('overview');
showToast(`Wallet Cash set to tallied total: ${formatMoney(total)}!`, 'success');
}

export function renderWalletHistoryLog() {
const list = $('walletHistoryList');
if (!list) return;
const hist = (store.state.wallet && Array.isArray(store.state.wallet.history)) ? store.state.wallet.history : [];
if (hist.length === 0) {
list.innerHTML = `<p class="text-xs text-slate-500 py-3 text-center">No wallet movements logged yet.</p>`;
return;
}
list.innerHTML = hist.slice(0, 12).map(h => {
const amt = fromUSD(Math.abs(h.deltaUSD || 0));
const sign = (h.deltaUSD || 0) >= 0 ? '+' : '-';
const color = (h.deltaUSD || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400';
const accBadge = h.account === 'bank' ? '🏦 Bank' : '💵 Cash';
return `
<div class="py-2 flex items-center justify-between gap-2">
<div class="min-w-0">
<p class="text-xs font-medium text-white truncate">${escapeHTML(h.label)}</p>
<p class="text-[10px] text-slate-400 font-mono">${escapeHTML(h.date)} • ${accBadge}</p>
</div>
<span class="font-mono text-xs font-bold ${color} shrink-0">${sign}${formatMoney(amt)}</span>
</div>
`;
}).join('');
}
