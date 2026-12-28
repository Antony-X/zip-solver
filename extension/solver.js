// Finds the one line that starts at 1, visits every cell once, meets the numbers in order and never crosses a wall.
// Pure logic: no page access, so the same file runs in the extension and in the tests.
(function (root) {
  'use strict';

  /**
   * board: { rows, cols, numbers: {cell: n}, walls: [[a, b], ...] }  cells are numbered left to right, top to bottom.
   * opts.drawn: cells the player has already filled (any order). The line must begin by covering exactly those.
   * opts.head: the cell the player's line ends on, when known.
   * opts.timeMs: give up after this long.
   * Returns { path } or { error: 'invalid' | 'none' | 'timeout' }.
   */
  function solve(board, opts = {}) {
    const n = board.rows * board.cols;
    const deadline = now() + (opts.timeMs || 8000);
    const order = Object.entries(board.numbers).map(([c, k]) => [+k, +c]).sort((a, b) => a[0] - b[0]);
    if (n < 2 || order.length < 1 || order.some(([k], i) => k !== i + 1)) return { error: 'invalid' };

    const next = neighbours(board);
    const start = order[0][1];
    const last = order.length > 1 ? order[order.length - 1][1] : -1;
    const drawn = opts.drawn && opts.drawn.length > 1 ? new Set(opts.drawn) : null;
    if (drawn && !drawn.has(start)) return { error: 'none' };

    // Every published board ends on the highest number. If one ever does not, the second pass leaves the end open.
    let timedOut = false;
    for (const end of last >= 0 ? [last, -1] : [-1]) {
      const r = search(n, board.cols, next, board.numbers, order.length, start, end, drawn, opts.head ?? -1, deadline);
      if (r.path) return r;
      timedOut = timedOut || r.error === 'timeout';
      if (timedOut) break;
    }
    return { error: timedOut ? 'timeout' : 'none' };
  }

  function neighbours(board) {
    const { rows, cols } = board;
    const blocked = new Set(board.walls.flatMap(([a, b]) => [a + '-' + b, b + '-' + a]));
    return Array.from({ length: rows * cols }, (_, c) => {
      const out = [];
      if (c >= cols) out.push(c - cols);
      if (c % cols < cols - 1) out.push(c + 1);
      if (c < (rows - 1) * cols) out.push(c + cols);
      if (c % cols > 0) out.push(c - 1);
      return out.filter((d) => !blocked.has(c + '-' + d));
    });
  }

  function search(n, cols, next, numbers, count, start, end, drawn, drawnHead, deadline) {
    const num = new Int16Array(n);
    for (const c in numbers) num[c] = numbers[c];

    // A line alternates between the two chessboard colours, which rules out many impossible boards at once.
    if (end >= 0) {
      const colour = (c) => (Math.floor(c / cols) + (c % cols)) & 1;
      let same = 0;
      for (let c = 0; c < n; c++) if (colour(c) === colour(start)) same++;
      if (same !== Math.ceil(n / 2) || (colour(end) === colour(start)) !== (n % 2 === 1)) return { error: 'none' };
    }

    const used = new Uint8Array(n);
    const path = new Int16Array(n);
    const depthOf = new Int32Array(n);
    const low = new Int32Array(n);
    let budget = 0;
    let noise = 0.9;
    let seed = 1;
    const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

    // Can one line still run from the head through every empty cell? Walk the empty cells once and look for pinch points:
    // a pinch point is fine only when the end lies behind it, and nothing before the end may be cut off.
    let clock = 0;
    function walk(v, parent) {
      depthOf[v] = low[v] = ++clock;
      let holdsEnd = v === end;
      let branches = 0;
      for (const w of next[v]) {
        if (w === parent || (used[w] && w !== path[0])) continue;
        if (depthOf[w]) {
          if (depthOf[w] < low[v]) low[v] = depthOf[w];
          continue;
        }
        const r = walk(w, v);
        if (r < 0) return -1;
        branches++;
        if (low[w] < low[v]) low[v] = low[w];
        if (low[w] >= depthOf[v] && parent !== -1) {
          if (v === end) return -1;
          if (end >= 0 && r === 0) return -1;
        }
        if (r === 1) holdsEnd = true;
      }
      if (parent === -1 && branches > 1) return -1;
      return holdsEnd ? 1 : 0;
    }

    function possible(head, left) {
      depthOf.fill(0);
      clock = 0;
      // The walk starts at the head, so the head counts as an open cell while it runs.
      const keep = path[0];
      path[0] = head;
      const r = walk(head, -1);
      path[0] = keep;
      if (r < 0 || clock !== left + 1) return false;
      if (end < 0) {
        let tips = 0;
        for (let c = 0; c < n; c++) {
          if (used[c]) continue;
          let d = 0;
          for (const w of next[c]) if (!used[w] || w === head) d++;
          if (d < 2 && ++tips > 1) return false;
        }
      }
      return true;
    }

    // Between two numbers in a row the line may only use empty cells without a number. So split those cells into areas:
    // each pair of stops must touch each other or share an area, and each area must be shared by some pair.
    const stopAt = new Int16Array(count + 2);
    for (const c in numbers) stopAt[numbers[c]] = +c;
    const queue = new Int16Array(n);
    const area = new Int16Array(n);
    function stopsConnect(head, want) {
      area.fill(0);
      let areas = 0;
      for (let c = 0; c < n; c++) {
        if (used[c] || num[c] || area[c]) continue;
        if (++areas > 30) return true;
        let a = 0;
        let b = 0;
        queue[b++] = c;
        area[c] = areas;
        while (a < b) {
          for (const w of next[queue[a++]]) {
            if (used[w] || num[w] || area[w]) continue;
            area[w] = areas;
            queue[b++] = w;
          }
        }
      }
      let served = 0;
      let from = head;
      let fromAreas = touching(head);
      for (let k = want; k <= count; k++) {
        const to = stopAt[k];
        const toAreas = touching(to);
        const shared = fromAreas & toAreas;
        if (!shared && !next[from].includes(to)) return false;
        served |= shared;
        from = to;
        fromAreas = toAreas;
      }
      if (end < 0 || want > count) served |= fromAreas;
      return served === (2 ** (areas + 1) - 2 | 0);
    }
    function touching(c) {
      let bits = 0;
      for (const w of next[c]) if (area[w]) bits |= 1 << area[w];
      return bits;
    }

    // Forced links. Every empty cell needs a way in and a way out, so a cell with only two open sides must use both, and a
    // cell that already has both closes its other sides. Repeat until nothing changes. A loop, a cell left with too few
    // sides, or two numbers tied together out of order means the current line cannot be finished.
    const side = new Int16Array(n * 4).fill(-1);
    for (let c = 0; c < n; c++) for (const w of next[c]) side[c * 4 + (w === c - cols ? 0 : w === c + 1 ? 1 : w === c + cols ? 2 : 3)] = w;
    const open = new Uint8Array(n);
    const link = new Uint8Array(n);
    const need = new Uint8Array(n);
    const tip = new Int16Array(n);
    const size = new Int16Array(n);
    const near = new Int16Array(n);
    const todo = new Int16Array(n * 16);
    const BITS = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
    let waiting = 0;

    function drop(c, d) {
      const w = side[c * 4 + d];
      open[c] &= ~(1 << d);
      open[w] &= ~(1 << (d ^ 2));
      todo[waiting++] = c;
      todo[waiting++] = w;
    }

    function tie(u, d, head, cells) {
      const v = side[u * 4 + d];
      if (BITS[link[u]] === need[u] || BITS[link[v]] === need[v]) return false;
      const tu = tip[u];
      const tv = tip[v];
      if (tu === v) return false;
      const a = near[u];
      const b = near[v];
      if (a && b) {
        const way = b - a;
        if (way !== 1 && way !== -1) return false;
        if (near[tu] !== a && (a - near[tu]) * way < 0) return false;
        if (near[tv] !== b && (near[tv] - b) * way < 0) return false;
      }
      link[u] |= 1 << d;
      link[v] |= 1 << (d ^ 2);
      const farU = near[tu] || b;
      const farV = near[tv] || a;
      const total = size[tu] + size[tv];
      tip[tu] = tv;
      tip[tv] = tu;
      size[tu] = size[tv] = total;
      near[tu] = farU;
      near[tv] = farV;
      if (total < cells && ((tu === head && tv === end) || (tu === end && tv === head))) return false;
      if (total > 2) for (let k = 0; k < 4; k++) if (side[tu * 4 + k] === tv && open[tu] & (1 << k) && !(link[tu] & (1 << k))) drop(tu, k);
      todo[waiting++] = u;
      todo[waiting++] = v;
      return true;
    }

    function linksHold(head, want, cells) {
      waiting = 0;
      for (let c = 0; c < n; c++) {
        link[c] = 0;
        open[c] = 0;
        if (used[c] && c !== head) continue;
        const here = c === head ? want - 1 : num[c];
        for (let d = 0; d < 4; d++) {
          const w = side[c * 4 + d];
          if (w < 0 || (used[w] && w !== head)) continue;
          const there = w === head ? want - 1 : num[w];
          if (here && there && here - there !== 1 && there - here !== 1) continue;
          open[c] |= 1 << d;
        }
        need[c] = c === head || c === end ? 1 : 2;
        tip[c] = c;
        size[c] = 1;
        near[c] = here;
        todo[waiting++] = c;
      }
      while (waiting) {
        if (waiting > n * 16 - 24) return true;
        const c = todo[--waiting];
        const have = BITS[open[c]];
        if (have < need[c]) return false;
        const tied = BITS[link[c]];
        if (have === tied) continue;
        const rest = open[c] & ~link[c];
        if (tied === need[c]) {
          for (let d = 0; d < 4; d++) if (rest & (1 << d)) drop(c, d);
        } else if (have === need[c]) {
          for (let d = 0; d < 4; d++) if (rest & (1 << d) && open[c] & (1 << d) && !(link[c] & (1 << d)) && !tie(c, d, head, cells)) return false;
        }
      }
      return true;
    }

    let failed = new Set();
    const drawnCount = drawn ? drawn.size : 0;

    function key(head) {
      let s = '';
      for (let i = 0; i < n; i += 16) {
        let bits = 0;
        for (let j = i; j < i + 16 && j < n; j++) bits = (bits << 1) | used[j];
        s += String.fromCharCode(bits);
      }
      return s + String.fromCharCode(head);
    }

    // 1 solved, 0 impossible from here, -1 out of budget
    function step(depth, want) {
      const head = path[depth - 1];
      if (depth === n) return want > count ? 1 : 0;
      if (--budget < 0) return -1;
      if (!stopsConnect(head, want) || !possible(head, n - depth)) return 0;
      if (end >= 0 && !linksHold(head, want, n - depth + 1)) return 0;
      const id = key(head);
      if (failed.has(id)) return 0;

      const moves = [];
      for (const w of next[head]) {
        if (used[w] || (num[w] && num[w] !== want)) continue;
        if (w === end && depth !== n - 1) continue;
        if (depth < drawnCount && !drawn.has(w)) continue;
        if (depth < drawnCount && drawnHead >= 0 && (w === drawnHead) !== (depth === drawnCount - 1)) continue;
        if (depth >= drawnCount && drawn && drawn.has(w)) continue;
        let open = 0;
        for (const x of next[w]) if (!used[x]) open++;
        moves.push([open + rand() * noise, w]);
      }
      moves.sort((a, b) => a[0] - b[0]);
      for (const [, w] of moves) {
        used[w] = 1;
        path[depth] = w;
        const r = step(depth + 1, num[w] ? want + 1 : want);
        if (r === 1) return 1;
        used[w] = 0;
        if (r === -1) return -1;
      }
      if (failed.size < 400000) failed.add(id);
      return 0;
    }

    // Many short tries beat one long one: a bad early turn can cost millions of steps, and a new try takes other turns.
    // What one try proves impossible is remembered by the next. The odd longer try is there for stubborn boards.
    for (let t = 1; ; t++) {
      used.fill(0);
      used[start] = 1;
      path[0] = start;
      budget = 1500 * (t & -t);
      noise = t === 1 ? 0.9 : 0.9 + (t % 4) * 0.8;
      const r = step(1, 2);
      if (r === 1) return { path: Array.from(path) };
      if (r === 0) return { error: 'none' };
      if (now() > deadline) return { error: 'timeout' };
    }
  }

  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  root.ZipSolver = { solve, neighbours };
})(globalThis);
