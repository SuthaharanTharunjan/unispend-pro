/**
 * Security, Cryptography, Safe JSON Parsing, GitHub API Validation & PIN Lock Engine
 * Uses Web Crypto API (PBKDF2-SHA256 + AES-256-GCM) with zero external dependencies.
 *
 * @module src/js/core/security.js
 */

import { $ } from './utils.js';

export const STORAGE_KEY_SECURITY = 'unispend_pro_security_v1';
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB hard cap
export const MAX_REMOTE_VAULT_BYTES = 5 * 1024 * 1024; // 5 MB remote gist cap
export const MAX_SAFE_FINANCIAL_USD = 1e9;
const PBKDF2_ITERATIONS = 150000;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const GITHUB_GISTS_ORIGIN = 'https://api.github.com/gists';
const GIST_ID_HEX_REGEX = /^[a-fA-F0-9]{16,40}$/;
const GITHUB_TOKEN_REGEX = /^[A-Za-z0-9_]{20,255}$/;

let securityState = {
  pinEnabled: false,
  pinRecord: null, // { salt, hash, iter, alg }
  failedAttempts: 0,
  lockedUntilTs: 0,
};

let appUnlockedInSession = false;
let lockCountdownTimer = null;
let onUnlockSuccessCallback = null;

/**
 * Recursively strip prototype-polluting keys from any parsed JSON value.
 */
export function stripDangerousKeys(value, depth = 0) {
  if (depth > 25 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map(item => stripDangerousKeys(item, depth + 1));
  }
  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    clean[key] = stripDangerousKeys(val, depth + 1);
  }
  return clean;
}

/**
 * Safe JSON.parse that rejects prototype pollution keys (__proto__, constructor, prototype).
 */
export function safeJsonParse(rawText) {
  if (typeof rawText !== 'string') {
    throw new Error('Expected JSON string');
  }
  if (rawText.length > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Payload exceeds maximum allowed size (5 MB)');
  }
  const parsed = JSON.parse(rawText, (key, val) => {
    if (DANGEROUS_KEYS.has(key)) return undefined;
    return val;
  });
  return stripDangerousKeys(parsed);
}

/**
 * Clamp and validate numeric financial inputs so NaN / Infinity / extreme values cannot corrupt state.
 */
export function clampFiniteNumber(raw, { min = 0, max = MAX_SAFE_FINANCIAL_USD, fallback = 0 } = {}) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

/**
 * Validate uploaded File size before reading into memory.
 */
export function validateUploadFileSize(file, maxBytes = MAX_IMPORT_FILE_BYTES) {
  if (!file) return { ok: false, reason: 'No file selected.' };
  if (typeof file.size === 'number' && file.size > maxBytes) {
    const mb = (maxBytes / (1024 * 1024)).toFixed(0);
    return { ok: false, reason: `File exceeds the ${mb} MB safety limit.` };
  }
  return { ok: true };
}

/**
 * Strict hex Gist ID validation (16-40 hex characters).
 */
export function isValidGitHubGistId(id) {
  return typeof id === 'string' && GIST_ID_HEX_REGEX.test(id.trim());
}

/**
 * Validate GitHub Personal Access Token format (non-empty printable token, no spaces/control chars).
 */
export function isPlausibleGitHubToken(token) {
  if (typeof token !== 'string') return false;
  const cleaned = token.trim();
  if (!GITHUB_TOKEN_REGEX.test(cleaned)) return false;
  return true;
}

/**
 * Strictly construct an allowlisted GitHub Gist API URL, preventing SSRF or path traversal.
 */
export function buildGitHubGistUrl(gistId = '', query = '') {
  if (!gistId) {
    const base = query ? `${GITHUB_GISTS_ORIGIN}?${query}` : GITHUB_GISTS_ORIGIN;
    const u = new URL(base);
    if (u.origin !== 'https://api.github.com' || !u.pathname.startsWith('/gists')) {
      throw new Error('Blocked non-allowlisted API URL');
    }
    return u.toString();
  }
  const cleanId = String(gistId).trim();
  if (!isValidGitHubGistId(cleanId)) {
    throw new Error('Invalid GitHub Gist ID format (expected 16-40 hex characters)');
  }
  const u = new URL(`${GITHUB_GISTS_ORIGIN}/${cleanId}`);
  if (u.origin !== 'https://api.github.com' || u.pathname !== `/gists/${cleanId}`) {
    throw new Error('Blocked malformed Gist API path');
  }
  return u.toString();
}

