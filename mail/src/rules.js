// The rules that a company sets for its computers, through the browser. ../company.json lists them for the browser, and ../../docs/COMPANIES.md explains them.
import { checkWords, parse } from "../../web/src/lock.js";
import { PLAIN } from "./plain.js";

const MOST = 12;
const KEEP = ["yes", "protected", "no"];

/** Reads the rules. A rule with a mistake is named in `wrong`, and nothing is locked until it is repaired: a company that asks for a copy must never miss one in silence. */
export async function check(said) {
  const wrong = Object.keys(said).filter((name) => !["companyName", "companyLock", "readerUrl", "passwordWords", "rememberPeople"].includes(name));
  const text = (name) => (typeof said[name] === "string" ? said[name].trim() : "");
  const name = text("companyName").slice(0, 60);
  if ("companyName" in said && !name) wrong.push("companyName");

  let company;
  if ("companyLock" in said) {
    const lock = parse(text("companyLock"));
    if (lock && name) company = { name, lock, words: await checkWords(lock) };
    else wrong.push(lock ? "companyName" : "companyLock");
  }

  let { reader } = PLAIN;
  if ("readerUrl" in said) {
    const url = URL.canParse(text("readerUrl")) ? new URL(text("readerUrl")) : undefined;
    if (url?.protocol === "https:" && !url.username && !url.search && !url.hash && url.href.length < 200) reader = url.href;
    else wrong.push("readerUrl");
  }

  const words = said.passwordWords ?? PLAIN.words;
  if (!Number.isInteger(words) || words < PLAIN.words || words > MOST) wrong.push("passwordWords");
  const keep = said.rememberPeople ?? PLAIN.keep;
  if (!KEEP.includes(keep)) wrong.push("rememberPeople");
  return { any: Object.keys(said).length > 0, name, company, reader, words, keep: KEEP.includes(keep) ? keep : "no", wrong: [...new Set(wrong)] };
}
