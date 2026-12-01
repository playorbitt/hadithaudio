# Addresses in the main site's style (2026-12-01): /bukhari/7 instead of #/read/bukhari/1/7. build.py runs this after links.py.
# Inside, pages are still chosen with the older #/ form, so the rest of the app is unchanged. Old #/ links still open (they become paths).
J = 'app.js'
# Files load from the site root, so they also load on /bukhari/7.
for f in ('app.css', 'data.js', 'lang.js', 'app.js'):
    pre = 'href="' if f.endswith('css') else 'src="'
    swap('index.html', pre + f, pre + '/' + f)

swap(J, '  const PAGES = {', r'''  // ---------- addresses ----------
  // The address bar uses the main site's style. #/read/bukhari/1/7 -> /bukhari/7, #/c/bukhari -> /bukhari/, #/search/x -> /search?q=x.
  const SIMPLE = ["today", "collections", "languages", "library", "help", "about"];
  function toPath(h) {
    const [, page = "", a, b, c] = String(h || "#/").replace(/^#/, "").split("/");
    if (!page) return "/";
    if (page === "read" && a) return c ? `/${a}/${c}` : b ? `/${a}/book/${b}` : `/${a}/`;
    if (page === "at" && a && b) return `/${a}/${b}`;
    if (page === "c" && a) return `/${a}/`;
    if ((page === "compare" || page === "hadith") && a && b) return `/${a}/${b}/compare`;
    if (page === "search") return a ? `/search?q=${a}` : "/search";
    if (SIMPLE.includes(page)) return "/" + page;
    return "/" + h;
  }
  function fromPath() {
    const s = location.pathname.split("/").filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch { return x; } });
    if (!s.length) return "#/";
    if (s[0] === "search") { const q = new URLSearchParams(location.search).get("q") || ""; return q ? `#/search/${encodeURIComponent(q)}` : "#/search"; }
    if (s.length === 1 && SIMPLE.includes(s[0])) return "#/" + s[0];
    const c = s[0].toLowerCase();
    if (bySlug[c]) {
      if (s.length === 1) return `#/c/${c}`;
      if (s[1] === "book" && /^\d+$/.test(s[2] || "")) return `#/read/${c}/${s[2]}`;
      if (/^\d+[a-z]?$/i.test(s[1])) return `#/${s[2] === "compare" ? "compare" : "at"}/${c}/${s[1].toLowerCase()}`;
    }
    return "#/";
  }
  // The page to show: what the app last chose (kept with this history entry), or what the address says.
  const here = () => { const h = history.state?.h; return h && toPath(h) === location.pathname + location.search ? h : fromPath(); };
  const nav = (h, replace) => { history[replace ? "replaceState" : "pushState"]({ h }, "", toPath(h)); route(); };
  // Links in the page show the real address (for copying and opening in a new tab); a click stays in the app.
  const fixLinks = r => r?.querySelectorAll?.('a[href^="#/"]').forEach(a => { a.dataset.to = a.getAttribute("href"); a.setAttribute("href", toPath(a.dataset.to)); });
  new MutationObserver(m => m.forEach(r => r.addedNodes.forEach(n => n.nodeType === 1 && (n.matches('a[href^="#/"]') ? fixLinks(n.parentNode) : fixLinks(n))))).observe(document.body, { childList: true, subtree: true });

  const PAGES = {''')
swap(J, 'const id = ++st.view, [, page, a, b, c] = location.hash.split("/");', 'const id = ++st.view, [, page, a, b, c] = here().split("/");')
swap(J, 'if (!meta) { location.replace(`#/c/${SLUG}`); return; }', 'if (!meta) { nav(`#/c/${SLUG}`, true); return; }')
assert F[J].count('location.replace(') == 3
F[J] = F[J].replace('location.replace(', 'nav.R(')      # nav.R(x) = go(x, true): replace this history entry
F[J] = F[J].replace("  // Links in the page show the real address", "  nav.R = h => nav(h, true);\n  // Links in the page show the real address", 1)
for a, b in [('compare: () => { location.hash = `#/compare/${SLUG}/${order()[0]}`; },', 'compare: () => { nav(`#/compare/${SLUG}/${order()[0]}`); },'),
             ('history.replaceState(null, "", readUrl(b, n));', 'history.replaceState({ h: readUrl(b, n) }, "", toPath(readUrl(b, n))); fixLinks(document);'),
             ('location.hash = readUrl(bookOf(d.n).book, d.n); return; }', 'nav(readUrl(bookOf(d.n).book, d.n)); return; }'),
             ('$("drop").hidden = true; if (to === location.hash) route(); else location.hash = to;', '$("drop").hidden = true; if (to === here()) route(); else nav(to);'),
             ('''      if (b.matches("a[href^='#/']")) {   // same address again still closes panels and goes there
        $("drop").hidden = true; ["picker", "modal"].forEach(x => $(x).open && $(x).close());
        if (b.getAttribute("href") === location.hash) { e.preventDefault(); route(); }
      }''', '''      if (b.matches("a[data-to]") && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {   // stays in the app; same address again still closes panels
        e.preventDefault(); $("drop").hidden = true; ["picker", "modal"].forEach(x => $(x).open && $(x).close());
        const h = b.dataset.to; if (h === here()) route(); else nav(h);
      }'''),
             ('  addEventListener("hashchange", route);', '  addEventListener("popstate", route);\n  addEventListener("hashchange", () => { if (location.hash.startsWith("#/")) nav(location.hash, true); });'),
             ('      mem.set("recent", recent); mem.set("recentUi", ui);\n    }\n    route();\n', '      mem.set("recent", recent); mem.set("recentUi", ui);\n    }\n    if (location.hash.startsWith("#/")) history.replaceState({ h: location.hash }, "", toPath(location.hash));   // old #/ links\n    route(); fixLinks(document);\n')]:
    swap(J, a, b)
# location.hash = readUrl(...) in "home-listen": the address must go through go() too
i = F[J].index('async "home-listen"()'); j = F[J].index('location.hash = ', i); assert j - i < 400
F[J] = F[J][:j] + 'void nav(' + F[J][j + len('location.hash = '):].replace(';', ');', 1)
assert 'location.hash =' not in F[J] and 'location.replace(' not in F[J], 'an address change was missed'
