/**
 * Student Hub (Fixed Bill Splitter, Per-Friend Cent-Balanced IOUs, Partial Settlements,
 * Safe Forgive-vs-Undo IOU Deletion, Recurring Bills, Incomes & Savings Goals)
 *
 * @module src/js/features/studentHub.js
 */

import { CURRENCIES } from '../config/constants.js';
import { triggerAutoCsvIfNeeded } from './dataShield.js';
import { inferCategoryFromText } from './expenses.js';
import { applyFilters, showToast } from '../ui/renderers.js';
import { isRecurringPaid, markDeleted, saveState, store } from '../state/store.js';
import { openSecureDialog } from '../core/security.js';
import {
  $,
  copyTextSafe,
  escapeHTML,
  evalMath,
  formatMoney,
  fromUSD,
  getCurrentYearMonth,
  getLocalISODate,
  makeId,
  nextOpTs,
  toUSD,
} from '../core/utils.js';
import {
  adjustWalletBalance,
  canonicalPaymentLabel,
  recordWalletTransfer,
  renderAccountBadgeHTML,
} from '../state/walletEngine.js';

let activePartialIouId = null;

/**
 * Exact integer minor-unit split so sum of all shares === total down to the exact cent/unit.
 */
function computeExactShares(totalActive, count, decimals) {
  const factor = Math.pow(10, decimals);
  const totalMinor = Math.round(totalActive * factor);
  const baseMinor = Math.floor(totalMinor / count);
  const remainder = totalMinor - baseMinor * count;
  // User takes baseMinor; first `remainder` friend shares absorb extra 1 minor unit so total matches exactly
  const shares = [];
  for (let i = 0; i < count; i++) {
    const minor = i === 0 ? baseMinor : baseMinor + (i <= remainder ? 1 : 0);
    shares.push(Number((minor / factor).toFixed(decimals)));
  }
  const myShare = shares[0];
  const friendShares = shares.slice(1);
  const totalOwed = Number(((totalMinor - baseMinor) / factor).toFixed(decimals));
  const roundedTotal = Number((totalMinor / factor).toFixed(decimals));
  return { roundedTotal, myShare, friendShares, totalOwed };
}

export function updateSplitPreview() {
  const total = evalMath($('splitTotal')?.value) || 0;
  const count = Math.min(30, Math.max(2, parseInt($('splitCount')?.value, 10) || 2));
  const payerMode = $('splitPayerMode')?.value === 'friend' ? 'friend' : 'me';
  const c = CURRENCIES[store.state.currency] || CURRENCIES.USD;
  const { myShare, totalOwed } = computeExactShares(total, count, c.decimals);

  if ($('splitMySharePreview')) $('splitMySharePreview').textContent = formatMoney(myShare);
  if ($('splitOwedPreview')) {
    $('splitOwedPreview').textContent = formatMoney(payerMode === 'friend' ? myShare : totalOwed);
  }
  if ($('splitOwedLabel')) {
    $('splitOwedLabel').textContent = payerMode === 'friend' ? 'You Owe Friend:' : 'Friends Owe:';
  }
  if ($('splitFriends')) {
    $('splitFriends').placeholder =
      payerMode === 'friend'
        ? 'Who paid? (e.g., Alex)'
        : "Friends' names separated by comma (e.g., Alex, Sam)";
  }
  const payWrap = $('splitPaymentWrap');
  if (payWrap) {
    payWrap.classList.toggle('opacity-50', payerMode === 'friend');
  }
}

