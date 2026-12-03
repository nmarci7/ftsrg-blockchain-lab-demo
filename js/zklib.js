/* Shared by both parts of task 3: loads the prover library on first use, and turns proofs into text.
   Everything runs on one thread, so nothing depends on web workers. */
(function () {
  'use strict';
  var cache = {};

  function script(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = function () { reject(new Error('could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function once(key, make) {
    if (!cache[key]) { cache[key] = make(); cache[key].catch(function () { delete cache[key]; }); }
    return cache[key];
  }
  function unb64(s) {
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function b64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return unb64(s);
  }
  function fieldToBytes(dec) {
    var hex = BigInt(dec).toString(16).padStart(64, '0'), out = new Uint8Array(32);
    for (var i = 0; i < 32; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  function bytesToField(bytes) {
    var hex = '';
    for (var i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
    return BigInt('0x' + hex).toString();
  }
  // a Groth16 proof is three curve points: 2 + 4 + 2 coordinates of 32 bytes each
  function packProof(p) {
    var parts = [p.pi_a[0], p.pi_a[1], p.pi_b[0][0], p.pi_b[0][1], p.pi_b[1][0], p.pi_b[1][1], p.pi_c[0], p.pi_c[1]];
    var out = new Uint8Array(256);
    parts.forEach(function (x, i) { out.set(fieldToBytes(x), i * 32); });
    return out;
  }
  function unpackProof(bytes) {
    if (bytes.length !== 256) throw new Error('a proof is 256 bytes long, this is ' + bytes.length);
    var f = [];
    for (var i = 0; i < 8; i++) f.push(bytesToField(bytes.subarray(i * 32, i * 32 + 32)));
    return { pi_a: [f[0], f[1], '1'], pi_b: [[f[2], f[3]], [f[4], f[5]], ['1', '0']], pi_c: [f[6], f[7], '1'], protocol: 'groth16', curve: 'bn128' };
  }

  // the library, with one single-threaded curve that its set-up and verifier code reuse
  function snark() {
    return once('snark', function () {
      return script('vendor/snarkjs.min.js').then(function () {
        var s = window.snarkjs;
        return s.curves.getCurveFromName('bn128', { singleThread: true }).then(function (c) { globalThis.curve_bn128 = c; return s; });
      });
    });
  }
  // part B: the queens circuit with its keys
  function queens() {
    return once('queens', function () {
      return snark().then(function (s) {
        return script('zk/assets.js').then(function () {
          var a = window.LabZkAssets;
          return { snarkjs: s, wasm: unb64(a.wasm), zkey: unb64(a.zkey), vkey: a.vkey };
        });
      });
    });
  }
  // part A: powers of tau, from which keys for a small circuit are derived in the browser
  function ptau() {
    return once('ptau', function () {
      return snark().then(function (s) {
        return script('zk/ptau.js').then(function () { return { snarkjs: s, ptau: unb64(window.LabPtau) }; });
      });
    });
  }

  window.LabZk = {
    snark: snark, queens: queens, ptau: ptau,
    b64url: b64url, unb64url: unb64url, fieldToBytes: fieldToBytes, bytesToField: bytesToField,
    packProof: packProof, unpackProof: unpackProof
  };
})();
