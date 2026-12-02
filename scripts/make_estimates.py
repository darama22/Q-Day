#!/usr/bin/env python3
"""
Source of truth for public/data/estimates.json: every row is written here by hand, after checking the
value in the paper itself, and `checked` says where (abstract, section, table or figure).

    python scripts/make_estimates.py            # writes public/data/estimates.json
    python scripts/make_estimates.py --check    # fails if the JSON is out of date (used in CI)

Never add a number that was not read in the source. Candidates found automatically by
scripts/find_candidates.py are only a reading list: they enter here once someone has verified them.
"""
import json
import sys
from pathlib import Path

D = '2026-12-02'  # date the rows below were checked against their sources


def A(err=None, code=None, cycle=None, reaction=None, layout=None, extra=None):
    return {"physicalError": err, "code": code, "cycle": cycle, "reaction": reaction, "layout": layout, "extra": extra}


GM_T = "Benchmarking the quantum cryptanalysis of symmetric, public-key and hash-based cryptographic schemes"
rows = [
    # ---------------- RSA-2048, physical level ----------------
    dict(id="fowler-2012", target="RSA-2048", targetDetail="2000-bit modulus", level="physical",
         authors="Fowler, Mariantoni, Martinis, Cleland", title="Surface codes: Towards practical large-scale quantum computation",
         year=2012, date="2012-08", venue="Phys. Rev. A 86, 032324 (2012)", doi="10.1103/PhysRevA.86.032324", source="arXiv:1208.0928",
         logicalQubits=None, physicalQubits=1_000_000_000, approx="~10⁹", toffoli=None, runtime="≈ 26.7 h", runtimeHours=26.7,
         assumptions=A(1e-3, "surface code", None, None, None, "100 ns measurement time"), watch=True, status="verified",
         checked=f"{D} · full text, Appendix M: a 2000-bit number, about a billion physical qubits, 26.7 h, error 10⁻³ per surface-code step",
         note="Estimate is for a 2000-bit modulus, not exactly 2048 bits."),
    dict(id="gheorghiu-mosca-2019-rsa-e3", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Gheorghiu, Mosca", title=GM_T, year=2019, date="2019-02", venue="arXiv preprint", doi=None, source="arXiv:1902.02332",
         logicalQubits=4098, physicalQubits=172_000_000, approx="1.7 × 10⁸", toffoli=None, runtime="24 h (fixed target)", runtimeHours=24,
         assumptions=A(1e-3, "surface code", "200 ns"), watch=True, status="verified",
         checked=f"{D} · full text (PDF): Fig. 45 and Table II, ≈ 1.72 × 10⁸ physical qubits to break RSA-2048 in one day at p_g = 10⁻³, 4098 logical qubits; 200 ns surface-code cycle (Sec. II)",
         note="Space–time trade-off: the qubits needed to finish in one day."),
    dict(id="gheorghiu-mosca-2019-rsa-e5", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Gheorghiu, Mosca", title=GM_T, year=2019, date="2019-02", venue="arXiv preprint", doi=None, source="arXiv:1902.02332",
         logicalQubits=4098, physicalQubits=9_780_000, approx="9.8 × 10⁶", toffoli=None, runtime="24 h (fixed target)", runtimeHours=24,
         assumptions=A(1e-5, "surface code", "200 ns"), watch=False, status="verified",
         checked=f"{D} · full text (PDF): Fig. 46, ≈ 9.78 × 10⁶ physical qubits to break RSA-2048 in one day at p_g = 10⁻⁵, 4098 logical qubits",
         note="Optimistic scenario (error 10⁻⁵), so it is not part of the 10⁻³ series used by Q-Day Watch."),
    dict(id="gidney-ekera-2019", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Gidney, Ekerå", title="How to factor 2048 bit RSA integers in 8 hours using 20 million noisy qubits",
         year=2019, date="2019-05", venue="Quantum 5, 433 (2021)", doi="10.22331/q-2021-04-15-433", source="arXiv:1905.09749",
         logicalQubits=None, physicalQubits=20_000_000, approx="2 × 10⁷", toffoli=None, runtime="8 h", runtimeHours=8,
         assumptions=A(1e-3, "surface code", "1 µs", "10 µs", "planar grid, nearest-neighbour"), watch=True, status="verified",
         checked=f"{D} · title, abstract and body (PDF: 'one machine with 20 million physical qubits'); assumptions from the abstract",
         note="Abstract formulas: 3n + 0.002 n lg n logical qubits and 0.3 n³ + 0.0005 n³ lg n Toffoli gates."),
    dict(id="gouzien-sangouard-2021", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Gouzien, Sangouard", title="Factoring 2048-bit RSA integers in 177 days with 13436 qubits and a multimode memory",
         year=2021, date="2021-03", venue="Phys. Rev. Lett. 127, 140503 (2021)", doi="10.1103/PhysRevLett.127.140503", source="arXiv:2103.06159",
         logicalQubits=None, physicalQubits=13_436, approx="13 436 + memory", toffoli=None, runtime="177 days", runtimeHours=4248,
         assumptions=A(1e-3, "3D gauge color codes (threshold 0.75 %)", "1 µs", None, "superconducting processor + multimode memory",
                       "memory with 28 million spatial and 45 temporal modes (photon echo in rare-earth-doped solids)"),
         watch=False, status="verified",
         checked=f"{D} · abstract and body text (arXiv HTML): 13436 physical qubits, 177 days, error 10⁻³, 1 µs cycle, 28 million × 45 memory modes",
         note="Needs a large multimode quantum memory besides the processor, so its qubit count is not comparable with grid-only estimates."),
    dict(id="gidney-2025", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Gidney", title="How to factor 2048 bit RSA integers with less than a million noisy qubits",
         year=2025, date="2025-05", venue="arXiv preprint", doi=None, source="arXiv:2505.15917",
         logicalQubits=1399, physicalQubits=1_000_000, approx="< 10⁶", toffoli=6.5e9, runtime="< 1 week", runtimeHours=168,
         assumptions=A(1e-3, "surface code (yoked surface codes for storage, magic-state cultivation)", "1 µs", "10 µs", "planar square grid, nearest-neighbour"),
         watch=True, status="verified",
         checked=f"{D} · abstract; Table 5, n = 2048 row: 1399 qubits, 6.5 × 10⁹ expected Toffoli gates per factoring",
         note="Physical qubits and run time are the stated upper bounds ('less than a million', 'less than a week'). The text speaks of fewer than 1600 logical qubits including idle patches."),
    # ---------------- RSA-2048, logical level ----------------
    dict(id="beauregard-2003", target="RSA-2048", targetDetail="n-bit modulus, n = 2048", level="logical",
         authors="Beauregard", title="Circuit for Shor's algorithm using 2n+3 qubits",
         year=2002, date="2002-05", venue="Quantum Inf. Comput. 3(2), 175–185 (2003)", doi=None, source="arXiv:quant-ph/0205095",
         logicalQubits=4099, physicalQubits=None, approx=None, toffoli=None, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · abstract: 'a circuit which uses 2n+3 qubits'",
         note="4099 = 2n + 3 at n = 2048, from the paper's exact formula."),
    dict(id="haner-roetteler-svore-2017", target="RSA-2048", targetDetail="n-bit modulus, n = 2048", level="logical",
         authors="Häner, Roetteler, Svore", title="Factoring using 2n+2 qubits with Toffoli based modular multiplication",
         year=2016, date="2016-11", venue="Quantum Inf. Comput. 17(7&8) (2017)", doi=None, source="arXiv:1611.07995",
         logicalQubits=4098, physicalQubits=None, approx=None, toffoli=None, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · abstract (2n + 2 qubits) and full text, Sec. 4 (Toffoli count)",
         note="4098 = 2n + 2 at n = 2048, from the paper's exact formula. Toffoli count 64 n³ log₂ n + O(n³); no numeric total is given."),
    dict(id="chevignard-fouque-schrottenloher-2024", target="RSA-2048", targetDetail="RSA-2048", level="logical",
         authors="Chevignard, Fouque, Schrottenloher", title="Reducing the Number of Qubits in Quantum Factoring",
         year=2024, date="2024-02", venue="CRYPTO 2025", doi="10.1007/978-3-032-01878-6_13", source="url:https://eprint.iacr.org/2024/222",
         logicalQubits=1730, physicalQubits=None, approx=None, toffoli=2 ** 36, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · ePrint abstract: '1730 logical qubits and 2^36 Toffoli gates will suffice for a single run'",
         note="n/2 + o(n) qubits. 2³⁶ Toffoli gates per run and about 40 runs on average. Venue and DOI as listed on the ePrint page."),
    # ---------------- 256-bit elliptic curves ----------------
    dict(id="roetteler-2017", target="ECC-256", targetDetail="NIST P-256", level="logical",
         authors="Roetteler, Naehrig, Svore, Lauter", title="Quantum resource estimates for computing elliptic curve discrete logarithms",
         year=2017, date="2017-06", venue="ASIACRYPT 2017", doi=None, source="arXiv:1706.06752",
         logicalQubits=2330, physicalQubits=None, approx=None, toffoli=1.26e11, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · abstract (9n + 2⌈log₂ n⌉ + 10 qubits) and full text (P-256: 2330 logical qubits, about 1.26 × 10¹¹ Toffoli gates)",
         note="Later work (Häner et al. 2020) quotes this baseline as 2338 qubits."),
    dict(id="haner-2020", target="ECC-256", targetDetail="NIST P-256", level="logical",
         authors="Häner, Jaques, Naehrig, Roetteler, Soeken", title="Improved quantum circuits for elliptic curve discrete logarithms",
         year=2020, date="2020-01", venue="PQCrypto 2020", doi=None, source="arXiv:2001.09580",
         logicalQubits=2124, physicalQubits=None, approx=None, toffoli=None, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · full text, Sec. 6 ('For P256, we reduce the number of logical qubits from 2338 to 2124') and Table 1",
         note="Low-width variant. Table 1 also gives 2619 (low T-count) and 2871 (low depth) qubits. Counts T gates, not Toffoli gates."),
    dict(id="gheorghiu-mosca-2019-p256-e3", target="ECC-256", targetDetail="NIST P-256", level="physical",
         authors="Gheorghiu, Mosca", title=GM_T, year=2019, date="2019-02", venue="arXiv preprint", doi=None, source="arXiv:1902.02332",
         logicalQubits=2330, physicalQubits=67_700_000, approx="6.8 × 10⁷", toffoli=None, runtime="24 h (fixed target)", runtimeHours=24,
         assumptions=A(1e-3, "surface code", "200 ns"), watch=False, status="verified",
         checked=f"{D} · full text (PDF): Fig. 61 and Table III, ≈ 6.77 × 10⁷ physical qubits for P-256 in one day at p_g = 10⁻³, 2330 logical qubits",
         note="Space–time trade-off: the qubits needed to finish in one day."),
    dict(id="gheorghiu-mosca-2019-p256-e5", target="ECC-256", targetDetail="NIST P-256", level="physical",
         authors="Gheorghiu, Mosca", title=GM_T, year=2019, date="2019-02", venue="arXiv preprint", doi=None, source="arXiv:1902.02332",
         logicalQubits=2330, physicalQubits=4_640_000, approx="4.6 × 10⁶", toffoli=None, runtime="24 h (fixed target)", runtimeHours=24,
         assumptions=A(1e-5, "surface code", "200 ns"), watch=False, status="verified",
         checked=f"{D} · full text (PDF): Fig. 62, ≈ 4.64 × 10⁶ physical qubits for P-256 in one day at p_g = 10⁻⁵, 2330 logical qubits",
         note="Optimistic scenario (error 10⁻⁵)."),
    dict(id="gouzien-2023", target="ECC-256", targetDetail="secp256k1 (Bitcoin)", level="physical",
         authors="Gouzien, Ruiz, Le Régent, Guillaud, Sangouard",
         title="Performance analysis of a repetition cat code architecture: computing 256-bit elliptic curve logarithm in 9 hours with 126133 cat qubits",
         year=2023, date="2023-02", venue="Phys. Rev. Lett. 131, 040602 (2023)", doi="10.1103/PhysRevLett.131.040602", source="arXiv:2302.06639",
         logicalQubits=None, physicalQubits=126_133, approx="126 133 (cat qubits)", toffoli=None, runtime="9 h", runtimeHours=9,
         assumptions=A("single/two-photon loss ratio 10⁻⁵", "repetition cat code", "500 ns", None, "2D grid, nearest-neighbour; routing qubits", "19 photons per cat state on average"),
         watch=False, status="verified",
         checked=f"{D} · abstract and full text (PDF): secp256k1, 126133 cat qubits, 9 h, loss ratio 10⁻⁵, 500 ns cycle",
         note="Cat qubits suppress bit flips in hardware, so one cat qubit is not equivalent to one transmon-style physical qubit."),
    dict(id="litinski-2023", target="ECC-256", targetDetail="generic 256-bit prime-field curve", level="physical",
         authors="Litinski", title="How to compute a 256-bit elliptic curve private key with only 50 million Toffoli gates",
         year=2023, date="2023-06", venue="arXiv preprint", doi=None, source="arXiv:2306.08585",
         logicalQubits=6000, physicalQubits=9_400_000, approx="9.4 × 10⁶", toffoli=1.09e8, runtime=None, runtimeHours=None,
         assumptions=A("10 % of the surface-code threshold", "surface code", "1 µs to 10 µs (by platform)", "10 µs", "baseline: 2D-local; also an active-volume modular architecture"),
         watch=False, status="verified",
         checked=f"{D} · abstract and full text, Sec. 2.1 ('6000 logical qubits and 109 million Toffoli gates per key'; 'both require 9.4 million physical qubits')",
         note="Baseline figures. In the active-volume architecture the cost per key approaches 44 million Toffoli gates, and 6000 modules produce one key about every 10 minutes at a 10 µs code cycle."),
]


