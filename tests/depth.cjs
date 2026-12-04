// The pieces added for depth: the colouring protocol of section 3, the quorum arithmetic and the
// fourth repair and rule-breaking caller of section 2.
const C = require('../js/zk-colour.js');
const Q = require('../js/quorum.js');
const T2 = require('../js/task2-engine.js');
let fails = 0;
const ok = (name, cond) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name); };
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---- colouring protocol
ok('the honest colouring is proper', C.badEdges(C.BASE).length === 0);
ok('every cheating colouring is wrong on exactly one edge', C.ONE_BAD.length > 0 && C.ONE_BAD.every(c => C.badEdges(c).length === 1));
ok('every edge can be the wrong one', C.EDGES.every((e, i) => C.ONE_BAD.some(c => C.badEdges(c)[0] === i)));
{
  const r = rng(1); let allPass = true, bound = true;
  for (let i = 0; i < 300; i++) { const rd = C.commitRound('honest', r); for (let e = 0; e < 9; e++) { const v = C.verify(rd.commits, C.open(rd, e)); allPass = allPass && v.ok; bound = bound && v.bound; } }
  ok('completeness: the honest prover passes every line of every round', allPass && bound);
}
{
  const r = rng(2); let exactlyOne = true;
  for (let i = 0; i < 300; i++) { const rd = C.commitRound('cheat', r); let failsHere = 0; for (let e = 0; e < 9; e++) if (!C.verify(rd.commits, C.open(rd, e)).ok) failsHere++; exactlyOne = exactlyOne && failsHere === 1; }
  ok('soundness: a cheating round fails on exactly one of nine lines', exactlyOne);
}
{
  const r = rng(3); let pass = true;
  const pairs = {}, pairsHonest = {};
  for (let i = 0; i < 6000; i++) {
    const f = C.fakeRound(r), o = C.open(f.round, f.edge); pass = pass && C.verify(f.round.commits, o).ok;
    pairs[o.cu + '' + o.cv] = (pairs[o.cu + '' + o.cv] || 0) + 1;
    const h = C.commitRound('honest', r), oh = C.open(h, Math.floor(r() * 9));
    pairsHonest[oh.cu + '' + oh.cv] = (pairsHonest[oh.cu + '' + oh.cv] || 0) + 1;
  }
  ok('a faked record always passes', pass);
  const flat = o => Object.keys(o).length === 6 && Object.values(o).every(n => Math.abs(n - 1000) < 150);
  ok('zero knowledge: faked and honest records show the same six colour pairs equally often', flat(pairs) && flat(pairsHonest));
}
{
  const rd = C.commitRound('honest', rng(4)), o = C.open(rd, 0);
  o.cu = (o.cu + 1) % 3;
  ok('binding: a box opened to another colour does not fit its fingerprint', !C.verify(rd.commits, o).bound);
}

// ---- quorums
{
  let bad = 0;
  for (let lie = 0; lie < 2; lie++) for (let n = 1; n <= 12; n++) for (let f = 0; f < n; f++) {
    let any = false;
    for (let q = 1; q <= n; q++) { const j = Q.judge(n, f, q, !!lie); if (j.live && j.safe) any = true; if ((j.live && j.safe) !== (q >= j.lo && q <= j.hi)) bad++; }
    if (any !== (n >= (lie ? 3 : 2) * f + 1)) bad++;
  }
  ok('a quorum size exists exactly when n >= 2f+1 (stopping) or n >= 3f+1 (lying)', bad === 0);
  ok('four nodes, one liar: only q = 3', Q.judge(4, 1, 3, true).safe && Q.judge(4, 1, 3, true).live && !Q.judge(4, 1, 2, true).safe && !Q.judge(4, 1, 4, true).live);
  ok('three nodes cannot survive one liar', [1, 2, 3].every(q => { const j = Q.judge(3, 1, q, true); return !(j.safe && j.live); }));
}

// ---- section 2: safety without liveness, and a caller that keeps to no program
{
  const f = T2.check('flags');
  ok('announce-then-look never gives the place twice', f.broken === 0 && f.total === 20);
  ok('and in 12 of 20 orders nobody gets it', f.nobody === 12);
  ok('the atomic call gives it to exactly one family in every order', T2.check('atomic').broken === 0 && T2.check('atomic').nobody === 0);
  const open = id => T2.checkOpen(id, 2);
  ok('a rule-breaking caller breaks every repair but the atomic one', ['twoStep', 'recheck', 'reserve', 'flags'].every(id => open(id).broken > 0) && open('atomic').broken === 0);
  ok('the examples are real double takes', ['recheck', 'reserve', 'flags'].every(id => T2.runOpen(id, open(id).example).double));
  ok('with three calls the atomic registry still holds', T2.checkOpen('atomic', 3).broken === 0);
}
process.exit(fails ? 1 : 0);
