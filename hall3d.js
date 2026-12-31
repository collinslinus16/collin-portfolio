/* hall3d.js — the real Three.js hall for Collin Linus Bachwa's portfolio.
   Loads Blender-built GLB assets (door, lamp, hallway, road, stickman) plus
   real CC0 PBR textures (Poly Haven) and an HDRI environment, and renders the
   front scene from the reference picture as a live 3D environment.
   Guarded: if WebGL, the CDN, or any asset fails, this module bails out and
   the CSS hall underneath stays fully functional. No page break, ever.
   All asset paths are repository-relative (./assets/...) so the site works
   both locally and at https://collinslinus16.github.io/collin-portfolio/ .
   No service worker, no PWA, no backend. Plain static hosting.
   Phase 1 build (Dec 31, 2026) — approved hall per revised-design.md:
   desktop camera FOV 44, panning mobile camera, stain-dominant materials,
   door-template repair (leaf 2.05 m, centred), lazy HDRI, HTML label chips
   and more-doors hints on portrait.
   Phase 3 (Dec 31, 2026) — the eleven shared managers (spec §4.3,
   js/managers/): ONE authoritative system. This file is the hall's
   presentation + animation; the managers own the state — doors,
   rooms, camera rules, input, interaction, assets, data. The HTML
   room panels (app.js) are only the text shown when using an object
   inside a scene; they own no character, camera, door or room state.
   The CSS hall (app.js walker) stays a separate accessible 2D
   fallback that never interferes with the 3D experience. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
/* Phase 1: the shared physics modules (collision.js) — CollisionWorld +
   CharacterController. The hall is their first instance; Phase 3 reuses
   them for every room. See PHYSICS-DECISION.md for the Rapier-vs-
   analytic justification. */
import { CollisionWorld, CharacterController } from './collision.js';
/* Phase 3: the eleven shared managers — the single authoritative system
   (spec §4.3). CharacterController + CollisionWorld are re-exported by
   the barrel from collision.js; the rest live in js/managers/. */
import {
  CameraManager, DoorController, RoomManager, WorldManager,
  InputManager, InteractionManager, AssetManager, dataManager,
} from './js/managers/index.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* Repository-relative asset paths. */
const A = {
  door: 'assets/models/doors/door-master.glb',
  lamp: 'assets/models/environment/lamp.glb',
  hallway: 'assets/models/environment/hallway.glb',
  road: 'assets/models/environment/curved-road.glb',
  stickman: 'assets/models/characters/stickman.glb',
  hdri: 'assets/textures/environment/brown_photostudio_01_1k.hdr',
};
const TEX = {
  darkWood: 'assets/textures/wood/dark_wood_',
  fineWood: 'assets/textures/wood/fine_grained_wood_',
  asphalt: 'assets/textures/asphalt/asphalt_01_',
  concrete: 'assets/textures/concrete/concrete_',
  plaster: 'assets/textures/plaster/plastered_wall_',
};

/* Ten doors, left to right, on a concave arc of radius 10. Angles in radians
   (0 = the centre door, straight ahead). */
const WALL_R = 10;
const DOOR_ANGLES = [-0.65, -0.5056, -0.3611, -0.2167, -0.0722,
                      0.0722, 0.2167, 0.3611, 0.5056, 0.65];
/* Desktop camera (revised-design.md §7): FOV 44, look y 1.1. */
const CAM_HOME = new THREE.Vector3(-0.6, 2.7, 6.4);
const CAM_LOOK = new THREE.Vector3(0.4, 1.1, -4.5);
const DESK_FOV = 44;
/* Mobile panning camera (revised-design.md §7, interaction-requirements §4):
   one shared hall; only the camera moves. */
const MOB_Y = 1.9, MOB_Z = 6.0, MOB_LOOK_Y = 1.35, MOB_LOOK_Z = -6.5;
const MOB_FOV = 62;
/* Coursework room FOV (fix: all four benches visible on entry). The side
   benches sit ~42° off the doorway axis, so the hall's 44° desktop FOV
   (35° horizontal half-angle) cannot show them; the room widens to 62°
   while inside and restores the hall FOV on exit. Portrait is already
   62° and goes to 68° — still too narrow to show all four benches on a
   phone, where they come into view as the camera pans with the man. */
const ROOM_FOV_DESK = 62;
const ROOM_FOV_MOB = 68;
const CAMX_MIN = -2.85, CAMX_MAX = 2.85, LEAD = 1.55;
/* How far toward the wall the stickman may walk (manTarget z clamp).
   The centre doors' approach points sit at z ≈ −8.97 (door centre z ≈ −9.97
   less 1.0 m); the clamp must clear them, or the man stops outside the
   1.2 m door trigger and the four centre doors can never open. −9.2 still
   leaves him ~0.77 m clear of the door leaves. */
const MAN_Z_MIN = -9.2;
/* Bulb centre (revised-design.md §6) and its pull-chain hit point
   (interaction-requirements §3). The lamp GLB's pivot sits at the ceiling
   anchor; the bulb centre is 2.27 m below it, so the root sits at y 6.27. */
const BULB_POS = new THREE.Vector3(2.7, 4.0, -0.5);
const LAMP_ROOT = new THREE.Vector3(2.7, 6.27, -0.5);
const CHAIN_HIT = new THREE.Vector3(2.775, 3.5, -0.5);
/* Door-template repair (kit.import_door): the GLB's leaf assembly is offset
   +0.53 m from the frame centre and the leaf is 2.30 m tall. Repair once on
   the template, then deep-copy the repaired template x10. */
const LEAF_SHIFT_X = -0.53;
const DOOR_SCALE = 2.05 / 2.30;

/* Road centreline (Three.js x,z), same points the Blender road was built from. */
const ROAD_CTRL = [[-4.0, 5.5], [-3.0, 2.0], [-1.5, -1.0], [-0.3, -4.5], [0.8, -8.0]];

const state = {
  ready: false, renderer: null, scene: null, camera: null, clock: null,
  doors: [], /* {key, group, pivot, angle, pos, plaquePos} */
  man: null, manParts: {}, manBase: {}, manPos: new THREE.Vector3(-1.3, 0, -1.0),
  manTarget: new THREE.Vector3(-1.3, 0, -1.0),
  manDragging: false, walkPhase: 0, walkSpeed: 0,
  floorDrag: false, /* pointer is dragging on the floor (click-to-walk) */
  lampPivot: null, lampLight: null, filament: null, chainMeshes: [],
  chainBaseY: [], chainDrag: null, lightsOn: true,
  tiltTarget: new THREE.Vector2(0, 0), tiltCur: new THREE.Vector2(0, 0),
  opening: null, /* {key, stage, t} door currently opening */
  lockedKey: null, lockedPos: new THREE.Vector3(),
  dwellKey: null, dwellSince: 0,
  worldOpen: false, /* WorldManager.driveLoaded owns the loaded flag now */
  camAnim: null, /* {fromPos,toPos,fromLook,toLook,t,dur,onDone} */
  leafAnim: null, /* {pivot,from,to,t,dur,onDone} */
  roomPoll: null, lastRoomKey: null,
  isPortrait: false,
  camX: CAMX_MIN, camDir: 1, panTarget: null, panHold: false,
  suppressDoorKey: null, walking: false,
  chips: [], /* {key, el} */
  chipOverlap: false, plaqueFontSizes: {},
  /* Overlay throttle (Fix 2): chip positions are re-projected only when
     the nearest door changes, the man moves > 5 cm, the camera moves
     > 1 cm, a camera animation runs, or _overlaysDirty is set. */
  _chipNearest: null, _chipManX: 0, _chipManZ: 0, _chipCamX: 0,
  _overlaysDirty: true, _chipInit: false,
  hdriLoaded: false,
  /* Coursework 3D room (Step 4): a real room behind the Coursework door.
     cwOpen = the visitor is inside it; lastRoomKey is 'coursework' while
     inside so every hall guard (keys, pointer, camera follow, door checks)
     stays off. The room is built once, lazily, on first entry. */
  cwOpen: false, cwEntered: false, cwRoom: null, cwDoor: null,
  cwBenches: [], /* {key, hitMeshes:[...]} */
  cwBenchHitMeshes: [],
  cwGrades: null, cwGradesReady: false,
  cwSQLCanvas: null, cwSQLTex: null,
  cwPanelOpen: false,
  /* Phase 1 physics (CollisionWorld + CharacterController, collision.js).
     collisionHall: arc wall + closed door leaves + floor edges, built
     from the same numbers as the visible hall (WALL_R, DOOR_ANGLES).
     collisionRoom: the Coursework room's walls + benches, in world
     coords, built when the room is first built. character is the one
     controller; tick points it at whichever world is active. */
  collisionHall: null, collisionRoom: null, character: null,
  /* Phase 3 managers (js/managers/) — the single authoritative system.
     state.managers is created in init() once the scene/camera exist.
     RoomManager owns state.lastRoomKey through its onChange callback;
     this file never assigns lastRoomKey directly. transit = the live
     doorway passage (approach -> wait for leaf -> walk through with
     collision on -> room takes over); exiting = the Coursework
     walk-out transit (room -> doorway -> hall, collision on). */
  managers: null, transit: null, exiting: null,
};

function bail(msg, err) {
  console.warn('[hall3d] falling back to CSS hall:', msg, err || '');
  if (state.renderer) {
    try { state.renderer.dispose(); } catch (e) {}
    const gl = $('#gl');
    if (gl) gl.innerHTML = '';
  }
  document.documentElement.classList.remove('hall3d');
  /* Show the flat CSS hall (and hide "Entering the hall"). bail() runs
     only when WebGL throws — the CSS hall is a designed fallback, never
     the first paint. */
  document.documentElement.classList.add('csshall');
}

/* ---------------- texture helpers ---------------- */
const texLoader = new THREE.TextureLoader();
function loadTex(url, srgb) {
  return texLoader.loadAsync(url).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
}
async function pbrSet(prefix, diffName) {
  const [map, nor, rough, ao] = await Promise.all([
    loadTex(prefix + diffName + '_1k.jpg', true),
    loadTex(prefix + 'nor_gl_1k.jpg', false),
    loadTex(prefix + 'rough_1k.jpg', false),
    loadTex(prefix + 'ao_1k.jpg', false),
  ]);
  return { map, normalMap: nor, roughnessMap: rough, aoMap: ao };
}
/* Stain-dominant colour map (render-notes.md §11a / kit surface_mat): the
   approved stain carries the hue; the wood/plaster/asphalt texture only
   modulates it. The derived map is the texture's luminance remapped to
   (1 - weight) .. 1, so the texture contributes ~weight of luminance
   variation and supplies normal/roughness grain. A straight map multiply
   can never reproduce slate blue / grey stains (they render brown-black). */
const _modCache = new Map();
function modMap(srcTex, weight) {
  const key = srcTex.uuid + ':' + weight;
  if (_modCache.has(key)) return _modCache.get(key);
  const img = srcTex.image;
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const lum = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
    const v = Math.round((1 - weight + weight * lum) * 255);
    px[i] = v; px[i + 1] = v; px[i + 2] = v;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  _modCache.set(key, t);
  return t;
}
function cloneTex(t, opts) {
  if (!t) return null;
  const c = t.clone();
  c.needsUpdate = true;
  if (opts) {
    if (opts.repeat) c.repeat.set(opts.repeat[0], opts.repeat[1]);
    if (opts.rotate) { c.center.set(0.5, 0.5); c.rotation = opts.rotate; }
  }
  return c;
}
/* Stain-dominant PBR: colour = the approved stain exactly; map = the
   luminance-modulation map; normal/roughness/ao cloned per material so
   repeat/rotation are per-material, not shared. */
function applyPBR(mat, set, opts) {
  if (!mat) return;
  const weight = (opts && opts.weight !== undefined) ? opts.weight : 0.3;
  mat.map = cloneTex(modMap(set.map, weight), opts);
  mat.normalMap = cloneTex(set.normalMap, opts);
  mat.roughnessMap = cloneTex(set.roughnessMap, opts);
  mat.aoMap = cloneTex(set.aoMap, opts);
  if (opts) {
    if (opts.color !== undefined) mat.color.set(opts.color);
    if (opts.roughness !== undefined) mat.roughness = opts.roughness;
    if (opts.metalness !== undefined) mat.metalness = opts.metalness;
  }
  mat.needsUpdate = true;
}