export function handleSplitBill(event) {
  event.preventDefault();
  const desc = $('splitDesc').value.trim();
  const total = evalMath($('splitTotal').value);
  const count = Math.min(30, Math.max(2, parseInt($('splitCount').value, 10) || 2));
  const category = $('splitCategory').value;
  const payerMode = $('splitPayerMode')?.value === 'friend' ? 'friend' : 'me';
  const splitPayAccount = $('splitPayment') && $('splitPayment').value === 'bank' ? 'bank' : 'cash';
  const rawFriends = $('splitFriends').value.trim();

  if (!desc || isNaN(total) || total <= 0) {
    showToast('Enter a description and positive total bill amount.', 'warning');
    return;
  }

  const c = CURRENCIES[store.state.currency] || CURRENCIES.USD;
  const { roundedTotal, myShare, friendShares, totalOwed } = computeExactShares(total, count, c.decimals);
  if (roundedTotal <= 0 || myShare <= 0) {
    showToast(`Split amount is too small for ${store.state.currency} precision.`, 'warning');
    return;
  }

  const today = getLocalISODate();

  // Mode B: Friend Paid (I Owe My Share) — No immediate wallet deduction, no double counting!
  if (payerMode === 'friend') {
    const payerName = rawFriends.split(',')[0]?.trim() || 'Friend';
    const myShareUSD = toUSD(myShare);
    store.state.ious.unshift({
      id: makeId('IOU'),
      date: today,
      person: payerName,
      description: `${desc} (1/${count} share)`,
      category,
      baseUSD: myShareUSD,
      originalBaseUSD: myShareUSD,
      direction: 'i_owe',
      account: 'none',
      walletImpactOnCreate: false,
      settled: false,
      updatedAt: nextOpTs(),
    });

    $('splitDesc').value = '';
    $('splitTotal').value = '';
    $('splitFriends').value = '';
    updateSplitPreview();
    saveState();
    applyFilters();
    showToast(
      `Recorded that you owe ${payerName} ${formatMoney(myShare)} for "${desc}". Wallet updates when you settle.`,
      'success'
    );
    return;
  }

  // Mode A: I Paid (Friends Owe Me) — Deduct full bill, log my share, generate individual cent-balanced IOUs
  const splitPayLabel = canonicalPaymentLabel(splitPayAccount);
  const expId = makeId('EXP');
  const myShareUSD = toUSD(myShare);

  const parsedNames = rawFriends
    ? rawFriends
        .split(',')
        .map(n => n.trim())
        .filter(Boolean)
    : [];

  // Build individual per-friend IOUs if multiple friends or comma-separated names are provided
  const numFriends = count - 1;
  const friendRecords = [];
  let sumOwedUSD = 0;

  if (parsedNames.length > 0 && parsedNames.length <= numFriends) {
    // If user entered e.g. 2 names for 3-person split (2 friends), create 1 IOU per friend.
    // If user entered 1 group label (e.g. "Roommates") for 4-person split, keep 1 combined IOU unless multiple names given.
    if (parsedNames.length === 1 && numFriends > 1) {
      const owedUSD = toUSD(totalOwed);
      sumOwedUSD = owedUSD;
      friendRecords.push({
        id: makeId('IOU'),
        person: parsedNames[0],
        baseUSD: owedUSD,
      });
    } else {
      for (let i = 0; i < numFriends; i++) {
        const name = parsedNames[i] || `Friend ${i + 1}`;
        const shareUSD = toUSD(friendShares[i] || 0);
        if (shareUSD > 0) {
          sumOwedUSD += shareUSD;
          friendRecords.push({
            id: makeId('IOU'),
            person: name,
            baseUSD: shareUSD,
          });
        }
      }
    }
  } else if (parsedNames.length > numFriends) {
    // User typed more names than count-1: use the first `numFriends` names cleanly
    for (let i = 0; i < numFriends; i++) {
      const shareUSD = toUSD(friendShares[i] || 0);
      if (shareUSD > 0) {
        sumOwedUSD += shareUSD;
        friendRecords.push({
          id: makeId('IOU'),
          person: parsedNames[i],
          baseUSD: shareUSD,
        });
      }
    }
  } else {
    // Blank friends field -> create individual Friend 1..N entries if <= 4 friends, or grouped if large
    if (numFriends <= 4) {
      for (let i = 0; i < numFriends; i++) {
        const shareUSD = toUSD(friendShares[i] || 0);
        if (shareUSD > 0) {
          sumOwedUSD += shareUSD;
          friendRecords.push({
            id: makeId('IOU'),
            person: `Classmate ${i + 1}`,
            baseUSD: shareUSD,
          });
        }
      }
    } else {
      const owedUSD = toUSD(totalOwed);
      sumOwedUSD = owedUSD;
      friendRecords.push({
        id: makeId('IOU'),
        person: `${numFriends} Classmates`,
        baseUSD: owedUSD,
      });
    }
  }

  const exactTotalUSD = Number((myShareUSD + sumOwedUSD).toFixed(8));
  adjustWalletBalance(splitPayAccount, -exactTotalUSD, `Paid Split Bill: ${desc}`, 'expense');

  const iouIds = friendRecords.map(r => r.id);
  const friendNamesSummary = friendRecords.map(r => r.person).join(', ');

  store.state.expenses.unshift({
    id: expId,
    linkedIouId: iouIds.length === 1 ? iouIds[0] : undefined,
    linkedIouIds: iouIds,
    date: today,
    category,
    description: `${desc} (1/${count} Share)`,
    baseUSD: myShareUSD,
    payment: splitPayLabel,
    type: 'Optional',
    notes: `Split with ${friendNamesSummary}. Total Paid: ${formatMoney(roundedTotal)}`,
    updatedAt: nextOpTs(),
  });

  friendRecords.reverse().forEach(rec => {
    store.state.ious.unshift({
      id: rec.id,
      linkedExpenseId: expId,
      account: splitPayAccount,
      walletImpactOnCreate: true,
      date: today,
      person: rec.person,
      description: desc,
      category,
      baseUSD: rec.baseUSD,
      originalBaseUSD: rec.baseUSD,
      direction: 'owed_to_me',
      settled: false,
      updatedAt: nextOpTs(),
    });
  });

  $('splitDesc').value = '';
  $('splitTotal').value = '';
  $('splitFriends').value = '';
  updateSplitPreview();
  saveState();
  applyFilters();
  showToast(
    `Paid ${formatMoney(roundedTotal)} from ${splitPayAccount === 'cash' ? '💵 Cash' : '🏦 Bank'}: logged your share (${formatMoney(myShare)}) & ${friendRecords.length} IOU${friendRecords.length === 1 ? '' : 's'} (${formatMoney(totalOwed)})!`,
    'success'
  );
}

