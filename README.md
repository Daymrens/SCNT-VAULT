# SCNT Vault

Monorepo for the SCNT Vault storefront, its React admin/inventory apps, the Expo mobile POS client, and the Firebase project configuration.

## Repository layout

| Path | Purpose |
| --- | --- |
| `deployment/` | **Firebase Hosting `public` root**. Serves the storefront plus the built `/admin/` and `/inventory/` apps. Rebuild these from source; don't hand-edit hashed bundles. |
| `landing-page/` | Storefront source. `deployment/` holds the published copy — keep the two in sync. |
| `admin-app/` | React + Vite admin app (build output: `deployment/admin/`). |
| `inventory-app/` | React + Vite inventory / POS app (build output: `deployment/inventory/`). Has Vitest tests. |
| `mobile-pos-app/` | Expo mobile POS client. |
| `scripts/` | Firestore migration and maintenance utilities (`.cjs`). |
| `armada/`, `drafts/`, `output/`, `.hormachuelos/`, `landing-page/prototypes/`, `landing-page/video-guide/` | Local tooling, design drafts and generated media. Intentionally ignored — they stay on your disk but are not versioned. |
| `firebase.json`, `.firebaserc`, `firestore.rules`, `storage.rules`, `firestore.indexes.json` | Firebase project configuration. |
| `docs/` | Project docs and archived audits. |
| `security-audit-report.md` | Current security status. The original 2026-09-18 audit is archived under `docs/archive/`. |

## Common commands

Run from the repository root:

```bash
npm run build:admin       # build admin-app into deployment/admin/
npm run build:inventory   # build inventory-app into deployment/inventory/
npm test                  # inventory-app Vitest suite
npm run lint              # admin-app lint
npm run sync-catalog      # Firestore migration/maintenance utility
```

Each app also works standalone (`npm install && npm run dev` inside `admin-app/`, `inventory-app/` or `mobile-pos-app/`).

## Deployment

`firebase.json` publishes `deployment/` to the `scnt-vault` Hosting site, with rewrites for `/inventory/**` and `/admin/**`. Rules are deployed from `firestore.rules` and `storage.rules`:

```bash
firebase deploy --only hosting,firestore:rules,storage
```

Rebuild the apps before deploying so `deployment/` reflects the latest source.

## Conventions

- `master` is the mainline. Feature branches are kept for reference; some contain commits not in `master` — check `git cherry master <branch>` before deleting one.
- Never commit customer exports (`customers.json`, `sales.json`, etc.), service account keys, or `.env` files — see `.gitignore`.
- Firebase web config values (`apiKey`, etc.) are public by design; access control belongs in `firestore.rules` / `storage.rules`.
- `deployment/` build output is committed because Hosting publishes it directly, but stale hashed bundles should be pruned after verifying the current entry chunk graph.
