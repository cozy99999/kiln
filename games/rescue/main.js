import { runGame } from '../../engine/app.js';
import { createSim, HZ } from './sim.js';
import { createView } from './view.js';

runGame({ title: 'Stormlight Bay', createSim, createView, simHz: HZ, dayLength: 240, startHour: 16 });
