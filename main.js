(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NS = "http://www.w3.org/2000/svg";
  const make = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const root = document.documentElement;
  const RAD = Math.PI / 180;

  // ---- Shared clock: each drawing runs only while on screen, and all stop together ----
  let still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const loops = [];
  function animate(el, fps, draw) {
    const item = { draw, gap: 1000 / fps, last: 0, t: 0, on: false };
    draw(0, 0);
    loops.push(item);
    new IntersectionObserver((e) => { item.on = e[e.length - 1].isIntersecting; }, { rootMargin: "80px" }).observe(el);
  }
  function tick(now) {
    if (still) return;
    for (const l of loops) {
      if (!l.on || now - l.last < l.gap - 2) continue;
      const dt = Math.min(now - l.last, 100) / 1000;
      l.last = now;
      l.t += dt;
      l.draw(l.t, dt);
    }
    requestAnimationFrame(tick);
  }
  function setStill(v) {
    still = v;
    root.classList.toggle("still", v);
    $$("svg[data-smil]").forEach((s) => (v ? s.pauseAnimations() : s.unpauseAnimations()));
    $(".motion span").textContent = v ? "Play motion" : "Pause motion";
    if (!v) requestAnimationFrame(tick);
  }

  // ---- Projects, from projects.js (built first: the drawings below live inside the cards) ----
  const plain = [];
  (function projects() {
    const data = window.EARTHIQ_PROJECTS;
    if (!data) return;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const link = (href, text, cls) => {
      const a = el("a", cls, text + " ");
      a.href = href; a.target = "_blank"; a.rel = "noopener";
      const s = make("svg", { class: "icon", "aria-hidden": "true" }, a);
      make("use", { href: "#i-arrow" }, s);
      return a;
    };
    const m = data.main, row = el("div", "links");
    if (m.demo) row.append(link(m.demo, "Open the live demo", "button button-quiet"));
    row.prepend(link(m.repo, "View on GitHub", "button button-dark"));
    $("#main-project").append(el("h3", "", m.name), el("p", "", m.text), row);

    for (const p of data.projects) {
      const card = el("article", "project"), tpl = p.art && document.getElementById("art-" + p.art);
      // Each drawing exists once, so a repeated name falls back to contour lines.
      if (tpl) { card.append(tpl.content); tpl.remove(); }
      else plain.push(make("svg", { class: "contour-art", viewBox: "0 0 62 40", "aria-hidden": "true" }, card));
      const links = el("div", "links");
      if (p.demo) links.append(link(p.demo, "Open the live demo", "text-link"));
      if (p.repo) links.append(link(p.repo, "Source", "text-link"));
      if (p.note) links.append(el("span", "note", p.note));
      const tryout = $(".prompts", card);
      card.append(el("h3", "", p.name), el("p", "", p.text));
      if (tryout) card.append(tryout);
      card.append(links);
      $("#project-list").append(card);
    }
    for (const p of data.modules) {
      const li = el("li");
      li.append(el("b", "", p.name));
      if (p.text) li.append(el("p", "", p.text));
      li.append(el("code", "", p.id));
      if (p.repo) li.append(link(p.repo, "Source", "text-link"));
      else if (p.note) li.append(el("span", "note", p.note));
      $("#plugin-list").append(li);
    }
    for (const id of ["project-list", "plugin-list"]) {
      const box = document.getElementById(id);
      if (!box.children.length) { box.previousElementSibling.remove(); box.remove(); }
    }
  })();

  // ---- Hero globe: orthographic projection, satellite and imaged footprints ----
  (function globe() {
    const svg = $(".globe");
    const R = 220, ORBIT = 384, TILT = 16 * RAD, INC = 63 * RAD;
    const land = $("#g-land"), grid = $("#g-grid"), tiles = $("#g-tiles");
    const sat = $("#g-sat"), beam = $("#g-beam"), back = $("#g-back"), front = $("#g-front");
    const out = $(".readout output");
    const vec = (lon, lat) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
    const rings = (window.EARTHIQ_LAND || []).map((f) => {
      const ll = [], v = [];
      for (let i = 0; i < f.length; i += 2) { ll.push([f[i], f[i + 1]]); v.push(vec(f[i], f[i + 1])); }
      return { ll, v };
    });
    const lines = [];
    for (let lon = -180; lon < 180; lon += 30) { const l = []; for (let a = -90; a <= 90; a += 6) l.push(vec(lon, a)); lines.push(l); }
    for (let lat = -60; lat <= 60; lat += 30) { const l = []; for (let o = -180; o <= 180; o += 6) l.push(vec(o, lat)); lines.push(l); }

    let spin = -20 * RAD; // rotation of the Earth in view space
    let push = 0; // extra spin from dragging
    const sT = Math.sin(TILT), cT = Math.cos(TILT);
    let sS, cS;
    const view = (p) => { // globe frame -> view frame (z towards the reader)
      const x = p[0] * cS + p[2] * sS, z = p[2] * cS - p[0] * sS;
      return [x, p[1] * cT - z * sT, p[1] * sT + z * cT];
    };
    const unview = (p) => {
      const y = p[1] * cT + p[2] * sT, z = p[2] * cT - p[1] * sT;
      return [p[0] * cS - z * sS, y, z * cS + p[0] * sS];
    };
    const inside = (ll, lon, lat) => {
      let c = false;
      for (let i = 0, j = ll.length - 1; i < ll.length; j = i++) {
        const [xi, yi] = ll[i], [xj, yj] = ll[j];
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    const lonlat = (g) => [Math.atan2(g[0], g[2]) / RAD, Math.asin(Math.max(-1, Math.min(1, g[1]))) / RAD];
    const f = (n) => n.toFixed(1);

    // Points beyond the horizon are pushed out to the limb, so a coastline closes along the edge.
    function ringPath(v) {
      let d = "", seen = false, prev = null;
      const pts = [];
      for (const p of v) {
        const q = view(p);
        if (q[2] >= 0) { seen = true; pts.push([q[0], q[1], null]); }
        else { const m = Math.hypot(q[0], q[1]) || 1; pts.push([q[0] / m, q[1] / m, Math.atan2(q[1], q[0])]); }
      }
      if (!seen) return "";
      pts.push(pts[0]);
      for (const p of pts) {
        if (prev && prev[2] !== null && p[2] !== null) {
          let da = p[2] - prev[2];
          if (da > Math.PI) da -= 2 * Math.PI;
          if (da < -Math.PI) da += 2 * Math.PI;
          const n = Math.floor(Math.abs(da) / 0.12);
          for (let i = 1; i <= n; i++) { const a = prev[2] + (da * i) / (n + 1); d += "L" + f(Math.cos(a) * R) + " " + f(-Math.sin(a) * R); }
        }
        d += (d ? "L" : "M") + f(p[0] * R) + " " + f(-p[1] * R);
        prev = p;
      }
      return d + "Z";
    }

    // Orbit basis vectors in the view frame
    const u = [Math.cos(-0.42), Math.sin(-0.42), 0];
    const w = [0.42 * Math.cos(INC) * 0.9, 0.42, 0.9];
    const wl = Math.hypot(...w); w.forEach((_, i) => (w[i] /= wl));
    const dot = u[0] * w[0] + u[1] * w[1];
    w[0] -= dot * u[0]; w[1] -= dot * u[1];
    const wl2 = Math.hypot(...w); w.forEach((_, i) => (w[i] /= wl2));
    const orbitAt = (a) => [0, 1, 2].map((i) => u[i] * Math.cos(a) + w[i] * Math.sin(a));
    const arc = (a0, a1) => { let d = ""; for (let i = 0; i <= 60; i++) { const p = orbitAt(a0 + ((a1 - a0) * i) / 60); d += (i ? "L" : "M") + f(p[0] * ORBIT) + " " + f(-p[1] * ORBIT); } return d; };
    front.setAttribute("d", arc(0, Math.PI));
    back.setAttribute("d", arc(Math.PI, 2 * Math.PI));

    const pool = Array.from({ length: 96 }, () => make("path", {}, tiles));
    const shots = [];
    let ang = 0.15, nextShot = 0, clock = 0;
    const STEP = 0.095;
    function shoot() {
      const c = orbitAt(ang), n = orbitAt(ang + 0.01);
      const t = [0, 1, 2].map((i) => (n[i] - c[i]) / 0.01);
      const s = [c[1] * t[2] - c[2] * t[1], c[2] * t[0] - c[0] * t[2], c[0] * t[1] - c[1] * t[0]];
      const k = 0.044, side = 0.085;
      const corners = [[-k, -side], [k, -side], [k, side], [-k, side]].map(([a, b]) => {
        const p = [0, 1, 2].map((i) => c[i] + t[i] * a + s[i] * b), m = Math.hypot(...p);
        return unview(p.map((x) => x / m));
      });
      const ll = lonlat(unview(c));
      const onLand = rings.reduce((v, r) => v !== inside(r.ll, ll[0], ll[1]), false);
      shots.push({ corners, onLand, born: clock });
      if (shots.length > pool.length) shots.shift();
      out.textContent = `${Math.abs(ll[1]).toFixed(1)}° ${ll[1] < 0 ? "S" : "N"}, ${Math.abs(ll[0]).toFixed(1)}° ${ll[0] < 0 ? "W" : "E"} (${onLand ? "land" : "ocean"})`;
    }
    function orient() { sS = Math.sin(spin); cS = Math.cos(spin); }
    function draw(t, dt) {
      clock += dt;
      spin += dt * 0.075 + push;
      push *= 0.93;
      orient();
      ang += dt * 0.36;
      while (ang >= nextShot) { shoot(); nextShot += STEP; }
      paint();
    }
    function paint() {
      const anti = lonlat(unview([0, 0, -1]));
      let d = "", flip = false;
      for (const r of rings) {
        // A ring around the far point turns inside out when flattened; the full disc corrects it.
        const holds = inside(r.ll, anti[0], anti[1]);
        const p = ringPath(r.v);
        if (p) { d += p; if (holds) flip = !flip; }
        else if (holds) continue;
      }
      if (flip) d += `M${-R} 0A${R} ${R} 0 1 0 ${R} 0A${R} ${R} 0 1 0 ${-R} 0Z`;
      land.setAttribute("d", d);

      let g = "";
      for (const l of lines) {
        let pen = false;
        for (const p of l) { const q = view(p); if (q[2] > 0) { g += (pen ? "L" : "M") + f(q[0] * R) + " " + f(-q[1] * R); pen = true; } else pen = false; }
      }
      grid.setAttribute("d", g);

      pool.forEach((el, i) => {
        const s = shots[i];
        if (!s) return;
        const q = s.corners.map(view);
        if (q.some((p) => p[2] < 0.02)) { el.setAttribute("d", ""); return; }
        el.setAttribute("d", "M" + q.map((p) => f(p[0] * R) + " " + f(-p[1] * R)).join("L") + "Z");
        el.setAttribute("class", s.onLand ? "t-land" : "t-sea");
        el.setAttribute("opacity", Math.max(0, 1 - (clock - s.born) / 26).toFixed(2));
      });

      const p = orbitAt(ang), x = p[0] * ORBIT, y = -p[1] * ORBIT, near = p[2] >= 0;
      const e = orbitAt(ang + 0.02), dir = Math.atan2(-(e[1] - p[1]), e[0] - p[0]) / RAD;
      sat.setAttribute("transform", `translate(${f(x)} ${f(y)}) rotate(${f(dir)}) scale(${(0.86 + 0.2 * p[2]).toFixed(3)})`);
      const host = near ? $("#g-over") : $("#g-under");
      if (sat.parentNode !== host) host.appendChild(sat);
      if (p[2] > 0.05) {
        const gx = p[0] * R, gy = -p[1] * R, tx = e[0] - p[0], ty = -(e[1] - p[1]), m = Math.hypot(tx, ty) || 1;
        const px = (-ty / m) * 19, py = (tx / m) * 19;
        beam.setAttribute("d", `M${f(x)} ${f(y)}L${f(gx + px)} ${f(gy + py)}L${f(gx - px)} ${f(gy - py)}Z`);
      } else beam.setAttribute("d", "");
    }

    // Drag to turn
    let grab = null;
    svg.addEventListener("pointerdown", (e) => { grab = e.clientX; svg.setPointerCapture(e.pointerId); });
    svg.addEventListener("pointermove", (e) => {
      if (grab === null) return;
      const k = ((e.clientX - grab) / svg.clientWidth) * 3.4;
      grab = e.clientX;
      if (still) { spin += k; orient(); paint(); } else push = k * 0.6;
    });
    ["pointerup", "pointercancel"].forEach((n) => svg.addEventListener(n, () => (grab = null)));

    // Start with one pass already imaged
    orient();
    for (; ang < 1.5; ang += STEP) shoot();
    nextShot = ang;
    animate(svg, 40, draw);
  })();

  // ---- 3D columns over a tilted map ----
  (function bars() {
    const host = $("#bars");
    const N = 8, M = 6, TW = 27, TH = 14.5, X0 = 218, Y0 = 100, items = [];
    const pal = ["#dfe8d2", "#c5d5ad", "#a8c18a", "#87a35f", "#68823c", "#4a6535"];
    for (let r = 0; r < M; r++) for (let c = 0; c < N; c++) {
      items.push({ r, c, x: X0 + (c - r) * TW, y: Y0 + (c + r) * TH, l: make("path", {}, host), s: make("path", {}, host), t: make("path", {}, host) });
    }
    const w = TW * 0.8, h = TH * 0.8;
    animate(host.ownerSVGElement, 30, (t) => {
      for (const b of items) {
        const v = 0.5 + 0.28 * Math.sin(b.c * 0.75 + t * 0.7) + 0.22 * Math.cos(b.r * 0.95 - t * 0.5 + b.c * 0.3);
        const z = 5 + v * v * 78, x = b.x, y = b.y, col = Math.min(5, Math.max(0, Math.floor(v * 6)));
        b.t.setAttribute("d", `M${x} ${y - h - z}L${x + w} ${y - z}L${x} ${y + h - z}L${x - w} ${y - z}Z`);
        b.l.setAttribute("d", `M${x - w} ${y - z}L${x} ${y + h - z}V${y + h}L${x - w} ${y}Z`);
        b.s.setAttribute("d", `M${x + w} ${y - z}L${x} ${y + h - z}V${y + h}L${x + w} ${y}Z`);
        b.t.setAttribute("fill", pal[col]);
        b.l.setAttribute("fill", pal[Math.min(5, col + 1)]);
        b.s.setAttribute("fill", "#4a6535");
      }
    });
  })();

  // ---- Value noise, shared by the terrain and the contours ----
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi;
    const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
    const p = hash(xi, yi), q = hash(xi + 1, yi), r = hash(xi, yi + 1), s = hash(xi + 1, yi + 1);
    return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v;
  };

  // ---- Terrain flyover ----
  (function terrain() {
    if (!$("#terrain")) return;
    const host = $("#terrain"), ROWS = 26, COLS = 64;
    const rows = Array.from({ length: ROWS }, () => make("path", {}, host));
    animate(host.ownerSVGElement, 30, (t) => {
      const travel = t * 0.9, base = Math.floor(travel), frac = travel - base;
      for (let i = 0; i < ROWS; i++) {
        const depth = (ROWS - i - frac) / ROWS; // 1 = horizon, 0 = near
        const near = 1 - Math.max(0, Math.min(1, depth));
        const y = 120 + Math.pow(near, 1.7) * 270, spread = 0.55 + near * 1.5, amp = 34 + near * 110;
        const wy = (base + ROWS - i) * 0.21;
        let d = "";
        for (let c = 0; c <= COLS; c++) {
          const nx = (c / COLS - 0.5) * 2, x = 310 + nx * 310 * spread;
          if (x < -40 || x > 660) continue;
          const wx = nx * 4 + 40, valley = Math.min(1, 0.16 + Math.pow(Math.abs(nx + 0.16 * Math.sin(wy * 0.9)) * 1.9, 1.5));
          const e = (noise(wx, wy) * 0.72 + noise(wx * 2.6, wy * 2.6) * 0.28) * valley;
          d += (d ? "L" : "M") + x.toFixed(1) + " " + (y - e * amp).toFixed(1);
        }
        rows[i].setAttribute("d", d + "L660 420L-40 420Z");
        const k = near;
        rows[i].setAttribute("fill", `rgb(${Math.round(238 - k * 42)},${Math.round(242 - k * 28)},${Math.round(230 - k * 58)})`);
        rows[i].setAttribute("stroke-opacity", (0.25 + k * 0.7).toFixed(2));
      }
    });
  })();

  // ---- Living contour lines (marching squares) ----
  function contours(svg, W, H, seed) {
    const LEVELS = 9;
    const paths = Array.from({ length: LEVELS }, () => make("path", {}, svg));
    const g = new Float32Array((W + 1) * (H + 1));
    animate(svg, 14, (t) => {
      for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
        g[y * (W + 1) + x] = noise(x * 0.085 + seed + t * 0.05, y * 0.12 + 9) * 0.6 + noise(x * 0.14 + 30, y * 0.17 - t * 0.06) * 0.4;
      }
      for (let k = 0; k < LEVELS; k++) {
        const L = 0.2 + (k * 0.62) / LEVELS;
        let d = "";
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = y * (W + 1) + x, a = g[i], b = g[i + 1], c = g[i + W + 2], e = g[i + W + 1];
          const id = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (e > L ? 1 : 0);
          if (id === 0 || id === 15) continue;
          const T = () => (x + (L - a) / (b - a)).toFixed(2) + " " + y, B = () => (x + (L - e) / (c - e)).toFixed(2) + " " + (y + 1);
          const l = () => x + " " + (y + (L - a) / (e - a)).toFixed(2), r = () => x + 1 + " " + (y + (L - b) / (c - b)).toFixed(2);
          const s = (p, q) => (d += "M" + p + "L" + q);
          if (id === 1 || id === 14) s(l(), B());
          else if (id === 2 || id === 13) s(B(), r());
          else if (id === 3 || id === 12) s(l(), r());
          else if (id === 4 || id === 11) s(T(), r());
          else if (id === 6 || id === 9) s(T(), B());
          else if (id === 7 || id === 8) s(l(), T());
          else if (id === 5) { s(l(), T()); s(B(), r()); }
          else { s(l(), B()); s(T(), r()); }
        }
        paths[k].setAttribute("d", d);
      }
    });
  }
  contours($(".contours"), 72, 30, 0);
  plain.forEach((svg, i) => contours(svg, 62, 40, 17 * (i + 1)));

  // ---- Module picker ----
  (function modules() {
    const box = $(".modules"), wires = $(".wires"), core = $(".core svg"), count = $("#module-count");
    const mods = $$(".module").map((el, i) => ({
      el, wire: make("path", { class: "wire" }, wires),
      pulse: make("path", { class: "pulse", pathLength: 100, style: `animation-delay:${-(i * 1.37) % 3.4}s` }, wires),
    }));
    function layout() {
      const b = box.getBoundingClientRect(), c = core.getBoundingClientRect();
      const cx = c.left - b.left + c.width / 2, cy = c.top - b.top + c.height / 2, rad = c.width / 2;
      for (const m of mods) {
        const r = m.el.getBoundingClientRect(), left = r.left + r.width / 2 < b.left + cx;
        const x = (left ? r.right : r.left) - b.left, y = r.top - b.top + r.height / 2;
        const ey = cy + (y - cy) * 0.24, ex = cx + (left ? -1 : 1) * Math.sqrt(Math.max(0, rad * rad - (ey - cy) ** 2));
        const mx = (x + ex) / 2, d = `M${x} ${y}C${mx} ${y} ${mx} ${ey} ${ex} ${ey}`;
        m.wire.setAttribute("d", d);
        m.pulse.setAttribute("d", d);
      }
    }
    function sync() {
      let n = 0;
      for (const m of mods) {
        const on = m.el.getAttribute("aria-pressed") === "true";
        n += on;
        m.wire.classList.toggle("on", on);
        m.pulse.style.display = on ? "" : "none";
      }
      count.textContent = n === mods.length ? "The full stack" : n ? `${n} of ${mods.length} modules` : "Platform only";
    }
    mods.forEach((m) => m.el.addEventListener("click", () => {
      m.el.setAttribute("aria-pressed", String(m.el.getAttribute("aria-pressed") !== "true"));
      sync();
    }));
    new ResizeObserver(layout).observe(box);
    if (document.fonts) document.fonts.ready.then(layout);
    layout();
    sync();
  })();

  // ---- Basemap themes ----
  (function basemap() {
    if (!$(".basemap")) return;
    const map = $(".basemap"), buttons = $$(".prompts button");
    const themes = {
      forest: ["#eef1e8", "#bfd4cf", "#c5d5ad", "#ffffff", "#dfe5d6"],
      desert: ["#f6ead6", "#a9c6c4", "#dccb9a", "#fffaf0", "#ead6b4"],
      ocean: ["#e9f1f4", "#8fbcd0", "#c4dccb", "#ffffff", "#d3e2e8"],
      pastel: ["#faf1f1", "#c9dcf0", "#d3e8cf", "#ffffff", "#f0dde2"],
    };
    const keys = ["land", "water", "park", "road", "block"];
    const set = (name) => {
      themes[name].forEach((c, i) => map.style.setProperty("--m-" + keys[i], c));
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.theme === name)));
    };
    let auto = true, step = 0;
    buttons.forEach((b) => b.addEventListener("click", () => { auto = false; set(b.dataset.theme); }));
    set("forest");
    animate(map, 1, () => { if (auto && step++ % 4 === 0) set(buttons[(step >> 2) % buttons.length].dataset.theme); });
  })();

  // ---- Controls ----
  $(".motion").addEventListener("click", () => setStill(!still));
  const toggle = $(".menu-toggle"), nav = $(".nav");
  const menu = (open) => { nav.classList.toggle("open", open); toggle.setAttribute("aria-expanded", String(open)); };
  toggle.addEventListener("click", () => menu(!nav.classList.contains("open")));
  nav.addEventListener("click", (e) => e.target.closest("a") && menu(false));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { menu(false); toggle.focus(); } });
  $("#copy").addEventListener("click", async (e) => {
    const text = $$(".code [data-cmd]").map((n) => n.textContent).join("\n");
    try { await navigator.clipboard.writeText(text); e.target.textContent = "Copied"; }
    catch { getSelection().selectAllChildren($(".code pre")); e.target.textContent = "Press Ctrl+C"; }
    setTimeout(() => (e.target.textContent = "Copy"), 1800);
  });

  setStill(still);
})();
