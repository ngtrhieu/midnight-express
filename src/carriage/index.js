import { Kit } from '../geo/kit.js';
import { buildShell } from './shell.js';
import { buildSoft } from './soft.js';
import { buildLamps, LIGHTS } from './lamps.js';
import { buildProps, ANCHORS } from './props.js';

export const ATLAS = 2048;
/** Materials that are lit by the baked per-vertex light. Everything else glows, or is only a blocker. */
export const UNBAKED = new Set(['blocker', 'pane', 'bulb', 'starlight', 'globe', 'moonglobe']);

/** Builds the whole dining car: identical, vertex for vertex, wherever it runs. */
export function buildCarriage() {
  const k = new Kit();
  buildShell(k); buildSoft(k); buildLamps(k); buildProps(k);
  return { ...k.finish(ATLAS), lights: LIGHTS.map((l) => ({ ...l })), anchors: ANCHORS };
}
