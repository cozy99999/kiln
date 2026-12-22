# Kiln: review, revised design, plan

Replaces `../hive-engine-proposal.html` (HIVE v1.0). HIVE and its code are left untouched in `../hive`.

## 1. What went wrong last time
Evidence from `../hive`:
- About 26.9k lines of Rust (engine about 17.4k: own ECS, netcode, patch merging, query language), an 8 GB build directory, 12 engine review rounds, 349 engine tests.
- The city demo was about 550 lines. It stopped growing by tick 300 (89 roads, 4 parks, 5 residential, 2 commercial) and looked like dark slabs on flat green.
- The "build a game" skill had never been run end to end. The web smoke test ran with the GPU disabled, so it could not see the 3D picture.

The lesson: effort went into guarantees about the engine, not into what appears on screen. Tests verified infrastructure; nothing required the game to look good or keep progressing.

## 2. The proposal, reviewed
| Proposal item | Verdict |
|---|---|
| Headless simulation | Keep. It is how an agent tests in seconds. |
| Seeded determinism | Keep, per machine. Drop bit-exact cross-platform fixed point. |
| Invariants, bot playtests | Keep, as `invariants()`, a bot inside the sim, and metric goals in game.json. |
| Screenshots as the agent's eyes | Keep and make central. |
| Text-only source | Keep. |
| World-as-Code DSL | Cut. Agents already write JavaScript well; a new language has no training data. |
| Query language, causal "why", CoW world forks | Cut. A probe script and console logging suffice. |
| MCP/JSON-RPC server, WASM sandbox | Cut. Files and a CLI are already agent-native. |
| Swarm ownership, semantic merge, merge queue | Cut. A small game fits in one agent's context. |
| Ray tracing, virtualized geometry, splats, GPU fluids, motion matching | Cut. Stylized art with shadows and bloom gets most of the look. |
| Netcode, MMO, anti-cheat, consoles, sim farm | Cut until a game needs them. |
| Mobile | Kept small: an Android wrapper around the web build. |

## 3. Was Rust the wrong assumption?
For this goal, largely yes. Rust is not slow; it speeds up the part that was not the bottleneck.
- Frame time in a game like this is mostly GPU rendering, which the CPU language barely affects.
- Agents write JavaScript and three.js fluently, and a change builds in about no time. Rust adds compile time, WebAssembly glue and hand-carried JavaScript anyway.
- The JavaScript town here simulates a 72x72 map at about 28,800 ticks/s headless, some 2,800 times its live rate of 10/s. (The old wasm build reported about 86,900 ticks/s, but on a 10x10 map with different rules, so the two are not comparable.)

Rust pays off when the simulation itself is the limit: tens of thousands of agents, voxel or fluid solvers. Then write that one module in Rust/WASM behind the `sim` contract.

## 4. Design
**Principle: the engine is a short path from an idea to a picture you can judge.** Use libraries for hard things; write only what is specific to agents.

| Need | Choice |
|---|---|
| Rendering | three.js on WebGPU, WebGL2 fallback (ambient occlusion, bloom, tone mapping, soft shadows) |
| Surfaces | CC0 PBR texture sets (ambientCG), only the ones a game lists |
| Physics | Rapier, only in games that import it |
| Bundling | esbuild, one self-contained HTML per game |
| Models | bob scripts baked to GLB, repainted per variant through marker colours; Forge (parametric parts in code) for simple shapes |
| Sound | synthesized music and effects |
| Export | the HTML, wrapped in a WKWebView Mac app or a WebView Android package |
| Testing | Node runs sim.js with no renderer; headless Chrome takes screenshots over the DevTools protocol |

The one architectural rule: `sim.js` is pure and seeded, `view.js` only reads it. That gives headless testing, fast-forward and replay by seed with no extra machinery.

Engine, tools and both games were about 1,900 lines when first delivered, before the model scripts and export.

**Why bob, not Blender or downloaded packs.** The first art, stacked primitives, was rejected. bob gives bevels and extrusions from short text scripts an agent can write, with no GUI. Its models have no UVs or textures, so the engine adds them: UVs are projected along each face's main axis, and marker colours map to texture sets.

**Textures are an engine feature.** The sets a game lists are packed into three texture arrays (colour, normal, AO/roughness/metalness), so one material draws every surface and instancing stays cheap. Colour maps are re-centred so a palette colour remains the surface's average colour. It is young, so Forge stays as the fallback.

**Deliberately absent:** editor, scene format, ECS, plugin system, dev server, networking.

## 5. Implementation plan
| Step | Gate | State |
|---|---|---|
| Sim contract, shell, camera, sky, Forge, instancing, audio | template runs | done |
| CLI: new, test, build, shot, check | template passes check | done |
| Agent skill | `.claude/skills/kiln-game` | done |
| Stress demo: Tidewater, a self-building town | 3 seeds reach goals, screenshots reviewed, 60 fps on Apple M4 | done |
| Cold test: a fresh agent builds a game from one sentence with only the skill | Stormlight Bay (`games/rescue`), check passes, about 7 minutes; its doc gaps were added to the skill | done |
| Next, only when a game needs it | animated characters (GLB clips), navmesh, touch input, save/load, worker or WASM sim, level-of-detail | not started |

## 6. Known limits
- Screenshots and frame rate were measured on one machine (Apple M4, Chrome).
- Likeness to a real place comes from reference photos: `engine/kit.js` matches a camera to one photo so layout is traced from it. This works for architecture, not for sculpture or carving, and the matched view flatters the result.
- Forge suits buildings, props and vehicles. It is weak for organic characters; use imported models there.
- `check` cannot judge fun. A person still has to play.
- Only Tidewater uses bob models; Stormlight Bay and the template are still Forge shapes. In Tidewater, roads, rocks, the lighthouse, boats, clouds and birds are too.
- Android has not been run on a device or emulator. Touch controls for player-driven games are not built.
