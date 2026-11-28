// Everything you see. Blocks are instanced cubes on one interactive plane; two darkened copies of
// the original terrain sit behind it, so a mined cell shows depth instead of blank sky. The module
// reads the world and never writes it.

import * as THREE from '../vendor/three.min.js';
import { CONFIG } from './config.js';
import { AIR, BRAZIER, DEAD_TREE, EMBER_ORE, ICE, MOPHEAD, SNOW, WOOD, colorOf, isSolid } from './blocks.js';
import { clamp, hash2, lerp, makeRng } from './random.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);

function blockTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(4242);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edge = x < 2 || y < 2 || x > size - 3 || y > size - 3;
      const grain = rng() * 46 - 23;
      const v = clamp((edge ? 176 : 240) + grain, 0, 255);
      ctx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function glowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,214,148,0.75)');
  g.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class WorldRenderer {
  constructor(scene) {
    this.scene = scene;
    this.tex = blockTexture();
    this.material = new THREE.MeshLambertMaterial({ map: this.tex });
    this.front = null;
    this.backdrop = null;
    this.version = -1;
    this.tint = 1;

    this.heatMesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: glowTexture(), color: 0xffffff, transparent: true, opacity: 0.17,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
      600,
    );
    this.heatMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.heatMesh.frustumCulled = false;
    this.heatMesh.count = 0;
    scene.add(this.heatMesh);
    this.heatCells = [];

    this.brazierGroup = new THREE.Group();
    scene.add(this.brazierGroup);
    this.brazierMeshes = new Map();
    this.brazierLight = new THREE.PointLight(0xffb070, 0, 24, 1.05);
    scene.add(this.brazierLight);

        this.oreGlow = null;
    this.mopSprites = null;
    this.creatureMesh = null;
    this.player = createPlayerMesh();
    scene.add(this.player);
    this.buildCreatureMesh();
  }  rebuild(world, heat, camera) {
    const w = world.width;
    const h = world.height;
    const capacity = w * h;

    if (this.front) this.scene.remove(this.front);
    if (this.backdrop) this.scene.remove(this.backdrop);

    this.front = new THREE.InstancedMesh(BOX, this.material, capacity);
    this.front.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.front.frustumCulled = false;
    this.scene.add(this.front);

    const layers = CONFIG.render.backdropLayers;
    this.backdrop = new THREE.InstancedMesh(BOX, this.material, capacity * layers);
    this.backdrop.frustumCulled = false;
    this.scene.add(this.backdrop);

    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    let n = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const id = world.get(x, y);
        if (id === MOPHEAD) continue; // mop heads are tiny sprites, not cubes
        if (!isSolid(id) && id !== DEAD_TREE) continue;
        if (id === DEAD_TREE) {
          // Dead trees render as thin brown posts.
          m.makeTranslation(x + 0.5, y + 0.5, -0.5);
          this.front.setMatrixAt(n, m);
          const jitter = 0.9 + hash2(x, y, 91) * 0.2;
          c.setHex(0x5a3a22).multiplyScalar(jitter);
          this.front.setColorAt(n, c);
          n++;
          continue;
        }
        m.makeTranslation(x + 0.5, y + 0.5, -0.5);
        this.front.setMatrixAt(n, m);
        // A little per-block variation keeps a wall of stone from reading as one flat slab.
        const jitter = 0.9 + hash2(x, y, 91) * 0.2;
        c.setHex(colorOf(id)).multiplyScalar(jitter);
        this.front.setColorAt(n, c);
        n++;
      }
    }
    this.front.count = n;
    this.front.instanceMatrix.needsUpdate = true;
    if (this.front.instanceColor) this.front.instanceColor.needsUpdate = true;

    let b = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const id = world.initial[x + y * w];
        const solid = isSolid(id) || id === DEAD_TREE;
        // Below the old ground line, an air cell still has rock behind it: a cave wall, so a
        // dug room reads as dug and never as a window to the sky.
        const underground = y < world.surface[x];
        if (!solid && !underground) continue;
        for (let layer = 0; layer < layers; layer++) {
          const depth = 1.5 + layer;
          m.makeTranslation(x + 0.5, y + 0.5, -depth);
          this.backdrop.setMatrixAt(b, m);
          const shade = layer === 0 ? 0.8 : 0.55;
          const jitter = 0.9 + hash2(x, y, 37) * 0.2;
          let col;
          if (id === DEAD_TREE) col = 0x4a2a12;
          else if (solid) col = colorOf(id);
          else col = 0x46566a;
          c.setHex(col).multiplyScalar((layer === 0 ? 0.62 : 0.4) * jitter);
          this.backdrop.setColorAt(b, c);
          b++;
        }
      }
    }
    this.backdrop.count = b;
    this.backdrop.instanceMatrix.needsUpdate = true;
    if (this.backdrop.instanceColor) this.backdrop.instanceColor.needsUpdate = true;

    // The faint glow of ember ore in the rock, a promise of fuel.
    if (this.oreGlow) this.scene.remove(this.oreGlow);
    const oreGeo = new THREE.BufferGeometry();
    const ore = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (world.get(x, y) === EMBER_ORE) ore.push(x + 0.5, y + 0.5, 0.05);
      }
    }
    oreGeo.setAttribute('position', new THREE.Float32BufferAttribute(ore, 3));
    this.oreGlow = new THREE.Points(oreGeo, new THREE.PointsMaterial({
      size: 9, map: glowTexture(), color: 0xff8a3c, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    this.scene.add(this.oreGlow);

    this.version = world.version;
    this.rebuildBraziers(world);
    if (heat && camera) this.rebuildHeat(world, heat, camera);

    // Mop heads as little brown sprites, so they read as small debris.
    if (this.mopSprites) this.scene.remove(this.mopSprites);
    const mopGeo = new THREE.BufferGeometry();
    const mopPositions = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (world.get(x, y) === MOPHEAD) mopPositions.push(x + 0.5, y + 0.5, 0.25);
      }
    }
    mopGeo.setAttribute('position', new THREE.Float32BufferAttribute(mopPositions, 3));
    this.mopSprites = new THREE.Points(mopGeo, new THREE.PointsMaterial({
      size: 4.5, map: glowTexture(), color: 0x7a5a3a, transparent: true, opacity: 0.7,
      blending: THREE.NormalBlending, depthWrite: false, sizeAttenuation: true,
    }));
    this.scene.add(this.mopSprites);
  }

  rebuildBraziers(world) {
    for (const [index, mesh] of this.brazierMeshes) {
      if (!world.braziers.has(index)) {
        this.brazierGroup.remove(mesh);
        this.brazierMeshes.delete(index);
      }
    }
    for (const [index] of world.braziers) {
      if (this.brazierMeshes.has(index)) continue;
      const x = index % world.width;
      const y = (index - x) / world.width;
      const group = new THREE.Group();
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.22, 0.34, 10),
        new THREE.MeshLambertMaterial({ color: 0x33404f }),
      );
      bowl.position.set(0, 0.17, 0);
      group.add(bowl);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.27, 0.78, 8),
        new THREE.MeshBasicMaterial({ color: 0xffc06a }),
      );
      flame.position.set(0, 0.62, 0);
      flame.name = 'flame';
      group.add(flame);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture(), color: 0xff9a45, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      halo.scale.set(3.6, 3.6, 1);
      halo.position.set(0, 0.7, 0.2);
      halo.name = 'halo';
      group.add(halo);
      group.position.set(x + 0.5, y, 0.1);
      this.brazierGroup.add(group);
      this.brazierMeshes.set(index, group);
    }
  }

  rebuildHeat(world, heat, camera) {
  }

  updateBraziers(world, time) {
    let brightest = null;
    for (const [index, mesh] of this.brazierMeshes) {
      const state = world.braziers.get(index);
      const lit = state && state.lit;
      const flame = mesh.getObjectByName('flame');
      const halo = mesh.getObjectByName('halo');
      if (flame) {
        flame.visible = !!lit;
        const flicker = 1 + Math.sin(time * 13 + index) * 0.12;
        flame.scale.set(flicker, 0.85 + Math.sin(time * 9 + index) * 0.18, flicker);
      }
      if (halo) {
        halo.visible = !!lit;
        halo.material.opacity = 0.38 + Math.sin(time * 7 + index) * 0.08;
      }
      if (lit) {
        const x = index % world.width;
        const y = (index - x) / world.width;
        if (!brightest) brightest = { x: x + 0.5, y: y + 0.7 };
      }
    }
    if (brightest) {
      this.brazierLight.position.set(brightest.x, brightest.y, 1.2);
      this.brazierLight.intensity = 13 + Math.sin(time * 11) * 1.1;
    } else {
      this.brazierLight.intensity = 0;
    }
  }

  // Show the heat where it is, scaled by how warm the cell is. Cameras rotate these quads, so
  // they always face the player.
  rebuildHeat(world, heat, camera) {
    const cells = [];
    const w = world.width;
    const h = world.height;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = heat.field[x + y * w];
        if (v < 0.16) continue;
        cells.push({ x: x + 0.5, y: y + 0.5, v });
      }
    }
    cells.sort((a, b) => b.v - a.v);
    const shown = cells.slice(0, 590);
    this.heatCells = shown;

    const m = new THREE.Matrix4();
    const q = camera.quaternion;
    const s = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < shown.length; i++) {
      const cell = shown[i];
      const scale = 0.4 + cell.v * 0.75;
      pos.set(cell.x, cell.y, 0.35);
      s.set(scale, scale, 1);
      m.compose(pos, q, s);
      this.heatMesh.setMatrixAt(i, m);
      const t = clamp(cell.v, 0, 1) * 0.8;
      c.setRGB(1.0 * t, 0.4 * t * t + 0.2 * t, 0.1 * t * t);
      this.heatMesh.setColorAt(i, c);
    }
    this.heatMesh.count = shown.length;
    this.heatMesh.instanceMatrix.needsUpdate = true;
    if (this.heatMesh.instanceColor) this.heatMesh.instanceColor.needsUpdate = true;
  }

  updatePlayer(player, time, cold, creature) {
    const p = this.player;
    p.position.set(player.x, player.y, 0.32);
    p.rotation.y = player.facing > 0 ? 0.12 : Math.PI - 0.12;
    const bob = player.moving && player.onGround ? Math.abs(Math.sin(player.walkPhase)) * 0.06 : 0;
    p.position.y += bob;
    const legL = p.getObjectByName('legL');
    const legR = p.getObjectByName('legR');
    const swing = player.moving ? Math.sin(player.walkPhase) * 0.35 : 0;
    if (legL && legR) {
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
    }
    const hand = p.getObjectByName('hand');
    if (hand) {
      hand.rotation.x = player.swing === 'mine' ? -Math.sin(player.swingT / CONFIG.player.swingDur * Math.PI) * 0.6 : 0;
      hand.rotation.z = player.swing === 'mine' ? -0.1 : 0;
    }
    const tool = p.getObjectByName('tool');
    if (tool) {
      tool.rotation.x = player.swing === 'mine' ? Math.sin(player.swingT / CONFIG.player.swingDur * Math.PI * 2) * 0.4 : 0;
      tool.rotation.z = player.swing === 'mine' ? Math.sin(player.swingT / CONFIG.player.swingDur * Math.PI) * 0.3 : 0;
    }
    const lantern = p.getObjectByName('lantern');
    if (lantern) {
      lantern.material.color.setHex(cold ? 0xffb066 : 0xffd9a0);
      lantern.material.opacity = 0.75 + Math.sin(time * 6) * 0.12;
    }
    const scarf = p.getObjectByName('scarf');
    if (scarf) scarf.rotation.z = Math.sin(time * 2.2) * 0.12 + (player.moving ? 0.15 : 0);
    if (this.creatureMesh) this.updateCreatureMesh(creature, time);
  }

  updateCreatureMesh(creature, time) {
    const m = this.creatureMesh;
    if (!m) return;
    m.position.set(creature.x, creature.y, 0.28);
    m.rotation.y = creature.facing > 0 ? 0 : Math.PI;
    const bob = Math.abs(Math.sin(creature.bob)) * 0.04;
    m.position.y += bob;
    const legL = m.getObjectByName('legL');
    const legR = m.getObjectByName('legR');
    const swing = Math.sin(creature.bob) * 0.3;
    if (legL && legR) {
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
    }
    const head = m.getObjectByName('head');
    if (head) {
      if (creature.state === 'shelter') {
        head.position.y = 0.05;
      } else {
        head.position.y = 0;
      }
    }
    const resting = m.getObjectByName('resting');
    if (resting) {
      resting.visible = creature.state === 'shelter';
      resting.position.y = creature.state === 'shelter' ? 0.14 : -999;
    }
    const glow = m.getObjectByName('glow');
    if (glow) {
      glow.position.set(0, 0, 0);
      glow.visible = creature.state !== 'shelter';
    }
  }

  buildCreatureMesh() {
    const g = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color: 0xc98a4a });
    const coat = new THREE.MeshLambertMaterial({ color: 0x6a4a2a });

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.16), new THREE.MeshLambertMaterial({ color: 0x3a2a1a }));
    legL.position.set(-0.08, 0.2, 0);
    legL.name = 'legL';
    g.add(legL);

    const legR = legL.clone();
    legR.position.x = 0.08;
    legR.name = 'legR';
    g.add(legR);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.24), coat);
    body.position.set(0, 0.66, 0);
    g.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skin);
    head.position.set(0, 1.06, 0);
    head.name = 'head';
    g.add(head);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 6), new THREE.MeshLambertMaterial({ color: 0x8a5a2a }));
    ear.position.set(0, 1.16, 0);
    ear.rotation.x = 0.2;
    ear.rotation.z = 0;
    g.add(ear);

    const resting = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.3), new THREE.MeshLambertMaterial({ color: 0x9a7a5a }));
    resting.position.set(0, -0.14, 0);
    resting.name = 'resting';
    resting.visible = false;
    g.add(resting);

    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffaa44 }));
    glow.position.set(0, 0.66, 0);
    glow.name = 'glow';
    glow.visible = false;
    g.add(glow);

    g.position.set(-999, -999, 0);
    this.scene.add(g);
    this.creatureMesh = g;
    return g;
  }
}