/* ---------------- scene setup ---------------- */
async function init() {
  const glEl = $('#gl');
  if (!glEl) return;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) { bail('no WebGL', e); return; }
  state.renderer = renderer;
  /* Pixel-ratio cap (Fix 2): 1.5 on touch devices or narrow screens, 2 elsewhere. */
  const smallScreen = ('ontouchstart' in window) || window.innerWidth < 800;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, smallScreen ? 1.5 : 2));
  renderer.setSize(glEl.clientWidth || window.innerWidth, glEl.clientHeight || window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  glEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf7f4ee);
  scene.fog = new THREE.Fog(0xf7f4ee, 24, 40);
  state.scene = scene;

  const camera = new THREE.PerspectiveCamera(DESK_FOV, 1, 0.1, 120);
  state.camera = camera;
  state.clock = new THREE.Clock();

  /* Lighting: warm key sun through an unseen window, soft fill, the bulb,
     and a frontal fill facing the wall/doors (vertical leaves get almost
     no key light without it). */
  const sun = new THREE.DirectionalLight(0xfff1dd, 3.2);
  sun.position.set(4, 7, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -14; sun.shadow.camera.right = 14;
  sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 30;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  const hemi = new THREE.HemisphereLight(0xfff8ec, 0xcfc8b8, 1.15);
  scene.add(hemi);
  const fill = new THREE.DirectionalLight(0xe8f0ff, 0.35);
  fill.position.set(-6, 4, 8);
  scene.add(fill);
  const faceFill = new THREE.DirectionalLight(0xfff6e8, 0.9);
  faceFill.position.set(0, 2.5, 9);
  faceFill.target.position.set(0, 1.5, -8);
  scene.add(faceFill);
  scene.add(faceFill.target);
  const bulbLight = new THREE.PointLight(0xffc98a, 20, 11, 2);
  bulbLight.position.copy(BULB_POS);
  bulbLight.castShadow = true;
  bulbLight.shadow.mapSize.set(1024, 1024);
  bulbLight.shadow.bias = -0.002;
  scene.add(bulbLight);
  state.lampLight = bulbLight;
  state.hemi = hemi;

  /* Environment: RoomEnvironment first so the first frame renders at once;
     the HDRI loads lazily AFTER the first frame (loadHDRI is called below,
     once the first frame is drawn) and swaps in when ready — it is off
     the first-paint critical path. The HDRI is NOT permanently replaced —
     the warm look depends on it. */
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  /* PBR texture sets (Poly Haven, CC0). */
  const [darkWood, fineWood, asphalt, concrete, plaster] = await Promise.all([
    pbrSet(TEX.darkWood, 'diff'),
    pbrSet(TEX.fineWood, 'col'),
    pbrSet(TEX.asphalt, 'diff'),
    pbrSet(TEX.concrete, 'diff'),
    pbrSet(TEX.plaster, 'diff'),
  ]);
  state.texSets = { darkWood, fineWood, asphalt, concrete, plaster };

  /* Load the Blender GLBs. */
  const loader = new GLTFLoader();
  const [doorG, lampG, hallG, roadG, manG] = await Promise.all([
    loader.loadAsync(A.door), loader.loadAsync(A.lamp),
    loader.loadAsync(A.hallway), loader.loadAsync(A.road),
    loader.loadAsync(A.stickman),
  ]);

  buildHallway(hallG.scene);
  buildRoad(roadG.scene);
  buildLamp(lampG.scene);
  buildDoors(doorG.scene);
  buildHallCollision(); /* walls + closed door leaves + floor edges */
  /* Phase 3 — the eleven shared managers, created once the scene and
     camera exist. RoomManager owns state.lastRoomKey (onChange is the
     only writer); DoorController owns door state; CameraManager owns
     the framing rules and safety clamps; WorldManager owns scene
     lifecycle + the drive iframe; InputManager owns the input model;
     InteractionManager owns object-use state; AssetManager owns
     loading/disposal/recovery. */
  state.managers = {
    assets: new AssetManager(),
    camera: new CameraManager(state.camera),
    doors: new DoorController(),
    rooms: new RoomManager((key) => { state.lastRoomKey = key; }),
    world: null, /* set below — it takes the AssetManager */
    input: new InputManager(),
    interaction: new InteractionManager(),
  };
  state.managers.world = new WorldManager({
    scene: state.scene, assetManager: state.managers.assets,
  });
  buildMan(manG.scene);
  buildRoadMarkings();
  buildOverlays();
  layoutCamera(true);
  bindInteraction();
  startRoomPoll();

  /* Coursework room (Step 4): the grades come from the single read
     path (DataManager, data/grades.json). If the fetch fails the
     bench falls back to the same values (CW_SQL_FALLBACK) and says
     so on its screen and in its bench card. */
  dataManager.getGrades().then((g) => {
    if (!g) return;
    state.cwGrades = g; state.cwGradesReady = true; refreshCWSQL();
  });
  /* Coursework room buttons: back to the hall, and close a bench card. */
  const cwBackBtn = $('#cwBack');
  if (cwBackBtn) cwBackBtn.addEventListener('click', () => beginCourseworkExit());
  const cwCloseBtn = $('#cwClose');
  if (cwCloseBtn) cwCloseBtn.addEventListener('click', () => closeCWPanel());

  window.addEventListener('resize', () => layoutCamera(false));
  window.addEventListener('orientationchange', () => setTimeout(() => layoutCamera(false), 250));

  state.ready = true;
  /* Draw the first real frame before the fade-in, so the canvas is never
     shown blank. The csshall class is removed here too, in case the
     first-paint watchdog showed the CSS hall while the 3D hall was
     still loading. */
  renderer.render(state.scene, state.camera);
  loadHDRI(pmrem); /* first frame is drawn: now the HDRI can load (it
    disposes pmrem itself once the HDRI is in, or failed) */
  document.documentElement.classList.remove('csshall');
  document.documentElement.classList.add('hall3d');
  renderer.setAnimationLoop(tick);
  window.__hall3d = state;
  /* Test helper: project a world point to page pixels. */
  state.screenPos = (x, y, z) => {
    const v = new THREE.Vector3(x, y, z).project(state.camera);
    const r = renderer.domElement.getBoundingClientRect();
    return {
      x: (v.x * 0.5 + 0.5) * r.width + r.left,
      y: (-v.y * 0.5 + 0.5) * r.height + r.top,
      behind: v.z > 1,
    };
  };
  /* Test hook: advance the animation loop manually by a fixed amount.
     Used by automated tests in headless Chrome, where rAF does not run
     continuously. Rendering is skipped while advancing (the state updates
     are pure JS); the next real frame draws the result. Does not change
     runtime behaviour. */
  state.advance = (seconds) => {
    const step = 1 / 60;
    const n = Math.ceil(seconds / step);
    state.noRender = true;
    for (let i = 0; i < n; i++) tick(step);
    state.noRender = false;
  };
  /* Test hook: stage a mobile pan view (home / centre / right) for
     screenshots, mirroring the approved renders' staging. Suspends the
     camera follow while held; any real drag clears the hold. */
  state.setPanView = (camX, sx, sz, dir) => {
    state.panHold = true;
    state.camX = clamp(camX, CAMX_MIN, CAMX_MAX);
    state.panTarget = null;
    if (dir) state.camDir = dir;
    state.manPos.set(sx, 0, sz);
    state.manTarget.set(sx, 0, sz);
    state.man.rotation.y = -1.1;
    layoutCamera(false);
  };
  state.clearPanHold = () => { state.panHold = false; };
  console.info('[hall3d] ready — 10 doors, road, lamp, stickman');
}

/* Lazy HDRI: load after the first frame; swap in when ready. Owned by
   the AssetManager (lazy load + failure keeps RoomEnvironment); this
   is only the caller's wiring (loader + install + pmrem disposal). */
async function loadHDRI(pmrem) {
  try {
    if (!state.managers) return;
    await state.managers.assets.loadHDRI(
      () => new RGBELoader().loadAsync(A.hdri),
      (hdr) => {
        if (!state.scene) return;
        state.scene.environment = pmrem.fromEquirectangular(hdr).texture;
        hdr.dispose();
        state.hdriLoaded = true;
        console.info('[hall3d] HDRI loaded (lazy)');
      });
  } finally {
    pmrem.dispose();
  }
}

function shadowify(root) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

/* ---------------- hallway / road / lamp ---------------- */
function buildHallway(root) {
  const { plaster } = state.texSets;
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name === 'Wall') {
      applyPBR(o.material, plaster, { color: 0xf5f1e8, weight: 0.2, repeat: [5, 2.5], roughness: 0.95 });
      o.material.side = THREE.DoubleSide;
    } else if (o.name === 'Floor') {
      /* Warm cream interior floor, not a dirty concrete yard. */
      applyPBR(o.material, plaster, { color: 0xf6f1e6, weight: 0.2, repeat: [6, 6], roughness: 0.9 });
    } else if (o.name === 'Ceiling') {
      o.material = new THREE.MeshStandardMaterial({ color: 0xf8f5ef, roughness: 0.95 });
    }
  });
  shadowify(root);
  state.scene.add(root);
  /* Return walls: the hallway GLB's wall spans only x = ±7.51. Extend the
     arc tangentially from there so no void shows at the frame edges
     (revised-design.md §4; same construction as the Blender renders). */
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf5f1e8, roughness: 0.95 });
  applyPBR(wallMat, plaster, { color: 0xf5f1e8, weight: 0.2, repeat: [4, 2], roughness: 0.95 });
  wallMat.side = THREE.DoubleSide;
  [-1, 1].forEach((sgn) => {
    const tx = sgn * 0.661, tz = 0.751; /* tangent, outward + toward camera */
    const cx = sgn * 7.51 + tx * 3.25, cz = -6.61 + tz * 3.25;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(6.5, 5.5, 0.18), wallMat);
    wall.position.set(cx, 2.75, cz);
    wall.rotation.y = Math.atan2(-tz, tx);
    wall.castShadow = true;
    wall.receiveShadow = true;
    state.scene.add(wall);
  });
}

function buildRoad(root) {
  const { asphalt, concrete } = state.texSets;
  root.traverse((o) => {
    if (!o.isMesh) return;
    /* Grey asphalt: stain-dominant with a cooled, darkened base — the old
       1.35 colour multiplier made it read brown. Multiplier is now 1.0
       in effect: the base below carries the grey, the texture only
       modulates it. */
    if (o.name === 'Road') applyPBR(o.material, asphalt, { color: new THREE.Color(0.36, 0.37, 0.41), weight: 0.35, roughness: 0.95 });
    if (o.name === 'Curbs') applyPBR(o.material, concrete, { color: 0xcfc9bd, weight: 0.25, roughness: 0.9 });
  });
  shadowify(root);
  state.scene.add(root);
}

function buildLamp(root) {
  const pivot = root.getObjectByName('LampPivot');
  state.lampPivot = pivot || root;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (o.name === 'BulbGlass' || o.name === 'BulbNeck') {
      /* Real glass: physical transmission, not a transparent colour. */
      o.material = new THREE.MeshPhysicalMaterial({
        color: 0xffffff, metalness: 0, roughness: 0.06,
        transmission: 1.0, thickness: 0.05, ior: 1.5,
        transparent: true, opacity: 1,
      });
    } else if (o.name === 'Filament') {
      m.emissive = new THREE.Color(0xffb347);
      m.emissiveIntensity = 3.2;
      m.color.set(0x1a1a1a);
      state.filament = m;
    } else if (m && m.name && m.name.indexOf('Brass') === 0) {
      m.color.set(0xb08d3e); m.metalness = 1.0; m.roughness = 0.28;
    } else if (o.name === 'Cord') {
      m.color.set(0x3a2f24); m.roughness = 0.8;
    }
    if (o.name.indexOf('Chain') === 0) {
      state.chainMeshes.push(o);
      state.chainBaseY.push(o.position.y);
    }
  });
  /* Bulb centre at (2.7, 4.0, -0.5); the GLB pivot is the ceiling anchor,
     2.27 m above the bulb centre, and the cord runs up through the ceiling. */
  root.position.copy(LAMP_ROOT);
  /* Glow halo: a soft additive sprite at the bulb centre, so the bulb reads
     visibly lit at normal viewing distance (the glass alone renders milky
     and hides the filament). Follows the pendulum with the lamp. */
  const gc = document.createElement('canvas');
  gc.width = 256; gc.height = 256;
  const gg = gc.getContext('2d');
  const grad = gg.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255, 225, 160, 0.95)');
  grad.addColorStop(0.25, 'rgba(255, 205, 110, 0.55)');
  grad.addColorStop(0.6, 'rgba(255, 190, 80, 0.18)');
  grad.addColorStop(1, 'rgba(255, 190, 80, 0)');
  gg.fillStyle = grad;
  gg.fillRect(0, 0, 256, 256);
  const glowTex = new THREE.CanvasTexture(gc);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffc98a, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.position.set(0, -2.27, 0);
  glow.scale.setScalar(1.15);
  root.add(glow);
  state.bulbGlow = glow;
  shadowify(root);
  state.scene.add(root);
}

/* ---------------- doors ---------------- */
const FALLBACK_DOORS = [
  { key: 'journey', title: 'My Journey<br>So Far', color: '#87593f' },
  { key: '3d', title: '3D', color: '#5a3a25' },
  { key: 'ai', title: 'AI Making', color: '#384653' },
  { key: 'coursework', title: 'Coursework', color: '#3d5547' },
  { key: 'academic', title: 'Academic', color: '#604733' },
  { key: 'internship', title: 'Experience<br>Opportunities', color: '#552e2f' },
  { key: 'contact', title: 'Contact', color: '#545045' },
  { key: 'resume', title: 'Playable<br>Resume', color: '#866049' },
  { key: 'github', title: 'GitHub', color: '#2c2c2a' },
  { key: 'brain', title: 'My Brain', color: '#676863' },
];
/* Brown doors use the dark-oak set; the rest use the fine-grained set.
   The stain is the exact approved colour in both cases — the texture only
   modulates it (stain-dominant, weight 0.30). */
const BROWN_DOORS = { journey: true, '3d': true, academic: true, resume: true };

function plaqueTexture(title, key) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#f8f5ee'; g.fillRect(0, 0, 1024, 384);
  g.strokeStyle = '#b9b2a2'; g.lineWidth = 12; g.strokeRect(16, 16, 992, 352);
  g.fillStyle = '#2a2620';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = title.split('<br>');
  /* Same fit rule as the approved plaque canvases: start at 150 and shrink
     by 6 until every line fits (<= 934 px). Door 06's "Opportunities"
     lands at ~114 — full name preserved, no shortening (D-10). */
  let size = 150;
  const font = (s) => '700 ' + s + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
  g.font = font(size);
  while (size > 40 && lines.some((l) => g.measureText(l).width > 934)) {
    size -= 6;
    g.font = font(size);
  }
  if (key) state.plaqueFontSizes[key] = size;
  if (lines.length === 1) g.fillText(lines[0], 512, 192);
  else {
    g.fillText(lines[0], 512, 192 - size * 0.58);
    g.fillText(lines[1], 512, 192 + size * 0.58);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function buildDoors(doorScene) {
  const doors = (window.PORTFOLIO && window.PORTFOLIO.DOORS) || FALLBACK_DOORS;
  const { darkWood, fineWood } = state.texSets;
  /* Repair the template ONCE (kit.import_door): shift every LeafPivot
     child -0.53 m in x so the leaf assembly is centred on the frame (the
     hinge stays at the jamb), then scale the whole template so the leaf
     is 2.05 m tall. Deep-copy the repaired template x10 — never import
     (or repair) per door. */
  const templatePivot = doorScene.getObjectByName('LeafPivot');
  if (templatePivot) {
    templatePivot.children.slice().forEach((child) => {
      child.position.x += LEAF_SHIFT_X;
    });
  }
  doorScene.scale.setScalar(DOOR_SCALE);
  const template = doorScene;

  doors.forEach((d, i) => {
    const a = DOOR_ANGLES[i];
    /* Wrapper (unscaled): arc position + rotation, and the plaque at its
       true size/height. The scaled door clone lives inside it. */
    const wrapper = new THREE.Group();
    wrapper.position.set(WALL_R * Math.sin(a), 0, -WALL_R * Math.cos(a));
    wrapper.rotation.y = Math.PI - a;
    const g = template.clone(true);
    wrapper.add(g);
    /* Per-door wood: stain-dominant — the approved stain carries the hue,
       the wood texture only modulates it (~30% luminance) and supplies
       normal/roughness grain. Wood grain runs vertically on the leaf. */
    g.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.name === 'WoodLeaf' || o.material.name === 'WoodDark') {
        o.material = o.material.clone();
        applyPBR(o.material, BROWN_DOORS[d.key] ? darkWood : fineWood, {
          color: d.color, weight: 0.30, rotate: Math.PI / 2, roughness: 0.5,
        });
      } else if (o.material.name === 'WoodFrame') {
        o.material = new THREE.MeshStandardMaterial({ color: 0xefe9db, roughness: 0.65 });
      } else if (o.material.name && o.material.name.indexOf('Brass') === 0) {
        o.material = o.material.clone();
        o.material.color.set(0xb08d3e); o.material.metalness = 1.0; o.material.roughness = 0.28;
      }
    });
    shadowify(wrapper);
    state.scene.add(wrapper);
    const pivot = g.getObjectByName('LeafPivot');
    /* Plaque above the door, on the frame (does not swing with the leaf).
       0.95 x 0.36 m at y = 2.62 m; 1024x384 texture. */
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.36),
      new THREE.MeshStandardMaterial({ map: plaqueTexture(d.title, d.key), roughness: 0.7 }));
    plaque.rotation.y = Math.PI;
    plaque.position.set(0, 2.62, -0.10);
    plaque.castShadow = true;
    wrapper.add(plaque);
    /* Playable Resume: a white paper note pinned to the leaf. */
    if (d.key === 'resume' && pivot) {
      const note = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.38),
        new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.85 }));
      note.rotation.y = Math.PI;
      note.rotation.z = 0.06;
      /* Pivot-relative x is post-repair: the leaf spans pivot-relative
         [-1.06, 0], so -0.35 sits on the leaf. */
      note.position.set(-0.35, 1.55, -0.045);
      pivot.add(note);
    }
    state.doors.push({
      key: d.key, group: wrapper, pivot, angle: a,
      pos: new THREE.Vector3(WALL_R * Math.sin(a), 0, -WALL_R * Math.cos(a)),
      plaquePos: new THREE.Vector3(
        (WALL_R - 0.10) * Math.sin(a), 2.62, -(WALL_R - 0.10) * Math.cos(a)),
    });
  });
}

/* ---------------- Phase 1 physics: hall colliders ---------------- */
/* A door leaf counts as closed (blocking) unless it is swinging, the
   visitor is inside behind it, or its pivot has actually turned. The
   hall collision is suspended during those transitions anyway; this is
   belt and braces, and the rule Phase 3 reuses for live transit. */
function isDoorLeafOpen(d) {
  if (state.opening && state.opening.key === d.key) return true;
  if (state.lastRoomKey === d.key) return true;
  if (d.pivot && Math.abs(d.pivot.rotation.y) > 0.6) return true;
  return false;
}

