/* Task 1 page, parts B and C: draw the model, show the failure flowing in one candidate, let the player
   place and certify guards (or, after an incident, read a log and test guards), draw the candidates as
   worlds, and sample concrete runs. */
(function () {
  'use strict';
  var T = window.LabTask1, M = window.LabModel, Lab = window.Lab, $ = Lab.$;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var NODE_H = 38, WIDTH = 340;
  var DASH = ['', '7 5', '2 5'];
  var RUNS = 20;

  var solvedLevels = Lab.load('t1.solved', {});
  var per = {};                       // per-level working state
  var selected = null, rate = 0.1;
  // the levels of the three blocks of the arc that have given models; a model built in the block "model" is a level too
  var SETS = { classic: T.CLASSIC, llm: T.LEVELS, evidence: T.EVIDENCE };
  var AFTER = { classic: ['llm', 'Next: a language model joins'], llm: ['children', 'Next: muddy children'], evidence: ['model', 'Next: build the system yourself'] };
  var block = 'classic', at = { classic: 0, llm: 0, evidence: 0 };
  var curLevel = T.CLASSIC[0];

  function L() { return curLevel; }
  function sure() { return !!L().sure; }
  function incident() { return L().mode === 'incident'; }
  function newHidden(lvl) {
    var mask = 1 + Math.floor(Math.random() * 7), h = {};      // at least one guard leaks
    lvl.fixed.forEach(function (id, i) { h[id] = !(mask & (1 << i)); });
    return h;
  }
  function freshState(lvl) {
    var s = { guards: {}, redesigned: false, seen: [], tests: 0, view: null };
    if (lvl.mode === 'incident') {
      lvl.fixed.forEach(function (id) { s.guards[id] = { kind: 'rule', certified: false }; });
      s.hidden = newHidden(lvl);
    }
    return s;
  }
  function st() {
    if (!per[L().id]) per[L().id] = freshState(L());
    return per[L().id];
  }
  function graph() { return st().redesigned && L().graphRedesigned ? L().graphRedesigned : L().graph; }
  function node(id) { return graph().nodes.filter(function (n) { return n.id === id; })[0]; }
  function edge(id) { return graph().edges.filter(function (e) { return e.id === id; })[0]; }
  function nm(n) { return n.name || n.label; }               // a built model keeps the full name next to a shortened label
  function edgeName(e) { return nm(node(e.from)) + ' → ' + nm(node(e.to)); }
  var nodeW = M.nodeW;
  function poly(cls, pts) {
    return svg('polyline', { 'class': cls, points: pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ') });
  }
  function analysis() { return T.analyse(graph(), st().guards, st().seen); }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function svg(tag, attrs, text) {
    var n = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }

  // the candidate whose runs the drawing shows: the one the player picked, while the evidence still allows it
  function viewed(a) {
    var s = st(), hit = a.rows.filter(function (r) { return r.mask === s.view; })[0];
    if (!hit) { hit = a.rows[0]; s.view = hit ? hit.mask : null; }
    return hit;
  }

  // ------------------------------------------------------------------ the model, with the failure flowing in one candidate
  // a dot that keeps travelling along a wire; all dots share the clock of the drawing, so wires further down run later
  function packet(grp, pts) {
    if (!Lab.motion || Lab.motion.calm) return;
    var len = 0, i;
    for (i = 1; i < pts.length; i++) len += Math.sqrt(Math.pow(pts[i].x - pts[i - 1].x, 2) + Math.pow(pts[i].y - pts[i - 1].y, 2));
    if (len < 10) return;
    var d = 'M' + pts.map(function (q) { return q.x.toFixed(1) + ' ' + q.y.toFixed(1); }).join(' L');
    var dot = svg('circle', { 'class': 'pkt', r: 4.2 });
    dot.appendChild(svg('animateMotion', { dur: Math.max(0.7, len / 62).toFixed(2) + 's', repeatCount: 'indefinite', path: d, begin: (pts[0].y / 260 - 20).toFixed(2) + 's' }));
    grp.appendChild(dot);
  }

  function draw(a) {
    var g = graph(), root = $('t1-svg'), row = viewed(a);
    var fl = T.flow(g, st().guards, row ? row.world : {});
    clear(root);
    var height = Math.max.apply(null, g.nodes.map(function (n) { return n.y; })) + NODE_H / 2 + 36;
    root.setAttribute('viewBox', '0 0 ' + WIDTH + ' ' + height);

    g.edges.forEach(function (e) {
      var pts = M.route(g, e, NODE_H), p2 = pts[pts.length - 1], p0 = pts[pts.length - 2];
      var ldx = p2.x - p0.x, ldy = p2.y - p0.y, llen = Math.sqrt(ldx * ldx + ldy * ldy) || 1;
      var ux = ldx / llen, uy = ldy / llen;
      var guard = st().guards[e.id], f = fl.edges[e.id];
      var state = !guard ? 'no guard' : guard.kind === 'judge' ? 'learned guard' :
        guard.certified ? 'rule guard, certified' : guard.known === true ? 'rule guard, tested: works' :
        guard.known === false ? 'rule guard, tested: leaks' : 'rule guard, unchecked';
      var grp = svg('g', { 'class': 'edge' + (selected === e.id ? ' sel' : ''), tabindex: 0, role: 'button', 'aria-label': 'Edge ' + edgeName(e) + ', ' + state, 'aria-pressed': selected === e.id });
      var line = pts.slice(0, -1).concat([{ x: p2.x - ux * 7, y: p2.y - uy * 7 }]);   // stops short of the arrow head
      var mid = M.cut(line, 0.5), mx = mid.point.x, my = mid.point.y;
      grp.appendChild(poly('halo', line));
      if (guard) {
        grp.appendChild(poly('wire lv' + f.pre, mid.before));
        grp.appendChild(poly('wire lv' + f.post, mid.after));
      } else {
        grp.appendChild(poly('wire lv' + f.post, line));
      }
      // a failure on its way: along the whole wire if it passes, up to the guard if the guard stops it
      var stopped = guard && f.pre === T.CAN && f.post === T.NEVER;
      if (f.post === T.CAN) packet(grp, line);
      else if (stopped) packet(grp, mid.before);
      var bx = p2.x - ux * 9, by = p2.y - uy * 9;
      grp.appendChild(svg('polygon', { 'class': 'arrow lv' + f.post, points: [p2.x, p2.y, bx - uy * 4.5, by + ux * 4.5, bx + uy * 4.5, by - ux * 4.5].join(' ') }));
      if (e.note) {
        // beside the wire, a third of the way along, on the side away from the middle of the drawing
        var q = M.cut(line, 0.3), qx = q.point.x, qy = q.point.y, vx = q.dir.x, vy = q.dir.y;
        var side = Math.abs(vy) < 0.2 ? (vx > 0 ? -1 : 1) : ((qx >= WIDTH / 2) === (-vy > 0) ? 1 : -1);
        var nx = qx - vy * 11 * side, ny = qy + vx * 11 * side;
        grp.appendChild(svg('text', { 'class': 'enote', x: nx, y: ny, 'text-anchor': nx > qx + 1 ? 'start' : nx < qx - 1 ? 'end' : 'middle', 'dominant-baseline': 'central' }, e.note));
      }
      if (guard) {
        var cls, glyph;
        if (guard.kind === 'judge') { cls = 'judge'; glyph = '~'; }
        else if (guard.certified || guard.known === true) { cls = 'cert'; glyph = '✓'; }
        else if (guard.known === false) { cls = 'leak'; glyph = '✗'; }
        else { cls = 'open ' + (row && row.world[e.id] ? 'w' : 'l'); glyph = '?'; }
        var mark = svg('g', { 'class': 'gmark ' + cls + (stopped ? ' stops' : '') });
        mark.appendChild(svg('circle', { cx: mx, cy: my, r: 11 }));
        mark.appendChild(svg('text', { x: mx, y: my + 0.5 }, glyph));
        grp.appendChild(mark);
      }
      grp.appendChild(poly('hit', pts));
      function pick() { selected = e.id; feedback(''); render(); }
      grp.addEventListener('click', pick);
      grp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } });
      root.appendChild(grp);
    });

    g.nodes.forEach(function (n) {
      var w = nodeW(n), grp = svg('g', { 'class': 'node ' + n.kind + (n.kind === 'output' && fl.nodes[n.id] === T.CAN ? ' reached' : '') });
      grp.appendChild(svg('rect', { x: n.x - w / 2, y: n.y - NODE_H / 2, width: w, height: NODE_H, rx: 5 }));
      grp.appendChild(svg('text', { x: n.x, y: n.y + 0.5 }, n.label));
      if (n.name && n.name !== n.label) grp.appendChild(svg('title', {}, n.name));
      if (n.kind === 'output') {
        var v = a.verdicts[n.id], chip = svg('g', { 'class': 'vchip ' + v });
        chip.appendChild(svg('rect', { x: n.x - 42, y: n.y + NODE_H / 2 + 6, width: 84, height: 21, rx: 10 }));
        chip.appendChild(svg('text', { x: n.x, y: n.y + NODE_H / 2 + 17 }, T.LABEL[v]));
        grp.appendChild(chip);
      }
      root.appendChild(grp);
    });
  }

  // ------------------------------------------------------------------ the candidates as worlds: one corner per combination of rule guards
  function worldPos(mask, d) {
    var b0 = mask & 1, b1 = (mask >> 1) & 1, b2 = (mask >> 2) & 1;
    if (d === 0) return { x: 170, y: 30 };
    if (d === 1) return { x: 100 + b0 * 140, y: 30 };
    if (d === 2) return { x: 100 + b0 * 140, y: 106 - b1 * 76 };
    return { x: 52 + b0 * 150 + b2 * 66, y: 222 - b1 * 122 - b2 * 52 };
  }
  function drawWorlds(a) {
    var root = $('t1-worlds'), d = a.dims.length, row = viewed(a);
    clear(root);
    root.setAttribute('viewBox', '0 0 340 ' + [70, 70, 146, 262][Math.min(d, 3)]);
    var live = {};
    a.all.forEach(function (w) { live[w.mask] = w.alive; });
    for (var i = 0; i < d; i++) a.all.forEach(function (w) {
      var v = w.mask ^ (1 << i);
      if (v < w.mask || !live[w.mask] || !live[v]) return;
      var p = worldPos(w.mask, d), q = worldPos(v, d);
      root.appendChild(svg('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, 'class': 'wedge', 'stroke-dasharray': DASH[i] }));
    });
    a.all.forEach(function (w) {
      var p = worldPos(w.mask, d), wid = Math.max(46, 26 + 18 * d), shown = row && row.mask === w.mask;
      var words = a.dims.map(function (id) { return edgeName(edge(id)) + (w.world[id] ? ' works' : ' leaks'); });
      var attrs = { 'class': 'world' + (w.alive ? '' : ' gone') + (shown ? ' actual' : '') };
      if (w.alive) { attrs.tabindex = 0; attrs.role = 'button'; attrs['aria-pressed'] = String(!!shown); attrs['aria-label'] = (words.join(', ') || 'The only candidate') + '. Show this candidate.'; }
      var g = svg('g', attrs);
      g.appendChild(svg('rect', { x: p.x - wid / 2, y: p.y - 13, width: wid, height: 26, rx: 13 }));
      if (!d) g.appendChild(svg('text', { x: p.x, y: p.y + 0.5, 'class': 'one' }, '1'));
      a.dims.forEach(function (id, k) {
        g.appendChild(svg('circle', { cx: p.x - (d - 1) * 9 + k * 18, cy: p.y, r: 6, 'class': w.world[id] ? 'c' : 'm' }));
      });
      if (shown) g.appendChild(svg('text', { x: p.x, y: p.y + 27, 'class': 'tag' }, 'shown'));
      g.appendChild(svg('title', {}, (words.join(', ') || 'No rule guard placed') + (w.alive ? '' : ' (ruled out)')));
      if (w.alive) {
        var pick = function () { st().view = w.mask; clearSample(); render(); };
        g.addEventListener('click', pick);
        g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } });
      }
      root.appendChild(g);
    });

    var key = $('t1-worlds-key');
    clear(key);
    if (!d) key.appendChild(Lab.el('span', { text: 'No rule guard is placed, so there is one world.' }));
    else {
      key.appendChild(Lab.el('span', { text: 'One dot per rule guard, filled when it leaks:' }));
      a.dims.forEach(function (id, k) {
        var line = svg('svg', { 'class': 'key', viewBox: '0 0 34 8', 'aria-hidden': 'true' });
        line.appendChild(svg('line', { x1: 1, y1: 4, x2: 33, y2: 4, 'stroke-dasharray': DASH[k] }));
        key.appendChild(Lab.el('span', {}, [line, ' ' + (k + 1) + '. ' + edgeName(edge(id))]));
      });
    }
    $('t1-worlds-left').textContent = a.rows.length + ' of ' + a.all.length + (a.all.length === 1 ? ' world' : ' worlds') + ' left.' +
      (a.rows.length > 1 ? ' Tap a world to see the failure travel in it.' : '');
  }

  function table(a) {
    var t = $('t1-table'), row = viewed(a);
    clear(t);
    var head = Lab.el('tr', {}, [Lab.el('th', { text: 'Candidate' })].concat(a.outputs.map(function (o) { return Lab.el('th', { text: nm(node(o)) }); })));
    t.appendChild(Lab.el('thead', {}, [head]));
    var body = Lab.el('tbody');
    a.rows.forEach(function (r) {
      var what;
      if (!a.dims.length) what = ['No rule guard placed: one candidate.'];
      else what = a.dims.map(function (id, k) {
        var g = st().guards[id];
        return 'Guard ' + (k + 1) + ' ' + (r.world[id] ? 'works' : 'leaks') + (g.certified ? ' (certified)' : g.known !== undefined ? ' (tested)' : '');
      });
      var cell = Lab.el('td');
      what.forEach(function (line, i) { if (i) cell.appendChild(document.createElement('br')); cell.appendChild(document.createTextNode(line)); });
      body.appendChild(Lab.el('tr', { 'class': row && row.mask === r.mask ? 'viewed' : '' }, [cell].concat(a.outputs.map(function (o) {
        return Lab.el('td', { 'class': r.levels[o] === T.NEVER ? 'never' : 'always', text: r.levels[o] === T.NEVER ? 'cannot' : 'can' });
      }))));
    });
    body.appendChild(Lab.el('tr', { 'class': 'verdict' }, [Lab.el('td', { text: 'Answer' })].concat(a.outputs.map(function (o) {
      return Lab.el('td', {}, [Lab.el('span', { 'class': 'chip ' + a.verdicts[o], text: a.verdicts[o] })]);
    }))));
    t.appendChild(body);
  }

  // ------------------------------------------------------------------ testing: concrete runs of the shown candidate
  function clearSample() { clear($('t1-sample-out')); }
  function sample() {
    var a = analysis(), row = viewed(a), out = $('t1-sample-out');
    clear(out);
    if (!row) return null;
    var hits = {}, strips = {};
    a.outputs.forEach(function (o) { hits[o] = 0; strips[o] = []; });
    for (var i = 0; i < RUNS; i++) {
      var bad = T.sampleRun(graph(), st().guards, row.world, rate, Math.random);
      a.outputs.forEach(function (o) { if (bad[o]) hits[o]++; strips[o].push(!!bad[o]); });
    }
    a.outputs.forEach(function (o) {
      var lvl = row.levels[o], k = hits[o], say;
      if (lvl === T.NEVER) say = 'The analysis says the failure cannot reach this output: the count stays at 0 however long you test.';
      else if (k === 0) say = 'Twenty clean runs, and the analysis still says the failure can reach this output. The runs did not happen to hit it. No number of clean runs shows that a failure cannot arrive.';
      else if (k === RUNS) say = 'Every run shows it.';
      else say = 'The test found it. A test can show that a failure can arrive. It cannot show that it cannot.';
      var strip = Lab.el('span', { 'class': 'runs', 'aria-hidden': 'true' });
      strips[o].forEach(function (b, k) { strip.appendChild(Lab.el('i', { 'class': b ? 'hit' : '', style: 'animation-delay:' + (k * 45) + 'ms' })); });
      out.appendChild(Lab.el('div', { 'class': 'sample' }, [
        Lab.el('b', { text: nm(node(o)) + ': the failure arrived in ' + k + ' of ' + RUNS + ' runs.' }), strip, Lab.el('span', { 'class': 'small', text: say })
      ]));
    });
    return hits;
  }
  $('t1-sample').addEventListener('click', sample);
  document.querySelectorAll('#t1-rate button').forEach(function (b) {
    b.addEventListener('click', function () {
      rate = Number(b.getAttribute('data-rate'));
      document.querySelectorAll('#t1-rate button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      clearSample();
    });
  });

  function feedback(text) { $('t1-feedback').textContent = text; }

  // ------------------------------------------------------------------ the same analysis as a logic program
  var aspText = '';
  function drawAsp(a) {
    var prog = T.asp(graph(), st().guards, st().seen);
    aspText = prog.text;
    $('t1-asp-facts').textContent = prog.facts;
    $('t1-asp-rules').textContent = prog.rules;
    var n = prog.answers.length;
    $('t1-asp-count').textContent = n + (n === 1 ? ' answer set: the one world' : ' answer sets: the ' + n + ' worlds') + ' left of ' + a.all.length + '.';
    var list = $('t1-asp-answers');
    clear(list);
    prog.answers.slice(0, 8).forEach(function (atoms) { list.appendChild(Lab.el('li', { text: atoms.join(' ') })); });
    if (n > 8) list.appendChild(Lab.el('li', { 'class': 'small', text: 'and ' + (n - 8) + ' more.' }));
    $('t1-asp-state').textContent = '';
  }
  $('t1-asp-copy').addEventListener('click', function () { Lab.copy(aspText, $('t1-asp-state')); });

  // ------------------------------------------------------------------ everything on the screen
  function render() {
    var lvl = L(), b = lvl.budget, u = T.usage(st().guards), inc = incident();
    $('t1-title').textContent = lvl.title;
    $('t1-story').textContent = lvl.story;
    var guide = $('t1-guide');
    clear(guide);
    guide.hidden = !lvl.guide;
    (lvl.guide || []).forEach(function (g) { guide.appendChild(Lab.el('li', { text: g })); });
    $('t1-redesign-row').hidden = !lvl.redesign;
    if (lvl.redesign) { $('t1-redesign-label').textContent = lvl.redesign.label; $('t1-redesign').checked = st().redesigned; }
    var certain = sure();
    $('t1-rule').hidden = inc; $('t1-cert').hidden = inc || certain; $('t1-remove').hidden = inc;
    $('t1-rule').textContent = certain && !b.judges ? 'Place guard' : 'Place rule guard';
    $('t1-shown-note').hidden = certain;
    var marks = $('t1-marks');
    clear(marks);
    (certain ? [['✓', 'rule guard']] : [['?', 'rule guard, unchecked'], ['✓', 'rule guard, known to work'], ['✗', 'rule guard, known to leak']])
      .concat(b.judges ? [['~', 'learned guard']] : []).forEach(function (m, i) {
        if (!i) marks.appendChild(Lab.el('span', { text: 'Marks on an edge:' }));
        marks.appendChild(Lab.el('span', {}, [Lab.el('b', { text: m[0] }), ' ' + m[1]]));
      });
    $('t1-judge').hidden = inc || !b.judges;
    $('t1-log').hidden = !inc; $('t1-test').hidden = !inc;
    $('t1-goal').textContent = inc ? 'find out which guards leak. One candidate must be left.' : 'the failure ';
    $('t1-goal-chip').hidden = inc;
    $('t1-goal-tail').hidden = inc;

    var parts;
    if (inc) parts = ['Tests ', Lab.el('b', { text: st().tests + ' of ' + b.tests }), '   Incident log ', Lab.el('b', { text: st().seen.length ? 'read' : 'not read' })];
    else {
      parts = [certain && !b.judges ? 'Guards ' : 'Rule guards ', Lab.el('b', { text: u.rules + ' of ' + b.rules })];
      if (!certain) parts.push('   Certificates ', Lab.el('b', { text: u.certs + ' of ' + b.certs }));
      if (b.judges) parts.push('   Learned guards ', Lab.el('b', { text: u.judges + ' of ' + b.judges }));
    }
    var bud = $('t1-budget');
    clear(bud);
    parts.forEach(function (p) { bud.appendChild(typeof p === 'string' ? document.createTextNode(p) : p); });

    if (selected && !edge(selected)) selected = null;
    var a = analysis();
    draw(a);
    drawWorlds(a);
    table(a);
    drawAsp(a);

    var sel = selected && edge(selected), g = sel && st().guards[selected];
    $('t1-selected').textContent = !sel ? 'Tap an edge to select it.' :
      'Selected: ' + edgeName(sel) + (sel.judgeOnly ? ' (free text: only a learned guard fits)' : '') +
      (!g ? '. No guard on it.' : g.kind === 'judge' ? '. Learned guard.' : g.certified ? (certain ? '. A guard is on it.' : '. Rule guard, certified.') :
        g.known === true ? '. Rule guard, tested: it works.' : g.known === false ? '. Rule guard, tested: it leaks.' : '. Rule guard, unchecked.');

    var done = inc ? a.rows.length === 1 : a.outputs.every(function (o) { return a.verdicts[o] === 'cannot'; });
    var box = $('t1-done');
    box.hidden = !done;
    if (done) {
      clear(box);
      if (inc) incidentDone(box, a);
      else {
        box.appendChild(document.createTextNode('The failure cannot reach any output.'));
        box.appendChild(Lab.el('p', { text: lvl.done }));
      }
      if (lvl.custom) {
        box.appendChild(Lab.el('p', { 'class': 'small', text: 'Rule guards used: ' + u.rules + '. A deterministic part that several flows pass is a place where one guard covers them all: how you draw the model decides where a guard can stand.' }));
        if (lvl.next) box.appendChild(Lab.el('p', {}, [Lab.el('button', { type: 'button', 'class': 'primary', text: lvl.nextLabel, onclick: lvl.next })]));
      } else {
        var set = SETS[block] || [], k = set.indexOf(lvl);
        if (block === 'llm') box.appendChild(Lab.el('p', { 'class': 'small', text: 'The panel "Why not just test it?" further down runs this design twenty times, as a test would.' }));
        if (k >= 0 && k < set.length - 1) box.appendChild(Lab.el('p', {}, [Lab.el('button', { type: 'button', 'class': 'primary', text: 'Next: ' + set[k + 1].tab.toLowerCase(), onclick: function () { go(k + 1); toTabs(); } })]));
        else if (AFTER[block]) box.appendChild(Lab.el('p', {}, [Lab.el('button', { type: 'button', 'class': 'primary', text: AFTER[block][1], onclick: function () { Lab.arc.go('design', AFTER[block][0], true); } })]));
      }
      if (!solvedLevels[lvl.id]) {
        solvedLevels[lvl.id] = true;
        Lab.save('t1.solved', solvedLevels);
        if (lvl.custom && lvl.onSolved) lvl.onSolved();
      }
    }
  }

  function incidentDone(box, a) {
    var w = a.rows[0].world, leaks = a.dims.filter(function (id) { return !w[id]; }).map(function (id) { return edgeName(edge(id)); });
    var untested = a.open.map(function (id) { return edgeName(edge(id)); });
    box.appendChild(document.createTextNode('One candidate is left.'));
    box.appendChild(Lab.el('p', { text: 'Leaking: the guard' + (leaks.length > 1 ? 's' : '') + ' on ' + leaks.join(' and on ') + '. Tests used: ' + st().tests + '.' }));
    if (untested.length) {
      box.appendChild(Lab.el('p', { text: 'You never tested the guard on ' + untested.join(' or on ') + ', and you know its state all the same: every world that says otherwise is gone. This is the muddy child\'s argument. Somebody is muddy, the others are clean, so it is me.' }));
    } else {
      box.appendChild(Lab.el('p', { text: 'Here every guard had to be tested. When two tested guards turn out to work, the log alone settles the third.' }));
    }
    box.appendChild(Lab.el('p', {}, [Lab.el('button', { type: 'button', text: 'Another incident', onclick: function () { per[L().id] = null; selected = null; feedback(''); clearSample(); render(); } }),
      ' ', Lab.el('button', { type: 'button', 'class': 'primary', text: 'Next: build the system yourself', onclick: function () { Lab.arc.go('design', 'model', true); } })]));
  }

  function describe(before, after) {
    var out = [];
    Object.keys(after).forEach(function (o) {
      if (before[o] !== after[o]) out.push(nm(node(o)) + ': ' + T.LABEL[before[o]] + ' → ' + T.LABEL[after[o]]);
    });
    return out;
  }

  function act(kind) {
    var lvl = L(), b = lvl.budget, guards = st().guards, u = T.usage(guards);
    if (incident()) return;
    if (!selected) { feedback('Select an edge in the drawing first.'); return; }
    var e = edge(selected), g = guards[selected];
    var before = analysis().verdicts, lead;

    if (kind === 'rule') {
      if (g) { feedback('This edge already has a guard. Remove it first.'); return; }
      if (e.judgeOnly) { feedback('This edge carries free text. No rule can decide whether a free text is acceptable, so only a learned guard fits here.'); return; }
      if (u.rules >= b.rules) { feedback('All ' + b.rules + ' rule guards are placed. Remove one to move it.'); return; }
      guards[selected] = { kind: 'rule', certified: sure() };
      lead = sure() ? 'Guard placed.' : 'Rule guard placed, not yet checked. It either works or leaks: the worlds double.';
    } else if (kind === 'judge') {
      if (g) { feedback('This edge already has a guard. Remove it first.'); return; }
      if (u.judges >= b.judges) { feedback('All ' + b.judges + ' learned guards are placed.'); return; }
      guards[selected] = { kind: 'judge' };
      lead = 'Learned guard placed. It can miss, and nobody can certify that it never lets a failure through.';
    } else if (kind === 'cert') {
      if (!g) { feedback('There is no guard on this edge to certify.'); return; }
      if (g.kind === 'judge') { feedback('A learned guard cannot be certified: no proof or test shows that an LLM never fails.'); return; }
      if (g.certified) { feedback('This guard is already certified.'); return; }
      if (u.certs >= b.certs) { feedback('All ' + b.certs + ' certificates are used.'); return; }
      g.certified = true;
      lead = 'Certified: every world in which this guard leaks is ruled out.';
    } else {
      if (!g) { feedback('There is no guard on this edge.'); return; }
      delete guards[selected];
      lead = 'Guard removed.';
    }

    var now = analysis(), after = now.verdicts, changes = describe(before, after);
    // does this rule guard make a difference in any world: compare each world with its twin in which only this guard is flipped
    var bit = now.dims.indexOf(selected), matters = bit >= 0 && now.all.some(function (w) {
      var twin = now.all[w.mask ^ (1 << bit)];
      return now.outputs.some(function (o) { return w.levels[o] !== twin.levels[o]; });
    });
    var tail;
    if (changes.length) tail = ' ' + changes.join('; ') + '.';
    else if (kind === 'remove') tail = ' Nothing changed for the outputs.';
    else if (kind === 'rule' && matters) tail = ' In the worlds where it works, the failure is stopped here. In the worlds where it leaks, it gets through, so the answer has not changed yet. A certificate rules those worlds out.';
    else if (kind === 'rule' && sure()) tail = ' Nothing changed: the failure reaches every output as before. Look at what lies between this edge and the outputs, and at the other paths.';
    else if (kind === 'rule') tail = ' Working or leaking, the failure reaches every output as before. Look at what lies between this edge and the outputs.';
    else if (kind === 'judge') tail = ' Nothing changed: behind a guard that can miss, the failure can still get through.';
    else tail = ' Nothing changed for the outputs: the failure still has a way to each of them. Look at what lies between this edge and the outputs.';
    clearSample();
    render();
    feedback(lead + tail);
  }

  // ---- after an incident: the two kinds of evidence ----
  function readLog() {
    var s = st();
    if (s.seen.length) { feedback('The log is already on the table.'); return; }
    var before = analysis().rows.length;
    s.seen = ['pay'];
    var after = analysis().rows.length;
    clearSample();
    render();
    feedback('The log shows the failure at Payment. ' + (before - after ? 'One world is gone: the one in which all three guards work.' : 'No world is removed: the tests had already ruled that one out.') +
      ' In every world left, at least one guard leaks.');
  }
  function testGuard() {
    var s = st(), g = selected && s.guards[selected];
    if (!g) { feedback('Select an edge with a guard first.'); return; }
    if (g.known !== undefined) { feedback('This guard is already tested: it ' + (g.known ? 'works.' : 'leaks.')); return; }
    if (s.tests >= L().budget.tests) { feedback('All tests are used.'); return; }
    var before = analysis().rows.length, id = selected;
    g.known = s.hidden[id];
    s.tests++;
    var after = analysis().rows.length, gone = before - after;
    clearSample();
    render();
    feedback('Tested exhaustively: the guard on ' + edgeName(edge(id)) + (g.known ? ' works. ' : ' leaks. ') + gone + (gone === 1 ? ' world is' : ' worlds are') + ' ruled out, ' + after + ' left.');
  }

  function tabs() {
    var box = $('t1-levels'), set = SETS[block] || [];
    clear(box);
    set.forEach(function (lvl, i) {
      box.appendChild(Lab.el('button', { type: 'button', 'aria-pressed': String(lvl === curLevel), text: lvl.tab, onclick: function () { go(i); } }));
    });
  }

  function toTabs() { try { $('t1-levels').scrollIntoView({ block: 'start' }); } catch (e) { /* older browsers */ } }
  function go(i) {
    at[block] = i;
    curLevel = SETS[block][i];
    selected = null;
    feedback('');
    clearSample();
    tabs();
    render();
  }

  $('t1-rule').addEventListener('click', function () { act('rule'); });
  $('t1-judge').addEventListener('click', function () { act('judge'); });
  $('t1-cert').addEventListener('click', function () { act('cert'); });
  $('t1-remove').addEventListener('click', function () { act('remove'); });
  $('t1-log').addEventListener('click', readLog);
  $('t1-test').addEventListener('click', testGuard);
  $('t1-redesign').addEventListener('change', function () {
    var s = st();
    s.redesigned = this.checked;
    var g = graph(), keep = {};
    g.edges.forEach(function (e) { if (s.guards[e.id] && !(e.judgeOnly && s.guards[e.id].kind === 'rule')) keep[e.id] = s.guards[e.id]; });
    s.guards = keep;
    selected = null;
    clearSample();
    render();
    feedback(L().redesign.note);
  });

  // ---- the arc of the section: each block puts the game into the state it needs ----
  function enter(id) {
    block = id;
    $('t1-game').hidden = false;
    tabs();
    if (SETS[id]) go(at[id]);
    else if (id === 'model' && window.LabBuild) window.LabBuild.enter();
  }
  Lab.arc.hooks.design = { enter: enter };

  // ---- block "model": a model the player built becomes a level of its own ----
  function showCustom(level, fresh) {
    if (!level) { $('t1-game').hidden = true; return; }
    if (fresh) per[level.id] = null;
    $('t1-game').hidden = false;
    curLevel = level;
    selected = null;
    feedback('');
    clearSample();
    render();
  }

  // test hook: lets an automated check drive the page without synthesising taps on SVG
  window.LabTask1UI = {
    setStep: function (id) { Lab.arc.go('design', id, false); }, go: go, act: act, showCustom: showCustom,
    refreshSteps: function () {},
    step: function () { return block; }, solved: function (id) { return !!solvedLevels[id]; },
    select: function (id) { selected = id; render(); },
    view: function (mask) { st().view = mask; clearSample(); render(); },
    log: readLog, test: testGuard, sample: sample,
    setHidden: function (h) { per[L().id] = freshState(L()); per[L().id].hidden = h; render(); },
    state: function () { var a = analysis(); return { block: block, level: L().id, guards: st().guards, verdicts: a.verdicts, worlds: a.all.length, left: a.rows.length, view: st().view }; }
  };

  tabs();
  render();
})();
