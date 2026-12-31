/* Collin Linus Bachwa — real portfolio.
   HTML + CSS + JS + inline SVG + Canvas + GSAP (door swing, guarded) +
   Web Animations API (step-through + chain snap) + Web Audio + device sensors.
   Real content in data/*.json; visitor progress in LocalStorage.
   Plain static site — no backend, no service worker, no PWA.
   The drivable 3D world (Three.js / WebGL) lives at /3d/.
   Phase 3 (Dec 31, 2026): the eleven shared managers (spec §4.3,
   js/managers/) are the single authoritative system. This file keeps
   three jobs only: the HTML room panels' CONTENT (the text shown
   when using an object inside a scene — it owns no character,
   camera, door or room state), the data rendering through the
   DataManager, and the Brain audio through the AudioManager. The
   CSS hall below (walker, doors, bulb) is the separate accessible
   2D fallback for no-WebGL only: it duplicates movement/door logic
   in DOM form because the 3D engine is absent, and it must never
   claim the 3D environment is working when it is not. */
/* DataManager + AudioManager are imported directly — never the
   managers barrel: the barrel pulls in three.js, and this file loads
   on every page load including the no-WebGL fallback path, where the
   3D engine must never load. HeadlineManager is pure logic (no
   three.js, no DOM), so it is safe to import directly too. */
import { dataManager } from './js/managers/data-manager.js';
import { AudioManager } from './js/managers/audio-manager.js';
import { HeadlineManager } from './js/managers/headline-manager.js';

/* ================= data ================= */
const DOORS = [
  { key: "journey",    title: "My Journey<br>So Far",         color: "#87593f" },
  { key: "3d",         title: "3D",                            color: "#5a3a25" },
  { key: "ai",         title: "AI Making",                     color: "#384653" },
  { key: "coursework", title: "Coursework",                    color: "#3d5547" },
  { key: "academic",   title: "Academic",                      color: "#604733" },
  { key: "internship", title: "Experience &<br>Opportunities",  color: "#552e2f" },
  { key: "contact",    title: "Contact",                       color: "#545045" },
  { key: "resume",     title: "Playable<br>Resume",            color: "#866049", note: true },
  { key: "github",     title: "GitHub",                        color: "#2c2c2a" },
  { key: "brain",      title: "My Brain",                      color: "#676863" },
];

/* Exposed for the 3D hall (hall3d.js): door data + room open/close.
   The 3D hall calls these; the CSS hall keeps working exactly as before. */
window.PORTFOLIO = {
  DOORS,
  openRoom,
  closeRoom,
  isRoomOpen: () => currentRoom !== null,
  currentRoomKey: () => currentRoom,
  markVisited,
};

/* Real content lives in data/*.json (grades, journey stations, GitHub snapshot).
   Static site, no backend: the JSON is fetched at boot and rendered into the rooms.
   The DataManager is the one read path (Phase 3) — one fetch per file per
   page load, shared with the hall's Coursework bench. A null file renders
   its honest "could not load" note — never invented content. */
let DATA = { grades: null, journey: null, github: null };
async function loadData() {
  const loaded = await dataManager.loadAll();
  DATA = loaded;
  if (!loaded.grades && !loaded.journey && !loaded.github) {
    console.error("Portfolio data failed to load.");
    const art = $("#journeyArtifact");
    if (art) art.innerHTML = "<b>Could not load the map.</b><span>Check your connection and reload.</span>";
    const gt = $("#ghTotal");
    if (gt) gt.textContent = "Could not load the wall — check your connection and reload.";
    return;
  }
  renderGrades();
  renderJourney();
  buildGraph();
}

const BENGICELA = {
  preview: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/e5/0b/bf/e50bbf6c-3397-16be-2bf1-07f569b93b8d/mzaf_10822354127862059446.plus.aac.p.m4a",
  full: "https://music.apple.com/us/album/bengicela-feat-jazzwrld/1817441454?i=1817441744&uo=4",
};

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hasGsap = () => typeof window.gsap !== "undefined";

/* ================= stage + symmetric protractor arc ================= */
const stage = $("#stage");
const arcEl = $("#arc");
const walker = $("#walker");
let stageW = 0, stageH = 0;
let doors = [];           /* {key, el, plaque, cx, bottom, w, h} */
let doorByKey = {};
let currentRoom = null;
let lockedDoor = null;    /* key locked until the man walks away from it */

function buildDoors() {
  DOORS.forEach((d) => {
    const el = document.createElement("div");
    el.className = "door";
    el.dataset.key = d.key;
    el.style.pointerEvents = "none";
    el.innerHTML =
      '<div class="door-glow"></div>' +
      '<div class="door-face">' +
        '<div class="door-tint" style="background:' + d.color + '"></div>' +
        '<div class="door-shade"></div>' +
        '<div class="door-handle"></div>' +
        '<div class="door-slot"></div>' +
        (d.note ? '<div class="door-note"></div>' : "") +
      "</div>";
    arcEl.appendChild(el);
    const plaque = document.createElement("div");
    plaque.className = "plaque";
    plaque.style.pointerEvents = "none";
    plaque.title = d.title.replace(/<br>/g, " ");
    plaque.setAttribute("aria-label", d.title.replace(/<br>/g, " "));
    plaque.innerHTML = d.title;
    arcEl.appendChild(plaque);
    const rec = { key: d.key, title: d.title, el, plaque, cx: 0, bottom: 0, w: 0, h: 0 };
    doors.push(rec);
    doorByKey[d.key] = rec;
  });
}

