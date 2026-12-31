/* collision.js — Phase 1 first instance of the shared physics modules
   (spec §4.3: CollisionWorld + CharacterController), designed for reuse
   in Phase 3 — not a throwaway hall hack.
   ------------------------------------------------------------------
   PHYSICS CHOICE (justified in writing; see PHYSICS-DECISION.md in the
   working folder for the full note with evidence):
   Analytic 2D (XZ-plane) collision — the character is a circle (a
   capsule seen from above); colliders are line segments, axis-aligned
   boxes and arc walls, authored from the same numbers as the visible
   geometry (door angles, WALL_R, bench footprints). This is the
   directive's "equivalent properly engineered system" instead of
   Rapier 3D, because:
   - Rapier's compat build is ~2.1 MB of JS (1.44-1.57 MB of WASM
     inlined as base64; ~760 KB-1.1 MB gzipped) — a ~10% increase on a
     load already at 19.2 MB against an 8 MB target — and its .wasm is
     a binary the text-only push path cannot carry.
   - The hall and the rooms are static, flat-floor, 2D-planar problems:
     walls, door leaves and benches never move, stack or tip. A circle
     vs segment/box/arc test is exact for that shape, deterministic,
     synchronous (no WASM init, no async failure mode, nothing to fall
     back from), and 0 bytes of payload.
   - If Phase 4 needs dynamic bodies (Resume platforms, moving parts),
     Rapier can replace this solver behind the same interface:
     callers only use CollisionWorld + CharacterController, never the
     internals below.
   What is NOT collision: coordinate clamps. The old manTarget clamps
   remain only as *input* limits (where a walk target may be set);
   everything that stops the man is a collider in a CollisionWorld.
   ------------------------------------------------------------------
   Coordinate convention: plain {x, z} metres on the floor plane.
   Angles follow the hall's door convention: a point's angle from the
   wall centre is atan2(x, -z), so door angle `a` sits at
   (WALL_R * sin a, -WALL_R * cos a). */

const TAU = Math.PI * 2;

