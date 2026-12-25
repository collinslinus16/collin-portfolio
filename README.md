# Collin Linus Bachwa — Interactive 3D Portfolio

**Live demo:** https://collinslinus16.github.io/collin-portfolio/

A drivable 3D portfolio. Drive a Tesla-style sedan around a bright 3D world to explore my projects, my journey, my grades and my socials — or open the plain 2D version with `?2d` (no WebGL needed).

## About me

I'm Collin Linus Bachwa, a first-year **Computer Systems Technician (T141)** student at **George Brown Polytechnic, Toronto**, graduating April 2028. GPA **3.76 / 4.0**. I'm looking for a **Summer 2027 internship** in Toronto (May–August 2027).

- 📧 collinslinus16@gmail.com
- 💼 [LinkedIn](https://www.linkedin.com/in/collin-bachwa)
- 📸 [Instagram @collin_b17](https://www.instagram.com/collin_b17)
- 🐙 [GitHub](https://github.com/collinslinus16)

## What you can do in it

- **Drive** — steering wheel, keyboard or touch pad, with speed, boost strips, bounce pads and hidden secret boxes to find
- **Projects** — drive up to a project island to open its case study
- **GTA Toronto layer** — 8 Toronto locals to talk to and 6 missions (Creator Delivery, Lab Run, Cookie Run, Gift for the Tree, Strike Night and more)
- **Christmas tree** — open a surprise gift and get a personal Christmas 2026 card, or leave a gift for me
- **Achievements** — 44 to unlock, with rewards that repaint the car
- **2D fallback** — if WebGL can't start, the whole portfolio (projects, journey, grades, résumé, missions, gifts, socials) shows on one page

## Projects

| Project | What it is | Stack |
| --- | --- | --- |
| **CALEL AI** | My AI assistant — chat, voice and vision | Python, JavaScript, AI APIs |
| **ATLAS** | Local AI chat app that runs on your own computer with Ollama — your chats never leave your machine | Python, JavaScript, Ollama |
| **SPIDERBALL** | A 3D ball game | Godot 4.8 |
| **Portfolio Website** | This portfolio — a drivable 3D world | Three.js, HTML, CSS, JavaScript |

ATLAS lives in its own repo: [collinslinus16/atlas-app](https://github.com/collinslinus16/atlas-app).

## Tech stack

Three.js (self-contained, no CDN), HTML, CSS, JavaScript. Fonts are self-hosted. Progress, achievements, gifts and secrets persist in `localStorage`.

## Run it locally

```sh
npm start
```

Open `http://localhost:4173`. Or just open `index.html` — the page is a single self-contained file (3D engine, fonts, photos and résumé are embedded), except the music tracks, which load from `assets/music/`.

## Structure

- `index.html` — the whole portfolio in one file; this is what GitHub Pages serves
- `assets/music/` — the soundtrack tracks (`Boy.mp3`, `Baguira.mp3`, `Sudo.mp3`), uploaded separately
- `assets/og-christmas-gift.jpg` — the share-preview image for the Christmas gift link, uploaded separately
- `resume.pdf` — my résumé (also embedded in the page)
- `src/` — a separate experimental modular Three.js track (not what the live site serves)
- `vendor/` — local Three.js r166 module used by the `src/` track
- `package.json` — `npm start` serves the site, `npm test` checks the `src/` modules

## The Journey 2025–2028

Retail Assistant, E&C Luxe (Tanzania, Apr–Dec 2025) → Procurement Apprentice, LALCE (2025) → Open House Tour Guide, George Brown (Oct 2026) → Welcome Desk Student Ambassador, George Brown (Jan–Apr 2027) → Computer Systems Technician, George Brown (2026–2028, current).
