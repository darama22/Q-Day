#!/usr/bin/env python3
"""
Write the shared top bar and footer into every page, so they stay identical.

    python scripts/layout.py

Menu: Results · Data · Method · Paper · About (plain text links). Literature, contribute, forum, experiments,
timeline and the 3D model are linked from the About page and the footer.
The brand (Q-DAY) links to the home page.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = {  # file -> key of the active entry
    'index.html': 'home', 'lab.html': 'lab', 'watch.html': 'watch', 'paper.html': 'paper', 'experiments.html': 'experiments',
    'data.html': 'data', 'physics.html': 'physics', 'timeline.html': 'timeline', 'literature.html': 'literature', 'forum.html': 'forum', 'contribute.html': 'contribute',
    'about.html': 'about',
}
# which menu entry is highlighted on each page (pages outside the menu fall under the closest section)
SECTION = {'watch': 'results', 'data': 'data', 'literature': 'data', 'physics': 'method', 'paper': 'paper',
           'experiments': 'about', 'contribute': 'about', 'forum': 'about', 'timeline': 'about', 'lab': 'about', 'about': 'about'}
def bi(en: str, es: str) -> str:
    return f'<span lang="en">{en}</span><span lang="es">{es}</span>'


def cur(cond: bool) -> str:
    return ' aria-current="page"' if cond else ''


def topbar(active: str) -> str:
    links = [('results', 'watch.html', 'Results', 'Resultados'), ('data', 'data.html', 'Data', 'Datos'), ('method', 'physics.html', 'Method', 'Método'),
             ('paper', 'paper.html', 'Paper', 'Artículo'), ('about', 'about.html', 'About', 'Acerca de')]
    sec = SECTION.get(active)
    items = '\n'.join(f'    <a href="{href}"{cur(sec == key)}>{bi(en, es)}</a>' for key, href, en, es in links)
    return f'''<header class="topbar">
  <a href="./" class="brand"{cur(active == 'home')}>Q-Day</a>
  <nav class="mainnav" aria-label="Main / Principal">
{items}
  </nav>
  <nav aria-label="Language / Idioma" class="lang-switch">
    <button type="button" data-set-lang="en" aria-pressed="false">EN</button>
    <button type="button" data-set-lang="es" aria-pressed="false">ES</button>
  </nav>
</header>'''


def boot(dark: bool) -> str:
    bg = '#050608' if dark else '#fbfbf9'
    scheme = 'dark' if dark else 'light'
    return f"""<!--boot-->
  <style>
    /* paint the background before any CSS/JS arrives, and keep the page hidden until
       its styles are applied (avoids a flash of unstyled content between pages) */
    html {{ background: {bg}; color-scheme: {scheme}; }}
    body {{ margin: 0; background: {bg}; }}
    body:not(.ready) {{ visibility: hidden; animation: qd-boot 0s 2.5s forwards; }}
    @keyframes qd-boot {{ to {{ visibility: visible; }} }}
  </style>
  <noscript><style>body {{ visibility: visible !important; }}</style></noscript>
  <!--/boot-->"""

FOOTER = f'''<footer class="site-foot">
  <div class="foot-grid">
    <div class="foot-brand">
      <p class="foot-logo">Q-Day</p>
      <p>{bi('An open, sourced and versioned dataset of quantum resource estimates for breaking public-key cryptography.', 'Un dataset abierto, con fuentes y versionado de estimaciones de recursos cuánticos para romper la criptografía de clave pública.')}</p>
      <p class="dim">{bi('Independent research by Daniel Ramirez Atienza. Not affiliated with, reviewed or endorsed by any university or company.', 'Investigación independiente de Daniel Ramirez Atienza. Sin afiliación, revisión ni aval de ninguna universidad o empresa.')}</p>
    </div>
    <nav class="foot-col" aria-label="Research / Investigación">
      <p class="foot-h">{bi('Research', 'Investigación')}</p>
      <a href="data.html">Dataset</a>
      <a href="data.html#method">{bi('Method', 'Método')}</a>
      <a href="physics.html">{bi('Physics model', 'Modelo físico')}</a>
      <a href="paper.html">{bi('Paper', 'Artículo')}</a>
      <a href="watch.html">Q-Day Watch</a>
      <a href="literature.html">{bi('Literature', 'Literatura')}</a>
    </nav>
    <nav class="foot-col" aria-label="More / Más">
      <p class="foot-h">{bi('More', 'Más')}</p>
      <a href="about.html">{bi('About', 'Acerca de')}</a>
      <a href="contribute.html">{bi('Contribute', 'Contribuir')}</a>
      <a href="experiments.html">{bi('Experiments', 'Experimentos')}</a>
      <a href="timeline.html">{bi('Timeline', 'Línea del tiempo')}</a>
      <a href="forum.html">{bi('Forum', 'Foro')}</a>
      <a href="lab.html">{bi('3D model (outreach)', 'Modelo 3D (divulgación)')}</a>
      <a href="https://github.com/darama22/Q-Day">GitHub</a>
    </nav>
    <div class="foot-col">
      <p class="foot-h">{bi('Cite', 'Citar')}</p>
      <p class="foot-cite">Ramirez Atienza, D. (2026). <i>Q-Day: an open, sourced dataset of quantum resource estimates for breaking RSA and elliptic-curve cryptography</i> (v0.4.0). Zenodo. doi:<a href="https://doi.org/10.5281/zenodo.24760886">10.5281/zenodo.24760886</a></p>
      <p class="dim">{bi('Code MIT · Text and data CC BY 4.0', 'Código MIT · Texto y datos CC BY 4.0')}</p>
    </div>
  </div>
  <p class="foot-base"><span>v0.4.0 · 2026-12-02</span><span>{bi('Every number links to its source.', 'Cada número enlaza a su fuente.')}</span></p>
</footer>'''


SITE = 'https://darama22.github.io/Q-Day/'


def og(name: str, page: str) -> str:
    """Link-preview tags (Open Graph / Twitter) from the page's own English title and description."""
    title = re.search(r'<meta name="title-en" content="([^"]*)"', page)
    desc = re.search(r'<meta name="description" content="([^"]*)"', page)
    url = SITE + ('' if name == 'index.html' else name)
    t = title.group(1) if title else 'Q-Day'
    d = desc.group(1) if desc else ''
    return (f'  <!--og--><link rel="canonical" href="{url}" />\n'
            f'  <meta property="og:type" content="website" />\n'
            f'  <meta property="og:site_name" content="Q-Day" />\n'
            f'  <meta property="og:title" content="{t}" />\n'
            f'  <meta property="og:description" content="{d}" />\n'
            f'  <meta property="og:url" content="{url}" />\n'
            f'  <meta name="twitter:card" content="summary" /><!--/og-->')


