/**
 * Smart Financial Insights & Actionable Recommendations Engine
 * @module src/js/features/insights.js
 */

import { UNIVERSITY_CATEGORIES } from '../config/constants.js';
import { isCategoryHidden, store } from '../state/store.js';
import { $, escapeHTML, formatMoney, fromUSD } from '../core/utils.js';
export function analyzeAndRenderInsights(categoryTotals, livingSpend) {
  const container = $('insightsContainer');
  const insights = [];
  let totalPotentialMonthlySavings = 0;
  let highAlertCount = 0;

  UNIVERSITY_CATEGORIES.forEach(cat => {
    if (isCategoryHidden(cat.id)) return;
    const spent = categoryTotals[cat.id] || 0;
    const limit = fromUSD(store.state.budgets.categoryLimitsUSD[cat.id] || cat.baseLimitUSD);
    if (spent <= 0) return;

    const ratio = spent / Math.max(1, limit);
    if (ratio > 1.05 && !cat.isFixed) {
      const overage = spent - limit;
      const suggestedCut = Math.max(overage, spent * 0.25);
      totalPotentialMonthlySavings += suggestedCut;
      highAlertCount++;

      insights.push({
        severity: 'high',
        priorityScore: ratio * 100 + overage,
        icon: cat.icon,
        color: cat.color,
        spent,
        limit,
        savings: suggestedCut,
        headline: `High Spend: Lower ${cat.id}`,
        analysis: `You spent ${formatMoney(spent)}, which is ${Math.round((ratio - 1) * 100)}% ABOVE your ${formatMoney(limit)} limit.`,
        recommendation: cat.tip,
      });
    } else if (ratio >= 0.85 && !cat.isFixed) {
      insights.push({
        severity: 'watch',
        priorityScore: ratio * 50,
        icon: cat.icon,
        color: cat.color,
        spent,
        limit,
        savings: spent * 0.15,
        headline: `Near Limit: Watch ${cat.id}`,
        analysis: `At ${formatMoney(spent)} (${Math.round(ratio * 100)}% of ${formatMoney(limit)}), one more purchase will push this over cap.`,
        recommendation: cat.tip,
      });
    }
  });

  const diningAndDelivery =
    (categoryTotals['Dining Out, Cafeteria & Coffee'] || 0) +
    (categoryTotals['Late-Night Delivery & Snacks'] || 0);
  const groceries = categoryTotals['Groceries & Meal Plan'] || 0;
  if (
    !isCategoryHidden('Dining Out, Cafeteria & Coffee') &&
    diningAndDelivery > fromUSD(60) &&
    diningAndDelivery > groceries * 0.75
  ) {
    const shiftSavings = diningAndDelivery * 0.4;
    highAlertCount++;
    insights.unshift({
      severity: 'high',
      priorityScore: 999999,
      icon: 'ph-scales',
      color: '#f43f5e',
      spent: diningAndDelivery,
      limit: Math.round(groceries * 0.5) || Math.round(fromUSD(70)),
      savings: shiftSavings,
      headline: 'High Takeout & Cafe Spend vs. Groceries',
      analysis: `You spent ${formatMoney(diningAndDelivery)} on Dining Out & Late-Night Takeout vs. ${formatMoney(groceries)} on Groceries.`,
      recommendation: `Replacing half of your takeout & cafe orders with meal-prepping or student cafeteria meals saves ~${formatMoney(shiftSavings)}/mo.`,
    });
  }

  insights.sort((a, b) => b.priorityScore - a.priorityScore);

  if (insights.length === 0) {
    insights.push({
      severity: 'optimal',
      icon: 'ph-seal-check',
      color: '#10b981',
      spent: livingSpend,
      limit: fromUSD(store.state.budgets.monthlyTotalUSD),
      savings: 0,
      headline: store.state.expenses.length === 0 ? 'Clean Slate — Ready to Track!' : 'Great Student Budget Discipline!',
      analysis:
        store.state.expenses.length === 0
          ? 'Log your first daily expense using the Magic Bar, a 1-Tap Chip, or the Quick Add form.'
          : 'All active university expense categories are within their recommended monthly limits.',
      recommendation:
        store.state.expenses.length === 0
          ? 'Tip: Hover (PC) or long-press (Mobile) any button to see what it does!'
          : 'Keep logging daily expenses and allocate your surplus toward your Campus Savings Goals.',
    });
  }

  $('kpiPotentialSavings').textContent = formatMoney(totalPotentialMonthlySavings);
  $('kpiHighAlertCount').textContent = highAlertCount === 1 ? '1 high alert' : `${highAlertCount} alerts`;
  $('navAlertBadge').textContent = highAlertCount;
  $('mobAlertBadge').textContent = highAlertCount;

  const healthScore = Math.max(35, Math.min(100, Math.round(100 - highAlertCount * 14)));
  const badge = $('healthScoreBadge');
  badge.textContent = `Health: ${healthScore}/100`;
  badge.className = `text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full border ${
    healthScore >= 80
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
      : healthScore >= 60
        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
        : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
  }`;

  const topInsight = insights[0];
  const bannerEl = $('overviewTopInsightBanner');
  const isTopHigh = topInsight.severity === 'high';
  const hideBanner = Boolean(store.state.preferences?.hiddenSections?.topInsight);
  bannerEl.className = `${hideBanner ? 'hidden ' : ''}glass-card rounded-2xl p-3.5 sm:p-4 border-l-4 ${isTopHigh ? 'border-l-rose-500' : 'border-l-emerald-500'} flex flex-col sm:flex-row sm:items-center justify-between gap-3`;
  bannerEl.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="usp-icon-badge w-9 h-9 bg-slate-800 shrink-0 mt-0.5" style="color:${topInsight.color}">
        <i class="ph-duotone ${topInsight.icon} text-xl"></i>
      </div>
      <div>
<div class="flex items-center gap-2 flex-wrap">
<span class="text-[10px] font-mono uppercase font-bold px-1.5 py-0.5 rounded ${isTopHigh ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}">${isTopHigh ? 'Priority Action' : 'Budget Status'}</span>
<h4 class="text-xs sm:text-sm font-bold text-white">${escapeHTML(topInsight.headline)}</h4>
</div>
<p class="text-xs text-slate-300 mt-0.5">${escapeHTML(topInsight.recommendation)}</p>
</div>
</div>
<button onclick="switchTab('insights')" class="self-end sm:self-center px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-400 border border-slate-700 shrink-0 transition">
All Tips (${insights.length})
</button>
`;

if (store.activeTab !== 'insights') {
  store.dirtyTabs.insights = true;
  return;
}
store.dirtyTabs.insights = false;

container.innerHTML = insights.slice(0, 6).map(item => {
const isHigh = item.severity === 'high';
const isWatch = item.severity === 'watch';
const borderClass = isHigh ? 'border-rose-500/40 bg-rose-950/15' :
isWatch ? 'border-amber-500/35 bg-amber-950/10' :
'border-emerald-500/35 bg-emerald-950/10';
const badgeHtml = isHigh 
? `<span class="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">LOWER NOW</span>`
: isWatch
? `<span class="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">WATCH</span>`
: `<span class="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">OPTIMAL</span>`;

return `
<div class="rounded-xl p-3.5 border ${borderClass} flex flex-col justify-between">
<div>
<div class="flex items-center justify-between gap-2 mb-2">
<div class="flex items-center gap-2 min-w-0">
<div class="usp-icon-badge w-8 h-8 bg-slate-800 shrink-0" style="color: ${item.color}">
<i class="ph-duotone ${item.icon} text-base"></i>
</div>
<h4 class="text-xs sm:text-sm font-bold text-white truncate">${escapeHTML(item.headline)}</h4>
</div>
${badgeHtml}
</div>
<p class="text-xs text-slate-300 leading-relaxed">${escapeHTML(item.analysis)}</p>
<div class="mt-2 p-2 rounded-lg bg-slate-900/85 border border-slate-800 text-xs text-slate-300 flex items-start gap-1.5">
<i class="ph-bold ph-lightbulb text-amber-400 text-sm shrink-0 mt-0.5"></i>
<span>${escapeHTML(item.recommendation)}</span>
</div>
</div>
<div class="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
<span class="text-slate-400 font-mono">Spent: <strong class="text-white">${formatMoney(item.spent)}</strong></span>
${item.savings > 0 ? `<span class="font-mono font-semibold text-emerald-400">Save ~${formatMoney(item.savings)}/mo</span>` : `<span class="font-mono text-emerald-400">On Track</span>`}
</div>
</div>
`;
}).join('');
}