/* Symmetric arc, like a protractor: middle doors lowest + biggest,
   outer doors higher + smaller, mirrored left/right. Never a straight row. */
function layout() {
  stageW = stage.clientWidth;
  stageH = stage.clientHeight;
  const narrow = stageW < 700;
  const doorW = clamp(stageW * 0.088, 30, 118);
  const doorH = doorW * 2.25;
  const gap = clamp((stageW * 0.94 - 10 * doorW) / 9, 4, 24);
  const rowW = 10 * doorW + 9 * gap;
  const startX = (stageW - rowW) / 2;
  const yBase = stageH * 0.77;
  const arcRise = stageH * 0.13;
  doors.forEach((d, i) => {
    const t = i / 9;
    const edge = Math.pow(2 * t - 1, 2);          /* 0 middle, 1 at the ends */
    const scale = 1 - 0.22 * edge;
    const w = doorW * scale, h = doorH * scale;
    const cx = startX + i * (doorW + gap) + doorW / 2;
    const bottom = yBase - arcRise * edge;
    const rot = (2 * t - 1) * 8;
    d.cx = cx; d.bottom = bottom; d.w = w; d.h = h;
    d.el.style.width = w + "px";
    d.el.style.height = h + "px";
    d.el.style.left = (cx - w / 2) + "px";
    d.el.style.top = (bottom - h) + "px";
    d.el.style.transform = "rotate(" + rot.toFixed(2) + "deg)";
    /* plaque: clearly above its own door, space around it, never overlapping.
       Full approved names on the CSS fallback too — no abbreviated labels.
       Two staggered rows on phones, 75px apart, so neighbours never touch. */
    const p = d.plaque;
    const pSize = narrow ? clamp(w * 0.32, 7.5, 8) : clamp(w * 0.32, 8.5, 12);
    p.style.fontSize = pSize + "px";
    p.style.maxWidth = (narrow ? 64 : 118) + "px";
    p.innerHTML = d.title;
    /* Two staggered rows on phones. Step 75px clears both the one-line label
       height (~20px, ~27px rotated) AND the arc's own rise between neighbours
       (up to ~43px), so adjacent plaques never touch. */
    const stagger = narrow ? (i % 2) * 75 : 0;
    p.style.left = cx + "px";
    p.style.top = (bottom - h - 12 - stagger) + "px";
    p.style.transform = "translateX(-50%) rotate(" + (-rot).toFixed(2) + "deg)";
  });
  positionWalker();
  positionDarkness();
}

/* ================= the stick man: draggable, never walks alone ================= */
const man = { x: 0, y: 0, dragging: false, faceLeft: false };
let manStart = { x: 0.3, y: 0.88 };

function manW() { return clamp(stageW * 0.058, 40, 84); }
function manScale() {
  const yMin = stageH * 0.30, yMax = stageH * 0.97;
  const t = clamp((man.y - yMin) / (yMax - yMin), 0, 1);
  return 0.66 + 0.34 * t;
}
function positionWalker() {
  const w = manW(), s = manScale();
  walker.style.width = w + "px";
  walker.style.left = (man.x - (w * s) / 2) + "px";
  walker.style.top = (man.y - 120 * (w / 60) * s) + "px";
  walker.style.transform = "scale(" + s.toFixed(3) + ")";
  walker.classList.toggle("flip", man.faceLeft);
}

let dragOff = { x: 0, y: 0 };
let dwell = { key: null, since: 0 };

walker.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  walker.setPointerCapture(e.pointerId);
  const r = walker.getBoundingClientRect();
  const sr = stage.getBoundingClientRect();
  dragOff.x = e.clientX - (r.left + r.width / 2);
  dragOff.y = e.clientY - (r.top + r.height);
  man.dragging = true;
  walker.classList.add("walking");
});

walker.addEventListener("pointermove", (e) => {
  if (!man.dragging) return;
  const sr = stage.getBoundingClientRect();
  const nx = clamp(e.clientX - sr.left - dragOff.x, 14, stageW - 14);
  const ny = clamp(e.clientY - sr.top - dragOff.y, stageH * 0.30, stageH * 0.97);
  if (nx < man.x - 1) man.faceLeft = true;
  else if (nx > man.x + 1) man.faceLeft = false;
  man.x = nx; man.y = ny;
  positionWalker();
  unlockCheck();
  checkDoors();
});

function endDrag(e) {
  if (!man.dragging) return;
  man.dragging = false;
  walker.classList.remove("walking");
  checkDoors(true);
}
walker.addEventListener("pointerup", endDrag);
walker.addEventListener("pointercancel", endDrag);

/* Door trigger: only when HE walks up close to a door himself.
   Doors cannot be clicked open. A short dwell stops accidental passes.
   Drop rule (Dec 31 fix): a drop opens the NEAREST door by centre
   distance, at once. The old code opened the FIRST door whose zone
   matched (leftmost in the overlap band), so a long drag that overshot
   past the target opened the neighbour; and it swallowed the drop when
   the dwell had just restarted for a new door, so dropping the man on
   a door's centre did nothing until he dragged again. */
