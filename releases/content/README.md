# Content and search release lane

This is a read-only verifier, not a content build, deploy, or editorial audit. It uses the pinned apex static-input lock in [web-baseline](../web-baseline/) and never downloads anything. Keep corpus, generated snapshots, rights-limited translations, and credentials outside Git. To change content, prepare the authorized inputs in private storage, review the new lock in Git, and run the content lane before staging.

- CI / synthetic fixture: `node scripts/verify-content-release.mjs --fixture`.
- Operator / exact local inputs: `node scripts/verify-content-release.mjs --root <restored-apex-directory>`. Use the verified apex workspace or the [archive restore tool](../../scripts/restore-web-inputs.py), not a mutable or downloaded-at-test-time upstream.
- Diff metadata only: `node scripts/verify-content-release.mjs --diff <prior-reviewed-apex-lock.json>`. Compare the current Git lock against a prior vetted commit's lock; the JSON result lists added, removed, and changed content paths and byte counts without reading the protected files.

The lane selects `d/`, `ed/`, `s/`, `word-gloss-v1/`, `arabic-text/`, chapter HTML, and `data.js` from the apex lock. It checks exact bytes and SHA-256, parses JSON and compressed JSON, and reconciles search metadata with the rows in its text shards. It checks the current postings-file value shape; it does not prove token quality, edition equivalence, stable-ID coverage, or that all indexed routes are served by the browser. It does not touch API, Windows, or audio deployment. Keep browser search pointer and independently tested catalog release metadata coordinated for promotion.

On 2026-12-11 the exact local baseline passed 11,211 files / 533,740,327 bytes, 10,303 parsed JSON files, 3,485 search text shards, and 87,116 search text rows. These counts are not a corpus-wide editorial sign-off or unique hadith count.


The separate fixture command python -B scripts/test-content-search-builder.py exercises the real Darimi no-network builder against synthetic rows. It checks deterministic gzip output, preservation of Arabic diacritics and a reference suffix, and rejection of a malformed token without replacing the old index. It reproduces the existing duplicate-display-number collapse; that needs a reader-compatible schema migration and is not fixed here.
