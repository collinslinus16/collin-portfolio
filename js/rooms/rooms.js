/* js/rooms/rooms.js — Phase 4 room builders (part 1 of 2 in this file).
   ------------------------------------------------------------------
   Nine real 3D interiors + the Coursework rebuild, in Phase 4 order:
   AI Making, Coursework, Academic, Experience & Opportunities,
   Contact, Playable Resume, GitHub, My Brain, Journey. Every room
   is built from Three.js primitives + canvas textures (room-kit.js)
   from the numbers in room-data.js — no new binaries, no invented
   content. Data comes from ctx.data ({grades, journey, github},
   the DataManager single read path) with exact-JSON fallbacks for
   the load race only; missing data stays an EMPTY LABELLED space.

   A built room descriptor:
     { key, group, collision, hitMeshes, exit, orbs, snapshot,
       screens, gridHit, refresh(data), onTick(dt, t, reduced) }
   hitMeshes carry userData.roomId (the InteractionManager id) and
   an optional userData.onHit(hit) for taps that need the hit point
   (GitHub grid day lookup, orb collection).

   The hall (hall3d.js) owns entry/exit/camera/movement; builders
   only own the interior. Panels (the text shown when using an
   object) live in room-panels.js.
   ------------------------------------------------------------------ */

import * as THREE from 'three';
import {
  ROOM_DIMS, ROOM_DEFS, RESUME_ORBS, JOURNEY_ARC,
} from './room-data.js';
import {
  makeCanvas, canvasTexture, labelTexture, textBoard, wallBoard,
  makeShell, buildBench, buildDesk, buildPedestal, buildExitPad,
  buildRoomCollision, makeOrb,
} from './room-kit.js';

/* ---------- exact-JSON fallbacks (load race only) ---------- */
export const GRADES_FALLBACK = {
  gpa: '3.76',
  fall2026: { courses: [
    { code: 'COMM 2000', grade: 'A+', skill: 'Professional communication', title: 'Communicating Across Contexts' },
    { code: 'COMP 1234', grade: 'A', skill: 'HTML · CSS · JavaScript', title: 'Introduction to Web Development' },
    { code: 'COMP 1151', grade: 'A−', skill: 'Hardware · OS · troubleshooting', title: 'IT Essentials' },
    { code: 'COMP 1236', grade: 'B', skill: 'Debugging & algorithms', title: 'Fundamentals of Computing Logic' },
    { code: 'MATH 1162', grade: 'A', skill: 'Math for computing', title: 'Math for Computer Technology I' },
    { code: 'COMP 1238', grade: 'A', skill: 'Data management & SQL', title: 'Introduction to Data Management' },
  ] },
  winter2027: { courses: [
    { code: 'COMP 1250', status: 'In progress' },
    { code: 'COMP 1176', status: 'In progress' },
    { code: 'COMP 3044', status: 'In progress' },
    { code: 'MATH 1172', status: 'In progress' },
    { code: 'GSSC 1027', status: 'In progress' },
    { code: 'COMP 3105', status: 'In progress' },
  ], status: 'In progress · Jan–Apr 2027' },
};

const JOURNEY_FALLBACK = { stations: [
  { name: 'Dar es Salaam', short: 'Dar es Salaam', artifact: { title: 'Dar es Salaam', text: 'Born and raised in Dar es Salaam, Tanzania. Everything I build still starts there.' } },
  { name: 'E&C Luxe', short: 'E&C Luxe', artifact: { title: 'E&C Luxe — Retail Assistant · Apr–Dec 2025', text: 'Learned to sell, serve and read a customer face to face.' } },
  { name: 'LALCE', short: 'LALCE', artifact: { title: 'LALCE — Procurement Apprentice', text: 'Learned how buying, stock and suppliers actually work.' } },
  { name: 'Toronto', short: 'Toronto', artifact: { title: 'Toronto — arrived', text: 'Moved to Toronto to study Computer Systems Technician — new country, new start.' } },
  { name: 'Welcome Desk', short: 'Welcome Desk', artifact: { title: 'Welcome Desk — Student Ambassador', text: 'Starting January 2027 — the first friendly face new students meet on campus.' } },
  { name: 'Summer 2027', short: 'Summer 2027', artifact: { title: 'Summer 2027 — the next chapter', text: 'Continuing technical development, Summer 2027 internship interests, future projects, professional direction.' } },
] };

export function gradesOf(data) {
  return (data && data.grades && data.grades.fall2026) ? data.grades : GRADES_FALLBACK;
}
export function journeyOf(data) {
  return (data && data.journey && Array.isArray(data.journey.stations)) ? data.journey : JOURNEY_FALLBACK;
}

/* ---------- shared placement helpers ---------- */
/* Place a built object in the room, register its interaction, and
   collect its hit meshes. `place` is per-builder sugar over the
   same three steps. */
function placeInRoom(desc, built, x, z, rotY, roomId, highlight) {
  built.group.position.set(x, 0, z);
  if (rotY !== undefined) built.group.rotation.y = rotY;
  desc.group.add(built.group);
  (built.hitMeshes || []).forEach((m) => {
    m.userData.roomId = roomId;
    desc.hitMeshes.push(m);
  });
  if (roomId && desc.ctx.register) {
    desc.ctx.register(roomId, {
      onUse: () => desc.ctx.openPanel(roomId),
      onHover: highlight ? () => highlight(true) : null,
      onUnhover: highlight ? () => highlight(false) : null,
    });
  }
  return built;
}

/* Finish a room: position the group at the door, build collision,
   add the small exit pad, and return the descriptor. */
function finishRoom(desc, door) {
  desc.group.position.copy(door.pos);
  desc.group.rotation.y = Math.PI - door.angle;
  desc.group.updateMatrixWorld(true);
  desc.collision = buildRoomCollision(desc.group, { key: desc.key, solids: ROOM_DEFS[desc.key].solids });
  /* Small exit pad in its front corner (room-data.js). */
  const exit = buildExitPad();
  exit.group.position.set(ROOM_DEFS[desc.key].exit.x, 0, ROOM_DEFS[desc.key].exit.z);
  exit.group.rotation.y = Math.PI; /* sign faces the room */
  desc.group.add(exit.group);
  exit.hitMeshes.forEach((m) => {
    m.userData.roomId = 'exit';
    m.userData.onHit = () => desc.ctx.walkToExit && desc.ctx.walkToExit();
    desc.hitMeshes.push(m);
  });
  if (desc.ctx.register) {
    desc.ctx.register('exit', {
      onUse: () => { if (desc.ctx.walkToExit) desc.ctx.walkToExit(); },
      onHover: null, onUnhover: null,
    });
  }
  desc.exit = ROOM_DEFS[desc.key].exit;
  return desc;
}

function newDesc(ctx, key, door) {
  return {
    key, ctx, door, group: null, collision: null, hitMeshes: [],
    exit: null, orbs: null, snapshot: null, screens: {}, gridHit: null,
    refresh() {}, onTick() {},
  };
}

/* ---------- screen painters (canvas textures on monitors) ---------- */
function paintScreenBase(g, W, H, title) {
  g.fillStyle = '#0d120d'; g.fillRect(0, 0, W, H);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#9be9a8'; g.font = '700 38px ui-monospace, monospace';
  g.fillText(title, 48, 62);
}

/* ---- AI MAKING ---- */
function drawCalelScreen(g, W, H) {
  paintScreenBase(g, W, H, 'CALEL AI — scripted demo');
  g.fillStyle = '#e6e1d3'; g.font = '400 28px ui-monospace, monospace';
  const lines = [
    'Ask a starter question.',
    '',
    'What is CALEL AI?',
    'What is ATLAS?',
    'What can you build?',
    '',
    'Scripted demonstration —',
    'predefined responses,',
    'not a live AI connection.',
  ];
  lines.forEach((l, i) => g.fillText(l, 48, 130 + i * 44));
}

function drawAtlasScreen(g, W, H) {
  paintScreenBase(g, W, H, 'ATLAS — size vs speed');
  g.fillStyle = '#e6e1d3'; g.font = '400 28px ui-monospace, monospace';
  const lines = [
    'Local AI models, on my own',
    'machine with Ollama.',
    '',
    'Drag the slider in the panel:',
    'smaller = faster + lighter,',
    'bigger = deeper + more power.',
    '',
    'Models run locally —',
    'no cloud needed.',
  ];
  lines.forEach((l, i) => g.fillText(l, 48, 130 + i * 44));
}

