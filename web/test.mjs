// The page must agree with the app: same words for the same lock, and files that open on both sides. Every language must say the same.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Decrypter } from "age-encryption";
import { build } from "esbuild";

const dir = mkdtempSync(join(tmpdir(), "qufla-web-"));
test.after(() => rmSync(dir, { recursive: true }));
await build({ entryPoints: ["src/lock.js"], bundle: true, format: "esm", platform: "node", outfile: join(dir, "lock.mjs"), loader: { ".txt": "text" } });
const { asks, checkWords, findNote, lock, lockNote, lockText, makePassword, open, parse } = await import(join(dir, "lock.mjs"));
const qufla = (...args) => execFileSync(process.env.QUFLA ?? "../target/release/qufla", [...args, "--key", join(dir, "key.txt")], { encoding: "utf8", stdio: "pipe" });

test("the page and the app agree", async () => {
  const link = qufla("key").trim();
  const owner = parse(new URL(link).hash);
  assert.ok(owner);
  for (const size of [0, 1, 65_536, 1_000_003]) {
    const bytes = new Uint8Array(size).map((_, i) => (i * 31) ^ (i >> 8));
    let last = 0;
    const locked = await lock(new File([bytes], "a.bin"), { lock: owner }, (part) => { last = part; });
    if (size) assert.equal(last, 1);
    writeFileSync(join(dir, `${size}.age`), Buffer.from(await locked.arrayBuffer()));
    qufla("open", join(dir, `${size}.age`));
    assert.deepEqual(new Uint8Array(readFileSync(join(dir, String(size)))), bytes);
  }
  writeFileSync(join(dir, "words.txt"), "x");
  const shown = execFileSync("sh", ["-c", `"${process.env.QUFLA ?? "../target/release/qufla"}" lock "${join(dir, "words.txt")}" --to "${link}" 2>&1`], { encoding: "utf8" });
  assert.match(shown, new RegExp((await checkWords(owner)).join(" ")));
});

test("the browser opens what the app locked", async () => {
  const link = qufla("key").trim();
  const bytes = new Uint8Array(200_001).map((_, i) => i * 7);
  writeFileSync(join(dir, "b.bin"), bytes);
  qufla("lock", join(dir, "b.bin"), "--to", link);
  const decrypter = new Decrypter();
  decrypter.addIdentity(readFileSync(join(dir, "key.txt"), "utf8").split("\n").find((line) => line.startsWith("AGE-SECRET-KEY-PQ-")));
  assert.deepEqual(await decrypter.decrypt(readFileSync(join(dir, "b.bin.age"))), bytes);
});

test("password files open on both sides", async () => {
  const bytes = new Uint8Array(150_000).map((_, i) => i * 13), password = makePassword(), secret = join(dir, "password.txt");
  assert.match(password, /^([a-z]+-){9}[a-z]+$/);
  writeFileSync(secret, password);

  const fromPage = await lock(new File([bytes], "c.bin"), { password });
  assert.equal(await asks(fromPage), "password");
  writeFileSync(join(dir, "c.bin.age"), Buffer.from(await fromPage.arrayBuffer()));
  qufla("open", join(dir, "c.bin.age"), "--password-file", secret);
  assert.deepEqual(new Uint8Array(readFileSync(join(dir, "c.bin"))), bytes);

  writeFileSync(join(dir, "d.bin"), bytes);
  qufla("lock", join(dir, "d.bin"), "--password-file", secret);
  const fromApp = readFileSync(join(dir, "d.bin.age"));
  assert.deepEqual(new Uint8Array(await (await open(new Blob([fromApp]), password)).arrayBuffer()), bytes);
  await assert.rejects(open(new Blob([fromApp]), `${password}x`));
  fromApp[100_000] ^= 1;
  await assert.rejects(open(new Blob([fromApp]), password));
});

test("notes travel both ways between the page and the app", async () => {
  const text = "The alarm code is 4271. \u{1f511} \u0642\u064f\u0641\u0644", password = makePassword(), secret = join(dir, "note-password.txt");
  writeFileSync(secret, password);
  const link = await lockNote(text, { password });
  assert.ok(link.startsWith("https://taha-mesbahi.github.io/qufla/#note=") && link.length < 500);
  assert.equal(qufla("show", link, "--password-file", secret), text);

  const fromApp = execFileSync(process.env.QUFLA ?? "../target/release/qufla", ["note", "--password-file", secret], { input: text, encoding: "utf8" }).trim();
  const found = await findNote(new URL(fromApp).hash);
  assert.equal(await asks(found), "password");
  assert.equal(await (await open(found, password)).text(), text);
  await assert.rejects(open(found, `${password}x`));

  assert.equal(await asks(await findNote(execFileSync(process.env.QUFLA ?? "../target/release/qufla", ["note", "--to", qufla("key").trim()], { input: text, encoding: "utf8", stdio: "pipe" }).trim())), "key");
  assert.equal(await lockNote("x".repeat(4000), { password }), undefined);
  for (const bad of ["", "#note=", "#note=hello", "#note=%%%", link.slice(0, 60)]) assert.ok(!(await findNote(bad)), bad);
  // A link that lost its end still looks like a note, but it does not open.
  await assert.rejects(async () => open(await findNote(link.slice(0, -9)), password));
});

test("the page knows what a file needs", async () => {
  assert.equal(await asks(await lock(new Blob(["x"]), { lock: parse(qufla("key").trim()) })), "key");
  assert.equal(await asks(new Blob([await lockText("x")])), "key");
  assert.equal(await asks(new Blob(["just text"])), undefined);
  assert.equal(await asks(new Blob([])), undefined);
});

test("the live example never gives the same result twice", async () => {
  assert.notEqual(await lockText("hello"), await lockText("hello"));
});

test("every language has every text, and the page says what the code does", () => {
  const texts = Object.fromEntries(["en", "fr", "ar", "es", "pt", "de", "zh", "ja"].map((code) => [code, JSON.parse(readFileSync(`src/i18n/${code}.json`, "utf8"))]));
  const flat = (value, path = "") => (typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => flat(v, `${path}.${k}`)) : [[path, value]]);
  const english = flat(texts.en);
  for (const [code, text] of Object.entries(texts)) {
    const lines = Object.fromEntries(flat(text));
    assert.deepEqual(Object.keys(lines).sort(), english.map(([path]) => path).sort(), code);
    for (const [path, line] of english) {
      assert.ok(lines[path].trim(), `${code}${path} is empty`);
      for (const slot of ["{name}", "{os}"]) assert.equal(lines[path].includes(slot), line.includes(slot), `${code}${path} and ${slot}`);
      if (/^\.compare\.rows\.\d+\.1\./.test(path)) assert.equal(lines[path][0], line[0], `${code}${path} says something else`);
    }
  }
});

test("a cut or changed link is refused", () => {
  const link = qufla("key").trim();
  assert.equal(parse(link.slice(0, -1)), undefined);
  assert.equal(parse(link.replace(/.$/, (c) => (c === "q" ? "p" : "q"))), undefined);
  assert.equal(parse("#age1zvkyg2lqzraa2lnjvqej32nkuu0ues2s82hzrye869xeexvn73equnujwj"), undefined);
  assert.equal(parse(""), undefined);
});