/* Build the hall's CollisionWorld from the same numbers as the visible
   geometry — no second, diverging copy of the hall:
   - the curved wall is an arc of radius WALL_R centred on (0,0), with
     a doorway hole at each door exactly as wide as its leaf
     (half-angle atan(0.5/10)); the wall is solid everywhere else, so
     the frame zone beside a leaf is wall, not a slot to slip through;
   - each closed door leaf is a segment across its doorway; an open
     doorway is the only passage through the wall;
   - the floor edges x=±7 and z=6 are segment colliders, so the man's
     *edge* stops at the accepted walkable limit (centre stops 0.35 m
     short — the body radius). There is deliberately NO z=-9.2 back
     segment: it would stop the body at z=-8.85, short of the centre
     doors' approach points (z≈-8.97), so the doors could never open.
     The back bound is the wall + leaves; -9.2 survives as the *input*
     clamp on walk targets (MAN_Z_MIN). The return walls sit beyond the
     ±7 floor edges and are unreachable, so they need no collider. */
function buildHallCollision() {
  const world = new CollisionWorld('hall');
  const gaps = state.doors.map((d) => ({
    angle: d.angle, half: Math.atan2(0.5, WALL_R), active: null,
  }));
  world.addArc(0, 0, WALL_R, gaps);
  for (const d of state.doors) {
    const t = { x: Math.cos(d.angle), z: Math.sin(d.angle) };
    world.addSegment(
      d.pos.x - t.x * 0.5, d.pos.z - t.z * 0.5,
      d.pos.x + t.x * 0.5, d.pos.z + t.z * 0.5,
      'door-leaf:' + d.key, () => !isDoorLeafOpen(d));
  }
  world.addSegment(-7, -9.2, -7, 6, 'floor-edge:x-7');
  world.addSegment(7, -9.2, 7, 6, 'floor-edge:x+7');
  world.addSegment(-7, 6, 7, 6, 'floor-edge:z+6');
  state.collisionHall = world;
  state.character = new CharacterController(world, 0.35);
}

/* Build the Coursework room's CollisionWorld in world coords, from the
   room's own numbers (CW.w/d, bench footprints). Called once, when the
   room is first built. The benches are rotated rectangles, so each is
   four segments, not a box; the front wall has the 1.3 m doorway gap
   (|x| < 0.65) so the walk-out exit stays open. */
function buildCourseworkCollision() {
  if (state.collisionRoom || !state.cwRoom) return;
  const world = new CollisionWorld('coursework');
  const g = state.cwRoom.group;
  const toWorld = (x, z) => {
    const v = g.localToWorld(new THREE.Vector3(x, 0, z));
    return [v.x, v.z];
  };
  const segL = (x1, z1, x2, z2, tag) => {
    const a = toWorld(x1, z1), b = toWorld(x2, z2);
    world.addSegment(a[0], a[1], b[0], b[1], tag);
  };
  segL(-CW.w / 2, CW.d, CW.w / 2, CW.d, 'room-wall:back');
  segL(-CW.w / 2, 0, -CW.w / 2, CW.d, 'room-wall:left');
  segL(CW.w / 2, 0, CW.w / 2, CW.d, 'room-wall:right');
  segL(-CW.w / 2, 0, -CW.doorW / 2, 0, 'room-wall:front-left');
  segL(CW.doorW / 2, 0, CW.w / 2, 0, 'room-wall:front-right');
  /* Bench tops are 1.9 x 0.8 m; the collider is the top footprint plus
     a hair (0.42 half-depth). Bench rotation.y = PI preserves the
     axis-aligned footprint in room-local coords. */
  const benches = [[-2.2, 4.9], [2.2, 4.9], [-2.4, 3.8], [2.4, 3.8]];
  for (const [bx, bz] of benches) {
    const corners = [
      [bx - 0.95, bz - 0.42], [bx + 0.95, bz - 0.42],
      [bx + 0.95, bz + 0.42], [bx - 0.95, bz + 0.42],
    ].map(([x, z]) => toWorld(x, z));
    world.addLoop(corners, 'bench');
  }
  state.collisionRoom = world;
}

/* ---------------- stickman ---------------- */
function buildMan(manScene) {
  state.man = manScene;
  manScene.position.copy(state.manPos);
  manScene.rotation.y = -1.1; /* side profile to the camera, as in the reference */
  manScene.scale.setScalar(1.0); /* large and clearly visible, as in the reference */
  manScene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.material.color.set(0x1a1a1a);
      o.material.roughness = 0.85;
    }
    if (o.name === 'HipL' || o.name === 'HipR' || o.name === 'KneeL' ||
        o.name === 'KneeR' || o.name === 'ShoulderL' || o.name === 'ShoulderR') {
      state.manParts[o.name] = o;
      state.manBase[o.name] = o.rotation.x; /* the baked mid-stride pose */
    }
  });
  state.scene.add(manScene);
}

/* ---------------- road markings ---------------- */
function _cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const c = (a, b, cc, d) => 0.5 * ((2 * b) + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
  return { x: c(p0[0], p1[0], p2[0], p3[0]), z: c(p0[1], p1[1], p2[1], p3[1]) };
}
function sampleRoad() {
  const pts = [];
  for (let i = 0; i < ROAD_CTRL.length - 1; i++) {
    const p0 = ROAD_CTRL[Math.max(i - 1, 0)];
    const p1 = ROAD_CTRL[i], p2 = ROAD_CTRL[i + 1];
    const p3 = ROAD_CTRL[Math.min(i + 2, ROAD_CTRL.length - 1)];
    for (let j = 0; j < 15; j++) pts.push(_cr(p0, p1, p2, p3, j / 15));
  }
  pts.push({ x: ROAD_CTRL[ROAD_CTRL.length - 1][0], z: ROAD_CTRL[ROAD_CTRL.length - 1][1] });
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) dist += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    const nxt = pts[Math.min(i + 1, pts.length - 1)];
    const prv = pts[Math.max(i - 1, 0)];
    let tx = nxt.x - prv.x, tz = nxt.z - prv.z;
    const tl = Math.hypot(tx, tz) || 1;
    pts[i].tx = tx / tl; pts[i].tz = tz / tl; pts[i].dist = dist;
  }
  return pts;
}
function ribbonGeo(samples, offset, halfWidth, y) {
  const n = samples.length;
  const pos = new Float32Array(n * 2 * 3);
  const idx = [];
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const px = -s.tz, pz = s.tx;
    pos[(i * 2) * 3] = s.x + px * (offset - halfWidth);
    pos[(i * 2) * 3 + 1] = y;
    pos[(i * 2) * 3 + 2] = s.z + pz * (offset - halfWidth);
    pos[(i * 2 + 1) * 3] = s.x + px * (offset + halfWidth);
    pos[(i * 2 + 1) * 3 + 1] = y;
    pos[(i * 2 + 1) * 3 + 2] = s.z + pz * (offset + halfWidth);
    if (i < n - 1) {
      const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function buildRoadMarkings() {
  const samples = sampleRoad();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf5f2ea, roughness: 0.6,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  /* White edge lines, both sides, continuous. */
  [-1.05, 1.05].forEach((off) => {
    const m = new THREE.Mesh(ribbonGeo(samples, off, 0.045, 0.018), mat);
    m.receiveShadow = true;
    state.scene.add(m);
  });
  /* Dashed centre line: 1.1 m dashes every 2.4 m. */
  const dashPos = [], dashIdx = [];
  let vi = 0;
  for (let d = 1.2; d < samples[samples.length - 1].dist - 1; d += 2.4) {
    let s = samples[0];
    for (const p of samples) { if (p.dist <= d) s = p; else break; }
    const px = -s.tz, pz = s.tx;
    const hx = s.tx * 0.55, hz = s.tz * 0.55; /* half length along the road */
    const hw = 0.07; /* half width */
    const corners = [
      [s.x - hx + px * -hw, s.z - hz + pz * -hw],
      [s.x - hx + px * hw, s.z - hz + pz * hw],
      [s.x + hx + px * -hw, s.z + hz + pz * -hw],
      [s.x + hx + px * hw, s.z + hz + pz * hw],
    ];
    corners.forEach(([x, z]) => dashPos.push(x, 0.018, z));
    dashIdx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
    vi += 4;
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dashPos), 3));
  dg.setIndex(dashIdx);
  dg.computeVertexNormals();
  const dash = new THREE.Mesh(dg, mat);
  dash.receiveShadow = true;
  state.scene.add(dash);
}

/* One-line HTML chip labels (Fix 3) — the 3D door plaques keep full names. */
const CHIP_LABELS = {
  journey: 'Journey', '3d': '3D', ai: 'AI', coursework: 'Coursework',
  academic: 'Academic', internship: 'Experience', contact: 'Contact',
  resume: 'Resume', github: 'GitHub', brain: 'Brain',
};

/* ---------------- mobile overlays: label chips + more-doors hints ---------------- */
function buildOverlays() {
  const doors = (window.PORTFOLIO && window.PORTFOLIO.DOORS) || FALLBACK_DOORS;
  const box = $('#doorChips');
  if (box) {
    box.innerHTML = '';
    doors.forEach((d) => {
      const el = document.createElement('div');
      el.className = 'door-chip';
      el.dataset.key = d.key;
      el.textContent = CHIP_LABELS[d.key] || d.title.replace(/<br>/g, ' ');
      el.style.display = 'none';
      box.appendChild(el);
      state.chips.push({ key: d.key, el });
    });
  }
  const hl = $('#hintLeft'), hr = $('#hintRight');
  if (hl) hl.addEventListener('click', () => hintPan(-1));
  if (hr) hr.addEventListener('click', () => hintPan(1));
}
/* Tapping a more-doors hint pans the camera to the next cluster and walks
   the stickman to the first door of that cluster. He does NOT enter it:
   that door is suppressed until he is dragged away from it. */
function hintPan(dir) {
  const vis = visibleDoors();
  if (!vis.length) return;
  const idx = dir > 0 ? vis[vis.length - 1] + 1 : vis[0] - 1;
  if (idx < 0 || idx >= state.doors.length) return;
  const d = state.doors[idx];
  const normal = new THREE.Vector3(-Math.sin(d.angle), 0, Math.cos(d.angle));
  const ap = d.pos.clone().addScaledVector(normal, 1.0);
  state.manTarget.set(clamp(ap.x, -7, 7), 0, clamp(ap.z, MAN_Z_MIN, 6));
  /* He walks there on his own (a hint tap is an explicit move order, not
     autonomous wandering) — but never enters: that door stays suppressed
     until he is dragged away from it. */
  state.walking = true;
  state.suppressDoorKey = d.key;
  state.camDir = dir;
  state.panTarget = clamp(d.pos.x - LEAD * dir, CAMX_MIN, CAMX_MAX);
  state.panHold = false;
}
/* Indices of the doors fully in frame right now (by projected door edges). */
function visibleDoors() {
  const vw = window.innerWidth;
  const out = [];
  state.doors.forEach((d, i) => {
    const dirX = -Math.cos(d.angle), dirZ = -Math.sin(d.angle);
    const l = state.screenPos(d.pos.x + dirX * 0.53, 1.0, d.pos.z + dirZ * 0.53);
    const r = state.screenPos(d.pos.x - dirX * 0.53, 1.0, d.pos.z - dirZ * 0.53);
    if (l.behind || r.behind) return;
    if (Math.min(l.x, r.x) >= 2 && Math.max(l.x, r.x) <= vw - 2) out.push(i);
  });
  return out;
}
function updateOverlays() {
  const chipsBox = $('#doorChips');
  const hintL = $('#hintLeft'), hintR = $('#hintRight');
  const pull = $('#pullHint');
  if (!chipsBox) return;
  /* Inside the Coursework room the hall chips/hints mean nothing — the
     room has its own back button and bench plaques. Hide them all. */
  if (state.cwOpen) {
    chipsBox.style.display = 'none';
    if (hintL) hintL.hidden = true;
    if (hintR) hintR.hidden = true;
    if (pull) pull.hidden = true;
    return;
  }
  /* Throttle (Fix 2): chip positions are re-projected only when the
     nearest door changes, the man has moved more than 5 cm, the camera
     has moved more than 1 cm, a camera animation is running, or a
     resize/orientation/room change dirtied them — never every frame.
     The per-frame getBoundingClientRect() calls were the phone flash. */
  const nearestGate = nearestDoor();
  const nearestGateKey = nearestGate ? nearestGate.key : null;
  const manMoved = Math.hypot(state.manPos.x - state._chipManX, state.manPos.z - state._chipManZ);
  const camMoved = Math.abs(state.camX - state._chipCamX);
  if (!state._overlaysDirty && !state.camAnim && state._chipInit &&
      nearestGateKey === state._chipNearest && manMoved < 0.05 && camMoved < 0.01) {
    return;
  }
  state._overlaysDirty = false;
  state._chipInit = true;
  state._chipNearest = nearestGateKey;
  state._chipManX = state.manPos.x; state._chipManZ = state.manPos.z;
  state._chipCamX = state.camX;
  const vw = window.innerWidth, vh = window.innerHeight;
  /* Label chips: portrait only, repositioned every frame the camera moves,
     hidden when the door leaves the frame. */
  if (state.isPortrait && state.ready) {
    chipsBox.style.display = 'block';
    const shown = [];
    state.doors.forEach((d, i) => {
      const chip = state.chips[i];
      if (!chip) return;
      const sp = state.screenPos(d.plaquePos.x, d.plaquePos.y, d.plaquePos.z);
      if (sp.behind || sp.x < 0 || sp.x > vw || sp.y < 0 || sp.y > vh) {
        chip.el.style.display = 'none';
        return;
      }
      chip.el.style.display = 'block';
      chip.el.style.left = sp.x + 'px';
      chip.el.style.top = sp.y + 'px';
      shown.push({ key: d.key, el: chip.el, x: sp.x });
    });
    /* Overlap check, loud: warn when adjacent chips clear by < 4 px.
       Door 06's two-line chip is relaxed (D-10): ~5 px/side overhang
       allowed, so its pairs only fail on actual overlap.
       Use visual bounds: getBoundingClientRect accounts for the
       translate(-50%,-50%) centring; offsetLeft/offsetWidth do not. */
    let overlap = false;
    for (let i = 0; i + 1 < shown.length; i++) {
      const a = shown[i], b = shown[i + 1];
      const aR = a.el.getBoundingClientRect();
      const bR = b.el.getBoundingClientRect();
      const clearance = bR.left - aR.right;
      const involves06 = a.key === 'internship' || b.key === 'internship';
      const limit = involves06 ? 0 : 4;
      if (clearance < limit) {
        overlap = true;
        console.warn('[hall3d] CHIP OVERLAP: "' + a.key + '" and "' + b.key +
          '" clear by ' + clearance.toFixed(1) + ' px (limit ' + limit + ' px)');
      }
    }
    state.chipOverlap = overlap;
    /* More-doors hints: live counts of doors not fully in frame in each
       direction; hidden when none remain that way. */
    const vis = visibleDoors();
    if (vis.length && hintL && hintR) {
      const leftN = vis[0], rightN = state.doors.length - 1 - vis[vis.length - 1];
      if (leftN > 0) {
        hintL.hidden = false;
        hintL.textContent = '‹ ' + leftN + ' more door' + (leftN === 1 ? '' : 's');
      } else hintL.hidden = true;
      if (rightN > 0) {
        hintR.hidden = false;
        hintR.textContent = rightN + ' more door' + (rightN === 1 ? '' : 's') + ' ›';
      } else hintR.hidden = true;
    } else {
      if (hintL) hintL.hidden = true;
      if (hintR) hintR.hidden = true;
    }
  } else {
    chipsBox.style.display = 'none';
    if (hintL) hintL.hidden = true;
    if (hintR) hintR.hidden = true;
  }
  /* PULL hint: shown beside the chain whenever the bulb is in frame
     (desktop always; mobile only in the right portion of the pan),
     always fully inside the viewport. */
  if (pull && state.ready) {
    const sp = state.screenPos(CHAIN_HIT.x, 3.9, CHAIN_HIT.z);
    if (!sp.behind && sp.x > 0 && sp.x < vw && sp.y > 0 && sp.y < vh) {
      pull.hidden = false;
      pull.style.left = clamp(sp.x + 34, 8, vw - 60) + 'px';
      pull.style.top = clamp(sp.y - 6, 8, vh - 20) + 'px';
    } else {
      pull.hidden = true;
    }
  }
}

