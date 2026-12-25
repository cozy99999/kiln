# labbob2 — arm "bob" (bob 1.2.1)

Three passes per asset. Final shot: no errors, 60 fps; eval WT=ok on all parts (turret 31, hydrant 23, stump 14).
Frame triangles: turret 255k, hydrant 330k, stump 463k (side view about 608k in the previous shot).

## Passes (three biggest differences, then fixed)

### Turret
1. Colour almost black (colour converted twice on load); blocky pixel numbers; saucer-like shape, small mantlet.
2. Pillow-like, bulbous belly; mantlet/shroud too small, barrel had a step ring and knob; details toy-like, number too big.
3. Loaf body with bulging vertical sides and blunt front (real slopes inward, converging cheeks); gun/mantlet lacked the thick armoured sleeve and long taper, muzzle looked bronze; cupola and roof fittings small.
Still differs: rounded/loaf-like, lumpy mantlet, cheeks do not converge as flat cast faces, little wear.

### Hydrant
1. Wide hemisphere bonnet with wire ribs and heavy double flange; too squat; weak front cap and nuts; sparse chains, orange-ish yellow.
2. Front chain knotted, cap rings were big thin hoops; bonnet fluting too subtle; paint chips read as holes, mustard yellow.
3. Chains crossed at front centre; chain wire too heavy; yellow pale/mustard.
Still differs: bonnet has thin rib tubes where the real one has arched panels; lettering small and partly hidden, none on the barrel; a few chips still read as black dots; very little paint wear; yellow still flat.

### Stump
1. Thin spiky curled tentacle roots; coarse jagged brown bark; bold orange rings, sparse orange litter.
2. Roots ended in curled hooks; bark dark, smooth, plasticky; litter was uniform hexagon confetti.
3. Claw-like root tips; bark warm tan and smooth (real is cool pale grey, ridged); litter was evenly spread diamonds on bare flat ground.
Still differs: roots still pointed, smooth and too regular, not intertwined; cut face flat and clean; leaves are still visible diamonds; soil patch has a hard polygon edge; moss is separate blobs.

## Errors and failed builds
- First build ENOENT: the .pipe path is relative to kiln/ -> pass games/labbob2/assets/src/<f>.pipe.
- hydrant.pipe "line 13 col 42: expected ']', found ':'": no list slices -> a J() join helper.
- make_textures.py cannot run: numpy is not installed (no installs).
- Near-black colours: bob writes linear baseColorFactor and the first loader converted again -> fixed in subjects.js.
- Stump roots rose above the cut face -> lowered.
- text3d is a blocky bitmap font -> extrude2d outlines.
- Two of my own tooling slips: a script that did not parse (nothing ran) and a no-op edit.

## Easy
- loft, spline, tube and radial did most of the work: barrel flutes, bolts, chains, roots.
- --strict builds and `bob-metal eval` part reports make broken geometry easy to catch; builds are quick.

## Hard
- GLBs carry no UVs or images: only base colour, plus engine textures picked by material name.
- Cast armour, weathering, chipped paint and lettering have no direct tool; wear had to be separate little solids.
- No list slices or enumerate. Booleans can facet round shapes (needs smooth()).
