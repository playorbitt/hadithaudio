# Hadith.to web release baseline

This branch captures public browser assets observed live on 11 December 2026. It is a baseline for making releases reproducible, not a new production deployment. The captured reader includes the visible language controls, search focus fix, footer Downloads link and left-aligned homepage wordmark.

## Verify

- `node scripts/verify-web-baseline.mjs` verifies the four checked-in browser assets byte-for-byte and checks that the JavaScript parses.
- `node scripts/verify-web-baseline.mjs --live` also fetches the seven public URLs in the manifest. It fails on drift; it never deploys.
- The baseline stores browser code, CSS and interface labels. It records hashes for the larger reader data, search metadata and offline catalog without copying their contents into Git. Media, secrets, logs, user data and remote database contents are not included.

## Before calling a release reproducible

1. Move from a snapshot of deployed browser bytes to readable, maintained source plus an exact build recipe and locked tooling.
2. Pin complete release inputs to immutable objects: web shell and auxiliary scripts, narration data and editions, search shards, word timings, glosses, audio inventory and downloadable packs. Verify both the input hashes and files produced by a clean build.
3. Track which web, API, downloads and scoped override deployments belong to one release. Store operator-only mappings in the deployment system. Use a reviewed commit as the release source, not a mutable R2 prefix or a one-off upload.
4. Smoke-test staging at desktop and phone widths: search opens an exact reference; narration language, audio, footer and downloads still work. Verify the previous compatible set can actually be restored before production.
5. Promote only after tests pass and confirm the new public asset hashes. For rollback, restore the previous compatible set using the deployment system and rerun the checks; do not overwrite media or drop databases.

The historical sync script does not enforce these gates. No change here runs it, changes production routes, or modifies R2 or D1.

See [Reproducible Hadith.to releases](../../docs/reproducible-releases.md) for the detailed build, scope and rollback evidence. The pinned homepage shell omits specifically identified, volatile edge markup when checking byte identity; it is not a preservation of the raw HTTP response.\n