/* Task 1, part D: read a description, build its model, have it checked, then guard it.
   The accepted model is handed to the guard game of parts B and C as a level of its own. */
(function () {
  'use strict';
  var M = window.LabModel, Lab = window.Lab, $ = Lab.$, Game = window.LabTask1UI;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var NODE_H = 38, MAX_PARTS = 12;
  var KINDS = [
    { id: 'source', label: 'Outside input', tag: 'OUTSIDE INPUT' },
    { id: 'llm', label: 'Language model', tag: 'LANGUAGE MODEL' },
    { id: 'det', label: 'Deterministic part', tag: 'DETERMINISTIC' },
    { id: 'output', label: 'Effect', tag: 'EFFECT' }
  ];
  function kind(id) { return KINDS.filter(function (k) { return k.id === id; })[0]; }

  var store = Lab.load('t1.models', {});      // per case: { nodes, edges, seq, accepted, fails, given }
  var cur = Math.min(Lab.load('t1.case', 0), M.CASES.length - 1);
  var sel = null;                             // a part id, or 'e:from>to'
  var past = {};                              // undo stack per case
  var last = null;                            // result of the last check, until the model changes
  var note = '';

  function C() { return M.CASES[cur]; }
  function S() {
    var id = C().id;
    if (!store[id]) store[id] = { nodes: [], edges: [], seq: 1, accepted: false, fails: 0 };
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

  function remember() {
    var s = S(), stack = past[C().id] = past[C().id] || [];
    stack.push(JSON.stringify({ nodes: s.nodes, edges: s.edges, seq: s.seq }));
    if (stack.length > 40) stack.shift();
  }
  function changed(text) { last = null; note = text || ''; save(); render(); }

  // ---------------------------------------------------------------- editing
  function addPart(kindId) {
    var s = S(), input = $('t1d-name'), name = input.value.trim().replace(/\s+/g, ' ');
    if (!name) { note = 'Type a name for the part first.'; render(); input.focus(); return; }
    if (s.nodes.some(function (n) { return n.name.toLowerCase() === name.toLowerCase(); })) { note = 'There is already a part called ' + q(name) + '.'; render(); return; }
    if (s.nodes.length >= MAX_PARTS) { note = 'Twelve parts are more than these descriptions need. Remove one first.'; render(); return; }
    remember();
    s.nodes.push({ id: 'n' + (s.seq++), name: name, kind: kindId });
    input.value = '';
    sel = null;
    changed('Added ' + q(name) + ' as ' + kind(kindId).label.toLowerCase() + '.');
  }
  function tapPart(id) {
    var s = S();
    if (s.accepted) return;
    if (sel && sel !== id && sel.slice(0, 2) !== 'e:') {
      var from = sel;
      sel = null;
      if (s.edges.some(function (e) { return e.from === from && e.to === id; })) { note = 'That arrow is already there.'; render(); return; }
      remember();
      s.edges.push({ from: from, to: id });
      changed('Arrow drawn: ' + part(from).name + ' → ' + part(id).name + '.');
      return;
    }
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
    changed('The model is empty again.');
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
      if (i.type === 'empty') lines.push('The model is empty. Type a name, then choose the kind of the part.');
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

  // ---------------------------------------------------------------- drawing
  function poly(cls, pts) {
    return svg('polyline', { 'class': cls, points: pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ') });
  }
  function draw() {
    var s = S(), root = $('t1d-svg');
    clear(root);
    if (!s.nodes.length) {
      root.setAttribute('viewBox', '0 0 340 70');
      root.appendChild(svg('text', { x: 170, y: 38, 'class': 'empty' }, 'No parts yet.'));
      return;
    }
    var g = M.layout({ nodes: s.nodes, edges: s.edges });
    root.setAttribute('viewBox', '0 -16 340 ' + (g.height - 8));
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
    g.nodes.forEach(function (n) {
      var w = M.nodeW(n), on = sel === n.id;
      var grp = svg('g', { 'class': 'node ' + n.kind + (on ? ' sel' : ''), tabindex: 0, role: 'button', 'aria-pressed': String(on), 'aria-label': n.name + ', ' + kind(n.kind).label });
      grp.appendChild(svg('text', { x: n.x, y: n.y - NODE_H / 2 - 6, 'class': 'kind' }, kind(n.kind).tag));
      grp.appendChild(svg('rect', { x: n.x - w / 2, y: n.y - NODE_H / 2, width: w, height: NODE_H, rx: 5 }));
      grp.appendChild(svg('text', { x: n.x, y: n.y + 0.5 }, n.label));
      grp.appendChild(svg('title', {}, n.name + ' (' + kind(n.kind).label.toLowerCase() + ')'));
      grp.addEventListener('click', function () { tapPart(n.id); });
      grp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tapPart(n.id); } });
      root.appendChild(grp);
    });
  }

  function tabs() {
    var box = $('t1d-cases');
    clear(box);
    M.CASES.forEach(function (c, i) {
      box.appendChild(Lab.el('button', {
        type: 'button', 'aria-pressed': String(i === cur),
        text: 'Case ' + (i + 1) + (Game.solved('m-' + c.id) ? ' ✓' : ''),
        onclick: function () { go(i); }
      }));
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
    var row = $('t1d-kind-row');
    clear(row);
    row.hidden = s.accepted || !n;
    if (n) KINDS.forEach(function (k) {
      row.appendChild(Lab.el('button', { type: 'button', 'aria-pressed': String(k.id === n.kind), text: k.label, onclick: function () { setKind(k.id); } }));
    });

    $('t1d-selected').hidden = s.accepted;
    $('t1d-selected').textContent = note ? note :
      e ? 'Selected: the arrow ' + part(e.from).name + ' → ' + part(e.to).name + '.' :
      n ? 'Selected: ' + q(n.name) + ', ' + kind(n.kind).label.toLowerCase() + '. Tap another part to draw an arrow to it, or change its kind below.' :
      s.nodes.length ? s.nodes.length + (s.nodes.length === 1 ? ' part, ' : ' parts, ') + s.edges.length + (s.edges.length === 1 ? ' arrow.' : ' arrows.') : '';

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

  // called whenever part D comes on screen
  function enter() {
    render();
    if (S().accepted) Game.showCustom(level(), false); else Game.showCustom(null);
  }

  var kindBox = $('t1d-kinds');
  KINDS.forEach(function (k) {
    kindBox.appendChild(Lab.el('button', { type: 'button', text: '+ ' + k.label, onclick: function () { addPart(k.id); } }));
  });
  $('t1d-remove').addEventListener('click', removeSelected);
  $('t1d-reverse').addEventListener('click', reverseSelected);
  $('t1d-undo').addEventListener('click', undo);
  $('t1d-clear').addEventListener('click', startAgain);
  $('t1d-check').addEventListener('click', check);

  window.LabBuild = {
    enter: enter, go: go, check: check, reference: loadReference, reopen: reopen,
    // for automated checks: build a model without synthesising taps
    set: function (model) { var s = S(); s.nodes = model.nodes; s.edges = model.edges; s.seq = 100; s.accepted = false; changed(''); Game.showCustom(null); },
    add: function (name, kindId) { $('t1d-name').value = name; addPart(kindId); },
    tap: tapPart, tapEdge: tapEdge, remove: removeSelected, reverse: reverseSelected, undo: undo,
    state: function () { var s = S(); return { caseId: C().id, nodes: s.nodes, edges: s.edges, accepted: s.accepted, fails: s.fails, last: last }; }
  };

  if (Game.step() === 'd') enter();
})();