/**
 * Sanitize error messages so tokens, headers, or raw stack internals are never echoed to users.
 */
export function sanitizeApiError(err, httpStatus = null) {
  if (err && err.name === 'AbortError') {
    return 'GitHub request timed out. Check your internet connection and retry.';
  }
  if (httpStatus === 401) {
    return 'GitHub rejected the token (401 Unauthorized). Check that your token is valid and not expired.';
  }
  if (httpStatus === 403) {
    return 'GitHub denied access (403 Forbidden). Ensure your token has the "gist" permission and rate limit is not exceeded.';
  }
  if (httpStatus === 404) {
    return 'Vault Gist not found (404). Verify the Gist ID or clear the ID field to auto-find your vault.';
  }
  if (httpStatus === 422) {
    return 'GitHub rejected the vault update (422). Verify your token permissions and try again.';
  }
  if (typeof httpStatus === 'number' && httpStatus >= 500) {
    return `GitHub service is temporarily unavailable (HTTP ${httpStatus}). Try again shortly.`;
  }
  const rawMsg = String((err && err.message) || '');
  // Scrub any token-like strings just in case
  const safeMsg = rawMsg
    .replace(/(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]+/g, '[redacted-token]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]');
  if (safeMsg && safeMsg.length <= 140 && !safeMsg.includes('http')) {
    return safeMsg;
  }
  return 'Cloud sync failed. Check your connection, token, and Gist ID.';
}

/* ============================================================================
   Web Crypto API Helpers (PBKDF2-SHA256 & AES-256-GCM)
   ============================================================================ */

