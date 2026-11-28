// Frost and warmth. The player's warmth is a resource, but the interesting number is the draft:
// how much open sky hangs over the player's head. A sealed room cuts the loss; a roof vent pulls
// warm air straight out and the loss climbs even as the brazier burns.

import { CONFIG } from './config.js';
import { PHASE } from './config.js';
import { clamp } from './random.js';

export class Frost {
  constructor() {
    this.warmth = CONFIG.warmth.start;
    this.draft = 0;
    this.exposed = 0;
    this.heatHere = 0;
    this.frozen = false;
    this.shiver = 0;
    this.gain = 0;
    this.loss = 0;
  }

  reset() {
    this.warmth = CONFIG.warmth.start;
    this.draft = 0;
    this.exposed = 0;
    this.heatHere = 0;
    this.frozen = false;
    this.shiver = 0;
    this.gain = 0;
    this.loss = 0;
  }

  // Sample the shelter around a point: draft from open sky above and beside, relief from a roof.
  inspect(player, world, heat) {
    const px = player.x;
    const py = player.y + player.h * 0.7;
    const cx = Math.floor(px);
    const cy = Math.floor(py);

    const roof = world.roofCover(cx, cy);
    const openAbove = world.isSkyOpen(cx, cy) ? 1 : 0;
    const openLeft = world.isSkyOpen(cx - 2, cy) ? 1 : 0;
    const openRight = world.isSkyOpen(cx + 2, cy) ? 1 : 0;

    this.exposed = openAbove;
    this.draft = clamp(openAbove * (1 - roof) + (openLeft + openRight) * 0.25, 0, 1);
    this.heatHere = heat.sample(px, py);
    return this.draft;
  }

  // The warmth clock. Returns true on the frame the player freezes.
  update(dt, player, world, heat, phase, blizzard) {
    const c = CONFIG.warmth;
    this.inspect(player, world, heat);

    const base = phase === PHASE.DAY
      ? c.drainDay
      : blizzard ? c.drainBlizzard : c.drainNight;

    const draftLoss = base * (1 + c.draft * this.draft);
    const relief = 1 - c.shelterRelief * clamp(world.roofCover(Math.floor(player.x), Math.floor(player.y + 1)), 0, 1);
    const heatShield = 1 - 0.45 * clamp((this.heatHere - c.gainFloor) / (c.gainCeil - c.gainFloor), 0, 1);
    const loss = draftLoss * relief * heatShield;

    const warm = c.gain * clamp((this.heatHere - c.gainFloor) / (c.gainCeil - c.gainFloor), 0, 1);
    this.gain = warm;
    this.loss = loss;
    this.warmth = clamp(this.warmth + (warm - loss) * dt, 0, c.max);

    if (this.warmth < c.shiverBelow) {
      this.shiver = clamp((c.shiverBelow - this.warmth) / c.shiverBelow, 0, 1);
    } else {
      this.shiver = 0;
    }

    if (this.warmth <= c.freezeAt) {
      this.frozen = true;
      return true;
    }
    return false;
  }

  get fraction() {
    return this.warmth / CONFIG.warmth.max;
  }
}
