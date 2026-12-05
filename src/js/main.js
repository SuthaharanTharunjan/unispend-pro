/**
 * UniSpend Pro — Production Application Entry Point
 * Bootstraps global event listeners, delegated action handlers, keyboard shortcuts,
 * contextual help hints, security PIN gate, guided first-run setup, and UI state.
 *
 * @module src/js/main.js
 */

import { $, getLocalISODate } from './core/utils.js';
import { store, loadUnifiedState } from './state/store.js';
import {
  closeSecureDialog,
  handlePinUnlockSubmit,
  handleSecureDialogSecondary,
  handleSecureDialogSubmit,
  isPinEnabled,
  loadSecurityConfig,
  lockAppNow,
  showPinLockOverlay,
} from './core/security.js';
import {
  applyCampusFeePreset,
  applyPreferencesToDOM,
  closeCustomizeModal,
  handleRemovePinLock,
  handleSetupOrChangePin,
  openCustomizeModal,
  resetCustomizationsToDefaults,
  setColorMode,
  setDisplayDensity,
  setThemePreset,
  toggleCategoryVisibility,
  toggleColorMode,
  toggleDashboardSection,
  toggleHelpHints,
} from './ui/customize.js';
import {
  closeOnboardingWizard,
  onboardingFillBudget,
  onboardingFinishSetup,
  onboardingGoStep,
  onboardingSelectTourSlide,
  onboardingSetColorMode,
  onboardingSetTheme,
  onboardingSkipToCleanStart,
  onboardingStepTourSlide,
  openOnboardingWizard,
  updateOnboardingCurrencySymbols,
} from './ui/onboarding.js';
import { initHelpHints } from './ui/helpHints.js';

import { updateDashboard } from './features/dashboard.js';
import {
  adjustNoteCount,
  applyNoteCounterToWallet,
  clearNoteCounter,
  closeWalletModal,
  handleWalletCalibrate,
  handleWalletTopUp,
  handleWalletTransfer,
  openWalletModal,
  reconcileWalletWithLedger,
  setFormPaymentQuick,
  setNoteCount,
  toggleMagicPayMode,
  updateFormWalletHint,
} from './features/wallet.js';
import {
  deleteCustomPreset,
  deleteExpense,
  editExpense,
  handleAddCustomPreset,
  handleAmountMathPreview,
  handleMagicBarPreview,
  handleMagicBarSubmit,
  repeatExpenseToday,
  resetExpenseForm,
  saveExpense,
  switchExpenseAccount,
  toggleCustomPresetDrawer,
  togglePresetDeleteMode,
  triggerQuickPreset,
} from './features/expenses.js';
import {
  boostGoal,
  closePartialIouModal,
  copyIouReminder,
  deleteGoal,
  deleteIncome,
  deleteIou,
  deleteRecurring,
  handleAddDirectIou,
  handleAddGoal,
  handleAddIncome,
  handleAddRecurring,
  handlePartialIouSubmit,
  handleSplitBill,
  logRecurringThisMonth,
  openPartialIouModal,
  runAffordabilityCheck,
  settleIou,
  switchIncomeAccount,
  switchRecurringAccount,
  updateSplitPreview,
} from './features/studentHub.js';
import {
  changeCalendarMonth,
  filterLedgerByCategory,
  handleCalendarQuickLog,
  jumpCalendarToToday,
  jumpToFullFormWithSelectedDate,
  openCalendarOnDate,
  renderAnalyticsTab,
  selectCalendarDay,
  setTrendGrouping,
} from './features/analytics.js';
import {
  applyDevicePairingKey,
  connectAndSyncGist,
  copyDevicePairingKey,
  copyGistId,
  disconnectCloudSync,
  handleSyncInputAutoDetect,
  loadSyncConfig,
  pullFromActiveCloud,
  syncNowManual,
  syncWithCloud,
  toggleSessionOnlyToken,
  toggleTokenVisibility,
} from './features/cloudSync.js';
import {
  exportEncryptedVaultJSON,
  exportFullVaultJSON,
  exportToCSV,
  handleCSVUpload,
  handleDragLeave,
  handleDragOver,
  handleDrop,
  handleJSONVaultUpload,
  renderRecoverySnapshots,
  restoreSnapshot,
  toggleAutoCsvSetting,
} from './features/dataShield.js';
import {
  applyFilters,
  clearAllDataWithProtection,
  closeBudgetModal,
  closeSyncModal,
  handleCurrencyChange,
  handleSearchInputDebounced,
  openBudgetModal,
  openSyncModal,
  populateCategoryDropdowns,
  quickJumpToAddExpense,
  refreshMidnightDateIfIdle,
  renderExpenseLedger,
  resetDefaultBudgets,
  resetLedgerFilters,
  saveBudgetSettings,
  switchTab,
  syncCurrencyLabels,
} from './ui/renderers.js';
import { initCustomSelects, syncCustomSelects } from './ui/customSelect.js';

