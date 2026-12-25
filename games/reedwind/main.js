import { runGame } from '../../engine/app.js';
import { createSim } from './sim.js';
import { createView } from './view.js';

runGame({ title: 'Reedwind', createSim, createView, simHz: 60, dayLength: 2400, startHour: 17, speedControls: false, newWorld: false, aa: 'smaa', chrome: 'quiet' });
