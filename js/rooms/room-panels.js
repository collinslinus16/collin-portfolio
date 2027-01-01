/* js/rooms/room-panels.js — Phase 4 object-use panels.
   ------------------------------------------------------------------
   The TEXT shown when using an object inside a 3D room (HTML/CSS
   over the scene — the panel is text, never the room itself).
   Content comes only from the spec, the room specs, and
   data/*.json via ctx.data. Missing data stays an EMPTY LABELLED
   space; nothing is invented.

   getRoomPanelContent(key, id, ctx) -> {title, html}
   wireRoomPanel(key, id, rootEl, ctx) — wires the controls inside
   the panel after it is shown (buttons, slider, terminal input,
   SQL queries, email copy, music play/pause). Interactive panels
   perform their advertised function for real.

   ctx: {data, audio (AudioManager), room (descriptor),
         closePanel(), collectOrb(label), collectAllOrbs()}
   ------------------------------------------------------------------ */

import { gradesOf, journeyOf, cwSQLRows, SNAPSHOT_LINES } from './rooms.js';

const EMAIL = 'collinslinus16@gmail.com';
const GITHUB_PROFILE = 'https://github.com/collinslinus16';
const BRAIN_PREVIEW = 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/e5/0b/bf/e50bbf6c-3397-16be-2bf1-07f569b93b8d/mzaf_10822354127862059446.plus.aac.p.m4a';
const BRAIN_APPLE = 'https://music.apple.com/us/album/bengicela-feat-jazzwrld/1817441454?i=1817441744&uo=4';

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ---------- AI Making ---------- */
const CALEL_ANSWERS = {
  what: 'CALEL AI is my own AI assistant project — a smaller, personal version of the assistant I use every day. It answers questions and helps me build.',
  atlas: 'ATLAS is my local-AI project — running AI models on my own machine with Ollama, so everything stays private.',
  build: 'Websites, 3D worlds, AI demos and online shops — this portfolio is one of them.',
};

function atlasRead(v) {
  if (v < 35) return 'Smaller model — faster answers, lighter on the machine, runs anywhere.';
  if (v < 70) return 'Balanced — a good middle ground: quick enough, careful enough.';
  return 'Bigger model — deeper, more careful answers, needs more power.';
}

/* ---------- Linux terminal (Coursework) ---------- */
const TERM_OUT = {
  ls: 'atlas  calel-ai  hand-filter  portfolio  shop',
  whoami: 'collin',
  'cat skills.txt': 'HTML  CSS  JavaScript  Python  Power BI  Git  Linux  SQL',
  pwd: '/home/collin',
};
export function runTermCommand(cmd) {
  const clean = cmd.trim().toLowerCase();
  return TERM_OUT[clean] || ('command not found: ' + clean + ' — try ls, whoami or cat skills.txt');
}

/* ---------- SQL (Coursework) — genuine execution over the local dataset ---------- */
export const SQL_QUERIES = [
  {
    id: 'q1', label: "WHERE grade >= 'A'",
    sql: "SELECT course, grade\nFROM fall_2026\nWHERE grade >= 'A'\nORDER BY grade;",
    run: (grades) => cwSQLRows(grades),
  },
  {
    id: 'q2', label: "WHERE grade = 'A+'",
    sql: "SELECT course, grade\nFROM fall_2026\nWHERE grade = 'A+';",
    run: (grades) => grades.fall2026.courses
      .filter((c) => c.grade === 'A+').map((c) => ({ code: c.code, grade: c.grade })),
  },
  {
    id: 'q3', label: 'All courses, by grade',
    sql: 'SELECT course, grade\nFROM fall_2026\nORDER BY grade;',
    run: (grades) => {
      const rank = { 'A+': 0, 'A': 1, 'A−': 2, 'B': 3 };
      return grades.fall2026.courses
        .map((c) => ({ code: c.code, grade: c.grade }))
        .sort((a, b) => (rank[a.grade] || 9) - (rank[b.grade] || 9));
    },
  },
  {
    id: 'q4', label: "WHERE grade = 'B'",
    sql: "SELECT course\nFROM fall_2026\nWHERE grade = 'B';",
    run: (grades) => grades.fall2026.courses
      .filter((c) => c.grade === 'B').map((c) => ({ code: c.code, grade: c.grade })),
  },
];

function sqlTable(rows) {
  return '<table class="grades"><tr><th>COURSE</th><th>GRADE</th></tr>' +
    rows.map((r) => '<tr><td>' + esc(r.code) + '</td><td class="g">' + esc(r.grade) + '</td></tr>').join('') +
    '</table>';
}

/* ---------- Role Fit (Experience & Opportunities) ---------- */
const ROLE_COPY = {
  support: {
    title: 'Why I fit IT Support',
    items: [
      '<b>IT Essentials (COMP 1151, A−)</b> — hardware, operating systems, troubleshooting.',
      '<b>Welcome Desk Student Ambassador</b> — starting January 2027, helping people face to face.',
      '<b>Communicating Across Contexts (COMM 2000, A+)</b> — patient, clear, professional with users.',
    ],
    projects: 'Projects: this portfolio · Angel Collection shop support.',
  },
  cloud: {
    title: 'Why I fit Cloud &amp; Systems',
    items: [
      '<b>Fundamentals of Computing Logic (COMP 1236)</b> — logic, debugging, algorithms.',
      '<b>ATLAS</b> — local AI models running on my own machine with Ollama.',
      '<b>Networks</b> — topology, switching, hands-on lab work.',
    ],
    projects: 'Projects: ATLAS · CALEL AI.',
  },
  cyber: {
    title: 'Why I fit Cybersecurity',
    items: [
      '<b>Cybersecurity is a direction I am building toward</b> — careful, exact work; honest about what I can prove and what I am still learning.',
      '<b>Fundamentals of Computing Logic (COMP 1236)</b> — the careful thinking security work needs.',
      '<b>ATLAS — local and private by design</b> — models run on my own machine, nothing leaves it.',
    ],
    projects: 'Projects: ATLAS — local and private by design.',
  },
  web: {
    title: 'Why I fit Web &amp; Full-Stack',
    items: [
      '<b>Introduction to Web Development (COMP 1234, A)</b> — HTML, CSS, JavaScript.',
      '<b>Built this portfolio and the Angel Collection shop end to end</b> — design, code, deploy.',
      '<b>Introduction to Data Management (COMP 1238, A)</b> — SQL and databases.',
    ],
    projects: 'Projects: this portfolio · Angel Collection shop · the 3D world.',
  },
};

