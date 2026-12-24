#!/usr/bin/env python3
"""Draws the animated banner of the README, and the still picture for social networks. Needs `pip install fonttools brotli`."""
import importlib.util
import math
import os

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("icon", os.path.join(here, "make-icon.py"))
icon = importlib.util.module_from_spec(spec)
spec.loader.exec_module(icon)

fonts = {}


def text(words, x, y, size, weight, fill, anchor="start"):
    """Text as outlines: GitHub shows images without their fonts."""
    if weight not in fonts:
        fonts[weight] = instantiateVariableFont(TTFont(os.path.join(here, "../app/ui/fonts/readex-pro.woff2")), {"wght": weight})
    font = fonts[weight]
    glyphs, names, scale = font.getGlyphSet(), font.getBestCmap(), size / font["head"].unitsPerEm
    out, at = [], 0
    for letter in words:
        name = names[ord(letter)]
        pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.0f}")
        glyphs[name].draw(pen)
        if pen.getCommands():
            out.append(f'<path transform="translate({at:.0f} 0)" d="{pen.getCommands()}"/>')
        at += glyphs[name].width
    left = {"start": x, "middle": x - at * scale / 2}[anchor]
    return f'<g transform="translate({left:.1f} {y}) scale({scale:.4f} {-scale:.4f})" fill="{fill}">{"".join(out)}</g>'


LOOP = 7.0
R = 150
MINT, GREEN, INK = ((222, 249, 231), (164, 231, 190)), ((112, 235, 158), (40, 190, 100)), ((78, 82, 79), (22, 24, 23))


def facets(k, hole, tones, name):
    out = []
    for side, d in zip((-1, 1), icon.halves(R, k, hole)):
        t = (math.cos(math.radians(45 * k + side * 60 + 40)) + 1) / 2
        color = "#" + "".join(f"{round(b + (a - b) * t):02x}" for a, b in zip(*tones))
        out.append(f'<path d="{d}" fill="{color}" stroke="{color}"/>')
    return f'<g class="{name}">{"".join(out)}</g>'


def at(seconds):
    return f"{seconds / LOOP * 100:.2f}%"


def seal():
    css, body = [], []
    for k in range(8):
        x, y = icon.point(26, 45 * k)
        apart = f"transform:translate({x:.1f}px,{y:.1f}px) rotate(8deg)"
        back = f"transform:translate({x * -.12:.1f}px,{y * -.12:.1f}px)"
        begin = 1.0 + k * 0.17
        css.append(
            f"@keyframes p{k}{{0%,{at(begin)}{{{apart};animation-timing-function:cubic-bezier(.5,0,.9,.5)}}{at(begin + .16)}{{{back}}}{at(begin + .3)},{at(5.9)}{{transform:none;animation-timing-function:cubic-bezier(.3,1.6,.5,1)}}{at(6.45)},100%{{{apart}}}}}"
            f"@keyframes g{k}{{0%,{at(begin + .06)}{{opacity:0}}{at(begin + .2)},{at(5.9)}{{opacity:1}}{at(6.4)},100%{{opacity:0}}}}"
            f".p{k}{{animation-name:p{k}}}.g{k}{{animation-name:g{k}}}"
        )
        body.append(f'<g class="a p{k}">{facets(k, .34, MINT, "")}{facets(k, .34, GREEN, f"a g{k}")}{facets(k, 0, INK, "a ink")}</g>')
    shut = 1.0 + 8 * 0.17 + 0.2
    css.append(
        f"@keyframes ink{{0%,{at(shut)}{{opacity:0}}{at(shut + .22)},{at(5.6)}{{opacity:1}}{at(5.95)},100%{{opacity:0}}}}"
        f"@keyframes turn{{0%{{transform:rotate(-45deg)}}{at(.9)},{at(shut)}{{transform:none;animation-timing-function:cubic-bezier(.3,1.7,.5,1)}}{at(shut + .5)},100%{{transform:rotate(45deg)}}}}"
        f"@keyframes key{{0%,{at(shut + .08)}{{transform:scale(0);animation-timing-function:cubic-bezier(.3,2.2,.5,1)}}{at(shut + .5)},{at(5.55)}{{transform:none}}{at(5.8)},100%{{transform:scale(0)}}}}"
        f"@keyframes ring{{0%,{at(shut)}{{transform:scale(.8);opacity:0;stroke-width:16}}{at(shut + .02)}{{opacity:.7}}{at(shut + .8)},100%{{transform:scale(2.05);opacity:0;stroke-width:0}}}}"
        f"@keyframes bit{{0%,{at(shut)}{{transform:translateY(-120px);opacity:0}}{at(shut + .03)}{{opacity:1}}{at(shut + .75)},100%{{transform:translateY(-265px) scale(.3);opacity:0}}}}"
        ".ink{animation-name:ink}.turn{animation-name:turn}.key{animation-name:key}.ring{animation-name:ring}.bit{animation-name:bit}"
    )
    bits = "".join(f'<g transform="rotate({n * 22.5 + 7})"><rect class="a bit" x="-4" y="-4" width="8" height="8" fill="#30cc6c"/></g>' for n in range(16))
    papers = []
    for n, (x, y, tilt) in enumerate(((-330, -90, -14), (-340, 70, 9), (-300, 0, -4))):
        go = 0.1 + n * 0.16
        css.append(f"@keyframes f{n}{{0%,{at(go)}{{transform:translate({x}px,{y}px) rotate({tilt}deg);opacity:0;animation-timing-function:cubic-bezier(.5,0,.8,.4)}}{at(go + .12)}{{opacity:1}}{at(go + .62)},100%{{transform:scale(.12) rotate(90deg);opacity:0}}}}.f{n}{{animation-name:f{n}}}")
        papers.append(f'<g class="a f{n}"><rect x="-34" y="-44" width="68" height="88" rx="10" fill="#fff" stroke="#cfd8d1" stroke-width="2"/><path d="M-20 -22H20M-20 -6H20M-20 10H6" stroke="#b4efca" stroke-width="7" stroke-linecap="round"/></g>')
    style = f".a{{animation:{LOOP}s linear infinite}}" + "".join(css) + "@media(prefers-reduced-motion:reduce){.a{animation:none}.bit,.ring,.f0,.f1,.f2{opacity:0}}"
    return style, f'<circle class="a ring" r="{R * .8}" fill="none" stroke="#30cc6c"/><g class="a turn" filter="url(#lift)">{"".join(body)}</g>{bits}<g class="a key" fill="#3fdc7c">{icon.keyhole(38)}</g>{"".join(papers)}'


