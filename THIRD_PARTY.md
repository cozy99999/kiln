# Third-party material

The [MIT License](LICENSE) covers Kiln's own code and art. It does not replace the licences of the material below.

## Libraries (installed by npm, bundled into built games)
| Library | Licence |
|---|---|
| [three.js](https://github.com/mrdoob/three.js) | MIT |
| [Rapier](https://github.com/dimforge/rapier.js) (`@dimforge/rapier3d-compat`) | Apache-2.0 |
| [esbuild](https://github.com/evanw/esbuild) (build tool only) | MIT |

## Textures, leaves and skies (`assets/library/`)
- PBR texture sets and leaf atlases from [ambientCG](https://ambientcg.com), CC0 1.0. The ids are in [`assets/library/manifest.json`](assets/library/manifest.json).
- Sky HDRIs from [Poly Haven](https://polyhaven.com), CC0 1.0. See [`assets/library/hdri/SOURCES.md`](assets/library/hdri/SOURCES.md).

## Models
- **Highcrest cars** (`car-hero.glb`, `car-rival.glb`): modified from "Car Concept" in the Khronos glTF Sample Assets, **© 2024 Darmstadt Graphics Group GmbH, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**. The credit must stay visible in the game. Changes are listed in [`games/highcrest/assets/SOURCES.md`](games/highcrest/assets/SOURCES.md).
- **Reedwind characters and props**: built from CC0 sources (Blender Studio Human Base Meshes, Quaternius Universal Animation Library, Poly Haven). See [`games/reedwind/assets/SOURCES.md`](games/reedwind/assets/SOURCES.md).

## Photos
`games/assetlab/comparison.png` shows three reference photos from Wikimedia Commons, resized, beside our models:

| Row | Photo | Author | Licence |
|---|---|---|---|
| Turret | [T-34-85 tank at the Imperial War Museum North](https://commons.wikimedia.org/wiki/File:T-34-85_tank_at_the_Imperial_War_Museum_North.jpg) | Dave Harwood | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| Hydrant | [Fire Hydrant Reference -9](https://commons.wikimedia.org/wiki/File:Fire_Hydrant_Reference_-9.jpg) | claralieu | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| Stump | [Baumstumpf](https://commons.wikimedia.org/wiki/File:Baumstumpf.JPG) | WikipediaMaster (assumed by Commons) | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |

Other reference photos were only looked at while modelling and are not included; the `SOURCES.md` files under `games/*/refs/` record where they came from.