# ---------------- v0.4.0: other key sizes from papers already in the dataset ----------------
def gm(target, detail, err, q, approx, where, opt, nl):
    key = target.lower().replace('ecc-', 'p').replace('rsa-', 'rsa')
    return dict(id=f"gheorghiu-mosca-2019-{key}-e{'3' if err == 1e-3 else '5'}", target=target, targetDetail=detail, level="physical",
                authors="Gheorghiu, Mosca", title=GM_T, year=2019, date="2019-02", venue="arXiv preprint", doi=None, source="arXiv:1902.02332",
                logicalQubits=nl, physicalQubits=q, approx=approx, toffoli=None, runtime="24 h (fixed target)", runtimeHours=24,
                assumptions=A(err, "surface code", "200 ns"), watch=False, status="verified",
                checked=f"{D} · full text (PDF): {where} at p_g = {'10⁻³' if err == 1e-3 else '10⁻⁵'}; the caption gives {nl} logical qubits",
                note=("Optimistic scenario (error 10⁻⁵)." if opt else "Space–time trade-off: the qubits needed to finish in one day."))


rows += [
    gm("RSA-1024", "RSA-1024", 1e-3, 30_100_000, "3.0 × 10⁷", "Table II and Fig. 43, ≈ 3.01 × 10⁷ physical qubits in one day", False, 2050),
    gm("RSA-1024", "RSA-1024", 1e-5, 2_140_000, "2.1 × 10⁶", "Fig. 44, ≈ 2.14 × 10⁶ physical qubits in one day", True, 2050),
    gm("RSA-3072", "RSA-3072", 1e-3, 641_000_000, "6.4 × 10⁸", "Table II and Fig. 47, ≈ 6.41 × 10⁸ physical qubits in one day", False, 6146),
    gm("RSA-3072", "RSA-3072", 1e-5, 25_500_000, "2.6 × 10⁷", "Fig. 48, ≈ 2.55 × 10⁷ physical qubits in one day", True, 6146),
    gm("RSA-4096", "RSA-4096", 1e-3, 1_180_000_000, "1.2 × 10⁹", "Table II and Fig. 49, ≈ 1.18 × 10⁹ physical qubits in one day", False, 8194),
    gm("RSA-4096", "RSA-4096", 1e-5, 57_000_000, "5.7 × 10⁷", "Fig. 50, ≈ 5.70 × 10⁷ physical qubits in one day", True, 8194),
    gm("ECC-384", "NIST P-384", 1e-3, 227_000_000, "2.3 × 10⁸", "Table III and Fig. 63, ≈ 2.27 × 10⁸ physical qubits in one day", False, 3484),
    gm("ECC-384", "NIST P-384", 1e-5, 12_800_000, "1.3 × 10⁷", "Fig. 64, ≈ 1.28 × 10⁷ physical qubits in one day", True, 3484),
    gm("ECC-521", "NIST P-521", 1e-3, 606_000_000, "6.1 × 10⁸", "Table III and Fig. 65, ≈ 6.06 × 10⁸ physical qubits in one day", False, 4719),
    gm("ECC-521", "NIST P-521", 1e-5, 23_000_000, "2.3 × 10⁷", "Fig. 66, ≈ 2.30 × 10⁷ physical qubits in one day", True, 4719),
]

