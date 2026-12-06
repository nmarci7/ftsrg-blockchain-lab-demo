/* The two animated introductions: "What is a blockchain?" (section 2) and "What is a zero-knowledge proof?"
   (section 3). Each is a small stage of absolutely placed boxes; a step sets their place and opacity, and CSS
   transitions do the movement. Nothing here is needed by the later parts of the sections. */
(function () {
  'use strict';
  var Lab = window.Lab, $ = Lab.$, Chain = window.LabChain;
  function put(node, st) { Object.keys(st).forEach(function (k) { node.style[k] = st[k]; }); }

  // ------------------------------------------------------------------ section 2: from entries to a chain
  (function () {
    var stage = $('bi-stage');
    if (!stage || !Chain) return;
    var chain = Chain.start().slice(0, 2);                       // "The treasury is opened", then two members pay in
    var NEW = ['Lili pays in 150', 'Pay 80 for the domain'];
    var full = Chain.append(Chain.copy(chain), NEW);
    var forged = Chain.copy(full);
    forged[1].entries[0] = 'Kata pays in 30';                    // somebody makes an old payment smaller
    var fp = full.map(function (b) { return Chain.short(Chain.fingerprint(b)); });
    var fpForged = Chain.short(Chain.fingerprint(forged[1]));

    var CAPTIONS = [
      'Parties send entries. Here a member pays into a shared treasury, and a bill is to be paid from it. Nothing is recorded yet: the entries wait.',
      'A node collects the waiting entries into a block. The block also writes down the fingerprint of the block before it.',
      'Then the fingerprint of the new block is computed, from everything in it: the entries and the previous fingerprint. Change one letter, and the number is a different one.',
      'The block is added at the end. Every block points back to the one before it through that fingerprint. This is the chain.',
      'Every node keeps its own copy of the whole chain. There is no master copy, and nobody whom the others have to ask.',
      'On node 2 somebody rewrites an old entry. The fingerprint of that block changes, so the next block no longer fits it, and the other copies still say what was there before. The change cannot go unnoticed.'
    ];
    var step = 0, timer = null;

    var label = Lab.el('div', { 'class': 'st-label', text: 'New entries' });
    var entries = NEW.map(function (t) { return Lab.el('div', { 'class': 'st-entry', text: t, title: t }); });
    var fpNew = Lab.el('code', { text: '········' });
    var big = Lab.el('div', { 'class': 'st-block' }, [
      Lab.el('b', { text: 'Block 2' }),
      Lab.el('span', { 'class': 'st-line' }, ['previous ', Lab.el('code', { text: fp[1] })]),
      Lab.el('span', { 'class': 'st-room' }),
      Lab.el('span', { 'class': 'st-line st-fp' }, ['fingerprint ', fpNew])
    ]);
    stage.appendChild(label);
    stage.appendChild(big);
    entries.forEach(function (e) { stage.appendChild(e); });

    var rows = [0, 1, 2].map(function (r) {
      var cells = [], minis = [], links = [];
      full.forEach(function (b, i) {
        if (i) { var l = Lab.el('span', { 'class': 'st-link', text: '←' }); links.push(l); cells.push(l); }
        var code = Lab.el('code', { text: fp[i] });
        var m = Lab.el('div', { 'class': 'st-mini' }, [Lab.el('b', { text: 'Block ' + i }), code]);
        m.code = code;
        minis.push(m); cells.push(m);
      });
      var name = Lab.el('span', { 'class': 'st-node', text: 'Node ' + (r + 1) });
      var row = Lab.el('div', { 'class': 'st-row' }, [name].concat(cells));
      row.minis = minis; row.links = links; row.name = name;
      stage.appendChild(row);
      return row;
    });

    function show() {
      var s = step;
      put(label, { opacity: s === 0 ? 1 : 0 });
      entries.forEach(function (e, i) {
        put(e, s === 0 ? { left: '5%', top: (26 + i * 22) + '%', opacity: 1 } : { left: '29%', top: (40 + i * 16) + '%', opacity: s < 3 ? 1 : 0 });
      });
      put(big, { opacity: s === 1 || s === 2 ? 1 : 0, transform: s < 1 ? 'scale(0.94)' : s < 3 ? 'none' : 'translate(22%, 0) scale(0.4)' });
      big.classList.toggle('sealed', s >= 2);
      fpNew.textContent = s >= 2 ? fp[2] : '········';
      rows.forEach(function (row, r) {
        var on = s >= 4 || (s === 3 && r === 0);
        put(row, { opacity: on ? 1 : 0, top: (s >= 4 ? 5 + r * 32 : 36) + '%' });
        row.name.style.opacity = s >= 4 ? 1 : 0;
        var bad = s === 5 && r === 1;
        row.minis[1].classList.toggle('forged', bad);
        row.minis[1].code.textContent = bad ? fpForged : fp[1];
        row.links[1].classList.toggle('broken', bad);
        row.links[1].textContent = bad ? '✗' : '←';
        row.name.textContent = 'Node ' + (r + 1) + (bad ? ': changed' : '');
      });
      $('bi-caption').textContent = CAPTIONS[s];
      $('bi-count').textContent = (s + 1) + ' of ' + CAPTIONS.length;
      $('bi-prev').disabled = s === 0;
      $('bi-next').disabled = s === CAPTIONS.length - 1;
      $('bi-play').textContent = timer ? 'Pause' : s === CAPTIONS.length - 1 ? 'Play again' : 'Play';
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function go(s) { step = Math.max(0, Math.min(CAPTIONS.length - 1, s)); show(); }
    $('bi-prev').addEventListener('click', function () { stop(); go(step - 1); });
    $('bi-next').addEventListener('click', function () { stop(); go(step + 1); });
    $('bi-play').addEventListener('click', function () {
      if (timer) { stop(); show(); return; }
      if (step === CAPTIONS.length - 1) step = -1;
      go(step + 1);
      timer = setInterval(function () { if (step >= CAPTIONS.length - 1) { stop(); show(); } else go(step + 1); }, 3600);
      show();
    });
    Lab.onView(function (r) { if (r.view !== 'distributed') { stop(); show(); } });
    window.LabChainIntro = { go: function (s) { stop(); go(s); }, step: function () { return step; } };
    show();
  })();

  // ------------------------------------------------------------------ section 3: show the document, or send a proof
  (function () {
    var stage = $('zi-stage');
    if (!stage) return;
    var mode = 'none';
    var card = Lab.el('div', { 'class': 'st-card' }, [
      Lab.el('b', { text: 'ID card' }), Lab.el('span', { text: 'Kovács Anna' }), Lab.el('span', { text: 'born 2004-03-12' }), Lab.el('span', { text: 'Budapest' }), Lab.el('span', { 'class': 'sig', text: 'signed by the state' })
    ]);
    var token = Lab.el('div', { 'class': 'st-token', text: 'proof' });
    var holds = Lab.el('div', { 'class': 'st-holds' });
    stage.appendChild(Lab.el('div', { 'class': 'st-side prover' }, [Lab.el('b', { text: 'Prover' }), Lab.el('span', { text: 'you' })]));
    stage.appendChild(Lab.el('div', { 'class': 'st-side verifier' }, [Lab.el('b', { text: 'Verifier' }), Lab.el('span', { text: 'a web shop' }), holds]));
    stage.appendChild(card);
    stage.appendChild(token);

    var TEXT = {
      none: ['Nothing has been sent. The shop wants to know one thing: is the customer over 18?', 'Holds nothing yet.'],
      show: ['The whole card went over. The shop is convinced, and it now also holds a name, a date of birth and an address that it never needed.', 'Holds: name, date of birth, address. Knows: over 18.'],
      proof: ['The card stayed where it was. What went over is a short proof of the sentence "I hold a card signed by the state, and the date of birth on it is more than 18 years ago." The shop checks it against the public key of the state.', 'Holds: a proof. Knows: over 18, and nothing else.']
    };
    function show() {
      put(card, { left: mode === 'show' ? '56%' : '6%' });
      put(token, { left: mode === 'proof' ? '68%' : '14%', opacity: mode === 'proof' ? 1 : 0 });
      holds.textContent = TEXT[mode][1];
      holds.className = 'st-holds' + (mode === 'show' ? ' much' : mode === 'proof' ? ' little' : '');
      $('zi-caption').textContent = TEXT[mode][0];
      document.querySelectorAll('#zi-mode button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)); });
    }
    document.querySelectorAll('#zi-mode button').forEach(function (b) {
      b.addEventListener('click', function () {
        var want = b.getAttribute('data-mode');
        if (mode !== 'none' && want !== mode) { mode = 'none'; show(); setTimeout(function () { mode = want; show(); }, 450); }
        else { mode = want; show(); }
      });
    });
    window.LabZkIntro = { mode: function (m) { mode = m; show(); } };
    show();
  })();
})();
