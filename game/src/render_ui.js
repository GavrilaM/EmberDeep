// The HUD: warmth, embers, the fire, the draft over your head, the clock and the objective. It
// reads game state and writes DOM, never the other way round.

import { CONFIG } from './config.js';
import { TIMBER, BRICK, STONE, SNOW, BRAZIER } from './blocks.js';

const SLOTS = [
  { key: 'timber', label: 'TIMBER', color: '#8a5a34', id: TIMBER },
  { key: 'brick', label: 'BRICK', color: '#6f6a60', id: BRICK },
  { key: 'stone', label: 'STONE', color: '#596170', id: STONE },
  { key: 'snow', label: 'SNOW', color: '#dce8f4', id: SNOW },
  { key: 'brazier', label: 'BRAZIER', color: '#ffab52', id: BRAZIER },
];

function el(id) {
  return document.getElementById(id);
}

export class Hud {
  constructor() {
    this.root = el('hud');
    this.phaseName = el('phaseName');
    this.phaseClock = el('phaseClock');
    this.phaseFill = el('phaseFill');
    this.warmthFill = el('warmthFill');
    this.warmthValue = el('warmthValue');
    this.emberCount = el('emberCount');
    this.fireCount = el('fireCount');
    this.draftFill = el('draftFill');
    this.objectiveTitle = el('objectiveTitle');
    this.objectiveHint = el('objectiveHint');
    this.hotbar = el('hotbar');
    this.toast = el('toast');
    this.frost = el('frost');
    this.title = el('title');
    this.result = el('result');
    this.resultKicker = el('resultKicker');
    this.resultTitle = el('resultTitle');
    this.resultText = el('resultText');
    this.resultStats = el('resultStats');
    this.cache = {};
    this.slots = [];
    this.buildSlots();
    this.toastTimer = 0;
  }

  buildSlots() {
    for (const slot of SLOTS) {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'slot';
      node.innerHTML = `<span class="swatch" style="background:${slot.color}"></span><span>${slot.label}</span><span class="count">0</span>`;
      this.hotbar.appendChild(node);
      this.slots.push({ node, slot, count: node.querySelector('.count') });
    }
  }

  show(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  showTitle(visible) {
    this.title.classList.toggle('hidden', !visible);
  }

  showResult(state) {
    if (!state) {
      this.result.classList.add('hidden');
      return;
    }
    this.resultKicker.textContent = state.kicker;
    this.resultTitle.textContent = state.title;
    this.resultText.textContent = state.text;
    this.resultStats.innerHTML = state.stats
      .map((s) => `<div><b>${s.value}</b><span>${s.label}</span></div>`)
      .join('');
    this.result.classList.remove('hidden');
  }

  toastFor(seconds) {
    this.toastTimer = seconds;
  }

  update(state) {
    const c = this.cache;

    if (c.phase !== state.phaseLabel) {
      c.phase = state.phaseLabel;
      this.phaseName.textContent = state.phaseLabel;
    }
    const clock = state.clock;
    if (c.clock !== clock) {
      c.clock = clock;
      this.phaseClock.textContent = clock;
    }
    this.phaseFill.style.width = `${(state.phaseFraction * 100).toFixed(1)}%`;

    const warmth = Math.round(state.warmth);
    if (Math.abs((c.warmth ?? 999) - warmth) >= 1) {
      c.warmth = warmth;
      this.warmthValue.textContent = String(warmth);
      this.warmthFill.style.width = `${((warmth / CONFIG.warmth.max) * 100).toFixed(1)}%`;
      const heat = warmth / CONFIG.warmth.max;
      this.warmthFill.style.background = heat > 0.55
        ? 'linear-gradient(90deg, #ffcf7a, #ff8a3d)'
        : heat > 0.28
          ? 'linear-gradient(90deg, #ffd9a0, #e2a24e)'
          : 'linear-gradient(90deg, #bcd8ee, #6fa8d6)';
    }

    if (c.embers !== state.embers) {
      c.embers = state.embers;
      this.emberCount.textContent = String(state.embers);
    }
    if (c.fire !== state.fire) {
      c.fire = state.fire;
      this.fireCount.textContent = String(state.fire);
    }

    this.draftFill.style.width = `${(state.draft * 100).toFixed(0)}%`;

    if (c.objective !== state.objective) {
      c.objective = state.objective;
      this.objectiveTitle.textContent = state.objective;
    }
    if (c.hint !== state.hint) {
      c.hint = state.hint;
      this.objectiveHint.textContent = state.hint;
    }

    for (const entry of this.slots) {
      const count = state.pack[entry.slot.key] || 0;
      entry.node.classList.toggle('active', state.selected === entry.slot.key);
      entry.node.classList.toggle('empty', count <= 0 && entry.slot.key !== 'brazier');
      if (entry.last !== count) {
        entry.last = count;
        entry.count.textContent = String(count);
      }
    }

    this.frost.style.opacity = String(Math.min(0.85, state.shiver * 0.9));

    if (state.toastUpdated) this.toastFor(2.4);
    if (this.toastTimer > 0) {
      this.toastTimer -= state.dt;
      this.toast.textContent = state.toast;
      this.toast.classList.toggle('show', this.toastTimer > 0);
    } else {
      this.toast.classList.remove('show');
    }
  }
}