GE = dict(authors="Gidney, Ekerå", title="How to factor 2048 bit RSA integers in 8 hours using 20 million noisy qubits",
          year=2019, date="2019-05", venue="Quantum 5, 433 (2021)", doi="10.22331/q-2021-04-15-433", source="arXiv:1905.09749",
          logicalQubits=None, toffoli=None, watch=False, status="verified",
          assumptions=A(1e-3, "surface code", "1 µs", "10 µs", "planar grid, nearest-neighbour"))
for n, q, h, risk in [(1024, 9_700_000, 1.3, "6 %"), (3072, 38_000_000, 12, "9 %"), (4096, 55_000_000, 22, "5 %")]:
    rows.append(dict(GE, id=f"gidney-ekera-2019-rsa{n}", target=f"RSA-{n}", targetDetail=f"RSA-{n}", level="physical",
                     physicalQubits=q, approx=f"{q / 1e6:g} × 10⁶", runtime=f"{h:g} h per run", runtimeHours=h,
                     checked=f"{D} · full text (PDF), Table 3, n = {n} row: {q / 1e6:g} megaqubits and {h:g} hours per run, retry risk {risk}",
                     note=f"Per-run figures; the table's retry risk ({risk}) makes the expected cost slightly higher. Same construction as the RSA-2048 row."))

G25 = dict(authors="Gidney", title="How to factor 2048 bit RSA integers with less than a million noisy qubits",
           year=2025, date="2025-05", venue="arXiv preprint", doi=None, source="arXiv:2505.15917",
           physicalQubits=None, approx=None, runtime=None, runtimeHours=None, assumptions=None, watch=False, status="verified")
