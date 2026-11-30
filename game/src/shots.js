// The screenshot scenes behind ?shot=build|collapse|launch|bridge. Each one builds a
// real structure with the same placement calls the player uses, then runs the real
// simulation forward a fixed number of steps, so the frame is what a short game really
// looks like — and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { placeSpan, placeSpring, placeRound, placeRope, spawnCart, spawnWreckingBall, findJoint } from './parts.js';
import { startChallenge } from './challenges.js';

/** Bolt a joint down in place (the staged scenes nail their ramps and bridges down). */
function pinJointAt(state, x, y) {
  const p = findJoint(state, x, y);
  if (p) {
    p.pinned = true;
    p.invMass = 0;
  }
}
import { SCREEN_BUILD, SCREEN_TEST } from './render.js';

function runSteps(state, seconds) {
  const events = { breaks: 0, hits: 0 };
  for (let i = 0; i < seconds / STEP; i += 1) {
    const ev = state.physics.step();
    events.breaks += ev.breaks.length;
    events.hits += ev.hits.length;
    for (const b of ev.breaks) {
      state.effects.push({ type: 'spark', x: b.x, y: b.y, life: 0.4, max: 0.4 });
    }
  }
  return events;
}

/** A crane, a half-built tower and a swinging ball: the build toolbar's home scene. */
function stageBuild(state, random) {
  startChallenge(state, 'free', random);
  // A crane: two legs, a jib, a hanging rope with a steel ball.
  placeSpan(state, 'beam', 180, FIELD.groundY, 180, 380);
  placeSpan(state, 'beam', 260, FIELD.groundY, 260, 380);
  placeSpan(state, 'beam', 180, 380, 260, 380);
  placeSpan(state, 'beam', 260, 380, 460, 340);
  placeSpan(state, 'beam', 180, 380, 260, 460);
  placeSpan(state, 'beam', 260, 460, 180, FIELD.groundY);
  placeRope(state, 440, 344, 440, 470, random);
  placeRound(state, 'ball', 440, 490);
  // A half-built tower with a spring brace and a wheel at its foot.
  placeSpan(state, 'beam', 700, FIELD.groundY, 700, 470);
  placeSpan(state, 'beam', 800, FIELD.groundY, 800, 470);
  placeSpan(state, 'beam', 700, 470, 800, 470);
  placeSpan(state, 'beam', 700, FIELD.groundY, 800, 470);
  placeSpan(state, 'plank', 700, 540, 800, 540);
  placeSpring(state, 700, 470, 800, FIELD.groundY);
  placeRound(state, 'wheel', 860, FIELD.groundY - 20);
  placeRound(state, 'ball', 950, FIELD.groundY - 16);
  state.message = 'Drag a beam to build. Press T or ▶ Test to run the physics.';
  state.messageTimer = 99;
  state.score = 0;
  return { screen: SCREEN_BUILD, best: 0 };
}

/** A tall tower mid-collapse under a wrecking ball. */
function stageCollapse(state, random) {
  startChallenge(state, 'tower', random);
  // Strengthen the tower's base with a few player beams, then swing the wrecker in.
  placeSpan(state, 'beam', 900, FIELD.groundY - 90, 1000, FIELD.groundY - 90);
  placeSpan(state, 'beam', 900, FIELD.groundY - 90, 950, FIELD.groundY - 200);
  const wrecker = spawnWreckingBall(state, 700, 40, 340);
  // Let it swing in and smash: ~1.8 s catches the ball mid-swing, tower mid-buckle.
  const ev = runSteps(state, 1.8);
  state.breaks = ev.breaks;
  state.message = 'Tower Takedown — the wrecking ball is in!';
  state.messageTimer = 99;
  state.challengeState = 'running';
  void wrecker;
  return { screen: SCREEN_TEST, best: 0 };
}

/** A motor-wheeled vehicle mid-flight off a cliff track, dust and all. */
function stageLaunch(state, random) {
  startChallenge(state, 'free', random);
  // An elevated track ending in mid-air: the cart drives off the end and flies.
  placeSpan(state, 'beam', 80, 470, 460, 470);
  placeSpan(state, 'beam', 80, 470, 80, FIELD.groundY);
  placeSpan(state, 'beam', 260, 470, 260, FIELD.groundY);
  placeSpan(state, 'beam', 460, 470, 460, FIELD.groundY);
  placeSpan(state, 'beam', 80, FIELD.groundY, 260, FIELD.groundY);
  pinJointAt(state, 80, FIELD.groundY);
  pinJointAt(state, 260, FIELD.groundY);
  pinJointAt(state, 460, FIELD.groundY);
  // Vehicle: chassis beam, two motor wheels, a spring suspension and a flag mast.
  const cart = spawnCart(state, 120, 470 - 22);
  placeSpring(state, 120, 470 - 44, 184, 470 - 44);
  placeRound(state, 'ball', 700, FIELD.groundY - 16);
  placeRound(state, 'ball', 800, FIELD.groundY - 16);
  // Drive off the end and freeze it mid-flight: 2.15 s of real driving.
  const ev = runSteps(state, 2.15);
  state.breaks = ev.breaks;
  state.message = 'Launch test — motor wheels engaged!';
  state.messageTimer = 99;
  void cart;
  return { screen: SCREEN_TEST, best: 0 };
}

/** The bridge challenge: a cart mid-crossing on a sagging triangulated bridge. */
function stageBridge(state, random) {
  startChallenge(state, 'bridge', random);
  // A bridge across the chasm, built the way a player would: a deck on top and a
  // V-truss hanging underneath it, so the truss never blocks the cart's wheels.
  placeSpan(state, 'beam', 540, FIELD.groundY, 780, FIELD.groundY);
  placeSpan(state, 'beam', 540, FIELD.groundY, 660, FIELD.groundY + 70);
  placeSpan(state, 'beam', 780, FIELD.groundY, 660, FIELD.groundY + 70);
  placeSpan(state, 'beam', 600, FIELD.groundY, 660, FIELD.groundY + 70);
  placeSpan(state, 'beam', 720, FIELD.groundY, 660, FIELD.groundY + 70);
  pinJointAt(state, 540, FIELD.groundY);
  pinJointAt(state, 780, FIELD.groundY);
  // Roll the cart onto the bridge and freeze it mid-span, bridge sagging.
  spawnCart(state, 420, FIELD.groundY - 22);
  state.challengeState = 'running';
  const ev = runSteps(state, 1.0);
  state.breaks = ev.breaks;
  state.score = 40;
  state.message = 'Bridge the Gap — the cart is crossing!';
  state.messageTimer = 99;
  return { screen: SCREEN_TEST, best: 0 };
}

/**
 * Set `state` to the named scene and return the screen to draw over it.
 * Any other name stages the build scene.
 */
export function stageShot(name, state, seed) {
  const random = createRandom(seed);
  if (name === 'collapse') return stageCollapse(state, random);
  if (name === 'launch') return stageLaunch(state, random);
  if (name === 'bridge') return stageBridge(state, random);
  return stageBuild(state, random);
}
