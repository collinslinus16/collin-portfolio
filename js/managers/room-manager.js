/* room-manager.js — RoomManager (spec §4.3, Phase 3).
   ------------------------------------------------------------------
   Owns room lifecycle: enter / exit, which room is active, no room
   left active underneath another, return-to-hall placement.

   Guarantee: at most ONE room is active at a time. enter() refuses
   (returns false) while another room is active — the hall must
   finish the current exit before a new entry starts. exit() refuses
   when the room being exited is not the active one. There is no
   path that leaves two rooms active, and no path that loses the
   active room without an exit (the hall's failure path calls
   forceExit, which is logged).

   The manager owns the active-room key. hall3d.js keeps
   state.lastRoomKey as a mirror, updated ONLY through the onChange
   callback this manager calls — the hall never assigns it directly
   (grep for `lastRoomKey =` outside this file: only the callback
   and init). Every guard that used to read lastRoomKey keeps
   reading it; the value is always the manager's value.

   Return-to-hall placement: the visitor returns to the hall
   outside the SAME door he entered, 1.8 m in front of it, facing
   the hall — never at another door, never inside the wall. The
   placement is computed from the door's own position + angle, so it
   cannot disagree with the visible door.
   ------------------------------------------------------------------
   Pure logic (plain {x, z} + door angles) — no DOM, no three.js. */

export class RoomManager {
  constructor(onChange) {
    this.activeRoom = null; /* room key, or null when in the hall */
    this._onChange = typeof onChange === 'function' ? onChange : null;
    this.enteredAt = 0;
  }

  isInside(key) {
    return key ? this.activeRoom === key : this.activeRoom !== null;
  }

  /* Enter a room. Refuses while another room is active. Returns
     true on success, false on refusal. */
  enter(key) {
    if (!key) return false;
    if (this.activeRoom && this.activeRoom !== key) return false;
    this.activeRoom = key;
    this.enteredAt = Date.now();
    if (this._onChange) this._onChange(key);
    return true;
  }

  /* Exit the active room. Refuses when the room is not the active
     one (a stale exit can never clear a newer entry). */
  exit(key) {
    if (!key || this.activeRoom !== key) return false;
    this.activeRoom = null;
    if (this._onChange) this._onChange(null);
    return true;
  }

  /* Error recovery only (asset failure mid-room): clear the active
     room without the normal exit animation. The hall logs the call. */
  forceExit() {
    const was = this.activeRoom;
    this.activeRoom = null;
    if (this._onChange) this._onChange(null);
    return was;
  }

  /* Return placement: 1.8 m in front of the door, on the hall side.
     doorPos {x, z} is the door's world position, doorAngle its arc
     angle (0 = centre door). The hall-side normal is
     (-sin a, cos a) — the same normal the hall uses for approach
     points, so the placement agrees with the visible door. */
  static returnPlacement(doorPos, doorAngle, distance) {
    const d = distance === undefined ? 1.8 : distance;
    return {
      x: doorPos.x + -Math.sin(doorAngle) * d,
      z: doorPos.z + Math.cos(doorAngle) * d,
    };
  }

  /* Approach point: 1.0 m in front of the door — where the man
     stands for the dwell that opens it. Same normal, same source. */
  static approachPoint(doorPos, doorAngle, distance) {
    const d = distance === undefined ? 1.0 : distance;
    return {
      x: doorPos.x + -Math.sin(doorAngle) * d,
      z: doorPos.z + Math.cos(doorAngle) * d,
    };
  }
}