/* ---------- Idea Wall (My Brain) ---------- */
const IDEA_COPY = {
  'idea:technology': { title: 'Technology', nodes: 'Portfolio Website · ATLAS · CALEL AI · technical experiments' },
  'idea:ai': { title: 'Artificial Intelligence', nodes: 'CALEL AI · ATLAS · Hand Figure Filter' },
  'idea:gamedev': { title: 'Game Development', nodes: 'SPIDERBALL · the drivable 3D world · interactive systems' },
  'idea:creativity': { title: 'Creativity', nodes: 'Angel Collection shop · portfolio design · content creation' },
  'idea:communication': { title: 'Communication', nodes: 'Welcome Desk (from Jan 2027) · English Club leadership · explaining technical ideas to ordinary audiences' },
};

/* ---------- Behind the Build (My Brain) — real records only ---------- */
const JOURNAL_COPY = {
  'journal:shop': {
    title: 'The shop login was too much for my mum',
    body: '<p><b>Challenge:</b> the Angel Collection shop first asked my mum to sign in with Google to manage her products.</p><p><b>What went wrong:</b> the sign-in was too much for her — she does not manage email sign-ins.</p><p><b>What changed:</b> the shop was rebuilt around a PIN she just types — no email, no sign-in screen.</p><p><b>What I learned:</b> build for the person who will actually use it, not for the neatest architecture.</p>',
  },
  'journal:doors': {
    title: 'The hall doors were a flat row',
    body: '<p><b>Challenge:</b> the portfolio front scene had to look like the picture — one curved row of huge doors.</p><p><b>What went wrong:</b> the first builds came out as a flat straight row, and on a phone as two rows of five.</p><p><b>What changed:</b> the hall was rebuilt on a curved wall (radius 10 m), one row, getting smaller toward the right — and the mobile hall became a horizontally navigable row of five or six doors at a time.</p><p><b>What I learned:</b> judge the scene from what the visitor sees on their phone, not from the builder\u2019s own captures.</p>',
  },
  'journal:filter': {
    title: 'The filter was called ready too soon',
    body: '<p><b>Challenge:</b> the Hand Figure Filter — 25 filters, Wanda-Chaos first — with real hand tracking.</p><p><b>What went wrong:</b> it was delivered as working while the moving hands were a scripted demo and the real tracker had never started.</p><p><b>What changed:</b> the project is paused, not shipped as working — it stays an experiment until hand tracking is proven on a real phone.</p><p><b>What I learned:</b> never call a camera build ready until it has been seen working with real hands on a real device.</p>',
  },
};

