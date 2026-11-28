// The keeper: an axis-aligned body that walks, jumps, steps up a block, and carries what it mines.
// Physics is plain and deterministic; it never touches three.js.

import { CONFIG } from './config.js';
import { clamp } from './random.js';
import { AIR, BRAZIER, BRICK, DEEPSTONE, DEAD_TREE, EMBER_ORE, ICE, MOPHEAD, SNOW, SOIL, STONE, TIMBER, WOOD } from './blocks.js';

const EPS = 1e-4;

const BLOCKS_HARD = {
  [SNOW]: 1,
  [SOIL]: 1,
  [TIMBER]: 1,
  [WOOD]: 1,
  [ICE]: 2,
  [MOPHEAD]: 1,
  [BRICK]: 2,
  [STONE]: 3,
  [DEAD_TREE]: 3,
  [EMBER_ORE]: 3,
  [DEEPSTONE]: 4,
};

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.w = CONFIG.player.width;
    this.h = CONFIG.player.height;
    this.onGround = false;
    this.facing = 1;
    this.walkPhase = 0;
    this.moving = false;
    this.pack = {
      timber: CONFIG.start.timber,
      brick: CONFIG.start.brick,
      stone: 0,
      snow: 0,
      brazier: CONFIG.start.braziers,
      embers: CONFIG.start.embers,
    };
    this.selected = 'timber';
    this.placeCooldown = 0;
    this.mineCooldown = 0;
    this.jumpBuffer = 0;
    this.jumpBuffer = 0; // a tap between two frames still jumps
    this.action = 'idle';
    this.actionT = 0;
    this.handTool = CONFIG.start.handTool;
    this.swing = 'idle';
    this.swingT = 0;
    this.swingTarget = null;
    this.swingBrush = 0;
    this.campGaze = 0;
    this.refuelHint = 'none';
  }

  get centerX() {
    return this.x;
  }

  get centerY() {
    return this.y + this.h * 0.5;
  }

  blocked(world, x, y) {
    const x0 = Math.floor(x - this.w / 2 + EPS);
    const x1 = Math.floor(x + this.w / 2 - EPS);
    const y0 = Math.floor(y + EPS);
    const y1 = Math.floor(y + this.h - EPS);
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        if (world.solid(xx, yy)) return true;
      }
    }
    return false;
  }

  update(dt, input, world, cold) {
    const c = CONFIG.player;
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const speed = cold ? c.stepSpeed : c.speed;

    this.vx = dir * speed;
    if (dir !== 0) this.facing = dir;
    this.moving = dir !== 0;

    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if ((input.jump || this.jumpBuffer > 0) && this.onGround) {
      this.vy = c.jump;
      this.onGround = false;
      this.jumpBuffer = 0;
    }

    this.vy = clamp(this.vy - c.gravity * dt, -c.terminal, c.terminal);

    // Horizontal, with a one-block step up so a doorway does not need a jump.
    const nx = this.x + this.vx * dt;
    if (!this.blocked(world, nx, this.y)) {
      this.x = nx;
    } else if (this.onGround && dir !== 0 && !this.blocked(world, nx, this.y + 1.02)) {
      this.y += 1.02;
      this.x = nx;
    } else {
      this.vx = 0;
    }

    // Vertical.
    const ny = this.y + this.vy * dt;
    if (this.blocked(world, this.x, ny)) {
      if (this.vy < 0) {
        this.y = Math.floor(ny) + 1;
        this.vy = 0;
        this.onGround = true;
      } else {
        this.y = Math.floor(ny + this.h) - this.h - EPS;
        this.vy = 0;
      }
    } else {
      this.y = ny;
      this.onGround = false;
    }

    this.x = clamp(this.x, 1.2, world.width - 1.2);
    if (this.y < 1) {
      this.y = 1;
      this.vy = 0;
      this.onGround = true;
    }

    if (this.onGround && this.moving) this.walkPhase += dt * 9;
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    this.mineCooldown = Math.max(0, this.mineCooldown - dt);

    this.campGaze = dir === 0 ? Math.min(1, this.campGaze + dt * 1.5) : Math.max(0, this.campGaze - dt * 2.2);
    if (this.action === 'idle') this.updateIdle(dt, input, world);
    else this.updateAction(dt, world);
  }

  updateIdle(dt, input, world) {
    if (input.feed && this.pickBrazier()) this.startFeed();
    else if (this.campGaze > 0.6 && this.pickBrazier()) this.startGaze();
  }

  updateAction(dt, world) {
    this.actionT -= dt;
    if (this.actionT <= 0) {
      if (this.action === 'mine') this.finishMine(world);
      else if (this.action === 'place') this.finishPlace(world);
      else if (this.action === 'feed') this.finishFeed(world);
      else if (this.action === 'gaze') this.finishGaze(world);
      this.action = 'idle';
    }
  }

  inReach(x, y) {
    const dx = x + 0.5 - this.x;
    const dy = y + 0.5 - this.centerY;
    return Math.hypot(dx, dy) <= CONFIG.player.reach;
  }

  toolReach(x, y) {
    const dx = x + 0.5 - this.x;
    const dy = y + 0.5 - this.centerY;
    return Math.hypot(dx, dy) <= CONFIG.player.toolRange;
  }

  // Returns the block id mined, or 0 when the swing did nothing.
  mine(world, x, y) {
    if (this.mineCooldown > 0) return 0;
    if (!this.inReach(x, y) || !world.canMine(x, y)) return 0;
    const id = world.get(x, y);
    world.mine(x, y);
    if (id === EMBER_ORE) this.pack.embers += 2;
    else if (id === TIMBER) this.pack.timber += 1;
    else if (id === WOOD || id === DEAD_TREE) this.pack.timber += 2;
    else if (id === BRICK) this.pack.brick += 1;
    else if (id === STONE || id === DEEPSTONE) this.pack.stone += 1;
    else if (id === SNOW) this.pack.snow += 1;
    else if (id === ICE) this.pack.stone += 1;
    else if (id === SOIL) this.pack.stone += 0;
    this.mineCooldown = 0.16;
    return id;
  }

  onSwingEnd(world, minHits = 0) {
    if (this.swingBrush < minHits) return 0;
    const t = this.swingTarget;
    if (!t) return 0;
    const id = world.get(t.x, t.y);
    if (!BLOCKS_HARD[id]) return 0;
    world.mine(t.x, t.y);
    if (id === EMBER_ORE) this.pack.embers += 2;
    else if (id === TIMBER) this.pack.timber += 1;
    else if (id === WOOD || id === DEAD_TREE) this.pack.timber += 2;
    else if (id === BRICK) this.pack.brick += 1;
    else if (id === STONE || id === DEEPSTONE) this.pack.stone += 1;
    else if (id === SNOW) this.pack.snow += 1;
    else if (id === ICE) this.pack.stone += 1;
    else if (id === SOIL) this.pack.stone += 0;
    this.swingBrush = 0;
    return id;
  }

  canPlace(world, x, y) {
    if (this.placeCooldown > 0) return false;
    if (!this.inReach(x, y)) return false;
    if (world.get(x, y) !== AIR) return false;
    const b = this.pack[this.selected];
    if (!b || b <= 0) return false;
    // Never brick yourself in.
    const x0 = Math.floor(this.x - this.w / 2 + EPS);
    const x1 = Math.floor(this.x + this.w / 2 - EPS);
    const y0 = Math.floor(this.y + EPS);
    const y1 = Math.floor(this.y + this.h - EPS);
    return !(x >= x0 && x <= x1 && y >= y0 && y <= y1);
  }

  place(world, x, y) {
    if (!this.canPlace(world, x, y)) return false;
    const idFor = { timber: TIMBER, brick: BRICK, stone: STONE, snow: SNOW, wood: WOOD, brazier: BRAZIER };
    const id = idFor[this.selected];
    if (id === undefined) return false;
    if (this.selected === 'brazier') {
      if (this.pack.brazier <= 0) return false;
      this.pack.brazier -= 1;
      world.place(x, y, BRAZIER);
      const brazier = world.braziers.get(world.index(x, y));
      if (brazier && this.pack.embers > 0) {
        this.pack.embers -= 1;
        brazier.lit = true;
        brazier.fuel = CONFIG.heat.emberSeconds;
      }
    } else {
      this.pack[this.selected] -= 1;
      world.place(x, y, idFor[this.selected]);
    }
    this.placeCooldown = 0.14;
    return true;
  }

  // Feed an adjacent brazier with one ember.
  refuel(world) {
    if (this.pack.embers <= 0) return false;
    for (const [index, brazier] of world.braziers) {
      const x = index % world.width;
      const y = (index - x) / world.width;
      if (Math.hypot(x + 0.5 - this.x, y + 0.5 - this.centerY) > 3.6) continue;
      if (!brazier.lit && brazier.fuel <= 0) {
        brazier.lit = true;
        brazier.fuel = CONFIG.heat.emberSeconds;
        this.pack.embers -= 1;
        return true;
      }
      if (brazier.lit && brazier.fuel < CONFIG.heat.emberSeconds * CONFIG.heat.fuelWarn) {
        brazier.fuel = CONFIG.heat.emberSeconds;
        this.pack.embers -= 1;
        return true;
      }
    }
    return false;
  }

  // Pick the nearest brazier close enough to tend, and remember a readable hint.
  pickBrazier() {
    let best = null;
    let bestD = Infinity;
    for (const [index, brazier] of this.world.braziers) {
      const x = index % this.world.width;
      const y = (index - x) / this.world.width;
      const d = Math.hypot(x + 0.5 - this.x, y + 0.5 - this.centerY);
      if (d > CONFIG.player.campRadius) continue;
      if (d >= bestD) continue;
      bestD = d;
      best = { brazier, x, y, d };
    }
    if (!best) {
      this.refuelHint = 'none';
      return null;
    }
    this.refuelHint = this.buildRefuelHint(best);
    return best;
  }

  buildRefuelHint(best) {
    const { brazier, d } = best;
    if (!brazier.lit && brazier.fuel <= 0) {
      if (this.pack.embers <= 0) return 'need';
      if (d > CONFIG.player.toolRange) return 'far';
      return 'feed';
    }
    if (!brazier.lit) {
      if (this.pack.embers <= 0) return 'need';
      if (d > CONFIG.player.toolRange) return 'far';
      return 'feed';
    }
    if (brazier.fuel >= CONFIG.heat.emberSeconds * CONFIG.heat.fuelReserve) return 'enough';
    if (this.pack.embers <= 0) return 'need';
    if (d > CONFIG.player.toolRange) return 'far';
    return 'feed';
  }

  startMine(world, cell) {
    if (this.swing !== 'idle' || this.action !== 'idle') return;
    if (!this.toolReach(cell.x, cell.y) || !world.canMine(cell.x, cell.y)) return;
    const id = world.get(cell.x, cell.y);
    const hardness = BLOCKS_HARD[id];
    if (!hardness) return;
    this.swing = 'mine';
    this.swingT = CONFIG.player.swingDur;
    this.swingTarget = cell;
    this.swingBrush = 0;
    this.swingHit = 0;
    this.action = 'mine';
    this.actionT = hardness * CONFIG.player.swingDur;
  }

  startPlace(world, cell) {
    if (this.swing !== 'idle' || this.action !== 'idle') return;
    if (!this.toolReach(cell.x, cell.y)) return;
    if (world.get(cell.x, cell.y) !== AIR) return;
    if (this.pack[this.selected] <= 0) return;
    if (!this.canPlace(world, cell.x, cell.y)) return;
    this.swing = 'place';
    this.swingT = CONFIG.player.swingPlace;
    this.swingTarget = cell;
    this.swingBrush = 0;
    this.action = 'place';
    this.actionT = CONFIG.player.swingPlace;
  }

  startFeed() {
    if (this.swing !== 'idle' || this.action !== 'idle') return;
    const b = this.pickBrazier();
    if (!b || this.refuelHint !== 'feed') return;
    this.swing = 'feed';
    this.swingT = CONFIG.player.swingFeedEnter + CONFIG.player.swingFeedIdle + CONFIG.player.swingFeedExit;
    this.action = 'feed';
    this.actionT = CONFIG.player.swingFeedEnter + CONFIG.player.swingFeedIdle + CONFIG.player.swingFeedExit;
  }

  finishMine(world) {
    this.swing = 'idle';
    this.swingT = 0;
    this.swingTarget = null;
    this.swingBrush = 0;
    this.swingHit = 0;
  }

  finishPlace(world) {
    this.swing = 'idle';
    this.swingT = 0;
    const target = this.swingTarget;
    this.swingTarget = null;
    this.swingBrush = 0;
    if (target) this.place(world, target.x, target.y);
  }

  finishFeed(world) {
    this.swing = 'idle';
    this.swingT = 0;
    this.refuel(world);
    this.pickBrazier();
  }

  finishGaze(world) {
    this.swing = 'idle';
    this.swingT = 0;
    this.campGaze = 0;
  }

  startGaze() {
    if (this.swing !== 'idle' || this.action !== 'idle') return;
    this.action = 'gaze';
    this.actionT = CONFIG.player.swingFeedIdle;
  }

  tickSwing(dt, world) {
    if (this.swing === 'idle') return;
    this.swingT -= dt;
    const arc = this.swingArc();
    if (this.swing === 'mine') {
      if (this.swingT > 0 && arc < -CONFIG.player.swingReach) {
        if (this.swingTarget && this.swingBrush < BLOCKS_HARD[world.get(this.swingTarget.x, this.swingTarget.y)] && this.swingT <= CONFIG.player.swingDur - CONFIG.player.swingEnter) {
          this.swingBrush += 1;
        }
      }
      if (this.swingT <= 0) {
        if (this.swingBrush > 0) this.onSwingEnd(world);
        this.swing = 'idle';
      }
    } else if (this.swing === 'place') {
      if (this.swingT <= 0) {
        this.place(world, this.swingTarget.x, this.swingTarget.y);
        this.swing = 'idle';
      }
    } else if (this.swing === 'feed') {
      if (this.swingT <= 0) {
        this.refuel(world);
        this.pickBrazier();
        this.swing = 'idle';
      }
    }
  }

  swingArc() {
    if (this.swing === 'idle') return 0;
    if (this.swing === 'mine') {
      const p = 1 - this.swingT / CONFIG.player.swingDur;
      if (p < CONFIG.player.swingEnter) return -0.6;
      if (p < 1 - CONFIG.player.swingReturn) return -0.8 - Math.sin(p * Math.PI * 2) * 0.2;
      return -0.6 + (1 - p) / CONFIG.player.swingReturn * 0.6;
    }
    if (this.swing === 'place') {
      const p = 1 - this.swingT / CONFIG.player.swingPlace;
      if (p < 0.5) return CONFIG.player.swingPlaceArc * (1 - p * 2);
      return CONFIG.player.swingPlaceArc * (p * 2 - 1);
    }
    if (this.swing === 'feed') {
      const p = 1 - this.swingT / (CONFIG.player.swingFeedEnter + CONFIG.player.swingFeedIdle + CONFIG.player.swingFeedExit);
      if (p < CONFIG.player.swingFeedEnter / (CONFIG.player.swingFeedEnter + CONFIG.player.swingFeedIdle + CONFIG.player.swingFeedExit)) return 0;
      if (p < (CONFIG.player.swingFeedEnter + CONFIG.player.swingFeedIdle) / (CONFIG.player.swingFeedEnter + CONFIG.player.swingFeedIdle + CONFIG.player.swingFeedExit)) return 0.3;
      return 0;
    }
    return 0;
  }
}