function nearestDoor(maxDx) {
  let best = null, bestDx = Infinity;
  for (const d of doors) {
    if (d.key === lockedDoor) continue;
    const dx = Math.abs(man.x - d.cx);
    /* Vertical band: the feet may be up to 3/4 up the door face
       (the old 1/2 bound sat exactly on the door's centre, so
       dropping the man with his feet on the door's centre missed
       the zone by a hair — the strict > excluded it). */
    const inY = man.y > d.bottom - d.h * 0.75 && man.y < d.bottom + 60;
    if (inY && dx < bestDx && dx < maxDx * d.w) { best = d; bestDx = dx; }
  }
  return best;
}
function checkDoors(dropped) {
  if (currentRoom) return;
  if (dropped) {
    /* A drop is the intent: open the nearest door within 1.2
       door-widths of its centre, at once — no dwell restart. */
    const hit = nearestDoor(1.2);
    if (hit) { dwell.key = null; openRoom(hit.key); }
    return;
  }
  const hit = nearestDoor(0.62);
  if (!hit) { dwell.key = null; return; }
  if (dwell.key !== hit.key) { dwell.key = hit.key; dwell.since = performance.now(); return; }
  if (performance.now() - dwell.since > 220) {
    dwell.key = null;
    openRoom(hit.key);
  }
}
function unlockCheck() {
  if (!lockedDoor) return;
  const d = doorByKey[lockedDoor];
  const dist = Math.hypot(man.x - d.cx, man.y - d.bottom);
  if (dist > 150) lockedDoor = null;
}

/* ================= rooms ================= */
function swingDoor(doorEl, open) {
  const face = doorEl.querySelector(".door-face");
  const glow = doorEl.querySelector(".door-glow");
  /* Close fast, open slow (Dec 31 fix): the leaf must shut behind him
     the moment he returns. The old GSAP close took 0.8 s (leaf) +
     0.6 s (glow) — and the CSS transitions on .door-face (.8 s) and
     .door-glow (.6 s) lagged every GSAP per-tick write, so the door
     sat wide open and glowing well after he was back in the hall.
     Class-only now, so no tween can be left running: the leaf swings
     shut in 0.3 s and the glow fades in 0.25 s; the open keeps its
     slow 0.8 s swing and 0.6 s glow. */
  if (face) face.style.transitionDuration = open ? "0.8s" : "0.3s";
  if (glow) glow.style.transitionDuration = open ? "0.6s" : "0.25s";
  doorEl.classList.toggle("open", open);
}

let openTimer = null;
function openRoom(key) {
  const d = doorByKey[key];
  const room = document.querySelector('.room[data-room="' + key + '"]');
  if (!room) return;
  currentRoom = key;
  /* Headline hall-only (Phase 1, priority 5): the identity block hides
     the moment a room starts opening, on desktop and phone, in the 3D
     hall and in the CSS fallback hall alike. closeRoom restores it. */
  document.documentElement.classList.add('in-room');
  /* First load pass (Phase 1): the 3D room's poster (1.42 MB) loads
     only when its room opens, never with the hall. */
  if (key === '3d') {
    const img = room.querySelector('img[data-src]');
    if (img && !img.src) img.src = img.dataset.src;
  }
  swingDoor(d.el, true);
  openTimer = setTimeout(() => {
    openTimer = null;
    /* The room may already have been closed again (fast Back): do not
       re-show it after closeRoom ran. */
    if (currentRoom !== key) return;
    room.classList.add("open");
    /* Web Animations API: the step-through itself — the room body glides in
       after the door swings open. */
    const bodyEl = room.querySelector(".room-body");
    if (bodyEl && bodyEl.animate) {
      bodyEl.animate(
        [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "translateY(0px)" }],
        { duration: 450, easing: "cubic-bezier(.22,1,.36,1)" }
      );
    }
    markVisited(key);
    if (key === "journey") initJourney();
    if (key === "ai") initAI();
    if (key === "coursework") initCoursework();
    if (key === "academic") initAcademic();
    if (key === "internship") initExperience();
    if (key === "contact") initContact();
    if (key === "brain") brainEnter();
    if (key === "github") buildGraph();
    if (key === "resume") initGame();
  }, 620);
}

function closeRoom() {
  if (!currentRoom) return;
  /* Cancel a still-pending openRoom timeout, or it would add .open back
     620 ms later and leave the room displayed with no current room. */
  if (openTimer) { clearTimeout(openTimer); openTimer = null; }
  /* Headline hall-only: back in the hall, the identity block returns. */
  document.documentElement.classList.remove('in-room');
  const key = currentRoom;
  const d = doorByKey[key];
  const room = document.querySelector('.room[data-room="' + key + '"]');
  if (key === "brain") brainLeave();
  if (key === "resume") stopGame();
  if (key === "ai") stopCamera();
  room.classList.remove("open");
  swingDoor(d.el, false);
  currentRoom = null;
  /* Steps back out onto the road in front of the SAME door, standing still.
     Never takes him to another door, never re-enters by himself. */
  man.x = d.cx;
  man.y = Math.min(d.bottom + 110, stageH * 0.97);
  man.dragging = false;
  walker.classList.remove("walking");
  lockedDoor = key;
  positionWalker();
}

$$(".cdback").forEach((b) => b.addEventListener("click", closeRoom));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeRoom(); });

/* ================= hanging bulb: pull the string ================= */
/* No gyroscope (Fix 2): the bulb never reads deviceorientation. It hangs
   still and only swings briefly when the chain is pulled (toggleLight). */
const bulb = $("#bulb");
const chain = $("#bulb .chain");
let lightsOn = true;
let tiltTarget = 0, tiltAngle = 0, tiltVel = 0;

(function bulbLoop() {
  /* little spring pendulum: angle chases the tilt target, settles softly */
  const k = 0.045, c = 0.86;
  tiltVel += (-(tiltAngle - tiltTarget) * k - tiltVel * (1 - c)) * 1;
  tiltVel *= 0.92;
  tiltAngle += tiltVel;
  bulb.style.transform = "rotate(" + tiltAngle.toFixed(2) + "deg)";
  requestAnimationFrame(bulbLoop);
})();

