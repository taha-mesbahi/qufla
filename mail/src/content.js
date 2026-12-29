// Runs inside the mail page. It draws the star next to the message, and puts the locked result in the mail.
// It never sees what you write: that happens in a frame that belongs to the extension, which the page cannot read either.
(() => {
  if (globalThis.quflaMail) return;
  globalThis.quflaMail = true;

  // A locked note starts with the name of its format, whatever website the link leads to: a company may have its own.
  const NOTE = "#note=", LOCKED = `${NOTE}YWdlLWVuY3J5cHRpb24ub3JnL3Yx`;
  const say = (name, ...slots) => chrome.i18n.getMessage(name, slots);
  const place = location.hostname;
  const service = /google/.test(place) ? "Gmail" : /outlook/.test(place) ? "Outlook" : /yahoo/.test(place) ? "Yahoo Mail" : place;
  // Where the frame may be shown. Elsewhere, the same page opens in a small window.
  const framed = /(^|\.)(mail\.google\.com|outlook\.(live|office|office365)\.com|outlook\.cloud\.microsoft|mail\.yahoo\.com)$/.test(place);
  const EDITOR = '[contenteditable]:not([contenteditable="false"]), [g_editable="true"]';
  // What a mail service adds by itself below the message: the signature and the earlier messages.
  const ADDED = '.gmail_signature, .gmail_quote, .gmail_quote_container, [data-smartmail], #Signature, [id^="x_Signature"], #divRplyFwdMsg, #appendonsend, .yahoo_quoted, .ydp-signature, [class*="signature" i], blockquote[type="cite"]';

  // ---- Finding the message that is being written, and the people it goes to

  const box = (element) => element.getBoundingClientRect();
  function isMessage(element) {
    if (element.parentElement?.closest(EDITOR) || element.getAttribute("aria-multiline") === "false") return false;
    const { width, height } = box(element);
    return width >= 220 && height >= 50 && element.checkVisibility?.({ visibilityProperty: true }) !== false;
  }
  const messages = () => [...document.querySelectorAll(EDITOR)].filter(isMessage);

  const ADDRESS = /[\w.!#$%&'*+/=?^`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
  const CLUES = ["email", "data-hovercard-id", "data-email", "title", "aria-label", "data-tooltip"];
  function addresses(root, skip) {
    const found = new Set();
    for (const element of [root, ...root.querySelectorAll(CLUES.map((name) => `[${name}*="@"]`).join())]) {
      if (skip?.contains(element)) continue;
      for (const name of CLUES) for (const [address] of element.getAttribute(name)?.matchAll(ADDRESS) ?? []) found.add(address.toLowerCase());
    }
    return found;
  }
  /** Your own address is in the header of the page. */
  const mine = () => new Set([...document.querySelectorAll('header, [role="banner"], #O365_NavHeader')].flatMap((header) => [...addresses(header)]));
  /** Climbs from a message to the smallest part of the page that also holds addresses, and never takes the whole page. */
  function around(element, skip) {
    const own = mine();
    let near = element.parentElement;
    for (let step = 0; near && near !== document.body && step < 24; step++, near = near.parentElement) {
      if (skip && [...near.querySelectorAll(EDITOR)].some((other) => other !== skip && !skip.contains(other) && isMessage(other))) break;
      const people = [...addresses(near, skip)].filter((address) => !own.has(address));
      if (people.length) return { near, people };
      if (near.matches('[role="dialog"], [role="main"], main')) break;
    }
    return { near: near && near !== document.body ? near : element.parentElement, people: [] };
  }

  // ---- What Qufla draws on the page: one element, closed to the scripts of the page

  const host = document.createElement("qufla-mail");
  const shade = host.attachShadow({ mode: "closed" });
  /** Firefox does not lend style sheets to extensions, so a plain style element takes over there. */
  function dress(root, css) {
    try { const sheet = new CSSStyleSheet(); sheet.replaceSync(css); root.adoptedStyleSheets = [sheet]; } catch { root.append(Object.assign(document.createElement("style"), { textContent: css })); }
  }
  dress(shade, `
    :host { all: initial; }
    * { box-sizing: border-box; margin: 0; font: 500 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    button { border: 0; cursor: pointer; color: #292929; }
    :focus-visible { outline: 3px solid #30cc6c; outline-offset: 2px; }
    .star { position: fixed; z-index: 2147483000; display: flex; align-items: center; height: 40px; padding: 0 5px; border-radius: 99px; background: #fff; box-shadow: 0 4px 16px #0c4a2633, 0 0 0 1px #0c4a261f; transition: background .15s, translate .2s; }
    .star svg { width: 30px; height: 30px; transition: scale .3s cubic-bezier(.3, 1.8, .5, 1); }
    .star span { max-width: 0; overflow: hidden; white-space: nowrap; transition: max-width .25s, padding .25s; }
    .star:is(:hover, :focus-visible, .told) { background: #dff9e8; } .star:hover svg { scale: 1.1; }
    .star:is(:hover, :focus-visible, .told) span { max-width: 240px; padding: 0 12px 0 9px; }
    .tip { position: fixed; z-index: 2147483001; width: 280px; padding: 18px; border-radius: 20px; background: #292929; color: #f3f5f3; box-shadow: 0 18px 50px #0006; animation: rise .35s cubic-bezier(.3, 1.4, .5, 1); }
    .tip b { display: block; font-size: 16px; font-weight: 600; margin-bottom: 5px; } .tip p { font-weight: 400; color: #d3dad5; }
    .tip button { margin-top: 14px; padding: 8px 18px; border-radius: 99px; background: #30cc6c; color: #0b2d18; }
    @keyframes rise { from { opacity: 0; translate: 0 10px; } }
    .veil { position: fixed; inset: 0; z-index: 2147483600; display: grid; place-items: center; padding: 12px; background: #12241a80; animation: veil .18s; }
    @keyframes veil { from { opacity: 0; } }
    iframe { width: min(440px, 100%); height: min(660px, 100%); border: 0; border-radius: 28px; background: #f7f8f7; box-shadow: 0 30px 90px #0008; color-scheme: light; animation: rise .28s cubic-bezier(.3, 1.3, .5, 1); }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }`);
  const make = (tag, props = {}, ...inside) => { const element = Object.assign(document.createElement(tag), props); element.append(...inside); return element; };
  function star() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "-110 -110 220 220");
    svg.setAttribute("aria-hidden", "true");
    for (const [color, d] of STAR) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("fill", color);
      path.setAttribute("d", d);
      svg.append(path);
    }
    return svg;
  }
  const show = () => { if (!host.isConnected) document.documentElement.append(host); };

  // ---- The star that follows each message

  const stars = new Map();
  let told = true, tip;
  chrome.runtime.sendMessage({ tip: "asked" }).then((seen) => { told = seen !== false; }, () => {});

  /** The part of a message that is really on the screen, inside every scrolling parent. */
  function seen(element) {
    let { left, top, right, bottom } = box(element);
    for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      if (getComputedStyle(parent).overflowY === "visible") continue;
      const edge = box(parent);
      left = Math.max(left, edge.left); top = Math.max(top, edge.top); right = Math.min(right, edge.right); bottom = Math.min(bottom, edge.bottom);
    }
    return { left: Math.max(0, left), top: Math.max(0, top), right: Math.min(innerWidth, right), bottom: Math.min(innerHeight, bottom) };
  }
  function follow(now = new Set(messages())) {
    const open = panels.size > 0;
    for (const [message, button] of stars) if (!now.has(message) || !message.isConnected) { button.remove(); stars.delete(message); if (tip?.message === message) hideTip(); }
    for (const message of now) {
      if (!message.isConnected) continue;
      let button = stars.get(message);
      if (!button) {
        button = make("button", { className: "star", type: "button" }, star(), make("span", { textContent: say("write") }));
        button.setAttribute("aria-label", say("write"));
        button.addEventListener("mousedown", (event) => event.preventDefault());
        button.addEventListener("click", (event) => { if (event.isTrusted) write(message); });
        stars.set(message, button);
        shade.append(button);
        show();
      }
      const part = seen(message), right = innerWidth - part.right + 10, bottom = innerHeight - part.bottom + 10;
      const x = part.right - 32, y = part.bottom - 30, top = document.elementFromPoint(x, y);
      // Hidden when it does not fit, or when something of the page covers the message.
      button.hidden = open || part.right - part.left < 120 || part.bottom - part.top < 44 || !(top === host || message.contains(top) || top?.contains(message));
      button.style.display = button.hidden ? "none" : "";
      button.style.right = `${right}px`;
      button.style.bottom = `${bottom}px`;
      if (!told && !tip && !button.hidden) showTip(message, button);
      if (tip?.message === message) { tip.element.style.display = button.style.display; tip.element.style.right = `${right}px`; tip.element.style.bottom = `${bottom + 52}px`; }
    }
  }
  function showTip(message, button) {
    const fine = make("button", { type: "button", textContent: say("tipOk") });
    fine.addEventListener("click", hideTip);
    tip = { message, element: make("div", { className: "tip", role: "dialog" }, make("b", { textContent: say("tipTitle") }), make("p", { textContent: say("tip", service) }), fine) };
    tip.element.setAttribute("aria-label", say("tipTitle"));
    button.classList.add("told");
    shade.append(tip.element);
  }
  function hideTip() {
    if (!tip) return;
    stars.get(tip.message)?.classList.remove("told");
    tip.element.remove();
    tip = undefined;
    told = true;
    chrome.runtime.sendMessage({ tip: "seen" }).catch(() => {});
  }

  // ---- The panel: a frame of the extension over the page, or a small window

  const panels = new Map();
  function panel(job) {
    const id = crypto.randomUUID();
    let veil;
    const small = () => { veil?.remove(); veil = undefined; chrome.runtime.sendMessage({ window: id }); };
    if (framed) {
      const frame = make("iframe", { src: `${chrome.runtime.getURL("panel.html")}#id=${id}`, allow: "clipboard-write", title: "Qufla" });
      veil = make("div", { className: "veil" }, frame);
      shade.append(veil);
      show();
      frame.addEventListener("load", () => frame.focus());
      // If the page does not let the frame in, the window takes over.
      setTimeout(() => { if (veil && !panels.get(id)?.port) small(); }, 3000);
    } else small();
    panels.set(id, { ...job, close() { veil?.remove(); panels.delete(id); follow(); job.message?.focus?.(); } });
    follow();
  }
  chrome.runtime.onConnect.addListener((port) => {
    const job = panels.get(port.name);
    if (!job || port.sender.id !== chrome.runtime.id) return;
    job.port = port;
    port.onDisconnect.addListener(() => job.close());
    let parts = [];
    port.onMessage.addListener(async (told) => {
      if (told.take) port.postMessage({ taken: typed(job.message).text });
      if (told.put) port.postMessage({ put: await put(job.message, told.put, told.instead).catch(() => false) });
      if (told.part !== undefined) parts.push(Uint8Array.from(atob(told.part), (c) => c.charCodeAt(0)));
      if (told.attach) {
        const file = new File(parts, told.attach, { type: "application/octet-stream" });
        parts = [];
        port.postMessage({ attached: await attach(job.message, file).catch(() => false) });
      }
      if (told.close) job.close();
    });
    port.postMessage({ hello: { service, ...job.hello() } });
  });

  function write(message) {
    hideTip();
    const { people } = around(message, message);
    panel({ message, hello: () => ({ people, draft: typed(message).text.length }) });
  }
  function read(link, near) {
    const { people } = around(near);
    panel({ hello: () => ({ people: people.slice(0, 1), link }) });
  }

  // ---- Putting the locked message in the mail

  /** What the person typed in the mail itself, without the signature and the earlier messages. */
  function typed(message) {
    const range = document.createRange();
    range.selectNodeContents(message);
    const added = message.querySelector(ADDED);
    if (added) range.setEndBefore(added);
    const holder = document.createElement("div");
    holder.append(range.cloneContents());
    for (const line of holder.querySelectorAll("br, div, p, li")) line.append("\n");
    return { range, text: holder.textContent.replace(/\u00a0/g, " ").replace(/\n{3,}/g, "\n\n").trim() };
  }
  const settled = (time) => new Promise((resolve) => setTimeout(resolve, time));

  /** `lines` are lists of texts and `{ text, link }`, where `site` marks the address of the page itself. */
  async function put(message, lines, instead) {
    if (!message.isConnected) return false;
    // In the plain text mode of Gmail, a link would lose its address on the way.
    if (message.closest('[role="dialog"], [role="main"]')?.querySelector('input[name="ishtml"][value="0"]')) lines = lines.map((line) => line.map((part) => (typeof part === "string" || part.site ? part : `${part.text}: ${part.link}`)));
    const build = () => {
      const all = document.createDocumentFragment();
      for (const line of lines) {
        const row = document.createElement("div");
        if (say("@@bidi_dir") === "rtl") row.dir = "rtl";
        for (const part of line) {
          if (typeof part === "string") row.append(part);
          else if (part.link.startsWith("https://")) row.append(Object.assign(document.createElement("a"), { href: part.link, textContent: part.text }));
        }
        if (!line.length) row.append(document.createElement("br"));
        all.append(row);
      }
      return all;
    };
    const plain = lines.map((line) => line.map((part) => (typeof part === "string" ? part : `${part.text}: ${part.link}`)).join("")).join("\n");
    const holder = document.createElement("div");
    holder.append(build());
    const proof = lines.flat().find((part) => part.text && !part.site)?.link.slice(0, 200) ?? lines.flat()[0];
    const there = () => message.textContent.includes(proof) || [...message.querySelectorAll("a[href]")].some((a) => a.href.startsWith(proof));

    message.focus();
    const { range } = typed(message);
    if (!instead) range.collapse(true);
    const select = () => { const chosen = getSelection(); chosen.removeAllRanges(); chosen.addRange(range); };
    const ways = [
      // The way of the browser, which the editors of mail services follow like real typing.
      () => { select(); document.execCommand("insertHTML", false, holder.innerHTML); },
      // Like a paste, for editors that keep their own copy of the message.
      () => { select(); const data = new DataTransfer(); data.setData("text/html", holder.innerHTML); data.setData("text/plain", plain); message.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })); },
      () => { range.deleteContents(); range.insertNode(build()); message.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" })); },
    ];
    for (const way of ways) {
      try { way(); } catch {}
      await settled(250);
      if (there()) return true;
    }
    return false;
  }

  /** Hands a file to the mail service, and says true only once its name shows up in the mail. */
  async function attach(message, file) {
    const { near } = around(message, message), root = near?.closest('[role="dialog"], [role="main"], main, form') ?? near ?? document.body;
    const count = () => {
      let times = 0;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, (node) => (node === message ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (["aria-label", "title", "data-tooltip", "download_url"].some((name) => node.getAttribute(name)?.includes(file.name)) || [...node.childNodes].some((child) => child.nodeType === 3 && child.data.includes(file.name))) times++;
      }
      return times;
    };
    const before = count();
    const arrived = async (time) => { for (const end = Date.now() + time; Date.now() < end; await settled(150)) if (count() > before) return true; return false; };
    const data = () => { const data = new DataTransfer(); data.items.add(file); return data; };

    const input = [...root.querySelectorAll('input[type="file"]')].find((one) => !one.disabled && !/image/.test(one.accept));
    if (input) {
      input.files = data().files;
      for (const type of ["input", "change"]) input.dispatchEvent(new Event(type, { bubbles: true }));
      if (await arrived(3000)) return true;
    }
    const drag = (target, type) => target.dispatchEvent(new DragEvent(type, { dataTransfer: data(), bubbles: true, cancelable: true, composed: true }));
    drag(message, "dragenter");
    drag(message, "dragover");
    await settled(400);
    const { left, top, right, bottom } = seen(message), under = document.elementsFromPoint((left + right) / 2, (top + bottom) / 2).find((one) => one !== host) ?? message;
    drag(under, "dragover");
    drag(under, "drop");
    const done = await arrived(3500);
    if (!done) for (const type of ["dragleave", "dragend"]) drag(message, type);
    return done;
  }

  // ---- Locked messages that arrive

  const offered = new WeakSet();
  function offer() {
    for (const link of document.querySelectorAll('a[href*="note="], a[href*="note%3D" i]')) {
      if (offered.has(link) || link.closest(EDITOR)) continue;
      let href = link.href;
      // Some mail services send every link through their own page first.
      for (let i = 0; i < 2 && !href.includes(LOCKED); i++) try { href = decodeURIComponent(href); } catch { break; }
      const at = href.indexOf(LOCKED);
      if (at < 0) continue;
      offered.add(link);
      const note = NOTE + href.slice(at + NOTE.length).match(/^[\w-]*/)[0];
      const spot = document.createElement("span"), inside = spot.attachShadow({ mode: "closed" });
      dress(inside, CHIP);
      const button = make("button", { type: "button" }, star(), say("readHere"));
      button.addEventListener("click", (event) => { event.preventDefault(); event.stopPropagation(); if (event.isTrusted) read(note, link); });
      inside.append(button);
      link.after(spot);
    }
  }
  const CHIP = `:host { all: initial; } button { display: inline-flex; align-items: center; gap: 7px; margin: 6px 10px; padding: 6px 15px 6px 8px; border: 0; border-radius: 99px; background: #292929; color: #fff; font: 500 14px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; vertical-align: middle; cursor: pointer; } button:hover { background: #3d423f; } button:focus-visible { outline: 3px solid #30cc6c; outline-offset: 2px; } svg { width: 24px; height: 24px; padding: 2px; border-radius: 50%; background: #fff; }`;

  // ---- Keeping up with the page

  let soon = 0;
  const look = () => { if (!soon) soon = setTimeout(() => { soon = 0; if (document.hidden) return; follow(); offer(); }, 120); };
  // While someone types, only the message changes: there is nothing new to look for in the rest of the page.
  const typing = (target) => { for (const message of stars.keys()) if (message.contains(target)) return true; return target === host; };
  new MutationObserver((list) => { if (!list.every(({ target }) => typing(target))) look(); }).observe(document.documentElement, { childList: true, subtree: true });
  for (const type of ["scroll", "resize", "focusin", "transitionend"]) addEventListener(type, () => { if (stars.size || type === "focusin") requestAnimationFrame(() => follow(type === "focusin" ? undefined : new Set(stars.keys()))); }, { capture: true, passive: true });
  // Mail services move their windows without telling anyone.
  setInterval(() => { if (stars.size && !document.hidden) follow(); }, 400);
  look();

  // Asked from the button of the toolbar, or with the shortcut
  chrome.runtime.onMessage.addListener((asked, from, answer) => {
    if (from.id !== chrome.runtime.id || !asked.write) return;
    const all = messages(), message = all.find((one) => one.contains(document.activeElement)) ?? all.sort((a, b) => box(b).width * box(b).height - box(a).width * box(a).height)[0];
    if (message) { write(message); answer({ found: true }); }
    // A mail service may write in an inner frame. The page itself says no only after giving the others time to say yes.
    else if (window === top) { setTimeout(() => answer({ found: false }), 300); return true; }
  });
})();
