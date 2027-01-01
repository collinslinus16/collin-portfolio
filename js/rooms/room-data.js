/* js/rooms/room-data.js — Phase 4 room data (DOM-free, THREE-free).
   ------------------------------------------------------------------
   ONE source of truth for every 3D room's plan: dimensions, solid
   furniture footprints (room-local, axis-aligned boxes), the small
   exit pad, and the entry framing. The builders in rooms.js build
   meshes from these numbers, room-kit.js builds the CollisionWorld
   from the same numbers, and rooms-collision-sim-test.js proves the
   collision maths from the same numbers in node — so a visible bench
   and its collider can never disagree.

   Room-local coords (same convention as the Coursework room):
   x in [-W/2, W/2], z = 0 at the doorway, z = D at the back wall,
   floor y = 0, ceiling y = H. The room group sits at the door,
   rotated so local +z points away from the hall, into the room.

   Every room is 7.5 m wide x 5.5 m deep x 3.4 m high with a 1.3 m
   doorway. Furniture is deliberately axis-aligned in room-local
   coords (benches face the doorway), so boxes — not segment loops —
   are the exact collider shape.

   EXIT: every room has ONE small exit pad (0.9 x 0.9 m) in a front
   corner, away from the workstations — never the entrance doorway
   and never a big runner (spec C-4 / directive P4). Walking onto
   the pad, or tapping it, returns the visitor to the hall outside
   the same door he entered. The pad is small and in a corner so it
   cannot be hit by accident while using the room.
   ------------------------------------------------------------------ */

export const ROOM_DIMS = { w: 7.5, d: 5.5, h: 3.4, doorW: 1.3, doorH: 2.3 };

/* Entry framing per room (CameraManager.framingFor reads these via
   ROOM_FRAMING in camera-manager.js — the two tables must agree;
   the sim test checks that). fovDesk/fovMob are the entry FOVs;
   entryCam/entryLook are room-local (x, y, z) for the establishing
   view. Portrait 68 deg cannot show a whole 7.5 m room from the
   doorway without a fisheye (the known geometric limit, audit D-06):
   the entry view shows the centre arrangement and the camera pans
   with the man to reveal the sides — nothing is removed or shrunk
   to force it into frame. */
export const ROOM_FRAMING_DATA = {
  ai:         { fovDesk: 62, fovMob: 80, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5] },
  coursework: { fovDesk: 62, fovMob: 80, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5] },
  academic:   { fovDesk: 62, fovMob: 80, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.1, 4.5] },
  internship: { fovDesk: 62, fovMob: 80, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5] },
  contact:    { fovDesk: 62, fovMob: 80, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.2, 4.6] },
  resume:     { fovDesk: 62, fovMob: 80, entryCam: [0, 2.6, 0.7], entryLook: [0, 1.0, 4.0] },
  github:     { fovDesk: 62, fovMob: 80, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.2, 4.6] },
  brain:      { fovDesk: 62, fovMob: 80, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5] },
  journey:    { fovDesk: 62, fovMob: 80, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.2, 4.6] },
};

/* solids: {cx, cz, hx, hz, tag} — axis-aligned boxes in room-local
   coords. These are the ONLY furniture colliders; wall plaques,
   screens and floor discs have no collider (they are on walls or
   flat on the floor). exit: {x, z, half} — the small exit pad. */
