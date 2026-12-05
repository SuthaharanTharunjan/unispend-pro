/**
 * First-Run Start Screen: Interactive Feature Tour & 4-Step Guided Setup Wizard
 * Starts brand-new users with zero fake data and asks for Theme/Mode, Currency,
 * Real Cash/Bank Balances, Campus Fee Filters, Monthly Budget & Optional PIN.
 *
 * @module src/js/ui/onboarding.js
 */

import { CURRENCIES } from '../config/constants.js';
import { $, escapeHTML, evalMath, formatMoney, nextOpTs, toUSD } from '../core/utils.js';
import { enableOrUpdatePin, isPinEnabled } from '../core/security.js';
import { buildDefaultPreferences, isCategoryHidden, saveState, store } from '../state/store.js';
import { setWalletBaseline } from '../state/walletEngine.js';
import {
  applyPreferencesToDOM,
  renderThemePickerGrid,
  setColorMode,
  setThemePreset,
} from './customize.js';
import { applyFilters, populateCategoryDropdowns, showToast, syncCurrencyLabels } from './renderers.js';
import { syncCustomSelects } from './customSelect.js';

const TOUR_SLIDES = [
  {
    icon: 'ph-wallet',
    accent: '#34d399',
    badge: '1 / 5 • Real-Time Wallet',
    title: 'Track Cash in Hand & Bank Together',
    summary:
      'Every expense, inflow, ATM withdrawal, or IOU automatically updates your real Wallet Cash and Bank / QR balances—plus a built-in banknote counter to tally real bills.',
    highlights: ['Live Cash + Bank + Total Liquid', 'One-tap account switching on any item', 'Built-in physical banknote counter'],
  },
  {
    icon: 'ph-magic-wand',
    accent: '#38bdf8',
    badge: '2 / 5 • Instant Logging',
    title: 'Log Daily Spend in 2 Seconds',
    summary:
      'Type natural math like "Cafeteria lunch 6.50+2" in the Magic Bar or tap your customizable 1-Tap Habit Chips—no tedious forms for daily coffee or bus fares.',
    highlights: ['Inline math evaluator (+, -, *, /)', 'Customizable 1-Tap habit chips', 'Undo any mistake immediately'],
  },
  {
    icon: 'ph-users-three',
    accent: '#fbbf24',
    badge: '3 / 5 • Student Hub',
    title: 'Accurate Bill Splitting & IOUs',
    summary:
      'Split group meals whether you paid or a friend paid, generate exact per-friend IOUs, accept partial repayments into Cash or Bank, and track recurring bills & savings goals.',
    highlights: ['I Paid & Friend Paid split modes', 'Per-friend cent-balanced IOUs', 'Partial & full Cash/Bank settlements'],
  },
  {
    icon: 'ph-calendar-check',
    accent: '#818cf8',
    badge: '4 / 5 • Visual Analytics',
    title: 'Heat-Mapped Calendar & Insights',
    summary:
      'Spot zero-spend streaks on the monthly calendar, compare Needs vs. Wants, test purchases with "Can I Afford This?", and get automatic savings alerts.',
    highlights: ['Daily Safe Pocket & streak counter', 'Interactive spend calendar & graphs', 'Smart overspend alerts & tips'],
  },
  {
    icon: 'ph-shield-check',
    accent: '#a78bfa',
    badge: '5 / 5 • Custom & Private',
    title: 'Tailored to Your Campus & Protected',
    summary:
      'Keep Classic Dark or choose Dark/Light alternatives, hide irrelevant fees like Rent for free hostels, hover or long-press any button for hints, and protect data with PIN & AES-256 backups.',
    highlights: ['5 themes in both Dark & Light modes', 'Hide irrelevant campus fees anytime', 'PIN lock, encrypted backups & safe sync'],
  },
];

let currentStep = 1;
let currentTourSlide = 0;
let onboardingIsReplay = false;

