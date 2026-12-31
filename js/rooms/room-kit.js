/* js/rooms/room-kit.js — Phase 4 shared room builders.
   ------------------------------------------------------------------
   The primitives every 3D room is built from: shell, benches,
   plaques, screens, exit pad, and the CollisionWorld built from
   the same numbers as the visible geometry (room-data.js).

   No new binary assets: rooms are Three.js primitives + canvas
   textures + the already-loaded PBR texture sets (passed in via
   ctx.texSets) + the one already-uploaded cover image for the
   Brain room (loaded lazily, placeholder first).

   Front wall (fixes audit D-11): a FULL front wall at local z = 0.3
   — 0.3 m behind the doorway plane, so it sits outside the hall's
   curved wall and can never jut through it — with the 1.3 m
   doorway gap and a lintel above 2.3 m. The old room had no front
   wall at all (a slit at glancing angles); the new one is closed.
   The entry camera sits at local z = 0.7, clear of the lintel.
   ------------------------------------------------------------------ */

import * as THREE from 'three';
import { CollisionWorld } from '../../collision.js';
import { ROOM_DIMS } from './room-data.js';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function canvasTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* A text label plaque: cream board, dark text, thin border. The
   texture is drawn once; the mesh is a plain plane. */
export function labelTexture(text, opts) {
  const o = opts || {};
  const c = makeCanvas(1024, 256);
  const g = c.getContext('2d');
  g.fillStyle = o.bg || '#f8f5ee'; g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = o.border || '#b9b2a2'; g.lineWidth = 12;
  g.strokeRect(16, 16, 992, 224);
  g.fillStyle = o.fg || '#2a2620';
  g.font = '700 ' + (o.fontPx || 96) + 'px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, 132);
  return canvasTexture(c);
}

/* A multi-line text board (title + lines), dark or light. Returns
   the canvas so the caller can redraw it later (snapshot boards,
   GitHub grid, SQL screens). */
export function textBoard(w, h, draw) {
  const c = makeCanvas(w, h);
  draw(c.getContext('2d'), w, h);
  return { canvas: c, texture: canvasTexture(c) };
}

/* A wall board: a plane with a canvas texture, facing the doorway
   (rotation.y = PI in room-local coords, so it reads from entry).
   Boards sit ON walls — no collider. */
export function wallBoard(w, h, texture, x, y, z) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 }));
  m.position.set(x, y, z);
  m.rotation.y = Math.PI;
  return m;
}

/* ---------------- the shell ---------------- */
/* Floor, back/left/right walls, ceiling, and the FULL front wall
   at z = 0.3 with the doorway gap (|x| < doorW/2) and a lintel
   above doorH. Two warm ceiling lights. wallColor/floorColor are
   the room's identity; texSets (PBR) are optional — a room without
   a set gets flat colours. Returns the group (not yet added to the
   scene; the caller positions it at the door). */