export const ROOM_DEFS = {
  ai: {
    exit: { x: -2.9, z: 0.9, half: 0.45 },
    solids: [
      { cx: -2.2, cz: 4.9, hx: 0.95, hz: 0.42, tag: 'bench:calel' },
      { cx: 0, cz: 4.9, hx: 0.95, hz: 0.42, tag: 'bench:atlas' },
      { cx: 2.2, cz: 4.9, hx: 0.95, hz: 0.42, tag: 'bench:portfolio' },
      { cx: 2.95, cz: 2.6, hx: 0.3, hz: 0.9, tag: 'shelf:experiments' },
    ],
  },
  coursework: {
    exit: { x: -2.9, z: 0.9, half: 0.45 },
    solids: [
      { cx: -2.2, cz: 5.0, hx: 0.95, hz: 0.42, tag: 'bench:networks' },
      { cx: 2.2, cz: 5.0, hx: 0.95, hz: 0.42, tag: 'bench:linux' },
      { cx: -2.4, cz: 3.8, hx: 0.95, hz: 0.42, tag: 'bench:sql' },
      { cx: 2.4, cz: 3.8, hx: 0.95, hz: 0.42, tag: 'bench:webdev' },
    ],
  },
  academic: {
    exit: { x: 2.9, z: 0.9, half: 0.45 },
    solids: [
      { cx: 0, cz: 3.2, hx: 0.9, hz: 0.5, tag: 'pedestal:gpa' },
      { cx: -2.8, cz: 4.6, hx: 0.4, hz: 0.4, tag: 'plinth:left' },
      { cx: 2.8, cz: 4.6, hx: 0.4, hz: 0.4, tag: 'plinth:right' },
    ],
  },
  internship: {
    /* Phase 5, D-5.2: pad was front-LEFT (-2.9, 0.9) — the contact
       desk's approach point (-2.6, 0.95) sat 0.30 m from the pad,
       so walking to the desk fired the exit trigger and the desk
       could never be reached. Pad moved to front-RIGHT; nearest
       approach is now the Role Fit screen at 3.41 m. */
    exit: { x: 2.9, z: 0.9, half: 0.45 },
    solids: [
      { cx: 0, cz: 3.6, hx: 1.0, hz: 0.45, tag: 'screen:rolefit' },
      { cx: -2.6, cz: 1.8, hx: 0.8, hz: 0.4, tag: 'desk:contact' },
    ],
  },
  contact: {
    exit: { x: 2.9, z: 0.9, half: 0.45 },
    solids: [
      { cx: 0, cz: 3.0, hx: 0.9, hz: 0.4, tag: 'desk:message' },
    ],
  },
  resume: {
    exit: { x: -2.9, z: 0.9, half: 0.45 },
    solids: [
      { cx: 2.9, cz: 1.6, hx: 0.6, hz: 0.4, tag: 'desk:shortcuts' },
    ],
  },
  github: {
    exit: { x: 2.9, z: 0.9, half: 0.45 },
    solids: [
      { cx: 0, cz: 3.0, hx: 1.0, hz: 0.45, tag: 'console:activity' },
    ],
  },
  brain: {
    /* Phase 5, D-5.2: pad was front-LEFT (-2.9, 0.9) — the side
       table's approach point (-2.6, 1.35) sat 0.54 m from the pad,
       so walking to the table fired the exit trigger. Pad moved
       to front-RIGHT; nearest approach is now the music desk at
       2.91 m. */
    exit: { x: 2.9, z: 0.9, half: 0.45 },
    solids: [
      { cx: 2.2, cz: 4.6, hx: 0.95, hz: 0.42, tag: 'desk:music' },
      { cx: -2.6, cz: 2.2, hx: 0.4, hz: 0.4, tag: 'table:side' },
    ],
  },
  journey: {
    exit: { x: 2.9, z: 0.9, half: 0.45 },
    solids: [
      { cx: -2.75, cz: 4.3, hx: 0.35, hz: 0.3, tag: 'station:0' },
      { cx: -1.65, cz: 4.62, hx: 0.35, hz: 0.3, tag: 'station:1' },
      { cx: -0.55, cz: 4.78, hx: 0.35, hz: 0.3, tag: 'station:2' },
      { cx: 0.55, cz: 4.78, hx: 0.35, hz: 0.3, tag: 'station:3' },
      { cx: 1.65, cz: 4.62, hx: 0.35, hz: 0.3, tag: 'station:4' },
      { cx: 2.75, cz: 4.3, hx: 0.35, hz: 0.3, tag: 'station:5' },
    ],
  },
};

export const ROOM_KEYS = Object.keys(ROOM_DEFS);

/* Orb positions (Playable Resume), room-local. The orbs float above
   flat floor discs — no collider; collection is a proximity test in
   the tick (man within 0.8 m in XZ of an uncollected orb). */
export const RESUME_ORBS = [
  { label: 'Education', x: -2.4, z: 4.6 },
  { label: 'Results', x: -0.8, z: 3.4 },
  { label: 'Experience', x: 0.8, z: 4.6 },
  { label: 'Projects', x: 2.4, z: 3.4 },
  { label: 'Creator Work', x: -1.6, z: 2.2 },
  { label: 'Direction', x: 1.6, z: 2.2 },
];

/* Journey station arc (room-local) — the six pedestals above sit on
   this curve; the glowing transit line on the floor follows it. */
export const JOURNEY_ARC = [
  [-2.75, 4.3], [-1.65, 4.62], [-0.55, 4.78],
  [0.55, 4.78], [1.65, 4.62], [2.75, 4.3],
];