/* ---------- content ---------- */
export function getRoomPanelContent(key, id, ctx) {
  const data = ctx.data || {};
  const grades = gradesOf(data);
  const journey = journeyOf(data);

  /* ----- AI Making ----- */
  if (key === 'ai') {
    if (id === 'calel') return {
      title: 'CALEL AI — mini bench',
      html: '<p>Ask CALEL a starter question. <span style="color:#9be9a8">Scripted demonstration — predefined responses, not a live AI connection.</span></p>' +
        '<div class="calel-q"><button data-q="what">What is CALEL AI?</button><button data-q="atlas">What is ATLAS?</button><button data-q="build">What can you build?</button></div>' +
        '<div class="calel-a" id="calelA">Tap a question above and CALEL answers right here.</div>' +
        '<p style="color:#9be9a8">CALEL AI is a flagship project. No repository exists for it — see the live demo here, not a repo link.</p>',
    };
    if (id === 'atlas') return {
      title: 'ATLAS — size vs speed',
      html: '<p>ATLAS runs AI models on my own machine with Ollama. Drag the slider: smaller models are faster and lighter, bigger ones think deeper and need more power.</p>' +
        '<input type="range" id="atlasSlider" min="0" max="100" value="35" aria-label="Model size versus speed">' +
        '<p class="atlas-read" id="atlasRead">' + atlasRead(35) + '</p>' +
        '<p>Repository: <a href="https://github.com/collinslinus16/atlas-app" target="_blank" rel="noopener">atlas-app ↗</a></p>',
    };
    if (id === 'portfolio') return {
      title: 'Portfolio Website — how it was built',
      html: '<p>This portfolio is a flagship project: one walkable hall, ten doors, ten real 3D rooms.</p>' +
        '<ul><li><b>HTML · CSS · JavaScript</b> — the pages and panels.</li><li><b>Three.js</b> — the hall, the rooms, the stick man.</li><li><b>Canvas</b> — the screens, plaques and boards inside the rooms.</li><li><b>Drag the stick man to a door</b> — he opens it himself.</li></ul>' +
        '<p>Repository: <a href="https://github.com/collinslinus16/collin-portfolio" target="_blank" rel="noopener">collin-portfolio ↗</a></p>',
    };
    if (id === 'experiments') return {
      title: 'Experiment shelf',
      html: '<p><b>Hand Figure Filter</b> — an experiment, not a flagship. 25 filters, Wanda-Chaos first. Camera access is optional: your camera stays on your device, nothing is recorded or sent anywhere.</p>' +
        '<div class="hf-row"><button class="btn" id="hfToggle">Turn camera on</button>' +
        '<button class="chip" data-filter="wanda">Wanda-Chaos</button>' +
        '<button class="chip" data-filter="marvel">Marvel</button>' +
        '<button class="chip" data-filter="none">No filter</button></div>' +
        '<video id="hfVideo" autoplay muted playsinline style="display:none"></video>' +
        '<div class="hf-demo" id="hfDemo" aria-hidden="true"><span>Camera off — this is the idea. Turn it on to try it live.</span></div>' +
        '<p class="hf-note" id="hfNote"></p>' +
        '<hr><p><b>SPIDERBALL — prototype (Godot 4.8).</b> A development prototype, separate from these demos. The full exhibit is behind the 3D door.</p>',
    };
    if (id === 'shop') return {
      title: 'Angel Collection — the real shop',
      html: '<p>The online shop I built for my mum\u2019s boutique in Dar es Salaam. Applied work — not a flagship.</p>' +
        '<div class="shop-rows">' +
        '<a class="shop-row" href="https://angelcollection.github.io/" target="_blank" rel="noopener"><b>Gauni la kahawia la jioni</b><span>Brown evening gown · TZS 600,000</span></a>' +
        '<a class="shop-row" href="https://angelcollection.github.io/" target="_blank" rel="noopener"><b>Gauni jeusi la ruffles</b><span>Black ruffles gown · TZS 525,000</span></a>' +
        '</div>' +
        '<p style="color:#9be9a8">Only the two products with a listed price are shown here. Four of the shop\u2019s six products currently have no price — nothing is invented.</p>' +
        '<a class="btn" href="https://angelcollection.github.io/" target="_blank" rel="noopener">Shop the full collection ↗</a>',
    };
  }

  /* ----- Coursework ----- */
  if (key === 'coursework') {
    if (id === 'networks') return {
      title: 'Networks — mini topology',
      html: '<p>Internet → Router → Switch → PC 1, PC 2 and Printer. The shape of every small network I\u2019ve built in the lab.</p>' +
        '<pre class="code">Internet\n   │\n Router\n   │\n Switch ──┬── PC 1\n          ├── PC 2\n          └── Printer</pre>' +
        '<p style="color:#9be9a8">Diagram only — no live network data behind this bench. No topology file, IPs, configs or lab log exists for it.</p>',
    };
    if (id === 'linux') return {
      title: 'Linux — try the terminal',
      html: '<p>Type a command, or tap one. A JavaScript simulation with canned commands — not a real shell.</p>' +
        '<div class="terminal"><div class="term-out" id="termOut"><div><span class="term-prompt">collin@portfolio:~$</span> <span style="color:#cfc9b8">type ls, whoami or cat skills.txt — or tap a button below.</span></div></div>' +
        '<div class="term-line"><span class="term-prompt">collin@portfolio:~$</span><input id="termIn" type="text" placeholder="ls" autocomplete="off" spellcheck="false" aria-label="Terminal command"></div></div>' +
        '<div class="term-btns"><button data-cmd="ls">ls</button><button data-cmd="whoami">whoami</button>' +
        '<button data-cmd="cat skills.txt">cat skills.txt</button><button data-cmd="pwd">pwd</button></div>' +
        '<p style="color:#9be9a8">Four canned commands and nothing else — ls, whoami, cat skills.txt, pwd. No other command runs here.</p>',
    };
    if (id === 'sql') {
      const rows = SQL_QUERIES[0].run(grades);
      return {
        title: 'COMP 1238 — SQL preview',
        html: '<p>Introduction to Data Management. Real queries, executed against my Fall 2026 grades — a local demonstration dataset, not a live backend.</p>' +
          '<div class="term-btns">' + SQL_QUERIES.map((q, i) =>
            '<button data-q="' + q.id + '"' + (i === 0 ? ' class="active"' : '') + '>' + esc(q.label) + '</button>').join('') + '</div>' +
          '<pre class="code" id="sqlQuery">' + esc(SQL_QUERIES[0].sql) + '</pre>' +
          '<div id="sqlResults">' + sqlTable(rows) + '</div>' +
          '<p style="color:#9be9a8">Rendered live from data/grades.json. Only the four supported queries above run here.</p>',
      };
    }
    if (id === 'webdev') return {
      title: 'COMP 1234 — live code',
      html: '<p>Introduction to Web Development. The snippet below is from this very site\u2019s own code — the protractor arc that places the ten doors (app.js, layout()).</p>' +
        '<pre class="code"><span class="c-k">const</span> t = i / <span class="c-n">9</span>; <span class="c-c">// 0 → 1 across the hall</span>\n<span class="c-k">const</span> edge = Math.<span class="c-f">pow</span>(<span class="c-n">2</span> * t - <span class="c-n">1</span>, <span class="c-n">2</span>); <span class="c-c">// 0 middle, 1 at the ends</span>\n<span class="c-k">const</span> scale = <span class="c-n">1</span> - <span class="c-n">0.22</span> * edge; <span class="c-c">// middle doors biggest</span></pre>' +
        '<p style="color:#9be9a8">The old panel also showed a dragMan snippet and claimed both snippets were from this site\u2019s code. dragMan does not exist in the current app.js, so it is not shown here.</p>',
    };
    if (id === 'learning') return {
      title: 'Learning wall — Fall 2026',
      html: '<p>Selected coursework, with real grades from data/grades.json. Tap a course in the Academic room for what it unlocked.</p>' +
        '<table class="grades"><tr><th>COURSE</th><th>TITLE</th><th>GRADE</th></tr>' +
        grades.fall2026.courses.map((c) => '<tr><td>' + esc(c.code) + '</td><td>' + esc(c.title) + '</td><td class="g">' + esc(c.grade) + '</td></tr>').join('') +
        '</table><p style="color:#9be9a8">No coursework files have been supplied yet — the wall shows the verified courses, not uploaded assignments.</p>',
    };
    /* Step 9 (Jan 1): the Projects board — the four real repositories
       on the account, with the real descriptions from the GitHub
       room's own panel (the one authoritative source). No screenshot
       image of any project exists locally, so the panel links to each
       live project instead of showing one — it says so plainly. */
    if (id === 'projects') return {
      title: 'Projects — real work',
      html: '<p>Four repositories on the account — the real projects. No screenshots exist yet, so each one links to the live project.</p>' +
        '<div class="repos">' +
        '<div class="repo"><a href="https://github.com/collinslinus16/atlas-app" target="_blank" rel="noopener">atlas-app ↗</a><p>ATLAS — my local-AI project.</p></div>' +
        '<div class="repo"><a href="https://github.com/collinslinus16/collin-portfolio" target="_blank" rel="noopener">collin-portfolio ↗</a><p>This portfolio — the drivable 3D world and this front page.</p></div>' +
        '<div class="repo"><a href="https://github.com/collinslinus16/mynotes" target="_blank" rel="noopener">mynotes ↗</a><p>My notes.</p></div>' +
        '<div class="repo"><a href="https://github.com/collinslinus16/angelcollectiontz" target="_blank" rel="noopener">angelcollectiontz ↗</a><p>Angel Collection shop.</p></div>' +
        '</div>' +
        '<p>Live shop: <a href="https://angelcollection.github.io" target="_blank" rel="noopener">angelcollection.github.io ↗</a></p>' +
        '<p>Drivable 3D world: <a href="https://collinslinus16.github.io/collin-portfolio/3d/" target="_blank" rel="noopener">collin-portfolio/3d/ ↗</a></p>' +
        '<p style="color:#9be9a8">No screenshots exist yet — open the live project to see it.</p>',
    };
  }

  /* ----- Academic ----- */
  if (key === 'academic') {
    if (id === 'gpa') return {
      title: '3.76 / 4.0 — Class of 2028',
      html: '<p>Fall 2026 GPA, from the official record.</p>' +
        '<p>Tap a course plaque on the transcript wall for its grade and the skill it unlocked.</p>',
    };
    if (id.startsWith('course:')) {
      const code = id.slice('course:'.length);
      const c = grades.fall2026.courses.find((x) => x.code === code);
      if (!c) return { title: 'Course', html: '<p>Course not found in data/grades.json.</p>' };
      return {
        title: c.code + ' — ' + c.title,
        html: '<p><b>Grade: ' + esc(c.grade) + '</b> · Fall 2026</p>' +
          '<p>Skill it unlocked: <b>' + esc(c.skill) + '</b></p>',
      };
    }
    if (id === 'skills') return {
      title: 'Skills wall',
      html: '<p>Education → practical skills, from the Fall 2026 courses:</p><ul>' +
        '<li><b>Web development</b> → HTML, CSS, JavaScript</li>' +
        '<li><b>Data management</b> → SQL and databases</li>' +
        '<li><b>IT Essentials</b> → hardware, operating systems, troubleshooting</li>' +
        '<li><b>Computing logic</b> → problem-solving and debugging</li>' +
        '<li><b>Communication</b> → professional communication</li></ul>' +
        '<p style="color:#9be9a8">Only supported skills.</p>',
    };
    if (id === 'modes') return {
      title: 'Three gallery modes',
      html: '<div class="term-toggle" role="tablist" aria-label="Term">' +
        '<button class="term-btn active" data-term="fall">Fall 2026</button>' +
        '<button class="term-btn" data-term="winter">Winter 2027</button>' +
        '<button class="term-btn" data-term="road">Road to April 2028</button></div>' +
        '<div class="term-panel active" data-term="fall"><table class="grades"><tr><th>COURSE</th><th>TITLE</th><th>GRADE</th><th>SKILL</th></tr>' +
        grades.fall2026.courses.map((c) => '<tr><td>' + esc(c.code) + '</td><td>' + esc(c.title) + '</td><td class="g">' + esc(c.grade) + '</td><td>' + esc(c.skill) + '</td></tr>').join('') +
        '</table></div>' +
        '<div class="term-panel" data-term="winter"><p style="margin-top:16px">In progress · Jan–Apr 2027. Six courses, no grades yet — check back in April.</p>' +
        '<table class="grades"><tr><th>COURSE</th><th>STATUS</th></tr>' +
        grades.winter2027.courses.map((c) => '<tr><td>' + esc(c.code) + '</td><td class="g">' + esc(c.status) + '</td></tr>').join('') +
        '</table></div>' +
        '<div class="term-panel" data-term="road"><div class="tl" style="margin-top:18px">' +
        '<div class="beat"><span class="dot"></span><div><b>Winter 2027 — now</b><span>Six courses in progress, Jan–Apr 2027.</span></div></div>' +
        '<div class="beat"><span class="dot"></span><div><b>Year 2 — Fall 2027 to Winter 2028</b><span>Second year of Computer Systems Technician.</span></div></div>' +
        '<div class="beat"><span class="dot"></span><div><b>Finish — April 2028</b><span>Graduate, Class of 2028.</span></div></div>' +
        '</div></div>',
    };
  }

  /* ----- Experience & Opportunities ----- */
  if (key === 'internship') {
    if (id === 'exp:retail') return {
      title: 'Retail Assistant · Apr–Dec 2025',
      html: '<p>Customer-facing retail work — selling, serving, and reading a customer face to face.</p>' +
        '<p><b>What it taught me:</b> patience with people, clear communication, and how to stay calm when a customer is not.</p>',
    };
    if (id === 'exp:lalce') return {
      title: 'Procurement Apprentice — LALCE',
      html: '<p>Procurement work — how buying, stock and suppliers actually work.</p>' +
        '<p><b>What it taught me:</b> organisation, process, and working with suppliers.</p>' +
        '<p style="color:#9be9a8">Actual dates are not recorded — none are shown.</p>',
    };
    if (id === 'exp:desk') return {
      title: 'Welcome Desk Student Ambassador',
      html: '<p>Starting <b>January 2027</b> — incoming role. The first friendly face new students meet.</p>' +
        '<p style="color:#9be9a8">Future responsibilities are not presented as completed experience.</p>',
    };
    if (id === 'exp:lead') return {
      title: 'Leadership &amp; volunteering',
      html: '<ul><li><b>English Club Group Leader</b></li><li><b>UN Debate Initiative volunteer</b></li></ul>' +
        '<p style="color:#9be9a8">Only the roles are recorded — dates are not, so none are shown.</p>',
    };
    if (id === 'rolefit') return {
      title: 'Role Fit — pick a role',
      html: '<p>Summer 2027 · full-time · Toronto. Pick the role you\u2019re hiring for and I\u2019ll show you exactly how I fit.</p>' +
        '<div class="role-switch" role="tablist" aria-label="Role">' +
        '<button class="role-btn active" data-role="support">IT Support</button>' +
        '<button class="role-btn" data-role="cloud">Cloud &amp; Systems</button>' +
        '<button class="role-btn" data-role="cyber">Cybersecurity</button>' +
        '<button class="role-btn" data-role="web">Web &amp; Full-Stack</button></div>' +
        '<div id="roleBody">' + roleBody('support') + '</div>',
    };
    if (id === 'availability') return {
      title: 'What I\u2019m looking for',
      html: '<p><b>Summer 2027 internship</b> · full-time · May–Aug 2027 · Toronto.</p>' +
        '<p>IT Support · Cloud &amp; Systems · Cybersecurity · Web &amp; Full-Stack.</p>',
    };
    if (id === 'contactdesk') return {
      title: 'Contact desk',
      html: '<p>Three ways to reach me — each one works.</p>' +
        '<a class="btn" href="mailto:' + EMAIL + '">Email me</a> ' +
        '<a class="btn ghost" href="resume.pdf" target="_blank" rel="noopener">Resume (PDF)</a> ' +
        '<a class="btn ghost" href="mailto:' + EMAIL + '?subject=Interview%20%E2%80%94%20Summer%202027&amp;body=Hi%20Collin%2C%0A%0AI%27d%20like%20to%20book%20a%20time%20to%20talk%20about%20the%20Summer%202027%20internship.%0A%0AThanks%2C">Book a time</a>',
    };
  }

  /* ----- Contact ----- */
  if (key === 'contact') {
    if (id === 'peg:email') return {
      title: 'Email — collinslinus16@gmail.com',
      html: '<p>Tap to copy — it copies, no app, no friction. Fastest reply: email. I check it every day.</p>' +
        '<button class="btn" id="copyEmailBtn">Copy email address</button> ' +
        '<a class="btn ghost" href="mailto:' + EMAIL + '">Open my email app</a>' +
        '<p id="copyFeedback" style="color:#9be9a8"></p>' +
        '<hr><p><b>What is this about?</b> Pick a reason and an email draft opens with the right subject.</p>' +
        '<div class="term-btns">' + messageReasons().map((r) =>
          '<button data-subject="' + esc(r.subject) + '">' + esc(r.label) + '</button>').join('') + '</div>',
    };
    if (id === 'messagedesk') return {
      title: 'Send a message',
      html: '<p>Pick a reason and an email draft opens with the right subject. No form, no account.</p>' +
        '<div class="term-btns">' + messageReasons().map((r) =>
          '<button data-subject="' + esc(r.subject) + '">' + esc(r.label) + '</button>').join('') + '</div>' +
        '<p>Or copy the address first: <button class="btn" id="copyEmailBtn">Copy email address</button></p>' +
        '<p id="copyFeedback" style="color:#9be9a8"></p>',
    };
    const links = {
      'peg:github': { label: 'GitHub', value: 'collinslinus16', href: GITHUB_PROFILE },
      'peg:linkedin': { label: 'LinkedIn', value: 'collin-bachwa', href: 'https://www.linkedin.com/in/collin-bachwa' },
      'peg:instagram': { label: 'Instagram', value: '@collin_b17', href: 'https://www.instagram.com/collin_b17' },
      'peg:youtube': { label: 'YouTube', value: '@Damari.1', href: 'https://www.youtube.com/@Damari.1' },
      'peg:x': { label: 'X', value: '@willcoll5awx', href: 'https://x.com/willcoll5awx' },
      'peg:ambassador': { label: 'Ambassador', value: '@seamly.art', href: 'https://seamly.art/ambassadors' },
    };
    if (links[id]) {
      const l = links[id];
      return {
        title: l.label + ' — ' + l.value,
        html: '<p>Open the genuine profile:</p><a class="btn" href="' + l.href + '" target="_blank" rel="noopener">' + esc(l.label) + ' ↗</a>',
      };
    }
  }

  /* ----- Playable Resume ----- */
  if (key === 'resume') {
    if (id === 'snapshot') return {
      title: 'Resume Snapshot — live',
      html: snapshotHtml(ctx) +
        '<p style="margin-top:16px"><a class="btn" href="resume.pdf" target="_blank" rel="noopener">Download the PDF resume</a></p>',
    };
    if (id === 'shortcuts') return {
      title: 'Resume shortcuts',
      html: '<p>Always available — the game is never required to reach the résumé.</p>' +
        '<a class="btn" href="resume.pdf" target="_blank" rel="noopener">View Resume PDF</a> ' +
        '<button class="btn ghost" id="stdResumeBtn">View Standard Resume</button> ' +
        '<a class="btn ghost" href="mailto:' + EMAIL + '">Contact Me</a> ' +
        '<button class="btn ghost" id="skipGameBtn">Skip Game</button>',
    };
    if (id.startsWith('orb:')) {
      const label = id.slice(4);
      const got = ctx.room && ctx.room.snapshot && ctx.room.snapshot.collected.has(label);
      return {
        title: label + (got ? ' ✓ collected' : ''),
        html: '<p>' + esc(SNAPSHOT_LINES[label] || '') + '</p>' +
          '<p style="color:#9be9a8">' + (got ? 'Collected — this section is marked done on the snapshot wall.' : 'Walk into the orb (or tap it) to collect it.') + '</p>',
      };
    }
  }

  /* ----- GitHub ----- */
  if (key === 'github') {
    if (id === 'grid' || id.startsWith('grid:')) {
      const gh = data.github;
      let body = '';
      if (id.startsWith('grid:')) {
        const iso = id.slice(5);
        const count = gh && gh.counts ? (gh.counts[iso] || 0) : 0;
        body = '<p><b>' + esc(iso) + '</b> — ' + (count === 0 ? 'No contributions' : count + ' contribution' + (count === 1 ? '' : 's')) + '.</p>';
      } else {
        body = '<p>Tap a square on the wall to see its day.</p>';
      }
      return {
        title: 'Contribution wall',
        html: body + '<p class="gh-total">' + (gh ? gh.total + ' contributions in the last year' : 'Contribution data could not be loaded.') +
          '<small>snapshot Dec 30, 2026 · github.com/collinslinus16</small></p>' +
          '<p style="color:#9be9a8">A historical snapshot — never a claim of live data.</p>' +
          '<div class="gh-legend">Less <i style="background:#ebedf0"></i><i style="background:#9be9a8"></i><i style="background:#40c463"></i><i style="background:#30a14e"></i><i style="background:#216e39"></i> More</div>',
      };
    }
    if (id === 'flag:calel') return {
      title: 'CALEL AI',
      html: '<p>AI product development — my own AI assistant project.</p>' +
        '<p style="color:#9be9a8">No repository exists for CALEL AI. See the live demo in the AI Making room instead — no URL is invented.</p>' +
        '<p>Status: in progress · demonstration: scripted, predefined responses.</p>',
    };
    if (id === 'flag:atlas') return {
      title: 'ATLAS',
      html: '<p>Local AI and systems experimentation — AI models running on my own machine with Ollama.</p>' +
        '<p>Repository: <a href="https://github.com/collinslinus16/atlas-app" target="_blank" rel="noopener">atlas-app ↗</a></p>' +
        '<p>Status: in progress · local and private by design.</p>',
    };
    if (id === 'flag:spiderball') return {
      title: 'SPIDERBALL — prototype (Godot 4.8)',
      html: '<p>3D game development — a mechanical character with eight legs in an Abandoned Facility.</p>' +
        '<p style="color:#9be9a8">No repository exists for SPIDERBALL, and no Godot build is available yet. See the exhibit behind the 3D door — no URL is invented.</p>' +
        '<p>Status: development prototype.</p>',
    };
    if (id === 'flag:portfolio') return {
      title: 'Portfolio Website',
      html: '<p>Interactive web development and 3D engineering — this site: one walkable hall, ten doors, ten real 3D rooms.</p>' +
        '<p>Repository: <a href="https://github.com/collinslinus16/collin-portfolio" target="_blank" rel="noopener">collin-portfolio ↗</a></p>' +
        '<p>Status: in progress · this site is the demonstration.</p>',
    };
    if (id === 'repos') return {
      title: 'Repositories on the account',
      html: '<div class="repos">' +
        '<div class="repo"><a href="https://github.com/collinslinus16/atlas-app" target="_blank" rel="noopener">atlas-app ↗</a><p>ATLAS — my local-AI project.</p></div>' +
        '<div class="repo"><a href="https://github.com/collinslinus16/collin-portfolio" target="_blank" rel="noopener">collin-portfolio ↗</a><p>This portfolio — the drivable 3D world and this front page.</p></div>' +
        '<div class="repo"><a href="https://github.com/collinslinus16/mynotes" target="_blank" rel="noopener">mynotes ↗</a><p>My notes.</p></div>' +
        '<div class="repo"><a href="https://github.com/collinslinus16/angelcollectiontz" target="_blank" rel="noopener">angelcollectiontz ↗</a><p>Angel Collection shop.</p></div>' +
        '</div><p style="color:#9be9a8">Exactly the four repositories on the account — no filler, no invented URLs.</p>',
    };
    if (id === 'console') return {
      title: 'Activity console',
      html: '<p>The contribution wall behind you is the real record: 109 contributions in the last year, snapshot Dec 30, 2026.</p>' +
        '<p>Tap any square on the wall to inspect its day, or open a flagship panel on the side walls.</p>',
    };
  }

  /* ----- My Brain ----- */
  if (key === 'brain') {
    if (IDEA_COPY[id]) {
      const t = IDEA_COPY[id];
      return {
        title: 'Idea Wall — ' + t.title,
        html: '<p>Connected projects and genuine interests:</p><p><b>' + esc(t.nodes) + '</b></p>',
      };
    }
    if (JOURNAL_COPY[id]) {
      const j = JOURNAL_COPY[id];
      return { title: 'Behind the Build — ' + j.title, html: j.body };
    }
    if (id === 'creator') return {
      title: 'Creator Corner',
      html: '<p>A small recording studio — technology videos, development progress, short technical explainers, behind-the-scenes clips.</p>' +
        '<p style="color:#9be9a8">No creator videos supplied yet — this space is reserved for genuine published videos only. No invented follower growth, views or partnerships.</p>' +
        '<p>Ambassador at @seamly.art · Campus Creator · Logitech Digital Nomad setup.</p>',
    };
    if (id === 'exploring') return {
      title: 'Currently Exploring',
      html: '<ul><li><b>Local AI with Ollama</b> — ATLAS</li><li><b>SPIDERBALL in Godot 4.8</b></li><li><b>Three.js</b> — this portfolio</li></ul>' +
        '<p style="color:#9be9a8">Updateable without rebuilding the room.</p>',
    };
    if (id === 'music') return {
      title: 'Music Station — Bengicela',
      html: '<div class="player"><div class="meta"><b>Bengicela (feat. JAZZWRLD)</b>' +
        '<span>MaWhoo, GL_Ceejay &amp; Thukuthela<br>30-second preview · full song on Apple Music</span>' +
        '<br><button class="playbtn" id="brainPlay">▶ Play</button> <span id="brainState" style="color:#9be9a8">Paused — sound starts only when you press Play.</span></div></div>' +
        '<div class="progress"><i id="brainProgress" style="width:0%"></i></div>' +
        '<p style="margin-top:14px"><a href="' + BRAIN_APPLE + '" target="_blank" rel="noopener">Full song — Apple Music ↗</a></p>' +
        '<p style="color:#9be9a8">A legitimate 30-second preview. No autoplay, no fake playing indication — the button follows the real player state.</p>',
    };
  }

  /* ----- Journey ----- */
  if (key === 'journey') {
    if (id.startsWith('station:')) {
      const i = +id.slice(8);
      const s = journey.stations[i];
      if (!s) return { title: 'Station', html: '<p>No station data.</p>' };
      /* Summer 2027: the panel shows forward-looking copy; no
         application counts are stored or shown anywhere. V1: the
         retail employer name is not settled. */
      let title = s.artifact.title;
      let text = s.artifact.text;
      let note = '';
      if (s.name === 'Summer 2027') {
        title = 'Summer 2027 — the next chapter';
        text = 'Continuing technical development, Summer 2027 internship interests, future projects, professional direction.';
      }
      if (s.name === 'E&C Luxe') {
        title = 'Retail Assistant · Apr–Dec 2025';
      }
      if (s.name === 'Welcome Desk') {
        title = 'Welcome Desk — Student Ambassador';
        note = '<p style="color:#9be9a8">January 2027 start — incoming role. Future responsibilities are not presented as completed experience.</p>';
      }
      /* Step 8 (Jan 1): the station buttons were bare <button>s with
         just a digit — a row that read "123456". They now carry the
         station-btn class (real pill styling in styles.css), the
         active state on the current station, and an aria-label, so
         they read as navigation, not a digit string. */
      const dots = journey.stations.map((st, k) =>
        '<button data-station="' + k + '" class="station-btn' + (k === i ? ' active' : '') + '" aria-label="Station ' + (k + 1) + ' of ' + journey.stations.length + '">' + (k + 1) + '</button>').join('');
      return {
        title: esc(title),
        html: '<p>' + esc(text) + '</p>' + note +
          '<p style="margin-top:14px">Station ' + (i + 1) + ' of ' + journey.stations.length + ' · ' + dots + '</p>',
      };
    }
    if (id === 'intro') return {
      title: 'hey, welcome in —',
      html: '<p><b>I\u2019m Collin, a developer.</b></p>' +
        '<p>Computer Systems Technician student in Toronto. Class of 2028 · GPA 3.76 / 4.0.</p>' +
        '<p>Explore my work through the ten doors ahead — this room is where the story starts.</p>',
    };
    if (id === 'photos') return {
      title: 'Photographs — reserved',
      html: '<p>Genuine journey photographs and artifacts go here.</p>',
    };
  }

  if (id === 'exit') return {
    title: 'Back to the Hall',
    html: '<p>Walk onto the EXIT pad (or tap it) to return to the hall outside this door.</p>',
  };
  return { title: 'Room', html: '<p>Nothing here yet.</p>' };
}

