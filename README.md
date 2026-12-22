# Kiln

A small game engine for AI agents. Say "build a game that does X"; the agent writes the rules, models the art from scripts, tests headless, looks at screenshots, and hands you one HTML file (or a Mac app or Android package).

Start Claude Code in the `GameEngine` folder and say what you want, or run `/kiln-game`.

## Play
Open `dist/tidewater.html` (a town that builds itself), `dist/rescue.html` (Stormlight Bay, a boat rescuing swimmers) or `dist/template.html` (Crate Tumble, physics). `dist/temple.html` is a still scene built from reference photos. Buttons: pause, 1x/4x/16x, auto camera, sound, new world. Drag to orbit, scroll to zoom. `?seed=42&hour=21` also works.

## Graphics
Every game gets the same pipeline: three.js on WebGPU with PBR textures (colour, normal, roughness, ambient occlusion). A game picks its texture sets in `game.json` (`"materials": [...]`). WebGPU runs at high detail; WebGL2 and phones drop to low. `?quality=high|low` and `?gpu=webgl` override. Textures are CC0 from ambientCG, stored in `assets/library/`.

## Commands
Needs Node 26 (what it was built with) and Google Chrome for screenshots (`CHROME_BIN` to override).

```sh
npm install
node tools/kiln.mjs new mygame      # copy the template
node tools/kiln.mjs test mygame     # headless: invariants, determinism, goals, speed
node tools/kiln.mjs shot mygame     # screenshots + errors + fps
node tools/kiln.mjs check mygame    # both
node tools/kiln.mjs build mygame    # dist/mygame.html
node tools/kiln.mjs textures        # list texture sets; add names to download more
node tools/kiln.mjs bob mygame      # bake assets/src/*.pipe to assets/*.glb (needs bob; BOB_BIN to override)
node tools/kiln.mjs export mygame mac       # dist/mygame.app
node tools/kiln.mjs export mygame android   # dist/mygame-unsigned.apk
```

## Platforms
| Target | How | Needs | State |
|---|---|---|---|
| Browser, Windows, Linux | the HTML file | a current browser | Windows and Linux not tried |
| Mac app | `export <game> mac` | Xcode command line tools | built and run on one Apple M4; ad-hoc signed, so other Macs warn until notarized |
| Android | `export <game> android` | Android SDK and Android Studio's JDK | APK builds; unsigned, never run on a device. `--debug-sign` signs with a local test key (not yet run) |
| Windows `.exe`, iPhone | not built | Electron or Tauri; Xcode and an Apple developer account | - |

## Libraries
three.js (the 3D renderer), Rapier (physics, used by the Crate Tumble template), esbuild (bundler). Models are baked with bob.

## Layout
- `assets/library/` CC0 texture sets
- `engine/` shell, camera, sky, materials, procedural assets, instancing, audio, physics, UI, and a building kit (`kit.js`: photo-matched camera, curves, lettering, foliage)
- `games/` one folder per game
- `tools/` new, test, build, shot, bob, export
- `DESIGN.md` why it is built this way
- `../.claude/skills/kiln-game/` the instructions an agent follows
