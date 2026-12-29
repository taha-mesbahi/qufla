// What a curious mail page could do: listen to every event, watch every change, and read everything it can reach.
window.heard = [];
const note = (what) => window.heard.push(String(what));
for (const type of ["keydown", "keyup", "keypress", "input", "beforeinput", "paste", "copy", "message", "change", "drop"]) addEventListener(type, (event) => {
  note(`${type} ${event.key ?? ""} ${event.data ?? ""} ${typeof event.data === "object" ? JSON.stringify(event.data) : ""} ${event.clipboardData?.getData("text/plain") ?? ""} ${event.target?.value ?? ""}`);
}, true);
new MutationObserver((list) => { for (const one of list) for (const node of one.addedNodes) note(node.outerHTML ?? node.data); }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
setInterval(() => {
  for (const host of document.querySelectorAll("*")) if (host.shadowRoot) note(host.shadowRoot.innerHTML);
  for (let i = 0; i < frames.length; i++) try { note(frames[i].document.body.innerText); } catch {}
}, 50);
