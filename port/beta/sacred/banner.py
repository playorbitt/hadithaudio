# Home banner (2026-12-01): the user's wide "الحديث النبوي" calligraphy. Like quran.com, it is a soft shade of the theme's own text colour
# (CSS mask of al-hadith-al-nabawi.svg, whose shapes are unchanged), so it suits light and dark themes. build.py runs this after routes.py.
swap('app.js', '<img class="mark" src="/hadith-calligraphy.svg" alt="">', '<span class="banner-m" role="img" aria-label="الحديث النبوي"></span>')
