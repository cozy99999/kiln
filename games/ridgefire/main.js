import { runGame } from '../../engine/app.js';
import { createSim } from './sim.js';
import { createView } from './view.js';

runGame({ title: 'Ridgefire', createSim, createView, simHz: 60, dayLength: 600, speedControls: false, newWorld: false });
