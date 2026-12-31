/* interaction-manager.js — InteractionManager (spec §4.3, Phase 3).
   ------------------------------------------------------------------
   Owns object interaction: workstation states, hover highlight, and
   the small panel that appears when using an object inside a scene.

   Workstation states (see INTERACTION-STATE-MACHINES.md):
     Idle       — the object sits in the scene, usable, unhighlighted.
     Hovered    — the visitor's pointer is over it; it is highlighted
                  (the registered highlight runs) and the pointer
                  becomes a hand. Hover never opens anything.
     Selected   — the visitor tapped/clicked it; its action runs and
                  its panel opens (state becomes Panel open).
     Panel open — the small readable panel is showing (HTML/CSS over
                  the 3D scene — the panel is TEXT, never the room
                  itself). Exactly one panel is open at a time:
                  opening a second closes the first. Escape, the
                  panel's Back button, or tapping elsewhere closes it
                  back to Idle. A panel can never trap the visitor:
                  close always works, and closing never moves the man.

   What this manager does NOT own: the panel's CONTENT (the room's
   own copy, e.g. CW_PANEL_COPY in hall3d.js), the HTML room panels
   themselves (Phase 4 owns those as object-use text inside 3D
   rooms), or the man's movement (CharacterController). It owns the
   state transitions and the one-panel-open guarantee.
   ------------------------------------------------------------------
   Pure state + callbacks — no DOM, no three.js. The highlight
   callback is supplied by the room (it knows how its objects light
   up); this manager only decides WHEN it runs. */

export const WorkstationState = {
  IDLE: 'idle',
  HOVERED: 'hovered',
  SELECTED: 'selected',
  PANEL_OPEN: 'panel-open',
};

export class InteractionManager {
  constructor() {
    this.objects = new Map(); /* id -> {state, onUse, onHover, onUnhover} */
    this.panelOpenId = null;
    this.hoveredId = null;
  }

  register(id, handlers) {
    if (!id) return false;
    this.objects.set(id, {
      state: WorkstationState.IDLE,
      onUse: (handlers && handlers.onUse) || null,
      onHover: (handlers && handlers.onHover) || null,
      onUnhover: (handlers && handlers.onUnhover) || null,
    });
    return true;
  }

  unregister(id) {
    if (this.panelOpenId === id) this.panelOpenId = null;
    if (this.hoveredId === id) this.hoveredId = null;
    return this.objects.delete(id);
  }

  state(id) {
    const o = this.objects.get(id);
    return o ? o.state : null;
  }

  /* Pointer over an object: highlight it. Hovering a second object
     unhovers the first. Hover never opens a panel. */
  hover(id) {
    if (this.hoveredId === id) return true;
    if (this.hoveredId) this._setHover(this.hoveredId, false);
    const o = this.objects.get(id);
    if (!o || o.state === WorkstationState.PANEL_OPEN) return false;
    this.hoveredId = id;
    this._setHover(id, true);
    return true;
  }

  unhover(id) {
    if (this.hoveredId !== id) return false;
    this._setHover(id, false);
    this.hoveredId = null;
    return true;
  }

  _setHover(id, on) {
    const o = this.objects.get(id);
    if (!o) return;
    if (on) {
      o.state = WorkstationState.HOVERED;
      if (o.onHover) o.onHover();
    } else {
      if (o.state === WorkstationState.HOVERED) o.state = WorkstationState.IDLE;
      if (o.onUnhover) o.onUnhover();
    }
  }

  /* Use an object: select it, close any other open panel first,
     run its action, and mark its panel open. Returns false when the
     object is unknown or has no action — nothing opens then. */
  select(id) {
    const o = this.objects.get(id);
    if (!o || !o.onUse) return false;
    if (this.panelOpenId && this.panelOpenId !== id) this.closePanel();
    if (this.hoveredId === id) this.hoveredId = null;
    o.state = WorkstationState.SELECTED;
    const ok = o.onUse();
    if (ok === false) {
      /* The action refused (no panel to show): back to Idle, no
         panel marked open. */
      o.state = WorkstationState.IDLE;
      return false;
    }
    o.state = WorkstationState.PANEL_OPEN;
    this.panelOpenId = id;
    return true;
  }

  /* Close the open panel (Escape / Back button / tapping elsewhere).
     Always works, never moves the man, never traps the visitor. */
  closePanel() {
    if (!this.panelOpenId) return false;
    const o = this.objects.get(this.panelOpenId);
    if (o && o.state === WorkstationState.PANEL_OPEN) o.state = WorkstationState.IDLE;
    this.panelOpenId = null;
    return true;
  }

  closeAll() {
    this.closePanel();
    if (this.hoveredId) this.unhover(this.hoveredId);
  }
}
