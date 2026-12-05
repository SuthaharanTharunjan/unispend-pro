/**
 * Wallet Accounting Engine (Cash/Bank Routing, Transfers, Baselines & Ledger Reconciliation)
 * @module src/js/state/walletEngine.js
 */

import { store } from './store.js';
import {
  escapeHTML,
  getLocalISODate,
  makeId,
  nextOpTs,
} from '../core/utils.js';
export function buildDefaultWallet(ts = 1000) {
  return {
    cashBaseUSD: 0,
    bankBaseUSD: 0,
    baselineCashUSD: 0,
    baselineBankUSD: 0,
    baselineUpdatedAt: ts,
    ops: [],
    absorbedOpIds: [],
    transfers: [],
    history: [],
    updatedAt: ts,
  };
}

export function getWalletAccountForPayment(paymentMethod) {
const p = String(paymentMethod || '').trim().toLowerCase();
if (!p) return 'cash';
if (p === 'none' || p.includes('campus') || p.includes('scholarship') || p.includes('bursar') || p.includes('grant') || p.includes('aid')) {
return 'none';
}
// Check bank/card/QR/digital keywords BEFORE 'cash'/'wallet' so "Digital Wallet" or "Bank / QR" maps to 'bank'
if (
p === 'bank' ||
p.includes('bank') ||
p.includes('debit') ||
p.includes('credit') ||
p.includes('card') ||
p.includes('qr') ||
p.includes('upi') ||
p.includes('online') ||
p.includes('transfer') ||
p.includes('digital') ||
p.includes('gpay') ||
p.includes('apple pay')
) {
// Special case: only if explicitly "physical wallet (cash)" or "wallet cash", return cash
if (p.includes('physical wallet') || p.includes('wallet cash')) return 'cash';
return 'bank';
}
if (p.includes('cash') || p.includes('wallet')) return 'cash';
return 'cash';
}

export function canonicalPaymentLabel(accountCode) {
if (accountCode === 'bank') return 'Bank / Debit / QR Pay';
if (accountCode === 'none') return 'Campus Card / Scholarship';
return 'Physical Wallet (Cash)';
}

export function renderAccountBadgeHTML(accountCode, itemId, actionName = 'switchExpAccount') {
if (accountCode === 'bank') {
return `<button type="button" data-action="${actionName}" data-id="${escapeHTML(itemId)}" class="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/30 text-sky-300 border border-sky-500/35 transition" title="Registered in Bank / QR • Click to switch account">🏦 Bank</button>`;
}
if (accountCode === 'none') {
return `<button type="button" data-action="${actionName}" data-id="${escapeHTML(itemId)}" class="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/30 text-purple-300 border border-purple-500/35 transition" title="Campus Card / Aid (No Wallet Deduct) • Click to switch account">🎓 Aid</button>`;
}
return `<button type="button" data-action="${actionName}" data-id="${escapeHTML(itemId)}" class="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/35 transition" title="Registered in Physical Wallet Cash • Click to switch account">💵 Cash</button>`;
}

export function recordWalletTransfer(fromAcc, toAcc, baseUSD, label) {
if (!store.state.wallet) store.state.wallet = buildDefaultWallet();
if (!Array.isArray(store.state.wallet.transfers)) store.state.wallet.transfers = [];
const num = Number((Number(baseUSD) || 0).toFixed(8));
if (num <= 0) return;
const nowTs = nextOpTs();
store.state.wallet.transfers.push({
id: makeId('TRF'),
date: getLocalISODate(),
from: fromAcc,
to: toAcc,
baseUSD: num,
label: label || 'Transfer',
updatedAt: nowTs
});
if (store.state.wallet.transfers.length > 300) {
store.state.wallet.transfers = store.state.wallet.transfers.slice(-300);
}
}

export function setWalletBaseline(cashUSD, bankUSD, label) {
if (!store.state.wallet) store.state.wallet = buildDefaultWallet();
const nowTs = nextOpTs();
const prevCash = Number(store.state.wallet.cashBaseUSD) || 0;
const prevBank = Number(store.state.wallet.bankBaseUSD) || 0;

const nextCash = Number((Number(cashUSD) || 0).toFixed(8));
const nextBank = Number((Number(bankUSD) || 0).toFixed(8));

const priorAbsorbed = Array.isArray(store.state.wallet.absorbedOpIds) ? store.state.wallet.absorbedOpIds : [];
const currentOpIds = Array.isArray(store.state.wallet.ops) ? store.state.wallet.ops.map(o => o && o.id).filter(Boolean) : [];
store.state.wallet.absorbedOpIds = Array.from(new Set([...priorAbsorbed, ...currentOpIds])).slice(-600);

store.state.wallet.cashBaseUSD = nextCash;
store.state.wallet.bankBaseUSD = nextBank;
store.state.wallet.baselineCashUSD = nextCash;
store.state.wallet.baselineBankUSD = nextBank;
store.state.wallet.baselineUpdatedAt = nowTs;
store.state.wallet.ops = [];
store.state.wallet.updatedAt = nowTs;

if (!Array.isArray(store.state.wallet.history)) store.state.wallet.history = [];
const deltaCash = Number((nextCash - prevCash).toFixed(8));
const deltaBank = Number((nextBank - prevBank).toFixed(8));

if (Math.abs(deltaBank) >= 0.00001) {
store.state.wallet.history.unshift({
id: makeId('WH'),
ts: nowTs,
date: getLocalISODate(),
label: label ? `${label} (Bank)` : 'Bank Balance Calibrated',
deltaUSD: deltaBank,
account: 'bank',
type: 'calibrate'
});
}
if (Math.abs(deltaCash) >= 0.00001 || Math.abs(deltaBank) < 0.00001) {
store.state.wallet.history.unshift({
id: makeId('WH'),
ts: nowTs + 0.1,
date: getLocalISODate(),
label: label ? `${label} (Cash)` : 'Wallet Cash Calibrated',
deltaUSD: deltaCash,
account: 'cash',
type: 'calibrate'
});
}
store.state.wallet.history = store.state.wallet.history.slice(0, 15);
}

