// Thin wrapper over Rapier (deterministic for the same build + same call order).
import RAPIER from '@dimforge/rapier3d-compat';

export async function createPhysics({ gravity = [0, -9.81, 0], hz = 60 } = {}) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: gravity[0], y: gravity[1], z: gravity[2] });
  world.timestep = 1 / hz;
  const body = (desc, collider, [x, y, z]) => {
    const b = world.createRigidBody(desc.setTranslation(x, y, z));
    world.createCollider(collider, b);
    return b;
  };
  return {
    RAPIER, world,
    step: () => world.step(),
    staticBox: (pos, [w, h, d]) => body(RAPIER.RigidBodyDesc.fixed(), RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2), pos),
    dynamicBox: (pos, [w, h, d], density = 1) => body(RAPIER.RigidBodyDesc.dynamic(), RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setDensity(density), pos),
    dynamicBall: (pos, r, density = 1) => body(RAPIER.RigidBodyDesc.dynamic(), RAPIER.ColliderDesc.ball(r).setDensity(density).setRestitution(0.4), pos),
  };
}
