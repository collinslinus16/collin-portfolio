# Collin Linus Bachwa — Real Portfolio (front page)

A clean front page for **https://collinslinus16.github.io/collin-portfolio/** — a coded stick man
walks a curved road toward ten huge realistic doors in a symmetric protractor arc. Drag the
stick man to a door and he opens it himself and steps into a whole living world inside.
No school is named anywhere on the site.

## Tech stack (plain static site — no build step, no backend)

- **HTML5 + CSS3** — front scene, curved door hall, realistic doors, typography, pinned stage.
- **JavaScript** — drag-only stick man, pull-string bulb physics + gyroscope tilt, rotating
  code-style intro, room logic, Web Animations API transitions.
- **Three.js / WebGL** — lives in the preserved drivable 3D world under `3d/`.
- **Canvas 2D** — the Playable Resume orb game and the My Brain audio visualiser.
- **GSAP (CDN, guarded)** — door-leaf swing only; everything still works if it fails to load.
- **JSON data files** — `data/grades.json`, `data/journey.json`, `data/github.json` hold the
  rooms' real content (grades, journey stations, GitHub snapshot). The pages render from them.
- **LocalStorage** — remembers which doors the visitor opened and which resume orbs they
  collected, so the Resume Snapshot survives a reload.
- **No service worker, no offline support, no PWA manifest, no installable app** — this is a
  plain website link, by his choice.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Front scene + all ten door rooms |
| `styles.css` | All styling (front scene + rooms) |
| `app.js` | All logic (arc, drag, bulb, rooms, game, player, JSON rendering) |
| `resume.pdf` | Current Canadian resume (1-page, ATS-friendly) |
| `data/grades.json` | Fall 2026 grades (GPA 3.76) + Winter 2027 course codes |
| `data/journey.json` | Journey transit-map stations + artifacts |
| `data/github.json` | Real GitHub snapshot: 109 contributions, Dec 30, 2026 |
| `assets/door-wood.webp` | Photorealistic door face (tinted per door) |
| `assets/asphalt.webp` | Road texture |
| `assets/bengicela.jpg` | Bengicela cover art (Apple, 600×600) |
| `assets/pyramid-poster.jpg` | Real screenshot from inside the 3D world |
| `assets/door-inside-*.jpg` | Room hero backdrops (gallery, coastal road, maker lab) |

## The ten doors

1. **My Journey So Far** — living transit map, Dar es Salaam → Toronto, stations with artifacts.
2. **3D** — the drivable 3D world, intact, under `3d/`; SpiderBall prototype signpost.
3. **AI Making** — demo arcade: CALEL bench (scripted demo, canned answers — never a live chat),
   ATLAS size-vs-speed slider (no invented numbers), Hand Figure Filter camera bench,
   Angel Collection micro-storefront.
4. **Coursework** — lab desk: network topology, Linux terminal (JavaScript simulation, canned
   commands — not a real shell), SQL preview (COMP 1238), live code snippets (COMP 1234).
5. **Academic** — transcript wall, 3.76 centerpiece, term toggle Fall 2026 → Winter 2027 →
   Road to April 2028; hover illuminates grade + skill.
6. **Internship** — Role Fit switcher (IT Support / Cloud & Systems / Cybersecurity /
   Web & Full-Stack) with availability, email, calendar/resume buttons. Built first.
7. **Contact** — pegboard; tapping the email copies it ("Copied to clipboard ✓").
8. **Playable Resume** — orb game filling a live Resume Snapshot + "Skip & Grab PDF", no email gate.
9. **GitHub** — green glass tile wall from the real snapshot + three pinned repos.
10. **My Brain** — minimal: Bengicela softly, visible mute/play toggle, plaque
    "Intentionally empty — space reserved for what I build next."

## Planned repo layout (deploy into `collinslinus16/collin-portfolio`, branch `main`)

The new site becomes the front page at the SAME link — the Instagram bio link does not change.

```
collin-portfolio/                      (repo root)
├── index.html                         NEW front page (this build)
├── styles.css                         NEW
├── app.js                             NEW
├── resume.pdf                         REPLACE (new 62,543-byte Canadian resume)
├── data/                              NEW (grades.json, journey.json, github.json)
├── assets/                            NEW (door-wood.webp, asphalt.webp, bengicela.jpg,
│                                        pyramid-poster.jpg, door-inside-*.jpg)
├── angel-collection/                  UNTOUCHED (separate project copy already in the repo)
├── 3d/                                MOVE the existing drivable world here, unchanged:
│   ├── index.html                     (was repo-root index.html, 5,073,682 bytes, self-contained)
│   ├── assets/                        (was repo-root assets/ — images + video + music)
│   ├── src/                           (was repo-root src/ — build source)
│   ├── vendor/                        (was repo-root vendor/three.module.js)
│   ├── package.json                   (was repo-root package.json)
│   └── package-lock.json              (was repo-root package-lock.json)
└── README.md                          REWRITE (this file)
```

Why the move works: the live 3D world is fully self-contained in its root `index.html`
(no external JS/CSS, no importmap, no module scripts). Its only external asset references
are RELATIVE (`assets/music/`, `assets/og-christmas-gift.jpg`), and `src/` imports are
relative too (`./interaction.js`, `../vendor/three.module.js`). Moving the whole group
together under `3d/` keeps every relative reference intact. The 3D door links to relative
`3d/`, so it works from the front page.

**Deployment note:** binary assets (`.webp`, `.jpg`, `.pdf`) cannot go through the
text-only `github push-files` tool — they must be uploaded through the GitHub web UI
in the browser. Text files (`index.html`, `styles.css`, `app.js`, `data/*.json`,
`README.md`) can go through push-files. The `3d/` move (rename of the 5 MB `index.html`
plus the big media files) also needs the web UI or a git move.

## Accuracy rules baked into this build

- No school name, no campus name, on any page or room.
- "Procurement Apprentice" for the LALCE role (his wording).
- No engine claim for SpiderBall — signpost says "SpiderBall prototype" only.
- Course-code/topic pairings only where verified: SQL → COMP 1238, code → COMP 1234.
  Networks and Linux are shown without a course code.
- CALEL bench is a scripted demo with canned answers — labelled as such, never a live chat.
- ATLAS slider shows the size/speed trade-off with no benchmark numbers.
- GitHub wall uses the real snapshot (109 contributions, Dec 30, 2026) — no live API claim.
- Bengicela artist credit follows Apple (MaWhoo, GL_Ceejay & Thukuthela).
