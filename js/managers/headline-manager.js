/* headline-manager.js — the rotating hall headline (Dec 31, D-6.4;
 * grammar + engraving fix, Dec 31).
 *
 * The user's direction: the sub-line goes; the main line becomes a
 * ROTATING line — one correct standalone sentence per role, his own
 * phrasing ("I'm a developer, I'm a this, I'm a this") — with a
 * code-style letter-change effect (letters cycle like code and
 * settle into the real word); the intro line also cycles between
 * the two lines; the text is engraved INTO the curved hall wall (a
 * 3D wall panel in hall3d.js), not floating HTML; hall only, never
 * inside rooms; no school name anywhere; no GPA in the headline.
 *
 * The rotating line is a FULL sentence for every role — "I'm a
 * developer", "I'm in the cloud" — never a fragment after "I'm
 * Collin, " ("I'm Collin, in cloud" is wrong). His name is the
 * static NAME_LINE above the rotating line, not part of it.
 *
 * DOM-free and Node-testable: the manager only computes display
 * strings for a given time. hall3d.js draws them on the wall panel's
 * canvas; app.js writes them into the CSS hall's DOM. Both call
 * display(now) and redraw/update only when the strings changed.
 *
 * Timing: a role every 4.5 s, the intro every 9 s. Each change
 * scrambles for 700 ms (letters cycle through code characters and
 * settle left to right), then the full text holds.
 *
 * The scramble is a PURE function of (target, progress, seed, frame):
 * same inputs give the same output, so it is deterministic in tests
 * and idempotent in the browser. The frame (a new random character
 * every 50 ms) is what makes the letters visibly cycle while a change
 * is in flight; the seed (one per role/intro cycle) keeps each cycle's
 * random characters different. Spaces in the target are never
 * scrambled — they are structural.
 */
/* Each role is a complete sentence, his own phrasing — never a
   fragment. "I'm in the cloud" (with "the"); "I'm in IT support". */
export const ROLES = [
  "I'm a developer",
  "I'm a tech creator",
  "I'm a system technician",
  "I'm in the cloud",
  "I'm in cybersecurity",
  "I'm in IT support",
];
export const INTRO_LINES = [
  'Computer Systems Technician student in Toronto — explore my work through the ten doors ahead',
  'Welcome to my portfolio',
];
export const NAME_LINE = 'COLLIN LINUS BACHWA';
export const ROLE_MS = 4500;
export const INTRO_MS = 9000;
export const SCRAMBLE_MS = 700;
export const SCRAMBLE_FRAME_MS = 50;
/* Code-like characters the letters cycle through while settling. */
export const SCRAMBLE_CHARS = '01<>/#$%&*+=_@{}[]';

function hashSeed(str, salt) {
  let h = 2166136261;
  const s = str + '|' + salt;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
/* A tiny deterministic PRNG (mulberry32) so the scramble is a pure
   function of its seed — no Math.random, no shared stream. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* One scramble step: the display string for `target` at `progress`
   (0..1) with the given `seed` and `frame`. Words reveal WHOLE, in
   order (Dec 31): a partial word mid-scramble reads as a broken
   word ("create" without "tech"). A word is revealed only once the
   progress has passed its last character; before that the whole
   word is code characters. Spaces stay spaces — they are
   structural. At progress 1 the output is exactly the target; at
   progress 0 no target character is revealed (except spaces).
   Pure: same inputs, same output. */
export function scrambleStep(target, progress, seed, frame) {
  const p = Math.max(0, Math.min(1, progress));
  if (p >= 1) return target;
  const rng = mulberry32((seed ^ Math.imul(frame + 1, 2654435761)) >>> 0);
  const revealUpTo = p * target.length;
  let out = '';
  let i = 0;
  while (i < target.length) {
    if (target[i] === ' ') { out += ' '; i++; continue; }
    let j = i;
    while (j < target.length && target[j] !== ' ') j++;
    if (revealUpTo >= j) out += target.slice(i, j);
    else for (let k = i; k < j; k++) out += SCRAMBLE_CHARS[Math.floor(rng() * SCRAMBLE_CHARS.length)];
    i = j;
  }
  return out;
}

export class HeadlineManager {
  /* nowFn: () => ms (defaults to performance.now in the browser,
     Date.now in Node). Injected so tests can drive time exactly. */
  constructor(nowFn) {
    this.nowFn = nowFn || (typeof performance !== 'undefined' && performance.now
      ? () => performance.now() : () => Date.now());
    this.roleIndex = 0;
    this.introIndex = 0;
    /* The start of the CURRENT cycle, in the nowFn's clock. The
       first role/intro start at construction (no scramble on load —
       the hall opens on the full text). */
    const now = this.nowFn();
    /* Start the current cycles one scramble-length in the past, so
       the hall opens on the FULL text (no scramble on load). The
       first role change then lands 3.8 s after load, the first intro
       change 8.3 s after — the rhythm after that is steady. */
    this.roleStartedAt = now - SCRAMBLE_MS;
    this.introStartedAt = now - SCRAMBLE_MS;
    this._last = null; /* last display strings, for change detection */
  }
  roleText() { return ROLES[this.roleIndex]; }
  introText() { return INTRO_LINES[this.introIndex]; }
  /* Advance the cycles to `now` (steady cadence: each change is
     scheduled from the previous change, not from the call time, so
     the rhythm does not drift when display() is called irregularly). */
  _advance(now) {
    while (now - this.roleStartedAt >= ROLE_MS) {
      this.roleStartedAt += ROLE_MS;
      this.roleIndex = (this.roleIndex + 1) % ROLES.length;
    }
    while (now - this.introStartedAt >= INTRO_MS) {
      this.introStartedAt += INTRO_MS;
      this.introIndex = (this.introIndex + 1) % INTRO_LINES.length;
    }
  }
  /* The display strings at `now` (defaults to nowFn()). Returns
     { name, role, intro, roleScrambling, introScrambling, changed }.
     `changed` is true when any display string differs from the last
     display() call — the caller redraws/updates only then. */
  display(now) {
    const t = now === undefined ? this.nowFn() : now;
    this._advance(t);
    const roleElapsed = t - this.roleStartedAt;
    const introElapsed = t - this.introStartedAt;
    const roleProgress = Math.min(1, roleElapsed / SCRAMBLE_MS);
    const introProgress = Math.min(1, introElapsed / SCRAMBLE_MS);
    const roleFrame = Math.floor(roleElapsed / SCRAMBLE_FRAME_MS);
    const introFrame = Math.floor(introElapsed / SCRAMBLE_FRAME_MS);
    const rolePhrase = scrambleStep(
      ROLES[this.roleIndex], roleProgress,
      hashSeed(ROLES[this.roleIndex], 'role' + this.roleIndex), roleFrame);
    /* The rotating line IS the full sentence (rolePhrase) — no
       "I'm Collin, " prefix: his name is the static line above. */
    const role = rolePhrase;
    const intro = scrambleStep(
      INTRO_LINES[this.introIndex], introProgress,
      hashSeed(INTRO_LINES[this.introIndex], 'intro' + this.introIndex), introFrame);
    const out = {
      name: NAME_LINE,
      role,
      rolePhrase,
      intro,
      roleScrambling: roleProgress < 1,
      introScrambling: introProgress < 1,
      changed: !this._last || this._last.role !== role || this._last.intro !== intro,
    };
    this._last = { role, intro };
    return out;
  }
}
