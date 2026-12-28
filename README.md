# Zip Solver

A Chrome extension for [Zip](https://www.linkedin.com/games/zip/), LinkedIn's daily path puzzle. It can solve the board, show you the path, or give you only the next step.

## Install

1. Download this repository (Code, Download ZIP) and unpack it somewhere it can stay.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.

To use it in Incognito, open the extension's **Details** and turn on **Allow in Incognito**.

## Use

Open Zip and press **Start game**. Three buttons appear beside the board.

| Button | Shortcut | What it does |
|---|---|---|
| Solve | Alt+S | Draws the path for you. Press again to stop. |
| Show path | Alt+P | Shows the whole path over the board. You draw it. |
| Next step | Alt+N | Shows one cell, or the path up to the next number. |

If you have already drawn part of the line, it carries on from there. If that line can't be finished, Solve starts again from 1.

Click the toolbar icon for the settings: solving speed (including a time to finish at), what Next step shows, path color, solving as soon as the board opens, and hiding the buttons.

LinkedIn's terms don't allow automated tools, and a solved game counts on your streak and leaderboard. Use it at your own risk.

## How it works

- `board.js` reads the board. LinkedIn renames its styles often, so walls are found by how thick a cell's edge is drawn, and the size by where the cells sit.
- `solver.js` searches for the path and drops a line as soon as it can't be finished.
- If the game refuses a move, that edge is noted as a wall and the board is solved again.

## Tests

`python tests/run_all.py` needs Node, and Playwright for Python with its Chromium. Add `--live` to also play today's real puzzle, signed out.