export function createPlayerMesh() {
  const group = new THREE.Group();
  const cloak = new THREE.MeshLambertMaterial({ color: 0x6d3b28 });
  const trim = new THREE.MeshLambertMaterial({ color: 0xc9a06a });
  const skin = new THREE.MeshLambertMaterial({ color: 0xd9b48f });

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.52, 0.24), new THREE.MeshLambertMaterial({ color: 0x3b2a20 }));
  legL.position.set(-0.13, 0.26, 0);
  legL.name = 'legL';
  group.add(legL);

  const legR = legL.clone();
  legR.position.x = 0.13;
  legR.name = 'legR';
  group.add(legR);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.62, 0.34), cloak);
  body.position.set(0, 0.86, 0);
  group.add(body);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.36), trim);
  belt.position.set(0, 0.62, 0);
  group.add(belt);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skin);
  head.position.set(0, 1.35, 0);
  group.add(head);

  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), cloak);
  hood.position.set(0, 1.38, 0);
  group.add(hood);

  const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.4, 0.12), trim);
  scarf.position.set(-0.16, 1.14, 0.16);
  scarf.name = 'scarf';
  group.add(scarf);

  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.9 }),
  );
  lantern.position.set(0.34, 0.78, 0.12);
  lantern.name = 'lantern';
  group.add(lantern);

  const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffa050, transparent: true, opacity: 0.32,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  lampGlow.scale.set(1.0, 1.0, 1);
  lampGlow.position.copy(lantern.position);
  group.add(lampGlow);

  return group;
}