function positionDarkness() {
  const r = bulb.getBoundingClientRect();
  const sr = stage.getBoundingClientRect();
  stage.style.setProperty("--bx", ((r.left + r.width / 2 - sr.left) / stageW * 100).toFixed(1) + "%");
  stage.style.setProperty("--by", ((r.top + 150 - sr.top) / stageH * 100).toFixed(1) + "%");
}

function toggleLight() {
  lightsOn = !lightsOn;
  document.body.classList.toggle("lights-off", !lightsOn);
  bulb.classList.toggle("on", lightsOn);
  tiltVel += (Math.random() > 0.5 ? 1 : -1) * 2.2; /* little swing kick */
}

/* Real drag on the pull chain: it stretches, follows the finger, snaps back.
   Never a page refresh (touch-action:none + preventDefault). */
let chainDrag = null;
chain.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  chain.setPointerCapture(e.pointerId);
  chainDrag = { startY: e.clientY, pulled: false };
  chain.style.transition = "none";
});
chain.addEventListener("pointermove", (e) => {
  if (!chainDrag) return;
  const dy = clamp(e.clientY - chainDrag.startY, 0, 52);
  chain.style.transform = "translateY(" + dy + "px)";
  if (dy > 34) chainDrag.pulled = true;
});
function chainUp() {
  if (!chainDrag) return;
  const pulled = chainDrag.pulled;
  chainDrag = null;
  /* Web Animations API snap-back: elastic, no library needed. */
  chain.style.transition = "none";
  const from = chain.style.transform || "translateY(0px)";
  chain.style.transform = "";
  if (chain.animate) chain.animate(
    [{ transform: from }, { transform: "translateY(0px)" }],
    { duration: 650, easing: "cubic-bezier(.34,1.56,.64,1)" }
  );
  if (pulled) toggleLight();
}
chain.addEventListener("pointerup", chainUp);
chain.addEventListener("pointercancel", chainUp);
$(".glass", bulb).addEventListener("click", toggleLight);
$(".socket", bulb).addEventListener("click", toggleLight);

/* ================= GitHub room: real contribution graph ================= */
let graphBuilt = false;
function buildGraph() {
  if (graphBuilt || !DATA.github) return;
  graphBuilt = true;
  const g = DATA.github;
  const grid = $("#ghGrid");
  const start = new Date(g.start + "T00:00:00");
  let total = 0;
  for (let i = 0; i < g.days; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const count = g.counts[iso] || 0;
    const level = g.levels[i] || 0;
    total += count;
    const cell = document.createElement("div");
    cell.className = "gh-cell l" + level;
    cell.tabIndex = 0;
    const label = count === 0
      ? "No contributions on " + iso
      : count + " contribution" + (count === 1 ? "" : "s") + " on " + iso;
    cell.title = label;
    const show = () => { const r = $("#ghReadout"); if (r) r.textContent = label + "."; };
    cell.addEventListener("click", show);
    cell.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } });
    grid.appendChild(cell);
  }
  $("#ghTotal").innerHTML = total + " contributions in the last year<small>snapshot " + g.snapshot + " · " + g.profile + "</small>";
}

