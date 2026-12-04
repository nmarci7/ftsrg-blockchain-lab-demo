/* Task 1, part A: the muddy children, as a model of possible worlds.
   A world is a bit mask: bit i set = child i is muddy. A child cannot tell two worlds apart
   when they differ only in that child's own forehead. Announcements remove worlds.
   The logic at the top has no DOM and also runs in Node tests. */
(function (root) {
  'use strict';

  var N = 3, ALL = [0, 1, 2, 3, 4, 5, 6, 7];
  var NAMES = ['Anna', 'Bence', 'Csilla'];

  function has(alive, w) { return alive.indexOf(w) >= 0; }
  // the worlds child i considers possible in world w
  function possible(alive, w, i) {
    var other = w ^ (1 << i);
    return has(alive, other) ? [w, other].sort() : [w];
  }
  function knowsOwn(alive, w, i) { return possible(alive, w, i).length === 1; }
  function knowers(alive, w) {
    var out = [];
    for (var i = 0; i < N; i++) if (knowsOwn(alive, w, i)) out.push(i);
    return out;
  }
  // the father's sentence: "at least one of you is muddy"
  function announce(alive) { return alive.filter(function (w) { return w !== 0; }); }
  // everybody sees who steps forward: worlds in which other children would have stepped forward are gone
  function ask(alive, actual) {
    var seen = knowers(alive, actual).join();
    return { stepped: knowers(alive, actual), alive: alive.filter(function (w) { return knowers(alive, w).join() === seen; }) };
  }
  // worlds where "everyone knows that everyone knows that ... p" holds, depth times; p is a set of worlds
  function everyoneKnows(alive, p, depth) {
    var cur = p.filter(function (w) { return has(alive, w); });
    for (var d = 0; d < depth; d++) {
      var prev = cur;
      cur = alive.filter(function (w) {
        for (var i = 0; i < N; i++) if (!possible(alive, w, i).every(function (v) { return has(prev, v); })) return false;
        return true;
      });
    }
    return cur;
  }
  function commonKnowledge(alive, p) {
    var cur = everyoneKnows(alive, p, 1), size = -1;
    while (cur.length !== size) { size = cur.length; cur = everyoneKnows(alive, cur, 1).filter(function (w) { return has(cur, w); }); }
    return cur;
  }

  // ---- formulas: a chain of operators in front of a basic fact, outermost first.
  // An operator is 0, 1 or 2 (that child knows), 'E' (everyone knows), 'C' (common knowledge) or 'not'.
  var FACTS = [
    { id: 'p', sym: 'p', words: 'at least one child is muddy', short: 'at least one muddy', holds: function (w) { return w !== 0; } },
    { id: 'a', sym: 'a', words: 'Anna is muddy', short: 'Anna muddy', holds: function (w) { return !!(w & 1); } },
    { id: 'b', sym: 'b', words: 'Bence is muddy', short: 'Bence muddy', holds: function (w) { return !!(w & 2); } },
    { id: 'c', sym: 'c', words: 'Csilla is muddy', short: 'Csilla muddy', holds: function (w) { return !!(w & 4); } }
  ];
  function applyOp(alive, op, cur) {
    if (op === 'not') return alive.filter(function (w) { return !has(cur, w); });
    if (op === 'E') return everyoneKnows(alive, cur, 1);
    if (op === 'C') return commonKnowledge(alive, cur);
    return alive.filter(function (w) { return possible(alive, w, op).every(function (v) { return has(cur, v); }); });
  }
  // the worlds, among those left, in which the formula is true
  function holdsIn(alive, ops, fact) {
    var cur = alive.filter(fact.holds);
    for (var k = ops.length - 1; k >= 0; k--) cur = applyOp(alive, ops[k], cur);
    return cur;
  }
  function inWords(ops, fact) {
    var s = ops.map(function (op) {
      return op === 'not' ? 'it is not true that' : op === 'E' ? 'everyone knows that' : op === 'C' ? 'it is common knowledge that' : NAMES[op] + ' knows that';
    }).concat([fact.words]).join(' ');
    return s.charAt(0).toUpperCase() + s.slice(1) + '.';
  }

  var logic = { FACTS: FACTS, holdsIn: holdsIn, inWords: inWords, N: N, ALL: ALL, NAMES: NAMES, possible: possible, knowsOwn: knowsOwn, knowers: knowers, announce: announce, ask: ask, everyoneKnows: everyoneKnows, commonKnowledge: commonKnowledge };
  if (typeof module !== 'undefined' && module.exports) { module.exports = logic; return; }
  root.LabWorlds = logic;

  // ------------------------------------------------------------------ page
  var Lab = root.Lab, $ = Lab.$;
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    var n = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function list(names) { return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]; }

  var actual = 3;                 // Anna and Bence muddy
  var alive = ALL.slice();
  var viewer = -1;                // -1: see everything
  var said = false, rounds = 0, log = [], finished = false;

  function reset() { alive = ALL.slice(); said = false; rounds = 0; log = []; finished = false; }

  // where a world sits in the drawing: Anna's bit moves right, Bence's up, Csilla's back
  function pos(w) {
    var a = w & 1, b = (w >> 1) & 1, c = (w >> 2) & 1;
    return { x: 52 + a * 150 + c * 66, y: 222 - b * 122 - c * 52 };
  }
  var DASH = ['', '7 5', '2 5'];

  function drawChildren() {
    var box = $('w-children');
    clear(box);
    for (var i = 0; i < N; i++) (function (i) {
      var muddy = !!(actual & (1 << i)), hidden = viewer === i;
      var face = svg('svg', { viewBox: '0 0 60 60', 'class': 'face', 'aria-hidden': 'true' });
      face.appendChild(svg('circle', { cx: 30, cy: 32, r: 22, 'class': 'head' }));
      face.appendChild(svg('circle', { cx: 22, cy: 34, r: 2.4, 'class': 'eye' }));
      face.appendChild(svg('circle', { cx: 38, cy: 34, r: 2.4, 'class': 'eye' }));
      face.appendChild(svg('path', { d: 'M22 43 Q30 48 38 43', 'class': 'mouth' }));
      if (hidden) face.appendChild(svg('text', { x: 30, y: 23, 'class': 'unknown' }, '?'));
      else if (muddy) face.appendChild(svg('ellipse', { cx: 30, cy: 20, rx: 10, ry: 5.5, 'class': 'mud' }));
      box.appendChild(Lab.el('button', {
        type: 'button', 'class': 'child', 'aria-pressed': muddy ? 'true' : 'false',
        'aria-label': NAMES[i] + (hidden ? ', own forehead not visible' : muddy ? ', muddy' : ', clean') + '. Tap to change.',
        onclick: function () { actual ^= (1 << i); reset(); render(); }
      }, [face, Lab.el('span', { text: NAMES[i] }), Lab.el('span', { 'class': 'small', text: hidden ? 'hidden' : muddy ? 'muddy' : 'clean' })]));
    })(i);
  }

  function drawCube() {
    var rootEl = $('w-cube');
    clear(rootEl);
    var mine = viewer < 0 ? [] : possible(alive, actual, viewer);
    for (var i = 0; i < N; i++) ALL.forEach(function (w) {
      var v = w ^ (1 << i);
      if (v < w || !has(alive, w) || !has(alive, v)) return;
      var p = pos(w), q = pos(v);
      var on = viewer === i && has(mine, w) && has(mine, v);
      rootEl.appendChild(svg('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, 'class': 'wedge' + (on ? ' on' : ''), 'stroke-dasharray': DASH[i] }));
    });
    ALL.forEach(function (w) {
      var p = pos(w), live = has(alive, w);
      var g = svg('g', { 'class': 'world' + (live ? '' : ' gone') + (w === actual ? ' actual' : '') + (has(mine, w) ? ' mine' : '') });
      g.appendChild(svg('rect', { x: p.x - 31, y: p.y - 13, width: 62, height: 26, rx: 13 }));
      for (var i = 0; i < N; i++) g.appendChild(svg('circle', { cx: p.x - 18 + i * 18, cy: p.y, r: 6, 'class': (w & (1 << i)) ? 'm' : 'c' }));
      if (w === actual) g.appendChild(svg('text', { x: p.x, y: p.y + 27, 'class': 'tag' }, 'actual'));
      var words = [];
      for (var k = 0; k < N; k++) words.push(NAMES[k] + ((w & (1 << k)) ? ' muddy' : ' clean'));
      g.appendChild(svg('title', {}, words.join(', ') + (live ? '' : ' (ruled out)')));
      rootEl.appendChild(g);
    });
  }

  function dots(w) {
    var s = Lab.el('span', { 'class': 'dots', 'aria-label': [0, 1, 2].map(function (i) { return NAMES[i] + ((w & (1 << i)) ? ' muddy' : ' clean'); }).join(', ') });
    for (var i = 0; i < N; i++) s.appendChild(Lab.el('i', { 'class': (w & (1 << i)) ? 'm' : 'c' }));
    return s;
  }

  function drawKnowledge() {
    var t = $('w-know');
    clear(t);
    t.appendChild(Lab.el('thead', {}, [Lab.el('tr', {}, ['Child', 'Considers possible', 'Knows own forehead?'].map(function (h) { return Lab.el('th', { text: h }); }))]));
    var body = Lab.el('tbody');
    for (var i = 0; i < N; i++) {
      var ws = possible(alive, actual, i), knows = ws.length === 1;
      var cell = Lab.el('td', { 'class': 'worlds' });
      ws.forEach(function (w) { cell.appendChild(dots(w)); });
      body.appendChild(Lab.el('tr', {}, [
        Lab.el('td', { text: NAMES[i] }), cell,
        Lab.el('td', { 'class': knows ? 'never' : 'sometimes', text: knows ? 'Yes: ' + ((actual & (1 << i)) ? 'muddy' : 'clean') : 'No: two worlds left' })
      ]));
    }
    t.appendChild(body);

    var p = ALL.filter(function (w) { return w !== 0; });
    var rows = [
      ['It is true', has(p, actual)],
      ['Everyone knows it', has(everyoneKnows(alive, p, 1), actual)],
      ['Everyone knows that everyone knows it', has(everyoneKnows(alive, p, 2), actual)],
      ['Everyone knows that everyone knows that everyone knows it', has(everyoneKnows(alive, p, 3), actual)],
      ['It is common knowledge', has(commonKnowledge(alive, p), actual)]
    ];
    var c = $('w-common');
    clear(c);
    rows.forEach(function (r) {
      c.appendChild(Lab.el('li', {}, [Lab.el('span', { 'class': 'chip ' + (r[1] ? 'guarantee' : 'unchecked'), text: r[1] ? 'yes' : 'no' }), ' ' + r[0]]));
    });
  }

  function drawLog() {
    var l = $('w-log');
    clear(l);
    if (!log.length) l.appendChild(Lab.el('li', { 'class': 'small', text: 'Nothing has been said yet. All eight worlds are still possible for somebody.' }));
    log.forEach(function (t) { l.appendChild(Lab.el('li', { text: t })); });
    $('w-say').disabled = said || actual === 0;
    $('w-ask').disabled = finished;
    $('w-say-note').textContent = actual === 0 ? 'With no muddy child the father cannot say his sentence truthfully. Put mud on somebody.' : '';
    $('w-left').textContent = alive.length + ' of 8 worlds left.';
  }

  // ---- a formula of your own, evaluated in every world that is left
  var fOps = [0, 1], fFact = FACTS[0], MAX_OPS = 4;
  var OPS = [
    { op: 0, label: 'K Anna' }, { op: 1, label: 'K Bence' }, { op: 2, label: 'K Csilla' },
    { op: 'E', label: 'E everyone' }, { op: 'C', label: 'C common' }, { op: 'not', label: '¬ not' }
  ];
  function symbol(op) {
    if (op === 'not') return Lab.el('span', { text: '¬' });
    if (op === 'E' || op === 'C') return Lab.el('span', { text: op });
    return Lab.el('span', {}, ['K', Lab.el('sub', { text: NAMES[op].charAt(0) })]);
  }
  function drawFormula() {
    var line = $('w-f-formula');
    clear(line);
    fOps.forEach(function (op) { line.appendChild(symbol(op)); });
    line.appendChild(Lab.el('span', { 'class': 'fact', text: fFact.sym }));
    $('w-f-words').textContent = inWords(fOps, fFact);

    var ops = $('w-f-ops');
    clear(ops);
    OPS.forEach(function (o) {
      ops.appendChild(Lab.el('button', { type: 'button', text: o.label, disabled: fOps.length >= MAX_OPS,
        onclick: function () { fOps.push(o.op); drawFormula(); } }));
    });
    var facts = $('w-f-facts');
    clear(facts);
    FACTS.forEach(function (f) {
      facts.appendChild(Lab.el('button', { type: 'button', 'aria-pressed': String(f === fFact), text: f.sym + ' · ' + f.short, title: f.words,
        onclick: function () { fFact = f; drawFormula(); } }));
    });
    $('w-f-back').disabled = !fOps.length;

    var yes = holdsIn(alive, fOps, fFact), rootEl = $('w-f-cube');
    clear(rootEl);
    for (var i = 0; i < N; i++) ALL.forEach(function (w) {
      var v = w ^ (1 << i);
      if (v < w || !has(alive, w) || !has(alive, v)) return;
      var p = pos(w), q = pos(v);
      rootEl.appendChild(svg('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, 'class': 'wedge', 'stroke-dasharray': DASH[i] }));
    });
    ALL.forEach(function (w) {
      var p = pos(w), live = has(alive, w), t = has(yes, w);
      var g = svg('g', { 'class': 'world' + (live ? '' : ' gone') + (w === actual ? ' actual' : '') + (t ? ' yes' : '') });
      g.appendChild(svg('rect', { x: p.x - 31, y: p.y - 13, width: 62, height: 26, rx: 13 }));
      for (var k = 0; k < N; k++) g.appendChild(svg('circle', { cx: p.x - 18 + k * 18, cy: p.y, r: 6, 'class': (w & (1 << k)) ? 'm' : 'c' }));
      if (w === actual) g.appendChild(svg('text', { x: p.x, y: p.y + 27, 'class': 'tag' }, 'actual'));
      g.appendChild(svg('title', {}, !live ? 'ruled out' : t ? 'the formula is true here' : 'the formula is false here'));
      rootEl.appendChild(g);
    });
    var out = $('w-f-out'), here = has(yes, actual);
    clear(out);
    out.appendChild(Lab.el('span', { 'class': 'chip ' + (here ? 'guarantee' : 'exposed'), text: here ? 'true' : 'false' }));
    out.appendChild(document.createTextNode(' in the actual world. True in ' + yes.length + ' of the ' + alive.length + (alive.length === 1 ? ' world' : ' worlds') + ' left.'));
  }
  $('w-f-back').addEventListener('click', function () { fOps.pop(); drawFormula(); });
  $('w-f-clear').addEventListener('click', function () { fOps = []; drawFormula(); });

  function render() {
    drawChildren(); drawCube(); drawKnowledge(); drawLog(); drawFormula();
    document.querySelectorAll('#w-viewer button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-viewer')) === viewer));
    });
    $('w-viewer-note').textContent = viewer < 0 ? 'You see all three foreheads.' :
      NAMES[viewer] + ' sees the other two, not ' + (viewer === 1 ? 'his' : 'her') + ' own. The marked worlds are the ones ' + (viewer === 1 ? 'he' : 'she') + ' still considers possible.';
  }

  $('w-say').addEventListener('click', function () {
    var before = alive.length;
    alive = announce(alive); said = true;
    log.push('The father says: "At least one of you is muddy." ' + (before - alive.length ? 'The world with no muddy child is gone, for everyone at once.' : 'No world is removed.'));
    render();
  });
  $('w-ask').addEventListener('click', function () {
    var r = ask(alive, actual), before = alive.length;
    rounds++;
    var who = r.stepped.map(function (i) { return NAMES[i]; }), text;
    if (!who.length) text = 'Question ' + rounds + ': nobody steps forward.';
    else text = 'Question ' + rounds + ': ' + list(who) + (who.length > 1 ? ' step' : ' steps') + ' forward.';
    alive = r.alive;
    var removed = before - alive.length;
    text += removed ? ' Everyone saw that, so ' + removed + (removed === 1 ? ' world is' : ' worlds are') + ' ruled out.' :
      (who.length === N ? '' : ' Everyone expected exactly that, so no world is ruled out: nobody learned anything.');
    if (r.stepped.length === N) {
      finished = true;
      text += ' Everyone knows.';
      var muddy = [0, 1, 2].filter(function (i) { return actual & (1 << i); }).length;
      if (said && muddy >= 2) { Lab.save('t1.worlds', true); if (root.LabTask1UI) root.LabTask1UI.refreshSteps(); }
    }
    log.push(text);
    render();
  });
  $('w-reset').addEventListener('click', function () { reset(); render(); });
  document.querySelectorAll('#w-viewer button').forEach(function (b) {
    b.addEventListener('click', function () { viewer = Number(b.getAttribute('data-viewer')); render(); });
  });

  root.LabWorldsUI = {
    set: function (w) { actual = w; reset(); render(); },
    say: function () { $('w-say').click(); }, ask: function () { $('w-ask').click(); },
    formula: function (ops, factId) { fOps = ops.slice(); fFact = FACTS.filter(function (f) { return f.id === factId; })[0] || FACTS[0]; drawFormula(); return has(holdsIn(alive, fOps, fFact), actual); },
    state: function () { return { actual: actual, alive: alive.slice(), log: log.slice(), finished: finished }; }
  };
  render();
})(typeof window !== 'undefined' ? window : globalThis);
