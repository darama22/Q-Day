#!/usr/bin/env python3
"""
Write the shared top bar and footer into every page, so they stay identical.

    python scripts/layout.py

Menu: 3D lab · Q-Day Watch · Research ▾ (Paper, Experiments, Data, Timeline) · Literature · Forum, plus a "Contribute" button.
The brand (Q-DAY) links to the home page.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = {  # file -> key of the active entry
    'index.html': 'home', 'lab.html': 'lab', 'watch.html': 'watch', 'paper.html': 'paper', 'experiments.html': 'experiments',
    'data.html': 'data', 'timeline.html': 'timeline', 'literature.html': 'literature', 'forum.html': 'forum', 'contribute.html': 'contribute',
}
RESEARCH = [('paper', 'paper.html', 'Paper', 'Artículo', 'Model, figures, validation', 'Modelo, figuras, validación'),
            ('experiments', 'experiments.html', 'Experiments', 'Experimentos', 'Grover · BB84 · CPU vs GPU', 'Grover · BB84 · CPU frente a GPU'),
            ('data', 'data.html', 'Data', 'Datos', 'Hardware, RSA-2048, PQC', 'Hardware, RSA-2048, PQC'),
            ('timeline', 'timeline.html', 'Timeline', 'Línea del tiempo', 'Key researchers and milestones', 'Investigadores e hitos clave')]


def bi(en: str, es: str) -> str:
    return f'<span lang="en">{en}</span><span lang="es">{es}</span>'


def cur(cond: bool) -> str:
    return ' aria-current="page"' if cond else ''


def topbar(active: str) -> str:
    in_research = active in {k for k, *_ in RESEARCH}
    items = '\n'.join(
        f'        <a href="{href}" role="menuitem"{cur(active == key)}><b>{bi(en, es)}</b><small>{bi(den, des)}</small></a>'
        for key, href, en, es, den, des in RESEARCH)
    return f'''<header class="topbar mono">
  <a href="./" class="brand"{cur(active == 'home')}>Q-DAY <span class="dim hide-sm">/ OPEN RESEARCH LAB</span></a>
  <nav class="mainnav" aria-label="Main / Principal">
    <a href="lab.html"{cur(active == 'lab')}>{bi('3D lab', 'Lab 3D')}</a>
    <a href="watch.html"{cur(active == 'watch')}>Q-Day Watch</a>
    <div class="navdrop{' is-current' if in_research else ''}">
      <button type="button" class="navdrop-btn" aria-expanded="false" aria-haspopup="true" aria-controls="menu-research">{bi('Research', 'Investigación')} <span class="caret" aria-hidden="true">▾</span></button>
      <div class="navdrop-menu" id="menu-research" role="menu" hidden>
{items}
      </div>
    </div>
    <a href="literature.html"{cur(active == 'literature')}>{bi('Literature', 'Literatura')}</a>
    <a href="forum.html"{cur(active == 'forum')}>{bi('Forum', 'Foro')}</a>
  </nav>
  <a href="contribute.html" class="navcta"{cur(active == 'contribute')}>{bi('Contribute', 'Contribuye')}</a>
  <nav aria-label="Language / Idioma" class="lang-switch">
    <button type="button" data-set-lang="en" aria-pressed="false">EN</button>
    <button type="button" data-set-lang="es" aria-pressed="false">ES</button>
  </nav>
</header>'''


BOOT = """<!--boot-->
  <style>
    /* paint the dark background before any CSS/JS arrives, and keep the page hidden until
       its styles are applied (avoids a flash of unstyled, blue-link content between pages) */
    html { background: #050608; color-scheme: dark; }
    body { margin: 0; background: #050608; }
    body:not(.ready) { visibility: hidden; animation: qd-boot 0s 2.5s forwards; }
    @keyframes qd-boot { to { visibility: visible; } }
  </style>
  <noscript><style>body { visibility: visible !important; }</style></noscript>
  <!--/boot-->"""

FOOTER = f'''<footer class="site-foot">
  <div class="foot-grid">
    <div class="foot-brand">
      <p class="mono foot-logo">Q-DAY</p>
      <p>{bi('An open research lab on quantum computing and the post-quantum transition.', 'Un laboratorio abierto sobre computación cuántica y la transición post-cuántica.')}</p>
      <p class="dim">{bi('Independent student project by Daniel Ramirez Atienza. Not affiliated with, reviewed or endorsed by any university or company.', 'Proyecto independiente de estudiante de Daniel Ramirez Atienza. Sin afiliación, revisión ni aval de ninguna universidad o empresa.')}</p>
    </div>
    <nav class="foot-col" aria-label="{'Lab'}">
      <p class="mono foot-h">{bi('Explore', 'Explorar')}</p>
      <a href="./">{bi('Home', 'Inicio')}</a>
      <a href="lab.html">{bi('3D lab', 'Laboratorio 3D')}</a>
      <a href="watch.html">Q-Day Watch</a>
      <a href="literature.html">{bi('Literature', 'Literatura')}</a>
      <a href="forum.html">{bi('Forum', 'Foro')}</a>
      <a href="contribute.html">{bi('Contribute', 'Contribuye')}</a>
    </nav>
    <nav class="foot-col" aria-label="Research">
      <p class="mono foot-h">{bi('Research', 'Investigación')}</p>
      <a href="paper.html">{bi('Working paper', 'Documento de trabajo')}</a>
      <a href="experiments.html">{bi('Experiments', 'Experimentos')}</a>
      <a href="data.html">{bi('Open data', 'Datos abiertos')}</a>
      <a href="timeline.html">{bi('Timeline', 'Línea del tiempo')}</a>
    </nav>
    <div class="foot-col">
      <p class="mono foot-h">{bi('Cite', 'Citar')}</p>
      <p class="mono foot-cite">Ramirez Atienza, D. (2026). <i>Q-Day</i> (v0.3.0). doi:<a href="https://doi.org/10.5281/zenodo.24760887">10.5281/zenodo.24760887</a></p>
      <p class="dim">{bi('Code MIT · Text and data CC BY 4.0', 'Código MIT · Texto y datos CC BY 4.0')}</p>
    </div>
  </div>
  <p class="foot-base mono"><span>v0.3.0 · 2026-12-02</span><span>{bi('Every number links to its source.', 'Cada número enlaza a su fuente.')}</span></p>
</footer>'''


def main() -> int:
    for name, key in PAGES.items():
        path = ROOT / name
        s = path.read_text(encoding='utf-8')
        s, n = re.subn(r'<header class="topbar mono">.*?</header>', lambda _: topbar(key), s, count=1, flags=re.S)
        if n != 1:
            print(f'{name}: no top bar found', file=sys.stderr)
            return 1
        if '<footer class="site-foot">' in s:
            s = re.sub(r'<footer class="site-foot">.*?</footer>', lambda _: FOOTER, s, count=1, flags=re.S)
        else:
            s = s.replace('<script type="module"', FOOTER + '\n\n<script type="module"', 1)
        if '<!--boot-->' in s:
            s = re.sub(r'<!--boot-->.*?<!--/boot-->', lambda _: BOOT, s, count=1, flags=re.S)
        else:
            s = s.replace('</head>', '  ' + BOOT + '\n</head>', 1)
        path.write_text(s, encoding='utf-8')
        print('updated', name)
    return 0


if __name__ == '__main__':
    sys.exit(main())
