# Blockchain Lab · interactive lessons

Three interactive lessons from the Blockchain Laboratory of ftsrg (Fault Tolerant Systems Research Group, Budapest University of Technology and Economics). Each one teaches a single idea from the ground up and ends with a problem to solve.

It is a static site: no backend, no accounts, nothing is sent anywhere. It is written for phones first and works on a laptop.

**Live page:** https://nmarci7.github.io/ftsrg-blockchain-lab-demo/

## The three sections

| | Section | Question | What the student does |
|---|---|---|---|
| 1 | Design-time modelling and analysis | Can a failure reach the output? | **A** The muddy children puzzle as a model of possible worlds: who considers which world possible, what an announcement removes, what common knowledge is. **B** Error propagation analysis, with worlds mapped to candidate systems. **C** Four levels of placing and certifying guards on given models of LLM agent systems, and reasoning backwards from an incident. **D** Three written descriptions of systems: the student builds the model, the page checks it against the description, and the accepted model is then guarded. |
| 2 | Blockchain | Can the last place be given twice? | **A** A notebook that can be rewritten, then the same list as a hash chain: blocks, fingerprints (real SHA-256), a waiting room, an attempt to rewrite history, comparison with the other nodes. **B** Two honest booking apps race for one place; the student decides in which order their calls arrive and finds the order that gives the place twice. **C** Three candidate fixes, each checked over every possible order, drawn as a walk through the state graph. |
| 3 | Zero-knowledge proofs | Can you prove it without showing it? | **A** A workbench for small arithmetic circuits (code and picture), six lessons including a missing-constraint hunt, the constraints as matrices, the polynomial identity behind the proof, and a real Groth16 set-up, proof and verification of the student's own circuit. **B** An 8-queens board proven with a zk-SNARK bound to a nickname, and a verifier that never sees the board. |

Every section has an "In depth" part: the formal background, what the page simplifies, and a reading list.

## Run it locally

```bash
python3 -m http.server 8791
```

Then open http://127.0.0.1:8791/.

## Layout

```
index.html            the whole page; one <section> per view
css/style.css         all styles; light and dark palette
js/app.js             helpers and the hash router
js/worlds.js          section 1, part A: muddy children
js/task1-engine.js    section 1: failure propagation, candidates, verdicts, levels
js/task1-model.js     section 1, part D: the cases, model comparison, layout
js/task1.js           section 1: the guard game
js/task1-build.js     section 1, part D: the model builder
js/chain.js           section 2, part A: notebook and hash chain
js/task2-engine.js    section 2: the registry protocols and their state graphs
js/task2.js           section 2, parts B and C
js/circuit-engine.js  section 3: the circuit language, R1CS, witness, QAP
js/task3-course.js    section 3, part A: lessons and workbench
js/task3.js           section 3, part B: queens prover and verifier
js/zklib.js           loads the prover library on first use
zk/                   circuit source, keys and powers of tau for the proofs
contracts/            the Solidity source shown in section 2
vendor/               third-party code
tests/                Node tests of the logic
```

Views: `#start`, `#design`, `#distributed`, `#zk` (circuit lessons), `#queens`, `#verify`. A link of the form `…/#verify=<proof text>` opens the verifier and checks the proof at once.

## Tests

The logic behind every section is plain JavaScript without the page, and is tested in Node:

```bash
for f in tests/*.cjs; do node "$f"; done
```

## Changing things

- `index.html` loads every script and the stylesheet with `?v=N`. Raise the number when you change one of them, so that browsers do not keep the old copy.
- A new case for section 1, part D goes into `CASES` in `js/task1-model.js`: the sentences, a reference model whose arrows name the sentence that states them, one hint per flow, and a guard budget. `tests/model.cjs` checks that the reference is consistent and the budget is enough.
- After hosting the page somewhere else, the address can be put into `js/config.js` as `LAB_SITE_URL`; proof QR codes then point there. Left empty, they use the address the page was opened from.

## What the lessons simplify

- **Section 1** is a miniature of bimodal error propagation analysis: one failure mode, the reaction of a component fixed by its kind, no firing orders, candidates listed one by one. In part D two models count as the same when the same flows connect their outside inputs, language models and effects; deterministic parts in between are the modeller's choice. The failure rate of the "run 20 times" experiment is invented.
- **Section 2, part A** hashes the previous fingerprint and the entries directly; real chains hash a block header that contains a Merkle root. Consensus is not modelled: two other nodes simply hold the honest copy.
- **Section 2, parts B and C** check one property (the place is never given twice) over the interleavings of two honest apps. They say nothing about a party that claims a step it never did.
- **Section 3, part A** uses its own small language, not circom. Keys for a student's circuit are derived in the browser from `zk/ptau.js` with no further contribution; part B uses keys from a set-up run on one laptop. Both are teaching set-ups, not secure ones.

## Rebuilding the queens circuit

Needs Node and `npm install circom2 snarkjs circomlib`.

```bash
npx circom2 zk/queens.circom --r1cs --wasm -o build -l node_modules
npx snarkjs powersoftau new bn128 10 build/pot0.ptau
npx snarkjs powersoftau contribute build/pot0.ptau build/pot1.ptau --name=demo -e="some random text"
npx snarkjs powersoftau prepare phase2 build/pot1.ptau build/potf.ptau
npx snarkjs groth16 setup build/queens.r1cs build/potf.ptau build/q0.zkey
npx snarkjs zkey contribute build/q0.zkey build/queens.zkey --name=demo -e="more random text"
npx snarkjs zkey export verificationkey build/queens.zkey zk/verification_key.json
```

`zk/assets.js` holds `build/queens_js/queens.wasm`, `build/queens.zkey` (both base64) and the verification key as `window.LabZkAssets = { wasm, zkey, vkey }`. New keys make earlier proofs invalid. `zk/ptau.js` is a prepared powers-of-tau file of power 6 as base64 (`window.LabPtau`). `js/sources.js` holds the text of `contracts/LastPlace.sol` and `zk/queens.circom` for display; regenerate it when either changes.

## Third-party code

- `vendor/snarkjs.min.js`: snarkjs 0.7.6, unmodified, GPL-3.0, source at https://github.com/iden3/snarkjs
- `vendor/qrcode.js`: qrcode-generator by Kazuhiko Arase, MIT
- Montserrat is loaded from Google Fonts; without a network the page falls back to system fonts.
