// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 620 };

// The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate.
export const STEP = 1 / 60;
export const SUBSTEPS = 2;
export const ITERATIONS = 10;

export const GRAVITY = 980; // px / s^2 at gravity 1.0
export const DAMPING = 0.999;
export const MAX_PARTS = 220;

export const SNAP = 30; // px: a new part endpoint snaps onto a nearby joint
export const GRID = 10; // px: placement grid in build mode

export const PALETTE = {
  skyTop: '#7ec8f7',
  skyMid: '#a8d8f5',
  skyBot: '#e8f3d8',
  sun: '#ffd94d',
  cloud: '#ffffff',
  hillFar: '#9ccb8e',
  hillNear: '#7fb069',
  ground: '#8a6b4f',
  groundTop: '#69a84f',
  chasm: '#3d2b1f',
  wood: '#b07d4a',
  woodDark: '#8a5f36',
  woodLight: '#d9a066',
  plank: '#c98f4e',
  steel: '#7d8aa0',
  steelDark: '#55627a',
  steelLight: '#b8c4d6',
  rubber: '#2e2a26',
  rope: '#e8d9a8',
  spring: '#e5534b',
  egg: '#fff6dd',
  eggYolk: '#f2c94c',
  pin: '#e5534b',
  bolt: '#3d4451',
  spark: '#ffcf4d',
  dust: '#cbb98f',
  ghost: 'rgba(255,255,255,0.45)',
  panel: '#20242e',
  panelEdge: '#3a4152',
  text: '#eef1f5',
  muted: '#9aa3b2',
  accent: '#ffd94d',
  danger: '#e5534b',
  good: '#7ed957',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const TOOLS = ['beam', 'plank', 'ball', 'wheel', 'spring', 'rope', 'pin', 'grab', 'erase'];

export const TOOL_INFO = {
  beam: { name: 'Beam', cost: 2, hint: 'Drag to place a wooden beam. Ends snap onto joints.' },
  plank: { name: 'Plank', cost: 1, hint: 'Drag to place a light plank. Weaker than a beam.' },
  ball: { name: 'Steel Ball', cost: 3, hint: 'Click to drop a heavy bouncy steel ball.' },
  wheel: { name: 'Motor Wheel', cost: 4, hint: 'Click to place a wheel. It drives in Test mode.' },
  spring: { name: 'Spring', cost: 3, hint: 'Drag to place a bouncy spring between two points.' },
  rope: { name: 'Rope', cost: 1, hint: 'Drag to hang a rope. Ropes pull, never push.' },
  pin: { name: 'Pin', cost: 1, hint: 'Click a joint to pin it in place. Click again to unpin.' },
  grab: { name: 'Grab', cost: 0, hint: 'Drag parts around while the test runs.' },
  erase: { name: 'Eraser', cost: 0, hint: 'Click a part to remove it.' },
};

export const BEST_KEY = 'tumbleworks.best';
export const STARS_KEY = 'tumbleworks.stars';
