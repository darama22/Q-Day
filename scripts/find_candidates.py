#!/usr/bin/env python3
"""
Find new papers that may contain a resource estimate for breaking RSA or elliptic curves, and list
them in public/data/candidates.json for a person to verify.

This script never copies a number into the dataset. A candidate becomes a row of
public/data/estimates.json only after someone reads the paper and writes the row by hand in
scripts/make_estimates.py, with the place where each value was checked.

- One request to the arXiv API per run (the workflow runs it at most once a day), as the arXiv API
  terms of use ask: https://info.arxiv.org/help/api/tou.html
- Papers already in the dataset are marked "in-dataset"; papers reviewed and left out keep the
  reason recorded in REVIEWED below.
- If arXiv cannot be reached, the previous candidates.json is left untouched.

Usage:  python scripts/find_candidates.py [--max 100]
        python scripts/find_candidates.py --offline   (reclassify only, no request)
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "candidates.json"
ESTIMATES = ROOT / "public" / "data" / "estimates.json"
API = "https://export.arxiv.org/api/query"
ATOM = "{http://www.w3.org/2005/Atom}"
USER_AGENT = "q-day-candidates-bot/0.1 (open research dataset; daily, one request)"

QUERY = ('(abs:"resource estimate" OR abs:"resource estimates" OR abs:"resource estimation" OR abs:"resource analysis" '
         'OR abs:"physical qubits" OR abs:"Toffoli gates") AND (abs:RSA OR abs:"elliptic curve" OR abs:ECDLP '
         'OR abs:factoring OR abs:"discrete logarithm")')

# a candidate must talk about the targets and about a quantum cost
TARGET = re.compile(r"\brsa\b|elliptic.curve|ecdlp|discrete logarithm|secp256k1|\bp-256\b|\bfactoring\b|integer factori[sz]|shor's algorithm", re.I)
COST = re.compile(r"qubit|toffoli|t gates|t-count|runtime|run time", re.I)

# reviewed by a person and left out of the dataset, with the reason (arXiv id → reason)
REVIEWED: dict[str, str] = {
    "2605.03951": "Distributed compilation; states a per-shot time relative to a single module but no total qubit count and run time that can be read without assumptions.",
    "1605.07197": "Sizes the magic-state factory only (6.3 million data qubits), not the whole machine.",
    "2503.02984": "Binary-field elliptic curves, outside the dataset's scope (prime-field curves).",
    "2508.14011": "Benchmark suite of ECDLP challenges; its physical figures are scenarios, not a new estimate.",
    "2304.14344": "Energy per key from estimates already in the literature; no new resource estimate.",
    "2609.09582": "Counts one point-addition call, not a full run of Shor's algorithm (the abstract says so).",
    "2502.17325": "Reports relative savings (2–6 % run time) on Gidney & Ekerå 2021, not a new absolute count.",
    "2512.02890": "Architecture study; reuses a known logical circuit (2871 logical qubits) and reports relative error rates.",
    # reviewed 2026-12-03 from the abstracts
    "2610.10490": "Re-analysis of existing estimates with uncertainty intervals over hardware parameters; no new circuit or single estimate.",
    "2608.04780": "Small demonstration of dynamic circuits on current hardware; no resource estimate for RSA or elliptic curves.",
    "2608.03188": "Logic-synthesis method (ESOP factoring); no estimate for RSA or elliptic curves.",
    "2606.04038": "Logic-synthesis method (Boolean factoring); no estimate for RSA or elliptic curves.",
    "2603.25519": "Bitcoin mining with Grover's algorithm, not Shor's attack on keys.",
    "2603.12917": "Asymptotic improvement of comparator and incrementer subroutines; no full estimate.",
    "2602.15217": "Interview study with researchers; no resource estimate.",
    "2602.14273": "qLDPC architecture with relative footprint reductions; no absolute estimate for RSA or elliptic curves in the abstract.",
    "2512.15330": "Runs small instances of Shor's algorithm on today's cloud processors; no resource estimate for cryptographic key sizes.",
    "2510.10967": "Decoded Quantum Interferometry for another problem (OPI), not RSA or elliptic curves.",
    "2501.16136": "Binary-field multiplication (curves over GF(2^n)), outside the dataset's scope.",
    "2410.00899": "Multiplication subroutine; reports a relative saving (up to about 30 % of Toffoli gates), not a full estimate.",
    "2409.18534": "Quantum annealing for discrete logarithms over binary fields, outside the dataset's scope.",
    "2407.07758": "Experimental Toffoli gate with trapped-ion qutrits; no resource estimate.",
}


def arxiv_id(url: str) -> str:
    return re.sub(r"v\d+$", "", url.rsplit("/abs/", 1)[-1])


def in_dataset() -> set[str]:
    rows = json.loads(ESTIMATES.read_text(encoding="utf8"))["rows"]
    return {r["source"].split(":", 1)[1] for r in rows if str(r.get("source", "")).startswith("arXiv:")}


def fetch(max_results: int) -> bytes:
    params = urllib.parse.urlencode({"search_query": QUERY, "sortBy": "submittedDate", "sortOrder": "descending",
                                     "start": 0, "max_results": max_results})
    req = urllib.request.Request(f"{API}?{params}", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--max", type=int, default=100)
    ap.add_argument("--offline", action="store_true", help="only reclassify the current list (after editing REVIEWED or the dataset)")
    args = ap.parse_args()
    if args.offline:
        root = ET.fromstring(f"<feed xmlns='{ATOM[1:-1]}'/>")
    else:
        try:
            root = ET.fromstring(fetch(args.max))
        except Exception as e:  # network or parse error: keep the previous list
            print(f"arXiv unavailable: {e}", file=sys.stderr)
            return 1

    known = in_dataset()
    previous = {c["id"]: c for c in json.loads(OUT.read_text(encoding="utf8"))["rows"]} if OUT.exists() else {}
    found: dict[str, dict] = {}
    for e in root.findall(f"{ATOM}entry"):
        i = arxiv_id(e.findtext(f"{ATOM}id", ""))
        title = " ".join(e.findtext(f"{ATOM}title", "").split())
        summary = " ".join(e.findtext(f"{ATOM}summary", "").split())
        if not i or not TARGET.search(f"{title} {summary}") or not COST.search(summary):
            continue
        found[i] = {
            "id": i, "title": title,
            "authors": ", ".join(a.findtext(f"{ATOM}name", "") for a in e.findall(f"{ATOM}author")),
            "date": e.findtext(f"{ATOM}published", "")[:10], "url": f"https://arxiv.org/abs/{i}",
        }
    # keep earlier candidates that dropped out of this window
    for i, c in previous.items():
        found.setdefault(i, {k: c[k] for k in ("id", "title", "authors", "date", "url")})
    for i, c in found.items():
        if i in known:
            c["status"], c["reason"] = "in-dataset", None
        elif i in REVIEWED:
            c["status"], c["reason"] = "excluded", REVIEWED[i]
        else:
            c["status"], c["reason"] = "to-verify", None

    rows = sorted(found.values(), key=lambda c: c["date"], reverse=True)
    old = json.loads(OUT.read_text(encoding="utf8")) if OUT.exists() else {}
    if old.get("rows") == rows:
        print("No changes.")
        return 0
    OUT.write_text(json.dumps({
        "name": "Q-Day: candidate papers awaiting verification",
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "notes": "Found automatically on arXiv. No value is taken from these papers until a person has verified it; "
                 "verified estimates are in estimates.json.",
        "query": QUERY,
        "rows": rows,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    print(f"{sum(c['status'] == 'to-verify' for c in rows)} to verify, {len(rows)} in total")
    return 0


if __name__ == "__main__":
    sys.exit(main())
