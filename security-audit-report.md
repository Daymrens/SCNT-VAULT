# Security Audit Report — SCNT Vault (current status)

**Reviewed:** 2026-12-02
**Original audit:** 2026-09-18 (archived at `docs/archive/security-audit-2026-09-18.md`)
**Method:** static review of the current working tree. Live Firestore rules and deployed headers were **not** re-tested.

## Status of the original findings

| ID | Original finding | Status | Notes |
| --- | --- | --- | --- |
| F-001 | Firestore rules open to all clients | **Resolved in code** | `firestore.rules` now uses `isAuth()` / `isManager()` / `isOwner()` checks. Three collections remain intentionally public for the storefront: `landingCatalog`, `deliverySlides`, `test`. Verify the deployed rules match. |
| F-002 | Users collection self-privilege escalation | **Mitigated in code** | `users` create/update rules restrict role changes and key sets; owner/manager roles are tied to specific UIDs. Needs a live rules test. |
| F-003 | XSS via `document.write` in receipt | **Open** | `inventory-app/src/pages/POS.jsx` still calls `printWindow.document.write(receiptContent)`. Escape all interpolated fields or print via DOM APIs. |
| F-004 | No Content-Security-Policy | **Open** | `firebase.json` defines no `Content-Security-Policy` header. |
| F-005 | Client-side-only role enforcement | **Mostly resolved** | Server-side rules now enforce roles; client checks are UX only. |
| F-006 | Form input sanitization | **Not re-tested** | Requires a fresh review of all form handlers. |
| F-007 | Firebase API key exposed in bundle | **Accepted** | Firebase web config is public by design; security depends on rules, not key secrecy. |
| F-008 | Hardcoded owner UID | **Open** | `admin-app/src/contexts/AuthContext.jsx`, `inventory-app/src/contexts/RoleContext.jsx` and `firestore.rules` hardcode the owner/manager UIDs. Prefer Firebase custom claims. |
| F-009 | CSV import validation / size limits | **Not re-tested** | Needs review of the import paths. |
| F-010 | HSTS header | **Verify on host** | Firebase Hosting generally supplies HSTS by default; no explicit header is configured here. |
| F-011 | Offline queue in localStorage | **Open by design** | Pending writes are stored in `localStorage` (`scnt_pending_writes`) until synced. Keep payloads free of sensitive data. |
| F-012 | Owner UID bypass in permissions | **Open** | Same root cause as F-008; the UID bypass is also embedded in bundles. |
| F-013 | No account lockout / rate limiting | **Partial** | Client-side throttle exists (5 failed attempts / 60s in `AuthContext`); no server-side lockout. |

## Recommended next fixes

1. Remove `document.write` from the POS receipt print path and escape all dynamic values.
2. Add `Content-Security-Policy` (and confirm `Strict-Transport-Security`) headers in `firebase.json`.
3. Replace hardcoded UIDs with Firestore custom claims or a roles collection lookup in rules.
4. Re-run the full audit against deployed rules and Hosting headers; live rules tests are the only way to confirm F-001/F-002.

## Accepted risks

- Firebase web API keys and project IDs in client bundles (public by design).
- Hardcoded UIDs are not secrets, but they are brittle and should be migrated to claims.
