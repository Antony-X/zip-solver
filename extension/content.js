// Runs on LinkedIn pages. Stays idle until the Zip board is on screen, then offers Solve, Show path and Next step.
(function () {
  'use strict';
  if (globalThis.__zipSolverLoaded?.()) return;
  // After an update the old copy of this script stays in open tabs but can no longer talk to the extension.
  const alive = () => !!chrome.runtime?.id;
  globalThis.__zipSolverLoaded = alive;

  const Z = globalThis.ZipBoard;
  const PACE = { instant: 0, fast: 60, slow: 250 };
  let settings = { ...ZipSettings.defaults };
  let board = null; // the live board on the page, or null
  let puzzle = null; // what the solver sees
  let firstSeen = 0;
  let run = null; // { stop } while the line is being drawn
  let shown = null; // { kind: 'path' | 'next', path, until }
  let autoDone = '';
  let note = '';
  let noteTimer = 0;

  // ---------- solving ----------

  const learnt = new Map(); // walls found by bumping into them, per puzzle
  const nameOf = (p) => JSON.stringify([p.rows, p.cols, p.numbers]);

  function readPuzzle() {
    const p = Z.read(board);
    p.walls.push(...(learnt.get(nameOf(p)) || []));
    return p;
  }

  // The finished line. Keeps what the player has drawn when that can still work; otherwise fresh is true.
  function plan(startOver = false) {
    puzzle = readPuzzle();
    const drawn = Z.filled(board);
    if (drawn.length > 1 && !startOver) {
      const kept = ZipSolver.solve(puzzle, { drawn, head: Z.head(board), timeMs: 3000 });
      if (kept.path) return { path: kept.path, done: drawn.length, fresh: false };
    }
    let r = ZipSolver.solve(puzzle, { timeMs: 6000 });
    // A wall noted by mistake must not make a good board impossible.
    if (r.error === 'none' && learnt.delete(nameOf(puzzle))) {
      puzzle = readPuzzle();
      r = ZipSolver.solve(puzzle, { timeMs: 6000 });
    }
    return r.path ? { path: r.path, done: Math.min(drawn.length, 1), fresh: drawn.length > 1 } : { error: r.error };
  }

  const isSolved = () => Z.filled(board).length === board.cells.length;
  const problem = (error) =>
    error === 'invalid' ? 'Couldn’t read this board. Reload the page and try again.' : 'Couldn’t find a path for this board.';

  async function solve() {
    if (run) return stop();
    if (!ready()) return;
    if (isSolved()) return say('Already solved.');
    hideShown();
    run = { stop: false };
    const mine = run;
    paint();
    try {
      await draw(mine);
    } finally {
      if (run === mine) run = null;
      paint();
    }
  }

  function stop() {
    if (run) run.stop = true;
    run = null;
    paint();
  }

  async function draw(mine) {
    const began = performance.now();
    let startOver = false;
    // Each round follows one plan. A refused move means a wall we did not see, so note it and plan again.
    for (let round = 0; round < 60; round++) {
      const p = plan(startOver);
      if (p.error) return say(problem(p.error));
      const total = p.path.length;
      if (p.fresh || p.done < 1) {
        if (!(await Z.cutBackTo(board, p.path[0]))) return say('Press Reset on the board, then try again.');
        p.done = Math.max(1, Z.filled(board).length);
      }
      const from = performance.now();
      const span = settings.speed === 'timed' ? Math.max(0, timeLeft(began)) : PACE[settings.speed] * (total - p.done);
      let refused = false;
      for (let i = p.done; i < total; i++) {
        const due = from + (span * (i - p.done + 1)) / (total - p.done);
        while (!mine.stop && performance.now() < due) await Z.sleep(Math.min(50, due - performance.now()));
        // A game finished inside its first second gets a result with no time on it, so hold the last cell until then.
        while (!mine.stop && i === total - 1 && performance.now() < firstSeen + 1300) await Z.sleep(50);
        if (mine.stop || !ready()) return;
        if (await Z.move(board, p.path[i - 1], p.path[i])) continue;
        if (mine.stop || !ready()) return;
        // Refused straight after the player's own line: it ends somewhere else than it seemed, so begin again from 1.
        if (i === p.done && p.done > 1) {
          startOver = refused = true;
          break;
        }
        const key = nameOf(puzzle);
        learnt.set(key, [...(learnt.get(key) || []), [p.path[i - 1], p.path[i]]]);
        refused = true;
        break;
      }
      if (!refused) return;
      await Z.cutBackTo(board, p.path[0]);
    }
    say('The game isn’t accepting moves. Reload the page and try again.');
  }

  // Milliseconds until the game clock shows the chosen time.
  function timeLeft(began) {
    const shownClock = Z.clock();
    const played = shownClock === null ? (began - firstSeen) / 1000 : shownClock;
    return (settings.seconds - played) * 1000;
  }

  // ---------- showing without drawing ----------

  function togglePath() {
    if (shown?.kind === 'path') return hideShown();
    if (!ready() || run) return;
    if (isSolved()) return say('Already solved.');
    const p = plan();
    if (p.error) return say(problem(p.error));
    shown = { kind: 'path', path: p.path, until: p.path.length };
    paint();
  }

  function nextStep() {
    if (!ready() || run) return;
    if (isSolved()) return say('Already solved.');
    const p = plan();
    if (p.error) return say(problem(p.error));
    if (p.fresh) {
      shown = { kind: 'path', path: p.path, until: p.path.length };
      say('Your line can’t be finished. Here is the full path.');
      return paint();
    }
    const at = Math.max(1, p.done);
    let stopAt = at + 1;
    if (settings.nextStep === 'number') while (stopAt < p.path.length && !puzzle.numbers[p.path[stopAt - 1]]) stopAt++;
    shown = { kind: 'next', path: p.path, until: stopAt };
    paint();
  }

  // Is the player's line the beginning of the shown path?
  function follows(have) {
    const first = new Set(shown.path.slice(0, have.length));
    return have.every((c) => first.has(c));
  }

  function hideShown() {
    shown = null;
    paint();
  }

  // Follow the player: drop what is already drawn, and plan again when they take another way.
  let lastDrawn = '';
  function refreshShown() {
    if (!shown || !board) return;
    const have = Z.filled(board);
    if (follows(have) && have.length >= shown.until) return hideShown();
    if (follows(have)) return;
    if (shown.kind === 'next') return hideShown();
    if (lastDrawn === have.join()) return;
    lastDrawn = have.join();
    const p = plan();
    if (p.path) shown = { kind: 'path', path: p.path, until: p.path.length };
  }

  // ---------- on the page ----------

  let host = null;
  let ui = null;

  function build() {
    host = document.createElement('zip-solver');
    host.style.cssText = 'all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 99;';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        svg { position: absolute; inset: 0; }
        path { fill: none; stroke-linecap: round; stroke-linejoin: round; opacity: .55; }
        [hidden] { display: none !important; }
        .panel { position: absolute; width: 132px; display: grid; gap: 8px; pointer-events: auto;
          font: 600 14px/1.3 -apple-system, system-ui, "Segoe UI", Roboto, sans-serif; }
        .panel.bar { left: 0 !important; right: 0; bottom: 0; top: auto !important; width: auto; grid-template-columns: repeat(3, 1fr);
          padding: 8px; background: #fff; }
        button { font: inherit; height: 40px; margin: 0; padding: 0 12px; border: 1px solid #5c5a57; border-radius: 0; background: #fff;
          color: #1c1b1a; cursor: pointer; }
        button:hover { background: #ece9e4; }
        button:disabled { color: #85817b; background: #fff; cursor: default; }
        button.main { background: #b93a08; border-color: #b93a08; color: #fff; }
        button.main:hover { background: #982f05; border-color: #982f05; }
        button:focus-visible { outline: 3px solid #1d4ed8; outline-offset: 2px; }
        p { margin: 0; padding: 8px; background: #1c1b1a; color: #fff; font-weight: 500; font-size: 13px; }
        .bar p { grid-column: 1 / -1; order: -1; }
      </style>
      <svg hidden width="100%" height="100%"><mask id="dots" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"></mask><path mask="url(#dots)"></path></svg>
      <div class="panel" hidden>
        <button class="main" data-do="solve"></button>
        <button data-do="path"></button>
        <button data-do="next">Next step</button>
        <p role="status" hidden></p>
      </div>`;
    ui = {
      svg: shadow.querySelector('svg'),
      line: shadow.querySelector('path'),
      mask: shadow.querySelector('mask'),
      panel: shadow.querySelector('.panel'),
      solve: shadow.querySelector('[data-do=solve]'),
      path: shadow.querySelector('[data-do=path]'),
      note: shadow.querySelector('p'),
    };
    // Keep the board's own focus and drag handling out of it.
    ui.panel.addEventListener('mousedown', (e) => e.preventDefault());
    ui.panel.addEventListener('click', (e) => act(e.target.closest('button')?.dataset.do));
    document.documentElement.append(host);
  }

  const setText = (el, text) => el.textContent !== text && (el.textContent = text);

  function paint() {
    if (!board) {
      if (host) host.hidden = true;
      if (host) host.style.display = 'none';
      return;
    }
    if (!host) build();
    if (!host.isConnected) document.documentElement.append(host);
    host.style.display = 'block';

    const g = board.grid.getBoundingClientRect();
    ui.panel.hidden = !(settings.buttons || note);
    const side = innerWidth - g.right >= 132 + 24 + 12;
    ui.panel.classList.toggle('bar', !side);
    ui.panel.style.left = g.right + 24 + 'px';
    ui.panel.style.top = Math.max(8, g.top) + 'px';
    for (const b of ui.panel.querySelectorAll('button')) {
      b.hidden = !settings.buttons;
      b.disabled = !!run && b !== ui.solve;
    }
    setText(ui.solve, run ? 'Stop' : 'Solve');
    setText(ui.path, shown?.kind === 'path' ? 'Hide path' : 'Show path');
    setText(ui.note, note);
    ui.note.hidden = !note;

    ui.svg.toggleAttribute('hidden', !shown);
    if (!shown) return;
    const at = (c) => {
      const r = board.cells[c].getBoundingClientRect();
      return `${(r.left + r.width / 2).toFixed(1)} ${(r.top + r.height / 2).toFixed(1)}`;
    };
    const have = Z.filled(board);
    const from = follows(have) ? Math.max(0, have.length - 1) : 0;
    const d = 'M' + shown.path.slice(from, shown.until).map(at).join('L');
    if (ui.line.getAttribute('d') !== d) ui.line.setAttribute('d', d);
    ui.line.style.stroke = settings.color;
    const cell = board.cells[0].getBoundingClientRect().width;
    ui.line.style.strokeWidth = cell * 0.22 + 'px';
    // Leave the numbers readable: the line passes behind them.
    const holes = Object.keys(puzzle.numbers).map((c) => {
      const [x, y] = at(c).split(' ');
      return `<circle cx="${x}" cy="${y}" r="${(cell * 0.32).toFixed(1)}"/>`;
    });
    const mask = `<rect width="100%" height="100%" fill="#fff"/>${holes.join('')}`;
    if (ui.maskText !== mask) ui.mask.innerHTML = ui.maskText = mask;
  }

  function say(text) {
    note = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      note = '';
      paint();
    }, 5000);
    paint();
  }

  const act = (name) => ({ solve, path: togglePath, next: nextStep })[name]?.();

  // ---------- keeping up with the page ----------

  function ready() {
    if (!board || !board.grid.isConnected || !board.cells[0].isConnected) look();
    return !!board;
  }

  function look() {
    const b = Z.find();
    const open = b && (run || Z.isOpen(b)) ? b : null;
    if (!open) {
      if (board) shown = null;
      board = null;
      return;
    }
    if (!board) firstSeen = performance.now();
    board = open;
  }

  function tick() {
    if (!alive()) return shutDown();
    if (document.hidden && !run) return;
    if (!Z.onZipPage()) {
      if (board) {
        board = null;
        shown = null;
        paint();
      }
      return;
    }
    look();
    if (board && settings.auto && !run) {
      const p = Z.read(board);
      const name = nameOf(p);
      if (Object.keys(p.numbers).length > 1 && autoDone !== name) {
        autoDone = name;
        if (!isSolved()) solve();
      }
    }
    refreshShown();
    paint();
  }

  const timer = setInterval(tick, 300);
  const follow = () => board && paint();
  addEventListener('scroll', follow, { passive: true, capture: true });
  addEventListener('resize', follow);

  function shutDown() {
    clearInterval(timer);
    removeEventListener('scroll', follow, { capture: true });
    removeEventListener('resize', follow);
    stop();
    host?.remove();
  }

  // ---------- popup and shortcuts ----------

  const state = () => ({ board: !!board, running: !!run, showing: shown?.kind === 'path', note });

  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (!Z.onZipPage()) return;
    look();
    if (board) {
      act(message.action);
      reply(state());
      return;
    }
    // Another frame of this page may hold the board; let it answer first.
    setTimeout(() => reply(state()), 250);
    return true;
  });

  chrome.storage.onChanged.addListener((changes) => {
    for (const k in changes) if (k in settings) settings[k] = changes[k].newValue ?? ZipSettings.defaults[k];
    paint();
  });

  ZipSettings.load().then((saved) => {
    settings = saved;
    tick();
  });
})();