export function makeShell(ctx, opts) {
  const o = opts || {};
  const { w, d, h, doorW, doorH } = ROOM_DIMS;
  const group = new THREE.Group();
  const texSets = ctx.texSets || {};
  const applyPBR = ctx.applyPBR || null;

  const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  if (applyPBR && texSets.fineWood) {
    applyPBR(floorMat, texSets.fineWood, { color: o.floorColor || 0x9a7b52, weight: 0.3, repeat: [3, 2], roughness: 0.85 });
  } else if (o.floorColor !== undefined) floorMat.color.set(o.floorColor);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), floorMat);
  floor.position.set(0, -0.05, d / 2);
  floor.receiveShadow = true;
  group.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  if (applyPBR && texSets.plaster) {
    applyPBR(wallMat, texSets.plaster, { color: o.wallColor || 0xefe8d8, weight: 0.2, repeat: [4, 2], roughness: 0.95 });
  } else if (o.wallColor !== undefined) wallMat.color.set(o.wallColor);
  wallMat.side = THREE.DoubleSide;
  const mkWall = (bw, bh, t, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, t), wallMat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
    return m;
  };
  mkWall(w, h, 0.15, 0, h / 2, d);                 /* back wall */
  mkWall(0.15, h, d, -w / 2, h / 2, d / 2);        /* left wall */
  mkWall(0.15, h, d, w / 2, h / 2, d / 2);         /* right wall */
  /* Front wall at z = 0.3, full width, with the doorway gap. */
  const fz = 0.3, ft = 0.15;
  const sideW = (w - doorW) / 2;
  mkWall(sideW, h, ft, -(doorW / 2 + sideW / 2), h / 2, fz);
  mkWall(sideW, h, ft, doorW / 2 + sideW / 2, h / 2, fz);
  mkWall(doorW + 0.3, h - doorH, ft, 0, (doorH + h) / 2, fz); /* lintel */
  /* Doorway jambs at the door plane, masking the seam. */
  const jambMat = new THREE.MeshStandardMaterial({ color: 0xefe9db, roughness: 0.65 });
  [-1, 1].forEach((s) => {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.15, doorH, 0.12), jambMat);
    jamb.position.set(s * (doorW / 2 + 0.075), doorH / 2, 0);
    group.add(jamb);
  });

  const ceil = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.1, d),
    /* Warm honey ceiling (Dec 31): strong, not faded near-white. */
    new THREE.MeshStandardMaterial({ color: o.ceilColor || 0xe3cf9f, roughness: 0.95 }));
  ceil.position.set(0, h + 0.05, d / 2);
  group.add(ceil);

  /* Warm ceiling lights so the furniture reads from inside. */
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.06, 0.3),
    new THREE.MeshBasicMaterial({ color: o.stripColor || 0xfff2d0 }));
  strip.position.set(0, h - 0.05, d / 2);
  group.add(strip);
  const light1 = new THREE.PointLight(o.lightColor || 0xffe6c0, 18, 10, 2);
  light1.position.set(0, 2.9, 2.8);
  group.add(light1);
  const light2 = new THREE.PointLight(o.lightColor || 0xffd9a0, 10, 7, 2);
  light2.position.set(0, 2.6, 0.8);
  group.add(light2);

  return group;
}

/* ---------------- benches & desks ---------------- */
/* One workstation: table, monitor with a live canvas screen,
   keyboard, and a label plaque MOUNTED on two posts rising from
   the bench's back rail (fixes audit D-12: the old plaque was a
   free plane floating ~0.25 m with no mount). The plaque sits just
   above the monitor, attached — it cannot float. */
export function buildBench(key, label, screenCanvas, opts) {
  const o = opts || {};
  const bench = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: o.woodColor || 0x6b4e2e, roughness: 0.6 });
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
  const tex = canvasTexture(screenCanvas);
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
  /* Mounted plaque: two posts from the bench back rail + a rail
     bar; the plaque hangs from the bar, not from thin air. */
  [-0.6, 0.6].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.95, 0.05), dark);
    post.position.set(x, 1.45, -0.32);
    bench.add(post);
  });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.05), dark);
  rail.position.set(0, 1.92, -0.32);
  bench.add(rail);
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.375),
    new THREE.MeshStandardMaterial({ map: labelTexture(label), roughness: 0.7 }));
  plaque.position.set(0, 2.08, -0.30);
  bench.add(plaque);
  bench.userData.key = key;
  return { group: bench, tex, hitMeshes: [face, screen, top], topMat: wood };
}

/* A plain desk/table (no monitor): top + legs + an optional label
   plaque on a small stand at the back edge. */
export function buildDesk(key, label, opts) {
  const o = opts || {};
  const desk = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: o.woodColor || 0x6b4e2e, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a2f24, roughness: 0.8 });
  const w = o.w || 1.6, dep = o.depth || 0.8;
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, dep), wood);
  top.position.set(0, 0.95, 0);
  top.castShadow = true; top.receiveShadow = true;
  desk.add(top);
  [[-w / 2 + 0.1, -dep / 2 + 0.1], [w / 2 - 0.1, -dep / 2 + 0.1],
   [-w / 2 + 0.1, dep / 2 - 0.1], [w / 2 - 0.1, dep / 2 - 0.1]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), dark);
    leg.position.set(x, 0.475, z);
    leg.castShadow = true;
    desk.add(leg);
  });
  let plaque = null;
  if (label) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), dark);
    post.position.set(0, 1.24, -dep / 2 + 0.08);
    desk.add(post);
    plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.28),
      new THREE.MeshStandardMaterial({ map: labelTexture(label, { fontPx: 88 }), roughness: 0.7 }));
    plaque.position.set(0, 1.55, -dep / 2 + 0.1);
    desk.add(plaque);
  }
  desk.userData.key = key;
  return { group: desk, hitMeshes: [top], topMat: wood };
}