function drawPortfolioScreen(g, W, H) {
  paintScreenBase(g, W, H, 'PORTFOLIO — how it was built');
  g.fillStyle = '#e6e1d3'; g.font = '400 28px ui-monospace, monospace';
  const lines = [
    'HTML · CSS · JavaScript',
    'Three.js · Canvas',
    '',
    'One walkable hall,',
    'ten doors, ten real rooms.',
    '',
    'Drag the stick man to a door —',
    'he opens it himself.',
  ];
  lines.forEach((l, i) => g.fillText(l, 48, 130 + i * 44));
}

function buildAI(ctx, door) {
  const desc = newDesc(ctx, 'ai', door);
  const group = makeShell(ctx, {
    wallColor: 0x2b3440, floorColor: 0x3a4149, ceilColor: 0x232a33,
    lightColor: 0x9fd8ff, stripColor: 0xbfe6ff,
  });
  desc.group = group;
  const screens = {
    calel: makeCanvas(1024, 640),
    atlas: makeCanvas(1024, 640),
    portfolio: makeCanvas(1024, 640),
  };
  drawCalelScreen(screens.calel.getContext('2d'), 1024, 640);
  drawAtlasScreen(screens.atlas.getContext('2d'), 1024, 640);
  drawPortfolioScreen(screens.portfolio.getContext('2d'), 1024, 640);
  /* Three workbenches across the back wall, facing the doorway. */
  placeInRoom(desc, buildBench('calel', 'CALEL AI', screens.calel, { woodColor: 0x2f3a46 }),
    -2.2, 4.9, Math.PI, 'calel',
    (on) => { /* highlight handled by bench top emissive */ });
  placeInRoom(desc, buildBench('atlas', 'ATLAS', screens.atlas, { woodColor: 0x2f3a46 }),
    0, 4.9, Math.PI, 'atlas');
  placeInRoom(desc, buildBench('portfolio', 'PORTFOLIO', screens.portfolio, { woodColor: 0x2f3a46 }),
    2.2, 4.9, Math.PI, 'portfolio');
  /* Experiment shelf on the right wall: Hand Figure Filter + the
     SPIDERBALL prototype note, kept separate from the AI demos. */
  const shelf = new THREE.Group();
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.6 });
  const shelfBoard = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 1.8), shelfMat);
  shelfBoard.position.set(0, 1.4, 0);
  shelfBoard.castShadow = true;
  shelf.add(shelfBoard);
  const shelfBoard2 = shelfBoard.clone();
  shelfBoard2.position.y = 2.0;
  shelf.add(shelfBoard2);
  [-0.7, 0.7].forEach((z) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.1, 0.06), shelfMat);
    post.position.set(0, 1.05, z);
    shelf.add(post);
  });
  const hfLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 0.4),
    new THREE.MeshStandardMaterial({ map: labelTexture('HAND FIGURE FILTER', { fontPx: 64 }), roughness: 0.7 }));
  hfLabel.position.set(-0.26, 1.75, 0);
  hfLabel.rotation.y = -Math.PI / 2;
  shelf.add(hfLabel);
  const sbLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 0.4),
    new THREE.MeshStandardMaterial({ map: labelTexture('SPIDERBALL · PROTOTYPE', { fontPx: 58 }), roughness: 0.7 }));
  sbLabel.position.set(-0.26, 1.15, 0);
  sbLabel.rotation.y = -Math.PI / 2;
  shelf.add(sbLabel);
  shelf.userData.key = 'experiments';
  placeInRoom(desc, { group: shelf, hitMeshes: [shelfBoard, shelfBoard2, hfLabel, sbLabel] },
    2.95, 2.6, 0, 'experiments');
  /* Angel Collection case-study board on the left wall. */
  const shopBoard = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#f8f5ee'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a2620'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '700 52px system-ui, sans-serif';
    g.fillText('ANGEL COLLECTION', 48, 84);
    g.font = '400 34px system-ui, sans-serif';
    g.fillStyle = '#5a5344';
    g.fillText('The online shop I built for my', 48, 160);
    g.fillText("mum's boutique in Dar es Salaam.", 48, 208);
    g.fillStyle = '#2a2620'; g.font = '700 36px system-ui, sans-serif';
    g.fillText('angelcollection.github.io', 48, 300);
    g.font = '400 30px system-ui, sans-serif';
    g.fillStyle = '#5a5344';
    g.fillText('Real shop, real products —', 48, 380);
    g.fillText('tap to open it. Prices shown', 48, 424);
    g.fillText('only where the shop lists them.', 48, 468);
    g.fillStyle = '#8a8371'; g.font = '400 26px system-ui, sans-serif';
    g.fillText('Applied work — not a flagship.', 48, 560);
  });
  const shopMesh = wallBoard(1.9, 1.19, shopBoard.texture, -3.66, 1.9, 2.8);
  shopMesh.rotation.y = Math.PI / 2; /* faces into the room from the left wall */
  shopMesh.userData.roomId = 'shop';
  desc.group.add(shopMesh);
  desc.hitMeshes.push(shopMesh);
  if (ctx.register) ctx.register('shop', { onUse: () => ctx.openPanel('shop') });
  desc.screens = { calel: screens.calel, atlas: screens.atlas, portfolio: screens.portfolio };
  return finishRoom(desc, door);
}

/* ---- COURSEWORK (rebuild — fixes D-11/D-12, R11) ---- */
/* Redrawn topology (R11/V9): Internet -> Router -> Switch ->
   PC 1, PC 2 and Printer. The old diagram wrongly connected the
   workstations directly to the router — it is not reproduced. */
export function drawCWNetScreen(g, W, H) {
  g.fillStyle = '#101a12'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#9be9a8'; g.font = '700 40px ui-monospace, monospace';
  g.fillText('NETWORKS — mini topology', W / 2, 52);
  g.strokeStyle = '#9be9a8'; g.lineWidth = 3;
  g.beginPath();
  g.moveTo(512, 152); g.lineTo(512, 208);   /* Internet -> Router */
  g.moveTo(512, 264); g.lineTo(512, 348);   /* Router -> Switch */
  g.moveTo(512, 404); g.lineTo(160, 448);   /* Switch -> PC 1 */
  g.moveTo(512, 404); g.lineTo(512, 448);   /* Switch -> PC 2 */
  g.moveTo(512, 404); g.lineTo(864, 448);   /* Switch -> Printer */
  g.stroke();
  const box = (x, y, w, h, label) => {
    g.fillStyle = '#2c4632'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#9be9a8'; g.lineWidth = 3; g.strokeRect(x, y, w, h);
    g.fillStyle = '#f4f1e8'; g.font = '700 30px ui-monospace, monospace';
    g.fillText(label, x + w / 2, y + h / 2 + 2);
  };
  box(412, 96, 200, 56, 'Internet');
  box(412, 208, 200, 56, 'Router');
  box(412, 348, 200, 56, 'Switch');
  box(70, 448, 180, 56, 'PC 1');
  box(422, 448, 180, 56, 'PC 2');
  box(774, 448, 180, 56, 'Printer');
  g.fillStyle = '#e6e1d3'; g.font = '400 25px ui-monospace, monospace';
  g.fillText('Internet → Router → Switch → PCs + Printer.', W / 2, 556);
  g.fillText("The shape of every small network I've built in the lab.", W / 2, 588);
  g.fillStyle = '#8a8371'; g.font = '400 22px ui-monospace, monospace';
  g.fillText('Diagram only — no live network data behind this bench.', W / 2, 622);
}

export function drawCWLinuxScreen(g, W, H, lastCmd) {
  g.fillStyle = '#0d120d'; g.fillRect(0, 0, W, H);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#9be9a8'; g.font = '700 38px ui-monospace, monospace';
  g.fillText('LINUX — try the terminal', 48, 62);
  const PROMPT = 'collin@portfolio:~$ ';
  let y = 132;
  const cmdLine = (cmd) => {
    g.font = '400 28px ui-monospace, monospace';
    g.fillStyle = '#9be9a8';
    g.fillText(PROMPT, 48, y);
    const pw = g.measureText(PROMPT).width;
    g.fillStyle = '#e6e1d3';
    g.fillText(cmd, 48 + pw, y);
    y += 44;
  };
  const outLine = (text, color) => {
    g.font = '400 28px ui-monospace, monospace';
    g.fillStyle = color || '#9be9a8';
    g.fillText(text, 48, y);
    y += 44;
  };
  cmdLine('ls');
  outLine('atlas  calel-ai  hand-filter  portfolio  shop');
  cmdLine('whoami');
  outLine('collin');
  cmdLine('cat skills.txt');
  outLine('HTML  CSS  JavaScript  Python  Power BI');
  outLine('Git  Linux  SQL');
  cmdLine('pwd');
  outLine('/home/collin');
  if (lastCmd) {
    cmdLine(lastCmd.cmd);
    outLine(lastCmd.out);
  }
  g.fillStyle = '#8a8371'; g.font = '400 24px ui-monospace, monospace';
  g.fillText('JavaScript simulation with canned commands — not a real shell.', 48, H - 32);
}