export function handleAddDirectIou(event) {
  event.preventDefault();
  const direction = $('iouDirection').value === 'i_owe' ? 'i_owe' : 'owed_to_me';
  const person = $('iouPerson').value.trim();
  const evaluated = evalMath($('iouAmount').value);
  const description = $('iouDesc').value.trim();
  const accChoice = $('iouAccount') ? $('iouAccount').value : 'record_only';
  if (!person || !description || isNaN(evaluated) || evaluated <= 0) return;

  const c = CURRENCIES[store.state.currency] || CURRENCIES.USD;
  const amt = Number(evaluated.toFixed(c.decimals));
  if (amt <= 0) return;
  const baseUSD = toUSD(amt);

  const hasImmediateWalletImpact = accChoice === 'cash' || accChoice === 'bank';
  const targetAcc = hasImmediateWalletImpact ? accChoice : 'none';

  if (hasImmediateWalletImpact) {
    if (direction === 'owed_to_me') {
      adjustWalletBalance(targetAcc, -baseUSD, `Lent to ${person}: ${description}`, 'expense');
    } else {
      adjustWalletBalance(targetAcc, baseUSD, `Borrowed from ${person}: ${description}`, 'inflow');
    }
  }

  store.state.ious.unshift({
    id: makeId('IOU'),
    date: getLocalISODate(),
    person,
    description,
    baseUSD,
    originalBaseUSD: baseUSD,
    direction,
    account: targetAcc,
    walletImpactOnCreate: hasImmediateWalletImpact,
    settled: false,
    updatedAt: nextOpTs(),
  });

  $('iouPerson').value = '';
  $('iouAmount').value = '';
  $('iouDesc').value = '';
  saveState();
  applyFilters();
  const impactNote = hasImmediateWalletImpact
    ? ` & updated ${targetAcc === 'cash' ? '💵 Wallet Cash' : '🏦 Bank'}`
    : '';
  showToast(
    `Added IOU (${direction === 'owed_to_me' ? `${person} owes you` : `You owe ${person}`} ${formatMoney(amt)})${impactNote}`,
    'success'
  );
}

/**
 * Fixed IOU Deletion:
 * Distinguishes forgiving/removing an unpaid split-bill IOU (NO phantom refund cash!)
 * from canceling an accidental entry (reverses the initial wallet balance impact).
 */
export async function deleteIou(id) {
  const idx = store.state.ious.findIndex(x => x.id === id);
  if (idx === -1) return;
  const item = store.state.ious[idx];
  const acc = item.account === 'cash' || item.account === 'bank' ? item.account : 'none';
  const hasWalletImpact = Boolean(
    (item.walletImpactOnCreate || (item.linkedExpenseId && item.walletImpactOnCreate !== false)) &&
      acc !== 'none'
  );

  let shouldReverseWallet = false;
  if (hasWalletImpact) {
    const amtText = formatMoney(fromUSD(item.baseUSD));
    const res = await openSecureDialog({
      title: `Remove IOU for ${item.person}?`,
      subtitle:
        item.direction === 'owed_to_me'
          ? `This ${amtText} IOU came out of your ${acc === 'cash' ? 'Wallet Cash' : 'Bank'} when created. Choose "Forgive / Write Off" to keep your real balance as-is, or "Cancel Mistake" to refund ${amtText} back.`
          : `This ${amtText} borrowed IOU was added to your ${acc === 'cash' ? 'Wallet Cash' : 'Bank'}. Choose "Remove Only" to keep your balance as-is, or "Cancel Mistake" to reverse it.`,
      mode: 'confirm',
      confirmLabel: item.direction === 'owed_to_me' ? 'Forgive (Keep Balance)' : 'Remove Only',
      secondaryActionLabel: 'Cancel Mistake & Reverse Wallet',
    });
    if (!res || !res.confirmed) return;
    shouldReverseWallet = res.action === 'secondary';
  }

  // Re-find index in case state changed while dialog was open
  const freshIdx = store.state.ious.findIndex(x => x.id === id);
  if (freshIdx === -1) return;
  const freshItem = store.state.ious[freshIdx];

  if (shouldReverseWallet && hasWalletImpact) {
    const reverseDelta = freshItem.direction === 'owed_to_me' ? freshItem.baseUSD : -freshItem.baseUSD;
    adjustWalletBalance(acc, reverseDelta, `Canceled IOU: ${freshItem.person}`, 'refund');
  } else if (hasWalletImpact) {
    // Forgiving an out-of-pocket debt: record external adjustment so ledger reconciliation matches reality
    if (freshItem.direction === 'owed_to_me') {
      recordWalletTransfer(acc, 'external', freshItem.baseUSD, `Forgiven IOU: ${freshItem.person}`);
    } else {
      recordWalletTransfer('external', acc, freshItem.baseUSD, `Forgiven Debt: ${freshItem.person}`);
    }
  }

  if (freshItem.linkedExpenseId) {
    const linkedExp = store.state.expenses.find(e => e.id === freshItem.linkedExpenseId);
    if (linkedExp) {
      if (linkedExp.linkedIouId === id) delete linkedExp.linkedIouId;
      if (Array.isArray(linkedExp.linkedIouIds)) {
        linkedExp.linkedIouIds = linkedExp.linkedIouIds.filter(lid => lid !== id);
      }
      linkedExp.updatedAt = nextOpTs();
    }
  }

  markDeleted(id);
  store.state.ious.splice(freshIdx, 1);
  saveState();
  applyFilters();
  showToast(
    shouldReverseWallet
      ? `Canceled IOU for ${freshItem.person} & reversed wallet balance.`
      : `Removed IOU for ${freshItem.person} (wallet balance kept unchanged).`,
    'info'
  );
}

/**
 * Open the Partial IOU Settlement modal.
 */
export function openPartialIouModal(id) {
  const item = store.state.ious.find(x => x.id === id);
  if (!item) return;
  activePartialIouId = id;
  const remAmt = fromUSD(item.baseUSD);
  if ($('partialIouTitle')) {
    $('partialIouTitle').textContent =
      item.direction === 'i_owe'
        ? `Pay Part of What You Owe ${item.person}`
        : `Record Partial Payment from ${item.person}`;
  }
  if ($('partialIouRemaining')) {
    $('partialIouRemaining').textContent = formatMoney(remAmt);
  }
  if ($('partialIouAmount')) {
    $('partialIouAmount').value = '';
    $('partialIouAmount').placeholder = `Up to ${remAmt}`;
  }
  if ($('partialIouAccount')) {
    $('partialIouAccount').value = item.account === 'bank' ? 'bank' : 'cash';
  }
  $('partialIouModal')?.classList.remove('hidden');
  setTimeout(() => $('partialIouAmount')?.focus(), 50);
}

