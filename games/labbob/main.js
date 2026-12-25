import { runGame } from '../../engine/app.js';
import { createSim } from './sim.js';
import { createView } from './view.js';

runGame({ title: 'Asset lab', createSim, createView, simHz: 60, dayLength: 120 });
