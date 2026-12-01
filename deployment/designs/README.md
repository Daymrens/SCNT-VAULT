# SCNT Vault landing page directions

## Preview

Open `index.html` in a browser to compare the concepts. The pages also work as static files inside Firebase Hosting at `/designs/` after the deployment folder is published.

## Design contract

- **Surface:** three standalone landing pages plus a concept chooser, added under `deployment/designs/`. The main storefront remains unchanged.
- **Visitor's job:** discover a fragrance, understand the bottle size and price, then browse the full collection or ask about reseller packages.
- **Primary action:** open the collection. Secondary action: view reseller options.
- **Hierarchy:** SCNT Vault identity → oil-based 85 ml fragrance at ₱220 → featured scents → full collection / reseller path.
- **Viewports:** desktop 1440 × 900; mobile 390 × 844 and 320 × 700.
- **Source observations:** the supplied live URL and the local deployment page informed the product facts and catalog imagery. The hosted page could not be opened in the available browser tools, so the local deployable source and assets were used for reference.
- **Concept A — The Scent Atelier:** warm paper, soft sage, editorial serif typography and a boutique product portrait.
- **Concept B — After Hours:** cinematic amber campaign imagery, charcoal surfaces and warm, evening-toned type.
- **Concept C — Studio 220:** bright blue and citron, bold sans typography and a direct price-first layout.
- **Responsive and access notes:** each page has a skip link, labeled navigation, visible keyboard focus, descriptive image text, mobile navigation using native `details`, and reduced-motion handling. Buttons and links retain touch-friendly hit areas.

## Content states

The concepts are static landing pages with links into the existing storefront; they do not perform checkout or load a live product feed. Loading, empty, error, partial, success and permission states do not apply to these standalone previews. The live storefront remains responsible for product availability and ordering states.

## Render review

Source-level review was completed. A rendered browser review is still untested because no browser was available in the current session.
