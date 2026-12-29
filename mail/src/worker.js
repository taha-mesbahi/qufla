// The heavy work happens here, so that the window never freezes. The encryption is the one of the website: ../../web/src/lock.js.
import { asks, checkWords, findNote, lock, lockNote, makePassword, open, parse } from "../../web/src/lock.js";
import { check } from "./rules.js";
import { guard, enter, look, seal } from "./vault.js";
import { zip } from "./zip.js";

const jobs = {
  password: ({ words }) => makePassword(words),
  /** Locks a text and files for the same person. The text goes into a link if it fits, and into a file if it does not. */
  async mail({ text, files, whom, rules, about }, tell) {
    const { company, reader } = rules, link = text && (await lockNote(text, whom, reader));
    // A password cannot stand next to a lock, and two locks make a link too long. So the company gets a link of its own:
    // with the password, or with the same text when there is no password. Files can have two locks.
    const copy = whom.lock ? link && text : `${about}\n\n${whom.password}`;
    const spare = company && copy ? await lockNote(copy, { lock: company.lock }, reader) : undefined;
    if (company && copy && !spare) throw new Error("The copy for the company could not be made.");
    const all = [...files];
    if (text && !link) all.unshift(new File([text], "message.txt", { type: "text/plain" }));
    if (!all.length) return { link, spare };
    const one = all.length === 1 ? all[0] : new File([await zip(all)], "locked-files.zip");
    return { link, spare, name: `${one.name}.age`, file: await lock(one, { ...whom, also: company?.lock }, tell) };
  },
  asks: ({ file }) => asks(file),
  find: ({ link }) => findNote(link),
  open: ({ file, password }, tell) => open(file, password, tell),
  async owner({ link }) {
    const owner = parse(link);
    return owner && { owner, words: await checkWords(owner) };
  },
  rules: ({ said }) => check(said),
  guard: ({ people, password }) => guard(people, password),
  enter: ({ vault, password }) => enter(vault, password),
  look: ({ vault, identity }) => look(vault, identity),
  seal: ({ vault, what }) => seal(vault, what),
};

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ id: data.id, done: await jobs[data.job](data, (part) => self.postMessage({ id: data.id, part })) });
  } catch (error) {
    self.postMessage({ id: data.id, error: `${error.name}: ${error.message}` });
  }
};
