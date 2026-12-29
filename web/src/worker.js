// The heavy work happens here, so that the page never freezes.
import { asks, checkWords, findNote, lock, lockNote, lockText, makePassword, open, parse } from "./lock.js";

const jobs = {
  asks: ({ file }) => asks(file),
  lock: ({ file, whom }, tell) => lock(file, whom, tell),
  open: ({ file, password }, tell) => open(file, password, tell),
  password: () => makePassword(),
  note: ({ text, password }) => lockNote(text, { password }),
  find: ({ link }) => findNote(link),
  text: ({ text }) => lockText(text),
  async owner({ link }) {
    const owner = parse(link);
    return owner && { owner, words: await checkWords(owner) };
  },
};
self.onmessage = async ({ data }) => {
  let last = 0;
  const tell = (part) => {
    const now = performance.now();
    if (part === 1 || now - last > 40) { last = now; self.postMessage({ id: data.id, part }); }
  };
  try {
    self.postMessage({ id: data.id, done: await jobs[data.job](data, tell) });
  } catch (error) {
    self.postMessage({ id: data.id, error: `${error.name}: ${error.message}` });
  }
};
