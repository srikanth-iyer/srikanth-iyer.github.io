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
if (document.fonts && document.fonts.ready) document.fonts.ready.then(reserveQuoteSpace);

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
    history[0] = cells.slice(); if (still || !running) draw();
  });
  let visible = true, last = 0, running = !opts.hover, raf = 0;
  if ("IntersectionObserver" in window) new IntersectionObserver((en) => { visible = en[0].isIntersecting; }).observe(canvas);
  function loop(ms) { raf = 0; if (visible) { if (!still && running && ms - last > (opts.speed || 110)) { step(); last = ms; } draw(); } if (running) raf = requestAnimationFrame(loop); }
  reseed(); if (still || opts.hover) for (let k = 0; k < HIST; k++) step();   // a still or resting ring shows a full picture
  addEventListener("themechange", draw); addEventListener("resize", draw); draw(); raf = requestAnimationFrame(loop);
  if (opts.hover) whileActive(opts.hover, () => { if (still) return; running = true; if (!raf) raf = requestAnimationFrame(loop); }, () => { running = false; });
  return { setMode(m) { mode = m; }, reseed() { reseed(); if (still) for (let k = 0; k < HIST; k++) step(); draw(); },
    pause(v) { running = !v; if (running && !raf) raf = requestAnimationFrame(loop); } };
};

// ===================== A small, live Sakoda-Schelling model =====================
// Two groups on a grid with some empty homes. A resident is unhappy when fewer than `want`
// of their neighbours are like them, and unhappy residents move to a random empty home.
window.makeSchelling = function (canvas, opts = {}) {
  const g = canvas.getContext("2d");
  let S = opts.size || 40, want = opts.want ?? 0.3, empty = opts.empty ?? 0.1;
  let grid, round = 0, calm = 0, playing = !still && !opts.hover && !opts.paused, raf = 0;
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
    raf = 0;
    if (visible && playing && ms - last > (opts.speed || 140)) {
      last = ms;
      if (calm > 0 && opts.loop) { if (++wait > 18) { wait = 0; reset(); } }   // tile mode: rest, then start over
      else if (calm === 0) step();
      else if (opts.onSettle) { playing = false; opts.onSettle(); }
      draw();
    } else if (visible && !playing) draw();
    if (!opts.hover || playing) raf = requestAnimationFrame(loop);   // a resting tile stops asking for frames
  }
  reset(); if (still || opts.hover) for (let k = 0; k < 60 && step() > 0; k++);   // a still or resting city shows a sorted picture
  draw(); addEventListener("themechange", draw); addEventListener("resize", draw); if (!opts.hover) raf = requestAnimationFrame(loop);
  if (opts.hover) whileActive(opts.hover, () => {
    if (still || playing) return;
    if (calm) reset();                                // a settled city starts again from a fresh shuffle
    playing = true; if (!raf) raf = requestAnimationFrame(loop);
  }, () => { playing = false; });
  return {
    play() { playing = true; }, pause() { playing = false; }, get playing() { return playing; },
    step() { step(); draw(); }, reset() { reset(); draw(); },
    setWant(v) { want = v; calm = 0; report(); }, setEmpty(v) { empty = v; reset(); draw(); }
  };
};

// Live pictures on the project tiles (home and Projects). They hold still and move only while the
// pointer is on the tile or it has keyboard focus, so nothing on the page moves on its own (WCAG 2.2.2).
function whileActive(el, on, off) {
  let hover = false, focus = false;
  const set = () => (hover || focus ? on() : off());
  el.addEventListener("pointerenter", () => { hover = true; set(); });
  el.addEventListener("pointerleave", () => { hover = false; set(); });
  el.addEventListener("focusin", () => { focus = el.matches(":focus-visible"); set(); });   // keyboard focus only, not the focus a click leaves behind
  el.addEventListener("focusout", () => { focus = false; set(); });
}
["lean-ring", "gal-ring"].forEach((id) => { const c = document.getElementById(id); if (c) makeRing(c, { history: 30, speed: 130, hover: c.closest("a") }); });
["lean-schelling", "gal-schelling"].forEach((id) => { const c = document.getElementById(id); if (c) makeSchelling(c, { size: 36, want: 0.4, loop: true, speed: 260, hover: c.closest("a") }); });