/* SQL bench rows: the 5 Fall 2026 rows with a grade starting 'A',
   A+ first, then A, then A− (JSON order inside a grade). */
export function cwSQLRows(grades) {
  const g = grades || GRADES_FALLBACK;
  const rank = { 'A+': 0, 'A': 1, 'A−': 2 };
  return g.fall2026.courses
    .filter((c) => typeof c.grade === 'string' && c.grade.charAt(0) === 'A')
    .map((c) => ({ code: c.code, grade: c.grade }))
    .sort((a, b) => (rank[a.grade] === undefined ? 9 : rank[a.grade]) -
                    (rank[b.grade] === undefined ? 9 : rank[b.grade]));
}

export function drawCWSqlScreen(g, W, H, grades, rows, note) {
  g.fillStyle = '#0d120d'; g.fillRect(0, 0, W, H);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#9be9a8'; g.font = '700 38px ui-monospace, monospace';
  g.fillText('COMP 1238 — SQL preview', 48, 56);
  /* Four queries (Dec 31): the panel used to show one. Q1's WHERE is
     LIKE 'A%' so it returns exactly the five A-rows below (the old
     >= 'A' would also match the B row). All four run against the real
     fall_2026 grades in data/grades.json: 6 courses, 5 A-rows, the one
     B is COMP 1236, grouped counts A+ 1 · A 3 · A− 1 · B 1. */
  g.fillStyle = '#e6e1d3'; g.font = '400 30px ui-monospace, monospace';
  const q = ['SELECT course, grade', 'FROM fall_2026', "WHERE grade LIKE 'A%'", 'ORDER BY grade;'];
  q.forEach((line, i) => g.fillText(line, 48, 100 + i * 30));
  let y = 224;
  g.fillStyle = '#9be9a8'; g.font = '700 26px ui-monospace, monospace';
  g.fillText('COURSE', 48, y); g.fillText('GRADE', 560, y);
  y += 12;
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(48, y); g.lineTo(W - 48, y); g.stroke();
  y += 26;
  g.font = '400 26px ui-monospace, monospace';
  (rows || cwSQLRows(grades)).forEach((r) => {
    g.fillStyle = '#e6e1d3'; g.fillText(r.code, 48, y);
    g.fillStyle = '#ffd479'; g.fillText(r.grade, 560, y);
    y += 26;
  });
  g.font = '400 24px ui-monospace, monospace';
  g.fillStyle = '#8a8371'; g.fillText('-- 2 · How many courses?', 48, 398);
  g.fillStyle = '#e6e1d3'; g.fillText('SELECT COUNT(*) AS total FROM fall_2026;', 48, 424);
  g.fillStyle = '#9be9a8'; g.fillText('→ 6', 760, 424);
  g.fillStyle = '#8a8371'; g.fillText('-- 3 · The one B', 48, 450);
  g.fillStyle = '#e6e1d3'; g.fillText("SELECT course FROM fall_2026 WHERE grade = 'B';", 48, 476);
  g.fillStyle = '#9be9a8'; g.fillText('→ COMP 1236', 700, 476);
  g.fillStyle = '#8a8371'; g.fillText('-- 4 · Grades, grouped', 48, 502);
  g.fillStyle = '#e6e1d3'; g.fillText('SELECT grade, COUNT(*) n FROM fall_2026 GROUP BY grade;', 48, 528);
  g.fillStyle = '#9be9a8'; g.fillText('→ A+ 1 · A 3 · A− 1 · B 1', 48, 554);
  g.fillStyle = '#8a8371'; g.font = '400 22px ui-monospace, monospace';
  g.fillText(note || 'Rendered live from data/grades.json.', 48, H - 32);
}

export function drawCWWebScreen(g, W, H) {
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

/* ---- Coursework lab props (Step 9, Jan 1) ----
   Real lab objects on each bench, built from Three.js primitives
   only (Box, Cylinder, Torus) — no external asset, no download, so
   this step uses no CC0 asset at all. Every prop sits on the bench
   top (surface y = 0.99) in bench-local coords, inside the bench's
   1.9 x 0.8 footprint, so it rides on the bench's existing
   collision solid (ROOM_DEFS coursework) and changes no collider,
   no hitMesh and no screen. The small detail meshes (port lights,
   power light, coffee, phone screen, book covers) sit on or against
   their main prop and never extend past the bench. */
function buildLabProps(key) {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08d4f, roughness: 0.5 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xfbf8f1, roughness: 0.7 });
  const green = new THREE.MeshStandardMaterial({ color: 0x1d3a24, roughness: 0.6 });
  const light = new THREE.MeshStandardMaterial({ color: 0x9be9a8, emissive: 0x9be9a8, emissiveIntensity: 1.2 });
  const box = (w, h, d, mat, x, y, z, ry) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    g.add(m);
    return m;
  };
  if (key === 'networks') {
    /* Router with four port lights, right side of the bench. */
    box(0.45, 0.10, 0.28, dark, 0.70, 1.04, -0.10);
    [0.52, 0.60, 0.68, 0.76].forEach((x) => box(0.03, 0.02, 0.01, light, x, 1.04, 0.045));
    /* Coiled cable, left side, lying flat. */
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 10, 24), dark);
    coil.position.set(-0.68, 1.015, 0.18);
    coil.rotation.x = Math.PI / 2;
    g.add(coil);
  }
  if (key === 'linux') {
    /* Tower PC, right side; power light on its front face. */
    box(0.22, 0.50, 0.40, dark, 0.72, 1.24, 0.05);
    box(0.02, 0.02, 0.01, light, 0.72, 1.40, 0.255);
    /* Closed notebook, left side: dark cover, cream pages. */
    box(0.31, 0.006, 0.23, dark, -0.65, 0.993, 0.15);
    box(0.30, 0.014, 0.22, cream, -0.65, 1.003, 0.15);
  }
  if (key === 'sql') {
    /* Two books, stacked and slightly turned; a mug of coffee. */
    box(0.34, 0.04, 0.24, green, 0.68, 1.01, 0.12, 0.10);
    box(0.30, 0.04, 0.22, brass, 0.68, 1.05, 0.12, -0.12);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.09, 20), cream);
    mug.position.set(-0.68, 1.035, 0.18);
    g.add(mug);
    const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.005, 20),
      new THREE.MeshStandardMaterial({ color: 0x2a1a0c, roughness: 0.4 }));
    coffee.position.set(-0.68, 1.078, 0.18);
    g.add(coffee);
  }
  if (key === 'webdev') {
    /* Phone lying flat, screen up; notebook, left side. */
    box(0.09, 0.012, 0.17, dark, 0.68, 1.00, 0.12, -0.2);
    box(0.08, 0.002, 0.15, light, 0.68, 1.007, 0.12, -0.2);
    box(0.32, 0.02, 0.24, dark, -0.65, 1.00, 0.15);
    box(0.30, 0.014, 0.22, cream, -0.65, 1.013, 0.15);
  }
  return g;
}

