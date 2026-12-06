/* Section 2, parts B and C: let the calls of two booking apps arrive in an order of your choice, then check
   a fix over every order. Both parts draw the state graph of the protocol: every snapshot some order can
   reach. An order is a path through it from the top to the bottom row. Part A (the ledger) is in chain.js. */
(function () {
  'use strict';
  var T = window.LabTask2, Lab = window.Lab, $ = Lab.$;
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    var n = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  // ---------------------------------------------------------------- the map of states
  var graphs = {};
  function graphOf(id) { return graphs[id] || (graphs[id] = T.graph(id)); }

  // opts: path (an ordering to highlight), showBad (colour every edge that can still lead to a double accept),
  //       counts (write under each final state how many orderings end there), onMove(who) (make the next calls tappable)
  function drawMap(root, variantId, opts) {
    var g = graphOf(variantId), v = T.VARIANTS[variantId], n = g.steps;
    var dx = n === 2 ? 62 : 40, rowH = n === 2 ? 54 : 44, top = 40, cx = 170;
    clear(root);
    root.setAttribute('viewBox', '0 0 340 ' + (top + 2 * n * rowH + (opts.counts ? 46 : 30)));

    // several states can share one position (same number of calls by A and by B): put them side by side
    var groups = {}, pos = {};
    g.nodes.forEach(function (nd) { (groups[nd.a + ',' + nd.b] = groups[nd.a + ',' + nd.b] || []).push(nd); });
    Object.keys(groups).forEach(function (k) {
      var list = groups[k], gap = list[0].end ? 40 : 18;
      list.forEach(function (nd, i) {
        pos[nd.key] = { x: cx + (nd.b - nd.a) * dx + (i - (list.length - 1) / 2) * gap, y: top + (nd.a + nd.b) * rowH };
      });
    });

    var onPath = {}, pathEdges = {}, keys = opts.path ? T.pathKeys(variantId, opts.path) : [];
    keys.forEach(function (k, i) { onPath[k] = true; if (i) pathEdges[keys[i - 1] + '>' + opts.path[i - 1]] = true; });
    var here = keys.length ? keys[keys.length - 1] : null;

    root.appendChild(svg('text', { x: 8, y: 14, 'class': 'axis A', 'text-anchor': 'start' }, '↙ a call of A arrives'));
    root.appendChild(svg('text', { x: 332, y: 14, 'class': 'axis B', 'text-anchor': 'end' }, 'a call of B arrives ↘'));
    v.steps.forEach(function (s, k) {
      var y = top + (k + 0.5) * rowH - 2;
      root.appendChild(svg('text', { x: cx - (k + 0.5) * dx - 10, y: y, 'class': 'steplabel', 'text-anchor': 'end' }, s.label));
      root.appendChild(svg('text', { x: cx + (k + 0.5) * dx + 10, y: y, 'class': 'steplabel', 'text-anchor': 'start' }, s.label));
    });

    g.edges.forEach(function (e) {
      var p = pos[e.from], q = pos[e.to];
      var next = opts.onMove && e.from === here;
      var cls = 'ledge ' + e.who + (pathEdges[e.id] ? ' on' : '') + (opts.showBad && e.bad ? ' bad' : '') + (next ? ' next' : '');
      root.appendChild(svg('line', { 'class': cls, x1: p.x, y1: p.y, x2: q.x, y2: q.y }));
      if (next) {
        var label = 'Let the next call of family ' + e.who + ' arrive';
        var hit = svg('line', { 'class': 'lhit', x1: p.x, y1: p.y, x2: q.x, y2: q.y, tabindex: 0, role: 'button', 'aria-label': label });
        hit.addEventListener('click', function () { opts.onMove(e.who); });
        hit.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); opts.onMove(e.who); } });
        root.appendChild(hit);
      }
    });

    g.nodes.forEach(function (nd) {
      var p = pos[nd.key], cls = 'lnode' + (onPath[nd.key] ? ' on' : '') + (nd.key === here ? ' here' : '');
      var grp = svg('g', { 'class': cls + (nd.end ? ' end ' + (nd.double ? 'bad' : nd.accepted.length ? 'ok' : 'none') : '') });
      var said = nd.end ? (nd.double ? 'both families got the place' : nd.accepted.length ? 'only family ' + nd.accepted[0] + ' got the place' : 'nobody got the place') : nd.a + ' calls of A and ' + nd.b + ' of B have arrived';
      grp.appendChild(svg('title', {}, said + '; ' + nd.show));
      if (nd.end) {
        grp.appendChild(svg('rect', { x: p.x - 17, y: p.y - 11, width: 34, height: 22, rx: 11 }));
        grp.appendChild(svg('text', { x: p.x, y: p.y + 0.5 }, nd.double ? 'A+B' : nd.accepted[0] || '–'));
        if (opts.counts) grp.appendChild(svg('text', { x: p.x, y: p.y + 25, 'class': 'count' }, '×' + nd.paths));
      } else {
        grp.appendChild(svg('circle', { cx: p.x, cy: p.y, r: nd.key === here ? 8 : 6 }));
      }
      root.appendChild(grp);
    });
    return g;
  }

  // ---------------------------------------------------------------- step 1
  var order = [], tried = {};

  function traceTable(table, result) {
    clear(table);
    if (!result.trace.length) return;
    table.className = 'trace';
    table.appendChild(Lab.el('thead', {}, [Lab.el('tr', {}, ['Call', 'What happens, and the registry afterwards'].map(function (h) { return Lab.el('th', { text: h }); }))]));
    var body = Lab.el('tbody');
    result.trace.forEach(function (t, i) {
      body.appendChild(Lab.el('tr', {}, [
        Lab.el('td', { 'class': 'call' }, [
          Lab.el('span', { 'class': 'idx', text: String(i + 1) }),
          Lab.el('span', { 'class': 'who ' + t.who, text: t.who }),
          Lab.el('span', { 'class': 'mono', text: t.label })
        ]),
        Lab.el('td', {}, [
          Lab.el('span', { 'class': t.skipped ? 'skipped' : '', text: t.text }),
          Lab.el('span', { 'class': 'state mono', text: t.state })
        ])
      ]));
    });
    table.appendChild(body);
  }

  var flying = false;   // a call is on its way to the contract

  function send(who) {
    var v = T.VARIANTS.twoStep;
    if (order.filter(function (x) { return x === who; }).length >= v.steps.length) return;
    order.push(who);
    renderStep1(true);
  }

  // the scene: the contract's variable, the blocks so far, and what each family's app has done and remembers
  function renderStep1(fresh) {
    var v = T.VARIANTS.twoStep, box = $('t2-agents'), total = 2 * v.steps.length;
    var r = T.run('twoStep', order);

    var blockOf = {}, blocks = [];
    r.trace.forEach(function (t, i) { if (t.kind === 'tx' && !t.skipped) { blocks.push(t); blockOf[i] = blocks.length; } });
    var con = $('t2-contract');
    clear(con);
    con.appendChild(Lab.el('span', { 'class': 'cap', text: 'Registry contract' }));
    con.appendChild(Lab.el('span', { 'class': 'var' + (fresh && blocks.length && r.trace[r.trace.length - 1].kind === 'tx' ? ' flash' : '') }, [
      Lab.el('code', { text: 'active = ' }), Lab.el('b', { 'class': String(r.st.active), text: String(r.st.active) })
    ]));
    var strip = $('t2-strip');
    clear(strip);
    strip.appendChild(Lab.el('span', { 'class': 'sblk', text: 'deploy' }));
    blocks.forEach(function (t, i) {
      strip.appendChild(Lab.el('span', { 'class': 'sblk ' + t.who + (fresh && i === blocks.length - 1 && r.trace[r.trace.length - 1] === t ? ' new' : '') }, [
        Lab.el('i', { text: 'block ' + (i + 1) }), Lab.el('code', { text: t.who + ' · ' + t.label })
      ]));
    });
    strip.appendChild(Lab.el('span', { 'class': 'snote', text: blocks.length ? '' : 'No transaction yet. A question leaves no block.' }));

    clear(box);
    T.AGENTS.forEach(function (who) {
      var own = [];
      r.trace.forEach(function (t, i) { if (t.who === who) own.push({ t: t, i: i }); });
      var col = Lab.el('div', { 'class': 'agent ' + who }, [Lab.el('h4', {}, [Lab.el('span', { 'class': 'who ' + who, text: who }), ' Family ' + who + '\'s app'])]);
      v.steps.forEach(function (s, k) {
        if (k < own.length) {
          var t = own[k].t, say = t.skipped ? 'not sent' : t.kind === 'read' ? (r.me[who].saw ? 'answer: free' : 'answer: taken') : 'in block ' + blockOf[own[k].i];
          col.appendChild(Lab.el('div', { 'class': 'did' + (t.skipped ? ' skipped' : '') }, [Lab.el('code', { text: (k + 1) + ' ' + s.label }), Lab.el('span', { text: say })]));
        } else {
          col.appendChild(Lab.el('button', {
            type: 'button', disabled: k !== own.length,
            text: k === own.length ? 'Let ' + s.label + ' arrive' : s.label + ' waits',
            onclick: function (ev) {
              if (flying) return;
              flying = true;
              Lab.motion.fly(ev.currentTarget, $('t2-contract'), 'fam' + who, function () { flying = false; send(who); });
            }
          }));
        }
      });
      var told = own.length === v.steps.length;
      col.appendChild(Lab.el('div', { 'class': 'told' + (told ? (r.me[who].accepted ? ' yes' : ' no') : '') ,
        text: told ? (r.me[who].accepted ? '"The place is yours."' : 'The app gave up.') :
              own.length ? (r.me[who].saw ? 'Remembers: the place is free.' : 'Remembers: the place is taken.') : 'Remembers nothing yet.' }));
      box.appendChild(col);
    });

    if (order.length === total) tried[order.join('')] = r.double;
    drawMap($('t2-map'), 'twoStep', { path: order, onMove: order.length < total ? send : null });
    var nTried = Object.keys(tried).length;
    $('t2-tried').textContent = (order.length ? '' : 'You are at the top. ') + (nTried ? 'Orders you have followed to the end: ' + nTried + ' of ' + T.orderings('twoStep').length + '.' : '');
    var out = $('t2-result');
    out.className = 'result';
    clear(out);
    if (order.length < total) {
      out.appendChild(document.createTextNode(order.length ? order.length + ' of ' + total + ' calls have arrived.' : 'No call has arrived yet.'));
    } else if (r.double) {
      out.className = 'result bad';
      out.appendChild(document.createTextNode('Both families were told that the place is theirs.'));
      out.appendChild(Lab.el('p', { text: 'Each check() was answered correctly: the place was free at that moment. Both questions were asked before either revoke() arrived. The fault is in the order of the calls, not in any single call, and the chain recorded all of it faithfully.' }));
      if (!Lab.load('t2.found', false)) { Lab.save('t2.found', true); refreshSteps(); }
    } else {
      out.appendChild(document.createTextNode('Only family ' + r.accepted[0] + ' was told that the place is theirs. This order is safe.'));
      out.appendChild(Lab.el('p', { text: 'Start again and let the calls arrive in another order.' }));
    }
    $('t2-undo').disabled = !order.length;
    $('t2-reset').disabled = !order.length;
  }

  $('t2-undo').addEventListener('click', function () { order.pop(); renderStep1(); });
  $('t2-reset').addEventListener('click', function () { order = []; renderStep1(); });

  // ---------------------------------------------------------------- step 2
  var FIXES = [
    { id: 'recheck', title: 'Check again just before revoking',
      code: '// contract unchanged\n\n// the booking app:\n//   if (registry.check()\n//       && registry.check()) {\n//       registry.revoke();\n//       tell the family\n//   }' },
    { id: 'flags', title: 'Announce first, then look',
      code: 'address[] public interested;\n\nfunction announce() external {\n    interested.push(msg.sender);\n}\n\nfunction others() external view\n    returns (address[] memory) {\n    // everybody on the list but the caller\n}\n\n// the booking app:\n//   announce();\n//   if (others() is empty) {\n//       revoke();\n//       tell the family\n//   }' },
    { id: 'atomic', title: 'Test and set in one call',
      code: 'function claim() external {\n    require(active, "already taken");\n    active = false;\n    holder = msg.sender;\n}\n\n// the booking app: check(); claim();\n//   tell the family if claim()\n//   did not revert' },
    { id: 'reserve', title: 'Reserve first, then revoke',
      code: 'address public reservedBy;\n\nfunction reserve() external {\n    reservedBy = msg.sender;\n}\n\nfunction revoke() external {\n    require(reservedBy == msg.sender,\n            "not yours");\n    active = false;\n}\n\n// the booking app:\n//   check(); reserve(); revoke();\n//   tell the family if revoke()\n//   did not revert' }
  ];
  var chosen = null, timer = null;

  function stopWalk() { if (timer) { clearInterval(timer); timer = null; } }

  function showChosen() {
    stopWalk();
    $('t2-check-out').textContent = '';
    clear($('t2-open-out'));
    $('t2-open').disabled = !chosen;
    $('t2-walk').textContent = '';
    var map = $('t2-map2');
    if (chosen) map.removeAttribute('hidden'); else map.setAttribute('hidden', '');   // an SVG element has no .hidden property
    if (chosen) {
      var g = drawMap(map, chosen, {});
      $('t2-walk').textContent = 'The snapshots this protocol can reach: ' + g.nodes.length + '. Every order of calls is a path from the top to the bottom row.';
    }
  }

  function renderFixes() {
    var box = $('t2-fixes');
    clear(box);
    FIXES.forEach(function (f) {
      var input = Lab.el('input', { type: 'radio', name: 't2-fix', id: 't2-fix-' + f.id, value: f.id });
      input.checked = chosen === f.id;
      input.addEventListener('change', function () { chosen = f.id; renderFixes(); showChosen(); });
      box.appendChild(Lab.el('div', { 'class': 'fix' + (chosen === f.id ? ' sel' : '') }, [
        Lab.el('header', {}, [input, Lab.el('label', { 'for': 't2-fix-' + f.id, text: f.title })]),
        Lab.el('pre', {}, [Lab.el('code', { text: f.code })])
      ]));
    });
  }

  function verdict() {
    var out = $('t2-check-out'), c = T.check(chosen), g = graphOf(chosen);
    clear(out);
    drawMap($('t2-map2'), chosen, { showBad: true, counts: true });
    $('t2-walk').textContent = c.total + ' orders followed, through ' + g.nodes.length + ' snapshots.' + (c.broken ? ' Red: from here some order still gives the place twice.' : '');
    var box = Lab.el('div', { 'class': 'result ' + (c.broken ? 'bad' : c.nobody ? 'warn' : 'good') }, [
      Lab.el('div', { 'class': 'count', text: c.broken + ' of ' + c.total }),
      document.createTextNode(c.broken ? 'orders give the place to both families.' : 'orders give the place twice.')
    ]);
    if (c.broken) {
      box.appendChild(Lab.el('p', { text: 'The window between the test and the update is still there; it only moved. One of the orders that breaks it:' }));
      out.appendChild(box);
      var table = Lab.el('table');
      traceTable(table, T.run(chosen, c.example));
      out.appendChild(Lab.el('div', { 'class': 'scroll', style: 'margin-top:10px' }, [table]));
    } else if (c.nobody) {
      box.appendChild(Lab.el('p', { text: 'Safe: no order gives the place twice. But in ' + c.nobody + ' of the ' + c.total + ' orders nobody gets it. Both apps announced before either of them looked, each saw the other, and both gave up. The bottom row of the picture shows these orders as "–".' }));
      box.appendChild(Lab.el('p', { text: 'A protocol that never does anything wrong and often does nothing is not a repair. "Never twice" was only half of what the kindergarten wants.' }));
      out.appendChild(box);
    } else {
      box.appendChild(Lab.el('p', { text: 'In this model the property holds in every run, not only in the ones somebody happened to try. The test and the update are one transaction, and a transaction runs to its end before the next one starts. In all ' + c.total + ' orders somebody does get the place.' }));
      out.appendChild(box);
      Lab.markDone('t2');
      refreshSteps();
    }
  }

  // the same repair against a caller that keeps to no program
  function openCheck() {
    var out = $('t2-open-out');
    clear(out);
    if (!chosen) { out.appendChild(Lab.el('p', { 'class': 'small', text: 'Pick one of the four first.' })); return; }
    var c = T.checkOpen(chosen, 2);
    var box = Lab.el('div', { 'class': 'result ' + (c.broken ? 'bad' : 'good') }, [
      Lab.el('div', { 'class': 'count', text: c.broken + ' of ' + c.total }),
      document.createTextNode('orders end with family A told that the place is theirs and a transaction of the other caller taking it too.')
    ]);
    box.appendChild(Lab.el('p', { 'class': 'small', text: 'The other caller chose among: ' + c.calls.join(', ') + '.' }));
    if (c.broken) {
      box.appendChild(Lab.el('p', { text: (T.check(chosen).broken ? 'This repair already failed with two honest apps. ' : 'Among honest apps this repair never gave the place twice. Its test lives in the app, and this caller does not run the app. ') + 'The shortest way to show it:' }));
      out.appendChild(box);
      var table = Lab.el('table');
      traceTable(table, T.runOpen(chosen, c.example));
      out.appendChild(Lab.el('div', { 'class': 'scroll', style: 'margin-top:10px' }, [table]));
    } else {
      box.appendChild(Lab.el('p', { text: 'The test is inside the contract, in the same transaction as the update. Whoever sends the call, and in whatever order, the second one reverts.' }));
      out.appendChild(box);
    }
  }
  $('t2-open').addEventListener('click', openCheck);

  function check(instant) {
    var out = $('t2-check-out');
    stopWalk();
    clear(out);
    if (!chosen) { out.appendChild(Lab.el('p', { 'class': 'small', text: 'Pick one of the four first.' })); return; }
    var all = T.orderings(chosen), i = 0, bad = 0;
    var still = instant || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (still) { verdict(); return; }
    try { $('t2-map2').scrollIntoView({ block: 'center' }); } catch (e) { /* older browsers */ }
    function tick() {
      if (i >= all.length) { stopWalk(); verdict(); return; }
      var o = all[i++], r = T.run(chosen, o);
      if (r.double) bad++;
      drawMap($('t2-map2'), chosen, { path: o });
      $('t2-walk').textContent = 'Order ' + i + ' of ' + all.length + ': ' + o.join(' ') + ' → ' + (r.double ? 'both get the place' : r.nobody ? 'nobody gets it' : 'only ' + r.accepted[0] + ' gets it') + '. Broken so far: ' + bad + '.';
    }
    tick();
    timer = setInterval(tick, all.length > 10 ? 170 : 420);
  }
  $('t2-check').addEventListener('click', function () { check(false); });

  // ---------------------------------------------------------------- in depth: how many orderings
  function count() {
    var k = Number($('t2-k').value), n = Number($('t2-n').value);
    var s = T.orderingCount(k, n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    $('t2-count').textContent = s;
    $('t2-count-note').textContent = k + ' apps with ' + n + (n === 1 ? ' call' : ' calls') + ' each.';
  }
  $('t2-k').addEventListener('input', count);
  $('t2-n').addEventListener('input', count);
  count();

  // ---------------------------------------------------------------- laptop part
  var source = window.LabSources.lastPlace;
  $('t2-source').textContent = source;
  $('t2-copy').addEventListener('click', function () { Lab.copy(source, $('t2-copy-state')); });
  try { $('t2-remix').href = 'https://remix.ethereum.org/#code=' + btoa(source) + '&lang=en&optimize=false&runs=200&evmVersion=null'; } catch (e) { /* keep the plain link */ }

  // ---------------------------------------------------------------- the arc of the section
  function refreshSteps() { Lab.arc.refresh('distributed'); }
  function setStep(s) { Lab.arc.go('distributed', { a: 'ledger', b: 'race', c: 'fix' }[s] || s, false); }
  Lab.arc.hooks.distributed = {
    enter: function (id) { if (id !== 'fix') stopWalk(); },
    done: function (id) {
      if (id === 'ledger') return !!(window.LabChainUI && window.LabChainUI.done());
      if (id === 'race') return Lab.load('t2.found', false);
      if (id === 'fix') return Lab.load('done.t2', false);
      return false;
    }
  };

  window.LabTask2UI = {
    setStep: setStep, refreshSteps: refreshSteps,
    send: send,
    reset: function () { order = []; renderStep1(); },
    choose: function (id) { chosen = id; renderFixes(); showChosen(); },
    check: function () { check(true); }, open: openCheck,
    state: function () { return { order: order.join(''), result: T.run('twoStep', order), tried: Object.keys(tried).length }; }
  };

  renderStep1();
  renderFixes();
  showChosen();
})();
