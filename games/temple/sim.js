// A still scene: there is nothing to simulate.
export function createSim(seed) {
  const sim = { tick: 0, seed, events: [] };
  sim.step = () => { sim.tick++; };
  sim.metrics = () => ({});
  sim.invariants = () => [];
  sim.hash = () => String(sim.tick);
  return sim;
}
