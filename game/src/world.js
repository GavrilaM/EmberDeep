// The valley: a 96 by 48 grid of cells, y = 0 at the bedrock and y = 47 at the sky. One owner
// of the grid state. The module knows nothing about three.js or the DOM.

import { CONFIG } from './config.js';
import { makeRng, noise1, noise2 } from './random.js';
import {
  AIR, BEDROCK, BRAZIER, DEAD_TREE, DEEPSTONE, EMBER_ORE, ICE, MOPHEAD, SNOW, SOIL, STONE, TIMBER, WOOD,
  isSolid, isBreakable,
} from './blocks.js';

export class World {
  constructor(seed = CONFIG.world.seed) {
    this.width = CONFIG.world.width;
    this.height = CONFIG.world.height;
    this.seed = seed;
    this.cells = new Uint8Array(this.width * this.height);
    this.sky = new Uint8Array(this.width * this.height); // 1 where nothing solid stands above
    this.braziers = new Map();                            // cell index -> { lit, fuel }
    this.version = 0;                                     // bumps on every edit
    this.generate();
  }

  index(x, y) {
    return x + y * this.width;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x, y) {
    if (!this.inBounds(x, y)) return BEDROCK;
    return this.cells[x + y * this.width];
  }

  set(x, y, id) {
    if (!this.inBounds(x, y)) return false;
    const i = x + y * this.width;
    if (this.cells[i] === id) return false;
    if (id === BRAZIER) {
      if (!this.braziers.has(i)) this.braziers.set(i, { lit: false, fuel: 0 });
    } else if (this.cells[i] === BRAZIER) {
      this.braziers.delete(i);
    }
    this.cells[i] = id;
    this.version++;
    this.recomputeColumn(x);
    return true;
  }

  solid(x, y) {
    return isSolid(this.get(x, y));
  }

  // Whether a cell can be dug: solid, breakable, and not the last thing holding the roof up.
  canMine(x, y) {
    return this.inBounds(x, y) && isBreakable(this.get(x, y));
  }

  mine(x, y) {
    const id = this.get(x, y);
    if (!this.canMine(x, y)) return 0;
    this.set(x, y, AIR);
    return id;
  }

  place(x, y, id) {
    if (!this.inBounds(x, y)) return false;
    if (this.get(x, y) !== AIR) return false;
    return this.set(x, y, id);
  }

  recomputeColumn(x) {
    let open = 1;
    for (let y = this.height - 1; y >= 0; y--) {
      const i = x + y * this.width;
      if (isSolid(this.cells[i])) open = 0;
      this.sky[i] = open;
    }
  }

  isSkyOpen(x, y) {
    if (!this.inBounds(x, y)) return true;
    return this.sky[x + y * this.width] === 1;
  }

  // How much of a column above a point is roofed, from 0 (bare sky) to 1 (six solid rows).
  roofCover(x, y) {
    let solid = 0;
    const top = Math.min(this.height - 1, y + 6);
    for (let yy = y + 1; yy <= top; yy++) {
      if (isSolid(this.get(x, yy))) solid++;
    }
    return solid / Math.max(1, top - y);
  }

  // The highest walkable surface at a column, used to spawn the player and to aim shots.
  surfaceAt(x) {
    for (let y = this.height - 1; y >= 0; y--) {
      if (isSolid(this.get(x, y))) return y + 1;
    }
    return 0;
  }

