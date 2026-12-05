/**
 * Interactive Calendar, Chart.js Visualizations, 14-Day Pulse & Category Audit Table
 * @module src/js/features/analytics.js
 */

import { CURRENCIES, UNIVERSITY_CATEGORIES } from '../config/constants.js';
import { isDateInActiveTimeFilter } from './dashboard.js';
import { triggerAutoCsvIfNeeded } from './dataShield.js';
import { applyFilters, showToast, switchTab } from '../ui/renderers.js';
import { isRecurringPaid, saveState, store } from '../state/store.js';
import {
  $,
  daysAgoDate,
  escapeHTML,
  evalMath,
  formatMoney,
  fromUSD,
  getLocalISODate,
  makeId,
  nextOpTs,
  toUSD,
} from '../core/utils.js';
import { adjustWalletBalance, canonicalPaymentLabel, getWalletAccountForPayment, renderAccountBadgeHTML } from '../state/walletEngine.js';

let ChartLib = null;
let chartLoadPromise = null;

function loadChartJS() {
  if (ChartLib) return Promise.resolve(ChartLib);
  if (typeof window !== 'undefined' && window.Chart) {
    ChartLib = window.Chart;
    return Promise.resolve(ChartLib);
  }
  if (!chartLoadPromise) {
    chartLoadPromise = import('chart.js/auto')
      .then(mod => {
        ChartLib = mod.default || mod.Chart || mod;
        return ChartLib;
      })
      .catch(err => {
        chartLoadPromise = null;
        console.error('Failed to load Chart.js:', err);
        return null;
      });
  }
  return chartLoadPromise;
}

function getMobileFastChartPerf() {
  const isCompact = window.innerWidth <= 768;
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    animation: isCompact || reducedMotion ? false : { duration: 240 },
    devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
  };
}

let trendGrouping = 'weekly';

let doughnutChartInstance = null;

let trendChartInstance = null;

let budgetChartInstance = null;

export function renderAnalyticsTab() {
  const excludeFixed = $('excludeFixedToggle').checked;
  renderInteractiveCalendar(excludeFixed);
  renderSpendPulseStrip(excludeFixed);
  renderCategoryBreakdownTable(store.periodCategoryTotals, store.periodCategoryCounts);

  // Lazy-load Chart.js only when Analytics tab is opened so initial app load stays ultra-fast
  if (ChartLib) {
    renderDoughnutChart(store.periodCategoryTotals, excludeFixed);
    renderTrendChart(excludeFixed);
    renderBudgetComparisonChart(store.latestCategoryTotals);
  } else {
    loadChartJS().then(lib => {
      if (!lib || store.activeTab !== 'analytics') return;
      const latestExclude = $('excludeFixedToggle') ? $('excludeFixedToggle').checked : excludeFixed;
      renderDoughnutChart(store.periodCategoryTotals, latestExclude);
      renderTrendChart(latestExclude);
      renderBudgetComparisonChart(store.latestCategoryTotals);
    });
  }
}

export function openCalendarOnDate(isoDateStr) {
if (isoDateStr && /^\d{4}-\d{2}-\d{2}$/.test(isoDateStr)) {
store.selectedCalendarDate = isoDateStr;
const parts = isoDateStr.split('-');
store.calendarViewYear = parseInt(parts[0], 10);
store.calendarViewMonth = parseInt(parts[1], 10) - 1;
}
switchTab('analytics');
}

export function changeCalendarMonth(delta) {
store.calendarViewMonth += delta;
if (store.calendarViewMonth < 0) {
store.calendarViewMonth = 11;
store.calendarViewYear--;
} else if (store.calendarViewMonth > 11) {
store.calendarViewMonth = 0;
store.calendarViewYear++;
}
const firstOfNewMonth = `${store.calendarViewYear}-${String(store.calendarViewMonth + 1).padStart(2, '0')}-01`;
const todayStr = getLocalISODate();
if (todayStr.startsWith(`${store.calendarViewYear}-${String(store.calendarViewMonth + 1).padStart(2, '0')}`)) {
store.selectedCalendarDate = todayStr;
} else {
store.selectedCalendarDate = firstOfNewMonth;
}
renderInteractiveCalendar($('excludeFixedToggle').checked);
}

