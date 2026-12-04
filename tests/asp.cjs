// The logic program of section 1 against the page's own engine.
// Without arguments: checks the shape of the program for a few designs.
// With "--cases": prints random designs as JSON; scratch tooling feeds them to clingo and compares the answer sets.
const T1 = require('../js/task1-engine.js');
let fails = 0;
const ok = (name, cond) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name); };

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function cases(n) {
  const r = rng(7), graphs = [T1.WARMUP.graph, T1.INCIDENT.graph].concat(T1.LEVELS.map(l => l.graph), [T1.LEVELS[2].graphRedesigned]), out = [];
  for (let i = 0; i < n; i++) {
    const g = graphs[Math.floor(r() * graphs.length)], guards = {}, seen = [];
    g.edges.forEach(e => {
      const x = r();
      if (x < 0.3) guards[e.id] = { kind: 'rule', certified: r() < 0.3 };
      else if (x < 0.4) guards[e.id] = { kind: 'rule', certified: false, known: r() < 0.5 };
      else if (x < 0.55) guards[e.id] = { kind: 'judge' };
    });
    g.nodes.forEach(nd => { if (nd.kind === 'output' && r() < 0.25) seen.push(nd.id); });
    const a = T1.asp(g, guards, seen);
    out.push({ program: a.text, answers: a.answers.map(x => x.slice().sort().join(' ')).sort() });
  }
  return out;
}

if (process.argv[2] === '--cases') { console.log(JSON.stringify(cases(Number(process.argv[3] || 300)))); return; }

const a0 = T1.asp(T1.LEVELS[0].graph, {}, []);
ok('no guards: one answer set', a0.answers.length === 1);
ok('no guards: the failure reaches both outputs', a0.answers[0].join(' ') === 'reach(pay) reach(mail)');
ok('solved level 1: one answer set, and no output in it', T1.asp(T1.LEVELS[0].graph, { 'llm-pay': { kind: 'rule', certified: true }, 'tool-mail': { kind: 'rule', certified: true } }, []).answers.map(a => a.join(' ')).join('|') === 'works(llm_pay) works(tool_mail)');
const a1 = T1.asp(T1.LEVELS[0].graph, { 'llm-pay': { kind: 'rule', certified: false }, 'tool-mail': { kind: 'judge' } }, []);
ok('one open rule guard: two answer sets', a1.answers.length === 2);
ok('facts name the guards', /rule_guard\(llm_pay\)\./.test(a1.facts) && /learned_guard\(tool_mail\)\./.test(a1.facts));
const a2 = T1.asp(T1.INCIDENT.graph, { 'bil-pay': { kind: 'rule', known: true }, 'ref-pay': { kind: 'rule' }, 'sal-pay': { kind: 'rule' } }, ['pay']);
ok('incident: a log and a test leave three worlds', a2.answers.length === 3);
ok('identifiers are valid constants', cases(40).every(c => !/[(, ][^a-z%#:{} \n]/.test(c.program.split('% candidates')[0].replace(/%[^\n]*/g, ''))));
process.exit(fails ? 1 : 0);