export function closePartialIouModal() {
  activePartialIouId = null;
  $('partialIouModal')?.classList.add('hidden');
}

export function handlePartialIouSubmit(event) {
  event.preventDefault();
  if (!activePartialIouId) return;
  const amt = evalMath($('partialIouAmount')?.value);
  const acc = $('partialIouAccount')?.value === 'bank' ? 'bank' : 'cash';
  if (isNaN(amt) || amt <= 0) {
    showToast('Enter a valid positive partial payment amount.', 'warning');
    return;
  }
  const id = activePartialIouId;
  closePartialIouModal();
  settleIou(id, acc, amt);
}

/**
 * Full or Partial IOU Settlement:
 * - Accurate Cash/Bank balance update
 * - Never fakes "Part-Time / Tutoring" income when a friend reimburses you!
 * - Uses accurate expense category when settling a Friend-Paid / record-only `i_owe` debt.
 */
export function settleIou(id, chosenAccOverride = null, partialAmountActive = null) {
  const idx = store.state.ious.findIndex(x => x.id === id);
  if (idx === -1) return;
  const item = store.state.ious[idx];
  const fullAmtActive = fromUSD(item.baseUSD);
  const c = CURRENCIES[store.state.currency] || CURRENCIES.USD;

  let settleAmtActive = fullAmtActive;
  let isPartial = false;

  if (partialAmountActive !== null && partialAmountActive !== undefined) {
    const roundedPartial = Number(Number(partialAmountActive).toFixed(c.decimals));
    if (isNaN(roundedPartial) || roundedPartial <= 0) {
      showToast('Enter a valid positive settlement amount.', 'warning');
      return;
    }
    if (roundedPartial < fullAmtActive - Math.pow(10, -(c.decimals + 1))) {
      settleAmtActive = roundedPartial;
      isPartial = true;
    }
  }

  const settleUSD = isPartial ? Math.min(item.baseUSD, toUSD(settleAmtActive)) : item.baseUSD;
  const origAcc = item.account === 'cash' || item.account === 'bank' ? item.account : 'none';
  const targetAcc =
    chosenAccOverride === 'cash' || chosenAccOverride === 'bank'
      ? chosenAccOverride
      : origAcc !== 'none'
        ? origAcc
        : store.magicPayMode === 'bank'
          ? 'bank'
          : 'cash';
  const targetAccLabel = canonicalPaymentLabel(targetAcc);
  const targetAccShort = targetAcc === 'bank' ? '🏦 Bank / QR' : '💵 Wallet Cash';
  const hadOutOfPocketImpact = Boolean(
    (item.walletImpactOnCreate || (item.linkedExpenseId && item.walletImpactOnCreate !== false)) &&
      origAcc !== 'none'
  );

  if (item.direction === 'i_owe') {
    adjustWalletBalance(
      targetAcc,
      -settleUSD,
      `${isPartial ? 'Partial ' : ''}Paid IOU to ${item.person}`,
      'expense'
    );
    if (!hadOutOfPocketImpact) {
      store.state.expenses.unshift({
        id: makeId('EXP'),
        date: getLocalISODate(),
        category: item.category || inferCategoryFromText(item.description).cat,
        description: `${isPartial ? 'Partial ' : ''}Settled IOU to ${item.person}: ${item.description}`,
        baseUSD: settleUSD,
        payment: targetAccLabel,
        type: 'Essential',
        notes: isPartial ? 'Partial payment from IOU Ledger' : 'Settled from IOU Ledger',
        updatedAt: nextOpTs(),
      });
    } else if (targetAcc !== origAcc) {
      recordWalletTransfer(targetAcc, origAcc, settleUSD, `Repaid ${item.person} across accounts`);
    }
  } else {
    // Friend is paying you back: credit Cash/Bank, NEVER inflate Part-Time/Tutoring income!
    adjustWalletBalance(
      targetAcc,
      settleUSD,
      `${isPartial ? 'Partial ' : ''}IOU Repaid by ${item.person}`,
      'inflow'
    );
    if (!hadOutOfPocketImpact) {
      // Record-only reimbursement tracked as clean non-income inflow for ledger reconciliation
      recordWalletTransfer(
        'external',
        targetAcc,
        settleUSD,
        `${isPartial ? 'Partial ' : ''}IOU Repaid by ${item.person}: ${item.description}`
      );
    } else if (targetAcc !== origAcc) {
      recordWalletTransfer(
        origAcc,
        targetAcc,
        settleUSD,
        `IOU Repaid by ${item.person} (${origAcc} → ${targetAcc})`
      );
    }
  }

  if (isPartial) {
    item.baseUSD = Number(Math.max(0, item.baseUSD - settleUSD).toFixed(8));
    item.paidSoFarUSD = Number(((item.paidSoFarUSD || 0) + settleUSD).toFixed(8));
    item.updatedAt = nextOpTs();
    saveState();
    applyFilters();
    showToast(
      item.direction === 'i_owe'
        ? `Paid ${formatMoney(settleAmtActive)} to ${item.person} from ${targetAccShort}. Remaining: ${formatMoney(fromUSD(item.baseUSD))}.`
        : `Received ${formatMoney(settleAmtActive)} from ${item.person} into ${targetAccShort}. Remaining: ${formatMoney(fromUSD(item.baseUSD))}.`,
      'success'
    );
    return;
  }

  // Full settlement: unlink from parent expense if applicable and remove IOU
  if (item.linkedExpenseId) {
    const linkedExp = store.state.expenses.find(e => e.id === item.linkedExpenseId);
    if (linkedExp) {
      if (linkedExp.linkedIouId === id) delete linkedExp.linkedIouId;
      if (Array.isArray(linkedExp.linkedIouIds)) {
        linkedExp.linkedIouIds = linkedExp.linkedIouIds.filter(lid => lid !== id);
      }
      linkedExp.updatedAt = nextOpTs();
    }
  }

  markDeleted(id);
  store.state.ious.splice(idx, 1);
  saveState();
  applyFilters();
  showToast(
    item.direction === 'i_owe'
      ? `Paid ${item.person} ${formatMoney(settleAmtActive)} from ${targetAccShort}!`
      : `Received ${formatMoney(settleAmtActive)} from ${item.person} into ${targetAccShort}!`,
    'success'
  );
}

