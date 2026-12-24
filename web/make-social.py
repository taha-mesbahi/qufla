#!/usr/bin/env python3
"""Draws the picture that shows when a page is shared, one per language, in src/social. Needs `pip install playwright` and node."""
import json
import pathlib
import subprocess

from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
star = subprocess.run(["node", "-e", "import('./src/star.mjs').then(({star}) => console.log(star(100, 0, 'ink')))"], cwd=here, capture_output=True, text=True, check=True).stdout
(here / "src/social").mkdir(exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1200, "height": 630})
    for file in sorted((here / "src/i18n").glob("*.json")):
        code, t = file.stem, json.loads(file.read_text())
        style = f"""@font-face {{ font-family: Readex; src: url(../app/ui/fonts/readex-pro.woff2); font-weight: 160 700; }}
@font-face {{ font-family: Readex; src: url(../app/ui/fonts/readex-pro-arabic.woff2); font-weight: 160 700; unicode-range: U+0600-06FF; }}
body {{ margin: 0; width: 1200px; height: 630px; display: grid; grid-template-columns: 660px 1fr; align-items: center; padding: 0 70px; box-sizing: border-box; font-family: Readex, 'Noto Sans CJK {'JP' if code == 'ja' else 'SC'}', sans-serif; color: #292929;
background: radial-gradient(50% 70% at {'22%' if code == 'ar' else '78%'} 50%, #8fe9b1, #dcf8e6 60%, #f7f8f7); }}
h1 {{ font-size: {76 if code in ('de', 'pt', 'ja') else 88}px; line-height: {1.3 if code == 'ar' else 1.06}; margin: 0 0 26px; font-weight: 600; letter-spacing: {'0' if code in ('ar', 'zh', 'ja') else '-.022em'}; text-wrap: balance; }}
p {{ margin: 0; font-size: 31px; line-height: 1.4; }} b {{ font-weight: 600; }} svg {{ width: 400px; justify-self: center; filter: drop-shadow(0 26px 30px #0c4a2650); }}"""
        html = f"""<!doctype html><html lang="{code}" dir="{'rtl' if code == 'ar' else 'ltr'}"><style>{style}</style><div><h1>{t['hero']['h1']}</h1><p><b>Qufla</b></p><p>Mac, Windows, Linux</p></div>
<svg viewBox="-110 -110 220 220">{star}<path fill="#3fdc7c" d="M-13.3 4A30 30 0 1 1 13.3 4L24 41Q26 48 19 48H-19Q-26 48 -24 41Z"/></svg></html>"""
        draft = here / f".social-{code}.html"
        draft.write_text(html)
        page.goto(draft.as_uri())
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(300)
        page.screenshot(path=here / f"src/social/{code}.jpg", type="jpeg", quality=86)
        draft.unlink()
    browser.close()
