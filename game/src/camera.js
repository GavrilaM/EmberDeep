// An orthographic camera looking at the valley almost side-on. The small yaw and pitch are what
// turn flat tiles into cubes: you see the front face plus a sliver of the top and one side.

import * as THREE from '../vendor/three.min.js';
import { CONFIG } from './config.js';
import { clamp, lerp } from './random.js';
import { BLOCKS } from './blocks.js';

const BLOCKS_INFO = BLOCKS;

export class Camera {
  constructor(canvas) {
    this.gameWorld = null;
    this.gamePlayer = null;
    this.camera = new THREE.OrthographicCamera(-16, 16, 9, -9, 0.1, 120);
    this.canvas = canvas;
    this.target = new THREE.Vector3(48, 32, 0);
    this.shake = 0;
    this.resize();
  }

  setWorld(world, player) {
    this.gameWorld = world;
    this.gamePlayer = player;
  }

  resize() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const halfH = CONFIG.render.viewHeight / 2;
    const halfW = halfH * aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  snap(x, y, world) {
    this.target.set(x, y, 0);
    this.apply();
  }

  follow(x, y, world, dt, immediate = false) {
    const halfH = CONFIG.render.viewHeight / 2;
    const minY = halfH - 1;
    const maxY = world.height - halfH + 4;
    const tx = clamp(x, 10, world.width - 10);
    const ty = clamp(y + 1.6, minY, maxY);
    if (immediate) {
      this.target.set(tx, ty, 0);
    } else {
      this.target.x = lerp(this.target.x, tx, 1 - Math.pow(0.001, dt));
      this.target.y = lerp(this.target.y, ty, 1 - Math.pow(0.002, dt));
    }
    this.apply();
  }

  apply() {
    const [ox, oy, oz] = CONFIG.render.cameraOffset;
    if (this.shake > 0) {
      this.camera.position.set(
        this.target.x + ox + (Math.random() - 0.5) * this.shake,
        this.target.y + oy + (Math.random() - 0.5) * this.shake,
        this.target.z + oz,
      );
    } else {
      this.camera.position.set(this.target.x + ox, this.target.y + oy, this.target.z + oz);
    }
    this.camera.lookAt(this.target.x, this.target.y, this.target.z);
    this.camera.updateMatrixWorld();
  }

  update(dt) {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.4);
  }

  // The screen point of a cell's centre, used by the interaction tests to click a real block.
  screenOf(x, y) {
    const v = new THREE.Vector3(x + 0.5, y + 0.5, 0).project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    };
  }

  // Screen point to the front plane (z = 0), the one plane the player edits.
  // Returns the targeted block id and a short label the UI can show at the cursor.
  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    const x = Math.floor(hit.x);
    const y = Math.floor(hit.y);
    const cx = Math.floor(hit.x);
    const cy = Math.floor(hit.y);
    const world = this.gameWorld;
    const id = world ? world.get(x, y) : 0;
    const info = id ? { id, x, y, name: BLOCKS_INFO[id] ? BLOCKS_INFO[id].name : 'air', desc: BLOCKS_INFO[id] ? BLOCKS_INFO[id].desc : '' } : null;
    const canMine = world && world.canMine(x, y) && this.gamePlayer && this.gamePlayer.inReach(x, y);
    const canPlace = world && this.gamePlayer && this.gamePlayer.canPlace(world, x, y);
    const outOfReach = world && this.gamePlayer && !this.gamePlayer.inReach(x, y) && (canMine || canPlace);
    return { x, y, id, info, canMine, canPlace, outOfReach };
  }

}
