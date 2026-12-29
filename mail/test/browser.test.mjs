// Uses the built extension in a real browser, on pages that look like the mail services and spy on everything they can.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Decrypter, generateHybridIdentity, identityToRecipient } from "age-encryption";
import { build } from "esbuild";
import { chromium } from "playwright";

const here = import.meta.dirname, dir = mkdtempSync(join(tmpdir(), "qufla-mail-"));
const SECRET = "The alarm code is 4271. Zoé keeps the spare keys 🔑", SITE = "https://taha-mesbahi.github.io/qufla/";
await build({ stdin: { contents: 'import { Editor, EditPlugin, ShortcutPlugin, PastePlugin, domToContentModel, createDomToModelContext } from "roosterjs"; window.rooster = { make: (at) => new Editor(at, { initialModel: domToContentModel(at, createDomToModelContext()), plugins: [new PastePlugin(), new EditPlugin(), new ShortcutPlugin()] }) };', resolveDir: join(here, "..") }, bundle: true, format: "iife", outfile: join(dir, "rooster.js") });
await build({ entryPoints: [join(here, "../../web/src/lock.js")], bundle: true, format: "esm", platform: "node", outfile: join(dir, "lock.mjs"), loader: { ".txt": "text" }, nodePaths: [join(here, "../node_modules")] });
const { asks, findNote, lock, lockNote, open } = await import(join(dir, "lock.mjs"));