export function adjustWalletBalance(account, deltaBaseUSD, label, type = 'expense') {
if (!store.state.wallet) store.state.wallet = buildDefaultWallet();
if (account !== 'cash' && account !== 'bank') return;
const numDelta = Number(deltaBaseUSD) || 0;
if (Math.abs(numDelta) < 0.0000001) return;

const nowTs = nextOpTs();
if (account === 'cash') {
store.state.wallet.cashBaseUSD = Number((store.state.wallet.cashBaseUSD + numDelta).toFixed(8));
} else if (account === 'bank') {
store.state.wallet.bankBaseUSD = Number((store.state.wallet.bankBaseUSD + numDelta).toFixed(8));
}
store.state.wallet.updatedAt = nowTs;

if (!Array.isArray(store.state.wallet.ops)) store.state.wallet.ops = [];
if (!Array.isArray(store.state.wallet.absorbedOpIds)) store.state.wallet.absorbedOpIds = [];
store.state.wallet.ops.push({ id: makeId('WOP'), ts: nowTs, account, deltaUSD: numDelta, type });
if (store.state.wallet.ops.length > 400) {
const overflow = store.state.wallet.ops.splice(0, store.state.wallet.ops.length - 400);
let addCash = 0, addBank = 0, maxTs = store.state.wallet.baselineUpdatedAt || 0;
overflow.forEach(op => {
if (op.account === 'cash') addCash += Number(op.deltaUSD) || 0;
else if (op.account === 'bank') addBank += Number(op.deltaUSD) || 0;
if ((op.ts || 0) > maxTs) maxTs = op.ts;
if (op.id) store.state.wallet.absorbedOpIds.push(op.id);
});
store.state.wallet.absorbedOpIds = Array.from(new Set(store.state.wallet.absorbedOpIds)).slice(-600);
store.state.wallet.baselineCashUSD = Number(((store.state.wallet.baselineCashUSD || 0) + addCash).toFixed(8));
store.state.wallet.baselineBankUSD = Number(((store.state.wallet.baselineBankUSD || 0) + addBank).toFixed(8));
store.state.wallet.baselineUpdatedAt = maxTs;
}

if (label) {
if (!Array.isArray(store.state.wallet.history)) store.state.wallet.history = [];
store.state.wallet.history.unshift({
id: makeId('WH'),
ts: nowTs,
date: getLocalISODate(),
label,
deltaUSD: numDelta,
account,
type
});
store.state.wallet.history = store.state.wallet.history.slice(0, 15);
}
}

export function computeLedgerNetBalancesUSD() {
let cashIn = 0, bankIn = 0;
let cashOut = 0, bankOut = 0, aidOut = 0;
let transferCashNet = 0, transferBankNet = 0;

(store.state.incomes || []).forEach(inc => {
const amt = Number(inc.baseUSD) || 0;
if ((inc.account || 'bank') === 'cash') cashIn += amt;
else bankIn += amt;
});

(store.state.expenses || []).forEach(exp => {
const amt = Number(exp.baseUSD) || 0;
const acc = getWalletAccountForPayment(exp.payment);
if (acc === 'cash') cashOut += amt;
else if (acc === 'bank') bankOut += amt;
else aidOut += amt;
});

// Include unsettled IOUs that were paid out of pocket (split bills or direct cash/bank loans)
(store.state.ious || []).forEach(u => {
if (u.settled) return;
const amt = Number(u.baseUSD) || 0;
const acc = u.account || 'cash';
if (acc !== 'cash' && acc !== 'bank') return;
if ((u.linkedExpenseId && u.walletImpactOnCreate !== false) || u.walletImpactOnCreate) {
if (u.direction === 'owed_to_me') {
if (acc === 'cash') cashOut += amt;
else if (acc === 'bank') bankOut += amt;
} else if (u.direction === 'i_owe' && u.walletImpactOnCreate) {
if (acc === 'cash') cashIn += amt;
else if (acc === 'bank') bankIn += amt;
}
}
});

// Include ATM transfers, cross-account IOU settlements, and wallet-only top-ups
const transfers = (store.state.wallet && Array.isArray(store.state.wallet.transfers)) ? store.state.wallet.transfers : [];
transfers.forEach(trf => {
if (!trf || trf.isCalibration) return;
const amt = Number(trf.baseUSD) || 0;
if (trf.from === 'cash') transferCashNet -= amt;
else if (trf.from === 'bank') transferBankNet -= amt;
if (trf.to === 'cash') transferCashNet += amt;
else if (trf.to === 'bank') transferBankNet += amt;
});

return {
cashInUSD: Number(cashIn.toFixed(8)),
bankInUSD: Number(bankIn.toFixed(8)),
cashOutUSD: Number(cashOut.toFixed(8)),
bankOutUSD: Number(bankOut.toFixed(8)),
aidOutUSD: Number(aidOut.toFixed(8)),
transferCashNetUSD: Number(transferCashNet.toFixed(8)),
transferBankNetUSD: Number(transferBankNet.toFixed(8)),
netCashUSD: Number((cashIn - cashOut + transferCashNet).toFixed(8)),
netBankUSD: Number((bankIn - bankOut + transferBankNet).toFixed(8))
};
}
