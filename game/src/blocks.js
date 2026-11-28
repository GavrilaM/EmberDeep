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

export const BLOCKS = {
  [AIR]: { name: 'air', solid: false, conducts: 1.0, color: 0x000000, hardness: 0, placeable: false },
  [SNOW]: { name: 'snow', solid: true, conducts: 0.2, color: 0xdce8f4, hardness: 0.28, placeable: true, sparkle: 0.06 },
  [SOIL]: { name: 'soil', solid: true, conducts: 0.45, color: 0x4a3527, hardness: 0.5, placeable: true },
  [STONE]: { name: 'stone', solid: true, conducts: 0.25, color: 0x596170, hardness: 1.0, placeable: true },
  [DEEPSTONE]: { name: 'deepstone', solid: true, conducts: 0.3, color: 0x3a4150, hardness: 1.5, placeable: true },
  [ICE]: { name: 'ice', solid: true, conducts: 0.55, color: 0x9ecfe4, hardness: 0.7, placeable: true, sparkle: 0.18 },
  [EMBER_ORE]: { name: 'ember ore', solid: true, conducts: 0.3, color: 0x6a4436, hardness: 1.4, placeable: false, ember: 1 },
  [TIMBER]: { name: 'timber', solid: true, conducts: 0.1, color: 0x8a5a34, hardness: 0.45, placeable: true },
  [BRICK]: { name: 'brick', solid: true, conducts: 0.15, color: 0x6f6a60, hardness: 0.9, placeable: true },
  [BEDROCK]: { name: 'bedrock', solid: true, conducts: 0.0, color: 0x22262e, hardness: Infinity, placeable: false },
  [BRAZIER]: { name: 'brazier', solid: false, conducts: 1.0, color: 0x2f3a48, hardness: 0.4, placeable: false },
};

export const PLACEABLE = [TIMBER, BRICK, STONE, SNOW, ICE];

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