for n, lq, t in [(1024, 742, 1.1e9), (3072, 2043, 1.9e10), (4096, 2692, 4.0e10)]:
    rows.append(dict(G25, id=f"gidney-2025-rsa{n}", target=f"RSA-{n}", targetDetail=f"RSA-{n}", level="logical",
                     logicalQubits=lq, toffoli=t,
                     checked=f"{D} · full text (PDF), Table 5, n = {n} row: {lq} logical qubits, {t:.1e} expected Toffoli gates per factoring",
                     note="Logical cost only; the paper works out physical costs for n = 2048 alone."))

ROET = dict(authors="Roetteler, Naehrig, Svore, Lauter", title="Quantum resource estimates for computing elliptic curve discrete logarithms",
            year=2017, date="2017-06", venue="ASIACRYPT 2017", doi=None, source="arXiv:1706.06752",
            physicalQubits=None, approx=None, runtime=None, runtimeHours=None, assumptions=None, watch=False, status="verified", level="logical")
HJN = dict(authors="Häner, Jaques, Naehrig, Roetteler, Soeken", title="Improved quantum circuits for elliptic curve discrete logarithms",
           year=2020, date="2020-01", venue="PQCrypto 2020", doi=None, source="arXiv:2001.09580",
           physicalQubits=None, approx=None, runtime=None, runtimeHours=None, assumptions=None, watch=False, status="verified", level="logical", toffoli=None)
for n, rq, rt, hq in [(384, 3484, 4.52e11, 3151), (521, 4719, 1.14e12, 4258)]:
    rows.append(dict(ROET, id=f"roetteler-2017-p{n}", target=f"ECC-{n}", targetDetail=f"NIST P-{n}", logicalQubits=rq, toffoli=rt,
                     checked=f"{D} · full text (PDF), Table 2, n = {n} row: {rq} qubits, {rt:.2e} Toffoli gates",
                     note="Same construction as the P-256 row (9n + 2⌈log₂ n⌉ + 10 qubits)."))
    rows.append(dict(HJN, id=f"haner-2020-p{n}", target=f"ECC-{n}", targetDetail=f"{n}-bit prime-field curve (NIST P-{n} size)", logicalQubits=hq,
                     checked=f"{D} · full text (PDF), Table 1, {n}-bit modulus, 'Low W' row: {hq} qubits",
                     note="Low-width variant. Counts T gates, not Toffoli gates."))

