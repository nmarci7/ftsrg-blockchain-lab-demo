// The three tasks of the start page: the logic in js/teaser.js against the engines of the sections.
const assert = require('assert');
const Z = require('../js/teaser.js');
const T1 = require('../js/task1-engine.js');
const T2 = require('../js/task2-engine.js');

// 1: one guard, two wires
const none = Z.guardCase(null), before = Z.guardCase('a'), after = Z.guardCase('b');
assert.deepStrictEqual([none.fromInput, none.fromModel, none.reaches], ['pay', 'pay', true]);
assert.deepStrictEqual([before.fromInput, before.fromModel, before.reaches], ['a', 'pay', true]);
assert.deepStrictEqual([after.fromInput, after.fromModel, after.reaches], ['b', 'b', false]);
// the same design as a logic program has the same answer
const graph = { nodes: [{ id: 'in', kind: 'source' }, { id: 'llm', kind: 'llm' }, { id: 'pay', kind: 'output' }],
  edges: [{ id: 'a', from: 'in', to: 'llm' }, { id: 'b', from: 'llm', to: 'pay' }] };
assert.strictEqual(T1.analyse(graph, { a: { kind: 'rule', certified: true } }).verdicts.pay, 'can');
assert.strictEqual(T1.analyse(graph, { b: { kind: 'rule', certified: true } }).verdicts.pay, 'cannot');

// 2: every order of taps ends as the engine of section 2 says
let doubles = 0, total = 0;
(function rec(order) {
  const s = Z.race(order);
  if (s.over) {
    total++;
    if (s.double) doubles++;
    assert.strictEqual(s.double, T2.run('twoStep', order).double);
    assert.strictEqual(s.free, false);
    assert.ok(s.accepted.length >= 1);
    return;
  }
  ['A', 'B'].forEach(w => { if (!s.apps[w].done) rec(order.concat(w)); });
})([]);
assert.ok(doubles > 0 && doubles < total, 'some orders pay the invoice twice, some do not');
assert.strictEqual(Z.race(['A', 'B', 'A', 'B']).double, true);
assert.strictEqual(Z.race(['A', 'A', 'B']).double, false);
assert.strictEqual(Z.race(['A', 'A', 'B']).apps.B.stopped, true);

// 3: four queens have exactly two solutions, and the check agrees with a brute force
let solutions = 0;
for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) for (let d = 0; d < 4; d++) {
  if (Z.queens([[0, a], [1, b], [2, c], [3, d]], 4).solved) solutions++;
}
assert.strictEqual(solutions, 2);
assert.strictEqual(Z.queens([[0, 1], [1, 3], [2, 0], [3, 2]], 4).solved, true);
assert.strictEqual(Z.queens([[0, 0], [1, 1]], 4).clash, true);
assert.strictEqual(Z.queens([[0, 1], [1, 3], [2, 0]], 4).solved, false);
const one = Z.queens([[0, 0]], 4);
assert.strictEqual(Object.keys(one.attacked).length, 9);   // 3 in the row, 3 in the column, 3 on the diagonal

console.log('teaser: ok (' + doubles + ' of ' + total + ' tap orders pay the invoice twice)');
