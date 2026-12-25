# bob vs current practice: asset experiment (2026-12-23)

Same references, stage, cameras and three build/compare passes per asset; one fresh agent per arm. Arms: ../labforge (JavaScript/three.js), ../labbob (bob-metal 1.0.3), ../labbob2 (bob-metal 1.2.1, built from tag v1.2.1; upstream calls the Metal build experimental). Picture: comparison.png. Stage and brief: REFERENCE.md.

## Final scores (three builds judged together)
Two fresh blind judges, X/Y/Z shuffled per asset, out of 40, mean (judge 1, judge 2). stump_side views excluded because they showed the other assets.

| | JavaScript | bob 1.0.3 | bob 1.2.1 |
|---|---|---|---|
| Turret | 28.5 (28, 29) | 20.5 (18, 23) | 22 (22, 22) |
| Hydrant | 31.5 (31, 32) | 15 (15, 15) | 25.5 (25, 26) |
| Stump | 31 (30, 32) | 16.5 (15, 18) | 21 (21, 21) |

Both judges ranked JavaScript first on all three assets. bob 1.2.1 beat 1.0.3 in five of six scores.

## Effort

| | JavaScript | bob 1.0.3 | bob 1.2.1 |
|---|---|---|---|
| Agent time | 23 min | 19 min | 19 min |
| Agent tokens | 67k | 63k | 51k |
| Tool uses | 214 | 368 | 277 |
| Asset source, characters (about) | 44k | 19k | 26k |
| Triangles, turret / hydrant / stump | 0.71M / 0.63M / 1.17M | 0.17M / 0.16M / 0.26M | 0.26M / 0.33M / 0.46M |

## Earlier two-way round (JavaScript vs bob 1.0.3, other judges)
turret 27 vs 18.5, hydrant 31 vs 15.5, stump 30.5 vs 15.

## Known defect in the JavaScript build
The turret's rear-view shadow has a hole in it (open or one-sided shell, cause not investigated).

## Limits
One run per arm; same model builds and judges; the model knows three.js far better than bob; neither bob arm used image textures (1.2.1's map generator needs numpy, not installed), while the JavaScript arm used canvas textures and normal maps.
