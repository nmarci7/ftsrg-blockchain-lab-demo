const T1 = require('../js/task1-engine.js');
const T2 = require('../js/task2-engine.js');
let fails = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want))); };
const R = (c) => ({ kind: 'rule', certified: !!c }), J = { kind: 'judge' };
const L = (i, re) => re ? T1.LEVELS[i].graphRedesigned : T1.LEVELS[i].graph;
const V = (g, guards) => T1.analyse(g, guards).verdicts;

// ---- task 1, hand-checked
eq('L1 no guards', V(L(0), {}), { pay: 'can', mail: 'can' });
eq('L1 guard before the LLM changes nothing', V(L(0), { 'in-llm': R(1) }), { pay: 'can', mail: 'can' });
eq('L1 uncertified guard after the LLM: the leaking candidate still lets it through', V(L(0), { 'llm-pay': R(0) }), { pay: 'can', mail: 'can' });
eq('L1 certified guard after the LLM: cannot reach the payment', V(L(0), { 'llm-pay': R(1) }), { pay: 'cannot', mail: 'can' });
eq('L1 guard on the draft only: the quoted path is still open', V(L(0), { 'llm-tool': R(1) }), { pay: 'can', mail: 'can' });
eq('L1 guard on the quote only: the draft path is still open', V(L(0), { 'in-tool': R(1) }), { pay: 'can', mail: 'can' });
eq('L1 solution', V(L(0), { 'llm-pay': R(1), 'tool-mail': R(1) }), { pay: 'cannot', mail: 'cannot' });
eq('L1 a learned guard changes nothing', V(L(0), { 'tool-mail': J }), { pay: 'can', mail: 'can' });
eq('L1 candidates with two open guards', T1.analyse(L(0), { 'llm-pay': R(0), 'tool-mail': R(0) }).rows.length, 4);
eq('L1 one open guard: one candidate blocks, one lets it through', T1.analyse(L(0), { 'tool-mail': R(0) }).rows.map(r => r.levels.mail).sort(), [0, 1]);
eq('L2 no guards', V(L(1), {}), { pay: 'can', mail: 'can', file: 'can' });
eq('L2 gateway guard alone leaves the backup path', V(L(1), { 'a2-gw': R(1) }), { pay: 'cannot', mail: 'cannot', file: 'can' });
eq('L2 learned guard at the gateway: no change', V(L(1), { 'a2-gw': J }), { pay: 'can', mail: 'can', file: 'can' });
eq('L2 guards before the planner do nothing', V(L(1), { 'a1-a2': R(1), 'mem-a2': R(1) }), { pay: 'can', mail: 'can', file: 'can' });
eq('L3 free text: rule on refund, learned guard on reply', V(L(2), { 'llm-pay': R(1), 'llm-mail': J }), { pay: 'cannot', mail: 'can' });
eq('L3 redesigned, solved', V(L(2, true), { 'llm-pay': R(1), 'tpl-mail': R(1) }), { pay: 'cannot', mail: 'cannot' });
eq('incident: the log removes the world in which all three guards work', T1.analyse(T1.INCIDENT.graph, { 'bil-pay': R(0), 'ref-pay': R(0), 'sal-pay': R(0) }, ['pay']).rows.length, 7);
eq('no candidate left is a conflict', T1.analyse(T1.WARMUP.graph, { 'par-pay': R(1) }, ['pay']).verdicts.pay, 'conflict');

// ---- task 1, exhaustive: which sets of certified rule guards within budget solve each level
function solutions(graph, budget) {
  const ids = graph.edges.filter(e => !e.judgeOnly).map(e => e.id), out = [];
  for (let m = 0; m < (1 << ids.length); m++) {
    const pick = ids.filter((_, i) => m & (1 << i)); if (pick.length > budget) continue;
    const g = {}; pick.forEach(id => g[id] = R(1)); if (T1.solved(graph, g)) out.push(pick.join('+'));
  }
  return out.sort();
}
eq('L1 solutions within 2 guards', solutions(L(0), 2), ['llm-pay+tool-mail']);
eq('L2 solutions within 2 guards', solutions(L(1), 2), ['a1-mem+a2-gw', 'a2-gw+mem-file']);
eq('L3 as given: no solution', solutions(L(2), 2), []);
eq('L3 redesigned: solutions', solutions(L(2, true), 2), ['llm-pay+llm-tpl', 'llm-pay+tpl-mail']);
eq('judges never solve anything (L2, all edges judged)', T1.solved(L(1), Object.fromEntries(L(1).edges.map(e => [e.id, J]))), false);

// ---- task 1, the classical systems of the first block (every guard is taken to work)
eq('web shop, no guard', V(T1.CLASSIC[1].graph, {}), { ship: 'can', pay: 'can' });
eq('web shop, guard at the entry leaves the coupon path', V(T1.CLASSIC[1].graph, { 'in-svc': R(1) }), { ship: 'cannot', pay: 'can' });
eq('web shop: the four ways to cut every path with two guards', solutions(T1.CLASSIC[1].graph, 2).filter(x => x.split('+').length === 2),
   ['in-svc+bil-pay', 'in-svc+in-bil', 'svc-wh+bil-pay', 'wh-ship+bil-pay']);
eq('one path: either edge will do', solutions(T1.CLASSIC[0].graph, 1), ['in-par', 'par-pay']);
eq('evidence block starts with the unchecked warm-up and ends with the incident', T1.EVIDENCE.map(l => l.id), ['l0', 'e2', 'l4']);

// ---- task 2, hand-checked
const acc = (v, o) => T2.run(v, o.split('')).accepted.join('');
eq('two-step, sequential: only A', acc('twoStep', 'AABB'), 'A');
eq('two-step, both check first: both', acc('twoStep', 'ABAB'), 'AB');
eq('two-step: 4 of 6', [T2.check('twoStep').broken, T2.check('twoStep').total], [4, 6]);
eq('recheck: 12 of 20', [T2.check('recheck').broken, T2.check('recheck').total], [12, 20]);
eq('atomic: 0 of 6', [T2.check('atomic').broken, T2.check('atomic').total], [0, 6]);
eq('atomic, both check first: one holder', acc('atomic', 'ABAB'), 'A');
const rs = T2.check('reserve'); console.log('     reserve:', rs.broken, 'of', rs.total, 'example', rs.example && rs.example.join(''));
eq('reserve example gives it twice', T2.run('reserve', rs.example).double, true);
eq('reserve AABBAB (A done before B reserves? no): trace', acc('reserve', 'ABABAB'), 'B');
// 'flags' is the repair that is safe and not live: in 12 of its 20 orders both apps give up
for (const v of Object.keys(T2.VARIANTS)) eq(v + ': orders in which nobody pays the invoice', T2.check(v).nobody, v === 'flags' ? 12 : 0);
console.log(fails ? fails + ' FAILED' : 'all engine checks passed');
