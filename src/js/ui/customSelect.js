/**
 * Custom App-Native Selection Picker (Mobile Bottom Sheet + Desktop Popover)
 * Replaces mismatched OS/browser <select> wheel & list sliders with a fast,
 * touch-friendly dark-theme picker that stays 100% synced with native <select> elements.
 *
 * @module src/js/ui/customSelect.js
 */

const selectMap = new WeakMap();
const allSelects = new Set();

let portalEl = null;
let backdropEl = null;
let sheetEl = null;
let titleEl = null;
let searchWrapEl = null;
let searchInputEl = null;
let listEl = null;

let activeSelect = null;
let activeTrigger = null;
let focusedOptionIdx = -1;
let isMobileMode = false;

/**
 * Derive a human-readable title for the mobile bottom sheet header.
 */
function getSelectTitle(select) {
  if (select.getAttribute('aria-label')) return select.getAttribute('aria-label');
  if (select.getAttribute('title')) return select.getAttribute('title');
  if (select.id) {
    const label = document.querySelector(`label[for="${select.id}"]`);
    if (label && label.textContent.trim()) return label.textContent.trim().replace(/\*$/, '').trim();
  }
  const prevLabel = select.previousElementSibling;
  if (prevLabel && prevLabel.tagName === 'LABEL' && prevLabel.textContent.trim()) {
    return prevLabel.textContent.trim().replace(/\*$/, '').trim();
  }
  const parentLabel = select.parentElement?.querySelector('label');
  if (parentLabel && parentLabel.textContent.trim()) {
    return parentLabel.textContent.trim().replace(/\*$/, '').trim();
  }
  const mapById = {
    currencySelector: 'Select Currency',
    timeFilter: 'Time Period',
    presetCategoryInput: 'Preset Category',
    presetPaymentInput: 'Payment Account',
    expCategory: 'Expense Category',
    expPayment: 'Payment Account',
    expNeedType: 'Expense Priority',
    calQuickCat: 'Category',
    calQuickPay: 'Payment Account',
    splitCategory: 'Split Category',
    splitPayment: 'Paid From Account',
    iouDirection: 'IOU Direction',
    iouAccount: 'Wallet Account',
    recAccount: 'Bill Account',
    recCategory: 'Bill Category',
    incCategory: 'Income Source',
    incAccount: 'Deposit Account',
    categoryFilter: 'Filter by Category',
    paymentFilter: 'Filter by Account',
    sortFilter: 'Sort Expenses',
    walletTopUpAccount: 'Destination Account',
    walletTransferDir: 'Transfer Direction',
  };
  return mapById[select.id] || 'Select Option';
}

/**
 * Detect visual accent variant from the native select's existing Tailwind classes.
 */
function detectSelectAccent(select) {
  const cls = select.className || '';
  if (cls.includes('emerald')) return 'emerald';
  if (cls.includes('sky')) return 'sky';
  if (cls.includes('indigo')) return 'indigo';
  return 'slate';
}

/**
 * Extract layout-positioning utility classes (width, flex, grid col-span, max-w)
 * so the custom wrapper fits into existing CSS grids & flexbars identically.
 */
function extractLayoutClasses(select) {
  const tokens = (select.className || '').split(/\s+/).filter(Boolean);
  const layoutRegex =
    /^(w-|min-w-|max-w-|flex-|flex$|grow|shrink|col-span-|sm:|md:|lg:|xl:|2xl:|order-|self-)/;
  const keep = [];
  for (const t of tokens) {
    // Keep responsive layout classes (width, flex, col-span), skip color/padding/text classes on wrapper
    if (
      /^(?:(?:sm|md|lg|xl|2xl):)?(?:w-|min-w-|max-w-|flex-1|flex-initial|flex-auto|flex-none|col-span-|shrink|grow)/.test(
        t
      )
    ) {
      keep.push(t);
    } else if (layoutRegex.test(t) && /^flex$/.test(t)) {
      keep.push(t);
    }
  }
  return keep.join(' ');
}

/**
 * Ensure the single shared picker portal exists in document.body.
 */
