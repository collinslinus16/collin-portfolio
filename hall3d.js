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
  InputManager, InteractionManager, AssetManager, AudioManager, dataManager,
} from './js/managers/index.js';
/* Headline (D-6.4): the rotating, code-scrambled headline — a pure
   logic module (no three.js, no DOM), imported directly, not via the
   barrel (the barrel's contract is the eleven state managers). */
import { HeadlineManager } from './js/managers/headline-manager.js';
/* Phase 4: the nine 3D rooms + the Coursework rebuild
   (js/rooms/). Rooms are built from Three.js primitives + canvas
   textures from the numbers in js/rooms/room-data.js; panels (the
   text shown when using an object) live in room-panels.js. */
import { buildRoom, ROOM_KEYS, githubDayFromUV } from './js/rooms/rooms.js';
import { findRoomExitPath } from './js/rooms/room-data.js'; /* Step 2: A* walk-out path over the room's own plan */
import { getRoomPanelContent, wireRoomPanel, stopHfCamera } from './js/rooms/room-panels.js';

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
const MOB_Y = 2.3, MOB_Z = 7.0, MOB_LOOK_Y = 1.35, MOB_LOOK_Z = -6.5;
/* Phone framing (Dec 31, item K — the laptop is the reference he
   loves; the phone must feel like the same hall): the old mobile
   camera sat low and close (y 1.9, z 6.0) and looked straight
   ahead (look x = camX), so on a 390 px phone the man stood far
   right and large (x≈349 of 390, 17% of frame height), the road
   ran up the right edge, the leftmost plaque sat 8 px from the
   left edge, and the headline panel ran off the right edge
   (spanning 167..489). The fix, verified by projection maths in
   phone-framing-sim-test.js: the camera pulls back and up (y 2.3,
   z 7.0 — the man shrinks to ~15% of frame height and more of the
   hall is visible) and looks AHEAD in the direction of travel
   (MOB_LOOK_OFF 1.85 m × camDir, so the man and the road ahead
   sit near the centre whether he walks left or right). At the
   load position the man is at x≈233, the road curves 81/216/252/
   267 through the middle, six doors are fully in frame with a
   45 px left margin, and the headline spans 70..365, fully in
   frame and centred. A phone still cannot show all ten doors at
   once — it shows six, panning as he walks — but the same hall,
   same doors, same words, same road, same man on the road. */
const MOB_LOOK_OFF = 1.85;
const MOB_FOV = 62;
/* Coursework room FOV (fix: all four benches visible on entry). The side
   benches sit ~42° off the doorway axis, so the hall's 44° desktop FOV
   (35° horizontal half-angle) cannot show them; the room widens to 62°
   while inside and restores the hall FOV on exit. Portrait is already
   62° and goes to 68° — still too narrow to show all four benches on a
   phone, where they come into view as the camera pans with the man. */
const ROOM_FOV_DESK = 62;
const ROOM_FOV_MOB = 80;
const CAMX_MIN = -2.85, CAMX_MAX = 2.85, LEAD = 1.55;
/* How far toward the wall the stickman may walk (manTarget z clamp).
   The centre doors' approach points sit at z ≈ −8.97 (door centre z ≈ −9.97
   less 1.0 m); the clamp must clear them, or the man stops outside the
   1.5 m door trigger and the four centre doors can never open. −9.2 still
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
  /* Tap-to-open (Dec 31): windowed dwell — the man must stay within
     0.12 m of a smoothed centre for 180 ms, and the pointer must stay
     within 25 px of where the dwell started. Loosened from the D-6.1
     values (0.08 m / 10 px / 220 ms): a real finger held on a phone
     drifts and the man settles in small steps, and the tighter bounds
     reset the clock on every one of those. A sweep still cannot open
     a door — it drags the centre > 0.12 m behind him and moves the
     pointer far more than 25 px in 180 ms. */
  dwellCentre: null, /* {x, z} smoothed centre of the dwell */
  dwellPointer: null, /* {x, y} screen px where the dwell started */
  lastPointer: null, /* {x, y} most recent pointer screen position */
  /* D-6.5 arrival trigger (Dec 31): when the man has ARRIVED and is
     STANDING STILL at a door, the door opens — no pointer, no
     smoothed centre. The windowed dwell alone never opened a door
     live (three doors, three input paths, zero opens on the laptop
     and the phone, while the sims that port it all pass), so the
     arrival is now its own trigger. */
  _stillPos: null, /* {x, z} where the man last stood still */
  _stillSince: 0, /* performance.now() when the stillness started */
  _passagePending: null, /* door waiting for its leaf to open (D-6.5) */
  /* Tap-to-open (Dec 31): the deferred pointerdown. The man stands
     almost exactly on the camera-to-centre-door line, so a tap on a
     centre door (or on the floor at its base) is also a tap on the
     man — deciding man-vs-door at pointerdown swallows the tap as a
     "man grab" that never moves him. So pointerdown only RECORDS
     what the ray hit ({x, y, t, door, man, floor}) and waits: a drag
     (the pointer moves > 8 px) resolves it as a grab, a tap or a
     250 ms hold resolves it as a door/floor tap. */
  pendingPointer: null,
  /* Tap-to-open (Dec 31): the pointerdown anchor for the retarget
     dead zone in setWalkTarget. See there. */
  walkAnchor: null,
  /* Snap latch (D-6.1 rework): the door the snap latched onto, and
     the pointer position (screen px) when it latched. See
     setWalkTarget. */
  snapLatch: null, latchPointer: null,
  /* Headline wall panel (D-6.4): the rotating headline engraved on
     the curved wall. headline is a HeadlineManager; the panel is the
     cylinder-segment mesh; canvas/ctx/texture are its drawing
     surface. bumpCanvas/bumpCtx/bumpTexture are the SEPARATE bump
     map (white text on black) — the colour canvas cannot also be
     the bump map, because a legible dark letter is too dark to
     carry a deep groove (Dec 31 engraving fix). Set by
     buildHeadlinePanel. */
  headline: null, headlinePanel: null,
  headlineCanvas: null, headlineCtx: null, headlineTexture: null,
  headlineBumpCanvas: null, headlineBumpCtx: null, headlineBumpTexture: null,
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
  /* Phase 4 rooms (js/rooms/): ONE active 3D room at a time.
     room = {key, group, door, collision, exit, descriptor, hitMeshes}
     or null in the hall. The old per-room cw* state (cwOpen,
     cwRoom, cwBenches, …) is gone: every room — Coursework
     included — uses this one shape, entered through RoomManager
     and exited through beginRoomExit (small exit pad, never the
     entrance doorway, never a runner). builtRooms caches the
     built descriptors so a room keeps its state across visits. */
  room: null, builtRooms: {},
  roomPanelOpen: false,
  siteData: null, /* {grades, journey, github} via DataManager */
  brainAudio: null, /* AudioManager over #brainAudio (My Brain) */
  /* Phase 1 physics (CollisionWorld + CharacterController, collision.js).
     collisionHall: arc wall + closed door leaves + floor edges, built
     from the same numbers as the visible hall (WALL_R, DOOR_ANGLES).
     Each Phase 4 room builds its own CollisionWorld (room-kit.js,
     from room-data.js) when it is first built; the active room's
     world is state.room.collision. character is the one controller;
     tick points it at whichever world is active. */
  collisionHall: null, character: null,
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

/* D-6.3: one cached canvas rect for every projection. The canvas is
   position:fixed inset:0, so its rect only changes on resize (which
   refreshes the cache in layoutCamera) — but screenPos/setNDC were
   reading it live on every call: ~12x per pointermove (setNDC +
   snapR + 10 door-snap projections) and ~40x per tick during a drag
   (chip projections + visibleDoors + overlap check). Each live read
   after a chip left/top write forced a synchronous layout; on a
   phone that storm starved rAF and desynced the DOM chip layer
   from the canvas — the whole page shook and the scene
   ghosted/doubled while dragging ("two images shaking"). The
   laptop was fine: no portrait chips, and desktop layout is far
   cheaper. The cache is refreshed once per frame at the top of
   tick and on every resize; the fallback live-reads only before
   the first frame. */
