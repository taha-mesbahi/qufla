// Puts several files into one, without making them smaller: the result is encrypted right after, and most attachments are compressed already.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(bytes) {
  let crc = ~0;
  for (const byte of bytes) crc = TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

/** Two files with the same name must not hide each other. */
function names(files) {
  const taken = new Set();
  return files.map(({ name }) => {
    const [, stem, end] = name.replace(/[\\/]/g, "_").match(/^(.+?)(\.[^.]*)?$/) ?? [, "file", ""];
    let free = `${stem}${end ?? ""}`;
    for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${stem} ${n}${end ?? ""}`;
    taken.add(free.toLowerCase());
    return free;
  });
}

export async function zip(files) {
  const parts = [], list = [], free = names(files);
  let at = 0;
  for (const [i, file] of files.entries()) {
    const bytes = new Uint8Array(await file.arrayBuffer()), name = new TextEncoder().encode(free[i]);
    const day = new Date(file.lastModified || Date.now()), year = Math.max(1980, day.getFullYear());
    // Version 2.0, names in UTF-8, stored as is, then the time, the date, the sum and the two sizes.
    const facts = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0x0800], [4, 0], [6, (day.getHours() << 11) | (day.getMinutes() << 5) | (day.getSeconds() >> 1)], [8, ((year - 1980) << 9) | ((day.getMonth() + 1) << 5) | day.getDate()], [22, name.length], [24, 0]].forEach(([to, value]) => facts.setUint16(to, value, true));
    facts.setUint32(10, crc32(bytes), true);
    facts.setUint32(14, bytes.length, true);
    facts.setUint32(18, bytes.length, true);
    parts.push(Uint8Array.of(0x50, 0x4b, 3, 4), facts, name, bytes);
    const rest = new DataView(new ArrayBuffer(14));
    rest.setUint32(10, at, true);
    list.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), facts, rest, name);
    at += 30 + name.length + bytes.length;
  }
  const size = list.reduce((sum, part) => sum + part.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  return new Blob([...parts, ...list, end], { type: "application/zip" });
}
