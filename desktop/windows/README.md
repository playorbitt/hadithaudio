# Hadith.to Desktop for Windows

Windows x64 desktop source for Hadith.to. This subtree contains the native WebView2 host, offline reader shell, asset allowlists, and build tools. The site and its production services are independent.

## Build on Windows

Install the x64 Rust MSVC toolchain, Visual Studio Build Tools (C++ build tools and Windows SDK), Python 3.10 or newer, and the Microsoft Edge Evergreen WebView2 Runtime. For the optional setup EXE, also install NSIS 3 and put `makensis` on PATH (or supply its path with `--makensis`).

From this directory:

```powershell
cargo test --locked
py -3 tools/build-portable.py
py -3 tools/build-installer.py dist/Hadith.to-Desktop-v0.5.10-win-x64-sync.zip
```

Read `VERSION` for the current release version. Both artifacts are written to `dist/`. Extract the portable ZIP into a fresh directory and run `Hadith.to Desktop.exe`. To run the local smoke check instead, run the executable with `--check` in that fresh directory and read `desktop-smoke.txt`. Install or test updates only in a disposable directory, not over your working copy.

The GitHub Actions Windows build can be started manually. It makes unsigned ZIP and setup artifacts only. It does not deploy the website, sign an update, or modify any public release feed.

## Data and updates

No books, gloss dictionaries, audio recordings, user notes, browser profiles, release binaries, or credentials belong in source control. The committed small manifest lists already public recording locations and verification metadata; the timings file contains public offsets and fingerprints, not the text or audio. Book and audio downloads remain separate and are stored on the user's computer. Offline highlighting needs a supported matching text and track. Export of excerpts from a shared recording requires an existing FFmpeg installation; individual MP3 exports do not.

The updater only checks the official feed for signed metadata. The public verification key in Rust is intentionally distributed. Keep the private signing key offline and out of GitHub, CI, artifacts, and ordinary packaging. Release builds do not enable the test-only `qa-fixture` feature.

## Assets

Site icons and the reader shell are the assets from the official Windows release. The bundled Scheherazade New font is provided under the [SIL Open Font License 1.1](assets/Scheherazade-New-OFL.txt); [upstream source](https://github.com/silnrsi/font-scheherazade). The embedded Noto Nastaliq Urdu font is also under the [SIL Open Font License 1.1](resources/noto-nastaliq-urdu-OFL.txt); [upstream source](https://github.com/notofonts/nastaliq). Other existing repository terms apply to the app code.
