# Independent Hadith.to release checks

The repository has five verification lanes: web, API, content/search, audio/timings, and Windows. Pull requests test the prospective merge commit, merge queues and pushes test the supplied merge/commit, and manual runs accept one component (or all) and an exact full commit SHA. Reports identify the actual checked SHA, component, test scope and result. The stable **Release components required** aggregate passes only when the planner and all selected lanes pass, or the planner explicitly selected no lanes for a documentation-only diff.

| Lane | Typical owned inputs | What its GitHub check proves |
|---|---|---|
| Web | Public/beta reader shell, CSS and JavaScript, apex static input lock | Pinned web baseline, existing Al-Adab link receipt, release fixture and apex lock schema verify |
| API | Worker source, SQL migrations and API static input lock | Real Worker source passes dependency-isolated HTTP contract tests; migrations apply to disposable SQLite |
| Content | Text, translations, gloss, search builders and manifests | Provenance/format fixtures and deterministic offline search build/augmentation check |
| Audio | Catalog bindings, links, timing metadata and audio validation | Catalog/timing integrity fixture; not corpus-wide playback or live media access |
| Windows | Desktop source and embedded shell | Unsigned build and smoke-test validation from checked-in Windows sources; no signing, uploads or updater changes |

Shared data and checks select all directly affected lanes. For example, public gloss/search data selects web and content, the public Bukhari Urdu integration selects web and audio, and the API Urdu binding selects API and audio. Unrecognized paths conservatively select all lanes. Renames/deletions select the original and destination owners.

From a Git checkout with the required tools:

    python scripts/release-checks.py plan --mode manual --component api
    python scripts/release-checks.py check --component api --report <output/report.json>
    python scripts/release-checks.py stage --component api --before <baseline SHA> --candidate <candidate SHA> --target isolated-local --report <output/rehearsal.json>

The manual fixture rehearsal switches two distinct checked-out source revisions in a disposable local environment and rechecks A → B → A. It checks that the baseline was selected and tested after the candidate and still runs even if candidate validation fails. The JSON records the actual SHA for each phase. It does **not** roll back a live Deployment, D1, an API worker, an offline catalog or a signed app. Both refs need the selected lane's fixture files. GitHub exposes workflow_dispatch for a workflow on the default branch; a draft branch alone does not activate a new manual workflow.

Keep `pull_request`, not `pull_request_target`, and hosted runners with read-only contents, no persisted checkout credentials, no production credentials or protected environment in the PR workflows. Run external Cloudflare preview/deploy only from a separately approved staging process that has its own distinct hostname, storage and identity. Do not use public corpus/media copies or production databases as test collateral. Full remote web/API/assets parity, real database/canonical route smoke, representative manual audio checks, and the signing/update promotion path remain distinct release gates.

## Example changes and exact checks

- **Web:** Update the inventory/manifest for a separately approved web release and verify it with `python scripts/release-checks.py check --component web --report /tmp/web-check.json`. This release-only draft does not patch, publish, or replace reader UI.
- **API:** Change the JSON or range handling in `worker/api.js` or add a SQL migration under `migrations/`. Run `python scripts/release-checks.py check --component api --report /tmp/api-check.json`. This uses synthetic in-memory bindings and SQLite, never the online D1.
- **Content/search:** Update the search build under `scripts/build-search.py` or a gloss in `public/arabic-book-gloss/`. Run `python scripts/release-checks.py check --component content --report /tmp/content-check.json`. A public gloss also triggers the Web lane.
- **Audio/timings:** Change `releases/audio/` media/timing metadata. Run `python scripts/release-checks.py check --component audio --report /tmp/audio-check.json`. Changing shared Urdu handling under `worker/urdu.js` also triggers API; changing `public/bukhari-urdu.js` also triggers Web.
- **Windows:** Change `desktop/windows/src/downloads.rs`. From a Windows checkout run `python scripts/release-checks.py check --component windows --report windows-check.json`. This does not touch the website, update feed or signed installer.

The report path can be any writable local path. A passing fixture check is not proof a release was staged in Cloudflare. The optional exact byte check in [PR #29](https://github.com/playorbitt/hadithaudio/pull/29) uses restored, approved private input archives on loopback. Full remote staging still needs an approved isolated Cloudflare endpoint and bindings, real parity and smoke tests, and a verified remote rollback before any production change.

## Failed check receipts

If a selected component cannot run or a verifier returns nonzero, its job fails and uploads the same small JSON receipt, including the expected and actual SHA (where known), completed verification commands, and the failed verifier and exit code when available. The report does not store child stdout/stderr or environment values. A missing receipt also fails the selected job. The aggregate accepts a skipped check only if the planner explicitly selected no components. The release runner passes only an explicit OS and tool environment allowlist into verifiers; that improves test isolation but is not a security boundary for arbitrary code. Keep these jobs on disposable read-only hosted runners without production secrets.

The HTML, CSS and JavaScript under `releases/web-baseline/assets/` are checksum-pinned release references, not deployment inputs for an automatic production release. Al-Adab's existing approved link is verified as a baseline reference only. No homepage or logo overlay is included.
