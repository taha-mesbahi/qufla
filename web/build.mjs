// Puts the page together in dist/. The seal, the colors and the font are those of the app.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const ui = "../app/ui/";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
await build({ entryPoints: ["src/page.js"], bundle: true, minify: true, format: "iife", target: "es2022", outfile: "dist/page.js", loader: { ".txt": "text" }, legalComments: "linked" });
writeFileSync("dist/style.css", readFileSync(`${ui}style.css`, "utf8") + readFileSync("src/page.css", "utf8"));
cpSync("src/index.html", "dist/index.html");
cpSync("../assets/social.png", "dist/social.png");
for (const file of ["seal.js", "icon.png", "check.svg", "fonts"]) cpSync(ui + file, `dist/${file}`, { recursive: true });
