# Home search (2026-12-01): a search box under the home banner. Typing in it opens the normal search panel with the same text
# (same suggestions and results), Enter goes to the results page. On the home page the top bar shows the logo and "hadith.to"
# where the search box usually is; once the home box scrolls out of view the top search comes back. build.py runs this after logo.py.
J = 'app.js'
swap(J, '<div class="page front"><span class="banner-m" role="img" aria-label="الحديث النبوي"></span>',
     '<div class="page front"><span class="banner-m" role="img" aria-label="الحديث النبوي"></span>'
     '<form class="homeseek" data-form="home" role="search"><label>${I.search}<span class="sr">Search</span>'
     '<input id="hq" autocomplete="off" enterkeyhint="search" placeholder="Search books, words, numbers…">'
     '<button aria-label="Search">${I.right}</button></label></form>')
# typing in the home box carries on in the search panel
swap(J, '    if (t.id === "fq") suggest();\n',
     '    if (t.id === "fq") suggest();\n'
     '    else if (t.id === "hq") { const v = t.value; t.value = ""; find(); $("fq").value = v; $("fq").setSelectionRange(v.length, v.length); suggest(); }\n')
# top bar: logo + name while the home box is in view, search once it has scrolled away
swap(J, '    scrollTo(0, 0);\n  }\n  const NOTES =',
     '    scrollTo(0, 0);\n'
     '    homeSeen?.disconnect(); root.classList.remove("seekout");\n'
     '    homeSeen = new IntersectionObserver(([e]) => root.classList.toggle("seekout", !e.isIntersecting), { rootMargin: "-72px 0px 0px 0px" });\n'
     '    homeSeen.observe(main.querySelector(".homeseek"));\n'
     '  }\n  let homeSeen;\n  const NOTES =')
# Enter in search opens the first suggestion: its link now holds the page address (/bukhari/1), so use the app's own #/ form
swap(J, 'const to = first ? first.getAttribute("href") : `#/search/${encodeURIComponent(q)}`;',
     'const to = first ? first.dataset.to || first.getAttribute("href") : `#/search/${encodeURIComponent(q)}`;')
# The home box opens the search panel right where it is (same place, results below it), not at the top of the page,
# and the home box hides while the panel is open, so there is only one search on screen.
swap(J, '  function find() {\n    closeMenu();\n',
     '  function find() {\n    closeMenu(); $("drop").classList.remove("athome"); $("drop").removeAttribute("style");\n')
swap(J, '  document.addEventListener("input", e => {\n',
     '  function findHere(box) {\n'
     '    window.homeOpenAt = Date.now(); find(); const r = box.getBoundingClientRect(), d = $("drop");\n'
     '    d.classList.add("athome"); Object.assign(d.style, { top: r.top + scrollY - 8 + "px", left: r.left + scrollX - 8 + "px", width: r.width + 16 + "px" });\n'
     '  }\n'
     '  document.addEventListener("focusin", e => { if (e.target.id === "hq") { const v = e.target.value; e.target.value = ""; findHere(e.target.closest(".homeseek")); if (v) { $("fq").value = v; suggest(); } } });\n'
     '  document.addEventListener("input", e => {\n')
# a click on the home box opens the panel; the same click must not count as "clicked outside" and close it again
swap(J, "if (!$(\"drop\").hidden && !t.closest(\"#drop\") && !t.closest('[data-do=\"find\"]')) $(\"drop\").hidden = true;",
     "if (!$(\"drop\").hidden && !t.closest(\"#drop\") && !t.closest('[data-do=\"find\"]') && !t.closest(\".homeseek\") && Date.now() - (window.homeOpenAt || 0) > 600) $(\"drop\").hidden = true;")