# ---------------- v0.4.0: estimates missing from earlier versions (2021–2026) ----------------
rows += [
    dict(id="webber-2022", target="ECC-256", targetDetail="secp256k1 (Bitcoin)", level="physical",
         authors="Webber, Elfving, Weidt, Hensinger", title="The impact of hardware specifications on reaching quantum advantage in the fault tolerant regime",
         year=2021, date="2021-08", venue="AVS Quantum Sci. 4, 013801 (2022)", doi="10.1116/5.0073075", source="arXiv:2108.12371",
         logicalQubits=None, physicalQubits=13_000_000, approx="1.3 × 10⁷", toffoli=None, runtime="24 h (fixed target)", runtimeHours=24,
         assumptions=A(1e-3, "surface code", "1 µs", "10 µs"), watch=False, status="verified",
         checked=f"{D} · abstract and Sec. 3 (PDF): 13 million physical qubits within one day; 317 million within one hour; 1 µs cycle, 10 µs reaction, gate error 10⁻³",
         note="Same paper: about 317 million qubits for one hour, 1.9 billion for 10 minutes, and 33 million for one hour at error 10⁻⁴."),
    dict(id="chevignard-fouque-schrottenloher-2026", target="ECC-256", targetDetail="256-bit prime-field curve", level="logical",
         authors="Chevignard, Fouque, Schrottenloher", title="Reducing the Number of Qubits in Quantum Discrete Logarithms on Elliptic Curves",
         year=2026, date="2026-02", venue="EUROCRYPT 2026", doi=None, source="url:https://eprint.iacr.org/2026/280",
         logicalQubits=1193, physicalQubits=None, approx=None, toffoli=2 ** 38.98, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · ePrint abstract: 'for n = 256 … 1193 qubits … with 22 independent runs, using 2^38.98 Toffoli gates each'; received 2026-02-17",
         note="3.12 n + o(n) qubits, at the cost of many more Toffoli gates (2^38.98 per run, 22 runs) than Häner et al. 2020."),
    dict(id="pinnacle-2026", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Webster, Berent, Chandra, Hockings, Baspin, Thomsen, Smith, Cohen",
         title="The Pinnacle Architecture: Reducing the cost of breaking RSA-2048 to 100 000 physical qubits using quantum LDPC codes",
         year=2026, date="2026-02", venue="arXiv preprint", doi=None, source="arXiv:2602.11457",
         logicalQubits=None, physicalQubits=94_000, approx="9.4 × 10⁴", toffoli=None, runtime="≈ 1 month", runtimeHours=720,
         assumptions=A(1e-3, "quantum LDPC codes", "1 µs", "10 µs", "QLDPC code blocks (not a planar surface-code grid)"), watch=False, status="verified",
         checked=f"{D} · abstract and Table VI (PDF): 94 kq for a runtime ≤ 1 month at 1 µs and 10⁻³; 135 kq ≤ 1 week, 381 kq ≤ 1 day; 53 kq at 10⁻⁴",
         note="Not in the Watch series: it uses QLDPC codes, not the planar surface code. The main text says 139 thousand qubits for one week, Table VI says 135 kq."),
    dict(id="cain-2026-rsa", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Cain, Xu, King, Picard, Levine, Endres, Preskill, Huang, Bluvstein",
         title="Shor's algorithm is possible with as few as 10,000 reconfigurable atomic qubits",
         year=2026, date="2026-03", venue="arXiv preprint", doi=None, source="arXiv:2603.28627",
         logicalQubits=None, physicalQubits=102_000, approx="≈ 1.02 × 10⁵", toffoli=None, runtime="≈ 97 days", runtimeHours=97 * 24,
         assumptions=A("≈ 10⁻³ (slightly lower than ECC-256 needs)", "high-rate lifted-product QLDPC codes", "1 ms", None, "reconfigurable neutral-atom arrays"),
         watch=False, status="verified",
         checked=f"{D} · abstract and main text (PDF): '≈102,000 qubits can potentially achieve runtimes of 97 days' (P = 1,160); 11,000 to 14,000 qubits give runtimes about two orders of magnitude longer; 1 ms cycle",
         note="Uses the logical circuits of Gidney 2025. Fewer qubits are possible (about 11 000) at runtimes of years."),
    dict(id="cain-2026-ecc", target="ECC-256", targetDetail="NIST P-256", level="physical",
         authors="Cain, Xu, King, Picard, Levine, Endres, Preskill, Huang, Bluvstein",
         title="Shor's algorithm is possible with as few as 10,000 reconfigurable atomic qubits",
         year=2026, date="2026-03", venue="arXiv preprint", doi=None, source="arXiv:2603.28627",
         logicalQubits=None, physicalQubits=26_000, approx="≈ 2.6 × 10⁴", toffoli=None, runtime="≈ 10 days", runtimeHours=240,
         assumptions=A("≈ 0.07–0.09 %", "high-rate lifted-product QLDPC codes", "1 ms", None, "reconfigurable neutral-atom arrays"),
         watch=False, status="verified",
         checked=f"{D} · abstract (26,000 physical qubits, 'just a few days') and main text (projected 10 days for ECC-256 at P = 130; error rates 0.070–0.093 %; 1 ms cycle)",
         note="Uses the logical circuits of Babbush et al. 2026. About 10 000 qubits suffice at longer runtimes."),
    dict(id="babbush-2026", target="ECC-256", targetDetail="secp256k1 (Bitcoin)", level="physical",
         authors="Babbush, Zalcman, Gidney, Broughton, Khattar, Neven, Bergamaschi, Drake, Boneh",
         title="Securing Elliptic Curve Cryptocurrencies against Quantum Vulnerabilities: Resource Estimates and Mitigations",
         year=2026, date="2026-03", venue="arXiv preprint", doi=None, source="arXiv:2603.28846",
         logicalQubits=1200, physicalQubits=500_000, approx="< 5 × 10⁵", toffoli=9e7, runtime="≈ 23 min", runtimeHours=23 / 60,
         assumptions=A(1e-3, "surface code (dense storage of idle logical qubits)", None, "10 µs", "planar connectivity, superconducting"),
         watch=False, status="verified",
         checked=f"{D} · abstract (≤ 1200 logical qubits and ≤ 90 million Toffoli, or ≤ 1450 and ≤ 70 million; fewer than half a million physical qubits at 10⁻³) and main text (18 or 23 minutes at 10 µs reaction time and 50 % overhead per Toffoli)",
         note="Upper bounds. Alternative circuit: 1450 logical qubits, 70 million Toffoli, about 18 minutes. The circuits are not published; a zero-knowledge proof validates the counts."),
    dict(id="luo-2026", target="ECC-256", targetDetail="256-bit prime-field curve", level="logical",
         authors="Luo, Yang, Wang, Su, Li", title="Space-Efficient Quantum Algorithm for Elliptic Curve Discrete Logarithms with Resource Estimation",
         year=2026, date="2026-04", venue="arXiv preprint", doi=None, source="arXiv:2604.02311",
         logicalQubits=1333, physicalQubits=None, approx=None, toffoli=None, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · abstract (PDF): 5n + 4⌊log₂ n⌋ + O(1) qubits; 'for a 256-bit prime-field curve … 1333'",
         note="O(n³) Toffoli gates; no numeric total in the abstract."),
    dict(id="luo-2026-pa", target="ECC-256", targetDetail="256-bit prime-field curve", level="logical",
         authors="Luo, Yang, Luo, Wang, Su, Sun, Li, Li", title="Quantum Algorithm for Elliptic Curve Discrete Logarithms with Space-Efficient Point Addition",
         year=2026, date="2026-07", venue="arXiv preprint", doi=None, source="arXiv:2607.13816",
         logicalQubits=835, physicalQubits=None, approx=None, toffoli=None, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"2026-12-03 · abstract (v3, 2026-09-05): 3n + 6⌊log₂ n⌋ + O(1) logical qubits; 'for a 256-bit prime-field curve, our construction requires only 835 logical qubits'",
         note="Toffoli count 1056 n³/log₂ n + O(n²); no numeric total in the abstract. Different paper from Luo et al. 2026 (arXiv:2604.02311)."),
    dict(id="haner-2026-ion", target="ECC-256", targetDetail="secp256k1 (Bitcoin)", level="physical",
         authors="Häner, Tripier, Young, Naehrig, Maksymov, Alam, Maslov, Parrott, de Sereville, Sullivan, Webster, Delfosse, Gamble, Roetteler",
         title="Computing 256-bit elliptic curve discrete logarithms in 26 days on a fault-tolerant trapped-ion quantum computer with 20,000 qubits",
         year=2026, date="2026-09", venue="arXiv preprint", doi=None, source="arXiv:2609.05625",
         logicalQubits=1450, physicalQubits=19_397, approx="19 397", toffoli=4e7, runtime="≈ 25.7 days", runtimeHours=25.7 * 24,
         assumptions=A(1e-4, "QLDPC codes ([[102,22,9]], [[66,4,10]]) with cat-state measurements", None, None, "trapped ions, Walking Cat Architecture (moving qubits)"),
         watch=False, status="verified",
         checked=f"{D} · abstract: about 1450 logical qubits, 40 · 10⁶ Toffoli, 19,397 physical qubits, ≈ 25.7 days, success probability 63 %; main text: physical error 10⁻⁴ incl. transport noise, leakage and loss",
         note="Estimated success probability 63 %."),
    dict(id="pappalardo-2026-rsa", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Pappalardo, Goudarzi, Hertz, Jacinto, Kroell, Schrottenloher, Shanahan, Gouzien, de la Vieuville, Londe",
         title="Shor's algorithm compiled on cat qubits: 22 593 qubits for RSA-2048 in 3.14 days",
         year=2026, date="2026-10", venue="arXiv preprint", doi=None, source="arXiv:2610.37839",
         logicalQubits=1433, physicalQubits=22_593, approx="22 593 (cat qubits)", toffoli=None, runtime="3.14 days", runtimeHours=3.14 * 24,
         assumptions=A("phase-flip p_Z = 5 × 10⁻⁴, no bit flips", "LDPC cat code", "1 µs", "10 µs", "superconducting cat qubits"),
         watch=False, status="verified",
         checked=f"{D} · abstract and Tables 1–2 (PDF): RSA-2048, 1433 logical qubits, 22593 cat qubits, 7.84 h per shot, 9.60 shots, 3.14 days; trade-offs 21188 qubits / 8.08 days and 610530 / 1.25 h",
         note="Cat qubits suppress bit flips in hardware, so one cat qubit is not one transmon-style qubit. With a bit-flip time of about one hour instead, about 45 000 cat qubits."),
    dict(id="pappalardo-2026-ecc", target="ECC-256", targetDetail="secp256k1 (Bitcoin)", level="physical",
         authors="Pappalardo, Goudarzi, Hertz, Jacinto, Kroell, Schrottenloher, Shanahan, Gouzien, de la Vieuville, Londe",
         title="Shor's algorithm compiled on cat qubits: 22 593 qubits for RSA-2048 in 3.14 days",
         year=2026, date="2026-10", venue="arXiv preprint", doi=None, source="arXiv:2610.37839",
         logicalQubits=1462, physicalQubits=29_588, approx="29 588 (cat qubits)", toffoli=None, runtime="61.8 min", runtimeHours=61.8 / 60,
         assumptions=A("phase-flip p_Z = 5 × 10⁻⁴, no bit flips", "LDPC cat code", "1 µs", "10 µs", "superconducting cat qubits"),
         watch=False, status="verified",
         checked=f"{D} · Tables 1–2 (PDF): ECDLP-256, 1462 logical qubits, 29588 cat qubits, 60 min per shot, 1.03 shots, 61.8 min",
         note="Reuses the compiled RSA operations; the abstract calls it an upper bound ('at most 30 000 cat qubits')."),
    dict(id="sharma-lau-2026", target="RSA-2048", targetDetail="RSA-2048", level="logical",
         authors="Sharma, Lau", title="Shared Lookups and Lazy Residues: Fewer Toffoli Gates for Factoring RSA-2048",
         year=2026, date="2026-11", venue="arXiv preprint", doi=None, source="arXiv:2611.08907",
         logicalQubits=1461, physicalQubits=None, approx=None, toffoli=5.08e9, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · abstract: '15% fewer Toffolis at 1,461 qubits (5.08 × 10⁹ per factoring)'; also 1,806 qubits with 2.55 × 10⁹",
         note="Refines Gidney 2025. Second setting: 1806 qubits, 2.55 × 10⁹ Toffoli gates per factoring."),
]

