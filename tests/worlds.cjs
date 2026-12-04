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

// ---- formulas
{
  const W = require('../js/worlds.js');
  let bad = 0;
  const t = (name, got, want) => { const ok = got === want; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got ' + got)); };
  const p = W.FACTS[0], at = (alive, ops, f, w) => W.holdsIn(alive, ops, f).indexOf(w) >= 0;
  const all = W.ALL.slice(), said = W.announce(all);
  t('two muddy: Anna knows p', at(all, [0], p, 3), true);
  t('two muddy: Anna does not know that Bence knows p', at(all, [0, 1], p, 3), false);
  t('two muddy, after the sentence: she does', at(said, [0, 1], p, 3), true);
  t('three muddy: E E p holds', at(all, ['E', 'E'], p, 7), true);
  t('three muddy: K_A K_B K_C p fails', at(all, [0, 1, 2], p, 7), false);
  t('three muddy: C p fails before the sentence', at(all, ['C'], p, 7), false);
  t('three muddy: C p holds after it', at(said, ['C'], p, 7), true);
  t('Anna does not know her own forehead', at(said, ['not', 0], W.FACTS[1], 3), true);
  t('after one silent round she does', at(W.ask(said, 3).alive, [0], W.FACTS[1], 3), true);
  t('E agrees with the conjunction of the three K', JSON.stringify(W.holdsIn(said, ['E'], p)) === JSON.stringify(said.filter(w => [0, 1, 2].every(i => at(said, [i], p, w)))), true);
  t('words', W.inWords([0, 'not', 1], p), 'Anna knows that it is not true that Bence knows that at least one child is muddy.');
  if (bad) process.exit(1);
}
