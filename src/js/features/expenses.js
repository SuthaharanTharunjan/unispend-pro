/**
 * Customizable 1-Tap Presets, Magic Bar NLP Parser & Expense CRUD
 * @module src/js/features/expenses.js
 */

import { CURRENCIES, normalizeExpenseType } from '../config/constants.js';
import { createRecoverySnapshot, triggerAutoCsvIfNeeded } from './dataShield.js';
import { applyFilters, showToast, switchTab } from '../ui/renderers.js';
import { markDeleted, saveState, store, unmarkDeleted } from '../state/store.js';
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
import { updateFormWalletHint } from './wallet.js';
import { adjustWalletBalance, canonicalPaymentLabel, getWalletAccountForPayment } from '../state/walletEngine.js';
import { clampFiniteNumber } from '../core/security.js';
let presetDeleteMode = false;

function getLinkedIouIds(exp) {
  if (!exp) return [];
  if (Array.isArray(exp.linkedIouIds) && exp.linkedIouIds.length > 0) {
    return Array.from(new Set(exp.linkedIouIds.filter(Boolean)));
  }
  return exp.linkedIouId ? [exp.linkedIouId] : [];
}

export function renderQuickPresetChips() {
const bar = $('quickPresetsBar');
if (!bar) return;

bar.innerHTML = store.state.presets.map((p, idx) => {
const amt = fromUSD(p.baseUSD);
const chipAcc = getWalletAccountForPayment(p.payment);
const accIcon = chipAcc === 'bank' ? '🏦' : '💵';
const deleteBadge = presetDeleteMode
? `<span data-action="deletePreset" data-id="${escapeHTML(p.id)}" class="ml-1 px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-bold hover:bg-rose-400" title="Remove Chip">×</span>`
: `<span onclick="event.stopPropagation(); triggerQuickPreset(${idx}, true)" class="ml-1 px-1.5 py-0.5 rounded-lg bg-sky-500/20 hover:bg-sky-500 hover:text-white text-sky-300 text-[10px] font-bold transition" title="Instant 1-Tap Log (${accIcon} ${chipAcc === 'bank' ? 'Bank' : 'Cash'})">⚡</span>`;

return `
<div onclick="triggerQuickPreset(${idx}, false)" class="shrink-0 pl-2.5 pr-1.5 py-1 rounded-xl bg-slate-900/95 hover:bg-slate-800 active:scale-95 border border-slate-700/80 hover:border-sky-500/40 text-xs flex items-center gap-1.5 cursor-pointer transition select-none">
<span>${escapeHTML(p.emoji)}</span>
<span class="font-medium text-slate-200">${escapeHTML(p.label)}</span>
<span class="font-mono text-[11px] text-sky-400 font-semibold">${formatMoney(amt)}</span>
<span class="text-[10px] opacity-80" title="Account: ${chipAcc === 'bank' ? 'Bank / QR' : 'Wallet Cash'}">${accIcon}</span>
${deleteBadge}
</div>
`;
}).join('');
}

export function triggerQuickPreset(index, instantLog = false) {
const p = store.state.presets[index];
if (!p) return;
const scaledAmt = fromUSD(p.baseUSD);
const today = getLocalISODate();
const chipAcc = getWalletAccountForPayment(p.payment || (store.magicPayMode === 'bank' ? 'Bank / Debit / QR Pay' : 'Physical Wallet (Cash)'));
const chosenPay = canonicalPaymentLabel(chipAcc === 'none' ? 'cash' : chipAcc);
const walletAcc = getWalletAccountForPayment(chosenPay);

if (instantLog) {
const newExp = {
id: makeId('EXP'),
date: today,
category: p.category,
description: p.label,
baseUSD: p.baseUSD,
payment: chosenPay,
type: p.type || 'Essential',
notes: '1-Tap Instant Chip',
updatedAt: nextOpTs()
};
adjustWalletBalance(walletAcc, -p.baseUSD, `${p.emoji} ${p.label}`, 'expense');

store.state.expenses.unshift(newExp);
saveState();
applyFilters();
triggerAutoCsvIfNeeded();
showToast(`Logged: ${p.emoji} ${p.label} (${formatMoney(scaledAmt)} from ${walletAcc === 'cash' ? '💵 Wallet Cash' : '🏦 Bank / QR'})`, 'success', 'Undo', () => {
const currentExp = store.state.expenses.find(e => e.id === newExp.id);
if (!currentExp) return;
const currentAcc = getWalletAccountForPayment(currentExp.payment);
store.state.expenses = store.state.expenses.filter(e => e.id !== newExp.id);
markDeleted(newExp.id);
adjustWalletBalance(currentAcc, currentExp.baseUSD, `Undo: ${currentExp.description}`, 'refund');
saveState();
applyFilters();
});
} else {
$('expDesc').value = p.label;
$('expAmount').value = scaledAmt;
$('expCategory').value = p.category;
$('expNeedType').value = p.type || 'Essential';
$('expPayment').value = chosenPay;
$('expDate').value = today;
handleAmountMathPreview(scaledAmt);
updateFormWalletHint(true);
$('expAmount').focus();
showToast(`Filled ${p.emoji} ${p.label} (${walletAcc === 'cash' ? '💵 Cash' : '🏦 Bank'}) — tap Save or ⚡ for 1-tap log!`, 'info');
}
}

