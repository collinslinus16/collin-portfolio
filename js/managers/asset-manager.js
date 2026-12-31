/* asset-manager.js — AssetManager (spec §4.3, Phase 3).
   ------------------------------------------------------------------
   Owns asset loading: lazy room loading, lazy HDRI, disposal of
   unloaded room resources, loading indicators, and failed-asset
   recovery with a message + retry — never a black screen, never a
   frozen character.
   - The hall's recovery from a failed asset load is the designed CSS
     fallback hall (hall3d.js bail()): the page never goes black.
     This manager's own recovery path is for room entry and for the
     HDRI: a room that fails to build shows a message + a retry
     button in the hall and the man stays in the hall, walkable; the
     HDRI failing keeps the RoomEnvironment fallback (the warm look
     degrades, the hall does not break).
   - Disposal is real Three.js disposal (geometry / material / map
     dispose, texture dispose). A room unmounted with dispose=true
     frees its GPU resources; a room kept mounted (Coursework, once
     built) keeps its state on purpose — that is a WorldManager
     decision, not an AssetManager leak.
   - Lazy HDRI: loads only after the first frame has drawn, so it is
     never on the first-paint critical path (Phase 1, D-09).
   ------------------------------------------------------------------
   Takes loaders / scenes as arguments; imports no three.js itself
   (the dispose walk uses the object's own traverse/dispose). */

export class AssetManager {
  constructor() {
    this._rooms = new Map(); /* key -> built room group (or any value) */
    this._building = new Map(); /* key -> in-flight build promise */
  }

  /* Lazy HDRI, after the first frame. `loadFn` is the RGBELoader
     loadAsync bound by the caller; `applyFn` installs the environment
     (pmrem.fromEquirectangular). Returns true on success, false on
     failure — and failure keeps whatever environment was already set
     (RoomEnvironment), it never blanks the scene. */
  async loadHDRI(loadFn, applyFn) {
    try {
      const hdr = await loadFn();
      applyFn(hdr);
      return true;
    } catch (e) {
      console.warn('[AssetManager] HDRI failed, staying on RoomEnvironment', e);
      return false;
    }
  }

  /* Build a room once, lazily, on first entry. Concurrent entries
     share the in-flight build. The builder is the room's own
     function; this manager only guarantees it runs once. */
  loadRoomOnce(key, builder) {
    if (this._rooms.has(key)) return Promise.resolve(this._rooms.get(key));
    if (this._building.has(key)) return this._building.get(key);
    const p = Promise.resolve()
      .then(() => builder())
      .then((room) => {
        this._rooms.set(key, room);
        this._building.delete(key);
        return room;
      })
      .catch((e) => {
        this._building.delete(key);
        throw e;
      });
    this._building.set(key, p);
    return p;
  }

  getRoom(key) { return this._rooms.get(key) || null; }
  hasRoom(key) { return this._rooms.has(key); }

  /* Real disposal of a Three.js subtree: geometries, materials and
     their maps, then textures. Safe to call on a group that was
     never added to a scene. */
  disposeObject(root) {
    if (!root || typeof root.traverse !== 'function') return;
    root.traverse((o) => {
      if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        if (!m) continue;
        for (const k of Object.keys(m)) {
          const v = m[k];
          if (v && v.isTexture && typeof v.dispose === 'function') v.dispose();
        }
        if (typeof m.dispose === 'function') m.dispose();
      }
    });
  }

  /* Loading indicator: plain text in the hall loading line. */
  showLoading(el, text) {
    if (el) el.textContent = text;
  }

  /* Failed-asset recovery: a human message in the hall loading line
     plus a visible retry button. `retryFn` runs when the visitor
     taps retry; the default is a page reload. The man is never left
     frozen: this is only ever shown while the hall is still the
     active scene. The loading line is display:none once the hall
     class is set, so the message forces it visible inline. */
  showLoadError(loadingEl, retryBtn, message, retryFn) {
    if (loadingEl) {
      loadingEl.textContent = message;
      loadingEl.style.display = 'flex';
    }
    if (retryBtn) {
      retryBtn.hidden = false;
      retryBtn.onclick = () => {
        retryBtn.hidden = true;
        if (retryFn) retryFn();
        else window.location.reload();
      };
    }
    console.warn('[AssetManager] asset failure shown to visitor:', message);
  }
}
