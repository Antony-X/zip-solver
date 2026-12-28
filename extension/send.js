// Ask the page to do something. A tab that was open before the extension was installed or updated has no page script yet,
// so add it and ask again. Resolves to the page's answer, or null when the tab is not a LinkedIn page.
async function sendToPage(tab, message) {
  const ask = () => chrome.tabs.sendMessage(tab.id, message).catch(() => null);
  const answer = await ask();
  if (answer || !tab.url?.startsWith('https://www.linkedin.com/')) return answer ?? null;
  const files = chrome.runtime.getManifest().content_scripts[0].js;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files });
  } catch {
    return null;
  }
  return ask();
}
