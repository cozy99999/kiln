// Still life: nothing moves.
export function createSim() {
  const sim = { tick: 0, events: [] };
  sim.step = () => { sim.tick++; };
  sim.metrics = () => ({});
  sim.invariants = () => [];
  sim.hash = () => sim.tick;
  return sim;
}