function buildCoursework(ctx, door) {
  const desc = newDesc(ctx, 'coursework', door);
  const group = makeShell(ctx, {
    wallColor: 0xefe8d8, floorColor: 0x9a7b52, ceilColor: 0xe3cf9f,
  });
  desc.group = group;
  const grades = gradesOf(ctx.data);
  const screens = {
    networks: makeCanvas(1024, 640),
    linux: makeCanvas(1024, 640),
    sql: makeCanvas(1024, 640),
    webdev: makeCanvas(1024, 640),
  };
  drawCWNetScreen(screens.networks.getContext('2d'), 1024, 640);
  drawCWLinuxScreen(screens.linux.getContext('2d'), 1024, 640, null);
  drawCWSqlScreen(screens.sql.getContext('2d'), 1024, 640, grades, null, null);
  drawCWWebScreen(screens.webdev.getContext('2d'), 1024, 640);
  desc.screens = {
    linux: { canvas: screens.linux, redraw: (lastCmd) => {
      drawCWLinuxScreen(screens.linux.getContext('2d'), 1024, 640, lastCmd || null);
    } },
    sql: { canvas: screens.sql, redraw: (rows, note) => {
      drawCWSqlScreen(screens.sql.getContext('2d'), 1024, 640, gradesOf(ctx.data), rows, note);
    } },
  };
  /* Four workstations, all facing the doorway. Networking + Linux
     on the back wall (now AT the wall: z 5.0, bench depth 0.8, back
     wall at 5.5 — 0.1 m gap, not ~12 cm off it); SQL + Web dev
     flanking the centre aisle mid-room. Plaques are mounted on
     posts (room-kit buildBench) — no floating planes. */
  const placeBench = (key, label, x, z) => {
    const b = buildBench(key, label, screens[key]);
    /* Step 9 (Jan 1): real lab objects on the bench — router, tower,
       books, mug, phone, notebooks. They ride on the bench top in
       bench-local coords, inside the bench's existing collision
       solid, so collision, hitMeshes and screens are unchanged. */
    b.group.add(buildLabProps(key));
    const built = placeInRoom(desc, b, x, z, Math.PI, key,
      (on) => { if (b.topMat) b.topMat.emissive.setHex(on ? 0x2a1f0d : 0x000000); });
    if (key === 'sql') desc.screens.sql.tex = b.tex;
    if (key === 'linux') desc.screens.linux.tex = b.tex;
    return built;
  };
  placeBench('networks', 'NETWORKING', -2.2, 5.0);
  placeBench('linux', 'LINUX', 2.2, 5.0);
  placeBench('sql', 'SQL', -2.4, 3.8);
  placeBench('webdev', 'WEB DEV', 2.4, 3.8);
  /* Chalkboard on the back wall, between the two back benches. */
  const boardC = makeCanvas(1024, 640);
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
  const board = wallBoard(1.7, 1.06, canvasTexture(boardC), 0, 2.0, ROOM_DIMS.d - 0.09);
  desc.group.add(board);
  /* Learning wall: the six Fall 2026 courses on the left wall —
     selected coursework with real grades (V11 files still open;
     the wall shows only what data/grades.json verifies). */
  const lw = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#f8f5ee'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a2620'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '700 44px system-ui, sans-serif';
    g.fillText('LEARNING WALL — FALL 2026', 48, 76);
    g.font = '400 30px ui-monospace, monospace';
    let y = 140;
    grades.fall2026.courses.forEach((c) => {
      g.fillStyle = '#2a2620';
      g.fillText(c.code + '  ' + c.title, 48, y);
      g.fillStyle = '#8a6f2f';
      g.fillText(c.grade, 880, y);
      y += 52;
    });
    g.fillStyle = '#8a8371'; g.font = '400 26px system-ui, sans-serif';
    g.fillText('Tap any course in the Academic room', 48, 560);
    g.fillText('for what it unlocked.', 48, 596);
  });
  const lwMesh = wallBoard(1.9, 1.19, lw.texture, -3.66, 1.9, 2.8);
  lwMesh.rotation.y = Math.PI / 2;
  lwMesh.userData.roomId = 'learning';
  desc.group.add(lwMesh);
  desc.hitMeshes.push(lwMesh);
  if (ctx.register) ctx.register('learning', { onUse: () => ctx.openPanel('learning') });
  /* Projects board on the right wall (Step 9, Jan 1): the four real
     repositories on the account, with their real URLs, the live shop
     and the honest note that no screenshots exist yet. Every repo,
     URL and description comes from the site's own GitHub room/panel
     — the one authoritative source — and nothing is invented. The
     text is the strong dark #2a2620 on #fbf8f1 (Step 7 bar, 14:1).
     The board mirrors the Learning Wall on the left wall. */
  const projects = [
    ['atlas-app', 'ATLAS, local AI', 'github.com/collinslinus16/atlas-app'],
    ['collin-portfolio', 'This portfolio + drivable 3D world', 'github.com/collinslinus16/collin-portfolio'],
    ['mynotes', 'My notes', 'github.com/collinslinus16/mynotes'],
    ['angelcollectiontz', 'Angel Collection shop', 'github.com/collinslinus16/angelcollectiontz'],
  ];
  const pb = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a2620'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '700 44px system-ui, sans-serif';
    g.fillText('PROJECTS — REAL WORK', 48, 76);
    let y = 140;
    projects.forEach(([name, what, url]) => {
      g.font = '700 32px system-ui, sans-serif';
      g.fillText(name + ' — ' + what, 48, y);
      g.font = '400 26px ui-monospace, monospace';
      g.fillText(url, 48, y + 36);
      y += 104;
    });
    g.font = '400 28px system-ui, sans-serif';
    g.fillText('Live shop: angelcollection.github.io', 48, 560);
    g.fillText('No screenshots yet — open the live project.', 48, 596);
  });
  const pbMesh = wallBoard(1.9, 1.19, pb.texture, 3.66, 1.9, 2.8);
  pbMesh.rotation.y = -Math.PI / 2;
  pbMesh.userData.roomId = 'projects';
  desc.group.add(pbMesh);
  desc.hitMeshes.push(pbMesh);
  if (ctx.register) ctx.register('projects', { onUse: () => ctx.openPanel('projects') });
  return finishRoom(desc, door);
}

/* ---- ACADEMIC ---- */
function buildAcademic(ctx, door) {
  const desc = newDesc(ctx, 'academic', door);
  const group = makeShell(ctx, {
    wallColor: 0xf5efe2, floorColor: 0xd8cfbc, ceilColor: 0xe3cf9f,
    lightColor: 0xfff2dd,
  });
  desc.group = group;
  const grades = gradesOf(ctx.data);
  /* Centrepiece: GPA 3.76 / 4.0 on a pedestal, centre of the room. */
  const ped = buildPedestal(1.8, 1.0, 1.1, 0x8a6f4d);
  placeInRoom(desc, ped, 0, 3.2, 0, 'gpa');
  const gpaBoard = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#b9a86f'; g.lineWidth = 10; g.strokeRect(16, 16, 992, 608);
    g.fillStyle = '#2a2620'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 44px system-ui, sans-serif';
    g.fillText('COLLIN LINUS BACHWA', 512, 90);
    g.font = '700 200px system-ui, sans-serif';
    g.fillText('3.76', 512, 300);
    g.font = '700 64px system-ui, sans-serif';
    g.fillStyle = '#8a6f2f';
    g.fillText('/ 4.0', 512, 440);
    g.font = '400 40px system-ui, sans-serif';
    g.fillStyle = '#5a5344';
    g.fillText('Class of 2028', 512, 540);
  });
  const gpaMesh = wallBoard(1.7, 1.06, gpaBoard.texture, 0, 2.15, 3.2 - 0.52);
  /* The board faces the doorway (rotation.y = PI from wallBoard);
     it stands on the pedestal, facing entry. */
  gpaMesh.position.set(0, 2.15, 2.68);
  desc.group.add(gpaMesh);
  /* Transcript wall: six course plaques on the back wall. */
  const courseSpots = [
    [-2.4, 2.6], [0, 2.6], [2.4, 2.6],
    [-2.4, 1.5], [0, 1.5], [2.4, 1.5],
  ];
  grades.fall2026.courses.forEach((c, i) => {
    const [x, y] = courseSpots[i];
    const tex = labelTexture(c.code + '  ' + c.grade, { fontPx: 72 });
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.475),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
    plaque.position.set(x, y, ROOM_DIMS.d - 0.09);
    plaque.rotation.y = Math.PI;
    plaque.userData.roomId = 'course:' + c.code;
    desc.group.add(plaque);
    desc.hitMeshes.push(plaque);
    if (ctx.register) {
      ctx.register('course:' + c.code, { onUse: () => ctx.openPanel('course:' + c.code) });
    }
  });
  /* Skills wall on the left wall: education -> practical skill. */
  const skills = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a2620'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '700 44px system-ui, sans-serif';
    g.fillText('SKILLS WALL', 48, 76);
    g.font = '400 30px system-ui, sans-serif';
    const rows = [
      'Web development → HTML · CSS · JavaScript',
      'Data management → SQL · databases',
      'IT Essentials → hardware · OS · troubleshooting',
      'Computing logic → problem-solving · debugging',
      'Communication → professional communication',
    ];
    rows.forEach((r, i) => { g.fillStyle = '#2a2620'; g.fillText(r, 48, 150 + i * 58); });
    g.fillStyle = '#8a8371'; g.font = '400 26px system-ui, sans-serif';
    g.fillText('Only supported skills — from the courses above.', 48, 560);
  });
  const skillsMesh = wallBoard(1.9, 1.19, skills.texture, -3.66, 1.9, 2.8);
  skillsMesh.rotation.y = Math.PI / 2;
  skillsMesh.userData.roomId = 'skills';
  desc.group.add(skillsMesh);
  desc.hitMeshes.push(skillsMesh);
  if (ctx.register) ctx.register('skills', { onUse: () => ctx.openPanel('skills') });
  /* Modes board on the right wall: Fall 2026 / Winter 2027 /
     Road to April 2028 — the three gallery modes live in the panel. */
  const modes = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a2620'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '700 44px system-ui, sans-serif';
    g.fillText('THREE GALLERY MODES', 48, 76);
    g.font = '400 32px system-ui, sans-serif';
    g.fillText('1 · Fall 2026 — completed results', 48, 170);
    g.fillText('2 · Winter 2027 — in progress', 48, 240);
    g.fillText('3 · Road to April 2028', 48, 310);
    g.fillStyle = '#8a8371'; g.font = '400 28px system-ui, sans-serif';
    g.fillText('Tap to switch modes. Winter 2027', 48, 420);
    g.fillText('has codes only — no grades yet.', 48, 466);
    g.fillText('The timeline ends at graduation.', 48, 512);
  });
  const modesMesh = wallBoard(1.9, 1.19, modes.texture, 3.66, 1.9, 2.8);
  modesMesh.rotation.y = -Math.PI / 2;
  modesMesh.userData.roomId = 'modes';
  desc.group.add(modesMesh);
  desc.hitMeshes.push(modesMesh);
  if (ctx.register) ctx.register('modes', { onUse: () => ctx.openPanel('modes') });
  return finishRoom(desc, door);
}

