# Audio release lane

This read-only verifier is separate from content/search and does not call a TTS provider, a public audio URL, or Cloudflare. Keep media, private manifests, and credentials out of Git. The [apex static-input lock and R2 inventory metadata](../web-baseline/) are the only committed baselines it reads.

- CI / synthetic fixture: `node scripts/verify-audio-release.mjs --fixture`.
- Operator / index assets: `node scripts/verify-audio-release.mjs --root <restored-apex-directory>`.
- Diff metadata only: `node scripts/verify-audio-release.mjs --diff <prior-reviewed-apex-lock.json>`. Shows changes to audio indexes, not R2 objects.
- Optional private media byte pass: `node scripts/verify-audio-release.mjs --media <authorized-local-media-root> <operator-manifest.json> <reviewed-manifest-sha256>`. Use an independently pinned manifest digest, not a checksum generated beside the files in the same unattended step.

The operator-only manifest is a UTF-8 JSON object of the form `{"schema":1,"scope":"audio-media-bytes","files":[{"path":"edition/clip.mp3","bytes":123,"sha256":"<64 lower-case hex digits>"}]}`. The path is relative to the explicit media root. The verifier checks every listed byte and SHA-256 streamed from the approved local files, rejects path escapes and duplicate names, and outputs only aggregate counts on success. Do not commit the manifest or add actual recordings to fixtures. Pin a separate reviewed manifest per edition or release if needed.

On 2026-12-11 the local baseline passed 12 pinned audio-index files / 1,529,703 bytes and 32,745 index entries (legacy and current editions overlap). Git-held R2 listing metadata covered 69 selected prefixes; that is neither a media-content backup nor comprehensive object listing evidence. Short legacy hexadecimal IDs in indexes are format-checked and are not treated as media SHA-256. Media byte validation does not establish decode success, corresponding words, complete coverage, or compatible timings. Playback smoke tests and edition/audio/timing review are still release gates.
