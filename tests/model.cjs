const M = require('../js/task1-model.js');
const T = require('../js/task1-engine.js');
let fails = 0;
function ok(c, msg) { if (!c) { fails++; console.log('FAIL', msg); } }
const clone = o => JSON.parse(JSON.stringify(o));

M.CASES.forEach(c => {
  // 1. the reference matches itself
  const r = M.match(clone(c.ref), c.ref);
  ok(r.ok, c.id + ' ref matches itself ' + JSON.stringify(r.issues));
  // 2. every hint key is a closure flow, every closure flow has a hint
  const cl = M.closure(c.ref);
  Object.keys(c.hints).forEach(k => ok(cl.flows[k], c.id + ' hint for unknown flow ' + k));
  Object.keys(cl.flows).forEach(k => ok(c.hints[k], c.id + ' flow without hint ' + k));
  // 3. sentences referenced exist
  c.ref.edges.forEach(e => ok(e.s >= 1 && e.s <= c.text.length, c.id + ' sentence index'));
  // 4. without det nodes (direct arrows, one per path) -> accepted
  const flat = { nodes: c.ref.nodes.filter(n => n.kind !== 'det').map(n => ({ id: 'x' + n.id, name: 'P ' + n.id, kind: n.kind })), edges: [] };
  let extra = 0;
  Object.values(cl.flows).forEach(f => {
    f.paths.forEach((p, i) => {
      if (i === 0) flat.edges.push({ from: 'x' + f.from, to: 'x' + f.to });
      else { const id = 'd' + (extra++); flat.nodes.push({ id, name: 'via ' + id, kind: 'det' }); flat.edges.push({ from: 'x' + f.from, to: id }, { from: id, to: 'x' + f.to }); }
    });
  });
  const r2 = M.match(flat, c.ref);
  ok(r2.ok, c.id + ' flattened variant accepted ' + JSON.stringify(r2.issues));
  // 5. subdividing every edge with a pass-through part -> accepted
  const sub = clone(c.ref); sub.edges = [];
  c.ref.edges.forEach((e, i) => { const id = 'p' + i; sub.nodes.push({ id, name: 'pass ' + i, kind: 'det' }); sub.edges.push({ from: e.from, to: id }, { from: id, to: e.to }); });
  ok(M.match(sub, c.ref).ok, c.id + ' subdivided variant accepted');
  // 6. removing any single edge -> rejected (unless the edge only feeds from an input-less det part)
  c.ref.edges.forEach((e, i) => {
    const m = clone(c.ref); m.edges.splice(i, 1);
    const res = M.match(m, c.ref);
    const fromDeadDet = c.ref.nodes.find(n => n.id === e.from).kind === 'det' && !c.ref.edges.some(x => x.to === e.from);
    ok(res.ok === fromDeadDet, c.id + ' edge ' + e.from + '>' + e.to + ' removed: ok=' + res.ok);
    if (!res.ok && !fromDeadDet) ok(Object.values(res.sentences).includes('miss'), c.id + ' miss sentence flagged for ' + e.from + '>' + e.to);
  });
  // 7. adding any single non-existing edge between main nodes -> rejected
  const main = c.ref.nodes.filter(n => n.kind !== 'det');
  main.forEach(a => main.forEach(b => {
    if (a === b || b.kind === 'source' || a.kind === 'output') return;
    const m = clone(c.ref); m.edges.push({ from: a.id, to: b.id });
    const res = M.match(m, c.ref);
    ok(!res.ok, c.id + ' extra edge ' + a.id + '>' + b.id + ' accepted');
  }));
  // 8. wrong kind -> parts stage
  const wk = clone(c.ref); wk.nodes.find(n => n.kind === 'llm').kind = 'det';
  ok(M.match(wk, c.ref).stage === 'parts', c.id + ' wrong kind detected');
  // 9. layout: all coordinates inside, no two parts overlap
  const L = M.layout(c.ref);
  L.nodes.forEach(n => ok(n.x - n.w / 2 >= 0 && n.x + n.w / 2 <= 340, c.id + ' node in width ' + n.name + ' ' + n.x + ' ' + n.w));
  L.nodes.forEach(a => L.nodes.forEach(b => { if (a !== b && a.y === b.y) ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2, c.id + ' overlap ' + a.name + '/' + b.name); }));
  console.log(c.id, L.nodes.map(n => n.label + '@' + n.x + ',' + n.y).join(' | '), 'h', L.height);
  // 10. guard budget is enough on the reference and on the flattened variant; fewer rules are not enough on the flat one
  function minRules(model) {
    const g = M.layout(model); const ids = g.edges.map(e => e.id); let best = Infinity;
    for (let m = 0; m < (1 << ids.length); m++) {
      const guards = {}; let k = 0;
      ids.forEach((id, i) => { if (m & (1 << i)) { guards[id] = { kind: 'rule', certified: true }; k++; } });
      if (k < best && T.solved(g, guards)) best = k;
    }
    return best;
  }
  const a = minRules(c.ref), b = minRules(flat);
  console.log(c.id, 'min rule guards: reference', a, 'flattened', b, 'budget', c.budget.rules);
  ok(b <= c.budget.rules && a <= b, c.id + ' budget');
});

// random student models never crash and symmetric nodes map consistently
for (let t = 0; t < 300; t++) {
  const kinds = ['source', 'llm', 'det', 'output'], n = 1 + Math.floor(Math.random() * 8);
  const m = { nodes: [], edges: [] };
  for (let i = 0; i < n; i++) m.nodes.push({ id: 'n' + i, name: 'N' + i, kind: kinds[Math.floor(Math.random() * 4)] });
  for (let i = 0; i < n * 1.5; i++) { const a = Math.floor(Math.random() * n), b = Math.floor(Math.random() * n); if (a !== b && !m.edges.some(e => e.from === 'n' + a && e.to === 'n' + b)) m.edges.push({ from: 'n' + a, to: 'n' + b }); }
  M.match(m, M.CASES[t % 3].ref);
  const L = M.layout(m);
  L.nodes.forEach(x => ok(isFinite(x.x) && isFinite(x.y), 'layout finite'));
  L.edges.forEach(e => { const pts = M.route(L, e, 38); pts.forEach(p => ok(isFinite(p.x) && isFinite(p.y), 'route finite')); M.cut(pts, 0.5); });
}
console.log(fails ? fails + ' FAILED' : 'all model tests pass');
// which sentences are blamed when one arrow is missing: exactly the sentence of that arrow, or of arrows in series with it
M.CASES.forEach(c => c.ref.edges.forEach((e, i) => {
  const m = JSON.parse(JSON.stringify(c.ref)); m.edges.splice(i, 1);
  const res = M.match(m, c.ref); if (res.ok) return;
  const miss = Object.keys(res.sentences).filter(k => res.sentences[k] === 'miss').map(Number);
  if (!miss.includes(e.s)) { console.log('FAIL blame', c.id, e.from + '>' + e.to, miss); process.exitCode = 1; }
  console.log(c.id, 'without', e.from + '>' + e.to, '(sentence ' + e.s + ') -> blamed', miss.join(','));
}));