/* ---- EXPERIENCE & OPPORTUNITIES ---- */
function buildExperience(ctx, door) {
  const desc = newDesc(ctx, 'internship', door);
  const group = makeShell(ctx, {
    wallColor: 0xe9e2cf, floorColor: 0x8a6f4d, ceilColor: 0xe3cf9f,
    lightColor: 0xfff2dd,
  });
  desc.group = group;
  /* Role Fit touchscreen: large monitor on a pedestal, centre. */
  const rf = buildPedestal(2.0, 0.9, 1.0, 0x5a4632);
  placeInRoom(desc, rf, 0, 3.6, 0, 'rolefit');
  const rfScreen = makeCanvas(1024, 640);
  const rg = rfScreen.getContext('2d');
  rg.fillStyle = '#141a16'; rg.fillRect(0, 0, 1024, 640);
  rg.fillStyle = '#9be9a8'; rg.textAlign = 'center'; rg.textBaseline = 'middle';
  rg.font = '700 56px system-ui, sans-serif';
  rg.fillText('ROLE FIT', 512, 90);
  rg.fillStyle = '#f4f1e8'; rg.font = '400 36px system-ui, sans-serif';
  rg.fillText('Pick the role you are hiring for', 512, 180);
  rg.fillText('and I will show you how I fit.', 512, 232);
  rg.fillStyle = '#9be9a8'; rg.font = '700 34px ui-monospace, monospace';
  rg.fillText('IT Support · Cloud & Systems', 512, 330);
  rg.fillText('Cybersecurity · Web & Full-Stack', 512, 384);
  rg.fillStyle = '#cfc9b8'; rg.font = '400 28px system-ui, sans-serif';
  rg.fillText('Tap the screen to choose a role.', 512, 480);
  const rfMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.12),
    new THREE.MeshBasicMaterial({ map: canvasTexture(rfScreen) }));
  rfMesh.position.set(0, 1.85, 3.6 - 0.47);
  rfMesh.rotation.y = Math.PI;
  rfMesh.userData.roomId = 'rolefit';
  desc.group.add(rfMesh);
  desc.hitMeshes.push(rfMesh);
  if (ctx.register) ctx.register('rolefit', { onUse: () => ctx.openPanel('rolefit') });
  /* Experience wall: four cards on the back wall (2 x 2). */
  const cards = [
    { id: 'exp:retail', label: 'RETAIL ASSISTANT', sub: 'Apr–Dec 2025' },
    { id: 'exp:lalce', label: 'PROCUREMENT APPRENTICE', sub: 'LALCE' },
    { id: 'exp:desk', label: 'WELCOME DESK AMBASSADOR', sub: 'from Jan 2027' },
    { id: 'exp:lead', label: 'LEADERSHIP & VOLUNTEERING', sub: 'English Club · UN Debate' },
  ];
  const cardSpots = [[-1.9, 2.6], [1.9, 2.6], [-1.9, 1.5], [1.9, 1.5]];
  cards.forEach((c, i) => {
    const [x, y] = cardSpots[i];
    const tex = labelTexture(c.label, { fontPx: 56 });
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.55),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
    plaque.position.set(x, y, ROOM_DIMS.d - 0.09);
    plaque.rotation.y = Math.PI;
    plaque.userData.roomId = c.id;
    desc.group.add(plaque);
    desc.hitMeshes.push(plaque);
    if (ctx.register) ctx.register(c.id, { onUse: () => ctx.openPanel(c.id) });
  });
  /* Availability board on the right wall. */
  const avail = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a2620'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '700 44px system-ui, sans-serif';
    g.fillText("WHAT I'M LOOKING FOR", 48, 76);
    g.font = '400 34px system-ui, sans-serif';
    g.fillText('Summer 2027 internship', 48, 170);
    g.fillText('Full-time · May–Aug 2027', 48, 226);
    g.fillText('Toronto', 48, 282);
    g.fillStyle = '#8a8371'; g.font = '400 28px system-ui, sans-serif';
    g.fillText('IT Support · Cloud & Systems', 48, 400);
    g.fillText('Cybersecurity · Web & Full-Stack', 48, 448);
  });
  const availMesh = wallBoard(1.9, 1.19, avail.texture, 3.66, 1.9, 2.8);
  availMesh.rotation.y = -Math.PI / 2;
  availMesh.userData.roomId = 'availability';
  desc.group.add(availMesh);
  desc.hitMeshes.push(availMesh);
  if (ctx.register) ctx.register('availability', { onUse: () => ctx.openPanel('availability') });
  /* Contact desk near the entrance, left. */
  const desk = buildDesk('contactdesk', 'CONTACT DESK', { w: 1.6, depth: 0.8 });
  placeInRoom(desc, desk, -2.6, 1.8, 0, 'contactdesk');
  return finishRoom(desc, door);
}

/* ---- CONTACT ---- */
function buildContact(ctx, door) {
  const desc = newDesc(ctx, 'contact', door);
  const group = makeShell(ctx, {
    wallColor: 0xf5efe2, floorColor: 0x9a7b52, ceilColor: 0xe3cf9f,
    lightColor: 0xffe6c0,
  });
  desc.group = group;
  /* Pegboard wall: warm cream with a brass-pin dot grid, back wall. */
  const peg = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#efe6d0'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#b08d4f';
    for (let x = 32; x < W; x += 64) {
      for (let y = 32; y < H; y += 64) {
        g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
      }
    }
    g.fillStyle = '#2a2620'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 54px system-ui, sans-serif';
    g.fillText('THE PEGBOARD', 512, 70);
    g.font = '400 30px system-ui, sans-serif';
    /* Step 7 (Jan 1): the subtitle was #5a5344 (6.13:1) — now the
       strong dark, 12.10:1, the same bar as the plaques. */
    g.fillStyle = '#2a2620';
    g.fillText('Everything is mounted here like brass nameplates.', 512, 580);
  });
  const pegMesh = wallBoard(3.4, 2.12, peg.texture, 0, 1.9, ROOM_DIMS.d - 0.09);
  desc.group.add(pegMesh);
  /* Seven peg cards on the board. */
  const pegs = [
    { id: 'peg:email', label: 'EMAIL', sub: 'collinslinus16@gmail.com' },
    { id: 'peg:github', label: 'GITHUB', sub: 'collinslinus16' },
    { id: 'peg:linkedin', label: 'LINKEDIN', sub: 'collin-bachwa' },
    { id: 'peg:instagram', label: 'INSTAGRAM', sub: '@collin_b17' },
    { id: 'peg:youtube', label: 'YOUTUBE', sub: '@Damari.1' },
    { id: 'peg:x', label: 'X', sub: '@willcoll5awx' },
    { id: 'peg:ambassador', label: 'AMBASSADOR', sub: '@seamly.art' },
  ];
  const pegSpots = [
    [-2.2, 2.5], [0, 2.5], [2.2, 2.5],
    [-2.2, 1.55], [0, 1.55], [2.2, 1.55],
    [0, 0.85],
  ];
  pegs.forEach((p, i) => {
    const [x, y] = pegSpots[i];
    const c = makeCanvas(1024, 256);
    const g = c.getContext('2d');
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, 1024, 256);
    g.strokeStyle = '#b08d4f'; g.lineWidth = 10; g.strokeRect(12, 12, 1000, 232);
    g.fillStyle = '#2a2620'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 62px system-ui, sans-serif';
    g.fillText(p.label, 512, 92);
    g.font = '400 52px ui-monospace, monospace';
    /* Step 7 (Jan 1): the card sub (email/handle) was #5a5344
       (7.19:1) — now the strong dark, 14.18:1, like the label. */
    g.fillStyle = '#2a2620';
    g.fillText(p.sub, 512, 180);
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.375),
      new THREE.MeshStandardMaterial({ map: canvasTexture(c), roughness: 0.7 }));
    card.position.set(x, y, ROOM_DIMS.d - 0.12);
    card.rotation.y = Math.PI;
    card.userData.roomId = p.id;
    desc.group.add(card);
    desc.hitMeshes.push(card);
    if (ctx.register) ctx.register(p.id, { onUse: () => ctx.openPanel(p.id) });
  });
  /* Message desk, centre: the four reasons live in its panel. */
  const desk = buildDesk('messagedesk', 'SEND A MESSAGE', { w: 1.8, depth: 0.8 });
  placeInRoom(desc, desk, 0, 3.0, 0, 'messagedesk');
  return finishRoom(desc, door);
}

