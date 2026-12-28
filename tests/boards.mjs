// Random boards with a known answer, plus an independent checker that shares no code with the solver.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const around = (c, rows, cols) => {
  const out = [];
  if (c >= cols) out.push(c - cols);
  if (c < (rows - 1) * cols) out.push(c + cols);
  if (c % cols) out.push(c - 1);
  if (c % cols < cols - 1) out.push(c + 1);
  return out;
};

// Start from a snake and scramble it by re-tying one end many times. The result still visits every cell once.
export function randomBoard(rows, cols, rand, { numbers, wallShare } = {}) {
  let path = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) path.push(r * cols + (r % 2 ? cols - 1 - c : c));
  const n = path.length;
  for (let i = 0; i < n * 40; i++) {
    if (rand() < 0.5) path.reverse();
    const nb = around(path[n - 1], rows, cols).filter((x) => x !== path[n - 2]);
    const k = path.indexOf(nb[Math.floor(rand() * nb.length)]);
    path = path.slice(0, k + 1).concat(path.slice(k + 1).reverse());
  }
  const count = numbers ?? 2 + Math.floor(rand() * (n / 4));
  const spots = new Set([0, n - 1]);
  while (spots.size < count) spots.add(Math.floor(rand() * n));
  const nums = {};
  [...spots].sort((a, b) => a - b).forEach((p, i) => (nums[path[p]] = i + 1));
  const joined = new Set(path.slice(1).map((c, i) => Math.min(c, path[i]) + '-' + Math.max(c, path[i])));
  const share = wallShare ?? rand() * 0.4;
  const walls = [];
  for (let c = 0; c < n; c++) for (const d of around(c, rows, cols)) if (d > c && !joined.has(c + '-' + d) && rand() < share) walls.push([c, d]);
  return { board: { rows, cols, numbers: nums, walls }, path };
}

export function mistakes(board, path) {
  const { rows, cols, numbers, walls } = board;
  const n = rows * cols;
  if (!Array.isArray(path) || path.length !== n) return 'wrong length';
  if (new Set(path).size !== n || path.some((c) => c < 0 || c >= n)) return 'cell missing or repeated';
  const wall = new Set(walls.flatMap(([a, b]) => [`${a},${b}`, `${b},${a}`]));
  let want = 1;
  for (let i = 0; i < n; i++) {
    if (i) {
      const [a, b] = [path[i - 1], path[i]];
      const dist = Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) + Math.abs((a % cols) - (b % cols));
      if (dist !== 1) return `jump from ${a} to ${b}`;
      if (wall.has(`${a},${b}`)) return `crosses the wall between ${a} and ${b}`;
    }
    if (numbers[path[i]]) if (numbers[path[i]] !== want++) return `numbers out of order at ${path[i]}`;
  }
  return numbers[path[0]] === 1 ? null : 'does not start at 1';
}
