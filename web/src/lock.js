import { Decrypter, Encrypter, armor, generateIdentity, identityToRecipient } from "age-encryption";
import list from "../../src/words.txt";

const words = list.trim().split("\n");
/** The scrypt cost of the app and of age itself: 2^18. */
const WORK = 18;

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

/** Random words, 11 bits each: ten as in the app, unless asked otherwise. 2,048 divides 65,536, so every word is equally likely. */
export function makePassword(count = 10) {
  return [...crypto.getRandomValues(new Uint16Array(count))].map((n) => words[n % 2048]).join("-");
}

const counted = (stream, size, tell) => {
  let done = 0;
  return stream.pipeThrough(new TransformStream({
    transform(chunk, out) {
      done += chunk.length;
      tell(size ? done / size : 1);
      out.enqueue(chunk);
    },
  }));
};
const blob = (stream, type) => new Response(stream, { headers: { "Content-Type": type } }).blob();

/** `also` is a second lock whose owner can open it too. The age format allows it next to another lock, never next to a password. */
function encrypterFor({ lock, also, password }) {
  const encrypter = new Encrypter();
  if (lock) for (const one of new Set([lock, also])) one && encrypter.addRecipient(one);
  else {
    encrypter.setPassphrase(password);
    encrypter.setScryptWorkFactor(WORK);
  }
  return encrypter;
}

/** Locks a file for `{ lock }` or with `{ password }`, and calls `tell` with the part that is done, from 0 to 1. */
export async function lock(file, whom, tell = () => {}) {
  return blob(await encrypterFor(whom).encrypt(counted(file.stream(), file.size, tell)), "application/x-age-encryption");
}

/** "password" or "key" for a locked file, nothing for any other file. */
export async function asks(file) {
  const start = await file.slice(0, 80).text();
  if (start.startsWith("-----BEGIN AGE")) {
    const text = await file.slice(0, 400).text();
    return atob(text.split("\n")[1] ?? "").includes("-> scrypt ") ? "password" : "key";
  }
  if (!start.startsWith("age-encryption.org/v1\n")) return;
  return start.includes("\n-> scrypt ") ? "password" : "key";
}

/** Opens a file locked with a password. Nothing is returned unless the whole file is right. */
export async function open(file, password, tell = () => {}) {
  if ((await file.slice(0, 14).text()) === "-----BEGIN AGE") file = new Blob([armor.decode(await file.text())]);
  const decrypter = new Decrypter();
  decrypter.addPassphrase(password);
  return blob(await decrypter.decrypt(counted(file.stream(), file.size, tell)), "application/octet-stream");
}

export const SITE = "https://taha-mesbahi.github.io/qufla/";
const NOTE = "#note=";
/** Some chat apps cut longer links. The same limit as in src/locked.rs. */
const LONGEST = 4000;

/** Locks a short text for `{ lock }` or with `{ password }`, into a link that holds all of it. Returns nothing if the link would be too long. */
export async function lockNote(text, whom, site = SITE) {
  const bytes = await encrypterFor(whom).encrypt(text);
  const link = site + NOTE + btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return link.length > LONGEST ? undefined : link;
}

/** The locked note inside a link, as a file. Returns nothing if there is none, or if the link was cut. */
export async function findNote(link) {
  const found = link.split(NOTE)[1]?.match(/^[\w-]+/)?.[0];
  if (!found) return;
  try {
    const file = new Blob([Uint8Array.from(atob(found.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0))]);
    return (await asks(file)) && file;
  } catch {}
}

let sample;
/** Really locks a short text, for a key that is forgotten at once, and returns it as text. */
export async function lockText(text) {
  sample ??= await identityToRecipient(await generateIdentity());
  const encrypter = new Encrypter();
  encrypter.addRecipient(sample);
  return armor.encode(await encrypter.encrypt(text));
}
