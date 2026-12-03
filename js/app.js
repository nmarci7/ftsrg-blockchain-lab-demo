/* Shared helpers and the hash router. Views: start, design, distributed, zk (queens and verify are parts of zk). */
(function () {
  'use strict';

  var VIEWS = ['start', 'design', 'distributed', 'zk'];

  var Lab = window.Lab = {
    $: function (id) { return document.getElementById(id); },
    el: function (tag, attrs, children) {
      var n = document.createElement(tag);
      Object.keys(attrs || {}).forEach(function (k) {
        if (k === 'text') n.textContent = attrs[k];
        else if (k === 'class') n.className = attrs[k];
        else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
      });
      (children || []).forEach(function (c) { n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
      return n;
    },
    // small per-browser memory; the page works without it
    load: function (key, fallback) {
      try { var v = localStorage.getItem('lab-tasks.' + key); return v == null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    save: function (key, value) {
      try { localStorage.setItem('lab-tasks.' + key, JSON.stringify(value)); } catch (e) { /* private mode */ }
    },
    markDone: function (task) {
      Lab.save('done.' + task, true);
      showDone();
    },
    copy: function (text, stateEl) {
      function say(t) { if (stateEl) stateEl.textContent = t; }
      try {
        navigator.clipboard.writeText(text).then(function () { say('Copied.'); }, function () { say('Copying is blocked here. Select the text and copy it by hand.'); });
      } catch (e) { say('Copying is blocked here. Select the text and copy it by hand.'); }
    },
    // one arc per section; js/arc.js, loaded last, fills in the functions
    arc: { hooks: {}, go: function () {}, refresh: function () {}, next: function () {}, current: function () { return null; } },
    listeners: [],
    onView: function (fn) { Lab.listeners.push(fn); }
  };

  function showDone() {
    document.querySelectorAll('[data-done]').forEach(function (n) {
      n.hidden = !Lab.load('done.' + n.getAttribute('data-done'), false);
    });
  }

  // "#zk" (the circuit lessons), "#queens", "#verify", or "#verify=<payload>" on hosts that keep the whole fragment
  function parseHash() {
    var h = (location.hash || '').replace(/^#/, '');
    var eq = h.indexOf('=');
    var name = eq < 0 ? h : h.slice(0, eq);
    var arg = eq < 0 ? '' : h.slice(eq + 1);
    if (name === 'verify') return { view: 'zk', role: 'verify', arg: arg };
    if (name === 'queens') return { view: 'zk', role: 'prove', arg: '' };
    if (VIEWS.indexOf(name) < 0) name = 'start';
    return { view: name, role: null, arg: arg };
  }

  function route() {
    var r = parseHash();
    VIEWS.forEach(function (v) { Lab.$('view-' + v).hidden = v !== r.view; });
    document.querySelectorAll('.tabs a').forEach(function (a) {
      if (a.getAttribute('data-view') === r.view) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    Lab.listeners.forEach(function (fn) { fn(r); });
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', route);
  document.addEventListener('DOMContentLoaded', function () { showDone(); route(); });
})();
