# lab_bob notes (arm "bob": all geometry from bob-metal .pipe scripts)

## Passes: three differences found, and the fix
### Turret
1. Paint near-black and glossy (metal texture); shape a smooth flat saucer; numbers garbled and overlapped by the handrail, slits faint. -> new material, new section profile, custom digit polygons, rails raised.
2. Paint still nearly black (concrete texture darkens it); bustle not distinct and too low on the ring; mantlet blocky. -> flat paint, new profile, turret lifted 0.12 m on a neck, rounder mantlet and bigger collar.
3. Paint very dark in shade; cupola slits invisible and rails a thin dark line; ring stand almost black. -> lighter paint, black slits, thicker rails, lighter rust.

### Hydrant
1. Orange instead of lemon yellow, bonnet nearly black, chains dark; paint chips read as holes; round dome instead of conical ribbed bonnet, nozzles too short. -> new colours, conical ribbed bonnet, red top flange, nozzles out.
2. Yellow still mustard and red maroon; bonnet too wide and heavy; chips read as black dots and lettering illegible. -> brighter colours, bonnet scaled 0.86, fewer chips, bigger lettering.
3. Thick double flange instead of one thin one; chips floating beside the narrowed bonnet; lettering faint. -> single flange, chips removed, lettering as its own darker part.

### Stump
1. Cut face looked like a target; bark near-black and glossy; tentacle roots, brick-like litter, moss hardly visible. -> new rings, textured bark, reshaped roots, smaller litter.
2. Roots read as pale tan crab legs; face orange with heavy regular cracks; litter and moss dark. -> greyer bark, thicker shorter roots, paler face, lighter litter and moss.
3. Face too saturated and cracks black and heavy; bark too dark with pointed root tips; litter and moss weak. -> grey weathered face, thinner cracks, lighter bark, blunter tips.

One extra render after pass 3 corrected overshoot from the pass 3 edits (hydrant lettering turned dark brown, moss neon, bark too bright). Colour values only.

## Errors and failed builds
- The bob-metal path given in the task does not exist (exit 127). Used /Users/max21226/AI/ClaudePro/bob-eval/bob/target/bob-metal.
- `node tools/kiln.mjs bob|shot lab_bob` fails: "game name must be lowercase letters, digits, dashes: lab_bob". Called bob-metal directly and rendered with patched copies of the tools in the session scratchpad (tools/ not edited).
- A mkdir for the scratch tool folder failed because the wrong variable was used; reran with the right one.
- First turret build: "mat: argument 'part' must be a mesh". Applied `| mat(...)` part by part.
- Material name "metal" rendered the paint black. Used a plain name.

## What the tool made easy
Lofts through 3D sections (turret casting, roots), per-part watertight/volume/bbox report, fast builds, list comprehensions for bolts, chain links, rings and litter.

## What it made hard
mat() is an op only; no list slices or enumerate; flat colours in shaded faces need a lot of lifting; textured materials darken and add contrast; text3d is a blocky pixel font.