async function launch(path = join(here, "../dist/chrome"), lang = "en-US") {
  const context = await chromium.launchPersistentContext(mkdtempSync(join(dir, "profile-")), {
    headless: true, channel: process.env.CHROME ? undefined : "chromium", executablePath: process.env.CHROME, viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`, `--lang=${lang}`], locale: lang,
  });
  const file = (name) => readFileSync(join(here, "pages", name), "utf8");
  // The strictest rules that a mail service could send with its page.
  const headers = { "Content-Security-Policy": "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; frame-src 'none'; img-src 'none'; connect-src 'none'" };
  for (const [name, at] of [["gmail", "https://mail.google.com"], ["outlook", "https://outlook.live.com"], ["yahoo", "https://mail.yahoo.com"], ["yahoo", "https://webmail.example.org"]])
    await context.route(`${at}/**`, (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/spy.js") return route.fulfill({ contentType: "text/javascript", body: file("spy.js") });
      if (pathname === "/rooster.js") return route.fulfill({ contentType: "text/javascript", body: readFileSync(join(dir, "rooster.js"), "utf8") });
      return route.fulfill({ contentType: "text/html", headers, body: file(`${name}.html`) });
    });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const errors = [];
  context.on("page", (page) => page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`)));
  const id = new URL(worker.url()).host;
  const store = (what) => worker.evaluate((what) => chrome.storage.local.set(what), what);
  const kept = () => worker.evaluate(() => chrome.storage.local.get());
  return { context, worker, id, errors, store, kept, done: () => context.close() };
}
/** The star lives in a closed shadow root, so the test clicks where it is, like a person. */
async function clickStar(page, message = "#body") {
  const at = await page.evaluate((message) => {
    const element = document.querySelector(message);
    let { right, bottom } = element.getBoundingClientRect();
    for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) if (getComputedStyle(parent).overflowY !== "visible") { const edge = parent.getBoundingClientRect(); right = Math.min(right, edge.right); bottom = Math.min(bottom, edge.bottom); }
    return { x: Math.min(right, innerWidth) - 30, y: Math.min(bottom, innerHeight) - 30 };
  }, message);
  await page.mouse.click(at.x, at.y);
}
const panelOf = async (page) => {
  for (let i = 0; i < 60; i++) { const frame = page.frames().find((frame) => frame.url().includes("panel.html")); if (frame && (await frame.evaluate(() => document.body?.dataset.screen).catch(() => "wait")) !== "wait") return frame; await page.waitForTimeout(100); }
  throw new Error("the panel did not open");
};
const mail = (page) => page.evaluate(() => { const body = document.getElementById("body"); return { text: body.innerText, links: [...body.querySelectorAll("a")].map((a) => a.href), html: body.innerHTML }; });
const heard = (page) => page.evaluate(() => window.heard.join("\n"));

let one;
test.before(async () => { one = await launch(); await one.store({ told: true }); });
test.after(async () => { await one?.done(); rmSync(dir, { recursive: true, force: true }); });

for (const [name, at, attaches] of [["Gmail", "https://mail.google.com/mail/u/0/", true], ["Outlook", "https://outlook.live.com/mail/0/", true], ["Yahoo Mail", "https://mail.yahoo.com/n/", false]])
  test(`${name}: a message and a file are locked, put in the mail, and the page learns nothing`, async () => {
    const page = await one.context.newPage();
    await page.goto(at);
    await page.waitForTimeout(700);
    await clickStar(page);
    const panel = await panelOf(page);
    assert.match(await panel.locator("#who").innerText(), /nadia@example\.com/);
    assert.match(await panel.locator("#safe").innerText(), new RegExp(name));
    await panel.locator("#text").pressSequentially(SECRET);
    const contents = Buffer.from("the contents of the contract ".repeat(9000));
    await panel.locator("#add").setInputFiles({ name: "contract.pdf", mimeType: "application/pdf", buffer: contents });
    await panel.locator("#write .main").click();
    await panel.locator("#done").waitFor({ timeout: 30_000 });
    const password = await panel.locator("#password").innerText();
    assert.match(password, /^([a-z]+-){5}[a-z]+$/);

    const { text, links } = await mail(page), link = links.find((link) => link.startsWith(`${SITE}#note=`));
    assert.ok(link, `no link in the mail: ${text}`);
    assert.equal(await (await open(await findNote(link), password)).text(), SECRET);
    if (name !== "Yahoo Mail") assert.ok(text.includes("Taha Mesbahi") && text.indexOf("locked") < text.indexOf("Taha Mesbahi"), `the signature stays below: ${(await mail(page)).html}`);
    assert.equal(await panel.locator("#by-hand").isVisible(), false);
    assert.equal(await panel.locator("#by-file").isVisible(), !attaches);
    if (attaches) {
      const file = new Blob([Uint8Array.from(await page.evaluate(() => window.gotFile))]);
      assert.equal(await asks(file), "password");
      assert.deepEqual(Buffer.from(await (await open(file, password)).arrayBuffer()), contents);
    }
    const all = await heard(page);
    for (const secret of [SECRET, "4271", "spare keys", password, password.split("-")[0] + "-", "contents of the contract"]) assert.ok(!all.includes(secret), `the page heard "${secret}"`);
    assert.equal(await page.evaluate(() => window.frames.length + document.querySelectorAll("iframe").length), 0, "the page does not even see the frame");
    await panel.locator("#finish").evaluate((button) => setTimeout(() => button.click(), 20));
    await page.waitForTimeout(300);
    assert.equal(page.frames().length, 1);
    if (name === "Outlook") assert.ok(JSON.stringify(await page.evaluate(() => { let model; window.editor.formatContentModel((m) => { model = m; return false; }); return model; })).includes("#note="), "the editor of Outlook knows about the link");
    await page.close();
  });

test("a remembered person needs no new password, and reads by one click", async () => {
  const page = await one.context.newPage();
  await page.goto("https://mail.google.com/");
  await page.waitForTimeout(700);
  await clickStar(page);
  let panel = await panelOf(page);
  await panel.locator("#text").fill("first");
  await panel.locator("#write .main").click();
  await panel.locator("#done").waitFor();
  const password = await panel.locator("#password").innerText();
  await panel.locator("#keep").check();
  await panel.locator("#finish").evaluate((button) => setTimeout(() => button.click(), 20));
  assert.equal((await one.kept()).people["nadia@example.com"].password, password);

  await page.reload();
  await page.waitForTimeout(700);
  await clickStar(page);
  panel = await panelOf(page);
  await panel.locator("#known").waitFor();
  await panel.locator("#text").fill("second");
  await panel.locator("#write .main").click();
  await panel.locator("#done").waitFor();
  assert.equal(await panel.locator("#secret").isVisible(), false);
  const link = (await mail(page)).links.find((link) => link.includes("#note="));
  assert.equal(await (await open(await findNote(link), password)).text(), "second");
  await panel.locator("#finish").evaluate((button) => setTimeout(() => button.click(), 20));

  // Nadia answers with the same password. Gmail sends every link through its own page first.
  const answer = await lockNote("The answer <b>is</b> yes", { password });
  await page.evaluate((link) => { document.querySelector(".M9").remove(); document.getElementById("received").append(Object.assign(document.createElement("a"), { id: "link", href: `https://www.google.com/url?q=${encodeURIComponent(link)}&source=gmail`, textContent: "Open the locked message" })); }, answer);
  await page.waitForTimeout(500);
  const at = await page.evaluate(() => { const { right, top, height } = document.getElementById("link").nextElementSibling.getBoundingClientRect(); return { x: right - 30, y: top + height / 2 }; });
  await page.mouse.click(at.x, at.y);
  panel = await panelOf(page);
  await panel.locator("#plain").waitFor({ timeout: 20_000 });
  assert.equal(await panel.locator("#plain").innerText(), "The answer <b>is</b> yes");
  assert.ok(!(await heard(page)).includes("answer <b>is"), "the page heard the answer");
  await page.close();
  await one.worker.evaluate(() => chrome.storage.local.remove("people"));
});

test("a wrong password, a cut link and a file that is not locked are refused", async () => {
  const page = await one.context.newPage();
  await page.goto(`chrome-extension://${one.id}/panel.html#open=`);
  const good = await lockNote("hello", { password: "right-one" });
  await page.locator("#pasted").fill(good);
  await page.locator("#typed").fill("wrong-one");
  await page.locator("#ask .main").click();
  await page.locator("#wrong", { hasText: "Wrong password" }).waitFor({ timeout: 20_000 });
  await page.locator("#typed").fill("right-one");
  await page.locator("#ask .main").click();
  await page.locator("#plain", { hasText: "hello" }).waitFor({ timeout: 20_000 });

  await page.goto("about:blank");
  await page.goto(`chrome-extension://${one.id}/panel.html#open=`);
  await page.locator("#pasted").fill(good.slice(0, -6));
  await page.locator("#typed").fill("right-one");
  await page.locator("#ask .main").click();
  await page.locator("#wrong:not(:empty)").waitFor({ timeout: 20_000 });
  assert.equal(await page.locator("#plain").isVisible(), false);

  await page.goto("about:blank");
  await page.goto(`chrome-extension://${one.id}/panel.html#open=`);
  await page.locator("#locked-in").setInputFiles({ name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("nothing") });
  await page.locator("#wrong", { hasText: "not a locked" }).waitFor();
  const locked = Buffer.from(await (await lock(new File(["inside"], "b.txt"), { password: "right-one" })).arrayBuffer());
  await page.locator("#locked-in").setInputFiles({ name: "b.txt.age", mimeType: "application/octet-stream", buffer: locked });
  await page.locator("#typed").fill("right-one");
  await page.locator("#ask .main").click();
  const waiting = page.waitForEvent("download");
  await page.locator("#save").click({ timeout: 20_000 });
  const saved = await waiting;
  assert.equal(saved.suggestedFilename(), "b.txt");
  assert.equal(readFileSync(await saved.path(), "utf8"), "inside");
  await page.close();
});

test("text that was already typed moves into the lock, and the signature stays", async () => {
  const page = await one.context.newPage();
  await page.goto("https://mail.google.com/");
  await page.locator("#body").click({ position: { x: 20, y: 14 } });
  await page.keyboard.type("Typed in Gmail first.");
  await page.waitForTimeout(500);
  await clickStar(page);
  const panel = await panelOf(page);
  await panel.locator("#draft").click();
  assert.equal(await panel.locator("#text").inputValue(), "Typed in Gmail first.");
  assert.match(await panel.locator("#safe").innerText(), /already saved/);
  await panel.locator("#write .main").click();
  await panel.locator("#done").waitFor();
  const { text } = await mail(page);
  assert.ok(!text.includes("Typed in Gmail first."), text);
  assert.ok(text.includes("Taha Mesbahi"));
  await page.close();
});

test("the plain text mode of Gmail keeps the address of the link", async () => {
  const page = await one.context.newPage();
  await page.goto("https://mail.google.com/");
  await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector(".bar").append(Object.assign(document.createElement("input"), { type: "hidden", name: "ishtml", value: "0" })));
  await clickStar(page);
  const panel = await panelOf(page);
  await panel.locator("#text").fill("plain");
  await panel.locator("#write .main").click();
  await panel.locator("#done").waitFor();
  const { text } = await mail(page), password = await panel.locator("#password").innerText();
  assert.equal(await (await open(await findNote(text), password)).text(), "plain");
  await page.close();
});

test("a lock of the Qufla app needs no password, and only its key opens the mail", async () => {
  const identity = await generateHybridIdentity(), recipient = await identityToRecipient(identity);
  const page = await one.context.newPage();
  await page.goto("https://outlook.live.com/");
  await page.waitForTimeout(700);
  await clickStar(page);
  const panel = await panelOf(page);
  await panel.locator("#other summary").click();
  await panel.locator("#theirs").fill(`${SITE}#${recipient.slice(0, -4)}`);
  await panel.locator("#check.bad").waitFor();
  await panel.locator("#theirs").fill(`${SITE}#${recipient}`);
  await panel.locator("#check:not(.bad)").waitFor();
  assert.match(await panel.locator("#check").innerText(), /(\w+ ){5}\w+$/);
  await panel.locator("#text").fill("for one key");
  await panel.locator("#write .main").click();
  await panel.locator("#done").waitFor({ timeout: 20_000 });
  assert.equal(await panel.locator("#secret").isVisible(), false);
  const note = await findNote((await mail(page)).links.find((link) => link.includes("#note=")));
  assert.equal(await asks(note), "key");
  const decrypter = new Decrypter();
  decrypter.addIdentity(identity);
  assert.equal(await decrypter.decrypt(new Uint8Array(await note.arrayBuffer()), "text"), "for one key");
  assert.equal((await one.kept()).people["nadia@example.com"].lock, recipient);
  await one.worker.evaluate(() => chrome.storage.local.remove("people"));
  await page.close();
});

test("several files and a long text", async () => {
  const page = await one.context.newPage();
  await page.goto("https://mail.google.com/");
  await page.waitForTimeout(700);
  await clickStar(page);
  const panel = await panelOf(page), long = "A long letter. ".repeat(400);
  await panel.locator("#text").fill(long);
  await panel.locator("#add").setInputFiles([{ name: "é.txt", mimeType: "text/plain", buffer: Buffer.from("one") }, { name: "é.txt", mimeType: "text/plain", buffer: Buffer.from("two") }]);
  assert.deepEqual(await panel.locator("#files span").allInnerTexts(), ["é.txt", "é.txt"]);
  assert.ok((await panel.locator("#files li").nth(1).boundingBox()).height > 20);
  await panel.locator("#write .main").click();
  await panel.locator("#done").waitFor({ timeout: 30_000 });
  const password = await panel.locator("#password").innerText(), file = new Blob([Uint8Array.from(await page.evaluate(() => window.gotFile))]);
  const zip = join(dir, "all.zip");
  writeFileSync(zip, Buffer.from(await (await open(file, password)).arrayBuffer()));
  const { execFileSync } = await import("node:child_process");
  const read = (name) => execFileSync("python3", ["-I", "-c", "import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; sys.stdout.buffer.write(z.read(sys.argv[2]))", zip, name]).toString();
  assert.equal(read("message.txt"), long.trim());
  assert.equal(read("é.txt"), "one");
  assert.equal(read("é 2.txt"), "two");
  await page.close();
});

test("the first message is introduced once, on any site it works after a click, and nothing breaks", async () => {
  await one.store({ told: false });
  const page = await one.context.newPage();
  await page.goto("https://mail.google.com/");
  await page.waitForTimeout(900);
  await clickStar(page);
  await panelOf(page);
  assert.equal((await one.kept()).told, true);
  await page.close();
  assert.deepEqual(one.errors, []);
});

test("on any other mail site, the button of the toolbar opens a small window that fills the same mail", async () => {
  // A click on the button lends the page to the extension. The test cannot click there, so this copy may see that one site.
  const path = join(dir, "copy");
  cpSync(join(here, "../dist/chrome"), path, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(path, "manifest.json"), "utf8"));
  writeFileSync(join(path, "manifest.json"), JSON.stringify({ ...manifest, host_permissions: ["https://webmail.example.org/*"] }));
  const other = await launch(path);
  const page = await other.context.newPage();
  await page.goto("https://webmail.example.org/");
  const menu = await other.context.newPage();
  await menu.goto(`chrome-extension://${other.id}/people.html`);
  const ask = async (url) => {
    const waiting = other.context.waitForEvent("page");
    await menu.evaluate(async (url) => { const [tab] = await chrome.tabs.query(url ? { url } : { active: true, currentWindow: true }); chrome.runtime.sendMessage({ popup: { id: tab.id } }); }, url);
    const small = await waiting;
    await small.locator('body[data-screen="write"]').waitFor({ timeout: 15_000 });
    return small;
  };
  let small = await ask("https://webmail.example.org/*");
  assert.match(await small.locator("#who").innerText(), /nadia@example\.com/);
  await small.locator("#text").fill("from a window");
  await small.locator("#write .main").click();
  await small.locator("#done").waitFor({ timeout: 20_000 });
  const password = await small.locator("#password").innerText(), link = (await mail(page)).links.find((link) => link.includes("#note="));
  assert.equal(await (await open(await findNote(link), password)).text(), "from a window");
  await small.close();

  // Without any mail to fill, the message is copied by hand.
  small = await ask("");
  await small.locator("#text").fill("for a chat");
  await small.locator("#write .main").click();
  await small.locator("#copy-mail").click({ timeout: 20_000 });
  await small.locator("#copy-mail", { hasText: "Copied" }).waitFor();
  assert.deepEqual(other.errors, []);
  await other.done();
});

test("the guide: a practice mail is locked, sent to nobody, and opened", async () => {
  const page = await one.context.newPage();
  await page.goto(`chrome-extension://${one.id}/welcome.html`);
  await page.locator("#start").click();
  await page.locator("#star").click();
  const panel = await panelOf(page);
  await panel.locator("#write .main").click();
  await panel.locator("#done").waitFor({ timeout: 20_000 });
  await panel.locator("#finish").evaluate((button) => setTimeout(() => button.click(), 20));
  assert.match(await page.locator("#letter").innerText(), /locked/);
  await page.locator("#see").click();
  await page.locator("#fill").click();
  await page.locator("#plain", { hasText: "4271" }).waitFor({ timeout: 20_000 });
  await page.locator("#on").click();
  await page.locator(".mails").waitFor();
  assert.equal((await one.kept()).people, undefined);
  await page.close();
});

test("the pages of the extension cannot reach any server", async () => {
  const page = await one.context.newPage();
  await page.goto(`chrome-extension://${one.id}/panel.html#open=`);
  assert.equal(await page.evaluate(() => fetch("https://taha-mesbahi.github.io/").then(() => "sent", () => "refused")), "refused");
  await page.close();
});
