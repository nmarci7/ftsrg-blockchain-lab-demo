/* Section 3, first block: a zero-knowledge proof you can watch, by conversation.
   Statement: "I can colour this graph with three colours so that no edge joins two nodes of the same colour."
   One round: the prover shuffles the colours and commits to the colour of every node (SHA-256 of the colour and
   a random nonce); the verifier names one edge; the prover opens its two ends.
   Three provers: an honest one, one whose colouring is wrong on exactly one edge, and nobody at all: a transcript
   made backwards, edge first, by somebody who knows no colouring (the simulator of the zero-knowledge definition).
   The protocol logic at the top has no DOM and also runs in Node tests. */
(function (root) {
  'use strict';
  var sha = root.LabSha256 || (typeof require !== 'undefined' ? require('./sha256.js') : null);

  // a triangular prism: an outer triangle 0 1 2, an inner triangle 3 4 5, and three spokes
  var N = 6, EDGES = [[0, 1], [1, 2], [2, 0], [3, 4], [4, 5], [5, 3], [0, 3], [1, 4], [2, 5]];
  var COLOURS = ['blue', 'orange', 'green'];
  var BASE = [0, 1, 2, 1, 2, 0];                 // the colouring the honest prover knows

  function badEdges(col) {
    var out = [];
    EDGES.forEach(function (e, i) { if (col[e[0]] === col[e[1]]) out.push(i); });
    return out;
  }
  // every colouring that is wrong on exactly one edge: what the cheating prover commits to
  var ONE_BAD = [];
  for (var m = 0; m < 729; m++) {
    var c = [], x = m;
    for (var k = 0; k < N; k++) { c.push(x % 3); x = Math.floor(x / 3); }
    if (badEdges(c).length === 1) ONE_BAD.push(c);
  }

  function hex(bytes, n) {
    var s = '';
    for (var i = 0; i < n; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return s;
  }
  function utf8(str) { var out = new Uint8Array(str.length); for (var i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 255; return out; }
  function commitment(colour, nonce) { return hex(sha(utf8(COLOURS[colour] + ':' + nonce)), 4); }
  function pick(rng, n) { return Math.floor(rng() * n); }
  function newNonce(rng) { var s = ''; for (var i = 0; i < 8; i++) s += '0123456789abcdef'.charAt(pick(rng, 16)); return s; }
  function seal(col, rng) {
    var nonces = col.map(function () { return newNonce(rng); });
    return { col: col.slice(), nonces: nonces, commits: col.map(function (cv, i) { return commitment(cv, nonces[i]); }) };
  }
  function shuffled(rng) { var p = [0, 1, 2]; for (var i = 2; i > 0; i--) { var j = pick(rng, i + 1), t = p[i]; p[i] = p[j]; p[j] = t; } return p; }

  // what the prover puts on the table before the question
  function commitRound(kind, rng) {
    if (kind === 'cheat') return seal(ONE_BAD[pick(rng, ONE_BAD.length)], rng);
    var p = shuffled(rng);
    return seal(BASE.map(function (cv) { return p[cv]; }), rng);
  }
  // the prover opens the two ends of edge e
  function open(round, e) {
    var u = EDGES[e][0], v = EDGES[e][1];
    return { edge: e, u: u, v: v, cu: round.col[u], cv: round.col[v], nu: round.nonces[u], nv: round.nonces[v] };
  }
  // what the verifier checks: the opened boxes fit the commitments, and the two colours differ
  function verify(commits, o) {
    var bound = commitment(o.cu, o.nu) === commits[o.u] && commitment(o.cv, o.nv) === commits[o.v];
    return { bound: bound, differ: o.cu !== o.cv, ok: bound && o.cu !== o.cv };
  }
  // nobody knows a colouring: choose the edge first, then fill the boxes so that this edge will pass
  function fakeRound(rng) {
    var e = pick(rng, EDGES.length), col = [];
    for (var i = 0; i < N; i++) col.push(pick(rng, 3));
    col[EDGES[e][0]] = pick(rng, 3);
    col[EDGES[e][1]] = (col[EDGES[e][0]] + 1 + pick(rng, 2)) % 3;
    return { round: seal(col, rng), edge: e };
  }

  var api = { N: N, EDGES: EDGES, COLOURS: COLOURS, BASE: BASE, ONE_BAD: ONE_BAD, badEdges: badEdges, commitRound: commitRound, open: open, verify: verify, fakeRound: fakeRound, commitment: commitment };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.LabColour = api;

  // ------------------------------------------------------------------ page
  var Lab = root.Lab, $ = Lab.$;
  if (!$('zg-svg')) return;
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    var el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (text != null) el.textContent = text;
    return el;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  var rng = Math.random;

  var POS = [{ x: 170, y: 34 }, { x: 48, y: 214 }, { x: 292, y: 214 }, { x: 170, y: 110 }, { x: 118, y: 176 }, { x: 222, y: 176 }];
  var TAG = [{ dx: 22, dy: -6, a: 'start' }, { dx: 0, dy: 30, a: 'middle' }, { dx: 0, dy: 30, a: 'middle' }, { dx: 21, dy: -8, a: 'start' }, { dx: -4, dy: 30, a: 'middle' }, { dx: 4, dy: 30, a: 'middle' }];
  var LETTER = ['B', 'O', 'G'];
  var NOTE = {
    honest: 'The prover knows a colouring. Tap a line to ask about it.',
    cheat: 'This prover has no colouring: whatever it commits to is wrong on one line. Tap a line and try to catch it.',
    fake: 'Nobody here knows a colouring, and nobody is asked. The page writes the record of a round on its own.'
  };

  var mode = 'honest', round = null, opened = null, check = null, revealed = false;
  var passed = 0, caught = false, history = [];

  function edgeName(e) { return (EDGES[e][0] + 1) + '–' + (EDGES[e][1] + 1); }
  function begin() { round = commitRound(mode, rng); opened = null; check = null; revealed = false; }
  function resetAll() { passed = 0; caught = false; history = []; if (mode === 'fake') { round = null; opened = null; check = null; revealed = false; } else begin(); }

  function ask(e) {
    if (mode === 'fake' || !round || opened) return;
    opened = open(round, e);
    check = verify(round.commits, opened);
    history.push({ edge: e, cu: opened.cu, cv: opened.cv, ok: check.ok });
    if (check.ok) passed++; else { caught = true; Lab.save('zg.caught', true); Lab.arc.refresh('zk'); }
  }
  function fake() {
    var f = fakeRound(rng);
    round = f.round; opened = open(round, f.edge); check = verify(round.commits, opened); revealed = false;
    history.push({ edge: f.edge, cu: opened.cu, cv: opened.cv, ok: true });
    passed++;
    Lab.save('zg.faked', true); Lab.arc.refresh('zk');
  }

  function draw() {
    var rootEl = $('zg-svg');
    clear(rootEl);
    var canAsk = mode !== 'fake' && round && !opened && !caught;
    EDGES.forEach(function (e, i) {
      var p = POS[e[0]], q = POS[e[1]];
      var asked = opened && opened.edge === i;
      var wrong = revealed && round && round.col[e[0]] === round.col[e[1]];
      rootEl.appendChild(svg('line', { 'class': 'cedge' + (asked ? ' asked' : '') + (asked && check && !check.ok ? ' bad' : '') + (wrong ? ' wrong' : ''), x1: p.x, y1: p.y, x2: q.x, y2: q.y }));
      if (canAsk) {
        var hit = svg('line', { 'class': 'chit', x1: p.x, y1: p.y, x2: q.x, y2: q.y, tabindex: 0, role: 'button', 'aria-label': 'Ask about the line between dots ' + (e[0] + 1) + ' and ' + (e[1] + 1) });
        var go = function () { ask(i); render(); };
        hit.addEventListener('click', go);
        hit.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } });
        rootEl.appendChild(hit);
      }
    });
    for (var i = 0; i < N; i++) {
      var p = POS[i], t = TAG[i];
      var isOpen = round && (revealed || (opened && (opened.u === i || opened.v === i)));
      var g = svg('g', { 'class': 'cnode2' + (isOpen ? ' open k' + round.col[i] : '') + (!round ? ' empty' : '') });
      if (isOpen) {
        g.appendChild(svg('circle', { cx: p.x, cy: p.y, r: 15 }));
        g.appendChild(svg('text', { x: p.x, y: p.y + 0.5, 'class': 'in' }, LETTER[round.col[i]]));
      } else {
        g.appendChild(svg('rect', { x: p.x - 14, y: p.y - 14, width: 28, height: 28, rx: 5 }));
        g.appendChild(svg('text', { x: p.x, y: p.y + 0.5, 'class': 'in' }, String(i + 1)));
      }
      if (round) g.appendChild(svg('text', { x: p.x + t.dx, y: p.y + t.dy, 'class': 'cm', 'text-anchor': t.a }, (isOpen ? (i + 1) + ' · ' : '') + round.commits[i]));
      g.appendChild(svg('title', {}, 'Dot ' + (i + 1) + (isOpen ? ': ' + COLOURS[round.col[i]] : round ? ': locked, fingerprint ' + round.commits[i] : '')));
      rootEl.appendChild(g);
    }
  }

  function swatch(cv) { return Lab.el('span', { 'class': 'sw k' + cv }, [Lab.el('i', { text: LETTER[cv] }), COLOURS[cv]]); }

  function render() {
    document.querySelectorAll('#zg-mode button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)); });
    $('zg-mode-note').textContent = NOTE[mode];
    draw();

    var res = $('zg-result');
    clear(res);
    res.className = 'result';
    if (!round) {
      res.appendChild(document.createTextNode('No round yet.'));
    } else if (!opened) {
      res.appendChild(document.createTextNode('Round ' + (history.length + 1) + ': six locked boxes are on the table. Pick a line.'));
    } else {
      var line = [document.createTextNode((mode === 'fake' ? 'A record of round ' : 'Round ') + history.length + ', line ' + edgeName(opened.edge) + ': '), swatch(opened.cu), document.createTextNode(' and '), swatch(opened.cv), document.createTextNode('.')];
      res.className = 'result ' + (check.ok ? 'good' : 'bad');
      line.forEach(function (x) { res.appendChild(x); });
      var p = Lab.el('p');
      if (!check.ok) p.textContent = 'Caught. Both boxes fit their fingerprints, and both hold the same colour. The boxes were locked before you chose the line, so the prover could not repaint them.';
      else if (mode === 'honest') p.textContent = 'Both boxes fit their fingerprints, and the colours differ. The other four boxes stay locked. In the next round the colours are shuffled again, so nothing carries over.';
      else if (mode === 'cheat') p.textContent = 'Passed: you asked about a line that happens to be fine. One of the other eight is not.';
      else p.textContent = 'The page chose the line first, then put two different colours on its ends and anything at all into the other four boxes. Nobody was asked, and nobody could have answered a different line.';
      res.appendChild(p);
    }

    var next = $('zg-next'), auto = $('zg-auto'), show = $('zg-reveal');
    next.textContent = mode === 'fake' ? 'Write the record of a round' : 'Next round';
    next.disabled = mode !== 'fake' && (!opened || caught);
    auto.hidden = mode === 'fake';
    auto.disabled = caught;
    show.hidden = mode === 'honest' || !opened || revealed;

    var odds = $('zg-odds');
    if (mode === 'fake') odds.textContent = history.length ? history.length + (history.length === 1 ? ' record' : ' records') + ' written. Each looks like a round with the honest prover.' : '';
    else if (caught) odds.textContent = 'Caught in round ' + history.length + '. One failed round is a proof of cheating; the verifier rejects.';
    else if (!passed) odds.textContent = 'A prover whose colouring is wrong on one line passes a round with probability 8 in 9.';
    else odds.textContent = passed + (passed === 1 ? ' round' : ' rounds') + ' passed. A prover whose colouring is wrong on one line passes that many with probability (8/9)^' + passed + ' = ' + percent(Math.pow(8 / 9, passed)) + '.';

    var log = $('zg-log');
    clear(log);
    if (!history.length) log.appendChild(Lab.el('li', { 'class': 'small', text: 'Nothing yet.' }));
    history.slice(-6).forEach(function (h, i) {
      var no = history.length - Math.min(6, history.length) + i + 1;
      log.appendChild(Lab.el('li', { 'class': h.ok ? '' : 'bad' }, [Lab.el('span', { 'class': 'idx', text: String(no) }), Lab.el('span', { 'class': 'mono', text: edgeName(h.edge) }), swatch(h.cu), swatch(h.cv)]));
    });
    $('zg-log-note').textContent = history.length > 6 ? 'The last 6 of ' + history.length + ' rounds.' : '';
  }
  function percent(x) { var v = 100 * x; return (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toPrecision(1)) + '%'; }

  document.querySelectorAll('#zg-mode button').forEach(function (b) {
    b.addEventListener('click', function () { mode = b.getAttribute('data-mode'); resetAll(); render(); });
  });
  $('zg-next').addEventListener('click', function () { if (mode === 'fake') fake(); else begin(); render(); });
  $('zg-auto').addEventListener('click', function () {
    for (var i = 0; i < 20 && !caught; i++) {
      if (opened) begin();
      ask(Math.floor(rng() * EDGES.length));
    }
    render();
  });
  $('zg-reveal').addEventListener('click', function () { revealed = true; render(); });
  $('zg-reset').addEventListener('click', function () { resetAll(); render(); });

  root.LabColourUI = {
    mode: function (m) { mode = m; resetAll(); render(); }, ask: function (e) { ask(e); render(); },
    next: function () { $('zg-next').click(); }, auto: function () { $('zg-auto').click(); },
    state: function () { return { mode: mode, passed: passed, caught: caught, rounds: history.length, opened: opened, check: check }; }
  };
  begin();
  render();
})(typeof window !== 'undefined' ? window : globalThis);