/* ================= Playable Resume: canvas game, no email gate ================= */
let game = null;
function initGame() {
  if (game) { game.running = true; requestAnimationFrame(game.loop); return; }
  const box = $("#gameBox");
  const cv = $("#gameCanvas");
  const ctx = cv.getContext("2d");
  /* Six orbs (Fix 3): Education, Results, Experience, Projects, Creator
     Work, Direction. The snapshot text is fully visible from 0 of 6 —
     collecting an orb only marks it done and moves the counter. */
  const resultsLine = "Fall 2026: " + (DATA.grades
    ? DATA.grades.fall2026.courses.map((c) => c.code + " " + c.grade).join(" · ")
    : "COMM 2000 A+ · COMP 1234 A · COMP 1151 A− · COMP 1236 B · MATH 1162 A · COMP 1238 A");
  const orbs = [
    { label: "Education", x: 0.15, y: 0.3, got: false, line: "Computer Systems Technician (T141) · GPA 3.76 / 4.0 · Class of 2028" },
    { label: "Results", x: 0.38, y: 0.2, got: false, line: resultsLine },
    { label: "Experience", x: 0.62, y: 0.3, got: false, line: "Welcome Desk Student Ambassador · Retail Assistant, E&C Luxe (Apr–Dec 2025) · Procurement Apprentice, LALCE" },
    { label: "Projects", x: 0.85, y: 0.22, got: false, line: "ATLAS · CALEL AI · Hand Figure Filter · Angel Collection online shop · this portfolio" },
    { label: "Creator Work", x: 0.3, y: 0.62, got: false, line: "Ambassador at @seamly.art · Campus Creator · Logitech Digital Nomad setup" },
    { label: "Direction", x: 0.7, y: 0.66, got: false, line: "Summer 2027 · full-time · Toronto — IT Support · Cloud & Systems · Cybersecurity · Web & Full-Stack" },
  ];
  /* Restore the snapshot from a previous visit (LocalStorage). */
  const savedOrbs = loadProgress().orbs || [];
  orbs.forEach((o) => {
    if (!savedOrbs.includes(o.label)) return;
    o.got = true;
    const item = document.querySelector('.snap-item[data-orb="' + o.label + '"]');
    if (item) { item.classList.add("got"); item.querySelector("span").textContent = o.line; }
  });
  updateGameCount(orbs);
  game = {
    running: true, ctx, cv, box, orbs,
    man: { x: 0.5, y: 0.85, bob: 0, moving: false },
    parts: [], keys: {},
    loop: null, raf: 0,
  };
  function resize() {
    const r = box.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, r.width * dpr);
    cv.height = Math.max(1, r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(box);
  game.ro = ro;

  function draw() {
    const r = box.getBoundingClientRect();
    const W = r.width, H = r.height;
    ctx.clearRect(0, 0, W, H);
    /* road */
    ctx.fillStyle = "#3a3f3a";
    ctx.fillRect(0, H * 0.78, W, H * 0.22);
    ctx.strokeStyle = "rgba(255,255,255,.75)";
    ctx.setLineDash([14, 12]);
    ctx.beginPath(); ctx.moveTo(0, H * 0.89); ctx.lineTo(W, H * 0.89); ctx.stroke();
    ctx.setLineDash([]);
    /* orbs */
    orbs.forEach((o) => {
      if (o.got) return;
      const x = o.x * W, y = o.y * H;
      const g = ctx.createRadialGradient(x - 5, y - 6, 2, x, y, 17);
      g.addColorStop(0, "#fff8d0"); g.addColorStop(0.45, "#ffd76a"); g.addColorStop(1, "#e8a91c");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#4a3200";
      ctx.font = "700 9px ui-monospace, monospace";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(o.label.slice(0, 4).toUpperCase(), x, y);
    });
    /* stick man */
    const m = game.man;
    const mx = m.x * W, my = m.y * H;
    const s = Math.min(W, H) / 260 * 22;
    const bob = m.moving ? Math.sin(m.bob) * 2 : 0;
    ctx.strokeStyle = "#111"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(mx, my - 34 * (s / 22) + bob, 9 * (s / 22), 0, Math.PI * 2); ctx.stroke();
    const legSwing = m.moving ? Math.sin(m.bob) * 7 : 0;
    ctx.beginPath();
    ctx.moveTo(mx, my - 24 * (s / 22) + bob); ctx.lineTo(mx, my - 8 * (s / 22) + bob);       /* body */
    ctx.moveTo(mx, my - 20 * (s / 22) + bob); ctx.lineTo(mx - 8 * (s / 22) + legSwing * 0.4, my - 12 * (s / 22) + bob); /* arm */
    ctx.moveTo(mx, my - 20 * (s / 22) + bob); ctx.lineTo(mx + 8 * (s / 22) - legSwing * 0.4, my - 12 * (s / 22) + bob);
    ctx.moveTo(mx, my - 8 * (s / 22) + bob); ctx.lineTo(mx - 7 * (s / 22) + legSwing, my + bob);                    /* legs */
    ctx.moveTo(mx, my - 8 * (s / 22) + bob); ctx.lineTo(mx + 7 * (s / 22) - legSwing, my + bob);
    ctx.stroke();
    /* particles */
    game.parts = game.parts.filter((p) => p.life > 0);
    game.parts.forEach((p) => {
      p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life -= 0.03;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = "#ffd76a";
      ctx.fillRect(p.x, p.y, 3, 3);
    });
    ctx.globalAlpha = 1;
  }

  function step() {
    if (!game.running) return;
    const r = box.getBoundingClientRect();
    const m = game.man;
    const sp = 0.012;
    if (game.keys.ArrowLeft || game.keys.a) { m.x = clamp(m.x - sp, 0.03, 0.97); m.moving = true; }
    if (game.keys.ArrowRight || game.keys.d) { m.x = clamp(m.x + sp, 0.03, 0.97); m.moving = true; }
    if (game.keys.ArrowUp || game.keys.w) { m.y = clamp(m.y - sp, 0.12, 0.9); m.moving = true; }
    if (game.keys.ArrowDown || game.keys.s) { m.y = clamp(m.y + sp, 0.12, 0.9); m.moving = true; }
    if (m.moving) m.bob += 0.35;
    /* collect */
    orbs.forEach((o) => {
      if (o.got) return;
      const dx = (o.x - m.x) * r.width, dy = (o.y - m.y) * r.height;
      if (Math.hypot(dx, dy) < 30) {
        o.got = true;
        for (let i = 0; i < 14; i++) {
          game.parts.push({ x: o.x * r.width, y: o.y * r.height, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 3, life: 1 });
        }
        const item = document.querySelector('.snap-item[data-orb="' + o.label + '"]');
        if (item) { item.classList.add("got"); item.querySelector("span").textContent = o.line; }
        saveOrb(o.label);
        updateGameCount(orbs);
        if (orbs.every((x) => x.got)) $("#gameDone").textContent = "Resume Snapshot complete — grab the PDF below.";
      }
    });
    m.moving = false;
    draw();
    game.raf = requestAnimationFrame(step);
  }
  game.loop = step;

  let gDrag = null;
  cv.addEventListener("pointerdown", (e) => {
    const r = box.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    if (Math.hypot(px - game.man.x, py - game.man.y) < 0.16) {
      gDrag = true;
      cv.setPointerCapture(e.pointerId);
      game.man.moving = true;
    }
  });
  cv.addEventListener("pointermove", (e) => {
    if (!gDrag) return;
    const r = box.getBoundingClientRect();
    game.man.x = clamp((e.clientX - r.left) / r.width, 0.03, 0.97);
    game.man.y = clamp((e.clientY - r.top) / r.height, 0.12, 0.9);
    game.man.moving = true;
    game.man.bob += 0.3;
  });
  const gUp = () => { gDrag = false; game.man.moving = false; };
  cv.addEventListener("pointerup", gUp);
  cv.addEventListener("pointercancel", gUp);
  document.addEventListener("keydown", (e) => {
    if (!game.running) return;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
      game.keys[e.key] = true; e.preventDefault();
    }
  });
  document.addEventListener("keyup", (e) => { game.keys[e.key] = false; });
  requestAnimationFrame(step);
}
function stopGame() { if (game) game.running = false; }