/* ------------------------------------------------------------------
   Walk-out pathfinding (Step 2, Jan 1, 2027).
   The man must walk out of any room, from anywhere in it, through
   the 1.3 m doorway — and a straight line to the doorway does not
   always work: from a front-corner exit pad the line to the doorway
   clips the front-wall corner, and from behind a centre solid (the
   Academic pedestal, the Experience screen, the Contact desk, the
   GitHub console) it runs head-on into the solid, where the
   collision drops the walk target and he stops. A fixed waypoint
   cannot be proven clear from every start, because the furniture
   differs per room. So the walk-out is planned on a grid over the
   room's own data: a 0.5 m grid (15 x 11 cells) where a cell is
   blocked when its centre is within 0.44 m of a wall or a solid
   (0.35 m man radius + 0.09 m margin — the margin keeps even the
   segment between two adjacent clear centres 0.36 m clear of a
   solid corner), and A* (Manhattan heuristic, 4-connected moves)
   from the man's cell to the doorway cell. The grid path is then
   smoothed by greedy line-of-sight (the farthest waypoint whose
   straight segment stays 0.35 m clear of every solid and wall),
   so he walks in straight lines instead of a grid staircase and
   the walk-out stays well inside the 8 s watchdog. The path is a
   list of room-local waypoints (cell centres) ending at the doorway
   point (0, 0.2); the caller then walks straight through the gap
   to (0, -0.6), past the doorway plane. Returns null when no path
   exists (the caller falls back to the straight line and the
   watchdog remains the last resort). Pure logic, no THREE, no DOM
   — the sim test imports this directly. */
const EXIT_CELL = 0.5, EXIT_CLEAR = 0.44, EXIT_SEG_CLEAR = 0.35;
const EXIT_COLS = 15, EXIT_ROWS = 11; /* x in [-3.75, 3.75], z in [0, 5.5] */

function exitCellCentre(c, r) {
  return { x: -ROOM_DIMS.w / 2 + (c + 0.5) * EXIT_CELL, z: (r + 0.5) * EXIT_CELL };
}
function exitColOf(x) {
  return Math.max(0, Math.min(EXIT_COLS - 1, Math.floor((x + ROOM_DIMS.w / 2) / EXIT_CELL)));
}
function exitRowOf(z) {
  return Math.max(0, Math.min(EXIT_ROWS - 1, Math.floor(z / EXIT_CELL)));
}
function exitDistToSegment(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, len2 = dx * dx + dz * dz;
  let t = 0;
  if (len2 > 1e-12) t = ((px - x1) * dx + (pz - z1) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t));
}
function exitCellBlocked(key, c, r) {
  const { x, z } = exitCellCentre(c, r);
  const { w, d, doorW } = ROOM_DIMS;
  /* Walls: side walls x = +/-w/2, back wall z = d, front wall z = 0.3
     with the doorway gap |x| < doorW/2. */
  if (exitDistToSegment(x, z, -w / 2, 0.3, -w / 2, d) < EXIT_CLEAR) return true;
  if (exitDistToSegment(x, z, w / 2, 0.3, w / 2, d) < EXIT_CLEAR) return true;
  if (exitDistToSegment(x, z, -w / 2, d, w / 2, d) < EXIT_CLEAR) return true;
  if (exitDistToSegment(x, z, -w / 2, 0.3, -doorW / 2, 0.3) < EXIT_CLEAR) return true;
  if (exitDistToSegment(x, z, doorW / 2, 0.3, w / 2, 0.3) < EXIT_CLEAR) return true;
  /* Solids: distance to the box, 0 inside it. */
  for (const s of ROOM_DEFS[key].solids) {
    const dx = Math.max(Math.abs(x - s.cx) - s.hx, 0);
    const dz = Math.max(Math.abs(z - s.cz) - s.hz, 0);
    if (Math.hypot(dx, dz) < EXIT_CLEAR) return true;
  }
  return false;
}

