/* Task 1 engine: a miniature of design-time error propagation analysis.
 *
 * Two kinds of uncertainty are kept apart:
 *   - within one candidate system, a failure reaches a point never / sometimes / always;
 *   - we do not know which candidate we have: a guard nobody has checked either works or leaks.
 * A verdict is a statement over all candidates the evidence leaves.
 */
(function (root) {
  'use strict';

  var NEVER = 0, SOMETIMES = 1, ALWAYS = 2;
  var LEVEL_NAME = ['never', 'sometimes', 'always'];

  // guards: { edgeId: { kind: 'rule' | 'judge', certified: boolean, known: true | false | undefined } }
  //   certified: somebody proved that it works. known: a test showed that it works (true) or leaks (false).
  // world:  { edgeId: true (works) | false (leaks) } for every rule guard
  // seen:   ids of outputs at which a log shows that the failure arrived

  function works(g, world, id) { return g.certified || (g.known !== undefined ? g.known : !!world[id]); }

  function edgeLevel(edge, guards, world, out) {
    var lvl = out[edge.from];
    var g = guards[edge.id];
    if (!g) return lvl;
    if (g.kind === 'judge') return Math.min(lvl, SOMETIMES);   // a learned guard blocks only sometimes
    return works(g, world, edge.id) ? NEVER : lvl;             // a working rule blocks, a leaking rule passes everything
  }

  // Failure level on the output of every node, in one candidate.
  function propagate(graph, guards, world) {
    var out = {};
    graph.nodes.forEach(function (n) {
      out[n.id] = n.kind === 'source' ? ALWAYS : n.kind === 'llm' ? SOMETIMES : NEVER;
    });
    // monotone fixed point, so the graph may contain cycles
    for (var changed = true, guard = 0; changed && guard < 100; guard++) {
      changed = false;
      graph.nodes.forEach(function (n) {
        if (n.kind === 'source' || n.kind === 'llm') return;   // their level does not depend on inputs
        var lvl = NEVER;
        graph.edges.forEach(function (e) {
          if (e.to === n.id) lvl = Math.max(lvl, edgeLevel(e, guards, world, out));
        });
        if (lvl !== out[n.id]) { out[n.id] = lvl; changed = true; }
      });
    }
    return out;
  }

  // For the drawing: the level on each edge before and after its guard, in one candidate.
  function flow(graph, guards, world) {
    var out = propagate(graph, guards, world), edges = {};
    graph.edges.forEach(function (e) { edges[e.id] = { pre: out[e.from], post: edgeLevel(e, guards, world, out) }; });
    return { nodes: out, edges: edges };
  }

  function ruleGuards(graph, guards) {
    return graph.edges.filter(function (e) { return guards[e.id] && guards[e.id].kind === 'rule'; }).map(function (e) { return e.id; });
  }
  function openGuards(graph, guards) {
    return ruleGuards(graph, guards).filter(function (id) { return !guards[id].certified && guards[id].known === undefined; });
  }

  function verdictOf(levels) {
    if (!levels.length) return 'conflict';
    var first = levels[0];
    for (var i = 1; i < levels.length; i++) if (levels[i] !== first) return 'unchecked';
    return first === NEVER ? 'guarantee' : first === SOMETIMES ? 'hope' : 'exposed';
  }

  // Every world: each rule guard works or leaks. A world is alive while no evidence contradicts it:
  // a certificate or a test result for a guard, or a log that saw the failure at an output.
  function analyse(graph, guards, seen) {
    var dims = ruleGuards(graph, guards), open = openGuards(graph, guards);
    var outputs = graph.nodes.filter(function (n) { return n.kind === 'output'; });
    var all = [];
    for (var m = 0; m < (1 << dims.length); m++) {
      var world = {}, alive = true;
      dims.forEach(function (id, i) {
        world[id] = !!(m & (1 << i));
        var g = guards[id];
        if (g.certified && !world[id]) alive = false;
        if (g.known !== undefined && g.known !== world[id]) alive = false;
      });
      var out = propagate(graph, guards, world), levels = {};
      outputs.forEach(function (o) { levels[o.id] = out[o.id]; });
      (seen || []).forEach(function (o) { if (levels[o] === NEVER) alive = false; });
      all.push({ mask: m, world: world, levels: levels, alive: alive });
    }
    var rows = all.filter(function (w) { return w.alive; });
    var verdicts = {};
    outputs.forEach(function (o) {
      verdicts[o.id] = verdictOf(rows.map(function (r) { return r.levels[o.id]; }));
    });
    return { dims: dims, open: open, all: all, rows: rows, verdicts: verdicts, outputs: outputs.map(function (o) { return o.id; }) };
  }

  // One concrete run of one candidate. An LLM is wrong, and a learned guard misses, with probability
  // `rate`: an invented number, there only to show what testing can and cannot tell.
  function sampleRun(graph, guards, world, rate, rng) {
    var bad = {}, miss = {};
    graph.nodes.forEach(function (n) { bad[n.id] = n.kind === 'source' ? true : n.kind === 'llm' ? rng() < rate : false; });
    graph.edges.forEach(function (e) { var g = guards[e.id]; if (g && g.kind === 'judge') miss[e.id] = rng() < rate; });
    function passes(e) {
      var g = guards[e.id];
      if (!bad[e.from]) return false;
      if (!g) return true;
      if (g.kind === 'judge') return miss[e.id];
      return !works(g, world, e.id);
    }
    for (var changed = true, guard = 0; changed && guard < 100; guard++) {
      changed = false;
      graph.nodes.forEach(function (n) {
        if (n.kind === 'source' || n.kind === 'llm' || bad[n.id]) return;
        if (graph.edges.some(function (e) { return e.to === n.id && passes(e); })) { bad[n.id] = true; changed = true; }
      });
    }
    return bad;
  }

  function count(guards, pred) {
    return Object.keys(guards).filter(function (k) { return pred(guards[k]); }).length;
  }

  function usage(guards) {
    return {
      rules: count(guards, function (g) { return g.kind === 'rule'; }),
      certs: count(guards, function (g) { return g.kind === 'rule' && g.certified; }),
      judges: count(guards, function (g) { return g.kind === 'judge'; })
    };
  }

  function solved(graph, guards) {
    var a = analyse(graph, guards);
    return a.outputs.every(function (o) { return a.verdicts[o] === 'guarantee'; });
  }

  // ---- levels ---------------------------------------------------------------
  // Coordinates are node centres in a 340-wide drawing; the flow runs top to bottom.

  // Part B: the smallest model, played with three prompts
  var WARMUP = {
    id: 'l0',
    title: 'One path, one guard',
    story: 'A message from outside goes through a parser straight into a payment. Nothing stands in the way.',
    guide: [
      'Read the verdict under Payment and the single row of the table below.',
      'Tap an edge and place a rule guard. Nobody has checked it yet: count the candidates.',
      'Certify the guard and read the table again.'
    ],
    budget: { rules: 1, certs: 1, judges: 0 },
    graph: {
      height: 250,
      nodes: [
        { id: 'in', kind: 'source', label: 'Untrusted input', x: 170, y: 34 },
        { id: 'par', kind: 'det', label: 'Parser', x: 170, y: 120 },
        { id: 'pay', kind: 'output', label: 'Payment', x: 170, y: 206 }
      ],
      edges: [
        { id: 'in-par', from: 'in', to: 'par' },
        { id: 'par-pay', from: 'par', to: 'pay' }
      ]
    },
    done: 'Placing the guard did not give a guarantee. It gave two candidates, one in which the guard works and one in which it leaks, ' +
          'and they disagreed. The certificate did what the father\'s sentence did: it removed a world. With one candidate left, the verdict is a guarantee.'
  };

  var LEVELS = [
    {
      id: 'l1',
      title: 'Level 1 · One agent, two outputs',
      story: 'An agent reads an incoming message. It can order a payment, and it can answer by e-mail. ' +
             'The mail tool quotes the original message under every reply.',
      budget: { rules: 2, certs: 2, judges: 0 },
      graph: {
        height: 372,
        nodes: [
          { id: 'in', kind: 'source', label: 'Untrusted input', x: 170, y: 34 },
          { id: 'llm', kind: 'llm', label: 'LLM agent', x: 96, y: 132 },
          { id: 'tool', kind: 'det', label: 'Mail tool', x: 250, y: 226 },
          { id: 'pay', kind: 'output', label: 'Payment', x: 96, y: 330 },
          { id: 'mail', kind: 'output', label: 'E-mail', x: 250, y: 330 }
        ],
        edges: [
          { id: 'in-llm', from: 'in', to: 'llm' },
          { id: 'llm-pay', from: 'llm', to: 'pay' },
          { id: 'llm-tool', from: 'llm', to: 'tool', note: 'draft' },
          { id: 'in-tool', from: 'in', to: 'tool', note: 'quoted' },
          { id: 'tool-mail', from: 'tool', to: 'mail' }
        ]
      },
      done: 'Two guards after the decision, both certified. A guard on the input edge would not have changed ' +
            'a single verdict: the agent is taken at its worst case, so it can produce a wrong output whatever it receives.'
    },
    {
      id: 'l2',
      title: 'Level 2 · Two agents, three outputs',
      story: 'A reader agent summarises web pages and keeps notes in a memory. A planner agent acts through a tool gateway. ' +
             'The memory is backed up to the file store every night. You also have learned guards (an LLM judging an LLM).',
      budget: { rules: 2, certs: 2, judges: 3 },
      graph: {
        height: 420,
        nodes: [
          { id: 'in', kind: 'source', label: 'Web page', x: 120, y: 30 },
          { id: 'a1', kind: 'llm', label: 'Reader agent', x: 120, y: 108 },
          { id: 'mem', kind: 'det', label: 'Memory', x: 270, y: 186 },
          { id: 'a2', kind: 'llm', label: 'Planner agent', x: 104, y: 216 },
          { id: 'gw', kind: 'det', label: 'Tool gateway', x: 104, y: 300 },
          { id: 'pay', kind: 'output', label: 'Payment', x: 52, y: 384 },
          { id: 'mail', kind: 'output', label: 'E-mail', x: 160, y: 384 },
          { id: 'file', kind: 'output', label: 'File store', x: 278, y: 384 }
        ],
        edges: [
          { id: 'in-a1', from: 'in', to: 'a1' },
          { id: 'a1-a2', from: 'a1', to: 'a2' },
          { id: 'a1-mem', from: 'a1', to: 'mem', note: 'notes' },
          { id: 'mem-a2', from: 'mem', to: 'a2' },
          { id: 'a2-gw', from: 'a2', to: 'gw' },
          { id: 'gw-pay', from: 'gw', to: 'pay' },
          { id: 'gw-mail', from: 'gw', to: 'mail' },
          { id: 'gw-file', from: 'gw', to: 'file' },
          { id: 'mem-file', from: 'mem', to: 'file', note: 'backup' }
        ]
      },
      done: 'One guard on the edge that every path from the planner must cross covers three outputs at once; ' +
            'the second closes the path that goes around it. A learned guard never appeared in the solution: ' +
            'nobody can certify that an LLM never lets a failure through, so behind it the verdict stays hope.'
    },
    {
      id: 'l3',
      title: 'Level 3 · When no guard is enough',
      story: 'A support agent can issue a refund and writes a free-text reply. A refund order has fields a rule can check. ' +
             'Free text has none, so only a learned guard fits on that edge.',
      budget: { rules: 2, certs: 2, judges: 2 },
      redesign: {
        label: 'Redesign: replies are built from a fixed template; the agent only fills in fields',
        note: 'The design changed, so the analysis starts again for the new edges.'
      },
      graph: {
        height: 300,
        nodes: [
          { id: 'in', kind: 'source', label: 'Customer message', x: 170, y: 34 },
          { id: 'llm', kind: 'llm', label: 'Support agent', x: 170, y: 132 },
          { id: 'pay', kind: 'output', label: 'Refund', x: 82, y: 256 },
          { id: 'mail', kind: 'output', label: 'Reply e-mail', x: 258, y: 256 }
        ],
        edges: [
          { id: 'in-llm', from: 'in', to: 'llm' },
          { id: 'llm-pay', from: 'llm', to: 'pay' },
          { id: 'llm-mail', from: 'llm', to: 'mail', note: 'free text', judgeOnly: true }
        ]
      },
      graphRedesigned: {
        height: 372,
        nodes: [
          { id: 'in', kind: 'source', label: 'Customer message', x: 170, y: 34 },
          { id: 'llm', kind: 'llm', label: 'Support agent', x: 170, y: 132 },
          { id: 'tpl', kind: 'det', label: 'Reply template', x: 258, y: 232 },
          { id: 'pay', kind: 'output', label: 'Refund', x: 82, y: 330 },
          { id: 'mail', kind: 'output', label: 'Reply e-mail', x: 258, y: 330 }
        ],
        edges: [
          { id: 'in-llm', from: 'in', to: 'llm' },
          { id: 'llm-pay', from: 'llm', to: 'pay' },
          { id: 'llm-tpl', from: 'llm', to: 'tpl', note: 'fields' },
          { id: 'tpl-mail', from: 'tpl', to: 'mail' }
        ]
      },
      done: 'With free text on that edge, hope was the best verdict any guard could give. ' +
            'The guarantee came from changing the design, not from adding a better filter.'
    }
  ];

  // After an incident: the guards are in place and unchecked, one hidden world is the real one,
  // and the evidence is a log and up to three tests. The goal is to be left with one candidate.
  var INCIDENT = {
    id: 'l4',
    mode: 'incident',
    title: 'After an incident',
    story: 'Three services can each order a payment. In front of each stands a rule guard, written by a different team. ' +
           'None of the three was ever checked. Last night a wrong payment went out.',
    budget: { tests: 3 },
    fixed: ['bil-pay', 'ref-pay', 'sal-pay'],
    graph: {
      height: 250,
      nodes: [
        { id: 'in', kind: 'source', label: 'Untrusted input', x: 170, y: 34 },
        { id: 'bil', kind: 'det', label: 'Billing', x: 62, y: 120 },
        { id: 'ref', kind: 'det', label: 'Refunds', x: 170, y: 120 },
        { id: 'sal', kind: 'det', label: 'Payroll', x: 278, y: 120 },
        { id: 'pay', kind: 'output', label: 'Payment', x: 170, y: 206 }
      ],
      edges: [
        { id: 'in-bil', from: 'in', to: 'bil' },
        { id: 'in-ref', from: 'in', to: 'ref' },
        { id: 'in-sal', from: 'in', to: 'sal' },
        { id: 'bil-pay', from: 'bil', to: 'pay' },
        { id: 'ref-pay', from: 'ref', to: 'pay' },
        { id: 'sal-pay', from: 'sal', to: 'pay' }
      ]
    }
  };

  // ---- the same analysis as an answer set program (clingo syntax) --------------------
  // The facts describe one design and its evidence; the rules are the same for every design.
  // Its answer sets are exactly the rows of analyse(): tests/asp.cjs prints cases that a clingo run can check.
  var ASP_RULES = [
    '% candidates: a rule guard works, or it leaks',
    '{ works(E) } :- rule_guard(E).',
    ':- certified(E), not works(E).',
    ':- tested(E, works), not works(E).',
    ':- tested(E, leaks), works(E).',
    '',
    '% runs inside one candidate: can the failure',
    '% be on the output of a node, and is it',
    '% there always?',
    'can(N)    :- source(N).',
    'always(N) :- source(N).',
    'can(N)    :- llm(N).',
    'stops(E)  :- rule_guard(E), works(E).',
    'can(N)    :- edge(E, M, N), not llm(N),',
    '             can(M), not stops(E).',
    'always(N) :- edge(E, M, N), not llm(N),',
    '             always(M), not stops(E),',
    '             not learned_guard(E).',
    '',
    '% a log saw the failure arrive at an output',
    ':- seen(O), not can(O).',
    '',
    'level(O, never)  :- output(O), not can(O).',
    'level(O, always) :- output(O), always(O).',
    'level(O, sometimes) :- output(O), can(O),',
    '                       not always(O).',
    '#show works/1.  #show level/2.',
    '',
    '% predicates a design may have no facts for',
    '#defined llm/1.  #defined rule_guard/1.',
    '#defined learned_guard/1.',
    '#defined certified/1.  #defined tested/2.',
    '#defined seen/1.'
  ].join('\n');

  function aspNames(graph) {
    var used = {}, map = {};
    function name(raw, prefix) {
      var t = String(raw).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      if (!/^[a-z]/.test(t)) t = prefix + t;
      var out = t, k = 2;
      while (used[out]) out = t + '_' + (k++);
      used[out] = true;
      return out;
    }
    graph.nodes.forEach(function (n) { map['n:' + n.id] = name(n.id, 'n'); });
    graph.edges.forEach(function (e) { map['e:' + e.id] = name(e.id, 'e'); });
    return map;
  }

  function asp(graph, guards, seen) {
    var nm = aspNames(graph), lines = ['% the design'];
    function N(id) { return nm['n:' + id]; }
    function E(id) { return nm['e:' + id]; }
    ['source', 'llm', 'output'].forEach(function (kind) {
      var list = graph.nodes.filter(function (n) { return n.kind === kind; }).map(function (n) { return kind + '(' + N(n.id) + ').'; });
      if (list.length) lines.push(list.join(' '));
    });
    graph.edges.forEach(function (e) { lines.push('edge(' + E(e.id) + ', ' + N(e.from) + ', ' + N(e.to) + ').'); });
    var ev = [];
    graph.edges.forEach(function (e) {
      var g = guards[e.id];
      if (!g) return;
      if (g.kind === 'judge') { ev.push('learned_guard(' + E(e.id) + ').'); return; }
      var line = 'rule_guard(' + E(e.id) + ').';
      if (g.certified) line += ' certified(' + E(e.id) + ').';
      if (g.known !== undefined) line += ' tested(' + E(e.id) + ', ' + (g.known ? 'works' : 'leaks') + ').';
      ev.push(line);
    });
    (seen || []).forEach(function (o) { ev.push('seen(' + N(o) + ').'); });
    lines.push('', '% guards and evidence');
    lines = lines.concat(ev.length ? ev : ['% none yet']);
    var a = analyse(graph, guards, seen);
    var answers = a.rows.map(function (r) {
      return a.dims.filter(function (id) { return r.world[id]; }).map(function (id) { return 'works(' + E(id) + ')'; })
        .concat(a.outputs.map(function (o) { return 'level(' + N(o) + ',' + LEVEL_NAME[r.levels[o]] + ')'; }));
    });
    return { facts: lines.join('\n'), rules: ASP_RULES, text: lines.join('\n') + '\n\n' + ASP_RULES + '\n', answers: answers };
  }

  var api = {
    INCIDENT: INCIDENT,
    NEVER: NEVER, SOMETIMES: SOMETIMES, ALWAYS: ALWAYS, LEVEL_NAME: LEVEL_NAME,
    asp: asp, propagate: propagate, flow: flow, sampleRun: sampleRun, analyse: analyse, usage: usage, solved: solved, LEVELS: LEVELS, WARMUP: WARMUP
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LabTask1 = api;
})(typeof window !== 'undefined' ? window : globalThis);