export function openOnboardingWizard(isReplay = false) {
  onboardingIsReplay = Boolean(isReplay);
  currentStep = 1;
  currentTourSlide = 0;

  const modal = $('onboardingModal');
  if (!modal) return;

  // Populate Step 3 inputs with current state (clean 0 for brand-new users)
  const currSel = $('onbCurrencySelect');
  if (currSel) {
    currSel.value = store.state.currency || 'USD';
    syncCustomSelects();
  }
  const c = CURRENCIES[store.state.currency] || CURRENCIES.USD;
  const cashInp = $('onbCashInput');
  const bankInp = $('onbBankInput');
  const budgetInp = $('onbBudgetInput');
  if (cashInp) cashInp.value = isReplay ? Number(((store.state.wallet?.cashBaseUSD || 0) * c.rate).toFixed(c.decimals)) : '0';
  if (bankInp) bankInp.value = isReplay ? Number(((store.state.wallet?.bankBaseUSD || 0) * c.rate).toFixed(c.decimals)) : '0';
  if (budgetInp) {
    const defBudget = Number(((store.state.budgets?.monthlyTotalUSD || 450) * c.rate).toFixed(c.decimals));
    budgetInp.value = String(defBudget);
  }

  const freeHostelChk = $('onbFreeHostel');
  const freeTuitionChk = $('onbFreeTuition');
  if (freeHostelChk) freeHostelChk.checked = isCategoryHidden('Dorm / Housing & Rent');
  if (freeTuitionChk) freeTuitionChk.checked = isCategoryHidden('Tuition & Academic Fees');

  const pinInp = $('onbPinInput');
  const pinConfirmInp = $('onbPinConfirmInput');
  if (pinInp) pinInp.value = '';
  if (pinConfirmInp) pinConfirmInp.value = '';

  const pinAlreadyNote = $('onbPinAlreadyActiveNote');
  if (pinAlreadyNote) pinAlreadyNote.classList.toggle('hidden', !isPinEnabled());

  renderTourSlide();
  renderOnboardingThemePicker();
  updateOnboardingCurrencySymbols();
  onboardingGoStep(1);

  modal.classList.remove('hidden');
  document.body.classList.add('usp-sheet-open');
}

export function closeOnboardingWizard() {
  $('onboardingModal')?.classList.add('hidden');
  document.body.classList.remove('usp-sheet-open');
}

export function renderTourSlide() {
  const slide = TOUR_SLIDES[currentTourSlide] || TOUR_SLIDES[0];
  const card = $('onbTourCard');
  if (card) {
    card.innerHTML = `
      <div class="flex items-start gap-3">
        <div class="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border border-white/10" style="background:${slide.accent}22; color:${slide.accent}">
          <i class="ph-bold ${slide.icon} text-2xl"></i>
        </div>
        <div class="min-w-0">
          <span class="text-[10px] font-mono uppercase font-bold tracking-wider" style="color:${slide.accent}">${escapeHTML(slide.badge)}</span>
          <h4 class="text-sm sm:text-base font-extrabold text-white mt-0.5">${escapeHTML(slide.title)}</h4>
          <p class="text-xs text-slate-300 mt-1.5 leading-relaxed">${escapeHTML(slide.summary)}</p>
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3.5">
        ${slide.highlights
          .map(
            h => `
          <div class="px-2.5 py-2 rounded-xl bg-slate-950/75 border border-slate-800 text-[11px] text-slate-200 flex items-center gap-1.5">
            <i class="ph-fill ph-check-circle shrink-0" style="color:${slide.accent}"></i>
            <span>${escapeHTML(h)}</span>
          </div>`
          )
          .join('')}
      </div>
    `;
  }

  const dots = $('onbTourDots');
  if (dots) {
    dots.innerHTML = TOUR_SLIDES.map(
      (_, i) => `
      <button type="button" onclick="onboardingSelectTourSlide(${i})" aria-label="Tour slide ${i + 1}"
        class="h-2 rounded-full transition-all ${i === currentTourSlide ? 'w-6 bg-sky-400' : 'w-2 bg-slate-700 hover:bg-slate-500'}"></button>
    `
    ).join('');
  }
}