function canvasRect() {
  if (state._canvasRect) return state._canvasRect;
  if (state.renderer) return state.renderer.domElement.getBoundingClientRect();
  return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
}
function refreshCanvasRect() {
  if (state.renderer) state._canvasRect = state.renderer.domElement.getBoundingClientRect();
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
  /* ?2d / #2d opens the 2D portfolio directly (and skips the 3D boot):
     the CSS hall in app.js is the 2D version — DOM doors, draggable
     SVG walker, HTML rooms. Same query as the drivable world's ?2d
     (3d/index.html). Before this, ?2d on the hall URL did nothing —
     no code read the query — so it rendered the same 3D hall. */
  try {
    const q = (window.location.search || '').toLowerCase();
    const h = (window.location.hash || '').toLowerCase();
    if (/(^|[?&])2d(=|&|$)/.test(q) || h === '#2d') {
      document.documentElement.classList.remove('hall3d');
      document.documentElement.classList.add('csshall');
      return;
    }
  } catch (e) { /* fall through to the 3D boot */ }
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
  buildHeadlinePanel(); /* the engraved headline, on the curved wall */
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

  /* Phase 4 rooms: the facts come from the single read path
     (DataManager, data/*.json). If a fetch fails the rooms fall
     back to their exact-JSON fallbacks or an empty labelled space —
     never invented data. */
  state.brainAudio = new AudioManager($('#brainAudio'));
  dataManager.loadAll().then((all) => { state.siteData = all; });
  /* Room back button + panel close: one back button and one panel
     serve EVERY 3D room (the ids predate Phase 4; the elements are
     shared, not Coursework-only). */
  const cwBackBtn = $('#cwBack');
  if (cwBackBtn) cwBackBtn.addEventListener('click', () => beginRoomExit());
  const cwCloseBtn = $('#cwClose');
  if (cwCloseBtn) cwCloseBtn.addEventListener('click', () => closeRoomPanel());

  /* Touch-drag flicker (Dec 31): the URL-bar animation fires a burst
     of resizes during a drag. Debounce to one layout at the end of
     the burst — layoutCamera itself also ignores a burst that ends
     at the same size (no buffer realloc, no camera snap). */
  let resizeT = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => layoutCamera(false), 120);
  });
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
  /* Test helper: project a world point to page pixels. Uses the
     cached canvas rect (D-6.3) — never a live read per call. */
  state.screenPos = (x, y, z) => {
    const v = new THREE.Vector3(x, y, z).project(state.camera);
    const r = canvasRect();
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
      /* Uniform floor (Dec 31): ONE colour, ONE material, no seam.
         The floor was the plaster PBR set tiled 6x6 — and the plaster
         normal map does NOT tile (its opposite edges differ by up to
         113/255 in the normal channels), so every tile boundary showed
         as a lighting split across the ground on both sides of the
         road. A flat warm-cream material has no tile boundaries at
         all, so no seam is possible. */
      o.material = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.9 });
    } else if (o.name === 'Ceiling') {
      o.material = new THREE.MeshStandardMaterial({ color: 0xe3cf9f, roughness: 0.95 }); /* warm honey ceiling — strong, not faded near-white */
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
  { key: 'internship', title: 'Experience &<br>Opportunities', color: '#552e2f' },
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
  /* Strong contrast (Dec 31): a dark walnut nameplate, not a pale
     plaque that fades into the pale wall. Cream text on dark walnut
     reads clearly at phone size, and the dark plate itself stands
     out against the pale frame and wall. The old pale plaque
     (#f8f5ee bg, #b9b2a2 border) was nearly the wall's own colour,
     so the name faded into the wall. */
  g.fillStyle = '#3a2e22'; g.fillRect(0, 0, 1024, 384);
  g.strokeStyle = '#b08d3e'; g.lineWidth = 10; g.strokeRect(14, 14, 996, 356);
  g.fillStyle = '#f8f5ee';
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

/* ---------------- Headline wall panel (D-6.4) ---------------- */
/* The rotating headline, ENGRAVED into the curved hall wall — not
   floating HTML on top of the scene. A canvas texture (2048x512) on a
   cylinder segment of radius 9.82 (just inside the wall at r=10),
   1.9 m tall, centred at y=4.15 (above the plaques at 2.62, below the
   lamp), spanning 0.72 rad centred on the hall centre (a=0). The
   cylinder's theta is x=r·sinθ, z=r·cosθ, and a hall door at angle a
   sits at (sin a, -cos a)·r — so a sits at θ=π−a, and the panel
   centred on a=0 needs thetaStart=π−0.36, thetaLength=0.72.
   Engraved look (Dec 31 fix — the first version read flat and
   washed out: mid-tan letters, #7a6a58, with only a pale lower
   highlight, ~4.7:1 against the ivory wall): a carved groove reads
   by its SHADING. Each line is drawn in three passes — a dark inset
   shadow 2 px up (the groove's shadowed upper wall), a bright
   highlight 2 px down (light catching the lower lip), and a
   near-black warm-brown fill (#241d12, ~15:1 against the wall) on
   top. Dark on TOP, light on the BOTTOM: a groove, never a ridge.
   Contrast first: the letters are near-black warm brown
   (#171208, ~17:1 against the ivory wall), so they pop and read
   clearly at phone size; only a FAINT wash (peak 0.35) glows
   behind the text — the first wash was near-white (0.97) across
   the whole panel and read on the phone as a flat white banner,
   the tan wall above it the "half" split. Readability wins over
   the engraved effect, and the wall must still read as a wall.
   The bump is a separate canvas (white text on black) used as the
   bumpMap with a negative bumpScale (-0.04, deeper than the first
   -0.015) — the colour canvas cannot also be the bump map, because
   a legible dark letter is too dark to carry a deep groove. Both
   textures are mirrored identically (repeat.x=-1, offset.x=1) so
   the groove aligns with the letters and the text reads correctly
   from inside the cylinder. VERIFY LIVE: if the text reads raised
   instead of recessed, flip the bumpScale sign; if it reads
   backwards, the mirror is wrong.
   The canvas is redrawn ONLY when the HeadlineManager's display
   strings change (a role every 4.5 s, the intro every 9 s, plus the
   700 ms scramble frames) — never every tick. Hall only: the panel
   hides inside rooms and the 3D world (updateHeadlinePanel). */
function drawHeadlinePanel(d) {
  const c = state.headlineCanvas, g = state.headlineCtx;
  if (!c || !g) return;
  const bg = state.headlineBumpCtx;
  g.clearRect(0, 0, 2048, 512);
  if (bg) bg.clearRect(0, 0, 2048, 512);
  /* Contrast first (Dec 31): the letters must POP off the wall —
     readability wins over the engraved effect. The fill is
     near-black warm brown (#171208, ~17:1 against the ivory wall),
     so the words already read clearly at a glance and when the
     camera zooms out — the wash is only a FAINT glow behind the
     text, never a white patch. The first wash (peak 0.97, radius
     1024, covering the whole panel) read on the phone as a flat
     WHITE BANNER across the wall, with the tan wall above it — the
     "half" split in his screenshot. A wash this faint lets the
     wall's own colour show through (65% at the centre), so the
     panel reads as wall with engraved letters, not a banner. */
  g.save();
  g.translate(1024, 256);
  g.scale(1, 0.30);
  const wash = g.createRadialGradient(0, 0, 0, 0, 0, 800);
  wash.addColorStop(0, 'rgba(255, 253, 248, 0.35)');
  wash.addColorStop(0.5, 'rgba(255, 253, 248, 0.15)');
  wash.addColorStop(1, 'rgba(255, 253, 248, 0)');
  g.fillStyle = wash;
  g.fillRect(-800, -800, 1600, 1600);
  g.restore();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (bg) { bg.textAlign = 'center'; bg.textBaseline = 'middle'; }
  /* Engraved, legible (Dec 31 fix): three passes per line. A dark
     inset shadow 2 px UP (the groove's shadowed upper wall), a
     bright highlight 2 px DOWN (light catching the lower lip), and
     a near-black warm-brown fill on top. Dark on top + light on
     bottom reads as CARVED IN, never raised. The fill is #171208
     (~17:1 against the ivory wall and the wash, vs ~4.7:1 for the
     old #7a6a58 and ~15:1 for the earlier #241d12) so the words read
     clearly at a glance and when the camera zooms out. The bump
     canvas gets the same text in solid white, so the groove has
     real depth. */
  const engrave = (text, x, y, font, flat) => {
    g.font = font;
    g.fillStyle = 'rgba(20, 14, 6, 0.75)'; g.fillText(text, x, y - 2);
    /* The white highlight pass is skipped for flat (small) text
       (Step 6, Jan 1): at phone size the highlight lightens the
       strokes until the line reads faint. The name and role lines
       keep all three passes; the intro line reads as solid dark
       letters instead. */
    if (!flat) { g.fillStyle = '#fffdf6'; g.fillText(text, x, y + 2); }
    g.fillStyle = '#171208'; g.fillText(text, x, y);
    if (bg) {
      bg.font = font;
      bg.fillStyle = '#ffffff'; bg.fillText(text, x, y);
    }
  };
  const fitFont = (text, weight, startSize, maxWidth) => {
    let size = startSize;
    const font = (s) => weight + ' ' + s + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
    g.font = font(size);
    while (size > 20 && g.measureText(text).width > maxWidth) {
      size -= 2;
      g.font = font(size);
    }
    return font(size);
  };
  /* Name: letterspaced capitals. */
  g.letterSpacing = '12px';
  engrave(d.name, 1024, 90, fitFont(d.name, '800', 64, 1900));
  g.letterSpacing = '0px';
  /* Role line: the rotating line, bold. */
  engrave(d.role, 1024, 240, fitFont(d.role, '800', 92, 1900));
  /* Intro line: the cycling line, BOLD (800, was 600) and flat — no
     white highlight pass (Step 6, Jan 1). At phone size the 600-weight
     line with its highlight read faint; at 800 with a solid dark
     fill it reads clearly. The long A line (~100 chars) still
     shrinks until it fits 1900 px. */
  engrave(d.intro, 1024, 380, fitFont(d.intro, '800', 48, 1900), true);
  if (state.headlineTexture) state.headlineTexture.needsUpdate = true;
  if (state.headlineBumpTexture) state.headlineBumpTexture.needsUpdate = true;
}
function buildHeadlinePanel() {
  state.headline = new HeadlineManager();
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 512;
  state.headlineCanvas = c;
  state.headlineCtx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  /* Mirror so the text reads correctly from inside the cylinder. */
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = -1; tex.offset.x = 1;
  state.headlineTexture = tex;
  /* Separate bump canvas (Dec 31 engraving fix): white text on
     black. The colour canvas cannot also be the bump map — a
     legible dark letter is too dark to carry a deep groove. The
     bump texture is mirrored EXACTLY like the colour texture, so
     the groove aligns with the letters. Bump maps are linear (no
     sRGB), and a negative bumpScale recesses the white letters
     into the wall. */
  const bc = document.createElement('canvas');
  bc.width = 2048; bc.height = 512;
  state.headlineBumpCanvas = bc;
  state.headlineBumpCtx = bc.getContext('2d');
  const btex = new THREE.CanvasTexture(bc);
  btex.anisotropy = 4;
  btex.wrapS = THREE.RepeatWrapping;
  btex.repeat.x = -1; btex.offset.x = 1;
  state.headlineBumpTexture = btex;
  const geo = new THREE.CylinderGeometry(9.82, 9.82, 1.9, 64, 1, true, Math.PI - 0.36, 0.72);
  const mat = new THREE.MeshStandardMaterial({
    map: tex, bumpMap: btex, bumpScale: -0.04,
    transparent: true, side: THREE.DoubleSide, roughness: 0.7, metalness: 0,
  });
  const panel = new THREE.Mesh(geo, mat);
  panel.position.y = 4.15;
  state.scene.add(panel);
  state.headlinePanel = panel;
  drawHeadlinePanel(state.headline.display());
}
function updateHeadlinePanel() {
  if (!state.headline || !state.headlinePanel) return;
  /* Hall only: hide inside rooms and the 3D world. */
  state.headlinePanel.visible = !state.lastRoomKey && !state.worldOpen;
  if (!state.headlinePanel.visible) return;
  /* Touch-drag flicker (Dec 31): a headline redraw re-uploads the
     colour + bump canvases to the GPU (2048x512 each) — a stall
     that desyncs the DOM chip layer from the canvas for a frame.
     During a scramble that is 14 uploads in 700 ms. The headline
     is decorative while he drags; defer the redraw until the drag
     ends. The manager keeps its own time, so the panel catches up
     to the current strings in one redraw — no lost state, no
     scramble pile-up. */
  if (state.manDragging || state.floorDrag) return;
  const d = state.headline.display();
  if (d.changed) drawHeadlinePanel(d);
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
/* Touch-drag flicker (Dec 31): a DOM write that changes nothing
   still invalidates layout for that subtree. The hint text/hidden
   flags were written EVERY frame during a drag (the counts only
   change when a door crosses the frame edge). Write only when the
   value actually changes. */
function setHint(el, text) {
  if (!el) return;
  if (text === null) { if (!el.hidden) el.hidden = true; return; }
  if (el.hidden) el.hidden = false;
  if (el.textContent !== text) el.textContent = text;
}

/* Chip row stagger (Step 6, Jan 1): portrait door chips overlap —
   adjacent doors project ~60 px apart while the chips are ~58–69 px
   wide, so a single row always collides. Each chip goes to the
   lowest of two rows (0 = on the plaque, 1 = ROW_DY px below) where
   its rect does not collide with a chip already placed there; a chip
   that fits in neither row is hidden rather than shown overlapping.
   The chip's previous row is tried first, so the rows stay stable
   as the camera pans instead of flickering between rows. Clearance
   and the door-06 relaxation are the same as the old warn-only check
   (4 px, 0 for door 06 pairs) — but now the check ACTS. Pure: no DOM,
   no layout reads (widths are cached offsetWidth, measured once). */
const CHIP_ROW_DY = 26, CHIP_H = 21, CHIP_CLEAR = 4;
function assignChipRows(chips) {
  const rows = [[], []];
  const placed = [], hidden = [];
  for (const c of chips) {
    const tryRows = c.prevRow !== undefined ? [c.prevRow, 1 - c.prevRow] : [0, 1];
    let done = false;
    for (const r of tryRows) {
      const y0 = c.y + r * CHIP_ROW_DY;
      const collides = rows[r].some((o) => {
        const limit = (c.key === 'internship' || o.key === 'internship') ? 0 : CHIP_CLEAR;
        const clearance = (c.x - c.w / 2) - (o.x + o.w / 2);
        const yOverlap = y0 < o.y + CHIP_H && o.y < y0 + CHIP_H;
        return clearance < limit && yOverlap;
      });
      if (!collides) {
        rows[r].push({ key: c.key, x: c.x, y: y0, w: c.w });
        placed.push({ key: c.key, row: r });
        done = true;
        break;
      }
    }
    if (!done) hidden.push(c.key);
  }
  return { placed, hidden };
}

function updateOverlays() {
  const chipsBox = $('#doorChips');
  const hintL = $('#hintLeft'), hintR = $('#hintRight');
  const pull = $('#pullHint');
  if (!chipsBox) return;
  /* Inside a 3D room the hall chips/hints mean nothing — the room
     has its own back button and plaques. Hide them all. */
  if (inRoom()) {
    if (chipsBox.style.display !== 'none') chipsBox.style.display = 'none';
    setHint(hintL, null);
    setHint(hintR, null);
    setHint(pull, null);
    return;
  }
  /* Throttle (Fix 2): chip positions are re-projected only when the
     nearest door changes, the man has moved more than 5 cm, the camera
     has moved more than 1 cm, a camera animation is running, or a
     resize/orientation/room change dirtied them — never every frame.
     The per-frame getBoundingClientRect() calls were the phone flash.
     D-6.3: the throttle was defeated during a drag (the man/camera
     pass the thresholds every frame), and setWalkTarget still read
     the rect ~12x per pointermove — so the flash lived on. Now every
     projection reads one cached rect (see canvasRect), chips move by
     transform, and the overlap check runs only when the shown set
     changes: zero layout reads per drag frame.
     Dec 31: the overlap check no longer reads rects AT ALL — it
     computes clearance from the projected centres + widths measured
     once per chip — and every hint/display/hidden write below is
     guarded on change, so a drag frame does zero layout-invalidating
     DOM writes. The remaining per-frame writes are transform-only
     (compositor thread), which cannot force a sync layout. */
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
    if (chipsBox.style.display !== 'block') chipsBox.style.display = 'block';
    const shown = [];
    state.doors.forEach((d, i) => {
      const chip = state.chips[i];
      if (!chip) return;
      const sp = state.screenPos(d.plaquePos.x, d.plaquePos.y, d.plaquePos.z);
      if (sp.behind || sp.x < 0 || sp.x > vw || sp.y < 0 || sp.y > vh) {
        if (chip._shown !== false) { chip.el.style.display = 'none'; chip._shown = false; }
        return;
      }
      /* Chip width for the stagger, measured ONCE the first time the
         chip is shown (one layout read per chip per session, never
         per frame) — the assignment below then needs no live rect
         read at all. */
      if (chip.w === undefined) chip.w = chip.el.offsetWidth || 0;
      shown.push({ key: d.key, el: chip.el, x: sp.x, y: sp.y, w: chip.w, prevRow: chip._row });
    });
    /* Stagger (Step 6): adjacent chips overlap in one row, so each
       chip goes to the lowest of two rows where it does not collide
       (see assignChipRows above). A chip that fits in neither row is
       hidden rather than shown overlapping — the old warn-only check
       is gone. Touch-drag flicker (Dec 31) still holds: the
       assignment reads projected centres + cached widths only, no
       getBoundingClientRect, and the display writes below are
       guarded on change; the transform writes are transform-only
       (compositor thread), so a drag frame does no sync layout. */
    shown.sort((a, b) => a.x - b.x);
    const { placed, hidden } = assignChipRows(shown);
    const placedByKey = new Map(placed.map((p) => [p.key, p]));
    const shownByKey = new Map(shown.map((s) => [s.key, s]));
    state.doors.forEach((d, i) => {
      const chip = state.chips[i];
      if (!chip) return;
      const p = placedByKey.get(d.key);
      if (!p) {
        if (chip._shown !== false) { chip.el.style.display = 'none'; chip._shown = false; }
        return;
      }
      const s = shownByKey.get(d.key);
      if (chip._shown !== true) { chip.el.style.display = 'block'; chip._shown = true; }
      chip._row = p.row;
      chip.el.style.transform = 'translate3d(' + s.x + 'px,' + (s.y + p.row * CHIP_ROW_DY) + 'px,0) translate(-50%,-50%)';
    });
    if (hidden.length) {
      console.warn('[hall3d] CHIP HIDDEN (no free row): ' + hidden.join(', '));
    }
    state.chipOverlap = hidden.length > 0;
    /* More-doors hints: live counts of doors not fully in frame in each
       direction; hidden when none remain that way. setHint writes
       only when the text/visibility actually changes (Dec 31). */
    const vis = visibleDoors();
    if (vis.length && hintL && hintR) {
      const leftN = vis[0], rightN = state.doors.length - 1 - vis[vis.length - 1];
      setHint(hintL, leftN > 0 ? '‹ ' + leftN + ' more door' + (leftN === 1 ? '' : 's') : null);
      setHint(hintR, rightN > 0 ? rightN + ' more door' + (rightN === 1 ? '' : 's') + ' ›' : null);
    } else {
      setHint(hintL, null);
      setHint(hintR, null);
    }
  } else {
    if (chipsBox.style.display !== 'none') chipsBox.style.display = 'none';
    setHint(hintL, null);
    setHint(hintR, null);
  }
  /* PULL hint: shown beside the chain whenever the bulb is in frame
     (desktop always; mobile only in the right portion of the pan),
     always fully inside the viewport. Hidden/transform are written
     only when they change (Dec 31) — the old code wrote them every
     frame during a drag. */
  if (pull && state.ready) {
    const sp = state.screenPos(CHAIN_HIT.x, 3.9, CHAIN_HIT.z);
    if (!sp.behind && sp.x > 0 && sp.x < vw && sp.y > 0 && sp.y < vh) {
      if (pull.hidden) pull.hidden = false;
      /* D-6.3: transform, not left/top — compositor-only, no layout. */
      const px = clamp(sp.x + 34, 8, vw - 60), py = clamp(sp.y - 6, 8, vh - 20);
      if (Math.abs(px - (pull._px === undefined ? -9999 : pull._px)) > 0.5 ||
          Math.abs(py - (pull._py === undefined ? -9999 : pull._py)) > 0.5) {
        pull.style.transform = 'translate3d(' + px + 'px,' + py + 'px,0)';
        pull._px = px; pull._py = py;
      }
    } else if (!pull.hidden) {
      pull.hidden = true;
    }
  }
}

/* ---------------- camera framing ---------------- */
function followCamX() {
  return clamp(state.manPos.x - LEAD * state.camDir, CAMX_MIN, CAMX_MAX);
}
/* Mobile look x (Dec 31, item K): the camera looks ahead in the
   direction of travel, not straight ahead from its own position —
   the man (1.55 m ahead of the camera, the LEAD) and the road
   ahead sit near the centre of the phone frame. */
function mobLookX(x, dir) { return x + MOB_LOOK_OFF * dir; }
/* Mobile follow (Dec 31 flicker fix): NEVER hard-set the camera in
   the tick. The old code replaced the camera position and look
   outright every frame — and the safety clamps (enforceMinDistance,
   keepManInFrame) then pushed them back. Next frame the follow
   reset them again. At a clamp boundary (man near the 3.8 m line,
   or at the 80% frame edge) the clamps engaged on alternating
   frames, so the camera/look jumped between two states at 60 Hz:
   the whole scene shook frame to frame, while any single still
   frame looked clean (that is why his screenshots are clean and
   the bug only shows in motion, and why the laptop — whose follow
   lerps — is fine). The reset also made keepManInFrame useless on
   mobile: its look adjustment was discarded every frame, so it
   could never accumulate. Now the follow LERPS position and look
   toward the follow target (same easing as camX), so a clamp's push
   persists and the camera converges instead of alternating.
   snap=true is only for the initial framing and resize-when-idle,
   never mid-drag. */
function applyMobileCamera(snap, dt) {
  const cam = state.camera;
  if (!state.camLook) state.camLook = new THREE.Vector3(mobLookX(state.camX, state.camDir), MOB_LOOK_Y, MOB_LOOK_Z);
  if (snap) {
    cam.position.set(state.camX, MOB_Y, MOB_Z);
    state.camLook.set(mobLookX(state.camX, state.camDir), MOB_LOOK_Y, MOB_LOOK_Z);
  } else {
    const im = state.managers ? state.managers.input : null;
    const k = im ? im.followEase(dt, Math.min(1, dt * 5)) : Math.min(1, dt * 5);
    cam.position.x += (state.camX - cam.position.x) * k;
    cam.position.y += (MOB_Y - cam.position.y) * k;
    cam.position.z += (MOB_Z - cam.position.z) * k;
    state.camLook.x += (mobLookX(state.camX, state.camDir) - state.camLook.x) * k;
    state.camLook.y += (MOB_LOOK_Y - state.camLook.y) * k;
    state.camLook.z += (MOB_LOOK_Z - state.camLook.z) * k;
  }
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
  cam.fov = inRoom() ? (portrait ? ROOM_FOV_MOB : ROOM_FOV_DESK) : (portrait ? MOB_FOV : DESK_FOV);
  cam.updateProjectionMatrix();
  /* Touch-drag flicker (Dec 31): on a phone, window.resize fires
     when the browser chrome (URL bar) shows/hides — and a touch-drag
     scroll attempt hides it. renderer.setSize reallocates the WebGL
     drawing buffer and clears it: a blank frame flashes (the
     strobe). The URL-bar animation fires a burst of resizes that
     all end at the same size, so only ever resize when the size
     ACTUALLY changed since the last layout. The aspect/fov above
     are cheap and always applied; the buffer realloc is not. */
  const last = state._lastLayoutSize;
  if (!last || last.w !== w || last.h !== h) {
    state._lastLayoutSize = { w, h };
    state.renderer.setSize(w, h);
    refreshCanvasRect(); /* D-6.3: the rect changed with the resize */
  }
  /* Never snap the mobile camera while a drag is in flight: the
     tick's follow owns the camera then, and a resize mid-drag would
     jump it under the held finger (the shake). The follow re-centres
     on the next tick anyway. */
  const dragging = state.manDragging || state.floorDrag || state.chainDrag;
  if (initial || (!dragging && !state.opening && !state.camAnim && !state.worldOpen && !state.lastRoomKey)) {
    if (portrait) {
      if (!state.panHold) state.camX = followCamX();
      applyMobileCamera(true);
    } else if (initial) {
      cam.position.copy(CAM_HOME);
      state.camLook = new THREE.Vector3().copy(CAM_LOOK);
      cam.lookAt(state.camLook);
    }
    /* Non-initial desktop: the tick follow owns the camera — do not snap
       it back to CAM_HOME on resize (Fix 2). */
  }
}

/* Room FOV: widen on entry (per-room framing from the
   CameraManager), restore the hall FOV on exit. layoutCamera() is
   room-aware too, so a resize/orientation change inside the room
   keeps the room FOV. */
function applyRoomFov(key) {
  const cam = state.camera;
  const f = (key && state.managers) ? state.managers.camera.framingFor(key, state.isPortrait) : null;
  cam.fov = f ? f.fov : (state.isPortrait ? ROOM_FOV_MOB : ROOM_FOV_DESK);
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

/* ---------------- Phase 4 rooms: generic room helpers ---------------- */
/* The active 3D room, or null in the hall. Every room — Coursework
   included — uses this one shape (state.room), so no branch below
   may read a per-room flag. */
function inRoom() { return state.room; }

/* The context a room builder gets: the door, the facts, the PBR
   sets, and the hall-owned callbacks (open a panel, register an
   interaction, walk to the exit, collect an orb). */
function roomCtx(d) {
  const key = d.key;
  return {
    door: d,
    data: state.siteData,
    texSets: state.texSets,
    applyPBR,
    openPanel: (id) => openRoomPanel(key, id),
    register: (id, handlers) => {
      if (state.managers) state.managers.interaction.register('room:' + key + ':' + id, handlers);
    },
    walkToExit: () => walkToExit(),
    collectOrb: (label) => collectOrb(label),
    savedOrbs: loadSavedOrbs(),
    loadTexture: (url, cb) => {
      new THREE.TextureLoader().load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        if (cb) cb(t);
      }, undefined, () => { /* cover art stays a placeholder on failure */ });
    },
  };
}