ds = {
    "name": "Q-Day dataset: quantum resource estimates for breaking public-key cryptography",
    "version": "0.4.0",
    "license": "CC-BY-4.0",
    "updated": D,
    "methodology": "data.html#method",
    "notes": "Published estimates of the resources a quantum computer needs to break RSA (1024 to 4096 bits) and elliptic-curve cryptography (256, 384 and 521 bits). 'logical' rows count the error-corrected qubits of the algorithm only; 'physical' rows include error correction under the stated assumptions. Numbers are copied as stated in each source; 'checked' records where. Rows with watch = true form the series used by Q-Day Watch: RSA-2048 on a planar surface-code architecture at 10⁻³ physical error.",
    "fields": {
        "target": "RSA-1024 | RSA-2048 | RSA-3072 | RSA-4096 | ECC-256 | ECC-384 | ECC-521", "targetDetail": "exact modulus or curve", "level": "logical | physical",
        "year": "year of the first public version (venue gives the publication)", "date": "month of the first public version (arXiv / ePrint)", "logicalQubits": "error-corrected qubits, as stated",
        "physicalQubits": "physical qubits, as stated (upper bounds taken at face value)", "toffoli": "Toffoli gates (per run unless noted)",
        "runtimeHours": "run time in hours, when stated", "assumptions": "physical error rate, code, cycle time, reaction time, layout, extra hardware",
        "watch": "part of the Q-Day Watch series", "status": "verified = checked against the source's own text",
        "checked": "date, location in the source and what was checked",
    },
    "rows": rows,
}
# ---------------- v0.4.0, second pass: more estimates (2010–2026) ----------------
rows += [
    dict(id="jones-2012", target="RSA-1024", targetDetail="1024-bit number", level="physical",
         authors="Jones, Van Meter, Fowler, McMahon, Kim, Ladd, Yamamoto", title="Layered architecture for quantum computing",
         year=2010, date="2010-10", venue="Phys. Rev. X 2, 031007 (2012)", doi="10.1103/PhysRevX.2.031007", source="arXiv:1010.5022",
         logicalQubits=72708, physicalQubits=454_000_000, approx="4.5 × 10⁸", toffoli=None, runtime="1.81 days", runtimeHours=1.81 * 24,
         assumptions=A(1e-3, "surface code (defect-based)", "256 ns", None, "quantum dots with optical control (QuDOS)"),
         watch=False, status="verified",
         checked=f"{D} · full text (PDF), Table V (Shor column): 4.54 × 10⁸ virtual qubits / quantum dots, 1.81 days; Table II: 72708 logical qubits, distance 31; error per virtual gate 10⁻³",
         note="Counts virtual qubits (quantum dots); 6240 per logical qubit at distance 31."),
    dict(id="gidney-2017", target="RSA-2048", targetDetail="n-bit modulus, n = 2048", level="logical",
         authors="Gidney", title="Factoring with n+2 clean qubits and n-1 dirty qubits",
         year=2017, date="2017-06", venue="arXiv preprint", doi=None, source="arXiv:1706.07884",
         logicalQubits=4097, physicalQubits=None, approx=None, toffoli=None, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · abstract: 'n+2 clean qubits … assisted by n-1 dirty qubits'",
         note="4097 = (n + 2) + (n − 1) at n = 2048, from the paper's exact formula; only n + 2 = 2050 need to start clean."),
    dict(id="jacinto-2025", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Jacinto, Gouzien, Sangouard", title="Network Requirements for Distributed Quantum Computation",
         year=2025, date="2025-04", venue="Phys. Rev. Research (2025)", doi=None, source="arXiv:2504.08891",
         logicalQubits=None, physicalQubits=32_040_090, approx="3.2 × 10⁷", toffoli=None, runtime="20 days 9 h", runtimeHours=20 * 24 + 9,
         assumptions=A(1e-3, "surface code", "1 µs", None, "planar, nearest-neighbour (monolithic reference)"),
         watch=True, status="verified",
         checked=f"{D} · abstract and resource table (PDF): monolithic 32040090 qubits, 20 days 9 hours; distributed 377 + 2 processors × 89781 qubits = 34018414, 20 days 13 hours; p = 10⁻³, 1 µs cycle",
         note="Reference monolithic machine. Distributed over 379 processors of 89 781 qubits it needs 34 018 414 qubits and 20 days 13 h, given 70 Bell pairs per cycle between processors."),
    dict(id="zhou-2025", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Zhou, Duckering, Zhao, Bluvstein, Cain, Kubica, Wang, Lukin",
         title="Resource Analysis of Low-Overhead Transversal Architectures for Reconfigurable Atom Arrays",
         year=2025, date="2025-05", venue="ISCA 2025", doi="10.1145/3695053.3731039", source="arXiv:2505.15907",
         logicalQubits=None, physicalQubits=19_000_000, approx="1.9 × 10⁷", toffoli=None, runtime="5.6 days", runtimeHours=5.6 * 24,
         assumptions=A(1e-3, "surface code with transversal gates", "1 ms", None, "reconfigurable neutral-atom arrays"),
         watch=False, status="verified",
         checked=f"{D} · abstract: '2048-bit RSA factoring can be executed with 19 million qubits in 5.6 days, for 1 ms QEC cycle times'; Sec. II.2: p_phys = 0.1 %",
         note="Not in the Watch series: atom movement gives non-local transversal gates, not a fixed planar grid."),
    dict(id="li-2026", target="RSA-2048", targetDetail="RSA-2048", level="logical",
         authors="Li, Wang, Chen, Tang, Chen, Zhang",
         title="Reducing RSA-2048 Factoring Resources Below One Billion Toffolis via LLM-Driven Verifiable Quantum Compilation",
         year=2026, date="2026-11", venue="arXiv preprint", doi=None, source="arXiv:2611.31158",
         logicalQubits=2485, physicalQubits=None, approx=None, toffoli=9.836e8, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · abstract and results table (PDF), row 'Rolling ANF (k=24, strict < 10⁹)': 2485 qubits, 0.9836 × 10⁹ expected Toffoli gates per factoring",
         note="First point of their frontier below 10⁹ Toffoli gates. Other points: 1806 qubits with 2.55 × 10⁹, 1691 with 4.71 × 10⁹."),
    dict(id="schrottenloher-2026", target="ECC-256", targetDetail="secp256k1 (Bitcoin)", level="logical",
         authors="Schrottenloher", title="Optimized Point Addition Circuits for Elliptic Curve Discrete Logarithms",
         year=2026, date="2026-06", venue="arXiv preprint", doi=None, source="arXiv:2606.02235",
         logicalQubits=1208, physicalQubits=None, approx=None, toffoli=2 ** 26.11, runtime=None, runtimeHours=None,
         assumptions=None, watch=False, status="verified",
         checked=f"{D} · full text (PDF), Table 2 ('Cost of running Shor's algorithm entirely'), space-optimized secp256k1: 1208 qubits, 2^26.11 Toffoli",
         note="Published circuits that match Babbush et al. 2026. Gate-optimized variant: 1462 qubits, 2^25.78 Toffoli; generic prime field: 1208 qubits, 2^26.66."),
]
rows += [
    dict(id="pinnacle-fixed-2026", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Webster, Peham, Cohen", title="The Pinnacle Architecture with fixed connectivity of degree eight",
         year=2026, date="2026-09", venue="arXiv preprint", doi=None, source="arXiv:2609.21249",
         logicalQubits=None, physicalQubits=120_000, approx="≈ 1.2 × 10⁵", toffoli=None, runtime="≈ 1 month", runtimeHours=720,
         assumptions=A(1e-3, "quantum LDPC codes", "1 µs", "10 µs", "fixed connectivity of degree eight (superconducting-compatible)"),
         watch=False, status="verified",
         checked=f"{D} · abstract: 'factored in one month with approximately 120 000 physical qubits, given a physical error rate of 10⁻³, code cycle time of 1 microsecond and reaction time of 10 microseconds'",
         note="Variant of Pinnacle 2026 whose connections are fixed at fabrication, as superconducting chips require."),
    dict(id="mundada-2026", target="RSA-2048", targetDetail="RSA-2048", level="physical",
         authors="Mundada, Khindanov, Wang, Edmunds, Coote, Biercuk, Baum, Hush",
         title="Heterogeneous architectures enable a 138x reduction in physical qubit requirements for fault-tolerant quantum computing under detailed accounting",
         year=2026, date="2026-04", venue="arXiv preprint", doi=None, source="arXiv:2604.06319",
         logicalQubits=None, physicalQubits=381_000, approx="3.81 × 10⁵", toffoli=None, runtime="9.2 days", runtimeHours=9.2 * 24,
         assumptions=A(None, "heterogeneous architecture", None, None, "experimentally demonstrated grid-coupling topology"),
         watch=False, status="verified",
         checked=f"{D} · abstract (v2): 'factoring RSA-2048 requires 381k physical qubits and 9.2 days'; 4.9 days with an adder accelerator (439k qubits); 190k qubits and under 10 days with qLDPC memory and long-range coupling",
         note="Error rate and cycle time are not stated in the abstract and are left blank. Variants: 439k qubits / 4.9 days; 190k qubits / < 10 days with hypothetical long-range coupling."),
]
for n, q, t in [(256, 4352, 1.33e9), (384, 7528, 4.20e9), (521, 8857, 9.51e9)]:
    rows.append(dict(id=f"gu-2025-p{n}", target=f"ECC-{n}", targetDetail=f"NIST P-{n}", level="logical",
                     authors="Gu, Ye, Chen, Ma", title="Resource analysis of Shor's elliptic curve algorithm with an improved quantum adder on a two-dimensional lattice",
                     year=2025, date="2025-10", venue="arXiv preprint", doi=None, source="arXiv:2510.23212",
                     logicalQubits=q, physicalQubits=None, approx=None, toffoli=t, runtime=None, runtimeHours=None,
                     assumptions=None, watch=False, status="verified",
                     checked=f"{D} · full text (PDF), Table II, input size {n}: {q} qubits, {t:.2e} Toffoli gates",
                     note="Circuit restricted to a 2D nearest-neighbour lattice (17n qubits), hence more qubits than unconstrained circuits. The abstract rounds the P-256 count to 'about 4300'."))

