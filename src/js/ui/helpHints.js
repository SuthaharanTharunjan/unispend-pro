/**
 * Contextual Action Help Popover
 * - Desktop: hover / keyboard focus (350ms delay) shows floating tooltip explaining what the button does
 * - Mobile: long-press (450ms hold, cancels on scroll >8px) shows bottom explanation card & suppresses accidental tap
 * - Controlled by `store.state.preferences.helpHintsEnabled` (enabled by default, muteable in 1 tap)
 *
 * @module src/js/ui/helpHints.js
 */

import { store } from '../state/store.js';
import { escapeHTML } from '../core/utils.js';

let popoverEl = null;
let hoverTimer = null;
let longPressTimer = null;
let currentTarget = null;
let touchStartX = 0;
let touchStartY = 0;
let suppressClickUntil = 0;
let initialized = false;

function hintsEnabled() {
  return store.state.preferences?.helpHintsEnabled !== false;
}

function ensurePopover() {
  if (popoverEl && document.body.contains(popoverEl)) return popoverEl;
  popoverEl = document.createElement('div');
  popoverEl.id = 'uspHelpPopover';
  popoverEl.className = 'usp-help-popover';
  popoverEl.setAttribute('role', 'tooltip');
  popoverEl.setAttribute('aria-live', 'polite');
  document.body.appendChild(popoverEl);
  return popoverEl;
}

function getHelpTarget(node) {
  if (!node || !(node instanceof Element)) return null;
  const el = node.closest('[data-help], button[title], a[title], [role="button"][title]');
  if (!el) return null;

  // Migrate native title attribute to data-help on first encounter so browser tooltips don't overlap
  if (!el.hasAttribute('data-help') && el.hasAttribute('title')) {
    const titleVal = (el.getAttribute('title') || '').trim();
    if (titleVal) {
      el.setAttribute('data-help', titleVal);
      el.removeAttribute('title');
    }
  }

  const text = (el.getAttribute('data-help') || '').trim();
  return text ? el : null;
}

function getTargetLabel(el) {
  const explicit = (el.getAttribute('data-help-title') || '').trim();
  if (explicit) return explicit;
  const aria = (el.getAttribute('aria-label') || '').trim();
  if (aria) return aria;
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (text && text.length <= 36) return text;
  return 'Button Action';
}

export function hideHelpHint() {
  if (hoverTimer) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }
  if (longPressTimer) {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  }
  currentTarget = null;
  if (popoverEl) {
    popoverEl.classList.remove('is-visible', 'is-mobile-card');
  }
}

function showDesktopPopover(el) {
  if (!hintsEnabled() || !el || !document.body.contains(el)) return;
  const text = (el.getAttribute('data-help') || '').trim();
  if (!text) return;

  const pop = ensurePopover();
  const label = getTargetLabel(el);
  pop.classList.remove('is-mobile-card');
  pop.innerHTML = `
    <div class="usp-help-title">
      <i class="ph-bold ph-info text-sky-400"></i>
      <span>${escapeHTML(label)}</span>
    </div>
    <div>${escapeHTML(text)}</div>
  `;

  // Temporarily display off-screen to measure accurately
  pop.style.left = '-9999px';
  pop.style.top = '-9999px';
  pop.classList.add('is-visible');

  const rect = el.getBoundingClientRect();
  const popRect = pop.getBoundingClientRect();
  const margin = 10;

  let top = rect.top - popRect.height - 10;
  if (top < margin) {
    top = rect.bottom + 10;
  }
  if (top + popRect.height > window.innerHeight - margin) {
    top = Math.max(margin, window.innerHeight - popRect.height - margin);
  }

  let left = rect.left + rect.width / 2 - popRect.width / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));

  pop.style.top = `${Math.round(top)}px`;
  pop.style.left = `${Math.round(left)}px`;
}

function showMobileHelpCard(el) {
  if (!hintsEnabled() || !el || !document.body.contains(el)) return;
  const text = (el.getAttribute('data-help') || '').trim();
  if (!text) return;

  const pop = ensurePopover();
  const label = getTargetLabel(el);
  pop.style.left = '';
  pop.style.top = '';
  pop.classList.add('is-mobile-card', 'is-visible');
  pop.innerHTML = `
    <div class="usp-help-title">
      <i class="ph-bold ph-hand-pointing text-sky-400"></i>
      <span>${escapeHTML(label)}</span>
    </div>
    <div>${escapeHTML(text)}</div>
    <div class="usp-help-hint-foot">Long-press hint • Tap anywhere to close (or mute via ? in header)</div>
  `;

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(12);
    } catch (_) {}
  }
}

export function initHelpHints() {
  if (initialized) return;
  initialized = true;
  ensurePopover();

  // Desktop hover
  document.addEventListener('mouseover', e => {
    if (!hintsEnabled()) return;
    const target = getHelpTarget(e.target);
    if (!target) return;
    if (target === currentTarget) return;

    hideHelpHint();
    currentTarget = target;
    hoverTimer = setTimeout(() => {
      if (currentTarget === target) {
        showDesktopPopover(target);
      }
    }, 350);
  });

  document.addEventListener('mouseout', e => {
    if (!currentTarget) return;
    const related = e.relatedTarget;
    if (related && currentTarget.contains(related)) return;
    hideHelpHint();
  });

  // Keyboard focus accessibility
  document.addEventListener('focusin', e => {
    if (!hintsEnabled()) return;
    const target = getHelpTarget(e.target);
    if (!target) return;
    hideHelpHint();
    currentTarget = target;
    hoverTimer = setTimeout(() => {
      if (currentTarget === target && document.activeElement === target) {
        showDesktopPopover(target);
      }
    }, 450);
  });

  document.addEventListener('focusout', () => {
    hideHelpHint();
  });

  // Mobile long-press
  document.addEventListener(
    'touchstart',
    e => {
      if (popoverEl && popoverEl.classList.contains('is-mobile-card') && popoverEl.classList.contains('is-visible')) {
        hideHelpHint();
      }
      if (!hintsEnabled() || e.touches.length !== 1) return;
      const target = getHelpTarget(e.target);
      if (!target) return;

      const touch = e.touches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      currentTarget = target;

      if (longPressTimer) clearTimeout(longPressTimer);
      longPressTimer = setTimeout(() => {
        longPressTimer = null;
        if (currentTarget === target) {
          suppressClickUntil = Date.now() + 750;
          showMobileHelpCard(target);
        }
      }, 450);
    },
    { passive: true }
  );

  document.addEventListener(
    'touchmove',
    e => {
      if (!longPressTimer || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - touchStartX);
      const dy = Math.abs(touch.clientY - touchStartY);
      if (dx > 8 || dy > 8) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    },
    { passive: true }
  );

  const cancelTouchHold = () => {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

  document.addEventListener('touchend', cancelTouchHold, { passive: true });
  document.addEventListener('touchcancel', cancelTouchHold, { passive: true });

  // Suppress synthetic click immediately after a mobile long-press hint triggers
  document.addEventListener(
    'click',
    e => {
      if (Date.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (popoverEl && popoverEl.classList.contains('is-visible')) {
        hideHelpHint();
      }
    },
    true
  );

  window.addEventListener('scroll', hideHelpHint, { passive: true, capture: true });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') hideHelpHint();
  });
}