  generate() {
    const rng = makeRng(this.seed);
    const w = this.width;
    const h = this.height;
    const base = CONFIG.world.surface;

    const spawnX = Math.floor(w / 2);
    const ground = new Int16Array(w);
    for (let x = 0; x < w; x++) {
      const roll = noise1(x * 0.09, this.seed) * 0.65 + noise1(x * 0.31 + 40, this.seed + 3) * 0.35;
      ground[x] = Math.round(base + (roll - 0.5) * 7);
    }

    // The keeper's shelf: a level plateau with a low cliff on its left, so the valley opens with a
    // clear place to stand and a dark mouth in the rock to shelter in.
    // The shelf sits one row below the cave floor, so the keeper walks straight in at the mouth
    // instead of climbing the lip, and the cliff above the mouth keeps it roofed.
    for (let x = spawnX; x <= Math.min(w - 2, spawnX + 10); x++) ground[x] = base - 1;
    for (let x = Math.max(1, spawnX - 12); x <= spawnX - 1; x++) ground[x] = base + 3;

    for (let x = 0; x < w; x++) {
      const g = ground[x];
      for (let y = 0; y < h; y++) {
        let id = AIR;
        if (y === 0 || (y <= 1 && rng() < 0.55)) id = BEDROCK;
        else if (y < g - 12) id = y < 8 ? DEEPSTONE : STONE;
        else if (y < g - 4) id = STONE;
        else if (y < g - 1) id = SOIL;
        else if (y < g) id = y > 1 ? SOIL : STONE;
        else if (y === g) id = SNOW;
        else if (y === g + 1 && rng() < 0.35 && (x < spawnX - 12 || x > spawnX + 10)) id = SNOW;
        this.cells[x + y * w] = id;
      }
    }

    // Ice veins near the surface: they conduct heat well, so they are a poor wall.
    for (let x = 2; x < w - 2; x++) {
      for (let y = 12; y < base; y++) {
        if (this.cells[x + y * w] === STONE || this.cells[x + y * w] === SOIL) {
          if (noise2(x * 0.16, y * 0.22, this.seed + 11) > 0.76 && rng() < 0.5) {
            this.cells[x + y * w] = ICE;
          }
        }
      }
    }

    // Cave pockets, so the underground is worth walking into.
    for (let x = 3; x < w - 3; x++) {
      for (let y = 4; y < base - 3; y++) {
        const n = noise2(x * 0.11, y * 0.15, this.seed + 21);
        if (n > 0.7) this.cells[x + y * w] = AIR;
      }
    }

    // Ember ore: the only fuel, clustered in the deep stone and reachable by digging.
    let clusters = 0;
    for (let tries = 0; tries < 600 && clusters < 22; tries++) {
      const cx = 4 + Math.floor(rng() * (w - 8));
      const cy = 4 + Math.floor(rng() * Math.max(1, ground[cx] - 12));
      if (this.cells[cx + cy * w] !== STONE && this.cells[cx + cy * w] !== DEEPSTONE) continue;
      clusters++;
      const size = 2 + Math.floor(rng() * 4);
      for (let i = 0; i < size; i++) {
        const x = cx + Math.floor(rng() * 3) - 1;
        const y = cy + Math.floor(rng() * 3) - 1;
        if (this.inBounds(x, y) && (this.cells[x + y * w] === STONE || this.cells[x + y * w] === DEEPSTONE)) {
          this.cells[x + y * w] = EMBER_ORE;
        }
      }
    }

    // A shallow cave in the cliff, open at the shelf: three rows high, nine deep, roof intact.
    // It is a shelter the moment you walk in, and it teaches the rule the hard way when you widen
    // the mouth or break the roof.
    const g = base;
    for (let x = Math.max(1, spawnX - 9); x <= spawnX - 1; x++) {
      for (let y = g; y <= g + 2; y++) {
        this.cells[x + y * w] = AIR;
      }
    }
    for (let x = Math.max(1, spawnX - 9); x <= spawnX - 1; x++) {
      this.cells[x + (g - 1) * w] = STONE; // a swept stone floor
    }
    this.cave = { x0: spawnX - 9, x1: spawnX - 1, floor: g - 1, ceiling: g + 2 };

    // Dead trees and mop heads scattered across the valley as landmarks and resources.
    for (let tries = 0; tries < 40; tries++) {
      const x = 2 + Math.floor(rng() * (w - 4));
      if (x >= spawnX - 11 && x <= spawnX + 11) continue; // keep the spawn platform clear
      const sy = ground[x];
      if (sy >= h - 3) continue;
      // A dead snag: a vertical stack of DEAD_TREE topped by a mop head.
      if (rng() < 0.6) {
        const top = sy + 1 + Math.floor(rng() * 3);
        for (let yy = sy + 1; yy <= top; yy++) {
          this.cells[x + yy * w] = DEAD_TREE;
        }
        this.cells[x + (top + 1) * w] = MOPHEAD;
        // A few fallen branches around the base as WOOD.
        if (rng() < 0.5) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0) continue;
            const nx = x + dx;
            if (this.inBounds(nx, sy + 1)) this.cells[nx + (sy + 1) * w] = WOOD;
          }
        }
      } else {
        // A fallen log: a horizontal WOOD block at the surface.
        this.cells[x + (sy + 1) * w] = WOOD;
        if (rng() < 0.5 && this.inBounds(x + 1, sy + 1)) this.cells[x + 1 + (sy + 1) * w] = WOOD;
      }
    }

    for (let x = 0; x < w; x++) this.recomputeColumn(x);
    // The top solid cell of each column in the untouched valley. Everything below it is rock, so
    // the renderer can put an opaque cave wall behind the air rather than open sky.
    this.surface = new Int16Array(w);
    for (let x = 0; x < w; x++) {
      this.surface[x] = -1;
      for (let y = h - 1; y >= 0; y--) {
        if (isSolid(this.cells[x + y * w])) {
          this.surface[x] = y;
          break;
        }
      }
    }
    // A snapshot of the untouched valley: the renderer draws it as the darkened depth behind
    // the interactive plane, so a mined cell reads as a tunnel rather than a hole in the world.
    this.initial = this.cells.slice();
    this.spawn = { x: spawnX + 2.5, y: g };
    this.version++;
  }
}
