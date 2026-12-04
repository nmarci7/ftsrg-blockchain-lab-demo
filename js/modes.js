/* Section 1, last block: a second and a third failure mode on one small design.
   A hand-worked table in the vocabulary of the full method; the page's engine knows one mode only. */
(function () {
  'use strict';
  var Lab = window.Lab, $ = Lab.$;
  if (!$('fm-options')) return;

  var MODES = ['wrong', 'missing', 'late'];
  var OPTIONS = [
    { id: 'none', label: 'No guard',
      cells: ['can', 'can', 'cannot'],
      why: ['The agent can write a wrong order whatever it reads, and nothing stops it.',
            'The agent can also write no order at all.',
            'Nothing in this design is slow. An agent that has not answered when its time is up counts as missing.'] },
    { id: 'rule', label: 'Certified rule guard on the order',
      cells: ['cannot', 'can', 'cannot'],
      why: ['The guard catches every wrong order, and a certificate says so.',
            'Still possible, and now for two reasons: the agent wrote nothing, or the guard dropped a wrong order and nothing took its place.',
            'As before.'] },
    { id: 'judge', label: 'Learned guard on the order',
      cells: ['can', 'can', 'cannot'],
      why: ['A learned guard can miss, and no certificate can say that it never does.',
            'The agent\'s own silence, the wrong orders the guard catches, and the good orders it blocks by mistake.',
            'As before.'] },
    { id: 'fallback', label: 'Certified rule guard, a clerk for what it blocks, and a time limit',
      cells: ['cannot', 'cannot', 'can'],
      why: ['As with the certified guard alone.',
            'Every order the guard blocks, and every request still without an order when the time limit ends, goes to a clerk. The clerk and the timer are parts of the model with tables of their own. That they never lose a request is a claim, and it needs evidence like any other.',
            'A request that went through the clerk is paid later than it should be.'] }
  ];
  var chosen = 'none';

  function render() {
    var box = $('fm-options');
    while (box.firstChild) box.removeChild(box.firstChild);
    OPTIONS.forEach(function (o) {
      box.appendChild(Lab.el('button', { type: 'button', 'aria-pressed': String(o.id === chosen), text: o.label, onclick: function () { chosen = o.id; render(); } }));
    });
    var o = OPTIONS.filter(function (x) { return x.id === chosen; })[0], rows = $('fm-rows');
    while (rows.firstChild) rows.removeChild(rows.firstChild);
    MODES.forEach(function (m, i) {
      rows.appendChild(Lab.el('li', {}, [
        Lab.el('div', { 'class': 'mhead' }, [Lab.el('b', { text: m }), Lab.el('span', { 'class': 'small', text: 'at the refund' }), Lab.el('span', { 'class': 'chip ' + o.cells[i], text: o.cells[i] === 'can' ? 'can happen' : 'cannot happen' })]),
        Lab.el('p', { text: o.why[i] })
      ]));
    });
  }
  window.LabModesUI = { choose: function (id) { chosen = id; render(); }, options: OPTIONS };
  render();
})();
