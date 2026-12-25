# Highcrest car models

`car-hero.glb` and `car-rival.glb` are modified from "Car Concept" (glTF Sample Assets, Khronos Group repository).

- Source: https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb
- Credit (must be shown in the game): © 2024, Darmstadt Graphics Group GmbH. Creative Commons Attribution 4.0 International
- Licence: https://creativecommons.org/licenses/by/4.0/legalcode
- Based on Unity Fan's CC0 "Free Concept Car 004".
- The Khronos and 3D Commerce logos are not covered by that licence, so they were removed.
- Changes: logos removed (tyres, steering wheel, plate), new plate image, meshes joined and simplified, textures recompressed.

Rebuild: `Blender -b --python-exit-code 1 -P src/process.py -- CarConcept.glb out.glb src/plate.png hero|rival`
