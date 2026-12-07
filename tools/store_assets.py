"""Make the Chrome Web Store and Edge Add-ons images in store-assets/ from the built-in demo page.

    uv run --with selenium --with pillow --with pywin32 python tools/store_assets.py

Loads Frogbot (this repo, unpacked) in Chrome for Testing, opens its demo page (a made-up
earnings release from the fictional Lilypad Holdings, so no third-party content) and writes:

- screenshot-1-hop.png       1280x800  the frog mid-hop, figures highlighted behind it
- screenshot-2-card.png      1280x800  the card with its figures and summary (light)
- screenshot-3-expanded.png  1280x800  the expanded view: every figure on the page, by section
- screenshot-4-excel.png     1280x800  the card's Excel export open in Microsoft Excel (Windows
                                       with Excel only; skipped otherwise)
- screenshot-5-card-dark.png 1280x800  the card in dark mode
- small-tile-440x280.png     440x280   small promo tile (both stores)
- marquee-1400x560.png       1400x560  marquee / large promo tile (both stores)
- logo-300.png               300x300   Edge Add-ons extension logo

Pages are captured at twice the size and scaled down, so text stays sharp. Screenshots and
tiles are saved without transparency (full bleed). The store icon is assets/icon-128.png, which
ships in the package (tools/build_icons.py draws it at the size the store asks for).
"""

import base64
import io
import json
import os
import pathlib
import shutil
import sys
import tempfile
import time
import urllib.request

os.environ.setdefault("SE_FORCE_BROWSER_DOWNLOAD", "true")  # Chrome for Testing: it loads unpacked extensions
os.environ.setdefault("SE_AVOID_STATS", "true")

from PIL import Image
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "store-assets"
CARD = "document.querySelector('.frogbot-card-host').shadowRoot"
SCALE = 2


def make_driver(profile, downloads):
    o = Options()
    o.add_argument("--headless=new")
    o.add_argument("--hide-scrollbars")
    o.add_argument("--window-size=1280,800")
    o.add_argument(f"--user-data-dir={profile}")
    o.add_argument(f"--load-extension={ROOT}")
    o.add_argument(f"--disable-extensions-except={ROOT}")
    o.add_experimental_option("excludeSwitches", ["disable-extensions"])
    d = webdriver.Chrome(options=o)
    d.execute_cdp_cmd("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(downloads)})
    return d


def viewport(d, width, height, scheme="light"):
    d.execute_cdp_cmd("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": SCALE, "mobile": False})
    d.execute_cdp_cmd("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-color-scheme", "value": scheme}]})


def grab(d, size):
    data = d.execute_cdp_cmd("Page.captureScreenshot", {"format": "png"})["data"]
    image = Image.open(io.BytesIO(base64.b64decode(data))).convert("RGB")
    return image.resize(size, Image.LANCZOS)


def save(image, name, size):
    assert image.size == size, (name, image.size)
    image.save(OUT / name, optimize=True)
    print(f"store-assets/{name}: {image.size[0]}x{image.size[1]}, {(OUT / name).stat().st_size / 1024:.0f} KB")


