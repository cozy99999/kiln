# Kiln

A small 3D game engine built for AI agents. Say "build a game that does X"; the agent writes the rules, makes the art from scripts, tests headless, looks at screenshots, and hands you **one HTML file** you can double-click (or a Mac app, or an Android package).

Plain JavaScript modules on [three.js](https://threejs.org), [Rapier](https://rapier.rs) and [esbuild](https://esbuild.github.io). No editor, no framework, no build config.

| | |
|---|---|
| ![Highcrest, a neon night street race](docs/media/highcrest.jpg) | ![Reedwind, a samurai sword game](docs/media/reedwind.jpg) |
| **Highcrest**: neon night street race | **Reedwind**: third-person samurai sword game |
| ![Ashfall, a squad shooter against a swarm](docs/media/ashfall.jpg) | ![Ridgefire, tank artillery](docs/media/ridgefire.jpg) |
| **Ashfall**: third-person squad shooter (source not included) | **Ridgefire**: tank artillery |
| ![Tidewater, a town that builds itself](docs/media/tidewater.jpg) | ![A temple scene built from reference photos](docs/media/temple.jpg) |
| **Tidewater**: a town that builds itself | **Temple**: still scene built from reference photos |

## Installation

### Requirements
| Needed | For | Notes |
|---|---|---|
| [Node.js](https://nodejs.org) | everything | built and tested with Node 26; older versions have not been tried |
| [Google Chrome](https://www.google.com/chrome/) | screenshots (`shot`, `check`, `film`) | the default path is the macOS one; elsewhere set `CHROME_BIN` |
| Git | cloning | |

Developed on macOS (Apple Silicon). Windows and Linux have not been tried.

Optional, only for the feature named:

| Tool | For |
|---|---|
| [ffmpeg](https://ffmpeg.org) | `film` (video capture) |
| Xcode command line tools | `export <game> mac` |
| Android SDK and Android Studio's JDK | `export <game> android` |
| [Blender](https://www.blender.org) | rebuilding character, car and creature models from the scripts in `games/*/assets/src/` (the built `.glb` files are included) |
| bob (`bob-metal`, not included) | `bob`: rebaking `.pipe` model scripts; set `BOB_BIN` |

### Install
```sh
git clone https://github.com/cozy99999/kiln.git
cd kiln
npm install
```
Newer npm versions may warn that esbuild's install script has not been approved. The build worked without approving it.

### Check that it works
```sh
node tools/kiln.mjs check template     # headless tests, then screenshots in games/template/shots/
node tools/kiln.mjs build template     # dist/template.html
```
Open `dist/template.html` in a current browser.

## Play the included games
Ashfall is shown above, but its source is not part of this repository.

Built files are not stored in the repository. Build the one you want, then open it:
```sh
node tools/kiln.mjs build highcrest    # dist/highcrest.html
```

| Game | What it is |
|---|---|
| `highcrest` | neon night street race |
| `reedwind` | third-person samurai sword game |
| `ridgefire` | tank artillery |
| `tidewater` | a town that builds itself |
| `rescue` | Stormlight Bay: a boat rescuing swimmers in a storm |
| `template` | Crate Tumble (physics); the starting point for new games |
| `temple`, `chapel` | still scenes built from reference photos |
| `assetlab`, `labbob`, `labbob2`, `labforge` | experiments comparing ways of making models ([results](games/assetlab/RESULTS.md)) |

In most games you can drag to orbit and scroll to zoom. `?seed=42&hour=21` in the address picks a world and a time of day.

## Build a game with an agent
The repository ships a [Claude Code](https://claude.com/claude-code) skill, [`.claude/skills/kiln-game`](.claude/skills/kiln-game/SKILL.md). Start Claude Code in the repository folder and say what you want:

```
/kiln-game a lighthouse keeper who must keep ships off the rocks at night
```

The skill is plain Markdown, so other coding agents can be pointed at it too (not tried).

## Commands
```sh
node tools/kiln.mjs new mygame              # copy the template
node tools/kiln.mjs test mygame             # headless: invariants, determinism, goals, sim speed
node tools/kiln.mjs shot mygame             # screenshots, errors, fps
node tools/kiln.mjs check mygame            # test + shot
node tools/kiln.mjs build mygame            # dist/mygame.html
node tools/kiln.mjs export mygame mac       # dist/mygame.app
node tools/kiln.mjs export mygame android   # dist/mygame-unsigned.apk
node tools/kiln.mjs film mygame takes.json  # 60 fps mp4 with sound, into ../promo/footage/
node tools/kiln.mjs textures                # list texture sets; add names to download more
node tools/kiln.mjs hdri                    # list or download sky HDRIs
node tools/kiln.mjs refs mygame             # list or download reference photos
node tools/kiln.mjs bob mygame              # bake assets/src/*.pipe to .glb (needs bob)
```
Run `node tools/kiln.mjs` alone for the full usage text.

## How a game is put together
```
games/mygame/
  main.js     runGame({ title, createSim, createView })
  sim.js      all the rules; seeded and deterministic, no DOM; includes a bot that can play itself
  view.js     draws the sim; never changes it
  game.json   materials, test goals, screenshot list
```
Because the rules run without a screen, `test` can play thousands of ticks and check them, and because every screenshot is scripted, an agent can look at its own work.

## Graphics
three.js on WebGPU with PBR textures (colour, normal, roughness, ambient occlusion). WebGPU runs at high detail; WebGL2 and phones drop to low. `?quality=high|low` and `?gpu=webgl` override. A game lists its texture sets in `game.json` (`"materials": [...]`), and only those are packed into its HTML.

## Platforms
| Target | How | State |
|---|---|---|
| Browser | `build` | used on macOS; Windows and Linux not tried |
| Mac app | `export <game> mac` | built and run on one Apple M4; ad-hoc signed, so other Macs warn until it is notarized |
| Android | `export <game> android` | APK builds; unsigned and never run on a device (`--debug-sign` signs with a local test key, not yet run) |
| Windows `.exe`, iPhone | not built | |

## Repository layout
- `engine/` shell, camera, sky, materials, procedural assets, characters and animation, audio, physics, UI
- `games/` one folder per game
- `tools/` the `kiln` command: new, test, build, shot, film, bob, export
- `assets/library/` texture sets, leaf atlases and sky HDRIs
- `experiments/` early rendering tries
- `DESIGN.md` why it is built this way

## What the tests do not tell you
`check` shows that a game's rules run, are deterministic and render without errors. It does not show that the game is fun, that its buttons work, or how it sounds. Play it.

## Credits and licences
Kiln's own code and art are under the [MIT License](LICENSE). Third-party libraries, textures, models and photos keep their own licences, listed in [THIRD_PARTY.md](THIRD_PARTY.md). Some require credit (CC BY, CC BY-SA).