export function jumpCalendarToToday() {
const now = new Date();
store.calendarViewYear = now.getFullYear();
store.calendarViewMonth = now.getMonth();
store.selectedCalendarDate = getLocalISODate(now);
renderInteractiveCalendar($('excludeFixedToggle').checked);
}

export function selectCalendarDay(isoDateStr) {
store.selectedCalendarDate = isoDateStr;
renderInteractiveCalendar($('excludeFixedToggle').checked);
}

export function renderInteractiveCalendar(excludeFixed = true) {
const grid = $('calendarDaysGrid');
const titleEl = $('calendarMonthTitle');
if (!grid || !titleEl) return;

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
titleEl.textContent = `${monthNames[store.calendarViewMonth]} ${store.calendarViewYear}`;

const ymPrefix = `${store.calendarViewYear}-${String(store.calendarViewMonth + 1).padStart(2, '0')}`;
const daysInMonth = new Date(store.calendarViewYear, store.calendarViewMonth + 1, 0).getDate();
const firstWeekday = new Date(store.calendarViewYear, store.calendarViewMonth, 1).getDay();
const todayStr = getLocalISODate();

const monthlyBudget = fromUSD(store.state.budgets.monthlyTotalUSD);
const dailySafeCap = monthlyBudget / Math.max(1, daysInMonth);

const daySpendMap = {};
const dayItemsMap = {};
for (let d = 1; d <= daysInMonth; d++) {
const dKey = `${ymPrefix}-${String(d).padStart(2, '0')}`;
daySpendMap[dKey] = 0;
dayItemsMap[dKey] = [];
}

store.state.expenses.forEach(e => {
if (!e.date || !e.date.startsWith(ymPrefix)) return;
if (dayItemsMap[e.date]) dayItemsMap[e.date].push(e);
const catObj = UNIVERSITY_CATEGORIES.find(c => c.id === e.category);
if (excludeFixed && catObj && catObj.isFixed) return;
if (daySpendMap[e.date] !== undefined) {
daySpendMap[e.date] += fromUSD(e.baseUSD);
}
});

const dueDaysMap = {};
(store.state.recurring || []).forEach(r => {
const d = Math.min(daysInMonth, Math.max(1, r.dueDay || 5));
if (!dueDaysMap[d]) dueDaysMap[d] = [];
dueDaysMap[d].push(r);
});

let monthTotal = 0;
let zeroSpendDays = 0;
let underCapDays = 0;
let elapsedDaysCount = 0;

const cellsHtml = [];
for (let i = 0; i < firstWeekday; i++) {
cellsHtml.push(`<div class="h-12 sm:h-16 lg:h-[68px] rounded-xl bg-slate-950/35 border border-slate-900/50"></div>`);
}

for (let day = 1; day <= daysInMonth; day++) {
const dKey = `${ymPrefix}-${String(day).padStart(2, '0')}`;
const spent = daySpendMap[dKey] || 0;
const isFuture = dKey > todayStr;
const isToday = dKey === todayStr;
const isSelected = dKey === store.selectedCalendarDate;
const hasDueBills = Boolean(dueDaysMap[day]);

monthTotal += spent;
if (!isFuture) {
elapsedDaysCount++;
if (spent === 0) zeroSpendDays++;
if (spent <= dailySafeCap * 1.05) underCapDays++;
}

let cellStyle = 'bg-slate-900/75 border-slate-800/90 text-slate-300 hover:border-sky-500/40';
let amountColor = 'text-slate-400';

if (!isFuture) {
if (spent === 0) {
cellStyle = 'bg-emerald-950/25 border-emerald-500/30 text-emerald-200 hover:border-emerald-400';
amountColor = 'text-emerald-400';
} else if (spent > dailySafeCap * 1.15) {
cellStyle = 'bg-rose-950/30 border-rose-500/40 text-rose-200 hover:border-rose-400';
amountColor = 'text-rose-300 font-bold';
} else if (spent > dailySafeCap * 0.85) {
cellStyle = 'bg-amber-950/25 border-amber-500/35 text-amber-200 hover:border-amber-400';
amountColor = 'text-amber-300';
} else {
cellStyle = 'bg-sky-950/25 border-sky-500/30 text-sky-100 hover:border-sky-400';
amountColor = 'text-sky-300';
}
}

const selectedRing = isSelected ? 'ring-2 ring-sky-400 border-sky-400 shadow-lg shadow-sky-500/15 scale-[1.02]' : '';
const todayBadge = isToday ? `<span class="w-1.5 h-1.5 rounded-full bg-sky-400" title="Today"></span>` : '';
const billDot = hasDueBills ? `<span class="w-1.5 h-1.5 rounded-full bg-indigo-400" title="Recurring Bill Due"></span>` : '';

const compactAmt = spent > 0
? (spent >= 1000 ? (spent / 1000).toFixed(1) + 'k' : (spent < 1 ? spent.toFixed(CURRENCIES[store.state.currency]?.decimals || 2) : Math.round(spent)))
: (isFuture ? '–' : '0');

cellsHtml.push(`
<button type="button" onclick="selectCalendarDay('${dKey}')" class="h-12 sm:h-16 lg:h-[68px] p-1 sm:p-2 rounded-xl border transition flex flex-col justify-between text-left ${cellStyle} ${selectedRing}">
<div class="flex items-center justify-between w-full">
<span class="text-[10px] sm:text-xs font-mono font-bold ${isToday ? 'text-sky-400 underline' : ''}">${day}</span>
<div class="flex items-center gap-0.5">${todayBadge}${billDot}</div>
</div>
<div class="w-full truncate text-right font-mono text-[9px] sm:text-[10px] ${amountColor}">
${escapeHTML(String(compactAmt))}
</div>
</button>
`);
}

grid.innerHTML = cellsHtml.join('');

if ($('calMonthTotalLabel')) $('calMonthTotalLabel').textContent = formatMoney(monthTotal);
if ($('calZeroDaysLabel')) $('calZeroDaysLabel').textContent = `${zeroSpendDays} day${zeroSpendDays === 1 ? '' : 's'}`;
if ($('calUnderCapDaysLabel')) $('calUnderCapDaysLabel').textContent = `${underCapDays} / ${elapsedDaysCount} days`;

renderSelectedCalendarDayInspector(store.selectedCalendarDate, dailySafeCap, dueDaysMap);
}

