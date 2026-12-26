# Chrome extension additions

Apply to every extension, on top of the common file set. Templates are in `assets/chrome-extension/`.

## Ask

Which stores to publish to: Chrome Web Store, Microsoft Edge Add-ons, Firefox Add-ons. In `publish-stores.yml`, delete the jobs for stores not chosen, with their scripts and tests.

## Files

| Template | Destination |
| --- | --- |
| `CHROMEWEBSTORE.md` | `CHROMEWEBSTORE.md` |
| `SECURITY.md` | `SECURITY.md` (replaces the common template) |
| `workflows/*` | `.github/workflows/*` |
| `scripts/*` | `scripts/*` |
| `test/*` | `test/*` |

Placeholders: `{{VERSION}}` is the `package.json` version. The others are in `file-map.md`.

## package.json

- `check-version`: `node scripts/check-version-sync.mjs`
- `validate:security-policy`: `node scripts/validate-security-policy-version.mjs`
- `package`: `npm run build && bash scripts/package.sh`
- `build` writes the extension to `dist/<project-name>/`.
- Dev dependencies: `semver`, `eslint-plugin-no-emoji`, `eslint-plugin-no-em-dash`.

`manifest.json` must be at the repository root: the release gate, `should-publish.mjs` and the verifier read it there.

Keep `shippedDirectories` in `scripts/should-publish.mjs` in step with what the build reads. Without Firefox, delete `scripts/verify-package.sh` and the steps that call it.

## CI and hooks

The `quality` job in `ci.yml` and `.husky/pre-push` already run `check-version` when `package.json` defines it, so a version mismatch fails before merge.

## Version bumps

For an extension, `check-release.mjs` also requires a bump for `icons/` and `design-system/`. In `AGENTS.md` and `CONTRIBUTING.md`, add those two paths to the list of changes that need a version bump. A bump updates `package.json`, `manifest.json`, the supported version row in `SECURITY.md`, `CHANGELOG.md` and the version history in `CHROMEWEBSTORE.md`.

## ESLint

Add to `eslint.config.mjs`, keeping everything already there:

```js
import noEmojiPlugin from 'eslint-plugin-no-emoji';
import noEmDashPlugin from 'eslint-plugin-no-em-dash';

// Inside tseslint.config(...), as one more entry:
{
  plugins: { 'no-emoji': noEmojiPlugin, 'no-em-dash': noEmDashPlugin },
  rules: { 'no-emoji/no-emoji': 'error', 'no-em-dash/no-em-dash': 'error' },
},
```

## Store setup (manual, by the user)

The first submission to each store is manual. Each publish job is skipped until its extension, add-on or product ID variable is set. After the first submission, set:

| Store | Repository variables | Secrets |
| --- | --- | --- |
| Chrome | `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `CWS_EXTENSION_ID`, `CWS_PUBLISHER_ID` | none |
| Edge (environment `edge-addons`) | `EDGE_PRODUCT_ID` | `EDGE_CLIENT_ID`, `EDGE_API_KEY` |
| Firefox (environment `firefox-addons`) | `AMO_ADDON_ID` | `AMO_JWT_ISSUER`, `AMO_JWT_SECRET` |

Firefox also needs `browser_specific_settings.gecko.id` and `data_collection_permissions` in the manifest. Declare the data the extension really collects, or `"none"`.

Publishing runs on merge to `main`, except for the pull request that first adds `manifest.json`. It is outward-facing: confirm with the user before adding the workflow.
