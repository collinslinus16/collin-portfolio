/* camera-manager.js — CameraManager (spec §4.3, Phase 3).
   ------------------------------------------------------------------
   Owns the camera: Hall view / Door approach / Door transition /
   Interior view / Mobile interior view / Return to hall, the 3.8 m
   minimum-distance clamp, keepManInFrame, and the per-room framing
   (including the portrait-specific configurations Phase 4 will use).
   ONE owner: hall3d.js no longer computes follow/clamp maths inline
   — the tick calls these methods. The animation itself (lerping the
   camera along a flight) stays in hall3d.js; this manager owns the
   framing rules and the safety clamps that run every frame.

   The clamp (Phase 1, priority 7): the follow camera never gets so
   close to the man that he fills the screen. CAM_MIN_DIST is a 3D
   distance to the man's chest (y 0.9): at 3.8 m the 1.48 m man spans
   ~48% of frame height on desktop (44° FOV) and ~32% on the phone
   (62° FOV). When it engages, the camera dollies back HORIZONTALLY
   (keeping height — a straight 3D push would lift it over him and
   drop him out of the bottom of the frame) and the look target tilts
   part-way toward him. Hall only: room cameras have their own
   geometry (Phase 4).

   Frame-keep (Phase 1, D-02a): if the man drifts past 80% of the
   horizontal half-width, the view swings toward him (eased, half the
   excess per frame), so fast drags cannot leave him out of frame.
   Inert in the central zone, so the approved framing is exact at
   home and on the road.
   ------------------------------------------------------------------
   The two safety functions are verbatim the Phase 1 implementations
   (previously inline in hall3d.js); the simulation tests
   (camera-clamp-sim-test.js) mirror this file's maths. */

import * as THREE from 'three';

export const CAM_MIN_DIST = 3.8;
export const MAN_HEIGHT = 1.48;

/* Camera views. The manager records which view is active; hall3d.js
   performs the flights. A view change is always explicit — the camera
   never drifts between views on its own. */
export const CameraView = {
  HALL: 'hall',
  DOOR_APPROACH: 'door-approach',
  DOOR_TRANSITION: 'door-transition',
  INTERIOR: 'interior',
  MOBILE_INTERIOR: 'mobile-interior',
  RETURN_TO_HALL: 'return-to-hall',
};

/* Per-room framing (spec §4.6). Coursework is the only real 3D room
   yet, so it is the only entry; Phase 4 adds one entry per room as
   it is built — a room with no entry here uses the hall defaults and
   is NOT complete. fovDesk/fovMob are the entry FOVs; entryCam /
   entryLook are room-local (x, y, z) for the establishing view.
   DESKTOP uses each room's own entryCam/entryLook. PORTRAIT uses the
   shared ROOM_ENTRY_MOB entry for every room (Step 5, Jan 1; entry
   revised Step 1, Jan 2): all nine rooms are the same 7.5 x 5.5 m box
   with the same doorway, so one establishing view serves them all —
   the camera sits inside the room just past the doorway (z 0.35),
   higher (y 2.4), FOV 80, looking down slightly at the back wall,
   so the room's furniture is visible on entry instead of the door
   frame filling the screen. */
/* Shared portrait establishing entry — see the header comment. The
   camera sits INSIDE the room, just past the doorway (z 0.35), higher
   (y 2.4) and looking down slightly at the back wall (entryLook y 0.9,
   z 4.5), so the door frame no longer fills the screen and the room's
   furniture is visible on entry. dollyZ 0.3 is where the camera ends
   up as he walks back to the doorway (nearDoor = 1). (Step 1, Jan 2:
   the old entry put the camera outside the room at z -0.6, y 1.6,
   and the door frame ~0.7 m in front of it filled the phone screen.) */
export const ROOM_ENTRY_MOB = {
  entryCam: [0, 2.4, 0.35], entryLook: [0, 0.9, 4.5], dollyZ: 0.3,
};