/* ---- PLAYABLE RESUME ---- */
const ORB_COLORS = {
  Education: 0x9be9a8, Results: 0xffd479, Experience: 0x7fb8ff,
  Projects: 0xff9d7a, 'Creator Work': 0xd8a0ff, Direction: 0x7ff0d4,
};
const SNAPSHOT_LINES = {
  Education: 'Computer Systems Technician (T141) · GPA 3.76 / 4.0 · Class of 2028',
  Results: 'Fall 2026: COMM 2000 A+ · COMP 1234 A · COMP 1151 A− · COMP 1236 B · MATH 1162 A · COMP 1238 A',
  Experience: 'Welcome Desk Student Ambassador (from Jan 2027) · Retail Assistant, E&C Luxe (Apr–Dec 2025) · Procurement Apprentice, LALCE',
  Projects: 'ATLAS · CALEL AI · Hand Figure Filter · Angel Collection online shop · this portfolio',
  'Creator Work': 'Ambassador at @seamly.art · Campus Creator · Logitech Digital Nomad setup',
  Direction: 'Summer 2027 · full-time · Toronto — IT Support · Cloud & Systems · Cybersecurity · Web & Full-Stack',
};

function buildResume(ctx, door) {
  const desc = newDesc(ctx, 'resume', door);
  const group = makeShell(ctx, {
    wallColor: 0x1d2b1d, floorColor: 0x2a2f26, ceilColor: 0x141a14,
    lightColor: 0xbfe6c0, stripColor: 0x9be9a8,
  });
  desc.group = group;
  /* Snapshot board on the back wall: the FULL text is visible at
     0 of 6 — collecting an orb only marks its section done. */
  const collected = new Set(ctx.savedOrbs || []);
  const snap = textBoard(1024, 768, () => {});
  const drawSnapshot = () => {
    const g = snap.canvas.getContext('2d');
    const W = 1024, H = 768;
    g.fillStyle = '#101a10'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#9be9a8'; g.lineWidth = 8; g.strokeRect(12, 12, 1000, 744);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#9be9a8'; g.font = '700 44px system-ui, sans-serif';
    g.fillText('RESUME SNAPSHOT — ' + collected.size + ' of 6', 48, 72);
    let y = 140;
    Object.keys(SNAPSHOT_LINES).forEach((label) => {
      const done = collected.has(label);
      g.fillStyle = done ? '#9be9a8' : '#f4f1e8';
      g.font = '700 34px system-ui, sans-serif';
      g.fillText((done ? '✓ ' : '○ ') + label, 48, y);
      g.fillStyle = '#cfc9b8'; g.font = '400 26px system-ui, sans-serif';
      const line = SNAPSHOT_LINES[label];
      /* Wrap the line at ~62 chars. */
      const words = line.split(' ');
      let row = '';
      const rows = [];
      words.forEach((w) => {
        if ((row + ' ' + w).trim().length > 62) { rows.push(row.trim()); row = w; }
        else row += ' ' + w;
      });
      if (row.trim()) rows.push(row.trim());
      rows.forEach((r) => { y += 36; g.fillText(r, 48, y); });
      y += 52;
    });
    snap.texture.needsUpdate = true;
  };
  drawSnapshot();
  const snapMesh = wallBoard(2.6, 1.95, snap.texture, 0, 1.9, ROOM_DIMS.d - 0.09);
  snapMesh.userData.roomId = 'snapshot';
  desc.group.add(snapMesh);
  desc.hitMeshes.push(snapMesh);
  if (ctx.register) ctx.register('snapshot', { onUse: () => ctx.openPanel('snapshot') });
  desc.snapshot = { collected, redraw: drawSnapshot };
  /* Six orbs on flat floor discs. */
  desc.orbs = [];
  RESUME_ORBS.forEach((o) => {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0x2a2f26, roughness: 0.5, emissive: ORB_COLORS[o.label], emissiveIntensity: 0.15 }));
    disc.position.set(o.x, 0.02, o.z);
    disc.receiveShadow = true;
    desc.group.add(disc);
    const orb = makeOrb(ORB_COLORS[o.label], 0.22);
    orb.position.set(o.x, 1.15, o.z);
    orb.userData.roomId = 'orb:' + o.label;
    orb.userData.onHit = () => { if (ctx.collectOrb) ctx.collectOrb(o.label); };
    desc.group.add(orb);
    desc.hitMeshes.push(orb);
    if (ctx.register) {
      ctx.register('orb:' + o.label, {
        onUse: () => { if (ctx.collectOrb) ctx.collectOrb(o.label); },
      });
    }
    /* A small label disc under each orb. */
    const lab = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.225),
      new THREE.MeshStandardMaterial({ map: labelTexture(o.label.toUpperCase(), { fontPx: 72 }), roughness: 0.7 }));
    lab.rotation.x = -Math.PI / 2;
    lab.position.set(o.x, 0.045, o.z + 0.0);
    desc.group.add(lab);
    desc.orbs.push({ label: o.label, mesh: orb, x: o.x, z: o.z, collected: collected.has(o.label), baseY: 1.15 });
    if (collected.has(o.label)) orb.visible = false;
  });
  /* Shortcuts desk near the entrance, right. */
  const desk = buildDesk('shortcuts', 'RESUME SHORTCUTS', { w: 1.2, depth: 0.8 });
  placeInRoom(desc, desk, 2.9, 1.6, 0, 'shortcuts');
  /* Orb bobbing (skipped under reduced motion). */
  desc.onTick = (dt, t, reduced) => {
    if (reduced) return;
    desc.orbs.forEach((o, i) => {
      if (o.collected) return;
      o.mesh.position.y = o.baseY + Math.sin(t * 1.6 + i * 1.1) * 0.08;
    });
  };
  return finishRoom(desc, door);
}

/* ---- GITHUB ---- */
export function githubDayFromUV(uv, data) {
  /* The grid is 53 weeks x 7 days; uv (0..1) over the board maps to
     week = floor(u * 53), day = floor((1 - v) * 7). Returns the ISO
     date + count, or null outside the recorded 368 days. */
  if (!data || !data.github) return null;
  const g = data.github;
  const week = Math.min(52, Math.floor(uv.x * 53));
  const day = Math.min(6, Math.floor((1 - uv.y) * 7));
  const i = week * 7 + day;
  if (i < 0 || i >= g.days) return null;
  const start = new Date(g.start + 'T00:00:00');
  const d = new Date(start.getTime() + i * 86400000);
  const iso = d.toISOString().slice(0, 10);
  return { iso, count: g.counts[iso] || 0, level: g.levels[i] || 0 };
}