/* ---------------- camera framing ---------------- */
function followCamX() {
  return clamp(state.manPos.x - LEAD * state.camDir, CAMX_MIN, CAMX_MAX);
}
function applyMobileCamera() {
  const cam = state.camera;
  cam.position.set(state.camX, MOB_Y, MOB_Z);
  state.camLook = new THREE.Vector3(state.camX, MOB_LOOK_Y, MOB_LOOK_Z);
  cam.lookAt(state.camLook);
}
/* Camera distance clamp (Phase 1, priority 7) — owned by the
   CameraManager (js/managers/camera-manager.js). This is only the
   hall's call: the rule (3.8 m minimum, horizontal dolly, look tilt)
   lives in the manager, so every room reuses the same clamp. */
const CAM_MIN_DIST = 3.8;
function enforceCameraDistance() {
  if (!state.managers || !state.man) return;
  state.managers.camera.enforceMinDistance(state.camera, state.camLook, state.manPos);
}
/* Frame-keep (Phase 1, D-02a) — owned by the CameraManager. Same
   call pattern: the rule lives in the manager, the hall calls it. */
function keepManInFrame() {
  if (!state.managers || !state.man || !state.camera || !state.camLook) return;
  state.managers.camera.keepManInFrame(state.camera, state.camLook, state.manPos);
}
function layoutCamera(initial) {
  const w = window.innerWidth, h = window.innerHeight;
  const portrait = h > w * 1.05;
  state.isPortrait = portrait;
  state._overlaysDirty = true; /* projections change on resize/orientation */
  const cam = state.camera;
  cam.aspect = w / h;
  cam.fov = state.cwOpen ? (portrait ? ROOM_FOV_MOB : ROOM_FOV_DESK) : (portrait ? MOB_FOV : DESK_FOV);
  cam.updateProjectionMatrix();
  state.renderer.setSize(w, h);
  if (initial || (!state.opening && !state.camAnim && !state.worldOpen && !state.lastRoomKey)) {
    if (portrait) {
      if (!state.panHold) state.camX = followCamX();
      applyMobileCamera();
    } else if (initial) {
      cam.position.copy(CAM_HOME);
      state.camLook = new THREE.Vector3().copy(CAM_LOOK);
      cam.lookAt(state.camLook);
    }
    /* Non-initial desktop: the tick follow owns the camera — do not snap
       it back to CAM_HOME on resize (Fix 2). */
  }
}

/* Coursework room FOV: widen on entry, restore the hall FOV on exit.
   layoutCamera() is room-aware too, so a resize/orientation change
   inside the room keeps the room FOV. */
function applyRoomFov() {
  const cam = state.camera;
  cam.fov = state.isPortrait ? ROOM_FOV_MOB : ROOM_FOV_DESK;
  cam.updateProjectionMatrix();
}
function restoreHallFov() {
  const cam = state.camera;
  cam.fov = state.isPortrait ? MOB_FOV : DESK_FOV;
  cam.updateProjectionMatrix();
}

/* ---------------- interaction: drag the man, pull the chain ---------------- */
/* No gyroscope (Fix 2): no deviceorientation handling anywhere — the lamp
   never reads the gyroscope. It hangs still and only swings briefly when
   the chain is pulled (toggleLight's kick into the pendulum spring). */

function toggleLight() {
  state.lightsOn = !state.lightsOn;
  if (state.lampLight) state.lampLight.intensity = state.lightsOn ? 20 : 0;
  if (state.filament) state.filament.emissiveIntensity = state.lightsOn ? 3.2 : 0.05;
  if (state.bulbGlow) state.bulbGlow.visible = state.lightsOn;
  if (state.hemi) state.hemi.intensity = state.lightsOn ? 1.15 : 0.45;
  state.tiltVelX = (state.tiltVelX || 0) + (Math.random() > 0.5 ? 1 : -1) * 0.05;
}

function bindInteraction() {
  const el = state.renderer.domElement;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  state.dragOff = new THREE.Vector3();

  const manHit = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false }));
  manHit.name = 'ManHit';
  state.scene.add(manHit);
  state.manHit = manHit;
  const chainHit = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false }));
  chainHit.name = 'ChainHit';
  chainHit.position.copy(CHAIN_HIT);
  state.scene.add(chainHit);
  state.chainHit = chainHit;

  function setNDC(e) {
    const r = el.getBoundingClientRect();
    ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }
  function floorPoint(e) {
    setNDC(e);
    ray.setFromCamera(ndc, state.camera);
    return ray.ray.intersectPlane(floorPlane, hitPoint) ? hitPoint : null;
  }

  /* Point the man at a floor position and have him walk there on his own
     (Fix 2). If the pointer is near a door on screen, walk to that door's
     approach point (just in front of it) instead of the raw floor point:
     the floor raycast of a door's screen position lands behind the wall
     and can sit closer to a neighbouring door than to the door the
     visitor aimed at (doors are only ~1.44 apart), so dragging to the
     3D door used to open the Journey door instead. Snap to the nearest
     door within range. useDragOff keeps the man's grab offset while he
     is dragged himself; a floor click/drag uses the raw point. */
  function setWalkTarget(e, useDragOff) {
    const p = floorPoint(e);
    if (!p) return;
    if (state.cwOpen) {
      /* Inside the Coursework room: no door snap (the hall doors are
         behind the wall) — clamp the target to the room floor, in
         room-local coords, and walk there. */
      const tx = p.x + (useDragOff ? state.dragOff.x : 0);
      const tz = p.z + (useDragOff ? state.dragOff.z : 0);
      const local = state.cwRoom.group.worldToLocal(new THREE.Vector3(tx, 0, tz));
      local.x = clamp(local.x, -3.1, 3.1);
      local.z = clamp(local.z, 0.2, 4.95);
      /* A walk target on the exit runner (marked EXIT, centre aisle) or
         in the front band is a walk out of the door: steer it to the
         doorway itself (centre, just inside the runner), the way the
         hall snaps a click near a door to that door's approach point.
         The runner is the only floor a click can reach toward the door
         — the doorway itself sits behind the entry camera, so without
         this snap a click at the bottom of the screen would stop him
         mid-room, short of the exit zone. */
      if (local.z < 1.2 || (Math.abs(local.x) < 1.3 && local.z < 3.4)) {
        local.x = clamp(local.x, -0.65, 0.65); local.z = 0.2;
      }
      const wpt = state.cwRoom.group.localToWorld(local);
      state.manTarget.set(wpt.x, 0, wpt.z);
      state.walking = true;
      unlockCheck();
      return;
    }
    const rect = state.renderer.domElement.getBoundingClientRect();
    const snapR = Math.max(30, rect.width * 0.06);
    let snapDoor = null, snapD = snapR;
    for (const d of state.doors) {
      const sp = state.screenPos(d.pos.x, 1.2, d.pos.z);
      if (sp.behind) continue;
      const dd = Math.hypot(sp.x - e.clientX, sp.y - e.clientY);
      if (dd < snapD) { snapD = dd; snapDoor = d; }
    }
    if (snapDoor) {
      const n = new THREE.Vector3(-Math.sin(snapDoor.angle), 0, Math.cos(snapDoor.angle));
      const ap = snapDoor.pos.clone().addScaledVector(n, 1.0);
      state.manTarget.set(clamp(ap.x, -7, 7), 0, clamp(ap.z, MAN_Z_MIN, 6));
    } else {
      const ox = useDragOff ? state.dragOff.x : 0;
      const oz = useDragOff ? state.dragOff.z : 0;
      state.manTarget.set(
        clamp(p.x + ox, -7, 7), 0,
        clamp(p.z + oz, MAN_Z_MIN, 6));
    }
    state.walking = true;
    unlockCheck();
  }

  /* Pointer down inside the Coursework room: a tap on a workstation
     opens its bench card; a tap on the man drags him; anything else on
     the floor walks him there. The hall's chain and door logic never
     run in here. */
  function cwPointerDown(e) {
    if (state.cwPanelOpen) return;
    state.panHold = false;
    state.panTarget = null;
    state.walking = false;
    setNDC(e);
    ray.setFromCamera(ndc, state.camera);
    const hits = ray.intersectObjects(state.cwBenchHitMeshes, false);
    if (hits.length) {
      /* Object use goes through the InteractionManager: one panel
         open at a time, close always works, state is explicit. */
      if (state.managers) state.managers.interaction.select('bench:' + hits[0].object.userData.benchKey);
      else openCWPanel(hits[0].object.userData.benchKey);
      return;
    }
    manHit.position.copy(state.manPos); manHit.position.y = 0.8;
    if (ray.intersectObject(manHit, false).length ||
        ray.intersectObject(state.man, true).length) {
      state.manDragging = true;
      el.setPointerCapture(e.pointerId);
      const p = floorPoint(e);
      if (p) state.dragOff.set(state.manPos.x - p.x, 0, state.manPos.z - p.z);
      return;
    }
    el.setPointerCapture(e.pointerId);
    state.floorDrag = true;
    setWalkTarget(e, false);
  }

  el.addEventListener('pointerdown', (e) => {
    if (state.opening || state.worldOpen) return;
    /* Coursework room: bench taps, man drags and floor walks are all
       handled by cwPointerDown — the hall door logic below never runs. */
    if (state.cwOpen) { cwPointerDown(e); return; }
    if (state.lastRoomKey) return;
    state.panHold = false;
    state.panTarget = null;
    state.walking = false;
    setNDC(e);
    ray.setFromCamera(ndc, state.camera);
    if (ray.intersectObject(chainHit, false).length) {
      state.chainDrag = { startY: e.clientY, pulled: false };
      el.setPointerCapture(e.pointerId);
      return;
    }
    manHit.position.copy(state.manPos); manHit.position.y = 0.8;
    if (ray.intersectObject(manHit, false).length ||
        ray.intersectObject(state.man, true).length) {
      state.manDragging = true;
      el.setPointerCapture(e.pointerId);
      const p = floorPoint(e);
      if (p) state.dragOff.set(state.manPos.x - p.x, 0, state.manPos.z - p.z);
      return;
    }
    /* Click / tap on the floor (Fix 2): he walks there on his own.
       A drag on the floor keeps retargeting him (pointermove below). */
    el.setPointerCapture(e.pointerId);
    state.floorDrag = true;
    setWalkTarget(e, false);
  });

  el.addEventListener('pointermove', (e) => {
    if (state.chainDrag) {
      const dy = clamp(e.clientY - state.chainDrag.startY, 0, 52);
      if (dy > 34) state.chainDrag.pulled = true;
      const k = (dy / 52) * 0.3;
      state.chainMeshes.forEach((m, i) => { m.position.y = state.chainBaseY[i] - k; });
      return;
    }
    if (state.manDragging) { setWalkTarget(e, true); return; }
    if (state.floorDrag) setWalkTarget(e, false);
    /* Cursor-man, hall slice (Phase 1, priority 2; Phase 3: the
       predicate is the InputManager's — one input model, and no
       input bypasses collision: this only ever sets a walk target,
       the tick resolves it). On a mouse, moving the pointer moves
       the man — no click, no drag, no double-click. The floor
       projection is the walk target (door snap + collision apply
       exactly as for a floor click), so he follows the cursor
       across the hall and to a door, where the dwell opens it.
       Touch never takes this branch: it is gated on pointerType
       'mouse' with no button held, so touch-drag keeps working
       through manDragging / floorDrag above. While any WASD / arrow
       key is held the keys own the target, so mouse and keyboard
       never fight. Disabled while a door, a room or the world owns
       the screen, and while a bench card is open. */
    const im = state.managers ? state.managers.input : null;
    const followOK = im ? im.mouseFollowAllowed(e, {
      opening: !!state.opening, worldOpen: state.worldOpen,
      panelOpen: state.cwPanelOpen, roomOpen: !!state.lastRoomKey,
      inRoomWithFollow: state.cwOpen, keys: state.keys,
    }) : (e.pointerType === 'mouse' && e.buttons === 0 && !state.opening &&
      !state.worldOpen && !state.cwPanelOpen && (!state.lastRoomKey || state.cwOpen) &&
      !(state.keys && Object.values(state.keys).some(Boolean)));
    if (followOK) {
      setNDC(e);
      ray.setFromCamera(ndc, state.camera);
      /* Aiming at the pull chain walks him to the bulb's floor point
         (2.7, -0.5) — the bulb is reachable by mouse-follow. */
      if (!state.cwOpen && state.chainHit &&
          ray.intersectObject(state.chainHit, false).length) {
        state.manTarget.set(2.7, 0, -0.5);
        state.walking = true;
        unlockCheck();
      } else {
        setWalkTarget(e, false);
      }
    }
    /* Bench hover (InteractionManager): highlight the workstation
       under the pointer while inside the room. Hover never opens
       anything — only a tap does. */
    if (state.cwOpen && !state.manDragging && !state.floorDrag &&
        !state.chainDrag && !state.cwPanelOpen && e.pointerType === 'mouse') {
      setNDC(e);
      ray.setFromCamera(ndc, state.camera);
      const hits = ray.intersectObjects(state.cwBenchHitMeshes, false);
      if (state.managers) {
        const id = hits.length ? 'bench:' + hits[0].object.userData.benchKey : null;
        if (id) state.managers.interaction.hover(id);
        else if (state.managers.interaction.hoveredId) state.managers.interaction.unhover(state.managers.interaction.hoveredId);
      }
    }
    /* Do NOT check doors mid-drag: dragging the man past a door to reach
       its neighbour must not open the door he passes (the doors are only
       ~1.44 apart and the trigger radius is 1.2). A door opens on drop
       (endDrag -> checkDoors(true)) or once he arrives and dwells
       (tick -> checkDoors(false) when not dragging). */
  });

  function endDrag() {
    if (state.chainDrag) {
      const pulled = state.chainDrag.pulled;
      state.chainDrag = null;
      if (pulled) toggleLight();
      return;
    }
    if (state.floorDrag) {
      /* He keeps walking to the last target on his own (tick's walking
         branch stops him on arrival, then the dwell opens the door). */
      state.floorDrag = false;
      return;
    }
    if (!state.manDragging) return;
    state.manDragging = false;
    checkDoors(true);
  }
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);

  const backBtn = $('#world3dBack');
  if (backBtn) backBtn.addEventListener('click', () => {
    if (!state.worldOpen) return;
    const d = state.doors.find((x) => x.key === '3d');
    if (d) returnToHall(d, true);
  });

  /* Keyboard walk (Fix 2): WASD / arrow keys move the man; the camera
     follows behind him (tick's desktop follow / mobile follow). Ignored
     while a room, the world, or a door animation owns the screen — so
     the resume game's own arrow keys keep working untouched inside its
     room, and the terminal input is never stolen. */
  state.keys = {};
  const HALL_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'];
  function hallKeysLive() {
    /* Inside the Coursework room the same keys walk the man around the
       room (tick's room branch) — unless a bench card is open. */
    if (state.cwOpen) return !state.cwPanelOpen;
    if (state.opening || state.worldOpen || state.lastRoomKey) return false;
    if (window.PORTFOLIO && window.PORTFOLIO.isRoomOpen && window.PORTFOLIO.isRoomOpen()) return false;
    return true;
  }
  window.addEventListener('keydown', (e) => {
    if (!HALL_KEYS.includes(e.key)) return;
    if (!hallKeysLive()) return;
    state.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = true;
    e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    if (!HALL_KEYS.includes(e.key)) return;
    state.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false;
  });
  /* Escape closes an open bench card inside the Coursework room. (The
     hall's own Escape handler in app.js closes .room panels; it is a
     no-op while the 3D room is open.) */
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.cwPanelOpen) { closeCWPanel(); e.preventDefault(); }
  });
  /* Keyboard door-select (InputManager, D-16): digits 1–9/0 walk him
     to that door's approach point; Tab cycles a focused door (only
     when focus is on the page/canvas, so Tab still navigates links
     and buttons normally); Enter walks to the focused door. Never
     while typing, never while a door/room/world owns the screen. */
  window.addEventListener('keydown', (e) => {
    const input = state.managers ? state.managers.input : null;
    if (!input || input.isTypingTarget(e)) return;
    if (!hallKeysLive()) return;
    const idx = input.doorIndexForDigit(e.key);
    if (idx >= 0 && idx < state.doors.length) {
      walkToDoorApproach(state.doors[idx]);
      input.clearFocus();
      highlightFocusedDoor(-1);
      e.preventDefault();
      return;
    }
    if (e.key === 'Tab' && (e.target === document.body || e.target === el)) {
      const i = input.cycleFocus(1, state.doors.length);
      highlightFocusedDoor(i);
      e.preventDefault();
      return;
    }
    if (e.key === 'Enter' && input.focusedDoorIndex >= 0 &&
        input.focusedDoorIndex < state.doors.length) {
      walkToDoorApproach(state.doors[input.focusedDoorIndex]);
      input.clearFocus();
      highlightFocusedDoor(-1);
      e.preventDefault();
    }
  });
}

