import * as THREE from './vendor/three.module.js';

const canvas = document.querySelector('#webgl');
const cursor = document.querySelector('#cursor');
const nav = document.querySelector('#nav');
const loader = document.querySelector('#loader');
const loaderCount = document.querySelector('#loader-count');

let count = 0;
const countTimer = setInterval(() => {
  count += 4;
  if (count >= 100) {
    count = 100;
    clearInterval(countTimer);
    setTimeout(() => {
      loader.classList.add('done');
      document.body.classList.add('loaded');
    }, 180);
  }
  loaderCount.textContent = String(count).padStart(3, '0');
}, 22);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, .1, 100);
camera.position.z = 9;

const geometry = new THREE.TorusKnotGeometry(1.28, .42, 180, 24);
const material = new THREE.MeshPhysicalMaterial({
  color: 0x171713,
  roughness: .22,
  metalness: .72,
  clearcoat: 1,
  clearcoatRoughness: .12
});
const knot = new THREE.Mesh(geometry, material);
knot.position.set(0, .05, -1);
scene.add(knot);

const wire = new THREE.Mesh(
  new THREE.TorusKnotGeometry(1.55, .012, 180, 8),
  new THREE.MeshBasicMaterial({ color: 0xff5533, transparent: true, opacity: .42 })
);
wire.position.copy(knot.position);
scene.add(wire);

scene.add(new THREE.AmbientLight(0xffffff, 2));
const key = new THREE.DirectionalLight(0xd8ff38, 7);
key.position.set(-3, 4, 5);
scene.add(key);
const rim = new THREE.PointLight(0xff5533, 30, 20);
rim.position.set(4, -2, 4);
scene.add(rim);

const mouse = new THREE.Vector2();
const target = new THREE.Vector2();
window.addEventListener('mousemove', (event) => {
  target.x = (event.clientX / window.innerWidth - .5) * 2;
  target.y = -(event.clientY / window.innerHeight - .5) * 2;
  cursor.style.left = event.clientX + 'px';
  cursor.style.top = event.clientY + 'px';
});

document.querySelectorAll('a, button, .service').forEach((element) => {
  element.addEventListener('mouseenter', () => cursor.classList.add('active'));
  element.addEventListener('mouseleave', () => cursor.classList.remove('active'));
});

document.querySelectorAll('.magnetic').forEach((element) => {
  element.addEventListener('mousemove', (event) => {
    if (window.innerWidth < 681) return;
    const rect = element.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    element.style.transform = `translate(${x * .12}px, ${y * .12}px)`;
  });
  element.addEventListener('mouseleave', () => { element.style.transform = ''; });
});

const menuButton = document.querySelector('#menu-btn');
menuButton.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  document.body.style.overflow = open ? 'hidden' : '';
});
document.querySelectorAll('.nav-links a').forEach((link) => {
  link.addEventListener('click', () => nav.classList.remove('open'));
});

const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: .12 });
document.querySelectorAll('.reveal').forEach((element) => revealObserver.observe(element));

window.addEventListener('scroll', () => nav.classList.toggle('scrolled', window.scrollY > 24), { passive: true });

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  const mobile = window.innerWidth < 681;
  knot.position.x = mobile ? 2.8 : 1.15;
  wire.position.x = mobile ? 2.8 : 1.15;
  knot.scale.setScalar(mobile ? .72 : 1);
  wire.scale.setScalar(mobile ? .72 : 1);
}
window.addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
function animate() {
  const elapsed = clock.getElapsedTime();
  mouse.lerp(target, .05);
  knot.rotation.x = elapsed * .16 + mouse.y * .18;
  knot.rotation.y = elapsed * .22 + mouse.x * .24;
  wire.rotation.x = -knot.rotation.x * .7;
  wire.rotation.y = -knot.rotation.y * .9;
  knot.position.y = .05 + Math.sin(elapsed * .8) * .09;
  wire.position.y = knot.position.y;
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();
