"""Renders the toolbar icons (16/32/48/128) on light and dark toolbars, the header mark and the frog
at its page size, to OUTPUT_FOLDER/icons.png. For before/after design reviews (step 24).

    python icon_screens.py OUTPUT_FOLDER [ASSETS_FOLDER]

ASSETS_FOLDER defaults to the repo's assets/ (pass an older copy to render the icons before a change).
"""
import pathlib
import sys

from common import make_driver

ROOT = pathlib.Path(__file__).resolve().parents[2]
ASSETS = ROOT / "assets"


def page(assets):
    rows = []
    for name, bar, text in (("Light toolbar", "#f1f3f4", "#202124"), ("Dark toolbar", "#292a2d", "#e8eaed")):
        cells = "".join(
            f'<div class="cell"><img src="{(assets / f"icon-{n}.png").as_uri()}" width="{n}" height="{n}"><span>{n}px</span></div>'
            for n in (16, 32, 48, 128))
        # The toolbar shows the 16px icon at 1x and the 32px icon at 2x, both drawn 16 CSS px wide.
        bar_icons = (f'<img src="{(assets / "icon-16.png").as_uri()}" width="16" height="16">'
                     f'<img src="{(assets / "icon-32.png").as_uri()}" width="16" height="16">')
        rows.append(f'<section style="background:{bar};color:{text}"><b>{name}</b>'
                    f'<div class="bar">{bar_icons}<span>toolbar size (16px from icon-16 and icon-32)</span></div>'
                    f'<div class="cells">{cells}</div></section>')
    frog = (assets / "frog.svg").as_uri()
    frogs = "".join(f'<div class="cell" style="background:{bg};color:{fg}"><img src="{frog}" width="46" height="46"><span>frog, 46px</span></div>'
                    for bg, fg in (("#ffffff", "#333"), ("#141a16", "#ddd")))
    return ("<!doctype html><html><body style='margin:0;font:13px system-ui'><style>"
            "section{padding:12px 16px}.bar{display:flex;gap:10px;align-items:center;margin:8px 0}"
            ".cells{display:flex;gap:24px;align-items:flex-end}.cell{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px}"
            "</style>" + "".join(rows) + f"<section style='display:flex;gap:12px'>{frogs}</section></body></html>")


def main():
    out = pathlib.Path(sys.argv[1]).resolve()
    assets = pathlib.Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else ASSETS
    out.mkdir(parents=True, exist_ok=True)
    html = out / "icons.html"
    html.write_text(page(assets), encoding="utf-8")
    d = make_driver(760, 760)
    try:
        d.get(html.as_uri())
        d.save_screenshot(str(out / "icons.png"))
    finally:
        d.quit()
    html.unlink()
    print("saved", out / "icons.png")


if __name__ == "__main__":
    main()
