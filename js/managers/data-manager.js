/* data-manager.js — DataManager (spec §4.3, Phase 3).
   ------------------------------------------------------------------
   ONE read path for the portfolio's facts. The JSON files are the
   source of truth; every consumer — the hall (Coursework SQL bench),
   the HTML rooms (grades / journey / GitHub wall), and later the
   Phase 4 rooms — reads them through this singleton, never through a
   second fetch of the same file. One fetch per file per page load,
   cached; a failed fetch returns null and the caller falls back to
   its honest fallback values instead of inventing data.

   What this does NOT do (deliberately, per the Phase 2 record): the
   live-fetch wiring for the drivable world itself. The drive's
   journey is a 5-node career timeline while data/journey.json is a
   6-station transit gallery — no mapping exists without inventing
   data — and its ~15 render sites span 4 copies in a 10,650-line
   file that cannot be live-tested here. The drive's values were
   reconciled to the JSON in Phase 2 and stay reconciled; the fetch
   wiring stays outstanding. Do not build a second copy of the data
   here either: this module holds the only copies.
   ------------------------------------------------------------------
   DOM-free except for fetch (browser or any fetch implementation).
   No import of three.js: app.js (classic fallback path) imports this
   module directly, and it must never drag the 3D engine along. */

export class DataManager {
  constructor() {
    this._cache = { grades: null, journey: null, github: null };
    this._inflight = { grades: null, journey: null, github: null };
    this._failed = { grades: false, journey: false, github: false };
  }

  /* Fetch one JSON file once; concurrent callers share the in-flight
     promise; a failed fetch is remembered (null) so callers fall back
     instead of retrying on every render. Never throws. */
  async _load(key, url) {
    if (this._cache[key]) return this._cache[key];
    if (this._inflight[key]) return this._inflight[key];
    this._inflight[key] = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then((data) => {
        this._cache[key] = data;
        this._inflight[key] = null;
        return data;
      })
      .catch((e) => {
        console.warn('[DataManager] ' + url + ' failed, callers fall back:', e);
        this._failed[key] = true;
        this._inflight[key] = null;
        return null;
      });
    return this._inflight[key];
  }

  getGrades() { return this._load('grades', 'data/grades.json'); }
  getJourney() { return this._load('journey', 'data/journey.json'); }
  getGithub() { return this._load('github', 'data/github.json'); }

  /* All three at once. Returns {grades, journey, github} with null
     for any file that failed to load — callers render their honest
     "could not load" note for the null ones, never invented data. */
  async loadAll() {
    const [grades, journey, github] = await Promise.all([
      this.getGrades(), this.getJourney(), this.getGithub(),
    ]);
    return { grades, journey, github };
  }

  isReady(key) { return !!this._cache[key]; }
  hasFailed(key) { return this._failed[key]; }
}

/* The one shared instance. app.js and hall3d.js import this same
   object, so the hall and the rooms can never disagree about the
   facts — and the JSON is fetched once, not once per consumer. */
export const dataManager = new DataManager();