/* Panel context for room-panels.js (the text shown when using an
   object inside a scene). */
function panelCtx(key) {
  return {
    data: state.siteData,
    audio: state.brainAudio,
    room: state.room ? state.room.descriptor : null,
    closePanel: () => closeRoomPanel(),
    collectOrb: (label) => collectOrb(label),
    collectAllOrbs: () => collectAllOrbs(),
    openPanel: (id) => openRoomPanel(key, id),
  };
}

/* Open an object-use panel: the room's own copy from room-panels.js.
   Exactly one panel is open at a time (InteractionManager). */
function openRoomPanel(key, id) {
  const content = getRoomPanelContent(key, id, panelCtx(key));
  const title = $('#cwTitle'), body = $('#cwBody'), panel = $('#cwPanel');
  if (!panel || !title || !body) return false;
  title.textContent = content.title;
  body.innerHTML = content.html;
  state.roomPanelOpen = true;
  state.walking = false;
  panel.classList.add('open');
  /* Step 8 (Jan 1): a station panel is a reading view — it covers
     the 3D room completely, so the open doorway and its swung leaf
     stay out of view while the station story is being read. Other
     room panels keep the 72% scrim. The class is removed on close
     (closeRoomPanel), so it can never leak into the next panel. */
  panel.classList.toggle('station-panel', key === 'journey' && id.startsWith('station:'));
  wireRoomPanel(key, id, panel, panelCtx(key));
  return true;
}
function closeRoomPanel() {
  /* InteractionManager owns the panel state: closing here always
     closes the manager's panel too, so the two can never disagree. */
  if (state.managers) state.managers.interaction.closePanel();
  stopHfCamera();
  state.roomPanelOpen = false;
  const panel = $('#cwPanel');
  if (panel) { panel.classList.remove('open'); panel.classList.remove('station-panel'); }
}

