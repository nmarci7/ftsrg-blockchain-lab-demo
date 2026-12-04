/* Task 3 page: an 8-queens completion, proven with a Groth16 zk-SNARK made in the browser. */
(function () {
  'use strict';
  var Lab = window.Lab, $ = Lab.$;
  var N = 8;
  var GIVEN = [[2, 7], [7, 3]];            // [row, column], counted from 0, row 0 at the top
  var QUEEN = '♛';
  var PREFIX = 'q1';

  var Z = window.LabZk;
  var b64url = Z.b64url, unb64url = Z.unb64url, bytesToField = Z.bytesToField, packProof = Z.packProof, unpackProof = Z.unpackProof;
  function utf8(s) { return new TextEncoder().encode(s); }

  // the nickname enters the circuit as a number below the field size: 31 bytes of its SHA-256
  function nameHash(nick) {
    var h = window.LabSha256(utf8(nick.normalize('NFC').trim().toLowerCase()));
    return bytesToField(h.subarray(0, 31));
  }
  function publicSignals(nick) {
    return [String(GIVEN[0][0]), String(GIVEN[1][0]), String(GIVEN[0][1]), String(GIVEN[1][1]), nameHash(nick)];
  }

  function makePayload(nick, proof) { return PREFIX + '.' + b64url(utf8(nick.trim())) + '.' + b64url(packProof(proof)); }
  // accepts the bare proof text or a link that ends in #verify=<proof text>
  function readPayload(text) {
    var t = (text || '').replace(/\s+/g, '');
    var at = t.indexOf('#verify=');
    if (at >= 0) t = t.slice(at + 8);
    var parts = t.split('.');
    if (parts.length !== 3 || parts[0] !== PREFIX) throw new Error('this does not look like a proof from this page');
    return { nick: new TextDecoder().decode(unb64url(parts[1])), proofBytes: unb64url(parts[2]), nickPart: parts[1], proofPart: parts[2] };
  }

  // ------------------------------------------------------------ proving and verifying (the library loads on first use)
  function prove(cols, nick) {
    return Z.queens().then(function (L) {
      var input = { col: cols, givenRow: [GIVEN[0][0], GIVEN[1][0]], givenCol: [GIVEN[0][1], GIVEN[1][1]], nameHash: nameHash(nick) };
      return L.snarkjs.groth16.fullProve(input, L.wasm, L.zkey, undefined, undefined, { singleThread: true });
    });
  }
  function verify(nick, proofBytes) {
    return Z.queens().then(function (L) {
      return L.snarkjs.groth16.verify(L.vkey, publicSignals(nick), unpackProof(proofBytes));
    }).then(function (ok) { return ok === true; }, function () { return false; });
  }

  // ------------------------------------------------------------ the board
  var board = [];
  (function () {
    var saved = Lab.load('zk.board', []);
    for (var r = 0; r < N; r++) { board.push([]); for (var c = 0; c < N; c++) board[r].push(false); }
    saved.forEach(function (p) { if (board[p[0]] && p[1] >= 0 && p[1] < N) board[p[0]][p[1]] = true; });
    GIVEN.forEach(function (g) { for (var c = 0; c < N; c++) board[g[0]][c] = false; board[g[0]][g[1]] = true; });
  })();
  function isGiven(r, c) { return GIVEN.some(function (g) { return g[0] === r && g[1] === c; }); }
  function queens() {
    var q = [];
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (board[r][c]) q.push([r, c]);
    return q;
  }
  function clashes(q) {
    var bad = {};
    for (var i = 0; i < q.length; i++) for (var j = i + 1; j < q.length; j++) {
      var a = q[i], b = q[j];
      if (a[0] === b[0] || a[1] === b[1] || Math.abs(a[0] - b[0]) === Math.abs(a[1] - b[1])) { bad[a.join()] = true; bad[b.join()] = true; }
    }
    return bad;
  }
  // column of the queen in each row, or null if some row does not hold exactly one queen
  function columns() {
    var cols = [];
    for (var r = 0; r < N; r++) {
      var found = [];
      for (var c = 0; c < N; c++) if (board[r][c]) found.push(c);
      if (found.length !== 1) return null;
      cols.push(found[0]);
    }
    return cols;
  }

  function renderBoard() {
    var box = $('zk-board'), q = queens(), bad = clashes(q);
    while (box.firstChild) box.removeChild(box.firstChild);
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) (function (r, c) {
      var given = isGiven(r, c), has = board[r][c];
      box.appendChild(Lab.el('button', {
        type: 'button',
        'class': 'cell' + ((r + c) % 2 ? ' dark' : '') + (given ? ' given' : '') + (bad[r + ',' + c] ? ' clash' : ''),
        disabled: given,
        'aria-label': 'Row ' + (r + 1) + ', column ' + (c + 1) + ': ' + (given ? 'given queen' : has ? 'your queen' : 'empty'),
        text: has ? QUEEN : '',
        onclick: function () {
          board[r][c] = !board[r][c];
          Lab.save('zk.board', queens().filter(function (p) { return !isGiven(p[0], p[1]); }));
          renderBoard();
        }
      }));
    })(r, c);
    var mine = q.length - GIVEN.length, anyBad = Object.keys(bad).length > 0;
    $('zk-status').textContent = mine + ' of 6 queens placed. ' +
      (anyBad ? 'The marked queens attack each other.' : mine === 6 && columns() ? 'No two queens attack each other. You can prove it now.' : mine > 6 ? 'That is more than six.' : 'No conflict so far.');
  }

  $('zk-clear').addEventListener('click', function () {
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (!isGiven(r, c)) board[r][c] = false;
    Lab.save('zk.board', []);
    renderBoard();
  });

  // ------------------------------------------------------------ proving
  function siteUrl() {
    if (window.LAB_SITE_URL) return window.LAB_SITE_URL;
    if (/^https?:$/.test(location.protocol) && !/claude|anthropic/.test(location.hostname)) return location.origin + location.pathname;
    return '';
  }
  function showProof(payload, nick, ms) {
    $('zk-out').hidden = false;
    $('zk-made').textContent = 'Proof made for "' + nick + '"' + (ms != null ? ' in ' + ms + ' ms' : '') + '. It is 256 bytes long and does not contain your board.';
    $('zk-proof').value = payload;
    var base = siteUrl(), content = base ? base + '#verify=' + payload : payload;
    var qr = window.qrcode(0, 'L');
    qr.addData(content);
    qr.make();
    $('zk-qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    $('zk-qr-note').textContent = base ? 'Scanning the code opens the verifier of this page with the proof filled in.' : 'The code holds the proof text. Paste it into the verifier.';
  }

  $('zk-go').addEventListener('click', function () {
    var nick = $('zk-nick').value.trim(), say = $('zk-progress'), cols = columns();
    if (!nick) { say.textContent = 'Enter a nickname first. The proof will be bound to it.'; $('zk-nick').focus(); return; }
    if (!cols) { say.textContent = 'Put exactly one queen in every row first.'; return; }
    var btn = this;
    btn.disabled = true;
    say.textContent = 'Loading the prover (about 1 MB) and building the proof…';
    var t0 = Date.now();
    setTimeout(function () {
      prove(cols, nick).then(function (out) {
        var payload = makePayload(nick, out.proof);
        Lab.save('zk.nick', nick);
        Lab.save('zk.payload', payload);
        say.textContent = '';
        showProof(payload, nick, Date.now() - t0);
        Lab.markDone('t3');
      }, function (err) {
        var m = String(err && err.message || err);
        if (/could not load/.test(m)) say.textContent = 'The prover could not be loaded: ' + m + '.';
        else say.textContent = 'No proof exists for this board. It breaks a constraint of the circuit, so there is no valid witness to prove. Fix the marked queens and try again.';
        $('zk-out').hidden = true;
      }).then(function () { btn.disabled = false; });
    }, 40);
  });

  $('zk-copy').addEventListener('click', function () { Lab.copy($('zk-proof').value, $('zk-copy-state')); });
  $('zk-check-own').addEventListener('click', function () {
    fill($('zk-proof').value);
    if (location.hash === '#verify') setRole('verify'); else location.hash = 'verify';
    runVerify();
  });

  // ------------------------------------------------------------ verifying
  var verified = Lab.load('zv.list', []);
  function renderVerified() {
    var list = $('zv-list');
    while (list.firstChild) list.removeChild(list.firstChild);
    verified.forEach(function (n) { list.appendChild(Lab.el('li', { 'class': 'chip guarantee', text: n })); });
    $('zv-count').textContent = verified.length ? verified.length + (verified.length === 1 ? ' nickname has' : ' nicknames have') + ' shown a valid proof. No board was seen.' : 'No proof verified yet.';
  }
  function fill(text) {
    $('zv-proof').value = text;
    try { $('zv-nick').value = readPayload(text).nick; } catch (e) { /* leave the nickname as it is */ }
  }
  function setResult(cls, head, body) {
    var out = $('zv-result');
    out.className = 'result' + (cls ? ' ' + cls : '');
    while (out.firstChild) out.removeChild(out.firstChild);
    out.appendChild(document.createTextNode(head));
    if (body) out.appendChild(Lab.el('p', { text: body }));
  }
  function runVerify() {
    var p, nick = $('zv-nick').value.trim();
    try { p = readPayload($('zv-proof').value); }
    catch (e) { setResult('bad', 'Not a proof.', 'Paste the whole proof text: ' + e.message + '.'); return Promise.resolve(false); }
    if (!nick) { setResult('', 'Enter the nickname the proof is claimed for.'); return Promise.resolve(false); }
    $('zv-progress').textContent = 'Checking…';
    return verify(nick, p.proofBytes).then(function (ok) {
      $('zv-progress').textContent = '';
      if (ok) {
        setResult('good', 'Valid. "' + nick + '" knows a board that extends the two given queens.',
          'The verifier learned nothing else: not the board, and not which of the four possible boards it is.');
        if (verified.map(function (x) { return x.toLowerCase(); }).indexOf(nick.toLowerCase()) < 0) {
          verified.push(nick); Lab.save('zv.list', verified); renderVerified();
        }
      } else {
        setResult('bad', 'Not valid for the nickname "' + nick + '".',
          'Either the proof text was changed, or the proof was made for another nickname. The verifier cannot tell which, and does not need to.');
      }
      return ok;
    });
  }
  $('zv-go').addEventListener('click', runVerify);
  $('zv-proof').addEventListener('input', function () { try { $('zv-nick').value = readPayload(this.value).nick; } catch (e) { /* not complete yet */ } });
  $('zv-flip').addEventListener('click', function () {
    var p;
    try { p = readPayload($('zv-proof').value); } catch (e) { setResult('bad', 'Paste a proof first.'); return; }
    var i = 20, ch = p.proofPart.charAt(i), other = ch === 'A' ? 'B' : 'A';
    $('zv-proof').value = PREFIX + '.' + p.nickPart + '.' + p.proofPart.slice(0, i) + other + p.proofPart.slice(i + 1);
    runVerify();
  });

  // ------------------------------------------------------------ roles and routing
  // course: part A (task3-course.js); prove and verify: the queens of part B
  // the three places of the section's arc that other code jumps to
  var STEP = { course: 'circuits', prove: 'board', verify: 'board' };
  function setRole(role) {
    Lab.arc.go('zk', STEP[role] || role, false);
    // the verifier is the lower half of the block "Back to the board"
    if (role === 'verify') setTimeout(function () { try { $('zk-verify').scrollIntoView({ block: 'start' }); } catch (e) { /* older browsers */ } }, 0);
  }
  Lab.arc.hooks.zk = {
    done: function (id) {
      if (id === 'goal') return Lab.load('zg.caught', false) && Lab.load('zg.faked', false);
      if (id === 'circuits') { var d = Lab.load('zc.done', {}); return ['l1', 'l2', 'l3', 'l4', 'l5'].every(function (k) { return d[k]; }); }
      if (id === 'proof') return Lab.load('zc.proved', false);
      if (id === 'board') return Lab.load('done.t3', false);
      return false;
    }
  };
  Lab.onView(function (r) {
    if (r.view !== 'zk') return;
    if (r.role) setRole(r.role);
    if (r.role === 'verify' && r.arg) { fill(decodeURIComponent(r.arg)); runVerify(); }
  });

  // ------------------------------------------------------------ start-up
  $('zk-circuit').textContent = window.LabSources.circuit;
  $('zk-nick').value = Lab.load('zk.nick', '');
  renderBoard();
  renderVerified();
  var last = Lab.load('zk.payload', '');
  if (last) { try { showProof(last, readPayload(last).nick, null); } catch (e) { /* stale */ } }

  window.LabTask3UI = {
    setBoard: function (cols) {
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) board[r][c] = cols[r] === c || isGiven(r, c);
      renderBoard();
    },
    nameHash: nameHash, readPayload: readPayload, runVerify: runVerify, fill: fill, setRole: setRole
  };
})();
