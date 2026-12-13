import * as THREE from '../vendor/three.module.js';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const smooth = (current, target, rate, dt) => THREE.MathUtils.damp(current, target, rate, dt);

export class InteractionState {
  pointer = new THREE.Vector2();
  pointerTarget = new THREE.Vector2();
  pointerVelocity = new THREE.Vector2();
  scroll = 0;
  scrollTarget = 0;
  scrollVelocity = 0;

  constructor({ reducedMotion = false } = {}) {
    this.reducedMotion = reducedMotion;
    window.addEventListener('pointermove', this.#onPointerMove, { passive: true });
    window.addEventListener('scroll', this.#onScroll, { passive: true });
    this.#onScroll();
  }

  #onPointerMove = (event) => {
    this.pointerTarget.set(
      (event.clientX / window.innerWidth - 0.5) * 2,
      -(event.clientY / window.innerHeight - 0.5) * 2
    );
  };

  #onScroll = () => {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    this.scrollTarget = maxScroll > 0 ? clamp(window.scrollY / maxScroll, 0, 1) : 0;
  };

  update(dt) {
    const delta = Math.min(Math.max(dt, 0), 0.05);
    const previousX = this.pointer.x;
    const previousY = this.pointer.y;
    const previousScroll = this.scroll;
    const rate = this.reducedMotion ? 16 : 7;

    this.pointer.x = smooth(this.pointer.x, this.pointerTarget.x, rate, delta);
    this.pointer.y = smooth(this.pointer.y, this.pointerTarget.y, rate, delta);
    this.scroll = smooth(this.scroll, this.scrollTarget, rate, delta);

    const seconds = Math.max(delta, 1 / 120);
    this.pointerVelocity.set(
      clamp((this.pointer.x - previousX) / seconds, -4, 4),
      clamp((this.pointer.y - previousY) / seconds, -4, 4)
    );
    this.scrollVelocity = clamp((this.scroll - previousScroll) / seconds, -2, 2);
    return this;
  }

  dispose() {
    window.removeEventListener('pointermove', this.#onPointerMove);
    window.removeEventListener('scroll', this.#onScroll);
  }
}