/* Small transient toast inside a room (orb collected, etc.). The
   element is created once, in init, so no index.html change. */
function showRoomToast(text) {
  let el = $('#roomToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'roomToast';
    el.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:230;background:#17150f;color:#9be9a8;border:1px solid #9be9a8;border-radius:10px;padding:10px 16px;font:600 15px system-ui,sans-serif;display:none;max-width:88vw;text-align:center';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.display = 'block';
  clearTimeout(showRoomToast._t);
  showRoomToast._t = setTimeout(() => { el.style.display = 'none'; }, 3200);
}

/* Playable Resume orbs: shared with the 2D game in app.js through
   the same LocalStorage key (collin-portfolio-progress-v1). */
const PROGRESS_KEY = 'collin-portfolio-progress-v1';
function loadSavedOrbs() {
  try {
    const p = JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {};
    return Array.isArray(p.orbs) ? p.orbs : [];
  } catch (e) { return []; }
}
function saveOrbs(labels) {
  try {
    const p = JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {};
    p.orbs = labels;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  } catch (e) {}
}
function collectOrb(label) {
  const r = inRoom();
  if (!r || r.key !== 'resume' || !r.descriptor || !r.descriptor.orbs) return;
  const orb = r.descriptor.orbs.find((o) => o.label === label);
  if (!orb || orb.collected) return;
  orb.collected = true;
  orb.mesh.visible = false;
  r.descriptor.snapshot.collected.add(label);
  r.descriptor.snapshot.redraw();
  saveOrbs(Array.from(r.descriptor.snapshot.collected));
  const n = r.descriptor.snapshot.collected.size;
  showRoomToast(n === 6
    ? 'Resume complete — 6 of 6! The full snapshot is on the wall.'
    : label + ' collected — ' + n + ' of 6');
}
function collectAllOrbs() {
  const r = inRoom();
  if (!r || r.key !== 'resume' || !r.descriptor || !r.descriptor.orbs) return;
  r.descriptor.orbs.forEach((o) => {
    if (o.collected) return;
    o.collected = true;
    o.mesh.visible = false;
    r.descriptor.snapshot.collected.add(o.label);
  });
  r.descriptor.snapshot.redraw();
  saveOrbs(Array.from(r.descriptor.snapshot.collected));
  showRoomToast('Game skipped — the full snapshot is on the wall.');
}

/* Walk to the small exit pad; the tick's exit trigger fires on
   arrival and starts the walk-out. Never an instant exit. */
function walkToExit() {
  const r = inRoom();
  if (!r || state.exiting) return;
  const pad = r.group.localToWorld(new THREE.Vector3(r.exit.x, 0, r.exit.z));
  state.manTarget.set(pad.x, 0, pad.z);
  state.walking = true;
  unlockCheck();
}

/* Entry: the passage has brought the visitor through the doorway
   (collision on, no teleport). He keeps walking to the inside
   point under the room's own collision; the camera is already
   flying to the entry framing. */
function enterRoom(d, desc) {
  state.room = {
    key: d.key, group: desc.group, door: d, collision: desc.collision,
    exit: desc.exit, descriptor: desc, hitMeshes: desc.hitMeshes,
  };
  /* Headline hall-only (Phase 1, priority 5): the identity block hides
     inside the room. */
  document.documentElement.classList.add('in-room');
  if (state.managers) {
    state.managers.rooms.enter(d.key);
    state.managers.camera.setView(state.isPortrait ? 'mobile-interior' : 'interior');
  }
  applyRoomFov(d.key);
  const inside = desc.group.localToWorld(new THREE.Vector3(0, 0, 1.4));
  state.manTarget.set(inside.x, 0, inside.z);
  state.walking = true;
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(desc.group.quaternion);
  state.man.rotation.y = Math.atan2(-dir.x, -dir.z);
  const back = $('#cwBack');
  if (back) back.classList.add('show');
  if (window.PORTFOLIO && window.PORTFOLIO.markVisited) window.PORTFOLIO.markVisited(d.key);
}

/* Return: walk back out the door to the SAME hall — same camera, same
   stickman position logic as returnToHall(). The leaf closes behind him
   and the door stays locked until he walks away from it. Phase 3/4:
   the exit is a real transit, not a teleport. beginRoomExit starts
   it (he walks to the doorway under room collision); the tick carries
   him through the doorway (hall collision past the plane) to the hall
   spot; finishRoomExit closes the room out when he arrives. The
   #cwBack button uses the same path — one exit, not two.
   Step 2 (Jan 1, 2027): the walk-out is PLANNED, not a straight
   line. A straight target at the doorway stops him 0.25 m short of
   the crossing (the old target (0, 0, 0.2) never reaches z < -0.05),
   clips the front-wall corner from a front-corner exit pad, and
   runs head-on into a centre solid (Academic pedestal, Experience
   screen, Contact desk, GitHub console) from the deep aisle — where
   the collision drops the walk target and he stops until the
   watchdog rescues him. So beginRoomExit plans an A* path over the
   room's own plan (findRoomExitPath, room-data.js): waypoints from
   where he stands to the doorway point, routed around the furniture.
   The tick follows the waypoints, then walks him straight through
   the gap to a point past the doorway plane. The watchdog stays
   untouched as the last resort. */
function beginRoomExit() {
  const r = inRoom();
  if (!r || state.exiting) return;
  closeRoomPanel();
  stopHfCamera();
  if (r.key === 'brain' && state.brainAudio) state.brainAudio.fadeOutAndPause();
  const local = r.group.worldToLocal(state.manPos.clone());
  const pathLocal = findRoomExitPath(r.key, local.x, local.z) || [{ x: 0, z: 0.2 }];
  const path = pathLocal.map((p) => r.group.localToWorld(new THREE.Vector3(p.x, 0, p.z)));
  const throughPoint = r.group.localToWorld(new THREE.Vector3(0, 0, -0.6));
  state.exiting = {
    key: r.key, phase: 'to-door', leg: 'path',
    path, pathIdx: 0, throughPoint,
    room: r.group, door: r.door,
    startedAt: performance.now(), lastMovedAt: performance.now(),
    lastX: state.manPos.x, lastZ: state.manPos.z,
  };
  state.manTarget.set(path[0].x, 0, path[0].z);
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
      new THREE.Vector3(mobLookX(cx, state.camDir), MOB_LOOK_Y, MOB_LOOK_Z), 0.9, () => {
        if (state.managers) state.managers.camera.setView('hall');
      });
  } else {
    animateCamera(CAM_HOME, CAM_LOOK, 0.9, () => {
      if (state.managers) state.managers.camera.setView('hall');
    });
  }
}

