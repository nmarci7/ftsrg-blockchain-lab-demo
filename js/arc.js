/* One arc per section: the section is a sequence of steps, and one step is on the screen at a time.
 *
 * In the page, a section with `data-arc` lists its steps in <ol class="arc-def"> (id, title, one sentence that
 * says why this step comes now; an optional data-strand names the field the step belongs to and is shown beside the count). Any element of the section with data-ch="id1 id2" is shown only in those steps.
 * The section's own script can register Lab.arc.hooks[name] = { enter(id), done(id) }: `enter` puts its widgets
 * into the state the step needs. The rail shows where the reader is; it does not mark parts as done, because
 * the same page is opened by many people and a tick from an earlier visit would say nothing about this one.
 *
 * This script is loaded last, after the scripts of the sections.
 */
(function () {
  'use strict';
  var Lab = window.Lab, A = Lab.arc, $ = Lab.$;
  var arcs = {};

  function build(view) {
    var name = view.id.replace('view-', ''), def = view.querySelector('.arc-def');
    var steps = [].map.call(def.querySelectorAll('li'), function (li) {
      return { id: li.getAttribute('data-id'), title: li.getAttribute('data-title'), strand: li.getAttribute('data-strand'), lead: li.textContent.trim() };
    });
    var rail = Lab.el('ol', { 'class': 'arc-rail', 'aria-label': 'Parts of this section' });
    var count = Lab.el('span', { 'class': 'arc-count' });
    var title = Lab.el('h3', { 'class': 'arc-title', tabindex: '-1' });
    var lead = Lab.el('p', { 'class': 'arc-lead' });
    var head = Lab.el('div', { 'class': 'arc-head' }, [count, title, lead]);
    var top = Lab.el('div', { 'class': 'arc-top' }, [rail, head]);
    def.parentNode.insertBefore(top, def);

    var back = Lab.el('button', { type: 'button', 'class': 'quiet' });
    var next = Lab.el('button', { type: 'button', 'class': 'primary' });
    var nav = Lab.el('div', { 'class': 'arc-nav' }, [back, next]);
    view.appendChild(nav);

    var arc = arcs[name] = { name: name, view: view, steps: steps, cur: 0, rail: rail, count: count, title: title, lead: lead, back: back, next: next, top: top };
    steps.forEach(function (s, i) {
      var b = Lab.el('button', { type: 'button', 'aria-label': 'Part ' + (i + 1) + ': ' + s.title, title: s.title, onclick: function () { go(name, s.id, true); } });
      s.button = b;
      rail.appendChild(Lab.el('li', {}, [b]));
    });
    back.addEventListener('click', function () { if (arc.cur > 0) go(name, steps[arc.cur - 1].id, true); });
    next.addEventListener('click', function () { if (arc.cur < steps.length - 1) go(name, steps[arc.cur + 1].id, true); });

    var saved = Lab.load('arc.' + name, steps[0].id);
    go(name, steps.some(function (s) { return s.id === saved; }) ? saved : steps[0].id, false);
  }

  function hook(name) { return A.hooks[name] || {}; }

  function refresh(name) {
    var arc = arcs[name];
    if (!arc) return;
    arc.steps.forEach(function (s, i) {
      s.button.textContent = String(i + 1);
      s.button.className = i === arc.cur ? 'cur' : '';
      if (i === arc.cur) s.button.setAttribute('aria-current', 'step'); else s.button.removeAttribute('aria-current');
    });
  }

  function go(name, id, scroll) {
    var arc = arcs[name];
    if (!arc) return;
    var i = -1;
    arc.steps.forEach(function (s, k) { if (s.id === id) i = k; });
    if (i < 0) return;
    arc.cur = i;
    Lab.save('arc.' + name, id);
    [].forEach.call(arc.view.querySelectorAll('[data-ch]'), function (n) {
      var on = (' ' + n.getAttribute('data-ch') + ' ').indexOf(' ' + id + ' ') >= 0;
      n.classList.toggle('arc-off', !on);
    });
    var s = arc.steps[i];
    arc.count.textContent = 'Part ' + (i + 1) + ' of ' + arc.steps.length + (s.strand ? ' · ' + s.strand : '');
    arc.title.textContent = s.title;
    arc.lead.textContent = s.lead;
    arc.back.hidden = i === 0;
    arc.back.textContent = i > 0 ? '← ' + arc.steps[i - 1].title : '';
    arc.next.hidden = i === arc.steps.length - 1;
    arc.next.textContent = i < arc.steps.length - 1 ? 'Next: ' + arc.steps[i + 1].title + ' →' : '';
    var h = hook(name);
    if (h.enter) h.enter(id);
    refresh(name);
    if (scroll && Lab.motion) Lab.motion.again(arc.view, 'arc-in');
    if (scroll) {
      try { arc.top.scrollIntoView({ block: 'start' }); } catch (e) { window.scrollTo(0, 0); }
    }
  }

  A.go = go;
  A.refresh = refresh;
  A.next = function (name) { var arc = arcs[name]; if (arc && arc.cur < arc.steps.length - 1) go(name, arc.steps[arc.cur + 1].id, true); };
  A.current = function (name) { var arc = arcs[name]; return arc ? arc.steps[arc.cur].id : null; };
  A.steps = function (name) { return arcs[name] ? arcs[name].steps.map(function (s) { return s.id; }) : []; };

  [].forEach.call(document.querySelectorAll('.view[data-arc]'), build);
})();