# reading order of the main sections: each page ends with a link to the next one
NEXT = {
    'watch': ('data.html', 'Data', 'Datos', 'Every estimate behind these numbers, each with its source', 'Todas las estimaciones detrás de estas cifras, cada una con su fuente'),
    'data': ('physics.html', 'Method', 'Método', 'Why it takes so many qubits: the physics model', 'Por qué hacen falta tantos qubits: el modelo físico'),
    'literature': ('data.html', 'Data', 'Datos', 'Back to the verified estimates', 'Volver a las estimaciones verificadas'),
    'physics': ('paper.html', 'Paper', 'Artículo', 'The full paper: findings, method and limits', 'El artículo completo: resultados, método y límites'),
    'paper': ('watch.html', 'Results', 'Resultados', 'How close is Q-Day today?', '¿Cuánto falta hoy para el Q-Day?'),
    'about': ('watch.html', 'Results', 'Resultados', 'Start with the answer: how close is Q-Day?', 'Empieza por la respuesta: ¿cuánto falta para el Q-Day?'),
}


def next_link(key: str) -> str:
    href, ken, kes, ten, tes = NEXT[key]
    return (f'<!--next--><nav class="next-page" aria-label="Next / Siguiente"><a href="{href}">'
            f'<span class="next-k">{bi("Next", "Siguiente")} · {bi(ken, kes)}</span>'
            f'<span class="next-t">{bi(ten, tes)} →</span></a></nav><!--/next-->')


def main() -> int:
    for name, key in PAGES.items():
        path = ROOT / name
        s = path.read_text(encoding='utf-8')
        s, n = re.subn(r'<header class="topbar[^"]*">.*?</header>', lambda _: topbar(key), s, count=1, flags=re.S)
        if n != 1:
            print(f'{name}: no top bar found', file=sys.stderr)
            return 1
        if '<footer class="site-foot">' in s:
            s = re.sub(r'<footer class="site-foot">.*?</footer>', lambda _: FOOTER, s, count=1, flags=re.S)
        else:
            s = s.replace('<script type="module"', FOOTER + '\n\n<script type="module"', 1)
        if '<!--boot-->' in s:
            s = re.sub(r'<!--boot-->.*?<!--/boot-->', lambda _: boot(key == 'lab'), s, count=1, flags=re.S)
        else:
            s = s.replace('</head>', '  ' + BOOT + '\n</head>', 1)
        s = re.sub(r'\n?  <!--og-->.*?<!--/og-->', '', s, flags=re.S)
        s = s.replace('\n  <!--boot-->', '\n' + og(name, s) + '\n  <!--boot-->', 1)
        s = re.sub(r'\n?<!--next-->.*?<!--/next-->', '', s, flags=re.S)
        if key in NEXT:
            s = s.replace('\n</main>', '\n' + next_link(key) + '\n</main>', 1)
        path.write_text(s, encoding='utf-8')
        print('updated', name)
    return 0


if __name__ == '__main__':
    sys.exit(main())
