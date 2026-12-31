/* world-manager.js — WorldManager (spec §4.3, Phase 3).
   ------------------------------------------------------------------
   Owns the world/scene lifecycle: the hall scene, room scenes,
   loading/unloading, and disposal of unloaded room resources.

   - The hall scene is built once (hall3d.js init) and never torn
     down; rooms mount into the same scene/renderer.
   - A room mounts lazily on first entry (AssetManager.loadRoomOnce)
     and stays mounted once built (Coursework keeps its state —
     bench cards, SQL table — across visits). That is deliberate, not
     a leak: unmountRoom() with dispose=true is the Phase 4 path for
     rooms that should free their resources on exit; nothing calls
     it for Coursework in this phase.
   - The drivable world stays an ISOLATED embedded application (its
     own game architecture inside 3d/index.html). The parent only
     coordinates it: lazy iframe load on first 3D-door entry, a dark
     veil until it paints (white-flash hardening, D-18), a 10 s load
     note with a direct link, and exit/cleanup by hiding the overlay.
     Hiding the overlay sets display:none, which makes the iframe's
     document hidden — and the drive's own visibilitychange handler
     pauses its engine hum, music and video (Phase 2,
     pauseDriveSound). The parent never reaches into the iframe, never
     posts it commands, never scripts its audio: there is exactly
     one pause path, owned by the drive, triggered by the parent
     hiding the overlay. If that contract ever breaks, the symptom
     (drive audio over the hall) is a drive-side bug, not a second
     parent-side pause to add.
   - Cleanup on exit: the iframe is NOT destroyed on exit (deliberate
     — re-entry preserves driving progress, missions and
     achievements). It is hidden only. Disposal of the drive happens
     never in a session; it is a single 5 MB page.
   ------------------------------------------------------------------
   Takes DOM elements / scene as arguments; imports no three.js
   (disposal is delegated to AssetManager). */

export class WorldManager {
  constructor({ scene, assetManager }) {
    this.scene = scene || null;
    this.assets = assetManager || null;
    this._mounted = new Map(); /* room key -> group */
    this.driveLoaded = false;
  }

  /* Mount a room into the scene, building it lazily on first entry.
     `builder` is the room's own build function and must return the
     room's root group (it may also add it to the scene itself, as
     buildCourseworkRoom does — mounting is then just tracking). */
  async mountRoom(key, builder) {
    if (this._mounted.has(key)) return this._mounted.get(key);
    const build = this.assets
      ? () => this.assets.loadRoomOnce(key, builder)
      : () => Promise.resolve(builder());
    const room = await build();
    const group = room && room.group ? room.group : room;
    if (group && this.scene && !group.parent) this.scene.add(group);
    this._mounted.set(key, group);
    return group;
  }

  /* Record a room that was built by its own builder (synchronous
     build, e.g. buildCourseworkRoom) instead of through mountRoom.
     The group must already be in the scene; this only tracks it so
     unmountRoom / disposal know about it. */
  registerRoom(key, group) {
    if (!key || !group) return false;
    this._mounted.set(key, group);
    return true;
  }

  getMounted(key) { return this._mounted.get(key) || null; }
  isMounted(key) { return this._mounted.has(key); }

  /* Unmount a room from the scene. With dispose=true its resources
     are freed through the AssetManager; with dispose=false (the
     Coursework default) the group is only removed and can be
     re-mounted without rebuilding. Nothing in Phase 3 unmounts
     Coursework — this is the Phase 4 room lifecycle hook. */
  unmountRoom(key, dispose) {
    const group = this._mounted.get(key);
    if (!group) return false;
    if (this.scene) this.scene.remove(group);
    this._mounted.delete(key);
    if (dispose && this.assets) this.assets.disposeObject(group);
    return true;
  }

  /* Open the embedded drivable world. Lazy: the iframe src is set
     only on first entry, never on the hall critical path. The dark
     veil covers the iframe until its load event fires (an iframe
     document is blank white before its first paint — D-18). If it
     has not loaded in 10 s, a note offers the direct link. Returns
     'loading' on first entry, 'ready' on re-entry. */
  openDriveWorld({ frame, overlay, veil, note }) {
    if (!overlay || !frame) return 'missing';
    if (!this.driveLoaded) {
      this.driveLoaded = true;
      if (veil) veil.hidden = false;
      frame.src = '3d/';
      let loaded = false;
      frame.addEventListener('load', () => {
        loaded = true;
        if (note) note.hidden = true;
        if (veil) veil.hidden = true;
      }, { once: true });
      setTimeout(() => { if (!loaded && note) note.hidden = false; }, 10000);
      overlay.classList.add('open');
      overlay.setAttribute('aria-hidden', 'false');
      return 'loading';
    }
    if (veil) veil.hidden = true;
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    return 'ready';
  }

  /* Close the embedded world: hide the overlay. Hiding it makes the
     iframe's document hidden, which is the drive's own pause trigger
     (visibilitychange -> pauseDriveSound). No postMessage, no
     scripting into the iframe, no second pause path. */
  closeDriveWorld({ overlay }) {
    if (!overlay) return false;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    return true;
  }
}
