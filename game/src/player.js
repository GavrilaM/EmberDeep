// The keeper: an axis-aligned body that walks, jumps, steps up a block, and carries what it mines.
// Physics is plain and deterministic; it never touches three.js.

import { CONFIG } from './config.js';
import { clamp } from './random.js';
import { AIR, BRAZIER, BRICK, BRICK as _BRICK, DEEPSTONE, EMBER_ORE, ICE, SNOW, SOIL, STONE, TIMBER } from './blocks.js';

const EPS = 1e-4;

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
    this.jumpBuffer = 0; // a tap between two frames still jumps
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
  }

  inReach(x, y) {
    const dx = x + 0.5 - this.x;
    const dy = y + 0.5 - this.centerY;
    return Math.hypot(dx, dy) <= CONFIG.player.reach;
  }

  // Returns the block id mined, or 0 when the swing did nothing.
  mine(world, x, y) {
    if (this.mineCooldown > 0) return 0;
    if (!this.inReach(x, y) || !world.canMine(x, y)) return 0;
    const id = world.get(x, y);
    world.mine(x, y);
    if (id === EMBER_ORE) this.pack.embers += 2;
    else if (id === TIMBER) this.pack.timber += 1;
    else if (id === BRICK) this.pack.brick += 1;
    else if (id === STONE || id === DEEPSTONE) this.pack.stone += 1;
    else if (id === SNOW) this.pack.snow += 1;
    else if (id === ICE) this.pack.stone += 1;
    else if (id === SOIL) this.pack.stone += 0;
    this.mineCooldown = 0.16;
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
    const idFor = { timber: TIMBER, brick: BRICK, stone: STONE, snow: SNOW, brazier: BRAZIER };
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
      if (brazier.lit && brazier.fuel < CONFIG.heat.emberSeconds * 0.75) {
        brazier.fuel += CONFIG.heat.emberSeconds * 0.5;
        this.pack.embers -= 1;
        return true;
      }
    }
    return false;
  }
}
