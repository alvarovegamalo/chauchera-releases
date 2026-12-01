// The sales pages' shared behaviour (index.html, ecuador/, en/); each part runs only where its section exists.
(() => {
  const $ = (id) => document.getElementById(id);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fmt = window.chauchera.fmt;

  // a critically damped spring (damping 1.0); `response` is roughly the seconds it takes to settle
  function spring(from, to, v0, response, onFrame, onDone) {
    const w = 2 * Math.PI / response; let x = from - to, v = v0, last = performance.now(), id;
    const step = (now) => {
      const dt = Math.min((now - last) / 1000, 1 / 30); last = now;
      v += (-w * w * x - 2 * w * v) * dt; x += v * dt;
      if (Math.abs(x) < 1 && Math.abs(v) < 8) { onFrame(to); onDone?.(); return; }
      onFrame(to + x); id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }

  // things appear once as they come into view
  const reveal = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); reveal.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".reveal").forEach((el) => reveal.observe(el));

  // bar: its edge shows once content is under it; the section you are in is marked
  const bar = $("bar"), links = [...document.querySelectorAll(".bar nav a[href^='#']")];
  const onScroll = () => bar.classList.toggle("under", scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  const seen = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) links.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + e.target.id));
  }), { rootMargin: "-45% 0px -50% 0px" });
  // every section is watched: one without a link in the bar clears the highlight instead of leaving the last one lit
  document.querySelectorAll("main section[id]").forEach((s) => seen.observe(s));

  // the hero Mac settles from tilted-back to flat as it reaches you
  const mac = $("hero-mac");
  if (mac && !reduce) {
    let queued = false;
    const place = () => {
      queued = false;
      const r = mac.getBoundingClientRect(), t = Math.min(Math.max((innerHeight - r.top) / (innerHeight * 0.85), 0), 1);
      mac.style.transform = `perspective(1800px) rotateX(${(1 - t) * 18}deg) scale(${0.92 + 0.08 * t})`;
    };
    addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(place); } }, { passive: true });
    mac.addEventListener("animationend", place, { once: true });
  }

  // big figures count up once
  document.querySelectorAll("[data-to]").forEach((el) => {
    if (reduce) return;
    const to = Number(el.dataset.to), whole = Number.isInteger(to), text = el.textContent;
    new IntersectionObserver((es, o) => {
      if (!es[0].isIntersecting) return; o.disconnect();
      spring(0, to * 100, 0, 1.2, (c) => { const n = Math.max(0, Math.round(c)) / 100; el.textContent = whole ? "$" + Math.round(n).toLocaleString("es-EC") : fmt(n); }, () => { el.textContent = text; });
    }, { threshold: .6 }).observe(el);
  });

  if ($("year")) {
  // the year: how far into it we are today
  const now = new Date(), start = new Date(now.getFullYear(), 0, 1), end = new Date(now.getFullYear() + 1, 0, 1);
  $("today-fill").style.setProperty("--today", ((now - start) / (end - start) * 100).toFixed(1) + "%");
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { $("year").classList.add("in"); o.disconnect(); } }, { threshold: .4 }).observe($("year"));
  }

  if ($("tour-mac")) {
  // how it works: the Mac's screen follows the step you are reading
  const shots = [...document.querySelectorAll("#tour-mac img")], steps = [...document.querySelectorAll(".step")];
  const stepObs = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    steps.forEach((s) => s.classList.toggle("on", s === e.target));
    shots.forEach((img, i) => img.classList.toggle("on", i === Number(e.target.dataset.shot)));
  }), { rootMargin: "-48% 0px -48% 0px" });
  steps.forEach((s) => stepObs.observe(s));
  // load the tour's screens only on a wide screen, just before they are needed
  const stage = document.querySelector(".stage");
  shots.forEach((img) => { img.dataset.src = img.getAttribute("src"); if (!img.classList.contains("on")) img.removeAttribute("src"); });
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting && getComputedStyle(stage).display !== "none") { shots.forEach((img) => { img.src = img.dataset.src; }); o.disconnect(); } },
    { rootMargin: "100% 0px" }).observe($("como"));
  }

  if ($("rail")) {
  // the highlights: drag with a mouse, throw, land where the throw was heading; soft edges
  const rail = $("rail"), cards = [...rail.children], dotsBox = $("dots");
  const snaps = () => cards.map((c) => c.offsetLeft - cards[0].offsetLeft);
  const maxLeft = () => rail.scrollWidth - rail.clientWidth;
  const nearestIdx = (x) => { const s = snaps(); let k = 0; s.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(s[k] - x)) k = i; }); return k; };
  const project = (v, d = 0.998) => (v / 1000) * d / (1 - d);             // Apple's momentum projection
  const rubber = (o, dim, c = 0.55) => (o * dim * c) / (dim + c * Math.abs(o));
  let stopGlide = null, stopBand = null;
  const glide = (to, v = 0) => {
    stopGlide?.(); to = Math.max(0, Math.min(to, maxLeft())); rail.classList.add("gliding");
    if (reduce) { rail.scrollLeft = to; rail.classList.remove("gliding"); return; }
    stopGlide = spring(rail.scrollLeft, to, v, 0.5, (x) => { rail.scrollLeft = x; }, () => rail.classList.remove("gliding"));
  };
  const band = (o) => { rail.style.transform = o ? `translateX(${o}px)` : ""; };
  let drag = null;
  rail.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;              // touch keeps native scrolling
    stopGlide?.(); stopBand?.(); band(0);
    drag = { x: e.clientX, left: rail.scrollLeft, hist: [[e.timeStamp, e.clientX]], moved: false, over: 0 };
    rail.setPointerCapture(e.pointerId);
  });
  rail.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) < 6) return;          // a little hysteresis first
    drag.moved = true; rail.classList.add("dragging");
    const want = drag.left - (e.clientX - drag.x), m = maxLeft();
    rail.scrollLeft = Math.max(0, Math.min(want, m));
    drag.over = want < 0 ? -want : want > m ? m - want : 0;               // past an edge: resist
    band(drag.over ? rubber(drag.over, rail.clientWidth) : 0);
    drag.hist.push([e.timeStamp, e.clientX]); if (drag.hist.length > 5) drag.hist.shift();
  });
  const release = () => {
    if (!drag) return;
    const h = drag.hist, [t0, x0] = h[0], [t1, x1] = h[h.length - 1];
    const v = t1 > t0 ? -(x1 - x0) / ((t1 - t0) / 1000) : 0;
    rail.classList.remove("dragging");
    if (drag.over) { const from = rubber(drag.over, rail.clientWidth); if (reduce) band(0); else stopBand = spring(from, 0, 0, 0.4, band); }
    else if (drag.moved) glide(snaps()[nearestIdx(rail.scrollLeft + project(v))], v);
    drag = null;
  };
  rail.addEventListener("pointerup", release); rail.addEventListener("pointercancel", release);
  const go = (d) => { const s = snaps(); glide(s[Math.max(0, Math.min(s.length - 1, nearestIdx(rail.scrollLeft) + d))]); };
  document.querySelectorAll(".rail-nav button").forEach((b) => b.addEventListener("click", () => go(Number(b.dataset.dir))));
  rail.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); go(e.key === "ArrowRight" ? 1 : -1); } });
  cards.forEach((c, i) => {
    const d = document.createElement("button"); d.type = "button"; d.setAttribute("aria-label", c.querySelector(".m").textContent);
    d.addEventListener("click", () => glide(snaps()[i])); dotsBox.appendChild(d);
  });
  const sync = () => {
    const i = rail.scrollLeft >= maxLeft() - 4 ? cards.length - 1 : nearestIdx(rail.scrollLeft);
    [...dotsBox.children].forEach((d, k) => d.classList.toggle("on", k === i));
    const [prev, next] = document.querySelectorAll(".rail-nav button");
    prev.disabled = rail.scrollLeft < 4; next.disabled = rail.scrollLeft > maxLeft() - 4;
  };
  rail.addEventListener("scroll", () => requestAnimationFrame(sync), { passive: true }); sync();
  }

  if ($("seg")) {
  // cargas: a segmented control writing into the hidden field chauchera.js reads
  const seg = $("seg"), segBtns = [...seg.querySelectorAll("button")], cargas = $("cargas");
  const choose = (b, focus) => {
    segBtns.forEach((x) => { const on = x === b; x.setAttribute("aria-checked", String(on)); x.tabIndex = on ? 0 : -1; });
    seg.style.setProperty("--i", b.dataset.v); cargas.value = b.dataset.v;
    cargas.dispatchEvent(new Event("input")); if (focus) b.focus();
  };
  segBtns.forEach((b) => b.addEventListener("click", () => choose(b)));
  seg.addEventListener("keydown", (e) => {
    const i = segBtns.findIndex((b) => b.getAttribute("aria-checked") === "true");
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (d) { e.preventDefault(); choose(segBtns[Math.max(0, Math.min(segBtns.length - 1, i + d))], true); }
  });

  // the big answer springs from where it is to the new value
  const big = $("big"); let shown = 0, stopBig = null;
  window.chauchera.onCalc = (r) => {
    const to = r ? r.wh : 0; stopBig?.();
    if (reduce) { shown = to; big.textContent = fmt(to); return; }
    stopBig = spring(shown * 100, to * 100, 0, 0.55, (c) => { shown = c / 100; big.textContent = fmt(Math.max(0, Math.round(c)) / 100); });
  };
  window.chauchera.onCalc(null);
  }

  // joining: the form gives way to a confirmation that settles into place
  window.chauchera.onJoined = () => {
    const done = document.createElement("p");
    // one confirmation: the server's words move into the pill, which says them to screen readers too
    const msg = $("lista-msg");
    done.className = "joined"; done.setAttribute("role", "status");
    done.textContent = msg.textContent || ({ en: "Done. We'll email you the day it's out.", it: "Fatto. Ti scriviamo il giorno in cui esce." }[document.documentElement.lang] ?? "Listo. Te escribimos el día que salga.");
    msg.textContent = "";
    $("lista-form").replaceWith(done); $("consent-row").hidden = true;
  };
})();

// The hero's Mac plays a short demo once the page has loaded: only while it is on screen, never with reduced motion or
// data saver, and with a button to pause it (the still Home screen stays underneath until the video is playing).
(() => {
  const v = document.querySelector("video.demo"), btn = document.querySelector(".demo-toggle");
  if (!v || matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.connection?.saveData) return;
  let paused = false, visible = false;
  const set = () => { if (!paused && visible) v.play().catch(() => {}); else v.pause(); };
  addEventListener("load", () => setTimeout(() => {
    const type = v.canPlayType('video/webm; codecs="vp9"') ? "webm" : "mp4";
    v.src = `${v.dataset.src}.${type}`; v.preload = "auto";
    v.addEventListener("playing", () => { v.classList.add("on"); if (btn) btn.hidden = false; }, { once: true });
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; set(); }).observe(v);
  }, 600));
  btn?.addEventListener("click", () => {
    paused = !paused; set();
    btn.textContent = paused ? btn.dataset.play : btn.dataset.pause;
    btn.setAttribute("aria-pressed", String(paused));
  });
})();

