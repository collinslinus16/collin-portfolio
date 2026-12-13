import * as THREE from '../vendor/three.module.js';
import { fragmentShader, vertexShader } from './shaders.js';

const MOODS = {
  calel: new THREE.Color('#bfd89c'),
  creator: new THREE.Color('#d99a70'),
  seamly: new THREE.Color('#81d5ce')
};

const JOURNEYS = {
  calel: 0,
  creator: 0.52,
  seamly: 1
};

export class PortfolioScene {
  constructor(canvas, { reducedMotion = false } = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 80);
    this.camera.position.set(0, 0, 8);

    this.uniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2() },
      uPointerSpeed: { value: 0 },
      uScroll: { value: 0 },
      uJourney: { value: 0 },
      uMoodColor: { value: MOODS.calel.clone() }
    };
    this.moodTarget = MOODS.calel.clone();
    this.journey = 0;
    this.journeyTarget = 0;

    const sphere = new THREE.SphereGeometry(1.45, 96, 72);
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      transparent: false,
      side: THREE.FrontSide
    });
    this.focalObject = new THREE.Mesh(sphere, material);
    this.focalObject.position.set(1.25, 0, 0);
    this.scene.add(this.focalObject);

    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.85, 0.012, 8, 160),
      new THREE.MeshBasicMaterial({ color: '#8cc9bd', transparent: true, opacity: 0.6 })
    );
    this.ring.position.copy(this.focalObject.position);
    this.ring.rotation.set(0.8, 0.25, -0.3);
    this.scene.add(this.ring);

    this.points = this.#createParticleField();
    this.scene.add(this.points);
    this.particleLandColor = new THREE.Color('#6f9187');
    this.particleWaterColor = new THREE.Color('#72d6cf');
    this.reducedMotion = reducedMotion;
    this.resize();
  }

  #createParticleField() {
    const count = 220;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const vertical = 1 - 2 * (i + 0.5) / count;
      const horizontalRadius = Math.sqrt(1 - vertical * vertical);
      const angle = i * 2.399963229728653;
      const radius = 2.2 + (i % 17) / 17 * 2.2;
      positions[i * 3] = radius * horizontalRadius * Math.cos(angle);
      positions[i * 3 + 1] = radius * vertical;
      positions[i * 3 + 2] = radius * horizontalRadius * Math.sin(angle);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return new THREE.Points(geometry, new THREE.PointsMaterial({
      color: '#6f9187',
      size: 0.018,
      transparent: true,
      opacity: 0.65,
      sizeAttenuation: true
    }));
  }

  setProject(project) {
    const color = MOODS[project];
    if (color) this.moodTarget.copy(color);
    const journey = JOURNEYS[project];
    if (journey !== undefined) this.journeyTarget = journey;
    this.activeProject = project;
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    const mobile = width < 681;
    this.focalObject.position.x = mobile ? 1.85 : 1.2;
    this.ring.position.x = this.focalObject.position.x;
    this.focalObject.scale.setScalar(mobile ? 0.78 : 1);
    this.ring.scale.setScalar(mobile ? 0.78 : 1);
  }

  update(dt, interaction, elapsed) {
    const delta = Math.min(Math.max(dt, 0), 0.05);
    const scroll = interaction.scroll;
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uPointer.value.copy(interaction.pointer);
    this.uniforms.uPointerSpeed.value = Math.min(interaction.pointerVelocity.length() * 0.16, 1);
    this.uniforms.uScroll.value = scroll;
    this.uniforms.uMoodColor.value.lerp(this.moodTarget, 1 - Math.exp(-delta * 3.5));
    this.journey += (this.journeyTarget - this.journey) * (1 - Math.exp(-delta * 1.8));
    this.uniforms.uJourney.value = this.journey;

    const focus = Math.max(0, Math.min(1, (scroll - 0.12) / 0.26));
    const mobile = window.innerWidth < 681;
    const heroX = mobile ? 1.85 : 1.2;
    const focusX = mobile ? 1.3 : 0;
    const heroY = mobile ? -1.45 : 0;
    const focusTargetX = THREE.MathUtils.lerp(heroX, focusX, focus);
    this.focalObject.position.x = THREE.MathUtils.damp(this.focalObject.position.x, focusTargetX, 5, delta);
    this.ring.position.x = this.focalObject.position.x;
    const focusY = THREE.MathUtils.lerp(heroY, 0, focus);
    this.focalObject.position.y = focusY + Math.sin(elapsed * (this.reducedMotion ? 0 : 0.65)) * 0.07 + interaction.pointer.y * 0.16;
    this.ring.position.y = this.focalObject.position.y;
    this.focalObject.rotation.x = interaction.pointer.y * 0.22 + scroll * 0.35 + this.journey * 0.16;
    this.focalObject.rotation.y += delta * (this.reducedMotion ? 0 : 0.22) + interaction.pointer.x * delta * 0.35;
    this.ring.rotation.z += delta * (this.reducedMotion ? 0 : 0.08 + this.journey * 0.14) + interaction.scrollVelocity * delta * 0.04;
    this.ring.material.opacity = 0.6 * (1 - this.journey * 0.72);
    this.ring.scale.setScalar((mobile ? 0.78 : 1) * (1 + this.journey * 0.12));
    this.points.rotation.y = elapsed * (this.reducedMotion ? 0 : 0.018) + scroll * 0.28;
    this.points.rotation.x = this.journey * 0.18;
    this.points.scale.setScalar(1 + this.journey * 0.2);
    this.points.material.color.lerpColors(this.particleLandColor, this.particleWaterColor, this.journey);
    this.camera.position.y = -interaction.pointer.y * 0.08 - this.journey * 0.28;
    this.camera.position.x = interaction.pointer.x * 0.09 + this.journey * 0.14;
    this.camera.position.z = 8 - focus * 0.45 - this.journey * 0.38;
    this.camera.lookAt(0, -this.journey * 0.12, 0);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.dispose();
    this.scene.traverse((object) => {
      object.geometry?.dispose();
      if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
      else object.material?.dispose();
    });
  }
}
