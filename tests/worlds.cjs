const W = require('../js/worlds.js');
let fails = 0; const ok = (c, n) => { if (!c) { fails++; console.log('FAIL', n); } };
const pop = w => [0,1,2].filter(i => w & (1 << i)).length;
const p = W.ALL.filter(w => w !== 0);
for (const actual of [1,2,3,4,5,6,7]) {
  const k = pop(actual);
  // with the announcement: muddy children step forward exactly at question k, the clean ones at k+1
  let alive = W.announce(W.ALL.slice());
  for (let r = 1; r <= k + 1; r++) {
    const res = W.ask(alive, actual);
    const expect = r < k ? [] : r === k ? [0,1,2].filter(i => actual & (1 << i)) : [0,1,2];
    ok(res.stepped.join() === expect.join(), `world ${actual} question ${r}: ${res.stepped} vs ${expect}`);
    ok(res.alive.includes(actual), 'actual world survives');
    alive = res.alive;
  }
  // without it: nobody ever knows, nothing is removed
  alive = W.ALL.slice();
  for (let r = 0; r < 4; r++) { const res = W.ask(alive, actual); ok(res.stepped.length === 0 && res.alive.length === 8, 'no announcement, no progress'); alive = res.alive; }
  // depth of mutual knowledge before the announcement: everyone knows^d holds iff d < k
  for (let d = 0; d <= 3; d++) ok(W.everyoneKnows(W.ALL, p, d).includes(actual) === (d < k), `world ${actual} depth ${d}`);
  ok(!W.commonKnowledge(W.ALL, p).includes(actual), 'not common knowledge before');
  ok(W.commonKnowledge(W.announce(W.ALL), p).includes(actual), 'common knowledge after');
}
console.log(fails ? fails + ' FAILED' : 'all worlds checks passed');
