// ===================== Shared helpers =====================
const root = document.documentElement;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;   // the visitor asked for less motion
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
window.cssVar = (name) => getComputedStyle(root).getPropertyValue(name).trim();   // read a colour from the stylesheet

// ---------- Light / dark toggle ----------
const currentTheme = () => root.dataset.theme || (darkQuery.matches ? "dark" : "light");
document.querySelectorAll(".theme-toggle").forEach((btn) => {
  const label = () => btn.setAttribute("aria-label", currentTheme() === "dark" ? "Switch to light theme" : "Switch to dark theme");
  label();
  btn.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) { /* private window: just don't remember */ }
    label();
    dispatchEvent(new Event("themechange"));   // drawings listen for this and redraw in the new colours
  });
});
darkQuery.addEventListener?.("change", () => { if (!root.dataset.theme) dispatchEvent(new Event("themechange")); });

// ---------- Scroll progress line ----------
const bar = document.querySelector(".progress");
function progress() {
  const max = document.documentElement.scrollHeight - innerHeight;   // how far the page can scroll
  bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
}
addEventListener("scroll", progress, { passive: true }); addEventListener("resize", progress);

// ===================== A quote I like, in the footer =====================
// Each visit shows one at random from quotes saved in my notes; "another" shows the next.
const QUOTES = [
  ["There's a crack in everything, that's how the light gets in.", "Leonard Cohen"],
  ["It's tempting to hide in small rooms made from quick answers.", "Merlin Sheldrake, Entangled Life"],
  ["We are an ecosystem of collective intelligence.", "Michael Levin"],
  ["In innocence there is no strength against evil, but in it lay strength to do good.", "Ursula K. Le Guin, The Farthest Shore"],
  ["It is good to have an end to journey toward; but it is the journey that matters, in the end.", "Ursula K. Le Guin, The Left Hand of Darkness"],
  ["Only in silence the word, only in dark the light, only in dying life: bright the hawk's flight on the empty sky.", "Ursula K. Le Guin, A Wizard of Earthsea"],
  ["Nobody who says, 'I told you so' has ever been, or will ever be, a hero.", "Ursula K. Le Guin"],
  ["It's still magic even if you know how it's done.", "Terry Pratchett, A Hat Full of Sky"],
  ["If you don't turn your life into a story, you just become a part of someone else's story.", "Terry Pratchett, The Amazing Maurice and His Educated Rodents"],
  ["Humans need fantasy to be human. To be the place where the falling angel meets the rising ape.", "Terry Pratchett, Hogfather"],
  ["There isn't a way things should be. There's just what happens, and what we do.", "Terry Pratchett, A Hat Full of Sky"],
  ["A good plan isn't one where someone wins, it's where nobody thinks they've lost.", "Terry Pratchett, The Amazing Maurice and His Educated Rodents"],
  ["The presence of those seeking the truth is infinitely to be preferred to the presence of those who think they've found it.", "Terry Pratchett, Monstrous Regiment"],
  ["Open your eyes and then open your eyes again.", "Terry Pratchett, The Wee Free Men"],
  ["Coming back to where you started is not the same as never leaving.", "Terry Pratchett, A Hat Full of Sky"],
  ["Real stupidity beats artificial intelligence every time.", "Terry Pratchett, Hogfather"],
];
let quoteAt = (Math.random() * QUOTES.length) | 0;      // a random one each visit
function showQuote() {
  document.getElementById("quote").textContent = QUOTES[quoteAt][0];
  document.getElementById("quote-by").textContent = QUOTES[quoteAt][1];
}
document.getElementById("another").addEventListener("click", () => { quoteAt = (quoteAt + 1) % QUOTES.length; showQuote(); });
showQuote();
// Keep the footer still when the quote changes: measure every quote at the current width (in an
// invisible copy of the quote box) and reserve room for the tallest, so only the words change.
function reserveQuoteSpace() {
  const q = document.getElementById("quote"), cap = q.parentElement.querySelector("figcaption");
  const box = q.closest(".quote-box");
  q.style.minHeight = ""; cap.style.minHeight = "";
  const ghost = box.cloneNode(true);
  ghost.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));   // no duplicate ids
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.cssText = `position:absolute; visibility:hidden; pointer-events:none; left:0; top:0; width:${box.getBoundingClientRect().width}px; margin:0;`;
  box.parentElement.append(ghost);
  const gq = ghost.querySelector(".motto"), gby = ghost.querySelector("figcaption span"), gcap = ghost.querySelector("figcaption");
  let tallQ = 0, tallCap = 0;
  for (const [text, by] of QUOTES) {
    gq.textContent = text; gby.textContent = by;
    tallQ = Math.max(tallQ, gq.getBoundingClientRect().height);
    tallCap = Math.max(tallCap, gcap.getBoundingClientRect().height);
  }
  ghost.remove();
  q.style.minHeight = tallQ + "px"; cap.style.minHeight = tallCap + "px";
}
reserveQuoteSpace();
addEventListener("resize", reserveQuoteSpace);
addEventListener("themechange", reserveQuoteSpace);          // switching versions changes the quote's font
if (document.fonts && document.fonts.ready) document.fonts.ready.then(reserveQuoteSpace);

// ===================== Headlines assemble from pixels =====================
// When a headline first comes into view it builds itself out of small square pixels, the way a
// cellular automaton grows from a few seeds: a scatter of cells shows bits of the letters, and at
// each step a hidden cell joins once two of its eight neighbours have (plus a few at random).
// Sixteen steps over about a second and a half, so the build-up is easy to notice.
// The real text is always in the page; only a mask over it changes. The Plain version keeps headlines still.
function decode(el) {
  if (el.dataset.done) return;
  el.dataset.done = "1";                              // each headline plays once
  if (still || root.dataset.look === "plain" || root.dataset.look === "folio") return;
  const w = el.offsetWidth, h = el.offsetHeight;
  if (!w || !h) return;
  const fs = parseFloat(getComputedStyle(el).fontSize) || 32;
  const C = Math.max(3, Math.round(fs / 11));         // pixel size, in step with the type size
  const cols = Math.ceil(w / C), rows = Math.ceil(h / C);
  const cv = document.createElement("canvas");
  cv.width = cols * C; cv.height = rows * C;
  const g = cv.getContext("2d");
  g.fillStyle = "#000";                               // in a mask, any solid colour means "show"
  let a = new Uint8Array(cols * rows);
  for (let i = 0; i < a.length; i++) a[i] = Math.random() < 0.07 ? 1 : 0;   // the seed pixels
  const s = el.style;
  const clear = () => { s.webkitMaskImage = s.maskImage = ""; };
  function show() {                                   // turn the cells into the headline's mask
    g.clearRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (a[y * cols + x]) g.fillRect(x * C, y * C, C, C);
    s.webkitMaskImage = s.maskImage = "url(" + cv.toDataURL() + ")";
  }
  function grow() {                                   // one step of the growth rule
    const b = new Uint8Array(a.length);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (a[i]) { b[i] = 1; continue; }               // a shown pixel stays
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = y + dy, xx = x + dx;
        if ((dx || dy) && yy >= 0 && yy < rows && xx >= 0 && xx < cols) n += a[yy * cols + xx];
      }
      b[i] = n >= 3 || (n >= 1 && Math.random() < 0.2) || Math.random() < 0.02 ? 1 : 0;
    }
    a = b;
  }
  try {
    s.webkitMaskRepeat = s.maskRepeat = "no-repeat";
    s.webkitMaskPosition = s.maskPosition = "0 0";
    s.webkitMaskSize = s.maskSize = cv.width + "px " + cv.height + "px";
    show();
  } catch (e) { clear(); return; }
  let n = 0;
  const tick = setInterval(() => {
    try { grow(); n++; if (n < 16) { show(); return; } } catch (e) { /* fall through and show the headline */ }
    clearInterval(tick); clear();                     // done: the whole headline, no mask
  }, 95);
}
if (!still && "IntersectionObserver" in window) root.classList.add("pix");   // only then can headlines wait for their turn
const decodeWatch = "IntersectionObserver" in window ? new IntersectionObserver((en) => en.forEach((e) => { if (e.isIntersecting) decode(e.target); }), { threshold: 0.4 }) : null;
document.querySelectorAll("[data-decode]").forEach((el) => decodeWatch && decodeWatch.observe(el));

