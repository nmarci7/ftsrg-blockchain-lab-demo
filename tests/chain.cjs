// The hash chain of section 2, part A, against Node's own SHA-256.
require('../js/sha256.js');
const C = require('../js/chain.js');
const crypto = require('crypto');
let fails = 0;
function ok(c, msg) { if (!c) { fails++; console.log('FAIL', msg); } }

const chain = C.start();
chain.forEach(b => ok(crypto.createHash('sha256').update(b.prev + '\n' + b.entries.join('\n')).digest('hex') === C.fingerprint(b), 'fingerprint is SHA-256'));
ok(C.firstBroken(chain) === -1, 'the honest chain is intact');
for (let i = 0; i < chain.length - 1; i++) {
  const m = C.copy(chain);
  m[i].entries[0] = 'Pay 900 to an unknown address';
  ok(C.firstBroken(m) === i + 1, 'rewriting block ' + i + ' breaks the link of block ' + (i + 1));
  C.repair(m);
  ok(C.firstBroken(m) === -1, 'recomputing the fingerprints makes the copy consistent');
  ok(C.tip(m) !== C.tip(chain), 'and it ends in a different fingerprint');
}
const last = C.copy(chain);
last[last.length - 1].entries[0] = 'Pay 900 to an unknown address';
ok(C.firstBroken(last) === -1 && C.tip(last) !== C.tip(chain), 'rewriting the last block changes only the final fingerprint');
console.log(fails ? fails + ' FAILED' : 'all chain checks passed');
process.exitCode = fails ? 1 : 0;
