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

The observed apex reader and the repository's Hadith API Worker are different deployments. A successful build from the documented API Worker's R2 input prefixes does not rebuild the apex. The apex Worker is an assets deployment; the Cloudflare script-content lookup returned no custom script for it. The live reader JavaScript also has a separate exact-path override. The apex lock captures the allowlisted public asset tree of the local release candidate, and the browser baseline captures that live override separately. Home references and sampled CSS, language, reader data and search metadata match the local candidate. This does not prove byte identity for every deployed asset or cover runtime media. Do not promote this baseline as a full-site release.

## Assemble the repository Worker's static input tree

Use an isolated local directory, not the repo's normal .site-build folder. Recover the approved input snapshot into a root with two directories: site and darimi. The initial capture follows the R2 prefixes documented in scripts/sync-site.sh. Git holds the lock, not the bulk files. Before calling a snapshot durable, store its immutable archive and digest in the approved private release storage and test retrieval; a laptop-only copy is insufficient.

1. Call scripts/assemble-web-release.py with action verify-inputs, --snapshot pointing at that directory, and --lock pointing at the approved JSON lock.
2. Call it with action build, the same inputs, and --output pointing at a **new** staging directory. The command refuses to reuse a directory, fails on missing, extra or changed input, and verifies every assembled output. Media is excluded from the static build and remains a separately pinned dependency.
3. Repeat the build in a second empty location. Both output tree SHA-256 values must match.
4. Validate a local runtime start against the exact output before considering a remote preview. Local tests do not prove production D1/R2 behavior. Use isolated staging bindings for remote preview, never production bindings.
5. Run node scripts/verify-web-baseline.mjs --live separately to compare the observed apex browser assets and external metadata. The command reads public URLs only; a mismatch is evidence of drift, never permission to refresh the lock automatically.

The legacy sync-site deploy command still exists. It can fetch mutable objects and is not a release gate. Do not use it to override a failed reproducibility check.

## Rebuild the apex candidate and rehearse the reader rollback

- Use the apex input lock with the same verify-inputs and build commands. It covers the static shell and public allowlisted content. It excludes internal review and notes directories, deployment configuration, credentials and media. A new apex capture requires the explicit hadithto-apex-public-static scope.
- Run scripts/rehearse-web-rollback.py with --apex-output pointing at a verified local build and --apex-lock pointing at the apex lock. A loopback server serves the original reader file, switches to the Git-pinned live override, and switches back to the original. The check verifies exact hashes and ensures home HTML, CSS and search metadata remain unchanged throughout.
- This is an isolated static rollback rehearsal, not a test of Cloudflare deployment rollback, live database behavior, complete content/media matching, or a real-browser smoke test of every path.

## Production promotion and rollback

1. From a clean checkout, record Git commit, pinned build tools, whole-tree digest, immutable input archive, API schema, media/catalog versions, and previous/current deployment IDs in the release record.
2. Run the check matrix above in staging and retain evidence. Start with backward-compatible changes. Treat an incompatible database migration, deleted media object or retired developer key as a separate rollback problem.
3. Rehearse A to B to A in staging. Restore the **compatible set** of reader, API, assets and catalog, not just one Worker. Inspect both route behavior and content identity. A unit test that restores a prior digest is useful evidence but not a remote staging rehearsal.
4. After approval, promote only the tested commit and artifact set. Verify production URLs and record the exact deployed IDs. Keep the prior compatible set available until the next stable release.
5. If production regresses, stop promotion, restore the prior compatible versions, verify homepage/search/reader/audio/downloads, and document the incident. Do not delete or restore an entire database to roll back a UI release.

## Evidence levels

A clean checkout proves Git availability. Matching input and output hashes prove byte identity for a stated scope. A local build proves local assembly. A local rollback fixture proves that the verifier accepts the original bits and rejects mixed versions. A full claim requires a clean rebuild of each deployable, retained input artifacts, passing real staging smoke tests, and a staging rollback of the compatible set.