// ===================== The Ripple background: rings that decide, then go dark =====================
// The screen is covered by the grid of 12-pixel squares you see faintly behind everything.
// Every ripple is a ring of 149 cells, the same circular lattice as the density
// classification task (DCT) on the Projects page. Each cell is on or off, and fewer than half
// start on. As the ring spreads out, every cell updates by the GKL rule: an off cell takes the
// majority of itself and the cells 1 and 3 places to one side, an on cell looks the same
// distance the other way. The ring works out that "off" is the majority, so its lit stretches
// clump together, shrink and vanish: the ripple dies out because the ring computes that it should.
// As on the DCT ring, each new step is drawn one square further out, and the last few steps stay
// on screen behind it, so every ripple is a band of rings where time grows outward.
// Each lit cell lights the grid squares its arc passes over, in a few fixed brightness steps.
const ripple = (function () {
  const cv = document.getElementById("ripple");
  const g = cv.getContext("2d");
  const SQ = 8;                  // square size in CSS pixels: the same as the grid lines
  const N = 149;                 // cells in every ring, as in the DCT ring
  const LEVELS = 4;              // how many brightness steps a square can show
  const RATE = 1 / 30;           // rings update 30 times a second, whatever the screen's frame rate
  const MAX_RINGS = 24;          // the oldest ring goes when there are too many
  const ROWS = 7;                // how many past steps each ripple keeps on screen, newest outermost
  const rings = [];              // each: centre x, y, past steps (newest first), age, life, brightness
  let paused = still, active = true, colour = "#16c47f", alpha = 0.24, palette = [colour];
  let clock = 0, last = performance.now(), nextRain = 1.2, dirty = true;

  function size() {                           // match the canvas to the window
    const dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function colours() {                        // the theme's green, read from the stylesheet
    colour = cssVar("--wave") || colour;
    const list = (cssVar("--waves") || "").split(",").map((x) => x.trim()).filter(Boolean);
    palette = list.length ? list : [colour];   // each ripple takes one of these colours
    alpha = parseFloat(cssVar("--wave-alpha")) || alpha;
  }
  // Start a ring at a point. "share" is the fraction of cells that start on (always under half).
  function ring(px, py, share, life, bright) {
    const cells = new Uint8Array(N);
    let on = Math.round(share * N);
    while (on > 0) { const i = (Math.random() * N) | 0; if (!cells[i]) { cells[i] = 1; on--; } }   // exactly that many, at random places
    rings.push({ x: px, y: py, hist: [cells], age: 0, life, bright, c: (Math.random() * 16) | 0 });   // c picks the ripple's colour
    if (rings.length > MAX_RINGS) rings.shift();
    dirty = true;
  }
  function gkl(a) {                           // one step of the GKL rule around the ring (it wraps, so it is a circle)
    const o = new Uint8Array(N), at = (i) => a[(i + N) % N];
    for (let i = 0; i < N; i++) {
      const s = a[i] ? a[i] + at(i + 1) + at(i + 3) : a[i] + at(i - 1) + at(i - 3);
      o[i] = s >= 2 ? 1 : 0;                  // majority of three
    }
    return o;
  }
  function step() {                           // every ring takes one GKL step; the new step is drawn one square further out
    for (let k = rings.length - 1; k >= 0; k--) {
      const r = rings[k];
      r.age++;
      r.hist.unshift(gkl(r.hist[0]));         // newest step first
      if (r.hist.length > ROWS) r.hist.pop(); // forget steps older than the band
      const lit = r.hist.some((row) => row.some((v) => v));
      if (r.age >= r.life || !lit) rings.splice(k, 1);   // every kept step all off, or too old: the ripple is gone
    }
    dirty = true;
  }
  function draw() {
    dirty = false;
    g.clearRect(0, 0, innerWidth, innerHeight);
    if (!rings.length) return;
    const mid = innerWidth / 2, half = Math.min(520, innerWidth * 0.34);
    const lit = new Map();                    // each grid square once, at the brightest step that reaches it
    for (const r of rings) {
      const fade = r.bright * (1 - Math.pow(r.age / r.life, 1.4));   // stays strong at first, then drops off quickly
      r.hist.forEach((row, j) => {            // j = 0 is the newest step, on the outside
        const radius = SQ * (2 + r.age - j); // one square further out per step, as on the DCT ring
        const rowFade = fade * Math.pow(1 - j / ROWS, 1.5);   // older steps, further in, fall away fast
        const parts = Math.max(1, Math.ceil((2 * Math.PI * radius) / N / (SQ * 0.7)));   // samples per cell, so its arc has no gaps
        for (let i = 0; i < N; i++) {
          if (!row[i]) continue;
          for (let p = 0; p < parts; p++) {
            const a = ((i + (p + 0.5) / parts) / N) * Math.PI * 2;
            const x = Math.floor((r.x + radius * Math.cos(a)) / SQ), y = Math.floor((r.y + radius * Math.sin(a)) / SQ);
            const v = Math.abs(x * SQ + SQ / 2 - mid) < half ? rowFade * 0.55 : rowFade;   // quieter behind the reading column
            const L = Math.min(LEVELS, Math.ceil(v * LEVELS));
            const key = x * 65536 + y, cur = lit.get(key) || 0;
            if (L > 0 && (cur >> 4) < L) lit.set(key, (L << 4) | r.c);   // brightness and colour together
          }
        }
      });
    }
    const paths = new Map();                  // one path per colour and brightness step: few draw calls, crisp squares
    lit.forEach((v, key) => {
      const x = Math.floor(key / 65536), y = key - x * 65536, L = v >> 4, c = (v & 15) % palette.length;
      const k = c * 8 + L;
      if (!paths.has(k)) paths.set(k, new Path2D());
      paths.get(k).rect(x * SQ + 1, y * SQ + 1, SQ - 1, SQ - 1);
    });
    paths.forEach((path, k) => { g.fillStyle = palette[k >> 3]; g.globalAlpha = (alpha * (k & 7)) / LEVELS; g.fill(path); });
    g.globalAlpha = 1;
  }
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (active && !paused && !document.hidden) {
      clock += dt;
      while (clock >= RATE) {                 // fixed steps keep the speed the same on every screen
        clock -= RATE; nextRain -= RATE;
        step();
      }
      if (dirty) draw();                      // redraw only when a ring has moved
    }
    requestAnimationFrame(loop);
  }
  size(); colours();
  addEventListener("resize", () => { size(); draw(); });
  addEventListener("themechange", () => { colours(); draw(); });
  darkQuery.addEventListener?.("change", () => { colours(); draw(); });
  if (!still) requestAnimationFrame(loop);

  // A tap on the empty background starts a big ring from that spot. A tap on a page link starts a small one.
  // Moving the mouse leaves a faint trail of tiny rings. Taps on text, pictures and controls do nothing.
  const CONTENT = "a, button, input, textarea, label, canvas, img, p, li, h1, h2, h3, small, figure, .panel, .tile, .card, .box, .bar, .chip";
  addEventListener("pointerdown", (e) => {
    if (still || paused || !active) return;
    const t = e.target.closest ? e.target : null;
    if (t && t.closest("[data-go]")) ring(e.clientX, e.clientY, 0.40, 30, 0.85);
    else if (!t || !t.closest(CONTENT) || t.closest(".portrait")) ring(e.clientX, e.clientY, 0.42, 40, 1);   // the photo counts as background
  });
  let lastWake = 0;
  addEventListener("pointermove", (e) => {
    if (still || paused || !active || e.pointerType !== "mouse" || e.timeStamp - lastWake < 140) return;
    lastWake = e.timeStamp; ring(e.clientX, e.clientY, 0.36, 12, 0.45);
  }, { passive: true });

  function setPaused(v) { paused = v; }
  function setActive(v) { active = v; if (!v) { rings.length = 0; g.clearRect(0, 0, innerWidth, innerHeight); } else { colours(); } }
  return { setPaused, setActive };
})();

