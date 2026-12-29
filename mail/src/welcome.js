// The guide of the first day: one practice mail, really locked and really opened, without sending anything.
(() => {
  const $ = (query) => document.querySelector(query), $$ = (query) => [...document.querySelectorAll(query)];
  let password = "", link = "", step = 0;
  function go(to) {
    step = to;
    document.body.dataset.step = to;
    for (const one of $$("[data-on]")) one.classList.toggle("here", one.dataset.on.split(" ").includes(String(to)));
    $$("#steps li").forEach((one, n) => { one.classList.toggle("on", n + 1 === to); one.classList.toggle("done", n + 1 < to); });
    scrollTo({ top: 0 });
  }
  $("#start").onclick = () => go(1);
  $("#skip").onclick = () => go(4);
  $("#see").onclick = () => { $("#said").textContent = password; go(3); $("#typed").focus({ preventScroll: true }); };
  $("#on").onclick = () => go(4);

  // ---- The practice mail. The frame is the same one as in the real mail services.

  $("#star").onclick = () => {
    const veil = Object.assign(document.createElement("div"), { id: "panel" }), frame = Object.assign(document.createElement("iframe"), { src: "panel.html#id=practice&practice=1", title: "Qufla", allow: "clipboard-write" });
    veil.append(frame);
    document.body.append(veil);
    let done = false;
    const tell = (what) => frame.contentWindow.postMessage(what, location.origin);
    const hear = ({ source, origin, data }) => {
      if (source !== frame.contentWindow || origin !== location.origin) return;
      if (data.ready) tell({ hello: { service: "Gmail", people: ["nadia@example.com"], practice: say("sample") } });
      if (data.put) {
        $("#letter").replaceChildren(...data.put.map((line) => {
          const row = document.createElement("div");
          for (const part of line) row.append(typeof part === "string" ? part : Object.assign(document.createElement("a"), { textContent: part.text, href: part.link, target: "_blank", rel: "noreferrer" }));
          return row;
        }));
        link = data.put.flat().find((part) => part.text && part.link.includes("#note="))?.link ?? "";
        done = true;
        tell({ put: true });
      }
      if (data.attach) { $("#letter").append(Object.assign(document.createElement("span"), { className: "file", textContent: data.attach })); tell({ attached: true }); }
      if (data.password) password = data.password;
      if (data.close) { removeEventListener("message", hear); veil.remove(); if (done) go(2); }
    };
    addEventListener("message", hear);
    frame.onload = () => frame.focus();
  };

  // ---- Nadia reads it, with nothing but a browser

  let worker, count = 0;
  const ask = (job, args) => new Promise((yes, no) => {
    worker ??= new Worker("worker.js");
    const id = ++count;
    worker.addEventListener("message", function hear({ data }) { if (data.id !== id || "part" in data) return; worker.removeEventListener("message", hear); if ("error" in data) no(new Error(data.error)); else yes(data.done); });
    worker.postMessage({ id, job, ...args });
  });
  $("#fill").onclick = () => { $("#typed").value = password; $("#nadia").requestSubmit(); };
  $("#nadia").onsubmit = async (event) => {
    event.preventDefault();
    const button = $("#nadia .main"), typed = $("#typed").value.trim();
    if (!typed || button.disabled) return;
    button.disabled = true;
    button.textContent = say("opening");
    $("#wrong").textContent = "";
    try {
      const file = await ask("find", { link });
      $("#plain").textContent = file ? await (await ask("open", { file, password: typed })).text() : say("sample");
      $("#nadia").hidden = true;
      $("#opened").hidden = false;
    } catch { $("#wrong").textContent = say("wrong"); }
    button.disabled = false;
    button.textContent = say("open");
  };

  // ---- Is the star in the toolbar?

  setInterval(async () => {
    if (step !== 4 || !chrome.action?.getUserSettings) return;
    const { isOnToolbar } = await chrome.action.getUserSettings();
    $("#pin").classList.toggle("done", isOnToolbar);
    $("#pin h2").textContent = say(isOnToolbar ? "pinDone" : "pinTitle");
    $("#pin p").hidden = isOnToolbar;
  }, 700);

  go(location.hash === "#ready" ? 4 : 0);
  seal.look("shut");
  setTimeout(() => seal.look("idle"), 900);
})();