/* Keyboard door-select (InputManager, D-16): the focused door's name
   shows in #doorFocus over its plaque until Enter walks him there
   or the focus clears. */
function highlightFocusedDoor(i) {
  const el = $('#doorFocus');
  if (!el) return;
  if (i < 0 || i >= state.doors.length || !state.screenPos) { el.hidden = true; return; }
  const d = state.doors[i];
  const doors = (window.PORTFOLIO && window.PORTFOLIO.DOORS) || FALLBACK_DOORS;
  const sp = state.screenPos(d.plaquePos.x, d.plaquePos.y, d.plaquePos.z);
  if (sp.behind) { el.hidden = true; return; }
  el.textContent = (doors[i] ? doors[i].title : d.key).replace(/<br>/g, ' ');
  el.hidden = false;
  el.style.left = clamp(sp.x, 60, window.innerWidth - 60) + 'px';
  el.style.top = clamp(sp.y, 40, window.innerHeight - 40) + 'px';
}

/* ---------------- doors: proximity, swing, camera, entry ---------------- */
/* Walk him to a door's approach point (1.0 m in front of the leaf):
   the shared target for the keyboard door-select — one definition,
   from RoomManager, so the approach point can never disagree with
   the visible door. */
function walkToDoorApproach(d) {
  const ap = RoomManager.approachPoint({ x: d.pos.x, z: d.pos.z }, d.angle, 1.0);
  state.manTarget.set(clamp(ap.x, -7, 7), 0, clamp(ap.z, MAN_Z_MIN, 6));
  state.walking = true;
  unlockCheck();
}
function nearestDoor() {
  let best = null, bestD = 1.2;
  for (const d of state.doors) {
    const dist = Math.hypot(state.manPos.x - d.pos.x, state.manPos.z - d.pos.z);
    if (dist < bestD) { bestD = dist; best = d; }
  }
  return best;
}
function checkDoors(dropped) {
  if (state.opening || state.worldOpen || state.lastRoomKey) return;
  const d = nearestDoor();
  if (!d || d.key === state.lockedKey || d.key === state.suppressDoorKey) {
    state.dwellKey = null;
    return;
  }
  if (state.dwellKey !== d.key) {
    state.dwellKey = d.key; state.dwellSince = performance.now(); return;
  }
  if (performance.now() - state.dwellSince > 220 || dropped) {
    state.dwellKey = null;
    openDoor(d);
  }
}
function unlockCheck() {
  if (!state.lockedKey) return;
  if (Math.hypot(state.manPos.x - state.lockedPos.x,
                 state.manPos.z - state.lockedPos.z) > 2.2) state.lockedKey = null;
}
function suppressCheck() {
  if (!state.suppressDoorKey) return;
  const d = state.doors.find((x) => x.key === state.suppressDoorKey);
  if (!d) { state.suppressDoorKey = null; return; }
  if (Math.hypot(state.manPos.x - d.pos.x, state.manPos.z - d.pos.z) > 2.2) {
    state.suppressDoorKey = null;
  }
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function animateCamera(toPos, toLook, dur, onDone) {
  /* Reduced motion (InputManager, D-16): the flight becomes instant,
     but the onDone chain still runs — the entry still completes. */
  if (state.managers) dur = state.managers.input.transitionDuration(dur);
  state.camAnim = {
    fromPos: state.camera.position.clone(), toPos: toPos.clone(),
    fromLook: state.camLook.clone(), toLook: toLook.clone(),
    t: 0, dur, onDone,
  };
}
function animateLeaf(pivot, to, dur, onDone) {
  if (!pivot) { if (onDone) onDone(); return; }
  /* Reduced motion (InputManager, D-16): the swing becomes instant,
     but the onDone bookkeeping (door state) still runs. */
  if (state.managers) dur = state.managers.input.transitionDuration(dur);
  /* A superseded leaf animation still runs its onDone bookkeeping:
     the old transition's state exit (e.g. leaf fully open) counts
     before the new swing starts, so the DoorController can never be
     left in the state of an animation that will never finish. */
  if (state.leafAnim && state.leafAnim.onDone) {
    const prev = state.leafAnim.onDone;
    state.leafAnim = null;
    prev();
  }
  state.leafAnim = { pivot, from: pivot.rotation.y, to, t: 0, dur, onDone };
}

function openDoor(d) {
  if (state.opening || state.worldOpen || state.lastRoomKey) return;
  /* Door state is the DoorController's: a second open while one is
     in flight is refused (BLOCKED), never stacked. */
  if (state.managers && !state.managers.doors.requestOpen(d.key)) return;
  state.opening = { key: d.key };
  if (state.managers) {
    state.managers.camera.setView('door-approach');
    state.managers.input.clearFocus();
    highlightFocusedDoor(-1);
  }
  const is3d = d.key === '3d';
  const normal = new THREE.Vector3(-Math.sin(d.angle), 0, Math.cos(d.angle));
  const inFront = d.pos.clone().addScaledVector(normal, 2.6); inFront.y = 1.6;
  const doorCentre = d.pos.clone(); doorCentre.y = 1.25;
  animateLeaf(d.pivot, is3d ? 1.9 : 1.5, 0.7, () => {
    if (state.managers) state.managers.doors.markLeafOpen();
  });
  /* The camera flies to the door; the MAN walks through it. The
     entry completes when he is past the wall plane (beginPassage /
     completePassage below) — not when the camera arrives. */
  animateCamera(inFront, doorCentre, 0.9, () => beginPassage(d));
}

/* Doorway passage, live, with collision ON (Phase 3 — closes the
   Phase 1 gap). The sequence the spec requires: approach (already
   done — he is standing at the approach point), WAIT until the leaf
   is open (the passage only starts after markLeafOpen; if the leaf
   never opened, the entry aborts and he stays in the hall), then
   PHYSICALLY TRAVEL through the opening: his walk target is set
   past the doorway and the tick walks him there with the hall
   CollisionWorld active — the open leaf's segment is inactive and
   the arc gap is the only opening, so he can only pass through the
   doorway itself, never the wall beside it. The camera flight runs
   in parallel; the room takes over when he crosses the wall plane
   (radius 10.05), which the tick checks every frame. */
function beginPassage(d) {
  if (state.managers && !state.managers.doors.beginPassage(performance.now())) {
    /* The leaf never opened (interrupted): abort the entry, stay in
       the hall, door back to CLOSED. No frozen state. */
    state.opening = null;
    if (state.managers) state.managers.doors.forceReset();
    animateLeaf(d.pivot, 0, 0.6);
    return;
  }
  if (state.managers) state.managers.camera.setView('door-transition');
  const normal = new THREE.Vector3(-Math.sin(d.angle), 0, Math.cos(d.angle));
  let inside, kind;
  if (d.key === '3d') {
    kind = 'world';
    inside = d.pos.clone().addScaledVector(normal, -1.4); inside.y = 0;
    const beyond = d.pos.clone().addScaledVector(normal, -1.4); beyond.y = 1.6;
    const farLook = d.pos.clone().addScaledVector(normal, -6); farLook.y = 1.2;
    animateCamera(beyond, farLook, 0.8);
  } else if (d.key === 'coursework') {
    kind = 'coursework';
    /* The room builds lazily on first entry. If it fails to build,
       the entry aborts: the AssetManager shows a message + retry,
       the leaf closes, and the man stays in the hall, walkable —
       never a black screen, never a frozen character. */
    try {
      if (!state.cwRoom) {
        const g = buildCourseworkRoom();
        if (state.managers) state.managers.world.registerRoom('coursework', g);
        state.cwRoom.group.updateMatrixWorld(true);
      }
    } catch (e) {
      console.warn('[hall3d] Coursework room failed to build, aborting entry', e);
      state.opening = null;
      state.transit = null;
      if (state.managers) {
        state.managers.doors.forceReset();
        state.managers.assets.showLoadError(
          $('#hallLoading'), $('#loadRetry'),
          'The Coursework room did not load. Try again.',
          () => {
            const hl = $('#hallLoading');
            if (hl) { hl.textContent = ''; hl.style.display = ''; }
          });
      }
      animateLeaf(d.pivot, 0, 0.6);
      return;
    }
    applyRoomFov(); /* widen for the room during the entry flight */
    inside = state.cwRoom.group.localToWorld(new THREE.Vector3(0, 0, 1.4));
    const framing = state.managers ? state.managers.camera.framingFor('coursework', state.isPortrait) : null;
    const camPos = framing
      ? state.cwRoom.group.localToWorld(new THREE.Vector3(framing.entryCam[0], framing.entryCam[1], framing.entryCam[2]))
      : state.cwRoom.group.localToWorld(new THREE.Vector3(0, 2.5, 0.35));
    const camLook = framing
      ? state.cwRoom.group.localToWorld(new THREE.Vector3(framing.entryLook[0], framing.entryLook[1], framing.entryLook[2]))
      : state.cwRoom.group.localToWorld(new THREE.Vector3(0, 1.0, 4.5));
    animateCamera(camPos, camLook, 0.8);
  } else {
    kind = 'panel';
    inside = d.pos.clone().addScaledVector(normal, -0.7); inside.y = 0;
  }
  state.transit = { key: d.key, kind, inside, startedAt: performance.now() };
  state.manTarget.copy(inside);
  state.walking = true;
  unlockCheck();
}

/* The man is past the wall plane: the room takes over. The door
   stays open behind him (DoorController back to OPEN, visitor
   inside) until the return closes it. For panels/worlds he stops
   just past the doorway; for Coursework he keeps walking to the
   inside point under the room's own collision (enterCourseworkRoom
   no longer plants him — there is no teleport in this handover). */
/* Cancel a door opening that never became a passage — the man walked
   away from the approach point during the swing/flight (2.5 m). The
   leaf closes and the door returns to CLOSED instead of being left
   stuck open with no one passing through. beginClose() runs first so
   the superseded swing's onDone (which checks the controller state)
   becomes a no-op rather than starting a passage. */
function cancelOpening(reason) {
  if (!state.opening) return;
  const d = state.doors.find((x) => x.key === state.opening.key);
  const dc = state.managers ? state.managers.doors : null;
  if (dc && (dc.state === 'opening' || dc.state === 'open')) dc.beginClose();
  state.leafAnim = null; /* drop the swing silently: its onDone is
    bookkeeping for a transition that no longer happens */
  if (d) animateLeaf(d.pivot, 0, 0.5, () => { if (dc) dc.markClosed(); });
  state.opening = null;
  unlockCheck();
  console.warn('[hall] Door opening cancelled (' + reason + '): ' + (d ? d.key : '?'));
}

/* Abort a passage that stalled away from the doorway — the man was
   dragged off mid-passage. The leaf closes, the controller resets to
   CLOSED, and he stays where he is instead of being forced into a
   room he walked away from. */
function abortPassage(reason) {
  const t = state.transit;
  if (!t) return;
  const d = state.doors.find((x) => x.key === t.key);
  state.transit = null;
  state.opening = null;
  const dc = state.managers ? state.managers.doors : null;
  if (dc) dc.forceReset();
  state.leafAnim = null;
  if (d) animateLeaf(d.pivot, 0, 0.5);
  state.manTarget.copy(state.manPos);
  state.walking = false;
  unlockCheck();
  console.warn('[hall] Door passage aborted (' + reason + '): ' + t.key);
}

function completePassage() {
  const t = state.transit;
  if (!t) return;
  state.transit = null;
  const d = state.doors.find((x) => x.key === t.key);
  if (!d) { state.opening = null; return; }
  if (state.managers) state.managers.doors.completePassage();
  state.opening = null;
  if (t.kind === 'coursework') {
    enterCourseworkRoom(d);
  } else if (t.kind === 'world') {
    state.manTarget.copy(state.manPos);
    state.walking = false;
    enterWorld(d);
  } else {
    state.manTarget.copy(state.manPos);
    state.walking = false;
    if (window.PORTFOLIO && window.PORTFOLIO.openRoom) {
      if (state.managers) state.managers.rooms.enter(d.key);
      window.PORTFOLIO.openRoom(d.key);
    }
  }
}

function enterWorld(d) {
  state.worldOpen = true;
  /* Headline hall-only (Phase 1, priority 5): the identity block hides
     while the world overlay is up. */
  document.documentElement.classList.add('in-room');
  if (state.managers) {
    state.managers.rooms.enter('3d');
    state.managers.camera.setView('interior');
    /* The drivable world stays an isolated embedded application.
       WorldManager only coordinates it: lazy iframe load, dark veil
       until it paints, 10 s load note. Its own audio pauses itself
       on visibilitychange when the parent hides the overlay. */
    state.managers.world.openDriveWorld({
      frame: $('#world3dFrame'), overlay: $('#world3d'),
      veil: $('#world3dVeil'), note: $('#world3dNote'),
    });
  }
}

function returnToHall(d, fromWorld) {
  if (fromWorld) {
    /* WorldManager closes the embedded world by hiding the overlay —
       which is the drive's own pause trigger (its visibilitychange
       handler pauses engine hum, music and video). No second pause
       path, no scripting into the iframe. */
    if (state.managers) state.managers.world.closeDriveWorld({ overlay: $('#world3d') });
    else {
      const overlay = $('#world3d');
      overlay.classList.remove('open');
      overlay.setAttribute('aria-hidden', 'true');
    }
    state.worldOpen = false;
  }
  /* Headline hall-only: back in the hall, the identity block returns. */
  document.documentElement.classList.remove('in-room');
  /* RoomManager owns the active room: exactly one exit clears it,
     and a stale exit can never clear a newer entry. */
  if (state.managers) state.managers.rooms.exit(d.key);
  else state.lastRoomKey = null;
  if (state.managers) state.managers.camera.setView('return-to-hall');
  /* Return-to-hall placement (RoomManager): the same door he
     entered, 1.8 m in front of it — never another door. */
  const spot = RoomManager.returnPlacement({ x: d.pos.x, z: d.pos.z }, d.angle, 1.8);
  state.manPos.set(spot.x, 0, spot.z);
  state.manTarget.set(spot.x, 0, spot.z);
  state.lockedKey = d.key;
  state.lockedPos.copy(state.manPos);
  if (state.managers) state.managers.doors.beginClose();
  animateLeaf(d.pivot, 0, 0.6, () => {
    if (state.managers) state.managers.doors.markClosed();
  });
  if (state.isPortrait) {
    /* Mobile "home" is the follow position for the stickman's current spot
       (he is at the door he just left) — the camera does NOT reset to the
       left end of the hall. */
    const cx = clamp(spot.x - LEAD * state.camDir, CAMX_MIN, CAMX_MAX);
    state.camX = cx;
    animateCamera(new THREE.Vector3(cx, MOB_Y, MOB_Z),
      new THREE.Vector3(cx, MOB_LOOK_Y, MOB_LOOK_Z), 0.9, () => {
        if (state.managers) state.managers.camera.setView('hall');
      });
  } else {
    animateCamera(CAM_HOME, CAM_LOOK, 0.9, () => {
      if (state.managers) state.managers.camera.setView('hall');
    });
  }
}

/* ---------------- Coursework 3D room (Step 4) ---------------- */
/* A real room behind the Coursework door, built from Three.js primitives
   plus the already-loaded PBR texture sets — no new binary assets. The
   room group sits at the door, rotated so local +z points away from the
   hall, into the room. Room-local coords: x ±3.75, z 0 (doorway) to 5.5
   (back wall), floor y 0, ceiling y 3.4. There is deliberately NO front
   wall: the hall's own curved wall (DoubleSide) closes the room on that
   side, and a flat front wall would jut through the curved hall wall.
   Two jamb boxes + a lintel mask the seam around the doorway. */

const CW = { w: 7.5, d: 5.5, h: 3.4, doorW: 1.3, doorH: 2.3 };

/* SQL bench data: the 5 Fall 2026 rows with a grade starting 'A', in the
   panel's order (A+ first, then A, then A−; JSON order inside a grade).
   These fallback values are exactly the data/grades.json values; they are
   used only until the runtime fetch resolves, and refreshCWSQL() redraws
   the screen from the fetched JSON the moment it lands. */
const CW_SQL_FALLBACK = [
  { code: 'COMM 2000', grade: 'A+' },
  { code: 'COMP 1234', grade: 'A' },
  { code: 'MATH 1162', grade: 'A' },
  { code: 'COMP 1238', grade: 'A' },
  { code: 'COMP 1151', grade: 'A−' },
];
function cwSQLRows() {
  const g = state.cwGrades;
  if (!g || !g.fall2026 || !Array.isArray(g.fall2026.courses)) return CW_SQL_FALLBACK;
  const rank = { 'A+': 0, 'A': 1, 'A−': 2 };
  return g.fall2026.courses
    .filter((c) => typeof c.grade === 'string' && c.grade.charAt(0) === 'A')
    .map((c) => ({ code: c.code, grade: c.grade }))
    .sort((a, b) => (rank[a.grade] === undefined ? 9 : rank[a.grade]) -
                    (rank[b.grade] === undefined ? 9 : rank[b.grade]));
}

/* ---- bench screen canvases (1024 x 640, one per workstation) ---- */
function cwMakeCanvas() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 640;
  return c;
}
function cwScreenTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function drawCWNetScreen(g, W, H) {
  g.fillStyle = '#101a12'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#9be9a8'; g.font = '700 40px ui-monospace, monospace';
  g.fillText('NETWORKS — mini topology', W / 2, 52);
  /* Same nodes and links as the panel's inline SVG topology. */
  g.strokeStyle = '#9be9a8'; g.lineWidth = 3;
  g.beginPath();
  g.moveTo(512, 152); g.lineTo(512, 208);   /* Internet -> Router */
  g.moveTo(512, 264); g.lineTo(160, 348);   /* Router -> PC 1 */
  g.moveTo(512, 264); g.lineTo(512, 348);   /* Router -> PC 2 */
  g.moveTo(512, 264); g.lineTo(864, 348);   /* Router -> Switch */
  g.moveTo(864, 404); g.lineTo(864, 448);   /* Switch -> Printer */
  g.stroke();
  const box = (x, y, w, h, label) => {
    g.fillStyle = '#2c4632'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#9be9a8'; g.lineWidth = 3; g.strokeRect(x, y, w, h);
    g.fillStyle = '#f4f1e8'; g.font = '700 30px ui-monospace, monospace';
    g.fillText(label, x + w / 2, y + h / 2 + 2);
  };
  box(412, 96, 200, 56, 'Internet');
  box(412, 208, 200, 56, 'Router');
  box(70, 348, 180, 56, 'PC 1');
  box(422, 348, 180, 56, 'PC 2');
  box(774, 348, 180, 56, 'Switch');
  box(774, 448, 180, 56, 'Printer');
  g.fillStyle = '#e6e1d3'; g.font = '400 25px ui-monospace, monospace';
  g.fillText('Router, switch, two workstations and a printer —', W / 2, 556);
  g.fillText("the shape of every small network I've built in the lab.", W / 2, 588);
  g.fillStyle = '#8a8371'; g.font = '400 22px ui-monospace, monospace';
  g.fillText('Diagram only — no live network data behind this bench.', W / 2, 622);
}
function drawCWLinuxScreen(g, W, H) {
  g.fillStyle = '#0d120d'; g.fillRect(0, 0, W, H);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#9be9a8'; g.font = '700 38px ui-monospace, monospace';
  g.fillText('LINUX — try the terminal', 48, 62);
  const PROMPT = 'collin@portfolio:~$ ';
  const mono = (s) => '400 28px ui-monospace, monospace';
  let y = 132;
  const cmdLine = (cmd) => {
    g.font = mono();
    g.fillStyle = '#9be9a8';
    g.fillText(PROMPT, 48, y);
    const pw = g.measureText(PROMPT).width;
    g.fillStyle = '#e6e1d3';
    g.fillText(cmd, 48 + pw, y);
    y += 44;
  };
  const outLine = (text, color) => {
    g.font = mono();
    g.fillStyle = color || '#9be9a8';
    g.fillText(text, 48, y);
    y += 44;
  };
  /* The panel's 4 canned commands, with their exact canned outputs. */
  cmdLine('ls');
  outLine('atlas  calel-ai  hand-filter  portfolio  shop');
  cmdLine('whoami');
  outLine('collin');
  cmdLine('cat skills.txt');
  outLine('HTML  CSS  JavaScript  Python  Power BI');
  outLine('Git  Linux  SQL');
  cmdLine('pwd');
  outLine('/home/collin');
  g.fillStyle = '#8a8371'; g.font = '400 24px ui-monospace, monospace';
  g.fillText('JavaScript simulation with canned commands — not a real shell.', 48, H - 32);
}
function drawCWSqlScreen(g, W, H) {
  g.fillStyle = '#0d120d'; g.fillRect(0, 0, W, H);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#9be9a8'; g.font = '700 38px ui-monospace, monospace';
  g.fillText('COMP 1238 — SQL preview', 48, 62);
  g.fillStyle = '#e6e1d3'; g.font = '400 30px ui-monospace, monospace';
  const q = ['SELECT course, grade', 'FROM fall_2026', "WHERE grade >= 'A'", 'ORDER BY grade;'];
  q.forEach((line, i) => g.fillText(line, 48, 122 + i * 40));
  let y = 122 + 3 * 40 + 40;
  g.fillStyle = '#9be9a8'; g.font = '700 28px ui-monospace, monospace';
  g.fillText('COURSE', 48, y); g.fillText('GRADE', 560, y);
  y += 12;
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(48, y); g.lineTo(W - 48, y); g.stroke();
  y += 42;
  g.font = '400 30px ui-monospace, monospace';
  cwSQLRows().forEach((r) => {
    g.fillStyle = '#e6e1d3'; g.fillText(r.code, 48, y);
    g.fillStyle = '#ffd479'; g.fillText(r.grade, 560, y);
    y += 42;
  });
  g.fillStyle = '#8a8371'; g.font = '400 24px ui-monospace, monospace';
  g.fillText(state.cwGradesReady
    ? 'Rendered live from data/grades.json.'
    : 'Same values as data/grades.json (live file not loaded yet).', 48, H - 32);
}
function drawCWWebScreen(g, W, H) {
  g.fillStyle = '#0d120d'; g.fillRect(0, 0, W, H);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#9be9a8'; g.font = '700 38px ui-monospace, monospace';
  g.fillText('COMP 1234 — live code', 48, 62);
  /* The real app.js layout() lines, verified against current app.js. */
  g.font = '400 27px ui-monospace, monospace';
  let y = 140;
  const line = (text, color) => {
    g.fillStyle = color || '#e6e1d3';
    g.fillText(text, 48, y);
    y += 46;
  };
  line('// app.js — layout()', '#8a8371');
  line('const t = i / 9;                    // 0 → 1 across the hall');
  line('const edge = Math.pow(2 * t - 1, 2); // 0 middle, 1 at the ends');
  line('const scale = 1 - 0.22 * edge;      // middle doors biggest');
  y += 30;
  g.fillStyle = '#9be9a8'; g.font = '400 25px ui-monospace, monospace';
  g.fillText("From this site's own code — app.js layout().", 48, y);
  y += 40;
  g.fillStyle = '#8a8371'; g.font = '400 22px ui-monospace, monospace';
  g.fillText('The dragMan snippet from the old panel is not in the', 48, y);
  y += 32;
  g.fillText('current code, so it is not shown here.', 48, y);
}
function cwLabelTexture(text) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f8f5ee'; g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#b9b2a2'; g.lineWidth = 12; g.strokeRect(16, 16, 992, 224);
  g.fillStyle = '#2a2620'; g.font = '700 108px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, 132);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/* Redraw the SQL bench screen from the fetched JSON (called when the
   runtime fetch resolves — usually long before the first entry). */