// ===================== The living ink, written in letters (WebGL) =====================
// The page is divided into small cells, like a sheet of typewriter paper. Under it, the same slow
// marbled ink as before drifts along; each cell prints one character whose weight follows how
// much ink is under it: nothing where the paper is clean, light dots at the edges of the ink,
// heavier letters where it pools. Now and then a single letter changes, so the field feels alive.
const ink = (function () {
  const cv = document.getElementById("ink");
  const gl = cv.getContext("webgl", { premultipliedAlpha: false, antialias: false });
  let paused = still, active = false, t = 0, last = performance.now();
  if (!gl) return { setPaused() {}, setActive() {} };

  // the characters, from lightest to heaviest (index 0 is a blank cell)
  const RAMP = [" ", "·", ".", ":", "-", "~", "=", "+", "i", "c", "o", "x", "a", "e", "s", "k", "w", "m", "%", "#", "&", "@"];
  const CELL_W = 11, CELL_H = 18;                     // one cell's size in CSS pixels

  const vs = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }";
  const fs = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  uniform vec2 res; uniform float time; uniform vec3 inkA, inkB, paper; uniform float alpha;
  uniform vec2 cell; uniform float glyphs; uniform sampler2D atlas; uniform float dark;
  float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + vec2(1.7, 9.2); a *= .5; } return v; }
  void main(){
    vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);   // pixel position, counted from the top left
    vec2 id = floor(px / cell);                                // which cell this pixel is in
    vec2 local = fract(px / cell);                             // where in that cell (0 to 1)
    vec2 uv = (id + .5) * cell / res; uv.y = 1. - uv.y;        // the cell's centre, in screen units
    vec2 p = uv * vec2(res.x/res.y, 1.) * 2.2;
    // the same slow, marbled ink as the first version, sampled once per cell
    vec2 q = vec2(fbm(p + vec2(0., time*.020)), fbm(p + vec2(5.2, 1.3) - time*.015));
    vec2 r = vec2(fbm(p + 3.5*q + vec2(1.7, 9.2) + time*.030), fbm(p + 3.5*q + vec2(8.3, 2.8) - time*.025));
    float n = fbm(p + 3.*r);
    float body = smoothstep(.40, .80, n);                     // where the ink pools
    float edge = 1. - smoothstep(.0, .05, abs(n - .6));        // the rim of a pool
    float calm = .35 + .65 * smoothstep(.15, .5, abs(uv.x - .5));   // quieter behind the reading column
    float v = clamp((smoothstep(.42, .88, n) * .85 + edge * .22) * calm, 0., .999);   // how heavy a letter goes here
    // now and then one letter steps up or down, each cell on its own clock
    float tick = floor(time * .7 + hash(id) * 37.);
    float jit = hash(id + tick * 1.37);
    float g = floor(v * glyphs) + (jit > .94 ? 1. : 0.) - (jit < .03 ? 1. : 0.);
    g = clamp(g, 0., glyphs - 1.);
    float cover = texture2D(atlas, vec2((g + local.x) / glyphs, local.y)).a;   // the letter's shape from the atlas
    vec3 col = mix(inkA, inkB, smoothstep(.3, .9, length(q)) * .6);
    float wash = body * alpha * .25 * calm;                     // a faint stain of ink behind the letters
    float lit = cover * clamp((.2 + v) * alpha * (1.7 - dark * .5), 0., .42);
    vec3 c = mix(paper, col, wash);
    gl_FragColor = vec4(mix(c, col, lit), 1.);
  }`;
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return { setPaused() {}, setActive() {} };
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(pr, n);
  const uRes = U("res"), uTime = U("time"), uA = U("inkA"), uB = U("inkB"), uPaper = U("paper"), uAlpha = U("alpha");
  const uCell = U("cell"), uGlyphs = U("glyphs"), uAtlas = U("atlas"), uDark = U("dark");

  // The atlas: every character of the ramp drawn once, side by side, on a strip the GPU can read.
  const tex = gl.createTexture();
  let scale = 1;
  function buildAtlas() {
    const w = Math.round(CELL_W * scale), h = Math.round(CELL_H * scale);
    const a = document.createElement("canvas"); a.width = w * RAMP.length; a.height = h;
    const g = a.getContext("2d");
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `400 ${Math.round(12 * scale)}px ${cssVar("--mono") || "monospace"}`;
    RAMP.forEach((ch, i) => g.fillText(ch, i * w + w / 2, h / 2 + scale));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, a);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(uAtlas, 0); gl.uniform1f(uGlyphs, RAMP.length);
    gl.uniform2f(uCell, w, h);
  }

  const rgb = (hex) => { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
  function colours() {                                // the theme's colours, read from the stylesheet
    if (!cssVar("--ink-a")) return;                    // only the Ink version defines its inks
    gl.uniform3fv(uA, rgb(cssVar("--ink-a"))); gl.uniform3fv(uB, rgb(cssVar("--ink-b")));
    const paperRgb = rgb(cssVar("--bg"));
    gl.uniform3fv(uPaper, paperRgb); gl.uniform1f(uAlpha, parseFloat(cssVar("--ink-alpha")) || .16);
    gl.uniform1f(uDark, paperRgb[0] + paperRgb[1] + paperRgb[2] < 1.5 ? 1 : 0);   // dark paper: letters a little softer
  }
  function size() {                                   // drawn at full sharpness so the letters stay crisp
    scale = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * scale); cv.height = Math.round(innerHeight * scale);
    gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(uRes, cv.width, cv.height);
    buildAtlas();
  }
  function draw() { gl.uniform1f(uTime, t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (active && !paused && !document.hidden) { t += dt; draw(); }
    requestAnimationFrame(loop);
  }
  size(); colours(); t = 40;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { buildAtlas(); if (active) draw(); });   // redraw once the typewriter font arrives
  addEventListener("resize", () => { if (active) { size(); draw(); } });
  addEventListener("themechange", () => { if (active) { colours(); draw(); } });
  darkQuery.addEventListener?.("change", () => { if (active) { colours(); draw(); } });
  if (!still) requestAnimationFrame(loop);

  function setPaused(v) { paused = v; }
  function setActive(v) { active = v; if (v) { size(); colours(); draw(); } }
  return { setPaused, setActive };
})();

// ===================== Early Ink: the living ink clouds (WebGL) =====================
// Slowly drifting ink clouds made from warped noise, in two inks. A tap on the empty
// background drops fresh ink that blooms outward as a ring, then settles back into the clouds.
const ink2 = (function () {
  const cv = document.getElementById("ink2");
  const gl = cv.getContext("webgl", { premultipliedAlpha: false, antialias: false });
  let paused = still, active = false, t = 0, last = performance.now();
  let rain = 1.2;                                     // seconds until a ripple starts on its own
  const drops = [];                                   // up to 6 recent ink drops: x, y, start time
  if (!gl) return { setPaused() {}, setActive() {} };

  const vs = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }";
  const fs = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  uniform vec2 res; uniform float time; uniform vec3 inkA, inkB, paper; uniform float alpha;
  uniform vec4 drop[6]; uniform vec2 css;
  float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + vec2(1.7, 9.2); a *= .5; } return v; }
  float fbm3(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 3; i++){ v += a*noise(p); p = p*2.03 + vec2(1.7, 9.2); a *= .5; } return v / .875; }   // fewer layers: softer, blurrier clouds
  void main(){
    vec2 uv = gl_FragCoord.xy / res; vec2 p = uv * vec2(res.x/res.y, 1.) * 2.2;
    float fresh = 0.;
    const float LIFE = 3.6, SPEED = 160., BAND = .6;   // seconds a ripple lives, its speed in pixels a second, how long a step stays
    for (int i = 0; i < 6; i++){                      // each drop sends out a smooth DCT-style ripple
      vec4 d = drop[i]; float age = d.z;           // x, y, age in seconds, seed (0 = no ripple)
      if (d.w > 0. && age < LIFE){
        vec2 dv = (uv - d.xy) * css; float s = length(dv) / SPEED;   // s: when the step now at this spot was made
        float back = age - s;                         // how long ago that step was made
        if (back > 0. && back < BAND){
          float th = atan(dv.y, dv.x);
          float n = fbm(vec2(cos(th), sin(th)) * 2.6 + vec2(d.w * 9.1 + s * .35, d.w * 5.3));   // which stretches of the ring are lit
          float share = mix(.47, 1.02, clamp(s / (LIFE * .85), 0., 1.));   // by the end no stretch is lit: the ripple dies out   // fewer lit as the ring decides "off"
          float on = smoothstep(share - .05, share + .05, n);
          float row = (1. - back / BAND) * smoothstep(0., .05, back);   // newest step brightest, older ones fade
          float v = on * row * pow(1. - age / LIFE, 1.2);
          p += normalize(dv + 1e-4) * v * .05;
          fresh += v;
        }
      }
    }
    vec2 q = vec2(fbm(p + vec2(0., time*.020)), fbm(p + vec2(5.2, 1.3) - time*.015));   // the first version: slow, marbled ink
    vec2 r = vec2(fbm(p + 3.5*q + vec2(1.7, 9.2) + time*.030), fbm(p + 3.5*q + vec2(8.3, 2.8) - time*.025));
    float n = fbm(p + 3.*r);
    float body = smoothstep(.42, .78, n);                       // where the ink pools
    float edge = smoothstep(.0, .05, abs(n - .6)); edge = 1. - edge;   // darker rim, like watercolour drying
    vec3 col = mix(inkA, inkB, smoothstep(.3, .9, length(q)) * .55);
    col = mix(col, inkB, clamp(fresh, 0., 1.));
    float a = (body * .85 + edge * .35) * alpha + clamp(fresh, 0., 1.) * alpha * 1.4;
    float calm = .55 + .45 * smoothstep(.15, .5, abs(uv.x - .5));   // quieter behind the reading column
    gl_FragColor = vec4(mix(paper, col, clamp(a * calm, 0., 1.)), 1.);
  }`;
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return { setPaused() {}, setActive() {} };
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(pr, n);
  const uRes = U("res"), uTime = U("time"), uA = U("inkA"), uB = U("inkB"), uPaper = U("paper"), uAlpha = U("alpha"), uDrop = U("drop"), uCss = U("css");

  const rgb = (hex) => { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
  function colours() {                                // the theme's colours, read from the stylesheet
    if (!cssVar("--ink-a")) return;                    // only the Ink version defines its inks
    gl.uniform3fv(uA, rgb(cssVar("--ink-a"))); gl.uniform3fv(uB, rgb(cssVar("--ink-b")));
    gl.uniform3fv(uPaper, rgb(cssVar("--bg"))); gl.uniform1f(uAlpha, parseFloat(cssVar("--ink-alpha")) || .16);
  }
  function size() {                                   // drawn at half size: the ink is soft, so nobody sees the difference
    const s = 0.5 * Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * s); cv.height = Math.round(innerHeight * s);
    gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(uRes, cv.width, cv.height); gl.uniform2f(uCss, innerWidth, innerHeight);
  }
  function draw() {
    gl.uniform1f(uTime, t);
    const flat = new Float32Array(24);
    drops.slice(-6).forEach((d, i) => flat.set([d.x, d.y, t - d.t, 0.1 + ((d.t * 7.31) % 1) * 0.9], i * 4));   // age and a small seed per ripple
    gl.uniform4fv(uDrop, flat);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (active && !paused && !document.hidden) {
      t += dt;   // no ripples start on their own any more
      if (rain <= 0) {                                // now and then a ripple starts somewhere on its own
        drops.push({ x: Math.random(), y: Math.random(), t }); if (drops.length > 6) drops.shift();
        rain = 5 + Math.random() * 4;
      }
      draw();
    }
    requestAnimationFrame(loop);
  }
  size(); colours(); t = 40;
  addEventListener("resize", () => { if (active) { size(); draw(); } });
  addEventListener("themechange", () => { if (active) { colours(); draw(); } });
  darkQuery.addEventListener?.("change", () => { if (active) { colours(); draw(); } });
  if (!still) requestAnimationFrame(loop);

  // a tap on empty background (not on text, a picture or a control) drops ink there
  const CONTENT = "a, button, input, textarea, label, canvas, img, p, li, h1, h2, h3, small, figure, .panel, .tile, .card, .box, .bar, .chip";
  function setPaused(v) { paused = v; }
  function setActive(v) { active = v; if (v) { size(); colours(); draw(); } }
  return { setPaused, setActive };
})();

