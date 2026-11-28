// Staged scenes for the entry's screenshots. Each one is a state a player can reach in ordinary
// play: a shelter holding warmth, the title valley, a roof vent bleeding heat, the third-night
// blizzard. `?shot=<name>&seed=N` stages one and sets window.__shotReady when it is drawn.

import { AIR, BRAZIER, BRICK, SNOW, STONE, TIMBER } from './blocks.js';
import { CONFIG } from './config.js';

function carve(world, x0, y0, x1, y1, id = AIR) {
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      if (world.inBounds(x, y)) world.set(x, y, id);
    }
  }
}

function litBrazier(world, x, y, fuel = CONFIG.heat.emberSeconds * 4) {
  world.set(x, y, BRAZIER);
  const brazier = world.braziers.get(world.index(x, y));
  if (brazier) {
    brazier.lit = true;
    brazier.fuel = fuel;
  }
}

// The room the keeper dug into the cliff, its mouth sealed with timber: the state the strongest
// screenshot has to show, a shelter that is visibly holding heat.
function shelter(world, base) {
  const doorX = world.cave.x1;
  const sx = world.cave.x0;
  carve(world, sx, base, doorX - 1, base + 2);
  carve(world, sx, base - 1, doorX - 1, base - 1, TIMBER);
  carve(world, sx, base, sx, base + 2, BRICK);
  for (let x = sx; x <= doorX - 1; x++) world.set(x, base + 3, x < sx + 4 ? TIMBER : BRICK);
  carve(world, doorX, base, doorX, base + 2, TIMBER);
  litBrazier(world, sx + 2, base);
  return { sx, doorX };
}

export function applyShot(game, name, seed) {
  const world = game.world;
  game.state = 'play';
  game.hud.show(true);
  game.hud.showTitle(false);
  game.hud.showResult(null);
  game.pointer.inside = false;

  const base = CONFIG.world.surface;

  if (name === 'start') {
    game.state = 'title';
    game.hud.show(false);
    game.hud.showTitle(true);
    const sx = Math.floor(world.spawn.x);
    litBrazier(world, sx + 4, base + 1);
    game.heat.settle(140);
    game.worldRenderer.rebuild(world);
    game.worldRenderer.updateHeat(world, game.heat, game.camera.camera);
    game.player.x = sx + 2;
    game.player.y = base + 1;
    game.player.facing = 1;
    game.camera.snap(sx + 3, base + 3, world);
    game.shotNight = 0.62;
    game.night = 0.62;
    game.plume.warm(1.6, world, game.heat, game.camera);
    return;
  }

  if (name === 'shelter' || name === 'vent' || name === 'blizzard') {
    const { sx } = shelter(world, base);
    if (name === 'vent') {
      // Two cells of roof opened: the plume that climbs out of them is the point of the picture.
      carve(world, sx + 5, base + 3, sx + 6, base + 3, AIR);
    }
    game.worldRenderer.rebuild(world);
    game.heat.settle(name === 'shelter' ? 360 : 460);
    game.stage = name === 'blizzard' ? 5 : 3;
    game.stageTime = name === 'blizzard' ? CONFIG.time.blizzardNight * 0.62 : CONFIG.time.night * 0.35;
    game.night = 1;
    game.blizzard = name === 'blizzard' ? 1 : 0;
    game.player.x = name === 'shelter' ? sx + 4.5 : sx + 5.5;
    game.player.y = base;
    game.player.facing = 1;
    game.frost.inspect(game.player, world, game.heat);
    game.frost.warmth = name === 'shelter' ? 86 : name === 'vent' ? 44 : 36;
    game.frost.shiver = Math.max(0, (CONFIG.warmth.shiverBelow - game.frost.warmth) / CONFIG.warmth.shiverBelow);
    game.camera.snap(sx + 4, base + 3, world);
    game.worldRenderer.updateHeat(world, game.heat, game.camera.camera);
    game.plume.warm(2.4, world, game.heat, game.camera);
    if (name === 'blizzard') game.camera.shake = 0.25;
    return;
  }

  if (name === 'dawn') {
    game.win();
    game.night = 0.05;
    game.camera.snap(world.spawn.x, base + 5, world);
  }
}
