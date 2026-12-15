"""The chart ride in Trade Analysis (step 27): the frog's ride along a quote page's price chart.

    python tests/browser/test_chart_ride.py

In the page (Edge, the content scripts injected as a release does, window.__frogbotMode = "trade"):
- test-pages/quote.html's SVG chart (with a shaded area, grid lines, volume bars, a dashed
  previous-close line and axis labels to ignore) and the same chart drawn on a canvas
  (quote.html?chart=canvas, at twice the resolution): the price line is the one ridden; the
  landings sit on it, at its first and last points and its turning points (each the highest or
  lowest between its neighbours), at most 12; the frog sits on the line at each landing, faces right
  and tilts with the slope (up to 15 degrees); a ripple at each landing (green after a rise, coral
  after a fall, grey when flat) that fades in about 400ms and is removed; a shadow that shrinks and
  fades in mid-air and is removed after the ride; the frog never takes the page's clicks; a last hop
  onto the price with a tongue flick; about 2 seconds in all, 0.8 with Quick hop; reduced motion
  skips the ride; Escape restores the page exactly;
- the fallback (an arc across the top of the chart, grey ripples) when the canvas can't be used:
  two equally strong lines, a blank canvas, a canvas that can't be read (a local image drawn on it);
- nothing from the chart reaches the card, the context lines or the CSV: they're the same with
  the SVG chart, the canvas chart and no chart at all;
- crypto.html's canvas chart is traced too;
- the saved corpus quote pages (test-pages/local/corpus, when present): whether the line was
  traced or the fallback used, and how many landings (reported), each run finishing and restoring
  the page.

GIFs of the ride on both fixtures and two corpus pages, and stills mid-hop, go to
test-pages/local/screens/step27/.
"""

import base64
import io
import json
import math
import re
import time

import test_trade as T
from common import LOCAL, finish, info, make_driver, report, skip

OUT = LOCAL / "screens" / "step27"
QUOTE, CRYPTO, CORPUS = T.QUOTE, T.CRYPTO, T.CORPUS

# What the page sees of the ride: each ripple (kind, where, its colour, when added and removed),
# the shadow's opacity and scale and whether the frog would take a click, every frame. Also pauses
# all animations mid-hop when asked (window.__pauseAt: landings after which to pause), for stills.
WATCH = """window.__ride = { ripples: [], shadow: [], sampled: 0, blocked: 0, shadowSeen: false, shadowGone: false, paused: null, frogY: [] };
window.__pauseAt = window.__pauseAt || [];
new MutationObserver((list) => {
  for (const m of list) {
    for (const n of m.addedNodes) {
      if (!n.classList) continue;
      if (n.classList.contains('frogbot-ripple')) {
        n.__i = __ride.ripples.length;
        const [x, y] = (n.style.translate || '0px 0px').split(' ').map(parseFloat);
        __ride.ripples.push({ kind: [...n.classList].find(c => c.startsWith('frogbot-ripple-')).slice(15), x, y,
          colour: getComputedStyle(n).borderTopColor, added: performance.now(), removed: null });
      }
      if (n.classList.contains('frogbot-shadow')) __ride.shadowSeen = true;
    }
    for (const n of m.removedNodes) {
      if (n.classList && n.classList.contains('frogbot-ripple') && n.__i != null) __ride.ripples[n.__i].removed = performance.now();
      if (n.classList && n.classList.contains('frogbot-shadow')) __ride.shadowGone = true;
    }
  }
}).observe(document.documentElement, { childList: true });
(function tick() {
  const frog = document.querySelector('.frogbot-frog');
  const shadow = document.querySelector('.frogbot-shadow');
  if (shadow) {
    const cs = getComputedStyle(shadow);
    __ride.shadow.push([parseFloat(cs.opacity), cs.scale === 'none' ? 1 : parseFloat(cs.scale)]);
  }
  if (frog && shadow) {
    const r = frog.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    __ride.sampled += 1;
    if (at && at.closest('[data-frogbot]')) __ride.blocked += 1;
    const hops = (window.__frogbotStats || {}).chartHops || 0;
    if (hops >= 1) __ride.frogY.push(r.top + r.height / 2 + scrollY);
    if (__ride.paused == null && __pauseAt.length && hops === __pauseAt[0] && frog.classList.contains('frogbot-hopping')) {
      const a = frog.getAnimations()[0];
      const t = a && a.effect.getComputedTiming();
      if (t && t.progress > 0.35) {
        document.getAnimations().forEach(x => x.pause());
        __ride.paused = hops;
      }
    }
  }
  if (window.__frogbotRunning !== false) requestAnimationFrame(tick);
})();"""

