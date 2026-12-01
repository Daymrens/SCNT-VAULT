# DEFECTS - c-users-actdr

QA audit: SCNT Vault (feat/web-ui-redesign) | Date: 2026-09-17

## DEF-001 — Firestore subscriptions fire for unauthenticated users
Status: OPEN | Severity: LOW | File: src/contexts/DataContext.jsx:40-88
useEffect subscribes to 6 Firestore collections on mount. When currentUser is null, Firestore rules reject. Error caught, app works, but 7 failed requests per page load.

## DEF-002 — CSV export does not escape special characters
Status: OPEN | Severity: MEDIUM | Files: src/pages/Sales.jsx:169, src/pages/Reports.jsx:122
rows.map(r => r.join(',')).join('\n') — no escaping. Commas/quotes/newlines in customer names corrupt CSV columns.

## DEF-003 — Stale product state in stock update loops
Status: OPEN | Severity: LOW | Files: PurchaseOrders.jsx:232, Sales.jsx:144, POS.jsx:207
productMap built from stale products state. Multiple updateProduct calls for same product use same Stock snapshot. LOW impact — deduplication prevents in POS, rare in PO/Sales.

## DEF-004 — Reports.jsx filteredSales memo missing cutoff dep
Status: OPEN | Severity: LOW | File: src/pages/Reports.jsx:26-33
cutoff depends on new Date() every render but memo deps are [sales, rangeDays]. Negligible impact — day-granular cutoff.

## DEF-005 — Build exceeds 500 KB (1.3 MB main bundle)
Status: OPEN | Severity: PERFORMANCE | vite build output
Main: 1308 kB (gzip 330 kB). recharts ~440 KB, firebase ~340 KB. POS correctly lazy-loaded. All other pages eagerly import recharts.

## Summary
| ID | Severity | Status | Area |
| DEF-001 | LOW | OPEN | Auth/DataContext |
| DEF-002 | MEDIUM | OPEN | CSV Export |
| DEF-003 | LOW | OPEN | Stock Updates |
| DEF-004 | LOW | OPEN | Reports Memo |
| DEF-005 | PERF | OPEN | Build Size |
