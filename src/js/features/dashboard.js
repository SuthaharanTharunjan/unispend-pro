/**
 * Dashboard KPIs, Today's Safe Pocket, Daily Streak & Due Bills Banner
 * @module src/js/features/dashboard.js
 */

import { renderAnalyticsTab } from './analytics.js';
import { UNIVERSITY_CATEGORIES } from '../config/constants.js';
import { analyzeAndRenderInsights } from './insights.js';
import { renderExpenseLedger, renderRecentList } from '../ui/renderers.js';
import { isRecurringPaid, store } from '../state/store.js';
import { renderStudentHub } from './studentHub.js';
import {
  $,
  daysAgoDate,
  escapeHTML,
  formatMoney,
  fromUSD,
  getCurrentYearMonth,
  getLocalISODate,
} from '../core/utils.js';
import { renderWalletBar } from './wallet.js';
export function isDateInActiveTimeFilter(dateStr, timeVal, todayLocal, currentYM) {
if (!dateStr || timeVal === 'all') return true;
if (timeVal === 'current_month') return String(dateStr).startsWith(currentYM);
const itemDate = new Date(dateStr + 'T00:00:00');
if (isNaN(itemDate.getTime())) return true;
const diffDays = Math.round((todayLocal - itemDate) / (1000 * 60 * 60 * 24));
if (timeVal === 'last_30') return diffDays >= 0 && diffDays <= 30;
if (timeVal === 'last_90') return diffDays >= 0 && diffDays <= 90;
return true;
}

