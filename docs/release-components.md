# Independent Hadith.to release checks

The repository has five verification lanes: web, API, content/search, audio/timings, and Windows. Pull requests test the prospective merge commit, merge queues and pushes test the supplied merge/commit, and manual runs accept one component (or all) and an exact full commit SHA. Reports identify the actual checked SHA, component, test scope and result. The stable **Release components required** aggregate passes only when the planner and all selected lanes pass, or the planner explicitly selected no lanes for a documentation-only diff.

| Lane | Typical owned inputs | What its GitHub check proves |
|---|---|---|
| Web | Public/beta reader shell, CSS and JavaScript, apex static input lock | Checked-in baseline and overlays verify; release fixture and apex lock schema pass |
| API | Worker source, SQL migrations and API static input lock | Real Worker source passes dependency-isolated HTTP contract tests; migrations apply to disposable SQLite |
| Content | Text, translations, gloss, search builders and manifests | Provenance/format fixtures and deterministic offline search build/augmentation check |
| Audio | Catalog bindings, links, timing metadata and audio validation | Catalog/timing integrity fixture; not corpus-wide playback or live media access |
| Windows | Desktop source and embedded shell | Unsigned reproducible build validation from checked-in Windows sources; no signing, uploads or updater changes |

Shared data and checks select all directly affected lanes. For example, public gloss/search data selects web and content, the public Bukhari Urdu integration selects web and audio, and the API Urdu binding selects API and audio. Unrecognized paths conservatively select all lanes. Renames/deletions select the original and destination owners.

From a Git checkout with the required tools:

    python scripts/release-checks.py plan --mode manual --component api
    python scripts/release-checks.py check --component api --report <output/report.json>
    python scripts/release-checks.py stage --component api --before <baseline SHA> --candidate <candidate SHA> --target isolated-local --report <output/rehearsal.json>

The manual fixture rehearsal switches two distinct checked-out source revisions in a disposable local environment and rechecks A → B → A. It checks that the baseline was selected and tested after the candidate and still runs even if candidate validation fails. The JSON records the actual SHA for each phase. It does **not** roll back a live Deployment, D1, an API worker, an offline catalog or a signed app. Both refs need the selected lane's fixture files. GitHub exposes workflow_dispatch for a workflow on the default branch; a draft branch alone does not activate a new manual workflow.

Keep `pull_request`, not `pull_request_target`, and hosted runners with read-only contents, no persisted checkout credentials, no production credentials or protected environment in the PR workflows. Run external Cloudflare preview/deploy only from a separately approved staging process that has its own distinct hostname, storage and identity. Do not use public corpus/media copies or production databases as test collateral. Full remote web/API/assets parity, real database/canonical route smoke, representative manual audio checks, and the signing/update promotion path remain distinct release gates.
