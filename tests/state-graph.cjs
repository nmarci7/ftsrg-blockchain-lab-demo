const T = require('../js/task2-engine.js');
for (const id of Object.keys(T.VARIANTS)) {
  const n = T.VARIANTS[id].steps.length;
  const nodes = new Map();
  (function rec(order) {
    const r = T.run(id, order);
    const a = order.filter(x => x === 'A').length, b = order.length - a;
    const last = r.trace.length ? r.trace[r.trace.length-1].state : 'init';
    // key: position + registry text + accepted + whether each agent has stopped (via trace skipped pattern)
    const stopped = ['A','B'].map(w => r.trace.some(t => t.who === w && /gives up|taken|reverts/.test(t.text))).join();
    const key = a + ',' + b + '|' + last + '|' + r.accepted.join('') + '|' + stopped;
    if (!nodes.has(key)) nodes.set(key, 0);
    nodes.set(key, nodes.get(key) + 1);
    if (a < n) rec(order.concat('A'));
    if (b < n) rec(order.concat('B'));
  })([]);
  const per = {};
  for (const k of nodes.keys()) { const pos = k.split('|')[0]; per[pos] = (per[pos] || 0) + 1; }
  console.log(id, 'states', nodes.size, 'max per position', Math.max(...Object.values(per)), JSON.stringify(per));
}