export function toggleCustomPresetDrawer() {
const drawer = $('customPresetDrawer');
drawer.classList.toggle('hidden');
if (!drawer.classList.contains('hidden')) {
$('presetLabelInput').focus();
}
}

export function togglePresetDeleteMode() {
presetDeleteMode = !presetDeleteMode;
const btn = $('btnPresetDeleteMode');
btn.className = presetDeleteMode
? 'px-2 py-1.5 rounded-lg bg-rose-500 text-white border border-rose-400 text-xs transition'
: 'px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-slate-700 text-xs transition';
renderQuickPresetChips();
}

export function handleAddCustomPreset(event) {
event.preventDefault();
const emoji = $('presetEmojiInput').value.trim() || '📌';
const label = $('presetLabelInput').value.trim();
const amt = evalMath($('presetAmountInput').value);
const category = $('presetCategoryInput').value;
const payment = $('presetPaymentInput') ? $('presetPaymentInput').value : canonicalPaymentLabel(store.magicPayMode);
if (!label || isNaN(amt) || amt <= 0) return;

store.state.presets.push({
id: makeId('PRE'),
emoji,
label,
category,
baseUSD: toUSD(amt),
type: 'Essential',
payment,
updatedAt: nextOpTs()
});

$('presetLabelInput').value = '';
$('presetAmountInput').value = '';
saveState();
renderQuickPresetChips();
showToast(`Added custom chip: ${emoji} ${label}`, 'success');
}

export function deleteCustomPreset(id) {
if (store.state.presets.length <= 1) {
showToast('Keep at least one preset chip.', 'warning');
return;
}
markDeleted(id);
store.state.presets = store.state.presets.filter(p => p.id !== id);
saveState();
renderQuickPresetChips();
showToast('Removed preset chip.', 'info');
}

export function handleAmountMathPreview(val) {
const badge = $('expMathPreview');
if (!badge) return;
const str = String(val || '').trim();
if (!/[+\-*/]/.test(str)) {
badge.classList.add('hidden');
return;
}
const evaluated = evalMath(str);
if (!isNaN(evaluated)) {
const c = CURRENCIES[store.state.currency];
badge.textContent = `= ${formatMoney(Number(evaluated.toFixed(c.decimals)))}`;
badge.classList.remove('hidden');
} else {
badge.classList.add('hidden');
}
}

