"""Cross-validation of the Q-Day simulator against Qiskit.

Builds a fixed, seeded set of circuits (every gate the site supports, 1-5 qubits, with and
without noise), simulates them with Qiskit and writes the exact density matrices to
validation/qiskit-reference.json. tests/qiskit.test.ts then runs the same circuits through
our own simulator (src/sim) and requires every matrix entry to agree to 1e-9.

Independence: the noise channels here come from Qiskit Aer's own constructors
(depolarizing_error, amplitude_damping_error), not from our Kraus formulas.

Conventions mapped explicitly:
  * qubit order: Q-Day puts qubit 0 in the most significant bit of the basis index; Qiskit
    puts it in the least significant. Our qubit q is therefore Qiskit qubit n-1-q, which makes
    both basis indices (and so both matrices) identical.
  * noise (src/sim/circuit.ts, runNoisy): after each gate, every qubit it touches (control,
    then target) gets a depolarizing channel rho -> (1-p) rho + p I/2, then amplitude damping
    with probability gamma. Idle qubits are noiseless.

Usage:  pip install -r validation/requirements.txt
        python validation/qiskit_reference.py            # writes the JSON
        python validation/qiskit_reference.py --check    # fails if the JSON is out of date
"""
import argparse
import json
import random
import sys
from pathlib import Path

import numpy as np
import qiskit
import qiskit_aer
from qiskit import QuantumCircuit
from qiskit.quantum_info import DensityMatrix, Operator
from qiskit_aer.noise import amplitude_damping_error, depolarizing_error

OUT = Path(__file__).with_name("qiskit-reference.json")
SINGLE = ["H", "X", "Y", "Z", "S", "T", "Sdg", "Tdg"]
GATES = SINGLE + ["CX", "CZ"]
NOISE = [(0.0, 0.0), (0.02, 0.0), (0.05, 0.03)]  # (p, gamma)


def random_ops(rng: random.Random, n: int, depth: int) -> list[dict]:
    ops = []
    for col in range(depth):
        g = rng.choice(GATES if n > 1 else SINGLE)
        t = rng.randrange(n)
        op = {"g": g, "t": t, "col": col}
        if g in ("CX", "CZ"):
            op["c"] = (t + 1 + rng.randrange(n - 1)) % n
        ops.append(op)
    return ops


def named_cases() -> list[dict]:
    bell = [{"g": "H", "t": 0, "col": 0}, {"g": "CX", "t": 1, "c": 0, "col": 1}]
    ghz5 = [{"g": "H", "t": 0, "col": 0}] + [{"g": "CX", "t": q, "c": q - 1, "col": q} for q in range(1, 5)]
    return [{"id": "bell", "n": 2, "ops": bell}, {"id": "ghz5", "n": 5, "ops": ghz5}]


def build_cases() -> list[dict]:
    rng = random.Random(20261202)
    circuits = named_cases()
    for n in range(1, 6):
        for k in range(3 if n <= 3 else 2):
            circuits.append({"id": f"random-n{n}-{k}", "n": n, "ops": random_ops(rng, n, 6 + 3 * n)})
    cases = []
    for c in circuits:
        for p, gamma in NOISE:
            cases.append({**c, "id": f"{c['id']}|p={p}|g={gamma}", "noise": {"p": p, "gamma": gamma}})
    return cases


def simulate(case: dict) -> DensityMatrix:
    n = case["n"]
    q = lambda k: n - 1 - k  # our qubit k -> Qiskit qubit
    p, gamma = case["noise"]["p"], case["noise"]["gamma"]
    dep = depolarizing_error(p, 1).to_quantumchannel() if p > 0 else None
    ad = amplitude_damping_error(gamma).to_quantumchannel() if gamma > 0 else None
    rho = DensityMatrix.from_label("0" * n)
    for op in sorted(case["ops"], key=lambda o: (o["col"], o["t"])):
        gate = QuantumCircuit(n)
        g, t = op["g"], q(op["t"])
        if g == "CX":
            gate.cx(q(op["c"]), t)
        elif g == "CZ":
            gate.cz(q(op["c"]), t)
        else:
            getattr(gate, g.lower())(t)
        rho = rho.evolve(Operator(gate))
        touched = [op["t"]] if "c" not in op else [op["c"], op["t"]]
        for k in touched:
            if dep is not None:
                rho = rho.evolve(dep, qargs=[q(k)])
            if ad is not None:
                rho = rho.evolve(ad, qargs=[q(k)])
    return rho


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="fail if the committed JSON differs from a fresh run")
    args = ap.parse_args()

    out = {
        "generator": "validation/qiskit_reference.py",
        "qiskit": qiskit.__version__,
        "qiskit_aer": qiskit_aer.__version__,
        "tolerance": 1e-9,
        "cases": [],
    }
    for case in build_cases():
        m = np.asarray(simulate(case).data)
        out["cases"].append({
            **case,
            # row-major, same layout as DensityMatrix.re / .im in src/sim/density.ts
            "re": [float(f"{x:.15g}") for x in m.real.ravel()],
            "im": [float(f"{x:.15g}") for x in m.imag.ravel()],
        })

    if args.check:
        old = json.loads(OUT.read_text(encoding="utf8"))
        worst = 0.0
        for a, b in zip(old["cases"], out["cases"], strict=True):
            assert a["id"] == b["id"], (a["id"], b["id"])
            worst = max(worst, float(np.max(np.abs(np.array(a["re"]) - b["re"]))), float(np.max(np.abs(np.array(a["im"]) - b["im"]))))
        print(f"{len(out['cases'])} cases, max |committed - fresh| = {worst:.2e}")
        return 0 if worst < 1e-12 else 1

    OUT.write_text(json.dumps(out, separators=(",", ":")) + "\n", encoding="utf8")
    print(f"wrote {len(out['cases'])} cases to {OUT} (qiskit {qiskit.__version__}, aer {qiskit_aer.__version__})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
