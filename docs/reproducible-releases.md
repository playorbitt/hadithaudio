# Reproducible Hadith.to releases

## Release boundaries

There are separate deployables, and testing one does not certify the others.

| Component | What to record before promotion | Required stage check |
|---|---|---|
| Primary web reader (apex and beta) | Actual source commit, locked toolchain, complete asset digests, Worker and version | Home and reader load, exact-reference search, language switch, audio start and seek, download footer, desktop and phone layout |
| Hadith API and associated reader routes | Worker source and version, exact static asset lock, route map, compatible D1 schema version | Unauthenticated and authorized contract checks with disposable credentials; known narration and short audio range |
| Search, text, timing and gloss | Edition and narration IDs, inputs/build version and resulting hashes | Expected counts and supported languages, duplicate-ID checks, independent word meanings and correct audio alignment |
| Audio and offline packs | Immutable catalog version, checksums, supported tracks, edition crosswalk | Match correct Arabic, English and Urdu samples; seek shared files; install and open a pack offline |
| Windows | Source commit, target architecture, installer and ZIP hashes, signed update metadata | Clean install, launch, offline search/play, update and rollback while preserving data |

The observed apex reader and the repository's Hadith API Worker are different deployments. A successful build from the documented API Worker's R2 input prefixes does not rebuild the apex. The apex Worker is an assets deployment; the Cloudflare script-content lookup returned no custom script for it. The live reader JavaScript also has a separate exact-path override. The apex lock captures the allowlisted public asset tree of the local release candidate, and the browser baseline captures that live override separately. The saved apex candidate has a different homepage script reference than the live site. The browser baseline pins the effective live shell with volatile Cloudflare-injected markup removed. Sampled CSS, interface language, reader data and search metadata matched the local candidate. This does not prove byte identity for every deployed asset or cover runtime media. Do not promote this baseline as a full-site release.

## Assemble the repository Worker's static input tree

Use an isolated local directory, not the repo's normal .site-build folder. Recover the approved input snapshot into a root with two directories: site and darimi. The initial capture follows the R2 prefixes documented in scripts/sync-site.sh. Git holds the lock, not the bulk files. Before calling a snapshot durable, store its content-addressed archive and digest in approved private release storage and test retrieval; a laptop-only copy is insufficient. The initial two input trees are archived there and were read back byte-for-byte. The [archive digests](../releases/web-baseline/private-archive-digests.json) are in Git; object locations and credentials remain private.

1. Retrieve the archive named by its recorded SHA-256 from approved private storage and run scripts/restore-web-inputs.py with --archive, --sha256, --lock and a new --output directory. It rejects missing, extra, damaged or linked archive entries before publishing the restore directory. Then call scripts/assemble-web-release.py with action verify-inputs, --snapshot pointing at that directory, and --lock pointing at the approved JSON lock.
2. Call it with action build, the same inputs, and --output pointing at a **new** staging directory. The command refuses to reuse a directory, fails on missing, extra or changed input, and verifies every assembled output. Media is excluded from the static build and remains a separately pinned dependency.
3. Repeat the build in a second empty location. Both output tree SHA-256 values must match.
4. Validate a local runtime start against the exact output before considering a remote preview. Local tests do not prove production D1/R2 behavior. Use isolated staging bindings for remote preview, never production bindings.
5. Run node scripts/verify-web-baseline.mjs --live separately to compare the observed apex browser assets and external metadata. The command reads public URLs only; a mismatch is evidence of drift, never permission to refresh the lock automatically.

The legacy sync-site deploy command still exists. It can fetch mutable objects and is not a release gate. Do not use it to override a failed reproducibility check.

## Rebuild the apex candidate and rehearse the reader rollback

- Use the apex input lock with the same verify-inputs and build commands. It covers the static shell and public allowlisted content. It excludes internal review and notes directories, deployment configuration, credentials and media. A new apex capture requires the explicit hadithto-apex-public-static scope.
- Run scripts/rehearse-web-rollback.py with --apex-output pointing at a verified local build and --apex-lock pointing at the apex lock. A loopback server serves the verified pre-header-change reader, switches to the Git-pinned live override, and rolls back to the pre-header-change version. It holds the separately pinned effective homepage shell constant. The check verifies exact hashes and ensures home HTML, CSS and search metadata remain unchanged throughout.
- This is an isolated static rollback rehearsal, not a test of Cloudflare deployment rollback, live database behavior, complete content/media matching, or a real-browser smoke test of every path.

## Production promotion and rollback

1. From a clean checkout, record Git commit, pinned build tools, whole-tree digest, immutable input archive, API schema, media/catalog versions, and previous/current deployment IDs in the release record.
2. Run the check matrix above in staging and retain evidence. Start with backward-compatible changes. Treat an incompatible database migration, deleted media object or retired developer key as a separate rollback problem.
3. Rehearse A to B to A in staging. Restore the **compatible set** of reader, API, assets and catalog, not just one Worker. Inspect both route behavior and content identity. A unit test that restores a prior digest is useful evidence but not a remote staging rehearsal.
4. After approval, promote only the tested commit and artifact set. Verify production URLs and record the exact deployed IDs. Keep the prior compatible set available until the next stable release.
5. If production regresses, stop promotion, restore the prior compatible versions, verify homepage/search/reader/audio/downloads, and document the incident. Do not delete or restore an entire database to roll back a UI release.

