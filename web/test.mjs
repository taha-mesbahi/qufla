// The page must agree with the app: same words for the same lock, and files that the app opens.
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
const { checkWords, lock, parse } = await import(join(dir, "lock.mjs"));
const qufla = (...args) => execFileSync(process.env.QUFLA ?? "../target/release/qufla", [...args, "--key", join(dir, "key.txt")], { encoding: "utf8", stdio: "pipe" });

test("the page and the app agree", async () => {
  const link = qufla("key").trim();
  const owner = parse(new URL(link).hash);
  assert.ok(owner);
  for (const size of [0, 1, 65_536, 1_000_003]) {
    const bytes = new Uint8Array(size).map((_, i) => (i * 31) ^ (i >> 8));
    let last = 0;
    const locked = await lock(new File([bytes], "a.bin"), owner, (part) => { last = part; });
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

test("a cut or changed link is refused", () => {
  const link = qufla("key").trim();
  assert.equal(parse(link.slice(0, -1)), undefined);
  assert.equal(parse(link.replace(/.$/, (c) => (c === "q" ? "p" : "q"))), undefined);
  assert.equal(parse("#age1zvkyg2lqzraa2lnjvqej32nkuu0ues2s82hzrye869xeexvn73equnujwj"), undefined);
  assert.equal(parse(""), undefined);
});