RIDE_GREEN, RIDE_CORAL, RIDE_GREY = "rgb(79, 179, 122)", "rgb(229, 115, 92)", "rgb(154, 163, 171)"


def grab(d):
    data = d.execute_cdp_cmd("Page.captureScreenshot", {"format": "png"})["data"]
    from PIL import Image
    return Image.open(io.BytesIO(base64.b64decode(data))).convert("RGB")


SLOWDOWN = 4  # the ride is recorded this many times slower than real, and played back at real speed


def save_gif(frames, name):
    """Frames [(time, image, during the ride)] as a GIF at real speed, half size."""
    if len(frames) < 2:
        return
    OUT.mkdir(parents=True, exist_ok=True)
    from PIL import Image
    items = []
    for i, (when, image, riding) in enumerate(frames):
        following = frames[i + 1][0] if i + 1 < len(frames) else when + 1.0
        small = image.resize((image.width // 2, image.height // 2), Image.LANCZOS)
        items.append((small, max(20, round((following - when) * 1000 / (SLOWDOWN if riding else 1)))))
    palette = items[len(items) // 2][0].quantize(colors=128, method=Image.Quantize.MEDIANCUT)
    images = [im.quantize(palette=palette, dither=Image.Dither.NONE) for im, _ in items]
    path = OUT / f"{name}.gif"
    images[0].save(path, save_all=True, append_images=images[1:], duration=[ms for _, ms in items], loop=0, optimize=True, disposal=1)
    info(f"{path.name}: {len(items)} frames, {sum(ms for _, ms in items) / 1000:.1f}s")


def ride_run(d, path, query="", speed="full", gif=None, still=None, pause_at=(), corpus=False, no_scripts=False, extra_js=""):
    """Runs Trade Analysis with the ride watched. gif: records the ride (slowed down, see SLOWDOWN) as
    this GIF; still + pause_at: stills mid-hop after these landings. Returns (body before, done,
    stats, watch)."""
    before_js = (f"window.__pauseAt = {json.dumps(list(pause_at))};" if pause_at else "") + WATCH + extra_js
    if gif or still:
        before_js += f"window.__frogbotTestMode = true; window.__frogbotRideSlowdown = {SLOWDOWN};"
    before = T.start(d, path, speed=speed, before_js=before_js, query=query, no_scripts=no_scripts)
    frames = []
    stills = 0
    end = time.time() + (150 if corpus else 60)
    while time.time() < end:
        st = T.stats(d) or {}
        ride = st.get("ride") or {}
        if gif and ride:
            frames.append((time.time(), grab(d), not ride.get("ms")))
        if pause_at and d.execute_script("return window.__ride.paused") is not None:
            hops = d.execute_script("return window.__ride.paused")
            OUT.mkdir(parents=True, exist_ok=True)
            img = grab(d)
            box = d.execute_script("""const f = document.querySelector('.frogbot-frog').getBoundingClientRect();
              return [f.left, f.top, f.right, f.bottom]""")
            cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
            img.crop((max(0, int(cx - 330)), max(0, int(cy - 170)), min(img.width, int(cx + 330)), min(img.height, int(cy + 170)))).save(OUT / f"{still}-midhop-{hops}.png")
            stills += 1
            d.execute_script("window.__pauseAt.shift(); document.getAnimations().forEach(a => a.play()); window.__ride.paused = null;")
        if ride.get("finish") or (ride and ride.get("kind") == "skipped") or d.execute_script(f"return {T.DONE}"):
            if gif:
                for _ in range(6):
                    frames.append((time.time(), grab(d), False))
            break
        if not gif:
            time.sleep(0.03)
    done = T.wait_for(d, T.DONE, 150 if corpus else 90)
    T.wait_for(d, f"!!{T.HOST} && !!{T.CARD}.querySelector('.card:not(.measuring)')", 10)
    time.sleep(0.5)
    if gif and frames:
        save_gif(frames, gif)
    return before, done, T.stats(d), d.execute_script("const w = window.__ride; return w ? JSON.parse(JSON.stringify(w)) : null")


def seg_distance(p, a, b):
    ax, ay, bx, by = a[0], a[1], b[0], b[1]
    dx, dy = bx - ax, by - ay
    t = 0 if dx == dy == 0 else max(0, min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(p[0] - (ax + t * dx), p[1] - (ay + t * dy))


def line_y(line, x):
    for a, b in zip(line, line[1:]):
        if a[0] <= x <= b[0]:
            return a[1] + (b[1] - a[1]) * ((x - a[0]) / (b[0] - a[0]) if b[0] != a[0] else 0)
    return None


def page_line(d, query):
    """The fixture's price line in document coordinates: the SVG polyline's points, or the points the
    canvas variant drew (CSS pixels inside the canvas)."""
    if "canvas" in query:
        return d.execute_script("""const r = document.querySelector('canvas.chart').getBoundingClientRect();
          return window.__chartPoints.map(([x, y]) => [r.left + scrollX + x, r.top + scrollY + y])""")
    return d.execute_script("""const pl = document.querySelector('polyline.price-line'); const m = pl.getScreenCTM(); const svg = pl.ownerSVGElement;
      return [...pl.points].map(p => { const q = svg.createSVGPoint(); q.x = p.x; q.y = p.y; const s = q.matrixTransform(m); return [s.x + scrollX, s.y + scrollY]; })""")


def ride_checks(d, name, query, kind):
    """The full set of checks for a fixture whose line is traced (kind: "svg" or "canvas")."""
    before, done, st, w = ride_run(d, QUOTE, query)
    ride = st.get("ride") or {}
    lm = ride.get("landings", [])
    errors = d.execute_script("return window.__frogbotErrors")
    report(f"{name}: the run finishes without errors", done and not errors, json.dumps(errors))
    report(f"{name}: the price line is traced ({kind}), 5 to 12 landings", ride.get("kind") == kind and 5 <= len(lm) <= 12 and st["chartHops"] == len(lm),
           json.dumps({k: ride.get(k) for k in ("kind", "reason", "landings")}))
    if len(lm) < 3:
        T.close_all(d)
        return
    line = page_line(d, query)
    tol_x = 3 if kind == "svg" else 11  # a canvas is traced in about 60 columns: a landing is the nearest column
    off = [round(min(seg_distance(p, a, b) for a, b in zip(line, line[1:])), 1) for p in lm]
    report(f"{name}: every landing sits on the price line (within 3px)", max(off) <= 3, json.dumps(off))
    report(f"{name}: the first and last landings are the line's start and end",
           math.hypot(lm[0][0] - line[0][0], lm[0][1] - line[0][1]) <= tol_x + 1 and math.hypot(lm[-1][0] - line[-1][0], lm[-1][1] - line[-1][1]) <= tol_x + 1,
           json.dumps([lm[0], line[0], lm[-1], line[-1]]))
    # Each landing between is a turning point: close to a vertex that's a local peak or dip, and the
    # highest or lowest of the line between its neighbouring landings.
    bad = []
    for i in range(1, len(lm) - 1):
        p, a, b = lm[i], lm[i - 1], lm[i + 1]
        verts = [(j, v) for j, v in enumerate(line) if 0 < j < len(line) - 1 and abs(v[0] - p[0]) <= tol_x]
        turning = [v for j, v in verts if (v[1] - line[j - 1][1]) * (v[1] - line[j + 1][1]) > 0]
        between = [v[1] for v in line if a[0] <= v[0] <= b[0]] + [line_y(line, a[0]), line_y(line, b[0])]
        between = [y for y in between if y is not None]
        top, bottom = min(between), max(between)
        extreme = abs(p[1] - top) <= 3 or abs(p[1] - bottom) <= 3 if kind == "svg" else (line_y(line, p[0]) - line_y(line, a[0])) * (line_y(line, p[0]) - line_y(line, b[0])) > 0
        if not turning or not extreme:
            bad.append([i, p, bool(turning), extreme])
    report(f"{name}: each landing between is a turning point (a peak or dip, the extreme between its neighbours)", not bad, json.dumps(bad))
    # Sitting on the line, facing right and tilted with the slope (up to 15 degrees).
    seat = [round(math.hypot(f[0] - p[0], f[1] - (p[1] - 17)), 1) for f, p in zip(ride["frog"], lm)]
    report(f"{name}: the frog sits on the line at each landing", seat and max(seat) <= 1.5, json.dumps(seat))
    tilt_bad = []
    for i in range(1, len(lm)):
        dx, dy = lm[i][0] - lm[i - 1][0], lm[i][1] - lm[i - 1][1]
        want = -90 + max(-15, min(15, math.degrees(math.atan2(dy, dx))))
        got = ride["angles"][i]
        if abs(got - want) > 0.6 or abs(got + 90) > 15.01:
            tilt_bad.append([i, got, round(want, 1)])
    ups = sum(1 for i in range(1, len(lm)) if ride["angles"][i] < -90.5)
    downs = sum(1 for i in range(1, len(lm)) if ride["angles"][i] > -89.5)
    report(f"{name}: faces right along the line, tilted up on rises and down on falls (at most 15 degrees)", not tilt_bad and ups and downs,
           f"angles {ride['angles']}; wrong {tilt_bad}")
    # Ripples.
    rip = w["ripples"]
    kinds_ok = all((r["kind"] == "rise") <= (lm[i][1] < lm[i - 1][1]) and (r["kind"] == "fall") <= (lm[i][1] > lm[i - 1][1]) for i, r in enumerate(rip) if i)
    colours = {"rise": RIDE_GREEN, "fall": RIDE_CORAL, "flat": RIDE_GREY}
    report(f"{name}: a ripple at each landing, green after a rise, coral after a fall, grey when flat",
           len(rip) == len(lm) and [r["kind"] for r in rip] == ride["ripples"] and kinds_ok and all(r["colour"] == colours[r["kind"]] for r in rip)
           and all(math.hypot(r["x"] - p[0], r["y"] - p[1]) <= 1 for r, p in zip(rip, lm)) and {"rise", "fall"} <= {r["kind"] for r in rip},
           json.dumps([[r["kind"], r["colour"]] for r in rip]))
    lives = [round(r["removed"] - r["added"]) if r["removed"] else None for r in rip]
    # Its fade is a 400ms animation, and a ripple's resting opacity is 0, so it's invisible when that
    # ends; the element itself is removed just after (a little later when the page is busy).
    fade = d.execute_script("const r = document.createElement('div'); r.className = 'frogbot-ripple'; r.setAttribute('data-frogbot', ''); document.documentElement.appendChild(r); const o = getComputedStyle(r).opacity; r.remove(); return o")
    report(f"{name}: each ripple fades in about 400ms (resting opacity 0) and is removed", fade == "0" and all(l is not None and 330 <= l <= 900 for l in lives) and sorted(lives)[len(lives) // 2] <= 500,
           json.dumps([fade, lives]))
    # The shadow.
    ops = [o for o, _ in w["shadow"]]
    scales = [s for _, s in w["shadow"]]
    report(f"{name}: a shadow under the frog shrinks and fades in mid-air, then is removed after the ride",
           w["shadowSeen"] and w["shadowGone"] and ops and min(ops) < 0.6 * max(ops) and min(scales) < 0.8 and max(scales) > 0.95,
           f"opacity {min(ops):.2f}..{max(ops):.2f}, scale {min(scales):.2f}..{max(scales):.2f}" if ops else "no samples")
    report(f"{name}: the frog never takes the page's clicks during the ride", w["sampled"] > 10 and w["blocked"] == 0, f"{w['blocked']} of {w['sampled']} frames")
    # The finish, the time.
    price = d.execute_script("const r = document.querySelector('.big-price').getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.right + scrollX, r.bottom + scrollY]")
    fin = ride.get("finish") or {}
    fx, fy = (fin.get("frog") or [0, 0])
    gap = math.hypot(max(price[0] - fx, 0, fx - price[2]), max(price[1] - fy, 0, fy - price[3]))
    report(f"{name}: the finish: a last hop onto the price, with a tongue flick", fin.get("key") == "price" and gap <= 120 and st["flicks"] >= 1 and st["hops"] >= 1,
           json.dumps([fin, price, round(gap)]))
    report(f"{name}: the ride takes about 2 seconds", 1700 <= ride.get("ms", 0) <= 2500, f"{ride.get('ms')}ms")
    leftover = d.execute_script("return document.querySelectorAll('.frogbot-ripple, .frogbot-shadow').length")
    report(f"{name}: nothing is left on the chart (ripples and shadow gone)", leftover == 0, str(leftover))
    T.close_all(d)
    report(f"{name}: Escape restores the page exactly", d.execute_script("return document.body.innerHTML") == before,
           T.difference(before, d.execute_script("return document.body.innerHTML")))
    # The GIF, and stills mid-hop (all animations paused while each is taken).
    ride_run(d, QUOTE, query, gif=f"ride-{name}")
    T.close_all(d)
    ride_run(d, QUOTE, query, still=f"ride-{name}", pause_at=(3, 7))
    T.close_all(d)


def quick_and_reduced(d):
    _, done, st, w = ride_run(d, QUOTE, speed="quick")
    ride = st.get("ride") or {}
    report("Quick hop: the ride takes about 0.8 seconds, the same landings", done and ride.get("kind") == "svg" and 600 <= ride.get("ms", 0) <= 1100 and len(w["ripples"]) == len(ride["landings"]),
           f"{ride.get('ms')}ms, {len(ride.get('landings', []))} landings")
    T.close_all(d)
    rd = make_driver(reduced=True)
    try:
        before, done, st, w = ride_run(rd, QUOTE)
        ride = st.get("ride") or {}
        c = T.card(rd)
        report("reduced motion: the ride is skipped (no landings, ripples or shadow); the run completes",
               done and ride.get("kind") == "skipped" and st["chartHops"] == 0 and not w["ripples"] and not w["shadowSeen"] and c and c["shown"],
               json.dumps([ride, len(w["ripples"])]))
        T.close_all(rd)
        report("reduced motion: Escape restores the page exactly", rd.execute_script("return document.body.innerHTML") == before)
    finally:
        rd.quit()


def lift_after_first(ride, w):
    """How far above its highest landing the frog rose after the first hop (the hops along the chart), px."""
    frog = [y for _, y in ride.get("frog", [])]
    return round(min(frog) - min(w["frogY"]), 1) if frog and w.get("frogY") else None


def fallback_checks(d):
    for query, reason in (("?chart=two", "several lines"), ("?chart=blank", "blank"), ("?chart=tainted", "unreadable")):
        before, done, st, w = ride_run(d, QUOTE, query, speed="quick")
        ride = st.get("ride") or {}
        box = d.execute_script("const r = document.querySelector('canvas.chart').getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.right + scrollX, r.bottom + scrollY]")
        lm = ride.get("landings", [])
        third = box[1] + (box[3] - box[1]) / 3
        report(f"fallback {query}: 6-8 small hops left to right across the top third of the chart ({reason}), grey ripples, the run completes",
               done and ride.get("kind") == "path" and ride.get("reason") == reason and 6 <= len(lm) <= 8
               and all(box[0] <= x <= box[2] and box[1] <= y <= third for x, y in lm) and all(b[0] > a[0] for a, b in zip(lm, lm[1:]))
               and all(r["kind"] == "flat" for r in w["ripples"]) and len(w["ripples"]) == len(lm) and T.card(d)["shown"],
               json.dumps({k: ride.get(k) for k in ("kind", "reason", "landings", "ripples")}))
        spread = max(y for _, y in lm) - min(y for _, y in lm) if lm else None
        lift = lift_after_first(ride, w)
        report(f"fallback {query}: never one big bounce (the path's landings within 10% of the chart's height; each hop along it 20px high at most)",
               spread is not None and spread <= 0.1 * (box[3] - box[1]) and lift is not None and lift <= 20, f"spread {spread}px, highest hop {lift}px")
        T.close_all(d)
        report(f"fallback {query}: Escape restores the page exactly", d.execute_script("return document.body.innerHTML") == before)


# Which chart is ridden when there are several (?charts= on quote.html): the selector of the one
# expected, the ride's kind, and why it's chosen.
CHOICES = (
    ("?charts=two", ".price-chart-panel svg.chart", "svg", "linked to a time-range control", "a main chart with range tabs (1M selected) and a smaller all-time chart"),
    ("?charts=big-lifetime", ".price-chart-panel svg.chart", "svg", "linked to a time-range control", "a main chart with range tabs and a bigger all-time chart"),
    ("?charts=two&chart=canvas", ".price-chart-panel canvas.chart", "canvas", "linked to a time-range control", "a canvas main chart with range tabs and an SVG all-time chart"),
    ("?charts=mini", "svg.chart", "svg", "the main chart", "a mini chart and a sparkline above the main chart"),
    ("?charts=near", "svg.chart", "svg", "nearest the price", "a bigger, unlabelled chart far down the page"),
    ("?charts=loading", ".chart-container", "path", "linked to a time-range control (not drawn yet)", "the main chart still loading, a drawn all-time chart"),
)


def choice_checks(d):
    for query, selector, kind, why, desc in CHOICES:
        logs = "window.__logs = []; { const log = console.log; console.log = (...a) => { window.__logs.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')); log(...a); }; } window.__frogbotDebug = true;"
        before, done, st, w = ride_run(d, QUOTE, query, speed="quick", extra_js=logs)
        ride = st.get("ride") or {}
        chosen = (ride.get("chart") or {}).get("chosen") or {}
        want = d.execute_script(f"const r = document.querySelector({json.dumps(selector)}).getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.right + scrollX, r.bottom + scrollY, r.width, r.height]")
        box = chosen.get("box") or [0, 0, 0, 0]
        same = abs(box[0] - want[0]) <= 2 and abs(box[1] - want[1]) <= 2 and abs(box[2] - want[4]) <= 3 and abs(box[3] - want[5]) <= 3
        lm = ride.get("landings", [])
        inside = lm and all(want[0] - 2 <= x <= want[2] + 2 and want[1] - 2 <= y <= want[3] + 2 for x, y in lm)
        report(f"chart choice {query}: {desc}: rides {selector} ({why}), {kind}",
               done and same and ride.get("kind") == kind and ride["chart"]["reason"] == why and inside and len(w["ripples"]) == len(lm),
               json.dumps({"chosen": chosen, "want": want, "kind": ride.get("kind"), "reason": ride.get("reason"), "why": (ride.get("chart") or {}).get("reason"), "landings": lm})[:600])
        logged = d.execute_script("return window.__logs.filter(l => l.startsWith('Frogbot: chart'))")
        report(f"chart choice {query}: debug mode logs the chart chosen, the candidates and the ride (traced or fallback, with the reason)",
               len(logged) == 2 and why in logged[0] and "candidates:" in logged[0] and (("fallback: " + str(ride.get("reason"))) in logged[1] if kind == "path" else "(traced)" in logged[1]),
               json.dumps(logged)[:400])
        T.close_all(d)
        report(f"chart choice {query}: Escape restores the page exactly", d.execute_script("return document.body.innerHTML") == before)
    # A line with few turning points (the all-time chart's steady climb) still gets several landings
    # along it, so the ride follows it rather than leaping it in a bound or two.
    T.load_page(d, QUOTE, query="?charts=two")
    d.execute_script(T.QUOTE_JS)
    got = d.execute_script("""const c = FrogbotQuote.findChart(document.querySelector('section.panel'));
      const r = c && FrogbotQuote.chartRide(c); return r && { kind: r.kind, turning: r.turning, landings: r.landings.map(p => [Math.round(p.x), Math.round(p.y)]) };""")
    xs = [x for x, _ in (got or {}).get("landings", [])]
    gaps = [b - a for a, b in zip(xs, xs[1:])]
    report("a steady climb (few turning points) is ridden in 6 or more landings along the line, none of them a leap over half the chart",
           got and got["kind"] == "svg" and 6 <= len(xs) <= 12 and gaps and max(gaps) < 0.5 * (xs[-1] - xs[0]), json.dumps(got))


def nothing_from_chart(d):
    """The card (its text, without the capture time), and the CSV, are the same with either chart or none."""
    seen = {}
    for query in ("?chart=none", "", "?chart=canvas"):
        _, done, st, _ = ride_run(d, QUOTE, query, speed="quick")
        c = T.card(d)
        text = re.sub(r"Captured \d{1,2}:\d{2}\s?[AP]M", "Captured", c["text"] if c else "")
        got = T.download_csv(d)
        rows = [r for r in got[1]] if got else None
        if rows:
            for r in rows:
                for k in ("captured", "captured_at", "page_url"):
                    r.pop(k, None)
        seen[query or "svg"] = (text, json.dumps(rows, sort_keys=True), (st.get("ride") or {}).get("kind"))
        T.close_all(d)
    (none_text, none_csv, none_kind), (svg_text, svg_csv, _), (cv_text, cv_csv, _) = seen["?chart=none"], seen["svg"], seen["?chart=canvas"]
    report("nothing from the chart: with no chart, no ride", none_kind is None)
    report("nothing from the chart: the card (stats, context lines, history figures) is the same with the SVG chart, the canvas chart and none",
           none_text == svg_text == cv_text, T.difference(none_text, svg_text) if none_text != svg_text else T.difference(none_text, cv_text))
    report("nothing from the chart: the CSV is the same with either chart or none", none_csv == svg_csv == cv_csv and none_csv != "null",
           T.difference(none_csv, svg_csv) if none_csv != svg_csv else T.difference(none_csv, cv_csv))


def crypto_check(d):
    before, done, st, w = ride_run(d, CRYPTO, speed="quick")
    ride = st.get("ride") or {}
    report("crypto.html: the canvas line (on a dark chart) is traced and ridden", done and ride.get("kind") == "canvas" and 5 <= len(ride.get("landings", [])) <= 12 and len(w["ripples"]) == len(ride["landings"]),
           json.dumps({k: ride.get(k) for k in ("kind", "reason", "landings")}))
    T.close_all(d)
    report("crypto.html: Escape restores the page exactly", d.execute_script("return document.body.innerHTML") == before)


CORPUS_RIDES = ("google-meta", "google-spy", "coinmarketcap-btc", "yahoo-meta-quote", "yahoo-meta-history")
CORPUS_GIFS = ("google-meta", "coinmarketcap-btc")


def corpus_checks(d):
    for name, short, no_scripts, _ in T.CORPUS_QUOTES:
        if short not in CORPUS_RIDES:
            continue
        path = CORPUS / name
        if not path.exists():
            skip(f"corpus: {name} not found")
            continue
        # Consent popups saved with the pages are hidden (from <head>) for the GIFs.
        before, done, st, w = ride_run(d, path, gif=f"ride-corpus-{short}" if short in CORPUS_GIFS else None, corpus=True, no_scripts=no_scripts,
                                       extra_js=T.HIDE_CONSENT if short in CORPUS_GIFS else "")
        ride = st.get("ride")
        if ride:
            info(f"{short}: {'traced (' + ride['kind'] + ')' if ride['kind'] in ('svg', 'canvas') else 'fallback (' + str(ride['reason']) + ')'}; {len(ride['landings'])} landings; "
                 f"ripples {ride['ripples']}; {ride['ms'] // (SLOWDOWN if short in CORPUS_GIFS else 1)}ms")
        else:
            info(f"{short}: no chart found, no ride")
        report(f"corpus {short}: the run finishes{', after the ride' if ride else ''}", done and (not ride or st["chartHops"] == len(ride["landings"])), json.dumps(ride)[:300])
        T.close_all(d)
        after = T.without_iframes(d.execute_script("return document.body.innerHTML"))
        report(f"corpus {short}: Escape restores the page exactly", after == T.without_iframes(before), T.difference(T.without_iframes(before), after))


def main():
    d = make_driver()
    try:
        ride_checks(d, "svg", "", "svg")
        ride_checks(d, "canvas", "?chart=canvas", "canvas")
        quick_and_reduced(d)
        fallback_checks(d)
        choice_checks(d)
        nothing_from_chart(d)
        crypto_check(d)
        corpus_checks(d)
    finally:
        d.quit()
    finish()


if __name__ == "__main__":
    main()