export function updateDashboard() {
const now = new Date();
const todayStr = getLocalISODate(now);
const todayLocal = new Date(todayStr + 'T00:00:00');
const currentYM = todayStr.slice(0, 7);
const timeVal = $('timeFilter') ? $('timeFilter').value : 'all';

const periodExpenses = store.state.expenses.filter(e => isDateInActiveTimeFilter(e.date, timeVal, todayLocal, currentYM));
const budgetWindowMode = (timeVal === 'current_month' || timeVal === 'last_30') ? timeVal : 'current_month';
const monthlyWindowExpenses = store.state.expenses.filter(e =>
isDateInActiveTimeFilter(e.date, budgetWindowMode, todayLocal, currentYM)
);

let totalSpent = 0;
let periodLivingSpend = 0;
const categoryTotals = {};
const categoryCounts = {};
const monthlyCategoryTotals = {};
const monthlyCategoryCounts = {};
UNIVERSITY_CATEGORIES.forEach(c => {
categoryTotals[c.id] = 0;
categoryCounts[c.id] = 0;
monthlyCategoryTotals[c.id] = 0;
monthlyCategoryCounts[c.id] = 0;
});

periodExpenses.forEach(e => {
const amt = fromUSD(e.baseUSD);
totalSpent += amt;
if (e.category !== 'Tuition & Academic Fees') {
periodLivingSpend += amt;
}
categoryTotals[e.category] = (categoryTotals[e.category] || 0) + amt;
categoryCounts[e.category] = (categoryCounts[e.category] || 0) + 1;
});

let monthlyLivingSpend = 0;
monthlyWindowExpenses.forEach(e => {
const amt = fromUSD(e.baseUSD);
if (e.category !== 'Tuition & Academic Fees') {
monthlyLivingSpend += amt;
}
monthlyCategoryTotals[e.category] = (monthlyCategoryTotals[e.category] || 0) + amt;
monthlyCategoryCounts[e.category] = (monthlyCategoryCounts[e.category] || 0) + 1;
});

const livingSpend = (timeVal === 'current_month' || timeVal === 'last_30') ? periodLivingSpend : monthlyLivingSpend;
store.periodCategoryTotals = categoryTotals;
store.periodCategoryCounts = categoryCounts;
store.latestCategoryTotals = monthlyCategoryTotals;
store.latestCategoryCounts = monthlyCategoryCounts;

const monthlyBudgetActive = fromUSD(store.state.budgets.monthlyTotalUSD);
const budgetLeft = monthlyBudgetActive - livingSpend;

// 1. Primary 4 KPI Cards
$('kpiTotalSpent').textContent = formatMoney(totalSpent);
$('kpiTransactionCount').textContent = `${periodExpenses.length} items`;
$('kpiLivingSpend').textContent = `Living: ${formatMoney(periodLivingSpend)}`;

const kpiLeftCard = $('kpiBudgetLeftCard');
kpiLeftCard.textContent = (budgetLeft >= 0 ? '' : '-') + formatMoney(Math.abs(budgetLeft));
kpiLeftCard.className = `text-base sm:text-2xl font-extrabold font-mono mt-0.5 truncate ${budgetLeft >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;

const usedPct = Math.min(100, Math.round((livingSpend / Math.max(1, monthlyBudgetActive)) * 100));
const barEl = $('kpiBudgetBar');
barEl.style.width = usedPct + '%';
barEl.className = `h-full rounded-full transition-all duration-500 ${usedPct > 90 ? 'bg-rose-500' : usedPct > 75 ? 'bg-amber-400' : 'bg-emerald-500'}`;
$('kpiBudgetCapLabel').textContent = `Cap: ${formatMoney(monthlyBudgetActive)}`;
$('kpiBudgetUsedPct').textContent = `${usedPct}%`;

let topCat = 'None';
let topAmt = 0;
let variableLivingTotal = 0;
UNIVERSITY_CATEGORIES.forEach(c => {
if (!c.isFixed) {
const cAmt = store.periodCategoryTotals[c.id] || 0;
variableLivingTotal += cAmt;
if (cAmt > topAmt) {
topAmt = cAmt;
topCat = c.id.split(',')[0];
}
}
});
const topSharePct = variableLivingTotal > 0 ? Math.round((topAmt / variableLivingTotal) * 100) : 0;
$('kpiTopCategory').textContent = topCat;
$('kpiTopCategoryAmt').textContent = formatMoney(topAmt);
$('kpiTopCategoryShare').textContent = `${topSharePct}% of variable`;

// 2. "Today's Safe Pocket" & Daily Streak Bar
const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
const daysRemaining = Math.max(1, daysInMonth - now.getDate() + 1);

let monthLivingBeforeToday = 0;
let monthFixedHousingSpend = 0;
let todayLivingSpent = 0;
const dailyLivingMap = {};
const allDailyLivingMap = {};
for (let i = 0; i < 14; i++) {
dailyLivingMap[daysAgoDate(i)] = 0;
}

store.state.expenses.forEach(e => {
if (e.category === 'Tuition & Academic Fees') return;
const catObj = UNIVERSITY_CATEGORIES.find(c => c.id === e.category);
const isFixedHousing = Boolean(catObj && catObj.isFixed);
const amt = fromUSD(e.baseUSD);

if (String(e.date || '').startsWith(currentYM)) {
if (isFixedHousing) {
monthFixedHousingSpend += amt;
monthLivingBeforeToday += amt;
} else if (e.date === todayStr) {
todayLivingSpent += amt;
} else if (e.date !== todayStr) {
monthLivingBeforeToday += amt;
}
}
if (!isFixedHousing && e.date) {
allDailyLivingMap[e.date] = (allDailyLivingMap[e.date] || 0) + amt;
if (dailyLivingMap[e.date] !== undefined) {
dailyLivingMap[e.date] += amt;
}
}
});

const remainingBudgetAtStartOfToday = Math.max(0, monthlyBudgetActive - monthLivingBeforeToday);
const todaySafeAllowance = remainingBudgetAtStartOfToday / daysRemaining;
const todayPocketRemaining = todaySafeAllowance - todayLivingSpent;

$('todaySpentVal').textContent = formatMoney(todayLivingSpent);
$('todaySafeLimitVal').textContent = formatMoney(todaySafeAllowance);

const pocketEl = $('todayPocketLeft');
const pocketDot = $('pocketDot');
pocketEl.textContent = (todayPocketRemaining >= 0 ? '' : '-') + formatMoney(Math.abs(todayPocketRemaining));
if (todayPocketRemaining < 0 || (monthlyBudgetActive - monthLivingBeforeToday) < 0) {
pocketEl.className = 'text-lg sm:text-2xl font-extrabold font-mono text-rose-400 mt-0.5 truncate';
pocketDot.className = 'w-2 h-2 rounded-full bg-rose-500 animate-ping';
} else if (todaySafeAllowance <= 0 || todayLivingSpent > todaySafeAllowance * 0.75) {
pocketEl.className = 'text-lg sm:text-2xl font-extrabold font-mono text-amber-300 mt-0.5 truncate';
pocketDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse';
} else {
pocketEl.className = 'text-lg sm:text-2xl font-extrabold font-mono text-emerald-400 mt-0.5 truncate';
pocketDot.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-pulse';
}

const variableMonthlyPool = Math.max(0, monthlyBudgetActive - monthFixedHousingSpend);
const baselineDailyCap = variableMonthlyPool / daysInMonth;
const earliestExpDate = store.state.expenses.reduce((min, e) => (e.date && (!min || e.date < min) ? e.date : min), '');
let streakDays = 0;
if (earliestExpDate) {
for (let i = 0; i < 365; i++) {
const dKey = daysAgoDate(i);
if (dKey < earliestExpDate) break;
if ((allDailyLivingMap[dKey] || 0) <= baselineDailyCap * 1.05) {
streakDays++;
} else {
break;
}
}
}
$('dailyStreakPill').textContent = `🔥 ${streakDays}d Streak`;

let last7DaysSpend = 0;
for (let i = 0; i < 7; i++) {
last7DaysSpend += (dailyLivingMap[daysAgoDate(i)] || 0);
}
const avgDailyBurn = last7DaysSpend / 7;
$('stripAvgBurn').textContent = `${formatMoney(avgDailyBurn)} / d`;

const stripRunwayEl = $('stripRunwayDays');
if (budgetLeft <= 0) {
stripRunwayEl.textContent = '0 days (Over)';
stripRunwayEl.className = 'text-xs sm:text-sm font-mono font-bold text-rose-400 truncate';
} else if (avgDailyBurn <= 0) {
stripRunwayEl.textContent = `${daysRemaining}+ days left`;
stripRunwayEl.className = 'text-xs sm:text-sm font-mono font-bold text-emerald-400 truncate';
} else {
const estDays = Math.min(99, Math.round(budgetLeft / avgDailyBurn));
stripRunwayEl.textContent = `~${estDays} days left`;
stripRunwayEl.className = `text-xs sm:text-sm font-mono font-bold truncate ${estDays < daysRemaining ? 'text-amber-300' : 'text-emerald-400'}`;
}

const periodInflows = store.state.incomes.filter(inc => isDateInActiveTimeFilter(inc.date, timeVal, todayLocal, currentYM));
const totalInflow = periodInflows.reduce((sum, x) => sum + fromUSD(x.baseUSD), 0);
const netCashflow = totalInflow - periodLivingSpend;
const stripNetEl = $('stripNetCashflow');
stripNetEl.textContent = `${(netCashflow >= 0 ? '+' : '-') + formatMoney(Math.abs(netCashflow))}`;
stripNetEl.className = `text-xs sm:text-sm font-mono font-bold truncate ${netCashflow >= 0 ? 'text-indigo-300' : 'text-rose-400'}`;

store.latestLivingSpend = livingSpend;
store.dirtyTabs.analytics = true;
store.dirtyTabs.insights = true;
store.dirtyTabs.hub = true;
store.dirtyTabs.history = true;

// Keep lightweight Hub IOU badge synced even while Hub tab is hidden
const activeIouCount = (store.state.ious || []).filter(x => x && !x.settled).length;
const navIouBadge = $('navIouBadge');
const mobIouBadge = $('mobIouBadge');
if (navIouBadge) {
  navIouBadge.textContent = activeIouCount;
  navIouBadge.classList.toggle('hidden', activeIouCount === 0);
}
if (mobIouBadge) {
  mobIouBadge.textContent = activeIouCount;
  mobIouBadge.classList.toggle('hidden', activeIouCount === 0);
}

renderDueRecurringBanner();
renderWalletBar();
analyzeAndRenderInsights(store.latestCategoryTotals, livingSpend);
renderRecentList();

if (store.activeTab === 'hub') {
  renderStudentHub();
  store.dirtyTabs.hub = false;
}
if (store.activeTab === 'history') {
  renderExpenseLedger();
  store.dirtyTabs.history = false;
}
if (store.activeTab === 'analytics') {
  renderAnalyticsTab();
  store.dirtyTabs.analytics = false;
}
}

export function renderDueRecurringBanner() {
  const banner = $('dueRecurringBanner');
  if (!banner) return;
  const now = new Date();
  const currentYM = getCurrentYearMonth();
  const todayDay = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const hiddenSet = new Set(store.state.preferences?.hiddenCategories || []);

  const dueBills = (store.state.recurring || [])
    .filter(r => {
      if (isRecurringPaid(r, currentYM)) return false;
      if (hiddenSet.has(r.category)) return false;
      const d = Math.min(daysInMonth, Math.max(1, r.dueDay || 5));
      return d <= todayDay + 5;
    })
    .sort((a, b) => (a.dueDay || 5) - (b.dueDay || 5));

  if (dueBills.length === 0) {
    banner.classList.add('hidden');
    return;
  }

const first = dueBills[0];
const firstDueDay = Math.min(daysInMonth, Math.max(1, first.dueDay || 5));
const amt = fromUSD(first.baseUSD);
const isOverdue = firstDueDay < todayDay;
const accBadge = (first.account === 'cash') ? '💵 Cash' : '🏦 Bank';
banner.classList.remove('hidden');
banner.innerHTML = `
<div class="flex items-center gap-2.5 min-w-0">
<span class="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold ${isOverdue ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'} shrink-0">
${isOverdue ? '⚠️ Bill Due' : `📅 Due Day ${firstDueDay}`}
</span>
<p class="text-xs font-semibold text-white truncate">
${escapeHTML(first.title)} (<span class="font-mono text-amber-300">${formatMoney(amt)}</span> via ${accBadge}) ${dueBills.length > 1 ? `<span class="text-slate-400 text-[11px]">+${dueBills.length - 1} more</span>` : ''}
</p>
</div>
<div class="flex items-center gap-1.5 shrink-0">
<button type="button" data-action="logRecurring" data-id="${escapeHTML(first.id)}" class="px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition flex items-center gap-1">
<i class="ph-bold ph-check"></i>
<span>Log Paid (${accBadge})</span>
</button>
<button type="button" onclick="switchTab('hub')" class="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition">
All Bills
</button>
</div>
`;
}