function buildGithub(ctx, door) {
  const desc = newDesc(ctx, 'github', door);
  const group = makeShell(ctx, {
    wallColor: 0x0d1f14, floorColor: 0x1a2420, ceilColor: 0x0a140d,
    lightColor: 0x9be9a8, stripColor: 0x9be9a8,
  });
  desc.group = group;
  const gh = ctx.data && ctx.data.github ? ctx.data.github : null;
  /* Contribution wall: the real snapshot grid as a canvas texture
     on the back wall, labelled with its snapshot date — a historical
     snapshot, never a claim of live data. Tapping a square reads
     its day (githubDayFromUV). */
  const grid = textBoard(1060, 280, (g, W, H) => {
    g.fillStyle = '#0a140d'; g.fillRect(0, 0, W, H);
    if (!gh) {
      g.fillStyle = '#9be9a8'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '700 40px system-ui, sans-serif';
      g.fillText('Contribution data could not be loaded.', 530, 120);
      g.font = '400 30px system-ui, sans-serif';
      g.fillStyle = '#cfc9b8';
      g.fillText('Snapshot Dec 30, 2026 — 109 contributions in the last year.', 530, 180);
      return;
    }
    const cols = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'];
    const cw = 20, ch = 20, gap = 2;
    for (let i = 0; i < gh.days; i++) {
      const week = Math.floor(i / 7), day = i % 7;
      g.fillStyle = cols[gh.levels[i] || 0];
      g.fillRect(week * (cw + gap), day * (ch + gap), cw, ch);
    }
  });
  const gridMesh = wallBoard(3.4, 0.9, grid.texture, 0, 2.5, ROOM_DIMS.d - 0.09);
  gridMesh.userData.roomId = 'grid';
  gridMesh.userData.isGrid = true; /* hall3d reads hit.uv -> day ONLY off this mesh */
  desc.group.add(gridMesh);
  desc.hitMeshes.push(gridMesh);
  const totalBoard = textBoard(1024, 256, (g, W, H) => {
    g.fillStyle = '#0a140d'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#9be9a8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 64px system-ui, sans-serif';
    g.fillText(gh ? gh.total + ' contributions in the last year' : 'Contribution wall', 512, 90);
    g.font = '400 34px system-ui, sans-serif';
    g.fillStyle = '#cfc9b8';
    g.fillText('Snapshot Dec 30, 2026 · github.com/collinslinus16', 512, 180);
  });
  const totalMesh = wallBoard(2.2, 0.55, totalBoard.texture, 0, 1.45, ROOM_DIMS.d - 0.09);
  totalMesh.userData.roomId = 'grid';
  desc.group.add(totalMesh);
  desc.hitMeshes.push(totalMesh);
  if (ctx.register) {
    ctx.register('grid', {
      onUse: () => {
        if (desc.gridHit) ctx.openPanel('grid:' + desc.gridHit.iso);
        else ctx.openPanel('grid');
      },
    });
  }
  /* Four flagship panels: two on each side wall. CALEL AI and
     SPIDERBALL have NO repositories — their panels say so and link
     to the real demonstration instead of inventing a URL. */
  const flagships = [
    { id: 'flag:calel', label: 'CALEL AI', wall: 'left', y: 2.4 },
    { id: 'flag:atlas', label: 'ATLAS', wall: 'left', y: 1.4 },
    { id: 'flag:spiderball', label: 'SPIDERBALL', wall: 'right', y: 2.4 },
    { id: 'flag:portfolio', label: 'PORTFOLIO WEBSITE', wall: 'right', y: 1.4 },
  ];
  flagships.forEach((f) => {
    const tex = labelTexture(f.label, { fontPx: 64 });
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 0.5),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
    if (f.wall === 'left') {
      plaque.position.set(-3.66, f.y, 2.8);
      plaque.rotation.y = Math.PI / 2;
    } else {
      plaque.position.set(3.66, f.y, 2.8);
      plaque.rotation.y = -Math.PI / 2;
    }
    plaque.userData.roomId = f.id;
    desc.group.add(plaque);
    desc.hitMeshes.push(plaque);
    if (ctx.register) ctx.register(f.id, { onUse: () => ctx.openPanel(f.id) });
  });
  /* Repositories on the account (the four real repos). */
  const repos = textBoard(1024, 512, (g, W, H) => {
    g.fillStyle = '#0a140d'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#9be9a8'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '700 40px system-ui, sans-serif';
    g.fillText('REPOSITORIES ON THE ACCOUNT', 48, 70);
    g.font = '400 32px ui-monospace, monospace';
    g.fillStyle = '#f4f1e8';
    ['atlas-app', 'collin-portfolio', 'mynotes', 'angelcollectiontz'].forEach((r, i) => {
      g.fillText('github.com/collinslinus16/' + r, 48, 140 + i * 56);
    });
    g.fillStyle = '#8a8371'; g.font = '400 26px system-ui, sans-serif';
    g.fillText('Tap to open a repository.', 48, 440);
  });
  const reposMesh = wallBoard(1.9, 0.95, repos.texture, 0, 1.0, ROOM_DIMS.d - 0.09);
  reposMesh.userData.roomId = 'repos';
  desc.group.add(reposMesh);
  desc.hitMeshes.push(reposMesh);
  if (ctx.register) ctx.register('repos', { onUse: () => ctx.openPanel('repos') });
  /* Centre console table. */
  const desk = buildDesk('console', 'ACTIVITY CONSOLE', { w: 2.0, depth: 0.9 });
  placeInRoom(desc, desk, 0, 3.0, 0, 'console');
  return finishRoom(desc, door);
}

/* ---- MY BRAIN ---- */
function buildBrain(ctx, door) {
  const desc = newDesc(ctx, 'brain', door);
  const group = makeShell(ctx, {
    wallColor: 0x2a2320, floorColor: 0x6b4e2e, ceilColor: 0x241f1c,
    lightColor: 0xffd9a0, stripColor: 0xffc98a,
  });
  desc.group = group;
  /* Idea Wall: five theme nodes on the back wall, joined by lines. */
  const themes = [
    { id: 'idea:technology', label: 'TECHNOLOGY', x: -2.4, y: 2.5 },
    { id: 'idea:ai', label: 'ARTIFICIAL INTELLIGENCE', x: 0, y: 2.8 },
    { id: 'idea:gamedev', label: 'GAME DEVELOPMENT', x: 2.4, y: 2.5 },
    { id: 'idea:creativity', label: 'CREATIVITY', x: -1.2, y: 1.4 },
    { id: 'idea:communication', label: 'COMMUNICATION', x: 1.2, y: 1.4 },
  ];
  const nodeMat = new THREE.MeshStandardMaterial({ color: 0xffc98a, emissive: 0xff9d4d, emissiveIntensity: 0.8, roughness: 0.4 });
  const lineMat = new THREE.LineBasicMaterial({ color: 0x8a6f4d });
  const linePts = [];
  themes.forEach((t) => {
    const node = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), nodeMat);
    node.position.set(t.x, t.y, ROOM_DIMS.d - 0.15);
    desc.group.add(node);
    const lab = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.3),
      new THREE.MeshStandardMaterial({ map: labelTexture(t.label, { fontPx: 52 }), roughness: 0.7 }));
    lab.position.set(t.x, t.y - 0.35, ROOM_DIMS.d - 0.12);
    lab.rotation.y = Math.PI;
    lab.userData.roomId = t.id;
    desc.group.add(lab);
    desc.hitMeshes.push(lab);
    node.userData.roomId = t.id;
    desc.hitMeshes.push(node);
    if (ctx.register) ctx.register(t.id, { onUse: () => ctx.openPanel(t.id) });
    linePts.push(new THREE.Vector3(t.x, t.y, ROOM_DIMS.d - 0.15));
  });
  /* Connect the centre node to the others with thin lines. */
  const centre = linePts[1];
  [0, 2, 3, 4].forEach((i) => {
    const geo = new THREE.BufferGeometry().setFromPoints([centre, linePts[i]]);
    desc.group.add(new THREE.Line(geo, lineMat));
  });
  /* Behind the Build: three journal cards on the left wall. */
  const journals = [
    { id: 'journal:shop', label: 'THE SHOP LOGIN', y: 2.5 },
    { id: 'journal:doors', label: 'THE FLAT ROW OF DOORS', y: 1.8 },
    { id: 'journal:filter', label: 'THE FILTER, TOO SOON', y: 1.1 },
  ];
  journals.forEach((j) => {
    const tex = labelTexture(j.label, { fontPx: 52 });
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 0.4),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
    card.position.set(-3.66, j.y, 2.8);
    card.rotation.y = Math.PI / 2;
    card.userData.roomId = j.id;
    desc.group.add(card);
    desc.hitMeshes.push(card);
    if (ctx.register) ctx.register(j.id, { onUse: () => ctx.openPanel(j.id) });
  });
  /* Creator Corner: right wall screen — empty labelled space (V12:
     no creator videos supplied yet). */
  const creator = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#141210'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#f4f1e8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 48px system-ui, sans-serif';
    g.fillText('CREATOR CORNER', 512, 90);
    g.font = '400 32px system-ui, sans-serif';
    g.fillStyle = '#cfc9b8';
    g.fillText('A small recording studio.', 512, 200);
    g.fillText('No creator videos supplied yet —', 512, 280);
    g.fillText('this space is reserved for them.', 512, 330);
    g.fillStyle = '#8a8371'; g.font = '400 28px system-ui, sans-serif';
    g.fillText('Ambassador at @seamly.art · Campus Creator', 512, 480);
  });
  const creatorMesh = wallBoard(1.9, 1.19, creator.texture, 3.66, 1.9, 2.8);
  creatorMesh.rotation.y = -Math.PI / 2;
  creatorMesh.userData.roomId = 'creator';
  desc.group.add(creatorMesh);
  desc.hitMeshes.push(creatorMesh);
  if (ctx.register) ctx.register('creator', { onUse: () => ctx.openPanel('creator') });
  /* Currently Exploring board, front-left wall. */
  const exploring = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a2620'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '700 44px system-ui, sans-serif';
    g.fillText('CURRENTLY EXPLORING', 48, 76);
    g.font = '400 32px system-ui, sans-serif';
    g.fillText('· Local AI with Ollama (ATLAS)', 48, 170);
    g.fillText('· SPIDERBALL in Godot 4.8', 48, 240);
    g.fillText('· Three.js — this portfolio', 48, 310);
    g.fillStyle = '#8a8371'; g.font = '400 28px system-ui, sans-serif';
    g.fillText('Updateable without rebuilding the room.', 48, 480);
  });
  const exploringMesh = wallBoard(1.9, 1.19, exploring.texture, -3.66, 1.9, 1.2);
  exploringMesh.rotation.y = Math.PI / 2;
  exploringMesh.userData.roomId = 'exploring';
  desc.group.add(exploringMesh);
  desc.hitMeshes.push(exploringMesh);
  if (ctx.register) ctx.register('exploring', { onUse: () => ctx.openPanel('exploring') });
  /* Music Station: desk + cover art on the back wall. */
  const desk = buildDesk('music', 'MUSIC STATION', { w: 1.9, depth: 0.8 });
  placeInRoom(desc, desk, 2.2, 4.6, 0, 'music');
  const coverCanvas = makeCanvas(640, 640);
  const cg = coverCanvas.getContext('2d');
  cg.fillStyle = '#3a2a1a'; cg.fillRect(0, 0, 640, 640);
  cg.fillStyle = '#f4f1e8'; cg.textAlign = 'center'; cg.textBaseline = 'middle';
  cg.font = '700 56px system-ui, sans-serif';
  cg.fillText('BENGICELA', 320, 280);
  cg.font = '400 32px system-ui, sans-serif';
  cg.fillText('MaWhoo, GL_Ceejay', 320, 350);
  cg.fillText('& Thukuthela', 320, 395);
  const coverTex = canvasTexture(coverCanvas);
  const cover = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.9),
    new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.7 }));
  cover.position.set(2.2, 1.9, ROOM_DIMS.d - 0.1);
  cover.rotation.y = Math.PI;
  cover.userData.roomId = 'music';
  desc.group.add(cover);
  desc.hitMeshes.push(cover);
  if (ctx.register) ctx.register('music', { onUse: () => ctx.openPanel('music') });
  /* The real cover art loads lazily over the placeholder (the file
     is already uploaded: assets/bengicela.jpg). */
  if (ctx.loadTexture) {
    ctx.loadTexture('assets/bengicela.jpg', (t) => {
      cover.material.map = t;
      cover.material.needsUpdate = true;
    });
  }
  desc.screens = { cover: coverCanvas };
  return finishRoom(desc, door);
}

