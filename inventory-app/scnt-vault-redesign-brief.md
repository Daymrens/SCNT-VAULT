# SCNT Vault — Redesign Brief

**Site:** https://scnt-vault.web.app
**What it is:** Internal inventory + POS + business-management tool for a perfume/cologne reselling business ("SCNT"). Tracks products, stock, suppliers, purchase orders, customers, resellers, sales, testers, and reports.
**Goal of this pass:** Fresh, modern visual redesign — not a feature rebuild. UX is functional; this brief documents current state and proposes direction.

---

## 1. App Structure (pages found)

| Page | Purpose |
|---|---|
| Dashboard | Business overview — revenue, profit, top products, low stock, recent sales |
| Inventory | Full product catalog (88 products), stock levels, categories/brands, cost & pricing |
| Suppliers | Supplier directory (1 supplier currently), linked products & PO spend |
| Customers | Customer directory (63 customers) with loyalty tier, spend, favorite scents |
| Resellers | Reseller directory (4 resellers) with sales/revenue/discount stats |
| Sales | Transaction log + revenue breakdown by channel (Retail/Reseller/Walk-in) |
| Purchase Orders | Orders placed to suppliers, status tracking, stock received |
| Testers | Physical tester bottle inventory (42 testers), availability status |
| Reports | Cross-cutting analytics: Sales / Products / Customers / Resellers tabs, date range filter, CSV export |
| POS | Point-of-sale screen — product grid + cart, customer type selector |

Navigation: persistent left sidebar (desktop) **and** a duplicate bottom tab bar (mobile-style: Inventory / Sales / POS / Reports) — present even on desktop screenshots, suggesting the layout is mobile-first or not fully adapted per breakpoint.

---

## 2. Current Visual System (as observed)

