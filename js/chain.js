/* Section 2, part A: a treasurer's list that can be rewritten, and the same list as a hash chain.
 *
 * A block is { prev, entries }. Its fingerprint is SHA-256 of prev and the entries; the next block
 * stores that fingerprint as its own prev. "Your copy" can be tampered with; two other nodes keep
 * the honest copy, and a copy counts only while it ends in the same fingerprint as theirs.
 */
(function (root) {
  'use strict';

  var sha = root.LabSha256 || (typeof require !== 'undefined' ? require('./sha256.js') : null);
  if (!sha && typeof globalThis !== 'undefined') sha = globalThis.LabSha256;

  function utf8(text) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
    var s = unescape(encodeURIComponent(text)), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function hex(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return s;
  }
  function fingerprint(block) { return hex(sha(utf8(block.prev + '\n' + block.entries.join('\n')))); }
  function short(h) { return h.slice(0, 8); }

  var GENESIS = '0000000000000000000000000000000000000000000000000000000000000000';
  function append(chain, entries) {
    chain.push({ prev: chain.length ? fingerprint(chain[chain.length - 1]) : GENESIS, entries: entries.slice() });
    return chain;
  }
  // index of the first block whose stored "prev" is not the fingerprint of the block before it, or -1
  function firstBroken(chain) {
    for (var i = 1; i < chain.length; i++) if (chain[i].prev !== fingerprint(chain[i - 1])) return i;
    return -1;
  }
  function repair(chain) {
    for (var i = 1; i < chain.length; i++) chain[i].prev = fingerprint(chain[i - 1]);
    return chain;
  }
  function tip(chain) { return fingerprint(chain[chain.length - 1]); }
  function copy(chain) { return chain.map(function (b) { return { prev: b.prev, entries: b.entries.slice() }; }); }
  function start() {
    var c = [];
    append(c, ['The treasury is opened']);
    append(c, ['Kata pays in 300', 'Máté pays in 200']);
    append(c, ['Pay 120 for hosting']);
    return c;
  }

  var api = { fingerprint: fingerprint, short: short, append: append, firstBroken: firstBroken, repair: repair, tip: tip, copy: copy, start: start };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  root.LabChain = api;
  if (typeof document === 'undefined') return;

  // ------------------------------------------------------------------ the page
  var Lab = root.Lab, $ = Lab.$;
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  // ---- the notebook ----
  var NOTEBOOK = ['Monday 08:02 · Kata paid in 300', 'Monday 08:05 · Máté paid in 200', 'Monday 09:30 · 120 paid out for hosting'];
  var REWRITTEN = ['Monday 08:02 · Kata paid in 300', 'Monday 08:05 · Máté paid in 200', 'Monday 09:30 · 420 paid out for hosting'];
  var rewritten = false;
  function notebook() {
    var box = $('bc-notebook');
    clear(box);
    (rewritten ? REWRITTEN : NOTEBOOK).forEach(function (t) { box.appendChild(Lab.el('li', { text: t })); });
    $('bc-nb-note').textContent = rewritten ?
      'The list now says that 420 went out, not 120. Look at it: nothing shows that it used to say something else. Only somebody who remembers the old list could object, and it would be their word against the treasurer\'s.' : '';
    $('bc-nb-swap').disabled = rewritten;
    $('bc-nb-reset').disabled = !rewritten;
  }
  $('bc-nb-swap').addEventListener('click', function () { rewritten = true; notebook(); });
  $('bc-nb-reset').addEventListener('click', function () { rewritten = false; notebook(); });

  // ---- the chain ----
  var ENTRIES = ['Lili pays in 150', 'Pay 80 for the domain', 'Zsófi pays in 100', 'Pay 60 for stickers', 'Áron pays in 250', 'Pay 200 for the audit', 'Emma pays in 120', 'Pay 90 for the meetup', 'Dani pays in 180', 'Pay 40 for printing'];
  var mine = start(), honest = start(), waiting = [], nextEntry = 0;
  var seen = Lab.load('t2.ledger', {});            // which experiments were done: swapped, rewritten, compared

  function mark(what) {
    if (seen[what]) return;
    seen[what] = true;
    Lab.save('t2.ledger', seen);
    if (root.LabTask2UI) root.LabTask2UI.refreshSteps();
  }
  function tampered(i) { return mine[i] && honest[i] && mine[i].entries.join('|') !== honest[i].entries.join('|'); }

  function render(scrollEnd) {
    var box = $('bc-chain'), broken = firstBroken(mine), same = tip(mine) === tip(honest);
    clear(box);
    mine.forEach(function (b, i) {
      var linkBad = i > 0 && b.prev !== fingerprint(mine[i - 1]);
      var after = broken >= 0 && i >= broken;
      var fp = fingerprint(b), fpChanged = honest[i] && fp !== fingerprint(honest[i]);
      if (i) box.appendChild(Lab.el('div', { 'class': 'link' + (linkBad ? ' bad' : ''), 'aria-hidden': 'true', text: linkBad ? '✗' : '←' }));
      var card = Lab.el('div', { 'class': 'blk' + (after ? ' broken' : '') + (tampered(i) ? ' forged' : '') });
      if (after) card.style.animationDelay = ((i - broken) * 140) + 'ms';
      card.appendChild(Lab.el('div', { 'class': 'bh', text: i ? 'Block ' + i : 'First block' }));
      if (i) card.appendChild(Lab.el('div', { 'class': 'fp' + (linkBad ? ' bad' : '') }, [
        Lab.el('span', { text: 'before it' }), Lab.el('code', { text: short(b.prev) })
      ]));
      var ul = Lab.el('ul');
      b.entries.forEach(function (t) { ul.appendChild(Lab.el('li', { text: t })); });
      card.appendChild(ul);
      card.appendChild(Lab.el('div', { 'class': 'fp own' + (fpChanged ? ' changed' : '') }, [
        Lab.el('span', { text: 'fingerprint' }), Lab.el('code', { text: short(fp) })
      ]));
      if (i && i < honest.length) card.appendChild(Lab.el('button', {
        type: 'button', 'class': 'quiet', text: tampered(i) ? 'Rewritten' : 'Rewrite', disabled: tampered(i),
        'aria-label': 'Rewrite the first entry of block ' + i,
        onclick: function () { rewrite(i); }
      }));
      box.appendChild(card);
    });
    if (scrollEnd) box.scrollLeft = box.scrollWidth;

    var nodes = $('bc-nodes');
    clear(nodes);
    [['Your copy', broken >= 0 ? 'broken' : short(tip(mine)), !same || broken >= 0], ['Node 2', short(tip(honest)), false], ['Node 3', short(tip(honest)), false]].forEach(function (n) {
      nodes.appendChild(Lab.el('div', { 'class': 'nodepill' + (n[2] ? ' off' : '') }, [
        Lab.el('span', { text: n[0] + ' ends in' }), Lab.el('code', { text: n[1] })
      ]));
    });

    var st = $('bc-status');
    clear(st);
    st.className = 'result' + (broken >= 0 || !same ? ' bad' : ' good');
    if (broken >= 0) {
      st.appendChild(document.createTextNode('The chain is broken at block ' + broken + '.'));
      st.appendChild(Lab.el('p', { text: 'Block ' + (broken - 1) + ' was rewritten, so its fingerprint is a different number now. Block ' + broken + ' still carries the old one. Anybody who recomputes the fingerprints sees it, without knowing what the block used to say.' }));
    } else if (!same) {
      st.appendChild(document.createTextNode('Your chain fits together, and nobody accepts it.'));
      st.appendChild(Lab.el('p', { text: 'Every fingerprint in your copy is correct. But the chain ends in ' + short(tip(mine)) + ', and the copies of the other nodes end in ' + short(tip(honest)) + '. Comparing that one number is enough to see that the histories differ. To rewrite the record you would have to rewrite it on enough of the nodes; how many is what the consensus protocol defines.' }));
    } else {
      st.appendChild(document.createTextNode('All three copies end in the same fingerprint.'));
      st.appendChild(Lab.el('p', { text: 'One short number at the end vouches for every entry before it.' }));
    }

    var w = $('bc-waiting');
    clear(w);
    if (!waiting.length) w.appendChild(Lab.el('li', { 'class': 'none', text: 'Nobody is waiting.' }));
    waiting.forEach(function (t) { w.appendChild(Lab.el('li', { text: t })); });
    var ok = broken < 0 && same;
    $('bc-add').disabled = !ok || waiting.length >= 3;
    $('bc-swap').disabled = !ok || waiting.length < 2;
    $('bc-produce').disabled = !ok || !waiting.length;
    $('bc-restore').disabled = ok;
    $('bc-repair').hidden = broken < 0;
  }

  function rewrite(i) {
    mine[i].entries[0] = 'Pay 900 to an unknown address';
    mark('rewritten');
    render();
  }
  var swapped = false;
  $('bc-add').addEventListener('click', function () {
    waiting.push(ENTRIES[nextEntry++ % ENTRIES.length]);
    render();
  });
  $('bc-swap').addEventListener('click', function () { waiting.reverse(); swapped = true; render(); });
  $('bc-produce').addEventListener('click', function () {
    append(mine, waiting); append(honest, waiting);
    if (swapped) mark('swapped');
    waiting = []; swapped = false;
    render(true);
  });
  $('bc-repair').addEventListener('click', function () { repair(mine); mark('compared'); render(true); });
  $('bc-restore').addEventListener('click', function () { mine = copy(honest); render(); });

  root.LabChainUI = {
    rewrite: rewrite,
    state: function () { return { blocks: mine.length, broken: firstBroken(mine), same: tip(mine) === tip(honest), waiting: waiting.slice(), seen: seen }; },
    done: function () { return !!(seen.rewritten && seen.compared); }
  };

  notebook();
  render();
})(typeof window !== 'undefined' ? window : globalThis);
