const tab = (path) => { chrome.tabs.create({ url: chrome.runtime.getURL(path) }); close(); };
const by = (id, act) => { document.getElementById(id).onclick = act; };
by("write", async () => {
  const [{ id }] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.runtime.sendMessage({ popup: { id } });
  close();
});
by("open", () => tab("panel.html#open="));
by("people", () => tab("people.html"));
by("guide", () => tab("welcome.html"));
