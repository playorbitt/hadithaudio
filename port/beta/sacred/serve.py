# Local preview only -> http://localhost:8906   Page files come from sacred/site; hadith data and fonts are read from hadithto-pages.
import functools, http.server, os
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.join(HERE, 'site'); BETA = os.path.join(HERE, '..', 'hadithto-pages')
OWN = {'/': 'index.html', **{'/' + f: f for f in ('index.html', 'app.js', 'app.css', 'lang.js', 'data.js')}}

class Page(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        own = OWN.get(path.split('?')[0].split('#')[0])
        p = path.split('?')[0]
        if not own and p != '/' and '.' not in p.rsplit('/', 1)[-1] and not p.startswith(('/d/', '/s/', '/notes/', '/fonts/', '/clip/')): own = 'index.html'   # page addresses like /bukhari/7
        return os.path.join(SITE, own) if own else super().translate_path(path)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache'); super().end_headers()

http.server.ThreadingHTTPServer(('127.0.0.1', 8906), functools.partial(Page, directory=BETA)).serve_forever()
