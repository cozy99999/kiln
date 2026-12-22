import { runGame } from '../../engine/app.js';
import { createSim } from './sim.js';
import { createView } from './view.js';
import { bindInput } from './input.js';

let sim;
runGame({ title: 'Highcrest Run', createSim: (seed) => (sim = createSim(seed)), createView, simHz: 60, dayLength: 1500, startHour: 17.3 })
  .then(() => bindInput(sim));