export function isWebCryptoAvailable() {
  return Boolean(typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.getRandomValues === 'function');
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function deriveAesKey(passphrase, saltBytes, iterations = PBKDF2_ITERATIONS, usages = ['encrypt', 'decrypt']) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(String(passphrase)),
    { name: 'PBKDF2' },
    false,
    ['deriveKey', 'deriveBits']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

/**
 * Derive a salted PBKDF2-SHA256 hash for a 4-6 digit PIN.
 */
export async function hashPin(pin, existingSaltB64 = null, iterations = PBKDF2_ITERATIONS) {
  if (!isWebCryptoAvailable()) {
    throw new Error('Secure browser cryptography is unavailable in this environment.');
  }
  const cleanPin = String(pin || '').trim();
  if (!/^\d{4,6}$/.test(cleanPin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const saltBytes = existingSaltB64 ? base64ToBytes(existingSaltB64) : crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(cleanPin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    alg: 'PBKDF2-SHA256',
    iter: iterations,
    salt: bytesToBase64(saltBytes),
    hash: bytesToBase64(new Uint8Array(bits)),
  };
}

/**
 * Constant-time PIN verification against stored PBKDF2-SHA256 record.
 */
export async function verifyPin(pin, record) {
  if (!record || !record.salt || !record.hash) return false;
  try {
    const derived = await hashPin(pin, record.salt, Number(record.iter) || PBKDF2_ITERATIONS);
    return constantTimeEqual(base64ToBytes(derived.hash), base64ToBytes(record.hash));
  } catch (e) {
    return false;
  }
}

/**
 * Encrypt arbitrary string payload using PBKDF2-SHA256 + AES-256-GCM authenticated encryption.
 */
export async function encryptPayloadWithPassphrase(plaintext, passphrase) {
  if (!isWebCryptoAvailable()) {
    throw new Error('Browser Web Crypto API is required for encryption.');
  }
  const pass = String(passphrase || '');
  if (pass.length < 4) {
    throw new Error('Passphrase must be at least 4 characters.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(pass, salt, PBKDF2_ITERATIONS, ['encrypt']);
  const encoded = new TextEncoder().encode(String(plaintext));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  return {
    format: 'unispend_encrypted_v2',
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

/**
 * Decrypt an AES-256-GCM encrypted envelope back to UTF-8 string.
 */
export async function decryptPayloadWithPassphrase(envelope, passphrase) {
  if (!isWebCryptoAvailable()) {
    throw new Error('Browser Web Crypto API is required for decryption.');
  }
  if (
    !envelope ||
    typeof envelope !== 'object' ||
    envelope.alg !== 'AES-256-GCM' ||
    !envelope.salt ||
    !envelope.iv ||
    !envelope.ct
  ) {
    throw new Error('Unsupported or corrupted encrypted format.');
  }
  const iter = Math.min(500000, Math.max(10000, Number(envelope.iter) || PBKDF2_ITERATIONS));
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const key = await deriveAesKey(String(passphrase || ''), salt, iter, ['decrypt']);
  try {
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return new TextDecoder().decode(plainBuf);
  } catch (e) {
    throw new Error('Incorrect passphrase or corrupted encrypted data.');
  }
}

/**
 * Create a compact encrypted pairing string (`unispend_pair_v2:<base64url>`).
 */
export async function createEncryptedPairingBundle(token, gistId, passphrase) {
  const payload = JSON.stringify({ token, gistId, createdAt: Date.now() });
  const env = await encryptPayloadWithPassphrase(payload, passphrase);
  const compact = btoa(JSON.stringify(env));
  return `unispend_pair_v2:${compact}`;
}

/**
 * Decrypt an encrypted `unispend_pair_v2:` pairing string.
 */
export async function decryptEncryptedPairingBundle(rawKey, passphrase) {
  const stripped = String(rawKey || '').trim().replace(/^unispend_pair_v2:/i, '').replace(/\s+/g, '');
  const env = safeJsonParse(atob(stripped));
  const plain = await decryptPayloadWithPassphrase(env, passphrase);
  const data = safeJsonParse(plain);
  if (!data || !data.token || !data.gistId) {
    throw new Error('Decrypted pairing bundle is incomplete.');
  }
  return { token: String(data.token), gistId: String(data.gistId) };
}

/* ============================================================================
   Local PIN Lock State, Cooldown & UI Overlay Controller
   ============================================================================ */

export function loadSecurityConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SECURITY);
    if (raw) {
      const parsed = safeJsonParse(raw);
      if (parsed && typeof parsed === 'object') {
        securityState = {
          pinEnabled: Boolean(parsed.pinEnabled && parsed.pinRecord && parsed.pinRecord.hash),
          pinRecord: parsed.pinRecord || null,
          failedAttempts: clampFiniteNumber(parsed.failedAttempts, { min: 0, max: 100, fallback: 0 }),
          lockedUntilTs: clampFiniteNumber(parsed.lockedUntilTs, { min: 0, max: 1e15, fallback: 0 }),
        };
      }
    }
  } catch (e) {
    securityState = { pinEnabled: false, pinRecord: null, failedAttempts: 0, lockedUntilTs: 0 };
  }
  syncHeaderLockButton();
  return securityState;
}

function saveSecurityConfig() {
  try {
    localStorage.setItem(STORAGE_KEY_SECURITY, JSON.stringify(securityState));
  } catch (e) {}
  syncHeaderLockButton();
}

export function isPinEnabled() {
  return Boolean(securityState.pinEnabled && securityState.pinRecord && securityState.pinRecord.hash);
}

export function isAppLocked() {
  return isPinEnabled() && !appUnlockedInSession;
}

export function syncHeaderLockButton() {
  const enabled = isPinEnabled();
  const pcBtn = $('headerLockBtn');
  const mobBtn = $('mobHeaderLockBtn');
  if (pcBtn) pcBtn.classList.toggle('hidden', !enabled);
  if (mobBtn) mobBtn.classList.toggle('hidden', !enabled);
  const statusEl = $('securityPinStatusBadge');
  if (statusEl) {
    statusEl.textContent = enabled ? 'PIN Active' : 'No PIN Set';
    statusEl.className = enabled
      ? 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
      : 'text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-slate-800 text-slate-400 border border-slate-700';
  }
  const removeBtn = $('btnRemovePinLock');
  if (removeBtn) removeBtn.classList.toggle('hidden', !enabled);
  const setupBtnLabel = $('btnSetupPinLabel');
  if (setupBtnLabel) setupBtnLabel.textContent = enabled ? 'Change PIN' : 'Enable PIN Lock';
}

export async function enableOrUpdatePin(newPin) {
  const record = await hashPin(newPin);
  securityState.pinEnabled = true;
  securityState.pinRecord = record;
  securityState.failedAttempts = 0;
  securityState.lockedUntilTs = 0;
  appUnlockedInSession = true;
  saveSecurityConfig();
  return true;
}

export async function disablePinLock(currentPin) {
  if (!isPinEnabled()) return true;
  const ok = await verifyPin(currentPin, securityState.pinRecord);
  if (!ok) {
    throw new Error('Current PIN is incorrect.');
  }
  securityState = { pinEnabled: false, pinRecord: null, failedAttempts: 0, lockedUntilTs: 0 };
  appUnlockedInSession = true;
  saveSecurityConfig();
  return true;
}

export function showPinLockOverlay(onUnlocked = null) {
  if (!isPinEnabled()) {
    if (typeof onUnlocked === 'function') onUnlocked();
    return;
  }
  appUnlockedInSession = false;
  onUnlockSuccessCallback = onUnlocked;
  const overlay = $('pinLockOverlay');
  if (!overlay) return;
  overlay.classList.remove('hidden');
  document.body.classList.add('usp-sheet-open');
  const inp = $('pinUnlockInput');
  if (inp) {
    inp.value = '';
    setTimeout(() => inp.focus(), 60);
  }
  updatePinLockCooldownUI();
}

export function lockAppNow() {
  if (!isPinEnabled()) return;
  showPinLockOverlay(null);
}

function updatePinLockCooldownUI() {
  const errEl = $('pinUnlockError');
  const btn = $('pinUnlockSubmitBtn');
  const inp = $('pinUnlockInput');
  if (lockCountdownTimer) {
    clearInterval(lockCountdownTimer);
    lockCountdownTimer = null;
  }
  const now = Date.now();
  if (securityState.lockedUntilTs > now) {
    const tick = () => {
      const remSec = Math.ceil((securityState.lockedUntilTs - Date.now()) / 1000);
      if (remSec <= 0) {
        clearInterval(lockCountdownTimer);
        lockCountdownTimer = null;
        if (errEl) errEl.textContent = '';
        if (btn) btn.disabled = false;
        if (inp) {
          inp.disabled = false;
          inp.focus();
        }
        return;
      }
      if (errEl) errEl.textContent = `Too many failed attempts. Wait ${remSec}s before trying again.`;
      if (btn) btn.disabled = true;
      if (inp) inp.disabled = true;
    };
    tick();
    lockCountdownTimer = setInterval(tick, 500);
  } else {
    if (btn) btn.disabled = false;
    if (inp) inp.disabled = false;
  }
}

export async function handlePinUnlockSubmit(event) {
  if (event) event.preventDefault();
  const inp = $('pinUnlockInput');
  const errEl = $('pinUnlockError');
  if (!inp) return;

  if (securityState.lockedUntilTs > Date.now()) {
    updatePinLockCooldownUI();
    return;
  }

  const candidate = inp.value.trim();
  if (!/^\d{4,6}$/.test(candidate)) {
    if (errEl) errEl.textContent = 'Enter your 4 to 6 digit PIN.';
    return;
  }

  const ok = await verifyPin(candidate, securityState.pinRecord);
  if (ok) {
    securityState.failedAttempts = 0;
    securityState.lockedUntilTs = 0;
    appUnlockedInSession = true;
    saveSecurityConfig();
    const overlay = $('pinLockOverlay');
    if (overlay) overlay.classList.add('hidden');
    document.body.classList.remove('usp-sheet-open');
    if (errEl) errEl.textContent = '';
    inp.value = '';
    if (typeof onUnlockSuccessCallback === 'function') {
      const cb = onUnlockSuccessCallback;
      onUnlockSuccessCallback = null;
      cb();
    }
  } else {
    securityState.failedAttempts = (securityState.failedAttempts || 0) + 1;
    let cooldownSec = 0;
    if (securityState.failedAttempts >= 7) cooldownSec = 60;
    else if (securityState.failedAttempts >= 5) cooldownSec = 30;
    else if (securityState.failedAttempts >= 3) cooldownSec = 15;
    if (cooldownSec > 0) {
      securityState.lockedUntilTs = Date.now() + cooldownSec * 1000;
    }
    saveSecurityConfig();
    inp.value = '';
    if (cooldownSec > 0) {
      updatePinLockCooldownUI();
    } else if (errEl) {
      errEl.textContent = `Incorrect PIN (Attempt ${securityState.failedAttempts}/3 before cooldown).`;
    }
  }
}

/* ============================================================================
   Reusable In-App Passphrase / Confirmation Dialog (Avoids window.prompt/alert)
   ============================================================================ */

let activeDialogResolve = null;

export function openSecureDialog({
  title = 'Security Verification',
  subtitle = '',
  mode = 'passphrase', // 'passphrase' | 'pin_setup' | 'confirm'
  confirmLabel = 'Continue',
  placeholder = 'Enter passphrase (min 4 chars)',
  secondaryActionLabel = null,
}) {
  return new Promise(resolve => {
    const modal = $('securePromptModal');
    if (!modal) {
      resolve(null);
      return;
    }
    activeDialogResolve = resolve;

    const titleEl = $('secureDialogTitle');
    const subEl = $('secureDialogSubtitle');
    const inputWrap = $('secureDialogInputWrap');
    const input1 = $('secureDialogInput1');
    const input2Wrap = $('secureDialogInput2Wrap');
    const input2 = $('secureDialogInput2');
    const errEl = $('secureDialogError');
    const confirmBtn = $('secureDialogConfirmBtn');
    const secondaryBtn = $('secureDialogSecondaryBtn');

    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = subtitle;
    if (errEl) errEl.textContent = '';
    if (confirmBtn) confirmBtn.textContent = confirmLabel;

    if (secondaryBtn) {
      if (secondaryActionLabel) {
        secondaryBtn.textContent = secondaryActionLabel;
        secondaryBtn.classList.remove('hidden');
      } else {
        secondaryBtn.classList.add('hidden');
      }
    }

    if (mode === 'confirm') {
      inputWrap?.classList.add('hidden');
      input2Wrap?.classList.add('hidden');
    } else if (mode === 'pin_setup') {
      inputWrap?.classList.remove('hidden');
      input2Wrap?.classList.remove('hidden');
      if (input1) {
        input1.type = 'password';
        input1.inputMode = 'numeric';
        input1.maxLength = 6;
        input1.value = '';
        input1.placeholder = 'Enter 4-6 digit PIN';
      }
      if (input2) {
        input2.type = 'password';
        input2.inputMode = 'numeric';
        input2.maxLength = 6;
        input2.value = '';
        input2.placeholder = 'Confirm 4-6 digit PIN';
      }
    } else {
      inputWrap?.classList.remove('hidden');
      input2Wrap?.classList.add('hidden');
      if (input1) {
        input1.type = 'password';
        input1.inputMode = 'text';
        input1.maxLength = 128;
        input1.value = '';
        input1.placeholder = placeholder;
      }
    }

    modal.dataset.mode = mode;
    modal.classList.remove('hidden');
    if (mode !== 'confirm' && input1) {
      setTimeout(() => input1.focus(), 50);
    }
  });
}

export function closeSecureDialog(result = null) {
  const modal = $('securePromptModal');
  if (modal) modal.classList.add('hidden');
  if (typeof activeDialogResolve === 'function') {
    const fn = activeDialogResolve;
    activeDialogResolve = null;
    fn(result);
  }
}

export function handleSecureDialogSubmit(event) {
  if (event) event.preventDefault();
  const modal = $('securePromptModal');
  if (!modal) return;
  const mode = modal.dataset.mode || 'passphrase';
  const input1 = $('secureDialogInput1');
  const input2 = $('secureDialogInput2');
  const errEl = $('secureDialogError');

  if (mode === 'confirm') {
    closeSecureDialog({ confirmed: true, action: 'primary' });
    return;
  }

  const v1 = input1 ? input1.value.trim() : '';
  if (mode === 'pin_setup') {
    const v2 = input2 ? input2.value.trim() : '';
    if (!/^\d{4,6}$/.test(v1)) {
      if (errEl) errEl.textContent = 'PIN must be 4 to 6 digits (numbers only).';
      return;
    }
    if (v1 !== v2) {
      if (errEl) errEl.textContent = 'PIN entries do not match.';
      return;
    }
    closeSecureDialog({ confirmed: true, value: v1 });
    return;
  }

  if (v1.length < 4) {
    if (errEl) errEl.textContent = 'Enter at least 4 characters.';
    return;
  }
  closeSecureDialog({ confirmed: true, value: v1 });
}

export function handleSecureDialogSecondary() {
  closeSecureDialog({ confirmed: true, action: 'secondary' });
}
