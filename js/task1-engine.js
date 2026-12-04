/* Task 1 engine: a miniature of design-time error propagation analysis.
 *
 * Two kinds of uncertainty are kept apart:
 *   - within one candidate system, runs differ: the failure can be at a point, or it cannot;
 *   - we do not know which candidate we have: a guard nobody has checked either works or leaks.
 * The answer for an output is a statement over all candidates the evidence leaves:
 *   the failure cannot reach it if it cannot in any of them, and can reach it otherwise.
 */
(function (root) {
  'use strict';

  var NEVER = 0, CAN = 1;
  var LEVEL_NAME = ['cannot reach', 'can reach'];
  var LABEL = { cannot: 'cannot reach', can: 'can reach', conflict: 'conflict' };

  // guards: { edgeId: { kind: 'rule' | 'judge', certified: boolean, known: true | false | undefined } }
  //   certified: somebody proved that it works. known: a test showed that it works (true) or leaks (false).
  // world:  { edgeId: true (works) | false (leaks) } for every rule guard
  // seen:   ids of outputs at which a log shows that the failure arrived

  function works(g, world, id) { return g.certified || (g.known !== undefined ? g.known : !!world[id]); }

  function edgeLevel(edge, guards, world, out) {
    var lvl = out[edge.from];
    var g = guards[edge.id];
    if (!g) return lvl;
    if (g.kind === 'judge') return lvl;                        // a learned guard can miss: the failure can still pass
    return works(g, world, edge.id) ? NEVER : lvl;             // a working rule blocks, a leaking rule passes everything
  }

  // Failure level on the output of every node, in one candidate.
  function propagate(graph, guards, world) {
    var out = {};
    graph.nodes.forEach(function (n) {
      out[n.id] = n.kind === 'source' || n.kind === 'llm' ? CAN : NEVER;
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
    return levels.every(function (l) { return l === NEVER; }) ? 'cannot' : 'can';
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
    return a.outputs.every(function (o) { return a.verdicts[o] === 'cannot'; });
  }

  // ---- levels ---------------------------------------------------------------
  // Coordinates are node centres in a 340-wide drawing; the flow runs top to bottom.

  // Part 4 (evidence): the smallest model, with a guard nobody has checked, played with three prompts
  var WARMUP = {
    id: 'l0',
    tab: 'One guard',
    title: 'One guard, two candidates',
    story: 'The first system of this section again: a message from outside, a parser, a payment. This time nobody has checked the guard you place.',
    guide: [
      'Read the answer under Payment and the single row of the table below.',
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
    done: 'Placing the guard was not enough. It gave two candidates, one in which the guard works and one in which it leaks, ' +
          'and in the second the failure still reached the payment. The certificate did what the father\'s sentence did: it removed a world. ' +
          'In the one candidate that is left, the failure cannot reach the payment.'
  };

  var LEVELS = [
    {
      id: 'l1', sure: true, tab: 'One agent',
      title: 'One agent, two outputs',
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
      done: 'Two guards after the decision. A guard on the input edge, the classical place, would not have changed ' +
            'anything: the agent is taken at its worst case, so it can produce a wrong output whatever it receives.'
    },
    {
      id: 'l2', sure: true, tab: 'Two agents',
      title: 'Two agents, three outputs',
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
            'nobody can certify that an LLM never lets a failure through, so behind it the failure can still reach the output.'
    },
    {
      id: 'l3', sure: true, tab: 'Free text',
      title: 'When no guard is enough',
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
      done: 'With free text on that edge, no guard could keep the failure from the reply: only a learned guard fits there, and a learned guard can miss. ' +
            'The answer came from changing the design, not from adding a better filter.'
    }
  ];

  // After an incident: the guards are in place and unchecked, one hidden world is the real one,
  // and the evidence is a log and up to three tests. The goal is to be left with one candidate.
  var INCIDENT = {
    id: 'l4',
    tab: 'Incident',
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
    '% be on the output of a node?',
    'can(N)   :- source(N).',
    'can(N)   :- llm(N).',
    'stops(E) :- rule_guard(E), works(E).',
    'can(N)   :- edge(E, M, N), not llm(N),',
    '            can(M), not stops(E).',
    '% a learned guard can miss, so it stops',
    '% nothing for certain: no rule mentions it',
    '',
    '% a log saw the failure arrive at an output',
    ':- seen(O), not can(O).',
    '',
    'reach(O) :- output(O), can(O).',
    '#show works/1.  #show reach/1.',
    '',
    '% predicates a design may have no facts for',
    '#defined llm/1.  #defined rule_guard/1.',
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
        .concat(a.outputs.filter(function (o) { return r.levels[o] !== NEVER; }).map(function (o) { return 'reach(' + N(o) + ')'; }));
    });
    return { facts: lines.join('\n'), rules: ASP_RULES, text: lines.join('\n') + '\n\n' + ASP_RULES + '\n', answers: answers };
  }

  // Part 1 (classical systems): no language model, and every guard is taken to work
  var CLASSIC = [
    {
      id: 'c1', sure: true, tab: 'One path',
      title: 'One path',
      story: 'A message from outside goes through a parser straight into a payment. Nothing stands in the way.',
      guide: [
        'Read the answer under Payment.',
        'Tap an edge, then place a guard on it.'
      ],
      budget: { rules: 1, certs: 0, judges: 0 },
      graph: WARMUP.graph,
      done: 'One path, and a guard on it. Either of the two edges would do: the parser only passes on what it gets.'
    },
    {
      id: 'c2', sure: true, tab: 'A web shop',
      title: 'A web shop: two outputs, three paths',
      story: 'A shop with no AI in it. An order goes from the form to the order service, and from there to billing and to the warehouse. ' +
             'The coupon code on the form is handed to billing directly. You have two guards.',
      budget: { rules: 2, certs: 0, judges: 0 },
      graph: {
        height: 350,
        nodes: [
          { id: 'in', kind: 'source', label: 'Order form', x: 170, y: 34 },
          { id: 'svc', kind: 'det', label: 'Order service', x: 92, y: 126 },
          { id: 'wh', kind: 'det', label: 'Warehouse', x: 70, y: 216 },
          { id: 'bil', kind: 'det', label: 'Billing', x: 240, y: 216 },
          { id: 'ship', kind: 'output', label: 'Shipment', x: 70, y: 306 },
          { id: 'pay', kind: 'output', label: 'Payment', x: 240, y: 306 }
        ],
        edges: [
          { id: 'in-svc', from: 'in', to: 'svc' },
          { id: 'svc-wh', from: 'svc', to: 'wh' },
          { id: 'svc-bil', from: 'svc', to: 'bil' },
          { id: 'in-bil', from: 'in', to: 'bil', note: 'coupon' },
          { id: 'wh-ship', from: 'wh', to: 'ship' },
          { id: 'bil-pay', from: 'bil', to: 'pay' }
        ]
      },
      done: 'Every path from the form to an output has a guard on it. Checking what comes in, at the entry, is the classical answer: ' +
            'the parts behind a guard only pass on what they get, so one guard there covers everything behind it. Keep that in mind for the next part.'
    }
  ];

  // Part 4 (evidence): the agent of part 2 once more, with guards that nobody has checked
  var TWO_GUARDS = {
    id: 'e2', tab: 'Two guards',
    title: 'Two guards, four candidates',
    story: 'The agent of part 2 again: it can order a payment and answer by e-mail. Nobody has checked the guards you place, ' +
           'so each of them works or leaks.',
    budget: { rules: 2, certs: 2, judges: 0 },
    graph: LEVELS[0].graph,
    done: 'Two unchecked guards gave four candidates, and only one of them keeps the failure from both outputs. Two certificates removed the other three.'
  };
  var EVIDENCE = [WARMUP, TWO_GUARDS, INCIDENT];

  var api = {
    CLASSIC: CLASSIC, EVIDENCE: EVIDENCE,
    INCIDENT: INCIDENT,
    NEVER: NEVER, CAN: CAN, LEVEL_NAME: LEVEL_NAME, LABEL: LABEL,
    asp: asp, propagate: propagate, flow: flow, sampleRun: sampleRun, analyse: analyse, usage: usage, solved: solved, LEVELS: LEVELS, WARMUP: WARMUP
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LabTask1 = api;
})(typeof window !== 'undefined' ? window : globalThis);