/* ---- JOURNEY ---- */
function buildJourney(ctx, door) {
  const desc = newDesc(ctx, 'journey', door);
  const group = makeShell(ctx, {
    wallColor: 0xf5f1e8, floorColor: 0xd8cfbc, ceilColor: 0xe3cf9f,
    lightColor: 0xfff2dd,
  });
  desc.group = group;
  const journey = journeyOf(ctx.data);
  /* Glowing transit line on the floor, following the station arc. */
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xc9a227 });
  JOURNEY_ARC.forEach(([x, z], i) => {
    if (i === 0) return;
    const [px, pz] = JOURNEY_ARC[i - 1];
    const dx = x - px, dz = z - pz;
    const len = Math.hypot(dx, dz);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.02, 0.12), lineMat);
    seg.position.set((x + px) / 2, 0.015, (z + pz) / 2);
    seg.rotation.y = -Math.atan2(dz, dx);
    desc.group.add(seg);
  });
  /* Six station pedestals along the arc. V1: the retail employer
     name is not settled, so station 2's plaque shows the role,
     not the name — the panel carries the to-be-confirmed note. */
  journey.stations.forEach((s, i) => {
    const [x, z] = JOURNEY_ARC[i];
    const ped = buildPedestal(0.7, 0.6, 1.0, 0x8a6f4d);
    placeInRoom(desc, ped, x, z, 0, 'station:' + i);
    const plaqueLabel = i === 1 ? 'RETAIL ASSISTANT' : s.short.toUpperCase();
    const lab = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 0.25),
      new THREE.MeshStandardMaterial({ map: labelTexture((i + 1) + ' · ' + plaqueLabel, { fontPx: 56 }), roughness: 0.7 }));
    lab.position.set(x, 1.35, z - 0.31);
    lab.rotation.y = Math.PI;
    lab.userData.roomId = 'station:' + i;
    desc.group.add(lab);
    desc.hitMeshes.push(lab);
    if (ctx.register) ctx.register('station:' + i, { onUse: () => ctx.openPanel('station:' + i) });
  });
  /* Full personal introduction on the left wall — desktop + inside
     this room only (spec §2.2). */
  const intro = textBoard(1024, 768, (g, W, H) => {
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a2620'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '700 40px system-ui, sans-serif';
    g.fillText('hey, welcome in —', 48, 84);
    g.font = '700 76px system-ui, sans-serif';
    g.fillText("I'm Collin,", 48, 180);
    g.fillText('a developer.', 48, 268);
    g.font = '400 32px system-ui, sans-serif';
    /* Step 7 (Jan 1): the body was #5a5344 (7.19:1) — now the strong
       dark, 14.18:1, like the headings. */
    g.fillStyle = '#2a2620';
    g.fillText('Computer Systems Technician student', 48, 360);
    g.fillText('in Toronto. Class of 2028.', 48, 408);
    g.fillText('GPA 3.76 / 4.0.', 48, 456);
    /* Step 7 (Jan 1): the closing lines were #8a8371 (3.56:1, the
       palest text in the room) — now the strong dark, 14.18:1. */
    g.fillStyle = '#2a2620'; g.font = '400 28px system-ui, sans-serif';
    g.fillText('Explore my work through the ten doors —', 48, 560);
    g.fillText('this room is where the story starts.', 48, 604);
  });
  const introMesh = wallBoard(1.9, 1.42, intro.texture, -3.66, 1.9, 2.8);
  introMesh.rotation.y = Math.PI / 2;
  introMesh.userData.roomId = 'intro';
  desc.group.add(introMesh);
  desc.hitMeshes.push(introMesh);
  if (ctx.register) ctx.register('intro', { onUse: () => ctx.openPanel('intro') });
  /* Empty labelled photo frame on the right wall (V10). */
  const photos = textBoard(1024, 640, (g, W, H) => {
    g.fillStyle = '#efe8d8'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#b9a86f'; g.lineWidth = 10; g.strokeRect(24, 24, 976, 592);
    /* Step 7 (Jan 1): the title and body were #5a5344 (6.24:1) —
       now the strong dark, ~12.5:1, like the station plaques. */
    g.fillStyle = '#2a2620'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 44px system-ui, sans-serif';
    g.fillText('PHOTOGRAPHS', 512, 220);
    g.font = '400 32px system-ui, sans-serif';
    g.fillText('Genuine journey photographs', 512, 300);
    g.fillText('and artifacts go here.', 512, 348);
    /* Step 7 (Jan 1): "Space reserved." was #8a8371 (3.09:1, the
       palest text in the room) — now the strong dark, ~12.5:1. */
    g.fillStyle = '#2a2620'; g.font = '400 28px system-ui, sans-serif';
    g.fillText('Space reserved.', 512, 460);
  });
  const photosMesh = wallBoard(1.9, 1.19, photos.texture, 3.66, 1.9, 2.8);
  photosMesh.rotation.y = -Math.PI / 2;
  photosMesh.userData.roomId = 'photos';
  desc.group.add(photosMesh);
  desc.hitMeshes.push(photosMesh);
  if (ctx.register) ctx.register('photos', { onUse: () => ctx.openPanel('photos') });
  return finishRoom(desc, door);
}

/* ---------- dispatcher ---------- */
export const ROOM_BUILDERS = {
  ai: buildAI,
  coursework: buildCoursework,
  academic: buildAcademic,
  internship: buildExperience,
  contact: buildContact,
  resume: buildResume,
  github: buildGithub,
  brain: buildBrain,
  journey: buildJourney,
};

export const ROOM_KEYS = Object.keys(ROOM_BUILDERS);

/* Build one room. ctx: {texSets, applyPBR, data, openPanel(id),
   register(id, handlers), walkToExit(), collectOrb(label),
   savedOrbs, loadTexture(url, cb)}. Throws on an unknown key or a
   build failure — the hall aborts the entry (door closes, man
   stays in the hall), never a black screen. */
export function buildRoom(key, ctx) {
  const builder = ROOM_BUILDERS[key];
  if (!builder) throw new Error('No 3D room builder for key: ' + key);
  const door = ctx.door;
  if (!door) throw new Error('buildRoom needs ctx.door');
  return builder(ctx, door);
}

export { SNAPSHOT_LINES, ORB_COLORS };
