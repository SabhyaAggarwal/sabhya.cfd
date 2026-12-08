(() => {
  const D = window.SABHYA;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // ---------- report ----------
  $("#tagline").textContent = D.profile.tagline;
  $("#loc").textContent = D.profile.location;
  for (const p of D.profile.about) $("#about").append(el("p", null, p));
  $("#stack").textContent = "Materials: " + D.profile.stack.join(" · ");

  D.projects.forEach((p, n) => {
    const li = el("li");
    const fig = el("div", "fig");
    fig.append(el("span", null, `Fig. ${n + 1}`), el("span", null, p.kind));
    const h = el("h4", null, p.title);
    if (p.role) h.append(el("small", null, " — " + p.role));
    const links = el("p", "links");
    for (const l of p.links) { const a = el("a", null, l.label + " ↗"); a.href = l.href; a.rel = "noopener"; links.append(a); }
    const tags = el("p", "tags", p.tags.join(" / "));
    li.append(fig, h, el("p", null, p.blurb), tags, links);
    li.dataset.id = p.id;
    $("#projects").append(li);
  });
  for (const m of D.more) {
    const li = el("li");
    const a = el("a", null, m.title); a.href = m.href; a.rel = "noopener";
    li.append(el("span", "tag", m.tag), a, el("span", null, " — " + m.blurb));
    $("#more").append(li);
  }

  // ---------- tunnel ----------
  const canvas = $("#flow");
  const ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let label = null;
  let sim, img, field = "dye", paused = reduce, visible = true;
  const off = document.createElement("canvas");
  const offx = off.getContext("2d");

  function build() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const N = w < 700 ? 110 : 220;               // cells across
    const M = Math.max(40, Math.round(N * h / w));
    const inlet = sim ? sim.inlet : +$("#inlet").value;
    sim = new Tunnel(N, M);
    sim.inlet = inlet;
    sim.setMask(textMask(N, M));
    sim.reset();
    off.width = N; off.height = M;
    img = offx.createImageData(N, M);
    $("#s-grid").textContent = `${N}×${M}`;
    history.length = 0;
  }

  function textMask(N, M) {
    const c = document.createElement("canvas");
    c.width = N; c.height = M;
    const x = c.getContext("2d");
    const portrait = M > N;
    let size = portrait ? N / 4.6 : Math.min(M * 0.3, N / 5.2);
    x.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
    const text = "SABHYA";
    const tw = x.measureText(text).width;
    if (tw > N * 0.8) { size *= (N * 0.8) / tw; x.font = `900 ${size}px "Arial Black", Arial, sans-serif`; }
    x.textBaseline = "middle";
    x.fillStyle = "#000";
    const left = portrait ? N * 0.1 : N * 0.16;
    const top = portrait ? M * 0.42 : M * 0.55;
    x.fillText(text, left, top);
    label = { text, size, left, top };
    const data = x.getImageData(0, 0, N, M).data;
    const mask = new Uint8Array(N * M);
    for (let k = 0; k < N * M; k++) mask[k] = data[k * 4 + 3] > 110 ? 1 : 0;
    return mask;
  }

  // Turbo colormap (polynomial fit by Google, public domain)
  function turbo(t) {
    t = Math.min(1, Math.max(0, t));
    const r = 0.13572138 + t * (4.6153926 + t * (-42.66032258 + t * (132.13108234 + t * (-152.94239396 + t * 59.28637943))));
    const g = 0.09140261 + t * (2.19418839 + t * (4.84296658 + t * (-14.18503333 + t * (4.27729857 + t * 2.82956604))));
    const b = 0.1066733 + t * (12.64194608 + t * (-60.58204836 + t * (110.36276771 + t * (-89.90310912 + t * 27.34824973))));
    return [r * 255, g * 255, b * 255];
  }

  const BG = [10, 14, 22], CA = [94, 234, 212], CB = [251, 146, 60], WALL = [236, 232, 222];

  function draw() {
    const { N, M, u, v, a, b, curl, solid, inlet } = sim;
    const W = N + 2, px = img.data;
    const umax = Math.max(0.3, inlet * 1.8);
    let o = 0;
    for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++, o += 4) {
      const k = i + W * j;
      let r, g, bl;
      if (solid[k]) { [r, g, bl] = WALL; }
      else if (field === "dye") {
        const A = Math.min(1, a[k]), B = Math.min(1, b[k]);
        r = BG[0] + (CA[0] - BG[0]) * A + (CB[0] - BG[0]) * B;
        g = BG[1] + (CA[1] - BG[1]) * A + (CB[1] - BG[1]) * B;
        bl = BG[2] + (CA[2] - BG[2]) * A + (CB[2] - BG[2]) * B;
      } else if (field === "speed") {
        [r, g, bl] = turbo(Math.hypot(u[k], v[k]) / umax);
      } else {
        const c = Math.max(-1, Math.min(1, curl[k] * 4 / Math.max(0.3, inlet)));
        if (c > 0) { r = 245; g = 245 - 170 * c; bl = 245 - 200 * c; }
        else { r = 245 + 205 * c; g = 245 + 120 * c; bl = 245; }
        r = 18 + (r - 18) * Math.abs(c); g = 22 + (g - 22) * Math.abs(c); bl = 32 + (bl - 32) * Math.abs(c);
      }
      px[o] = r; px[o + 1] = g; px[o + 2] = bl; px[o + 3] = 255;
    }
    offx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
    // crisp letters on top of the blocky solid cells, same geometry as the mask
    const sx = canvas.width / N, sy = canvas.height / M;
    ctx.save();
    ctx.scale(sx, sy);
    ctx.font = `900 ${label.size}px "Arial Black", Arial, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = `rgb(${WALL})`;
    ctx.fillText(label.text, label.left, label.top);
    ctx.restore();
  }

  // residual sparkline
  const history = [];
  function spark() {
    history.push(sim.residual);
    if (history.length > 120) history.shift();
    const lo = -6, hi = -1;
    const pts = history.map((r, i) => {
      const y = (Math.log10(Math.max(1e-7, r)) - hi) / (lo - hi);
      return `${i ? "L" : "M"}${i},${(y * 26 + 1).toFixed(1)}`;
    });
    $("#spark path").setAttribute("d", pts.join(""));
  }

  // pointer stirring
  let last = null, pressed = false, colour = 0;
  function toGrid(e) {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * sim.N + 1, ((e.clientY - r.top) / r.height) * sim.M + 1];
  }
  let stirred = false;
  canvas.addEventListener("pointerdown", (e) => {
    pressed = true; colour ^= 1; last = toGrid(e);
    if (!stirred) { stirred = true; window.sa && sa("stir"); }
  });
  addEventListener("pointerup", () => { pressed = false; });
  canvas.addEventListener("pointerleave", () => { last = null; });
  canvas.addEventListener("pointermove", (e) => {
    const [x, y] = toGrid(e);
    if (last) {
      const dx = x - last[0], dy = y - last[1];
      const k = pressed ? 0.9 : 0.35;
      sim.splat(x, y, Math.max(-3, Math.min(3, dx * k)), Math.max(-3, Math.min(3, dy * k)), sim.N / (pressed ? 45 : 70), colour);
    }
    last = [x, y];
  });

  // controls
  document.querySelectorAll("[data-field]").forEach((btn) => btn.addEventListener("click", () => {
    field = btn.dataset.field;
    window.sa && sa("field", { f: field });
    document.querySelectorAll("[data-field]").forEach((b) => b.setAttribute("aria-checked", b === btn));
    if (paused) draw();
  }));
  $("#inlet").addEventListener("input", (e) => { sim.inlet = +e.target.value; });
  const pauseBtn = $("#pause");
  const setPaused = (p) => { paused = p; pauseBtn.textContent = p ? "run" : "pause"; };
  pauseBtn.addEventListener("click", () => setPaused(!paused));
  $("#reset").addEventListener("click", () => { sim.reset(); history.length = 0; if (paused) draw(); });
  setPaused(paused);

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);

  let t0 = performance.now(), frames = 0;
  function loop(now) {
    if (!paused && visible) {
      sim.step();
      if (sim.steps % 2 === 0) { $("#s-step").textContent = sim.steps; $("#s-res").textContent = sim.residual.toExponential(1); spark(); }
      draw();
      frames++;
    }
    if (now - t0 > 1000) { $("#s-fps").textContent = paused || !visible ? "—" : frames; frames = 0; t0 = now; }
    requestAnimationFrame(loop);
  }

  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { const w = canvas.clientWidth; if (Math.abs(w - lastW) > 40) { lastW = w; build(); draw(); } }, 200); });
  let lastW = canvas.clientWidth;
  build();
  // prime the flow so the first frame already has smoke in it
  for (let i = 0; i < 30; i++) sim.step();
  draw();
  requestAnimationFrame(loop);
})();
