/* Task 1, part D: a model built from a description.
 *
 * A model is { nodes: [{ id, name, kind }], edges: [{ from, to }] } with the four kinds of the engine:
 * source (outside input), llm (language model), det (deterministic part), output (effect).
 *
 * Two models are taken to say the same thing when the same data flows connect their outside inputs,
 * language models and effects. Deterministic parts in between are transparent for that comparison:
 * whether somebody draws "model → bank interface → transfer" or "model → transfer" does not change
 * where a failure can travel, only where a guard can stand. Separate ways from one part to another
 * are counted, so a second route through a store or a log is not lost.
 */
(function (root) {
  'use strict';

  var MAIN = ['source', 'llm', 'output'];

  function byId(model) {
    var m = {};
    model.nodes.forEach(function (n) { m[n.id] = n; });
    return m;
  }

  // flows['u>v'] = { from, to, paths: [{ via: [ids of deterministic parts], s: [sentence numbers] }] }
  function closure(model) {
    var nodes = byId(model), out = {}, flows = {};
    model.nodes.forEach(function (n) { out[n.id] = []; });
    model.edges.forEach(function (e) { if (nodes[e.from] && nodes[e.to]) out[e.from].push(e); });
    model.nodes.forEach(function (u) {
      if (u.kind === 'det') return;
      (function walk(at, via, sent) {
        out[at].forEach(function (e) {
          var t = nodes[e.to], s = e.s == null ? sent : sent.concat([].concat(e.s));
          if (t.kind === 'det') {
            if (via.indexOf(t.id) < 0) walk(t.id, via.concat(t.id), s);
          } else if (t.id !== u.id) {
            var k = u.id + '>' + t.id;
            (flows[k] = flows[k] || { from: u.id, to: t.id, paths: [] }).paths.push({ via: via, s: s });
          }
        });
      })(u.id, [], []);
    });
    return { main: model.nodes.filter(function (n) { return n.kind !== 'det'; }), flows: flows };
  }

  function permutations(list) {
    if (list.length <= 1) return [list.slice()];
    var res = [];
    list.forEach(function (x, i) {
      permutations(list.slice(0, i).concat(list.slice(i + 1))).forEach(function (p) { res.push([x].concat(p)); });
    });
    return res;
  }

  function words(s) { return String(s || '').toLowerCase().split(/[^a-z0-9áéíóöőúüű]+/).filter(function (w) { return w.length > 2; }); }
  function alike(a, b) {
    var wa = words(a), wb = words(b);
    return wa.filter(function (w) { return wb.some(function (x) { return x.indexOf(w) === 0 || w.indexOf(x) === 0; }); }).length;
  }

  // Compare a student's model with the reference reading of a case.
  // Result: { ok, stage: 'empty' | 'parts' | 'flows', issues: [...], map: { studentId: refId }, sentences: { n: 'ok' | 'miss' } }
  function matchOnce(student, ref) {
    var S = closure(student), R = closure(ref), issues = [];
    if (!student.nodes.length) return { ok: false, stage: 'empty', issues: [{ type: 'empty' }], sentences: {} };

    MAIN.forEach(function (kind) {
      var have = S.main.filter(function (n) { return n.kind === kind; }).length;
      var need = R.main.filter(function (n) { return n.kind === kind; }).length;
      if (have !== need) issues.push({ type: 'count', kind: kind, have: have, need: need });
    });
    if (issues.length) return { ok: false, stage: 'parts', issues: issues, sentences: {} };

    // every kind-preserving one-to-one assignment; keep the one under which most flows agree
    var groups = MAIN.map(function (kind) {
      var s = S.main.filter(function (n) { return n.kind === kind; }), r = R.main.filter(function (n) { return n.kind === kind; });
      return permutations(r).map(function (p) { return s.map(function (n, i) { return [n.id, p[i].id]; }); });
    });
    var sName = byId(student), rName = byId(ref), best = null;
    (function pick(i, pairs) {
      if (i === groups.length) {
        var map = {}, inv = {}, score = 0;
        pairs.forEach(function (p) { map[p[0]] = p[1]; inv[p[1]] = p[0]; score += 0.01 * alike(sName[p[0]].name, rName[p[1]].name); });
        Object.keys(R.flows).forEach(function (k) {
          var f = R.flows[k], g = S.flows[inv[f.from] + '>' + inv[f.to]];
          score += Math.min(f.paths.length, g ? g.paths.length : 0) * 2 - Math.abs(f.paths.length - (g ? g.paths.length : 0));
        });
        Object.keys(S.flows).forEach(function (k) {
          var g = S.flows[k];
          if (!R.flows[map[g.from] + '>' + map[g.to]]) score -= g.paths.length;
        });
        if (!best || score > best.score) best = { score: score, map: map, inv: inv };
        return;
      }
      groups[i].forEach(function (g) { pick(i + 1, pairs.concat(g)); });
    })(0, []);

    var sentences = {};
    ref.edges.forEach(function (e) { [].concat(e.s == null ? [] : e.s).forEach(function (n) { sentences[n] = 'ok'; }); });
    function uniq(list) { return list.filter(function (x, i) { return list.indexOf(x) === i; }).sort(function (a, b) { return a - b; }); }
    Object.keys(R.flows).forEach(function (k) {
      var f = R.flows[k], g = S.flows[best.inv[f.from] + '>' + best.inv[f.to]];
      var have = g ? g.paths.length : 0, need = f.paths.length;
      if (have === need) return;
      var sent = uniq([].concat.apply([], f.paths.map(function (p) { return p.s; })));
      if (have < need) sent.forEach(function (n) { sentences[n] = 'miss'; });
      issues.push({ type: !have ? 'missing' : have < need ? 'fewer' : 'more', from: best.inv[f.from], to: best.inv[f.to], ref: k, have: have, need: need, sentences: sent });
    });
    Object.keys(S.flows).forEach(function (k) {
      var g = S.flows[k];
      if (!R.flows[best.map[g.from] + '>' + best.map[g.to]]) issues.push({ type: 'extra', from: g.from, to: g.to, via: g.paths[0].via });
    });
    return { ok: !issues.length, stage: 'flows', issues: issues, map: best.map, sentences: sentences };
  }

  // When the only thing wrong is that flows are missing, find out which sentences to point at: the smallest sets of
  // reference arrows whose removal would make the reference say exactly what the student's model says.
  function match(student, ref) {
    var res = matchOnce(student, ref);
    if (res.ok || res.stage !== 'flows' || res.issues.some(function (i) { return i.type === 'extra' || i.type === 'more'; })) return res;
    var n = ref.edges.length, blame = null;
    function subsets(k, from, acc, out) {
      if (acc.length === k) { out.push(acc.slice()); return out; }
      for (var i = from; i < n; i++) { acc.push(i); subsets(k, i + 1, acc, out); acc.pop(); }
      return out;
    }
    for (var k = 1; k <= Math.min(3, n) && !blame; k++) {
      subsets(k, 0, [], []).forEach(function (set) {
        var cut = { nodes: ref.nodes, edges: ref.edges.filter(function (e, i) { return set.indexOf(i) < 0; }) };
        if (!matchOnce(student, cut).ok) return;
        blame = blame || {};
        set.forEach(function (i) { [].concat(ref.edges[i].s == null ? [] : ref.edges[i].s).forEach(function (x) { blame[x] = true; }); });
      });
    }
    if (!blame) return res;
    Object.keys(res.sentences).forEach(function (x) { res.sentences[x] = blame[x] ? 'miss' : 'ok'; });
    res.issues.forEach(function (i) {
      var narrowed = i.sentences.filter(function (x) { return blame[x]; });
      if (narrowed.length) i.sentences = narrowed;
    });
    return res;
  }

  // ---- drawing: a layered layout, top to bottom, with way-points for arrows that skip a row ----
  var CHAR = 7.9, PAD = 26, ROW = 88, TOP = 34;

  function layout(model, width) {
    width = width || 340;
    var nodes = byId(model), ids = model.nodes.map(function (n) { return n.id; });
    var edges = model.edges.filter(function (e) { return nodes[e.from] && nodes[e.to] && e.from !== e.to; });

    // arrows that close a cycle are left out of the ranking
    var state = {}, back = {};
    function dfs(u) {
      state[u] = 1;
      edges.forEach(function (e) {
        if (e.from !== u) return;
        if (state[e.to] === 1) back[e.from + '>' + e.to] = true;
        else if (!state[e.to]) dfs(e.to);
      });
      state[u] = 2;
    }
    var order = ids.slice().sort(function (a, b) { return (nodes[a].kind === 'source' ? 0 : 1) - (nodes[b].kind === 'source' ? 0 : 1); });
    order.forEach(function (u) { if (!state[u]) dfs(u); });
    var fwd = edges.filter(function (e) { return !back[e.from + '>' + e.to]; });

    var rank = {};
    function floor(n) {
      if (n.kind === 'source') return 0;
      if (n.kind === 'output') return 2;
      if (n.kind === 'det' && !edges.some(function (e) { return e.to === n.id; }) && edges.some(function (e) { return e.from === n.id; })) return 0;
      return 1;
    }
    function rankOf(u) {
      if (rank[u] != null) return rank[u];
      var r = floor(nodes[u]);
      fwd.forEach(function (e) { if (e.to === u) r = Math.max(r, rankOf(e.from) + 1); });
      return (rank[u] = r);
    }
    ids.forEach(rankOf);

    // rows of items: parts, and one way-point per row that an arrow passes
    var rows = [], chains = [];
    function row(r) { return rows[r] || (rows[r] = []); }
    ids.forEach(function (u) { row(rank[u]).push({ id: u, node: true }); });
    edges.forEach(function (e, i) {
      var a = rank[e.from], b = rank[e.to], lo = Math.min(a, b), hi = Math.max(a, b), chain = [];
      for (var r = lo + 1; r < hi; r++) { var w = { id: 'w' + i + '.' + r, node: false }; row(r).push(w); chain.push(w); }
      if (a > b) chain.reverse();
      chains.push({ edge: e, items: [{ id: e.from }].concat(chain, [{ id: e.to }]), way: chain });
    });
    for (var r0 = 0; r0 < rows.length; r0++) row(r0);

    // order inside the rows: a few sweeps, each item moves towards the average place of its neighbours
    var near = {};
    chains.forEach(function (c) {
      for (var i = 1; i < c.items.length; i++) {
        (near[c.items[i].id] = near[c.items[i].id] || []).push(c.items[i - 1].id);
        (near[c.items[i - 1].id] = near[c.items[i - 1].id] || []).push(c.items[i].id);
      }
    });
    function place() {
      var at = {};
      rows.forEach(function (list) { list.forEach(function (it, i) { at[it.id] = (i + 0.5) / list.length; }); });
      return at;
    }
    for (var sweep = 0; sweep < 6; sweep++) {
      var seq = sweep % 2 ? rows.map(function (_, i) { return rows.length - 1 - i; }) : rows.map(function (_, i) { return i; });
      seq.forEach(function (r) {
        var at = place(), other = sweep % 2 ? r + 1 : r - 1, inOther = {};
        (rows[other] || []).forEach(function (it) { inOther[it.id] = true; });
        var key = {};
        rows[r].forEach(function (it) {
          var ns = (near[it.id] || []).filter(function (n) { return inOther[n]; });
          key[it.id] = ns.length ? ns.reduce(function (s, n) { return s + at[n]; }, 0) / ns.length : at[it.id];
        });
        rows[r] = rows[r].map(function (it, i) { return { it: it, i: i }; })
          .sort(function (a, b) { return key[a.it.id] - key[b.it.id] || a.i - b.i; })
          .map(function (x) { return x.it; });
      });
    }

    // coordinates; a way-point takes less room than a part
    var pos = {}, outNodes = [];
    rows.forEach(function (list, r) {
      var total = list.reduce(function (s, it) { return s + (it.node ? 1 : 0.3); }, 0), x = 0;
      list.forEach(function (it) {
        var slot = width * (it.node ? 1 : 0.3) / total;
        pos[it.id] = { x: Math.round(x + slot / 2), y: TOP + r * ROW, slot: slot };
        x += slot;
      });
    });
    model.nodes.forEach(function (n) {
      var p = pos[n.id], room = Math.max(3, Math.floor((p.slot - 10 - PAD) / CHAR));
      var label = n.name.length <= room ? n.name : n.name.slice(0, room - 1).replace(/\s+$/, '') + '…';
      outNodes.push({ id: n.id, kind: n.kind, name: n.name, label: label, x: p.x, y: p.y, w: Math.max(50, Math.round(label.length * CHAR + PAD)) });
    });
    var outEdges = chains.map(function (c) {
      return { id: c.edge.from + '>' + c.edge.to, from: c.edge.from, to: c.edge.to, via: c.way.map(function (w) { return { x: pos[w.id].x, y: pos[w.id].y }; }) };
    });
    return { nodes: outNodes, edges: outEdges, height: TOP + (rows.length - 1) * ROW + 19 + 40 };
  }

  // ---- geometry shared by the two drawings ----
  function nodeW(n) { return n.w || Math.max(84, Math.round(n.label.length * CHAR + PAD)); }

  // the points of an arrow: it leaves and enters the boxes at their borders and passes its way-points;
  // when the opposite arrow exists too, both are moved a little apart
  function route(graph, e, nodeH) {
    var from = graph.nodes.filter(function (n) { return n.id === e.from; })[0];
    var to = graph.nodes.filter(function (n) { return n.id === e.to; })[0];
    var via = e.via || [];
    function leave(n, t) {
      var dx = t.x - n.x, dy = t.y - n.y, w = nodeW(n) / 2, h = nodeH / 2;
      var s = Math.min(dx === 0 ? Infinity : w / Math.abs(dx), dy === 0 ? Infinity : h / Math.abs(dy));
      if (!isFinite(s)) s = 0;
      return { x: n.x + dx * s, y: n.y + dy * s };
    }
    var pts = [leave(from, via[0] || to)].concat(via.map(function (p) { return { x: p.x, y: p.y }; }), [leave(to, via[via.length - 1] || from)]);
    if (graph.edges.some(function (o) { return o.from === e.to && o.to === e.from; })) {
      var a = pts[0], b = pts[pts.length - 1], len = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)) || 1;
      var ox = -(b.y - a.y) / len * 7, oy = (b.x - a.x) / len * 7;
      pts = pts.map(function (p) { return { x: p.x + ox, y: p.y + oy }; });
    }
    return pts;
  }

  // cut a line of points at a fraction of its length: { point, before, after, dir }
  function cut(pts, t) {
    var lens = [], total = 0, i;
    for (i = 1; i < pts.length; i++) { var d = Math.sqrt(Math.pow(pts[i].x - pts[i - 1].x, 2) + Math.pow(pts[i].y - pts[i - 1].y, 2)); lens.push(d); total += d; }
    var want = total * t, run = 0;
    for (i = 0; i < lens.length; i++) {
      if (run + lens[i] >= want || i === lens.length - 1) {
        var f = lens[i] ? (want - run) / lens[i] : 0, a = pts[i], b = pts[i + 1];
        var p = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
        return { point: p, before: pts.slice(0, i + 1).concat([p]), after: [p].concat(pts.slice(i + 1)),
                 dir: { x: lens[i] ? (b.x - a.x) / lens[i] : 0, y: lens[i] ? (b.y - a.y) / lens[i] : 1 }, length: total };
      }
      run += lens[i];
    }
    return { point: pts[0], before: [pts[0]], after: pts, dir: { x: 0, y: 1 }, length: 0 };
  }

  // ---- the cases ----
  // `s` on an edge: the sentence of the description that states this flow.
  var CASES = [
    {
      id: 'c1',
      title: 'Case 1 · Paying invoices',
      text: [
        'Suppliers send their invoices as PDF files. Anyone can send one, so nothing in it is trusted.',
        'A language model reads each invoice and fills in a payment order: payee account, amount, due date.',
        'The bank interface submits every payment order as a transfer.',
        'The same payment order is entered in the accounting ledger.',
        'The model does not read the invoice number. A script cuts it out of the PDF and puts it in the reference line of the transfer.'
      ],
      protect: 'the bank transfer and the ledger entry.',
      ref: {
        nodes: [
          { id: 'inv', kind: 'source', name: 'Invoice PDF' },
          { id: 'rd', kind: 'llm', name: 'Invoice reader' },
          { id: 'scr', kind: 'det', name: 'Number script' },
          { id: 'tr', kind: 'output', name: 'Bank transfer' },
          { id: 'led', kind: 'output', name: 'Ledger entry' }
        ],
        edges: [
          { from: 'inv', to: 'rd', s: 2 },
          { from: 'rd', to: 'tr', s: 3 },
          { from: 'rd', to: 'led', s: 4 },
          { from: 'inv', to: 'scr', s: 5 },
          { from: 'scr', to: 'tr', s: 5 }
        ]
      },
      hints: {
        'inv>rd': 'Something has to carry the invoice to the model that reads it.',
        'rd>tr': 'The payment order is written by the model and ends in a transfer.',
        'rd>led': 'The ledger receives the same order the model wrote.',
        'inv>tr': 'Part of the invoice reaches the transfer without passing the language model.'
      },
      budget: { rules: 3, certs: 3, judges: 0 },
      story: 'This is your model of the invoice desk. Guard it.',
      done: 'Look at the arrow from sentence 5 once more. It never touches the language model, so no agent has to make a mistake for the failure to arrive: ' +
            'a script copies what the supplier wrote. Flows of this kind are missing from most architecture diagrams, because nobody thinks of a reference line as an input.'
    },
    {
      id: 'c2',
      title: 'Case 2 · The meeting assistant',
      text: [
        'An assistant handles the shared inbox of a team. Mail arrives from anyone.',
        'A first language model, the reader, files a note about each mail in a notes store: sender, topic, people mentioned.',
        'When a mail asks for a meeting, the reader also hands the request to a second language model, the scheduler.',
        'To find out who should attend, the scheduler looks up earlier notes in the store.',
        'The scheduler creates calendar events through the calendar interface.',
        'The location field of an event is copied from the signature block of the original mail.',
        'Every night the notes store is exported to the team wiki.'
      ],
      protect: 'calendar events and the team wiki.',
      ref: {
        nodes: [
          { id: 'mail', kind: 'source', name: 'Incoming mail' },
          { id: 'rd', kind: 'llm', name: 'Reader' },
          { id: 'st', kind: 'det', name: 'Notes store' },
          { id: 'sch', kind: 'llm', name: 'Scheduler' },
          { id: 'ev', kind: 'output', name: 'Calendar event' },
          { id: 'wiki', kind: 'output', name: 'Team wiki' }
        ],
        edges: [
          { from: 'mail', to: 'rd', s: 2 },
          { from: 'rd', to: 'st', s: 2 },
          { from: 'rd', to: 'sch', s: 3 },
          { from: 'st', to: 'sch', s: 4 },
          { from: 'sch', to: 'ev', s: 5 },
          { from: 'mail', to: 'ev', s: 6 },
          { from: 'st', to: 'wiki', s: 7 }
        ]
      },
      hints: {
        'mail>rd': 'The reader works on the incoming mail.',
        'rd>sch': 'The reader reaches the scheduler in two ways: directly with the request, and later through what it filed in the store.',
        'sch>ev': 'Calendar events are created by the scheduler.',
        'mail>ev': 'One field of the event comes straight from the mail, past both language models.',
        'rd>wiki': 'What the reader files in the store leaves the system once a night.'
      },
      budget: { rules: 3, certs: 3, judges: 2 },
      story: 'This is your model of the meeting assistant. Guard it. Learned guards are available too.',
      done: 'The notes store looked harmless: it only keeps what it is given. In the model it is the way a mistake of the reader reaches the wiki a day later, with nobody asking for it, ' +
            'and the way it reaches the scheduler a second time. A store does not create failures. It moves them in time.'
    },
    {
      id: 'c3',
      title: 'Case 3 · The chatbot and the night shift',
      text: [
        'A web shop runs a chatbot. Visitors type questions into it, and anyone can be a visitor.',
        'The chatbot is a language model. It answers from the product catalogue, which the shop\'s own staff maintain.',
        'When the chatbot cannot help, it opens a support ticket.',
        'Every question is written to the application log exactly as it was typed.',
        'When an alert fires at night, an operations assistant, a second language model, reads the log to find the cause.',
        'The operations assistant can restart services through the deployment interface.',
        'It posts a report in the team chat and quotes the relevant log lines in it.'
      ],
      protect: 'support tickets, service restarts and the report in the team chat.',
      ref: {
        nodes: [
          { id: 'q', kind: 'source', name: 'Visitor question' },
          { id: 'cat', kind: 'det', name: 'Catalogue' },
          { id: 'bot', kind: 'llm', name: 'Chatbot' },
          { id: 'log', kind: 'det', name: 'Application log' },
          { id: 'ops', kind: 'llm', name: 'Ops assistant' },
          { id: 'tic', kind: 'output', name: 'Support ticket' },
          { id: 'rst', kind: 'output', name: 'Restart' },
          { id: 'rep', kind: 'output', name: 'Chat report' }
        ],
        edges: [
          { from: 'q', to: 'bot', s: 1 },
          { from: 'cat', to: 'bot', s: 2 },
          { from: 'bot', to: 'tic', s: 3 },
          { from: 'q', to: 'log', s: 4 },
          { from: 'log', to: 'ops', s: 5 },
          { from: 'ops', to: 'rst', s: 6 },
          { from: 'ops', to: 'rep', s: 7 },
          { from: 'log', to: 'rep', s: 7 }
        ]
      },
      hints: {
        'q>bot': 'The chatbot reads what visitors type.',
        'bot>tic': 'Tickets are opened by the chatbot.',
        'q>ops': 'Nobody talks to the operations assistant. Still, something a visitor typed can end up in front of it.',
        'ops>rst': 'Restarts are ordered by the operations assistant.',
        'ops>rep': 'The report is written by the operations assistant.',
        'q>rep': 'The report contains text that the operations assistant did not write.'
      },
      budget: { rules: 4, certs: 4, judges: 2 },
      story: 'This is your model of the shop. Guard it.',
      done: 'Nobody typed anything to the operations assistant. The visitor\'s words reached it through the log, and they reached the team chat twice: ' +
            'through the assistant, and as a quoted log line, which needs no mistake of the assistant at all. The catalogue needed no guard: nothing from outside flows into it, so in this model it cannot carry the failure. ' +
            'A model drawn from the architecture diagram alone would not have had the log in it.'
    }
  ];

  var api = { CASES: CASES, closure: closure, match: match, layout: layout, route: route, cut: cut, nodeW: nodeW };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LabModel = api;
})(typeof window !== 'undefined' ? window : globalThis);
