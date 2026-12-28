'use strict';
const $ = (id) => document.getElementById(id);
const form = $('settings');
let tab = null;

// ---------- actions ----------

function render(state) {
  $('play').hidden = !state?.board;
  $('away').hidden = !!state;
  const text = state?.note || (state && !state.board ? 'Press Start game to begin.' : '');
  $('note').textContent = text;
  $('note').hidden = !text;
  document.querySelector('[data-do=solve]').textContent = state?.running ? 'Stop' : 'Solve';
  document.querySelector('[data-do=path]').textContent = state?.showing ? 'Hide path' : 'Show path';
  for (const name of ['path', 'next']) document.querySelector(`[data-do=${name}]`).disabled = !!state?.running;
}

$('play').addEventListener('click', async (e) => {
  const action = e.target.closest('button')?.dataset.do;
  if (!action) return;
  const state = await sendToPage(tab, { action });
  render(state);
  if (state && !state.note) window.close();
});

$('open').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://www.linkedin.com/games/zip/' });
  window.close();
});

// ---------- settings ----------

function fill(s) {
  for (const el of form.elements) {
    if (!(el.name in s)) continue;
    if (el.type === 'radio') el.checked = el.value === s[el.name];
    else if (el.type === 'checkbox') el.checked = s[el.name];
    else el.value = s[el.name];
  }
  $('timed').hidden = s.speed !== 'timed';
}

form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('input', (e) => {
  const el = e.target;
  let value = el.type === 'checkbox' ? el.checked : el.value;
  if (el.type === 'number') {
    if (!el.value || !el.checkValidity()) return;
    value = Number(el.value);
  }
  chrome.storage.local.set({ [el.name]: value });
  if (el.name === 'speed') $('timed').hidden = value !== 'timed';
});
// Leaving the box empty or out of range puts the saved time back.
form.elements.seconds.addEventListener('change', async (e) => (e.target.value = (await ZipSettings.load()).seconds));

$('keys').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));

async function listShortcuts() {
  const names = { solve: 'Solve', path: 'Show path', next: 'Next step' };
  const keys = Object.fromEntries((await chrome.commands.getAll()).map((c) => [c.name, c.shortcut]));
  for (const name in names) {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = names[name];
    dd.textContent = keys[name] || 'Not set';
    $('shortcuts').append(dt, dd);
  }
}

(async () => {
  fill(await ZipSettings.load());
  listShortcuts();
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  render(tab ? await sendToPage(tab, { action: 'state' }) : null);
})();