export function renderSelectedCalendarDayInspector(dateStr, dailySafeCap, dueDaysMap) {
const dateObj = new Date(dateStr + 'T00:00:00');
const formattedTitle = isNaN(dateObj.getTime())
? dateStr
: dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

if ($('calSelectedDateTitle')) $('calSelectedDateTitle').textContent = formattedTitle;
if ($('calQuickLogDateLabel')) $('calQuickLogDateLabel').textContent = dateStr;

const dayItems = store.state.expenses.filter(e => e.date === dateStr);
const dayTotal = dayItems.reduce((sum, e) => sum + fromUSD(e.baseUSD), 0);
const dayLiving = dayItems.reduce((sum, e) => {
const catObj = UNIVERSITY_CATEGORIES.find(c => c.id === e.category);
return (catObj && catObj.isFixed) ? sum : sum + fromUSD(e.baseUSD);
}, 0);

if ($('calSelectedDayTotal')) $('calSelectedDayTotal').textContent = formatMoney(dayTotal);

const badge = $('calSelectedDayBadge');
if (badge) {
if (dayLiving === 0) {
badge.textContent = '★ Zero-Spend Day';
badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
} else if (dayLiving <= dailySafeCap) {
badge.textContent = `✓ Within Cap (${formatMoney(dailySafeCap)})`;
badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30';
} else {
badge.textContent = `⚠️ Over Daily Cap (+${formatMoney(dayLiving - dailySafeCap)})`;
badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40';
}
}

const dayNum = parseInt(dateStr.slice(8, 10), 10);
const dueBills = (dueDaysMap && dueDaysMap[dayNum]) ? dueDaysMap[dayNum] : [];
const dueContainer = $('calSelectedDueBills');
if (dueContainer) {
if (dueBills.length === 0) {
dueContainer.classList.add('hidden');
dueContainer.innerHTML = '';
} else {
const ym = dateStr.slice(0, 7);
dueContainer.classList.remove('hidden');
dueContainer.innerHTML = dueBills.map(b => {
const isPaid = isRecurringPaid(b, ym);
const accBadge = b.account === 'cash' ? '💵 Cash' : '🏦 Bank';
return `
<div class="p-2 rounded-xl bg-indigo-950/30 border border-indigo-500/35 flex items-center justify-between gap-2 text-xs">
<div class="min-w-0">
<span class="text-[10px] font-mono uppercase text-indigo-300 font-bold">• Recurring Due Day ${dayNum} (${accBadge}):</span>
<p class="font-semibold text-white truncate">${escapeHTML(b.title)} (${formatMoney(fromUSD(b.baseUSD))})</p>
</div>
${isPaid
? `<span class="text-[10px] font-mono text-emerald-400 shrink-0">✓ Logged</span>`
: `<button type="button" data-action="logRecurringDate" data-id="${escapeHTML(b.id)}" data-ym="${escapeHTML(ym)}" data-date="${escapeHTML(dateStr)}" class="px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[10px] font-bold shrink-0">Log Paid</button>`}
</div>
`;
}).join('');
}
}

const listEl = $('calSelectedDayList');
if (!listEl) return;
if (dayItems.length === 0) {
listEl.innerHTML = `<p class="text-xs text-slate-500 py-5 text-center">No expenses recorded on ${escapeHTML(dateStr)}.</p>`;
return;
}

listEl.innerHTML = dayItems.map(exp => {
const catObj = UNIVERSITY_CATEGORIES.find(c => c.id === exp.category) || UNIVERSITY_CATEGORIES[17];
const amt = fromUSD(exp.baseUSD);
const acc = getWalletAccountForPayment(exp.payment);
const accBadge = renderAccountBadgeHTML(acc, exp.id, 'switchExpAccount');
return `
<div class="py-2 flex items-center justify-between gap-2">
<div class="flex items-center gap-2 min-w-0">
<span class="usp-icon-badge w-7 h-7 bg-slate-800 shrink-0" style="color:${catObj.color}">
<i class="ph-duotone ${catObj.icon} text-sm"></i>
</span>
<div class="min-w-0">
<div class="flex items-center gap-1.5">
<p class="text-xs font-semibold text-white truncate">${escapeHTML(exp.description)}</p>
${accBadge}
</div>
<p class="text-[10px] text-slate-400 truncate mt-0.5">${escapeHTML(exp.category)}</p>
</div>
</div>
<div class="flex items-center gap-1 shrink-0">
<span class="font-mono text-xs font-bold text-white mr-1">${formatMoney(amt)}</span>
<button type="button" data-action="editExpense" data-id="${escapeHTML(exp.id)}" class="p-1 text-slate-400 hover:text-sky-400" title="Edit"><i class="ph-bold ph-pencil-simple text-xs"></i></button>
<button type="button" data-action="deleteExpense" data-id="${escapeHTML(exp.id)}" class="p-1 text-slate-400 hover:text-rose-400" title="Delete"><i class="ph-bold ph-trash text-xs"></i></button>
</div>
</div>
`;
}).join('');
}

