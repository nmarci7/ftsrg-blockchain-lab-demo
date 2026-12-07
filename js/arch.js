/* The architecture pictures: one per section, in the part that comes between "what is it good for" and the
 * hands-on work. A picture is a set of boxes and arrows in the icon style of the lab's slides. It is read along
 * routes: each route is a short sequence of steps, a step lights some boxes, sends dots along the arrows that
 * carry something in that step, and says in two or three sentences what happens. Tapping a box tells what it is.
 *
 * A mount point is <div class="arch" data-arch="design|distributed|zk"></div>. The pictures are drawn in a
 * 360-unit-wide view box so that they read on a phone; on a wide screen they grow up to the column width.
 * Loaded after the section scripts and before arc.js.
 */
(function () {
  'use strict';
  var Lab = window.Lab, el = Lab.el;
  var NS = 'http://www.w3.org/2000/svg';
  var calm = Lab.motion ? Lab.motion.calm : false;

  function s(tag, attrs, kids) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }

  // ---- icons: drawn in a 24 by 24 box with strokes only, like the icons of the slides ----
  var ICON = {
    mail: 'M3 6h18v12H3z M3 7l9 6 9-6',
    chip: 'M7 7h10v10H7z M10 3v4 M14 3v4 M10 17v4 M14 17v4 M3 10h4 M3 14h4 M17 10h4 M17 14h4 M10 10h4v4h-4z',
    card: 'M2 6h20v12H2z M2 10h20 M5 15h4',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
    store: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
    doc: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',
    code: 'M6 3h9l4 4v14H6z M14 3v5h5 M10.5 12l-2 2.5 2 2.5 M14 12l2 2.5-2 2.5',
    gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M4.9 19.1L7 17 M17 7l2.1-2.1',
    list: 'M8 6h12 M8 12h12 M8 18h12 M4 6h.5 M4 12h.5 M4 18h.5',
    key: 'M8 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z M12 12h9 M17 12v3 M20 12v3',
    grid: 'M4 4h16v16H4z M4 9.3h16 M4 14.6h16 M9.3 4v16 M14.6 4v16',
    eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5z',
    lock: 'M6 11h12v10H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    check: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z M8 12.5l3 3 5-6',
    cpu: 'M5 5h14v14H5z M9 9h6v6H9z M9 2v3 M15 2v3 M9 19v3 M15 19v3 M2 9h3 M2 15h3 M19 9h3 M19 15h3',
    server: 'M4 4h16v6H4z M4 14h16v6H4z M7 7h.5 M7 17h.5',
    hourglass: 'M7 3h10 M7 21h10 M8 3c0 5 8 5 8 9s-8 4-8 9 M16 3c0 5-8 5-8 9s8 4 8 9',
    cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9',
    sort: 'M7 4v16 M4 17l3 3 3-3 M13 6h7 M13 11h5 M13 16h3',
    funnel: 'M3 4h18l-7 8v6l-4 2v-8z',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13z M15.5 15.5L21 21',
    route: 'M5 6a2 2 0 1 0 0 .1z M19 18a2 2 0 1 0 0 .1z M7 6h8a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h8',
    users: 'M9 8a3.5 3.5 0 1 0 0 .1z M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5 M16 4.8a3.5 3.5 0 0 1 0 6.6 M18 14.8c2 .7 3.5 2.4 3.5 5.2',
    receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6'
  };
  function icon(name, x, y, size) {
    var k = (size || 20) / 24;
    return s('path', { 'class': 'ic', d: ICON[name] || '', transform: 'translate(' + x + ' ' + y + ') scale(' + k + ')' });
  }

  function pathOf(pts) { return 'M' + pts.map(function (p) { return p[0] + ' ' + p[1]; }).join(' L'); }
  function lengthOf(pts) {
    var L = 0;
    for (var i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return L;
  }

  // ---------------------------------------------------------------- the component
  function make(root, spec) {
    var W = 360, H = spec.h;
    var svg = s('svg', { 'class': 'archfig', viewBox: '0 0 ' + W + ' ' + H, role: 'group', 'aria-label': spec.label });
    var defs = s('defs');
    ['', 'go', 'a', 'b', 'secret'].forEach(function (k) {
      defs.appendChild(s('marker', { id: 'ah-' + spec.key + (k ? '-' + k : ''), viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' },
        [s('path', { 'class': 'ah' + (k ? ' ' + k : ''), d: 'M0 1L10 5 0 9z' })]));
    });
    svg.appendChild(defs);

    var gGroups = s('g'), gEdges = s('g'), gLabels = s('g'), gNodes = s('g'), gDots = s('g', { 'class': 'dots' });
    [gGroups, gEdges, gLabels, gNodes, gDots].forEach(function (g) { svg.appendChild(g); });

    (spec.groups || []).forEach(function (g) {
      gGroups.appendChild(s('rect', { 'class': 'agroup', x: g.x, y: g.y, width: g.w, height: g.h, rx: 10 }));
      var t = s('text', { 'class': 'aglabel', x: g.x + 10, y: g.y + g.h - 8 });
      t.textContent = g.label;
      gLabels.appendChild(t);
    });

    var edges = {}, nodes = {};
    spec.edges.forEach(function (e) {
      var d = pathOf(e.pts);
      var g = s('g', { 'class': 'aedge' + (e.dash ? ' dash' : '') });
      var line = s('path', { 'class': 'aline', d: d, 'marker-end': e.noArrow ? null : 'url(#ah-' + spec.key + ')' });
      g.appendChild(line);
      if (e.label) {
        var t = s('text', { 'class': 'aelabel', x: e.lx, y: e.ly, 'text-anchor': e.anchor || 'middle' });
        t.textContent = e.label;
        g.appendChild(t);
      }
      gEdges.appendChild(g);
      edges[e.id] = { spec: e, g: g, line: line, d: d, len: lengthOf(e.pts) };
    });

    spec.nodes.forEach(function (n) {
      var g = s('g', { 'class': 'anode ' + (n.kind || ''), tabindex: n.text ? 0 : null, role: n.text ? 'button' : null,
        'aria-label': n.text ? (n.label.replace(/\n/g, ' ') + '. ' + n.text) : null });
      if (n.stack) {
        g.appendChild(s('rect', { 'class': 'ashadow', x: n.x + 6, y: n.y - 6, width: n.w, height: n.h, rx: 7 }));
        g.appendChild(s('rect', { 'class': 'ashadow', x: n.x + 3, y: n.y - 3, width: n.w, height: n.h, rx: 7 }));
      }
      g.appendChild(s('rect', { 'class': 'abox', x: n.x, y: n.y, width: n.w, height: n.h, rx: 7 }));
      var lines = n.label.split('\n'), sub = n.sub ? n.sub.split('\n') : [];
      var col = n.layout === 'col';
      var narrow = !col && n.w < 120;
      var isz = n.isize || (col ? 22 : narrow ? 16 : 20);
      if (col) {
        var total = isz + 4 + lines.length * 14 + sub.length * 12;
        var top = n.y + (n.h - total) / 2;
        if (n.icon) g.appendChild(icon(n.icon, n.x + n.w / 2 - isz / 2, top, isz));
        var ty = top + isz + 4 + 10.5;
        lines.forEach(function (l, i) {
          var t = s('text', { 'class': 'alabel', x: n.x + n.w / 2, y: ty + i * 14, 'text-anchor': 'middle' });
          t.textContent = l;
          g.appendChild(t);
        });
        sub.forEach(function (l, i) {
          var t = s('text', { 'class': 'asub', x: n.x + n.w / 2, y: ty + lines.length * 14 - 2 + i * 12, 'text-anchor': 'middle' });
          t.textContent = l;
          g.appendChild(t);
        });
      } else {
        var pad = narrow ? 7 : 10, tx = n.icon ? n.x + pad + isz + (narrow ? 6 : 8) : n.x + pad;
        if (n.icon) g.appendChild(icon(n.icon, n.x + pad, n.y + n.h / 2 - isz / 2, isz));
        var rows = lines.length + sub.length, h0 = lines.length * 14 + sub.length * 12;
        var y0 = n.y + n.h / 2 - h0 / 2 + 10.5;
        lines.forEach(function (l, i) {
          var t = s('text', { 'class': 'alabel' + (narrow ? ' sm' : ''), x: tx, y: y0 + i * 14 });
          t.textContent = l;
          g.appendChild(t);
        });
        sub.forEach(function (l, i) {
          var t = s('text', { 'class': 'asub', x: tx, y: y0 + lines.length * 14 - 2 + i * 12 });
          t.textContent = l;
          g.appendChild(t);
        });
        void rows;
      }
      if (n.part) {
        var pw = n.part.length * 5.6 + 12;
        var pg = s('g', { 'class': 'apart' });
        pg.appendChild(s('rect', { x: n.x + n.w - pw - 4, y: n.y - 8, width: pw, height: 15, rx: 7.5 }));
        var pt = s('text', { x: n.x + n.w - pw / 2 - 4, y: n.y + 3, 'text-anchor': 'middle' });
        pt.textContent = n.part;
        pg.appendChild(pt);
        g.appendChild(pg);
      }
      if (n.text) {
        g.addEventListener('click', function () { tell(n); });
        g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tell(n); } });
      }
      gNodes.appendChild(g);
      nodes[n.id] = { spec: n, g: g };
    });

    // ---- controls ----
    var tourBar = el('div', { 'class': 'seg arch-tours', role: 'group', 'aria-label': 'Routes through the picture' });
    var cap = el('div', { 'class': 'arch-cap', 'aria-live': 'polite' });
    var capWhere = el('span', { 'class': 'arch-where' }), capTitle = el('b'), capText = el('p');
    cap.appendChild(capWhere); cap.appendChild(capTitle); cap.appendChild(capText);
    var back = el('button', { type: 'button', 'class': 'quiet', text: 'Back' });
    var next = el('button', { type: 'button', 'class': 'primary' });
    var nav = el('div', { 'class': 'row arch-nav' }, [back, next]);
    var frame = el('div', { 'class': 'arch-frame' });
    frame.appendChild(svg);
    root.appendChild(tourBar);
    root.appendChild(frame);
    root.appendChild(cap);
    root.appendChild(nav);

    var tour = -1, step = -1;
    spec.tours.forEach(function (t, i) {
      var b = el('button', { type: 'button', 'aria-pressed': 'false', text: t.label, onclick: function () { show(i, 0); } });
      t.button = b;
      tourBar.appendChild(b);
    });

    function clearDots() { while (gDots.firstChild) gDots.removeChild(gDots.firstChild); }
    function dots(list) {
      clearDots();
      (list || []).forEach(function (id, k) {
        var e = edges[id];
        if (!e) return;
        var carry = e.spec.carry || '';
        var c = s('circle', { 'class': 'adot ' + carry, r: 4.2 });
        if (calm) {
          var p = e.spec.pts, m = Math.floor((p.length - 1) / 2);
          c.setAttribute('cx', (p[m][0] + p[m + 1][0]) / 2);
          c.setAttribute('cy', (p[m][1] + p[m + 1][1]) / 2);
        } else {
          var dur = Math.max(0.7, e.len / 110);
          c.appendChild(s('animateMotion', { dur: dur.toFixed(2) + 's', begin: (k * 0.25).toFixed(2) + 's', repeatCount: 'indefinite', path: e.d, rotate: '0' }));
        }
        gDots.appendChild(c);
        if (!calm && c.firstChild.beginElement) { try { c.firstChild.beginElementAt(k * 0.25); } catch (x) { /* older engines start it on their own */ } }
      });
    }

    function light(on, flow) {
      var any = on && on.length;
      Object.keys(nodes).forEach(function (id) {
        var n = nodes[id];
        n.g.classList.toggle('on', !!any && on.indexOf(id) >= 0);
        n.g.classList.toggle('dim', !!any && on.indexOf(id) < 0);
      });
      Object.keys(edges).forEach(function (id) {
        var e = edges[id], go = (flow || []).indexOf(id) >= 0;
        e.g.classList.toggle('go', go);
        e.g.classList.toggle('dim', !!any && !go);
        e.line.setAttribute('marker-end', e.spec.noArrow ? '' : 'url(#ah-' + spec.key + (go ? '-' + (e.spec.carry || 'go') : '') + ')');
      });
      if (Lab.motion && !calm) svg.classList.remove('stepped'), void svg.getBoundingClientRect(), svg.classList.add('stepped');
      dots(flow);
    }

    function show(t, k) {
      tour = t; step = k;
      spec.tours.forEach(function (x, i) { x.button.setAttribute('aria-pressed', String(i === t)); });
      if (t < 0) {
        light([], []);
        capWhere.textContent = 'The whole picture';
        capTitle.textContent = spec.overview.title;
        capText.textContent = spec.overview.text;
      } else {
        var T = spec.tours[t], S = T.steps[k];
        light(S.on, S.flow);
        capWhere.textContent = T.label + ' · step ' + (k + 1) + ' of ' + T.steps.length;
        capTitle.textContent = S.title;
        capText.textContent = S.text;
      }
      back.disabled = t < 0;
      var last = t === spec.tours.length - 1 && k === spec.tours[t].steps.length - 1;
      next.textContent = t < 0 ? 'Start: ' + spec.tours[0].label
        : k < spec.tours[t].steps.length - 1 ? 'Next step'
        : last ? 'The whole picture again' : 'Next route: ' + spec.tours[t + 1].label;
    }
    function tell(n) {
      light([n.id], []);
      spec.tours.forEach(function (x) { x.button.setAttribute('aria-pressed', 'false'); });
      capWhere.textContent = 'One box';
      capTitle.textContent = n.label.replace(/\n/g, ' ');
      capText.textContent = n.text;
      tour = -2;
      back.disabled = false;
      next.textContent = 'Start: ' + spec.tours[0].label;
    }
    next.addEventListener('click', function () {
      if (tour < 0) return show(0, 0);
      var T = spec.tours[tour];
      if (step < T.steps.length - 1) return show(tour, step + 1);
      if (tour < spec.tours.length - 1) return show(tour + 1, 0);
      show(-1, -1);
    });
    back.addEventListener('click', function () {
      if (tour === -2) return show(-1, -1);
      if (tour < 0) return;
      if (step > 0) return show(tour, step - 1);
      if (tour > 0) return show(tour - 1, spec.tours[tour - 1].steps.length - 1);
      show(-1, -1);
    });

    show(-1, -1);
    return {
      show: show,
      state: function () { return { tour: tour, step: step, on: [].filter.call(gNodes.childNodes, function (g) { return g.classList.contains('on'); }).length, dots: gDots.childNodes.length, cap: capTitle.textContent }; }
    };
  }

  // ================================================================ the three pictures
  var SPECS = {};

  // ---- section 1: from a system on a whiteboard to an answer for each output ----
  SPECS.design = {
    key: 'design', h: 540,
    label: 'The architecture of the analysis: the system as drawn, the model made of it, the reasoner, and the answer.',
    overview: { title: 'From a drawing to an answer',
      text: 'At the top, a system as an architect draws it. In the middle, the model an engineer makes of it. Below, the two engines of the reasoner and what comes out. Choose a route above, or tap any box.' },
    groups: [
      { x: 4, y: 4, w: 352, h: 148, label: 'The system, as an architect draws it' },
      { x: 4, y: 176, w: 352, h: 102, label: 'The model' },
      { x: 4, y: 302, w: 352, h: 102, label: 'The reasoner' },
      { x: 4, y: 428, w: 352, h: 108, label: 'What comes out' }
    ],
    nodes: [
      { id: 'mail', label: 'Customer\nmail', icon: 'mail', kind: 'source', x: 14, y: 20, w: 96, h: 48,
        text: 'Written by somebody outside the organisation. Whatever it says, the agent will read it, so a planted instruction comes in here.' },
      { id: 'llm', label: 'Language\nmodel', icon: 'chip', kind: 'llm', x: 132, y: 20, w: 96, h: 48,
        text: 'Reads the mail and decides what to do. It can turn a correct input into a wrong output, which no classical part does.' },
      { id: 'pay', label: 'Payment', sub: 'final', icon: 'card', kind: 'output', x: 250, y: 20, w: 96, h: 48,
        text: 'The effect: what must not go wrong, because it leaves the system and cannot be taken back.' },
      { id: 'tool', label: 'Order store', sub: 'a tool', icon: 'store', x: 132, y: 86, w: 96, h: 42,
        text: 'A deterministic part: it passes on what it is given. If a wrong value is written into it, the wrong value comes back out.' },
      { id: 'parts', label: 'Parts and\narrows', icon: 'route', x: 14, y: 194, w: 104, h: 48, part: 'Part 6',
        text: 'Every part with its kind (outside input, language model, deterministic part, effect) and every arrow along which data can flow. A flow missing here is a flow the analysis cannot see.' },
      { id: 'guards', label: 'Guards', sub: 'on arrows', icon: 'shield', x: 128, y: 194, w: 104, h: 48,
        text: 'A check on an arrow: a rule that tests an amount, a second model that judges the first, a person who approves.' },
      { id: 'evid', label: 'Evidence', sub: 'tests and logs', icon: 'doc', x: 242, y: 194, w: 104, h: 48,
        text: 'What is known about the guards. A certificate is a proof or an exhaustive test of a guard; a log records what really happened in one run.' },
      { id: 'cand', label: 'Candidates', sub: 'answer set solver', icon: 'funnel', x: 14, y: 320, w: 160, h: 50,
        text: 'Every unchecked guard either works or leaks, so each one doubles the number of candidate systems. Evidence deletes candidates, as the father\'s sentence deleted worlds. The lab\'s tool hands this to clingo.' },
      { id: 'runs', label: 'Runs', sub: 'model checker', icon: 'search', x: 186, y: 320, w: 160, h: 50,
        text: 'Inside one candidate, runs still differ: a language model is wrong in some and right in others, and parts fire in different orders. The lab\'s tool explores every run with the model checker TLC.' },
      { id: 'ans', label: 'One answer\nper output', sub: 'can or cannot reach', icon: 'check', x: 14, y: 444, w: 160, h: 56,
        text: '"Cannot reach": in every candidate that is left, no run carries the failure to this output. "Can reach": in some candidate, some run does.' },
      { id: 'wit', label: 'A run that\nshows how', sub: 'when it can reach', icon: 'route', x: 186, y: 444, w: 160, h: 56,
        text: 'If the failure can reach the output, the reasoner also returns one run that carries it there: which part failed, along which arrows it travelled, which guard let it through.' }
    ],
    edges: [
      { id: 'm1', pts: [[110, 44], [132, 44]] },
      { id: 'm2', pts: [[228, 44], [250, 44]] },
      { id: 'm3', pts: [[180, 68], [180, 86]], noArrow: true },
      { id: 'up', pts: [[66, 152], [66, 194]], label: 'you describe it', lx: 74, ly: 172, anchor: 'start' },
      { id: 'g1', pts: [[180, 242], [180, 260], [100, 260], [100, 320]] },
      { id: 'e1', pts: [[294, 242], [294, 280], [130, 280], [130, 320]] },
      { id: 'p1', pts: [[66, 242], [66, 320]] },
      { id: 'cr', pts: [[174, 345], [186, 345]] },
      { id: 'ra', pts: [[266, 370], [266, 400], [94, 400], [94, 444]] },
      { id: 'rw', pts: [[290, 370], [290, 444]] }
    ],
    tours: [
      { label: 'The engineer', steps: [
        { title: 'A drawing, nothing more', on: ['mail', 'llm', 'tool', 'pay'], flow: ['m1', 'm2'],
          text: 'An agent reads a customer\'s mail, looks the order up, and can pay a refund. Nothing has been built yet. The drawing is all there is, and that is what "design time" means: the question is asked while it is still cheap to change the answer.' },
        { title: 'The model of the drawing', on: ['mail', 'llm', 'tool', 'pay', 'parts'], flow: ['up'],
          text: 'The engineer turns the drawing into a model: each part gets a kind, each data flow an arrow. A copy, a quotation, a log and a store are flows too. The analysis is only as complete as this list, which is why part 6 asks you to build one from a description.' },
        { title: 'Guards on the arrows', on: ['parts', 'guards'], flow: [],
          text: 'Where the design checks something, a guard sits on an arrow. Parts 1 and 2 placed guards and took them to work.' },
        { title: 'What is known about the guards', on: ['guards', 'evid'], flow: [],
          text: 'Part 4 asked whether they really work. A certificate or a test settles one guard; a log of one run says that something did happen. Both go into the model as evidence.' }
      ] },
      { label: 'The reasoner', steps: [
        { title: 'Candidates first', on: ['parts', 'guards', 'evid', 'cand'], flow: ['p1', 'g1', 'e1'],
          text: 'For each guard that nobody has checked there are two candidate systems. Evidence removes the candidates it rules out, exactly as in the muddy children. The lab\'s tool writes this as an answer set program and lets clingo find every candidate that is left.' },
        { title: 'Then every run of every candidate', on: ['cand', 'runs'], flow: ['cr'],
          text: 'Inside each candidate a language model can be right or wrong, and the parts can fire in different orders. The lab\'s tool writes each candidate as a TLA+ specification, and the model checker TLC walks through every run.' },
        { title: 'One answer for each output', on: ['runs', 'ans', 'wit'], flow: ['ra', 'rw'],
          text: 'Can a failure reach the payment, yes or no. If yes, a run that shows how comes with the answer, and it points at the place where another guard or another piece of evidence would help most.' },
        { title: 'What this page does', on: ['parts', 'guards', 'evid', 'ans'], flow: [],
          text: 'On this page a small engine written for the demo plays both roles, without firing orders, so that it can answer while you drag. The next part is the top of this picture: a description, and a model that you build from it.' }
      ] }
    ]
  };

  // ---- section 2: from an agent's decision to a block ----
  SPECS.distributed = {
    key: 'distributed', h: 520,
    label: 'The path of a question and of a transaction from a payment agent through a node, the waiting room and a block to the contract state.',
    overview: { title: 'Between "decide to pay" and "paid"',
      text: 'Two payment agents at the top. Below them the node they talk to, and the path a transaction takes until every node has run it. On the left, the contract state, which every node keeps a copy of. Choose a route, or tap any box.' },
    groups: [],
    nodes: [
      { id: 'A', label: 'Payment\nagent A', icon: 'cpu', kind: 'famA', x: 14, y: 12, w: 140, h: 50,
        text: 'A program, possibly with a language model inside, that holds the key of one member. It can ask questions and send transactions signed with that key.' },
      { id: 'B', label: 'Payment\nagent B', icon: 'cpu', kind: 'famB', x: 206, y: 12, w: 140, h: 50,
        text: 'The same program, run for another member, with that member\'s key. Neither agent knows what the other one is doing.' },
      { id: 'rpc', label: 'A node', sub: 'the agent\'s door', icon: 'server', x: 105, y: 100, w: 150, h: 46,
        text: 'One computer of the network. It answers questions from its own copy of the state and passes transactions on. An agent usually talks to one node only.' },
      { id: 'pool', label: 'Waiting room', sub: 'mempool', icon: 'hourglass', x: 105, y: 184, w: 150, h: 46,
        text: 'Signed transactions that are not in a block yet, from everybody. Nothing in here has happened yet.' },
      { id: 'prod', label: 'Block builder', sub: 'picks and orders', icon: 'sort', x: 105, y: 268, w: 150, h: 46,
        text: 'The node whose turn it is chooses which waiting transactions go into the next block, and in which order. The senders do not decide this order.' },
      { id: 'block', label: 'Next block', sub: 'an ordered list of calls', icon: 'cube', x: 105, y: 352, w: 150, h: 46,
        text: 'Once agreed by the consensus protocol of part 2, the block fixes the order of its transactions for everybody.' },
      { id: 'exec', label: 'All nodes run it', sub: 'same order, same result', icon: 'gear', kind: 'stack', stack: true, x: 105, y: 436, w: 150, h: 46,
        text: 'Each node executes the transactions of the block one after the other, each from its first line to its last. They all reach the same state, because they start from the same state and run the same calls in the same order.' },
      { id: 'state', label: 'Contract\nstate', sub: 'open\npayments', icon: 'store', layout: 'col', stack: true, x: 10, y: 254, w: 74, h: 112,
        text: 'The variables of the treasury contract: whether the invoice is open, and how many payments went out. Every node keeps its own copy.' }
    ],
    edges: [
      { id: 'qA', pts: [[84, 62], [84, 80], [150, 80], [150, 100]], carry: 'a' },
      { id: 'qB', pts: [[276, 62], [276, 80], [210, 80], [210, 100]], carry: 'b' },
      { id: 'aA', pts: [[128, 100], [128, 90], [62, 90], [62, 62]], carry: 'a', dash: true },
      { id: 'aB', pts: [[232, 100], [232, 90], [298, 90], [298, 62]], carry: 'b', dash: true },
      { id: 'read', pts: [[47, 254], [47, 123], [105, 123]], dash: true, label: 'reads its copy', lx: 53, ly: 168, anchor: 'start' },
      { id: 'toPool', pts: [[180, 146], [180, 184]] },
      { id: 'toProd', pts: [[180, 230], [180, 268]] },
      { id: 'toBlock', pts: [[180, 314], [180, 352]] },
      { id: 'toExec', pts: [[180, 398], [180, 436]] },
      { id: 'write', pts: [[105, 459], [47, 459], [47, 366]] },
      { id: 'receipt', pts: [[255, 459], [312, 459], [312, 123], [255, 123]], dash: true, label: 'receipt', lx: 318, ly: 300, anchor: 'start' }
    ],
    tours: [
      { label: 'A question', steps: [
        { title: 'Agent A asks: is the invoice open?', on: ['A', 'rpc'], flow: ['qA'],
          text: 'isOpen() is a question. It goes to one node, usually the one the agent\'s provider runs, and to no other.' },
        { title: 'One node answers from its copy', on: ['rpc', 'state', 'A'], flow: ['read', 'aA'],
          text: 'The node reads its own copy of the state and answers: true. Nothing is written, nothing is paid for, and nothing goes into a block.' },
        { title: 'The answer is a photograph', on: ['rpc', 'pool'], flow: [],
          text: 'It shows the state after the last block this node has. A payment that is still in the waiting room is not in the picture, and the next block can make the answer false a moment later.' }
      ] },
      { label: 'A transaction', steps: [
        { title: 'Agent A sends pay()', on: ['A', 'rpc'], flow: ['qA'],
          text: 'The agent builds a transaction, signs it with the member\'s key, and sends it to its node. The signature tells the contract who pays.' },
        { title: 'Into the waiting room', on: ['rpc', 'pool'], flow: ['toPool'],
          text: 'The node passes the transaction on to the network. It waits with the transactions of everybody else. So far nothing has happened.' },
        { title: 'Somebody else chooses the order', on: ['pool', 'prod', 'block'], flow: ['toProd', 'toBlock'],
          text: 'The node that builds the next block picks waiting transactions and puts them in an order. The consensus protocol makes every node accept that block.' },
        { title: 'Every node runs the block', on: ['block', 'exec', 'state'], flow: ['toExec', 'write'],
          text: 'Each node runs the calls of the block in the block\'s order. pay() sets open = false on every copy, and the tokens go out.' },
        { title: 'Only now is it a fact', on: ['exec', 'rpc', 'A'], flow: ['receipt', 'aA'],
          text: 'The agent learns the result from a receipt, after the block. Between sending and receipt it cannot know what else was put before its call.' }
      ] },
      { label: 'Both at once', steps: [
        { title: 'Both ask before either pays', on: ['A', 'B', 'rpc', 'state'], flow: ['qA', 'qB', 'read', 'aA', 'aB'],
          text: 'Agent A and agent B ask within the same few seconds. No payment is in a block yet, so both photographs say: open.' },
        { title: 'Both send pay()', on: ['A', 'B', 'rpc', 'pool'], flow: ['qA', 'qB', 'toPool'],
          text: 'Two signed transactions wait in the waiting room. Each agent did exactly what its program says.' },
        { title: 'Both run, one after the other', on: ['prod', 'block', 'exec', 'state'], flow: ['toProd', 'toBlock', 'toExec', 'write'],
          text: 'The builder puts both into the next block. Each runs correctly from its first line to its last, and pay() does not ask again. The invoice is paid twice. Part 4 lets you choose the order yourself; part 5 repairs the contract.' }
      ] }
    ]
  };

  // ---- section 3: the machine behind a proof ----
  SPECS.zk = {
    key: 'zk', h: 492,
    label: 'The architecture of a proof system: circuit, compiler, constraints and set-up once per circuit; witness, proving and proof on the prover\'s side; verification on the verifier\'s side.',
    overview: { title: 'Three parties, three moments',
      text: 'At the top, what is done once for a circuit. On the left, the prover\'s device, which knows the board. On the right, the verifier, which never sees it. Only the proof crosses from left to right. Choose a route, or tap any box.' },
    groups: [
      { x: 4, y: 4, w: 352, h: 152, label: 'Once per circuit' },
      { x: 4, y: 168, w: 172, h: 320, label: 'Prover · knows the board' },
      { x: 184, y: 168, w: 172, h: 320, label: 'Verifier · never sees it' }
    ],
    nodes: [
      { id: 'circ', label: 'Circuit', sub: 'as code', icon: 'code', x: 14, y: 22, w: 102, h: 50, part: 'Part 4',
        text: 'The statement written as code (for the board: queens.circom): "these eight numbers are a board on which no two queens attack each other, and two of them are the given queens". It describes every solution; no particular board is in it.' },
      { id: 'comp', label: 'Compiler', sub: 'circom', icon: 'gear', x: 129, y: 22, w: 102, h: 50,
        text: 'Turns the code into constraints, and into a small program that computes the witness.' },
      { id: 'cons', label: 'Constraints', sub: '297 equations', icon: 'list', x: 244, y: 22, w: 102, h: 50,
        text: 'Equations of the one shape (…) × (…) = (…). The circuit and its constraints are public: the verifier has to know what is being proven.' },
      { id: 'setup', label: 'Set-up', sub: 'once, random', icon: 'key', x: 129, y: 92, w: 102, h: 44, part: 'Part 5',
        text: 'Makes two keys for this circuit from random numbers that must be thrown away afterwards. Whoever kept them could make proofs without a solution. Real set-ups are ceremonies among many parties.' },
      { id: 'pk', label: 'Proving key', sub: 'large', icon: 'key', x: 14, y: 184, w: 150, h: 40,
        text: 'Everything the prover needs from the set-up. It grows with the circuit.' },
      { id: 'vk', label: 'Verification key', sub: 'small', icon: 'key', x: 196, y: 184, w: 150, h: 40,
        text: 'Everything the verifier needs from the set-up: a few points on an elliptic curve, whatever the size of the circuit.' },
      { id: 'board', label: 'The board', sub: 'the secret', icon: 'grid', kind: 'secret', x: 14, y: 240, w: 150, h: 40,
        text: 'The solution: the column of the queen in every row. It stays on this device from beginning to end.' },
      { id: 'pub', label: 'Public input', sub: 'seen by both', icon: 'eye', x: 196, y: 240, w: 150, h: 40,
        text: 'What both sides know: the two queens that were given, and the nickname the proof is bound to.' },
      { id: 'wit', label: 'Witness', sub: 'every signal', icon: 'lock', kind: 'secret', x: 14, y: 300, w: 150, h: 40,
        text: 'The value of every signal of the circuit, computed from the board and the public input. If the board were wrong, some constraint would fail and there would be no witness.' },
      { id: 'prove', label: 'Prove', sub: 'seconds', icon: 'cpu', x: 14, y: 360, w: 150, h: 40, part: 'Part 5',
        text: 'Combines the witness with the proving key, and with fresh random numbers, into three points on a curve. This is the expensive step.' },
      { id: 'proof', label: 'Proof', sub: '256 bytes', icon: 'doc', kind: 'proof', x: 14, y: 420, w: 150, h: 40,
        text: 'Three curve points. The witness is not in it and cannot be computed from it.' },
      { id: 'ver', label: 'Verify', sub: 'milliseconds', icon: 'check', x: 196, y: 360, w: 150, h: 40,
        text: 'Checks one equation between pairings of curve points. The work does not grow with the circuit, which is why a smart contract can do it.' },
      { id: 'res', label: 'Accept or reject', icon: 'check', kind: 'output', x: 196, y: 420, w: 150, h: 40,
        text: 'The only thing the verifier learns: whether the prover knows a board that satisfies the circuit.' }
    ],
    edges: [
      { id: 'c1', pts: [[116, 47], [129, 47]] },
      { id: 'c2', pts: [[231, 47], [244, 47]] },
      { id: 'c3', pts: [[295, 72], [295, 114], [231, 114]] },
      { id: 'k1', pts: [[150, 136], [150, 160], [89, 160], [89, 184]] },
      { id: 'k2', pts: [[210, 136], [210, 160], [271, 160], [271, 184]] },
      { id: 'w1', pts: [[89, 280], [89, 300]], carry: 'secret' },
      { id: 'w2', pts: [[196, 260], [180, 260], [180, 320], [164, 320]] },
      { id: 'w3', pts: [[89, 340], [89, 360]], carry: 'secret' },
      { id: 'w4', pts: [[14, 204], [9, 204], [9, 380], [14, 380]] },
      { id: 'w5', pts: [[89, 400], [89, 420]] },
      { id: 'v1', pts: [[164, 440], [180, 440], [180, 380], [196, 380]], label: 'only this crosses', lx: 186, ly: 412, anchor: 'start' },
      { id: 'v2', pts: [[346, 204], [351, 204], [351, 380], [346, 380]] },
      { id: 'v3', pts: [[271, 280], [271, 360]] },
      { id: 'v4', pts: [[271, 400], [271, 420]] }
    ],
    tours: [
      { label: 'Once', steps: [
        { title: 'Somebody writes the circuit', on: ['circ'], flow: [],
          text: 'An engineer writes the statement as code: what makes eight numbers a solution. Nothing about one particular board is in it. Part 4 teaches this on statements much smaller than a chess board.' },
        { title: 'A compiler makes equations of it', on: ['circ', 'comp', 'cons'], flow: ['c1', 'c2'],
          text: 'Every line becomes constraints of the one shape (…) × (…) = (…). For the board there are 297 of them. They are public: the verifier must know what is being proven.' },
        { title: 'The set-up makes two keys', on: ['cons', 'setup', 'pk', 'vk'], flow: ['c3', 'k1', 'k2'],
          text: 'A large key for provers and a small one for verifiers, made once for this circuit. The proof system used here, Groth16, needs this step, and its random numbers must be destroyed afterwards. Part 7 says why.' }
      ] },
      { label: 'Every proof', steps: [
        { title: 'The prover has a board', on: ['board'], flow: [],
          text: 'The secret is a solution of the puzzle. Everything on the left side of the picture runs on the prover\'s own device.' },
        { title: 'From the board to the witness', on: ['board', 'pub', 'wit'], flow: ['w1', 'w2'],
          text: 'The device fills in every signal of the circuit from the board and the public input. If the board were not a solution, some equation would fail and the device would stop here.' },
        { title: 'From the witness to a proof', on: ['wit', 'pk', 'prove', 'proof'], flow: ['w3', 'w4', 'w5'],
          text: 'Witness and proving key go in; three curve points come out, 256 bytes. Making them takes seconds and is the expensive step. The witness stays behind.' }
      ] },
      { label: 'Every check', steps: [
        { title: 'Only the proof travels', on: ['proof', 'ver'], flow: ['v1'],
          text: 'The proof is sent to the verifier, together with the public input it refers to. The board does not cross the line in the middle.' },
        { title: 'The verifier checks one equation', on: ['vk', 'pub', 'ver', 'res'], flow: ['v2', 'v3', 'v4'],
          text: 'With the verification key and the public input, the verifier checks the proof in milliseconds, whatever the size of the circuit. It can be a server, or a smart contract on a chain.' },
        { title: 'What the next parts build', on: ['circ', 'setup', 'prove', 'ver'], flow: [],
          text: 'Part 4 is the circuit box, on small statements. Part 5 takes one of your circuits through set-up, proof and check. Part 6 runs the whole picture on the board, with a proof that somebody else made.' }
      ] }
    ]
  };

  var made = {};
  [].forEach.call(document.querySelectorAll('.arch[data-arch]'), function (root) {
    var k = root.getAttribute('data-arch');
    if (SPECS[k]) made[k] = make(root, SPECS[k]);
  });
  Lab.arch = { specs: SPECS, made: made };
})();
