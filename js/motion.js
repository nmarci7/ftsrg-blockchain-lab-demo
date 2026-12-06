/* Motion that is shared by the sections. Every effect marks a change of state: a part of the page that
 * comes into view, an answer that has just changed, a message on its way from one party to another.
 * With "reduce motion" set in the system, none of it runs and the page shows the end states at once.
 *
 * Loaded after app.js and before the scripts of the sections.
 */
(function () {
  'use strict';
  var Lab = window.Lab;
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var M = Lab.motion = { calm: calm };

  // ---- a dot that travels from one element to another, then `then` runs (at once when motion is off) ----
  M.fly = function (from, to, cls, then, ms) {
    if (calm || !from || !to || !document.body.animate) { then(); return; }
    var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    if (!a.width || !b.width) { then(); return; }
    var dot = Lab.el('div', { 'class': 'flydot ' + (cls || ''), 'aria-hidden': 'true' });
    document.body.appendChild(dot);
    var ax = a.left + a.width / 2, ay = a.top + a.height / 2, bx = b.left + b.width / 2, by = b.top + b.height / 2;
    var done = false;
    function end() { if (done) return; done = true; if (dot.parentNode) dot.parentNode.removeChild(dot); then(); }
    var anim = dot.animate([
      { transform: 'translate(' + ax + 'px,' + ay + 'px) scale(0.6)', opacity: 0.2 },
      { transform: 'translate(' + ((ax + bx) / 2) + 'px,' + ((ay + by) / 2) + 'px) scale(1.15)', opacity: 1 },
      { transform: 'translate(' + bx + 'px,' + by + 'px) scale(0.8)', opacity: 1 }
    ], { duration: ms || 380, easing: 'ease-in-out' });
    anim.onfinish = end;
    setTimeout(end, (ms || 380) + 250);   // a tab in the background may never finish the animation
  };

  // ---- play a one-shot CSS animation class again ----
  M.again = function (node, cls) {
    if (!node) return;
    node.classList.remove(cls);
    void node.getBoundingClientRect();
    node.classList.add(cls);
  };

  if (calm) return;
  document.documentElement.classList.add('motion');

  // ---- panels rise into place when they first come into view ----
  // An observer does the work; the same test also runs after scrolling and clicks, so that a browser that
  // delays the observer never leaves a panel invisible.
  var waiting = [], io = null, pending = false;
  function show(p) {
    p.classList.add('seen');
    if (io) io.unobserve(p);
  }
  function look() {
    pending = false;
    var h = window.innerHeight || document.documentElement.clientHeight;
    waiting = waiting.filter(function (p) {
      if (p.classList.contains('seen')) return false;
      var r = p.getBoundingClientRect();
      if ((r.width || r.height) && r.top < h * 0.96 && r.bottom > 0) { show(p); return false; }
      return true;
    });
  }
  function soon() { if (!pending) { pending = true; setTimeout(look, 60); } }
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(function (list) {
      list.forEach(function (x) { if (x.isIntersecting) show(x.target); });
    }, { rootMargin: '0px 0px -4% 0px', threshold: 0.01 });
  }
  document.addEventListener('DOMContentLoaded', function () {
    [].forEach.call(document.querySelectorAll('.view[data-arc] .panel, .teaser'), function (p) {
      if (p.parentNode && p.parentNode.closest && p.parentNode.closest('.panel')) return;   // a panel inside a panel moves with it
      p.classList.add('rise');
      waiting.push(p);
      if (io) io.observe(p);
    });
    soon();
  });
  window.addEventListener('scroll', soon, { passive: true });
  window.addEventListener('resize', soon);
  window.addEventListener('hashchange', soon);
  document.addEventListener('click', soon);

  // ---- an answer that has just changed gets a ring ----
  var last = new WeakMap(), queued = [];
  function flush() {
    var list = queued;
    queued = [];
    list.forEach(function (n) {
      n._q = false;
      var t = n.textContent;
      if (last.get(n) === t) return;
      var first = !last.has(n);
      last.set(n, t);
      if (!first && t && n.offsetParent) M.again(n, 'changed');
    });
  }
  function watch(n) {
    if (!n || n._q) return;
    n._q = true;
    queued.push(n);
    if (queued.length === 1) setTimeout(flush, 0);
  }
  if ('MutationObserver' in window) {
    document.addEventListener('DOMContentLoaded', function () {
      var live = [].slice.call(document.querySelectorAll('main [aria-live], main .result, main .caption'));
      live.forEach(function (n) { last.set(n, n.textContent); });
      var mo = new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          var t = m.target.nodeType === 1 ? m.target : m.target.parentNode;
          var hit = t && t.closest ? t.closest('[aria-live], .result, .caption') : null;
          if (hit) watch(hit);
        });
      });
      mo.observe(document.querySelector('main'), { childList: true, characterData: true, subtree: true });
    });
  }
})();
