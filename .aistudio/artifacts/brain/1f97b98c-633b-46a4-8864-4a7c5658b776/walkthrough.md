# Security Summary

All API, storage, cryptography, and input-handling safeguards in UniSpend Pro have been audited and verified:

- **GitHub Gist API Request Hardening**: Every cloud sync request is routed through a strict URL builder that only permits `https://api.github.com/gists` endpoints and enforces a 16–40 character hexadecimal Gist ID format, preventing URL redirection, path traversal, or malformed request targets.
- **Session-Only Token Option**: Users on shared devices can enable **Session-Only Token Mode** inside the Sync modal so their GitHub Personal Access Token is never written to `localStorage` and is automatically cleared when the browser tab closes.
- **AES-256-GCM Encrypted Device Pairing & Backups**: Device pairing keys (`unispend_pair_v2:...`) and downloadable `.enc.json` vault backups are encrypted client-side with Web Crypto `PBKDF2-SHA256` (150,000 iterations, random 16-byte salt) and authenticated `AES-256-GCM` encryption (random 12-byte IV), replacing plaintext Base64 credential sharing.
- **Salted Privacy PIN Lock with Cooldown**: Optional 4–6 digit PIN lock hashes the PIN with a per-user random salt using `PBKDF2-SHA256` (never storing the plaintext PIN) and enforces progressive cooldown delays (15s / 30s / 60s) after repeated failed attempts.
- **Safe Parsing, Payload Caps & Error Sanitization**: All local storage reads, uploaded vaults, and remote GitHub Gist payloads pass through a prototype-pollution-safe JSON parser that strips `__proto__`, `constructor`, and `prototype` keys; file uploads and remote vaults are capped at 5 MB; numeric financial inputs are clamped to finite bounds; and API errors are mapped to safe plain-language messages that never expose tokens or headers.
- **Clean Dependency Tree & Safe UI**: Zero `eval()`, `new Function()`, or browser `alert`/`prompt`/`confirm` calls exist in the codebase, all user-rendered text is HTML-escaped, and dependency auditing reports **0 vulnerabilities** across 264 checked packages.

## PoC Verification

Each safeguard was verified against concrete test inputs via automated checks:

1. **Prototype-Pollution Defense (`safeJsonParse`)**:
   - Input: `'{"a":1,"__proto__":{"isAdmin":true},"constructor":{"prototype":{"pwned":1}}}'`
   - Result: Dangerous keys stripped; `{}.isAdmin` and `{}.pwned` remain `undefined`.
2. **GitHub API Allowlist & Path Traversal Rejection (`buildGitHubGistUrl`)**:
   - Valid 32-char hex Gist ID resolves strictly to `https://api.github.com/gists/<id>`.
   - Malicious inputs `../users/evil` and `https://evil.com/steal` both throw validation errors before any `fetch()` call is executed.
3. **Salted PIN Verification (`hashPin` / `verifyPin`)**:
   - PIN `2468` hashed with a random 16-byte salt passes verification for `2468` and rejects `1234`.
4. **Encrypted Vault Round-Trip & Tamper Detection (`encryptPayloadWithPassphrase` / `decryptPayloadWithPassphrase`)**:
   - Vault payload encrypts into a `unispend_encrypted_v2` envelope (`AES-256-GCM`), decrypts cleanly with the correct passphrase, rejects a wrong passphrase, and rejects modified ciphertext bytes via GCM authentication.
5. **Encrypted Pairing Bundle (`createEncryptedPairingBundle` / `decryptEncryptedPairingBundle`)**:
   - Generated `unispend_pair_v2:...` string contains no plaintext GitHub token substring and restores the exact token and Gist ID when decrypted with the matching passphrase.
6. **Sanitized Errors & Upload Cap (`sanitizeApiError` / `validateUploadFileSize`)**:
   - An error containing `Bearer ghp_secret123` with HTTP 401 returns a safe auth message without exposing the token; a 6 MB upload is rejected by the 5 MB cap.
7. **Build, Type Check & Dependency Audit**:
   - `bun audit`: 0 vulnerabilities across 264 packages.
   - `compile_applet` (Vite production build) and `lint_applet` (`tsc --noEmit`): both succeeded with zero errors.
   - All 92 inline HTML event handlers and all 75 new modal/UI element IDs verified present and wired.