// ===================== Two versions on one page =====================
// The tabs at the bottom left switch the whole page between Ripple, Ink and Plain. Only the chosen
// background runs (Plain has none). The pause button pauses whichever one is showing.
const pauseBtn = document.getElementById("pause");
if (still) { pauseBtn.hidden = true; }
let motionPaused = still;
const currentLook = () => (root.dataset.layout === "lean" ? ("v2" in root.dataset ? "lean2" : "lean") : root.dataset.look === "ink" && root.dataset.era ? root.dataset.era : ["ink", "plain", "folio"].includes(root.dataset.look) ? root.dataset.look : "ripple");
function syncPause() {                                 // the pause button names the background you can see
  const what = ["ink", "early", "first"].includes(currentLook()) ? "the ink" : "the ripples";
  pauseBtn.setAttribute("aria-pressed", String(motionPaused));
  pauseBtn.querySelector(".txt").textContent = (motionPaused ? "Play " : "Pause ") + what;
  pauseBtn.firstElementChild.textContent = motionPaused ? "▶" : "❚❚";
}
function setMotion(v) { motionPaused = v; ripple.setPaused(v); ink.setPaused(v); ink2.setPaused(v); syncPause(); }
function setLook(name, remember) {
  if (name === "early" || name === "first") name = "ink";   // the old Ink tabs are gone, so they open today's Ink
  const lean = name === "lean" || name === "lean2";   // V87: the Lean tab is Plain's look with the new home layout
  root.dataset.look = lean ? "plain" : name;
  if (lean) root.dataset.layout = "lean"; else delete root.dataset.layout;
  if (name === "lean2") root.dataset.v2 = ""; else delete root.dataset.v2;   // V88: Lean 2 adds its changes on top
  delete root.dataset.era;
  ripple.setActive(name === "ripple"); ink.setActive(name === "ink"); ink2.setActive(false);
  document.querySelectorAll(".looks button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.look === name)));
  syncPause();
  dispatchEvent(new Event("themechange"));             // the drawings on the page redraw in this version's colours
  dispatchEvent(new Event("resize"));                  // V88: pictures that changed size redraw at their new size
  if (remember) { try { localStorage.setItem("look", name); } catch (e) { /* private window: just don't remember */ } }
}
pauseBtn.addEventListener("click", () => setMotion(!motionPaused));
document.querySelectorAll(".looks button").forEach((b) => b.addEventListener("click", () => setLook(b.dataset.look, true)));
setLook(currentLook(), false);


// ===================== The 149-cell ring (density classification) =====================
// Each cell is black or white and sees only a few neighbours. Each new time step is drawn
// as the outermost ring, so time grows outward and older steps sit further in.
window.makeRing = function (canvas, opts = {}) {
  const N = 149, HIST = opts.history || 46;
  const g = canvas.getContext("2d");
  let cells, history, settled = 0, mode = { rule: "GKL", noise: 0 };
  const flash = new Float32Array(N);                  // cells flipped by noise glow for a moment
  function reseed() {                                 // random start, a little off 50% so there is a right answer
    const rho = Math.random() < 0.5 ? 0.42 : 0.58;
    cells = new Uint8Array(N).map(() => (Math.random() < rho ? 1 : 0));
    history = [cells.slice()]; settled = 0;
  }
  function step() {
    const a = cells, o = new Uint8Array(N), at = (i) => a[(i + N) % N];
    for (let i = 0; i < N; i++) {
      if (mode.rule === "GKL") {                      // GKL: white looks left, black looks right; majority of three
        const s = a[i] ? a[i] + at(i + 1) + at(i + 3) : a[i] + at(i - 1) + at(i - 3);
        o[i] = s >= 2 ? 1 : 0;
      } else {                                        // plain majority of the 7 cells around and including i
        let s = 0; for (let k = -3; k <= 3; k++) s += at(i + k);
        o[i] = s >= 4 ? 1 : 0;
      }
      if (Math.random() < mode.noise) { o[i] ^= 1; flash[i] = 1; }   // noise: flip at random
    }
    cells = o; history.unshift(cells.slice()); if (history.length > HIST) history.pop();
    const ones = cells.reduce((s, v) => s + v, 0);
    settled = ones < 4 || ones > N - 4 ? settled + 1 : 0;
    if (settled > 40) reseed();                       // once the ring has agreed for a while, start again
  }
  function draw() {
    const dpr = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight || w;
    if (!w) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const m = Math.min(w, h), cx = w / 2, cy = h / 2, rIn = m * 0.12, rOut = m * 0.48, band = (rOut - rIn) / HIST;
    const on = cssVar("--cell-on"), off = cssVar("--cell-off"), hot = cssVar("--accent-bright"), da = (Math.PI * 2) / N;
    for (let k = 0; k < history.length; k++) {        // history[0] is now, drawn outermost
      const row = history[k], r0 = rOut - (k + 1) * band, r1 = r0 + band * 0.9;
      g.globalAlpha = k === 0 ? 1 : 0.25 + 0.75 * (1 - k / HIST);
      for (let i = 0; i < N; i++) {
        const a0 = i * da - Math.PI / 2, a1 = a0 + da * 0.86;
        g.beginPath(); g.arc(cx, cy, r1, a0, a1); g.arc(cx, cy, r0, a1, a0, true); g.closePath();
        g.fillStyle = k === 0 && flash[i] > 0.05 ? hot : row[i] ? on : off; g.fill();
      }
    }
    g.globalAlpha = 1;
    for (let i = 0; i < N; i++) flash[i] *= 0.9;
    if (opts.onDensity) opts.onDensity(Math.round((100 * cells.reduce((s, v) => s + v, 0)) / N));
  }
  if (opts.interactive) canvas.addEventListener("pointerdown", (e) => {   // tap: flip the 13 cells nearest the tap
    const b = canvas.getBoundingClientRect();
    const ang = Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) + Math.PI / 2;
    const i0 = Math.round(((ang + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / N));
    for (let k = -6; k <= 6; k++) { const j = (((i0 + k) % N) + N) % N; cells[j] ^= 1; flash[j] = 1; }
    history[0] = cells.slice(); if (still) draw();
  });
  let visible = true, last = 0;
  if ("IntersectionObserver" in window) new IntersectionObserver((en) => { visible = en[0].isIntersecting; }).observe(canvas);
  function loop(ms) { if (visible) { if (!still && ms - last > (opts.speed || 110)) { step(); last = ms; } draw(); } requestAnimationFrame(loop); }
  reseed(); if (still) for (let k = 0; k < HIST; k++) step();
  addEventListener("themechange", draw); addEventListener("resize", draw); requestAnimationFrame(loop);
  return { setMode(m) { mode = m; }, reseed() { reseed(); if (still) for (let k = 0; k < HIST; k++) step(); } };
};

// ===================== A small, live Schelling model =====================
// Two groups on a grid with some empty homes. A resident is unhappy when fewer than `want`
// of their neighbours are like them, and unhappy residents move to a random empty home.
window.makeSchelling = function (canvas, opts = {}) {
  const g = canvas.getContext("2d");
  let S = opts.size || 40, want = opts.want ?? 0.3, empty = opts.empty ?? 0.1;
  let grid, round = 0, calm = 0, playing = !still;
  function reset() { grid = new Int8Array(S * S).map(() => { const r = Math.random(); return r < empty ? -1 : r < empty + (1 - empty) / 2 ? 0 : 1; }); round = 0; calm = 0; report(); }
  function neighbours(i) {                            // like and total neighbours among the 8 around, wrapping at edges
    const x = i % S, y = (i / S) | 0, me = grid[i]; let same = 0, all = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const v = grid[((y + dy + S) % S) * S + ((x + dx + S) % S)];
      if (v >= 0) { all++; if (v === me) same++; }
    }
    return [same, all];
  }
  const unhappy = (i) => { const [s, a] = neighbours(i); return a > 0 && s / a < want; };
  function step() {                                   // one round: every unhappy resident moves once
    const movers = [], empties = [];
    for (let i = 0; i < grid.length; i++) { if (grid[i] < 0) empties.push(i); else if (unhappy(i)) movers.push(i); }
    for (let k = movers.length - 1; k > 0; k--) { const j = (Math.random() * (k + 1)) | 0; [movers[k], movers[j]] = [movers[j], movers[k]]; }
    for (const i of movers) { const e = (Math.random() * empties.length) | 0, to = empties[e]; grid[to] = grid[i]; grid[i] = -1; empties[e] = i; }
    round++; calm = movers.length === 0 ? calm + 1 : 0; report(); return movers.length;
  }
  function report() {
    if (!opts.onStats) return;
    let people = 0, sad = 0, simSum = 0;
    for (let i = 0; i < grid.length; i++) { if (grid[i] < 0) continue; const [s, a] = neighbours(i); people++; if (a > 0 && s / a < want) sad++; if (a > 0) simSum += s / a; }
    opts.onStats({ round, unhappy: sad / people, similar: simSum / people });
  }
  function draw() {
    const dpr = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight || w;
    if (!w) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cell = Math.max(w, h) / S, A = cssVar("--group-a"), B = cssVar("--group-b"), E = cssVar("--cell-off");
    for (let i = 0; i < grid.length; i++) {
      const x = (i % S) * cell, y = ((i / S) | 0) * cell; if (y > h) break;
      if (grid[i] < 0) { g.fillStyle = E; g.globalAlpha = 0.5; g.fillRect(x + cell * 0.38, y + cell * 0.38, cell * 0.24, cell * 0.24); g.globalAlpha = 1; continue; }
      g.fillStyle = grid[i] ? B : A; g.beginPath(); g.arc(x + cell / 2, y + cell / 2, cell * 0.38, 0, 7); g.fill();
    }
  }
  let visible = true, last = 0, wait = 0;
  if ("IntersectionObserver" in window) new IntersectionObserver((en) => { visible = en[0].isIntersecting; }).observe(canvas);
  function loop(ms) {
    if (visible && playing && ms - last > (opts.speed || 140)) {
      last = ms;
      if (calm > 0 && opts.loop) { if (++wait > 18) { wait = 0; reset(); } }   // tile mode: rest, then start over
      else if (calm === 0) step();
      else if (opts.onSettle) { playing = false; opts.onSettle(); }
      draw();
    } else if (visible && !playing) draw();
    requestAnimationFrame(loop);
  }
  reset(); if (still) for (let k = 0; k < 60 && step() > 0; k++);
  draw(); addEventListener("themechange", draw); addEventListener("resize", draw); requestAnimationFrame(loop);
  return {
    play() { playing = true; }, pause() { playing = false; }, get playing() { return playing; },
    step() { step(); draw(); }, reset() { reset(); draw(); },
    setWant(v) { want = v; calm = 0; report(); }, setEmpty(v) { empty = v; reset(); draw(); }
  };
};