# ---------------- logical circuits for the same-machine comparison (physics.html#same) ----------------
# Each entry is a published logical circuit: logical qubits, Toffoli gates per run and number of runs.
# The site re-costs all of them on one reference machine (src/physics/surface.ts, referenceMachine).
# "derived" marks a value computed from the paper's own formula instead of read as a number.
def C(id, row, label, target, year, nL, toffoli, runs, where, derived=False, note=None):
    return dict(id=id, row=row, label=label, target=target, year=year, logicalQubits=nL,
                toffoliPerRun=toffoli, runs=runs, derived=derived, where=where, note=note)

_n = 2048
circuits = [
    C("haner-2017", "haner-roetteler-svore-2017", "Häner, Roetteler, Svore 2017", "RSA-2048", 2016, 4098, 5.20e12, 1,
      "Roetteler et al. 2017 (arXiv:1706.06752), Table 2, RSA column, n = 2048: 4098 qubits, 5.20 × 10¹² Toffoli gates (their count of the 2n + 2 circuit)",
      note="Roetteler et al. note that lattice post-processing can divide this Toffoli count by 4."),
    C("gidney-ekera-2019", "gidney-ekera-2019", "Gidney & Ekerå 2019", "RSA-2048", 2019,
      round(3 * _n + 0.002 * _n * 11), 0.3 * _n ** 3 + 0.0005 * _n ** 3 * 11, 1,
      "abstract formulas 3n + 0.002 n lg n logical qubits and 0.3 n³ + 0.0005 n³ lg n Toffoli gates, evaluated at n = 2048 (lg n = 11)",
      derived=True),
    C("chevignard-2024", "chevignard-fouque-schrottenloher-2024", "Chevignard, Fouque, Schrottenloher 2024", "RSA-2048", 2024, 1730, 2 ** 36, 40,
      "ePrint abstract: 1730 logical qubits and 2³⁶ Toffoli gates for a single run; about 40 runs on average"),
    C("gidney-2025", "gidney-2025", "Gidney 2025", "RSA-2048", 2025, 1399, 6.5e9, 1,
      "arXiv:2505.15917, Table 5, n = 2048: 1399 logical qubits; the Toffoli column is expected Toffoli gates per factoring (about 9.2 shots)",
      note="Toffoli count already covers every shot of one factoring."),
    C("sharma-lau-2026", "sharma-lau-2026", "Sharma & Lau 2026", "RSA-2048", 2026, 1461, 5.08e9, 1,
      "arXiv:2611.08907, abstract: 1,461 qubits, 5.08 × 10⁹ Toffoli gates per factoring"),
    C("li-2026", "li-2026", "Li et al. 2026", "RSA-2048", 2026, 2485, 0.9836e9, 1,
      "arXiv:2611.31158, results table, row 'Rolling ANF (k=24, strict < 10⁹)': 2485 qubits, 0.9836 × 10⁹ expected Toffoli gates per factoring"),
    C("roetteler-2017", "roetteler-2017", "Roetteler et al. 2017", "ECC-256", 2017, 2330, 1.26e11, 1,
      "arXiv:1706.06752, Table 2, ECC column, n = 256: 2330 qubits, 1.26 × 10¹¹ Toffoli gates"),
    C("litinski-2023", "litinski-2023", "Litinski 2023", "ECC-256", 2023, 6000, 1.09e8, 1,
      "arXiv:2306.08585, Sec. 2.1: 6000 logical qubits and 109 million Toffoli gates per key"),
    C("gu-2025", "gu-2025-p256", "Gu et al. 2025 (2D lattice)", "ECC-256", 2025, 4352, 1.33e9, 1,
      "arXiv:2510.23212, Table II, input size 256: 4352 qubits, 1.33 × 10⁹ Toffoli gates"),
    C("babbush-2026", "babbush-2026", "Babbush et al. 2026", "ECC-256", 2026, 1200, 9.0e7, 1,
      "arXiv:2603.28846, abstract: at most 1200 logical qubits and 90 million Toffoli gates (upper bounds)"),
    C("schrottenloher-2026", "schrottenloher-2026", "Schrottenloher 2026", "ECC-256", 2026, 1208, 2 ** 26.11, 1,
      "arXiv:2606.02235, Table 2, space-optimized secp256k1: 1208 qubits, 2^26.11 Toffoli gates (the circuit runs once)"),
    C("chevignard-2026", "chevignard-fouque-schrottenloher-2026", "Chevignard, Fouque, Schrottenloher 2026", "ECC-256", 2026, 1193, 2 ** 38.98, 22,
      "ePrint abstract: 1193 qubits, 22 independent runs of 2^38.98 Toffoli gates each"),
    C("haner-2026", "haner-2026-ion", "Häner et al. 2026 (trapped ions)", "ECC-256", 2026, 1450, 4.0e7, 1,
      "arXiv:2609.05625, abstract: about 1450 logical qubits and 40 × 10⁶ Toffoli gates",
      note="Published success probability 63 %."),
]
row_ids = {r["id"] for r in rows}
assert all(c["row"] in row_ids for c in circuits), "circuit points to a missing row"
ds["circuits"] = circuits
ds["fields"]["circuits"] = ("logical circuits re-costed on one reference machine (physics.html#same): "
                            "logicalQubits, toffoliPerRun, runs; derived = computed from the paper's own formula")

ids = [r["id"] for r in rows]
assert len(ids) == len(set(ids)), "duplicate row id"
out = Path(__file__).resolve().parent.parent / "public" / "data" / "estimates.json"
text = json.dumps(ds, ensure_ascii=False, indent=2) + "\n"
if "--check" in sys.argv:
    if out.read_text(encoding="utf8") != text:
        sys.exit("estimates.json is out of date: run python scripts/make_estimates.py")
    print("estimates.json is up to date,", len(rows), "rows")
else:
    out.write_text(text, encoding="utf8")
    print(len(rows), "rows")