/**
 * Expose declarative UI event handlers for HTML template bindings.
 */
Object.assign(window, {
  // Core date helper
  getLocalISODate,

  // Security & PIN Lock / In-App Secure Dialog
  closeSecureDialog,
  handlePinUnlockSubmit,
  handleSecureDialogSecondary,
  handleSecureDialogSubmit,
  lockAppNow,

  // Customization Studio, Themes & Preferences
  applyCampusFeePreset,
  closeCustomizeModal,
  handleRemovePinLock,
  handleSetupOrChangePin,
  openCustomizeModal,
  resetCustomizationsToDefaults,
  setColorMode,
  setDisplayDensity,
  setThemePreset,
  toggleCategoryVisibility,
  toggleColorMode,
  toggleDashboardSection,
  toggleHelpHints,

  // First-Run Welcome Tour & Guided Setup
  closeOnboardingWizard,
  onboardingFillBudget,
  onboardingFinishSetup,
  onboardingGoStep,
  onboardingSelectTourSlide,
  onboardingSetColorMode,
  onboardingSetTheme,
  onboardingSkipToCleanStart,
  onboardingStepTourSlide,
  openOnboardingWizard,
  updateOnboardingCurrencySymbols,

  // Dashboard
  updateDashboard,

  // Wallet & banknote counter
  adjustNoteCount,
  applyNoteCounterToWallet,
  clearNoteCounter,
  closeWalletModal,
  handleWalletCalibrate,
  handleWalletTopUp,
  handleWalletTransfer,
  openWalletModal,
  reconcileWalletWithLedger,
  setFormPaymentQuick,
  setNoteCount,
  toggleMagicPayMode,
  updateFormWalletHint,

  // Presets, Magic Bar & Expense CRUD
  handleAddCustomPreset,
  handleAmountMathPreview,
  handleMagicBarPreview,
  handleMagicBarSubmit,
  resetExpenseForm,
  saveExpense,
  toggleCustomPresetDrawer,
  togglePresetDeleteMode,
  triggerQuickPreset,

  // Student Hub
  closePartialIouModal,
  handleAddDirectIou,
  handleAddGoal,
  handleAddIncome,
  handleAddRecurring,
  handlePartialIouSubmit,
  handleSplitBill,
  openPartialIouModal,
  runAffordabilityCheck,
  updateSplitPreview,

  // Analytics & Calendar
  changeCalendarMonth,
  handleCalendarQuickLog,
  jumpCalendarToToday,
  jumpToFullFormWithSelectedDate,
  openCalendarOnDate,
  selectCalendarDay,
  setTrendGrouping,

  // Cloud Sync
  applyDevicePairingKey,
  connectAndSyncGist,
  copyDevicePairingKey,
  copyGistId,
  disconnectCloudSync,
  handleSyncInputAutoDetect,
  pullFromActiveCloud,
  syncNowManual,
  syncWithCloud,
  toggleSessionOnlyToken,
  toggleTokenVisibility,

  // Data Shield
  exportEncryptedVaultJSON,
  exportFullVaultJSON,
  exportToCSV,
  handleCSVUpload,
  handleDragLeave,
  handleDragOver,
  handleDrop,
  handleJSONVaultUpload,
  toggleAutoCsvSetting,

  // UI Navigation, Filters & Modals
  applyFilters,
  clearAllDataWithProtection,
  closeBudgetModal,
  closeSyncModal,
  handleCurrencyChange,
  handleSearchInputDebounced,
  openBudgetModal,
  openSyncModal,
  quickJumpToAddExpense,
  resetDefaultBudgets,
  resetLedgerFilters,
  saveBudgetSettings,
  switchTab,
});

/**
 * Global keyboard shortcuts:
 * - Escape: close open modals
 * - '/': focus Magic Bar on Overview
 * - 'c': open Calendar on today
 * - 'w': open Wallet modal
 */
function setupKeyboardShortcuts() {
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if ($('securePromptModal') && !$('securePromptModal').classList.contains('hidden')) {
        closeSecureDialog(null);
        return;
      }
      closeSyncModal();
      closeBudgetModal();
      closeWalletModal();
      closeCustomizeModal();
      closePartialIouModal();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const modalOpen = [
      'syncModal',
      'budgetModal',
      'walletModal',
      'customizeModal',
      'onboardingModal',
      'partialIouModal',
      'pinLockOverlay',
      'securePromptModal',
    ].some(id => $(id) && !$(id).classList.contains('hidden'));
    if (modalOpen) return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === '/') {
      e.preventDefault();
      switchTab('overview');
      $('magicBarInput')?.focus();
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      openCalendarOnDate(getLocalISODate());
    } else if (e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      openWalletModal('overview');
    }
  });
}

/**
 * Responsive chart redraw, midnight date refresh, and cloud sync reconnect hooks.
 */