export function handleAddRecurring(event) {
  event.preventDefault();
  const title = $('recTitle').value.trim();
  const amount = evalMath($('recAmount').value);
  const dueDay = Math.min(31, Math.max(1, parseInt($('recDueDay').value, 10) || 5));
  const account = $('recAccount') && $('recAccount').value === 'cash' ? 'cash' : 'bank';
  const category = $('recCategory').value;
  if (!title || isNaN(amount) || amount <= 0) return;

  store.state.recurring.unshift({
    id: makeId('REC'),
    title,
    category,
    account,
    baseUSD: toUSD(amount),
    dueDay,
    paidMonths: [],
    lastLoggedMonth: '',
    updatedAt: nextOpTs(),
  });

  $('recTitle').value = '';
  $('recAmount').value = '';
  saveState();
  applyFilters();
  showToast(
    `Added recurring bill: ${title} (Due Day ${dueDay}, ${account === 'cash' ? '💵 Cash' : '🏦 Bank'})`,
    'success'
  );
}

export function switchRecurringAccount(id) {
  const rec = store.state.recurring.find(r => r.id === id);
  if (!rec) return;
  rec.account = rec.account === 'cash' ? 'bank' : 'cash';
  rec.updatedAt = nextOpTs();
  saveState();
  applyFilters();
  showToast(
    `Switched "${rec.title}" default account to ${rec.account === 'cash' ? '💵 Wallet Cash' : '🏦 Bank / QR'}.`,
    'info'
  );
}

export function logRecurringThisMonth(id, targetMonth = null, targetDate = null) {
  const rec = store.state.recurring.find(r => r.id === id);
  if (!rec) return;
  const currentMonth = targetMonth || getCurrentYearMonth();
  if (isRecurringPaid(rec, currentMonth)) {
    showToast(`${rec.title} is already logged as paid for ${currentMonth}.`, 'info');
    return;
  }
  const logDate = targetDate || getLocalISODate();
  if (!Array.isArray(rec.paidMonths)) rec.paidMonths = [];
  rec.paidMonths.push(currentMonth);
  rec.lastLoggedMonth = currentMonth;
  rec.updatedAt = nextOpTs();

  const payAcc = rec.account === 'cash' ? 'cash' : 'bank';
  const payLabel = canonicalPaymentLabel(payAcc);
  adjustWalletBalance(payAcc, -rec.baseUSD, `Recurring: ${rec.title}`, 'expense');

  store.state.expenses.unshift({
    id: makeId('EXP'),
    linkedRecurringId: rec.id,
    linkedRecurringMonth: currentMonth,
    date: logDate,
    category: rec.category,
    description: rec.title,
    baseUSD: rec.baseUSD,
    payment: payLabel,
    type: 'Recurring',
    notes: `Monthly recurring (${currentMonth})`,
    updatedAt: nextOpTs(),
  });

  saveState();
  applyFilters();
  triggerAutoCsvIfNeeded();
  showToast(
    `Logged ${rec.title} (${formatMoney(fromUSD(rec.baseUSD))}) from ${payAcc === 'cash' ? '💵 Wallet Cash' : '🏦 Bank / QR'}!`,
    'success'
  );
}

export function deleteRecurring(id) {
  markDeleted(id);
  store.state.recurring = store.state.recurring.filter(r => r.id !== id);
  saveState();
  applyFilters();
}

export function handleAddIncome(event) {
  event.preventDefault();
  const title = $('incTitle').value.trim();
  const evaluated = evalMath($('incAmount').value);
  const source = $('incCategory').value;
  const account = $('incAccount') && $('incAccount').value === 'bank' ? 'bank' : 'cash';
  if (!title || isNaN(evaluated) || evaluated <= 0) return;

  const c = CURRENCIES[store.state.currency] || CURRENCIES.USD;
  const amount = Number(evaluated.toFixed(c.decimals));
  if (amount <= 0) return;

  const baseUSD = toUSD(amount);
  adjustWalletBalance(account, baseUSD, `Inflow: ${title}`, 'inflow');

  store.state.incomes.unshift({
    id: makeId('INC'),
    date: getLocalISODate(),
    title,
    source,
    account,
    baseUSD,
    updatedAt: nextOpTs(),
  });

  $('incTitle').value = '';
  $('incAmount').value = '';
  saveState();
  applyFilters();
  showToast(`Added ${formatMoney(amount)} to ${account === 'cash' ? '💵 Wallet Cash' : '🏦 Bank / QR'}!`, 'success');
}

