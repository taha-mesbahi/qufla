#!/bin/sh
# Renders assets/icon.svg to every size the apps need. Needs Chromium through Playwright, and `pip install icnsutil pillow`.
set -e
cd "$(dirname "$0")"
python3 make-icon.py icon.svg
python3 make-icon.py icon-small.svg --small
python3 - <<'PY'
import base64, io
import icnsutil
from PIL import Image
from playwright.sync_api import sync_playwright

def render(page, name, size):
    svg = base64.b64encode(open(name, "rb").read()).decode()
    page.set_viewport_size({"width": size, "height": size})
    page.set_content(f"<style>body{{margin:0}}img{{display:block}}</style><img width={size} height={size} src='data:image/svg+xml;base64,{svg}'>")
    return page.screenshot(omit_background=True)

with sync_playwright() as p:
    page = p.chromium.launch().new_page()
    png = {size: render(page, "icon-small.svg" if size <= 32 else "icon.svg", size) for size in (16, 32, 48, 64, 128, 256, 512, 1024)}
out = "../app/icons/"
for name, size in (("32x32", 32), ("128x128", 128), ("128x128@2x", 256), ("icon", 512)):
    open(f"{out}{name}.png", "wb").write(png[size])
open("../app/ui/icon.png", "wb").write(png[256])
icns = icnsutil.IcnsFile()
for key, size in (("icp4", 16), ("ic11", 32), ("icp5", 32), ("ic12", 64), ("ic07", 128), ("ic13", 256), ("ic08", 256), ("ic14", 512), ("ic09", 512), ("ic10", 1024)):
    icns.add_media(key, data=png[size])
icns.write(out + "icon.icns")
images = [Image.open(io.BytesIO(png[size])) for size in (256, 128, 64, 48, 32, 16)]
images[0].save(out + "icon.ico", append_images=images[1:], sizes=[i.size for i in images])
PY
