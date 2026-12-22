import { runGame } from '../../engine/app.js';
import { createSim } from './sim.js';
import { createView } from './view.js';

runGame({ title: 'Crate Tumble', createSim, createView, simHz: 60, dayLength: 120 });
