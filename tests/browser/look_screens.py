"""Screenshots of Frogbot's look, for comparing before and after a visual change (step 24).

    uv run --with selenium python tests/browser/look_screens.py OUTPUT_FOLDER

Loads the extension in Chrome for Testing (as test_extension.py does) and saves, in light and dark:
the frog mid-hop, a tongue catch, the card, the expanded view (on the built-in demo page, the
fictional Lilypad Holdings), the popup and the welcome page. Files are named <view>-<scheme>.png.
"""

import pathlib
import shutil
import sys
import tempfile
import time

from test_extension import extension_id, make_driver, show, wait

CARD = "document.querySelector('.frogbot-card-host').shadowRoot"
VIEWS = ("hop", "tongue", "card", "expanded", "popup", "welcome")


def grab(d, path):
    d.save_screenshot(str(path))


def demo_views(d, ext, out, scheme):
    show(d, f"chrome-extension://{ext}/pages/demo.html")
    d.execute_cdp_cmd("Emulation.setDeviceMetricsOverride", {"width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": False})
    d.find_element("id", "demo-release").click()
    # Mid-hop: the legs stretched, after the first catches so highlights show.
    wait(d, "document.querySelectorAll('mark.frogbot-num-on').length >= 3 && !!document.querySelector('.frogbot-frog.frogbot-hopping')", 40)
    grab(d, out / f"hop-{scheme}.png")
    wait(d, "!!document.querySelector('.frogbot-tongue') && document.querySelector('.frogbot-tongue').getBoundingClientRect().width > 20", 30)
    grab(d, out / f"tongue-{scheme}.png")
    wait(d, f"!!document.querySelector('.frogbot-card-host') && !!{CARD}.querySelector('.card:not(.measuring)') && window.__frogbotRunning === false", 60)
    time.sleep(1.2)
    grab(d, out / f"card-{scheme}.png")
    d.execute_script(f"{CARD}.querySelector('.see-all').click()")
    time.sleep(0.8)
    grab(d, out / f"expanded-{scheme}.png")
    d.execute_script(f"{CARD}.querySelector('.panel .close').click()")


def extension_pages(d, ext, out, scheme):
    d.execute_cdp_cmd("Emulation.setDeviceMetricsOverride", {"width": 300, "height": 380, "deviceScaleFactor": 2, "mobile": False})
    show(d, f"chrome-extension://{ext}/popup/popup.html")
    time.sleep(0.6)
    grab(d, out / f"popup-{scheme}.png")
    d.execute_cdp_cmd("Emulation.setDeviceMetricsOverride", {"width": 1100, "height": 900, "deviceScaleFactor": 1, "mobile": False})
    show(d, f"chrome-extension://{ext}/pages/welcome.html")
    time.sleep(0.8)
    grab(d, out / f"welcome-{scheme}.png")


def main():
    out = pathlib.Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for scheme in ("light", "dark"):
        profile = tempfile.mkdtemp(prefix="frogbot-look-")
        d = make_driver(profile, scheme)
        try:
            ext = extension_id(d)
            # The demo with the AI off and the full show, so every run looks the same.
            show(d, f"chrome-extension://{ext}/pages/demo.html")
            d.execute_async_script("chrome.storage.local.set({ useAI: false, speed: 'full', expandedView: false }).then(arguments[0])")
            demo_views(d, ext, out, scheme)
            extension_pages(d, ext, out, scheme)
        finally:
            d.quit()
            shutil.rmtree(profile, ignore_errors=True)
    print("saved", ", ".join(f"{v}-{s}" for v in VIEWS for s in ("light", "dark")), "to", out)


if __name__ == "__main__":
    main()