**Layout**
- Black (#0a0a0a-ish) left sidebar, full height, with a small flask/droplet logo mark ("SCNT Vault") at top
- Black top header bar per page: page title (left), logged-in email + red "Logout" pill (right)
- Main content area: light warm-gray background (~#efeeea)
- Content in white rectangular cards, thin borders, minimal/no shadow, sharp corners with slight radius

**Color usage**
- **Green** (~#22c55e) = primary accent: positive metrics (profit, revenue), active nav state, primary CTA buttons ("Add Product," "New Order"), chart lines
- **Black** = secondary "dark" stat cards (contrast block), sits inconsistently alongside white cards in the same KPI row
- **Red** = cost/negative figures, delete icons, logout button
- **Light blue** = view/edit action chips
- Status badges (Available / Active / Completed / Received) are almost all the same green pill — little visual differentiation between different meanings
- Category/tag colors on Testers page are randomly assigned bright colors (pink/orange/teal/purple/blue/red) per card with no evident meaning — decorative rather than systematic

**Typography**
- Single sans-serif (system default), flat hierarchy — headings, card labels, and body text are differentiated mostly by weight/size in a narrow range
- All-caps small labels used heavily for stat card titles (e.g. "TOTAL REVENUE," "BOTTLES SOLD") — consistent but visually noisy in dense pages like Customers

**Data viz**
- Line chart (Revenue Trend), donut (Profit vs Cost), bar charts (Stock by Category, Top Selling Products, Sales by Category) — default/library-style charts (looks like Chart.js/Recharts), no custom styling, minimal color coordination with the rest of the UI, tooltip readable but plain

**Product imagery**
- Every product (88 of them) uses the same generic gray placeholder box with a bottle silhouette icon — no real product photography. This is the single biggest flatness/monotony issue across Inventory, POS, and Testers grids.

**Density / cards**
- Customers grid: 63 small, densely packed cards, each with 6+ data points + 2 action buttons — very information-dense, hard to scan at a glance
- Inventory grid: repeated rows of near-duplicate items (bundles/variants) with identical bottle art, making the grid feel repetitive
- KPI stat cards (Dashboard, Reports, Inventory, Testers, Resellers, Customers, Suppliers, Purchase Orders) all follow the same 4-card row pattern: this is a strong, reusable structural pattern worth keeping

---

## 3. Pain Points / Redesign Opportunities

1. **No real product photography** — placeholder icons make the catalog feel generic; even simple colored swatches per scent family would help more than the current uniform gray boxes.
2. **Ad hoc color system** — green/black/white/red are used without a clear semantic system (e.g., black cards vs white cards in the same KPI row seems arbitrary rather than intentional emphasis).
3. **Low badge differentiation** — "Available," "Active," "Completed," "Received," "Sold" etc. all render as similar green pills; a proper status-color system (e.g., neutral/blue/green/amber/red per state) would improve scannability.
4. **Flat typographic hierarchy** — dashboards and dense grids (Customers, Inventory) would benefit from clearer size/weight contrast between primary numbers and metadata.
5. **Decorative-only tag colors on Testers** — bright per-card colors carry no meaning; could be replaced with a purposeful scent-family color-coding system, or removed in favor of a cleaner monochrome card with a small scent-family tag.
6. **Dual navigation on desktop** (sidebar + bottom tab bar) — likely a responsive-design gap rather than an intentional design choice; worth deciding one consistent nav pattern per breakpoint.
7. **Default chart styling** — charts don't currently match the rest of the product's color/typography language.
8. **Dense customer/inventory cards** — could benefit from a more scannable list/table view as default, with the card grid as an optional view (Customers page already has a "Table" toggle, underused).

---

## 4. Proposed Redesign Direction

Since the login screen already uses a **dark, muted slate background with a mint/teal accent** and monospace-adjacent input styling, that's a strong seed for an overall identity — the current light-mode app doesn't currently match its own login screen's mood.

Two directions worth considering:

### Option A — Unified Dark Mode (matches login screen)
- Deep charcoal/slate background (`#12141a`–`#1a1d24` range) throughout, not just the sidebar
- Cards as slightly lighter elevated surfaces (`#1f232b`) with soft shadow instead of hard borders
- Single accent color (mint/teal, echoing the login screen) for primary actions, active states, and key positive metrics — used sparingly rather than flooding every "positive" number
- Status system: neutral gray (default), teal (success/active), amber (pending), red (overdue/damaged) — consistent everywhere (Testers, Purchase Orders, Sales, Resellers)
- Charts restyled with the same accent + neutral grays, subtle gridlines

### Option B — Clean Light Dashboard (keep light mode, modernize it)
- Softer off-white background, cards with subtle shadow instead of borders, slightly larger corner radius
- Reduce to a **single accent color** (keep green, but use one shade consistently) + a neutral gray scale for structure; drop the black "contrast" KPI card pattern in favor of one consistent card style with the primary metric emphasized by size/weight, not color-blocking
- Clear status-badge palette (see point 3 above)
- Sidebar stays light-adjacent (dark navy or charcoal, not pure black) for a slightly softer, more premium feel

**Recommendation:** Option A leans into the brand identity already set by the login screen and differentiates the product visually; Option B is the lower-risk, faster path that keeps the current light-mode familiarity for daily users. Either direction should apply consistently across all 10 pages listed in Section 1.

### Component-level suggestions (apply regardless of direction)
- Replace placeholder bottle icons with either real product photography or a lightweight scent-family color chip/monogram system
- One badge-color system used identically across Testers, Purchase Orders, Sales, Resellers, Customers
- Restyle charts (line, donut, bar) to match the chosen palette and typography
- Resolve sidebar vs. bottom-tab-bar duplication into one responsive nav pattern
- Introduce clearer type scale: large bold figures for primary KPIs, medium weight for section headers, muted small caps only for metadata labels (not every label)
- Offer table view as the default for very dense collections (Customers, Inventory) with grid as a secondary/optional view

---

## 5. Assets Referenced
- Login screen screenshot (username/password fields) — dark theme seed
- 10 in-app screenshots covering: POS, Reports, Testers, Purchase Orders, Sales, Resellers, Customers, Suppliers, Inventory, Dashboard

*This document is a design/audit brief only — no code or visual mockups yet. Next step would be to pick a direction (A/B/hybrid) and mock up 1–2 key screens (Dashboard + Inventory are the highest-traffic pages) before applying it site-wide.*
