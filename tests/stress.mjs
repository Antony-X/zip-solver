// node stress.mjs SIZE SECONDS  solves random boards of one size until the time is up, and reports the slowest ones.
import '../extension/solver.js';
import { rng, randomBoard, mistakes } from './boards.mjs';
const size = +process.argv[2], secs = +process.argv[3], rand = rng(1000 + size);
const kinds = [{}, { numbers: 2 }, { numbers: 4, wallShare: 0 }, { numbers: 4, wallShare: 0.3 }, { numbers: 10 }];
const t = []; let bad = 0, midBad = 0, slow = null; const end = performance.now() + secs * 1000;
for (let i = 0; performance.now() < end; i++) {
  const { board, path } = randomBoard(size, size, rand, kinds[i % kinds.length]);
  const a = performance.now(); const r = ZipSolver.solve(board); const ms = performance.now() - a;
  t.push(ms); if (!slow || ms > slow.ms) slow = { ms, kind: i % kinds.length };
  const m = r.path ? mistakes(board, r.path) : r.error; if (m) { bad++; if (bad < 4) console.log('BAD', size, m, JSON.stringify(board)); }
  // Carry on from a partly drawn line that is known to lead somewhere.
  const k = 2 + Math.floor(rand() * (path.length - 3)); const q = ZipSolver.solve(board, { drawn: path.slice(0, k) });
  const m2 = q.path ? mistakes(board, q.path) || (new Set(q.path.slice(0, k).concat(path.slice(0, k))).size !== k ? 'left the drawn cells' : null) : q.error;
  if (m2) { midBad++; if (midBad < 4) console.log('MID', size, m2); }
}
t.sort((x, y) => x - y); const q = (p) => t[Math.min(t.length - 1, Math.floor(t.length * p))].toFixed(1);
console.log(`${size}x${size}: ${t.length} boards, wrong ${bad}, wrong from halfway ${midBad}, ms median ${q(0.5)} p99 ${q(0.99)} max ${slow.ms.toFixed(1)} (kind ${slow.kind})`);
