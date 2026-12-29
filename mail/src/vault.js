// Remembered people under a password. Everything is an age file: the list is locked for a key made for this browser, and that key is locked with the password.
import { Decrypter, Encrypter, generateHybridIdentity, identityToRecipient } from "age-encryption";

const WORK = 18; // the scrypt cost of Qufla: 256 MB of memory for each try
const pack = (bytes) => { let text = ""; for (let at = 0; at < bytes.length; at += 32_768) text += String.fromCharCode(...bytes.subarray(at, at + 32_768)); return btoa(text); };
const unpack = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function shut(lock, what) {
  const encrypter = new Encrypter();
  encrypter.addRecipient(lock);
  return pack(await encrypter.encrypt(JSON.stringify(what)));
}
async function read(identity, text) {
  const decrypter = new Decrypter();
  decrypter.addIdentity(identity);
  return JSON.parse(await decrypter.decrypt(unpack(text), "text"));
}

/** A new vault for these people, and the key that opens it. */
export async function guard(people, password) {
  const identity = await generateHybridIdentity(), lock = await identityToRecipient(identity), encrypter = new Encrypter();
  encrypter.setPassphrase(password);
  encrypter.setScryptWorkFactor(WORK);
  return { vault: { lock, key: pack(await encrypter.encrypt(identity)), people: await shut(lock, people), more: [] }, identity };
}
/** The key of the vault. Fails if the password is wrong. */
export async function enter({ key }, password) {
  const decrypter = new Decrypter();
  decrypter.addPassphrase(password);
  return decrypter.decrypt(unpack(key), "text");
}
/** Everyone in the vault. What was added while it was shut comes after, in order, and `null` forgets someone. */
export async function look({ people, more }, identity) {
  const all = await read(identity, people);
  for (const one of more) for (const [address, what] of Object.entries(await read(identity, one))) if (what) all[address] = what; else delete all[address];
  return all;
}
/** Locks a list or an addition for this vault. The key is not needed to add someone. */
export const seal = ({ lock }, what) => shut(lock, what);
