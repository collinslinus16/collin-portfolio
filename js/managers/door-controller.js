/* door-controller.js — DoorController (spec §4.3, Phase 3).
   ------------------------------------------------------------------
   Owns door state. ONE state machine for every door; the hall never
   tracks "is this door open" in two places again.

   States (see INTERACTION-STATE-MACHINES.md):
     CLOSED  — leaf shut; its collider segment is active; the man
               stops at the leaf. The only exit from CLOSED is
               requestOpen (arrival + dwell, or a drop near the door).
     OPENING — leaf swinging (hinge animation running). The leaf's
               collider deactivates once the pivot has turned past
               0.6 rad; the man waits at the approach point until
               then. No second open can start while OPENING.
     OPEN    — leaf fully open; the doorway is the only passage
               through the wall. The man may begin a passage.
     PASSAGE — the man is physically walking through the open
               doorway with collision ON (hall world, leaf inactive,
               arc gap active). Completes when he is past the wall
               plane; then the room takes over (state back to OPEN,
               visitor inside). A passage cannot start from CLOSED
               or OPENING, and a close cannot start during PASSAGE.
     CLOSING — leaf swinging shut (return to hall). Completes when
               the pivot is back at 0.
     BLOCKED — an open was requested while the door could not open
               (another door mid-transition, a room already active).
               BLOCKED always resolves: it clears the moment the
               blocker clears, or the request is simply refused and
               the door returns to CLOSED. No frozen state: every
               state has exactly one exit, and a watchdog in the hall
               completes a passage that stalls (see doorway transit).

   Split of responsibility: this controller owns the STATE (which
   state, which door, whether a transition is legal). hall3d.js owns
   the ANIMATION (leaf pivot rotation, camera flights) and calls
   markLeafOpen / markClosed / markPassageComplete when the animation
   or the man's position says so. The controller never touches the
   scene graph; the hall never decides a transition on its own.
   ------------------------------------------------------------------
   Pure state machine — no DOM, no three.js, importable in node for
   the doorway-transit simulation test. */

export const DoorState = {
  CLOSED: 'closed',
  OPENING: 'opening',
  OPEN: 'open',
  PASSAGE: 'passage',
  CLOSING: 'closing',
  BLOCKED: 'blocked',
};

export class DoorController {
  constructor() {
    this.state = DoorState.CLOSED;
    this.key = null; /* door key currently transitioning / open */
    this.blockReason = null;
    this.passageStartedAt = 0;
  }

  get isClosed() { return this.state === DoorState.CLOSED; }
  get isOpen() { return this.state === DoorState.OPEN; }
  get isTransitioning() {
    return this.state === DoorState.OPENING ||
      this.state === DoorState.PASSAGE ||
      this.state === DoorState.CLOSING;
  }

  /* Request an open. Legal only from CLOSED with no door already
     open. Returns true when the open starts; false when refused —
     and the refusal is recorded as BLOCKED with a reason, never
     silently swallowed, so the hall can say why (and clear it).
     A stale BLOCKED (a refusal whose leaf has since finished
     closing, or a refusal made while a room was active) clears
     on the next fresh request: BLOCKED always resolves, never
     wedges the doors until reload (Phase 5, D-5.1 — a drag-drop
     onto a second door during a leaf close refused into BLOCKED
     and no caller ever cleared it). */
  requestOpen(key) {
    if (this.state === DoorState.BLOCKED) {
      /* Stale refusal: the door is closed (or was never open) —
         clear it and treat this as the fresh open it is. */
      this.state = DoorState.CLOSED;
      this.key = null;
      this.blockReason = null;
    }
    if (this.state !== DoorState.CLOSED) {
      const was = this.state;
      this.state = DoorState.BLOCKED;
      this.blockReason = 'door ' + (this.key || key) + ' is ' + was;
      return false;
    }
    this.key = key;
    this.state = DoorState.OPENING;
    this.blockReason = null;
    return true;
  }

  /* The leaf has actually swung (pivot rotation > 0.6 rad): the
     doorway is open. Legal only from OPENING. */
  markLeafOpen() {
    if (this.state !== DoorState.OPENING) return false;
    this.state = DoorState.OPEN;
    return true;
  }

  /* The man starts walking through the open doorway. Legal only
     from OPEN. Collision stays ON for the whole passage. */
  beginPassage(nowMs) {
    if (this.state !== DoorState.OPEN) return false;
    this.state = DoorState.PASSAGE;
    this.passageStartedAt = nowMs || 0;
    return true;
  }
  /* The man is past the wall plane; the room takes over. The door
     stays open behind him (state back to OPEN, visitor inside). */
  completePassage() {
    if (this.state !== DoorState.PASSAGE) return false;
    this.state = DoorState.OPEN;
    this.passageStartedAt = 0;
    return true;
  }

  /* Start closing (return to hall). Legal from OPEN, and from OPENING
     (an open interrupted by a return closes from mid-swing — the leaf
     is a hinge, not a latch; the superseded open's onDone is a
     no-op once the state is CLOSING). Never during a passage. */
  beginClose() {
    if (this.state !== DoorState.OPEN && this.state !== DoorState.OPENING) return false;
    this.state = DoorState.CLOSING;
    return true;
  }

  /* The leaf is back at 0. Legal from CLOSING — and from BLOCKED:
     a refusal recorded while the leaf was closing must not swallow
     the close that follows it (Phase 5, D-5.1). The leaf DID close,
     so the controller is CLOSED either way. */
  markClosed() {
    if (this.state !== DoorState.CLOSING && this.state !== DoorState.BLOCKED) return false;
    this.state = DoorState.CLOSED;
    this.key = null;
    this.blockReason = null;
    return true;
  }

  /* Clear a BLOCKED refusal back to CLOSED (the blocker cleared, or
     the visitor walked away). The key is kept only if a door is
     actually open; a blocked open never leaves a door half-open. */
  clearBlocked() {
    if (this.state !== DoorState.BLOCKED) return false;
    this.state = DoorState.CLOSED;
    this.key = null;
    this.blockReason = null;
    return true;
  }

  /* Force-reset for error recovery (asset failure mid-transition):
     returns to CLOSED with no door open. Only the hall's failure
     path calls this; normal flows use the transitions above. */
  forceReset() {
    this.state = DoorState.CLOSED;
    this.key = null;
    this.blockReason = null;
    this.passageStartedAt = 0;
  }
}
