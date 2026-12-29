// Makes a zip that is the same, to the last bit, for everyone who builds the same code. That is how anyone can check a download.
import { execFileSync } from "node:child_process";
import { chmodSync, readdirSync, statSync, utimesSync } from "node:fs";
import { join } from "node:path";

const DAY = new Date("2020-01-01T00:00:00Z");
export function pack(folder, zip) {
  const all = readdirSync(folder, { recursive: true }).map((name) => name.replaceAll("\\", "/")).filter((name) => statSync(join(folder, name)).isFile()).sort();
  for (const name of all) { chmodSync(join(folder, name), 0o644); utimesSync(join(folder, name), DAY, DAY); }
  execFileSync("zip", ["-qX", "-9", zip, ...all], { cwd: folder, env: { ...process.env, TZ: "UTC", ZIPOPT: "" } });
}
