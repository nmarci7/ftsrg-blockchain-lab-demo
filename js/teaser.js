/* The start page: one small task per section, each a cut-down piece of what the section does.
 *
 *   1  one language model, one guard, two places for it: the answer comes from the same engine as section 1
 *   2  two payment agents and one invoice, drawn as a sequence diagram: every tap is a step of the two-step
 *      treasury of section 2
 * Pictures 1 and 2 are drawn in the style of the lab's slides (boxes with line icons, a sequence diagram).
 *   3  four queens on a 4 by 4 board, which is then covered
 *
 * The logic is at the top and is tested in Node (tests/teaser.cjs); the rest draws it.
 */
(function (root) {
  'use strict';
  var T1 = root.LabTask1 || (typeof require !== 'undefined' ? require('./task1-engine.js') : null);
  var T2 = root.LabTask2 || (typeof require !== 'undefined' ? require('./task2-engine.js') : null);

  // ---- 1: where does a failure stop? ----
  var GRAPH = {
    nodes: [{ id: 'in', kind: 'source' }, { id: 'llm', kind: 'llm' }, { id: 'pay', kind: 'output' }],
    edges: [{ id: 'a', from: 'in', to: 'llm' }, { id: 'b', from: 'llm', to: 'pay' }]
  };
  // where: null, 'a' (before the model) or 'b' (after it). The guard is a rule that is taken to work.
  function guardCase(where) {
    var guards = {};
    if (where) guards[where] = { kind: 'rule', certified: true };
    var f = T1.flow(GRAPH, guards, {}), passA = f.edges.a.post === T1.CAN, passB = f.edges.b.post === T1.CAN;
    return {
      // the failure that comes in with the input: the wire where it stops, or 'pay'
      fromInput: !passA ? 'a' : !passB ? 'b' : 'pay',
      // the failure the model produces itself
      fromModel: !passB ? 'b' : 'pay',
      reaches: T1.analyse(GRAPH, guards).verdicts.pay !== 'cannot'
    };
  }

  // ---- 2: two payment agents, one invoice ----
  // order: the taps so far, e.g. ['A', 'B', 'B']; each tap is that agent's next step
  function race(order) {
    var r = T2.run('twoStep', order), apps = {};
    T2.AGENTS.forEach(function (a) {
      var m = r.me[a];
      apps[a] = { pc: m.pc, saw: m.saw, stopped: !!m.stopped, accepted: !!m.accepted, done: m.pc >= 2 || !!m.stopped };
    });
    return { apps: apps, free: r.st.active, accepted: r.accepted, double: r.double, over: apps.A.done && apps.B.done };
  }

  // ---- 3: queens ----
  // cells: [[row, col], ...]
  function hits(a, b) { return a[0] === b[0] || a[1] === b[1] || Math.abs(a[0] - b[0]) === Math.abs(a[1] - b[1]); }
  function queens(cells, n) {
    var bad = {}, attacked = {};
    cells.forEach(function (a, i) {
      cells.forEach(function (b, j) { if (i < j && hits(a, b)) { bad[a[0] * n + a[1]] = true; bad[b[0] * n + b[1]] = true; } });
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
        if ((r !== a[0] || c !== a[1]) && hits(a, [r, c])) attacked[r * n + c] = true;
      }
    });
    return { bad: bad, attacked: attacked, clash: Object.keys(bad).length > 0, solved: cells.length === n && !Object.keys(bad).length };
  }

  var api = { guardCase: guardCase, race: race, queens: queens };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LabTeaser = api;
  if (!root.document) return;

  // ------------------------------------------------------------------ the page
  var Lab = root.Lab, $ = Lab.$, el = Lab.el;
  var calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var onStart = false;

  var NS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, kids) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  function txt(attrs, t) { var n = sv('text', attrs); n.textContent = t; return n; }
  function pulse(node, cls) {
    node.classList.remove(cls);
    void node.getBoundingClientRect();
    node.classList.add(cls);
  }
  // move an SVG element along x (and y) in view-box units, then `then`
  function glide(node, a, b, ms, then) {
    node.setAttribute('transform', 'translate(' + b[0] + ' ' + b[1] + ')');
    if (calm || !node.animate) { setTimeout(then, calm ? 0 : ms); return; }
    var an = node.animate([{ transform: 'translate(' + a[0] + 'px,' + a[1] + 'px)' }, { transform: 'translate(' + b[0] + 'px,' + b[1] + 'px)' }], { duration: ms, easing: 'linear' });
    an.onfinish = then;
  }
  // the same line icons as the architecture pictures
  var IC = {
    mail: 'M3 6h18v12H3z M3 7l9 6 9-6',
    chip: 'M7 7h10v10H7z M10 3v4 M14 3v4 M10 17v4 M14 17v4 M3 10h4 M3 14h4 M17 10h4 M17 14h4 M10 10h4v4h-4z',
    card: 'M2 6h20v12H2z M2 10h20 M5 15h4',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
    tick: 'M8 12.5l3 3 5-6'
  };
  function ic(name, x, y, size) { return sv('path', { 'class': 'ic', d: IC[name], transform: 'translate(' + x + ' ' + y + ') scale(' + (size / 24) + ')' }); }

  // ---------------------------------------------------------------- 1: the guard
  (function () {
    var stage = $('tz1'), out = $('tz1-out');
    if (!stage) return;
    var Y = 64;                                                     // the wire
    var X = { 'in': 50, a: 114, llmIn: 136, llm: 180, llmOut: 224, b: 246, pay: 310 };
    var where = null, gen = 0, timer = null;
    var svg = sv('svg', { 'class': 'tzfig', viewBox: '0 0 360 150', role: 'group', 'aria-label': 'An untrusted input goes to a language model agent, and the agent can order a payment. Two places for one guard.' });
    var gW = sv('g'), gN = sv('g'), gG = sv('g'), gT = sv('g');
    [gW, gN, gG, gT].forEach(function (g) { svg.appendChild(g); });

    function box(cls, x, w, iconName, lines) {
      var g = sv('g', { 'class': 'tzbox ' + cls });
      g.appendChild(sv('rect', { x: x, y: 32, width: w, height: 64, rx: 7 }));
      g.appendChild(ic(iconName, x + w / 2 - 11, 39, 22));
      lines.forEach(function (l, i) { g.appendChild(txt({ x: x + w / 2, y: 74 + i * 13, 'text-anchor': 'middle' }, l)); });
      gN.appendChild(g);
      return g;
    }
    var nIn = box('source', 6, 88, 'mail', ['Untrusted', 'input']);
    var nLlm = box('llm', 136, 88, 'chip', ['LLM', 'agent']);
    var nPay = box('output', 266, 88, 'card', ['Payment']);
    [[94, 99], [129, 136], [224, 231], [261, 266]].forEach(function (w) {
      gW.appendChild(sv('path', { 'class': 'tzwire', d: 'M' + w[0] + ' ' + Y + 'H' + w[1] }));
    });
    // where the two failures come from
    gN.appendChild(sv('circle', { 'class': 'tzsrc', cx: 18, cy: 115, r: 4.5 }));
    gN.appendChild(txt({ 'class': 'tznote', x: 27, y: 119 }, 'planted text'));
    gN.appendChild(sv('circle', { 'class': 'tzsrc', cx: 146, cy: 115, r: 4.5 }));
    gN.appendChild(txt({ 'class': 'tznote', x: 155, y: 119 }, 'its own mistake'));
    var chip = sv('g', { 'class': 'tzchip' });
    chip.appendChild(sv('rect', { x: 270, y: 106, width: 80, height: 20, rx: 10 }));
    var chipT = txt({ x: 310, y: 120, 'text-anchor': 'middle' }, '');
    chip.appendChild(chipT);
    gN.appendChild(chip);

    var guards = {};
    [['a', 'before the model'], ['b', 'after the model']].forEach(function (w) {
      var cx = X[w[0]];
      var g = sv('g', { 'class': 'tzslot', role: 'button', tabindex: 0, 'aria-pressed': 'false', 'aria-label': 'Put the guard ' + w[1] });
      g.appendChild(sv('rect', { 'class': 'hit', x: cx - 24, y: 20, width: 48, height: 74, rx: 6 }));
      g.appendChild(sv('rect', { 'class': 'frame', x: cx - 15, y: Y - 15, width: 30, height: 30, rx: 5 }));
      g.appendChild(ic('shield', cx - 10, Y - 10, 20));
      g.appendChild(txt({ 'class': 'tzq', x: cx, y: 26, 'text-anchor': 'middle' }, 'guard?'));
      function pick() { set(where === w[0] ? null : w[0]); }
      g.addEventListener('click', pick);
      g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } });
      gG.appendChild(g);
      guards[w[0]] = g;
    });
    var tok = sv('circle', { 'class': 'tztok', cx: 0, cy: 0, r: 6, opacity: 0 });
    gT.appendChild(tok);
    stage.appendChild(svg);

    function say(c) {
      out.textContent = !where ? 'No guard yet: both failures reach the payment.'
        : c.reaches ? 'This guard stops the planted text. What the model gets wrong by itself still reaches the payment.'
        : 'After the model, one guard stops both. The demo asks the same of systems with several models and fewer guards than wires.';
      chipT.textContent = c.reaches ? 'reached' : 'safe';
      chip.setAttribute('class', 'tzchip ' + (c.reaches ? 'bad' : 'good'));
    }

    // one failure from `start` to the place where it ends; inside the model it is not drawn
    function travel(start, end, my, then) {
      var path = start === 'in' ? ['in', 'a', 'llmIn', 'llmOut', 'b', 'pay'] : ['llmOut', 'b', 'pay'];
      path = path.slice(0, path.indexOf(end) + 1);
      pulse(start === 'in' ? nIn : nLlm, 'born');
      var i = 0;
      tok.setAttribute('opacity', 1);
      tok.setAttribute('transform', 'translate(' + X[path[0]] + ' ' + Y + ')');
      (function hop() {
        if (my !== gen) return;
        if (i === path.length - 1) {
          if (end === 'pay') pulse(nPay, 'hit');
          else pulse(guards[end], 'stop');
          timer = setTimeout(function () { tok.setAttribute('opacity', 0); then(); }, 450);
          return;
        }
        if (path[i] === 'llmIn') {
          tok.setAttribute('opacity', 0);
          pulse(nLlm, 'born');
          timer = setTimeout(function () { i++; tok.setAttribute('opacity', 1); hop(); }, 300);
          return;
        }
        glide(tok, [X[path[i]], Y], [X[path[i + 1]], Y], Math.abs(X[path[i + 1]] - X[path[i]]) * 6, function () { i++; hop(); });
      })();
    }

    function loop() {
      var my = ++gen, c = guardCase(where);
      clearTimeout(timer);
      tok.setAttribute('opacity', 0);
      if (calm) return;
      (function round() {
        if (my !== gen || !onStart) return;
        travel('in', c.fromInput, my, function () {
          timer = setTimeout(function () {
            if (my !== gen) return;
            travel('llm', c.fromModel, my, function () { timer = setTimeout(round, 900); });
          }, 350);
        });
      })();
    }

    function set(w) {
      where = w;
      Object.keys(guards).forEach(function (k) {
        guards[k].setAttribute('aria-pressed', String(k === where));
        guards[k].querySelector('.tzq').textContent = k === where ? 'guard' : where ? '' : 'guard?';
      });
      svg.classList.toggle('placed', !!where);
      say(guardCase(where));
      loop();
    }

    Lab.onView(function (r) { onStart = r.view === 'start'; if (onStart) loop(); else { gen++; clearTimeout(timer); } });
    say(guardCase(null));
    api.ui = api.ui || {};
    api.ui.guard = function (w) { set(w); return { where: where, out: out.textContent, chip: chipT.textContent }; };
  })();

  // ---------------------------------------------------------------- 2: the race, as a sequence diagram
  (function () {
    var stage = $('tz2'), out = $('tz2-out'), again = $('tz2-again');
    if (!stage) return;
    var order = [], busy = false;
    var LX = { A: 58, B: 176, T: 300 }, ROW0 = 70, ROW = 34, BOTTOM = 210;
    var svg = sv('svg', { 'class': 'tzfig seq', viewBox: '0 0 360 252', role: 'group', 'aria-label': 'A sequence diagram: agent A, agent B and the treasury. Every tap adds one message.' });
    var gL = sv('g'), gM = sv('g'), gR = sv('g');
    [gL, gM, gR].forEach(function (g) { svg.appendChild(g); });
    svg.insertBefore(sv('defs', {}, [
      sv('marker', { id: 'tz-ah-a', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, [sv('path', { 'class': 'ah a', d: 'M0 1L10 5 0 9z' })]),
      sv('marker', { id: 'tz-ah-b', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, [sv('path', { 'class': 'ah b', d: 'M0 1L10 5 0 9z' })])
    ]), gL);

    function head(cls, x, w, label) {
      var g = sv('g', { 'class': 'tzhead ' + cls });
      g.appendChild(sv('rect', { x: x - w / 2, y: 8, width: w, height: 32, rx: 6 }));
      g.appendChild(txt({ x: x, y: 29, 'text-anchor': 'middle' }, label));
      gL.appendChild(g);
      gL.appendChild(sv('path', { 'class': 'tzlife', d: 'M' + x + ' 40V' + BOTTOM }));
      return g;
    }
    head('A', LX.A, 100, 'Agent A');
    head('B', LX.B, 100, 'Agent B');
    var tHead = head('T', LX.T, 96, 'Treasury');
    var tokens = txt({ 'class': 'tztokens', x: LX.T, y: 54, 'text-anchor': 'middle' }, '1000 tokens');
    gL.appendChild(tokens);

    // the result line under each lifeline
    function result(x, w) {
      var g = sv('g', { 'class': 'tzres' });
      g.appendChild(sv('rect', { x: x - w / 2, y: 218, width: w, height: 26, rx: 5 }));
      var t = txt({ x: x, y: 235, 'text-anchor': 'middle' }, '');
      g.appendChild(t);
      gR.appendChild(g);
      return { g: g, t: t };
    }
    var res = { A: result(LX.A, 90), B: result(LX.B, 90), T: result(LX.T, 110) };

    var btns = {};
    var bar = el('div', { 'class': 'tz-seqbtns' });
    ['A', 'B'].forEach(function (who) {
      var b = el('button', { type: 'button', 'class': 'tz-step ' + who, onclick: function () { tap(who); } });
      btns[who] = b;
      bar.appendChild(b);
    });
    stage.appendChild(svg);
    stage.appendChild(bar);

    // what the k-th tap did: compare the state before and after it
    function events(seq) {
      var list = [];
      for (var k = 0; k < seq.length; k++) {
        var before = race(seq.slice(0, k)).apps[seq[k]], after = race(seq.slice(0, k + 1)).apps[seq[k]];
        list.push({ who: seq[k], call: before.pc === 0 ? 'isOpen()' : 'pay()',
          reply: before.pc === 0 ? (after.stopped ? 'false' : 'true') : 'paid 500', kind: before.pc === 0 ? (after.stopped ? 'no' : 'yes') : 'out' });
      }
      return list;
    }

    function arrow(e, k, fresh) {
      var y = ROW0 + k * ROW, x0 = LX[e.who], x1 = LX.T - 3;
      var g = sv('g', { 'class': 'tzmsg ' + e.who + (fresh ? ' fresh' : '') });
      g.appendChild(sv('circle', { cx: x0, cy: y, r: 3.5 }));
      var line = sv('path', { d: 'M' + x0 + ' ' + y + 'H' + x1, 'marker-end': 'url(#tz-ah-' + e.who.toLowerCase() + ')' });
      g.appendChild(line);
      g.appendChild(txt({ 'class': 'call', x: (x0 + x1) / 2, y: y - 6, 'text-anchor': 'middle' }, e.call));
      var r = txt({ 'class': 'reply ' + e.kind, x: LX.T + 8, y: y + 4 }, e.reply);
      g.appendChild(r);
      gM.appendChild(g);
      if (fresh && !calm && line.animate) {
        var L = x1 - x0;
        line.style.strokeDasharray = L;
        line.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 380, easing: 'ease-out' });
        r.animate([{ opacity: 0 }, { opacity: 0 , offset: 0.6 }, { opacity: 1 }], { duration: 620 });
      }
    }

    function draw(fresh) {
      var s = race(order), ev = events(order);
      while (gM.firstChild) gM.removeChild(gM.firstChild);
      ev.forEach(function (e, k) { arrow(e, k, fresh && k === ev.length - 1); });
      ['A', 'B'].forEach(function (who) {
        var a = s.apps[who], b = btns[who];
        b.textContent = a.done ? 'Agent ' + who + ' is done' : 'Agent ' + who + ': ' + (a.pc === 0 ? 'ask isOpen()' : 'send pay()');
        b.disabled = a.done || busy;
        b.classList.toggle('idle', !a.done && !order.length);
        res[who].t.textContent = a.accepted ? 'paid' : a.stopped ? 'stopped' : '';
        res[who].g.setAttribute('class', 'tzres' + (a.accepted ? ' paid' : a.stopped ? ' quiet' : ' empty'));
      });
      tokens.textContent = (1000 - 500 * s.accepted.length) + ' tokens';
      res.T.t.textContent = s.double ? 'paid twice' : s.accepted.length ? 'paid once' : '';
      res.T.g.setAttribute('class', 'tzres' + (s.double ? ' bad' : s.accepted.length && s.over ? ' good' : s.accepted.length ? ' paid' : ' empty'));
      tHead.classList.toggle('bad', s.double);
      if (fresh && s.double) pulse(tHead, 'alarm');
      again.hidden = !order.length;
      out.textContent = !order.length ? 'Nobody has asked yet. Tap an agent\'s button to send its next message.'
        : !s.over ? 'Every answer is correct when it is given. The agents still have messages to send.'
        : s.double ? 'One invoice, paid twice. Each agent asked first and paid second, and every answer was true when it was given. The demo checks every order and repairs the contract.'
        : 'Agent ' + s.accepted[0] + ' paid, and the other agent was told that the invoice is paid. This order was safe. Try another one.';
    }

    function tap(who) {
      if (busy || race(order).apps[who].done) return;
      order.push(who);
      busy = true;
      draw(true);
      setTimeout(function () { busy = false; draw(); }, calm ? 0 : 420);
    }

    again.addEventListener('click', function () { order = []; busy = false; draw(); });
    draw();
    api.ui = api.ui || {};
    api.ui.race = function (seq) { order = seq.slice(); busy = false; draw(); return { out: out.textContent, tokens: tokens.textContent, t: res.T.t.textContent }; };
  })();

  // ---------------------------------------------------------------- 3: the queens
  (function () {
    var stage = $('tz3'), out = $('tz3-out'), again = $('tz3-again');
    if (!stage) return;
    var N = 4, cells = [], covered = false, buttons = [];
    var board = el('div', { 'class': 'tz-board idle', role: 'group', 'aria-label': 'Board of four by four squares' });
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) (function (r, c) {
      var b = el('button', { type: 'button', 'class': (r + c) % 2 ? 'dark' : '', 'aria-label': 'Row ' + (r + 1) + ', column ' + (c + 1), 'aria-pressed': 'false',
        onclick: function () { tap(r, c); } });
      b.style.transitionDelay = b.style.animationDelay = ((r + c) * 70) + 'ms';
      buttons.push(b);
      board.appendChild(b);
    })(r, c);
    stage.appendChild(board);

    function at(r, c) { for (var i = 0; i < cells.length; i++) if (cells[i][0] === r && cells[i][1] === c) return i; return -1; }

    function draw() {
      var q = queens(cells, N);
      buttons.forEach(function (b, k) {
        var has = at(Math.floor(k / N), k % N) >= 0;
        b.textContent = has ? '♛' : '';
        b.setAttribute('aria-pressed', String(has));
        b.classList.toggle('att', !has && !!q.attacked[k]);
        b.classList.toggle('bad', has && !!q.bad[k]);
        b.disabled = covered;
      });
      board.classList.toggle('covered', covered);
      if (cells.length) board.classList.remove('idle');
      again.hidden = !cells.length;
      out.textContent = covered ? 'Solved, and now covered. How would you convince someone that a solution is under the covers without lifting one? The demo builds that proof.'
        : q.clash ? 'Two queens attack each other. Tap one to take it off.'
        : cells.length ? cells.length + ' of ' + N + ' placed. Striped squares are attacked.'
        : 'Tap a square to place a queen.';
    }

    function tap(r, c) {
      if (covered) return;
      board.classList.remove('idle');
      var i = at(r, c);
      if (i >= 0) cells.splice(i, 1);
      else if (cells.length < N) cells.push([r, c]);
      else { out.textContent = 'All four queens are on the board. Tap one to take it off.'; return; }
      draw();
      if (queens(cells, N).solved) setTimeout(function () { if (queens(cells, N).solved) { covered = true; draw(); } }, calm ? 0 : 700);
    }

    again.addEventListener('click', function () { cells = []; covered = false; draw(); });
    draw();
    api.ui = api.ui || {};
    api.ui.queens = function (list) { cells = list.slice(); covered = queens(cells, N).solved; draw(); return { out: out.textContent, covered: covered }; };
  })();
})(typeof window !== 'undefined' ? window : globalThis);
