// The materials of Emberdeep. `conducts` is how readily heat crosses a cell of that material:
// air carries it freely, timber and emberglass resist, bedrock refuses. Those numbers are what
// make a sealed room hold warmth and an open shaft lose it.

export const AIR = 0;
export const SNOW = 1;
export const SOIL = 2;
export const STONE = 3;
export const DEEPSTONE = 4;
export const ICE = 5;
export const EMBER_ORE = 6;
export const TIMBER = 7;
export const BRICK = 8;
export const BEDROCK = 9;
export const BRAZIER = 10;
export const WOOD = 11;
export const MOPHEAD = 12;
export const DEAD_TREE = 13;

export const BLOCKS = {
  [AIR]: { name: 'air', solid: false, conducts: 1.0, color: 0x000000, hardness: 0, placeable: false, desc: 'The valley itself. Open sky above you is the thing that kills the fire.' },
  [SNOW]: { name: 'snow', solid: true, conducts: 0.2, color: 0xdce8f4, hardness: 0.28, placeable: true, sparkle: 0.06, desc: 'Soft cap on the valley. Mines fast; a poor roof because warmth leaks through it.' },
  [SOIL]: { name: 'soil', solid: true, conducts: 0.45, color: 0x4a3527, hardness: 0.5, placeable: true, desc: 'The topsoil under the snow. Not worth keeping; stone is the better wall.' },
  [STONE]: { name: 'stone', solid: true, conducts: 0.25, color: 0x596170, hardness: 1.0, placeable: true, desc: 'The rock of the valley. Takes several strikes, and makes the shelter that holds heat.' },
  [DEEPSTONE]: { name: 'deepstone', solid: true, conducts: 0.3, color: 0x3a4150, hardness: 1.5, placeable: true, desc: 'Deeper, harder stone. A slow seam to dig through when the shallow rock runs out.' },
  [ICE]: { name: 'ice', solid: true, conducts: 0.55, color: 0x9ecfe4, hardness: 0.7, placeable: true, sparkle: 0.18, desc: 'A frozen vein. Breaks easier than stone, but conducts heat well, so it is a poor wall.' },
  [EMBER_ORE]: { name: 'ember ore', solid: true, conducts: 0.3, color: 0x6a4436, hardness: 1.4, placeable: false, ember: 1, desc: 'Mine for fire fuel. Each ore drops two embers; the brazier needs one to light.' },
  [TIMBER]: { name: 'timber', solid: true, conducts: 0.1, color: 0x8a5a34, hardness: 0.45, placeable: true, desc: "The keeper's wood. Light, easy to carry, and the best thing to seal a doorway." },
  [BRICK]: { name: 'brick', solid: true, conducts: 0.15, color: 0x6f6a60, hardness: 0.9, placeable: true, desc: 'Fired clay. Heavier than timber, and the strongest wall you can lay by hand.' },
  [BEDROCK]: { name: 'bedrock', solid: true, conducts: 0.0, color: 0x22262e, hardness: Infinity, placeable: false, desc: 'The bottom of the world. Nothing mines it.' },
  [BRAZIER]: { name: 'brazier', solid: false, conducts: 1.0, color: 0x2f3a48, hardness: 0.4, placeable: false, desc: 'Holds the fire. Place it over rock, then feed it one ember to light.' },
  [WOOD]: { name: 'wood', solid: true, conducts: 0.08, color: 0x6a4226, hardness: 0.55, placeable: true, desc: "Fallen dead tree. Chop a dead tree with the pick to get wood. Seals draft well." },
  [MOPHEAD]: { name: 'mop', solid: false, conducts: 1.0, color: 0x7a5a3a, hardness: 0.3, placeable: false, desc: "A dead mop head. Good for mopping up spill — not much use here." },
  [DEAD_TREE]: { name: 'dead tree', solid: true, conducts: 0.12, color: 0x5a3a22, hardness: 0.6, placeable: false, desc: "A dead snag, stripped by frost. Chop it for wood. A landmark worth finding." },
};

export const PLACEABLE = [TIMBER, BRICK, STONE, SNOW, ICE, WOOD];

export function isSolid(id) {
  return BLOCKS[id] ? BLOCKS[id].solid : false;
}

export function conductsOf(id) {
  const b = BLOCKS[id];
  return b ? b.conducts : 1.0;
}

export function colorOf(id) {
  const b = BLOCKS[id];
  return b ? b.color : 0x000000;
}

export function nameOf(id) {
  const b = BLOCKS[id];
  return b ? b.name : 'air';
}

export function isBreakable(id) {
  const b = BLOCKS[id];
  return !!b && b.solid && Number.isFinite(b.hardness);
}