// Live pictures on the project tiles
makeRing(document.getElementById("home-ring"), { history: 30, speed: 130 });
makeRing(document.getElementById("lean-ring"), { history: 30, speed: 130 });                       // V87 Lean tile
makeSchelling(document.getElementById("lean-schelling"), { size: 36, want: 0.4, loop: true, speed: 260 });   // V87 Lean tile
(() => {                                                // V87: reuse the round photo and thinky icon already on the page
  const photo = document.querySelector('.portrait img[data-p="round"]'), mine = document.querySelector(".ln-photo");
  if (photo && mine) mine.src = photo.src;
  const logo = document.querySelector(".tile h3 .tlogo"), icon = document.querySelector(".ln-ico-thinky");
  if (logo && icon) icon.src = logo.src;
})();
(() => {                                                // V90: the photo shape switch
  const face = document.querySelector(".ln-face");      // the box with the photo and the switch
  if (!face) return;
  const btns = [...face.querySelectorAll(".ln-shape button")];
  btns.forEach((b) => b.addEventListener("click", () => {
    face.dataset.shape = b.dataset.shape;                // the CSS reads this to pick normal or round
    btns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));   // only the tapped one is on
  }));
})();
(() => {                                                // V88: Lean 2 extras
  const shot = document.querySelector('.pl-gallery a[href="#thinky"] img'), mine = document.querySelector(".ln-shot-thinky");
  if (shot && mine) mine.src = shot.src;                // thinky's screenshot becomes its tile picture
})();
makeRing(document.getElementById("proj-ring"), { history: 30, speed: 130 });
makeSchelling(document.getElementById("home-schelling"), { size: 36, want: 0.4, loop: true, speed: 260 });
makeSchelling(document.getElementById("proj-schelling"), { size: 36, want: 0.4, loop: true, speed: 260 });
makeRing(document.getElementById("feat-ring"), { history: 30, speed: 130 });
makeRing(document.getElementById("case-ring"), { history: 30, speed: 130 });
makeSchelling(document.getElementById("feat-schelling"), { size: 36, want: 0.4, loop: true, speed: 260 });
makeSchelling(document.getElementById("case-schelling"), { size: 36, want: 0.4, loop: true, speed: 260 });
["gal", "sc", "ix"].forEach((k) => {                                   // the portfolio layouts' live pictures
  makeRing(document.getElementById(k + "-ring"), { history: 30, speed: 130 });
  makeSchelling(document.getElementById(k + "-schelling"), { size: 36, want: 0.4, loop: true, speed: 260 });
});

