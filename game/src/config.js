// Every number that shapes Emberdeep's feel lives here, so the game can be retuned without
// touching a rule. The heat and warmth values are hypotheses first: they were tested by
// measuring a closed shelter, an open floor shaft and an open roof vent (see MEASUREMENTS.md).

export const CONFIG = {
  world: {
    width: 96,
    height: 48,
    surface: 30,
    seed: 7,
  },

  render: {
    viewHeight: 15.5,      // world units seen from top to bottom of the screen
    cameraOffset: [5.2, 3.8, 26], // a slight yaw and pitch, so blocks read as cubes
    backdropLayers: 2,     // two darkened copies behind the front plane give the cut depth
    fog: 0x0a1220,
  },

  player: {
    speed: 7.2,
    stepSpeed: 3.9,        // when frozen to the bone
    jump: 12.4,
    gravity: 34,
    terminal: 26,
    width: 0.62,
    height: 1.74,
    reach: 5.4,
    toolRange: 3.0,
    swingDur: 0.34,
    swingReturn: 0.16,
    swingReach: 0.55,
    swingEnter: 0.1,
    swingFeedEnter: 0.1,
    swingFeedIdle: 0.5,
    swingFeedExit: 0.2,
    swingPlace: 0.28,
    swingPlaceRecover: 0.2,
    swingPlaceArc: 0.34,
    placeRecoverOnly: 0.12,
    campRadius: 4.0,
    campGaze: 0.4,
  },

  heat: {
    hz: 8,                 // the heat field steps at 8 Hz: 125 ms
    k: 0.14,               // diffusion coefficient between neighbouring cells
    lift: 0.12,            // buoyancy: warm air climbs
    leakSky: 0.06,         // a cell open to the sky loses this share of its heat each step
    source: 0.09,          // a lit brazier adds this each step, up to max
    vent: 0.05,            // warm air lost through a cell standing beside open sky
    max: 1,
    emberSeconds: 48,      // one ember keeps one brazier lit this long
    fuelWarn: 0.4,         // F hint switches from 'enough' to 'feed it' below this
    fuelReserve: 0.18,     // 'fire has enough fuel' threshold above this
  },

  warmth: {
    max: 100,
    start: 100,
    drainDay: 0.3,
    drainNight: 3.2,
    drainBlizzard: 6.6,
    draft: 0.62,           // extra loss per unit of open sky above you
    shelterRelief: 0.28,   // a roof cuts the base drain by this much
    gain: 20,              // warmth per second at full heat
    gainFloor: 0.3,        // heat below this warms nobody: an open room is a cold room
    gainCeil: 0.58,        // heat at or above this warms at full rate
    shiverBelow: 30,       // movement slows and the screen frosts below this
    freezeAt: 0,
  },

  time: {
    day: 55,
    night: 60,
    blizzardNight: 85,
    blizzardAt: 0.42,      // share of the final night after which the storm hits
    nights: 3,
  },

  start: {
    timber: 26,
    brick: 12,
    braziers: 2,
    embers: 10,
    handTool: 'pick',
  },

  reachableDepth: 30,
};

export const PHASE = {
  DAY: 'day',
  NIGHT: 'night',
};