function roleBody(role) {
  const r = ROLE_COPY[role];
  return '<h3>' + r.title + '</h3><ul>' +
    r.items.map((i) => '<li>' + i + '</li>').join('') + '</ul><p><b>' + r.projects + '</b></p>';
}

function messageReasons() {
  return [
    { label: 'Internship / employment', subject: 'Internship / employment — Summer 2027' },
    { label: 'Technical collaboration', subject: 'Technical collaboration' },
    { label: 'Project discussion', subject: 'Project discussion' },
    { label: 'Creator / brand inquiry', subject: 'Creator / brand inquiry' },
  ];
}

function snapshotHtml(ctx) {
  const got = ctx.room && ctx.room.snapshot ? ctx.room.snapshot.collected : new Set();
  return '<div class="snap">' + Object.keys(SNAPSHOT_LINES).map((label) =>
    '<div class="snap-item' + (got.has(label) ? ' got' : '') + '" data-orb="' + esc(label) + '"><b>' + esc(label) + (got.has(label) ? ' ✓' : '') + '</b><span>' + esc(SNAPSHOT_LINES[label]) + '</span></div>'
  ).join('') + '</div>' +
    '<p><b>' + got.size + ' of 6 orbs collected.</b> The full text is visible from the start — collecting only marks sections done.</p>';
}