export function extractMagicBarMath(rawStr) {
const str = String(rawStr || '').trim();
if (!str) return null;
// Check explicit spaced dash separator after a named/numbered label first (e.g. "Bus 138 - 100" or "Lunch - 12.50")
const dashSep = str.match(/^([A-Za-z].*?\S)\s+-\s+([(\d.][0-9.,+\-*/()\s]*)$/);
if (dashSep) {
const leftPart = dashSep[1].trim();
const rightPart = dashSep[2].trim();
// Treat " - " as a separator if leftPart ends with a word or is "<Word> <Route/Room#>"
if (!/(?:^|\s)\d+(?:\.\d+)?$/.test(leftPart) || /^[A-Za-z][A-Za-z0-9\s/&#.-]*\s+\d+$/.test(leftPart)) {
const val = evalMath(rightPart);
if (!isNaN(val) && val > 0) {
return { desc: leftPart, expr: rightPart, value: val, hasOps: /[+\-*/()]/.test(rightPart) };
}
}
}
const tokens = str.split(/\s+/);
for (let i = 0; i < tokens.length; i++) {
let candidate = tokens.slice(i).join(' ');
const stripped = candidate.replace(/^(?:[$€£¥₹]|rs\.?|lkr|usd|eur|gbp|cad|aud|sgd|jpy|inr|myr|rm)\s*/i, '');
if (!/^[(\d.]/.test(stripped)) continue;
const val = evalMath(stripped);
if (!isNaN(val) && val > 0) {
let desc = tokens.slice(0, i).join(' ').trim();
desc = desc.replace(/\s+[-:]+$/, '').trim();
return {
desc,
expr: stripped,
value: val,
hasOps: /[+\-*/()]/.test(stripped)
};
}
}
return null;
}

export function handleMagicBarPreview(val) {
const badge = $('magicMathBadge');
if (!badge) return;
const parsed = extractMagicBarMath(val);
if (!parsed || !parsed.hasOps) {
badge.classList.add('hidden');
return;
}
const c = CURRENCIES[store.state.currency];
badge.textContent = `= ${formatMoney(Number(parsed.value.toFixed(c.decimals)))}`;
badge.classList.remove('hidden');
}

export function inferCategoryFromText(text) {
const t = text.toLowerCase();
if (/(taxi|rideshare|uber|lyft|bus|train|metro|subway|shuttle|fare|ride|commute|tuk)/.test(t)) return { cat: 'Campus Transit & Rideshare', type: 'Essential' };
if (/(takeout|pizza|burger|delivery|midnight|snack|shawarma|sub|noodles|kottu)/.test(t)) return { cat: 'Late-Night Delivery & Snacks', type: 'Optional' };
if (/(cafeteria|canteen|dining|rice|salad|coffee|tea|latte|lunch|dinner|breakfast|cafe|sandwich|meal)/.test(t)) return { cat: 'Dining Out, Cafeteria & Coffee', type: 'Essential' };
if (/(print|photocopy|copy|binding|manual|handout|paper)/.test(t)) return { cat: 'Printing, Lab Manuals & Copies', type: 'Essential' };
if (/(grocery|supermarket|market|eggs|milk|bread|fruit|produce|pasta)/.test(t)) return { cat: 'Groceries & Meal Plan', type: 'Essential' };
if (/(book|textbook|workbook|course|ebook)/.test(t)) return { cat: 'Textbooks & Course Materials', type: 'Essential' };
if (/(lab|coat|goggles|arduino|sensor|studio|drafting|supplies)/.test(t)) return { cat: 'Lab, Studio & Art Supplies', type: 'Essential' };
if (/(data|wifi|internet|mobile|fiber|sim|plan|broadband)/.test(t)) return { cat: 'Mobile Data & High-Speed Wi-Fi', type: 'Recurring' };
if (/(movie|cinema|outing|party|ticket|social|game|concert)/.test(t)) return { cat: 'Entertainment, Outings & Social', type: 'Optional' };
if (/(housing|dorm|apartment|hostel|rent|room|utility)/.test(t)) return { cat: 'Dorm / Housing & Rent', type: 'Essential' };
if (/(tuition|semester|exam fee|registration|bursar)/.test(t)) return { cat: 'Tuition & Academic Fees', type: 'Essential' };
return { cat: 'Dining Out, Cafeteria & Coffee', type: 'Optional' };
}

export function inferPaymentAccountFromText(text, fallbackMode = store.magicPayMode) {
const t = String(text || '').toLowerCase();
if (/\b(bank|qr|card|debit|credit|online|transfer)\b/.test(t)) return 'bank';
if (/\b(cash|wallet)\b/.test(t)) return 'cash';
return fallbackMode === 'bank' ? 'bank' : 'cash';
}

export function handleMagicBarSubmit(event) {
event.preventDefault();
const inp = $('magicBarInput');
const raw = inp ? inp.value.trim() : '';
if (!raw) return;

const parsed = extractMagicBarMath(raw);
if (!parsed) {
showToast('Include a valid amount or math expression at the end, e.g. "Cafeteria lunch 8.50+3"', 'warning');
return;
}
const rawMathExpr = parsed.expr;
const evaluated = parsed.value;

const c = CURRENCIES[store.state.currency];
const amount = Number(evaluated.toFixed(c.decimals));
if (amount <= 0) {
showToast(`Amount is too small for ${store.state.currency} precision.`, 'warning');
return;
}

const detectedAcc = inferPaymentAccountFromText(parsed.desc, store.magicPayMode);
let desc = parsed.desc
.replace(/\b(?:rs\.?|lkr|usd|eur|gbp|cad|aud|sgd|jpy|inr|myr)(?=\s|$)/gi, '')
.replace(/(?:^|\s)[$€£¥₹](?=\s|$)/g, ' ')
.replace(/[-:]+$/, '')
.trim();
if (!desc) desc = 'Quick Campus Expense';
desc = desc.charAt(0).toUpperCase() + desc.slice(1);

const inferred = inferCategoryFromText(desc);
const chosenPay = canonicalPaymentLabel(detectedAcc);
const baseUSD = toUSD(amount);
const newExp = {
id: makeId('EXP'),
date: getLocalISODate(),
category: inferred.cat,
description: desc,
baseUSD,
payment: chosenPay,
type: inferred.type,
notes: /[+\-*/]/.test(rawMathExpr) ? `Math (${rawMathExpr.replace(/\s+/g, '')})` : 'Magic Bar',
updatedAt: nextOpTs()
};

adjustWalletBalance(detectedAcc, -baseUSD, desc, 'expense');

store.state.expenses.unshift(newExp);
inp.value = '';
handleMagicBarPreview('');
saveState();
applyFilters();
triggerAutoCsvIfNeeded();
showToast(`Logged: ${desc} (${formatMoney(amount)} from ${detectedAcc === 'cash' ? '💵 Wallet Cash' : '🏦 Bank / QR'})`, 'success', 'Undo', () => {
const currentExp = store.state.expenses.find(e => e.id === newExp.id);
if (!currentExp) return;
const currentAcc = getWalletAccountForPayment(currentExp.payment);
store.state.expenses = store.state.expenses.filter(e => e.id !== newExp.id);
markDeleted(newExp.id);
adjustWalletBalance(currentAcc, currentExp.baseUSD, `Undo: ${currentExp.description}`, 'refund');
saveState();
applyFilters();
});
}

export function switchExpenseAccount(id) {
const exp = store.state.expenses.find(e => e.id === id);
if (!exp) return;

const prevAcc = getWalletAccountForPayment(exp.payment);
const nextAcc = prevAcc === 'cash' ? 'bank' : (prevAcc === 'bank' ? 'none' : 'cash');
const nextPayLabel = canonicalPaymentLabel(nextAcc);

const linkedIds = getLinkedIouIds(exp);
const linkedIous = linkedIds
  .map(uid => (store.state.ious || []).find(u => u.id === uid && !u.settled && u.walletImpactOnCreate !== false))
  .filter(Boolean);
const linkedSumUSD = linkedIous.reduce((sum, u) => sum + (Number(u.baseUSD) || 0), 0);
const totalImpactUSD = Number((exp.baseUSD + linkedSumUSD).toFixed(8));

// Refund old account & deduct from new account
adjustWalletBalance(prevAcc, totalImpactUSD, null);
adjustWalletBalance(nextAcc, -totalImpactUSD, `Switched Account: ${exp.description}`, 'expense');

if (linkedIous.length > 0) {
  const ts = nextOpTs();
  linkedIous.forEach(iou => {
    iou.account = nextAcc;
    iou.walletImpactOnCreate = (nextAcc === 'cash' || nextAcc === 'bank');
    iou.updatedAt = ts;
  });
}

exp.payment = nextPayLabel;
exp.updatedAt = nextOpTs();
saveState();
applyFilters();

const badgeName = nextAcc === 'cash' ? '💵 Wallet Cash' : (nextAcc === 'bank' ? '🏦 Bank / QR' : '🎓 Campus Aid');
showToast(`Moved "${exp.description.slice(0, 22)}" (${formatMoney(fromUSD(totalImpactUSD))}) to ${badgeName}!`, 'info');
}

export function repeatExpenseToday(id) {
const orig = store.state.expenses.find(e => e.id === id);
if (!orig) return;
const copy = {
...orig,
id: makeId('EXP'),
date: getLocalISODate(),
updatedAt: nextOpTs()
};
delete copy.linkedIouId;
delete copy.linkedIouIds;
delete copy.linkedRecurringId;
delete copy.linkedRecurringMonth;

const walletAcc = getWalletAccountForPayment(copy.payment);
adjustWalletBalance(walletAcc, -copy.baseUSD, `Repeat: ${copy.description}`, 'expense');

store.state.expenses.unshift(copy);
saveState();
applyFilters();
triggerAutoCsvIfNeeded();
showToast(`Repeated "${orig.description}" (${formatMoney(fromUSD(orig.baseUSD))}) for today!`, 'success');
}

export function saveExpense(event) {
event.preventDefault();
const idInput = $('expenseId').value;
const desc = $('expDesc').value.trim();
const evaluatedAmt = evalMath(String($('expAmount').value ?? '').trim());
const date = $('expDate').value;
const category = $('expCategory').value;
const payment = $('expPayment').value;
const type = $('expNeedType').value;
const notes = $('expNotes').value.trim();

if (!desc || isNaN(evaluatedAmt) || evaluatedAmt <= 0 || !date) {
showToast('Enter a valid description and positive amount (or math expression like 450+120).', 'warning');
return;
}

const c = CURRENCIES[store.state.currency];
const safeEval = clampFiniteNumber(evaluatedAmt, { min: 0, max: 1e9, fallback: 0 });
const amount = Number(safeEval.toFixed(c.decimals));
if (amount <= 0) {
showToast(`Amount is too small for ${store.state.currency} precision.`, 'warning');
return;
}
const baseUSD = toUSD(amount);
const newAcc = getWalletAccountForPayment(payment);

if (idInput) {
const idx = store.state.expenses.findIndex(e => e.id === idInput);
if (idx > -1) {
const prev = store.state.expenses[idx];
const prevAcc = getWalletAccountForPayment(prev.payment);
const linkedIds = getLinkedIouIds(prev);
const linkedIous = linkedIds
  .map(uid => (store.state.ious || []).find(u => u.id === uid && !u.settled && u.walletImpactOnCreate !== false))
  .filter(Boolean);

if (linkedIous.length > 0) {
const iouAmt = linkedIous.reduce((sum, u) => sum + (Number(u.baseUSD) || 0), 0);
adjustWalletBalance(prevAcc, prev.baseUSD + iouAmt, null);
adjustWalletBalance(newAcc, -(baseUSD + iouAmt), `Edited Split: ${desc}`, 'expense');
const ts = nextOpTs();
linkedIous.forEach(iou => {
  iou.account = newAcc;
  iou.walletImpactOnCreate = (newAcc === 'cash' || newAcc === 'bank');
  iou.updatedAt = ts;
});
} else {
adjustWalletBalance(prevAcc, prev.baseUSD, null);
adjustWalletBalance(newAcc, -baseUSD, `Edited: ${desc}`, 'expense');
}

let updatedRecMonth = prev.linkedRecurringMonth;
if (prev.linkedRecurringId && date) {
const newYM = date.slice(0, 7);
if (newYM !== prev.linkedRecurringMonth) {
const rec = (store.state.recurring || []).find(r => r.id === prev.linkedRecurringId);
if (rec) {
if (!Array.isArray(rec.paidMonths)) rec.paidMonths = [];
rec.paidMonths = rec.paidMonths.filter(m => m !== prev.linkedRecurringMonth);
if (!rec.paidMonths.includes(newYM)) rec.paidMonths.push(newYM);
rec.paidMonths.sort();
rec.lastLoggedMonth = rec.paidMonths[rec.paidMonths.length - 1] || '';
rec.updatedAt = nextOpTs();
}
updatedRecMonth = newYM;
}
}
store.state.expenses[idx] = {
...prev,
id: idInput,
date,
category,
description: desc,
baseUSD,
payment: canonicalPaymentLabel(newAcc),
type,
notes,
...(updatedRecMonth ? { linkedRecurringMonth: updatedRecMonth } : {}),
updatedAt: nextOpTs()
};
showToast(`Updated expense & synced ${newAcc === 'cash' ? '💵 Wallet Cash' : newAcc === 'bank' ? '🏦 Bank / QR' : '🎓 Aid'}!`, 'success');
}
} else {
adjustWalletBalance(newAcc, -baseUSD, desc, 'expense');
store.state.expenses.unshift({
id: makeId('EXP'),
date,
category,
description: desc,
baseUSD,
payment: canonicalPaymentLabel(newAcc),
type,
notes,
updatedAt: nextOpTs()
});
showToast(`Logged ${formatMoney(amount)} (${newAcc === 'cash' ? '💵 Wallet Cash' : newAcc === 'bank' ? '🏦 Bank / QR' : '🎓 Aid'})!`, 'success');
}

saveState();
resetExpenseForm();
applyFilters();
triggerAutoCsvIfNeeded();
}

export function editExpense(id) {
const exp = store.state.expenses.find(e => e.id === id);
if (!exp) return;
switchTab('overview');
const amt = fromUSD(exp.baseUSD);

$('expenseId').value = exp.id;
$('expDesc').value = exp.description;
$('expAmount').value = amt;
$('expDate').value = exp.date;
$('expCategory').value = exp.category;
const mappedAcc = getWalletAccountForPayment(exp.payment);
$('expPayment').value = canonicalPaymentLabel(mappedAcc);
$('expNeedType').value = normalizeExpenseType(exp.type || 'Essential');
$('expNotes').value = exp.notes || '';
handleAmountMathPreview(amt);
updateFormWalletHint(true);

$('formTitle').innerHTML = `<i class="ph-bold ph-pencil-circle text-amber-400 text-lg"></i><span>Edit (${escapeHTML(exp.id)})</span>`;
$('submitExpenseBtn').innerHTML = `<i class="ph-bold ph-floppy-disk"></i><span>Update Expense</span>`;
$('cancelEditBtn').classList.remove('hidden');
$('expenseFormContainer').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export function deleteExpense(id) {
const target = store.state.expenses.find(e => e.id === id);
if (!target) return;

createRecoverySnapshot(`Deleted ${target.description.slice(0, 14)}`);
const acc = getWalletAccountForPayment(target.payment);
let refundUSD = target.baseUSD;
const removedLinkedIous = [];

const linkedIds = getLinkedIouIds(target);
linkedIds.forEach(uid => {
  const iouIdx = store.state.ious.findIndex(u => u.id === uid);
  if (iouIdx > -1) {
    const iou = store.state.ious[iouIdx];
    removedLinkedIous.push(iou);
    if (!iou.settled && iou.walletImpactOnCreate !== false) {
      refundUSD = Number((refundUSD + (Number(iou.baseUSD) || 0)).toFixed(8));
    }
    markDeleted(iou.id);
    store.state.ious.splice(iouIdx, 1);
  }
});

let revertedRec = null;
if (target.linkedRecurringId && target.linkedRecurringMonth) {
const rec = (store.state.recurring || []).find(r => r.id === target.linkedRecurringId);
if (rec && Array.isArray(rec.paidMonths)) {
const mIdx = rec.paidMonths.indexOf(target.linkedRecurringMonth);
if (mIdx > -1) {
rec.paidMonths.splice(mIdx, 1);
rec.lastLoggedMonth = rec.paidMonths[rec.paidMonths.length - 1] || '';
rec.updatedAt = nextOpTs();
revertedRec = { recId: rec.id, month: target.linkedRecurringMonth };
}
}
}

adjustWalletBalance(acc, refundUSD, `Refund: ${target.description}`, 'refund');

markDeleted(id);
store.state.expenses = store.state.expenses.filter(e => e.id !== id);
if ($('expenseId') && $('expenseId').value === id) resetExpenseForm();
saveState();
applyFilters();

showToast(`Removed "${target.description.slice(0, 18)}" & refunded ${acc === 'cash' ? 'Wallet Cash' : acc === 'bank' ? 'Bank' : 'Aid'}`, 'info', 'Undo', () => {
if (store.state.expenses.some(e => e.id === id)) return;
unmarkDeleted(id);
removedLinkedIous.forEach(iou => unmarkDeleted(iou.id));
if (revertedRec) {
const rec = (store.state.recurring || []).find(r => r.id === revertedRec.recId);
if (rec) {
if (!Array.isArray(rec.paidMonths)) rec.paidMonths = [];
if (!rec.paidMonths.includes(revertedRec.month)) rec.paidMonths.push(revertedRec.month);
rec.lastLoggedMonth = revertedRec.month;
rec.updatedAt = nextOpTs();
}
}
const undoTs = nextOpTs();
target.updatedAt = undoTs;
adjustWalletBalance(acc, -refundUSD, `Re-logged: ${target.description}`, 'expense');
store.state.expenses.unshift(target);
removedLinkedIous.forEach(iou => {
  iou.updatedAt = undoTs;
  store.state.ious.unshift(iou);
});
saveState();
applyFilters();
showToast('Expense restored!', 'success');
});
}

export function resetExpenseForm() {
$('expenseId').value = '';
$('expenseForm').reset();
$('expDate').value = getLocalISODate();
$('expPayment').value = store.magicPayMode === 'bank' ? 'Bank / Debit / QR Pay' : 'Physical Wallet (Cash)';
handleAmountMathPreview('');
updateFormWalletHint(false);
$('formTitle').innerHTML = `<i class="ph-bold ph-plus-circle text-sky-400 text-lg"></i><span>Log University Expense</span>`;
$('submitExpenseBtn').innerHTML = `<i class="ph-bold ph-check-circle text-base"></i><span>Save Expense</span>`;
$('cancelEditBtn').classList.add('hidden');
}
