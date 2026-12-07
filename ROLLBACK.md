# Mizan Pro: deploy and rollback

Every publish of `main.js` goes through the GitHub Actions workflow `.github/workflows/deploy-bundle.yml`. Nothing else publishes it.

## Publish a new bundle
1. Upload the built `main.js` to the repository root under a version name: `main-vYYYY-MM-DD.NN.js` (for example `main-v2026-12-05.10.js`). Never upload it as `main.js`.
2. Leave exactly one `main-v*.js` file in the root. Delete any older one first.
3. Actions -> deploy-bundle -> Run workflow:
   - mode: `promote`
   - version: `vYYYY-MM-DD.NN`, exactly as it appears inside the bundle
   - bundle: `main-vYYYY-MM-DD.NN.js`
4. The workflow refuses to publish when: the bundle is missing, more than one candidate is present, the file is under 500,000 bytes, the version string is not inside it, or the bundle carries a different version string.
5. It saves the currently served `main.js` to `previous/main.js`, tags the pre-deploy commit `known-good-<UTC timestamp>`, publishes, then fetches the live URL and confirms the size and version match. The run fails if the live file does not match within about 6 minutes.

## Roll back
1. Actions -> deploy-bundle -> Run workflow -> mode: `rollback`. This restores `previous/main.js` as `main.js`, commits it, and verifies the live file again.
2. Or from a checkout: `git checkout known-good-<timestamp> -- main.js` and commit.

## What a healthy deploy reports
- the bundle size and the version strings found inside it
- the commit that published it
- the rollback tag and `previous/main.js`
- `verified: .../main.js serves <size> bytes`

## What went wrong on 2026-12-07
The first workflow took the first matching `N-main.js` and published it with no version or size check and no verification afterwards, and the live file 404ed for about three minutes. This version checks the bundle first, keeps a rollback copy, and verifies the served file.
