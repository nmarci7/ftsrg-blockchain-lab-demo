/* A miniature circuit language for task 3, modelled on circom.
   Text -> signals and rank-1 constraints (A * B = C) over the BN254 scalar field,
   plus witness calculation and the two binary files snarkjs needs (.r1cs, .wtns).

     secret x;              a private input
     public y;              a public input
     signal t <== x * x;    compute t and constrain it
     signal i <-- 1 / x;    compute only (a hint); no constraint
     y === t * x + x + 5;   constrain only

   No DOM in this file: it runs in the browser and in Node tests. */
(function (root) {
  'use strict';

  var P = BigInt('21888242871839275222246405745257275088548364400416034343698204186575808495617');
  var ZERO = BigInt(0), ONE = BigInt(1);

  function mod(x) { x %= P; return x < ZERO ? x + P : x; }
  function inverse(x) {
    x = mod(x);
    if (x === ZERO) return ZERO;                 // as in circom: 1/0 evaluates to 0, and a constraint must catch it
    var a = x, b = P, u = ONE, v = ZERO;
    while (a !== ZERO) {
      var q = b / a, t = b - q * a; b = a; a = t;
      t = v - q * u; v = u; u = t;
    }
    return mod(v);
  }
  // show field elements the way people read them: the upper half of the field as negative numbers
  function show(v) {
    var s = v > P / BigInt(2) ? '-' + (P - v).toString() : v.toString();
    return s.length > 14 ? s.slice(0, 6) + '…' + s.slice(-4) : s;
  }

  function signed(v) { return v > P / BigInt(2) ? '-' + (P - v).toString() : v.toString(); }

  // ---------------------------------------------------------------- tokens and expressions
  function tokens(text) {
    var out = [], re = /\s*(<==|<--|===|[A-Za-z_][A-Za-z0-9_]*|[0-9]+|[-+*\/(),])/y, m;
    re.lastIndex = 0;
    while (re.lastIndex < text.length) {
      if (/^\s*$/.test(text.slice(re.lastIndex))) break;
      var at = re.lastIndex;
      m = re.exec(text);
      if (!m) throw new Error('cannot read "' + text.slice(at).trim().slice(0, 12) + '"');
      out.push(m[1]);
    }
    return out;
  }

  function parseExpr(tk) {
    var i = 0;
    function peek() { return tk[i]; }
    function primary() {
      var t = tk[i++];
      if (t === undefined) throw new Error('the expression ends too early');
      if (t === '(') { var e = sum(); if (tk[i++] !== ')') throw new Error('a closing ) is missing'); return e; }
      if (t === '-') return { t: 'neg', a: primary() };
      if (/^[0-9]+$/.test(t)) return { t: 'num', v: BigInt(t) };
      if (/^[A-Za-z_]/.test(t)) return { t: 'sig', name: t };
      throw new Error('unexpected "' + t + '"');
    }
    function product() {
      var e = primary();
      while (peek() === '*' || peek() === '/') { var op = tk[i++]; e = { t: op === '*' ? 'mul' : 'div', a: e, b: primary() }; }
      return e;
    }
    function sum() {
      var e = product();
      while (peek() === '+' || peek() === '-') { var op = tk[i++]; e = { t: op === '+' ? 'add' : 'sub', a: e, b: product() }; }
      return e;
    }
    var e = sum();
    if (i < tk.length) throw new Error('unexpected "' + tk[i] + '"');
    return e;
  }

  function pretty(tk) { return tk.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')').replace(/ ,/g, ','); }

  function refs(ast, into) {
    into = into || [];
    if (!ast) return into;
    if (ast.t === 'sig') { if (into.indexOf(ast.name) < 0) into.push(ast.name); }
    else { refs(ast.a, into); refs(ast.b, into); }
    return into;
  }

  // ---------------------------------------------------------------- linear combinations: { signalId: coefficient }, id 0 is the constant 1
  function lcConst(v) { var o = {}; v = mod(v); if (v !== ZERO) o[0] = v; return o; }
  function lcSig(id) { var o = {}; o[id] = ONE; return o; }
  function lcAdd(a, b, sign) {
    var o = {}, k;
    for (k in a) o[k] = a[k];
    for (k in b) { var v = mod((o[k] || ZERO) + (sign < 0 ? -b[k] : b[k])); if (v === ZERO) delete o[k]; else o[k] = v; }
    return o;
  }
  function lcScale(a, s) { var o = {}, k; s = mod(s); if (s === ZERO) return o; for (k in a) o[k] = mod(a[k] * s); return o; }
  function lcIsConst(a) { for (var k in a) if (k !== '0') return false; return true; }
  function lcConstValue(a) { return a[0] || ZERO; }
  function lcEmpty(a) { for (var k in a) return false; return true; }

  // an expression with at most one multiplication: qa * qb + lin
  function quad(ast, env) {
    switch (ast.t) {
      case 'num': return { lin: lcConst(ast.v) };
      case 'sig':
        if (!(ast.name in env)) throw new Error('"' + ast.name + '" is not declared');
        return { lin: lcSig(env[ast.name]) };
      case 'neg': return qScale(quad(ast.a, env), -ONE);
      case 'add': case 'sub':
        var x = quad(ast.a, env), y = quad(ast.b, env);
        if (ast.t === 'sub') y = qScale(y, -ONE);
        if (x.qa && y.qa) throw new Error('two multiplications in one constraint. Give one of the products a name first, for example: signal t <== … * …;');
        return { qa: x.qa || y.qa, qb: x.qb || y.qb, lin: lcAdd(x.lin, y.lin, 1) };
      case 'mul':
        var l = quad(ast.a, env), r = quad(ast.b, env);
        if (!l.qa && lcIsConst(l.lin)) return qScale(r, lcConstValue(l.lin));
        if (!r.qa && lcIsConst(r.lin)) return qScale(l, lcConstValue(r.lin));
        if (l.qa || r.qa) throw new Error('a product of three signals does not fit into one constraint. Give the first product a name: signal t <== … * …;');
        return { qa: l.lin, qb: r.lin, lin: {} };
      case 'div':
        throw new Error('a division cannot be a constraint. Compute it with <-- and constrain the result with a multiplication');
    }
    throw new Error('cannot read this expression');
  }
  function qScale(q, s) { return q.qa ? { qa: lcScale(q.qa, s), qb: q.qb, lin: lcScale(q.lin, s) } : { lin: lcScale(q.lin, s) }; }

  // ---------------------------------------------------------------- compile
  function compile(source) {
    var c = { signals: [{ name: '1', kind: 'one' }], steps: [], constraints: [], checks: [], errors: [], warnings: [], source: source };
    var env = {};                               // name -> signal id, declared so far
    var value = {};                             // name -> true once it has a value (inputs, assigned signals)

    function declare(name, kind, line) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error('"' + name + '" is not a valid name');
      if (['secret', 'public', 'signal'].indexOf(name) >= 0) throw new Error('"' + name + '" is a keyword');
      if (name in env) throw new Error('"' + name + '" is declared twice');
      env[name] = c.signals.length;
      c.signals.push({ name: name, kind: kind, line: line, how: null, expr: null });
      if (kind !== 'signal') value[name] = true;
    }
    function needValues(ast) {
      refs(ast).forEach(function (n) {
        if (!(n in env)) throw new Error('"' + n + '" is not declared');
        if (!value[n]) throw new Error('"' + n + '" is used before it has a value');
      });
    }
    function addConstraint(q, line, text) {
      // qa * qb + lin = 0   ->   qa * qb = -lin
      c.constraints.push({ a: q.qa || {}, b: q.qb || {}, c: lcScale(q.lin, -ONE), line: line, text: text });
    }
    function assign(name, op, exprTokens, line, text) {
      if (!(name in env)) throw new Error('"' + name + '" is not declared');
      var s = c.signals[env[name]];
      if (s.kind !== 'signal') throw new Error('"' + name + '" is an input: its value comes from outside');
      if (s.how) throw new Error('"' + name + '" already has a value');
      var ast = parseExpr(exprTokens);
      needValues(ast);
      if (op === '<==') {
        var q = quad(ast, env);
        addConstraint({ qa: q.qa, qb: q.qb, lin: lcAdd(q.lin, lcSig(env[name]), -1) }, line, text);
      }
      s.how = op; s.expr = ast; s.exprText = pretty(exprTokens); s.deps = refs(ast);
      value[name] = true;
      c.steps.push({ id: env[name], ast: ast, line: line });
    }

    var clean = source.replace(/\/\*[\s\S]*?\*\//g, function (m) { return m.replace(/[^\n]/g, ' '); });
    clean.split('\n').forEach(function (rawLine, n) {
      var line = n + 1;
      rawLine.replace(/\/\/.*$/, '').split(';').forEach(function (stmt) {
        var text = stmt.trim();
        if (!text) return;
        try {
          var tk = tokens(text), head = tk[0];
          var at = Math.max(tk.indexOf('<=='), tk.indexOf('<--'), tk.indexOf('==='));
          if (head === 'secret' || head === 'public') {
            if (at >= 0) throw new Error('an input has no formula: its value comes from outside');
            names(tk.slice(1)).forEach(function (nm) { declare(nm, head, line); });
          } else if (head === 'signal') {
            if (at < 0) names(tk.slice(1)).forEach(function (nm) { declare(nm, 'signal', line); });
            else {
              if (at !== 2 || tk[at] === '===') throw new Error('write: signal name <== expression');
              declare(tk[1], 'signal', line);
              assign(tk[1], tk[at], tk.slice(at + 1), line, text);
            }
          } else if (at < 0) {
            throw new Error('a line is a declaration (secret, public, signal), an assignment (<== or <--) or a constraint (===)');
          } else if (tk[at] === '===') {
            var l = parseExpr(tk.slice(0, at)), r = parseExpr(tk.slice(at + 1));
            needValues(l); needValues(r);
            addConstraint(quad({ t: 'sub', a: l, b: r }, env), line, text);
            c.checks.push({ line: line, text: pretty(tk), deps: refs(r, refs(l)), index: c.constraints.length - 1 });
          } else {
            if (at !== 1) throw new Error('the left side of ' + tk[at] + ' is one signal name');
            assign(tk[0], tk[at], tk.slice(2), line, text);
          }
        } catch (e) { c.errors.push({ line: line, msg: e.message }); }
      });
    });
    function names(tk) {
      var out = [];
      if (!tk.length) throw new Error('a name is missing');
      tk.forEach(function (t, i) {
        if (i % 2 === 1) { if (t !== ',') throw new Error('separate names with commas'); }
        else out.push(t);
      });
      if (tk.length % 2 === 0) throw new Error('a name is missing after the comma');
      return out;
    }

    c.signals.forEach(function (s, id) {
      if (s.kind === 'signal' && !s.how) c.errors.push({ line: s.line, msg: '"' + s.name + '" is declared but never gets a value' });
      if (id === 0) return;
      var used = c.constraints.some(function (k) { return (id in k.a) || (id in k.b) || (id in k.c); });
      if (!used && s.how === '<--') c.warnings.push({ line: s.line, msg: '"' + s.name + '" is computed with <-- and no constraint mentions it: a dishonest prover can put any value there' });
      else if (!used && s.kind === 'secret') c.warnings.push({ line: s.line, msg: 'no constraint mentions the secret "' + s.name + '": the proof says nothing about it' });
      else if (!used && s.kind === 'public') c.warnings.push({ line: s.line, msg: 'no constraint mentions the public input "' + s.name + '"' });
    });

    // wire numbers in the order snarkjs expects: 1, public inputs, private inputs, the rest
    c.wireOf = [0];
    var next = 1;
    ['public', 'secret', 'signal'].forEach(function (kind) {
      c.signals.forEach(function (s, id) { if (s.kind === kind) c.wireOf[id] = next++; });
    });
    c.nWires = next;
    c.publics = c.signals.filter(function (s) { return s.kind === 'public'; }).map(function (s) { return s.name; });
    c.secrets = c.signals.filter(function (s) { return s.kind === 'secret'; }).map(function (s) { return s.name; });
    c.ok = c.errors.length === 0;
    c.env = env;
    return c;
  }

  // ---------------------------------------------------------------- witness
  function evalAst(ast, vals, env) {
    switch (ast.t) {
      case 'num': return mod(ast.v);
      case 'sig': return vals[env[ast.name]];
      case 'neg': return mod(-evalAst(ast.a, vals, env));
      case 'add': return mod(evalAst(ast.a, vals, env) + evalAst(ast.b, vals, env));
      case 'sub': return mod(evalAst(ast.a, vals, env) - evalAst(ast.b, vals, env));
      case 'mul': return mod(evalAst(ast.a, vals, env) * evalAst(ast.b, vals, env));
      case 'div': return mod(evalAst(ast.a, vals, env) * inverse(evalAst(ast.b, vals, env)));
    }
  }
  function evalLc(lc, vals) {
    var s = ZERO;
    for (var k in lc) s += lc[k] * vals[k];
    return mod(s);
  }
  function parseValue(v) {
    if (typeof v === 'bigint') return mod(v);
    if (typeof v === 'number') return mod(BigInt(v));
    var t = String(v == null ? '' : v).trim();
    if (!/^-?[0-9]+$/.test(t)) return null;
    return mod(BigInt(t));
  }

  // inputs: { name: number | string }.  override: { name: value } replaces computed signals (a cheating prover).
  function witness(c, inputs, override) {
    var vals = [ONE], missing = [];
    c.signals.forEach(function (s, id) {
      if (s.kind === 'public' || s.kind === 'secret') {
        var v = parseValue(inputs ? inputs[s.name] : null);
        if (v === null) missing.push(s.name);
        vals[id] = v;
      }
    });
    if (missing.length || !c.ok) return { ready: false, missing: missing };
    c.steps.forEach(function (st) {
      var name = c.signals[st.id].name;
      var forced = override && (name in override) ? parseValue(override[name]) : null;
      vals[st.id] = forced !== null ? forced : evalAst(st.ast, vals, c.env);
    });
    var checks = c.constraints.map(function (k) { return mod(evalLc(k.a, vals) * evalLc(k.b, vals) - evalLc(k.c, vals)) === ZERO; });
    var wires = [];
    vals.forEach(function (v, id) { wires[c.wireOf[id]] = v; });
    return {
      ready: true, vals: vals, wires: wires, checks: checks,
      ok: checks.every(function (x) { return x; }),
      publicSignals: c.publics.map(function (n) { return vals[c.env[n]].toString(); })
    };
  }

  // ---------------------------------------------------------------- pretty printing
  function lcText(c, lc) {
    var parts = [];
    Object.keys(lc).map(Number).sort(function (a, b) { return (a === 0) - (b === 0) || a - b; }).forEach(function (id) {
      var v = lc[id], neg = v > P / BigInt(2), mag = neg ? P - v : v;
      var body = id === 0 ? mag.toString() : (mag === ONE ? '' : mag.toString() + '·') + c.signals[id].name;
      parts.push((parts.length ? (neg ? ' − ' : ' + ') : (neg ? '−' : '')) + body);
    });
    return parts.length ? parts.join('') : '0';
  }
  function constraintText(c, k) {
    if (lcEmpty(k.a) || lcEmpty(k.b)) return lcText(c, k.c) + ' = 0';
    return '(' + lcText(c, k.a) + ') × (' + lcText(c, k.b) + ') = ' + lcText(c, k.c);
  }

  // ---------------------------------------------------------------- binary files for snarkjs
  function Writer() { this.parts = []; this.length = 0; }
  Writer.prototype.u32 = function (v) { var b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); this.parts.push(b); this.length += 4; };
  Writer.prototype.u64 = function (v) { this.u32(v >>> 0); this.u32(Math.floor(v / 4294967296)); };
  Writer.prototype.fe = function (v) {
    var b = new Uint8Array(32), x = v;
    for (var i = 0; i < 32; i++) { b[i] = Number(x & BigInt(255)); x >>= BigInt(8); }
    this.parts.push(b); this.length += 32;
  };
  Writer.prototype.ascii = function (s) { var b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); this.parts.push(b); this.length += b.length; };
  Writer.prototype.section = function (type, w) { this.u32(type); this.u64(w.length); this.parts = this.parts.concat(w.parts); this.length += w.length; };
  Writer.prototype.bytes = function () {
    var out = new Uint8Array(this.length), at = 0;
    this.parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  };

  function toR1cs(c) {
    var head = new Writer();
    head.u32(32); head.fe(P);
    head.u32(c.nWires); head.u32(0); head.u32(c.publics.length); head.u32(c.secrets.length);
    head.u64(c.nWires); head.u32(c.constraints.length);
    var body = new Writer();
    c.constraints.forEach(function (k) {
      [k.a, k.b, k.c].forEach(function (lc) {
        var terms = Object.keys(lc).map(function (id) { return [c.wireOf[id], lc[id]]; }).sort(function (x, y) { return x[0] - y[0]; });
        body.u32(terms.length);
        terms.forEach(function (t) { body.u32(t[0]); body.fe(t[1]); });
      });
    });
    var map = new Writer();
    for (var i = 0; i < c.nWires; i++) map.u64(i);
    var w = new Writer();
    w.ascii('r1cs'); w.u32(1); w.u32(3);
    w.section(1, head); w.section(2, body); w.section(3, map);
    return w.bytes();
  }

  function toWtns(wires) {
    var head = new Writer();
    head.u32(32); head.fe(P); head.u32(wires.length);
    var body = new Writer();
    wires.forEach(function (v) { body.fe(v); });
    var w = new Writer();
    w.ascii('wtns'); w.u32(2); w.u32(2);
    w.section(1, head); w.section(2, body);
    return w.bytes();
  }

  // ---------------------------------------------------------------- from constraints to one polynomial identity (QAP)
  function pTrim(a) { while (a.length && a[a.length - 1] === ZERO) a.pop(); return a; }
  function pMul(a, b) {
    if (!a.length || !b.length) return [];
    var o = new Array(a.length + b.length - 1).fill(ZERO);
    for (var i = 0; i < a.length; i++) for (var j = 0; j < b.length; j++) o[i + j] = mod(o[i + j] + a[i] * b[j]);
    return pTrim(o);
  }
  function pSub(a, b) {
    var o = [];
    for (var i = 0; i < Math.max(a.length, b.length); i++) o.push(mod((a[i] || ZERO) - (b[i] || ZERO)));
    return pTrim(o);
  }
  function pEval(a, x) { var r = ZERO; for (var i = a.length - 1; i >= 0; i--) r = mod(r * x + a[i]); return r; }
  // a = q * z + rem, for a monic z
  function pDivMod(a, z) {
    var rem = a.slice(), q = new Array(Math.max(0, a.length - z.length + 1)).fill(ZERO);
    for (var i = rem.length - z.length; i >= 0; i--) {
      var f = rem[i + z.length - 1];
      q[i] = f;
      if (f !== ZERO) for (var j = 0; j < z.length; j++) rem[i + j] = mod(rem[i + j] - f * z[j]);
    }
    return { q: pTrim(q), rem: pTrim(rem) };
  }
  // the polynomial of degree below m with value ys[i] at the point i + 1
  function interpolate(ys, zPoly) {
    var m = ys.length, out = new Array(m).fill(ZERO);
    for (var i = 0; i < m; i++) {
      if (ys[i] === ZERO) continue;
      var xi = BigInt(i + 1), basis = pDivMod(zPoly, [mod(-xi), ONE]).q, den = ONE;
      for (var j = 0; j < m; j++) if (j !== i) den = mod(den * (xi - BigInt(j + 1)));
      var f = mod(ys[i] * inverse(den));
      for (var k = 0; k < basis.length; k++) out[k] = mod(out[k] + basis[k] * f);
    }
    return pTrim(out);
  }
  // A(x), B(x), C(x) take, at x = i, the value of the i-th constraint's three sides for this witness.
  // All constraints hold exactly when Z(x) = (x-1)...(x-m) divides A*B - C.
  function qap(c, vals) {
    var m = c.constraints.length, Z = [ONE];
    for (var i = 1; i <= m; i++) Z = pMul(Z, [mod(BigInt(-i)), ONE]);
    var side = function (name) { return interpolate(c.constraints.map(function (k) { return evalLc(k[name], vals); }), Z); };
    var A = side('a'), B = side('b'), C = side('c');
    var P = pSub(pMul(A, B), C), d = pDivMod(P, Z);
    return {
      m: m, degree: Math.max(0, P.length - 1), divisible: d.rem.length === 0,
      at: function (r) {
        var lhs = mod(pEval(A, r) * pEval(B, r) - pEval(C, r)), rhs = mod(pEval(d.q, r) * pEval(Z, r));
        return { a: pEval(A, r), b: pEval(B, r), c: pEval(C, r), z: pEval(Z, r), h: pEval(d.q, r), lhs: lhs, rhs: rhs, equal: lhs === rhs };
      }
    };
  }

  // the three matrices, one row per constraint, columns in wire order; and the wire names
  function matrices(c) {
    var names = [];
    c.signals.forEach(function (s, id) { names[c.wireOf[id]] = s.name; });
    function row(lc) { var r = names.map(function () { return ZERO; }); for (var id in lc) r[c.wireOf[id]] = lc[id]; return r; }
    return { names: names, rows: c.constraints.map(function (k) { return { a: row(k.a), b: row(k.b), c: row(k.c), line: k.line }; }) };
  }

  // ---------------------------------------------------------------- exercises
  // A circuit passes when it accepts every "yes" case and rejects every "no" case, fed through its inputs.
  function runTests(c, spec) {
    if (!c.ok) return { pass: false, reason: 'The circuit does not compile yet.' };
    var want = spec.secret.concat(spec.public).slice().sort().join(', ');
    var have = c.secrets.concat(c.publics).slice().sort().join(', ');
    var kindsOk = spec.secret.every(function (n) { return c.secrets.indexOf(n) >= 0; }) && spec.public.every(function (n) { return c.publics.indexOf(n) >= 0; });
    if (want !== have || !kindsOk) {
      return { pass: false, reason: 'The task expects these inputs and no others: ' +
        (spec.secret.length ? 'secret ' + spec.secret.join(', ') : '') + (spec.secret.length && spec.public.length ? '; ' : '') +
        (spec.public.length ? 'public ' + spec.public.join(', ') : '') + '.' };
    }
    var results = spec.cases.map(function (t) {
      var w = witness(c, t.in);
      return { in: t.in, expect: t.ok, got: w.ready && w.ok, why: t.why };
    });
    var wrong = results.filter(function (r) { return r.got !== r.expect; });
    return { pass: wrong.length === 0, results: results, wrong: wrong };
  }

  var api = {
    P: P, mod: mod, inverse: inverse, show: show, signed: signed,
    compile: compile, witness: witness, refs: refs, parseValue: parseValue,
    lcText: lcText, constraintText: constraintText,
    toR1cs: toR1cs, toWtns: toWtns, runTests: runTests, qap: qap, matrices: matrices
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LabCircuit = api;
})(typeof window !== 'undefined' ? window : globalThis);