// Smoke that climbs out of every warm opening. It is driven by the heat field, so the plume only
// appears where warmth is actually escaping: a sealed room shows none, a roof vent pours it out.
export class PlumeRenderer {
  constructor(scene) {
    this.count = 260;
    this.pos = new Float32Array(this.count * 3);
    this.col = new Float32Array(this.count * 3);
    this.vel = new Float32Array(this.count * 2);
    this.age = new Float32Array(this.count);
    this.maxAge = new Float32Array(this.count).fill(1);
    this.cursor = 0;
    this.acc = 0;
    this.scanTimer = 0;
    this.emitters = [];
    this.rng = makeRng(555);

    for (let i = 0; i < this.count; i++) this.pos[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 18, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0.52,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  scan(world, heat, camera) {
    const cx = Math.floor(camera.target.x);
    const cy = Math.floor(camera.target.y);
    const list = [];
    for (let y = cy - 8; y <= cy + 12; y++) {
      for (let x = cx - 16; x <= cx + 16; x++) {
        if (!world.inBounds(x, y) || !world.isSkyOpen(x, y)) continue;
        const v = heat.at(x, y);
        if (v < 0.14) continue;
        list.push({ x: x + 0.5, y: y + 0.5, v });
      }
    }
    this.emitters = list;
  }

  spawn() {
    const rng = this.rng;
    const e = this.emitters[(rng() * this.emitters.length) | 0];
    if (!e) return;
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    this.pos[i * 3] = e.x + (rng() - 0.5) * 0.55;
    this.pos[i * 3 + 1] = e.y + rng() * 0.4;
    this.pos[i * 3 + 2] = 0.2;
    this.vel[i * 2] = (rng() - 0.5) * 0.4;
    this.vel[i * 2 + 1] = 0.5 + rng() * 0.6 + e.v * 0.6;
    this.age[i] = 0.0001;
    this.maxAge[i] = 1.1 + rng() * 1.0;
  }

  update(dt, world, heat, camera) {
    this.scanTimer -= dt;
    if (this.scanTimer <= 0) {
      this.scanTimer = 0.3;
      this.scan(world, heat, camera);
    }
    this.acc += dt * Math.min(90, this.emitters.length * 2.6);
    while (this.acc >= 1) {
      this.acc -= 1;
      this.spawn();
    }

    for (let i = 0; i < this.count; i++) {
      if (this.age[i] <= 0) continue;
      this.age[i] += dt;
      if (this.age[i] > this.maxAge[i]) {
        this.age[i] = 0;
        this.pos[i * 3 + 1] = -999;
        this.col[i * 3] = 0;
        this.col[i * 3 + 1] = 0;
        this.col[i * 3 + 2] = 0;
        continue;
      }
      const t = this.age[i] / this.maxAge[i];
      this.pos[i * 3] += (this.vel[i * 2] + Math.sin(this.age[i] * 3) * 0.22) * dt;
      this.pos[i * 3 + 1] += this.vel[i * 2 + 1] * dt;
      this.vel[i * 2 + 1] += 0.22 * dt;
      const intensity = Math.sin(t * Math.PI) * 0.9;
      this.col[i * 3] = intensity;
      this.col[i * 3 + 1] = intensity * 0.6;
      this.col[i * 3 + 2] = intensity * 0.34;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  warm(seconds, world, heat, camera) {
    const steps = Math.floor(seconds * 30);
    for (let i = 0; i < steps; i++) this.update(1 / 30, world, heat, camera);
  }
}

// Sky, stars, moon and the falling snow. Kept apart from the blocks so the sky can change with
// the hour without rebuilding the world.
function skyGradient(top, middle, bottom) {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(0.55, middle);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SkyRenderer {
  constructor(scene) {
    this.scene = scene;
    this.stars = null;
    this.snow = null;
    this.moon = null;

    const size = [400, 220];
    this.daySky = new THREE.Mesh(
      new THREE.PlaneGeometry(size[0], size[1]),
      new THREE.MeshBasicMaterial({
        map: skyGradient('#5f8fb4', '#9fc3d9', '#d8e7f0'), transparent: true, opacity: 0, depthWrite: false, fog: false,
      }),
    );
    this.daySky.position.set(48, 20, -48);
    scene.add(this.daySky);

    this.nightSky = new THREE.Mesh(
      new THREE.PlaneGeometry(size[0], size[1]),
      new THREE.MeshBasicMaterial({
        map: skyGradient('#04070c', '#0b1626', '#1d2f44'), transparent: true, opacity: 1, depthWrite: false, fog: false,
      }),
    );
    this.nightSky.position.set(48, 20, -47);
    scene.add(this.nightSky);

    this.buildStars();
    this.buildSnow();
    this.moon = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0.9 }),
    );
    this.moon.position.set(-26, 47, -34);
    scene.add(this.moon);
  }

  buildStars() {
    const rng = makeRng(808);
    const positions = [];
    for (let i = 0; i < 260; i++) {
      positions.push(-90 + rng() * 260, 30 + rng() * 40, -38 - rng() * 10);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.stars = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xdce8ff, size: 2.4, transparent: true, opacity: 0.35, sizeAttenuation: false, fog: false,
    }));
    this.scene.add(this.stars);
  }