function refreshCWSQL() {
  if (!state.cwSQLCanvas) return;
  drawCWSqlScreen(state.cwSQLCanvas.getContext('2d'), 1024, 640);
  if (state.cwSQLTex) state.cwSQLTex.needsUpdate = true;
}

/* One workstation: table, monitor with a live canvas screen, keyboard,
   and a label plaque above. Primitive-built; the screen is the content. */
function buildCWBench(key, label, screenCanvas, endLabel) {
  const bench = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4e2e, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a2f24, roughness: 0.8 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.8), wood);
  top.position.set(0, 0.95, 0);
  top.castShadow = true; top.receiveShadow = true;
  bench.add(top);
  [[-0.85, -0.3], [0.85, -0.3], [-0.85, 0.3], [0.85, 0.3]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), dark);
    leg.position.set(x, 0.475, z);
    leg.castShadow = true;
    bench.add(leg);
  });
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.12), dark);
  stand.position.set(0, 1.15, -0.18);
  bench.add(stand);
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.66, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }));
  screen.position.set(0, 1.5, -0.18);
  screen.castShadow = true;
  bench.add(screen);
  const tex = cwScreenTexture(screenCanvas);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.99, 0.62),
    new THREE.MeshBasicMaterial({ map: tex }));
  face.position.set(0, 1.5, -0.15);
  bench.add(face);
  const kb = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.03, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 }));
  kb.position.set(0, 1.0, 0.12);
  bench.add(kb);
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.375),
    new THREE.MeshStandardMaterial({ map: cwLabelTexture(label), roughness: 0.7 }));
  plaque.position.set(0, 2.08, -0.22);
  bench.add(plaque);
  /* Doorway-facing label on the bench end nearest the door: the side
     benches face the room centre, so from the entry camera their main
     plaques are edge-on. This end plaque faces the doorway, so the
     workstation reads from the entry camera. SQL's doorway-facing end
     is bench-local +x, Web dev's is bench-local -x. */
  if (endLabel) {
    const s = key === 'sql' ? 1 : -1;
    const end = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.2),
      new THREE.MeshStandardMaterial({ map: cwLabelTexture(label), roughness: 0.7 }));
    end.position.set(s * 0.97, 1.35, 0);
    end.rotation.y = s * Math.PI / 2;
    bench.add(end);
  }
  bench.userData.key = key;
  return { group: bench, tex, hitMeshes: [face, screen, top], topMat: wood };
}

/* Exit runner texture (768 x 1024 canvas; the runner is 2.4 m wide (x)
   by 2.9 m long (z), canvas top = the door side). Dark green with a
   lighter border, chevrons pointing toward the door, and EXIT written
   once for each approach side — upright in canvas coords reads from the
   bench side, rotated 180° reads from the doorway — so the word is
   legible whichever way the visitor approaches it. The runner is wide
   on purpose: the in-room camera pans sideways with the man, so the
   bottom-centre of the screen lands up to ~1 m off the room centre —
   a narrow runner would miss the natural exit click. */
