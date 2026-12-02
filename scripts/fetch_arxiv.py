#!/usr/bin/env python3
"""
Fetch recent papers for the Q-Day literature panel from the arXiv API and write
public/data/papers.json.

- One request per run (the GitHub Actions workflow runs it at most once a day),
  in line with arXiv's API terms of use: https://info.arxiv.org/help/api/tou.html
- Standard library only.
- If anything fails, the previous papers.json is left untouched (the site keeps
  showing the last good version) and the script exits with a non-zero code.

Usage:  python scripts/fetch_arxiv.py [--max 80] [--out public/data/papers.json]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

API = "https://export.arxiv.org/api/query"
ATOM = "{http://www.w3.org/2005/Atom}"
ARXIV = "{http://arxiv.org/schemas/atom}"
USER_AGENT = "q-day-literature-bot/0.1 (open research site; daily, one request)"

# quant-ph in full, plus the part of cs.CR that is about quantum or post-quantum security
QUERY = '(cat:quant-ph) OR (cat:cs.CR AND (abs:quantum OR abs:"post-quantum"))'

# keyword → topic tags shown as filters on the page (lower-case match on title + abstract)
TOPICS: dict[str, list[str]] = {
    "cryptography": [r"post-quantum", r"\bpqc\b", r"lattice-based", r"\bml-kem\b", r"\bml-dsa\b", r"kyber", r"dilithium",
                     r"\brsa\b", r"shor", r"factori[sz]", r"discrete log", r"cryptanaly"],
    "qkd": [r"\bqkd\b", r"quantum key distribution", r"bb84", r"e91", r"device-independent"],
    "error-correction": [r"error correct", r"surface code", r"logical qubit", r"fault[- ]toleran", r"decoder", r"qldpc"],
    "hardware": [r"transmon", r"superconducting", r"trapped[- ]ion", r"neutral[- ]atom", r"rydberg", r"photonic", r"spin qubit",
                 r"coherence time", r"gate fidelity", r"processor"],
    "algorithms": [r"algorithm", r"grover", r"variational", r"\bqaoa\b", r"\bvqe\b", r"quantum advantage", r"complexity"],
}


def tag(text: str) -> list[str]:
    low = text.lower()
    return [t for t, pats in TOPICS.items() if any(re.search(p, low) for p in pats)]


def fetch(max_results: int) -> bytes:
    params = urllib.parse.urlencode({
        "search_query": QUERY,
        "sortBy": "submittedDate",
        "sortOrder": "descending",
        "start": 0,
        "max_results": max_results,
    })
    req = urllib.request.Request(f"{API}?{params}", headers={"User-Agent": USER_AGENT})
    last: Exception | None = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception as e:  # network hiccup: wait (≥3 s, as arXiv asks) and retry
            last = e
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"arXiv API request failed: {last}")


def clean(s: str | None) -> str:
    return re.sub(r"\s+", " ", s or "").strip()


def parse(xml: bytes) -> list[dict]:
    root = ET.fromstring(xml)
    papers = []
    for e in root.findall(f"{ATOM}entry"):
        abs_url = clean(e.findtext(f"{ATOM}id"))
        m = re.search(r"arxiv\.org/abs/(.+?)(v\d+)?$", abs_url)
        if not m:
            continue
        arxiv_id = m.group(1)
        title = clean(e.findtext(f"{ATOM}title"))
        summary = clean(e.findtext(f"{ATOM}summary"))
        cats = [c.get("term") for c in e.findall(f"{ATOM}category") if c.get("term")]
        primary = e.find(f"{ARXIV}primary_category")
        papers.append({
            "id": arxiv_id,
            "title": title,
            "authors": [clean(a.findtext(f"{ATOM}name")) for a in e.findall(f"{ATOM}author")],
            "published": clean(e.findtext(f"{ATOM}published"))[:10],
            "updated": clean(e.findtext(f"{ATOM}updated"))[:10],
            "primary": primary.get("term") if primary is not None else (cats[0] if cats else ""),
            "categories": cats,
            "summary": summary,
            "url": f"https://arxiv.org/abs/{arxiv_id}",
            "topics": tag(f"{title} {summary}"),
        })
    return papers


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--max", type=int, default=80)
    ap.add_argument("--out", default="public/data/papers.json")
    args = ap.parse_args()
    out = Path(args.out)

    try:
        papers = parse(fetch(min(max(args.max, 1), 200)))
    except Exception as e:
        print(f"error: {e} — keeping the previous {out}", file=sys.stderr)
        return 1
    if not papers:
        print(f"error: the API returned no entries — keeping the previous {out}", file=sys.stderr)
        return 1

    # keep the hand-written "paper of the week" section, if any
    previous = {}
    if out.exists():
        try:
            previous = json.loads(out.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            previous = {}
    if [p["id"] for p in previous.get("papers", [])] == [p["id"] for p in papers]:
        print("no new papers; file unchanged")
        return 0

    data = {
        "source": "arXiv API (export.arxiv.org) — metadata only; abstracts are the authors' own",
        "query": QUERY,
        "fetched": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "count": len(papers),
        "paperOfTheWeek": previous.get("paperOfTheWeek"),
        "papers": papers,
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {len(papers)} papers to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
