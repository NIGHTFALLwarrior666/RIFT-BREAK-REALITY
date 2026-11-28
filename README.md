# RIFT — BREAK REALITY

Scroll, swipe, or use the chapter index to travel through all seven scenes. Scroll upward to reverse the journey. Sound starts muted. The graphics menu includes four quality levels, adaptive resolution, and reduced motion.

## Run the included production build

Extract the entire ZIP. With Node.js 20 or newer installed, open a terminal in the extracted folder and run:

```sh
node scripts/serve.mjs
```

Open http://127.0.0.1:4173 in a WebGL 2 capable browser. The included production export runs without installing dependencies. Press Ctrl+C in the terminal to stop it.

## Edit or rebuild

```sh
npm ci --legacy-peer-deps
npm run dev
```

To generate a new static export, run `npm run build`. Deploy the contents of `out/` at the root of a static host.

The editable Blender-compatible sphere is in `assets/void-artifact.glb`. Its meshopt-compressed runtime version is in `public/models/`. Shader, scene, sound and control code is in `src/`. Each chapter also has a local WebP frame for devices without WebGL.
