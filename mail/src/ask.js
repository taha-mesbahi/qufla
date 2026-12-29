// Shared by the pages of the extension: the worker, the rules of a company, and the people this browser remembers.
import { PLAIN } from "./plain.js";

{
  // Only this script may start a worker, and only this one. The browser refuses any other text that would become code.
  const only = globalThis.trustedTypes?.createPolicy("qufla", { createScriptURL: (url) => { if (url !== "worker.js") throw new TypeError(url); return url; } });
  let worker, count = 0;
  const waiting = new Map();
  globalThis.ask = (job, args = {}, tell) => {
    if (!worker) {
      worker = new Worker(only ? only.createScriptURL("worker.js") : "worker.js");
      worker.onmessage = ({ data }) => {
        const job = waiting.get(data.id);
        if ("part" in data) return job.tell?.(data.part);
        waiting.delete(data.id);
        if ("error" in data) job.no(new Error(data.error)); else job.yes(data.done);
      };
    }
    return new Promise((yes, no) => { waiting.set(++count, { yes, no, tell }); worker.postMessage({ id: count, job, ...args }); });
  };

  // ---- The rules

  let read;
  chrome.storage.onChanged.addListener((_, area) => { if (area === "managed") read = undefined; });
  const rules = () => (read ??= (async () => {
    // Firefox refuses to answer when there are no rules at all.
    const said = (await chrome.storage.managed.get().catch(() => {})) ?? {};
    return Object.keys(said).length ? ask("rules", { said }) : PLAIN;
  })());

  // ---- The people. Without a password they are in `people`, with one they are in `vault`, and the key stays in memory only.

  const { local, session } = chrome.storage, REST = 15 * 60_000;
  const vault = async () => (await local.get("vault")).vault;
  /** The key, while it is in use. It is forgotten after 15 minutes of rest, and when the browser closes. */
  async function key(used = true) {
    const { open } = await session.get("open");
    if (!open || Date.now() > open.until || Date.now() < open.until - REST) { if (open) await session.remove("open"); return; }
    if (used) await session.set({ open: { ...open, until: Date.now() + REST } });
    return open.identity;
  }
  const hold = (identity) => session.set({ open: { identity, until: Date.now() + REST } });

  const keep = globalThis.keep = {
    rules,
    /** "free": no password. "shut" or "open": with one. "off" and "first": the company allows none, or asks for a password first. */
    async state(used) {
      const { keep: rule } = await rules();
      if (rule === "no") return "off";
      if (await vault()) return (await key(used)) ? "open" : "shut";
      return rule === "protected" ? "first" : "free";
    },
    async all() {
      const state = await keep.state();
      if (state === "free") return (await local.get("people")).people ?? {};
      if (state !== "open") return {};
      const now = await vault(), identity = await key(), all = await ask("look", { vault: now, identity });
      if (now.more.length) await local.set({ vault: { ...now, people: await ask("seal", { vault: now, what: all }), more: [] } });
      return all;
    },
    /** Remembers someone, or forgets them without `what`. In a shut vault, the change waits, locked, for the next time it opens. */
    async set(address, what) {
      const state = await keep.state(), one = what ? { ...what, since: new Date().toISOString().slice(0, 10) } : null;
      if (state === "off" || state === "first") return;
      if (state === "free") {
        const all = await keep.all();
        if (one) all[address] = one; else delete all[address];
        return local.set({ people: all });
      }
      const now = await vault(), more = await ask("seal", { vault: now, what: { [address]: one } });
      await local.set({ vault: { ...now, more: [...now.more, more] } });
    },
    async protect(password) {
      const { people = {} } = await local.get("people"), { vault, identity } = await ask("guard", { people, password });
      await local.set({ vault });
      await local.remove("people");
      await hold(identity);
    },
    /** Fails if the password is wrong. */
    async open(password) { await hold(await ask("enter", { vault: await vault(), password })); },
    shut: () => session.remove("open"),
    async free() {
      if ((await rules()).keep !== "yes" || (await keep.state()) !== "open") return;
      const all = await keep.all();
      await local.set({ people: all });
      await local.remove("vault");
      await session.remove("open");
    },
    async forget() { await local.remove(["people", "vault"]); await session.remove("open"); },
  };
}
