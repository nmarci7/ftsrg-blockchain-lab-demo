/* The start page: one small task per section, each a cut-down piece of what the section does.
 *
 *   1  one language model, one guard, two wires: the answer comes from the same engine as section 1
 *   2  two booking apps and one place: every tap is a step of the two-step registry of section 2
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

  // ---- 2: two apps, one place ----
  // order: the taps so far, e.g. ['A', 'B', 'B']; each tap is that app's next step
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

  // move an absolutely placed element along the stage; positions in per cent of its width
  function slide(node, from, to, ms, then) {
    node.style.left = to + '%';
    node.style.opacity = 1;
    if (calm || !node.animate) { setTimeout(then, calm ? 0 : ms); return; }
    var a = node.animate([{ left: from + '%' }, { left: to + '%' }], { duration: ms, easing: 'linear' });
    a.onfinish = then;
  }
  function pulse(node, cls) {
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }

  // ---------------------------------------------------------------- 1: the guard
  (function () {
    var stage = $('tz1'), out = $('tz1-out');
    if (!stage) return;
    var X = { 'in': 22, a: 30.5, llmIn: 39, llm: 61, b: 69.5, pay: 78 };   // the right edge of a part, a guard, the left edge of a part
    var where = null, gen = 0, timer = null;
    var SHIELD = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 1.2 14 3.6V8c0 3.4-2.5 6-6 6.9C4.500 14 2 11.400 2 8V3.600Z"/></svg>';

    function node(id, cls, label, left) {
      var n = el('div', { 'class': 'tz-node ' + cls, text: label });
      n.style.left = left + '%';
      stage.appendChild(n);
      return n;
    }
    var nIn = node('in', 'source', 'Input', 0), nLlm = node('llm', 'llm', 'Language model', 39), nPay = node('pay', 'output', 'Payment', 78);
    var nodes = { 'in': nIn, llm: nLlm, pay: nPay }, guards = {};
    [['a', 22], ['b', 61]].forEach(function (w) {
      var wire = el('div', { 'class': 'tz-wire' });
      wire.style.left = w[1] + '%';
      stage.appendChild(wire);
      var b = el('button', { type: 'button', 'class': 'tz-guard', 'aria-pressed': 'false',
        'aria-label': 'Guard on the wire ' + (w[0] === 'a' ? 'from the input to the language model' : 'from the language model to the payment'),
        onclick: function () { set(where === w[0] ? null : w[0]); } });
      b.innerHTML = SHIELD;
      b.style.left = X[w[0]] + '%';
      stage.appendChild(b);
      guards[w[0]] = b;
    });
    var tok = el('div', { 'class': 'tz-tok' });
    stage.appendChild(tok);

    function say(c) {
      out.textContent = !where ? 'No guard yet: both reach the payment.'
        : c.reaches ? 'This guard stops what came in with the input. What the model gets wrong itself still reaches the payment.'
        : 'Here the guard stops both. The demo asks the same of systems with several models and fewer guards than wires.';
    }

    // one failure from `start` ('in' or 'llm') to the place where it ends; inside the model it is not drawn
    function travel(start, end, my, then) {
      var path = start === 'in' ? ['in', 'a', 'llmIn', 'llm', 'b', 'pay'] : ['llm', 'b', 'pay'];
      path = path.slice(0, path.indexOf(end) + 1);
      pulse(nodes[start], 'born');
      tok.style.opacity = 0;
      var i = 0;
      (function hop() {
        if (my !== gen) return;
        if (i === path.length - 1) {
          if (end === 'pay') { nPay.classList.remove('safe'); nPay.classList.add('hit'); pulse(nPay, 'born'); }
          else pulse(guards[end], 'stop');
          timer = setTimeout(function () { tok.style.opacity = 0; then(); }, 420);
          return;
        }
        if (path[i] === 'llmIn') {
          tok.style.opacity = 0;
          pulse(nLlm, 'born');
          timer = setTimeout(function () { i++; hop(); }, 260);
          return;
        }
        slide(tok, X[path[i]], X[path[i + 1]], 300, function () { i++; hop(); });
      })();
    }

    function loop() {
      var my = ++gen, c = guardCase(where);
      clearTimeout(timer);
      tok.style.opacity = 0;
      nPay.classList.remove('hit', 'safe');
      if (calm) { nPay.classList.add(c.reaches ? 'hit' : 'safe'); return; }
      (function round() {
        if (my !== gen || !onStart) return;
        travel('in', c.fromInput, my, function () {
          timer = setTimeout(function () {
            if (my !== gen) return;
            travel('llm', c.fromModel, my, function () {
              if (!c.reaches) nPay.classList.add('safe');
              timer = setTimeout(round, 900);
            });
          }, 350);
        });
      })();
    }

    function set(w) {
      where = w;
      Object.keys(guards).forEach(function (k) { guards[k].setAttribute('aria-pressed', String(k === where)); });
      stage.classList.toggle('placed', !!where);
      say(guardCase(where));
      loop();
    }

    Lab.onView(function (r) { onStart = r.view === 'start'; if (onStart) loop(); else { gen++; clearTimeout(timer); } });
    say(guardCase(null));
    api.ui = api.ui || {};
    api.ui.guard = function (w) { set(w); return { where: where, out: out.textContent, pay: nPay.className }; };
  })();

  // ---------------------------------------------------------------- 2: the race
  (function () {
    var stage = $('tz2'), out = $('tz2-out'), again = $('tz2-again');
    if (!stage) return;
    var order = [], busy = false, ui = {};

    T2.AGENTS.forEach(function (who, k) {
      var said = el('span', { 'class': 'said' });
      var btn = el('button', { type: 'button', onclick: function () { tap(who); } });
      var box = el('div', { 'class': 'tz-app ' + who }, [el('b', { text: 'Family ' + who }), said, btn]);
      ui[who] = { box: box, said: said, btn: btn, x: k === 0 ? 17 : 83 };
    });
    var num = el('span', { 'class': 'n', text: '1' }), unit = el('span', { text: 'place left' }), told = el('span', { 'class': 'told' });
    var reg = el('div', { 'class': 'tz-reg' }, [el('b', { text: 'Registry' }), num, unit, told]);
    var msg = el('div', { 'class': 'tz-msg' });
    [ui.A.box, reg, ui.B.box, msg].forEach(function (n) { stage.appendChild(n); });

    function draw(fresh) {
      var s = race(order);
      T2.AGENTS.forEach(function (who) {
        var a = s.apps[who], u = ui[who];
        u.said.textContent = a.accepted ? 'The place is ours.' : a.stopped ? 'It is taken.' : a.pc === 1 ? 'It is free.' : 'has not asked yet';
        u.said.className = 'said' + (a.accepted ? ' got' : a.stopped ? ' lost' : '');
        u.btn.textContent = a.pc === 0 ? 'Is it free?' : 'Book it';
        u.btn.style.visibility = a.done ? 'hidden' : '';
        u.btn.disabled = a.done || busy;
        u.btn.classList.toggle('idle', !a.done && !busy);
        if (fresh === who) pulse(u.said, 'new');
      });
      num.textContent = s.free ? '1' : '0';
      unit.textContent = s.free ? 'place left' : 'places left';
      told.textContent = s.accepted.length ? s.accepted.length + (s.accepted.length === 1 ? ' family' : ' families') + ' told yes' : '';
      reg.classList.toggle('bad', s.double);
      if (fresh && s.double) pulse(reg, 'alarm');
      again.hidden = !order.length;
      out.textContent = !order.length ? 'Nobody has asked yet.'
        : !s.over ? 'The registry answers every message as it arrives. Both apps still have steps to do.'
        : s.double ? 'One place, two families. Each app asked first and booked second; the order of the four messages decided. The demo checks every order and repairs the contract.'
        : 'Family ' + s.accepted[0] + ' has the place and the other family was told that it is taken. This order was safe. Try another one.';
    }

    function tap(who) {
      if (busy || race(order).apps[who].done) return;
      busy = true;
      draw();
      var u = ui[who];
      msg.className = 'tz-msg ' + who;
      slide(msg, u.x, 50, 300, function () {
        order.push(who);
        pulse(reg, 'got');
        slide(msg, 50, u.x, 300, function () {
          msg.style.opacity = 0;
          busy = false;
          draw(who);
        });
      });
    }

    again.addEventListener('click', function () { order = []; busy = false; draw(); });
    draw();
    api.ui = api.ui || {};
    api.ui.race = function (seq) { order = seq.slice(); busy = false; draw(); return { out: out.textContent, reg: reg.className, n: num.textContent }; };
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
