/* Section 2, consensus: how large must a voting quorum be when f of the n nodes are faulty?
   Two requirements pull in opposite directions. A decision must still be possible when the faulty nodes
   stay silent (q <= n - f), and two quorums must share enough nodes that two different blocks cannot
   both be decided: one node if faulty nodes only stop, f + 1 if they may lie.
   The arithmetic at the top has no DOM and also runs in Node tests. */
(function (root) {
  'use strict';

  function judge(n, f, q, lying) {
    var overlap = Math.max(0, 2 * q - n);              // the fewest nodes two quorums of q out of n share
    var need = lying ? f + 1 : 1;
    var lo = lying ? Math.ceil((n + f + 1) / 2) : Math.floor(n / 2) + 1;
    return { overlap: overlap, need: need, live: q <= n - f, safe: overlap >= need, lo: lo, hi: n - f, minNodes: (lying ? 3 : 2) * f + 1 };
  }
  // the faulty nodes where they hurt most: in the middle, where two quorums overlap
  function faulty(n, f) {
    var c = (n - 1) / 2, ids = [];
    for (var i = 0; i < n; i++) ids.push(i);
    return ids.sort(function (a, b) { return Math.abs(a - c) - Math.abs(b - c) || a - b; }).slice(0, f).sort(function (a, b) { return a - b; });
  }

  var api = { judge: judge, faulty: faulty };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.LabQuorum = api;

  // ------------------------------------------------------------------ page
  var Lab = root.Lab, $ = Lab.$;
  if (!$('qm-svg')) return;
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    var el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (text != null) el.textContent = text;
    return el;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  var lying = false;

  function render() {
    var n = Number($('qm-n').value);
    $('qm-f').max = Math.min(3, n - 1);
    $('qm-q').max = n;
    var f = Math.min(Number($('qm-f').value), n - 1), q = Math.min(Number($('qm-q').value), n);
    $('qm-f').value = f; $('qm-q').value = q;
    $('qm-n-v').textContent = n; $('qm-f-v').textContent = f; $('qm-q-v').textContent = q;
    var j = judge(n, f, q, lying), bad = faulty(n, f);

    // the picture: the two quorums that share the fewest nodes
    var rootEl = $('qm-svg'), step = Math.min(44, 300 / Math.max(1, n - 1)), x0 = 170 - (n - 1) * step / 2, y = 62;
    clear(rootEl);
    function x(i) { return x0 + i * step; }
    rootEl.appendChild(svg('rect', { 'class': 'qa', x: x(0) - 15, y: y - 22, width: (q - 1) * step + 30, height: 44, rx: 22 }));
    rootEl.appendChild(svg('rect', { 'class': 'qb', x: x(n - q) - 15, y: y - 18, width: (q - 1) * step + 30, height: 36, rx: 18 }));
    rootEl.appendChild(svg('text', { 'class': 'qa', x: x(0) - 13, y: y - 30, 'text-anchor': 'start' }, 'one quorum of ' + q));
    rootEl.appendChild(svg('text', { 'class': 'qb', x: x(n - 1) + 13, y: y + 38, 'text-anchor': 'end' }, 'another quorum of ' + q));
    for (var i = 0; i < n; i++) {
      var isBad = bad.indexOf(i) >= 0, shared = i >= n - q && i <= q - 1;
      var g = svg('g', { 'class': 'qn' + (isBad ? ' bad' : '') + (shared ? ' shared' : '') });
      g.appendChild(svg('circle', { cx: x(i), cy: y, r: 10 }));
      if (isBad) g.appendChild(svg('text', { x: x(i), y: y + 0.5 }, lying ? '≠' : '×'));
      g.appendChild(svg('title', {}, 'Node ' + (i + 1) + (isBad ? (lying ? ', lying' : ', stopped') : ', correct') + (shared ? ', in both quorums' : '')));
      rootEl.appendChild(g);
    }
    rootEl.setAttribute('aria-label', n + ' nodes, ' + f + ' of them faulty, quorums of ' + q + '. Two quorums share at least ' + j.overlap + (j.overlap === 1 ? ' node.' : ' nodes.'));

    var out = $('qm-out');
    clear(out);
    function line(ok, head, text) {
      out.appendChild(Lab.el('li', {}, [Lab.el('span', { 'class': 'chip ' + (ok ? 'guarantee' : 'exposed'), text: ok ? 'yes' : 'no' }), Lab.el('span', {}, [Lab.el('b', { text: head + ' ' }), text])]));
    }
    line(j.live, 'Can a block still be decided?',
      j.live ? 'Yes. Even if the ' + (f === 1 ? 'faulty node stays' : f + ' faulty nodes stay') + ' silent, ' + (n - f) + ' votes arrive, and ' + q + ' are enough.'
             : 'No. If the faulty nodes stay silent only ' + (n - f) + ' votes arrive, and ' + q + ' are needed. Nothing is ever decided.');
    var shareText = j.overlap ? 'Any two quorums share at least ' + j.overlap + (j.overlap === 1 ? ' node' : ' nodes') : 'Two quorums need not share any node';
    line(j.safe, 'Is one block the only one that can be decided?',
      j.safe ? shareText + (lying ? ', more than the ' + f + ' that may lie. So a correct node is in both, and a correct node votes once.' : ', and a node votes once.')
             : !j.overlap ? shareText + ': each part of the network can decide a block of its own.'
             : shareText + ', and ' + (j.overlap === 1 ? 'it may be a liar' : 'all of them may be liars') + ': a liar votes for one block in one quorum and for another block in the other.');
    $('qm-rule').textContent = j.lo <= j.hi
      ? 'With n = ' + n + ' and f = ' + f + ', both hold for q ' + (j.lo === j.hi ? '= ' + j.lo : 'from ' + j.lo + ' to ' + j.hi) + '.'
      : 'With n = ' + n + ' and f = ' + f + ' no q gives both. At least ' + j.minNodes + ' nodes are needed.';
    document.querySelectorAll('#qm-kind button').forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-kind') === 'lie') === lying)); });
  }

  ['qm-n', 'qm-f', 'qm-q'].forEach(function (id) { $(id).addEventListener('input', render); });
  document.querySelectorAll('#qm-kind button').forEach(function (b) {
    b.addEventListener('click', function () { lying = b.getAttribute('data-kind') === 'lie'; render(); });
  });
  root.LabQuorumUI = { set: function (n, f, q, lie) { $('qm-n').value = n; $('qm-q').max = n; $('qm-f').value = f; $('qm-q').value = q; lying = !!lie; render(); } };
  render();
})(typeof window !== 'undefined' ? window : globalThis);