// ---------- Projects page: a preview-only switch between three layouts ----------
(function () {
  const view = document.querySelector('[data-view="projects"]');
  const buttons = view.querySelectorAll(".layouts button");
  function show(name) {
    view.dataset.layout = name;                                        // the CSS shows the matching layout
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.layout === name)));
    dispatchEvent(new Event("resize"));                                // let the live pictures size themselves
  }
  buttons.forEach((b) => b.addEventListener("click", () => show(b.dataset.layout)));
  show("gallery");
  // Index layout: the preview follows the pointer and shows the hovered project's picture
  const peekBox = view.querySelector(".ix-peek");
  view.querySelectorAll(".ix li").forEach((li) => {
    li.addEventListener("mouseenter", (e) => { peekBox.style.left = e.clientX + 24 + "px"; peekBox.style.top = e.clientY - 110 + "px"; peekBox.dataset.show = li.dataset.p; dispatchEvent(new Event("resize")); });
    li.addEventListener("mouseleave", () => { delete peekBox.dataset.show; });
  });
  view.querySelector(".ix").addEventListener("mousemove", (e) => {
    peekBox.style.left = e.clientX + 24 + "px";                         // a little to the right of the pointer
    peekBox.style.top = e.clientY - 110 + "px";                         // and centred on it vertically
  });
  // the type filter above the list: hide the rows that don't match
  const fb = view.querySelectorAll(".filters button");
  fb.forEach((b) => b.addEventListener("click", () => {
    fb.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    view.querySelectorAll(".plist li").forEach((li) => { li.hidden = b.dataset.f !== "all" && li.dataset.type !== b.dataset.f; });
  }));
})();

