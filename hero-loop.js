/*!
 * Hero Loops player: <hero-loop> web component.
 *
 *   <script src="hero-loop.js" defer></script>
 *   <hero-loop src="/loops/a02-twisted-spine/ice/"></hero-loop>                    opaque video
 *   <hero-loop src="/loops/a02-twisted-spine/ice/" background="#0b1f3a"></hero-loop>  transparent video on your colour
 *
 * Attributes
 *   src         folder of the loop (with manifest.json) or the manifest URL itself
 *   background  any CSS background (colour, gradient, image). Switches to the transparent version: where the loop
 *               ships a glow + filter file, the glass is drawn as  background x filter + glow  (two canvases with
 *               CSS blend modes), so tinted glass keeps its colour on any background; otherwise the alpha video.
 *   glass       with a glow + filter loop: "auto" (default) keeps the render's studio look inside the glass on dark
 *               backgrounds (real tinted glass would go dark there) and filters your colour on light ones;
 *               "lit" always keeps the studio look; "clear" always filters the background like real glass
 *   transparent show the transparent video with no background (the page shows through)
 *   focus       CSS object-position for cropping, e.g. "right center" (default: from the manifest layout)
 *   fit         "cover" (default) or "contain"
 *   mobile      "auto" (default): the portrait 9:16 version when the element itself is taller than wide
 *               (so a wide hero on a phone still gets the 16:9 version); "always" or "never" to force it
 *   paused      start paused
 *   loading     "lazy": fetch nothing until the element is within about a screen of the viewport (galleries)
 *
 * Behaviour: autoplay muted inline loop; pauses when off-screen or the tab is hidden; shows the
 * still poster for visitors who ask for reduced motion; picks AV1 where supported, H.264 otherwise;
 * transparent: VP9-alpha WebM (Chrome, Edge, Firefox) or HEVC-alpha (Safari, iOS).
 * glow + filter: one stacked AV1/H.264 video (glow on top, filter below), decoded once and painted to both canvases
 * in the same frame callback, so the layers can never drift apart; a busy machine only drops frames.
 */
