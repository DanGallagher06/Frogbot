// Frogbot: the frog sprite, its movement and its tongue.
// Injected before main.js. Defines a single global, window.Frogbot.
// All positions are document coordinates (viewport rect + scroll offsets), except after
// hopToFixed(), when the frog is position: fixed and positions are viewport coordinates.
(() => {
  // Re-injection (clicking the button again) must not redefine the global.
  if (window.Frogbot) return;

  const FROG_SIZE = 46;
  const TOP_MARGIN = 16;
  // Gap between the frog and the edge of the target it lands next to: the tongue's flick.
  const TONGUE_REACH = 70;
  const MIN_TONGUE_REACH = 30; // shrink to this before giving up on the left side
  const TONGUE_POKE = 12; // how far past the target's edge the tongue tip reaches
  const MOUTH_OFFSET = 14; // distance from the frog's centre to its mouth

  const HOP_MS = 280; // snappy (step 24)
  const TURN_MS = 150;
  // Tongue extend/retract time per direction: ~150ms at TONGUE_REACH, clamped.
  const TONGUE_MS = 120;
  const TONGUE_MIN_MS = 80;
  const TONGUE_MAX_MS = 200;
  const QUICK_FLICK_RATIO = 0.6; // extra flicks at the same target are quicker
  const QUICK_FLICK_MIN_MS = 70;
  const SCROLL_SETTLE_MS = 100;
  const SCROLL_MAX_MS = 1500;
  const SCROLL_START_GRACE_MS = 600;
  // The chart ride (Trade Analysis, step 27).
  const RIDE_LIFT = 17; // the frog's centre above the line, so it sits on it
  const RIDE_TILT = 15; // degrees, at most, with the slope
  const RIPPLE_MS = 400;
  const RIDE_STEPS = 10; // keyframes per hop, along its arc
  const RIDE_FRAME_MS = 24; // a hop's start and finish take about this much more than its animation

  // Same artwork as assets/frog.svg, inlined so the legs can be animated with CSS
  // and no web_accessible_resources are needed. Faces down the page.
  // FROG_SVG_START: generated from assets/frog.svg by tools/sync_frog_svg.py; don't edit by hand.
  const FROG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" focusable="false">
      <g class="frogbot-leg frogbot-leg-back-left" id="frogbot-leg-back-left" fill="none" stroke="#1F6B4A" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="62,34 84,46 82,24 91,16"/>
      </g>
      <g class="frogbot-leg frogbot-leg-back-right" id="frogbot-leg-back-right" fill="none" stroke="#1F6B4A" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="38,34 16,46 18,24 9,16"/>
      </g>
      <g class="frogbot-leg frogbot-leg-front-left" id="frogbot-leg-front-left" fill="none" stroke="#1F6B4A" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="64,64 78,72 80,84"/>
      </g>
      <g class="frogbot-leg frogbot-leg-front-right" id="frogbot-leg-front-right" fill="none" stroke="#1F6B4A" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="36,64 22,72 20,84"/>
      </g>
      <g class="frogbot-body">
        <ellipse cx="50" cy="51" rx="24" ry="25" fill="#1F6B4A"/>
        <circle cx="35" cy="68" r="9" fill="#1F6B4A"/>
        <circle cx="65" cy="68" r="9" fill="#1F6B4A"/>
        <line x1="50" y1="31" x2="50" y2="60" stroke="#2F8A60" stroke-width="2.5" stroke-linecap="round"/>
      </g>
      <g class="frogbot-eyes">
        <circle cx="35" cy="68" r="5" fill="#E8F3EC"/>
        <circle cx="65" cy="68" r="5" fill="#E8F3EC"/>
      </g>
    </svg>`;
  // FROG_SVG_END

  let frogEl = null;
  let cleanups = [];
  let animations = new Set();
  // Bumped on every show() and remove(), so work started for an old frog stops.
  let generation = 0;
  // Frog centre and rotation. Rotation 0 means facing down the page.
  const state = { x: 0, y: 0, angle: 0, fixed: false };

  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // "Quick hop" (the popup's Frog speed): the same hops and flicks, QUICK times faster, and
  // scrolls that jump. Reduced motion keeps its own instant movement either way.
  const QUICK = 6;
  const quick = () => window.__frogbotSpeed === "quick" && !reducedMotion();
  // The mode's pace (shared/modes.js, set by main.js with setPace): how much faster than the full
  // show it moves. Quick hop and reduced motion take precedence.
  let pace = 1;
  const duration = (ms) => (reducedMotion() ? 1 : quick() ? Math.max(1, Math.round(ms / QUICK)) : Math.max(1, Math.round(ms / pace)));
  const scrollBehavior = () => (reducedMotion() || quick() ? "auto" : "smooth");

  function cancelledError() {
    return new DOMException("Frogbot was removed", "AbortError");
  }

  // Throws if the frog this work was started for has gone.
  function checkAlive(gen) {
    if (gen !== generation || !frogEl) throw cancelledError();
  }

  function addFrogbotElement(className) {
    const el = document.createElement("div");
    el.className = className;
    el.setAttribute("data-frogbot", "");
    el.setAttribute("aria-hidden", "true");
    // Appended to <html> so it is positioned against the document itself,
    // not the viewport and not a host-styled <body>.
    document.documentElement.appendChild(el);
    return el;
  }

  // Runs a Web Animation that remove() can cancel. Rejects with AbortError if cancelled.
  async function animate(el, keyframes, options) {
    const animation = el.animate(keyframes, { fill: "none", ...options });
    animations.add(animation);
    try {
      await animation.finished;
    } finally {
      animations.delete(animation);
    }
  }

  const translateFor = (x, y) => `${x - FROG_SIZE / 2}px ${y - FROG_SIZE / 2}px`;

  function docRect(element) {
    const r = element.getBoundingClientRect();
    return {
      left: r.left + window.scrollX,
      top: r.top + window.scrollY,
      right: r.right + window.scrollX,
      bottom: r.bottom + window.scrollY,
      width: r.width,
      height: r.height,
    };
  }

  // Resolves once scrolling has stopped for SCROLL_SETTLE_MS, or after SCROLL_MAX_MS.
  // With `targetY`, it also waits for the scroll to start: on a busy page a smooth scroll
  // can begin well after it was requested, which would otherwise look "settled".
  function waitForScrollToSettle(gen, targetY) {
    return new Promise((resolve) => {
      const start = performance.now();
      const startY = window.scrollY;
      let lastX = window.scrollX;
      let lastY = window.scrollY;
      let lastChange = start;
      const poll = () => {
        const now = performance.now();
        if (window.scrollX !== lastX || window.scrollY !== lastY) {
          lastX = window.scrollX;
          lastY = window.scrollY;
          lastChange = now;
        }
        const started =
          targetY === undefined ||
          window.scrollY !== startY ||
          Math.abs(window.scrollY - targetY) < 2 ||
          now - start >= SCROLL_START_GRACE_MS; // the page may refuse to scroll
        const settled = started && now - lastChange >= (quick() ? SCROLL_SETTLE_MS / QUICK : SCROLL_SETTLE_MS / pace);
        if (settled || now - start >= SCROLL_MAX_MS || gen !== generation) {
          resolve();
        } else {
          requestAnimationFrame(poll);
        }
      };
      requestAnimationFrame(poll);
    });
  }

  // TONGUE_REACH to the left of the element, vertically centred. If the page's left edge
  // is closer, the gap shrinks (down to MIN_TONGUE_REACH); failing that, land above.
  function landingSpotFor(element) {
    const rect = docRect(element);
    const roomOnLeft = rect.left - window.scrollX - FROG_SIZE;
    const gap = Math.min(TONGUE_REACH, roomOnLeft);
    if (gap >= MIN_TONGUE_REACH) {
      return { x: rect.left - gap - FROG_SIZE / 2, y: rect.top + rect.height / 2 };
    }
    return {
      x: rect.left + Math.min(rect.width / 2, FROG_SIZE),
      y: Math.max(rect.top - TONGUE_REACH - FROG_SIZE / 2, FROG_SIZE / 2),
    };
  }

  function mouthPosition() {
    const rad = (state.angle * Math.PI) / 180;
    // The mouth is straight "down" in the artwork, rotated with the frog.
    return {
      x: state.x - Math.sin(rad) * MOUTH_OFFSET,
      y: state.y + Math.cos(rad) * MOUTH_OFFSET,
    };
  }

  // The hop itself: a leap to `spot` with the legs stretched (ms: a shorter hop, along a chart).
  async function jump(spot, gen, ms = HOP_MS) {
    const from = translateFor(state.x, state.y);
    const mid = translateFor((state.x + spot.x) / 2, (state.y + spot.y) / 2);
    const to = translateFor(spot.x, spot.y);
    const keyframes = reducedMotion()
      ? [{ translate: from }, { translate: to }]
      : [
          { translate: from, scale: 1 },
          { translate: mid, scale: 1.12 },
          { translate: to, scale: 1 },
        ];

    const frog = frogEl;
    state.x = spot.x;
    state.y = spot.y;
    frog.style.translate = to;
    // Swaps the legs from "tucked" to "stretched" (see frogbot.css).
    frog.classList.add("frogbot-hopping");
    try {
      await animate(frog, keyframes, { duration: duration(ms), easing: "cubic-bezier(0.45, 0, 0.2, 1)" });
    } finally {
      frog.classList.remove("frogbot-hopping");
    }
    checkAlive(gen);
  }

  // The shortest turn from `from` to `to` (degrees), as an angle near `from`.
  const nearestAngle = (from, to) => from + ((((to - from) % 360) + 540) % 360) - 180;

  // A ring that spreads and fades where the frog lands on the chart: green after a rise, coral after
  // a fall, grey when flat. Removed when it has faded (or with the frog).
  function ripple(at, kind, ms) {
    const ring = addFrogbotElement(`frogbot-ripple frogbot-ripple-${kind}`);
    ring.style.translate = `${at.x}px ${at.y}px`;
    animate(ring, [{ scale: 0.3, opacity: 0.9 }, { scale: 1.7, opacity: 0 }], { duration: ms, easing: "ease-out" })
      .catch(() => {})
      .finally(() => ring.remove());
    return ring;
  }

  // Frogbot's own artwork (SVG markup in this extension's code, never the page's) as SVG elements,
  // built node by node. Pages that enforce Trusted Types (require-trusted-types-for 'script', as
  // Google Finance does) refuse any HTML string set with innerHTML, from content scripts too, so
  // nothing in Frogbot sets one. Handles what the artwork uses: elements, attributes (in double
  // quotes, with &amp; &lt; &gt; &quot;), comments; text between tags is ignored.
  const SVG_NS = "http://www.w3.org/2000/svg";
  const unescapeAttr = (v) => v.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  function buildArt(markup) {
    const root = document.createDocumentFragment();
    const stack = [root];
    const tag = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+\s*=\s*"[^"]*")*)\s*(\/?)>/g;
    let m;
    while ((m = tag.exec(markup))) {
      if (!m[2]) continue; // a comment
      if (m[1]) {
        if (stack.length > 1) stack.pop();
        continue;
      }
      const el = document.createElementNS(SVG_NS, m[2]);
      for (const [, name, value] of m[3].matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) {
        if (name === "xmlns" || name.startsWith("xmlns:")) continue;
        el.setAttribute(name, unescapeAttr(value));
      }
      stack[stack.length - 1].appendChild(el);
      if (!m[4]) stack.push(el);
    }
    return root;
  }

  window.Frogbot = {
    // Replaces an element's contents with Frogbot artwork (SVG markup); returns the element.
    setArt(el, markup) {
      el.replaceChildren(buildArt(markup));
      return el;
    },

    isShowing() {
      return Boolean(frogEl && frogEl.isConnected);
    },

    // Shows the frog centred on `at` ({x, y} in document coordinates), or at the
    // top centre of the page if no position is given.
    show(at) {
      if (this.isShowing()) return frogEl;

      generation += 1;
      frogEl = addFrogbotElement("frogbot-frog");
      Frogbot.setArt(frogEl, FROG_SVG);

      state.x = at ? at.x : window.scrollX + document.documentElement.clientWidth / 2;
      state.y = at ? Math.max(at.y, FROG_SIZE / 2) : TOP_MARGIN + FROG_SIZE / 2;
      state.angle = 0;
      state.fixed = false;
      frogEl.style.translate = translateFor(state.x, state.y);
      frogEl.style.rotate = "0deg";

      return frogEl;
    },

    // If the frog is outside the window, smoothly scroll it into view; resolves once
    // the scroll has settled.
    async bringIntoView() {
      const gen = generation;
      checkAlive(gen);
      const r = frogEl.getBoundingClientRect();
      const fitsX = r.left >= 0 && r.right <= innerWidth;
      if (r.top >= 0 && r.bottom <= innerHeight && fitsX) return;
      // scrollIntoView() ignores the translate property the frog is placed with,
      // so scroll to its document coordinates directly.
      const maxY = document.documentElement.scrollHeight - innerHeight;
      const top = Math.min(Math.max(0, state.y - innerHeight / 2), Math.max(0, maxY));
      window.scrollTo({
        top,
        left: fitsX ? scrollX : Math.max(0, state.x - innerWidth / 2),
        behavior: scrollBehavior(),
      });
      await waitForScrollToSettle(gen, top);
      checkAlive(gen);
      // Some pages ignore a smooth scroll while their own scripts are busy; jump instead.
      const after = frogEl.getBoundingClientRect();
      if (after.top < 0 || after.bottom > innerHeight) {
        window.scrollTo({ top, left: scrollX, behavior: "auto" });
        await waitForScrollToSettle(gen);
        checkAlive(gen);
      }
    },

    // Moves the frog straight to a spot (no hop), e.g. when the page shifts under it.
    placeAt(spot) {
      checkAlive(generation);
      state.x = spot.x;
      state.y = spot.y;
      frogEl.style.translate = translateFor(state.x, state.y);
    },

    // Rotate to face a document coordinate, taking the shortest way round.
    async faceTowards(x, y) {
      const gen = generation;
      checkAlive(gen);
      const dx = x - state.x;
      const dy = y - state.y;
      if (Math.hypot(dx, dy) < 1) return;

      // atan2 measures from the +x axis; the artwork faces +y, hence the -90.
      const target = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
      const delta = ((((target - state.angle) % 360) + 540) % 360) - 180;
      const from = state.angle;
      state.angle = from + delta;
      frogEl.style.rotate = `${state.angle}deg`;
      await animate(
        frogEl,
        [{ rotate: `${from}deg` }, { rotate: `${state.angle}deg` }],
        { duration: duration(TURN_MS), easing: "ease-out" }
      );
    },

    async hopTo(element) {
      const gen = generation;
      checkAlive(gen);

      element.scrollIntoView({
        behavior: scrollBehavior(),
        block: "center",
      });
      // A quick hop's scroll is a jump: one frame is enough for it to land.
      if (quick()) await new Promise((resolve) => requestAnimationFrame(resolve));
      else await waitForScrollToSettle(gen);
      checkAlive(gen);

      const spot = landingSpotFor(element);
      await this.faceTowards(spot.x, spot.y);
      checkAlive(gen);
      await jump(spot, gen);

      const rect = docRect(element);
      await this.faceTowards(rect.left + rect.width / 2, rect.top + rect.height / 2);
    },

    // Scrolls an element to the middle of the window (as hopTo does) and waits for it to settle.
    async scrollToShow(element) {
      const gen = generation;
      checkAlive(gen);
      const r = element.getBoundingClientRect();
      if (r.top >= 0 && r.bottom <= innerHeight) return;
      element.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
      if (quick()) await new Promise((resolve) => requestAnimationFrame(resolve));
      else await waitForScrollToSettle(gen);
      checkAlive(gen);
    },

    // A hop to a point (document coordinates), e.g. along a price chart; options.ms for a shorter
    // hop, options.face: false to keep facing the way it was.
    async hopToPoint(spot, options = {}) {
      const gen = generation;
      checkAlive(gen);
      if (options.face !== false) await this.faceTowards(spot.x, spot.y);
      checkAlive(gen);
      await jump(spot, gen, options.ms || HOP_MS);
    },

    // The ride along a price chart (Trade Analysis): hops to each landing in turn (points on the
    // line, document coordinates), the first from wherever the frog is. Each hop's time and height
    // grow with its length (small quick hops on flat stretches, bigger leaps on big swings), and
    // all of them together take options.totalMs whatever the chart's width (exactly: Quick hop
    // passes its own). On the line the frog faces the way it's going, tilted with the slope (up to
    // RIDE_TILT). A soft shadow follows it along the line, shrinking and fading in mid-air, and
    // each landing leaves a ripple (options.flat: a rise or fall smaller than this, in px, is flat;
    // Infinity for all grey; options.maxHeight: a lower cap on each hop's height, px). options.onLand(i, { ripple, angle, x, y }) after each landing.
    async ride(landings, options = {}) {
      const gen = generation;
      checkAlive(gen);
      if (!landings.length || state.fixed) return;
      const total = options.totalMs || 2000;
      const flat = options.flat ?? 3;
      const grounds = [{ x: state.x, y: state.y + RIDE_LIFT }, ...landings.slice(0, -1)];
      const lengths = landings.map((p, i) => Math.hypot(p.x - grounds[i].x, p.y - grounds[i].y));
      // Time grows with the square root of the length (as a real leap's would); the first hop, onto
      // the chart from elsewhere, counts as no longer than 300px.
      const weights = lengths.map((d, i) => Math.sqrt(Math.max(4, i ? d : Math.min(d, 300))));
      const sum = weights.reduce((a, b) => a + b, 0);
      const shadow = addFrogbotElement("frogbot-shadow");
      shadow.style.opacity = "0";
      shadow.style.translate = `${landings[0].x}px ${landings[0].y}px`;
      const frog = frogEl;
      // Each hop takes its share of the time that's left (less a frame for starting and finishing
      // it), so the ride keeps to totalMs however busy the page is.
      const began = performance.now();
      let weightLeft = sum;
      try {
        for (let i = 0; i < landings.length; i++) {
          const a = grounds[i];
          const b = landings[i];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const timeLeft = Math.max(0, total - (performance.now() - began));
          const ms = Math.max(30, Math.round((timeLeft * weights[i]) / weightLeft) - RIDE_FRAME_MS);
          weightLeft -= weights[i];
          const height = Math.min(i ? options.maxHeight || 80 : 80, 6 + 0.12 * lengths[i] + 0.4 * Math.abs(dy));
          // Facing: the first hop turns towards where it lands; along the line, the way it's going,
          // tilted with the slope. (The artwork faces down the page: 0deg; facing right is -90deg.)
          const travel = (Math.atan2(dy, dx) * 180) / Math.PI;
          let facing;
          if (i === 0 || Math.abs(dx) < 1) facing = Math.abs(dx) < 1 && i ? state.angle : travel - 90;
          else {
            const base = dx > 0 ? 0 : 180;
            const tilt = Math.max(-RIDE_TILT, Math.min(RIDE_TILT, ((((travel - base) % 360) + 540) % 360) - 180));
            facing = base + tilt - 90;
          }
          const fromAngle = state.angle;
          const toAngle = nearestAngle(fromAngle, facing);
          const frames = [];
          const shadowFrames = [];
          for (let k = 0; k <= RIDE_STEPS; k++) {
            const t = k / RIDE_STEPS;
            const lift = 4 * height * t * (1 - t);
            const gx = a.x + dx * t;
            const gy = a.y + dy * t;
            const air = Math.sin(Math.PI * t);
            frames.push({
              offset: t,
              translate: translateFor(gx, gy - RIDE_LIFT - lift),
              rotate: `${t < 0.25 ? fromAngle + ((toAngle - fromAngle) * t) / 0.25 : toAngle}deg`,
              scale: 1 + 0.08 * air,
            });
            // The shadow is on the line under the frog; on the first hop it only appears as the frog
            // arrives.
            shadowFrames.push(i === 0
              ? { offset: t, translate: `${b.x}px ${b.y}px`, scale: 1, opacity: 0.32 * t * t }
              : { offset: t, translate: `${gx}px ${gy}px`, scale: 1 - 0.55 * air, opacity: 0.32 * (1 - 0.7 * air) });
          }
          state.x = b.x;
          state.y = b.y - RIDE_LIFT;
          state.angle = toAngle;
          frog.style.translate = translateFor(state.x, state.y);
          frog.style.rotate = `${toAngle}deg`;
          shadow.style.translate = `${b.x}px ${b.y}px`;
          shadow.style.opacity = "0.32";
          frog.classList.add("frogbot-hopping");
          try {
            await Promise.all([
              animate(frog, frames, { duration: ms, easing: "linear" }),
              animate(shadow, shadowFrames, { duration: ms, easing: "linear" }),
            ]);
          } finally {
            frog.classList.remove("frogbot-hopping");
          }
          checkAlive(gen);
          const kind = i === 0 ? "flat" : dy < -flat ? "rise" : dy > flat ? "fall" : "flat";
          ripple(b, kind, options.rippleMs || RIPPLE_MS);
          if (options.onLand) options.onLand(i, { ripple: kind, angle: toAngle, x: state.x, y: state.y });
        }
      } finally {
        shadow.remove();
      }
    },

    // The last hop, to a spot in the window (viewport coordinates). The frog switches to
    // position: fixed first, so it stays there while the page scrolls.
    async hopToFixed(spot) {
      const gen = generation;
      checkAlive(gen);
      if (!state.fixed) {
        state.x -= window.scrollX;
        state.y -= window.scrollY;
        state.fixed = true;
        frogEl.classList.add("frogbot-fixed");
        frogEl.style.translate = translateFor(state.x, state.y);
      }
      await this.faceTowards(spot.x, spot.y);
      checkAlive(gen);
      await jump(spot, gen);
    },

    // Where the frog's mouth is (document coordinates, or viewport ones once fixed).
    mouthPosition() {
      return mouthPosition();
    },

    // The frog artwork, for the stat card's header.
    svg() {
      return FROG_SVG;
    },

    // Flick the tongue to the element's nearest edge; onHit runs at full extension.
    // options.quick: a shorter flick, for extra catches at the same target.
    async tongueTo(element, onHit, options = {}) {
      const gen = generation;
      checkAlive(gen);

      const mouth = mouthPosition();
      const rect = docRect(element);
      const nearX = Math.min(Math.max(mouth.x, rect.left), rect.right);
      const nearY = Math.min(Math.max(mouth.y, rect.top), rect.bottom);
      const dx = nearX - mouth.x;
      const dy = nearY - mouth.y;
      const distance = Math.hypot(dx, dy);
      // If the mouth is already over the element, point the way the frog faces.
      const angle =
        distance > 0.5 ? (Math.atan2(dy, dx) * 180) / Math.PI : state.angle + 90;
      // Aim just inside the nearest edge so the tip visibly touches the text.
      const length = distance + TONGUE_POKE;
      // At a normal landing the mouth is TONGUE_REACH plus the mouth's inset from the
      // frog's edge away from the target; that distance takes TONGUE_MS.
      const normalDistance = TONGUE_REACH + FROG_SIZE / 2 - MOUTH_OFFSET;
      let flickMs = Math.min(
        Math.max((TONGUE_MS * distance) / normalDistance, TONGUE_MIN_MS),
        TONGUE_MAX_MS
      );
      if (options.quick) flickMs = Math.max(QUICK_FLICK_MIN_MS, flickMs * QUICK_FLICK_RATIO);

      const tongue = addFrogbotElement("frogbot-tongue");
      tongue.style.translate = `${mouth.x}px ${mouth.y - 3}px`;
      tongue.style.rotate = `${angle}deg`;
      try {
        tongue.style.width = `${length}px`;
        await animate(tongue, [{ width: "0px" }, { width: `${length}px` }], {
          duration: duration(flickMs),
          easing: "ease-out",
        });
        checkAlive(gen);
        if (onHit) onHit(element);
        tongue.style.width = "0px";
        await animate(tongue, [{ width: `${length}px` }, { width: "0px" }], {
          duration: duration(flickMs),
          easing: "ease-in",
        });
      } finally {
        tongue.remove();
      }
    },

    // A small speech bubble under the frog.
    say(text) {
      checkAlive(generation);
      const bubble = addFrogbotElement("frogbot-bubble");
      bubble.textContent = text;
      // Centred under the frog; measured after insertion so the width is known.
      const x = state.x - bubble.offsetWidth / 2;
      bubble.style.translate = `${x}px ${state.y + FROG_SIZE / 2 + 10}px`;
      return bubble;
    },

    // The mode's pace: 1 for the full show, higher for brisker (Quick hop still wins).
    setPace(value) {
      pace = value > 0 ? value : 1;
    },

    // Where the frog is (its centre: document coordinates, or viewport ones once fixed).
    position() {
      return { x: state.x, y: state.y, fixed: state.fixed };
    },

    // Where hopTo() would land next to an element (centre point, document coordinates).
    landingSpotFor(element) {
      return landingSpotFor(element);
    },

    // Register teardown work (e.g. event listeners) to run on remove().
    onRemove(fn) {
      cleanups.push(fn);
    },

    remove() {
      generation += 1;
      frogEl = null;
      for (const animation of animations) animation.cancel();
      animations = new Set();
      const fns = cleanups;
      cleanups = [];
      for (const fn of fns) fn();
      document.querySelectorAll("[data-frogbot]").forEach((el) => el.remove());
    },
  };
})();
