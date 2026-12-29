// Puts the extension, the reading page for companies and the list of their parts in dist/download, with a sum for each file. Run it after build.mjs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pack } from "../mail/pack.mjs";

const here = import.meta.dirname, out = join(here, "dist/download"), mail = join(here, "../mail");
mkdirSync(out, { recursive: true });
execFileSync(process.execPath, ["build.mjs"], { cwd: mail, stdio: "inherit" });
execFileSync(process.execPath, ["reader.mjs"], { cwd: here, stdio: "inherit" });
for (const name of ["qufla-mail-chrome.zip", "qufla-mail-firefox.zip"]) cpSync(join(mail, "dist", name), join(out, name));
pack(join(here, "dist-reader"), join(out, "qufla-reader.zip"));
// What is inside, in the CycloneDX format that security teams ask for.
writeFileSync(join(out, "qufla-mail.cdx.json"), execFileSync("npm", ["sbom", "--sbom-format", "cyclonedx", "--sbom-type", "application", "--omit", "dev"], { cwd: mail }));
writeFileSync(join(out, "SHA256SUMS.txt"), readdirSync(out).filter((name) => name !== "SHA256SUMS.txt").sort().map((name) => `${createHash("sha256").update(readFileSync(join(out, name))).digest("hex")}  ${name}\n`).join(""));
console.log(readFileSync(join(out, "SHA256SUMS.txt"), "utf8"));
