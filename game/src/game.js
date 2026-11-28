// The run: three days, three nights, one fire. This module owns the clock, the stage machine, the
// heat step, input, and the HUD's state. It is the only place that ties simulation to rendering.

import * as THREE from '../vendor/three.min.js';
import { CONFIG, PHASE } from './config.js';
import { World } from './world.js';
import { HeatField } from './heat.js';
import { Player } from './player.js';
import { Frost } from './frost.js';
import { Camera } from './camera.js';
import { WorldRenderer, SkyRenderer, PlumeRenderer } from './render_world.js';
import { Hud } from './render_ui.js';
import { Audio } from './audio.js';
import { AIR, BRAZIER, colorOf } from './blocks.js';
import { clamp, lerp } from './random.js';

const DAY_SKY = new THREE.Color(0x8fb3cc);
const NIGHT_SKY = new THREE.Color(0x060b13);

function minutes(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    this.scene.background = NIGHT_SKY.clone();
    this.scene.fog = new THREE.Fog(0x0a1420, 34, 86);

    this.hemi = new THREE.HemisphereLight(0xc3dcf2, 0x1b2431, 0.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xe6f2ff, 1.1);
    this.sun.position.set(-26, 44, 30);
    this.scene.add(this.sun);
    this.moonLight = new THREE.DirectionalLight(0x9cc0e8, 0.6);
    this.moonLight.position.set(18, 30, 22);
    this.scene.add(this.moonLight);
    this.fill = new THREE.AmbientLight(0x4a5a70, 0.5);
    this.scene.add(this.fill);

    this.camera = new Camera(canvas);
    this.sky = new SkyRenderer(this.scene);
    this.worldRenderer = new WorldRenderer(this.scene);
    this.plume = new PlumeRenderer(this.scene);
    this.hud = new Hud();
    this.audio = new Audio();
    this.frost = new Frost();

    this.selection = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
      new THREE.LineBasicMaterial({ color: 0xf2f7ff, transparent: true, opacity: 0.85 }),
    );
    this.selection.visible = false;
    this.scene.add(this.selection);

    this.state = 'title';
    this.input = { left: false, right: false, jump: false };
    this.pointer = { x: 0, y: 0, inside: false };
    this.elapsed = 0;
    this.night = 0;
    this.blizzard = 0;
    this.time = 0;
    this.stats = { mined: 0, placed: 0, fed: 0, nights: 0 };
    this.toast = '';
    this.toastUpdated = false;
    this.toastAge = 0;
    this.stages = [
      { phase: PHASE.DAY, dur: CONFIG.time.day, night: 1 },
      { phase: PHASE.NIGHT, dur: CONFIG.time.night, night: 1 },
      { phase: PHASE.DAY, dur: CONFIG.time.day, night: 2 },
      { phase: PHASE.NIGHT, dur: CONFIG.time.night, night: 2 },
      { phase: PHASE.DAY, dur: CONFIG.time.day, night: 3 },
      { phase: PHASE.NIGHT, dur: CONFIG.time.blizzardNight, night: 3, final: true },
    ];
    this.frameCount = 0;

    this.newRun(CONFIG.world.seed);
    this.bindInput();
    this.hud.show(false);
    window.addEventListener('resize', () => this.resize());
    this.resize();

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  newRun(seed = CONFIG.world.seed) {
    this.world = new World(seed);
    this.heat = new HeatField(this.world);
    this.frost = new Frost();
    this.player = new Player(this.world.spawn.x, this.world.spawn.y);
    this.worldRenderer.rebuild(this.world);
    this.stage = 0;
    this.stageTime = 0;
    this.night = 0;
    this.blizzard = 0;
    this.stats = { mined: 0, placed: 0, fed: 0, nights: 0 };
    this.lastLit = 0;
    this.camera.snap(this.world.spawn.x, this.world.spawn.y + 3, this.world);
    this.heatAcc = 0;
    this.hud.cache = {};
    this.hud.showResult(null);
    this.hover = null;
  }

  begin() {
    this.audio.start();
    this.state = 'play';
    this.hud.show(true);
    this.hud.showTitle(false);
    this.hud.showResult(null);
    this.say('The valley is cold. Get a fire in the rock before dark.');
  }

  restart() {
    this.newRun(CONFIG.world.seed);
    this.state = 'play';
    this.hud.show(true);
    this.hud.showTitle(false);
    this.hud.showResult(null);
    this.say('A fresh valley, the same cold.');
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.resize();
  }

  say(message) {
    this.toast = message;
    this.toastAge = 0;
    this.toastUpdated = true;
  }

  bindInput() {
    const canvas = this.canvas;

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (key === 'a' || key === 'arrowleft') this.input.left = true;
      if (key === 'd' || key === 'arrowright') this.input.right = true;
      if (key === ' ' || key === 'w' || key === 'arrowup') {
        this.input.jump = true;
        this.player.jumpBuffer = 0.14;
        event.preventDefault();
      }
      if (key === 'r') this.restart();
      if (key === 'f' && this.state === 'play') {
        if (this.player.refuel(this.world)) {
          this.stats.fed++;
          this.audio.feed();
          this.say('You feed the fire an ember.');
        } else {
          this.say('No ember to spare, or no brazier within reach.');
        }
      }
      if (key >= '1' && key <= '5') {
        const keys = ['timber', 'brick', 'stone', 'snow', 'brazier'];
        this.player.selected = keys[Number(key) - 1];
      }
    });

    window.addEventListener('keyup', (event) => {
      const key = event.key.toLowerCase();
      if (key === 'a' || key === 'arrowleft') this.input.left = false;
      if (key === 'd' || key === 'arrowright') this.input.right = false;
      if (key === ' ' || key === 'w' || key === 'arrowup') this.input.jump = false;
    });

    canvas.addEventListener('mousemove', (event) => {
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
      this.pointer.inside = true;
    });

    canvas.addEventListener('mouseleave', () => {
      this.pointer.inside = false;
    });

    canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    canvas.addEventListener('mousedown', (event) => {
      if (this.state !== 'play') return;
      const cell = this.camera.pick(event.clientX, event.clientY);
      if (!cell) return;
      if (event.button === 0) {
        const id = this.player.mine(this.world, cell.x, cell.y);
        if (id) {
          this.stats.mined++;
          this.audio.dig(1);
          if (id === BRAZIER) this.say('You took the brazier apart.');
        }
        this.hud.cache = {};
      } else if (event.button === 2) {
        if (this.player.place(this.world, cell.x, cell.y)) {
          this.stats.placed++;
          this.audio.place();
        }
      }
      this.worldRenderer.rebuild(this.world);
      this.hud.cache = {};
    });

    canvas.addEventListener('wheel', (event) => {
      const keys = ['timber', 'brick', 'stone', 'snow', 'brazier'];
      const index = keys.indexOf(this.player.selected);
      const next = (index + (event.deltaY > 0 ? 1 : keys.length - 1)) % keys.length;
      this.player.selected = keys[next];
      event.preventDefault();
    }, { passive: false });

    document.getElementById('startButton').addEventListener('click', () => this.begin());
    document.getElementById('againButton').addEventListener('click', () => this.restart());
  }

  get stageInfo() {
    return this.stages[Math.min(this.stage, this.stages.length - 1)];
  }

  get isBlizzard() {
    const info = this.stageInfo;
    return !!(info.final && this.stageTime / info.dur > CONFIG.time.blizzardAt);
  }

  advanceStage() {
    if (this.stage >= this.stages.length - 1) {
      this.win();
      return;
    }
    this.stage++;
    this.stageTime = 0;
    const info = this.stageInfo;
    if (info.phase === PHASE.NIGHT) {
      this.say(info.final ? 'The third night falls, and the storm with it.' : 'Night falls. The cold comes down the valley.');
    } else {
      this.say('Dawn. You have until dark again.');
      this.stats.nights = info.night - 1;
    }
  }

  win() {
    if (this.state !== 'play') return;
    this.state = 'won';
    this.audio.win();
    const stats = [
      { value: String(this.stats.mined), label: 'BLOCKS MINED' },
      { value: String(this.stats.placed), label: 'BLOCKS LAID' },
      { value: String(Math.round(CONFIG.time.day * 3 + CONFIG.time.night * 2 + CONFIG.time.blizzardNight)), label: 'SECONDS' },
    ];
    this.hud.showResult({
      kicker: 'Third dawn',
      title: 'DAWN',
      text: 'The blizzard spent itself against the shelter you built. The valley is still yours.',
      stats,
    });
  }

  lose() {
    if (this.state !== 'play') return;
    this.state = 'frozen';
    this.audio.freeze();
    this.camera.shake = 0.6;
    const draft = this.frost.draft;
    const text = draft > 0.45
      ? 'The cold came in through the opening above your head. Warmth rises. So does the loss.'
      : this.world.braziers.size === 0
        ? 'You had no fire at all. Ember ore hides in the rock; the brazier needs an ember to light.'
        : 'The fire went out, and the valley took you quietly.';
    this.hud.showResult({
      kicker: `Night ${this.stageInfo.night} · ${minutes(this.stageInfo.dur - this.stageTime)} to go`,
      title: 'FROZEN',
      text,
      stats: [
        { value: String(this.stats.mined), label: 'BLOCKS MINED' },
        { value: String(this.stats.placed), label: 'BLOCKS LAID' },
        { value: String(this.stats.fed), label: 'EMBERS FED' },
      ],
    });
  }

  heatStep() {
    this.heat.step(1 / CONFIG.heat.hz);
    this.worldRenderer.updateHeat(this.world, this.heat, this.camera.camera);
    this.worldRenderer.rebuildBraziers(this.world);
  }

  update(dt) {
    this.time += dt;

    const info = this.stageInfo;
    if (this.state === 'play' && !this.paused) {
      this.stageTime += dt;
      if (this.stageTime >= info.dur) {
        this.advanceStage();
      }
    }

    const blizzardTarget = this.isBlizzard ? 1 : 0;
    this.blizzard = lerp(this.blizzard, blizzardTarget, Math.min(1, dt * 0.9));

    const nightTarget = this.state === 'title' || this.state === 'play'
      ? (info.phase === PHASE.NIGHT ? 1 : 0)
      : 1;
    this.night = lerp(this.night, nightTarget, Math.min(1, dt * 1.6));
    if (this.shotNight !== undefined) this.night = this.shotNight;

    const daylight = 1 - this.night;
    this.sun.intensity = 0.3 + daylight * 0.95;
    this.hemi.intensity = 0.55 + daylight * 0.45;
    this.moonLight.intensity = 0.32 + this.night * 0.35;
    this.fill.intensity = 0.5;
    this.scene.background.copy(DAY_SKY).lerp(NIGHT_SKY, this.night);
    this.scene.background.multiplyScalar(1 - this.blizzard * 0.45);
    this.scene.fog.color.copy(this.scene.background);
    this.scene.fog.near = 30 - this.blizzard * 12;
    this.scene.fog.far = 90 - this.blizzard * 42;

    if (this.state === 'play' && !this.paused) {
      this.player.update(dt, this.input, this.world, this.frost.shiver > 0.55);
      const frozen = this.frost.update(dt, this.player, this.world, this.heat, info.phase, this.isBlizzard > 0.35);
      if (frozen) this.lose();
      this.heatAcc += dt;
      let steps = 0;
      while (this.heatAcc >= 1 / CONFIG.heat.hz && steps < 3) {
        this.heatAcc -= 1 / CONFIG.heat.hz;
        this.heatStep();
        steps++;
      }
      if (steps === 3) this.heatAcc = 0;
    } else {
      this.frost.inspect(this.player, this.world, this.heat);
    }

    const lit = this.litCount;
    if (this.lastLit !== undefined && lit < this.lastLit) {
      this.say('The fire has gone out. Stand by it and press F with an ember.');
    }
    this.lastLit = lit;

    this.camera.follow(this.player.x, this.player.y, this.world, dt, this.state !== 'play');
    this.camera.update(dt);
    this.worldRenderer.updatePlayer(this.player, this.time, this.frost.shiver > 0.3);
    this.worldRenderer.updateBraziers(this.world, this.time);
    this.sky.update(dt, this.time, this.camera, clamp(this.blizzard + this.night * 0.5, 0, 1), this.night);
    this.plume.update(dt, this.world, this.heat, this.camera);
    this.audio.setAmbience(this.night, this.blizzard, this.litCount, this.frost.heatHere);

    this.updateSelection();
    this.updateHud(dt);
  }

  get litCount() {
    let n = 0;
    for (const [, brazier] of this.world.braziers) if (brazier.lit) n++;
    return n;
  }

  updateSelection() {
    if (!this.pointer.inside || this.state !== 'play') {
      this.selection.visible = false;
      return;
    }
    const cell = this.camera.pick(this.pointer.x, this.pointer.y);
    this.hover = cell;
    if (!cell) {
      this.selection.visible = false;
      return;
    }
    const canMine = this.world.canMine(cell.x, cell.y) && this.player.inReach(cell.x, cell.y);
    const canPlace = this.player.canPlace(this.world, cell.x, cell.y);
    this.selection.visible = true;
    this.selection.position.set(cell.x + 0.5, cell.y + 0.5, 0.04);
    this.selection.material.color.setHex(canMine || canPlace ? 0xf2f7ff : 0xff7a6a);
    this.selection.material.opacity = canMine || canPlace ? 0.85 : 0.4;
  }

  updateHud(dt) {
    const info = this.stageInfo;
    const nightLabel = info.phase === PHASE.NIGHT ? `Night ${info.night}` : `Day ${info.night}`;
    const progress = clamp(this.stageTime / info.dur, 0, 1);
    const clock = minutes(info.dur - this.stageTime);

    let objective;
    let hint;
    const draft = this.frost.draft;
    const lit = this.litCount;
    const nearFuel = this.minFuel;

    if (this.isBlizzard) {
      objective = 'THE BLIZZARD IS HERE — seal every opening';
    } else if (info.phase === PHASE.NIGHT) {
      objective = `Night ${info.night} — keep the fire alive until dawn`;
    } else {
      objective = `Day ${info.night} — mine embers, seal your shelter before dark`;
    }

    if (this.state !== 'play') {
      hint = '';
    } else if (info.phase === PHASE.NIGHT && lit === 0) {
      hint = 'No fire burning. Pick the brazier (5), place it, and press F to feed it.';
    } else if (info.phase === PHASE.NIGHT && draft > 0.42) {
      hint = 'Draft over your head: warm air is climbing out. Seal the opening above you.';
    } else if (nearFuel !== null && nearFuel < 9) {
      hint = 'The fire is fading — stand by it and press F to feed an ember.';
    } else if (this.player.pack.embers <= 1) {
      hint = 'Embers are nearly gone. The orange ore in the rock is fuel.';
    } else if (info.phase === PHASE.DAY) {
      hint = 'Left-click mines · Right-click builds · 1–5 selects · F feeds the fire';
    } else {
      hint = 'Stay inside. Every hole you open is a hole in your house.';
    }

    this.hud.update({
      phaseLabel: nightLabel,
      clock,
      phaseFraction: progress,
      warmth: this.frost.warmth,
      embers: this.player.pack.embers,
      fire: lit,
      draft,
      objective,
      hint,
      selected: this.player.selected,
      pack: this.player.pack,
      shiver: this.frost.shiver,
      toast: this.toast,
      toastUpdated: this.toastUpdated,
      dt,
    });
    this.toastUpdated = false;
  }

  get minFuel() {
    let min = null;
    for (const [, brazier] of this.world.braziers) {
      if (!brazier.lit) continue;
      min = min === null ? brazier.fuel : Math.min(min, brazier.fuel);
    }
    return min;
  }

  frame(now) {
    const raw = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(0.05, Math.max(0.001, raw));
    this.elapsed = now;
    this.update(dt);
    this.renderer.render(this.scene, this.camera.camera);
    this.frameCount++;
    requestAnimationFrame((t) => this.frame(t));
  }
}
