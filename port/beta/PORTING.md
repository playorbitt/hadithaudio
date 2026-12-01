# Porting the beta reader to hadith.to

This folder is a **safe copy** of the beta reader (beta.hadith.to, version 4bf5bbb4, 2026-12-01).
It sits outside `public/`, so **merging this PR changes nothing on hadith.to**. It only keeps the work in the repo,
ready for the real move.

## What is here

| Folder | What it is |
|---|---|
| `sacred/` | The beta build: patch steps (`*.py`) and styles (`*.css`). `build.py` runs them in order. |
| `sacred/site/` | The built files exactly as served on beta: `index.html`, `app.js`, `app.css`, `lang.js`, `data.js`. |
| `base/` | The starting app the build patches (was `before-glass-v61`). |
| `book-notes/` | Book source names used by the build. |
| `worker/` | Beta's Worker (`worker.mjs`), its config, headers and robots file. |
| `assets/` | The logo (`hadith-three-ornaments.svg`) and banner (`al-hadith-al-nabawi.svg`). |

Not included (too big for Git, or audio): beta's data folder `d/` (167 MB of book JSON) and the 6 verse clips
(`verse/*.mp3`). Both stay on the beta Worker. `build.py` needs `d/collections.json` beside it (`../hadithto-pages/d/`)
to run; the built files in `sacred/site/` are already complete.

## What beta has that hadith.to does not

1. Home page: banner, search box under it (results open in place), books-first shelves.
2. Phone/tablet header like bible.com: book + title in one button, language pill, small Play, Companion in the Aa menu.
3. Book titles sized like bible.com (31px, 39px on wide screens).
4. Links in hadith.to's own format (`/bukhari/7`, `/bukhari/`, `/bukhari/book/3`, `/search?q=`); old `/h/c/n` and
   `/c.html` links redirect (301).
5. New logo and banner that take the theme colour; hadith.to's own Light / Sepia / Dark colours.
6. 6 AI recordings that read Qur'an now play Husary's recitation for the verse parts (Malik 1252, Muslim 1428 / 2149 /
   2150, Nasa'i 2927, Darimi 3471).

## Before switching hadith.to to this reader (not done)

The two readers use **different data formats**: hadith.to reads `public/<book>/book-<n>.json` and audio from
`cdn.hadith.to`; beta reads `/d/<book>/b<n>.json` and some audio from R2 zips (`/clip/`). So the move is a project,
not a file copy. Suggested order, each step checked on a preview before the next:

1. Keep hadith.to's data and CDN audio; teach the beta reader to read `public/<book>/book-<n>.json` and
   `cdn.hadith.to` (or generate beta's `d/` files from them in the build).
2. Turn off the 20 Darimi recordings that skip ﷺ (or replace them) - withheld recordings must never play.
3. Move the 6 verse clips and the remade Arabic audio into R2 using the existing layout
   (`hadith-to/audio/<book>/<n>.mp3`, `hadith-to/timings/<book>/<n>.json`) without overwriting anything.
4. Serve the reader from `public/` on a preview deploy; check every sitemap link (83,295 of 83,318 open on beta;
   the other 23 Malik numbers do not open on hadith.to either).
5. Switch, keeping the old reader one click away for rollback.

Nothing in this folder may mention or link the GitHub repo on the site, and the Arabic text must stay exactly as
the source.
