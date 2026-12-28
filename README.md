# Zip Solver

A Chrome extension for [Zip](https://www.linkedin.com/games/zip/), LinkedIn's daily puzzle where one line has to visit every cell and meet the numbers in order. It can solve the board for you, show you the path, or give you only the next step.

<p align="center">
  <img src="images/solve.gif" width="590" alt="The extension solving a Zip board: a line grows from 1 to 11 until it fills every cell">
</p>

## What it does

Three buttons appear beside the board when you start the game.

**Solve** (Alt+S) draws the line for you. If you have already drawn part of it, Solve carries on from there. If your line can't be finished, it starts again from 1. Press the button again to stop.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="images/path.png" alt="A Zip board with the whole path shown as a thin blue line">
      <br><b>Show path</b> (Alt+P) shows the whole answer. You draw it.
    </td>
    <td width="50%" valign="top">
      <img src="images/next.png" alt="A Zip board solved up to 3, with the way from 3 to 4 shown as a thin blue line">
      <br><b>Next step</b> (Alt+N) shows only the way to the next number, or just one cell.
    </td>
  </tr>
</table>

## Install

1. [Download the ZIP file](https://github.com/Antony-X/zip-solver/archive/refs/heads/main.zip) and unpack it in a folder you will keep. Chrome loads the extension from there every time.
2. Open `chrome://extensions` and turn on **Developer mode** at the top right.
3. Click **Load unpacked** and choose the `extension` folder.
4. Open [Zip](https://www.linkedin.com/games/zip/) and press **Start game**.

To play in Incognito, open the extension's **Details** and turn on **Allow in Incognito**.

## Settings

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/settings-dark.png">
  <img src="images/settings.png" width="300" align="right" alt="The settings: solving speed, what Next step shows, path color, two switches and the shortcuts">
</picture>

Click the extension's icon in the toolbar.

- **Solving speed.** Instant takes about a second, Fast a few seconds, and Slow about four cells per second. Timed finishes when the game clock reaches the number of seconds you choose.
- **Next step shows.** One cell, or the path up to the next number.
- **Path color.** The color of the shown path.
- **Solve as soon as the board opens.** You press Start game, and the rest happens by itself.
- **Buttons beside the board.** Turn them off to use only the icon and the shortcuts.
- **Shortcuts.** Change opens Chrome's own page for them.

<br clear="both">

## Good to know

LinkedIn's terms don't allow automated tools, and a solved game counts on your streak and leaderboard. Use it at your own risk. Played signed out, for example in an Incognito window, it doesn't touch your account.

The extension works only on linkedin.com. It collects nothing and sends nothing anywhere.

## How it works

1. **Read the board.** The style names on LinkedIn's page are scrambled and can change, so the extension doesn't rely on them. It finds walls by how thick a cell's edge is drawn, and the board size by where the cells sit.
2. **Find the path.** The search moves cell by cell from 1. It drops a line as soon as that line can't be finished, for example when it cuts off an empty cell. Boards up to 8x8 usually take less than a millisecond.
3. **Draw it.** The extension presses the arrow keys, as you would. If the game refuses a move, there must be a wall it didn't see, so it notes the wall and solves the board again.

## Tests

You need Node, and Playwright for Python with its Chromium.

```
python tests/run_all.py          # random boards, the buttons, the settings
python tests/run_all.py --live   # also plays today's real puzzle, signed out
```