function finishRoomExit(recovered) {
  const r = state.exiting ? { key: state.exiting.key, door: state.exiting.door } : null;
  state.exiting = null;
  state.room = null;
  /* Headline hall-only: back in the hall, the identity block returns. */
  document.documentElement.classList.remove('in-room');
  restoreHallFov();
  closeRoomPanel();
  const back = $('#cwBack');
  if (back) back.classList.remove('show');
  if (!r || !r.door) return;
  const d = r.door;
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
  if (state.managers) state.managers.rooms.exit(r.key);
}

function bindInteraction() {
  const el = state.renderer.domElement;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const chestPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0); /* y=1.0: the man's chest height */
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
    const r = canvasRect(); /* D-6.3: cached rect, not a live read per move */
    ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }
  function floorPoint(e) {
    setNDC(e);
    ray.setFromCamera(ndc, state.camera);
    return ray.ray.intersectPlane(floorPlane, hitPoint) ? hitPoint : null;
  }
  /* Ray through the pointer, intersected with the chest plane (y=1.0):
     a man-drag raycasts to the plane his body is on, so the man follows
     the finger 1:1. The floor plane is wrong for a drag: the ray through
     his chest hits the floor ~8 m beyond him, so dragOff is a huge
     perspective artifact and the target lands metres from the door he
     was dragged to (the D-6.1 rework root cause — the floor point under
     his chest sits ~8 m beyond him, so the target clamps to a corner).
     Floor clicks/drags and mouse-follow keep the floor plane. */
  function chestPoint(e) {
    setNDC(e);
    ray.setFromCamera(ndc, state.camera);
    return ray.ray.intersectPlane(chestPlane, hitPoint) ? hitPoint : null;
  }

  /* Point the man at a floor position and have him walk there on his own
     (Fix 2). If the pointer is near a door on screen, walk to that door's
     approach point (just in front of it) instead of the raw floor point:
     the floor raycast of a door's screen position lands behind the wall
     and can sit closer to a neighbouring door than to the door the
     visitor aimed at (doors are only ~1.44 apart), so dragging to the
     3D door used to open the Journey door instead. Snap to the nearest
     door within range. useDragOff keeps the man's grab offset while he
     is dragged himself; a floor click/drag uses the raw point.
     D-6.1 rework: a man-drag (useDragOff) raycasts to the CHEST plane,
     not the floor — the floor ray through his chest lands ~8 m beyond
     him, so the old dragOff put the target metres from the door he was
     dragged to (and the clamped corner sent him to the wrong door, or
     through a leaf). Floor clicks/drags and mouse-follow keep the
     floor plane. */
  /* Tap-to-open (Dec 31): the door the pointer ray hits (leaf, frame
     or plaque), or null. The hall pointerdown never tested this — it
     only ever raycast the floor, so a tap on a door's plaque or upper
     leaf (whose ray points up and never meets the floor) did nothing
     at all. The ray is the one set from the pointer just before this
     is called. */
  function doorRayHit() {
    if (!state.doors.length) return null;
    const hits = ray.intersectObjects(state.doors.map((d) => d.group), true);
    if (!hits.length) return null;
    let o = hits[0].object;
    while (o) {
      for (const d of state.doors) if (d.group === o) return d;
      o = o.parent;
    }
    return null;
  }
  /* Tap-to-open (Dec 31): resolve a pointerdown as a door tap — walk
     to that door's approach point and latch the snap to it, so the
     tick's dwell opens it on arrival. */
  function resolveDoorTap(d, px, py) {
    const n = new THREE.Vector3(-Math.sin(d.angle), 0, Math.cos(d.angle));
    const ap = d.pos.clone().addScaledVector(n, 1.0);
    state.snapLatch = d; state.latchPointer = { x: px, y: py };
    state.manTarget.set(clamp(ap.x, -7, 7), 0, clamp(ap.z, MAN_Z_MIN, 6));
    state.walking = true;
    unlockCheck();
  }
  /* Tap-to-open (Dec 31): resolve a pending pointerdown that has
     stayed still for 250 ms as a HOLD — walk the man to the door or
     floor it recorded (a hold on the floor at a door's base, or on a
     door the man occludes, must move him). A tap resolves at
     pointerup instead. Stored on state so the tick can call it — the
     tick is outside this closure. Also called from pointermove, so a
     hold resolves on the next jitter event even before the tick. */
  function resolvePendingHold() {
    const pp = state.pendingPointer;
    if (!pp || performance.now() - pp.t <= 250) return;
    state.pendingPointer = null;
    if (pp.door) resolveDoorTap(pp.door, pp.x, pp.y);
    else if (pp.floor) {
      state.floorDrag = true;
      setWalkTarget({ clientX: pp.x, clientY: pp.y }, false);
    }
    /* A hold on the man alone (no door or floor behind him): nothing
       — he is already there. */
  }
  state._resolvePendingHold = resolvePendingHold;

  function setWalkTarget(e, useDragOff) {
    const p = useDragOff ? chestPoint(e) : floorPoint(e);
    if (!p) return;
    const r = inRoom();
    if (r) {
      /* Inside a 3D room: no door snap (the hall doors are behind
         the wall) — clamp the target to the room floor, in
         room-local coords, and walk there. A walk target on the
         small exit pad steers to the pad centre, so tapping the pad
         walks him onto it and the exit trigger fires on arrival. */
      const tx = p.x + (useDragOff ? state.dragOff.x : 0);
      const tz = p.z + (useDragOff ? state.dragOff.z : 0);
      const local = r.group.worldToLocal(new THREE.Vector3(tx, 0, tz));
      local.x = clamp(local.x, -3.1, 3.1);
      local.z = clamp(local.z, 0.2, 4.95);
      if (Math.hypot(local.x - r.exit.x, local.z - r.exit.z) < 1.0) {
        local.x = r.exit.x; local.z = r.exit.z;
      }
      const wpt = r.group.localToWorld(local);
      /* Target dead zone (D-6.1 rework): ignore retargets within
         0.06 m of the current target — kills pointer jitter at the
         source; only ignores retargets that would not visibly move
         him. */
      if (Math.hypot(wpt.x - state.manTarget.x, wpt.z - state.manTarget.z) < 0.06) return;
      state.manTarget.set(wpt.x, 0, wpt.z);
      state.walking = true;
      unlockCheck();
      return;
    }
    /* Tap-to-open (Dec 31): screen-space retarget dead zone. A held
       finger that has not moved does not re-issue a walk target —
       the camera follow pans the scene under a still finger, so the
       floor point under it sweeps across the hall and the man chases
       a moving target forever (that is how an 8 s hold on the floor
       at a door's base walked him to the next door's gap instead of
       to the door). The anchor is the pointerdown point and only
       moves when a real re-target happens (the pointer moved
       > 15 px from it). A 3 px threshold fails: the ±2 px hold
       jitter is measured against a jittered last-retarget point, so
       it re-targets constantly and the anchor walks away. With 15 px
       the jitter can never trigger a re-target, so the target stays
       put through a hold; a real drag moves > 15 px at once and
       re-targets normally. Only suppresses re-targets — the first
       target (walking false) always goes through. */
    if (state.walkAnchor && state.walking &&
        Math.hypot(e.clientX - state.walkAnchor.x, e.clientY - state.walkAnchor.y) < 15) {
      return;
    }
    state.walkAnchor = { x: e.clientX, y: e.clientY };
    const rect = canvasRect(); /* D-6.3: cached rect, not a live read per move */
    const snapR = Math.max(30, rect.width * 0.06);
    let snapDoor = null, snapD = snapR;
    for (const d of state.doors) {
      const sp = state.screenPos(d.pos.x, 1.2, d.pos.z);
      if (sp.behind) continue;
      const dd = Math.hypot(sp.x - e.clientX, sp.y - e.clientY);
      if (dd < snapD) { snapD = dd; snapDoor = d; }
    }
    /* The raw implied target (where the pointer is actually pointing
       in the world), before any snap: the latch release below is
       measured against it, and the world-space snap uses it. */
    const ox0 = useDragOff ? state.dragOff.x : 0;
    const oz0 = useDragOff ? state.dragOff.z : 0;
    const rx0 = clamp(p.x + ox0, -7, 7), rz0 = clamp(p.z + oz0, MAN_Z_MIN, 6);
    /* World-space door snap (Dec 31 tap-to-open): the screen-space
       snap only fires when the pointer is within 30 px of a door's
       y=1.2 projection — but during a man-drag the pointer sits on
       the man, not on the door, and the camera pan slides the doors
       under the finger, so the drag overshoots onto a neighbour
       (a drag to Experience opened Contact). If the walk target
       itself is within 1.2 m of a door, the man is heading for that
       door: snap the target to its approach point and latch it, so
       the drag catches the intended door instead of sliding past it.
       A sweep releases the latch at once (see below), so passing a
       door still cannot dwell it open. */
    if (!snapDoor) {
      let near = null, nearD = 1.2;
      for (const d of state.doors) {
        const dd = Math.hypot(rx0 - d.pos.x, rz0 - d.pos.z);
        if (dd < nearD) { nearD = dd; near = d; }
      }
      if (near) snapDoor = near;
    }
    /* Snap latch (D-6.1 rework, release reworked Dec 31 tap-to-open):
       once the pointer is within snapR of a door, the target is that
       door's approach point and STAYS it. The latch is anchored on
       the POINTER's position at latch time, not on the door's screen
       position: the camera follow pans the scene under a held finger,
       so the door slides away from the pointer on screen and a
       screen-distance latch releases at once. The pointer itself does
       not move during a hold (jitter only), so the latch holds. It
       releases when the pointer's implied WORLD target has moved
       > 1.5 m from the latched door — measured in the world, so the
       camera pan cannot release it mid-drag (the old 20 px anchor
       rule released it while the user was still dragging TO the
       door, and the man slid onto a neighbour). A neighbour is
       1.44 m away, so 1.5 m is the boundary between doors: dragging
       away deliberately releases it, and a sweep releases within
       ~1-2 ticks, so it still cannot dwell a door open. Engage only
       when no latch is held: re-setting every tick lets the latch
       switch to whatever door the camera slides under the fixed
       pointer (that is how a drag to Contact ended up at Brain). */
    if (snapDoor) {
      if (!state.snapLatch) { state.snapLatch = snapDoor; state.latchPointer = { x: e.clientX, y: e.clientY }; }
    } else if (state.snapLatch && state.latchPointer &&
               Math.hypot(rx0 - state.snapLatch.pos.x, rz0 - state.snapLatch.pos.z) > 1.5) {
      state.snapLatch = null; state.latchPointer = null;
    }
    if (state.snapLatch) snapDoor = state.snapLatch;
    let tx, tz;
    if (snapDoor) {
      const n = new THREE.Vector3(-Math.sin(snapDoor.angle), 0, Math.cos(snapDoor.angle));
      const ap = snapDoor.pos.clone().addScaledVector(n, 1.0);
      tx = clamp(ap.x, -7, 7); tz = clamp(ap.z, MAN_Z_MIN, 6);
    } else {
      const ox = useDragOff ? state.dragOff.x : 0;
      const oz = useDragOff ? state.dragOff.z : 0;
      tx = clamp(p.x + ox, -7, 7); tz = clamp(p.z + oz, MAN_Z_MIN, 6);
    }
    /* Target dead zone (D-6.1 rework): ignore retargets within 0.06 m
       of the current target — kills pointer jitter at the source. */
    if (Math.hypot(tx - state.manTarget.x, tz - state.manTarget.z) < 0.06) return;
    state.manTarget.set(tx, 0, tz);
    state.walking = true;
    unlockCheck();
  }

  /* Pointer down inside the Coursework room: a tap on a workstation
     opens its bench card; a tap on the man drags him; anything else on
     the floor walks him there. The hall's chain and door logic never
     run in here. */
  /* Pointer down inside a 3D room: a tap on an interactive object
     opens its panel; a tap on the man drags him; a tap on the exit
     pad walks him to it; anything else on the floor walks him
     there. The hall's chain and door logic never run in here. */
  function roomPointerDown(e) {
    if (state.roomPanelOpen) return;
    state.panHold = false;
    state.panTarget = null;
    state.walking = false;
    setNDC(e);
    ray.setFromCamera(ndc, state.camera);
    const r = inRoom();
    if (r) r.descriptor.gridHit = null; /* a fresh tap re-reads the day */
    const hits = ray.intersectObjects(r ? r.hitMeshes : [], false);
    if (hits.length) {
      const hit = hits[0];
      /* The GitHub grid needs the tapped square: uv -> day. */
      if (hit.object.userData.isGrid && hit.uv && r && r.key === 'github') {
        r.descriptor.gridHit = githubDayFromUV(hit.uv, state.siteData);
      }
      if (hit.object.userData.onHit) hit.object.userData.onHit(hit);
      /* Object use goes through the InteractionManager: one panel
         open at a time, close always works, state is explicit. */
      const rid = hit.object.userData.roomId;
      if (rid && state.managers) {
        state.managers.interaction.select('room:' + r.key + ':' + rid);
      }
      return;
    }
    manHit.position.copy(state.manPos); manHit.position.y = 0.8;
    if (ray.intersectObject(manHit, false).length ||
        ray.intersectObject(state.man, true).length) {
      state.manDragging = true;
      el.setPointerCapture(e.pointerId);
      /* D-6.1 rework: the grab offset is captured on the CHEST plane,
         so the man follows the finger 1:1. The floor plane put the
         offset ~8 m out (a perspective artifact). */
      const p = chestPoint(e);
      if (p) state.dragOff.set(state.manPos.x - p.x, 0, state.manPos.z - p.z);
      return;
    }
    el.setPointerCapture(e.pointerId);
    state.floorDrag = true;
    setWalkTarget(e, false);
  }

  el.addEventListener('pointerdown', (e) => {
    if (state.opening || state.worldOpen) return;
    /* Inside a 3D room: object taps, man drags and floor walks are
       all handled by roomPointerDown — the hall door logic below
       never runs. */
    if (inRoom()) { roomPointerDown(e); return; }
    if (state.lastRoomKey) return;
    state.panHold = false;
    state.panTarget = null;
    state.walking = false;
    /* Tap-to-open (Dec 31): record the pointer and the anchor, so a
       tap has a pointer position even with no pointermove. */
    state.lastPointer = { x: e.clientX, y: e.clientY };
    state.walkAnchor = { x: e.clientX, y: e.clientY };
    setNDC(e);
    ray.setFromCamera(ndc, state.camera);
    if (ray.intersectObject(chainHit, false).length) {
      state.chainDrag = { startY: e.clientY, pulled: false };
      el.setPointerCapture(e.pointerId);
      return;
    }
    /* Tap-to-open (Dec 31): DEFERRED GRAB — do not decide man-vs-door
       here. The man stands almost exactly on the camera-to-centre-door
       line, so a tap on a centre door (or on the floor at its base)
       is also a tap on the man: the old code tested the 1.1 m man
       sphere first and swallowed the tap as a "man grab" that never
       moved him (and a tap on the plaque did nothing at all, because
       its ray points up and never meets the floor). So pointerdown
       only RECORDS what the ray hit and waits: a drag (the pointer
       moves > 8 px) resolves it as a grab, a tap (pointerup) or a
       250 ms hold (the tick) resolves it as a door/floor tap. The
       man test here is his visible meshes, not the fat sphere — the
       sphere is what swallowed the taps. */
    const doorHit = doorRayHit();
    const manHitNow = state.man ? ray.intersectObject(state.man, true).length > 0 : false;
    const fp = floorPoint(e);
    state.pendingPointer = {
      x: e.clientX, y: e.clientY, t: performance.now(),
      door: doorHit, man: manHitNow,
      floor: fp ? { x: fp.x, z: fp.z } : null,
    };
    el.setPointerCapture(e.pointerId);
  });

  el.addEventListener('pointermove', (e) => {
    /* D-6.1 rework: every pointermove records the pointer's screen
       position — the windowed door dwell needs it to tell a held
       finger (still) from a sweep (moving). */
    state.lastPointer = { x: e.clientX, y: e.clientY };
    if (state.chainDrag) {
      const dy = clamp(e.clientY - state.chainDrag.startY, 0, 52);
      if (dy > 34) state.chainDrag.pulled = true;
      const k = (dy / 52) * 0.3;
      state.chainMeshes.forEach((m, i) => { m.position.y = state.chainBaseY[i] - k; });
      return;
    }
    /* Tap-to-open (Dec 31): a pending pointerdown resolves as a drag
       once the pointer has moved > 8 px — on the man it is a man drag
       (chest plane, grab offset from the pointerdown point), otherwise
       a floor drag. Until then the pointer is still (a tap or a hold)
       and nothing is decided, so a tap on a door the man occludes is
       not stolen as a grab. */
    if (state.pendingPointer) {
      const pp = state.pendingPointer;
      if (Math.hypot(e.clientX - pp.x, e.clientY - pp.y) > 8) {
        state.pendingPointer = null;
        if (pp.man) {
          state.manDragging = true;
          /* D-6.1 rework: the grab offset is captured on the CHEST
             plane, so the man follows the finger 1:1. The floor plane
             put the offset ~8 m out (a perspective artifact). */
          const cp = chestPoint({ clientX: pp.x, clientY: pp.y });
          if (cp) state.dragOff.set(state.manPos.x - cp.x, 0, state.manPos.z - cp.z);
          setWalkTarget(e, true);
        } else {
          state.floorDrag = true;
          setWalkTarget(e, false);
        }
      } else {
        /* Still (a tap or a hold): a 250 ms hold resolves now, on the
           next jitter event. */
        resolvePendingHold();
      }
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
      panelOpen: state.roomPanelOpen, roomOpen: !!state.lastRoomKey,
      inRoomWithFollow: !!inRoom(), keys: state.keys,
    }) : (e.pointerType === 'mouse' && e.buttons === 0 && !state.opening &&
      !state.worldOpen && !state.roomPanelOpen && (!state.lastRoomKey || inRoom()) &&
      !(state.keys && Object.values(state.keys).some(Boolean)));
    if (followOK) {
      setNDC(e);
      ray.setFromCamera(ndc, state.camera);
      /* Aiming at the pull chain walks him to the bulb's floor point
         (2.7, -0.5) — the bulb is reachable by mouse-follow. */
      if (!inRoom() && state.chainHit &&
          ray.intersectObject(state.chainHit, false).length) {
        state.manTarget.set(2.7, 0, -0.5);
        state.walking = true;
        unlockCheck();
      } else {
        setWalkTarget(e, false);
      }
    }
    /* Object hover (InteractionManager): highlight the object under
       the pointer while inside a room. Hover never opens anything
       — only a tap does. */
    if (inRoom() && !state.manDragging && !state.floorDrag &&
        !state.chainDrag && !state.roomPanelOpen && e.pointerType === 'mouse') {
      setNDC(e);
      ray.setFromCamera(ndc, state.camera);
      const hits = ray.intersectObjects(inRoom().hitMeshes, false);
      if (state.managers) {
        const id = hits.length ? 'room:' + inRoom().key + ':' + hits[0].object.userData.roomId : null;
        if (id) state.managers.interaction.hover(id);
        else if (state.managers.interaction.hoveredId) state.managers.interaction.unhover(state.managers.interaction.hoveredId);
      }
    }
    /* Door checks run in the tick, every tick (D-6.1 rework — the
       windowed dwell inside checkDoors is the guard): a drag that
       dwells at a door opens it; a drag that passes a door quickly
       does not, because the smoothed centre and the pointer both move.
       A door also opens on drop (endDrag -> checkDoors(true)). */
  });

  function endDrag(isCancel) {
    if (state.chainDrag) {
      const pulled = state.chainDrag.pulled;
      state.chainDrag = null;
      if (pulled) toggleLight();
      return;
    }
    /* Tap-to-open (Dec 31): a pending pointerdown resolves as a TAP
       on pointerup — a door behind the pointer opens, a floor point
       walks him there, a tap on the man alone does nothing. A
       pointercancel just drops it (the browser took the gesture). */
    if (state.pendingPointer) {
      const pp = state.pendingPointer;
      state.pendingPointer = null;
      state.walkAnchor = null;
      if (!isCancel) {
        if (pp.door) resolveDoorTap(pp.door, pp.x, pp.y);
        else if (pp.man) { /* a tap on the man alone: nothing, as live */ }
        else if (pp.floor) setWalkTarget({ clientX: pp.x, clientY: pp.y }, false);
      }
      return;
    }
    if (state.floorDrag) {
      /* He keeps walking to the last target on his own (tick's walking
         branch stops him on arrival, then the dwell opens the door). */
      state.floorDrag = false;
      state.walkAnchor = null;
      return;
    }
    if (!state.manDragging) return;
    state.manDragging = false;
    state.snapLatch = null; state.latchPointer = null;
    state.walkAnchor = null;
    checkDoors(true);
  }
  el.addEventListener('pointerup', () => endDrag(false));
  el.addEventListener('pointercancel', () => endDrag(true));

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
    if (inRoom()) return !state.roomPanelOpen;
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
  /* Escape closes an open object panel inside a 3D room. (The hall's
     own Escape handler in app.js closes .room panels; it is a no-op
     while a 3D room is open.) */
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.roomPanelOpen) { closeRoomPanel(); e.preventDefault(); }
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
  /* Trigger radius 1.5 m (D-6.1 rework — was 1.2 m, only 0.2 m of
     slack beyond the 1.0 m approach point, so a grab offset or a stop
     a little short left him outside it). Doors are 1.44 m apart, so
     the nearest-door selection still disambiguates. */
  let best = null, bestD = 1.5;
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
    state.dwellKey = null; state.dwellCentre = null; state.dwellPointer = null;
    return;
  }
  if (state.dwellKey !== d.key) {
    state.dwellKey = d.key; state.dwellSince = performance.now();
    state.dwellCentre = { x: state.manPos.x, z: state.manPos.z };
    state.dwellPointer = state.lastPointer ? { ...state.lastPointer } : null;
    /* A fresh arm also (re)starts the arrival stillness clock. */
    state._stillPos = { x: state.manPos.x, z: state.manPos.z };
    state._stillSince = performance.now();
    return;
  }
  /* D-6.5 ARRIVAL TRIGGER: the windowed dwell below never opened a
     door live — keyboard walk, mouse click and mouse drag all failed
     on three doors on the laptop, and tap/hold/drag failed on the
     phone, while every sim that ports this function passes. The
     dwell depends on a smoothed centre and a still pointer, both of
     which a live camera follow, a held pointer and a lerp arrival
     can keep resetting. The arrival trigger depends on neither: when
     the man has ARRIVED and is STANDING STILL at a door — not
     walking, not dragging — for 300 ms, the door opens. A sweep
     never stops at a door, so it still cannot open one; a walk, tap,
     click or drag that ends at a door always can. The windowed dwell
     below still covers a drag that dwells without fully stopping. */
  if (!state.walking && !state.manDragging && !state.floorDrag) {
    const sp = state._stillPos;
    if (!sp || Math.hypot(state.manPos.x - sp.x, state.manPos.z - sp.z) > 0.02) {
      state._stillPos = { x: state.manPos.x, z: state.manPos.z };
      state._stillSince = performance.now();
    } else if (performance.now() - state._stillSince > 300) {
      state.dwellKey = null; state.dwellCentre = null; state.dwellPointer = null;
      state._stillPos = null; state._stillSince = 0;
      openDoor(d);
      return;
    }
  } else {
    state._stillPos = null; state._stillSince = 0;
  }
  /* Windowed dwell (D-6.1 rework, loosened Dec 31 tap-to-open): the
     man must stay within 0.12 m of a smoothed centre (alpha
     0.15/tick, ~100 ms time constant) for 180 ms, and the pointer
     must stay within 25 px of where the dwell started. The tighter
     D-6.1 bounds (0.08 m / 10 px / 220 ms) reset the clock on a real
     finger's hold drift and on the man's settling steps, so a door
     never opened on a held phone. Jitter oscillates around a fixed
     point (the smoothed centre barely moves), while a real walk
     drags the centre behind him (steady-state lag at a 1.5 m/s sweep
     is ~0.14 m > 0.12, so the clock resets) and a sweep moves the
     pointer far more than 25 px in 180 ms (also resets). A drop opens
     only if the dwell was already running for that door (dwellKey
     set) — a bare drop with no dwell still only arms it. */
  const c = state.dwellCentre;
  if (c) {
    c.x += (state.manPos.x - c.x) * 0.15;
    c.z += (state.manPos.z - c.z) * 0.15;
    if (Math.hypot(state.manPos.x - c.x, state.manPos.z - c.z) > 0.12) {
      state.dwellSince = performance.now();
      return;
    }
  }
  if (state.lastPointer && state.dwellPointer &&
      Math.hypot(state.lastPointer.x - state.dwellPointer.x,
                 state.lastPointer.y - state.dwellPointer.y) > 25) {
    state.dwellSince = performance.now();
    state.dwellPointer = { ...state.lastPointer };
    return;
  }
  if (performance.now() - state.dwellSince > 180 || dropped) {
    state.dwellKey = null; state.dwellCentre = null; state.dwellPointer = null;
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
     completePassage below) — not when the camera arrives. D-6.5:
     the leaf must be open before the passage starts. The leaf swing
     (0.7 s) normally finishes before the camera flight (0.9 s), but
     under reduced motion both are instant and the tick advances the
     camera first — so the flight can arrive before the leaf is
     marked open, and beginPassage would abort the entry. Defer
     until the leaf is open instead of aborting; the tick retries. */
  animateCamera(inFront, doorCentre, 0.9, () => {
    if (state.managers && state.managers.doors.isOpen) beginPassage(d);
    else state._passagePending = d;
  });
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
  } else if (ROOM_KEYS.includes(d.key)) {
    kind = 'room';
    /* The room builds lazily on first entry. If it fails to build,
       the entry aborts: the AssetManager shows a message + retry,
       the leaf closes, and the man stays in the hall, walkable —
       never a black screen, never a frozen character. */
    try {
      if (!state.builtRooms[d.key]) {
        const desc = buildRoom(d.key, roomCtx(d));
        state.builtRooms[d.key] = desc;
        state.scene.add(desc.group);
        if (state.managers) state.managers.world.registerRoom(d.key, desc.group);
        desc.group.updateMatrixWorld(true);
      }
    } catch (e) {
      console.warn('[hall3d] Room failed to build, aborting entry', d.key, e);
      state.opening = null;
      state.transit = null;
      if (state.managers) {
        state.managers.doors.forceReset();
        state.managers.assets.showLoadError(
          $('#hallLoading'), $('#loadRetry'),
          'The room did not load. Try again.',
          () => {
            const hl = $('#hallLoading');
            if (hl) { hl.textContent = ''; hl.style.display = ''; }
          });
      }
      animateLeaf(d.pivot, 0, 0.6);
      return;
    }
    /* Step 2 (Jan 2, 2027): rooms are added to the scene and never
       hidden, so an old room's wall covers the new one on a second
       visit. Show only the room being entered. */
    for (const [k, v] of Object.entries(state.builtRooms)) v.group.visible = (k === d.key);
    const built = state.builtRooms[d.key];
    applyRoomFov(d.key); /* widen for the room during the entry flight */
    inside = built.group.localToWorld(new THREE.Vector3(0, 0, 1.4));
    const framing = state.managers ? state.managers.camera.framingFor(d.key, state.isPortrait) : null;
    const camPos = framing
      ? built.group.localToWorld(new THREE.Vector3(framing.entryCam[0], framing.entryCam[1], framing.entryCam[2]))
      : built.group.localToWorld(new THREE.Vector3(0, 2.5, 0.7));
    const camLook = framing
      ? built.group.localToWorld(new THREE.Vector3(framing.entryLook[0], framing.entryLook[1], framing.entryLook[2]))
      : built.group.localToWorld(new THREE.Vector3(0, 1.0, 4.5));
    animateCamera(camPos, camLook, 0.8);
  } else {
    kind = 'panel';
    inside = d.pos.clone().addScaledVector(normal, -0.7); inside.y = 0;
  }
  state.transit = { key: d.key, kind, inside, startedAt: performance.now() };
  state.manTarget.copy(inside);
  state.walking = true;
  /* D-6.1 rework: a held drag fights the transit — while manDragging
     is true the tick's drag branch overrides the walking branch and
     pointermove keeps re-setting manTarget to the approach point, so
     the man never completes the passage while the finger is held. The
     transit takes him over once the door opens. A later pointerup is
     harmless (endDrag returns early when not dragging). */
  state.manDragging = false;
  state.floorDrag = false;
  state.snapLatch = null; state.latchPointer = null;
  unlockCheck();
}