/* ---------- wiring ---------- */
let hfStream = null;
export function stopHfCamera() {
  if (hfStream) { hfStream.getTracks().forEach((t) => t.stop()); hfStream = null; }
  const v = document.querySelector('#hfVideo');
  if (v) { v.srcObject = null; v.style.display = 'none'; }
  const demo = document.querySelector('#hfDemo');
  if (demo) demo.style.display = '';
  const btn = document.querySelector('#hfToggle');
  if (btn) btn.textContent = 'Turn camera on';
}

const HF_FILTERS = {
  none: 'none',
  wanda: 'hue-rotate(280deg) saturate(3) brightness(1.1)',
  marvel: 'contrast(1.3) saturate(1.8) hue-rotate(-20deg)',
};

async function copyEmail(feedbackEl) {
  let ok = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(EMAIL);
      ok = true;
    }
  } catch (e) { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = EMAIL;
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch (e) { ok = false; }
  }
  if (feedbackEl) feedbackEl.textContent = ok ? 'Email copied ✓' : 'Copy did not work — the address is ' + EMAIL;
  return ok;
}

export function wireRoomPanel(key, id, root, ctx) {
  const q = (s) => root.querySelector(s);
  const qa = (s) => Array.from(root.querySelectorAll(s));

  if (key === 'ai' && id === 'calel') {
    qa('.calel-q button').forEach((b) => b.addEventListener('click', () => {
      const a = q('#calelA');
      if (a) a.textContent = CALEL_ANSWERS[b.dataset.q] || '';
      qa('.calel-q button').forEach((x) => x.classList.toggle('active', x === b));
    }));
  }
  if (key === 'ai' && id === 'atlas') {
    const slider = q('#atlasSlider'), read = q('#atlasRead');
    if (slider && read) slider.addEventListener('input', () => { read.textContent = atlasRead(+slider.value); });
  }
  if (key === 'ai' && id === 'experiments') {
    qa('.chip').forEach((c) => c.addEventListener('click', () => {
      const f = HF_FILTERS[c.dataset.filter] || 'none';
      const v = q('#hfVideo'), demo = q('#hfDemo');
      if (v) v.style.filter = f;
      if (demo) demo.style.filter = f;
      qa('.chip').forEach((x) => x.classList.toggle('active', x === c));
    }));
    const toggle = q('#hfToggle');
    if (toggle) toggle.addEventListener('click', async () => {
      const v = q('#hfVideo'), demo = q('#hfDemo'), note = q('#hfNote'), btn = q('#hfToggle');
      if (hfStream) { stopHfCamera(); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (note) note.textContent = 'This browser cannot open a camera — the demo above shows the idea instead.';
        return;
      }
      try {
        hfStream = await navigator.mediaDevices.getUserMedia({ video: true });
        v.srcObject = hfStream;
        v.style.display = 'block';
        if (demo) demo.style.display = 'none';
        if (btn) btn.textContent = 'Turn camera off';
        if (note) note.textContent = '';
      } catch (e) {
        if (note) note.textContent = 'Camera unavailable — the demo above shows the idea instead (25 filters, Wanda-Chaos first).';
      }
    });
  }
  if (key === 'coursework' && id === 'linux') {
    const out = q('#termOut'), input = q('#termIn');
    const run = (cmd) => {
      const res = runTermCommand(cmd);
      if (!out) return;
      const line = document.createElement('div');
      line.innerHTML = '<span class="term-prompt">collin@portfolio:~$</span> ' + esc(cmd);
      out.appendChild(line);
      const r = document.createElement('div');
      r.style.color = '#9be9a8';
      r.textContent = res;
      out.appendChild(r);
      out.scrollTop = out.scrollHeight;
      /* Redraw the 3D screen with the last command. */
      if (ctx.room && ctx.room.screens && ctx.room.screens.linux) {
        ctx.room.screens.linux.redraw({ cmd, out: res });
        if (ctx.room.screens.linux.tex) ctx.room.screens.linux.tex.needsUpdate = true;
      }
    };
    qa('.term-btns button').forEach((b) => b.addEventListener('click', () => run(b.dataset.cmd)));
    if (input) input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && input.value.trim()) { run(input.value); input.value = ''; }
    });
  }
  if (key === 'coursework' && id === 'sql') {
    const grades = gradesOf(ctx.data);
    qa('[data-q]').forEach((b) => b.addEventListener('click', () => {
      const query = SQL_QUERIES.find((x) => x.id === b.dataset.q);
      if (!query) return;
      qa('[data-q]').forEach((x) => x.classList.toggle('active', x === b));
      const pre = q('#sqlQuery');
      if (pre) pre.textContent = query.sql;
      const rows = query.run(grades);
      const res = q('#sqlResults');
      if (res) res.innerHTML = sqlTable(rows);
      if (ctx.room && ctx.room.screens && ctx.room.screens.sql) {
        ctx.room.screens.sql.redraw(rows, 'Query: ' + query.label + ' — rendered live from data/grades.json.');
        if (ctx.room.screens.sql.tex) ctx.room.screens.sql.tex.needsUpdate = true;
      }
    }));
  }
  if (key === 'academic' && id === 'modes') {
    qa('.term-btn').forEach((b) => b.addEventListener('click', () => {
      qa('.term-btn').forEach((x) => x.classList.toggle('active', x === b));
      qa('.term-panel').forEach((p) => p.classList.toggle('active', p.dataset.term === b.dataset.term));
    }));
  }
  if (key === 'internship' && id === 'rolefit') {
    qa('.role-btn').forEach((b) => b.addEventListener('click', () => {
      qa('.role-btn').forEach((x) => x.classList.toggle('active', x === b));
      const body = q('#roleBody');
      if (body) body.innerHTML = roleBody(b.dataset.role);
    }));
  }
  if ((key === 'contact' && (id === 'peg:email' || id === 'messagedesk'))) {
    const btn = q('#copyEmailBtn');
    if (btn) btn.addEventListener('click', () => copyEmail(q('#copyFeedback')));
    qa('[data-subject]').forEach((b) => b.addEventListener('click', () => {
      window.location.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(b.dataset.subject);
    }));
  }
  if (key === 'resume' && id === 'shortcuts') {
    const std = q('#stdResumeBtn');
    if (std) std.addEventListener('click', () => { if (ctx.openPanel) ctx.openPanel('snapshot'); });
    const skip = q('#skipGameBtn');
    if (skip) skip.addEventListener('click', () => {
      if (ctx.collectAllOrbs) ctx.collectAllOrbs();
      if (ctx.openPanel) ctx.openPanel('snapshot');
    });
  }
  if (key === 'brain' && id === 'music') {
    const btn = q('#brainPlay'), stateEl = q('#brainState'), prog = q('#brainProgress');
    const audio = ctx.audio;
    const sync = () => {
      if (!audio || !audio.el) return;
      const playing = audio.playing;
      if (btn) btn.textContent = playing ? '⏸ Pause' : '▶ Play';
      if (stateEl) stateEl.textContent = playing
        ? 'Playing the 30-second preview.'
        : 'Paused — sound starts only when you press Play.';
    };
    if (btn && audio) btn.addEventListener('click', async () => {
      const started = await audio.toggle(BRAIN_PREVIEW);
      sync();
      if (started && audio.el && !audio.el._brainWired) {
        audio.el._brainWired = true;
        audio.el.addEventListener('timeupdate', () => {
          const p = document.querySelector('#brainProgress');
          if (p && audio.el.duration) p.style.width = Math.min(100, (audio.el.currentTime / audio.el.duration) * 100) + '%';
          if (audio.el.ended) sync();
        });
        audio.el.addEventListener('ended', sync);
      }
    });
    if (prog && audio && audio.el && audio.el.duration) {
      prog.style.width = Math.min(100, (audio.el.currentTime / audio.el.duration) * 100) + '%';
    }
    sync();
  }
  if (key === 'journey' && id.startsWith('station:')) {
    qa('[data-station]').forEach((b) => b.addEventListener('click', () => {
      if (ctx.openPanel) ctx.openPanel('station:' + b.dataset.station);
    }));
  }
}