export function onboardingSelectTourSlide(idx) {
  currentTourSlide = Math.max(0, Math.min(TOUR_SLIDES.length - 1, Number(idx) || 0));
  renderTourSlide();
}

export function onboardingStepTourSlide(delta) {
  currentTourSlide = (currentTourSlide + delta + TOUR_SLIDES.length) % TOUR_SLIDES.length;
  renderTourSlide();
}

export function renderOnboardingThemePicker() {
  const prefs = store.state.preferences || buildDefaultPreferences(1000);
  renderThemePickerGrid($('onbThemeGrid'), prefs.theme, prefs.colorMode, 'onboardingSetTheme');

  const isLight = prefs.colorMode === 'light';
  const darkBtn = $('onbModeDarkBtn');
  const lightBtn = $('onbModeLightBtn');
  if (darkBtn && lightBtn) {
    darkBtn.className = !isLight
      ? 'usp-btn usp-btn-sm flex-1 bg-sky-500 text-white usp-solid-btn'
      : 'usp-btn usp-btn-sm flex-1 bg-slate-800 text-slate-300 border border-slate-700';
    lightBtn.className = isLight
      ? 'usp-btn usp-btn-sm flex-1 bg-sky-500 text-white usp-solid-btn'
      : 'usp-btn usp-btn-sm flex-1 bg-slate-800 text-slate-300 border border-slate-700';
  }
}

export function onboardingSetTheme(themeId) {
  setThemePreset(themeId, false);
  renderOnboardingThemePicker();
}

export function onboardingSetColorMode(mode) {
  setColorMode(mode, false);
  renderOnboardingThemePicker();
}

export function updateOnboardingCurrencySymbols() {
  const code = $('onbCurrencySelect')?.value || store.state.currency || 'USD';
  const c = CURRENCIES[code] || CURRENCIES.USD;
  const sym = c.symbol.trim();
  if ($('onbCurrencySymCash')) $('onbCurrencySymCash').textContent = sym;
  if ($('onbCurrencySymBank')) $('onbCurrencySymBank').textContent = sym;
  if ($('onbCurrencySymBudget')) $('onbCurrencySymBudget').textContent = sym;

  const chipsWrap = $('onbBudgetPresetChips');
  if (chipsWrap) {
    const baseOptionsUSD = [200, 350, 500, 800];
    chipsWrap.innerHTML = baseOptionsUSD
      .map(usd => {
        const local = Math.round(usd * c.rate);
        return `<button type="button" onclick="onboardingFillBudget(${local})" class="usp-btn usp-btn-sm bg-slate-900 hover:bg-slate-800 text-sky-300 border border-slate-700 font-mono">${escapeHTML(formatMoney(local, code))}</button>`;
      })
      .join('');
  }
}

export function onboardingFillBudget(val) {
  const inp = $('onbBudgetInput');
  if (inp) inp.value = String(val);
}

export function onboardingGoStep(step) {
  currentStep = Math.max(1, Math.min(4, Number(step) || 1));

  for (let i = 1; i <= 4; i++) {
    $(`onbStep${i}`)?.classList.toggle('hidden', i !== currentStep);
    const pill = $(`onbStepDot${i}`);
    if (pill) {
      pill.className =
        i === currentStep
          ? 'px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40 whitespace-nowrap'
          : i < currentStep
            ? 'px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 whitespace-nowrap'
            : 'px-2.5 py-1 rounded-lg text-[11px] font-mono text-slate-400 bg-slate-900/70 border border-slate-800 whitespace-nowrap';
    }
  }

  const prevBtn = $('onbPrevBtn');
  const nextBtn = $('onbNextBtn');
  const finishBtn = $('onbFinishBtn');

  if (prevBtn) prevBtn.classList.toggle('hidden', currentStep === 1);
  if (nextBtn) nextBtn.classList.toggle('hidden', currentStep === 4);
  if (finishBtn) finishBtn.classList.toggle('hidden', currentStep !== 4);

  if (currentStep === 2) renderOnboardingThemePicker();
  if (currentStep === 3 || currentStep === 4) updateOnboardingCurrencySymbols();
}

