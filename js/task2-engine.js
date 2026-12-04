/* Task 2 engine: two agents race for the last place in a registry.
 *
 * Each agent runs a short fixed program of calls. The order in which the calls of the two
 * agents reach the registry is not theirs to choose. A variant is safe if no ordering lets
 * both agents accept.
 */
(function (root) {
  'use strict';

  // A step gets the shared contract state `st`, the caller's local memory `me` and the
  // caller's name. It returns a short text for the trace. `me.stopped` skips later steps.
  var VARIANTS = {
    twoStep: {
      id: 'twoStep',
      name: 'Two registry steps',
      init: function () { return { active: true }; },
      show: function (st) { return 'active = ' + st.active; },
      steps: [
        { id: 'check', label: 'check()', kind: 'read',
          run: function (st, me) { me.saw = st.active; if (!me.saw) me.stopped = true; return me.saw ? 'returns true: the place is free' : 'returns false: the place is taken'; } },
        { id: 'revoke', label: 'revoke()', kind: 'tx',
          run: function (st, me) { st.active = false; me.accepted = true; return 'sets active = false; the family is told that the place is theirs'; } }
      ]
    },
    recheck: {
      id: 'recheck',
      name: 'Check again just before revoking',
      init: function () { return { active: true }; },
      show: function (st) { return 'active = ' + st.active; },
      steps: [
        { id: 'check', label: 'check()', kind: 'read',
          run: function (st, me) { if (!st.active) me.stopped = true; return st.active ? 'returns true' : 'returns false: the app gives up'; } },
        { id: 'check2', label: 'check() again', kind: 'read',
          run: function (st, me) { if (!st.active) me.stopped = true; return st.active ? 'returns true' : 'returns false: the app gives up'; } },
        { id: 'revoke', label: 'revoke()', kind: 'tx',
          run: function (st, me) { st.active = false; me.accepted = true; return 'sets active = false; the family is told that the place is theirs'; } }
      ]
    },
    reserve: {
      id: 'reserve',
      name: 'Reserve first, then revoke',
      init: function () { return { active: true, reservedBy: null }; },
      show: function (st) { return 'active = ' + st.active + ', reservedBy = ' + (st.reservedBy || 'nobody'); },
      steps: [
        { id: 'check', label: 'check()', kind: 'read',
          run: function (st, me) { if (!st.active) me.stopped = true; return st.active ? 'returns true' : 'returns false: the app gives up'; } },
        { id: 'reserve', label: 'reserve()', kind: 'tx',
          run: function (st, me, who) { st.reservedBy = who; return 'sets reservedBy = ' + who; } },
        { id: 'revoke', label: 'revoke()', kind: 'tx',
          run: function (st, me, who) {
            if (st.reservedBy !== who) { me.stopped = true; return 'reverts: reserved by ' + st.reservedBy; }
            st.active = false; me.accepted = true; return 'sets active = false; the family is told that the place is theirs';
          } }
      ]
    },
    // safe, and often useless: each app announces its interest first and gives up when it sees another one
    flags: {
      id: 'flags',
      name: 'Announce first, then look',
      init: function () { return { active: true, interested: [] }; },
      show: function (st) { return 'active = ' + st.active + ', interested = ' + (st.interested.length ? st.interested.join(' and ') : 'nobody'); },
      steps: [
        { id: 'announce', label: 'announce()', kind: 'tx',
          run: function (st, me, who) { if (st.interested.indexOf(who) < 0) { st.interested.push(who); st.interested.sort(); } return 'adds ' + who + ' to the list of interested families'; } },
        { id: 'others', label: 'others()', kind: 'read',
          run: function (st, me, who) {
            var rest = st.interested.filter(function (x) { return x !== who; });
            if (rest.length) me.stopped = true;
            return rest.length ? 'returns ' + rest.join(', ') + ': the app gives up' : 'returns nobody else';
          } },
        { id: 'revoke', label: 'revoke()', kind: 'tx',
          run: function (st, me) { st.active = false; me.accepted = true; return 'sets active = false; the family is told that the place is theirs'; } }
      ]
    },
    atomic: {
      id: 'atomic',
      name: 'One atomic test-and-set',
      init: function () { return { active: true, holder: null }; },
      show: function (st) { return 'active = ' + st.active + ', holder = ' + (st.holder || 'nobody'); },
      steps: [
        { id: 'check', label: 'check()', kind: 'read',
          run: function (st, me) { if (!st.active) me.stopped = true; return st.active ? 'returns true' : 'returns false: the app gives up'; } },
        { id: 'claim', label: 'claim()', kind: 'tx',
          run: function (st, me, who) {
            if (!st.active) { me.stopped = true; return 'reverts: already taken'; }
            st.active = false; st.holder = who; me.accepted = true;
            return 'tests and sets in one step: holder = ' + who;
          } }
      ]
    }
  };

  var AGENTS = ['A', 'B'];

  // order: array of agent names, e.g. ['A','B','A','B']; each occurrence is that agent's next step.
  function run(variantId, order) {
    var v = VARIANTS[variantId];
    var st = v.init();
    var me = { A: { pc: 0 }, B: { pc: 0 } };
    var trace = [];
    order.forEach(function (who) {
      var m = me[who];
      var step = v.steps[m.pc++];
      if (!step) throw new Error('agent ' + who + ' has no step left');
      var text, skipped = false;
      if (m.stopped) { text = 'not sent'; skipped = true; }
      else text = step.run(st, m, who);
      trace.push({ who: who, step: step.id, label: step.label, kind: step.kind, text: text, skipped: skipped, state: v.show(st) });
    });
    var accepted = AGENTS.filter(function (a) { return me[a].accepted; });
    return { trace: trace, accepted: accepted, double: accepted.length === 2, nobody: accepted.length === 0, st: st, me: me };
  }

  // Every interleaving that keeps each agent's own steps in order.
  function orderings(variantId) {
    var n = VARIANTS[variantId].steps.length;
    var out = [];
    (function rec(a, b, cur) {
      if (a === n && b === n) { out.push(cur.slice()); return; }
      if (a < n) { cur.push('A'); rec(a + 1, b, cur); cur.pop(); }
      if (b < n) { cur.push('B'); rec(a, b + 1, cur); cur.pop(); }
    })(0, 0, []);
    return out;
  }

  function check(variantId) {
    var all = orderings(variantId);
    var bad = [], none = 0;
    all.forEach(function (o) {
      var r = run(variantId, o);
      if (r.double) bad.push(o);
      if (r.nobody) none++;
    });
    return { total: all.length, broken: bad.length, example: bad[0] || null, nobody: none };
  }

  // The state graph: every state some ordering can reach, and the calls that lead from one to the next.
  // Two orderings that leave the registry and both agents in the same condition meet in one node.
  function stateKey(variantId, order) {
    var r = run(variantId, order);
    var a = order.filter(function (w) { return w === 'A'; }).length;
    return { key: a + ',' + (order.length - a) + '|' + JSON.stringify([r.st, r.me]), a: a, b: order.length - a, r: r };
  }
  function graph(variantId) {
    var v = VARIANTS[variantId], n = v.steps.length, nodes = {}, list = [], edges = {}, edgeList = [];
    (function visit(order) {
      var k = stateKey(variantId, order), node = nodes[k.key];
      if (!node) {
        node = nodes[k.key] = { key: k.key, a: k.a, b: k.b, paths: 0, end: k.a === n && k.b === n,
                                accepted: k.r.accepted, double: k.r.double, show: v.show(k.r.st) };
        list.push(node);
      }
      node.paths++;
      AGENTS.forEach(function (who) {
        if ((who === 'A' ? k.a : k.b) >= n) return;
        var child = visit(order.concat(who)), id = k.key + '>' + who;
        if (!edges[id]) { edges[id] = { id: id, from: k.key, to: child.key, who: who, bad: false }; edgeList.push(edges[id]); }
        if (child.reachesDouble) edges[id].bad = true;
      });
      node.reachesDouble = node.double || edgeList.some(function (e) { return e.from === node.key && e.bad; });
      return node;
    })([]);
    return { nodes: list, edges: edgeList, steps: n };
  }
  // the node keys an ordering passes through, start included
  function pathKeys(variantId, order) {
    var out = [];
    for (var i = 0; i <= order.length; i++) out.push(stateKey(variantId, order.slice(0, i)).key);
    return out;
  }

  // ---- a caller that keeps to no program ------------------------------------------
  // Family A's app stays honest. The other caller may send any transaction the contract offers, in any
  // order, `limit` of them. It "took the place" when one of its transactions did what the honest app
  // would have told its family about. Questions are left out: they change nothing.
  function openCalls(variantId) {
    return VARIANTS[variantId].steps.filter(function (s) { return s.kind === 'tx'; });
  }
  // seq: 'A' for the honest app's next step, or the id of a transaction sent by the other caller
  function runOpen(variantId, seq) {
    var v = VARIANTS[variantId], st = v.init(), a = { pc: 0 }, took = false, trace = [];
    seq.forEach(function (x) {
      var step, text, skipped = false, who;
      if (x === 'A') {
        who = 'A'; step = v.steps[a.pc++];
        if (a.stopped) { text = 'not sent'; skipped = true; } else text = step.run(st, a, 'A');
      } else {
        who = 'B'; step = v.steps.filter(function (s) { return s.id === x; })[0];
        var m = {};
        text = step.run(st, m, 'B');
        if (m.accepted) { took = true; text = text.replace('the family is told that the place is theirs', 'the transaction went through'); }
      }
      trace.push({ who: who, step: step.id, label: step.label, kind: step.kind, text: text, skipped: skipped, state: v.show(st) });
    });
    return { trace: trace, honest: !!a.accepted, other: took, double: !!a.accepted && took, st: st };
  }
  function checkOpen(variantId, limit) {
    var v = VARIANTS[variantId], n = v.steps.length, calls = openCalls(variantId), total = 0, broken = 0, example = null;
    limit = limit || 2;
    (function rec(a, m, cur) {
      if (a === n && m === limit) {
        total++;
        if (runOpen(variantId, cur).double) { broken++; if (!example || cur.length < example.length) example = cur.slice(); }
        return;
      }
      if (a < n) { cur.push('A'); rec(a + 1, m, cur); cur.pop(); }
      if (m < limit) calls.forEach(function (c) { cur.push(c.id); rec(a, m + 1, cur); cur.pop(); });
    })(0, 0, []);
    // the shortest way to show it: drop calls of the other caller that the result does not need
    if (example) {
      for (var i = example.length - 1; i >= 0; i--) {
        if (example[i] === 'A') continue;
        var shorter = example.slice(0, i).concat(example.slice(i + 1));
        if (runOpen(variantId, shorter).double) example = shorter;
      }
    }
    return { total: total, broken: broken, example: example, limit: limit, calls: calls.map(function (c) { return c.label; }) };
  }

  // How many orderings there are for k agents with n calls each: (k*n)! / (n!)^k
  function orderingCount(k, n) {
    var f = function (m) { var r = BigInt(1); for (var i = 2; i <= m; i++) r *= BigInt(i); return r; };
    var d = BigInt(1), fn = f(n);
    for (var i = 0; i < k; i++) d *= fn;
    return (f(k * n) / d).toString();
  }

  function complete(variantId, order) {
    return order.length === 2 * VARIANTS[variantId].steps.length;
  }

  var api = { VARIANTS: VARIANTS, AGENTS: AGENTS, run: run, orderings: orderings, check: check, complete: complete, graph: graph, pathKeys: pathKeys, orderingCount: orderingCount, runOpen: runOpen, checkOpen: checkOpen };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LabTask2 = api;
})(typeof window !== 'undefined' ? window : globalThis);
