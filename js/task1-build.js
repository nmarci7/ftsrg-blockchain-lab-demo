/* Section 1, block "Build the system yourself": read a description, build its model on a canvas, have it
   checked, then guard it. Parts are dragged from a palette onto the canvas and moved by dragging; an arrow is
   drawn by dragging from the handle under a part onto another part. The accepted model is handed to the
   guard game as a level of its own, in the layout the player gave it. */
(function () {
  'use strict';
  var M = window.LabModel, Lab = window.Lab, $ = Lab.$, Game = window.LabTask1UI;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var NODE_H = 38, MAX_PARTS = 12, W = 340, H = 440, CHAR = 7.9, PAD = 26;
  var KINDS = [
    { id: 'source', label: 'Outside input', tag: 'OUTSIDE INPUT', word: 'Input', row: 44 },
    { id: 'llm', label: 'Language model', tag: 'LANGUAGE MODEL', word: 'Model', row: 150 },
    { id: 'det', label: 'Deterministic part', tag: 'DETERMINISTIC', word: 'Part', row: 256 },
    { id: 'output', label: 'Effect', tag: 'EFFECT', word: 'Effect', row: 372 }
  ];
  function kind(id) { return KINDS.filter(function (k) { return k.id === id; })[0]; }

  var store = Lab.load('t1.models', {});      // per case: { nodes (with x, y), edges, seq, accepted, fails, given }
  var cur = Math.min(Lab.load('t1.case', 0), M.CASES.length - 1);
  var sel = null;                             // a part id, or 'e:from>to'
  var past = {};                              // undo stack per case
  var last = null;                            // result of the last check, until the model changes
  var note = '';
  var drag = null;                            // a move or a connection in progress

  function C() { return M.CASES[cur]; }
  function place(s) {                         // models saved by an earlier version of the page have no positions
    if (s.nodes.every(function (n) { return n.x != null; })) return;
    var g = M.layout({ nodes: s.nodes, edges: s.edges });
    s.nodes.forEach(function (n) { var q = g.nodes.filter(function (x) { return x.id === n.id; })[0]; n.x = q.x; n.y = q.y + 10; });
  }
  function S() {
    var id = C().id;
    if (!store[id]) store[id] = { nodes: [], edges: [], seq: 1, accepted: false, fails: 0 };
    place(store[id]);
    return store[id];
  }
  function save() { Lab.save('t1.models', store); }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function svg(tag, attrs, text) {
    var n = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function part(id) { return S().nodes.filter(function (n) { return n.id === id; })[0]; }
  function q(name) { return '“' + name + '”'; }
  function label(n) { return n.name.length <= 15 ? n.name : n.name.slice(0, 14).replace(/\s+$/, '') + '…'; }
  function width(n) { return Math.max(64, Math.round(label(n).length * CHAR + PAD)); }
  function clamp(n) {
    var w = width(n) / 2;
    n.x = Math.round(Math.max(w + 3, Math.min(W - w - 3, n.x)));
    n.y = Math.round(Math.max(NODE_H / 2 + 16, Math.min(H - NODE_H / 2 - 22, n.y)));
  }
  // the model as the drawing code wants it
  function graphNow() {
    var s = S();
    return {
      nodes: s.nodes.map(function (n) { return { id: n.id, kind: n.kind, name: n.name, label: label(n), x: n.x, y: n.y, w: width(n) }; }),
      edges: s.edges.map(function (e) { return { id: e.from + '>' + e.to, from: e.from, to: e.to, via: [] }; })
    };
  }

  function remember() {
    var s = S(), stack = past[C().id] = past[C().id] || [];
    stack.push(JSON.stringify({ nodes: s.nodes, edges: s.edges, seq: s.seq }));
    if (stack.length > 40) stack.shift();
  }
  function changed(text) { last = null; note = text || ''; save(); render(); }

  // ---------------------------------------------------------------- editing
  function freeSpot(k) {
    var s = S(), xs = [170, 70, 270, 120, 220, 40, 300];
    for (var i = 0; i < xs.length; i++) {
      if (!s.nodes.some(function (n) { return Math.abs(n.x - xs[i]) < 70 && Math.abs(n.y - k.row) < 44; })) return { x: xs[i], y: k.row };
    }
    return { x: 170, y: k.row + 30 };
  }
  function addPart(kindId, x, y, name) {
    var s = S(), k = kind(kindId);
    if (s.accepted) return null;
    if (s.nodes.length >= MAX_PARTS) { note = 'Twelve parts are more than these descriptions need. Remove one first.'; render(); return null; }
    if (!name) {
      var no = s.nodes.filter(function (n) { return n.kind === kindId; }).length + 1;
      do { name = k.word + ' ' + (no++); } while (s.nodes.some(function (n) { return n.name === name; }));
    }
    if (x == null) { var spot = freeSpot(k); x = spot.x; y = spot.y; }
    remember();
    var n = { id: 'n' + (s.seq++), name: name, kind: kindId, x: x, y: y };
    clamp(n);
    s.nodes.push(n);
    sel = n.id;
    changed('Added: ' + k.label.toLowerCase() + '. Give it a name below, and drag from the dot under it to draw an arrow.');
    return n.id;
  }
  function connect(from, to) {
    var s = S();
    if (s.accepted || from === to || !part(from) || !part(to)) return;
    if (s.edges.some(function (e) { return e.from === from && e.to === to; })) { note = 'That arrow is already there.'; render(); return; }
    remember();
    s.edges.push({ from: from, to: to });
    sel = null;
    changed('Arrow drawn: ' + part(from).name + ' → ' + part(to).name + '.');
  }
  function tapPart(id, byKey) {
    var s = S();
    if (s.accepted) return;
    // with the keyboard there is no dragging: a part, then a second part, draws the arrow
    if (byKey && sel && sel !== id && sel.slice(0, 2) !== 'e:') { connect(sel, id); return; }
    sel = sel === id ? null : id;
    note = '';
    render();
  }
  function tapEdge(key) {
    if (S().accepted) return;
    sel = sel === 'e:' + key ? null : 'e:' + key;
    note = '';
    render();
  }
  function selectedEdge() {
    if (!sel || sel.slice(0, 2) !== 'e:') return null;
    var k = sel.slice(2);
    return S().edges.filter(function (e) { return e.from + '>' + e.to === k; })[0] || null;
  }
  function removeSelected() {
    var s = S(), e = selectedEdge();
    if (!sel) return;
    remember();
    if (e) s.edges = s.edges.filter(function (x) { return x !== e; });
    else {
      var id = sel;
      s.nodes = s.nodes.filter(function (n) { return n.id !== id; });
      s.edges = s.edges.filter(function (x) { return x.from !== id && x.to !== id; });
    }
    sel = null;
    changed('Removed.');
  }
  function reverseSelected() {
    var s = S(), e = selectedEdge();
    if (!e) return;
    if (s.edges.some(function (x) { return x.from === e.to && x.to === e.from; })) { note = 'The opposite arrow is already there.'; render(); return; }
    remember();
    var f = e.from; e.from = e.to; e.to = f;
    sel = 'e:' + e.from + '>' + e.to;
    changed('Arrow turned round.');
  }
  function setKind(kindId) {
    var n = part(sel);
    if (!n || n.kind === kindId) return;
    remember();
    n.kind = kindId;
    changed(q(n.name) + ' is now: ' + kind(kindId).label.toLowerCase() + '.');
  }
  function rename(text) {
    var s = S(), n = part(sel), name = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!n || !name || name === n.name) return;
    if (s.nodes.some(function (x) { return x !== n && x.name.toLowerCase() === name.toLowerCase(); })) { note = 'There is already a part called ' + q(name) + '.'; render(); return; }
    remember();
    n.name = name;
    clamp(n);
    changed('');
  }
  function undo() {
    var stack = past[C().id] || [], s = S();
    if (!stack.length) return;
    var old = JSON.parse(stack.pop());
    s.nodes = old.nodes; s.edges = old.edges; s.seq = old.seq;
    sel = null;
    changed('Undone.');
  }
  function startAgain() {
    var s = S();
    if (!s.nodes.length) return;
    remember();
    s.nodes = []; s.edges = [];
    sel = null;
    changed('The canvas is empty again.');
  }

  // ---------------------------------------------------------------- checking
  function sentenceList(ns) {
    if (ns.length === 1) return 'sentence ' + ns[0];
    return 'sentences ' + ns.slice(0, -1).join(', ') + ' and ' + ns[ns.length - 1];
  }
  var COUNT_TEXT = {
    source: ['An outside input is missing. Who, outside the organisation, writes something that the system reads?',
             'Your model has more outside inputs than the description. Data that the organisation maintains itself is not an outside input: draw it as a deterministic part.'],
    llm: ['A language model is missing. Count the places in the description where a language model reads, decides or writes.',
          'Your model has more language models than the description. A program that follows fixed rules is a deterministic part.'],
    output: ['An effect is missing. The line under the description lists what must not go wrong.',
             'Your model has more effects than the description asks you to protect. A part whose data is used further inside the system is a deterministic part, not an effect.']
  };
  function explain(res) {
    var s = S(), hints = s.fails >= 2, lines = [];
    res.issues.forEach(function (i) {
      if (i.type === 'empty') lines.push('The canvas is empty. Drag a part onto it from the row above.');
      else if (i.type === 'count') lines.push(COUNT_TEXT[i.kind][i.have < i.need ? 0 : 1]);
      else if (i.type === 'missing') lines.push(sentenceList(i.sentences).replace(/^s/, 'S') + (i.sentences.length > 1 ? ' describe' : ' describes') + ' a flow that is not in your model.' + (hints ? ' ' + C().hints[i.ref] : ''));
      else if (i.type === 'fewer') lines.push('The description has ' + i.need + ' separate ways from ' + q(part(i.from).name) + ' to ' + q(part(i.to).name) + '; your model has ' + i.have + '. Read ' + sentenceList(i.sentences) + ' again.' + (hints ? ' ' + C().hints[i.ref] : ''));
      else if (i.type === 'more') lines.push('Your model has ' + i.have + ' separate ways from ' + q(part(i.from).name) + ' to ' + q(part(i.to).name) + '; the description has ' + i.need + '.');
      else if (i.type === 'extra') lines.push('No sentence says that data flows from ' + q(part(i.from).name) + ' to ' + q(part(i.to).name) +
        (i.via.length ? ' (in your model it does, through ' + i.via.map(function (id) { return q(part(id).name); }).join(' and ') + ')' : '') + '.');
    });
    return lines;
  }

  function level() {
    var c = C(), s = S(), g = M.layout({ nodes: s.nodes, edges: s.edges });
    return {
      id: 'm-' + c.id, custom: true, title: c.title + ' · Guard your model', story: c.story, budget: c.budget, done: c.done,
      graph: { nodes: g.nodes, edges: g.edges },
      next: cur < M.CASES.length - 1 ? function () { go(cur + 1, true); } : function () { Lab.arc.go('design', 'deeper', true); },
      nextLabel: cur < M.CASES.length - 1 ? 'Next case' : 'Next: what the full method adds',
      onSolved: tabs
    };
  }

  function check() {
    var s = S();
    if (s.accepted) return;
    var res = M.match({ nodes: s.nodes, edges: s.edges }, C().ref);
    last = res;
    note = '';
    sel = null;
    if (res.ok) {
      s.accepted = true;
      save();
      render();
      Game.showCustom(level(), true);
      try { $('t1d-out').scrollIntoView({ block: 'start' }); } catch (e) { /* older browsers */ }
    } else {
      if (res.stage !== 'empty') s.fails++;
      save();
      render();
    }
    return res;
  }
  function loadReference() {
    var s = S(), ref = C().ref;
    remember();
    s.nodes = ref.nodes.map(function (n) { return { id: n.id, name: n.name, kind: n.kind }; });
    s.edges = ref.edges.map(function (e) { return { from: e.from, to: e.to }; });
    s.accepted = true; s.given = true;
    last = M.match({ nodes: s.nodes, edges: s.edges }, ref);
    sel = null; note = '';
    save();
    render();
    Game.showCustom(level(), true);
  }
  function reopen() {
    var s = S();
    s.accepted = false; s.given = false;
    last = null; note = '';
    save();
    Game.showCustom(null);
    render();
  }

  // the accepted model as a level of the guard game, in the layout it was built in
  function level() {
    var c = C(), g = graphNow();
    var top = Math.min.apply(null, g.nodes.map(function (n) { return n.y; }));
    g.nodes.forEach(function (n) { n.y = n.y - top + 34; });
    return {
      id: 'm-' + c.id, custom: true, tab: 'Your model', title: c.title + ' · Guard your model', story: c.story, budget: c.budget, done: c.done,
      graph: g,
      next: cur < M.CASES.length - 1 ? function () { go(cur + 1, true); } : function () { Lab.arc.go('design', 'deeper', true); },
      nextLabel: cur < M.CASES.length - 1 ? 'Next case' : 'Next: what the full method adds'
    };
  }

  function check() {
    var s = S();
    if (s.accepted) return;
    var res = M.match({ nodes: s.nodes, edges: s.edges }, C().ref);
    last = res;
    note = '';
    sel = null;
    if (res.ok) {
      s.accepted = true;
      save();
      render();
      Game.showCustom(level(), true);
      try { $('t1d-out').scrollIntoView({ block: 'start' }); } catch (e) { /* older browsers */ }
    } else {
      if (res.stage !== 'empty') s.fails++;
      save();
      render();
    }
    return res;
  }
  function loadReference() {
    var s = S(), ref = C().ref;
    remember();
    s.nodes = ref.nodes.map(function (n) { return { id: n.id, name: n.name, kind: n.kind }; });
    s.edges = ref.edges.map(function (e) { return { from: e.from, to: e.to }; });
    place(s);
    s.accepted = true; s.given = true;
    last = M.match({ nodes: s.nodes, edges: s.edges }, ref);
    sel = null; note = '';
    save();
    render();
    Game.showCustom(level(), true);
  }
  function reopen() {
    var s = S();
    s.accepted = false; s.given = false;
    last = null; note = '';
    save();
    Game.showCustom(null);
    render();
  }

  // ---------------------------------------------------------------- drawing
  function poly(cls, pts) {
    return svg('polyline', { 'class': cls, points: pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ') });
  }
  function portOf(n) { return { x: n.x, y: n.y + NODE_H / 2 + 9 }; }
  function nodeAt(p, except) {
    var hit = null;
    S().nodes.forEach(function (n) {
      if (n.id !== except && Math.abs(p.x - n.x) <= width(n) / 2 + 8 && Math.abs(p.y - n.y) <= NODE_H / 2 + 10) hit = n;
    });
    return hit;
  }
  function draw() {
    var s = S(), root = $('t1d-svg');
    clear(root);
    root.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    if (!s.nodes.length) {
      root.appendChild(svg('text', { x: W / 2, y: H / 2 - 10, 'class': 'empty' }, 'Drag a part from the row above'));
      root.appendChild(svg('text', { x: W / 2, y: H / 2 + 10, 'class': 'empty' }, 'onto this canvas.'));
      return;
    }
    var g = graphNow(), target = drag && drag.mode === 'connect' && drag.at ? nodeAt(drag.at, drag.from) : null;
    g.edges.forEach(function (e) {
      var pts = M.route(g, e, NODE_H), p2 = pts[pts.length - 1], p0 = pts[pts.length - 2];
      var dx = p2.x - p0.x, dy = p2.y - p0.y, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
      var line = pts.slice(0, -1).concat([{ x: p2.x - ux * 7, y: p2.y - uy * 7 }]);
      var on = sel === 'e:' + e.id, a = part(e.from), b = part(e.to);
      var grp = svg('g', { 'class': 'edge' + (on ? ' sel' : ''), tabindex: 0, role: 'button', 'aria-pressed': String(on), 'aria-label': 'Arrow from ' + a.name + ' to ' + b.name });
      grp.appendChild(poly('halo', line));
      grp.appendChild(poly('wire lv0', line));
      var bx = p2.x - ux * 9, by = p2.y - uy * 9;
      grp.appendChild(svg('polygon', { 'class': 'arrow lv0', points: [p2.x, p2.y, bx - uy * 4.5, by + ux * 4.5, bx + uy * 4.5, by - ux * 4.5].join(' ') }));
      grp.appendChild(poly('hit', pts));
      grp.addEventListener('click', function () { tapEdge(e.id); });
      grp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tapEdge(e.id); } });
      root.appendChild(grp);
    });
    if (drag && drag.mode === 'connect' && drag.at) {
      var from = portOf(part(drag.from));
      root.appendChild(svg('line', { 'class': 'rubber', x1: from.x, y1: from.y, x2: drag.at.x, y2: drag.at.y }));
    }
    g.nodes.forEach(function (n) {
      var w = n.w, on = sel === n.id;
      var grp = svg('g', { 'class': 'node ' + n.kind + (on ? ' sel' : '') + (target && target.id === n.id ? ' target' : ''), 'data-node': n.id, tabindex: 0, role: 'button', 'aria-pressed': String(on),
        'aria-label': n.name + ', ' + kind(n.kind).label + '. Drag to move it. Enter selects it; Enter on a second part draws an arrow to that part.' });
      grp.appendChild(svg('rect', { x: n.x - w / 2, y: n.y - NODE_H / 2, width: w, height: NODE_H, rx: 5 }));
      grp.appendChild(svg('text', { x: n.x, y: n.y + 0.5 }, n.label));
      grp.appendChild(svg('title', {}, n.name + ' (' + kind(n.kind).label.toLowerCase() + ')'));
      grp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tapPart(n.id, true); } });
      root.appendChild(grp);
      var p = portOf(n), port = svg('g', { 'class': 'port', 'data-port': n.id });
      port.appendChild(svg('circle', { 'class': 'reach', cx: p.x, cy: p.y, r: 15 }));
      port.appendChild(svg('circle', { cx: p.x, cy: p.y, r: 6.5 }));
      port.appendChild(svg('title', {}, 'Drag from here onto another part to draw an arrow'));
      root.appendChild(port);
    });
  }

  // ---------------------------------------------------------------- dragging on the canvas
  function toCanvas(ev) {
    var r = $('t1d-svg').getBoundingClientRect();
    return { x: (ev.clientX - r.left) * W / r.width, y: (ev.clientY - r.top) * H / r.height };
  }
  function closest(el, attr) {
    while (el && el.getAttribute) { if (el.getAttribute(attr)) return el.getAttribute(attr); el = el.parentNode; }
    return null;
  }
  (function () {
    var root = $('t1d-svg');
    root.addEventListener('pointerdown', function (ev) {
      if (S().accepted || (ev.button != null && ev.button > 0)) return;
      var p = toCanvas(ev), portId = closest(ev.target, 'data-port'), nodeId = closest(ev.target, 'data-node');
      if (portId) drag = { mode: 'connect', from: portId, at: p };
      else if (nodeId) { var n = part(nodeId); drag = { mode: 'move', id: nodeId, dx: p.x - n.x, dy: p.y - n.y, start: p, moved: false }; }
      else return;
      try { root.setPointerCapture(ev.pointerId); } catch (e) { /* older browsers */ }
      ev.preventDefault();
      if (portId) draw();
    });
    root.addEventListener('pointermove', function (ev) {
      if (!drag) return;
      var p = toCanvas(ev);
      if (drag.mode === 'connect') { drag.at = p; draw(); return; }
      if (!drag.moved && Math.abs(p.x - drag.start.x) + Math.abs(p.y - drag.start.y) < 5) return;
      if (!drag.moved) { remember(); drag.moved = true; }
      var n = part(drag.id);
      n.x = p.x - drag.dx; n.y = p.y - drag.dy;
      clamp(n);
      draw();
    });
    function end(ev) {
      if (!drag) return;
      var d = drag, p = toCanvas(ev);
      drag = null;
      if (d.mode === 'connect') {
        var t = nodeAt(p, d.from);
        if (t) connect(d.from, t.id); else render();
      } else if (d.moved) { last = null; note = ''; save(); render(); }
      else tapPart(d.id);
    }
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', function () { drag = null; render(); });
    // a finger on a part or on its handle must not scroll the page (for browsers that ignore touch-action on SVG)
    root.addEventListener('touchstart', function (ev) { if (closest(ev.target, 'data-port') || closest(ev.target, 'data-node')) ev.preventDefault(); }, { passive: false });
  })();

  // ---------------------------------------------------------------- the palette: drag a kind onto the canvas, or tap it
  (function () {
    var box = $('t1d-palette'), ghost = null, carried = null, dropped = false;
    KINDS.forEach(function (k) {
      var chip = Lab.el('button', { type: 'button', 'class': 'chipnode ' + k.id, 'aria-label': 'Add: ' + k.label }, [Lab.el('span', { text: k.label })]);
      chip.addEventListener('pointerdown', function (ev) {
        if (S().accepted || (ev.button != null && ev.button > 0)) return;
        carried = { kind: k.id, sx: ev.clientX, sy: ev.clientY, moved: false };
        try { chip.setPointerCapture(ev.pointerId); } catch (e) { /* older browsers */ }
      });
      chip.addEventListener('pointermove', function (ev) {
        if (!carried) return;
        if (!carried.moved && Math.abs(ev.clientX - carried.sx) + Math.abs(ev.clientY - carried.sy) < 6) return;
        carried.moved = true;
        if (!ghost) { ghost = Lab.el('div', { 'class': 'ghost chipnode ' + k.id }, [Lab.el('span', { text: k.label })]); document.body.appendChild(ghost); }
        ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
        var r = $('t1d-svg').getBoundingClientRect();
        $('t1d-svg').classList.toggle('over', ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom);
      });
      function finish(ev) {
        if (!carried) return;
        var c = carried;
        carried = null;
        if (ghost) { document.body.removeChild(ghost); ghost = null; }
        $('t1d-svg').classList.remove('over');
        if (!c.moved) return;                         // a tap: the click handler adds the part
        dropped = true;
        setTimeout(function () { dropped = false; }, 0);
        var r = $('t1d-svg').getBoundingClientRect();
        if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
          var p = toCanvas(ev);
          addPart(c.kind, p.x, p.y);
        }
      }
      chip.addEventListener('pointerup', finish);
      chip.addEventListener('pointercancel', function () { carried = null; if (ghost) { document.body.removeChild(ghost); ghost = null; } $('t1d-svg').classList.remove('over'); });
      chip.addEventListener('touchstart', function (ev) { ev.preventDefault(); }, { passive: false });
      chip.addEventListener('click', function () { if (!dropped) addPart(k.id); });
      // a tap on a touch screen: touchstart was cancelled above, so no click follows; add the part on pointerup instead
      chip.addEventListener('pointerup', function (ev) { if (ev.pointerType === 'touch' && !dropped) addPart(k.id); });
      box.appendChild(chip);
    });
  })();

  function tabs() {
    var box = $('t1d-cases');
    clear(box);
    M.CASES.forEach(function (c, i) {
      box.appendChild(Lab.el('button', { type: 'button', 'aria-pressed': String(i === cur), text: 'Case ' + (i + 1), onclick: function () { go(i); } }));
    });
  }

  function render() {
    var c = C(), s = S(), e = selectedEdge(), n = !e && sel ? part(sel) : null;
    tabs();
    $('t1d-title').textContent = c.title;
    $('t1d-protect').textContent = c.protect;
    var list = $('t1d-text');
    clear(list);
    c.text.forEach(function (t, i) {
      var mark = last && last.sentences ? last.sentences[i + 1] : null;
      list.appendChild(Lab.el('li', { 'class': s.accepted ? '' : mark || '', text: t }));
    });

    $('t1d-builder').hidden = s.accepted;
    $('t1d-actions').hidden = s.accepted;
    $('t1d-check').hidden = s.accepted;
    if (s.accepted) $('t1d-svg').setAttribute('hidden', ''); else $('t1d-svg').removeAttribute('hidden');   // an SVG element has no .hidden property
    if (!s.accepted) draw();

    $('t1d-reverse').disabled = !e;
    $('t1d-remove').disabled = !sel;
    $('t1d-undo').disabled = !(past[c.id] || []).length;
    $('t1d-clear').disabled = !s.nodes.length;
    var edit = $('t1d-edit'), row = $('t1d-kind-row'), name = $('t1d-name');
    edit.hidden = s.accepted || !n;
    clear(row);
    if (n) {
      if (document.activeElement !== name) name.value = n.name;
      KINDS.forEach(function (k) {
        row.appendChild(Lab.el('button', { type: 'button', 'aria-pressed': String(k.id === n.kind), text: k.label, onclick: function () { setKind(k.id); } }));
      });
    }

    $('t1d-selected').hidden = s.accepted;
    $('t1d-selected').textContent = note ? note :
      e ? 'Selected: the arrow ' + part(e.from).name + ' → ' + part(e.to).name + '.' :
      n ? 'Selected: ' + q(n.name) + ', ' + kind(n.kind).label.toLowerCase() + '.' :
      s.nodes.length ? s.nodes.length + (s.nodes.length === 1 ? ' part, ' : ' parts, ') + s.edges.length + (s.edges.length === 1 ? ' arrow.' : ' arrows.') + ' Tap a part or an arrow to change it.' : '';

    var out = $('t1d-out');
    clear(out);
    if (s.accepted) {
      var box = Lab.el('div', { 'class': 'result good' }, [document.createTextNode(s.given ? 'A reference model is loaded.' : 'Accepted.')]);
      box.appendChild(Lab.el('p', { text: s.given ?
        'This is one reading of the description, not the only one. A model with other deterministic parts in between can say the same thing.' :
        'Your model has the same flows between outside inputs, language models and effects as the description: ' + s.nodes.length + ' parts, ' + s.edges.length + ' arrows.' }));
      box.appendChild(Lab.el('p', { 'class': 'small', text: 'Which deterministic parts you drew in between is your choice. It does not change where a failure can travel. It does change where a guard can stand. The model is below: guard it.' }));
      box.appendChild(Lab.el('p', {}, [Lab.el('button', { type: 'button', 'class': 'quiet', text: 'Change the model', onclick: reopen })]));
      out.appendChild(box);
    } else if (last && !last.ok) {
      var lines = explain(last);
      var bad = Lab.el('div', { 'class': 'result' }, [document.createTextNode(last.stage === 'flows' ? 'Not accepted yet. The parts fit the description, the flows do not:' : 'Not accepted yet.')]);
      var ul = Lab.el('ul', { 'class': 'plain' });
      lines.forEach(function (t) { ul.appendChild(Lab.el('li', { text: t })); });
      bad.appendChild(ul);
      if (last.stage === 'flows' && Object.keys(last.sentences).some(function (k) { return last.sentences[k] === 'miss'; })) {
        bad.appendChild(Lab.el('p', { 'class': 'small', text: 'The sentences in question are marked in the description above.' }));
      }
      out.appendChild(bad);
      if (s.fails >= 3) {
        out.appendChild(Lab.el('p', { 'class': 'small' }, ['Stuck? ', Lab.el('button', { type: 'button', 'class': 'quiet', text: 'Show a reference model', onclick: loadReference })]));
      }
    }
  }

  function go(i, scroll) {
    cur = i;
    Lab.save('t1.case', cur);
    sel = null; last = null; note = '';
    enter();
    if (scroll) { try { $('t1d-cases').scrollIntoView({ block: 'start' }); } catch (e) { /* older browsers */ } }
  }

  // called whenever the block comes on screen
  function enter() {
    render();
    if (S().accepted) Game.showCustom(level(), false); else Game.showCustom(null);
  }

  $('t1d-name').addEventListener('change', function () { rename(this.value); });
  $('t1d-name').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); this.blur(); } });
  $('t1d-remove').addEventListener('click', removeSelected);
  $('t1d-reverse').addEventListener('click', reverseSelected);
  $('t1d-undo').addEventListener('click', undo);
  $('t1d-clear').addEventListener('click', startAgain);
  $('t1d-check').addEventListener('click', check);

  window.LabBuild = {
    enter: enter, go: go, check: check, reference: loadReference, reopen: reopen,
    // for automated checks: build a model without synthesising drags
    set: function (model) { var s = S(); s.nodes = model.nodes; s.edges = model.edges; s.seq = 100; s.accepted = false; place(s); changed(''); Game.showCustom(null); },
    add: function (name, kindId, x, y) { return addPart(kindId, x, y, name); },
    connect: connect, move: function (id, x, y) { var n = part(id); n.x = x; n.y = y; clamp(n); changed(''); },
    tap: tapPart, tapEdge: tapEdge, remove: removeSelected, reverse: reverseSelected, undo: undo, rename: rename,
    state: function () { var s = S(); return { caseId: C().id, nodes: s.nodes, edges: s.edges, accepted: s.accepted, fails: s.fails, last: last, sel: sel }; }
  };
})();