export async function onboardingFinishSetup() {
  const currCode = $('onbCurrencySelect')?.value || 'USD';
  const validCurr = CURRENCIES[currCode] ? currCode : 'USD';
  const c = CURRENCIES[validCurr];

  const cashVal = evalMath($('onbCashInput')?.value ?? '0', true);
  const bankVal = evalMath($('onbBankInput')?.value ?? '0', true);
  const budgetVal = evalMath($('onbBudgetInput')?.value ?? '0', false);

  if (isNaN(cashVal) || cashVal < 0) {
    onboardingGoStep(3);
    showToast('Enter 0 or a valid positive starting Cash balance.', 'warning');
    return;
  }
  if (isNaN(bankVal)) {
    onboardingGoStep(3);
    showToast('Enter a valid starting Bank balance (0 if none).', 'warning');
    return;
  }
  if (isNaN(budgetVal) || budgetVal <= 0) {
    onboardingGoStep(4);
    showToast('Enter a valid positive Monthly Living Budget.', 'warning');
    return;
  }

  // Optional PIN lock setup
  const pin1 = ($('onbPinInput')?.value || '').trim();
  const pin2 = ($('onbPinConfirmInput')?.value || '').trim();
  if (pin1 || pin2) {
    if (!/^\d{4,6}$/.test(pin1)) {
      showToast('PIN must be 4 to 6 numeric digits (or leave both PIN fields blank to skip).', 'warning');
      return;
    }
    if (pin1 !== pin2) {
      showToast('PIN confirmation does not match.', 'warning');
      return;
    }
    try {
      await enableOrUpdatePin(pin1);
    } catch (err) {
      showToast(err.message || 'Could not enable PIN.', 'warning');
      return;
    }
  }

  // Apply Currency
  store.state.currency = validCurr;
  store.state.currencyUpdatedAt = nextOpTs();
  if ($('currencySelector')) $('currencySelector').value = validCurr;

  // Apply real starting Cash & Bank balances (skip overwriting if replaying tour and user didn't change)
  if (!onboardingIsReplay || store.state.expenses.length === 0) {
    setWalletBaseline(
      toUSD(Number(cashVal.toFixed(c.decimals)), validCurr),
      toUSD(Number(bankVal.toFixed(c.decimals)), validCurr),
      'Initial Setup'
    );
  }

  // Apply Campus Fee Opt-Outs
  if (!store.state.preferences) store.state.preferences = buildDefaultPreferences(nextOpTs());
  const hiddenSet = new Set(store.state.preferences.hiddenCategories || []);
  const hideRent = Boolean($('onbFreeHostel')?.checked);
  const hideTuition = Boolean($('onbFreeTuition')?.checked);
  if (hideRent) hiddenSet.add('Dorm / Housing & Rent');
  else hiddenSet.delete('Dorm / Housing & Rent');
  if (hideTuition) hiddenSet.add('Tuition & Academic Fees');
  else hiddenSet.delete('Tuition & Academic Fees');
  store.state.preferences.hiddenCategories = Array.from(hiddenSet);
  store.state.preferences.updatedAt = nextOpTs();

  // Apply Monthly Budget
  store.state.budgets.monthlyTotalUSD = toUSD(Number(budgetVal.toFixed(c.decimals)), validCurr);
  store.state.budgets.updatedAt = nextOpTs();

  store.state.onboardingCompleted = true;

  applyPreferencesToDOM();
  populateCategoryDropdowns();
  syncCurrencyLabels();
  syncCustomSelects();
  saveState(true);
  applyFilters();
  closeOnboardingWizard();

  showToast(`Welcome to UniSpend Pro! Your clean ${validCurr} workspace is ready.`, 'success');
}

export function onboardingSkipToCleanStart() {
  store.state.onboardingCompleted = true;
  applyPreferencesToDOM();
  populateCategoryDropdowns();
  syncCurrencyLabels();
  saveState(false);
  applyFilters();
  closeOnboardingWizard();
  showToast('Started with a clean zero-balance workspace. Customize anytime from the header!', 'info');
}
