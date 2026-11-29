/* =========================================================
   House of Artemis — scroll-scrubbed WebP sequence hero
   Dual sequence (desktop landscape / mobile 9:16), true HiDPI canvas.
   Zero dependencies: requestAnimationFrame + exponential damping.
   ========================================================= */
const SEQUENCE_CONFIG = {
  breakpoint: 768, // below this width (CSS px) the mobile set is used
  desktop: { frameCount: 96, pathPrefix: 'assets/frames-desktop/frame_', pathSuffix: '.webp', padLength: 4 },
  mobile:  { frameCount: 96, pathPrefix: 'assets/frames-mobile/frame_',  pathSuffix: '.webp', padLength: 4 },

  damping: 8,       // higher = snappier, lower = floatier
  focalX: 0.5,      // 0–1: horizontal anchor when the frame is cropped at the sides
  focalY: 0.55,     // 0–1: vertical anchor when the frame is cropped top and bottom
  maxDpr: 2,        // backing-store cap: razor-sharp on Retina, 60fps on 3x phone GPUs
  concurrency: 6,   // frames downloaded in parallel
  fade: 0.06,       // length of each text stage's fade, in scroll progress
  resizeDebounce: 150
};

(function () {
  'use strict';

  const C = SEQUENCE_CONFIG;
  const track = document.getElementById('sequence-track');
  const canvas = document.getElementById('seqCanvas');
  if (!track || !canvas || !canvas.getContext) return;

  const ctx = canvas.getContext('2d', { alpha: false });
  const sticky = canvas.parentElement;
  const stages = Array.prototype.slice.call(track.querySelectorAll('[data-stage]'));
  const cue = document.getElementById('seqCue');
  const loader = document.getElementById('seqLoader');
  const loaderBar = document.getElementById('seqLoaderBar');
  const loaderPct = document.getElementById('seqLoaderPct');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (t) => t * t * (3 - 2 * t);
  const detectMode = () => (window.innerWidth < C.breakpoint ? 'mobile' : 'desktop');

  /* ---------- Active sequence (only one set is ever downloaded at a time) ---------- */
  let mode = detectMode();
  let seq = null; // { mode, cfg, frames, ready, loaded, queue, generation, pending }
  let generation = 0;

  function createSequence(m) {
    const cfg = C[m];
    return {
      mode: m,
      cfg: cfg,
      frames: new Array(cfg.frameCount),
      ready: new Uint8Array(cfg.frameCount),
      loaded: 0,
      queue: [],
      pending: new Set(),
      generation: ++generation
    };
  }

  const framePath = (cfg, i) => cfg.pathPrefix + String(i + 1).padStart(cfg.padLength, '0') + cfg.pathSuffix;

  let targetProgress = 0;
  let currentProgress = 0;
  let lastDrawnFrame = -1;
  let lastTime = 0;
  let rafId = 0;
  let inView = true;
  let stageCache = [];

  /* ---------- 1. True HiDPI backing store ---------- */
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, C.maxDpr);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;   // resizing the backing store also resets the context state
      canvas.height = h;
    }
  }

  /* ---------- 2. High-quality draw with exact object-fit: cover ---------- */
  function renderFrame(img) {
    if (!img || !img.complete || img.naturalWidth === 0) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0); // work in exact physical backing pixels
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const cw = canvas.width, ch = canvas.height;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    ctx.clearRect(0, 0, cw, ch);

    // Scale so the image covers the canvas, then centre it on the focal point.
    const scale = Math.max(cw / iw, ch / ih);
    const dw = iw * scale, dh = ih * scale;
    const dx = Math.round((cw - dw) * C.focalX);
    const dy = Math.round((ch - dh) * C.focalY);

    ctx.drawImage(img, 0, 0, iw, ih, dx, dy, Math.round(dw), Math.round(dh));
  }

  function nearestReady(index) {
    const r = seq.ready, n = seq.cfg.frameCount;
    if (r[index]) return index;
    for (let d = 1; d < n; d++) {
      const lo = index - d, hi = index + d;
      if (lo >= 0 && r[lo]) return lo;
      if (hi < n && r[hi]) return hi;
    }
    return -1;
  }

  function wantedFrame() {
    return clamp(Math.round(currentProgress * (seq.cfg.frameCount - 1)), 0, seq.cfg.frameCount - 1);
  }

  function draw(force) {
    if (!seq) return;
    const index = nearestReady(wantedFrame());
    if (index === -1) return;
    if (!force && index === lastDrawnFrame) return; // never repaint an identical frame
    renderFrame(seq.frames[index]);
    lastDrawnFrame = index;
  }

  /* ---------- Preloader (active mode only) ---------- */
  function loadFrame(s, i) {
    return new Promise((resolve) => {
      if (s.generation !== generation || s.ready[i]) { resolve(); return; }
      const img = new Image();
      img.decoding = 'async';
      s.pending.add(img);
      const finish = (ok) => {
        s.pending.delete(img);
        if (s.generation !== generation) { resolve(); return; } // sequence was switched away: ignore
        if (ok) {
          s.frames[i] = img;
          s.ready[i] = 1;
        }
        s.loaded++;
        updateLoader(s);
        if (ok) {
          // repaint if this frame is closer to the scroll position than the one on screen
          const wanted = wantedFrame();
          if (lastDrawnFrame === -1 || Math.abs(i - wanted) < Math.abs(lastDrawnFrame - wanted)) draw(true);
        }
        resolve();
      };
      img.onload = () => {
        if (img.decode) img.decode().then(() => finish(true), () => finish(true));
        else finish(true);
      };
      img.onerror = () => finish(false);
      img.src = framePath(s.cfg, i);
    });
  }

  function updateLoader(s) {
    if (!loader) return;
    const pct = Math.round((s.loaded / s.cfg.frameCount) * 100);
    if (loaderPct) loaderPct.textContent = pct + '%';
    if (loaderBar) loaderBar.style.transform = 'scaleX(' + (pct / 100) + ')';
    loader.classList.toggle('is-done', s.loaded >= s.cfg.frameCount);
  }

  // Coarse-to-fine order around a starting frame: scrubbing works early and gets smoother as frames arrive.
  function loadOrder(count, first) {
    const order = [];
    const seen = new Uint8Array(count);
    seen[first] = 1;
    [16, 8, 4, 2, 1].forEach((step) => {
      for (let i = 0; i < count; i += step) {
        if (!seen[i]) { seen[i] = 1; order.push(i); }
      }
    });
    if (!seen[count - 1]) order.push(count - 1);
    return order;
  }

  function preloadRest(s, first) {
    if (loader) { loader.classList.add('is-active'); loader.classList.remove('is-done'); }
    s.queue = loadOrder(s.cfg.frameCount, first);
    const worker = () => {
      if (s.generation !== generation) return Promise.resolve();
      const next = s.queue.shift();
      if (next === undefined) return Promise.resolve();
      return loadFrame(s, next).then(worker);
    };
    for (let k = 0; k < C.concurrency; k++) worker();
  }

  function abortSequence(s) {
    if (!s) return;
    s.queue.length = 0;
    s.pending.forEach((img) => { img.onload = img.onerror = null; img.src = ''; }); // cancel in-flight downloads
    s.pending.clear();
    s.frames.length = 0; // release decoded bitmaps
  }

  // Start (or switch to) a mode: current frame first for instant paint, then the rest of that set only.
  function activate(m, withRest) {
    abortSequence(seq);
    seq = createSequence(m);
    mode = m;
    track.setAttribute('data-seq-mode', m);
    lastDrawnFrame = -1;
    const first = seq.mode === m ? wantedFrame() : 0;
    const s = seq;
    loadFrame(s, first).then(() => {
      if (s.generation !== generation) return;
      draw(true);
      if (withRest) preloadRest(s, first);
    });
  }

  /* ---------- 3. Frame-rate-independent damped scrubbing ---------- */
  function readTarget() {
    const rect = track.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    targetProgress = scrollable > 0 ? clamp(-rect.top / scrollable, 0, 1) : 0;
  }

  function tick(now) {
    rafId = 0;
    const delta = Math.min((now - (lastTime || now)) / 1000, 0.05);
    lastTime = now;

    readTarget();
    const diff = targetProgress - currentProgress;
    currentProgress += diff * (1 - Math.exp(-C.damping * delta));
    if (Math.abs(diff) < 0.0004) currentProgress = targetProgress;

    draw(false);
    choreograph(currentProgress);

    if (inView || Math.abs(targetProgress - currentProgress) > 0.0004) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function start() {
    if (!rafId) {
      lastTime = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  /* ---------- 4. Choreographed copy ---------- */
  function stageState(p, a, b) {
    const f = C.fade;
    let o;
    if (a <= 0) o = 1 - smooth(clamp((p - (b - f)) / f, 0, 1));
    else if (b >= 1) o = smooth(clamp((p - a) / f, 0, 1));
    else o = smooth(clamp((p - a) / f, 0, 1)) * (1 - smooth(clamp((p - (b - f)) / f, 0, 1)));
    let y = 0;
    if (p < a + f && a > 0) y = (1 - smooth(clamp((p - a) / f, 0, 1))) * 28;
    else if (p > b - f && b < 1) y = -smooth(clamp((p - (b - f)) / f, 0, 1)) * 28;
    return { o: o, y: y };
  }

  function choreograph(p) {
    stages.forEach((el, n) => {
      const a = parseFloat(el.getAttribute('data-in'));
      const b = parseFloat(el.getAttribute('data-out'));
      const s = stageState(p, a, b);
      const prev = stageCache[n] || { o: -1, y: -1 };
      if (Math.abs(prev.o - s.o) < 0.002 && Math.abs(prev.y - s.y) < 0.1) return;
      el.style.opacity = s.o.toFixed(3);
      el.style.transform = 'translate3d(0,' + s.y.toFixed(2) + 'px,0)';
      const visible = s.o > 0.5;
      el.style.pointerEvents = visible ? '' : 'none';
      if (visible) el.removeAttribute('inert'); else el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', visible ? 'false' : 'true');
      stageCache[n] = s;
    });
    if (cue) cue.style.opacity = (1 - smooth(clamp(p / 0.08, 0, 1))).toFixed(3);
    const s1 = 1 - smooth(clamp((p - 0.22) / 0.08, 0, 1));
    const s2 = smooth(clamp((p - 0.3) / 0.08, 0, 1)) * (1 - smooth(clamp((p - 0.62) / 0.08, 0, 1)));
    sticky.style.setProperty('--scrim-mid', Math.max(s1, s2).toFixed(3));
  }

  /* ---------- 5. Debounced resize & breakpoint switching ---------- */
  let resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeCanvas();
      const next = detectMode();
      if (next !== mode) {
        activate(next, !reduceMotion.matches);
      } else {
        lastDrawnFrame = -1;
        draw(true);
      }
      start();
    }, C.resizeDebounce);
  }

  function makeStatic() {
    track.classList.add('seq--static');
    stages.forEach((el) => {
      if (el.getAttribute('data-stage') !== '1') el.setAttribute('inert', '');
    });
  }

  /* ---------- Boot ---------- */
  function boot() {
    resizeCanvas();

    if (reduceMotion.matches) {
      makeStatic();
      activate(mode, false); // first frame only, no scrubbing
      window.addEventListener('resize', onResize, { passive: true });
      return;
    }

    activate(mode, true);
    choreograph(0);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        inView = entries[0].isIntersecting;
        if (inView) start();
      }, { rootMargin: '100px 0px' }).observe(track);
    }

    window.addEventListener('scroll', start, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    start();
  }

  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', () => window.location.reload());

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
