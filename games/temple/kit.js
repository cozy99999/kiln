// This building's photo camera, plus the engine's shape builders.
import { photoCamera } from '../../engine/kit.js';

export { line, tube, sheet, panel, foliage } from '../../engine/kit.js';
export const CAM = { f: 1914, cx: 1105, horizon: 880, width: 2211, height: 1659, z: 35.4, y: 4.3 };
export const { P, M, shot: PHOTO } = photoCamera(CAM);