DEFS = """<defs><radialGradient id="sky" cx=".26" cy=".1" r="1"><stop offset="0" stop-color="#c4f6d7"/><stop offset=".5" stop-color="#ecfbf1"/><stop offset="1" stop-color="#f7f8f7"/></radialGradient>
<filter id="lift" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#0c4a26" flood-opacity=".28"/></filter></defs>"""

style, star = seal()
hero = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 460" role="img" aria-label="Qufla. Lock files for anyone.">
<style>{style}</style>{DEFS}
<rect width="1280" height="460" rx="36" fill="url(#sky)"/>
<g transform="translate(350 230)">{star}</g>
{text("Qufla", 640, 220, 128, 640, "#292929")}
{text("Lock files for anyone.", 646, 288, 42, 420, "#292929")}
{text("Free and open. For Mac, Windows and Linux.", 647, 340, 24, 360, "#5d645f")}
</svg>"""
with open(os.path.join(here, "hero.svg"), "w") as out:
    out.write(hero)

big = icon.star(210, (78, 82, 79), (22, 24, 23))
social = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640">{DEFS}
<rect width="1280" height="640" fill="url(#sky)"/>
<g transform="translate(330 320)"><g filter="url(#lift)">{big}</g><g fill="#3fdc7c">{icon.keyhole(52)}</g></g>
{text("Qufla", 610, 300, 160, 640, "#292929")}
{text("Lock files for anyone.", 618, 384, 50, 420, "#292929")}
{text("Fast, post-quantum, in an open format.", 619, 442, 29, 360, "#5d645f")}
</svg>"""
with open(os.path.join(here, "social.svg"), "w") as out:
    out.write(social)


def button(name, words, wide, fill, edge, ink):
    """Two links of the README, drawn like the buttons of the app. They read well on a light and on a dark page."""
    with open(os.path.join(here, name), "w") as out:
        out.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {wide} 60" width="{wide}" height="60" role="img" aria-label="{words}"><title>{words}</title>'
                  f'<rect x="1.5" y="1.5" width="{wide - 3}" height="57" rx="28.5" fill="{fill}" stroke="{edge}" stroke-width="3"/>{text(words, wide / 2, 37.5, 21, 500, ink, "middle")}</svg>\n')


button("button-website.svg", "Open the website", 236, "#3fdc7c", "#3fdc7c", "#0b2716")
button("button-download.svg", "Download the app", 240, "#262826", "#6d766f", "#ffffff")
