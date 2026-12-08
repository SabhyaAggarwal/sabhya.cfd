// A small 2D incompressible flow solver (Stam's "stable fluids") for a wind tunnel:
// uniform inflow on the left, open outlet on the right, slip walls top and bottom,
// and solid cells wherever the obstacle mask says so.
// Grid is (N+2) x (M+2) including a one-cell border. Velocities are in cells/step.

class Tunnel {
  constructor(N, M) {
    this.N = N; this.M = M;
    const S = (N + 2) * (M + 2);
    this.S = S;
    this.u = new Float32Array(S); this.v = new Float32Array(S);
    this.u0 = new Float32Array(S); this.v0 = new Float32Array(S);
    this.p = new Float32Array(S); this.div = new Float32Array(S);
    this.a = new Float32Array(S); this.b = new Float32Array(S);   // two smoke colours
    this.a0 = new Float32Array(S); this.b0 = new Float32Array(S);
    this.curl = new Float32Array(S);
    this.solid = new Uint8Array(S);
    this.inlet = 1.1;
    this.residual = 0;
    this.steps = 0;
  }

  bandH() { return Math.max(3, Math.round(this.M / 22)); }

  IX(i, j) { return i + (this.N + 2) * j; }

  setMask(mask) { // mask: Uint8Array N*M, 1 = solid
    const { N, M } = this;
    this.solid.fill(0);
    for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++)
      this.solid[this.IX(i, j)] = mask[(i - 1) + N * (j - 1)];
    // top & bottom walls + inlet column are solid for the pressure solve
    for (let i = 0; i <= N + 1; i++) { this.solid[this.IX(i, 0)] = 1; this.solid[this.IX(i, M + 1)] = 1; }
    for (let j = 0; j <= M + 1; j++) this.solid[this.IX(0, j)] = 1;
  }

  reset() {
    for (const f of [this.u, this.v, this.p, this.a, this.b]) f.fill(0);
    const { N, M } = this;
    for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++) {
      const k = this.IX(i, j);
      if (this.solid[k]) continue;
      this.u[k] = this.inlet;
      const band = Math.floor((j - 1) / this.bandH());
      this.a[k] = band % 4 === 0 ? 1 : 0;
      this.b[k] = band % 4 === 2 ? 1 : 0;
    }
    this.steps = 0;
  }

  boundary() {
    const { N, M, u, v, a, b } = this;
    const W = N + 2;
    for (let j = 1; j <= M; j++) {
      const L = j * W, R = j * W + N + 1;
      u[L] = this.inlet; v[L] = 0;                    // inlet
      u[R] = u[R - 1]; v[R] = v[R - 1];               // outlet: zero gradient
      // smoke streaks: alternate bands, gaps between them
      const band = Math.floor((j - 1) / this.bandH());
      a[L] = band % 4 === 0 ? 1 : 0;
      b[L] = band % 4 === 2 ? 1 : 0;
      a[R] = a[R - 1]; b[R] = b[R - 1];
    }
    for (let i = 0; i <= N + 1; i++) {               // slip walls
      const T = i, B = (M + 1) * W + i;
      u[T] = u[T + W]; v[T] = 0; u[B] = u[B - W]; v[B] = 0;
      a[T] = a[B] = b[T] = b[B] = 0;
    }
    const s = this.solid;
    for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++) {
      const k = i + W * j;
      if (s[k]) { u[k] = 0; v[k] = 0; a[k] = 0; b[k] = 0; }
    }
  }

  advect(d, d0, u, v) {
    const { N, M, solid } = this;
    const W = N + 2;
    for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++) {
      const k = i + W * j;
      if (solid[k]) continue;
      let x = i - u[k], y = j - v[k];
      if (x < 0.5) x = 0.5; if (x > N + 0.5) x = N + 0.5;
      if (y < 0.5) y = 0.5; if (y > M + 0.5) y = M + 0.5;
      const i0 = x | 0, j0 = y | 0, s1 = x - i0, t1 = y - j0, s0 = 1 - s1, t0 = 1 - t1;
      const k0 = i0 + W * j0;
      d[k] = s0 * (t0 * d0[k0] + t1 * d0[k0 + W]) + s1 * (t0 * d0[k0 + 1] + t1 * d0[k0 + 1 + W]);
    }
  }

  project(iters) {
    const { N, M, u, v, p, div, solid } = this;
    const W = N + 2;
    for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++) {
      const k = i + W * j;
      div[k] = solid[k] ? 0 : -0.5 * (u[k + 1] - u[k - 1] + v[k + W] - v[k - W]);
    }
    // Gauss–Seidel with over-relaxation. Solid neighbours mirror the centre (dp/dn = 0);
    // the outlet column (i = N+1) holds p = 0.
    for (let it = 0; it < iters; it++) {
      for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++) {
        const k = i + W * j;
        if (solid[k]) continue;
        let sum = 0, n = 0;
        if (!solid[k - 1]) { sum += p[k - 1]; n++; }
        if (i === N) { n++; } else if (!solid[k + 1]) { sum += p[k + 1]; n++; }
        if (!solid[k - W]) { sum += p[k - W]; n++; }
        if (!solid[k + W]) { sum += p[k + W]; n++; }
        if (n) p[k] += 1.7 * ((div[k] + sum) / n - p[k]);
      }
    }
    this.measure();
    for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++) {
      const k = i + W * j;
      if (solid[k]) continue;
      const pc = p[k];
      const pl = solid[k - 1] ? pc : p[k - 1];
      const pr = i === N ? 0 : (solid[k + 1] ? pc : p[k + 1]);
      const pd = solid[k - W] ? pc : p[k - W];
      const pu = solid[k + W] ? pc : p[k + W];
      u[k] -= 0.5 * (pr - pl);
      v[k] -= 0.5 * (pu - pd);
    }
  }

  // RMS residual of the pressure Poisson equation after the last solve
  measure() {
    const { N, M, p, div, solid } = this;
    const W = N + 2;
    let sum = 0, cnt = 0;
    for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++) {
      const k = i + W * j;
      if (solid[k]) continue;
      let s = 0, n = 0;
      if (!solid[k - 1]) { s += p[k - 1]; n++; }
      if (i === N) { n++; } else if (!solid[k + 1]) { s += p[k + 1]; n++; }
      if (!solid[k - W]) { s += p[k - W]; n++; }
      if (!solid[k + W]) { s += p[k + W]; n++; }
      const r = div[k] + s - n * p[k];
      sum += r * r; cnt++;
    }
    this.residual = Math.sqrt(sum / Math.max(1, cnt));
  }

  vorticity(eps) {
    const { N, M, u, v, curl, solid } = this;
    const W = N + 2;
    for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++) {
      const k = i + W * j;
      curl[k] = 0.5 * ((v[k + 1] - v[k - 1]) - (u[k + W] - u[k - W]));
    }
    if (!eps) return;
    for (let j = 2; j < M; j++) for (let i = 2; i < N; i++) {
      const k = i + W * j;
      if (solid[k]) continue;
      const dx = 0.5 * (Math.abs(curl[k + 1]) - Math.abs(curl[k - 1]));
      const dy = 0.5 * (Math.abs(curl[k + W]) - Math.abs(curl[k - W]));
      const len = Math.hypot(dx, dy) + 1e-5;
      const c = curl[k];
      u[k] += eps * (dy / len) * c;
      v[k] -= eps * (dx / len) * c;
    }
  }

  splat(x, y, dx, dy, radius, which) {
    const { N, M } = this;
    const W = N + 2;
    const r2 = radius * radius;
    const i0 = Math.max(1, Math.floor(x - radius * 2)), i1 = Math.min(N, Math.ceil(x + radius * 2));
    const j0 = Math.max(1, Math.floor(y - radius * 2)), j1 = Math.min(M, Math.ceil(y + radius * 2));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = i + W * j;
      if (this.solid[k]) continue;
      const g = Math.exp(-((i - x) ** 2 + (j - y) ** 2) / r2);
      this.u[k] += dx * g; this.v[k] += dy * g;
      if (which === 0) this.a[k] = Math.min(1, this.a[k] + g * 0.9);
      else this.b[k] = Math.min(1, this.b[k] + g * 0.9);
    }
  }

  step() {
    this.boundary();
    this.vorticity(0.12);
    // tiny wobble in the inflow so vortex shedding starts on its own
    const { N, M, v } = this;
    const W = N + 2, jm = (M / 2) | 0;
    v[3 + W * jm] += Math.sin(this.steps * 0.07) * 0.08;

    this.project(24);
    this.u0.set(this.u); this.v0.set(this.v);
    this.advect(this.u, this.u0, this.u0, this.v0);
    this.advect(this.v, this.v0, this.u0, this.v0);
    this.boundary();
    this.project(24);
    this.a0.set(this.a); this.b0.set(this.b);
    this.advect(this.a, this.a0, this.u, this.v);
    this.advect(this.b, this.b0, this.u, this.v);
    const { a, b } = this;
    for (let k = 0; k < this.S; k++) { a[k] *= 0.9985; b[k] *= 0.9985; }
    this.steps++;
  }
}
window.Tunnel = Tunnel;