function setupLifecycleListeners() {
  let lastWindowWidth = window.innerWidth;
  let wasMobileLedger = window.innerWidth < 640;
  let resizeDebounceTimer = null;

  window.addEventListener(
    'resize',
    () => {
      if (Math.abs(window.innerWidth - lastWindowWidth) < 25) return;
      lastWindowWidth = window.innerWidth;
      if (resizeDebounceTimer) clearTimeout(resizeDebounceTimer);
      resizeDebounceTimer = setTimeout(() => {
        if (store.activeTab === 'analytics') renderAnalyticsTab();
        const isNowMobile = window.innerWidth < 640;
        if (isNowMobile !== wasMobileLedger) {
          wasMobileLedger = isNowMobile;
          if (store.activeTab === 'history') renderExpenseLedger();
          else store.dirtyTabs.history = true;
        }
      }, 180);
    },
    { passive: true }
  );

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      refreshMidnightDateIfIdle();
      if (store.syncConfig.mode === 'gist' && store.syncConfig.gistToken && store.syncConfig.gistId) {
        if (store.hasPendingCloudPush) {
          syncWithCloud(false);
        } else {
          pullFromActiveCloud(false);
        }
      }
    }
  });

  window.addEventListener('online', () => {
    if (store.syncConfig.mode === 'gist' && store.syncConfig.gistToken && store.syncConfig.gistId) {
      syncWithCloud(false);
    }
  });
}

/**
 * Delegated click handler for dynamically rendered `[data-action]` elements.
 */
function setupDelegatedActions() {
  document.addEventListener('click', e => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    const id = target.getAttribute('data-id');

    switch (action) {
      case 'deletePreset':
        e.stopPropagation();
        deleteCustomPreset(id);
        break;
      case 'switchExpAccount':
        e.stopPropagation();
        switchExpenseAccount(id);
        break;
      case 'switchIncAccount':
        e.stopPropagation();
        switchIncomeAccount(id);
        break;
      case 'switchRecAccount':
        e.stopPropagation();
        switchRecurringAccount(id);
        break;
      case 'repeatExpense':
        repeatExpenseToday(id);
        break;
      case 'editExpense':
        editExpense(id);
        break;
      case 'deleteExpense':
        deleteExpense(id);
        break;
      case 'copyIou':
        copyIouReminder(id);
        break;
      case 'partialIou':
        openPartialIouModal(id);
        break;
      case 'settleIou':
        settleIou(id);
        break;
      case 'settleIouCash':
        settleIou(id, 'cash');
        break;
      case 'settleIouBank':
        settleIou(id, 'bank');
        break;
      case 'deleteIou':
        deleteIou(id);
        break;
      case 'logRecurring':
        logRecurringThisMonth(id);
        break;
      case 'logRecurringDate':
        logRecurringThisMonth(id, target.getAttribute('data-ym'), target.getAttribute('data-date'));
        break;
      case 'deleteRecurring':
        deleteRecurring(id);
        break;
      case 'deleteIncome':
        deleteIncome(id);
        break;
      case 'deleteGoal':
        deleteGoal(id);
        break;
      case 'boostGoal':
        boostGoal(id, Number(target.getAttribute('data-delta')) || 10);
        break;
      case 'filterCat':
        filterLedgerByCategory(id);
        break;
      case 'restoreSnapshot':
        restoreSnapshot(id);
        break;
      default:
        break;
    }
  });
}

/**
 * Initialize UniSpend Pro once the DOM is ready.
 */
function bootstrapApp() {
  setupKeyboardShortcuts();
  setupLifecycleListeners();
  setupDelegatedActions();

  loadSecurityConfig();
  loadUnifiedState();
  applyPreferencesToDOM();
  populateCategoryDropdowns();
  loadSyncConfig();

  const currencySel = $('currencySelector');
  if (currencySel) currencySel.value = store.state.currency;
  const autoCsvEl = $('autoCsvToggle');
  if (autoCsvEl) autoCsvEl.checked = store.state.autoCsv;
  const modalAutoCsvEl = $('modalAutoCsvToggle');
  if (modalAutoCsvEl) modalAutoCsvEl.checked = store.state.autoCsv;
  const expDateEl = $('expDate');
  if (expDateEl) expDateEl.value = getLocalISODate();

  // Upgrade all native <select> elements to the matching sheet/popover picker
  initCustomSelects();
  syncCustomSelects();

  // Enable PC hover & mobile long-press contextual button explanations
  initHelpHints();

  syncCurrencyLabels();
  renderRecoverySnapshots();
  applyFilters();

  const launchFirstRunIfNeeded = () => {
    if (!store.state.onboardingCompleted) {
      openOnboardingWizard(false);
    }
  };

  if (isPinEnabled()) {
    showPinLockOverlay(launchFirstRunIfNeeded);
  } else {
    launchFirstRunIfNeeded();
  }

  if (store.syncConfig.mode === 'gist' && store.syncConfig.gistToken && store.syncConfig.gistId) {
    syncWithCloud(false);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapApp);
} else {
  bootstrapApp();
}