// ---------- DCT page: the step on screen sets the ring's rule and noise ----------
(function () {
  const MODES = { 1: { rule: "GKL", noise: 0 }, 2: { rule: "majority", noise: 0.01 }, 3: { rule: "GKL", noise: 0.01 } };
  const story = makeRing(document.getElementById("dct-ring"), { interactive: true, onDensity: (p) => (document.getElementById("r-dens").textContent = p + "%") });
  let chapter = 1;
  function setChapter(n) {
    if (n === chapter) return; chapter = n; story.setMode(MODES[n]);
    document.getElementById("r-rule").textContent = MODES[n].rule === "GKL" ? "GKL" : "Local majority";
    document.getElementById("r-noise").textContent = MODES[n].noise * 100 + "%";
    if (n !== 3) story.reseed();                     // steps 1 and 2 start from a fresh mix
  }
  if (!("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((en) => en.forEach((e) => {
    if (!e.isIntersecting) return;
    document.querySelectorAll(".step").forEach((s) => s.classList.toggle("on", s === e.target));
    setChapter(+e.target.dataset.ch);
  }), { rootMargin: "-40% 0px -40% 0px" });           // a step counts once it reaches the middle of the screen
  document.querySelectorAll(".step").forEach((s) => io.observe(s));
})();

// ---------- Schelling page: the model you can play with ----------
(function () {
  const $ = (id) => document.getElementById(id), pct = (x) => Math.round(x * 100) + "%", playBtn = $("play-btn");
  const city = makeSchelling($("sch-board"), {
    size: 40, want: 0.3, empty: 0.1,
    onStats: (s) => { $("g-sim").textContent = pct(s.similar); $("g-sad").textContent = pct(s.unhappy); $("g-round").textContent = s.round; },
    onSettle: () => { playBtn.textContent = "Play"; }   // everyone is content: stop
  });
  playBtn.textContent = city.playing ? "Pause" : "Play";
  playBtn.addEventListener("click", () => { city.playing ? city.pause() : city.play(); playBtn.textContent = city.playing ? "Pause" : "Play"; });
  $("step-btn").addEventListener("click", () => { city.pause(); playBtn.textContent = "Play"; city.step(); });
  $("reset-btn").addEventListener("click", () => { city.reset(); city.play(); playBtn.textContent = "Pause"; });
  $("want").addEventListener("input", (e) => {
    const v = e.target.value / 100; $("want-val").textContent = pct(v); city.setWant(v); city.play(); playBtn.textContent = "Pause";
    $("sch-note").textContent = v === 0 ? "Nobody minds who lives next door, so nobody moves."
      : v <= 0.35 ? "Even a mild wish like this ends with most residents living among their own group."
      : v <= 0.6 ? "Stronger wishes sort the city faster and more sharply."
      : "Ask for too much and some residents may never be content, so the city keeps churning.";
  });
  $("empty").addEventListener("input", (e) => { const v = e.target.value / 100; $("empty-val").textContent = pct(v); city.setEmpty(v); city.play(); playBtn.textContent = "Pause"; });
})();