/* ================= My Brain: Bengicela player + visualiser ================= */
let audioCtx = null, analyser = null, vizRaf = 0;
/* Brain audio goes through the AudioManager (Phase 3): no src until
   the visitor chooses by pressing Play, real play/pause state read
   from the element, fades that cancel cleanly. The preview URL lives
   in BRAIN.preview and is passed in — the manager never hardcodes it.
   No autoplay: entering the Brain room never starts the music (Dec 31
   fix — the room used to open already playing, with the button
   showing Pause before Play was ever pressed). The hall itself never
   requests audio. */
let brainAudio = null;
function getBrainAudio() {
  if (!brainAudio) brainAudio = new AudioManager($("#brainAudio"));
  return brainAudio;
}
function brainEnter() {
  /* Entry only resets the button to its paused state. Play starts
     only from the Play button's click handler (toggle). */
  const btn = $("#brainPlay");
  if (btn) btn.textContent = "▶ Play";
}
function brainLeave() {
  getBrainAudio().fadeOutAndPause();
  const btn = $("#brainPlay");
  if (btn) btn.textContent = "▶ Play";
  cancelAnimationFrame(vizRaf);
}
function startViz() {
  const cv = $("#viz");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = audioCtx.createMediaElementSource($("#brainAudio"));
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      analyser.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  } catch (e) { analyser = null; }
  const data = new Uint8Array(32);
  let t = 0;
  (function drawViz() {
    vizRaf = requestAnimationFrame(drawViz);
    const W = cv.width = cv.clientWidth, H = cv.height = 64;
    ctx.clearRect(0, 0, W, H);
    const bars = 28, bw = W / bars;
    for (let i = 0; i < bars; i++) {
      let v;
      if (analyser) { analyser.getByteFrequencyData(data); v = data[i % 32] / 255; }
      else { v = 0.25 + 0.2 * Math.abs(Math.sin(t / 9 + i * 0.7)); }
      const h = 6 + v * (H - 12);
      ctx.fillStyle = "#9be9a8";
      ctx.fillRect(i * bw + 2, H - h, bw - 4, h);
    }
    t++;
  })();
}

/* ================= JSON-rendered rooms ================= */
function renderGrades() {
  const g = DATA.grades;
  if (!g) return;
  const fall = $("#fallRows");
  if (fall) fall.innerHTML = g.fall2026.courses.map((c) =>
    '<tr class="grade-row"><td>' + c.code + '</td><td>' + c.title + '</td><td class="g">' + c.grade + '</td><td class="skill">' + c.skill + '</td></tr>'
  ).join("");
  const winter = $("#winterRows");
  if (winter) winter.innerHTML = g.winter2027.courses.map((c) =>
    '<tr><td>' + c.code + '</td><td class="g">' + c.status + '</td></tr>'
  ).join("");
}

function renderJourney() {
  const j = DATA.journey;
  if (!j) return;
  const wrap = $("#tStations");
  if (!wrap) return;
  wrap.innerHTML = "";
  j.stations.forEach((s, i) => {
    const b = document.createElement("button");
    b.className = "t-station" + (i === 0 ? " active" : "");
    b.dataset.i = i;
    b.innerHTML = '<span class="t-dot"></span><span class="t-name">' + s.short.replace(" ", "<br>") + '</span>';
    b.addEventListener("click", () => showStation(i));
    wrap.appendChild(b);
  });
  showStation(0);
}
function showStation(i) {
  const j = DATA.journey;
  if (!j) return;
  const s = j.stations[i];
  const art = $("#journeyArtifact");
  /* R8 (Dec 31 spec): the "14 applications" figure stays in data/journey.json
     as internal data only and must not be rendered — no private application
     history, companies or counts on display. The Summer 2027 station keeps
     its title; its count/company text is withheld from the display. */
  const text = s.name === "Summer 2027" ? "" : s.artifact.text;
  if (art) art.innerHTML = "<b>" + s.artifact.title + "</b><span>" + text + "</span>";
  $$(".t-station").forEach((el, k) => el.classList.toggle("active", k === i));
  const fill = $("#tFill");
  if (fill) fill.style.width = (j.stations.length > 1 ? (i / (j.stations.length - 1)) * 100 : 100) + "%";
}

let journeyInit = false;
function initJourney() {
  if (journeyInit) return;
  journeyInit = true;
  /* The line lights up stop by stop, like a real subway map. */
  $$(".t-station").forEach((el, i) => setTimeout(() => el.classList.add("lit"), 260 * i));
}

