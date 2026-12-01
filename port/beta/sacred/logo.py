# Logo (2026-12-01): the user's "hadith-three-ornaments-gold.svg" (copied unchanged as hadith-three-ornaments.svg). The favicon shows it in its own gold;
# so it is dark on light pages and light on dark ones (CSS mask; the file is only used for its shape). build.py runs this after banner.py.
swap('index.html', '<link rel="icon" href="/favicon-stacked.svg">', '<link rel="icon" href="/hadith-three-ornaments.svg" type="image/svg+xml">')
assert F['app.js'].count('<img src="/favicon-stacked.svg" alt="">') == 3
F['app.js'] = F['app.js'].replace('<img src="/favicon-stacked.svg" alt="">', '<span class="logo-m" aria-hidden="true"></span>')
