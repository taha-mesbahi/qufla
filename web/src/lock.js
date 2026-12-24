import { Encrypter } from "age-encryption";
import list from "../../src/words.txt";

const words = list.trim().split("\n");

/** Reads a lock from a link or from the lock itself. Returns nothing if there is none. */
export function parse(text) {
  const lock = text.trim().split(/[#=]/).at(-1).toLowerCase();
  if (!lock.startsWith("age1pq1")) return;
  try {
    new Encrypter().addRecipient(lock);
    return lock;
  } catch {}
}

/** The six words that stand for a lock. The same computation as `check` in src/words.rs. */
export async function checkWords(lock) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`qufla lock v1\n${lock}`)));
  let bits = 0n;
  for (const byte of hash.slice(0, 9)) bits = (bits << 8n) | BigInt(byte);
  bits >>= 6n;
  return [5n, 4n, 3n, 2n, 1n, 0n].map((i) => words[Number((bits >> (11n * i)) & 2047n)]);
}

/** Locks a file piece by piece and calls `tell` with the part that is done, from 0 to 1. */
export async function lock(file, recipient, tell = () => {}) {
  const encrypter = new Encrypter();
  encrypter.addRecipient(recipient);
  let done = 0;
  const count = new TransformStream({
    transform(chunk, out) {
      done += chunk.length;
      tell(file.size ? done / file.size : 1);
      out.enqueue(chunk);
    },
  });
  return new Response(await encrypter.encrypt(file.stream().pipeThrough(count)), { headers: { "Content-Type": "application/x-age-encryption" } }).blob();
}