function cwExitRunnerTexture() {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#2c4632'; g.fillRect(0, 0, 768, 1024);
  g.strokeStyle = '#7fb08a'; g.lineWidth = 10; g.strokeRect(14, 14, 740, 996);
  g.strokeStyle = '#9be9a8'; g.lineWidth = 16; g.lineJoin = 'round'; g.lineCap = 'round';
  /* Chevrons pointing toward the door (canvas up = door side). */
  [300, 480, 660].forEach((cy) => {
    g.beginPath();
    g.moveTo(244, cy + 52); g.lineTo(384, cy - 52); g.lineTo(524, cy + 52);
    g.stroke();
  });
  /* EXIT, once per approach side. */
  g.fillStyle = '#f4f1e8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 92px system-ui, sans-serif';
  g.fillText('EXIT', 384, 880); /* upright in canvas coords: reads from the bench side */
  g.save();
  g.translate(384, 130); g.rotate(Math.PI);
  g.fillText('EXIT', 0, 0); /* rotated 180°: reads from the doorway */
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function buildCourseworkRoom() {
  const d = state.doors.find((x) => x.key === 'coursework');
  const room = new THREE.Group();
  room.position.copy(d.pos);
  room.rotation.y = Math.PI - d.angle;
  const { plaster, fineWood } = state.texSets;

  const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  applyPBR(floorMat, fineWood, { color: 0x9a7b52, weight: 0.3, repeat: [3, 2], roughness: 0.85 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(CW.w, 0.1, CW.d), floorMat);
  floor.position.set(0, -0.05, CW.d / 2);
  floor.receiveShadow = true;
  room.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  applyPBR(wallMat, plaster, { color: 0xefe8d8, weight: 0.2, repeat: [4, 2], roughness: 0.95 });
  wallMat.side = THREE.DoubleSide;
  const mkWall = (w, h, t, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wallMat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    room.add(m);
    return m;
  };
  mkWall(CW.w, CW.h, 0.15, 0, CW.h / 2, CW.d);            /* back wall */
  mkWall(0.15, CW.h, CW.d, -CW.w / 2, CW.h / 2, CW.d / 2); /* left wall */
  mkWall(0.15, CW.h, CW.d, CW.w / 2, CW.h / 2, CW.d / 2);  /* right wall */
  const ceil = new THREE.Mesh(
    new THREE.BoxGeometry(CW.w, 0.1, CW.d),
    new THREE.MeshStandardMaterial({ color: 0xf8f5ef, roughness: 0.95 }));
  ceil.position.set(0, CW.h + 0.05, CW.d / 2);
  room.add(ceil);
  /* Doorway seam: two jambs + a lintel where the room meets the door
     frame. No full front wall (see the note at the top of this section). */
  const jambMat = new THREE.MeshStandardMaterial({ color: 0xefe9db, roughness: 0.65 });
  [-1, 1].forEach((s) => {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.15, CW.doorH, 0.12), jambMat);
    jamb.position.set(s * (CW.doorW / 2 + 0.075), CW.doorH / 2, 0);
    room.add(jamb);
  });
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(CW.doorW + 0.3, CW.h - CW.doorH, 0.12), jambMat);
  lintel.position.set(0, (CW.doorH + CW.h) / 2, 0);
  room.add(lintel);
  /* Exit runner down the centre aisle — the way back out. A marked,
     clickable exit zone: walk or click/tap onto it and the man walks
     out through the doorway (see the snap in setWalkTarget). It runs
     from the doorway to just short of the side benches, so a click on
     it is reachable from anywhere in the room — the doorway itself
     sits behind the entry camera and cannot be clicked directly. */
  const runner = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.9),
    new THREE.MeshStandardMaterial({ map: cwExitRunnerTexture(), roughness: 0.9 }));
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.012, 1.9);
  runner.receiveShadow = true;
  room.add(runner);
  /* Chalkboard on the back wall, between the two back benches: the
     panel's own title and intro line, nothing invented. */
  const boardC = document.createElement('canvas');
  boardC.width = 1024; boardC.height = 640;
  const bg = boardC.getContext('2d');
  bg.fillStyle = '#22331f'; bg.fillRect(0, 0, 1024, 640);
  bg.strokeStyle = '#8a6f4d'; bg.lineWidth = 10; bg.strokeRect(14, 14, 996, 612);
  bg.fillStyle = '#f4f1e8'; bg.font = '700 92px system-ui, sans-serif';
  bg.textAlign = 'center'; bg.textBaseline = 'middle';
  bg.fillText('THE LAB DESK', 512, 250);
  bg.fillStyle = '#cfc9b8'; bg.font = '400 40px system-ui, sans-serif';
  bg.fillText("A technician's workbench,", 512, 380);
  bg.fillText('not a syllabus list.', 512, 436);
  bg.fillStyle = '#9be9a8'; bg.font = '700 38px ui-monospace, monospace';
  bg.fillText('Networks · Linux · SQL · Web dev', 512, 540);
  const boardTex = new THREE.CanvasTexture(boardC);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 1.06),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.85 }));
  board.position.set(0, 2.0, CW.d - 0.09);
  board.rotation.y = Math.PI;
  room.add(board);
  /* Warm ceiling lights so the benches read from inside. */
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.06, 0.3),
    new THREE.MeshBasicMaterial({ color: 0xfff2d0 }));
  strip.position.set(0, CW.h - 0.05, CW.d / 2);
  room.add(strip);
  const light1 = new THREE.PointLight(0xffe6c0, 18, 10, 2);
  light1.position.set(0, 2.9, 2.8);
  room.add(light1);
  const light2 = new THREE.PointLight(0xffd9a0, 10, 7, 2);
  light2.position.set(0, 2.6, 0.8);
  room.add(light2);

  /* Four workstations, all facing the doorway so their screens and
     plaques read from the entry camera. Networking + Linux on the back
     wall; SQL + Web dev flanking the centre aisle mid-room. The side
     benches used to stand on the side walls facing the room centre —
     from the doorway their screens were edge-on and the benches sat
     outside the frame, so no per-bench label was visible on entry.
     Their doorway-facing end plaques are no longer needed now that
     the main plaques face the camera. */
  const screens = {
    networks: cwMakeCanvas(),
    linux: cwMakeCanvas(),
    sql: cwMakeCanvas(),
    webdev: cwMakeCanvas(),
  };
  drawCWNetScreen(screens.networks.getContext('2d'), 1024, 640);
  drawCWLinuxScreen(screens.linux.getContext('2d'), 1024, 640);
  drawCWSqlScreen(screens.sql.getContext('2d'), 1024, 640);
  drawCWWebScreen(screens.webdev.getContext('2d'), 1024, 640);
  state.cwSQLCanvas = screens.sql;
  const place = (key, label, x, z, rotY, endLabel) => {
    const b = buildCWBench(key, label, screens[key], endLabel);
    b.group.position.set(x, 0, z);
    b.group.rotation.y = rotY;
    room.add(b.group);
    b.hitMeshes.forEach((m) => { m.userData.benchKey = key; });
    state.cwBenches.push({ key, hitMeshes: b.hitMeshes });
    state.cwBenchHitMeshes.push(...b.hitMeshes);
    if (key === 'sql') state.cwSQLTex = b.tex;
    /* InteractionManager owns the workstation: hover highlights the
       bench top (warm emissive), tap selects it and opens its panel.
       The panel content stays the room's own copy (openCWPanel). */
    if (state.managers) state.managers.interaction.register('bench:' + key, {
      onUse: () => openCWPanel(key),
      onHover: () => { if (b.topMat) b.topMat.emissive.setHex(0x2a1f0d); },
      onUnhover: () => { if (b.topMat) b.topMat.emissive.setHex(0x000000); },
    });
  };
  place('networks', 'NETWORKING', -2.2, 4.9, Math.PI);
  place('linux', 'LINUX', 2.2, 4.9, Math.PI);
  place('sql', 'SQL', -2.4, 3.8, Math.PI, false);
  place('webdev', 'WEB DEV', 2.4, 3.8, Math.PI, false);

  state.scene.add(room);
  state.cwRoom = { group: room, door: d };
  room.updateMatrixWorld(true);
  buildCourseworkCollision(); /* room walls + benches, world coords */
  return room;
}

/* Entry: the passage has brought the visitor through the doorway
   (collision on, no teleport). He keeps walking to the inside
   point under the room's own collision; the camera is already
   flying to the entry framing. PORTFOLIO.openRoom is never called
   for this door — the .room panel stays only as the no-WebGL
   fallback. */
function enterCourseworkRoom(d) {
  state.cwOpen = true;
  state.cwEntered = true;
  /* Headline hall-only (Phase 1, priority 5): the identity block hides
     inside the room. */
  document.documentElement.classList.add('in-room');
  if (state.managers) {
    state.managers.rooms.enter('coursework');
    state.managers.camera.setView(state.isPortrait ? 'mobile-interior' : 'interior');
  }
  applyRoomFov(); /* belt and braces — also set at flight start */
  state.cwDoor = d;
  /* No plant: he is already standing just past the doorway (the
     passage put him there). He keeps walking to the inside point
     under room collision. */
  const inside = state.cwRoom.group.localToWorld(new THREE.Vector3(0, 0, 1.4));
  state.manTarget.set(inside.x, 0, inside.z);
  state.walking = true;
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(state.cwRoom.group.quaternion);
  state.man.rotation.y = Math.atan2(-dir.x, -dir.z);
  const back = $('#cwBack');
  if (back) back.classList.add('show');
  if (window.PORTFOLIO && window.PORTFOLIO.markVisited) window.PORTFOLIO.markVisited('coursework');
}

/* Return: walk back out the door to the SAME hall — same camera, same
   stickman position logic as returnToHall(). The leaf closes behind him
   and the door stays locked until he walks away from it. Phase 3: the
   exit is a real transit, not a teleport. beginCourseworkExit starts
   it (he walks to the doorway under room collision); the tick carries
   him through the doorway (hall collision past the plane) to the hall
   spot; finishCourseworkExit closes the room out when he arrives. The
   #cwBack button uses the same path — one exit, not two. */
function beginCourseworkExit() {
  if (!state.cwOpen || state.exiting || !state.cwRoom || !state.cwDoor) return;
  closeCWPanel();
  const doorExit = state.cwRoom.group.localToWorld(new THREE.Vector3(0, 0, 0.2));
  state.exiting = {
    key: 'coursework', phase: 'to-door',
    startedAt: performance.now(), lastMovedAt: performance.now(),
    lastX: state.manPos.x, lastZ: state.manPos.z,
  };
  state.manTarget.set(doorExit.x, 0, doorExit.z);
  state.walking = true;
  unlockCheck();
}

/* The man is past the doorway plane on the hall side: the hall takes
   over. The leaf closes behind him and the camera flies home while
   he walks the last stretch to the hall spot. */
function beginHallReturn(d) {
  if (state.managers) {
    state.managers.doors.beginClose();
    state.managers.camera.setView('return-to-hall');
  }
  animateLeaf(d.pivot, 0, 0.6, () => {
    if (state.managers) state.managers.doors.markClosed();
  });
  const spot = RoomManager.returnPlacement({ x: d.pos.x, z: d.pos.z }, d.angle, 1.8);
  if (state.isPortrait) {
    const cx = clamp(spot.x - LEAD * state.camDir, CAMX_MIN, CAMX_MAX);
    state.camX = cx;
    animateCamera(new THREE.Vector3(cx, MOB_Y, MOB_Z),
      new THREE.Vector3(cx, MOB_LOOK_Y, MOB_LOOK_Z), 0.9, () => {
        if (state.managers) state.managers.camera.setView('hall');
      });
  } else {
    animateCamera(CAM_HOME, CAM_LOOK, 0.9, () => {
      if (state.managers) state.managers.camera.setView('hall');
    });
  }
}

function finishCourseworkExit(recovered) {
  const d = state.cwDoor;
  state.exiting = null;
  state.cwOpen = false;
  state.cwEntered = false;
  /* Headline hall-only: back in the hall, the identity block returns. */
  document.documentElement.classList.remove('in-room');
  restoreHallFov();
  closeCWPanel();
  const back = $('#cwBack');
  if (back) back.classList.remove('show');
  if (!d) return;
  if (recovered) {
    /* Watchdog recovery only: the walk-out stalled, so he is placed
       at the hall spot (the same placement a normal return ends at)
       and the return starts from there. This is a failure recovery,
       not a normal path — it is logged by the caller. */
    const spot = RoomManager.returnPlacement({ x: d.pos.x, z: d.pos.z }, d.angle, 1.8);
    state.manPos.set(spot.x, 0, spot.z);
    state.manTarget.set(spot.x, 0, spot.z);
    state.walking = false;
    beginHallReturn(d);
  }
  state.lockedKey = d.key;
  state.lockedPos.copy(state.manPos);
  if (state.managers) state.managers.rooms.exit('coursework');
}

/* ---- bench cards: the panel's own words, shown on object use ---- */
/* Copy is the Coursework panel's text, word for word where it is true.
   Networking and Linux have no backing data, so their cards say so.
   SQL is rendered from data/grades.json at tap time. Web dev shows only
   the real arc snippet — the dragMan claim is not repeated. */
const CW_PANEL_COPY = {
  networks: {
    title: 'Networks — mini topology',
    body: '<p>Router, switch, two workstations and a printer — the shape of every small network I&rsquo;ve built in the lab.</p>' +
      '<p style="color:#9be9a8">Empty labelled bench: the diagram is the whole bench. There is no topology file, no IPs, no configs and no lab log behind it, so nothing more is shown here.</p>',
  },
  linux: {
    title: 'Linux — try the terminal',
    body: '<p>Type a command, or tap one. A JavaScript simulation with canned commands — not a real shell.</p>' +
      '<pre class="code">collin@portfolio:~$ ls\natlas  calel-ai  hand-filter  portfolio  shop\n\ncollin@portfolio:~$ whoami\ncollin\n\ncollin@portfolio:~$ cat skills.txt\nHTML  CSS  JavaScript  Python  Power BI  Git  Linux  SQL\n\ncollin@portfolio:~$ pwd\n/home/collin</pre>' +
      '<p style="color:#9be9a8">Empty labelled bench: four canned commands and nothing else — ls, whoami, cat skills.txt, pwd. No other command runs here.</p>',
  },
  webdev: {
    title: 'COMP 1234 — live code',
    body: '<p>Introduction to Web Development. The snippet below is from this very site&rsquo;s own code — the protractor arc that places the ten doors (app.js, layout()).</p>' +
      '<pre class="code">const t = i / 9; // 0 → 1 across the hall\nconst edge = Math.pow(2 * t - 1, 2); // 0 middle, 1 at the ends\nconst scale = 1 - 0.22 * edge; // middle doors biggest</pre>' +
      '<p style="color:#9be9a8">The old panel also showed a dragMan snippet and claimed both snippets were from this site&rsquo;s code. dragMan does not exist in the current app.js, so it is not shown here.</p>',
  },
};
function cwSQLPanelHTML() {
  const rows = cwSQLRows();
  const src = state.cwGradesReady
    ? 'Rendered live from data/grades.json.'
    : 'Same values as data/grades.json (live file not loaded yet).';
  return '<p>Introduction to Data Management. One query, real results from my Fall 2026 grades.</p>' +
    '<pre class="code">SELECT course, grade\nFROM fall_2026\nWHERE grade &gt;= \'A\'\nORDER BY grade;</pre>' +
    '<table class="grades"><tr><th>COURSE</th><th>GRADE</th></tr>' +
    rows.map((r) => '<tr><td>' + r.code + '</td><td class="g">' + r.grade + '</td></tr>').join('') +
    '</table><p style="color:#9be9a8">' + src + ' No dataset, table selector or query execution behind this bench — one query, one fixed table.</p>';
}
function openCWPanel(key) {
  const copy = CW_PANEL_COPY[key];
  const title = $('#cwTitle'), body = $('#cwBody'), panel = $('#cwPanel');
  if (!panel || !title || !body) return false;
  if (key === 'sql') {
    title.textContent = 'COMP 1238 — SQL preview';
    body.innerHTML = cwSQLPanelHTML();
  } else if (copy) {
    title.textContent = copy.title;
    body.innerHTML = copy.body;
  } else return false;
  state.cwPanelOpen = true;
  state.walking = false;
  panel.classList.add('open');
  return true;
}
function closeCWPanel() {
  /* InteractionManager owns the panel state: closing here always
     closes the manager's panel too, so the two can never disagree. */
  if (state.managers) state.managers.interaction.closePanel();
  state.cwPanelOpen = false;
  const panel = $('#cwPanel');
  if (panel) panel.classList.remove('open');
}

function startRoomPoll() {
  let wasOpen = false;
  setInterval(() => {
    if (!window.PORTFOLIO || !window.PORTFOLIO.isRoomOpen) return;
    const nowOpen = window.PORTFOLIO.isRoomOpen();
    if (wasOpen && !nowOpen && state.lastRoomKey) {
      const d = state.doors.find((x) => x.key === state.lastRoomKey);
      if (d) returnToHall(d, false);
    }
    wasOpen = nowOpen;
  }, 120);
}

