import { InteractionState } from './interaction.js';
import { PortfolioScene } from './scene.js';
import { PortfolioUI } from './ui.js';

const canvas = document.querySelector('#webgl');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ui = new PortfolioUI({ onProjectChange: (project) => scene?.setProject(project) });
const interaction = new InteractionState({
  reducedMotion: prefersReducedMotion
});

let scene;
let frame = 0;
let previousTime = 0;
let elapsed = 0;
let running = false;

if (prefersReducedMotion) {
  ui.showWebGLFallback('Reduced motion enabled · static scene');
} else {
  try {
    scene = new PortfolioScene(canvas);
    scene.setProject('calel');
    ui.completeLoading();
    running = true;
    frame = requestAnimationFrame(update);
  } catch (error) {
    console.error('WebGL scene could not be initialized; using the static fallback.', error);
    ui.showWebGLFallback('WebGL unavailable · static scene');
  }
}

if (scene) {
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    running = false;
    cancelAnimationFrame(frame);
    ui.showWebGLFallback('WebGL context lost · static scene');
  });
}

function update(timestamp) {
  if (!running) return;
  const rawDelta = previousTime === 0 ? 0 : (timestamp - previousTime) / 1000;
  const dt = Math.min(Math.max(rawDelta, 0), 0.05);
  previousTime = timestamp;
  elapsed += dt;
  interaction.update(dt);
  scene.update(dt, interaction, elapsed);
  scene.render();
  frame = requestAnimationFrame(update);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && running) {
    running = false;
    cancelAnimationFrame(frame);
    previousTime = 0;
  } else if (!document.hidden && scene && !running) {
    running = true;
    previousTime = 0;
    frame = requestAnimationFrame(update);
  }
});

window.addEventListener('resize', () => scene?.resize(), { passive: true });
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  running = false;
  cancelAnimationFrame(frame);
  interaction.dispose();
  scene?.dispose();
});