export function handleCalendarQuickLog(event) {
event.preventDefault();
const desc = $('calQuickDesc').value.trim();
const evaluated = evalMath($('calQuickAmt').value.trim());
const category = $('calQuickCat').value;
const chosenPay = $('calQuickPay') ? $('calQuickPay').value : canonicalPaymentLabel(store.magicPayMode);
if (!desc || isNaN(evaluated) || evaluated <= 0) {
showToast('Enter a valid description and positive amount.', 'warning');
return;
}
const c = CURRENCIES[store.state.currency];
const amount = Number(evaluated.toFixed(c.decimals));
if (amount <= 0) {
showToast(`Amount is too small for ${store.state.currency} precision.`, 'warning');
return;
}
const baseUSD = toUSD(amount);
const acc = getWalletAccountForPayment(chosenPay);

adjustWalletBalance(acc, -baseUSD, `${desc} (${store.selectedCalendarDate})`, 'expense');
store.state.expenses.unshift({
id: makeId('EXP'),
date: store.selectedCalendarDate,
category,
description: desc,
baseUSD,
payment: canonicalPaymentLabel(acc),
type: 'Essential',
notes: 'Logged via Calendar',
updatedAt: nextOpTs()
});

$('calQuickDesc').value = '';
$('calQuickAmt').value = '';
saveState();
applyFilters();
triggerAutoCsvIfNeeded();
showToast(`Added "${desc}" (${formatMoney(amount)} via ${acc === 'cash' ? '💵 Cash' : acc === 'bank' ? '🏦 Bank' : '🎓 Aid'}) on ${store.selectedCalendarDate}!`, 'success');
}