// ---------- DCT page: the step on screen sets the ring's rule and noise ----------
(function () {
  if (!document.getElementById("dct-ring")) return;   // not the DCT page
  const MODES = { 1: { rule: "GKL", noise: 0 }, 2: { rule: "majority", noise: 0.01 }, 3: { rule: "GKL", noise: 0.01 } };
  const story = makeRing(document.getElementById("dct-ring"), { interactive: true, onDensity: (p) => (document.getElementById("r-dens").textContent = p + "%") });
  // The ring moves on its own, so it gets a pause (WCAG 2.2.2). With reduced motion it never moves and needs none.
  const pause = document.getElementById("ring-pause");
  if (!still) {
    pause.hidden = false;
    pause.addEventListener("click", () => {
      const stop = pause.textContent.startsWith("Pause");
      story.pause(stop); pause.textContent = (stop ? "Play" : "Pause") + " the ring";
    });
  }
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

// ---------- Sakoda-Schelling page: the model you can play with ----------
(function () {
  const $ = (id) => document.getElementById(id), pct = (x) => Math.round(x * 100) + "%", playBtn = $("play-btn");
  if (!playBtn) return;                               // not the Sakoda-Schelling page
  // The trend line: share of like neighbours after each round, drawn from 40% (a fresh shuffle is about 50%) to 100%
  const trend = $("sch-trend"), seen = [];
  function drawTrend() {
    const dpr = devicePixelRatio || 1, w = trend.clientWidth, h = trend.clientHeight, g = trend.getContext("2d");
    if (!w) return;
    trend.width = Math.round(w * dpr); trend.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.max(20, seen.length - 1), x = (i) => 1 + (i / n) * (w - 2), y = (v) => h - 2 - Math.max(0, (v - 0.4) / 0.6) * (h - 4);
    g.strokeStyle = cssVar("--line"); g.lineWidth = 1; g.beginPath(); g.moveTo(0, y(0.5)); g.lineTo(w, y(0.5)); g.stroke();   // the 50% line
    g.strokeStyle = cssVar("--fg"); g.lineWidth = 1.5; g.beginPath();
    seen.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v)))); g.stroke();
  }
  const city = makeSchelling($("sch-board"), {
    size: 40, want: 0.3, empty: 0.1, paused: true,     // waits for Play, so nothing moves until the visitor asks
    onStats: (s) => {
      $("g-sim").textContent = pct(s.similar); $("g-sad").textContent = pct(s.unhappy); $("g-round").textContent = s.round;
      seen.length = s.round; seen[s.round] = s.similar; drawTrend();   // a new shuffle starts the line again
    },
    onSettle: () => { playBtn.textContent = "Play"; }   // everyone is content: stop
  });
  addEventListener("resize", drawTrend); addEventListener("themechange", drawTrend);
  playBtn.textContent = city.playing ? "Pause" : "Play";
  playBtn.addEventListener("click", () => { city.playing ? city.pause() : city.play(); playBtn.textContent = city.playing ? "Pause" : "Play"; });
  $("step-btn").addEventListener("click", () => { city.pause(); playBtn.textContent = "Play"; city.step(); });
  $("reset-btn").addEventListener("click", () => { city.reset(); city.play(); playBtn.textContent = "Pause"; });
  $("want").addEventListener("input", (e) => {
    const v = e.target.value / 100; $("want-val").textContent = pct(v); city.setWant(v); city.play(); playBtn.textContent = "Pause";
  });
  $("empty").addEventListener("input", (e) => { const v = e.target.value / 100; $("empty-val").textContent = pct(v); city.setEmpty(v); city.play(); playBtn.textContent = "Pause"; });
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
document.getElementById("write")?.addEventListener("submit", (e) => {   // only the Contact page has the form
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

progress();
