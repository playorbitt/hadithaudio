# Hadith.to Desktop for Windows

Windows x64 desktop source for Hadith.to. This subtree contains the native WebView2 host, offline reader shell, asset allowlists, and build tools. The site and its production services are independent.

## Build on Windows

Install the x64 Rust MSVC toolchain, Visual Studio Build Tools (C++ build tools and Windows SDK), Python 3.10 or newer, and the Microsoft Edge Evergreen WebView2 Runtime. For the optional setup EXE, also install NSIS 3 and put `makensis` on PATH (or supply its path with `--makensis`).

From this directory:

```powershell
cargo test --locked
py -3 tools/build-portable.py
py -3 tools/build-installer.py dist/Hadith.to-Desktop-v0.5.11-win-x64-sync.zip
```

Read `VERSION` for the current release version. Both artifacts are written to `dist/`. Extract the portable ZIP into a fresh directory and run `Hadith.to Desktop.exe`. To run the local smoke check instead, run the executable with `--check` in that fresh directory and read `desktop-smoke.txt`. Install or test updates only in a disposable directory, not over your working copy.

## Verify Windows independently

From the repository root, run the lightweight source/allowlist and archive fixture checks on any platform:

```text
python desktop/windows/tools/verify-desktop.py
```

On Windows x64, add `--build` for the full check:

```powershell
python desktop/windows/tools/verify-desktop.py --build
```

This runs the locked Rust tests, packages the release executable and offline reader, verifies the ZIP entries and checksums against the checkout, and executes `--check` from a fresh temporary extraction. It does not start the WebView UI or fetch library content. Cargo can fetch pinned dependencies on the first build. To compile an unsigned installer on a local machine with NSIS already installed, append `--makensis "C:\path\to\makensis.exe"`.

[Windows desktop Actions](../../.github/workflows/windows-desktop.yml) runs only for Windows-source pull-request changes or when dispatched manually (the workflow must first exist on the repository's default branch). The optional `build_installer` input enables an unsigned setup EXE for manual runs; ordinary PR checks never upload artifacts. Manual runs attach unsigned artifacts for testing, not publication. Neither mode deploys the website, changes its content/audio, signs an update or modifies a public release feed. A signed release, actual WebView2 rendering, install/uninstall, and offline playback still need separate runtime/release checks.

## Data and updates

No books, gloss dictionaries, audio recordings, user notes, browser profiles, release binaries, or credentials belong in source control. The committed small manifest lists already public recording locations and verification metadata; the timings file contains public offsets and fingerprints, not the text or audio. Book and audio downloads remain separate and are stored on the user's computer. Offline highlighting needs a supported matching text and track. Export of excerpts from a shared recording requires an existing FFmpeg installation; individual MP3 exports do not.

The updater only checks the official feed for signed metadata. The public verification key in Rust is intentionally distributed. Keep the private signing key offline and out of GitHub, CI, artifacts, and ordinary packaging. Release builds do not enable the test-only `qa-fixture` feature.

## Assets

Site icons and the reader shell are the assets from the official Windows release. The bundled Scheherazade New font is provided under the [SIL Open Font License 1.1](assets/Scheherazade-New-OFL.txt); [upstream source](https://github.com/silnrsi/font-scheherazade). The embedded Noto Nastaliq Urdu font is also under the [SIL Open Font License 1.1](resources/noto-nastaliq-urdu-OFL.txt); [upstream source](https://github.com/notofonts/nastaliq). Other existing repository terms apply to the app code.