export function switchIncomeAccount(id) {
  const inc = store.state.incomes.find(i => i.id === id);
  if (!inc) return;
  const prevAcc = inc.account === 'cash' ? 'cash' : 'bank';
  const nextAcc = prevAcc === 'cash' ? 'bank' : 'cash';

  adjustWalletBalance(prevAcc, -inc.baseUSD, null);
  adjustWalletBalance(nextAcc, inc.baseUSD, `Switched Inflow Account: ${inc.title}`, 'inflow');

  inc.account = nextAcc;
  inc.updatedAt = nextOpTs();
  saveState();
  applyFilters();
  showToast(
    `Moved inflow "${inc.title}" (${formatMoney(fromUSD(inc.baseUSD))}) to ${nextAcc === 'cash' ? '💵 Wallet Cash' : '🏦 Bank / QR'}!`,
    'info'
  );
}

export function deleteIncome(id) {
  const target = store.state.incomes.find(i => i.id === id);
  if (target) {
    adjustWalletBalance(target.account || 'bank', -target.baseUSD, `Removed Inflow: ${target.title}`, 'expense');
  }
  markDeleted(id);
  store.state.incomes = store.state.incomes.filter(i => i.id !== id);
  saveState();
  applyFilters();
}

export function handleAddGoal(event) {
  event.preventDefault();
  const title = $('goalTitle').value.trim();
  const target = evalMath($('goalTarget').value);
  if (!title || isNaN(target) || target <= 0) return;

  store.state.goals.push({
    id: makeId('GOAL'),
    title,
    targetUSD: toUSD(target),
    savedUSD: 0,
    updatedAt: nextOpTs(),
  });

  $('goalTitle').value = '';
  $('goalTarget').value = '';
  saveState();
  applyFilters();
  showToast(`Added savings goal: ${title}`, 'success');
}

export function boostGoal(id, deltaUSD = 10) {
  const g = store.state.goals.find(x => x.id === id);
  if (!g) return;
  const prev = g.savedUSD;
  const next = Math.max(0, Math.min(g.targetUSD, Number((prev + deltaUSD).toFixed(8))));
  if (Math.abs(next - prev) < 0.0001) {
    showToast(deltaUSD < 0 ? `${g.title} is already at 0.` : `${g.title} is already 100% funded!`, 'info');
    return;
  }
  g.savedUSD = next;
  g.updatedAt = nextOpTs();
  saveState();
  applyFilters();
  const sign = deltaUSD >= 0 ? '+' : '-';
  showToast(`Updated ${g.title} (${sign}${formatMoney(fromUSD(Math.abs(deltaUSD)))})!`, 'success');
}

export function copyIouReminder(id) {
  const item = store.state.ious.find(x => x.id === id);
  if (!item) return;
  const amtStr = formatMoney(fromUSD(item.baseUSD));
  const msg =
    item.direction === 'i_owe'
      ? `Hi ${item.person}! Just noting I owe you ${amtStr} for ${item.description} (${item.date}). Let me know your preferred transfer details or I can pay you in cash on campus!`
      : `Hi ${item.person}! Friendly reminder about ${amtStr} for ${item.description} (${item.date}). Feel free to settle via bank transfer or cash whenever convenient. Thanks!`;
  copyTextSafe(msg);
  showToast(`Copied payment reminder for ${item.person}!`, 'success');
}

export function runAffordabilityCheck(rawVal) {
  const badge = $('affordVerdictBadge');
  const details = $('affordSimDetails');
  if (!badge || !details) return;

  const evaluated = evalMath(rawVal);
  if (isNaN(evaluated) || evaluated <= 0) {
    badge.textContent = 'Enter Price';
    badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700';
    details.classList.add('hidden');
    return;
  }

  const price = evaluated;
  const totalLiquid = fromUSD((store.state.wallet?.cashBaseUSD || 0) + (store.state.wallet?.bankBaseUSD || 0));
  const monthlyBudget = fromUSD(store.state.budgets.monthlyTotalUSD);
  const currentYM = getCurrentYearMonth();

  let monthLivingSpent = 0;
  store.state.expenses.forEach(e => {
    if (String(e.date || '').startsWith(currentYM) && e.category !== 'Tuition & Academic Fees') {
      monthLivingSpent += fromUSD(e.baseUSD);
    }
  });

  let unpaidBillsTotal = 0;
  (store.state.recurring || []).forEach(r => {
    if (!isRecurringPaid(r, currentYM)) unpaidBillsTotal += fromUSD(r.baseUSD);
  });

  const budgetLeftBefore = monthlyBudget - monthLivingSpent;
  const budgetLeftAfter = budgetLeftBefore - price;
  const liquidAfterBillsAndItem = totalLiquid - unpaidBillsTotal - price;

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysRemaining = Math.max(1, daysInMonth - now.getDate() + 1);
  const newDailySafe = Math.max(0, budgetLeftAfter) / daysRemaining;

  let verdict = '✓ Safe to Buy';
  let badgeCls = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
  if (liquidAfterBillsAndItem < 0 || budgetLeftAfter < 0) {
    verdict = '⚠️ Overstretches Budget';
    badgeCls = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40';
  } else if (price > budgetLeftBefore * 0.35) {
    verdict = '⚡ High Impact — Wait 48h';
    badgeCls = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40';
  }

  badge.textContent = verdict;
  badge.className = badgeCls;
  details.classList.remove('hidden');
  details.innerHTML = `
    <div class="flex justify-between">
      <span class="text-slate-400">Budget Left After Purchase:</span>
      <strong class="font-mono ${budgetLeftAfter >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${(budgetLeftAfter >= 0 ? '' : '-') + formatMoney(Math.abs(budgetLeftAfter))}</strong>
    </div>
    <div class="flex justify-between">
      <span class="text-slate-400">Liquid After Unpaid Bills (${formatMoney(unpaidBillsTotal)}):</span>
      <strong class="font-mono ${liquidAfterBillsAndItem >= 0 ? 'text-sky-300' : 'text-rose-400'}">${(liquidAfterBillsAndItem >= 0 ? '' : '-') + formatMoney(Math.abs(liquidAfterBillsAndItem))}</strong>
    </div>
    <div class="flex justify-between pt-1 border-t border-slate-800">
      <span class="text-slate-400">New Daily Safe Pocket:</span>
      <strong class="font-mono text-white">${formatMoney(newDailySafe)} / day</strong>
    </div>
  `;
}