/* The man is past the wall plane: the room takes over. The door
   stays open behind him (DoorController back to OPEN, visitor
   inside) until the return closes it. For panels/worlds he stops
   just past the doorway; for a 3D room he keeps walking to the
   inside point under the room's own collision (enterRoom no longer
   plants him — there is no teleport in this handover). */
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
  state._passagePending = null; /* D-6.5: no deferred entry either */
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
  state._passagePending = null; /* D-6.5: no deferred entry either */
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
  if (t.kind === 'room') {
    enterRoom(d, state.builtRooms[t.key]);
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
      new THREE.Vector3(mobLookX(cx, state.camDir), MOB_LOOK_Y, MOB_LOOK_Z), 0.9, () => {
        if (state.managers) state.managers.camera.setView('hall');
      });
  } else {
    animateCamera(CAM_HOME, CAM_LOOK, 0.9, () => {
      if (state.managers) state.managers.camera.setView('hall');
    });
  }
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
  refreshCanvasRect(); /* D-6.3: one rect read per frame for every projection */
  /* Tap-to-open (Dec 31): a pointerdown that stays still for 250 ms
     is a HOLD — resolvePendingHold (owned by bindInteraction, stored
     on state) walks the man to the door/floor it recorded. */
  if (state._resolvePendingHold) state._resolvePendingHold();
  state.elapsed = (state.elapsed || 0) + dt; /* accumulated time for room onTick bobbing */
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
  /* D-6.5: a deferred passage (the camera flight arrived before the
     leaf was marked open) retries once the leaf is open — the entry
     is never aborted for an ordering race. Cleared by cancelOpening
     / abortPassage if the man walks away. */
  if (state._passagePending && state.managers && state.managers.doors.isOpen) {
    const d = state._passagePending;
    state._passagePending = null;
    beginPassage(d);
  }

  /* The man follows his drag target; limbs swing with travel, settle to the
     baked mid-stride pose when he stands still. */
  if (state.man) {
    const prev = state.manPos.clone();
    if (state.manDragging) state.manPos.lerp(state.manTarget, 0.45);
    else if (state.walking) {
      /* Hint-ordered walk: steady pace toward the target, stopping on
         arrival. The door dwell is windowed (see checkDoors), not
         keyed off this flag — so walking into a closed door and
         holding the key still opens it once he is stopped at the
         leaf. */
      const dxz = Math.hypot(state.manTarget.x - state.manPos.x, state.manTarget.z - state.manPos.z);
      if (dxz < 0.06) state.walking = false;
      else state.manPos.lerp(state.manTarget, 0.08);
    }
    /* Step cap (D-6.2 / touch-wall fix): the collision resolve is a
       static push-out, not a swept test, so a metres-long step in one
       tick can land past a thin leaf's centreline and be pushed to
       the FAR side — inside the wall. That is how a fast touch flick
       (few coalesced pointermoves, huge target jumps) put him inside
       the wall while a mouse drag (many small events) did not. Cap
       the per-tick displacement to 0.3 m (less than his 0.35 m radius,
       so he can never cross a thin collider in one tick). Normal
       walking is unaffected (0.3 m/tick = 18 m/s at 60 fps). This is
       the one movement block, so it covers hall and rooms. */
    {
      const step = Math.hypot(state.manPos.x - prev.x, state.manPos.z - prev.z);
      if (step > 0.3) {
        const s = 0.3 / step;
        state.manPos.x = prev.x + (state.manPos.x - prev.x) * s;
        state.manPos.z = prev.z + (state.manPos.z - prev.z) * s;
      }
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
       floor edges. A 3D room: its walls + furniture. Collision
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
      const _r = inRoom();
      if (_r) world = _r.collision;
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
    /* How far he actually moved this tick, after collision. Diagnostic
       only now (D-6.1 rework): the door dwell is windowed inside
       checkDoors and the gate at the end of tick calls it
       unconditionally — the old `_movedThisTick < 0.01` gate was
       jitter-fragile and is gone. */
    state._movedThisTick = Math.hypot(state.manPos.x - prev.x, state.manPos.z - prev.z);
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
    if (state.exiting && state.man) {
      const ex = state.exiting;
      const moved = Math.hypot(state.manPos.x - ex.lastX, state.manPos.z - ex.lastZ);
      if (moved > 0.01) { ex.lastMovedAt = performance.now(); ex.lastX = state.manPos.x; ex.lastZ = state.manPos.z; }
      if (ex.phase === 'to-door') {
        /* Step 2: follow the planned exit path (A* waypoints from
           beginRoomExit), one waypoint at a time. On arrival at a
           waypoint (walking stopped, within 0.15 m of the target)
           advance to the next; after the last waypoint — the doorway
           point (0, 0, 0.2) — walk straight through the gap to the
           through-point (0, 0, -0.6), past the doorway plane, so the
           crossing below fires mid-walk instead of the man stopping
           short of it and waiting for the watchdog. The proximity
           guard means a genuine block (he stopped short of a
           waypoint) never advances him — the watchdog still rescues
           that case. */
        if (ex.leg === 'path' && !state.walking &&
            Math.hypot(state.manPos.x - state.manTarget.x, state.manPos.z - state.manTarget.z) < 0.15) {
          if (ex.pathIdx < ex.path.length - 1) {
            ex.pathIdx++;
            state.manTarget.set(ex.path[ex.pathIdx].x, 0, ex.path[ex.pathIdx].z);
            state.walking = true;
          } else {
            ex.leg = 'through';
            state.manTarget.set(ex.throughPoint.x, 0, ex.throughPoint.z);
            state.walking = true;
          }
        }
        const local = ex.room.worldToLocal(state.manPos.clone());
        if (local.z < -0.05) {
          ex.phase = 'to-hall';
          state.room = null; /* the hall takes over from here */
          restoreHallFov();
          closeRoomPanel();
          const back = $('#cwBack');
          if (back) back.classList.remove('show');
          const d = ex.door;
          const spot = RoomManager.returnPlacement({ x: d.pos.x, z: d.pos.z }, d.angle, 1.8);
          state.manTarget.set(spot.x, 0, spot.z);
          state.walking = true;
          beginHallReturn(d);
        }
      } else if (ex.phase === 'to-hall') {
        const d = ex.door;
        const spot = RoomManager.returnPlacement({ x: d.pos.x, z: d.pos.z }, d.angle, 1.8);
        if (Math.hypot(state.manPos.x - spot.x, state.manPos.z - spot.z) < 0.15) {
          finishRoomExit(false);
        }
      }
      const stalled = performance.now() - ex.lastMovedAt > 2000 && state.walking;
      if (state.exiting && (performance.now() - ex.startedAt > 8000 || stalled)) {
        console.warn('[hall3d] walk-out watchdog: finishing exit for', ex.key);
        finishRoomExit(true);
      }
    }
  }

  /* Keyboard walk (Fix 2): held WASD / arrows push his walk target; he
     walks there on his own (the walking branch above) and the camera
     follows. Never while he is being dragged or the chain is held. */
  if (state.keys && !state.manDragging && !state.chainDrag && !state.roomPanelOpen &&
      (state.keys.ArrowUp || state.keys.w || state.keys.ArrowDown || state.keys.s ||
       state.keys.ArrowLeft || state.keys.a || state.keys.ArrowRight || state.keys.d)) {
    const step = 2.2 * dt;
    const _kr = inRoom();
    if (_kr) {
      /* Inside a 3D room the keys move him in room-local axes:
         Up/W deeper into the room (toward the furniture), Down/S
         back toward the door, Left/Right across the room. The exit
         is the small pad in a front corner, not the doorway — so
         there is no funnel to the doorway centre any more; walk to
         the pad (or tap it, or use the back button) to leave. */
      let mx = 0, mz = 0;
      if (state.keys.ArrowUp || state.keys.w) mz += step;
      if (state.keys.ArrowDown || state.keys.s) mz -= step;
      if (state.keys.ArrowLeft || state.keys.a) mx -= step;
      if (state.keys.ArrowRight || state.keys.d) mx += step;
      if (mx !== 0 || mz !== 0) {
        const local = _kr.group.worldToLocal(state.manTarget.clone());
        local.x = clamp(local.x + mx, -3.1, 3.1);
        local.z = clamp(local.z + mz, 0.2, 4.95);
        const wpt = _kr.group.localToWorld(local);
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
    applyMobileCamera(false, dt);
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

  /* 3D room camera (Phase 4): the camera sits at the doorway and
     looks into the room, panning sideways with the man and tracking
     him (look 75% toward him), so the furniture he stands next to
     stays in frame on a phone. Frozen while an object panel is
     open. Near the door it swings back through the doorway and turns
     onto the man, so he stays in frame all the way to the exit pad —
     he must never walk out of view unseen on the way out. The swing
     passes through the doorway opening (camera drops to y 1.9), never
     through the lintel above it. */
  const _rc = inRoom();
  if (_rc && !state.camAnim && !state.roomPanelOpen) {
    const local = _rc.group.worldToLocal(state.manPos.clone());
    /* Pan + track (Phase 4, portrait fix): the camera pans sideways
       with the man and its look target tracks him (75% toward him
       even mid-room), so the furniture he stands next to is in
       frame on a phone. The old 0.55/±1.2 pan with a centre-biased
       look left the far back corners and the side walls outside the
       narrow portrait frame even when he stood right at them — the
       sim test proved it (rooms-collision-sim-test.js). Entry
       framing is unchanged: at the doorway local.x is 0, so the
       camera and look sit exactly where framingFor puts them. */
    const cx = clamp(local.x * 0.65, -1.5, 1.5);
    const nearDoor = clamp((1.8 - local.z) / 1.2, 0, 1);
    const framing = state.managers ? state.managers.camera.framingFor(_rc.key, state.isPortrait) : null;
    const eCamY = framing ? framing.entryCam[1] : 2.5;
    const eCamZ = framing ? framing.entryCam[2] : 0.7;
    const eLookY = framing ? framing.entryLook[1] : 1.0;
    const eLookZ = framing ? framing.entryLook[2] : 4.5;
    const dollyZ = framing && framing.dollyZ !== undefined ? framing.dollyZ : -0.3;
    /* Portrait establishing view (Step 5, Jan 1): on the phone the old
       entry framing put the camera 0.7 m behind the man, so he filled
       the frame and the benches sat outside the narrow portrait FOV —
       the room read as a blank wall on entry, and walking back to the
       doorway brought the blank wall back. While he is near the door
       and NOT heading for the exit pad, the camera stays back in the
       hall (z eCamZ, dollying to dollyZ as he nears the door), low
       (y eCamY), and looks at the room (the benches), not at him —
       he sits in the lower frame, the benches fill the upper frame.
       Heading for the pad (or walking out) keeps the old swing below,
       so he stays in frame all the way out. Desktop is unchanged. */
    const tLocal = _rc.group.worldToLocal(state.manTarget.clone());
    const headingToExit = _rc.exit && Math.hypot(tLocal.x - _rc.exit.x, tLocal.z - _rc.exit.z) < 1.0;
    const establishing = state.isPortrait && nearDoor > 0.15 && !state.exiting && !headingToExit;
    let camPos, look;
    if (establishing) {
      camPos = _rc.group.localToWorld(new THREE.Vector3(
        cx * (1 - nearDoor * 0.5), eCamY, lerp(eCamZ, dollyZ, nearDoor)));
      look = _rc.group.localToWorld(new THREE.Vector3(
        lerp(cx * 0.6, local.x, 0.75), eLookY, eLookZ));
    } else {
      camPos = _rc.group.localToWorld(new THREE.Vector3(
        cx * (1 - nearDoor * 0.5), lerp(eCamY, 1.9, nearDoor), lerp(eCamZ, -0.3, nearDoor)));
      look = _rc.group.localToWorld(new THREE.Vector3(
        lerp(cx * 0.6, local.x, Math.max(nearDoor, 0.75)), eLookY, lerp(eLookZ, local.z, nearDoor)));
    }
    const im = state.managers ? state.managers.input : null;
    const k = im ? im.followEase(dt, Math.min(1, dt * 3)) : Math.min(1, dt * 3);
    state.camera.position.lerp(camPos, k);
    state.camLook.lerp(look, k);
    state.camera.lookAt(state.camLook);
  }

  /* Small-exit trigger (Phase 4): when he is inside the room, the
     panel is closed and he has walked onto the small exit pad (or
     within a hand's breadth of it, with his target on the pad — so
     merely passing near the pad on the way to a bench never exits),
     the walk-out starts (beginRoomExit) — he walks to the doorway
     and through it under collision, he is not teleported out. The
     #cwBack button is the always-available alternative. */
  if (_rc && !state.roomPanelOpen && !state.camAnim && !state.exiting) {
    const local = _rc.group.worldToLocal(state.manPos.clone());
    const tLocal = _rc.group.worldToLocal(state.manTarget.clone());
    if (Math.hypot(local.x - _rc.exit.x, local.z - _rc.exit.z) < _rc.exit.half + 0.2 &&
        Math.hypot(tLocal.x - _rc.exit.x, tLocal.z - _rc.exit.z) < 1.0) {
      beginRoomExit();
    }
  }

  /* Playable Resume orbs (Phase 4): proximity collects an orb the man
     walks over; tapping one opens its section panel. Collected orbs
     stay collected across visits (LocalStorage, shared with the 2D
     game). The room's onTick bobs the uncollected orbs. */
  if (_rc && _rc.key === 'resume' && _rc.descriptor) {
    const reduced = state.managers ? state.managers.input.reducedMotion : false;
    if (_rc.descriptor.onTick) _rc.descriptor.onTick(dt, state.elapsed || 0, reduced);
    if (!_rc.descriptor.orbs || !state.man) {} else {
      const local = _rc.group.worldToLocal(state.manPos.clone());
      for (const orb of _rc.descriptor.orbs) {
        if (orb.collected) continue;
        if (Math.hypot(local.x - orb.x, local.z - orb.z) < 0.8) collectOrb(orb.label);
      }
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
  /* Door dwell (D-6.1 rework): checkDoors runs EVERY tick now. The
     windowed dwell inside it is the guard — he must stay within
     0.08 m of a smoothed centre for 220 ms with the pointer still
     within 10 px — so a sweep past a door cannot open it and a held
     drag at a door can. The old gate `(state._movedThisTick || 0) <
     0.01` was jitter-fragile (a held touch pointer jitters ~0.015
     m/tick at a door's depth, above the gate, so the dwell reset
     every tick and no door ever opened live); _movedThisTick is kept
     as a diagnostic only. */
  if (state.man) checkDoors(false);
  /* Headline wall panel (D-6.4): redraw the canvas only when the
     display strings changed; hide the panel inside rooms/worlds. */
  updateHeadlinePanel();
  updateOverlays();
  if (!state.noRender) state.renderer.render(state.scene, state.camera);
}

/* ---------------- boot ---------------- */
init().catch((err) => bail('init failed', err));