## Evidence levels

A clean checkout proves Git availability. Matching input and output hashes prove byte identity for a stated scope. A local build proves local assembly. A local rollback fixture proves that the verifier accepts the original bits and rejects mixed versions. A full claim requires a clean rebuild of each deployable, retained input artifacts, passing real staging smoke tests, and a staging rollback of the compatible set.

## Initial evidence, 11 December 2026

- The Hadith API Worker's captured static R2 inputs contain 3,927 files totaling 509,591,389 bytes. Two clean output directories each contained 3,928 entries including the generated asset exclusion file and shared tree SHA-256 50fe1c544a9dc217d41b885dcbd2829bb22b0959a71dfc0646726aed957ad742.
- The allowlisted local apex snapshot contains 11,362 inputs totaling 555,984,687 bytes. Both clean local builds verified 11,363 entries and the same tree SHA-256 7971422ba0621fef4c353800484ebbb55faf45f098f2f3f038ae11ac5d183535. Do not confuse this source snapshot with the complete effective production release.
- The public baseline verified the current browser assets, normalized homepage shell and sampled external dependencies. The loopback rehearsal restored the exact previous reader digest while keeping the shell, CSS and search metadata unchanged.
- GitHub Actions verifies the checked-in browser assets and release-lock schemas and runs local fixture tests. It does not download the full asset trees, publish artifacts or deploy.
- The [runtime inventory lock](../releases/web-baseline/runtime-inventory-digests.json) pins private, read-back-verified listings of object keys, sizes, ETags and modification times. It covers 69 selected runtime prefixes, including 136,068 audio objects and 64,679 timing objects, not every account object. Verify exact catalog-to-narration mapping before release; this metadata snapshot cannot restore an overwritten MP3. The complete Cloudflare rollback rehearsal is a separate gate. Three public media range probes, one per Arabic, English and Urdu, returned the correct byte range; this is not a playback or corpus-wide coverage test.

## Isolated Cloudflare rehearsal

The representative release passed a real Cloudflare previous-version → candidate → rollback test. The authorization gate denied anonymous access; each phase served the expected reader hash and unchanged homepage, reader deep-link shell, CSS, language data, search metadata and one English audio index. The disposable Worker was removed. The [rehearsal receipt](../releases/web-baseline/cloudflare-rehearsal-receipt.json) records the scope.

The complete static upload did not pass: it timed out without a verified deployment. The smaller rehearsal verifies release and rollback mechanics, not every packaged asset, D1 compatibility, runtime audio playback, or production route switching. Keep the PR in draft and the production deployment path unchanged until those gates pass.


## Full local exact-path asset parity (no deployment)

After assembling the SHA-256-pinned apex tree, run:

    python scripts/rehearse-full-local-static.py --apex-output <verified-output> --apex-lock releases/web-baseline/hadithto-apex-static-inputs.lock.json --wrangler <path-to-pinned-wrangler-js>

The verified apex run matched 11,360 public HTTP bodies (555,983,170 bytes); see the [local receipt](../releases/web-baseline/local-static-parity-receipt.json). This does not cover the separate API Worker. It validates every local file, starts Wrangler 4.170.0 in local mode on a random loopback port with no origin, tunnel, domain, or remote bindings, and reads each public exact path to compare its HTTP body SHA-256. The control files are verified on disk and must not be served by the runtime. The harness uses exact HTML path handling to check stored bytes; it is not a substitute for a canonical URL, browser, D1/API or remote rollback test.

The remote timeout did not retain upload-phase output or a deployment/version ID. Its dry-run entry count is not a successful upload receipt. The locked full package is below the published Workers Free limits; this rules out static version file-count and per-file-size caps, but does not establish the cause or guarantee the account's remaining capacity.

For the next approved remote rehearsal, verify that the exact bytes are approved for the isolated environment, verify the account's available capacity, and keep only disposable stage credentials and bindings. Use a longer deadline with Wrangler stdout/stderr streamed to a private log (redact credentials). Record the start, manifest submission, each upload phase and verified candidate version separately. If CLI timeout or network failure occurs, inspect the isolated service's version list and logs before retrying; don't infer success or re-run against production. Verify auth denies unauthenticated requests including static assets, then test canonical routes and A → B → A using the same isolated asset sets. The local harness never calls remote deployment actions.

## Homepage first-content preview

`node scripts/build-home-first-content.mjs --output candidate-root.html` builds a root-only candidate from the checksum-pinned HTML shell. Serve this result only for `/` on the apex in staging. Leave the generic SPA fallback, reader routes, API, and packaged desktop shell unchanged. The extra pathname/query/hash guard prevents a bootstrap heading on legacy links. The existing app replaces the whole main element contents as usual. Nothing changes about the collection catalog, search index, reader JavaScript, audio, or uploaded editions.

`node scripts/test-home-first-content.mjs` checks render and preload decisions for the default English home, Arabic and Urdu settings, reader, search, offline and legacy links. Before publishing, compare cold and warm mobile route traces for homepage, a deep-linked narration, search and Arabic playback. Check the eventual homepage header, language layout and keyboard links; confirm no JavaScript font preload is emitted on the default English root and the Arabic reader still loads its existing font. No production routes are changed by the build.