function ensurePortal() {
  if (portalEl) return;

  portalEl = document.createElement('div');
  portalEl.id = 'uspSelectPortal';
  portalEl.className = 'usp-select-portal hidden';
  portalEl.setAttribute('aria-hidden', 'true');
  portalEl.innerHTML = `
    <div class="usp-select-backdrop" data-usp-close="true"></div>
    <div class="usp-select-panel" role="listbox" tabindex="-1">
      <div class="usp-select-handle" aria-hidden="true"><span></span></div>
      <div class="usp-select-header">
        <span class="usp-select-title">Select Option</span>
        <button type="button" class="usp-select-close" data-usp-close="true" aria-label="Close selector">
          <i class="ph-bold ph-x"></i>
        </button>
      </div>
      <div class="usp-select-search-wrap hidden">
        <i class="ph ph-magnifying-glass usp-select-search-icon"></i>
        <input type="search" class="usp-select-search" placeholder="Search options..." autocomplete="off" spellcheck="false" />
      </div>
      <div class="usp-select-options"></div>
    </div>
  `;

  document.body.appendChild(portalEl);
  backdropEl = portalEl.querySelector('.usp-select-backdrop');
  sheetEl = portalEl.querySelector('.usp-select-panel');
  titleEl = portalEl.querySelector('.usp-select-title');
  searchWrapEl = portalEl.querySelector('.usp-select-search-wrap');
  searchInputEl = portalEl.querySelector('.usp-select-search');
  listEl = portalEl.querySelector('.usp-select-options');

  portalEl.addEventListener('click', e => {
    if (e.target.closest('[data-usp-close]')) {
      closePicker();
      return;
    }
    const optBtn = e.target.closest('.usp-select-option');
    if (optBtn && activeSelect) {
      const val = optBtn.getAttribute('data-value');
      chooseValue(val);
    }
  });

  searchInputEl.addEventListener('input', () => {
    renderOptions(searchInputEl.value);
  });

  searchInputEl.addEventListener('keydown', handlePickerKeydown);
  sheetEl.addEventListener('keydown', handlePickerKeydown);

  window.addEventListener(
    'resize',
    () => {
      if (activeSelect) closePicker(false);
    },
    { passive: true }
  );

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && activeSelect) {
      e.stopImmediatePropagation();
      closePicker(true);
    }
  });
}

/**
 * Keyboard navigation inside open picker.
 */
function handlePickerKeydown(e) {
  if (!activeSelect) return;
  const items = Array.from(listEl.querySelectorAll('.usp-select-option:not(.disabled)'));
  if (!items.length) return;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    focusedOptionIdx = (focusedOptionIdx + 1) % items.length;
    highlightOption(items, focusedOptionIdx);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    focusedOptionIdx = (focusedOptionIdx - 1 + items.length) % items.length;
    highlightOption(items, focusedOptionIdx);
  } else if (e.key === 'Home') {
    e.preventDefault();
    focusedOptionIdx = 0;
    highlightOption(items, focusedOptionIdx);
  } else if (e.key === 'End') {
    e.preventDefault();
    focusedOptionIdx = items.length - 1;
    highlightOption(items, focusedOptionIdx);
  } else if (e.key === 'Enter' && focusedOptionIdx >= 0 && items[focusedOptionIdx]) {
    e.preventDefault();
    chooseValue(items[focusedOptionIdx].getAttribute('data-value'));
  }
}

function highlightOption(items, idx) {
  items.forEach((el, i) => el.classList.toggle('is-focused', i === idx));
  const target = items[idx];
  if (target) {
    target.scrollIntoView({ block: 'nearest' });
  }
}

/**
 * Render filtered options into the shared list container.
 */