export function deleteGoal(id) {
  markDeleted(id);
  store.state.goals = store.state.goals.filter(x => x.id !== id);
  saveState();
  applyFilters();
}

export function renderStudentHub() {
  // 1. Bidirectional IOUs (with Partial Settlement + Cash/Bank Settle + Safe Delete)
  let owedToMe = 0;
  let iOwe = 0;
  store.state.ious.forEach(item => {
    const amt = fromUSD(item.baseUSD);
    if (item.direction === 'i_owe') iOwe += amt;
    else owedToMe += amt;
  });
  $('totalOwedToMeEl').textContent = formatMoney(owedToMe);
  $('totalIOweEl').textContent = formatMoney(iOwe);

  const navIouBadge = $('navIouBadge');
  const mobIouBadge = $('mobIouBadge');
  if (store.state.ious.length > 0) {
    navIouBadge.textContent = store.state.ious.length;
    navIouBadge.classList.remove('hidden');
    mobIouBadge.textContent = store.state.ious.length;
    mobIouBadge.classList.remove('hidden');
  } else {
    navIouBadge.classList.add('hidden');
    mobIouBadge.classList.add('hidden');
  }

  const iouContainer = $('iouListContainer');
  if (store.state.ious.length === 0) {
    iouContainer.innerHTML = `<p class="text-xs text-slate-500 py-3 text-center">No active IOUs.</p>`;
  } else {
    iouContainer.innerHTML = store.state.ious
      .map(item => {
        const isIOwe = item.direction === 'i_owe';
        const amt = fromUSD(item.baseUSD);
        const paidSoFar = item.paidSoFarUSD ? fromUSD(item.paidSoFarUSD) : 0;
        const partialNote = paidSoFar > 0 ? ` • Paid ${formatMoney(paidSoFar)}` : '';
        return `
          <div class="p-2.5 rounded-xl bg-slate-900/90 border ${isIOwe ? 'border-rose-500/30' : 'border-slate-800'} flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded ${isIOwe ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'} shrink-0">${isIOwe ? 'I Owe' : 'Owes Me'}</span>
                  <p class="text-xs font-semibold text-white truncate">${escapeHTML(item.person)}</p>
                </div>
                <p class="text-[10px] text-slate-400 truncate mt-0.5">${escapeHTML(item.description)} • ${escapeHTML(item.date)}${escapeHTML(partialNote)}</p>
              </div>
              <span class="font-mono text-xs font-bold ${isIOwe ? 'text-rose-400' : 'text-amber-400'} shrink-0">${formatMoney(amt)}</span>
            </div>
            <div class="flex flex-wrap items-center justify-end gap-1.5 pt-1.5 border-t border-slate-800/80">
              <button type="button" data-action="copyIou" data-id="${escapeHTML(item.id)}" class="usp-btn px-2 py-1 rounded-lg bg-slate-800 hover:bg-sky-500/20 text-sky-300 border border-slate-700 text-[10px]" data-help="Copy a polite payment reminder message to your clipboard">
                <i class="ph-bold ph-chat-circle-text"></i><span>Remind</span>
              </button>
              <button type="button" data-action="partialIou" data-id="${escapeHTML(item.id)}" class="usp-btn px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-[10px]" data-help="Record a partial repayment and keep the remaining balance open">
                <span>Partial</span>
              </button>
              <button type="button" data-action="settleIouCash" data-id="${escapeHTML(item.id)}" class="usp-btn px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono" data-help="Settle this IOU in full using your Physical Wallet Cash">
                💵 Cash
              </button>
              <button type="button" data-action="settleIouBank" data-id="${escapeHTML(item.id)}" class="usp-btn px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-300 border border-sky-500/30 text-[10px] font-mono" data-help="Settle this IOU in full using your Bank / QR account">
                🏦 Bank
              </button>
              <button type="button" data-action="deleteIou" data-id="${escapeHTML(item.id)}" class="usp-btn px-2 py-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 text-[11px]" data-help="Forgive or cancel this IOU (asks before changing wallet balance)">
                <i class="ph-bold ph-trash"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // 2. Recurring Monthly Bills with Due Day & Account Switcher
  const recContainer = $('recurringListContainer');
  const totalRec = store.state.recurring.reduce((sum, r) => sum + fromUSD(r.baseUSD), 0);
  $('recurringMonthlyTotal').textContent = `${formatMoney(totalRec)}/mo`;
  const currentMonth = getCurrentYearMonth();
  const todayDay = new Date().getDate();

  if (store.state.recurring.length === 0) {
    recContainer.innerHTML = `<p class="text-xs text-slate-500 py-3 text-center">No recurring bills added yet.</p>`;
  } else {
    recContainer.innerHTML = store.state.recurring
      .map(rec => {
        const amt = fromUSD(rec.baseUSD);
        const isPaidThisMonth = isRecurringPaid(rec, currentMonth);
        const dueDay = rec.dueDay || 5;
        const isDueSoon = !isPaidThisMonth && dueDay >= todayDay && dueDay - todayDay <= 5;
        const isCash = rec.account === 'cash';

        const accPill = `<button type="button" data-action="switchRecAccount" data-id="${escapeHTML(rec.id)}" class="text-[9px] font-mono px-1.5 py-0.5 rounded border ${isCash ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-sky-500/15 text-sky-300 border-sky-500/30'} shrink-0" data-help="Switch this recurring bill between Wallet Cash and Bank / QR">${isCash ? '💵 Cash' : '🏦 Bank'}</button>`;

        const actionBtn = isPaidThisMonth
          ? `<span class="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-semibold">✓ Paid</span>`
          : `<button type="button" data-action="logRecurring" data-id="${escapeHTML(rec.id)}" class="usp-btn px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 text-[10px]" data-help="Log this recurring bill as paid for the current month and deduct from wallet">Log</button>`;

        return `
          <div class="p-2.5 rounded-xl bg-slate-900/90 border ${isDueSoon ? 'border-amber-500/40' : 'border-slate-800'} flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <p class="text-xs font-semibold text-white truncate">${escapeHTML(rec.title)}</p>
                <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 shrink-0">Day ${dueDay}</span>
                ${accPill}
              </div>
              <p class="text-[10px] text-slate-400 truncate mt-0.5">${escapeHTML(rec.category)}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="font-mono text-xs font-bold text-indigo-300">${formatMoney(amt)}</span>
              ${actionBtn}
              <button type="button" data-action="deleteRecurring" data-id="${escapeHTML(rec.id)}" class="p-1.5 rounded-lg text-slate-500 hover:text-rose-400" data-help="Delete this recurring bill">
                <i class="ph-bold ph-trash text-xs"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // 3. Incomes
  const incContainer = $('incomeListContainer');
  const totalInc = store.state.incomes.reduce((sum, x) => sum + fromUSD(x.baseUSD), 0);
  $('plannerIncomeTotal').textContent = formatMoney(totalInc);
  if (store.state.incomes.length === 0) {
    incContainer.innerHTML = `<p class="text-xs text-slate-500 py-2 text-center">No inflows logged yet.</p>`;
  } else {
    incContainer.innerHTML = store.state.incomes
      .map(inc => {
        const isCash = (inc.account || 'bank') === 'cash';
        const accBtn = renderAccountBadgeHTML(isCash ? 'cash' : 'bank', inc.id, 'switchIncAccount');
        return `
          <div class="p-2 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <p class="text-xs font-semibold text-white truncate">${escapeHTML(inc.title)}</p>
                ${accBtn}
              </div>
              <p class="text-[10px] text-slate-400 truncate mt-0.5">${escapeHTML(inc.source)} • ${escapeHTML(inc.date)}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="font-mono text-xs font-bold text-emerald-400">+${formatMoney(fromUSD(inc.baseUSD))}</span>
              <button type="button" data-action="deleteIncome" data-id="${escapeHTML(inc.id)}" class="p-1.5 rounded-lg text-slate-500 hover:text-rose-400" data-help="Delete this income entry and reverse it from wallet">
                <i class="ph-bold ph-trash text-xs"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // 4. Savings Goals
  const goalsContainer = $('goalsListContainer');
  if (store.state.goals.length === 0) {
    goalsContainer.innerHTML = `<p class="text-xs text-slate-500 py-2 text-center">Add a campus goal above!</p>`;
  } else {
    const stepAmt = fromUSD(10);
    goalsContainer.innerHTML = store.state.goals
      .map(g => {
        const savedAmt = fromUSD(g.savedUSD);
        const targetAmt = fromUSD(g.targetUSD);
        const pct = Math.min(100, Math.round((savedAmt / Math.max(1, targetAmt)) * 100));
        return `
          <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5">
            <div class="flex items-center justify-between gap-1">
              <span class="text-xs font-semibold text-white truncate">${escapeHTML(g.title)}</span>
              <button type="button" data-action="deleteGoal" data-id="${escapeHTML(g.id)}" class="p-1 text-slate-500 hover:text-rose-400" data-help="Remove this savings goal"><i class="ph-bold ph-x text-xs"></i></button>
            </div>
            <div class="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div class="bg-gradient-to-r from-purple-500 to-sky-400 h-full rounded-full transition-all duration-300" style="width:${pct}%"></div>
            </div>
            <div class="flex items-center justify-between text-[10px]">
              <span class="font-mono text-slate-300">${formatMoney(savedAmt)} / ${formatMoney(targetAmt)} (${pct}%)</span>
              <div class="flex items-center gap-1">
                <button type="button" data-action="boostGoal" data-id="${escapeHTML(g.id)}" data-delta="-10" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono transition" data-help="Decrease saved progress toward this goal">-</button>
                <button type="button" data-action="boostGoal" data-id="${escapeHTML(g.id)}" data-delta="10" class="px-2 py-0.5 rounded bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/30 font-semibold transition" data-help="Add saved progress toward this goal">
                  +${formatMoney(stepAmt)}
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }
}