function angNorm(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

/* Closest point on segment (x1,z1)-(x2,z2) to (px,pz). */
function closestOnSegment(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  const len2 = dx * dx + dz * dz;
  let t = 0;
  if (len2 > 1e-12) t = ((px - x1) * dx + (pz - z1) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: x1 + dx * t, z: z1 + dz * t };
}

export class CollisionWorld {
  constructor(name) {
    this.name = name || 'world';
    /* segments: {x1,z1,x2,z2,tag,active} — active is () => boolean or
       true; a closed door leaf's segment is active only while the leaf
       is closed, so an open doorway is the only passage. */
    this.segments = [];
    /* boxes: {cx,cz,hx,hz,tag,active} — axis-aligned in this world's
       plane. Rooms register rotated rectangles as 4 segments instead. */
    this.boxes = [];
    /* arcs: {cx,cz,r,gaps:[{angle,half,active}]} — a circular wall of
       radius r; gaps are doorway holes in it (angle in the door
       convention above). Inside a gap the circle lets the character
       pass up to r + 0.8 m (the doorway corridor); outside a gap it
       stops him at r - radius. */
    this.arcs = [];
  }

  addSegment(x1, z1, x2, z2, tag, active) {
    const s = { x1, z1, x2, z2, tag: tag || 'wall', active: active || null };
    this.segments.push(s);
    return s;
  }

  /* Closed loop of segments from corner points [[x,z], ...]. */
  addLoop(corners, tag, active) {
    const out = [];
    for (let i = 0; i < corners.length; i++) {
      const a = corners[i], b = corners[(i + 1) % corners.length];
      out.push(this.addSegment(a[0], a[1], b[0], b[1], tag, active));
    }
    return out;
  }

  addBox(cx, cz, hx, hz, tag, active) {
    const b = { cx, cz, hx, hz, tag: tag || 'box', active: active || null };
    this.boxes.push(b);
    return b;
  }

  addArc(cx, cz, r, gaps) {
    const a = { cx, cz, r, gaps: gaps || [] };
    this.arcs.push(a);
    return a;
  }

  _isActive(c) {
    return !c.active || c.active();
  }

  /* Resolve a circle of `radius` at (px,pz) against every collider.
     Returns {x, z, hit, tags} — the corrected position, whether any
     collider pushed it, and the tags of the colliders hit. Pure: the
     inputs are never mutated. Callers move the character to the
     returned position. */
  resolve(px, pz, radius) {
    let x = px, z = pz;
    let hit = false;
    const tags = [];
    const mark = (tag) => { hit = true; if (tag && !tags.includes(tag)) tags.push(tag); };
    /* Several passes so a corner push-out that lands inside a second
       collider is itself resolved (wall corner + door leaf, bench
       corner + side wall). */
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const a of this.arcs) {
        const dx = x - a.cx, dz = z - a.cz;
        const d = Math.hypot(dx, dz);
        if (d < 1e-9) continue;
        const ang = Math.atan2(dx, -(dz));
        let inGap = false;
        for (const g of a.gaps) {
          if (g.active && !g.active()) continue;
          if (Math.abs(angNorm(ang - g.angle)) <= g.half) { inGap = true; break; }
        }
        const limit = inGap ? a.r + 0.8 : a.r - radius;
        if (d > limit) {
          const s = limit / d;
          x = a.cx + dx * s; z = a.cz + dz * s;
          mark(inGap ? 'doorway-corridor' : 'arc-wall');
          moved = true;
        }
      }
      for (const s of this.segments) {
        if (!this._isActive(s)) continue;
        const c = closestOnSegment(x, z, s.x1, s.z1, s.x2, s.z2);
        let dx = x - c.x, dz = z - c.z;
        let d = Math.hypot(dx, dz);
        if (d >= radius) continue;
        if (d < 1e-9) {
          /* Dead centre on the segment: push along its normal. */
          const ex = s.x2 - s.x1, ez = s.z2 - s.z1;
          const el = Math.hypot(ex, ez) || 1;
          dx = -ez / el; dz = ex / el; d = 0;
        }
        const ux = d < 1e-9 ? dx : dx / d;
        const uz = d < 1e-9 ? dz : dz / d;
        x += ux * (radius - d); z += uz * (radius - d);
        mark(s.tag);
        moved = true;
      }
      for (const b of this.boxes) {
        if (!this._isActive(b)) continue;
        const qx = Math.max(b.cx - b.hx, Math.min(x, b.cx + b.hx));
        const qz = Math.max(b.cz - b.hz, Math.min(z, b.cz + b.hz));
        let dx = x - qx, dz = z - qz;
        const d = Math.hypot(dx, dz);
        if (d >= radius) continue;
        if (d > 1e-9) {
          x = qx + (dx / d) * radius; z = qz + (dz / d) * radius;
        } else {
          /* Centre inside the box: leave along the smallest penetration. */
          const pxIn = b.hx - Math.abs(x - b.cx);
          const pzIn = b.hz - Math.abs(z - b.cz);
          if (pxIn < pzIn) x = b.cx + (x >= b.cx ? b.hx + radius : -(b.hx + radius));
          else z = b.cz + (z >= b.cz ? b.hz + radius : -(b.hz + radius));
        }
        mark(b.tag);
        moved = true;
      }
      if (!moved) break;
    }
    return { x, z, hit, tags };
  }
}

/* CharacterController — the stickman: one radius, one world at a time,
   and the only place that turns an attempted move into a resolved one.
   Callers (hall tick, room tick, cursor-follow, keyboard) all move the
   man by proposing a new position and taking the resolved one back.
   `blocked` is true when the man barely moved although the proposal
   moved him — i.e. a collider stopped him, not arrival: the caller
   should drop the walk target and stop (so the door dwell can run)
   instead of pushing against the wall forever. */
export class CharacterController {
  constructor(world, radius) {
    this.world = world || null;
    this.radius = radius === undefined ? 0.35 : radius;
  }

  setWorld(world) { this.world = world; }

  /* prev = position before this frame's move, next = proposed position
     after this frame's move. Returns {x, z, blocked, hit, tags}. */
  resolveMove(prevX, prevZ, nextX, nextZ) {
    if (!this.world) return { x: nextX, z: nextZ, blocked: false, hit: false, tags: [] };
    const r = this.world.resolve(nextX, nextZ, this.radius);
    const attempted = Math.hypot(nextX - prevX, nextZ - prevZ);
    const achieved = Math.hypot(r.x - prevX, r.z - prevZ);
    const blocked = attempted > 0.01 && achieved < attempted * 0.25;
    return { x: r.x, z: r.z, blocked, hit: r.hit, tags: r.tags };
  }
}