(() => {
  if (typeof window === "undefined" || customElements.get("hero-loop")) return;

  const isAppleWebKit = () => {
    const ua = navigator.userAgent;
    const iOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return iOS || (/Safari\//.test(ua) && !/Chrome|Chromium|Edg\/|OPR\/|Firefox/.test(ua));
  };
  const reducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canAV1 = () => {
    const v = document.createElement("video");
    return v.canPlayType('video/webm; codecs="av01.0.08M.10"') !== "" ;
  };
  const canBlend = () => typeof CSS !== "undefined" && CSS.supports("mix-blend-mode", "plus-lighter") &&
    CSS.supports("mix-blend-mode", "multiply");
  /** CSS object-position (keywords or percentages) -> [x, y] in 0..1 */
  const focusXY = (f) => {
    let x = null, y = null; const rest = [];
    for (const t of String(f).trim().split(/\s+/)) {
      if (t === "left") x = 0; else if (t === "right") x = 1; else if (t === "top") y = 0; else if (t === "bottom") y = 1;
      else if (t.endsWith("%") && !isNaN(parseFloat(t))) rest.push(parseFloat(t) / 100); else rest.push(0.5);
    }
    if (x === null) x = rest.shift() ?? 0.5;
    if (y === null) y = rest.shift() ?? 0.5;
    return [x, y];
  };
  /** Average brightness (0..1, display values) of the colours in a computed background; null if it has none. */
  const brightness = (el) => {
    const cs = getComputedStyle(el);
    const cols = `${cs.backgroundColor} ${cs.backgroundImage}`.match(/rgba?\([^)]*\)/g) || [];
    const ys = cols.map(c => c.match(/[\d.]+/g).map(Number))
      .filter(n => n.length < 4 || n[3] > 0.05)
      .map(([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
    return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null;
  };
  const manifests = new Map();

  class HeroLoop extends HTMLElement {
    static get observedAttributes() { return ["src", "background", "transparent", "focus", "fit", "mobile", "glass"]; }

    constructor() {
      super();
      const root = this.attachShadow({ mode: "open" });
      root.innerHTML = `
        <style>
          :host { display: block; position: relative; overflow: hidden; contain: content; }
          .bg, video, img, canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
          canvas { display: none; }
          :host([data-gf]) canvas { display: block; }
          :host([data-gf]) video { opacity: 0; }
          .filter { mix-blend-mode: multiply; }
          .glow { mix-blend-mode: plus-lighter; }
          video, img { object-fit: var(--fit, cover); object-position: var(--focus, center); display: block; }
          img { opacity: 0; transition: opacity .4s; }
          img.show { opacity: 1; }
        </style>
        <div class="bg" part="background"></div>
        <img part="poster" alt="" aria-hidden="true">
        <video part="video" muted loop playsinline autoplay disablepictureinpicture disableremoteplayback
               preload="auto" aria-hidden="true" tabindex="-1"></video>
        <canvas class="filter" part="filter" aria-hidden="true"></canvas>
        <canvas class="glow" part="glow" aria-hidden="true"></canvas>`;
      this.$bg = root.querySelector(".bg");
      this.$img = root.querySelector("img");
      this.$video = root.querySelector("video");
      this.$video.muted = true;
      this.$filter = root.querySelector(".filter");
      this.$glow = root.querySelector(".glow");
      this._visible = true;
    }

    connectedCallback() {
      this._io = new IntersectionObserver(([e]) => { this._visible = e.isIntersecting; this._sync(); },
                                          { threshold: 0.05 });
      this._io.observe(this);
      // loading="lazy": a wider observer that starts the first load shortly before the element scrolls in
      if (this.getAttribute("loading") === "lazy" && !this._near) {
        this._lazyIo = new IntersectionObserver(([e]) => {
          if (!e.isIntersecting) return;
          this._near = true;
          this._lazyIo.disconnect();
          this._load();
        }, { rootMargin: "600px 0px" });
        this._lazyIo.observe(this);
      }
      this._onVis = () => this._sync();
      document.addEventListener("visibilitychange", this._onVis);
      this._onMq = () => this._load();
      // load once the element has a size, then re-pick only when its shape flips between portrait and landscape
      this._ro = new ResizeObserver(() => {
        if (this._gf) this._gfSize();
        const p = this._portrait();
        if (p !== null && (this._waiting || p !== this._wasPortrait)) this._load();
      });
      this._ro.observe(this);
      this._rm = window.matchMedia("(prefers-reduced-motion: reduce)");
      this._rm.addEventListener?.("change", this._onMq);
      this._load();
    }

    disconnectedCallback() {
      this._io?.disconnect();
      this._lazyIo?.disconnect();
      this._ro?.disconnect();
      document.removeEventListener("visibilitychange", this._onVis);
      this._gfStop();
      this._rm?.removeEventListener?.("change", this._onMq);
      this.$video.pause();
    }

    attributeChangedCallback() { if (this.isConnected) this._load(); }

    /** Taller than wide, from the element's layout size (not its on-screen box, so entrance animations
     *  and transforms can't fool it). null = no size yet: wait for the ResizeObserver instead of guessing. */
    _portrait() {
      const w = this.offsetWidth, h = this.offsetHeight;
      return w && h ? h > w : null;
    }

    async _manifest() {
      let src = this.getAttribute("src") || "";
      const url = new URL(/\.json($|\?)/.test(src) ? src : src.replace(/\/?$/, "/manifest.json"), document.baseURI);
      if (!manifests.has(url.href)) manifests.set(url.href, fetch(url).then(r => {
        if (!r.ok) throw new Error(`hero-loop: cannot load ${url}`);
        return r.json();
      }));
      return { m: await manifests.get(url.href), base: new URL(".", url) };
    }

    async _load() {
      if (this.getAttribute("loading") === "lazy" && !this._near) return;   // the lazy observer calls back
      const token = (this._token = {});
      let m, base;
      try { ({ m, base } = await this._manifest()); } catch (e) { console.warn(e); return; }
      if (token !== this._token) return;

      const pref = this.getAttribute("mobile") || "auto";
      const portrait = this._portrait();
      // "auto" needs the element's shape: if it has no size yet, the ResizeObserver loads it once it does
      this._waiting = pref === "auto" && portrait === null;
      if (this._waiting) return;
      this._wasPortrait = portrait;
      const wantMobile = pref === "always" || (pref === "auto" && portrait);
      const v = (wantMobile && m.sources.mobile) || m.sources.desktop;
      const bg = this.getAttribute("background");
      const alpha = bg !== null || this.hasAttribute("transparent");

      this.$bg.style.background = bg || "";
      this.style.setProperty("--fit", this.getAttribute("fit") || "cover");
      const focus = this.getAttribute("focus") || m.focus || "center";
      this.style.setProperty("--focus", focus);
      this._focus = focusXY(focus);

      // glow + filter: only over a background we draw ourselves (the blend stays inside this element)
      let gf = bg !== null && !this.hasAttribute("transparent") && v.glowfilter && canBlend() ? v.glowfilter : null;
      if (gf && gf.lit) {
        const glass = this.getAttribute("glass") || "auto";
        const y = glass === "auto" ? brightness(this.$bg) : null;
        // "prefer: lit" (dark-studio loops such as Cell Stream Mono): the store look on every background
        if (glass === "lit" || (glass === "auto" && gf.prefer === "lit") || (y !== null && y < 0.4)) gf = { ...gf, ...gf.lit };
      }
      this._gfStop();
      this.toggleAttribute("data-gf", !!gf);
      const file = gf ? (canAV1() ? gf.av1 : gf.h264)
        : alpha ? (isAppleWebKit() ? v.alpha_hevc : v.alpha_webm) : (canAV1() ? v.av1 : v.h264);
      const poster = new URL(gf ? gf.poster : alpha ? v.poster.alpha_webp : v.poster.webp, base).href;
      if (gf) {
        this.$img.removeAttribute("src");
        this.$video.removeAttribute("poster");
        this._gfStart(gf, poster, token);
      } else {
        this.$img.src = poster;
        this.$video.poster = poster;
      }

      if (reducedMotion()) {           // still image only; no video download
        this.$video.removeAttribute("src");
        this.$video.load();
        this.$video.hidden = true;
        if (!gf) this.$img.classList.add("show");
        return;
      }
      this.$video.hidden = false;
      this.$img.classList.remove("show");
      const url = new URL(file, base).href;
      if (this.$video.src !== url) {
        this.$video.src = url;
        this.$video.load();
      }
      this._sync();
    }

    _sync() {
      const v = this.$video;
      if (v.hidden || !v.src) return;
      const run = this._visible && !document.hidden && !this.hasAttribute("paused");
      if (run) v.play().catch(() => {}); else v.pause();
    }

    /** Glow + filter: size the canvases to the element, paint the poster, then every new video frame. */
    _gfStart(meta, poster, token) {
      this._gf = { meta, token, src: null };
      this._cf = this.$filter.getContext("2d");
      this._cg = this.$glow.getContext("2d");
      this._gfSize();
      const img = new Image();
      img.onload = () => { if (this._gf && this._gf.token === token && !this._gf.src) this._gfDraw(img, img.naturalWidth); };
      img.src = poster;
      const v = this.$video;
      const tick = () => {
        if (!this._gf || this._gf.token !== token) return;
        if (v.readyState >= 2 && v.videoWidth) this._gfDraw(v, v.videoWidth);
        this._gf.cb = "requestVideoFrameCallback" in v ? v.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
      };
      tick();
    }

    _gfStop() {
      if (!this._gf) return;
      const v = this.$video;
      if ("cancelVideoFrameCallback" in v && this._gf.cb) v.cancelVideoFrameCallback(this._gf.cb);
      cancelAnimationFrame(this._gf.cb);
      this._gf = null;
    }

    _gfSize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // the box in device pixels; _gfDraw sizes the canvases from it (and resizes them only when it has to)
      this._boxW = Math.max(1, Math.round(this.offsetWidth * dpr));
      this._boxH = Math.max(1, Math.round(this.offsetHeight * dpr));
      if (this._gf?.src) this._gfDraw(this._gf.src, this._gf.srcW);
    }

    _gfDraw(src, srcW) {
      const g = this._gf, m = g.meta;
      g.src = src; g.srcW = srcW;
      const sh = m.height, fit = this.getAttribute("fit") === "contain" ? Math.min : Math.max;
      // never more canvas pixels than the video has: stretching 1080p into a larger canvas adds no detail, and on a
      // machine without graphics acceleration it costs most of a frame (the browser stretches the canvas for free)
      const up = Math.max(fit(this._boxW / srcW, this._boxH / sh), 1);
      const W = Math.max(1, Math.round(this._boxW / up)), H = Math.max(1, Math.round(this._boxH / up));
      for (const c of [this.$filter, this.$glow]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const k = fit(W / srcW, H / sh);
      const [fx, fy] = this._focus || [0.5, 0.5];
      const dw = srcW * k, dh = sh * k, dx = (W - dw) * fx, dy = (H - dh) * fy;
      // same frame into both layers, in one call: they can't show different frames
      this._cf.clearRect(0, 0, W, H);
      this._cf.drawImage(src, 0, m.filter_y, srcW, sh, dx, dy, dw, dh);
      this._cg.clearRect(0, 0, W, H);
      this._cg.drawImage(src, 0, m.glow_y, srcW, sh, dx, dy, dw, dh);
    }

    /** Pause / resume from your own code. */
    play() { this.removeAttribute("paused"); this._sync(); }
    pause() { this.setAttribute("paused", ""); this._sync(); }
  }

  customElements.define("hero-loop", HeroLoop);
})();
