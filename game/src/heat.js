// The heat field: one number per cell, 0 to 1, stepped at 8 Hz. Heat diffuses to its neighbours,
// climbs (warm air rises) and leaks to the sky wherever a cell has nothing solid above it. That
// last rule is the whole game: every hole you dig is a hole in your house.

import { CONFIG } from './config.js';
import { conductsOf } from './blocks.js';

export class HeatField {
  constructor(world) {
    this.world = world;
    this.w = world.width;
    this.h = world.height;
    this.field = new Float32Array(this.w * this.h);
    this.delta = new Float32Array(this.w * this.h);
    this.acc = 0;
    this.vent = CONFIG.heat.vent;
    this.tickMs = 0;
    this.ticks = 0;
    this.sources = 0;
  }

  at(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.field[x + y * this.w];
  }

  // Bilinear sample, so the rendered haze does not show the grid steps.
  sample(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    const a = this.at(x0, y0);
    const b = this.at(x0 + 1, y0);
    const c = this.at(x0, y0 + 1);
    const d = this.at(x0 + 1, y0 + 1);
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
  }

  reset() {
    this.field.fill(0);
  }

  // One fixed step. dt is the brazier fuel clock, not the diffusion weight: the weights are the
  // tuned constants, so the same tick always moves the same amount of heat.
  step(dt) {
    const started = performance.now();
    const w = this.w;
    const h = this.h;
    const f = this.field;
    const d = this.delta;
    const cells = this.world.cells;
    const { k, lift, leakSky, max, source } = CONFIG.heat;

    d.fill(0);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = x + y * w;
        const ci = conductsOf(cells[i]);
        if (ci <= 0) continue;
        const ti = f[i];

        if (x + 1 < w) {
          const j = i + 1;
          const c = ci < conductsOf(cells[j]) ? ci : conductsOf(cells[j]);
          let flux = k * (ti - f[j]) * c;
          if (flux > ti) flux = ti;
          if (flux < -f[j]) flux = -f[j];
          d[i] -= flux;
          d[j] += flux;
        }

        if (y + 1 < h) {
          const j = i + w;
          const cj = conductsOf(cells[j]);
          const c = ci < cj ? ci : cj;
          // Diffusion upward plus buoyancy: warmer air pushes up harder.
          let flux = k * (ti - f[j]) * c + lift * ti * c * 0.5;
          if (flux > ti) flux = ti;
          if (flux < -f[j]) flux = -f[j];
          d[i] -= flux;
          d[j] += flux;
        }
      }
    }

    let sources = 0;
    const sky = this.world.sky;
    for (let i = 0; i < f.length; i++) {
      let v = f[i] + d[i];
      if (sky[i] === 1 && v > 0) v *= 1 - leakSky;
      f[i] = v > max ? max : v < 0 ? 0 : v;
    }

    // Advection: a warm cell that sits beside open sky loses heat to the outside air. This is
    // what makes an open mouth or a broken roof cost the room its temperature, not just the one
    // cell the hole is in. A blind shaft has no sky beside it and costs nothing but rock.
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = x + y * w;
        if (sky[i] === 1 || f[i] <= 0) continue;
        let open = 0;
        if (x === 0 || sky[i - 1] === 1) open++;
        if (x === w - 1 || sky[i + 1] === 1) open++;
        if (y === 0 || sky[i - w] === 1) open++;
        if (y === h - 1 || sky[i + w] === 1) open++;
        if (open > 0) f[i] *= 1 - this.vent * open;
      }
    }

    for (const [index, brazier] of this.world.braziers) {
      if (!brazier.lit) continue;
      sources++;
      brazier.fuel -= dt;
      if (brazier.fuel <= 0) {
        brazier.fuel = 0;
        brazier.lit = false;
        this.world.version++;
        continue;
      }
      const x = index % w;
      const y = (index - x) / w;
      const i = index;
      const v = f[i] + source;
      f[i] = v > max ? max : v;
      // The brazier also warms the cell it stands in, and the one just above its flame.
      if (y + 1 < this.h) {
        const u = i + w;
        const v2 = f[u] + source * 0.7;
        f[u] = v2 > max ? max : v2;
      }
      if (y + 2 < this.h) {
        const u = i + 2 * w;
        const v3 = f[u] + source * 0.35;
        f[u] = v3 > max ? max : v3;
      }
    }
    this.sources = sources;
    this.ticks++;
    this.tickMs = this.tickMs * 0.9 + (performance.now() - started) * 0.1;
  }

  // A settled field, used by the screenshot scenes and by the balance harness.
  settle(ticks = 240, dt = 1 / CONFIG.heat.hz) {
    for (let i = 0; i < ticks; i++) this.step(dt);
  }

  // The strongest heat anywhere, for the HUD's fire light.
  peak() {
    let m = 0;
    for (let i = 0; i < this.field.length; i++) if (this.field[i] > m) m = this.field[i];
    return m;
  }
}
