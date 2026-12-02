#!/usr/bin/env python3
"""
Build public/watch.xml (RSS 2.0) from public/data/watch.json, so readers can follow
Q-Day Watch in any feed reader. Run after adding an issue:

    python scripts/build_feed.py [--site https://example.github.io/q-day/]
"""
import argparse
import json
from datetime import datetime, timezone
from email.utils import format_datetime
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent


def link(src: str | None) -> str:
    if not src:
        return ''
    kind, _, ident = src.partition(':')
    return {'doi': f'https://doi.org/{ident}', 'arXiv': f'https://arxiv.org/abs/{ident}', 'url': ident}.get(kind, '')


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--site', default='./', help='public base URL of the site (used in item links)')
    args = ap.parse_args()
    base = args.site if args.site.endswith('/') else args.site + '/'
    data = json.loads((ROOT / 'public/data/watch.json').read_text(encoding='utf-8'))

    items = []
    for issue in sorted(data['issues'], key=lambda i: i['date'], reverse=True):
        when = datetime.fromisoformat(issue['date']).replace(tzinfo=timezone.utc)
        body = [f"<p>{escape(issue['lede']['en'])}</p>", '<ul>']
        for it in issue['items']:
            href = link(it.get('source'))
            src = f' (<a href="{escape(href)}">source</a>)' if href else ''
            body.append(f"<li>{escape(it['en'])}{src}</li>")
        body.append('</ul>')
        url = f"{base}watch.html#issue-{issue['id']}"
        items.append(f"""  <item>
    <title>{escape(f"Q-Day Watch #{issue['number']} — {issue['title']['en']}")}</title>
    <link>{escape(url)}</link>
    <guid isPermaLink="false">q-day-watch-{issue['id']}</guid>
    <pubDate>{format_datetime(when)}</pubDate>
    <description>{escape(''.join(body))}</description>
  </item>""")

    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>Q-Day Watch</title>
  <link>{escape(base)}watch.html</link>
  <description>How close is Q-Day? A short monthly bulletin from the Q-Day open research lab. Every item links to its source.</description>
  <language>en</language>
{chr(10).join(items)}
</channel>
</rss>
"""
    (ROOT / 'public/watch.xml').write_text(xml, encoding='utf-8')
    print(f'wrote public/watch.xml with {len(items)} issue(s)')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
