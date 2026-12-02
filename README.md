# Q-Day

[![DOI](https://zenodo.org/badge/github/1481251083.svg)](https://doi.org/10.5281/zenodo.24760886)

**An open, sourced dataset of quantum resource estimates for breaking RSA and elliptic-curve cryptography.**
Independent student research by Daniel Ramirez Atienza (Computer Engineering, cybersecurity). Not affiliated with any institution.

Published estimates of what a quantum computer needs to break RSA and elliptic-curve cryptography are spread over
two decades and rest on different assumptions. Q-Day keeps them in one open, versioned record: every value is checked
against the paper's own text, the place is recorded, and the assumptions (physical error rate, code, cycle time,
hardware) sit next to the numbers. A working paper reads the dataset on equal terms, and Q-Day Watch tracks the
distance to verified hardware.

- **Dataset:** [`public/data/estimates.json`](public/data/estimates.json) (v0.4.0, 46 estimates from 21 papers; RSA-1024 to 4096, curves of 256 to 521 bits); method in `data.html#method`
- **Physics:** `physics.html` — a four-equation surface-code model (`src/physics/surface.ts`, tested) that reproduces a published estimate and explains part of the spread; space–time volume of every estimate
- **Paper:** `paper.html` — data descriptor and synthesis; every number is computed live from the dataset by tested code
- **Also:** hardware and post-quantum standards datasets, an exact noisy simulator (appendix of the paper, cross-validated against Qiskit), a 3D lab

Corrections and missing papers are welcome: use “report” on any row of the data page, or open an issue.

## Cite

See [`CITATION.cff`](CITATION.cff). Each release is archived on Zenodo with its own DOI: v0.3.0 is [10.5281/zenodo.24760887](https://doi.org/10.5281/zenodo.24760887); [10.5281/zenodo.24760886](https://doi.org/10.5281/zenodo.24760886) always resolves to the latest version.

## Pages

| Page | File | What it is |
|---|---|---|
| Home | `index.html` | The research question, Q-Day Watch indicators, the dataset and the paper |
| Q-Day Watch | `watch.html` | How close is Q-Day: indicators computed from the datasets (`src/watch/indicators.ts`) + monthly bulletin (`public/data/watch.json`, RSS `public/watch.xml` via `python scripts/build_feed.py`) |
| Paper | `paper.html` | Working paper: the dataset, what the estimates show, the gap to hardware, the migration deadline; appendices with the noisy simulator |
| Physics | `physics.html` | The surface-code model behind the numbers (`src/physics/surface.ts`), a calculator, and the space–time volume of every estimate |
| Data | `data.html` | Open datasets (`public/data/*.json`): estimates (with method), hardware, PQC standards |
| 3D lab | `lab.html` | Illustrated descent through a cryostat, Mosca calculator, simulated 5-qubit chip |
| Experiments | `experiments.html` | A: Grover under noise; B: BB84 with an eavesdropper; C: CPU vs GPU state-vector simulation (WebGPU) |
| Timeline | `timeline.html` | Key researchers and milestones (`public/data/researchers.json`) |
| Literature | `literature.html` | Recent arXiv papers (quant-ph, quantum-related cs.CR), updated daily |
| Forum | `forum.html` | Discussion (Supabase; sign-in by email link) |
| Contribute | `contribute.html` | How to report errors and propose additions |

## Deploy

`.github/workflows/pages.yml` tests, builds and publishes `dist/` to GitHub Pages on every push to `main`
and once a day (after the arXiv update). Other workflows: `arxiv.yml` (daily literature) and `qiskit.yml`
(cross-validation of the simulator against Qiskit).

### Shared menu and footer

The top bar (Lab · Research ▾ · Literature + Contribute) and the footer are written into every page
by `python scripts/layout.py`. Edit them there, not by hand in each HTML file.

## Literature feed

`scripts/fetch_arxiv.py` (standard library only) makes one request to the arXiv API and writes
`public/data/papers.json`; on any failure it leaves the previous file untouched. The workflow
`.github/workflows/arxiv.yml` runs it once a day and commits only when the list changed. The page
caches the last good copy in the browser and shows it if the file cannot be loaded.

```bash
python scripts/fetch_arxiv.py --max 80
```

The "paper of the week" block in `papers.json` is written by hand and kept by the script.
Notes marked `ai-draft` are shown with an "AI-generated draft" label until the author reviews them.

## Forum

`forum.html` works out of the box in **demo mode**: threads and replies are stored only in the
visitor's browser. To make it a shared, live forum:

1. Create a free project at supabase.com and enable *Email* sign-in (magic link).
2. Run `docs/forum-supabase.sql` in the SQL editor (tables, Row Level Security, one vote per user,
   rate limit of 10 posts per hour, reports table).
3. Paste the project URL and the **anon public** key into `src/forum/config.ts` (never the
   service_role key) and add the site URL to the allowed redirect URLs.
4. Moderate from the Supabase dashboard: set `hidden = true` on a thread or reply to remove it;
   read reports in the `reports` table.

User text is never inserted as HTML: only **bold**, `code` and https:// links are rendered.

## Run locally

Requires Node.js 20+.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (Vitest)
npm run build    # static site in dist/
```

## Repository layout

```
index.html              home page (both languages side by side, lang="en" / lang="es")
lab.html                the 3D descent
paper.html              the full working paper
src/sim/                simulator core — no DOM, fully unit-tested
  gates.ts              2×2 gate matrices, qubit-ordering convention
  statevector.ts        pure-state engine (16·2^n bytes)
  density.ts            density-matrix engine, Kraus channels, Bloch vectors
  circuit.ts            circuit model, noise model, sampling, seeded PRNG
  examples.ts           Bell, GHZ, Deutsch–Jozsa, Grover (7-T CCZ)
  qasm.ts               OpenQASM 3 export, permalink encode/decode
src/hero/               3D descent: materials.ts, fridge.ts (procedural model), scene.ts (camera, light,
                        post-processing), hero.ts (scroll → camera, depth gauge, QPU panel)
src/home.ts, src/lab.ts, src/paper.ts  entry points of the main pages
src/watch/              indicators.ts (Q-Day Watch) and synthesis.ts (paper §3), both unit-tested
src/ui/                 circuit editor, charts and Bloch spheres (hand-written SVG)
src/figures/            standalone figures (memory scaling)
src/i18n.ts             language detection and UI strings
tests/                  Vitest unit tests
```

## Conventions

Qubit 0 is the **leftmost** symbol of a ket, |q0 q1 … q(n−1)⟩ (textbook order).
Qiskit prints bit strings the other way round; exported QASM files carry a note about this.

## Licence

Code: MIT ([`LICENSE`](LICENSE)). Text and data: CC BY 4.0 ([`LICENSE-DATA.md`](LICENSE-DATA.md)).
