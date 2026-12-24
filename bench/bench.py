#!/usr/bin/env python3
"""Times Qufla against other tools on the same file, from file to file, and checks that each result is identical.

    python3 bench/bench.py FOLDER [SIZE_IN_MIB]

FOLDER should be in memory (/dev/shm on Linux), otherwise you measure the disk.
Tools are looked up in PATH: qufla, age, rage, gpg, 7z. Missing ones are skipped.
"""
import filecmp
import json
import os
import shutil
import subprocess
import sys
import time

folder = os.path.join(sys.argv[1], "qufla-bench")
size = int(sys.argv[2]) if len(sys.argv) > 2 else 1024
RUNS = 5
PASSWORD = "seven-quiet-otters-paint-the-harbour"
os.makedirs(folder)
at = lambda name: os.path.join(folder, name)


def run(command, creates):
    """Best of RUNS: seconds and peak memory. The file it creates is removed before each run."""
    best, memory = None, 0
    for _ in range(RUNS):
        if os.path.exists(at(creates)):
            os.remove(at(creates))
        begin = time.perf_counter()
        child = subprocess.Popen([c.replace("@", folder + "/") for c in command], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        error = child.communicate()[1]
        seconds = time.perf_counter() - begin
        if child.returncode:
            sys.exit(f"{command[0]} failed: {error.decode()[-300:]}")
        best = min(best or seconds, seconds)
    # One more run, untimed, to read the peak memory that the system noted for the process.
    if os.path.exists("/proc/self/status"):
        os.remove(at(creates))
        child = subprocess.Popen([c.replace("@", folder + "/") for c in command], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        while child.poll() is None:
            with open(f"/proc/{child.pid}/status") as status:
                memory = max([memory] + [int(line.split()[1]) / 1024 for line in status if line.startswith("VmHWM")])
            time.sleep(0.002)
    return best, round(memory)


# name, lock command, file it makes, open command, file it makes
TOOLS = [
    ("qufla, with a lock", "qufla", ["qufla", "lock", "@a.bin", "--to", "@key.txt"], "a.bin.age", ["qufla", "open", "@a.bin.age", "--key", "@key.txt"], "a.bin"),
    ("age, with a lock", "age", ["age", "-R", "@lock.txt", "-o", "@b.age", "@a.bin"], "b.age", ["age", "-d", "-i", "@key.txt", "-o", "@b.out", "@b.age"], "b.out"),
    ("rage, with a lock", "rage", ["rage", "-R", "@old-lock.txt", "-o", "@c.age", "@a.bin"], "c.age", ["rage", "-d", "-i", "@old-key.txt", "-o", "@c.out", "@c.age"], "c.out"),
    ("qufla, with a password", "qufla", ["qufla", "lock", "@a.bin", "--password-file", "@password.txt"], "a.bin.age", ["qufla", "open", "@a.bin.age", "--password-file", "@password.txt"], "a.bin"),
    ("gpg, with a password", "gpg", ["gpg", "--batch", "--yes", "--pinentry-mode", "loopback", "--passphrase-file", "@password.txt", "--compress-algo", "none", "-o", "@d.gpg", "-c", "@a.bin"], "d.gpg", ["gpg", "--batch", "--yes", "--pinentry-mode", "loopback", "--passphrase-file", "@password.txt", "-o", "@d.out", "-d", "@d.gpg"], "d.out"),
    ("7-Zip, with a password", "7z", ["7z", "a", "-mx0", "-mhe=on", f"-p{PASSWORD}", "@e.7z", "@a.bin"], "e.7z", ["7z", "x", "-y", f"-p{PASSWORD}", "-o@out", "@e.7z"], "out/a.bin"),
]

try:
    with open(at("original.bin"), "wb") as out:
        for _ in range(size):
            out.write(os.urandom(1 << 20))
    with open(at("password.txt"), "w") as out:
        out.write(PASSWORD)
    subprocess.run(["qufla", "key", "--key", at("key.txt")], check=True, capture_output=True)
    with open(at("lock.txt"), "w") as out:
        out.write(open(at("key.txt")).readline().removeprefix("# lock: "))
    if shutil.which("rage"):
        subprocess.run(["rage-keygen", "-o", at("old-key.txt")], check=True, capture_output=True)
        with open(at("old-lock.txt"), "w") as out:
            out.write(next(l for l in open(at("old-key.txt")) if "public key" in l).split()[-1] + "\n")
    results = []
    print(f"{size} MiB of random data, best of {RUNS}, {os.cpu_count()} cores\n")
    print(f"{'':26}{'lock':>8}{'GB/s':>7}{'open':>9}{'GB/s':>7}{'memory':>10}")
    for name, tool, lock, locked, unlock, opened in TOOLS:
        if not shutil.which(tool):
            continue
        os.link(at("original.bin"), at("a.bin"))
        down = run(lock, locked)
        if opened == "a.bin":
            os.remove(at("a.bin"))
        up = run(unlock, opened)
        assert filecmp.cmp(at(opened), at("original.bin"), shallow=False), f"{name}: the content changed"
        for file in {"a.bin", locked, opened}:
            if os.path.exists(at(file)):
                os.remove(at(file))
        speed = lambda seconds: size * 1048576 / 1e9 / seconds
        results.append({"tool": name, "lock_s": round(down[0], 3), "open_s": round(up[0], 3), "memory_mb": max(down[1], up[1])})
        print(f"{name:26}{down[0]:7.2f}s{speed(down[0]):7.2f}{up[0]:8.2f}s{speed(up[0]):7.2f}{f'{max(down[1], up[1])} MB' if down[1] else '':>10}")
    json.dump({"mib": size, "cores": os.cpu_count(), "results": results}, open("bench-results.json", "w"), indent=1)
finally:
    shutil.rmtree(folder)
