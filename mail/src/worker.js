// The heavy work happens here, so that the window never freezes. The encryption is the one of the website: ../../web/src/lock.js.
import { asks, checkWords, findNote, lock, lockNote, makePassword, open, parse } from "../../web/src/lock.js";
import { zip } from "./zip.js";

/** Six words, 66 bits. Each try costs 256 MB of memory, and six words can be read out on the phone. */
const WORDS = 6;

const jobs = {
  password: () => makePassword(WORDS),
  /** Locks a text and files for the same person. The text goes into a link if it fits, and into a file if it does not. */
  async mail({ text, files, whom }, tell) {
    const link = text && (await lockNote(text, whom));
    const all = [...files];
    if (text && !link) all.unshift(new File([text], "message.txt", { type: "text/plain" }));
    if (!all.length) return { link };
    const one = all.length === 1 ? all[0] : new File([await zip(all)], "locked-files.zip");
    return { link, name: `${one.name}.age`, file: await lock(one, whom, tell) };
  },
  asks: ({ file }) => asks(file),
  find: ({ link }) => findNote(link),
  open: ({ file, password }, tell) => open(file, password, tell),
  async owner({ link }) {
    const owner = parse(link);
    return owner && { owner, words: await checkWords(owner) };
  },
};

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ id: data.id, done: await jobs[data.job](data, (part) => self.postMessage({ id: data.id, part })) });
  } catch (error) {
    self.postMessage({ id: data.id, error: `${error.name}: ${error.message}` });
  }
};
