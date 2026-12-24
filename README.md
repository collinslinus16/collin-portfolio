# Collin Linus Bachwa — Portfolio

GitHub Pages currently serves the self-contained pyramid experience in `index.html`. The `src/` modules remain a separate modular Three.js/WebGL and test track.

## Run locally

```sh
npm start
```

Open `http://localhost:4173`. Run `npm test` to check the JavaScript modules.

## Structure

- `src/scene.js` creates the focal 3D scene and owns the frame update.
- `src/shaders.js` contains the cursor-, velocity-, scroll-, and project-reactive GLSL.
- `src/interaction.js` smooths pointer and scroll input with a clamped delta time.
- `src/ui.js` handles project selection, the accessible case-study drawer, navigation, and reveal effects.
- `src/main.js` coordinates the render loop, reduced-motion fallback, and WebGL loss handling.
- `vendor/three.module.js` is the local Three.js r166 module, so the experience does not depend on a CDN.
- `assets/images/` contains the compressed WebP photos used by the page.

Project notes distinguish public facts from the interactive portfolio treatment; they do not claim undisclosed CALEL AI or Seamly implementation details.