(() => {
  const S = window.SITE || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const el = (tag, attrs = {}, html = "") => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined) continue;
      if (k === "class") e.className = v;
      else if (k === "style") e.style.cssText = v;
      else e.setAttribute(k, v);
    }
    if (html) e.innerHTML = html;
    return e;
  };
  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs = {}) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  const CAT = { rigid: "Rigid", elastic: "Elastic", fluid: "Fluid", sand: "Granular", snow: "Snow" };
  const CATC = { rigid: "var(--rigid)", elastic: "var(--elastic)", fluid: "var(--fluid)", sand: "var(--sand)", snow: "var(--snow)" };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const toast = (msg) => {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 1800);
  };

  const visibility = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const v = e.target;
      v._visible = e.isIntersecting;
      if (e.isIntersecting && !v._userPaused) {
        if (v.dataset.src && !v.src) v.src = v.dataset.src;
        v.play().catch(() => {});
      } else if (!e.isIntersecting) v.pause();
    }
  }, { threshold: 0.15 });

  const autoVideo = (src, poster, cls) => {
    const v = el("video", { muted: "", playsinline: "", loop: "", preload: "none", poster, class: cls });
    v.muted = true;
    v.dataset.src = src;
    visibility.observe(v);
    return v;
  };

  function drawArrow(svg, x, y, angle, len, frac, alpha, scale = 1, key = "a") {
    let g = svg.querySelector(`g[data-k="${key}"]`);
    if (!g) {
      g = svgEl("g", { "data-k": key });
      g.appendChild(svgEl("path", { class: "arr-shadow", fill: "rgba(0,0,0,.35)" }));
      g.appendChild(svgEl("path", { class: "arr-body", stroke: "#fff", "stroke-width": 3.2 * scale, "stroke-linejoin": "round" }));
      g.appendChild(svgEl("circle", { class: "arr-tail", fill: "#d4142b", stroke: "#fff", "stroke-width": 2.6 * scale }));
      svg.appendChild(g);
      const defs = svg.querySelector("defs") || svg.insertBefore(svgEl("defs"), svg.firstChild);
      if (!svg.querySelector("#arrgrad")) {
        const lg = svgEl("linearGradient", { id: "arrgrad", gradientUnits: "objectBoundingBox", x1: 0, y1: 0, x2: 1, y2: 0 });
        lg.appendChild(svgEl("stop", { offset: "0", "stop-color": "#e0182f" }));
        lg.appendChild(svgEl("stop", { offset: "1", "stop-color": "#ff7a1a" }));
        defs.appendChild(lg);
      }
    }
    if (frac <= 0 || alpha <= 0) { g.style.opacity = 0; return; }
    g.style.opacity = alpha;
    const a = angle * Math.PI / 180, dx = Math.cos(a), dy = -Math.sin(a), nx = -dy, ny = dx;
    const L = Math.max(4, len * frac) * scale;
    const w = 9 * scale, hw = 13 * scale, hl = Math.min(20 * scale, L * 0.6);
    const ex = x + dx * L, ey = y + dy * L, bx = ex - dx * hl, by = ey - dy * hl;
    const pts = [[x + nx * w / 2, y + ny * w / 2], [bx + nx * w / 2, by + ny * w / 2], [bx + nx * hw, by + ny * hw], [ex, ey],
      [bx - nx * hw, by - ny * hw], [bx - nx * w / 2, by - ny * w / 2], [x - nx * w / 2, y - ny * w / 2]];
    const d = "M" + pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L") + " Z";
    const [sh, body, tail] = g.children;
    sh.setAttribute("d", d);
    sh.setAttribute("transform", `translate(${2.5 * scale} ${4 * scale})`);
    body.setAttribute("d", d);
    body.setAttribute("fill", "url(#arrgrad)");
    tail.setAttribute("cx", x); tail.setAttribute("cy", y); tail.setAttribute("r", 7.5 * scale);
    const grad = svg.querySelector("#arrgrad");
    grad.setAttribute("gradientUnits", "userSpaceOnUse");
    grad.setAttribute("x1", x); grad.setAttribute("y1", y); grad.setAttribute("x2", ex); grad.setAttribute("y2", ey);
  }

  class Player {
    constructor(root, opts = {}) {
      this.root = root;
      this.video = $("video", root);
      this.video.muted = true;
      this.fill = $(".pb-fill", root);
      this.track = $(".pb-track", root);
      this.playBtn = $(".pb-play", root);
      this.speedBtn = $(".pb-speed", root);
      this.onFrame = opts.onFrame || null;
      this.fps = opts.fps || 16;
      this.playBtn.addEventListener("click", () => this.toggle());
      this.speedBtn.addEventListener("click", () => {
        const slow = this.video.playbackRate === 1;
        this.video.playbackRate = slow ? 0.5 : 1;
        this.speedBtn.textContent = slow ? "0.5×" : "1×";
        this.speedBtn.classList.toggle("slow", slow);
      });
      const seek = (ev) => {
        const r = this.track.getBoundingClientRect();
        const f = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
        if (this.video.duration) this.video.currentTime = f * this.video.duration;
      };
      this.track.addEventListener("pointerdown", (ev) => {
        seek(ev);
        const mv = (e) => seek(e);
        const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
        window.addEventListener("pointermove", mv);
        window.addEventListener("pointerup", up);
      });
      this.video.addEventListener("click", () => this.toggle());
      visibility.observe(this.video);
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }
    load(src, poster, fps) {
      this.fps = fps || 16;
      this.video._userPaused = false;
      this.root.classList.remove("paused");
      this.video.poster = poster || "";
      this.video.dataset.src = src;
      this.video.src = src;
      this.video.playbackRate = this.speedBtn.classList.contains("slow") ? 0.5 : 1;
      if (this.video._visible !== false) this.video.play().catch(() => {});
    }
    toggle() {
      if (this.video.paused) { this.video._userPaused = false; this.video.play().catch(() => {}); this.root.classList.remove("paused"); }
      else { this.video._userPaused = true; this.video.pause(); this.root.classList.add("paused"); }
    }
    loop() {
      const v = this.video;
      if (v.duration) this.fill.style.width = (100 * v.currentTime / v.duration) + "%";
      if (this.onFrame) this.onFrame(v.currentTime * this.fps, v);
      requestAnimationFrame(this.loop);
    }
  }

  function setupTeaser() {
    const h = S.hero; if (!h) return;
    const v = $("#teaser");
    v.muted = true;
    v.poster = h.poster;
    v.src = h.src;
    v.play().catch(() => {});
    const prog = $("#teaserProgress");
    const bars = h.segments.map(() => { const i = el("i"); i.appendChild(el("b")); prog.appendChild(i); return i.firstChild; });
    const items = $$("#callouts li");
    const tick = () => {
      const f = v.currentTime * (h.fps || 16);
      h.segments.forEach((s, k) => {
        const p = Math.min(1, Math.max(0, (f - s.start) / (s.end - s.start)));
        bars[k].style.width = (p * 100) + "%";
        items[k] && items[k].classList.toggle("on", f >= s.start && f < s.end);
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    items.forEach((li, k) => li.addEventListener("click", () => { v.currentTime = h.segments[k].start / (h.fps || 16) + 0.01; v.play().catch(() => {}); }));
  }

  function setupFilm() {
    const d = S.demo; if (!d) return;
    const sec = $("#film"), v = $("#filmVideo"), btn = $("#filmPlay");
    const img = el("img", { class: "film-poster", src: d.poster, alt: "WorldInteract demo video", loading: "lazy" });
    v.parentNode.insertBefore(img, v);
    v.poster = d.poster;
    btn.addEventListener("click", () => {
      if (!v.src) v.src = d.src;
      v.muted = false;
      v.play().catch(() => { v.muted = true; v.play(); });
      sec.classList.add("playing");
    });
    v.addEventListener("pause", () => { if (v.currentTime === 0) sec.classList.remove("playing"); });
  }

  function setupDataset() {
    const g = $("#datasetGrid"); if (!g || !S.dataset) return;
    for (const d of S.dataset) {
      const box = el("div", { class: "ds-item" });
      box.appendChild(autoVideo(d.src, d.poster));
      box.appendChild(el("span", { class: "mat", "data-cat": d.cat }, CAT[d.cat] || d.cat));
      g.appendChild(box);
    }
  }

  function setupStream() {
    const scenes = (S.stream || []).slice(); if (!scenes.length) return;
    const first = scenes.findIndex(s => s.id === "kitchen");
    if (first > 0) scenes.unshift(scenes.splice(first, 1)[0]);
    const root = $("#streamPlayer"), rail = $("#streamRail"), svg = $(".arrow-layer", root), marks = $(".pb-marks", root);
    let cur = null;
    const player = new Player(root, {
      onFrame: (f) => {
        if (!cur) return;
        cur.pushes.forEach((p, k) => {
          const t = f - p.frame;
          let frac = 0, alpha = 0;
          if (t >= 0 && t < 26) { frac = Math.min(1, t / 8); alpha = t < 18 ? 1 : Math.max(0, 1 - (t - 18) / 8); }
          drawArrow(svg, p.x, p.y, p.angle, p.len, frac, alpha, Math.max(1, cur.w / 832), "p" + k);
        });
      }
    });
    const pick = (i) => {
      cur = scenes[i];
      $$(".scene-chip", rail).forEach((c, k) => c.setAttribute("aria-selected", k === i));
      svg.innerHTML = "";
      svg.setAttribute("viewBox", `0 0 ${cur.w} ${cur.h}`);
      root.querySelector(".player-media").style.aspectRatio = `${cur.w} / ${cur.h}`;
      marks.innerHTML = "";
      cur.pushes.forEach(p => { const m = el("i"); m.style.left = (100 * p.frame / Math.max(1, cur.frames)) + "%"; marks.appendChild(m); });
      player.load(cur.src, cur.poster, cur.fps);
    };
    scenes.forEach((s, i) => {
      const c = el("button", { class: "scene-chip", role: "tab", "aria-selected": "false" });
      c.appendChild(el("img", { src: s.poster, alt: "" }));
      c.appendChild(el("span", {}, `${s.title} <em style="color:var(--muted);font-weight:500">· ${s.pushes.length}</em>`));
      c.addEventListener("click", () => pick(i));
      rail.appendChild(c);
    });
    pick(0);
  }

  function setLabels(box, labels, cols, rows, classes = []) {
    box.innerHTML = "";
    box.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    box.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    labels.forEach((l, i) => {
      const s = el("span", { class: classes[i] || "" });
      if (l) s.appendChild(el("b", {}, l));
      box.appendChild(s);
    });
  }

  function setupStreamCompare() {
    const items = S.streamCompare || []; if (!items.length) return;
    const order = ["livingroom", "xmas", "snowyard", "playroom", "kitchen", "rigid_multi", "e08_mug_cushion", "e09_storagebox_foamcube", "e22_tissuebox_pillow", "e18_crate_zafu", "r19_container_container", "e13_book_pillow", "e01_block_pillow", "e03_rock_foamcushion", "e14_rock_seatcushion"];
    items.sort((a, b) => (order.indexOf(a.id) + 99 * (order.indexOf(a.id) < 0)) - (order.indexOf(b.id) + 99 * (order.indexOf(b.id) < 0)));
    const root = $("#scPlayer"), tabs = $("#scTabs"), labels = $(".cell-labels", root), list = $("#scActions");
    const player = new Player(root);
    root.querySelector(".player-media").style.aspectRatio = "832 / 480";
    const pick = (i) => {
      const it = items[i];
      $$(".tab", tabs).forEach((t, k) => t.setAttribute("aria-selected", k === i));
      setLabels(labels, it.methods, 2, 2, ["ours"]);
      if (list) list.innerHTML = "";
      if (list) it.actions.forEach(a => list.appendChild(el("li", {}, a.replace(/(^|[.;]\s+)([a-z])/g, (m, p, c) => p + c.toUpperCase()).replace(/;\s+([A-Z])/g, (m, c) => "; " + c.toLowerCase()))));
      player.load(it.src, it.poster, 16);
    };
    items.forEach((it, i) => {
      const t = el("button", { class: "tab", role: "tab" }, `${it.title}`);
      t.addEventListener("click", () => pick(i));
      tabs.appendChild(t);
    });
    pick(0);
  }

  function setupCompare() {
    const items = S.compare || []; if (!items.length || !$("#cmpPlayer")) return;
    const root = $("#cmpPlayer"), rail = $("#cmpRail"), filters = $("#cmpFilters");
    const labels = $(".cell-labels", root), svg = $(".input-arrow", root), cap = $(".cmp-caption", root), count = $(".pb-count", root);
    const player = new Player(root);
    root.querySelector(".player-media").style.aspectRatio = "1248 / 480";
    svg.setAttribute("viewBox", "0 0 2496 960");
    let visible = items.map((_, i) => i), cur = 0;
    const thumbs = items.map((it, i) => {
      const b = el("button", { class: "thumb", role: "tab", title: it.title, style: `--c:${CATC[it.cat]}` });
      b.appendChild(el("img", { src: it.thumb, alt: it.title, loading: "lazy" }));
      b.appendChild(el("i"));
      b.addEventListener("click", () => pick(i));
      rail.appendChild(b);
      return b;
    });
    const pick = (i) => {
      cur = i;
      const it = items[i];
      thumbs.forEach((t, k) => t.setAttribute("aria-selected", k === i));
      setLabels(labels, it.labels, 3, 2, ["input", "ours"]);
      svg.innerHTML = "";
      const p = it.push, sx = 832 / p.w, sy = 480 / p.h;
      drawArrow(svg, p.x * sx, p.y * sy, p.angle, 110, 1, 1, 1.6, "in");
      const tag = $(".tag", cap);
      tag.textContent = CAT[it.cat] || it.cat;
      tag.dataset.cat = it.cat;
      $("p", cap).textContent = it.action;
      const pos = visible.indexOf(i);
      count.textContent = pos >= 0 ? `${pos + 1} / ${visible.length}` : "";
      player.load(it.src, it.poster, 16);
      const t = thumbs[i];
      if (t && rail.scrollHeight > rail.clientHeight) rail.scrollTo({ top: t.offsetTop - rail.clientHeight / 2 + t.clientHeight / 2, behavior: "smooth" });
    };
    const step = (d) => {
      const pos = visible.indexOf(cur);
      pick(visible[(pos + d + visible.length) % visible.length]);
    };
    const syncRail = () => { rail.style.maxHeight = window.innerWidth > 1080 ? root.offsetHeight + "px" : ""; };
    new ResizeObserver(syncRail).observe(root);
    window.addEventListener("resize", syncRail);
    $(".pb-prev", root).addEventListener("click", () => step(-1));
    $(".pb-next", root).addEventListener("click", () => step(1));
    const cats = ["all", ...["rigid", "elastic", "fluid", "sand", "snow"].filter(c => items.some(it => it.cat === c))];
    cats.forEach((c) => {
      const n = c === "all" ? items.length : items.filter(it => it.cat === c).length;
      const b = el("button", { class: "filter", role: "tab", "aria-selected": c === "all", style: c === "all" ? "" : `--c:${CATC[c]}` }, `${c === "all" ? "" : "<i></i>"}${c === "all" ? "All" : CAT[c]} <em>${n}</em>`);
      b.addEventListener("click", () => {
        $$(".filter", filters).forEach(f => f.setAttribute("aria-selected", f === b));
        visible = items.map((it, i) => i).filter(i => c === "all" || items[i].cat === c);
        thumbs.forEach((t, i) => t.hidden = !visible.includes(i));
        pick(visible[0]);
      });
      filters.appendChild(b);
    });
    pick(0);
  }

  function setupPhysics() {
    const items = S.physics || []; if (!items.length || !$("#phyPlayer")) return;
    const root = $("#phyPlayer"), tabs = $("#phyTabs"), labels = $(".cell-labels", root), rows = $(".row-labels", root);
    const media = root.querySelector(".player-media");
    const player = new Player(root);
    const pick = (i) => {
      const it = items[i];
      $$(".tab", tabs).forEach((t, k) => t.setAttribute("aria-selected", k === i));
      $(".phy-head h3", root).textContent = it.title;
      $(".phy-head p", root).textContent = it.sub;
      const nc = it.cols.length, nr = it.rows.length;
      media.style.aspectRatio = `${nc * 416} / ${nr * 240}`;
      const lab = [], cls = [];
      for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) { lab.push(r === nr - 1 ? it.cols[c] : (nr === 1 ? it.cols[c] : "")); cls.push(r === 0 ? "ours-row" : ""); }
      setLabels(labels, lab, nc, nr, cls);
      rows.innerHTML = "";
      rows.style.gridTemplateRows = `repeat(${nr}, 1fr)`;
      it.rows.forEach(r => rows.appendChild(el("span", {}, r)));
      player.load(it.src, it.poster, 16);
    };
    items.forEach((it, i) => {
      const t = el("button", { class: "tab", role: "tab" }, it.title);
      t.addEventListener("click", () => pick(i));
      tabs.appendChild(t);
    });
    pick(0);
  }

  function setupMethodDemos() {
    $$(".demo-media, .module-media").forEach((box) => {
      const v = $("video", box); v.muted = true; visibility.observe(v);
      const svg = $(".arrow-layer", box); if (!svg || !box.dataset.push) return;
      const p = JSON.parse(box.dataset.push);
      const tick = () => {
        const f = v.currentTime * 16;
        const frac = Math.min(1, f / 6), alpha = f < 12 ? 1 : Math.max(0, 1 - (f - 12) / 6);
        drawArrow(svg, p.x, p.y, p.angle, 90, frac, alpha, 1.4, "m");
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  function setupWall() {
    const w = $("#wall"), clips = S.wall || []; if (!w || !clips.length) return;
    const per = Math.min(8, Math.ceil(clips.length / 2));
    [clips.slice(0, per), clips.slice(per, per * 2)].forEach((row) => {
      if (!row.length) return;
      const r = el("div", { class: "wall-row" });
      [...row, ...row].forEach(src => r.appendChild(autoVideo(src, src.replace(".mp4", ".jpg"))));
      w.appendChild(r);
    });
  }

  function setupBars() {
    $$(".bars").forEach((b) => {
      const data = JSON.parse(b.dataset.bars), max = parseFloat(b.dataset.max);
      b.appendChild(el("div", { class: "bar-label" }, b.dataset.label));
      data.forEach(([name, val], i) => {
        const row = el("div", { class: "bar" + (i === data.length - 1 ? " ours" : "") });
        row.appendChild(el("span", {}, name));
        const track = el("div"); const fill = el("b"); fill.dataset.w = (100 * parseFloat(val) / max).toFixed(1) + "%"; track.appendChild(fill);
        row.appendChild(track);
        row.appendChild(el("em", {}, String(val)));
        b.appendChild(row);
      });
    });
  }

  function setupReveal() {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("in");
        $$(".bar b", e.target).forEach(b => b.style.width = b.dataset.w);
        const n = e.target.querySelector("[data-count]");
        if (n && !n._done) {
          n._done = true;
          const to = parseFloat(n.dataset.count), dec = parseInt(n.dataset.dec || "0"), suf = n.dataset.suffix || "";
          if (reduced) { n.textContent = to.toFixed(dec) + suf; }
          else {
            const t0 = performance.now(), dur = 1300;
            const f = (t) => { const p = Math.min(1, (t - t0) / dur), k = 1 - Math.pow(1 - p, 3); n.textContent = (to * k).toFixed(dec) + suf; if (p < 1) requestAnimationFrame(f); };
            requestAnimationFrame(f);
          }
        }
        io.unobserve(e.target);
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    $$(".reveal").forEach(r => io.observe(r));
  }

  function setupNav() {
    const nav = $("#nav"), links = $$(".nav-links a");
    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    $(".nav-toggle").addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      $(".nav-toggle").setAttribute("aria-expanded", open);
    });
    links.forEach(a => a.addEventListener("click", () => nav.classList.remove("open")));
    const map = new Map(links.map(a => [a.getAttribute("href").slice(1), a]));
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { links.forEach(a => a.classList.remove("active")); const a = map.get(e.target.id); if (a) a.classList.add("active"); }
    }, { rootMargin: "-45% 0px -50% 0px" });
    map.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
    $$("[data-soon]").forEach(a => a.addEventListener("click", (e) => { e.preventDefault(); toast(`${a.dataset.soon} coming soon`); }));
  }

  function setupBib() {
    $("#copyBib").addEventListener("click", async () => {
      const txt = $("#bibtex").innerText;
      try { await navigator.clipboard.writeText(txt); } catch (e) {
        const r = document.createRange(); r.selectNodeContents($("#bibtex")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand("copy"); s.removeAllRanges();
      }
      $("#copyBib span").textContent = "Copied";
      toast("BibTeX copied");
      setTimeout(() => $("#copyBib span").textContent = "Copy", 1600);
    });
  }

  function renderTex() {
    if (!window.katex) return setTimeout(renderTex, 60);
    $$("[data-tex]").forEach(e => {
      try { katex.render(e.dataset.tex, e, { displayMode: e.classList.contains("eq"), throwOnError: false }); } catch (err) { e.textContent = e.dataset.tex; }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupNav();
    setupTeaser();
    setupFilm();
    setupDataset();
    setupStream();
    setupStreamCompare();
    setupCompare();
    setupPhysics();
    setupMethodDemos();
    setupWall();
    setupBars();
    setupReveal();
    setupBib();
    if ($$('[data-tex]').length) renderTex();
  });
})();