/* ================= AI Making: demo arcade ================= */
let aiInit = false;
function initAI() {
  if (aiInit) return;
  aiInit = true;
  /* CALEL bench — scripted demo, canned answers only. Never a live chat. */
  const ANSWERS = {
    what: "CALEL AI is my own AI assistant project — a smaller, personal version of the assistant I use every day. It answers questions and helps me build.",
    atlas: "ATLAS is my local-AI project — running AI models on my own machine with Ollama, so everything stays private.",
    build: "Websites, 3D worlds, AI demos and online shops — this portfolio is one of them.",
  };
  $$(".calel-q button").forEach((b) => b.addEventListener("click", () => {
    const a = $("#calelA");
    if (a) a.textContent = ANSWERS[b.dataset.q] || "";
    $$(".calel-q button").forEach((x) => x.classList.toggle("active", x === b));
  }));
  /* ATLAS bench — size vs speed, no invented numbers. */
  const slider = $("#atlasSlider"), read = $("#atlasRead");
  if (slider && read) slider.addEventListener("input", () => {
    const v = +slider.value;
    read.textContent = v < 35
      ? "Smaller model — faster answers, lighter on the machine, runs anywhere."
      : v < 70
      ? "Balanced — a good middle ground: quick enough, careful enough."
      : "Bigger model — deeper, more careful answers, needs more power.";
  });
  /* Hand Figure Filter bench — camera toggle + filter chips. */
  $$(".chip").forEach((c) => c.addEventListener("click", () => applyHfFilter(c.dataset.filter)));
  const toggle = $("#hfToggle");
  if (toggle) toggle.addEventListener("click", toggleCamera);
}
const HF_FILTERS = {
  none: "none",
  wanda: "hue-rotate(280deg) saturate(3) brightness(1.1)",
  marvel: "contrast(1.3) saturate(1.8) hue-rotate(-20deg)",
};
function applyHfFilter(name) {
  const f = HF_FILTERS[name] || "none";
  const v = $("#hfVideo");
  if (v) v.style.filter = f;
  const demo = $("#hfDemo");
  if (demo) demo.style.filter = f;
  $$(".chip").forEach((c) => c.classList.toggle("active", c.dataset.filter === name));
}
let hfStream = null;
async function toggleCamera() {
  const v = $("#hfVideo"), demo = $("#hfDemo"), note = $("#hfNote"), btn = $("#hfToggle");
  if (hfStream) { stopCamera(); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (note) note.textContent = "This browser cannot open a camera — the demo above shows the idea instead.";
    return;
  }
  try {
    hfStream = await navigator.mediaDevices.getUserMedia({ video: true });
    v.srcObject = hfStream;
    v.style.display = "block";
    if (demo) demo.style.display = "none";
    if (btn) btn.textContent = "Turn camera off";
    if (note) note.textContent = "";
  } catch (e) {
    if (note) note.textContent = "Camera unavailable — the demo above shows the idea instead (25 filters, Wanda-Chaos first).";
  }
}
function stopCamera() {
  if (hfStream) { hfStream.getTracks().forEach((t) => t.stop()); hfStream = null; }
  const v = $("#hfVideo"), demo = $("#hfDemo"), btn = $("#hfToggle");
  if (v) { v.srcObject = null; v.style.display = "none"; }
  if (demo) demo.style.display = "";
  if (btn) btn.textContent = "Turn camera on";
}

/* ================= Coursework: the lab desk ================= */
let courseworkInit = false;
function initCoursework() {
  if (courseworkInit) return;
  courseworkInit = true;
  /* A JavaScript simulation with canned commands — not a real shell. */
  const OUT = {
    "ls": "atlas  calel-ai  hand-filter  portfolio  shop",
    "whoami": "collin",
    "cat skills.txt": "HTML  CSS  JavaScript  Python  Power BI  Git  Linux  SQL",
    "pwd": "/home/collin",
  };
  const out = $("#termOut"), input = $("#termIn");
  function run(cmd) {
    const clean = cmd.trim().toLowerCase();
    const line = document.createElement("div");
    line.innerHTML = '<span class="term-prompt">collin@portfolio:~$</span> ' + escapeHtml(cmd);
    out.appendChild(line);
    const res = document.createElement("div");
    res.style.color = "#9be9a8";
    res.textContent = OUT[clean] || ("command not found: " + clean + " — try ls, whoami or cat skills.txt");
    out.appendChild(res);
    out.scrollTop = out.scrollHeight;
  }
  $$(".term-btns button").forEach((b) => b.addEventListener("click", () => run(b.dataset.cmd)));
  if (input) input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && input.value.trim()) { run(input.value); input.value = ""; }
  });
}
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/* ================= Academic: term toggle ================= */
let academicInit = false;
function initAcademic() {
  if (academicInit) return;
  academicInit = true;
  $$(".term-btn").forEach((b) => b.addEventListener("click", () => {
    $$(".term-btn").forEach((x) => x.classList.toggle("active", x === b));
    $$(".term-panel").forEach((p) => p.classList.toggle("active", p.dataset.term === b.dataset.term));
  }));
}

/* ================= Experience & Opportunities: Role Fit switcher ================= */
let experienceInit = false;
function initExperience() {
  if (experienceInit) return;
  experienceInit = true;
  $$(".role-btn").forEach((b) => b.addEventListener("click", () => {
    $$(".role-btn").forEach((x) => x.classList.toggle("active", x === b));
    $$(".role-panel").forEach((p) => p.classList.toggle("active", p.dataset.role === b.dataset.role));
  }));
}

/* ================= Contact: the pegboard ================= */
let contactInit = false;
function initContact() {
  if (contactInit) return;
  contactInit = true;
  const emailTile = $(".peg-email");
  if (!emailTile) return;
  emailTile.addEventListener("click", async () => {
    const email = emailTile.dataset.email;
    const valueEl = emailTile.querySelector(".peg-value");
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(email);
        ok = true;
      }
    } catch (e) { ok = false; }
    if (!ok) {
      try {
        const ta = document.createElement("textarea");
        ta.value = email;
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        ta.remove();
      } catch (e) { ok = false; }
    }
    if (ok && valueEl) {
      valueEl.textContent = "Copied to clipboard ✓";
      emailTile.classList.add("copied");
      setTimeout(() => {
        valueEl.textContent = email;
        emailTile.classList.remove("copied");
      }, 2500);
    }
  });
}

