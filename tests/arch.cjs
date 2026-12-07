// The architecture pictures of js/arch.js: every route names boxes and arrows that exist, every box and arrow
// lies inside the picture, no two boxes overlap, and every arrow starts and ends on the edge of a box or a frame.
const assert = require('assert');
global.window = { Lab: { el: () => ({}) } };
global.document = { querySelectorAll: () => [] };
require('../js/arch.js');
const SPECS = global.window.Lab.arch.specs;

function onBorder(p, r) {
  const inX = p[0] >= r.x - 0.5 && p[0] <= r.x + r.w + 0.5, inY = p[1] >= r.y - 0.5 && p[1] <= r.y + r.h + 0.5;
  const onV = Math.abs(p[0] - r.x) < 0.6 || Math.abs(p[0] - (r.x + r.w)) < 0.6;
  const onH = Math.abs(p[1] - r.y) < 0.6 || Math.abs(p[1] - (r.y + r.h)) < 0.6;
  return (onV && inY) || (onH && inX);
}

let steps = 0;
Object.keys(SPECS).forEach(k => {
  const S = SPECS[k], nodes = {}, edges = {};
  S.nodes.forEach(n => {
    assert.ok(!nodes[n.id], k + ': box ' + n.id + ' twice');
    nodes[n.id] = n;
    assert.ok(n.x >= 0 && n.y >= 0 && n.x + n.w <= 360 && n.y + n.h <= S.h, k + ': box ' + n.id + ' outside the picture');
    assert.ok(n.text && n.text.length > 40, k + ': box ' + n.id + ' has no explanation');
  });
  S.nodes.forEach(a => S.nodes.forEach(b => {
    if (a.id >= b.id) return;
    const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    assert.ok(apart, k + ': boxes ' + a.id + ' and ' + b.id + ' overlap');
  }));
  const frames = S.nodes.concat(S.groups || []);
  S.edges.forEach(e => {
    edges[e.id] = e;
    e.pts.forEach(p => assert.ok(p[0] >= 0 && p[0] <= 360 && p[1] >= 0 && p[1] <= S.h, k + ': arrow ' + e.id + ' outside'));
    const first = e.pts[0], last = e.pts[e.pts.length - 1];
    assert.ok(frames.some(r => onBorder(first, r)), k + ': arrow ' + e.id + ' starts nowhere');
    assert.ok(frames.some(r => onBorder(last, r)), k + ': arrow ' + e.id + ' ends nowhere');
  });
  const labels = new Set();
  S.tours.forEach(t => {
    assert.ok(!labels.has(t.label), k + ': route ' + t.label + ' twice');
    labels.add(t.label);
    t.steps.forEach(st => {
      steps++;
      st.on.forEach(id => assert.ok(nodes[id], k + ': step "' + st.title + '" lights unknown box ' + id));
      st.flow.forEach(id => assert.ok(edges[id], k + ': step "' + st.title + '" moves along unknown arrow ' + id));
      assert.ok(st.text.length > 60, k + ': step "' + st.title + '" says too little');
    });
  });
  // every arrow is used by some step, so nothing on the picture is left unexplained
  const used = new Set();
  S.tours.forEach(t => t.steps.forEach(st => st.flow.forEach(id => used.add(id))));
  S.edges.forEach(e => assert.ok(used.has(e.id) || e.noArrow, k + ': arrow ' + e.id + ' is never walked'));
});
console.log('arch: ok (' + Object.keys(SPECS).length + ' pictures, ' + steps + ' steps)');
