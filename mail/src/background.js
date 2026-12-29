// Opens the guide on the first day, and small windows when the mail page has no room for the frame. It keeps nothing.
const page = (path) => chrome.runtime.getURL(path);

// The script inside the mail page has no right to read what is remembered, even if the page took control of it. Firefox has no such rule.
chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" }).catch(() => {});

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  tidy();
  // On the computers of a company, nobody asked for a new tab. The star introduces itself, and the guide stays in the menu.
  if (reason === "install" && (await chrome.management.getSelf()).installType !== "admin") chrome.tabs.create({ url: page("welcome.html") });
});

/** A company may decide that nothing is remembered: what was kept before that day goes away too. */
async function tidy() {
  const { rememberPeople } = await chrome.storage.managed.get().catch(() => ({}));
  if (rememberPeople === "no") { await chrome.storage.local.remove(["people", "vault"]); await chrome.storage.session.remove("open"); }
}
chrome.runtime.onStartup.addListener(tidy);
chrome.storage.onChanged.addListener((_, area) => { if (area === "managed") tidy(); });

export async function small(hash) {
  await chrome.windows.create({ url: page(`panel.html#${hash}`), type: "popup", width: 460, height: 740 });
}
// The only thing that script may know and change: whether the star has introduced itself.
chrome.runtime.onMessage.addListener(({ tip }, { id: from }, answer) => {
  if (from !== chrome.runtime.id || !tip) return;
  if (tip === "seen") { chrome.storage.local.set({ told: true }); return; }
  chrome.storage.local.get("told").then(({ told }) => answer(!!told));
  return true;
});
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
