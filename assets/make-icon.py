#!/usr/bin/env python3
"""Draws the Qufla seal: an eight-pointed star, the "khatam" of Arabic geometry, whose name means seal. Eight pieces close around a keyhole."""
import math
import sys


def point(r, degrees):
    a = math.radians(degrees)
    return r * math.sin(a), -r * math.cos(a)


NOTCH = math.cos(math.radians(45)) / math.cos(math.radians(22.5))  # where the two squares of the star cross


def path(points):
    return "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in points) + "Z"


def halves(R, k, hole=0.0):
    """The two facets of piece k, cut by an octagonal hole."""
    a = 45 * k
    left = [point(hole * R, a - 22.5), point(NOTCH * R, a - 22.5), point(R, a), point(hole * R * math.cos(math.radians(22.5)), a)]
    right = [point(hole * R, a + 22.5), point(NOTCH * R, a + 22.5), point(R, a), point(hole * R * math.cos(math.radians(22.5)), a)]
    return path(left), path(right)


def keyhole(size):
    """One outline: a circle on a foot with soft corners."""
    r, foot, h, c = size, size * 0.84, size * 1.62, size * 0.2
    x, y = r * math.sin(math.radians(26)), r * math.cos(math.radians(26))
    top = -size * 0.5
    return (f'<path d="M{-x:.1f} {top + y:.1f}A{r:.1f} {r:.1f} 0 1 1 {x:.1f} {top + y:.1f}'
            f'L{foot - c * .35:.1f} {h - c:.1f}Q{foot:.1f} {h:.1f} {foot - c:.1f} {h:.1f}H{-foot + c:.1f}Q{-foot:.1f} {h:.1f} {-foot + c * .35:.1f} {h - c:.1f}Z"/>')


def star(R, light, dark, hole=0.0):
    # Light comes from the top left: a facet that faces it is lighter.
    outline = path([point(R if n % 2 == 0 else NOTCH * R, 22.5 * n) for n in range(16)])
    base = "#" + "".join(f"{(a + b) // 2:02x}" for a, b in zip(dark, light))
    out = [f'<path d="{outline}" fill="{base}" stroke="{base}" stroke-width="{R * .035:.1f}" stroke-linejoin="round"/>']
    for k in range(8):
        for side, d in zip((-1, 1), halves(R, k, hole)):
            facing = math.cos(math.radians(45 * k + side * 60 + 40))
            t = (facing + 1) / 2
            color = "#" + "".join(f"{round(a + (b - a) * t):02x}" for a, b in zip(dark, light))
            out.append(f'<path d="{d}" fill="{color}" stroke="{color}" stroke-width="{0.5 if side else 1}"/>')
    return "".join(out)


def icon(small=False):
    R = 322 if not small else 368
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs>
<linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eafbf0"/><stop offset=".5" stop-color="#b4efca"/><stop offset="1" stop-color="#58d88a"/></linearGradient>
<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="-14" cy="-60" r="190"><stop offset="0" stop-color="#e4ffee"/><stop offset=".45" stop-color="#5fe894"/><stop offset="1" stop-color="#22b961"/></radialGradient>
<filter id="drop" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#0c3d20" flood-opacity=".28"/></filter>
<filter id="lift" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="22" stdDeviation="22" flood-color="#0c4a26" flood-opacity=".42"/></filter>
</defs>
<rect x="100" y="100" width="824" height="824" rx="186" fill="url(#tile)" filter="url(#drop)"/>
<rect x="103" y="103" width="818" height="818" rx="183" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="6"/>
<g transform="translate(512 512)"><g filter="url(#lift)">{star(R, (78, 82, 79), (22, 24, 23))}</g>
<g fill="url(#glow)">{keyhole(72 if not small else 98)}</g></g></svg>"""


if __name__ == "__main__":
    open(sys.argv[1], "w").write(icon(small="--small" in sys.argv))
