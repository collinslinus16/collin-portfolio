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
  ai:         { fovDesk: 62, fovMob: 68, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5] },
  coursework: { fovDesk: 62, fovMob: 68, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5] },
  academic:   { fovDesk: 62, fovMob: 68, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.1, 4.5] },
  internship: { fovDesk: 62, fovMob: 68, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5] },
  contact:    { fovDesk: 62, fovMob: 68, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.2, 4.6] },
  resume:     { fovDesk: 62, fovMob: 68, entryCam: [0, 2.6, 0.7], entryLook: [0, 1.0, 4.0] },
  github:     { fovDesk: 62, fovMob: 68, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.2, 4.6] },
  brain:      { fovDesk: 62, fovMob: 68, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5] },
  journey:    { fovDesk: 62, fovMob: 68, entryCam: [0, 2.5, 0.7], entryLook: [0, 1.2, 4.6] },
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
