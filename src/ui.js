const PROJECTS = {
  calel: {
    index: '01 / Personal intelligence · v0.1',
    journeyLabel: '01 / LAND',
    title: 'CALEL AI',
    summary: 'CALEL is a web-first personal intelligence assistant prototype. Version 0.1 is designed around a useful, private-by-default foundation—not unrestricted control of your computer.',
    facts: [
      ['Version 0.1 features', 'Responsive chat with browser-saved history; voice input with browser speech recognition; optional spoken answers; and memory the user explicitly adds. Safe tools cover arithmetic, current time and saved-memory lookup, with optional live web research.'],
      ['Privacy by design', 'Chat history stays in browser local storage. User-managed memories are stored in data/memories.json on the computer. The API key stays on the local Node server; the configured AI provider receives conversation text and memory the user approved.'],
      ['Provider and setup', 'Node.js 20.10+ and a modern browser. Configure an OpenAI-compatible chat endpoint, or an optional local tool-capable Ollama model. Optional Tavily credentials enable live search. The server binds to 127.0.0.1 by default; provider and search usage may cost extra.'],
      ['Deliberately out of scope', 'This prototype does not control Windows, open desktop apps, read arbitrary files, send email, make purchases, run background tasks or support multiple accounts. Those require separate integrations, explicit permissions, authentication, user isolation and an audit trail.'],
      ['Portfolio treatment', 'This repository presents the CALEL v0.1 product brief; its interactive 3D land-to-water scene is a portfolio visual, not the assistant application.']
    ],
    note: 'Without an AI provider configured, the app stays in Preview mode and shows setup guidance—not a fabricated AI-generated answer.'
  },
  creator: {
    index: '02 / Creator work',
    journeyLabel: '02 / SHORE',
    title: 'Creator stories',
    summary: 'On-camera short-form storytelling built around expressive delivery, creator-led ideas, and making a product message easy to follow.',
    facts: [
      ['Published proof', 'The portfolio highlights Instagram creator work and reports 33,500 dashboard views over 30 days.'],
      ['Creative approach', 'Shape the hook and story beats around the brief, then deliver naturally on camera instead of relying on a stiff read.'],
      ['What this page builds', 'The selected orange scene mood is driven by the same WebGL project-state system as the other portfolio showcases.']
    ],
    note: 'This is a creator collaboration surface, not a software-product case study. Campaign details remain subject to the actual brief.'
  },
  seamly: {
    index: '03 / Brand collaboration',
    journeyLabel: '03 / OPEN WATER',
    title: 'Seamly',
    summary: 'A featured brand-ambassador collaboration: bringing creative ideas to life through social content and storytelling for the Seamly community.',
    facts: [
      ['Role', 'Selected Brand Ambassador, as described in the portfolio.'],
      ['Work type', 'Creator partnership and social storytelling; not represented as a software build.'],
      ['Interactive treatment', 'Choosing Seamly changes the 3D scene palette and opens this collaboration note without navigating away.']
    ],
    note: 'The portfolio links to Seamly at seamly.art. Partnership scope and deliverables are not overstated here.'
  }
};

export class PortfolioUI {
  constructor({ onProjectChange }) {
    this.onProjectChange = onProjectChange;
    this.cursor = document.querySelector('#cursor');
    this.nav = document.querySelector('#nav');
    this.menuButton = document.querySelector('#menu-btn');
    this.drawer = document.querySelector('#project-drawer');
    this.backdrop = document.querySelector('#drawer-backdrop');
    this.closeButton = document.querySelector('#drawer-close');
    this.journeyLabel = document.querySelector('#journey-label');
    this.journeyTitle = document.querySelector('#journey-title');
    this.lastFocused = null;
    this.#setupTicker();
    this.#setupNavigation();
    this.#setupProjectControls();
    this.#setupDrawer();
    this.#setupMotion();
  }

