// Opens the guide on the first day, and small windows when the mail page has no room for the frame. It keeps nothing.
const page = (path) => chrome.runtime.getURL(path);

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.tabs.create({ url: page("welcome.html") });
});

export async function small(hash) {
  await chrome.windows.create({ url: page(`panel.html#${hash}`), type: "popup", width: 460, height: 740 });
}
chrome.runtime.onMessage.addListener(({ window: id }, { tab, id: from }) => {
  if (from === chrome.runtime.id && id && tab) small(new URLSearchParams({ id, tab: tab.id }));
});

/** Writes in the mail that is open in this tab, if there is one. The click or the shortcut allows it for this tab only. */
export async function write(tab) {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ["content.js"] });
    if ((await chrome.tabs.sendMessage(tab.id, { write: true }))?.found) return;
  } catch {} // The pages of the browser itself, and the shops for extensions, are closed to extensions.
  await small("");
}
chrome.commands.onCommand.addListener((command, tab) => { if (command === "write" && tab) write(tab); });
// Only the pages of the extension may ask this, never a mail page.
chrome.runtime.onMessage.addListener((asked, { url }) => { if (url?.startsWith(page("")) && asked.popup) write(asked.popup); });
