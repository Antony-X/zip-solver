// Reads the Zip board from the page and makes moves on it.
// LinkedIn ships two builds of the game and renames its styles often, so nothing here depends on style names:
// cells come from data-cell-idx, the size from where the cells sit, and walls from how thick their edges are drawn.
(function (root) {
  'use strict';

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const onZipPage = () => {
    try {
      return /\/games\/(view\/)?zip\b/.test(window.top.location.pathname) || /\/zip\b/.test(location.pathname);
    } catch {
      return /\/zip\b/.test(location.pathname);
    }
  };

  // The board may sit inside a shadow root on some signed-in pages, so look there when the page itself has none.
  function findCells() {
    const pick = (scope) => {
      const first = scope.querySelector('[data-trail-grid] [data-cell-idx], [data-testid="zip-game-container"] [data-cell-idx]') || scope.querySelector('[data-cell-idx]');
      return first ? [...first.parentElement.children].filter((c) => c.dataset.cellIdx !== undefined) : null;
    };
    const direct = pick(document);
    if (direct) return direct;
    for (const el of document.querySelectorAll('div, section, main')) {
      const inner = el.shadowRoot || (el.childElementCount === 0 && globalThis.chrome?.dom?.openOrClosedShadowRoot?.(el));
      const found = inner && pick(inner);
      if (found) return found;
    }
    return null;
  }

  function find() {
    if (!onZipPage()) return null;
    const cells = findCells();
    if (!cells || cells.length < 4) return null;
    cells.sort((a, b) => a.dataset.cellIdx - b.dataset.cellIdx);
    const grid = cells[0].parentElement;
    const box = cells[0].getBoundingClientRect();
    if (box.height < 8) return null;
    const cols = cells.filter((c) => Math.abs(c.getBoundingClientRect().top - box.top) < box.height / 2).length;
    if (cells.length % cols) return null;
    return { grid, cells, cols, rows: cells.length / cols };
  }

  // On screen, started, and not behind the start screen or a pop-up.
  function isOpen(b) {
    if (b.grid.closest('.grid-board--disabled')) return false;
    const r = b.grid.getBoundingClientRect();
    if (r.width < 60 || r.height < 60) return false;
    const x = r.left + r.width / 2 + 3;
    const y = r.top + r.height / 2 + 3;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true;
    const hit = b.grid.getRootNode().elementFromPoint(x, y);
    return !hit || b.grid.contains(hit) || hit.contains(b.grid);
  }

  function read(b) {
    const numbers = {};
    const walls = new Map();
    const wall = (from, to) => walls.set(Math.min(from, to) + '-' + Math.max(from, to), [from, to]);
    b.cells.forEach((cell, i) => {
      const text = cell.textContent.trim() || (cell.querySelector('[data-cell-content]')?.getAttribute('aria-label') ?? '');
      if (/^\d+$/.test(text)) numbers[i] = +text;
      for (const part of cell.querySelectorAll('*')) {
        if (part.closest('svg')) continue;
        for (const layer of [null, '::before', '::after']) {
          const s = getComputedStyle(part, layer);
          if (layer && (s.content === 'none' || s.content === 'normal')) continue;
          const [top, right, bottom, left] = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map((v) => parseFloat(v) >= 4);
          if (top && right && bottom && left) continue;
          if (top && i >= b.cols) wall(i, i - b.cols);
          if (bottom && i + b.cols < b.cells.length) wall(i, i + b.cols);
          if (left && i % b.cols) wall(i, i - 1);
          if (right && i % b.cols < b.cols - 1) wall(i, i + 1);
        }
      }
    });
    return { rows: b.rows, cols: b.cols, numbers, walls: [...walls.values()] };
  }

  const isFilled = (cell) => !!cell.querySelector('[data-testid="filled-cell"]') || /(^|\s)\S*cell--filled(\s|$)/.test(cell.className);
  const filled = (b) => b.cells.flatMap((c, i) => (isFilled(c) ? [i] : []));

  // Where the player's line ends. Both builds put a direction arrow there; -1 when it cannot be told.
  function head(b) {
    const ends = filled(b).filter((i) => b.cells[i].querySelector('[data-cell-hint-arrow], [class*="segment--arrow"]'));
    return ends.length === 1 ? ends[0] : -1;
  }

  function pressKey(b, from, to) {
    const [key, code] = to === from + 1 ? ['ArrowRight', 39] : to === from - 1 ? ['ArrowLeft', 37] : to > from ? ['ArrowDown', 40] : ['ArrowUp', 38];
    const init = { key, code: key, keyCode: code, which: code, bubbles: true, cancelable: true, composed: true };
    b.grid.focus({ preventScroll: true });
    b.grid.dispatchEvent(new KeyboardEvent('keydown', init));
    b.grid.dispatchEvent(new KeyboardEvent('keyup', init));
  }

  function click(cell) {
    const r = cell.getBoundingClientRect();
    const at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true, composed: true, button: 0 };
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      const Kind = type.startsWith('pointer') ? PointerEvent : MouseEvent;
      cell.dispatchEvent(new Kind(type, { ...at, buttons: type.endsWith('down') ? 1 : 0, pointerId: 1, isPrimary: true, pointerType: 'mouse' }));
    }
  }

  async function until(test, ms) {
    const end = performance.now() + ms;
    while (!test()) {
      if (performance.now() > end) return false;
      await sleep(0);
    }
    return true;
  }

  // One cell further, by arrow key or by click. Whichever worked last goes first, the other is the fallback.
  // False means the game refused the move.
  let ways = [pressKey, (b, _from, to) => click(b.cells[to])];
  async function move(b, from, to) {
    for (const way of [...ways]) {
      way(b, from, to);
      if (await until(() => isFilled(b.cells[to]), 350)) {
        if (ways[0] !== way) ways = [way, ...ways.filter((w) => w !== way)];
        return true;
      }
    }
    return false;
  }

  // Clicking a cell that is already on the line cuts the line back to it.
  async function cutBackTo(b, cell) {
    click(b.cells[cell]);
    return until(() => filled(b).length <= 1, 600);
  }

  // The game's own clock in seconds, or null when it is hidden.
  function clock() {
    for (const el of document.querySelectorAll('header *, nav *, [aria-label], time, span, p')) {
      if (el.childElementCount || !/^\s*\d{1,2}:\d\d\s*$/.test(el.textContent)) continue;
      const [m, s] = el.textContent.trim().split(':');
      return m * 60 + +s;
    }
    return null;
  }

  root.ZipBoard = { onZipPage, find, isOpen, read, filled, head, move, cutBackTo, clock, sleep };
})(globalThis);