export function jumpToFullFormWithSelectedDate() {
switchTab('overview');
$('expDate').value = store.selectedCalendarDate;
$('expenseFormContainer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
setTimeout(() => $('expDesc')?.focus(), 180);
}

function getChartThemeTokens() {
  const cs = getComputedStyle(document.documentElement);
  return {
    text: cs.getPropertyValue('--usp-chart-text').trim() || '#cbd5e1',
    muted: cs.getPropertyValue('--usp-chart-muted').trim() || '#94a3b8',
    grid: cs.getPropertyValue('--usp-chart-grid').trim() || 'rgba(255,255,255,0.06)',
    border: cs.getPropertyValue('--usp-chart-border').trim() || '#0b1120',
    tooltipBg: cs.getPropertyValue('--usp-chart-tooltip-bg').trim() || 'rgba(15, 23, 42, 0.95)',
  };
}

export function renderCategoryBreakdownTable(categoryTotals, categoryCounts) {
  const tbody = $('categorySummaryTableBody');
  if (!tbody) return;

  const hiddenSet = new Set(store.state.preferences?.hiddenCategories || []);
  const rows = UNIVERSITY_CATEGORIES.filter(
    c => !hiddenSet.has(c.id) || (categoryTotals[c.id] || 0) > 0
  )
    .map(c => {
      const spent = categoryTotals[c.id] || 0;
      const count = categoryCounts[c.id] || 0;
      const limit = fromUSD(store.state.budgets.categoryLimitsUSD[c.id] || c.baseLimitUSD);
      const pct = Math.round((spent / Math.max(1, limit)) * 100);
      return { ...c, spent, count, limit, pct };
    })
    .sort((a, b) => b.spent - a.spent);

  tbody.innerHTML = rows
    .map(r => {
      const barWidth = Math.min(100, r.pct);
      const barColor = r.pct > 100 ? 'bg-rose-500' : r.pct >= 85 ? 'bg-amber-400' : 'bg-emerald-500';
      let badge = `<span class="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Optimal</span>`;
      if (r.isFixed) {
        badge = `<span class="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">Fixed</span>`;
      } else if (r.pct > 100) {
        badge = `<span class="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold">Over Cap</span>`;
      } else if (r.pct >= 85) {
        badge = `<span class="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">Watch</span>`;
      }

      return `
        <tr data-action="filterCat" data-id="${escapeHTML(r.id)}" class="hover:bg-slate-800/50 cursor-pointer transition">
          <td class="py-2.5 px-3">
            <div class="flex items-center gap-2">
              <span class="usp-icon-badge w-7 h-7 bg-slate-800 shrink-0" style="color:${r.color}">
                <i class="ph-duotone ${r.icon} text-sm"></i>
              </span>
              <span class="font-medium text-slate-200">${escapeHTML(r.id)}</span>
            </div>
          </td>
          <td class="py-2.5 px-2 text-center font-mono text-slate-400">${r.count}</td>
          <td class="py-2.5 px-3 text-right font-mono font-bold text-white">${formatMoney(r.spent)}</td>
          <td class="py-2.5 px-3 text-right font-mono text-slate-400">${formatMoney(r.limit)}</td>
          <td class="py-2.5 px-3 hidden sm:table-cell">
            <div class="flex items-center gap-2">
              <div class="flex-1 bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div class="${barColor} h-full rounded-full" style="width:${barWidth}%"></div>
              </div>
              <span class="font-mono text-[10px] text-slate-300 w-9 text-right">${r.pct}%</span>
            </div>
          </td>
          <td class="py-2.5 px-3 text-right">${badge}</td>
        </tr>
      `;
    })
    .join('');
}

export function filterLedgerByCategory(catId) {
  $('categoryFilter').value = catId;
  applyFilters();
  switchTab('history');
}

export function renderSpendPulseStrip(excludeFixed) {
  const grid = $('spendPulseGrid');
  const badge = $('pulseStreakBadge');
  if (!grid) return;

  const dailyTotals = {};
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const dStr = daysAgoDate(i);
    days.push(dStr);
    dailyTotals[dStr] = 0;
  }

  store.state.expenses.forEach(e => {
    if (dailyTotals[e.date] === undefined) return;
    const catObj = UNIVERSITY_CATEGORIES.find(c => c.id === e.category);
    if (excludeFixed && catObj && catObj.isFixed) return;
    dailyTotals[e.date] += fromUSD(e.baseUSD);
  });

  const maxDaySpend = Math.max(...Object.values(dailyTotals), fromUSD(15));
  let zeroSpendCount = 0;

  grid.innerHTML = days
    .map(dStr => {
      const amt = dailyTotals[dStr] || 0;
      if (amt === 0) zeroSpendCount++;
      const heightPct = amt === 0 ? 14 : Math.max(20, Math.min(100, Math.round((amt / maxDaySpend) * 100)));
      const dayLabel = dStr.slice(8, 10);
      const barColor =
        amt === 0
          ? 'bg-emerald-500/35 border border-emerald-500/50'
          : amt > maxDaySpend * 0.75
            ? 'bg-gradient-to-t from-rose-500 to-amber-400'
            : 'bg-gradient-to-t from-sky-500 to-indigo-400';

      return `
        <div onclick="openCalendarOnDate('${dStr}')" class="flex flex-col items-center gap-1 group cursor-pointer" data-help="${escapeHTML(dStr)}: ${amt === 0 ? 'Zero Spend!' : formatMoney(amt)} — tap to inspect">
          <div class="h-14 w-full bg-slate-900/90 rounded-lg p-1 flex items-end justify-center border border-slate-800/80 group-hover:border-sky-500/40 transition">
            <div class="w-full rounded ${barColor} transition-all duration-300" style="height:${heightPct}%"></div>
          </div>
          <span class="text-[9px] font-mono ${amt === 0 ? 'text-emerald-400 font-bold' : 'text-slate-400'}">${escapeHTML(dayLabel)}</span>
        </div>
      `;
    })
    .join('');

  if (badge) {
    badge.textContent = `${zeroSpendCount} Zero-Spend Day${zeroSpendCount === 1 ? '' : 's'} (14d)`;
  }
}

