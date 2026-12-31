/* audio-manager.js — AudioManager (spec §4.3, Phase 3).
   ------------------------------------------------------------------
   ALL sound goes through here. Rules, enforced in code:
   - No autoplay, ever. Nothing is requested at hall load: the
     constructor never sets a src, and the <audio> element ships with
     no src and preload="none" (Phase 1, D-08/E8).
   - Sound starts only on a visitor choice: entering the Brain room
     (the visitor chose to open the music room) or pressing Play.
     The src is set at that moment, from the caller-supplied URL.
   - Play/pause state is REAL, read from the element (paused/ended),
     never assumed from the last button pressed. The button label
     follows the element, so it can never claim to be playing while
     silent, or silent while playing.
   - Failure handling: a rejected play() (no user gesture yet, no
     network, bad URL) returns false and leaves the state honest —
     no exception escapes to break the room, no fake "playing" UI.
   - Fades are real volume ramps, cancelled cleanly when a new fade
     starts, so a fast enter/leave cannot leave the volume stuck.
   - The embedded drivable world owns its own audio (its engine hum,
     music element and video). The parent NEVER reaches into the
     iframe: hiding the overlay (display:none) makes the iframe's
     document hidden, and the drive's own visibilitychange handler
     pauses its sound (Phase 2, pauseDriveSound). WorldManager hides
     the overlay; AudioManager documents that contract here and does
     not duplicate it. There is no second pause path to drift.
   ------------------------------------------------------------------
   DOM-only (an <audio> element). No import of three.js. */

export class AudioManager {
  constructor(audioEl) {
    this.el = audioEl || null;
    this._srcSet = false;
    this._fadeTimer = null;
  }

  /* Real state, from the element. */
  get playing() {
    return !!(this.el && !this.el.paused && !this.el.ended);
  }

  get hasSource() { return this._srcSet; }

  /* Set the src exactly once, on the visitor's choice — never at
     construction, never at hall load. */
  ensureSrc(url) {
    if (this.el && !this._srcSet && url) {
      this.el.src = url;
      this._srcSet = true;
    }
    return this._srcSet;
  }

  /* Play. Returns true only if playback actually started. A rejection
     (autoplay policy, network, bad URL) returns false, honestly. */
  async play(url) {
    if (!this.el) return false;
    this.ensureSrc(url);
    try {
      await this.el.play();
      return true;
    } catch (e) {
      console.warn('[AudioManager] play() rejected:', e);
      return false;
    }
  }

  pause() {
    if (this.el) this.el.pause();
  }

  /* Toggle, returning the real resulting state. */
  async toggle(url) {
    if (this.playing) {
      this.pause();
      return false;
    }
    return this.play(url);
  }

  _stopFade() {
    if (this._fadeTimer) {
      clearInterval(this._fadeTimer);
      this._fadeTimer = null;
    }
  }

  /* Ramp the volume toward `target` in steps. A new fade cancels the
     old one, so enter/leave races cannot strand the volume. */
  fadeTo(target, step, intervalMs, onDone) {
    if (!this.el) return;
    this._stopFade();
    const stepSize = step === undefined ? 0.05 : step;
    const every = intervalMs === undefined ? 90 : intervalMs;
    this._fadeTimer = setInterval(() => {
      if (!this.el) { this._stopFade(); return; }
      const v = this.el.volume;
      if (Math.abs(target - v) <= stepSize) {
        this.el.volume = target;
        this._stopFade();
        if (onDone) onDone();
        return;
      }
      this.el.volume = Math.max(0, Math.min(1, v + Math.sign(target - v) * stepSize));
    }, every);
  }

  /* Fade in from silence to `target` (default 0.55, the Brain room's
     level) and play. The src is set here, on this choice. */
  async fadeInAndPlay(url, target) {
    if (!this.el) return false;
    this.ensureSrc(url);
    this.el.volume = 0;
    const started = await this.play(url);
    if (!started) return false;
    this.fadeTo(target === undefined ? 0.55 : target);
    return true;
  }

  /* Fade out to silence, then pause for real. */
  fadeOutAndPause() {
    if (!this.el) return;
    this.fadeTo(0, 0.08, 90, () => { this.el.pause(); });
  }
}
