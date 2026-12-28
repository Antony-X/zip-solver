// Keyboard shortcuts. The page script does the work; this only passes the request to the tab in front.
importScripts('send.js');

chrome.commands.onCommand.addListener(async (action, tab) => {
  if (tab?.id) await sendToPage(tab, { action });
});
