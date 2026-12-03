const T1 = require('../js/task1-engine.js');
const T2 = require('../js/task2-engine.js');
const E = require('../js/circuit-engine.js');
let fails = 0; const ok = (c, n) => { if (!c) { fails++; console.log('FAIL', n); } };

// task 1: for every hidden world of the incident, log + tests always end in exactly that world
const L = T1.INCIDENT;
for (let mask = 1; mask < 8; mask++) {
  const hidden = {}; L.fixed.forEach((id, i) => hidden[id] = !(mask & (1 << i)));
  const g = {}; L.fixed.forEach(id => g[id] = { kind: 'rule', certified: false });
  let a = T1.analyse(L.graph, g, ['pay']);
  ok(a.rows.length === 7 && a.verdicts.pay === 'exposed', 'log leaves 7 worlds, exposed');
  let tests = 0;
  for (const id of L.fixed) { if (T1.analyse(L.graph, g, ['pay']).rows.length === 1) break; g[id].known = hidden[id]; tests++; }
  a = T1.analyse(L.graph, g, ['pay']);
  ok(a.rows.length === 1 && L.fixed.every(id => a.rows[0].world[id] === hidden[id]), 'ends in the hidden world ' + mask);
  ok(tests === 3 || (tests === 2 && hidden[L.fixed[0]] && hidden[L.fixed[1]]), 'two tests suffice exactly when the first two work');
}
// task 1: sampled runs agree with the levels (never -> 0 hits, always -> all hits) in every level and world
let rng = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
[T1.WARMUP, ...T1.LEVELS, T1.INCIDENT].forEach(lvl => {
  const edges = lvl.graph.edges.map(e => e.id);
  for (let trial = 0; trial < 40; trial++) {
    const g = {};
    edges.forEach(id => { const r = rng(); if (r < 0.25) g[id] = { kind: 'rule', certified: rng() < 0.3 }; else if (r < 0.35) g[id] = { kind: 'judge' }; });
    T1.analyse(lvl.graph, g).all.filter(w => w.alive).forEach(w => {
      const hits = {}; for (let i = 0; i < 60; i++) { const bad = T1.sampleRun(lvl.graph, g, w.world, 0.3, rng); Object.keys(w.levels).forEach(o => hits[o] = (hits[o] || 0) + (bad[o] ? 1 : 0)); }
      Object.keys(w.levels).forEach(o => { if (w.levels[o] === 0) ok(hits[o] === 0, 'never means no hit'); if (w.levels[o] === 2) ok(hits[o] === 60, 'always means every run'); });
    });
  }
});
// task 2: the graph agrees with the enumeration
for (const id of Object.keys(T2.VARIANTS)) {
  const g = T2.graph(id), c = T2.check(id), ends = g.nodes.filter(n => n.end);
  ok(ends.reduce((s, e) => s + e.paths, 0) === c.total, id + ': paths sum to orderings');
  ok(ends.filter(e => e.double).reduce((s, e) => s + e.paths, 0) === c.broken, id + ': double-accept paths match');
  ok((g.edges.some(e => e.bad)) === (c.broken > 0), id + ': bad edges iff broken');
  T2.orderings(id).forEach(o => ok(T2.pathKeys(id, o).every(k => g.nodes.some(n => n.key === k)), 'path stays in the graph'));
}
ok(T2.orderingCount(2, 2) === '6' && T2.orderingCount(2, 3) === '20' && T2.orderingCount(3, 2) === '90', 'ordering counts');
// task 3: Z divides A*B - C exactly when the witness satisfies the circuit
const circuits = ['secret x; public y; signal x2 <== x*x; signal x3 <== x2*x; y === x3 + x + 5;', 'secret a, b; public n; a * b === n;', 'secret x, b0, b1; b0*(b0-1) === 0; b1*(b1-1) === 0; x === b0 + 2*b1;', 'secret a, b; signal inv <-- 1/(a-b); (a-b)*inv === 1;', 'secret v; public p, q; (v-p)*(v-q) === 0;'];
circuits.forEach(src => {
  const c = E.compile(src); ok(c.ok, 'compiles');
  for (let t = 0; t < 60; t++) {
    const inp = {}; c.secrets.concat(c.publics).forEach(n => inp[n] = Math.floor(rng() * 6));
    const w = E.witness(c, inp), q = E.qap(c, w.vals);
    ok(q.divisible === w.ok, 'divisible iff satisfied: ' + src.slice(0, 20));
    ok(q.at(BigInt(Math.floor(rng() * 1e9) + 100)).equal === w.ok, 'random point agrees iff satisfied');
  }
});
console.log(fails ? fails + ' FAILED' : 'all new checks passed');