export const ROOM_FRAMING = {
  coursework: {
    fovDesk: 62, fovMob: 80,
    entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5],
    note: 'Side benches sit ~42° off the doorway axis; 62° desktop FOV shows all four on entry. Portrait uses the shared establishing view (camera back in the hall, FOV 80): the two back benches and the chalkboard read as furnished on entry, the outer benches come into view as the camera pans with the man.',
  },
  ai: {
    fovDesk: 62, fovMob: 80,
    entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5],
    note: 'Three workbenches across the back wall; the experiment shelf is on the right wall and comes into view as the camera pans with the man.',
  },
  academic: {
    fovDesk: 62, fovMob: 80,
    entryCam: [0, 2.5, 0.7], entryLook: [0, 1.1, 4.5],
    note: 'GPA centrepiece on its pedestal centre-room; transcript plaques on the back wall; skills/modes boards on the side walls.',
  },
  internship: {
    fovDesk: 62, fovMob: 80,
    entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5],
    note: 'Role Fit screen centre-room; experience cards on the back wall; availability board right, contact desk front-left.',
  },
  contact: {
    fovDesk: 62, fovMob: 80,
    entryCam: [0, 2.5, 0.7], entryLook: [0, 1.2, 4.6],
    note: 'Pegboard fills the back wall; message desk centre-room.',
  },
  resume: {
    fovDesk: 62, fovMob: 80,
    entryCam: [0, 2.6, 0.7], entryLook: [0, 1.0, 4.0],
    note: 'Six orbs on floor discs across the room; snapshot board on the back wall; shortcuts desk front-right.',
  },
  github: {
    fovDesk: 62, fovMob: 80,
    entryCam: [0, 2.5, 0.7], entryLook: [0, 1.2, 4.6],
    note: 'Contribution grid fills the back wall; flagship panels on the side walls.',
  },
  brain: {
    fovDesk: 62, fovMob: 80,
    entryCam: [0, 2.5, 0.7], entryLook: [0, 1.0, 4.5],
    note: 'Idea Wall on the back wall; journal cards left, Creator Corner right, music desk back-right.',
  },
  journey: {
    fovDesk: 62, fovMob: 80,
    entryCam: [0, 2.5, 0.7], entryLook: [0, 1.2, 4.6],
    note: 'Six station pedestals on an arc across the back; intro board left, photo frame right.',
  },
};

export class CameraManager {
  constructor(camera) {
    this.camera = camera || null;
    this.view = CameraView.HALL;
  }

  setView(view) { this.view = view; }

  /* Framing for a room key + viewport. Returns {fov, entryCam,
     entryLook, dollyZ} or null when the room has no framing entry
     (Phase 4 has not defined it yet — the caller must not guess).
     Portrait returns the shared ROOM_ENTRY_MOB establishing entry
     (Step 5); desktop returns the room's own entry. */
  framingFor(roomKey, portrait) {
    const f = ROOM_FRAMING[roomKey];
    if (!f) return null;
    if (portrait) {
      return {
        fov: f.fovMob,
        entryCam: ROOM_ENTRY_MOB.entryCam, entryLook: ROOM_ENTRY_MOB.entryLook,
        dollyZ: ROOM_ENTRY_MOB.dollyZ,
      };
    }
    return {
      fov: f.fovDesk,
      entryCam: f.entryCam, entryLook: f.entryLook,
      dollyZ: -0.3,
    };
  }

  /* Minimum camera–man distance, enforced every frame in the follow
     branches. Mutates camera.position and look (a THREE.Vector3 the
     caller owns); returns true when the clamp engaged. */
  enforceMinDistance(camera, look, manPos) {
    const cam = camera || this.camera;
    if (!cam || !look || !manPos) return false;
    const chest = new THREE.Vector3(manPos.x, 0.9, manPos.z);
    const d = cam.position.distanceTo(chest);
    if (d >= CAM_MIN_DIST || d < 1e-6) return false;
    const k = Math.max(0, Math.min(1, (CAM_MIN_DIST - d) / CAM_MIN_DIST));
    const dx = cam.position.x - chest.x, dz = cam.position.z - chest.z;
    const dh = Math.hypot(dx, dz);
    const dy = cam.position.y - chest.y;
    const needH = Math.sqrt(Math.max(0, CAM_MIN_DIST * CAM_MIN_DIST - dy * dy));
    let ux, uz;
    if (dh > 0.75) { ux = dx / dh; uz = dz / dh; }
    else {
      const bx = cam.position.x - look.x, bz = cam.position.z - look.z;
      const bl = Math.hypot(bx, bz);
      if (bl > 1e-6) { ux = bx / bl; uz = bz / bl; }
      else { ux = 0; uz = 1; }
    }
    cam.position.x = chest.x + ux * needH;
    cam.position.z = chest.z + uz * needH;
    look.lerp(chest, 0.7 * k);
    cam.lookAt(look);
    return true;
  }

  /* Frame-keep: swing the view toward the man when he drifts past
     80% of the horizontal half-width. Mutates look; returns true
     when it acted. */
  keepManInFrame(camera, look, manPos) {
    const cam = camera || this.camera;
    if (!cam || !look || !manPos) return false;
    const toManX = manPos.x - cam.position.x;
    const toManZ = manPos.z - cam.position.z;
    const toLookX = look.x - cam.position.x;
    const toLookZ = look.z - cam.position.z;
    if (Math.hypot(toManX, toManZ) < 1e-6 || Math.hypot(toLookX, toLookZ) < 1e-6) return false;
    const yawMan = Math.atan2(toManX, -toManZ);
    const yawView = Math.atan2(toLookX, -toLookZ);
    const halfH = Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect);
    const margin = halfH - THREE.MathUtils.degToRad(4);
    const excess = Math.abs(yawMan - yawView) - margin;
    if (excess <= 0) return false;
    const dir = Math.sign(yawMan - yawView);
    const step = dir * Math.min(excess, 0.35) * 0.5;
    const newYaw = yawView + step;
    const len = Math.hypot(toLookX, toLookZ);
    look.x = cam.position.x + len * Math.sin(newYaw);
    look.z = cam.position.z - len * Math.cos(newYaw);
    cam.lookAt(look);
    return true;
  }
}