/* ---------------- animation loop ---------------- */
function tick(dtOverride) {
  const dt = dtOverride !== undefined ? dtOverride : Math.min(state.clock.getDelta(), 0.05);
  if (!state.camLook) state.camLook = new THREE.Vector3().copy(CAM_LOOK);

  if (state.camAnim) {
    const a = state.camAnim;
    a.t += dt / a.dur;
    const e = easeInOut(Math.min(a.t, 1));
    state.camera.position.lerpVectors(a.fromPos, a.toPos, e);
    state.camLook.lerpVectors(a.fromLook, a.toLook, e);
    state.camera.lookAt(state.camLook);
    if (a.t >= 1) { const cb = a.onDone; state.camAnim = null; if (cb) cb(); }
  }
  if (state.leafAnim) {
    const l = state.leafAnim;
    l.t += dt / l.dur;
    const e = easeInOut(Math.min(l.t, 1));
    l.pivot.rotation.y = lerp(l.from, l.to, e);
    if (l.t >= 1) { const cb = l.onDone; state.leafAnim = null; if (cb) cb(); }
  }

  /* The man follows his drag target; limbs swing with travel, settle to the
     baked mid-stride pose when he stands still. */
  if (state.man) {
    const prev = state.manPos.clone();
    if (state.manDragging) state.manPos.lerp(state.manTarget, 0.45);
    else if (state.walking) {
      /* Hint-ordered walk: steady pace toward the target, stopping on
         arrival. Door checks stay off while walking (see below). */
      const dxz = Math.hypot(state.manTarget.x - state.manPos.x, state.manTarget.z - state.manPos.z);
      if (dxz < 0.06) state.walking = false;
      else state.manPos.lerp(state.manTarget, 0.08);
    }
    const dx = state.manPos.x - prev.x, dz = state.manPos.z - prev.z;
    const speed = Math.hypot(dx, dz);
    if (speed > 0.0004) {
      if (Math.abs(dx) > 0.0004) state.camDir = dx > 0 ? 1 : -1;
      const targetRot = Math.atan2(-dx, -dz);
      let dr = targetRot - state.man.rotation.y;
      while (dr > Math.PI) dr -= 2 * Math.PI;
      while (dr < -Math.PI) dr += 2 * Math.PI;
      state.man.rotation.y += dr * 0.25;
      state.walkPhase += speed * 3.5;
      state.walkSpeed = lerp(state.walkSpeed, 1, 0.3);
    } else {
      state.walkSpeed = lerp(state.walkSpeed, 0, 0.08);
    }
    const w = state.walkSpeed, ph = state.walkPhase;
    const P = state.manParts, B = state.manBase;
    if (P.HipL) P.HipL.rotation.x = lerp(B.HipL, B.HipL + Math.sin(ph) * 0.5, w);
    if (P.HipR) P.HipR.rotation.x = lerp(B.HipR, B.HipR - Math.sin(ph) * 0.5, w);
    if (P.KneeL) P.KneeL.rotation.x = lerp(B.KneeL, B.KneeL + Math.max(0, -Math.sin(ph)) * 0.45, w);
    if (P.KneeR) P.KneeR.rotation.x = lerp(B.KneeR, B.KneeR + Math.max(0, Math.sin(ph)) * 0.45, w);
    if (P.ShoulderL) P.ShoulderL.rotation.x = lerp(B.ShoulderL, B.ShoulderL - Math.sin(ph) * 0.4, w);
    if (P.ShoulderR) P.ShoulderR.rotation.x = lerp(B.ShoulderR, B.ShoulderR + Math.sin(ph) * 0.4, w);
    state.man.position.copy(state.manPos);
    /* Collision (Phase 1 + Phase 3): the move proposed above — drag,
       click-to-walk, cursor-follow or keyboard — is resolved against
       the active CollisionWorld. Hall: arc wall, closed door leaves,
       floor edges. Coursework room: room walls + benches. Collision
       stays ON at all times the man is in the hall or a room —
       including during a door opening and during a doorway transit
       (the hall world, with the open leaf inactive) and during the
       walk-out (room world to the doorway, hall world past it). It is
       off only when he is not in a walkable scene at all: inside an
       HTML panel room, or in the 3D world overlay. When a collider
       stops him, the walk target is dropped so he stands still
       instead of pushing at the wall — and the door dwell can then
       run, so walking into a closed door still opens it. */
    if (state.character) {
      let world = null;
      if (state.cwOpen) world = state.collisionRoom;
      else if (state.transit) world = state.collisionHall;
      else if (state.exiting && state.exiting.phase === 'to-hall') world = state.collisionHall;
      else if (!state.worldOpen && !state.lastRoomKey) world = state.collisionHall;
      state.character.setWorld(world);
      if (world) {
        const r = state.character.resolveMove(prev.x, prev.z, state.manPos.x, state.manPos.z);
        state.manPos.set(r.x, 0, r.z);
        state.man.position.copy(state.manPos);
        if (r.blocked) { state.manTarget.copy(state.manPos); state.walking = false; }
      }
    }
    /* Doorway transit progress (Phase 3): he has walked through the
       open doorway with collision on. The passage completes when he
       is past the wall plane (radius 10.05 — just past the leaf, well
       inside the arc gap's 10.8 limit) or has reached his inside
       point. The watchdog only force-completes a stalled passage if
       he is still at the doorway (radius ≥ 9.5); if he was dragged
       away mid-passage, it aborts instead — the door closes and he
       stays where he is, never forced into a room he walked away
       from. Both paths log; neither hides. */
    if (state.transit && state.man) {
      const r = Math.hypot(state.manPos.x, state.manPos.z);
      const arrived = Math.hypot(state.manPos.x - state.transit.inside.x,
        state.manPos.z - state.transit.inside.z) < 0.15;
      if (r >= 10.05 || arrived) {
        completePassage();
      } else if (performance.now() - state.transit.startedAt > 8000) {
        if (r >= 9.5) {
          console.warn('[hall3d] doorway transit watchdog: completing entry for', state.transit.key);
          completePassage();
        } else {
          abortPassage('man left the doorway during the passage');
        }
      }
    }
    /* Opening cancelled (Phase 3): if the man was dragged away from
       the approach point during the swing/flight, the door closes
       instead of staying open with no one passing through. */
    if (state.opening && !state.transit && state.man) {
      const d = state.doors.find((x) => x.key === state.opening.key);
      if (d) {
        const ap = RoomManager.approachPoint({ x: d.pos.x, z: d.pos.z }, d.angle, 1.0);
        if (Math.hypot(state.manPos.x - ap.x, state.manPos.z - ap.z) > 2.5) {
          cancelOpening('man walked away');
        }
      }
    }
    /* Walk-out transit progress (Phase 3): 'to-door' runs under room
       collision until he is past the doorway plane (local z < -0.05);
       then the hall takes over ('to-hall': hall collision, leaf
       closing, camera flying home) until he reaches the hall spot.
       The watchdog finishes a stalled walk-out (no movement for 2 s
       or 8 s total) by placing him at the hall spot — a logged
       recovery, never a silent teleport on the normal path. */
    if (state.exiting && state.cwRoom && state.man) {
      const ex = state.exiting;
      const moved = Math.hypot(state.manPos.x - ex.lastX, state.manPos.z - ex.lastZ);
      if (moved > 0.01) { ex.lastMovedAt = performance.now(); ex.lastX = state.manPos.x; ex.lastZ = state.manPos.z; }
      if (ex.phase === 'to-door') {
        const local = state.cwRoom.group.worldToLocal(state.manPos.clone());
        if (local.z < -0.05) {
          ex.phase = 'to-hall';
          state.cwOpen = false;
          restoreHallFov();
          closeCWPanel();
          const back = $('#cwBack');
          if (back) back.classList.remove('show');
          const d = state.cwDoor;
          const spot = RoomManager.returnPlacement({ x: d.pos.x, z: d.pos.z }, d.angle, 1.8);
          state.manTarget.set(spot.x, 0, spot.z);
          state.walking = true;
          beginHallReturn(d);
        }
      } else if (ex.phase === 'to-hall') {
        const d = state.cwDoor;
        const spot = RoomManager.returnPlacement({ x: d.pos.x, z: d.pos.z }, d.angle, 1.8);
        if (Math.hypot(state.manPos.x - spot.x, state.manPos.z - spot.z) < 0.15) {
          finishCourseworkExit(false);
        }
      }
      const stalled = performance.now() - ex.lastMovedAt > 2000 && state.walking;
      if (state.exiting && (performance.now() - ex.startedAt > 8000 || stalled)) {
        console.warn('[hall3d] walk-out watchdog: finishing exit for', ex.key);
        finishCourseworkExit(true);
      }
    }
  }

  /* Keyboard walk (Fix 2): held WASD / arrows push his walk target; he
     walks there on his own (the walking branch above) and the camera
     follows. Never while he is being dragged or the chain is held. */
  if (state.keys && !state.manDragging && !state.chainDrag && !state.cwPanelOpen &&
      (state.keys.ArrowUp || state.keys.w || state.keys.ArrowDown || state.keys.s ||
       state.keys.ArrowLeft || state.keys.a || state.keys.ArrowRight || state.keys.d)) {
    const step = 2.2 * dt;
    if (state.cwOpen) {
      /* Inside the Coursework room the keys move him in room-local axes:
         Up/W deeper into the room (toward the benches), Down/S back
         toward the door, Left/Right across the room. */
      let mx = 0, mz = 0;
      if (state.keys.ArrowUp || state.keys.w) mz += step;
      if (state.keys.ArrowDown || state.keys.s) mz -= step;
      if (state.keys.ArrowLeft || state.keys.a) mx -= step;
      if (state.keys.ArrowRight || state.keys.d) mx += step;
      if (mx !== 0 || mz !== 0) {
        const local = state.cwRoom.group.worldToLocal(state.manTarget.clone());
        local.x = clamp(local.x + mx, -3.1, 3.1);
        local.z = clamp(local.z + mz, 0.2, 4.95);
        /* Walking back (S / Down) in the front band funnels him to the
           doorway centre, so holding S from any bench walks him out.
           Explicit left/right input is respected (no funnel then). */
        if (mz < 0 && mx === 0 && local.z < 1.2) local.x = lerp(local.x, 0, 0.3);
        const wpt = state.cwRoom.group.localToWorld(local);
        state.manTarget.set(wpt.x, 0, wpt.z);
        state.walking = true;
        unlockCheck();
      }
    } else {
      let mx = 0, mz = 0;
      if (state.keys.ArrowUp || state.keys.w) mz -= step;
      if (state.keys.ArrowDown || state.keys.s) mz += step;
      if (state.keys.ArrowLeft || state.keys.a) mx -= step;
      if (state.keys.ArrowRight || state.keys.d) mx += step;
      if (mx !== 0 || mz !== 0) {
        state.manTarget.x = clamp(state.manTarget.x + mx, -7, 7);
        state.manTarget.z = clamp(state.manTarget.z + mz, MAN_Z_MIN, 6);
        state.walking = true;
        unlockCheck();
      }
    }
  }

  /* Mobile panning camera: follow the stickman with a 1.55 m leading offset
     in his direction of travel (lerped, never snapped), clamped to
     ±2.85 m. A hint tap sets panTarget instead. No edge-pan while
     walking (Fix 2) — the camera only follows him and hint taps. */
  if (state.isPortrait && !state.camAnim && !state.opening && !state.worldOpen && !state.lastRoomKey) {
    const im = state.managers ? state.managers.input : null;
    if (state.panTarget !== null) {
      state.camX += (state.panTarget - state.camX) * (im ? im.followEase(dt, Math.min(1, dt * 4)) : Math.min(1, dt * 4));
      if (Math.abs(state.panTarget - state.camX) < 0.03) {
        state.camX = state.panTarget;
        state.panTarget = null;
      }
    } else if (!state.panHold) {
      const target = followCamX();
      state.camX += (target - state.camX) * (im ? im.followEase(dt, Math.min(1, dt * 5)) : Math.min(1, dt * 5));
    }
    applyMobileCamera();
    enforceCameraDistance();
    keepManInFrame();
  }

  /* Desktop camera follow (Fix 2): the camera eases behind the man as he
     walks — never frozen at CAM_HOME while only he slides. The offset is
     measured from his start spot, so the approved framing is exact while
     he stands at home. */
  if (!state.isPortrait && !state.camAnim && !state.opening && !state.worldOpen && !state.lastRoomKey) {
    const followX = clamp((state.manPos.x - (-1.3)) * 0.5, -2.0, 2.0);
    /* Keep him in frame on fast drags (D-02a): when he is near the
       frame edge the camera catches up ~3x faster instead of letting
       him slide out of view. Reduced motion snaps instead of easing. */
    const im = state.managers ? state.managers.input : null;
    let k = im ? im.followEase(dt, Math.min(1, dt * 3)) : Math.min(1, dt * 3);
    if (state.screenPos) {
      const sp = state.screenPos(state.manPos.x, 1.0, state.manPos.z);
      if (!sp.behind) {
        const nx = (sp.x / window.innerWidth) * 2 - 1;
        if (Math.abs(nx) > 0.8) k = im ? im.followEase(dt, Math.min(1, dt * 8)) : Math.min(1, dt * 8);
      }
    }
    state.camera.position.x += ((CAM_HOME.x + followX) - state.camera.position.x) * k;
    state.camera.position.y += (CAM_HOME.y - state.camera.position.y) * k;
    state.camera.position.z += (CAM_HOME.z - state.camera.position.z) * k;
    state.camLook.x += ((CAM_LOOK.x + followX * 0.8) - state.camLook.x) * k;
    state.camLook.y += (CAM_LOOK.y - state.camLook.y) * k;
    state.camLook.z += (CAM_LOOK.z - state.camLook.z) * k;
    state.camera.lookAt(state.camLook);
    enforceCameraDistance();
    keepManInFrame();
  }

  /* Coursework room camera (Step 4): the camera sits at the doorway and
     looks at the benches, panning sideways with the man so all four
     workstations stay reachable. Frozen while a bench card is open.
     Near the door it swings back through the doorway and turns onto the
     man, so he stays in frame all the way to the exit runner — he must
     never walk out of view unseen on the way out. The swing passes
     through the doorway opening (camera drops to y 1.9), never through
     the lintel above it. */
  if (state.cwOpen && !state.camAnim && !state.cwPanelOpen) {
    const local = state.cwRoom.group.worldToLocal(state.manPos.clone());
    const cx = clamp(local.x * 0.55, -1.2, 1.2);
    const nearDoor = clamp((1.8 - local.z) / 1.2, 0, 1);
    const camPos = state.cwRoom.group.localToWorld(new THREE.Vector3(
      cx * (1 - nearDoor * 0.5), lerp(2.5, 1.9, nearDoor), lerp(0.35, -0.3, nearDoor)));
    const look = state.cwRoom.group.localToWorld(new THREE.Vector3(
      lerp(cx * 0.6, local.x, nearDoor), 1.0, lerp(4.5, local.z, nearDoor)));
    const im = state.managers ? state.managers.input : null;
    const k = im ? im.followEase(dt, Math.min(1, dt * 3)) : Math.min(1, dt * 3);
    state.camera.position.lerp(camPos, k);
    state.camLook.lerp(look, k);
    state.camera.lookAt(state.camLook);
  }

  /* Walking back out: when he is inside the room, is aiming at the
     doorway wall (his target is at/behind the front band) and reaches
     it, the walk-out transit starts (beginCourseworkExit) — he walks
     through the doorway under collision, he is not teleported out.
     The front band is the exit zone — generous on purpose, so walking
     straight back from any bench exits; the walk-back steering
     (setWalkTarget, keyboard) funnels him to the doorway centre, so
     the walk-out looks like walking through the door. The target
     check keeps the entry glide-in (target: 1.4 m inside) from
     triggering a return. */
  if (state.cwOpen && state.cwEntered && !state.cwPanelOpen && !state.camAnim && !state.exiting) {
    const local = state.cwRoom.group.worldToLocal(state.manPos.clone());
    const tLocal = state.cwRoom.group.worldToLocal(state.manTarget.clone());
    if (local.z < 0.8 && tLocal.z < 0.9) {
      beginCourseworkExit();
    }
  }

  /* Lamp pendulum: a little spring at rest — the tilt target stays 0 now
     that the gyroscope is gone; a chain pull kicks it briefly.
     Reduced motion: the lamp hangs still, always. */
  if (state.lampPivot) {
    const reduced = state.managers ? state.managers.input.reducedMotion : false;
    if (reduced) {
      state.lampPivot.rotation.z = 0;
      state.lampPivot.rotation.x = 0;
    } else {
      state.tiltVelX = state.tiltVelX || 0;
      state.tiltVelY = state.tiltVelY || 0;
      state.tiltVelX += (state.tiltTarget.x - state.tiltCur.x) * 0.045;
      state.tiltVelX *= 0.92;
      state.tiltCur.x += state.tiltVelX;
      state.tiltVelY += (state.tiltTarget.y - state.tiltCur.y) * 0.045;
      state.tiltVelY *= 0.92;
      state.tiltCur.y += state.tiltVelY;
      state.lampPivot.rotation.z = state.tiltCur.x;
      state.lampPivot.rotation.x = state.tiltCur.y;
    }
  }
  /* Pull chain springs back to rest when released. */
  if (!state.chainDrag && state.chainMeshes.length) {
    state.chainMeshes.forEach((m, i) => {
      m.position.y = lerp(m.position.y, state.chainBaseY[i], 0.25);
    });
  }

  suppressCheck();
  /* No door checks while dragging (drop decides) or while walking on a hint
     order (he passes other doors on the way — none may open). */
  if (!state.manDragging && !state.walking) checkDoors(false);
  updateOverlays();
  if (!state.noRender) state.renderer.render(state.scene, state.camera);
}

/* ---------------- boot ---------------- */
init().catch((err) => bail('init failed', err));
