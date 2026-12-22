import { runGame } from '../../engine/app.js';
import { createSim } from './sim.js';
import { createView } from './view.js';

runGame({ title: 'Chapel on the Hill', createSim, createView, simHz: 10, startHour: 11, dayLength: 100000 });
