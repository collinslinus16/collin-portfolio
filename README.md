# Collin Linus Bachwa — Portfolio

Static, GitHub Pages-compatible portfolio with a modular Three.js/WebGL scene.

## Run locally

```sh
npm start
```

Open `http://localhost:4173`. Run `npm test` to check the JavaScript modules.

The CALEL AI v0.2 workspace is served at `http://localhost:4173/calel/`. Open it from the CALEL portfolio card or directly through that route. API keys and production secrets remain in `calel/.env`, which is ignored by Git.

## Structure

- `src/scene.js` creates the focal 3D scene and animates the camera and particle field through the land-to-water project journey.
- `src/shaders.js` contains the cursor-, velocity-, scroll-, and journey-reactive GLSL that carries the terrain into open water.
- `src/interaction.js` smooths pointer and scroll input with a clamped delta time.
- `src/ui.js` handles project selection and its animated land/shore/water title, the accessible case-study drawer, navigation, and reveal effects.
- `src/main.js` coordinates the render loop, reduced-motion fallback, and WebGL loss handling.
- `vendor/three.module.js` is the local Three.js r166 module, so the experience does not depend on a CDN.
- `assets/images/` contains the compressed WebP photos used by the page.

The CALEL case study presents the supplied version 0.1 product brief and its stated limitations. The portfolio's Three.js scene is a visual treatment, not the CALEL assistant application.