export function renderDoughnutChart(categoryTotals, excludeFixed) {
  const canvas = $('categoryDoughnutChart');
  if (!canvas || !ChartLib) return;
  const ctx = canvas.getContext('2d');
  $('doughnutSubtitle').textContent = excludeFixed
    ? 'Daily Living Categories (Excl. Tuition & Housing)'
    : 'All Active Categories';

  const activeCats = UNIVERSITY_CATEGORIES.filter(c => {
    if (excludeFixed && c.isFixed) return false;
    return (categoryTotals[c.id] || 0) > 0;
  });

  if (doughnutChartInstance) doughnutChartInstance.destroy();
  if (activeCats.length === 0) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    doughnutChartInstance = null;
    return;
  }
  const perf = getMobileFastChartPerf();
  const tk = getChartThemeTokens();
  doughnutChartInstance = new ChartLib(ctx, {
    type: 'doughnut',
    data: {
      labels: activeCats.map(c => (c.id.length > 22 ? c.id.slice(0, 20) + '…' : c.id)),
      datasets: [
        {
          data: activeCats.map(c => categoryTotals[c.id]),
          backgroundColor: activeCats.map(c => c.color),
          borderColor: tk.border,
          borderWidth: 2,
          hoverOffset: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      devicePixelRatio: perf.devicePixelRatio,
      animation: perf.animation,
      cutout: '62%',
      plugins: {
        legend: {
          position: window.innerWidth < 640 ? 'bottom' : 'right',
          labels: { color: tk.text, font: { family: 'Inter', size: 10 }, boxWidth: 10, padding: 8 },
        },
        tooltip: {
          backgroundColor: tk.tooltipBg,
          callbacks: {
            label: function (context) {
              const val = context.parsed || 0;
              const total = context.dataset.data.reduce((a, b) => a + b, 0);
              const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
              return ` ${formatMoney(val)} (${pct}%)`;
            },
          },
        },
      },
    },
  });
}

export function setTrendGrouping(mode) {
  trendGrouping = mode;
  $('btnTrendWeekly').className =
    mode === 'weekly'
      ? 'px-2.5 py-1 rounded-md bg-sky-500 text-white usp-solid-btn font-medium transition'
      : 'px-2.5 py-1 rounded-md text-slate-400 hover:text-white transition';
  $('btnTrendMonthly').className =
    mode === 'monthly'
      ? 'px-2.5 py-1 rounded-md bg-sky-500 text-white usp-solid-btn font-medium transition'
      : 'px-2.5 py-1 rounded-md text-slate-400 hover:text-white transition';
  renderTrendChart($('excludeFixedToggle').checked);
}

export function renderTrendChart(excludeFixed) {
  const canvas = $('spendingTrendChart');
  if (!canvas || !ChartLib) return;
  const ctx = canvas.getContext('2d');
  const buckets = {};
  const now = new Date();
  const todayLocal = new Date(getLocalISODate(now) + 'T00:00:00');
  const currentYM = getLocalISODate(now).slice(0, 7);
  const timeVal = $('timeFilter') ? $('timeFilter').value : 'all';
  const periodItems = store.state.expenses.filter(e =>
    isDateInActiveTimeFilter(e.date, timeVal, todayLocal, currentYM)
  );
  const chrono = [...periodItems].sort((a, b) => a.date.localeCompare(b.date));
  const yearsSet = new Set(chrono.map(e => String(e.date || '').slice(0, 4)).filter(Boolean));
  const multiYear = yearsSet.size > 1;

  chrono.forEach(e => {
    const catObj = UNIVERSITY_CATEGORIES.find(c => c.id === e.category);
    if (excludeFixed && catObj && catObj.isFixed) return;
    const amt = fromUSD(e.baseUSD);

    let key = '';
    if (trendGrouping === 'monthly') {
      key = e.date.slice(0, 7);
    } else {
      const d = new Date(e.date + 'T00:00:00');
      const weekStart = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
      const isoWk = getLocalISODate(weekStart);
      key = multiYear ? 'Wk ' + isoWk.slice(2, 10) : 'Wk ' + isoWk.slice(5, 10);
    }

    if (!buckets[key]) buckets[key] = { essential: 0, optional: 0 };
    if (e.type === 'Essential') buckets[key].essential += amt;
    else buckets[key].optional += amt;
  });

  const labels = Object.keys(buckets);
  if (trendChartInstance) trendChartInstance.destroy();
  if (labels.length === 0) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    trendChartInstance = null;
    return;
  }

  const perf = getMobileFastChartPerf();
  const tk = getChartThemeTokens();
  trendChartInstance = new ChartLib(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Essential (Needs)',
          data: labels.map(k => buckets[k].essential),
          backgroundColor: 'rgba(56, 189, 248, 0.85)',
          borderRadius: 5,
        },
        {
          label: 'Optional & Subs (Wants)',
          data: labels.map(k => buckets[k].optional),
          backgroundColor: 'rgba(244, 63, 94, 0.85)',
          borderRadius: 5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      devicePixelRatio: perf.devicePixelRatio,
      animation: perf.animation,
      scales: {
        x: {
          stacked: true,
          grid: { color: tk.grid },
          ticks: { color: tk.muted, font: { family: 'JetBrains Mono', size: 10 } },
        },
        y: {
          stacked: true,
          grid: { color: tk.grid },
          ticks: {
            color: tk.muted,
            font: { family: 'JetBrains Mono', size: 10 },
            callback: val => formatMoney(val),
          },
        },
      },
      plugins: {
        legend: { labels: { color: tk.text, font: { family: 'Inter', size: 11 } } },
        tooltip: {
          backgroundColor: tk.tooltipBg,
          callbacks: { label: c => ` ${c.dataset.label}: ${formatMoney(c.parsed.y)}` },
        },
      },
    },
  });
}