  #setupTicker() {
    const track = document.querySelector('.ticker-track');
    const clone = track.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    track.after(clone);
  }

  #setupNavigation() {
    window.addEventListener('scroll', () => {
      this.nav.classList.toggle('scrolled', window.scrollY > 24);
    }, { passive: true });

    this.menuButton.addEventListener('click', () => {
      const open = this.nav.classList.toggle('open');
      this.menuButton.setAttribute('aria-expanded', String(open));
      this.menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      document.body.style.overflow = open ? 'hidden' : '';
    });

    document.querySelectorAll('.nav-links a').forEach((link) => {
      link.addEventListener('click', () => {
        this.nav.classList.remove('open');
        this.menuButton.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
      });
    });
  }

  #setupProjectControls() {
    document.querySelectorAll('[data-project]').forEach((control) => {
      control.addEventListener('click', () => this.selectProject(control.dataset.project, true));
    });
  }

  #setupDrawer() {
    this.closeButton.addEventListener('click', () => this.closeDrawer());
    this.backdrop.addEventListener('click', () => this.closeDrawer());
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.drawer.classList.contains('open')) this.closeDrawer();
      if (event.key === 'Tab' && this.drawer.classList.contains('open')) this.#trapFocus(event);
    });
  }

  #trapFocus(event) {
    const focusable = [...this.drawer.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  #setupMotion() {
    window.addEventListener('pointermove', (event) => {
      this.cursor.style.left = `${event.clientX}px`;
      this.cursor.style.top = `${event.clientY}px`;
    }, { passive: true });
    document.querySelectorAll('a, button').forEach((element) => {
      element.addEventListener('pointerenter', () => this.cursor.classList.add('active'));
      element.addEventListener('pointerleave', () => this.cursor.classList.remove('active'));
    });
    document.querySelectorAll('.magnetic').forEach((element) => {
      element.addEventListener('pointermove', (event) => {
        if (window.innerWidth < 681 || event.pointerType === 'touch') return;
        const rect = element.getBoundingClientRect();
        const x = event.clientX - rect.left - rect.width / 2;
        const y = event.clientY - rect.top - rect.height / 2;
        element.style.transform = `translate(${x * 0.1}px, ${y * 0.1}px)`;
      });
      element.addEventListener('pointerleave', () => { element.style.transform = ''; });
    });

    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll('.reveal').forEach((element) => revealObserver.observe(element));
  }

  selectProject(project, open = false) {
    const details = PROJECTS[project];
    if (!details) return;
    this.onProjectChange(project);
    this.journeyLabel.textContent = details.journeyLabel;
    this.journeyTitle.textContent = details.title;
    this.journeyTitle.getAnimations().forEach((animation) => animation.cancel());
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.journeyTitle.animate([
        { opacity: 0, transform: 'translateY(0.35em)', filter: 'blur(8px)', clipPath: 'inset(0 0 100% 0)' },
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)', clipPath: 'inset(0)' }
      ], { duration: 780, easing: 'cubic-bezier(.16,1,.3,1)' });
    }
    document.querySelectorAll('[data-project]').forEach((control) => {
      control.setAttribute('aria-pressed', String(control.dataset.project === project));
    });
    if (!open) return;
    if (project === 'calel') {
      window.location.assign('/calel/');
      return;
    }

    this.lastFocused = document.activeElement;
    document.querySelector('#drawer-index').textContent = details.index;
    document.querySelector('#drawer-title').textContent = details.title;
    document.querySelector('#drawer-summary').textContent = details.summary;
    document.querySelector('#drawer-note').textContent = details.note;
    const facts = document.querySelector('#drawer-facts');
    facts.replaceChildren(...details.facts.map(([heading, copy]) => {
      const article = document.createElement('article');
      article.className = 'drawer-fact';
      const title = document.createElement('h3');
      title.textContent = heading;
      const paragraph = document.createElement('p');
      paragraph.textContent = copy;
      article.append(title, paragraph);
      return article;
    }));
    this.drawer.classList.add('open');
    this.backdrop.classList.add('open');
    this.drawer.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('drawer-open');
    document.querySelector('#nav').inert = true;
    document.querySelector('main').inert = true;
    document.querySelector('footer').inert = true;
    this.closeButton.focus();
  }

  closeDrawer() {
    this.drawer.classList.remove('open');
    this.backdrop.classList.remove('open');
    this.drawer.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('drawer-open');
    document.querySelector('#nav').inert = false;
    document.querySelector('main').inert = false;
    document.querySelector('footer').inert = false;
    this.lastFocused?.focus();
  }

  completeLoading() {
    document.querySelector('#loader-count').textContent = '100';
    document.querySelector('#loader').classList.add('done');
    document.body.classList.add('loaded');
  }

  showWebGLFallback(message) {
    document.documentElement.classList.add('no-webgl');
    document.querySelector('#webgl-status').textContent = message;
    this.completeLoading();
  }
}
