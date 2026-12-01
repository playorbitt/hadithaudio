# A simpler reader bar on phones and tablets (2026-12-01). build.py runs this after speed.py, with swap() and F available.
# 1. The book button says which collection and chapter you're in.  2. The reading choice has a ▾ so it reads as a menu.
# 3. Play moves into the bar and no longer covers the text.  4. Controls in the bar are 44px.
J = 'app.js'
swap(J, '''$("toolbar").innerHTML = st.page === "read" ? `<button class="pill place" data-do="picker"><span dir="auto">${esc(at)}</span><small>▼</small></button>''',
        '''$("toolbar").innerHTML = st.page === "read" ? `<button class="pill place" data-do="picker" aria-label="${esc(C.short)}: ${esc(at)}. Choose a book"><span class="pl"><b class="pl-c">${esc(C.short)}</b><span class="pl-t" dir="auto">${esc(at)}</span></span><small>▼</small></button>''')
swap(J, '''aria-label="Translation: ${V[1]}">${V[0]}</button>${ic(byHadith() ? I.lines : I.cards, byHadith() ? "Book view" : "Hadith by hadith", `data-do="mode" ${par ? "hidden" : ""}`)}''',
        '''aria-label="Translation: ${V[1]}">${V[0]}<small>▼</small></button>${ic(byHadith() ? I.lines : I.cards, byHadith() ? "Book view" : "Hadith by hadith", `data-do="mode" ${par ? "hidden" : ""}`)}<button class="ic tplay" data-do="tp" aria-label="Play audio">${I.play}</button>''')
swap(J, '    if (q) { q.innerHTML = on ? I.pause : I.play;',
        '''    document.querySelectorAll(".tplay").forEach(b => { b.innerHTML = on ? I.pause : I.play; b.classList.toggle("on", !!on); b.setAttribute("aria-label", on ? "Pause" : "Play audio"); b.disabled = loading; });
    if (q) { q.innerHTML = on ? I.pause : I.play;''')
# 5. On phones and tablets, "Hadith by hadith / Book view" moves from the bar into the Aa menu, so the book name has room.
swap(J, '''${ic(byHadith() ? I.lines : I.cards, byHadith() ? "Book view" : "Hadith by hadith", `data-do="mode" ${par ? "hidden" : ""}`)}<button class="ic tplay"''',
        '''${ic(byHadith() ? I.lines : I.cards, byHadith() ? "Book view" : "Hadith by hadith", `data-do="mode" ${par ? "hidden" : ""}`, "t-mode")}<button class="ic tplay"''')
swap(J, '''more(e) { menu(e, mi(I.par, par ? "Close parallel" : "Parallel", 'data-do="par"') +''',
        '''more(e) { menu(e, (small() && !par ? mi(byHadith() ? I.lines : I.cards, byHadith() ? "Book view" : "Hadith by hadith", 'data-do="mode"') : "") + mi(I.par, par ? "Close parallel" : "Parallel", 'data-do="par"') +''')
# 6. Tapping the translation opens the hadith's action card too, not only the Arabic or the number.
swap(J, '''if (sec && !byHadith() && t.closest(".c, .v sup") && !String(getSelection()))''', '''if (sec && !byHadith() && t.closest(".c, .v") && !t.closest("button, a, input, textarea") && !String(getSelection()))''')
# 7. Companion leaves the bar at every size; it's always in the Aa menu instead (with Full screen still there on desktop).
swap(J, '''(small() ? mi(I.comp, "Companion", 'data-do="comp-m"') : mi(I.full, "Full screen", 'data-do="full-m"'))''',
        '''mi(I.comp, "Companion", 'data-do="comp-m"') + (small() ? "" : mi(I.full, "Full screen", 'data-do="full-m"'))''')
