#!/usr/bin/env python3
"""Draws the race of the README from bench/results.json. Each bar grows during the time that was really measured."""
import importlib.util
import json
import os

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("hero", os.path.join(here, "make-hero.py"))
hero = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hero)
text = hero.text

data = json.load(open(os.path.join(here, "../bench/results.json")))
rows = {r["tool"]: r["lock_s"] for r in data["results"]}
groups = [("With someone’s lock", ["qufla, with a lock", "age, with a lock", "rage, with a lock"]), ("With a password", ["qufla, with a password", "gpg, with a password", "7-Zip, with a password"])]
names = {"qufla": "Qufla", "age": "age 1.4", "rage": "rage 0.13", "gpg": "GnuPG", "7-Zip": "7-Zip"}
LOOP, LEFT, WIDE = 6.0, 210, 850
slowest = max(rows.values())
css, body, y = [], [], 128
for title, tools in groups:
    body.append(text(title, 56, y, 23, 520, "#292929"))
    y += 22
    for tool in tools:
        n, seconds = len(css), rows[tool]
        length = WIDE * seconds / slowest
        mine = tool.startswith("qufla")
        end = (0.4 + seconds) / LOOP * 100
        css.append(f"@keyframes b{n}{{0%,{0.4 / LOOP * 100:.2f}%{{transform:scaleX(0)}}{end:.2f}%,100%{{transform:none}}}}@keyframes t{n}{{0%,{end:.2f}%{{opacity:0}}{end + 1:.2f}%,100%{{opacity:1}}}}.b{n}{{animation-name:b{n}}}.t{n}{{animation-name:t{n}}}")
        body.append(text(names[tool.split(",")[0]], 56, y + 25, 21, 560 if mine else 380, "#292929" if mine else "#5d645f"))
        body.append(f'<rect class="a b{n}" x="{LEFT}" y="{y}" width="{length:.1f}" height="34" rx="9" fill="{"#30cc6c" if mine else "#cdd6cf"}" style="transform-origin:{LEFT}px 0"/>')
        body.append(f'<g class="a t{n}">{text(f"{seconds:.2f} s", LEFT + length + 14, y + 25, 21, 560 if mine else 380, "#292929")}</g>')
        y += 46
    y += 42
svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 {y}" role="img" aria-label="Seconds to lock 1 GiB: {", ".join(f"{t} {s:.2f}" for t, s in rows.items())}">
<style>.a{{animation:{LOOP}s linear infinite}}{"".join(css)}@media(prefers-reduced-motion:reduce){{.a{{animation:none}}}}</style>{hero.DEFS}
<rect width="1280" height="{y}" rx="36" fill="url(#sky)"/>
{text("Time to lock 1 GB", 56, 66, 34, 620, "#292929")}
{"".join(body)}
</svg>"""
open(os.path.join(here, "speed.svg"), "w").write(svg)