export function renderBudgetComparisonChart(categoryTotals) {
  const canvas = $('budgetComparisonChart');
  if (!canvas || !ChartLib) return;
  const ctx = canvas.getContext('2d');

  const hiddenSet = new Set(store.state.preferences?.hiddenCategories || []);
  const catsToCompare = UNIVERSITY_CATEGORIES.filter(c => !c.isFixed && !hiddenSet.has(c.id));
  const labels = catsToCompare.map(c => (c.id.length > 18 ? c.id.slice(0, 16) + '…' : c.id));
  const actuals = catsToCompare.map(c => categoryTotals[c.id] || 0);
  const limits = catsToCompare.map(c => fromUSD(store.state.budgets.categoryLimitsUSD[c.id] || c.baseLimitUSD));

  const actualColors = catsToCompare.map((c, idx) => {
    if (actuals[idx] > limits[idx]) return 'rgba(244, 63, 94, 0.9)';
    if (actuals[idx] >= limits[idx] * 0.85) return 'rgba(251, 191, 36, 0.9)';
    return 'rgba(16, 185, 129, 0.85)';
  });

  if (budgetChartInstance) budgetChartInstance.destroy();
  if (catsToCompare.length === 0) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    budgetChartInstance = null;
    return;
  }
  const perf = getMobileFastChartPerf();
  const tk = getChartThemeTokens();
  budgetChartInstance = new ChartLib(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: `Actual Spent (${CURRENCIES[store.state.currency].symbol.trim()})`,
          data: actuals,
          backgroundColor: actualColors,
          borderRadius: 4,
        },
        {
          label: `Monthly Limit (${CURRENCIES[store.state.currency].symbol.trim()})`,
          data: limits,
          backgroundColor: 'rgba(148, 163, 184, 0.25)',
          borderColor: 'rgba(148, 163, 184, 0.6)',
          borderWidth: 1,
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      devicePixelRatio: perf.devicePixelRatio,
      animation: perf.animation,
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: tk.text, font: { family: 'Inter', size: 10 }, maxRotation: 40, minRotation: 25 },
        },
        y: {
          grid: { color: tk.grid },
          ticks: {
            color: tk.muted,
            font: { family: 'JetBrains Mono', size: 10 },
            callback: v => formatMoney(v),
          },
        },
      },
      plugins: {
        legend: { labels: { color: tk.text, font: { family: 'Inter', size: 11 } } },
        tooltip: {
          backgroundColor: tk.tooltipBg,
          callbacks: { label: c => ` ${c.dataset.label}: ${formatMoney(c.parsed.y)}` },
        },
      },
    },
  });
}