  buildSnow() {
    const count = 1500;
    const positions = new Float32Array(count * 3);
    const rng = makeRng(1337);
    this.snowSeeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = rng() * 70 - 10;
      positions[i * 3 + 1] = rng() * 34;
      positions[i * 3 + 2] = 4 - rng() * 6;
      this.snowSeeds[i * 3] = rng() * Math.PI * 2;
      this.snowSeeds[i * 3 + 1] = 0.6 + rng() * 1.6;
      this.snowSeeds[i * 3 + 2] = 0.4 + rng() * 0.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.snow = new THREE.Points(geo, new THREE.PointsMaterial({
            color: 0xffffff, size: 4.5, transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false, map: glowTexture(),
    }));
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  update(dt, time, camera, intensity, night) {
    this.daySky.material.opacity = 1 - night;
    this.nightSky.material.opacity = night;
    this.daySky.visible = night < 0.99;
    if (this.stars) this.stars.material.opacity = night * 0.55;
    if (this.moon) this.moon.visible = night > 0.2;
    const pos = this.snow.geometry.attributes.position;
    const arr = pos.array;
    const cx = camera.target.x;
    const cy = camera.target.y;
    const count = arr.length / 3;
    for (let i = 0; i < count; i++) {
      const seed = this.snowSeeds[i * 3];
      arr[i * 3 + 1] -= this.snowSeeds[i * 3 + 2] * (2 + intensity * 5) * dt;
      arr[i * 3] += Math.sin(time * 1.6 + seed) * 0.25 * dt + intensity * 1.2 * dt;
      if (arr[i * 3 + 1] < cy - 12) {
        arr[i * 3 + 1] = cy + 12;
        arr[i * 3] = cx - 24 + ((i * 37) % 48);
      }
      if (arr[i * 3] > cx + 24) arr[i * 3] -= 48;
      if (arr[i * 3] < cx - 24) arr[i * 3] += 48;
    }
    pos.needsUpdate = true;
    this.snow.material.opacity = 0.3 + intensity * 0.65;
    this.snow.material.size = 3.4 + intensity * 3.2;
    this.snow.visible = night > 0.1 || intensity > 0.1;
  }
}
