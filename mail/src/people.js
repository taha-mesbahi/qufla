// The people whose password or lock this browser keeps, and the rules of the company if there are any. Everything here can be read, and the people can be forgotten.
(() => {
  const $ = (query) => document.querySelector(query);
  const SHORTEST = 10;
  const make = (tag, text = "", inside = []) => { const element = document.createElement(tag); element.textContent = text; element.append(...inside); return element; };
  let state = "";

  async function show() {
    state = await keep.state();
    const { any, keep: rule, company, reader, words, wrong, name } = await keep.rules(), all = Object.entries(await keep.all()).sort(([a], [b]) => a.localeCompare(b)), shut = state === "shut";
    $("#note").textContent = say({ off: "peopleOff", shut: "peopleShut", first: "peopleFirst", open: "peopleOpen", free: "peopleNote" }[state]);
    $("#open").hidden = !shut;
    $("#none").hidden = shut || state === "off" || !!all.length;
    $("#all").hidden = !shut && all.length < 2;
    $("#guard").hidden = state !== "free" && state !== "first";
    $("#guarded").hidden = state !== "open";
    $("#free").hidden = rule !== "yes";
    $("#list").replaceChildren(...all.map(([address, { password, lock, since }]) => {
      const see = make("button", say("show")), forget = make("button", say("forget")), code = make("code", password ?? `https://taha-mesbahi.github.io/qufla/#${lock}`);
      see.className = forget.className = "link";
      code.dir = "ltr";
      code.hidden = true;
      see.onclick = () => { code.hidden = !code.hidden; };
      forget.onclick = async () => { await keep.set(address); show(); };
      return make("li", "", [make("b", address), make("small", say(password ? "sincePassword" : "sinceLock", new Date(since).toLocaleDateString(document.documentElement.lang, { dateStyle: "long", timeZone: "UTC" }))), make("div", "", [see, forget]), code]);
    }));

    $("#rules").hidden = !any;
    $("#mistake").textContent = wrong.length ? say("rulesWrong", wrong.join(", ")) : "";
    const lines = [
      name && [say("ruleName"), name],
      company && [say("company", company.name), say("ruleWords", company.words.join(" "))],
      [say("ruleReader"), reader],
      [say("ruleLength"), String(words)],
      [say("ruleKeep"), say({ yes: "ruleKeepYes", protected: "ruleKeepProtected", no: "ruleKeepNo" }[rule])],
    ];
    $("#set").replaceChildren(...lines.filter(Boolean).map(([what, value]) => { const text = make("small", value); text.dir = "auto"; return make("li", "", [make("b", what), text]); }));
  }

  const slow = async (form, act) => {
    const button = form.querySelector(".main"), wrong = form.querySelector(".wrong");
    if (button.disabled) return;
    button.disabled = true;
    wrong.textContent = "";
    try { await act(); form.reset(); await show(); } catch (error) { wrong.textContent = error.line ?? say("wrong"); }
    button.disabled = false;
  };
  const refuse = (line) => { throw Object.assign(new Error(), { line }); };
  $("#open").onsubmit = (event) => { event.preventDefault(); slow(event.target, () => keep.open($("#typed").value)); };
  $("#protect").onsubmit = (event) => {
    event.preventDefault();
    slow(event.target, () => {
      const password = $("#new").value;
      // Someone who copies this browser profile can try passwords for as long as they like.
      if (password.length < SHORTEST || new Set(password).size < 5 || /^\d+$/.test(password)) refuse(say("guardShort", SHORTEST));
      if (password !== $("#again").value) refuse(say("guardDiffer"));
      return keep.protect(password);
    });
  };
  $("#shut").onclick = async () => { await keep.shut(); show(); };
  $("#free").onclick = async () => { await keep.free(); show(); };

  let sure;
  $("#all").onclick = async ({ target }) => {
    if (!sure) { sure = true; target.textContent = say("sureAll"); return; }
    await keep.forget();
    sure = false;
    target.textContent = say("forgetAll");
    show();
  };
  // Looking at this page does not count as using it, so that it also closes on a computer that someone left.
  setInterval(async () => { if (state === "open" && (await keep.state(false)) !== "open") show(); }, 5000);
  chrome.storage.onChanged.addListener((changed, area) => { if (area === "local" && (changed.people || changed.vault) && !document.hasFocus()) show(); });
  show();
})();