function renderOptions(query = '') {
  if (!activeSelect || !listEl) return;
  const q = query.trim().toLowerCase();
  const options = Array.from(activeSelect.options);
  const currentVal = activeSelect.value;

  const filtered = q
    ? options.filter(opt => opt.textContent.toLowerCase().includes(q))
    : options;

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="usp-select-empty">No matching options</div>`;
    focusedOptionIdx = -1;
    return;
  }

  const frag = document.createDocumentFragment();
  let selectedIdx = -1;

  filtered.forEach((opt, idx) => {
    const isSelected = opt.value === currentVal;
    if (isSelected) selectedIdx = idx;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `usp-select-option${isSelected ? ' is-selected' : ''}${opt.disabled ? ' disabled' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    btn.setAttribute('data-value', opt.value);
    if (opt.disabled) btn.disabled = true;

    const labelSpan = document.createElement('span');
    labelSpan.className = 'usp-select-option-label';
    labelSpan.textContent = opt.textContent.trim();

    const checkIcon = document.createElement('i');
    checkIcon.className = isSelected
      ? 'ph-fill ph-check-circle usp-select-check'
      : 'ph ph-circle usp-select-check-empty';

    btn.appendChild(labelSpan);
    btn.appendChild(checkIcon);
    frag.appendChild(btn);
  });

  listEl.innerHTML = '';
  listEl.appendChild(frag);
  focusedOptionIdx = selectedIdx >= 0 ? selectedIdx : 0;
}

/**
 * Apply selected value to the underlying native <select> and dispatch native change/input events.
 */