export function findRoomExitPath(key, sx, sz) {
  const def = ROOM_DEFS[key];
  if (!def) return null;
  const goalC = exitColOf(0), goalR = exitRowOf(0.2);
  if (exitCellBlocked(key, goalC, goalR)) return null;
  /* Snap the start to the nearest clear cell (the man can stand
     0.35 m from a solid, inside the 0.4 m grid margin, so his own
     cell may read blocked). Breadth-first rings. */
  let startC = exitColOf(sx), startR = exitRowOf(sz);
  if (exitCellBlocked(key, startC, startR)) {
    let found = null;
    for (let ring = 1; ring <= 8 && !found; ring++) {
      for (let dc = -ring; dc <= ring && !found; dc++) {
        for (let dr = -ring; dr <= ring && !found; dr++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring) continue;
          const c = startC + dc, r = startR + dr;
          if (c < 0 || c >= EXIT_COLS || r < 0 || r >= EXIT_ROWS) continue;
          if (!exitCellBlocked(key, c, r)) found = [c, r];
        }
      }
    }
    if (!found) return null;
    [startC, startR] = found;
  }
  /* A*: open list as a plain array (165 cells max — no heap needed). */
  const idx = (c, r) => r * EXIT_COLS + c;
  const g = new Array(EXIT_COLS * EXIT_ROWS).fill(Infinity);
  const from = new Array(EXIT_COLS * EXIT_ROWS).fill(-1);
  const closed = new Array(EXIT_COLS * EXIT_ROWS).fill(false);
  const h = (c, r) => Math.abs(c - goalC) + Math.abs(r - goalR);
  g[idx(startC, startR)] = 0;
  const open = [[h(startC, startR), startC, startR]];
  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[best][0]) best = i;
    const [, c, r] = open.splice(best, 1)[0];
    if (closed[idx(c, r)]) continue;
    closed[idx(c, r)] = true;
    if (c === goalC && r === goalR) break;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nc >= EXIT_COLS || nr < 0 || nr >= EXIT_ROWS) continue;
      if (closed[idx(nc, nr)] || exitCellBlocked(key, nc, nr)) continue;
      const ng = g[idx(c, r)] + 1;
      if (ng < g[idx(nc, nr)]) {
        g[idx(nc, nr)] = ng;
        from[idx(nc, nr)] = idx(c, r);
        open.push([ng + h(nc, nr), nc, nr]);
      }
    }
  }
  if (!closed[idx(goalC, goalR)]) return null;
  /* Reconstruct: goal cell back to start, reversed, as centres. */
  const cells = [];
  let cur = idx(goalC, goalR);
  while (cur !== -1) {
    cells.push([cur % EXIT_COLS, Math.floor(cur / EXIT_COLS)]);
    cur = from[cur];
  }
  cells.reverse();
  const raw = cells.map(([c, r]) => exitCellCentre(c, r));
  /* End exactly at the doorway point (0, 0.2), not the cell centre. */
  raw.push({ x: 0, z: 0.2 });
  /* Greedy line-of-sight smoothing: from each waypoint, take the
     farthest later waypoint whose straight segment stays clear, so
     he walks in straight lines instead of a grid staircase. */
  const smooth = [raw[0]];
  let i = 0;
  while (i < raw.length - 1) {
    let j = raw.length - 1;
    while (j > i + 1 && !exitSegmentClear(key, raw[i].x, raw[i].z, raw[j].x, raw[j].z)) j--;
    smooth.push(raw[j]);
    i = j;
  }
  return smooth;
}

/* Is the straight segment (ax, az)-(bx, bz) walkable — every sampled
 * point at least 0.35 m (the man radius) from every solid and wall?
 * Used by the smoother; the sim test checks the same condition
 * independently on the returned path. */
function exitSegmentClear(key, ax, az, bx, bz) {
  const { w, d, doorW } = ROOM_DIMS;
  const walls = [
    [-w / 2, 0.3, -w / 2, d], [w / 2, 0.3, w / 2, d], [-w / 2, d, w / 2, d],
    [-w / 2, 0.3, -doorW / 2, 0.3], [doorW / 2, 0.3, w / 2, 0.3],
  ];
  for (let i = 0; i <= 24; i++) {
    const x = ax + (bx - ax) * (i / 24), z = az + (bz - az) * (i / 24);
    for (const [x1, z1, x2, z2] of walls) {
      if (exitDistToSegment(x, z, x1, z1, x2, z2) < EXIT_SEG_CLEAR) return false;
    }
    for (const s of ROOM_DEFS[key].solids) {
      const dx = Math.max(Math.abs(x - s.cx) - s.hx, 0);
      const dz = Math.max(Math.abs(z - s.cz) - s.hz, 0);
      if (Math.hypot(dx, dz) < EXIT_SEG_CLEAR) return false;
    }
  }
  return true;
}