/* ================= visitor progress (LocalStorage, plain website) ================= */
const PROGRESS_KEY = "collin-portfolio-progress-v1";
function loadProgress() {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {}; }
  catch (e) { return {}; }
}
function saveProgress(p) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch (e) {}
}
function markVisited(key) {
  const p = loadProgress();
  p.doors = p.doors || [];
  if (!p.doors.includes(key)) p.doors.push(key);
  saveProgress(p);
  const d = doorByKey[key];
  if (d) d.el.classList.add("visited");
}
function saveOrb(label) {
  const p = loadProgress();
  p.orbs = p.orbs || [];
  if (!p.orbs.includes(label)) p.orbs.push(label);
  saveProgress(p);
}
function restoreProgress() {
  const p = loadProgress();
  (p.doors || []).forEach((k) => { const d = doorByKey[k]; if (d) d.el.classList.add("visited"); });
}
function updateGameCount(orbs) {
  const got = orbs.filter((o) => o.got).length;
  const el = $("#gameDone");
  if (!el) return;
  el.textContent = got === orbs.length
    ? "Resume Snapshot complete — grab the PDF below."
    : got + " of " + orbs.length + " orbs collected.";
}

/* ================= the little man inside each room ================= */
const MAN_SVG = '<svg viewBox="0 0 60 120" aria-hidden="true"><g class="fig"><circle cx="30" cy="14" r="12"></circle><path d="M30,26 L30,62"></path><path d="M30,32 L18,52"></path><path d="M30,32 L42,52"></path><path d="M30,62 L22,88 L18,112"></path><path d="M30,62 L38,88 L42,112"></path></g></svg>';
function injectRoomMen() {
  $$(".room-man").forEach((el) => { el.innerHTML = MAN_SVG; });
}

/* ================= boot ================= */
function init() {
  buildDoors();
  injectRoomMen();
  restoreProgress();
  loadData();
  man.x = stageW * 0.3 || 300;
  man.y = stageH * 0.88 || 700;
  layout();
  man.x = stageW * 0.3;
  man.y = stageH * 0.88;
  positionWalker();
  const playBtn = $("#brainPlay");
  if (playBtn) playBtn.addEventListener("click", () => {
    getBrainAudio().toggle(BRAIN.preview).then((playing) => {
      playBtn.textContent = playing ? "⏸ Pause" : "▶ Play";
      if (playing) startViz();
    });
  });
  const audio = $("#brainAudio");
  if (audio) audio.addEventListener("timeupdate", () => {
    const p = $("#brainProgress");
    if (p && audio.duration) p.style.width = (audio.currentTime / audio.duration * 100) + "%";
  });
  let rT;
  window.addEventListener("resize", () => {
    clearTimeout(rT);
    rT = setTimeout(() => { layout(); positionDarkness(); }, 120);
  });
  window.addEventListener("orientationchange", () => setTimeout(layout, 250));
  /* Plain fallback row (Fix 1): Experience opens the Experience panel
     through the existing openRoom path — no WebGL or dragging needed. */
  const fbExp = $("#fallbackExperience");
  if (fbExp) fbExp.addEventListener("click", (e) => { e.preventDefault(); openRoom("internship"); });
  /* First load pass (Phase 1): the CSS hall's asphalt pattern
     (1.33 MB) loads only if the flat CSS hall is ever shown. The
     <image> in #roadSvg has no href in the markup; it is set here the
     first time the csshall fallback activates (bail() or the watchdog
     below), never on the WebGL path. */
  const setRoadImg = () => {
    const img = document.querySelector('#roadSvg image');
    if (img && !img.getAttribute('href')) img.setAttribute('href', 'assets/asphalt.webp');
  };
  if (document.documentElement.classList.contains('csshall')) setRoadImg();
  new MutationObserver(() => {
    if (document.documentElement.classList.contains('csshall')) setRoadImg();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  /* Headline rotation (D-6.4): the CSS fallback hall's DOM headline
     rotates through the same HeadlineManager as the 3D wall panel —
     the role phrase in .iam .dev, the intro line in .sub. A 50 ms
     timer catches the 700 ms scramble frames; the DOM is touched
     only when the display strings changed. Runs only while the CSS
     hall is showing and no room is open (the .intro hides in rooms
     via the in-room class, so updating it there would be wasted
     work, not a visible change). */
  const headline = new HeadlineManager();
  setInterval(() => {
    const el = document.documentElement;
    if (!el.classList.contains('csshall') || el.classList.contains('in-room')) return;
    const d = headline.display();
    if (!d.changed) return;
    const dev = document.querySelector('.intro .iam .dev');
    if (dev) dev.textContent = d.rolePhrase;
    const sub = document.querySelector('.intro .sub');
    if (sub) sub.textContent = d.intro;
  }, 50);
  /* First-paint watchdog: if the 3D hall module never reports in (it
     failed to load entirely, so bail() never ran), show the flat CSS
     hall instead of leaving "Entering the hall" up forever. */
  setTimeout(() => {
    const el = document.documentElement;
    if (!el.classList.contains("hall3d") && !el.classList.contains("csshall")) el.classList.add("csshall");
  }, 15000);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