/* A standing pedestal (Journey stations, GPA centrepiece base). */
export function buildPedestal(w, dep, h, color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: color || 0x8a6f4d, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, dep), mat);
  body.position.set(0, h / 2, 0);
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.05, dep + 0.08),
    new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.5 }));
  cap.position.set(0, h + 0.025, 0);
  g.add(cap);
  return { group: g, hitMeshes: [body] };
}

/* ---------------- the small exit ---------------- */
/* The separate, SMALL exit (spec C-4): a 0.9 x 0.9 m floor pad
   with EXIT written on it + a small standing sign beside it, in a
   front corner of the room. Walk onto it (or tap it) to return to
   the hall. It is deliberately small and out of the main path. */
export function buildExitPad() {
  const group = new THREE.Group();
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  g.fillStyle = '#2c4632'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#9be9a8'; g.lineWidth = 14; g.strokeRect(12, 12, 488, 488);
  g.fillStyle = '#f4f1e8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 92px system-ui, sans-serif';
  g.fillText('EXIT', 256, 200);
  g.font = '400 44px system-ui, sans-serif';
  g.fillText('→ HALL', 256, 320);
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.9),
    new THREE.MeshStandardMaterial({ map: canvasTexture(c), roughness: 0.9 }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.012, 0);
  pad.receiveShadow = true;
  group.add(pad);
  /* Small standing sign at the pad's back edge, facing the room. */
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x3a2f24, roughness: 0.8 }));
  post.position.set(0, 0.45, -0.42);
  group.add(post);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 0.28),
    new THREE.MeshStandardMaterial({ map: labelTexture('EXIT → HALL', { fontPx: 72 }), roughness: 0.7 }));
  sign.position.set(0, 1.0, -0.42);
  group.add(sign);
  return { group, hitMeshes: [pad, sign] };
}

/* ---------------- collision ---------------- */
/* Build the room's CollisionWorld in world coords, from the room's
   own numbers (ROOM_DEFS solids + walls + the doorway gap). Same
   pattern as the old buildCourseworkCollision, generalised: the
   front wall has the 1.3 m doorway gap (|x| < 0.65) so the entry
   and the exit both stay open; the gap is the only passage. */
export function buildRoomCollision(group, def) {
  const { w, d, doorW } = ROOM_DIMS;
  const world = new CollisionWorld('room:' + (def.key || 'room'));
  const toWorld = (x, z) => {
    const v = group.localToWorld(new THREE.Vector3(x, 0, z));
    return [v.x, v.z];
  };
  const segL = (x1, z1, x2, z2, tag) => {
    const a = toWorld(x1, z1), b = toWorld(x2, z2);
    world.addSegment(a[0], a[1], b[0], b[1], tag);
  };
  segL(-w / 2, d, w / 2, d, 'room-wall:back');
  segL(-w / 2, 0.3, -w / 2, d, 'room-wall:left');
  segL(w / 2, 0.3, w / 2, d, 'room-wall:right');
  segL(-w / 2, 0.3, -doorW / 2, 0.3, 'room-wall:front-left');
  segL(doorW / 2, 0.3, w / 2, 0.3, 'room-wall:front-right');
  for (const s of def.solids || []) {
    const corners = [
      [s.cx - s.hx, s.cz - s.hz], [s.cx + s.hx, s.cz - s.hz],
      [s.cx + s.hx, s.cz + s.hz], [s.cx - s.hx, s.cz + s.hz],
    ].map(([x, z]) => toWorld(x, z));
    world.addLoop(corners, s.tag);
  }
  return world;
}

/* A small glowing orb (Playable Resume, Idea Wall nodes). */
export function makeOrb(color, r) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(r || 0.22, 24, 18),
    new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.9, roughness: 0.3,
    }));
  return m;
}
