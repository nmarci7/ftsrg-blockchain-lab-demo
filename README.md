# Blockchain Lab · demos

Three demos from the Blockchain Laboratory of ftsrg (Fault Tolerant Systems Research Group, Budapest University of Technology and Economics). Each one follows a single question step by step, from a first example to the point where the lab's research starts.

The start page gives one task of half a minute per topic (place one guard; let two payment agents pay one invoice; put four queens on a small board). Each task is a cut-down piece of its demo and is computed by the same code. The first two are drawn like the lab's slides: boxes with line icons, and a sequence diagram that grows with every tap.

Every section goes from the story (what it is good for) through an architecture block (how it is built as an engineering system, on one picture walked through in routes) to the hands-on work.

It is a static site: no backend, no accounts, nothing is sent anywhere. It is written for phones first and works on a laptop.

**Live page:** https://nmarci7.github.io/ftsrg-blockchain-lab-demo/

## The three sections

Every section is one arc: a short sequence of blocks, one block on the screen at a time.

| | Section | Question | The blocks |
|---|---|---|---|
| 1 | Design-time modelling and analysis | Can a failure reach the output? | Classical systems and error propagation analysis (two systems without AI); a language model joins (three agent systems, and testing against analysis); muddy children and possible worlds (the puzzle, the Kripke model, formulas of your own); what we know about the guards (candidates, certificates, the same analysis as a logic program, reasoning backwards from an incident); how the analysis is built (the system as drawn, the model, the two engines of the reasoner, the answer); building the model from a written description on a drag-and-drop canvas; several failure modes and what the full method adds. |
| 2 | Decentralised and distributed systems | Can one invoice be paid twice? | Distributed, decentralised and blockchain told apart, and what a blockchain is, with an animated walk from entries to a chain; a record that nobody owns (a treasurer's list, the same list as a hash chain with real SHA-256, and the quorum arithmetic of consensus); from an agent's decision to a block (questions and transactions, the waiting room, the block builder, execution on every node); the treasury of a DAO as a contract, and two honest payment agents that pay the same invoice, with the state graph of every order; four repairs checked over every order, for safety and for liveness, then against a caller that keeps to no program, and from enumeration to proof; the contracts on a real chain. Each part names the field it belongs to. |
| 3 | Zero-knowledge proofs | Can you prove it without showing it? | What a zero-knowledge proof is, who takes part and where it is used; the task (a queens board you will not show) and a zero-knowledge proof by conversation, with an honest prover, a cheating one and a simulator; the machine behind a proof (circuit, compiler, set-up, witness, prover and verifier, and where each runs); statements as equations, five small circuits and a missing-constraint hunt; from constraints to one polynomial equation and a real Groth16 proof of your own circuit; the proof for the board and the verifier's side; what a proof promises, knowledge extraction, and the verifier's equation. |

The last block of each section lists the literature, the research group's papers first.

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
js/arc.js             the arc of each section, block by block
js/arch.js            the architecture picture of each section, and its routes
js/motion.js          shared motion: panels coming into view, answers that change, a message in flight
js/teaser.js          the three tasks of the start page
js/intro.js           the animated introductions of sections 2 and 3
js/worlds.js          section 1: muddy children
js/task1-engine.js    section 1: failure propagation, candidates, the answer per output, levels
js/task1-model.js     section 1: the modelling cases, model comparison, layout
js/task1.js           section 1: the guard game
js/task1-build.js     section 1: the model builder, a canvas with a palette (drag to add, move and connect)
js/modes.js           section 1: the table of three failure modes
js/chain.js           section 2: the treasurer's list and the hash chain
js/quorum.js          section 2: quorum sizes for stopping and lying nodes
js/task2-engine.js    section 2: the treasury protocols and their state graphs
js/task2.js           section 2: the race, the state graph and the fixes
js/circuit-engine.js  section 3: the circuit language, R1CS, witness, QAP
js/zk-colour.js       section 3: the colouring proof by conversation
js/task3-course.js    section 3: circuit lessons and workbench
js/task3.js           section 3: queens prover and verifier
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
- Motion marks a change of state (a failure travelling along a wire, a call on its way to the contract, a break running down the chain, an answer that has just changed). It is switched off as a whole when the system asks for reduced motion; `js/motion.js` and the last block of `css/style.css` hold it.
- The rail of a section shows where the reader is. It does not mark parts as done: the page is opened by many people, and a tick from an earlier visit would say nothing about this one.
- The blocks of a section are listed in its `<ol class="arc-def">` in `index.html`; an element with `data-ch="id1 id2"` is shown only in those blocks.
- A new case for the modelling step of section 1 goes into `CASES` in `js/task1-model.js`: the sentences, a reference model whose arrows name the sentence that states them, one hint per flow, and a guard budget. `tests/model.cjs` checks that the reference is consistent and the budget is enough.
- After hosting the page somewhere else, the address can be put into `js/config.js` as `LAB_SITE_URL`; proof QR codes then point there. Left empty, they use the address the page was opened from.

## What the lessons simplify

- **Section 1**, the logic program: `T.asp()` in `js/task1-engine.js` writes the model on the screen as a clingo program whose answer sets are the candidates. `node tests/asp.cjs --cases 400` prints random designs with the answer sets the page expects, for comparison with a clingo run. The table of three failure modes in the last block is worked by hand; the engine knows one mode.
- **Section 1** is a miniature of bimodal error propagation analysis: one answer per output (the failure can reach it, or it cannot), one failure mode, the reaction of a component fixed by its kind, no firing orders, candidates listed one by one. In the modelling step two models count as the same when the same flows connect their outside inputs, language models and effects; deterministic parts in between are the modeller's choice. The failure rate of the "run 20 times" experiment is invented.
- **Section 2**, the chain: it hashes the previous fingerprint and the entries directly; real chains hash a block header that contains a Merkle root. Consensus is not modelled: two other nodes simply hold the honest copy.
- **Section 2**, the race and the fixes: they check one property (the invoice is never paid twice) over the interleavings of two honest payment agents. The rule-breaking caller sends real transactions in any order; a party that claims a step it never did is not modelled.
- **Section 2**, consensus: the widget is the quorum arithmetic only (two quorums must overlap in a correct node, and a quorum must be reachable without the faulty nodes). No protocol runs.
- **Section 3**, the colouring proof: commitments are SHA-256 of the colour and an eight-digit random number, shortened to eight digits for display, and the cheating prover always commits to a colouring that is wrong on exactly one line.
- **Section 3**, the circuit steps: the workbench uses its own small language, not circom. Keys for a student's circuit are derived in the browser from `zk/ptau.js` with no further contribution; the queens board uses keys from a set-up run on one laptop. Both are teaching set-ups, not secure ones.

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

`zk/assets.js` holds `build/queens_js/queens.wasm`, `build/queens.zkey` (both base64) and the verification key as `window.LabZkAssets = { wasm, zkey, vkey }`. New keys make earlier proofs invalid. `zk/ptau.js` is a prepared powers-of-tau file of power 6 as base64 (`window.LabPtau`). `js/sources.js` holds the text of `contracts/Treasury.sol` and `zk/queens.circom` for display; regenerate it when either changes.

## Third-party code

- `vendor/snarkjs.min.js`: snarkjs 0.7.6, unmodified, GPL-3.0, source at https://github.com/iden3/snarkjs
- `vendor/qrcode.js`: qrcode-generator by Kazuhiko Arase, MIT
- Montserrat is loaded from Google Fonts; without a network the page falls back to system fonts.