function chooseValue(value) {
  if (!activeSelect) return;
  const sel = activeSelect;
  const prevVal = sel.value;
  sel.value = value;
  updateTriggerDisplay(sel);
  closePicker(true);

  if (prevVal !== value) {
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

/**
 * Open picker in Mobile Bottom Sheet mode (< 768px) or Desktop Floating Popover mode (>= 768px).
 */
function openPicker(select, trigger) {
  ensurePortal();

  if (activeSelect === select) {
    closePicker(true);
    return;
  }

  activeSelect = select;
  activeTrigger = trigger;
  isMobileMode = window.innerWidth < 768;

  const accent = detectSelectAccent(select);
  sheetEl.setAttribute('data-accent', accent);
  portalEl.classList.toggle('is-mobile', isMobileMode);
  portalEl.classList.toggle('is-desktop', !isMobileMode);

  titleEl.textContent = getSelectTitle(select);

  // Show instant search box automatically for long lists (e.g., 18 Categories, 10 Currencies)
  const showSearch = select.options.length >= 8;
  searchWrapEl.classList.toggle('hidden', !showSearch);
  searchInputEl.value = '';

  renderOptions('');

  trigger.setAttribute('aria-expanded', 'true');
  trigger.classList.add('is-open');

  // Reset inline positioning before measuring
  sheetEl.style.top = '';
  sheetEl.style.left = '';
  sheetEl.style.width = '';
  sheetEl.style.maxHeight = '';

  portalEl.classList.remove('hidden');
  portalEl.setAttribute('aria-hidden', 'false');

  if (!isMobileMode) {
    positionDesktopPopover(trigger);
  } else {
    document.body.classList.add('usp-sheet-open');
  }

  // Trigger CSS transition on next frame
  requestAnimationFrame(() => {
    portalEl.classList.add('is-visible');
    const selectedEl = listEl.querySelector('.usp-select-option.is-selected');
    if (selectedEl) {
      selectedEl.scrollIntoView({ block: 'center' });
    }
    if (showSearch && !isMobileMode) {
      searchInputEl.focus({ preventScroll: true });
    } else {
      sheetEl.focus({ preventScroll: true });
    }
  });
}

/**
 * Anchor floating popover cleanly next to trigger on desktop, auto-flipping near viewport edges.
 */
function positionDesktopPopover(trigger) {
  const rect = trigger.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 10;
  const minW = Math.max(rect.width, 210);
  const maxW = Math.min(340, vw - margin * 2);
  const width = Math.min(Math.max(minW, rect.width), maxW);

  let left = rect.left;
  if (left + width > vw - margin) {
    left = Math.max(margin, vw - width - margin);
  }

  const spaceBelow = vh - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const openAbove = spaceBelow < 240 && spaceAbove > spaceBelow;
  const availH = Math.min(340, Math.max(160, (openAbove ? spaceAbove : spaceBelow) - 8));

  sheetEl.style.width = `${Math.round(width)}px`;
  sheetEl.style.left = `${Math.round(left)}px`;
  sheetEl.style.maxHeight = `${Math.round(availH)}px`;

  if (openAbove) {
    sheetEl.style.top = 'auto';
    sheetEl.style.bottom = `${Math.round(vh - rect.top + 6)}px`;
  } else {
    sheetEl.style.bottom = 'auto';
    sheetEl.style.top = `${Math.round(rect.bottom + 6)}px`;
  }
}

/**
 * Close the open picker cleanly.
 */
function closePicker(restoreFocus = false) {
  if (!portalEl || !activeSelect) return;

  const prevTrigger = activeTrigger;
  if (prevTrigger) {
    prevTrigger.setAttribute('aria-expanded', 'false');
    prevTrigger.classList.remove('is-open');
  }

  activeSelect = null;
  activeTrigger = null;
  focusedOptionIdx = -1;

  portalEl.classList.remove('is-visible');
  document.body.classList.remove('usp-sheet-open');

  // Fast hide without waiting on slow timers
  setTimeout(() => {
    if (!activeSelect && portalEl) {
      portalEl.classList.add('hidden');
      portalEl.setAttribute('aria-hidden', 'true');
    }
  }, 140);

  if (restoreFocus && prevTrigger) {
    prevTrigger.focus({ preventScroll: true });
  }
}

/**
 * Sync the visual label of a single upgraded <select>.
 */
export function updateTriggerDisplay(select) {
  const entry = selectMap.get(select);
  if (!entry) return;
  const opt = select.options[select.selectedIndex] || select.options[0];
  entry.labelEl.textContent = opt ? opt.textContent.trim() : 'Select...';
  entry.trigger.disabled = Boolean(select.disabled);
}

/**
 * Sync all upgraded custom select triggers (safe to call after programmatic changes).
 */
export function syncCustomSelects() {
  allSelects.forEach(select => updateTriggerDisplay(select));
}

/**
 * Upgrade a single native <select> into the matching custom picker.
 */
function enhanceSelect(select) {
  if (!select || selectMap.has(select) || select.multiple) return;

  const accent = detectSelectAccent(select);
  const layoutClasses = extractLayoutClasses(select);
  const isMono = (select.className || '').includes('font-mono');
  const isBold =
    (select.className || '').includes('font-semibold') ||
    (select.className || '').includes('font-bold');

  const wrapper = document.createElement('div');
  wrapper.className = `usp-select-wrap ${layoutClasses}`.trim();

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = `usp-select-trigger usp-accent-${accent}${isMono ? ' font-mono' : ''}${isBold ? ' font-semibold' : ''}`;
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  if (select.getAttribute('aria-label')) {
    trigger.setAttribute('aria-label', select.getAttribute('aria-label'));
  }
  if (select.getAttribute('title')) {
    trigger.setAttribute('title', select.getAttribute('title'));
  }

  const labelEl = document.createElement('span');
  labelEl.className = 'usp-select-value';

  const caretEl = document.createElement('i');
  caretEl.className = 'ph-bold ph-caret-down usp-select-caret';
  caretEl.setAttribute('aria-hidden', 'true');

  trigger.appendChild(labelEl);
  trigger.appendChild(caretEl);

  // Insert wrapper in exact DOM position of the native <select>
  select.parentNode.insertBefore(wrapper, select);
  wrapper.appendChild(select);
  wrapper.appendChild(trigger);

  select.classList.add('usp-select-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  selectMap.set(select, { wrapper, trigger, labelEl });
  allSelects.add(select);

  // Intercept programmatic `select.value = '...'` so trigger stays 100% live
  const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  if (valueDesc && valueDesc.configurable) {
    Object.defineProperty(select, 'value', {
      configurable: true,
      get() {
        return valueDesc.get.call(this);
      },
      set(val) {
        valueDesc.set.call(this, val);
        updateTriggerDisplay(this);
      },
    });
  }

  // Watch dynamic <option> repopulation (e.g., populateCategoryDropdowns)
  const observer = new MutationObserver(() => updateTriggerDisplay(select));
  observer.observe(select, { childList: true, subtree: true, characterData: true });

  select.addEventListener('change', () => updateTriggerDisplay(select));

  trigger.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    openPicker(select, trigger);
  });

  trigger.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      openPicker(select, trigger);
    }
  });

  updateTriggerDisplay(select);
}

/**
 * Upgrade all native <select> elements across the application.
 */
export function initCustomSelects(root = document) {
  const selects = root.querySelectorAll('select:not(.usp-select-native)');
  selects.forEach(enhanceSelect);
}
