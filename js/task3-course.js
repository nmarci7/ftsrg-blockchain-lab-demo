/* Task 3, part A: a workbench for small circuits. The code is the single source; the picture is drawn
   from it, and the picture's buttons append lines to it. Witness check on every change, and a real
   Groth16 set-up, proof and verification for whatever circuit is on the screen. */
(function () {
  'use strict';
  var Lab = window.Lab, $ = Lab.$, E = window.LabCircuit, Z = window.LabZk;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var MAX_ROWS = 64;                           // what the embedded powers of tau can carry

  var LESSONS = [
    {
      id: 'ex', tab: 'Intro', title: 'Example · A secret root',
      task: 'Statement: "I know a number x with x³ + x + 5 = y", for the public value y = 35. The formula multiplies twice, so it is cut into two named steps and one final constraint. Find the x for which every constraint holds. Then write x * x * x in a single line and read what the compiler answers.',
      hint: 'A small whole number is enough.',
      code: 'secret x;\npublic y;\nsignal x2 <== x * x;\nsignal x3 <== x2 * x;\ny === x3 + x + 5;\n',
      inputs: { y: '35' },
      after: 'This witness satisfies all three constraints. Scroll down and make a proof for it: the verifier will see y = 35 and never x.'
    },
    {
      id: 'l1', tab: '1', title: 'Lesson 1 · Two factors',
      task: 'Statement: "I know two numbers a and b whose product is the public number n." The inputs are declared. Add the constraint that is missing, find a witness for n = 91, then check your circuit.',
      hint: 'One line is enough: a * b === n;  In the picture: tap a, tap b, then "A × B"; tap the new box, tap n, then "A must equal B".',
      code: 'secret a, b;\npublic n;\n',
      inputs: { n: '91' },
      spec: { secret: ['a', 'b'], public: ['n'], cases: [
        { in: { a: 7, b: 13, n: 91 }, ok: true }, { in: { a: 3, b: 5, n: 15 }, ok: true },
        { in: { a: 7, b: 13, n: 90 }, ok: false }, { in: { a: 2, b: 2, n: 5 }, ok: false }] },
      after: 'Correct. Now enter a = 1 and b = 91: that witness passes too. The circuit says "a product", not "a proper factorisation". A proof shows exactly what the constraints say and nothing more. Lesson 3 has the tool for excluding 1.'
    },
    {
      id: 'l2', tab: '2', title: 'Lesson 2 · A number in two bits',
      task: 'Statement: "I know a number x between 0 and 3." A constraint cannot say "less than". The way around it: write x with two bits b0 and b1, force each bit to be 0 or 1, and tie x to them.',
      hint: 'A signal b is a bit exactly when b * (b - 1) === 0. Then: x === b0 + 2 * b1;',
      code: 'secret x, b0, b1;\n',
      inputs: {},
      spec: { secret: ['x', 'b0', 'b1'], public: [], cases: [
        { in: { x: 0, b0: 0, b1: 0 }, ok: true }, { in: { x: 1, b0: 1, b1: 0 }, ok: true },
        { in: { x: 2, b0: 0, b1: 1 }, ok: true }, { in: { x: 3, b0: 1, b1: 1 }, ok: true },
        { in: { x: 2, b0: 2, b1: 0 }, ok: false }, { in: { x: 5, b0: 1, b1: 2 }, ok: false },
        { in: { x: 3, b0: 1, b1: 0 }, ok: false }, { in: { x: 7, b0: 1, b1: 3 }, ok: false }] },
      after: 'Correct: three constraints for a range of four values. A range of 2ⁿ values costs n + 1 constraints. The queens circuit does this with three bits for each column number.'
    },
    {
      id: 'l3', tab: '3', title: 'Lesson 3 · Not equal',
      task: 'Statement: "I know two different numbers a and b." A constraint cannot say "not equal" either. But modulo a prime, a − b has an inverse exactly when it is not zero. Let the prover compute that inverse with <--, where division is allowed, and then constrain it.',
      hint: 'signal inv <-- 1 / (a - b);  and then:  (a - b) * inv === 1;',
      code: 'secret a, b;\n',
      inputs: {},
      spec: { secret: ['a', 'b'], public: [], cases: [
        { in: { a: 3, b: 5 }, ok: true }, { in: { a: 0, b: 7 }, ok: true }, { in: { a: 9, b: 2 }, ok: true },
        { in: { a: 4, b: 4 }, ok: false }, { in: { a: 0, b: 0 }, ok: false }] },
      after: 'Correct. The <-- line only tells the prover how to find a value. The === line is all the verifier relies on: delete it and check again. Forgetting that line is the classic bug in real circuits; lesson 5 lets you hunt one.'
    },
    {
      id: 'l4', tab: '4', title: 'Lesson 4 · One of two',
      task: 'Statement: "My secret v is one of the two public values p and q, and I do not say which." A product is zero exactly when one of its factors is zero. That turns "or" into a single constraint.',
      hint: '(v - p) * (v - q) === 0;',
      code: 'secret v;\npublic p, q;\n',
      inputs: { p: '5', q: '9' },
      spec: { secret: ['v'], public: ['p', 'q'], cases: [
        { in: { v: 5, p: 5, q: 9 }, ok: true }, { in: { v: 9, p: 5, q: 9 }, ok: true }, { in: { v: 4, p: 4, q: 4 }, ok: true },
        { in: { v: 7, p: 5, q: 9 }, ok: false }, { in: { v: 0, p: 5, q: 9 }, ok: false }] },
      after: 'Correct. Make a proof with v = 5 and one with v = 9: the verifier sees p, q and 256 bytes, and cannot tell the two apart. With a longer list this is a membership proof: "I am one of the people on this list", without saying who. Real systems replace the long product by a hash tree.'
    },
    {
      id: 'l5', tab: '5', title: 'Lesson 5 · Find the missing check', board: 4, next: 'queens',
      task: 'This is the circuit of the queens board at size 4: four secret column numbers, one per row. Somebody deleted one check. The circuit still compiles, and both real solutions still pass, so no honest user will ever notice. Press "Check my circuit" to get a board it wrongly accepts, look at the board, and put the missing lines back.',
      hint: 'Every pair of rows needs three checks: the difference of the columns is not 0, not the distance of the rows, and not minus that distance. Compare the last block with the first.',
      code: queens4('23p'),
      inputs: { c0: '1', c1: '3', c2: '0', c3: '2' },
      spec: { secret: ['c0', 'c1', 'c2', 'c3'], public: [], cases: [
        { in: { c0: 1, c1: 3, c2: 0, c3: 2 }, ok: true }, { in: { c0: 2, c1: 0, c2: 3, c3: 1 }, ok: true },
        { in: { c0: 0, c1: 0, c2: 3, c3: 1 }, ok: false }, { in: { c0: 0, c1: 1, c2: 3, c3: 2 }, ok: false },
        { in: { c0: 1, c1: 3, c2: 0, c3: 6 }, ok: false }, { in: { c0: 3, c1: 0, c2: 2, c3: 1 }, ok: false },
        { in: { c0: 2, c1: 1, c2: 3, c3: 0 }, ok: false }, { in: { c0: 0, c1: 3, c2: 1, c3: 2 }, ok: false }] },
      after: 'Fixed. A circuit with a missing constraint accepts everything a correct one accepts, so testing with honest inputs never finds the gap. Only a board built to slip through does. This kind of bug, an under-constrained circuit, is the most common serious flaw in real zero-knowledge applications. Part B runs the same circuit at size 8.'
    },
    {
      id: 'free', tab: 'Free', title: 'Free · Your own statement',
      task: 'Write any circuit of up to 60 constraints and prove it. The starting point says: "I know a and b with a² + b² = c²", for a public c.',
      hint: 'Ideas: a number whose square is public; three numbers that add up to a public sum and are all different; a value that is one of two public values, without saying which: (v - p) * (v - q) === 0.',
      code: 'secret a, b;\npublic c;\nsignal a2 <== a * a;\nsignal b2 <== b * b;\na2 + b2 === c * c;\n',
      inputs: { c: '5' }
    }
  ];

  // the 4-queens circuit as text; `skip` leaves out one check, for example '23p' = rows 2 and 3, difference + 1
  function queens4(skip) {
    var L = ['secret c0, c1, c2, c3;', '', '// each column number is 0, 1, 2 or 3'];
    for (var r = 0; r < 4; r++) L.push('signal u' + r + ' <== c' + r + ' * (c' + r + ' - 1);', 'signal v' + r + ' <== (c' + r + ' - 2) * (c' + r + ' - 3);', 'u' + r + ' * v' + r + ' === 0;');
    for (var i = 0; i < 4; i++) for (var j = i + 1; j < 4; j++) {
      var d = 'd' + i + j, k = j - i;
      L.push('', '// rows ' + i + ' and ' + j + ': not one column, not one diagonal', 'signal ' + d + ' <== c' + i + ' - c' + j + ';');
      [['e', d], ['p', '(' + d + ' - ' + k + ')'], ['m', '(' + d + ' + ' + k + ')']].forEach(function (x) {
        if (skip === '' + i + j + x[0]) return;
        L.push('signal ' + x[0] + i + j + ' <-- 1 / ' + x[1] + ';', x[1] + ' * ' + x[0] + i + j + ' === 1;');
      });
    }
    return L.join('\n') + '\n';
  }

  var cur = 0, selected = [];
  var codes = Lab.load('zc.codes', {}), inputs = Lab.load('zc.inputs', {}), passed = Lab.load('zc.done', {});
  var compiled = null, wit = null, proofState = null;

  function L() { return LESSONS[cur]; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function svg(tag, attrs, text) {
    var n = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function vals() { if (!inputs[L().id]) inputs[L().id] = Object.assign({}, L().inputs); return inputs[L().id]; }
  function cut(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  // ------------------------------------------------------------------ the picture
  function layout(c) {
    var nodes = [], byName = {};
    c.signals.forEach(function (s, id) {
      if (id === 0) return;
      var n = { key: s.name, sig: s, id: id, deps: s.deps || [], layer: 0,
                kind: s.kind === 'signal' ? (s.how === '<--' ? 'hint' : 'gate') : s.kind };
      nodes.push(n); byName[s.name] = n;
    });
    c.checks.forEach(function (k, i) { nodes.push({ key: '#' + i, check: k, deps: k.deps, kind: 'check', layer: 0 }); });
    nodes.forEach(function (n) {
      if (n.kind === 'secret' || n.kind === 'public') return;
      n.layer = 1 + Math.max.apply(null, [0].concat(n.deps.map(function (d) { return byName[d] ? byName[d].layer : 0; })));
    });
    // rows: one per layer, wrapped when the boxes do not fit side by side
    var W = 284, LEFT = 28, GAP = 8, rows = [],   // boxes keep clear of the margins, where long wires run
        maxLayer = Math.max.apply(null, [0].concat(nodes.map(function (n) { return n.layer; })));
    for (var l = 0; l <= maxLayer; l++) {
      var row = [], used = 0;
      nodes.filter(function (n) { return n.layer === l; }).forEach(function (n) {
        n.lines = labels(n);
        n.w = Math.min(160, Math.max(58, Math.round(Math.max(n.lines[0].length * 7.4, n.lines[1].length * 5.9) + 20)));
        if (row.length && used + GAP + n.w > W) { rows.push(row); row = []; used = 0; }
        row.push(n); used += (row.length > 1 ? GAP : 0) + n.w;
      });
      if (row.length) rows.push(row);
    }
    rows.forEach(function (row, r) {
      var total = row.reduce(function (s, n) { return s + n.w; }, 0) + GAP * (row.length - 1), x = LEFT + (W - total) / 2;
      row.forEach(function (n) { n.x = x + n.w / 2; n.y = 28 + r * 64; n.row = r; x += n.w + GAP; });
    });
    return { nodes: nodes, byName: byName, height: Math.max(70, rows.length * 64 + 4) };
  }
  function labels(n) {
    if (n.kind === 'check') {
      var ok = wit && wit.ready ? wit.checks[n.check.index] : null;
      return [cut(n.check.text, 22), ok === null ? 'constraint' : ok ? '✓ holds' : '✗ fails'];
    }
    var v = wit && wit.ready ? ' = ' + E.show(wit.vals[n.id]) : '';
    var second = n.kind === 'secret' ? 'secret' : n.kind === 'public' ? 'public' : cut(n.sig.exprText, 24);
    return [n.key + v, second];
  }

  // one path per dependency; a wire that skips a row runs down the left or right margin instead of behind boxes
  function wires(lay) {
    var edges = [];
    lay.nodes.forEach(function (n) { n.ins = []; n.outs = []; });
    lay.nodes.forEach(function (n) {
      n.deps.forEach(function (d) { var from = lay.byName[d]; if (from) { var e = { from: from, to: n }; edges.push(e); from.outs.push(e); n.ins.push(e); } });
    });
    function spread(node, list, e) {
      var k = list.length, step = k > 1 ? Math.min(16, (node.w - 18) / (k - 1)) : 0;
      return node.x + (list.indexOf(e) - (k - 1) / 2) * step;
    }
    lay.nodes.forEach(function (n) {
      n.outs.sort(function (a, b) { return a.to.x - b.to.x || a.to.row - b.to.row; });
      n.ins.sort(function (a, b) { return a.from.x - b.from.x || b.from.row - a.from.row; });
    });
    var lanes = { L: 0, R: 0 }, flip = false;
    return edges.map(function (e) {
      var x1 = spread(e.from, e.from.outs, e), y1 = e.from.y + 20, x2 = spread(e.to, e.to.ins, e), y2 = e.to.y - 20;
      if (e.to.row - e.from.row <= 1) return 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + (y1 + 14) + ' ' + x2 + ' ' + (y2 - 14) + ' ' + x2 + ' ' + y2;
      var side = e.from.x < 168 ? 'L' : e.from.x > 172 ? 'R' : ((flip = !flip) ? 'L' : 'R');
      var lx = side === 'L' ? 22 - 8 * (lanes.L++ % 3) : 318 + 8 * (lanes.R++ % 3);
      return 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + (y1 + 26) + ' ' + lx + ' ' + (y1 + 4) + ' ' + lx + ' ' + (y1 + 38) +
        ' L' + lx + ' ' + (y2 - 38) + ' C' + lx + ' ' + (y2 - 4) + ' ' + x2 + ' ' + (y2 - 26) + ' ' + x2 + ' ' + y2;
    });
  }

  function draw() {
    var rootEl = $('zc-svg');
    clear(rootEl);
    if (!compiled || compiled.signals.length < 2) {
      rootEl.setAttribute('viewBox', '0 0 340 60');
      rootEl.appendChild(svg('text', { x: 170, y: 32, 'class': 'empty' }, 'No signal yet. Add an input.'));
      return;
    }
    if (compiled.signals.length - 1 + compiled.checks.length > 26) {
      rootEl.setAttribute('viewBox', '0 0 340 60');
      rootEl.appendChild(svg('text', { x: 170, y: 32, 'class': 'empty' }, 'Too large to draw: ' + (compiled.signals.length - 1) + ' signals, ' + compiled.constraints.length + ' constraints.'));
      return;
    }
    var lay = layout(compiled);
    rootEl.setAttribute('viewBox', '0 0 340 ' + lay.height);
    rootEl.classList.toggle('live', !!(wit && wit.ready));
    wires(lay).forEach(function (d) { rootEl.appendChild(svg('path', { 'class': 'cwire', d: d })); });
    lay.nodes.forEach(function (n) {
      var state = '';
      if (n.kind === 'check' && wit && wit.ready) state = wit.checks[n.check.index] ? ' ok' : ' bad';
      var isSel = selected.indexOf(n.key) >= 0, pick = n.kind !== 'check';
      var attrs = { 'class': 'cnode ' + n.kind + state + (isSel ? ' sel' : '') };
      if (pick) { attrs.tabindex = 0; attrs.role = 'button'; attrs['aria-pressed'] = String(isSel); attrs['aria-label'] = n.lines.join(', '); }
      var g = svg('g', attrs);
      g.style.animationDelay = Math.round(n.y * 1.6) + 'ms';   // rows further down light up later
      g.appendChild(svg('rect', { x: n.x - n.w / 2, y: n.y - 20, width: n.w, height: 40, rx: n.kind === 'check' ? 20 : 5 }));
      g.appendChild(svg('text', { x: n.x, y: n.y - 6, 'class': 'l1' }, n.lines[0]));
      g.appendChild(svg('text', { x: n.x, y: n.y + 10, 'class': 'l2' }, n.lines[1]));
      if (isSel) g.appendChild(svg('text', { x: n.x - n.w / 2 + 9, y: n.y - 23, 'class': 'tagsel' }, selected.indexOf(n.key) === 0 ? 'A' : 'B'));
      if (pick) {
        var toggle = function () {
          var at = selected.indexOf(n.key);
          if (at >= 0) selected.splice(at, 1);
          else if (selected.length < 2) selected.push(n.key);
          else selected = [n.key];
          draw(); selectionText();
        };
        g.addEventListener('click', toggle);
        g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(); } });
      }
      rootEl.appendChild(g);
    });
  }
  function selectionText(msg) {
    var t;
    if (msg) t = msg;
    else if (!selected.length) t = 'Tap a box to make it A. Tap a second box for B.';
    else if (selected.length === 1) t = 'A = ' + selected[0] + '. For B: tap a second box, type a number, or leave it and B is ' + selected[0] + ' again.';
    else t = 'A = ' + selected[0] + ', B = ' + selected[1] + '. Choose an operation.';
    $('zc-selected').textContent = t;
  }

  // ------------------------------------------------------------------ builder: every button appends a line of code
  function append(line) {
    var area = $('zc-code'), text = area.value.replace(/\s+$/, '');
    area.value = (text ? text + '\n' : '') + line + '\n';
    $('zc-name').value = ''; $('zc-num').value = '';
    selected = [];
    changed();
  }
  function fresh(candidates) {
    var typed = $('zc-name').value.trim();
    if (typed) return typed;
    var taken = compiled ? compiled.env : {};
    for (var i = 0; i < candidates.length; i++) if (!(candidates[i] in taken)) return candidates[i];
    for (var k = 1; ; k++) if (!(('t' + k) in taken)) return 't' + k;
  }
  $('zc-add-secret').addEventListener('click', function () { append('secret ' + fresh(['x', 'a', 'b', 'c', 'd', 'e']) + ';'); });
  $('zc-add-public').addEventListener('click', function () { append('public ' + fresh(['y', 'n', 'm', 'p', 'q']) + ';'); });
  document.querySelectorAll('#zk-course [data-op]').forEach(function (b) {
    b.addEventListener('click', function () {
      var op = b.getAttribute('data-op'), num = $('zc-num').value.trim();
      if (!selected.length) { selectionText('Tap a box in the picture first: it becomes A.'); return; }
      if (num && !/^-?[0-9]+$/.test(num)) { selectionText('The number for B must be a whole number.'); return; }
      var A = selected[0], B = selected[1] || num || (op === '===' ? '' : A);
      if (!B) { selectionText('"A must equal B" needs a second box or a number.'); return; }
      if (op === '===') append(A + ' === ' + B + ';');
      else append('signal ' + fresh([]) + ' <== ' + A + ' ' + op + ' ' + B + ';');
    });
  });
  $('zc-undo').addEventListener('click', function () {
    var lines = $('zc-code').value.replace(/\s+$/, '').split('\n');
    lines.pop();
    $('zc-code').value = lines.length ? lines.join('\n') + '\n' : '';
    selected = [];
    changed();
  });
  $('zc-restart').addEventListener('click', function () {
    $('zc-code').value = L().code;
    inputs[L().id] = Object.assign({}, L().inputs);
    selected = [];
    $('zc-check-out').textContent = '';
    changed();
  });
  $('zc-code').addEventListener('input', function () { selected = []; changed(); });

  // ------------------------------------------------------------------ compile, witness
  function changed() {
    codes[L().id] = $('zc-code').value;
    Lab.save('zc.codes', codes);
    compiled = E.compile($('zc-code').value);
    selected = selected.filter(function (k) { return k in compiled.env; });
    var msgs = $('zc-msgs');
    clear(msgs);
    compiled.errors.forEach(function (e) { msgs.appendChild(Lab.el('li', { 'class': 'err' }, [Lab.el('b', { text: 'Line ' + e.line + ': ' }), e.msg + (/;$/.test(e.msg) ? '' : '.')])); });
    if (compiled.ok) compiled.warnings.forEach(function (w) { msgs.appendChild(Lab.el('li', { 'class': 'warn' }, [Lab.el('b', { text: 'Line ' + w.line + ': ' }), w.msg + '.'])); });
    if (compiled.ok && !compiled.warnings.length && compiled.constraints.length) {
      msgs.appendChild(Lab.el('li', { 'class': 'fine', text: 'Compiles: ' + (compiled.signals.length - 1) + ' signals, ' + compiled.constraints.length + (compiled.constraints.length === 1 ? ' constraint.' : ' constraints.') }));
    }
    inputFields();
    evaluate();
    resetProof();
  }

  function inputFields() {
    var box = $('zc-inputs'), v = vals();
    var names = compiled.secrets.map(function (n) { return [n, 'secret']; }).concat(compiled.publics.map(function (n) { return [n, 'public']; }));
    // rebuild only when the set of inputs changed, so that typing a value keeps the focus
    var sig = names.map(function (x) { return x.join(':'); }).join(',');
    if (box.getAttribute('data-sig') === sig + '|' + L().id) return;
    box.setAttribute('data-sig', sig + '|' + L().id);
    clear(box);
    names.forEach(function (x) {
      var id = 'zc-in-' + x[0];
      var field = Lab.el('input', { type: 'text', inputmode: 'numeric', id: id, autocomplete: 'off', value: v[x[0]] != null ? String(v[x[0]]) : '', placeholder: 'a number' });
      field.addEventListener('input', function () { v[x[0]] = field.value; Lab.save('zc.inputs', inputs); evaluate(); resetProof(); });
      box.appendChild(Lab.el('div', { 'class': 'field' }, [Lab.el('label', { 'for': id }, [x[0] + ' ', Lab.el('span', { 'class': 'small', text: x[1] })]), field]));
    });
    if (!names.length) box.appendChild(Lab.el('p', { 'class': 'small', text: 'The circuit has no input yet.' }));
  }

  function evaluate() {
    wit = compiled.ok ? E.witness(compiled, vals()) : null;
    var list = $('zc-constraints');
    clear(list);
    compiled.constraints.forEach(function (k, i) {
      var ok = wit && wit.ready ? wit.checks[i] : null;
      list.appendChild(Lab.el('li', {}, [
        Lab.el('span', { 'class': 'chip ' + (ok === null ? '' : ok ? 'guarantee' : 'exposed'), text: ok === null ? '·' : ok ? '✓' : '✗' }),
        Lab.el('span', { 'class': 'mono', text: ' ' + E.constraintText(compiled, k) }),
        Lab.el('span', { 'class': 'small', text: '  line ' + k.line })
      ]));
    });
    var say = $('zc-witness-state');
    if (!compiled.ok) say.textContent = 'The code has an error. Fix it first.';
    else if (!compiled.constraints.length) say.textContent = 'No constraint yet: this circuit accepts every input, so a proof would say nothing.';
    else if (!wit.ready) say.textContent = 'Enter a value for: ' + wit.missing.join(', ') + '.';
    else if (wit.ok) say.textContent = 'Every constraint holds. These values are a valid witness.';
    else say.textContent = wit.checks.filter(function (x) { return !x; }).length + ' of ' + wit.checks.length + ' constraints fail. No valid proof exists for these values.';
    draw();
    selectionText();
    miniBoard();
    underTheHood();
    if (L().id === 'ex' && wit && wit.ready && wit.ok && compiled.constraints.length >= 3 && !passed.ex) pass();
    lessonState();
  }

  // ------------------------------------------------------------------ a small board for the queens lesson
  function miniBoard() {
    var box = $('zc-board'), n = L().board;
    box.hidden = !n;
    clear(box);
    if (!n) return;
    var cols = [], v = vals();
    for (var r = 0; r < n; r++) { var x = Number(String(v['c' + r] == null ? '' : v['c' + r]).trim() || NaN); cols.push(x >= 0 && x < n && Math.floor(x) === x ? x : null); }
    function attacked(r) {
      for (var o = 0; o < n; o++) if (o !== r && cols[o] !== null && cols[r] !== null && (cols[o] === cols[r] || Math.abs(cols[o] - cols[r]) === Math.abs(o - r))) return true;
      return false;
    }
    box.style.gridTemplateColumns = 'repeat(' + n + ', 1fr)';
    for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
      box.appendChild(Lab.el('span', { 'class': 'cell' + ((i + j) % 2 ? ' dark' : '') + (cols[i] === j && attacked(i) ? ' clash' : ''), text: cols[i] === j ? '♛' : '' }));
    }
    box.setAttribute('aria-label', 'Board for these inputs: ' + cols.map(function (c, r) { return 'row ' + r + ' column ' + (c === null ? 'off the board' : c); }).join(', '));
  }

  // ------------------------------------------------------------------ under the hood: matrices and the polynomial identity
  var qapNow = null;
  function underTheHood() {
    var t = $('zc-matrix'), note = $('zc-matrix-note');
    clear(t);
    qapNow = null;
    $('zc-qap-out').textContent = '';
    if (!compiled.ok || !compiled.constraints.length) {
      note.textContent = 'No constraints to show yet.';
      $('zc-qap-state').textContent = 'No constraints yet.';
      return;
    }
    var M = E.matrices(compiled);
    if (M.names.length > 14 || M.rows.length > 12) {
      note.textContent = 'Three matrices of ' + M.rows.length + ' rows and ' + M.names.length + ' columns each: too large to print here. Try a smaller lesson.';
    } else {
      note.textContent = '';
      t.appendChild(Lab.el('thead', {}, [Lab.el('tr', {}, [Lab.el('th', { text: '' })].concat(M.names.map(function (nm) { return Lab.el('th', { text: nm }); })))]));
      var body = Lab.el('tbody');
      if (wit && wit.ready) body.appendChild(Lab.el('tr', { 'class': 'w' }, [Lab.el('td', { text: 'w' })].concat(wit.wires.map(function (x) { return Lab.el('td', { text: E.show(x) }); }))));
      M.rows.forEach(function (r, i) {
        ['a', 'b', 'c'].forEach(function (side) {
          body.appendChild(Lab.el('tr', { 'class': side === 'a' ? 'first' : '' }, [Lab.el('td', { text: side.toUpperCase() + (i + 1) })].concat(r[side].map(function (x) {
            return Lab.el('td', { 'class': x === BigInt(0) ? 'zero' : '', text: x === BigInt(0) ? '·' : E.show(x) });
          }))));
        });
      });
      t.appendChild(body);
    }
    var say = $('zc-qap-state');
    if (!wit || !wit.ready) { say.textContent = 'Enter a value for every input to see the polynomials for your witness.'; return; }
    qapNow = E.qap(compiled, wit.vals);
    say.textContent = 'For your witness: ' + qapNow.m + (qapNow.m === 1 ? ' constraint' : ' constraints') + ', so Z(x) has degree ' + qapNow.m + '; A·B − C has degree ' + qapNow.degree + '. ' +
      (qapNow.divisible ? 'Z(x) divides it: the remainder is zero. A quotient H(x) exists.' : 'Z(x) does not divide it: a remainder is left, because a constraint fails. No H(x) exists.');
  }
  function shortNum(v) { var t = v.toString(); return t.length > 22 ? t.slice(0, 9) + '…' + t.slice(-9) : t; }
  $('zc-qap-go').addEventListener('click', function () {
    var out = $('zc-qap-out');
    clear(out);
    if (!qapNow) { out.textContent = 'Enter a witness first.'; return; }
    var bytes = new Uint8Array(31);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    var r = BigInt(0);
    for (var i = 0; i < bytes.length; i++) r = r * BigInt(256) + BigInt(bytes[i]);
    var x = qapNow.at(r);
    out.appendChild(Lab.el('div', { 'class': 'result ' + (x.equal ? 'good' : 'bad') }, [
      x.equal ? 'The two sides agree at this point.' : 'The two sides differ at this point.',
      Lab.el('p', { 'class': 'mono', text: 'r = ' + shortNum(r) }),
      Lab.el('p', { 'class': 'mono', text: 'A(r)·B(r) − C(r) = ' + shortNum(x.lhs) }),
      Lab.el('p', { 'class': 'mono', text: 'H(r)·Z(r) = ' + shortNum(x.rhs) }),
      Lab.el('p', { text: x.equal
        ? 'One point out of about 2²⁵⁴ was enough to check every constraint at once. Press again: another point, the same agreement.'
        : 'Here H is the best a cheating prover can offer: the quotient with the remainder thrown away. Two different polynomials of this degree agree at no more than ' + (2 * qapNow.m) + ' points, so a random point exposes the difference practically always.' })
    ]));
  });

  // ------------------------------------------------------------------ lessons
  function pass() {
    passed[L().id] = true;
    Lab.save('zc.done', passed);
    tabs();
  }
  function lessonState() {
    var l = L(), out = $('zc-check-out');
    if (l.id !== 'ex') return;
    clear(out);
    if (passed.ex && wit && wit.ready && wit.ok) out.appendChild(resultBox(true, 'Valid witness.', l.after, 1));
  }
  function resultBox(good, head, body, nextIndex) {
    var box = Lab.el('div', { 'class': 'result ' + (good ? 'good' : 'bad') }, [head]);
    if (body) box.appendChild(Lab.el('p', { text: body }));
    if (good && nextIndex != null) {
      box.appendChild(Lab.el('p', {}, [Lab.el('button', {
        type: 'button', 'class': 'primary', text: L().next === 'queens' ? 'Next: from your circuit to a proof' : 'Next lesson',
        onclick: function () { if (L().next === 'queens') { Lab.arc.go('zk', 'proof', true); } else go(nextIndex); }
      })]));
    }
    return box;
  }
  function describe(inp) { return Object.keys(inp).map(function (k) { return k + ' = ' + inp[k]; }).join(', '); }

  $('zc-check').addEventListener('click', function () {
    var l = L(), out = $('zc-check-out');
    clear(out);
    if (!l.spec) return;
    var r = E.runTests(compiled, l.spec);
    if (r.pass) { pass(); out.appendChild(resultBox(true, 'Your circuit accepts and rejects the right witnesses (' + r.results.length + ' cases).', l.after, cur + 1)); return; }
    if (r.reason) { out.appendChild(resultBox(false, 'Not yet.', r.reason)); return; }
    var w = r.wrong[0];
    var box = resultBox(false, 'Not yet.', w.expect
      ? 'Your circuit rejects ' + describe(w.in) + ', and that is a correct witness for the statement.'
      : 'Your circuit accepts ' + describe(w.in) + ', and the statement does not hold for these values. A constraint is missing or too weak.');
    box.appendChild(Lab.el('p', {}, [Lab.el('button', { type: 'button', text: 'Load these values', onclick: function () {
      inputs[l.id] = {};
      Object.keys(w.in).forEach(function (k) { inputs[l.id][k] = String(w.in[k]); });
      Lab.save('zc.inputs', inputs);
      $('zc-inputs').removeAttribute('data-sig');
      inputFields(); evaluate();
    } })]));
    out.appendChild(box);
  });

  function tabs() {
    var box = $('zc-lessons');
    clear(box);
    LESSONS.forEach(function (l, i) {
      box.appendChild(Lab.el('button', { type: 'button', 'aria-pressed': String(i === cur), text: l.tab, onclick: function () { go(i); } }));
    });
  }
  function go(i) {
    cur = i; selected = [];
    Lab.save('zc.lesson', i);
    var l = L();
    $('zc-title').textContent = l.title;
    $('zc-task').textContent = l.task;
    $('zc-hint').textContent = l.hint;
    $('zc-hint-box').open = false;
    $('zc-check-row').hidden = false;
    $('zc-check').hidden = !l.spec;
    $('zc-check-out').textContent = '';
    $('zc-code').value = codes[l.id] != null ? codes[l.id] : l.code;
    tabs();
    changed();
  }

  // ------------------------------------------------------------------ set-up, proof, verification
  var keys = {};                               // circuit bytes -> { zkey, vkey }
  function resetProof() {
    proofState = null;
    clear($('zc-proof-log'));
    $('zc-verifier').hidden = true;
  }
  function logLine(text) { $('zc-proof-log').appendChild(Lab.el('li', { text: text })); }

  function setup(c) {
    var r1cs = E.toR1cs(c), key = Z.b64url(r1cs);
    if (keys[key]) return Promise.resolve({ keys: keys[key], ms: null });
    return Z.ptau().then(function (lib) {
      var t0 = Date.now(), zkey = { type: 'mem' };
      return lib.snarkjs.zKey.newZKey(r1cs, lib.ptau, zkey).then(function () {
        return lib.snarkjs.zKey.exportVerificationKey(zkey.data);
      }).then(function (vkey) {
        keys[key] = { zkey: zkey.data, vkey: vkey };
        return { keys: keys[key], ms: Date.now() - t0 };
      });
    });
  }

  function runProof() {
    resetProof();
    if (!compiled.ok) { logLine('The code has an error. Fix it first.'); return Promise.resolve(false); }
    if (!compiled.constraints.length) { logLine('Add at least one constraint. Without one there is nothing to prove.'); return Promise.resolve(false); }
    if (compiled.constraints.length + compiled.publics.length + 1 > MAX_ROWS) { logLine('This page can set up circuits of up to 60 constraints. This one has ' + compiled.constraints.length + '.'); return Promise.resolve(false); }
    if (!wit || !wit.ready) { logLine('Enter a value for every input first.'); return Promise.resolve(false); }
    var c = compiled, w = wit, btn = $('zc-prove');
    btn.disabled = true;
    logLine('Loading the prover (about 1 MB, once)…');
    return new Promise(function (r) { setTimeout(r, 40); }).then(function () { return setup(c); }).then(function (s) {
      clear($('zc-proof-log'));
      logLine('Set-up: ' + (s.ms == null ? 'keys for this circuit were already made.' : 'keys for this circuit made in ' + s.ms + ' ms.') +
        ' Proving key ' + s.keys.zkey.length + ' bytes, for ' + c.constraints.length + (c.constraints.length === 1 ? ' constraint.' : ' constraints.'));
      var t0 = Date.now();
      return Z.snark().then(function (snarkjs) {
        return snarkjs.groth16.prove(s.keys.zkey, E.toWtns(w.wires), undefined, { singleThread: true }).then(function (out) {
          logLine('Proof: 256 bytes, made in ' + (Date.now() - t0) + ' ms from ' + w.wires.length + ' signal values.' +
            (w.ok ? '' : ' The witness breaks a constraint. The prover still produces 256 bytes; see what the verifier says.'));
          proofState = { vkey: s.keys.vkey, publics: c.publics.slice(), honest: w.ok };
          showVerifier(out.proof, w);
          return verifyNow().then(function (ok) {
            logLine('Verification: ' + (ok ? 'valid.' : 'not valid.'));
            if (ok) Lab.save('zc.proved', true);
            return ok;
          });
        });
      });
    }).then(function (ok) { btn.disabled = false; return ok; }, function (err) {
      btn.disabled = false;
      clear($('zc-proof-log'));
      logLine('This did not work: ' + String(err && err.message || err) + '.');
      return false;
    });
  }

  function showVerifier(proof, w) {
    $('zc-verifier').hidden = false;
    var box = $('zc-pub');
    clear(box);
    proofState.publics.forEach(function (n, i) {
      var id = 'zc-pub-' + n;
      box.appendChild(Lab.el('div', { 'class': 'field' }, [
        Lab.el('label', { 'for': id }, [n + ' ', Lab.el('span', { 'class': 'small', text: 'public' })]),
        Lab.el('input', { type: 'text', inputmode: 'numeric', id: id, autocomplete: 'off', value: E.signed(BigInt(w.publicSignals[i])) })
      ]));
    });
    if (!proofState.publics.length) box.appendChild(Lab.el('p', { 'class': 'small', text: 'This circuit has no public input: the verifier only learns that some witness exists.' }));
    $('zc-proof-text').value = Z.b64url(Z.packProof(proof));
  }

  function verifyNow() {
    var out = $('zc-verify-out');
    function show(ok, why) {
      out.className = 'result ' + (ok ? 'good' : 'bad');
      clear(out);
      out.appendChild(document.createTextNode(ok ? 'Valid.' : 'Not valid.'));
      out.appendChild(Lab.el('p', { text: why }));
      return ok;
    }
    var pub = [], proof;
    for (var i = 0; i < proofState.publics.length; i++) {
      var v = E.parseValue($('zc-pub-' + proofState.publics[i]).value);
      if (v === null) return Promise.resolve(show(false, 'The public value of ' + proofState.publics[i] + ' is not a whole number.'));
      pub.push(v.toString());
    }
    try { proof = Z.unpackProof(Z.unb64url($('zc-proof-text').value.replace(/\s+/g, ''))); }
    catch (e) { return Promise.resolve(show(false, 'This is not a proof: 256 bytes are expected.')); }
    return Z.snark().then(function (snarkjs) { return snarkjs.groth16.verify(proofState.vkey, pub, proof); })
      .then(function (ok) { return ok === true; }, function () { return false; })
      .then(function (ok) {
        return show(ok, ok
          ? 'The verifier is convinced that the prover knows values which satisfy every constraint for these public inputs. It has learned nothing else.'
          : proofState.honest
            ? 'The proof does not fit these public inputs. Either a public value or the proof was changed.'
            : 'The witness did not satisfy the circuit, so no valid proof could be made from it.');
      });
  }
  $('zc-prove').addEventListener('click', runProof);
  $('zc-verify').addEventListener('click', function () { if (proofState) verifyNow(); });

  window.LabCourseUI = {
    go: go, setCode: function (t) { $('zc-code').value = t; changed(); },
    setInputs: function (o) { inputs[L().id] = {}; Object.keys(o).forEach(function (k) { inputs[L().id][k] = String(o[k]); }); $('zc-inputs').removeAttribute('data-sig'); inputFields(); evaluate(); resetProof(); },
    select: function (names) { selected = names.slice(); draw(); selectionText(); },
    prove: runProof, verify: function () { return verifyNow(); },
    qap: function () { return qapNow; },
    state: function () { return { lesson: L().id, ok: compiled.ok, errors: compiled.errors, warnings: compiled.warnings, constraints: compiled.constraints.length, witness: wit && wit.ready ? wit.ok : null, passed: passed }; }
  };

  go(Math.min(LESSONS.length - 1, Lab.load('zc.lesson', 0)));
})();
