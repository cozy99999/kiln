import { runGame } from '../../engine/app.js';
import { createSim } from './sim.js';
import { createView } from './view.js';

runGame({ title: 'Tidewater — a town that builds itself', createSim, createView, simHz: 10, dayLength: 150, startHour: 8 });
