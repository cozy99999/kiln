import { runGame } from '../../engine/app.js';
import { createSim } from './sim.js';
import { createView } from './view.js';

runGame({ title: 'Highcrest Run', createSim, createView, simHz: 60, dayLength: 1e9, startHour: 19.2, speedControls: false, newWorld: false, aa: 'smaa', chrome: 'quiet', wet: {} });