def wait(d, js, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        if d.execute_script("return " + js):
            return True
        time.sleep(0.05)
    raise TimeoutError(js)


def extension_id(d, timeout=15):
    addr = d.capabilities["goog:chromeOptions"]["debuggerAddress"]
    end = time.time() + timeout
    while time.time() < end:
        for t in json.load(urllib.request.urlopen(f"http://{addr}/json")):
            if t["type"] == "service_worker" and t["url"].endswith("/background.js"):
                return t["url"].split("/")[2]
        time.sleep(0.3)
    raise RuntimeError("the extension didn't load")


def demo_run(d, ext, scheme):
    """Opens the demo, releases the frog; returns once some figures are highlighted mid-hop."""
    viewport(d, 1280, 800, scheme)
    # The welcome page opens on install in a tab of its own; a tab in the background doesn't animate.
    d.execute_cdp_cmd("Page.bringToFront", {})
    d.get(f"chrome-extension://{ext}/pages/demo.html")
    wait(d, "document.readyState === 'complete'")
    # Turn the on-device AI off for the run (the rules summary is what most browsers show), and start
    # on the card: opening the expanded view for its screenshot remembers it as the preferred view.
    d.execute_script("chrome.storage.local.set({ useAI: false, expandedView: false })")
    time.sleep(0.3)
    d.find_element("id", "demo-release").click()


def screenshots(d, ext, downloads):
    # 1. Mid-hop: the frog in view with highlights behind it (taken while it hops between targets).
    demo_run(d, ext, "light")
    wait(d, """document.querySelectorAll('mark').length >= 9 && (() => {
        const f = document.querySelector('.frogbot-frog'); if (!f) return false;
        const r = f.getBoundingClientRect(); return r.top > 160 && r.bottom < innerHeight - 60; })()""")
    time.sleep(0.25)
    save(grab(d, (1280, 800)), "screenshot-1-hop.png", (1280, 800))

    # 2. The card, once it has dropped and its summary is written.
    wait(d, f"!!document.querySelector('.frogbot-card-host') && {CARD}.querySelectorAll('tr').length > 3", 90)
    time.sleep(2.5)
    card = grab(d, (1280, 800))
    save(card, "screenshot-2-card.png", (1280, 800))

    # 4. The Excel export, opened in Excel (before leaving this run).
    for f in downloads.glob("*"):
        f.unlink()
    d.execute_script(f"{CARD}.querySelector('.xlsx').click()")
    end = time.time() + 20
    xlsx = []
    while time.time() < end and not xlsx:
        xlsx = [f for f in downloads.glob("*.xlsx")]
        time.sleep(0.2)
    time.sleep(0.5)
    if xlsx:
        excel_shot(xlsx[0])
    else:
        print("screenshot-4-excel.png: skipped (no download)")

    # 3. The expanded view, opened from the card (after the export: closing it closes the card).
    d.execute_script(f"{CARD}.querySelector('.see-all').click()")
    time.sleep(1.0)
    save(grab(d, (1280, 800)), "screenshot-3-expanded.png", (1280, 800))

    # 5. The card in dark mode.
    demo_run(d, ext, "dark")
    wait(d, f"!!document.querySelector('.frogbot-card-host') && {CARD}.querySelectorAll('tr').length > 3", 90)
    time.sleep(2.5)
    save(grab(d, (1280, 800)), "screenshot-5-card-dark.png", (1280, 800))
    return card


def excel_shot(path):
    """Opens the export in a separate Excel instance, captures its window at 1280x800, closes it.
    Excel's title bar is cut off: it shows the signed-in account and the download's file name."""
    if sys.platform != "win32":
        print("screenshot-4-excel.png: skipped (needs Windows and Excel)")
        return
    import ctypes
    import ctypes.wintypes
    import win32com.client
    import win32con
    import win32gui
    import win32ui

    ctypes.windll.shcore.SetProcessDpiAwareness(2)  # real pixels, whatever the display scaling
    try:
        xl = win32com.client.DispatchEx("Excel.Application")  # its own instance: open workbooks untouched
    except Exception as error:
        print(f"screenshot-4-excel.png: skipped (no Excel: {error})")
        return
    try:
        xl.DisplayAlerts = False
        xl.Visible = True
        book = xl.Workbooks.Open(str(path), ReadOnly=True)
        xl.WindowState = -4143  # normal, so it can be sized
        book.Windows(1).Zoom = 100
        # Start at the metric column (format_version, company and ticker are the same on every row).
        book.Worksheets(1).Range("D2").Select()
        book.Windows(1).ScrollColumn = 4
        hwnd = xl.Hwnd
        title = round(TITLE_BAR * ctypes.windll.user32.GetDpiForWindow(hwnd) / 96)

        def frame():
            rect = ctypes.wintypes.RECT()
            ctypes.windll.dwmapi.DwmGetWindowAttribute(hwnd, 9, ctypes.byref(rect), ctypes.sizeof(rect))  # visible bounds
            return rect.left, rect.top, rect.right, rect.bottom

        # Size the window so its visible frame (without the invisible resize borders) is 1280x800.
        win32gui.SetWindowPos(hwnd, win32con.HWND_TOP, 40, 40, 1280, 800, win32con.SWP_SHOWWINDOW)
        time.sleep(0.5)
        wl, wt, wr, wb = win32gui.GetWindowRect(hwnd)
        fl, ft, fr, fb = frame()
        extra_w, extra_h = (wr - wl) - (fr - fl), (wb - wt) - (fb - ft)
        win32gui.SetWindowPos(hwnd, win32con.HWND_TOP, 40, 40, 1280 + extra_w, 800 + title + extra_h, win32con.SWP_SHOWWINDOW)
        time.sleep(2.0)
        wl, wt, wr, wb = win32gui.GetWindowRect(hwnd)
        fl, ft, fr, fb = frame()
        width, height = wr - wl, wb - wt
        window_dc = win32gui.GetWindowDC(hwnd)
        src = win32ui.CreateDCFromHandle(window_dc)
        mem = src.CreateCompatibleDC()
        bitmap = win32ui.CreateBitmap()
        bitmap.CreateCompatibleBitmap(src, width, height)
        mem.SelectObject(bitmap)
        ctypes.windll.user32.PrintWindow(hwnd, mem.GetSafeHdc(), 2)  # PW_RENDERFULLCONTENT: works when covered
        bits = bitmap.GetBitmapBits(True)
        image = Image.frombuffer("RGB", (width, height), bits, "raw", "BGRX", 0, 1)
        win32gui.DeleteObject(bitmap.GetHandle())
        mem.DeleteDC()
        src.DeleteDC()
        win32gui.ReleaseDC(hwnd, window_dc)
        image = image.crop((fl - wl, ft - wt + title, fr - wl, fb - wt))
        if image.size != (1280, 800):
            image = image.resize((1280, 800), Image.LANCZOS)
        save(image, "screenshot-4-excel.png", (1280, 800))
        book.Close(SaveChanges=False)
    finally:
        xl.Quit()


TITLE_BAR = 48  # Excel's title bar, in pixels at 100% scaling

TILE = """<!doctype html><html><head><meta charset="utf-8"><style>
  html, body {{ margin: 0; width: {w}px; height: {h}px; overflow: hidden; }}
  body {{ background: radial-gradient(120% 140% at 15% 20%, #4fae7f 0%, #1f6b4a 45%, #1a5c3f 100%);
         font-family: "Segoe UI", system-ui, sans-serif; color: #fff; position: relative; }}
  .pad {{ position: absolute; border-radius: 50%; background: rgba(255,255,255,.07); }}
  .brand {{ position: absolute; display: flex; align-items: center; }}
  .brand img {{ display: block; }}
  .name {{ font-weight: 700; letter-spacing: .5px; }}
  .shot {{ position: absolute; border-radius: 14px; box-shadow: 0 18px 50px rgba(0,0,0,.35); overflow: hidden; background: #fff; }}
  .shot img {{ display: block; }}
</style></head><body>{body}</body></html>"""


def tile(d, name, w, h, body):
    page = pathlib.Path(tempfile.mkdtemp(prefix="frogbot-tile-")) / "tile.html"
    page.write_text(TILE.format(w=w, h=h, body=body), encoding="utf-8")
    viewport(d, w, h)
    d.get(page.as_uri())
    wait(d, "[...document.images].every(i => i.complete && i.naturalWidth > 0)")
    time.sleep(0.3)
    save(grab(d, (w, h)), name, (w, h))
    shutil.rmtree(page.parent, ignore_errors=True)


def promo(d, card):
    icon = (ROOT / "assets" / "icon.svg").as_uri()
    # The card, cut from the card screenshot, for the marquee.
    work = pathlib.Path(tempfile.mkdtemp(prefix="frogbot-card-"))
    box = card_box(card)
    card.crop(box).save(work / "card.png")
    crop = (work / "card.png").as_uri()
    cw, ch = box[2] - box[0], box[3] - box[1]
    shown_h = 480
    shown_w = round(cw * shown_h / ch)

    tile(d, "small-tile-440x280.png", 440, 280, f"""
      <div class="pad" style="width:260px;height:260px;right:-70px;bottom:-110px"></div>
      <div class="pad" style="width:120px;height:120px;left:-40px;top:-50px"></div>
      <div class="brand" style="left:0;right:0;top:0;bottom:0;flex-direction:column;justify-content:center;gap:14px">
        <img src="{icon}" width="128" height="128"><span class="name" style="font-size:40px">Frogbot</span></div>""")

    tile(d, "marquee-1400x560.png", 1400, 560, f"""
      <div class="pad" style="width:560px;height:560px;left:-180px;bottom:-300px"></div>
      <div class="pad" style="width:260px;height:260px;left:520px;top:-140px"></div>
      <div class="brand" style="left:120px;top:0;bottom:0;gap:30px">
        <img src="{icon}" width="180" height="180"><span class="name" style="font-size:76px">Frogbot</span></div>
      <div class="shot" style="right:110px;top:40px;width:{shown_w}px;height:{shown_h}px">
        <img src="{crop}" width="{shown_w}" height="{shown_h}"></div>""")

    # The Edge logo: the icon at 300px, its rounded corners on a transparent background.
    viewport(d, 300, 300)
    d.execute_cdp_cmd("Emulation.setDefaultBackgroundColorOverride", {"color": {"r": 0, "g": 0, "b": 0, "a": 0}})
    page = work / "logo.html"
    page.write_text(f'<!doctype html><html><body style="margin:0;background:transparent"><img src="{icon}" width="300" height="300" style="display:block"></body></html>', encoding="utf-8")
    d.get(page.as_uri())
    wait(d, "[...document.images].every(i => i.complete && i.naturalWidth > 0)")
    data = d.execute_cdp_cmd("Page.captureScreenshot", {"format": "png"})["data"]
    logo = Image.open(io.BytesIO(base64.b64decode(data))).convert("RGBA").resize((300, 300), Image.LANCZOS)
    logo.save(OUT / "logo-300.png", optimize=True)
    print(f"store-assets/logo-300.png: 300x300 (transparent corners)")
    d.execute_cdp_cmd("Emulation.setDefaultBackgroundColorOverride", {})
    shutil.rmtree(work, ignore_errors=True)


def card_box(card):
    """The card's box in the card screenshot: the area that differs from the page behind it is
    found from the card host's rectangle (set by the caller); fall back to the right third."""
    return CARD_RECT or (card.width * 2 // 3, 0, card.width, card.height)


CARD_RECT = None


def main():
    global CARD_RECT
    OUT.mkdir(exist_ok=True)
    profile = pathlib.Path(tempfile.mkdtemp(prefix="frogbot-store-"))
    downloads = pathlib.Path(tempfile.mkdtemp(prefix="frogbot-store-dl-"))
    d = make_driver(profile, downloads)
    try:
        ext = extension_id(d)
        card = screenshots(d, ext, downloads)
        # Where the card sits in the light screenshot (its panel inside the shadow root).
        demo_run(d, ext, "light")
        wait(d, f"!!document.querySelector('.frogbot-card-host') && {CARD}.querySelectorAll('tr').length > 3", 90)
        time.sleep(2.5)
        r = d.execute_script(f"""const root = {CARD}; const el = root.querySelector('.card:not(.measuring)') || root.firstElementChild;
            const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, Math.min(b.bottom, innerHeight)];""")
        CARD_RECT = tuple(round(v) for v in r)
        # The frog sits on the card's top edge: hide it for the tile's cut-out of the card.
        d.execute_script("document.querySelector('.frogbot-frog').style.visibility = 'hidden'")
        time.sleep(0.3)
        promo(d, grab(d, (1280, 800)))
    finally:
        d.quit()
        shutil.rmtree(profile, ignore_errors=True)
        shutil.rmtree(downloads, ignore_errors=True)


if __name__ == "__main__":
    main()
