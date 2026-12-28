// Saved choices, shared by the page script and the popup. New options get a default here, so an update keeps old choices.
(function (root) {
  'use strict';
  const defaults = {
    speed: 'fast', // instant | fast | slow | timed
    seconds: 30, // used by timed: the game clock to finish at
    auto: false, // solve as soon as the board appears
    buttons: true, // show the buttons beside the board
    nextStep: 'number', // number | cell
    color: '#1d4ed8', // the shown path
  };
  const load = () => chrome.storage.local.get(defaults);
  root.ZipSettings = { defaults, load };
})(globalThis);
