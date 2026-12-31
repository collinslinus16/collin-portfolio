/* input-manager.js — InputManager (spec §4.3, Phase 3).
   ------------------------------------------------------------------
   Owns input: ONE input model. No input may bypass the collision
   system — every input here only ever proposes a walk target (or a
   door to walk to); the CharacterController resolves the move in the
   tick, whatever the input was. The per-input table (PHYSICS-
   DECISION.md §2) is implemented here as predicates, so the hall's
   pointer/keyboard handlers ask this manager instead of re-deciding.

   | Input | What moves the man | What does NOT move him |
   | Mouse move (no button) | floor-plane projection of the cursor becomes the walk target (door snap + bulb point apply) | hovering HTML header/pills/fallback (no canvas pointermove fires); a ray that misses the floor; while a door/room/world owns the screen |
   | Keyboard WASD/arrows | held keys nudge the walk target at 2.2 m/s | while a door/room/world/panel owns the screen; holding a key suspends mouse-follow until released |
   | Touch drag | dragging the man, or dragging the floor (retargeting walk point); a tap is click-to-walk | a stationary touch; a touch starting on a bench (opens its card) |
   | Keyboard door-select (NEW, Phase 3, closes D-16) | digit 1–9/0 walks him to that door's approach point; Tab cycles a focused door (highlighted chip), Enter walks to it | while typing in an input/textarea; while a door/room/world owns the screen |
   | Reduced motion (NEW, Phase 3, closes D-16) | prefers-reduced-motion: camera/door transitions become instant, the lamp pendulum stays still, camera follow snaps instead of easing | — |

   DOM-free except for matchMedia (guarded for non-browser use).
   No import of three.js. */

export class InputManager {
  constructor() {
    this.reducedMotion = false;
    try {
      if (typeof window !== 'undefined' && window.matchMedia) {
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      }
    } catch (e) { this.reducedMotion = false; }
    this.lastInput = 'mouse'; /* 'mouse' | 'keyboard' | 'touch' */
    this.focusedDoorIndex = -1; /* -1 = none focused (keyboard door-select) */
  }

  /* Transition duration under reduced motion: instant (0.01 s keeps
     the animation machinery's onDone callbacks running; 0 would
     divide by zero in the tick's t/dur). */
  transitionDuration(dur) {
    return this.reducedMotion ? 0.01 : dur;
  }

  /* Camera-follow easing factor under reduced motion: snap (k=1)
     instead of easing, so the camera never glides after the man. */
  followEase(dt, baseK) {
    return this.reducedMotion ? 1 : baseK;
  }

  /* Any movement key held? While one is, mouse-follow is suspended —
     the keys own the target that tick, so mouse and keyboard never
     fight. No latch, no mode to get stuck in. */
  keysSuspendFollow(keys) {
    return !!(keys && Object.values(keys).some(Boolean));
  }

  /* Mouse-follow predicate: pointermove with a mouse and no button
     held, and none of the guards active. Touch never enters this
     branch (pointerType gate), so touch-drag cannot fight it. */
  mouseFollowAllowed(e, guards) {
    if (!e || e.pointerType !== 'mouse' || e.buttons !== 0) return false;
    if (!guards) return true;
    if (guards.opening || guards.worldOpen || guards.panelOpen) return false;
    if (guards.roomOpen && !guards.inRoomWithFollow) return false;
    if (this.keysSuspendFollow(guards.keys)) return false;
    return true;
  }

  /* Keyboard door-select: digit keys 1–9 select doors 1–9, 0 selects
     door 10. Returns the door index (0-based) or -1. */
  doorIndexForDigit(key) {
    if (key >= '1' && key <= '9') return key.charCodeAt(0) - 49;
    if (key === '0') return 9;
    return -1;
  }

  /* Tab cycles the focused door (wraps). Returns the new index. */
  cycleFocus(dir, count) {
    if (!count) return -1;
    if (this.focusedDoorIndex < 0) this.focusedDoorIndex = dir > 0 ? 0 : count - 1;
    else this.focusedDoorIndex = (this.focusedDoorIndex + dir + count) % count;
    return this.focusedDoorIndex;
  }

  clearFocus() { this.focusedDoorIndex = -1; }

  /* True when the key event comes from a text field — door-select
     keys must never fire while the visitor is typing (terminal,
     search, message draft). */
  isTypingTarget(e) {
    const t = e && e.target;
    if (!t || !t.tagName) return false;
    const tag = t.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || t.isContentEditable;
  }
}

/* The one shared instance (hall3d.js). */
export const inputManager = new InputManager();
