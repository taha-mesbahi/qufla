import { checkWords, lock, parse } from "./lock.js";

const $ = (query) => document.querySelector(query);
let owner, busy = false;

async function read() {
  owner = parse(location.hash);
  const mode = owner ? "lock" : "home";
  document.body.dataset.mode = mode;
  $("#broken").hidden = !location.hash || !!owner;
  if (!owner) return seal.look("shut");
  seal.look("idle");
  $("#words").replaceChildren(...(await checkWords(owner)).map((word) => Object.assign(document.createElement("li"), { textContent: word })));
}

async function take(file) {
  if (busy || !owner || !file) return;
  busy = true;
  document.body.dataset.state = "work";
  $("#state").textContent = `Locking ${file.name}`;
  seal.begin(false);
  try {
    const begin = performance.now();
    const locked = await lock(file, owner, (part) => seal.progress(Math.min(0.99, part)));
    await seal.end();
    const save = $("#save");
    save.href = URL.createObjectURL(locked);
    save.download = `${file.name}.age`;
    $("#state").textContent = `${file.name}.age is ready. Only the owner of this lock can open it.`;
    document.body.dataset.state = "done";
    console.info(`${file.size} bytes in ${Math.round(performance.now() - begin)} ms`);
  } catch (error) {
    seal.look("idle");
    seal.refuse();
    document.body.dataset.state = "";
    $("#state").textContent = file.size && error.name === "NotReadableError" ? "This is a folder, or the file moved. Zip the folder first." : `The file could not be locked: ${error.message}`;
  }
  busy = false;
}

$("#choose").onclick = () => $("#file").click();
$("#file").onchange = (event) => take(event.target.files[0]);
$("#more").onclick = () => { URL.revokeObjectURL($("#save").href); document.body.dataset.state = ""; $("#state").textContent = ""; $("#file").value = ""; seal.look("idle"); };
for (const type of ["dragenter", "dragover"]) addEventListener(type, (event) => { event.preventDefault(); if (owner && !busy) seal.look("over"); });
addEventListener("dragleave", (event) => { if (!event.relatedTarget && owner && !busy) seal.look("idle"); });
addEventListener("drop", (event) => { event.preventDefault(); take(event.dataTransfer.files[0]); });
addEventListener("hashchange", read);
read();