// ---------- Home: the timeline fills as you read ----------
(function () {
  const line = document.getElementById("timeline"), items = [...line.children], years = [...document.querySelectorAll(".years button")];
  function update() {
    if (!line.offsetParent) return;                   // the home page isn't showing
    const r = line.getBoundingClientRect(), mid = innerHeight * 0.55;
    const f = Math.min(1, Math.max(0, (mid - r.top) / r.height));   // how much of the timeline is above the reading line
    line.style.setProperty("--fill", f);
    let on = 0; items.forEach((li, i) => { if (li.getBoundingClientRect().top < mid) on = i; });
    items.forEach((li, i) => li.classList.toggle("on", i <= on && f > 0));
    years.forEach((b) => b.classList.toggle("on", b.dataset.year === items[on].id && f > 0));
  }
  years.forEach((b) => b.addEventListener("click", () => document.getElementById(b.dataset.year).scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" })));
  addEventListener("scroll", update, { passive: true }); addEventListener("resize", update);
  window.updateTimeline = update;
})();

// ---------- CV: side menu jumps to a section and lights up the one you're reading ----------
(function () {
  const btns = [...document.querySelectorAll(".toc button")];
  function jumpTo(el) {
    const y = el.getBoundingClientRect().top + window.scrollY - 90;      // 90px leaves room for the top bar
    window.scrollTo({ top: Math.max(0, y), behavior: still ? "auto" : "smooth" });
    setTimeout(() => {                                                   // if the page didn't move (some frames block it), jump straight there
      const top = el.getBoundingClientRect().top;
      if (top > 240 || top < -40) el.scrollIntoView({ block: "start" });
    }, 900);
    const h = el.querySelector("h2");                                    // a short highlight on the heading you land on
    if (h) { h.classList.remove("flash"); void h.offsetWidth; h.classList.add("flash"); }
  }
  btns.forEach((b) => b.addEventListener("click", () => {
    jumpTo(document.getElementById(b.dataset.sec));
    btns.forEach((x) => x.classList.toggle("active", x === b));          // light the button at once
  }));
  if (!("IntersectionObserver" in window)) return;
  const seen = new IntersectionObserver((en) => en.forEach((e) => {
    if (!e.isIntersecting) return;
    btns.forEach((b) => b.classList.toggle("active", b.dataset.sec === e.target.id));
  }), { rootMargin: "-20% 0px -70% 0px" });
  document.querySelectorAll(".cv section").forEach((s) => seen.observe(s));
})();

// ---------- CV film links: open a small box under the row instead of leaving the page ----------
// The box plays the video itself (YouTube from youtube-nocookie.com, Vimeo with do-not-track).
// Facebook videos can't play inside the page, so for those the box offers a link instead.
(function () {
  const siteName = (url) => { const h = new URL(url).hostname.replace(/^www\./, "");
    return { "youtube.com": "YouTube", "youtu.be": "YouTube", "vimeo.com": "Vimeo", "facebook.com": "Facebook" }[h] || h; };
  const embedUrl = (url) => {                              // turn a watch link into a player address
    const u = new URL(url), h = u.hostname.replace(/^www\./, "");
    if (h === "youtube.com" && u.searchParams.get("v"))    // youtube-nocookie sets no tracking cookies until play
      return "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(u.searchParams.get("v"));
    if (h === "youtu.be") return "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(u.pathname.slice(1));
    if (h === "vimeo.com" && /^\/\d+$/.test(u.pathname))   // dnt=1 asks Vimeo not to track the visitor
      return "https://player.vimeo.com/video/" + u.pathname.slice(1) + "?dnt=1";
    return null;                                           // Facebook and others: link out only
  };
  document.querySelectorAll(".entry .watch a").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();                                  // stay on this page
      const row = link.closest(".watch");
      const open = row.nextElementSibling && row.nextElementSibling.classList.contains("player") ? row.nextElementSibling : null;
      row.querySelectorAll("a").forEach((a) => a.removeAttribute("aria-current"));
      if (open) open.remove();
      if (open && open.dataset.url === link.href) return;   // the same link again closes the box
      link.setAttribute("aria-current", "true");
      const site = siteName(link.href);
      const box = document.createElement("div"); box.className = "player"; box.dataset.url = link.href;
      const title = document.createElement("div"); title.className = "player-title"; title.textContent = link.textContent;
      const screen = document.createElement("div"); screen.className = "player-screen";
      const embed = embedUrl(link.href);                   // the player address, or null if it can't play here
      if (embed) {
        const frame = document.createElement("iframe");    // the YouTube or Vimeo player itself
        frame.src = embed; frame.title = link.textContent;
        frame.allow = "autoplay; fullscreen; picture-in-picture"; frame.allowFullscreen = true;
        frame.style.cssText = "width:100%;aspect-ratio:16/9;border:0;display:block";
        screen.append(frame);
      } else {
        const msg = document.createElement("div");
        const icon = document.createElement("b"); icon.setAttribute("aria-hidden", "true"); icon.textContent = "▶";
        msg.append(icon, document.createTextNode(`This video is on ${site}, which can't play inside this page.`));
        screen.append(msg);
      }
      const actions = document.createElement("div"); actions.className = "player-actions";
      const away = document.createElement("a"); away.href = link.href; away.target = "_blank"; away.rel = "noopener";
      away.textContent = `Open on ${site} in a new tab ↗`;
      const close = document.createElement("button"); close.type = "button"; close.textContent = "Close";
      close.addEventListener("click", () => { box.remove(); link.removeAttribute("aria-current"); link.focus(); });
      actions.append(away, close);
      box.append(title, screen, actions);
      row.after(box);
      box.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
    });
  });
})();

// ---------- Contact: the box opens the visitor's email app with the message filled in ----------
// GitHub Pages can't send mail itself, so the form hands the message to the visitor's own email app.
document.getElementById("write").addEventListener("submit", (e) => {
  e.preventDefault();                                                   // don't reload the page
  const form = e.target, status = document.getElementById("status");
  if (!form.checkValidity()) { status.textContent = "Please fill in your name, email and message."; return; }
  const name = form.elements.name.value.trim();                         // what the visitor typed
  const from = form.elements.email.value.trim();
  const msg = form.elements.message.value.trim();
  const subject = encodeURIComponent("Message from " + name);           // encode so spaces and symbols survive
  const body = encodeURIComponent(msg + "\n\n" + name + " (" + from + ")");
  location.href = "mailto:tosrikanthiyer@gmail.com?subject=" + subject + "&body=" + body;   // opens their email app
  status.textContent = "Your email app should open with the message ready to send.";
});

// ===================== Pages: one view at a time, chosen by the address =====================
const VIEWS = ["home", "projects", "dct", "schelling", "thinky", "cv", "contact"];
const NAV = { projects: "projects", dct: "projects", schelling: "projects", thinky: "projects", cv: "cv", contact: "contact" };
function show(name, jump = true) {
  if (!VIEWS.includes(name)) name = "home";
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.dataset.view === name));
  document.querySelectorAll(".bar nav a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.go === NAV[name]));
  document.querySelectorAll(".bar nav a[aria-current]").forEach((a) => a.setAttribute("aria-current", "page"));
  if (jump) scrollTo(0, 0);
  dispatchEvent(new Event("resize"));                  // canvases in the new view size themselves
  window.updateTimeline && window.updateTimeline(); progress();
}
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("[data-go]");
  if (!a) return;
  e.preventDefault();
  const name = a.dataset.go;
  if (location.hash.slice(1) !== name) { try { history.pushState(null, "", "#" + name); } catch (err) {} }
  show(name);
});
addEventListener("hashchange", () => show(location.hash.slice(1)));
addEventListener("popstate", () => show(location.hash.slice(1)));
show(location.hash.slice(1), false);
