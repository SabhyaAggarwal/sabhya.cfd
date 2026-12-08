# sabhya.cfd

A wind tunnel with my name in it. The home page runs a live 2D fluid simulation (Stam's stable fluids) with the letters SABHYA as solid walls. Air comes in on the left and sheds vortices off the letters. Move or drag to stir it, switch between smoke, speed and vorticity, and change the inlet speed. Below it, the rest of the site is written up as a technical report.

The residual in the corner is real: it's the RMS error left in each pressure solve.

Plain HTML, CSS and JavaScript. No build step, no framework.

## Develop

```bash
cd site
python3 -m http.server 8080
```

Open http://localhost:8080.

## Edit content

What the site says about me lives in [`site/data.js`](site/data.js) (the same content as sabhya.me's `src/data.ts`).

## Layout

| Path | What |
|---|---|
| `site/fluid.js` | The solver: advection, pressure projection with solid cells, vorticity confinement |
| `site/main.js` | Canvas rendering, colour maps, pointer stirring, HUD, and the report sections |
| `site/data.js` | Profile, projects and the smaller "bench" list |
| `Dockerfile`, `nginx.conf` | Production image: nginx serving `site/` on port 8080, `/healthz` for health checks |

## Run the container

```bash
docker build -t sabhya.cfd .
docker run --rm -p 8080:8080 sabhya.cfd
```

## Deployment

Runs on Orchard (project sabhya.me, deployment `sabhya.cfd`), auto-deploying `main`. Until the domain is connected it's served at https://sabhya.me/sabhya.cfd/ ; nginx strips that prefix, and the page uses relative asset paths so it works at both places.

Visits are counted by the same private analytics as sabhya.me (`site/a.js` → stats.apps.sabhya.me), shown on one combined dashboard with a per-site filter. `?notrack=1` stops counting your own visits.
