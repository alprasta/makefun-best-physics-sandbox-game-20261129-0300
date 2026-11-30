// The three challenges: goals beyond free play, each with a win condition the game can
// check on its own. The ground is built per challenge: a chasm to bridge, a drop zone
// to catch an egg in, or a tower to knock down.
import { FIELD } from './config.js';
import { createParticle, createRod, createSegment } from './physics.js';
import { clearParts, spawnCart, spawnEgg } from './parts.js';

export const CHALLENGES = {
  free: {
    id: 'free',
    name: 'Free Build',
    goal: 'Build anything. Test it, break it, rebuild it better.',
    hint: 'No goal, no timer — just the sandbox.',
  },
  bridge: {
    id: 'bridge',
    name: 'Bridge the Gap',
    goal: 'Bridge the chasm so the cart rolls across to the green flag.',
    hint: 'Beams snap at the joints. Triangulate: a triangle never sags.',
    par: 14,
  },
  egg: {
    id: 'egg',
    name: 'Catch the Egg',
    goal: 'Build a cradle under the egg, then drop it. The egg must not crack.',
    hint: 'Springs and ropes soften a fall. A flat floor does not.',
    par: 10,
  },
  tower: {
    id: 'tower',
    name: 'Tower Takedown',
    goal: 'Knock the tower down with 3 wrecking balls. Topple 70% of its blocks.',
    hint: 'Aim for the base. A tower falls fastest from its feet.',
    par: 3,
  },
};

/** Lay the ground (and the challenge furniture) for a challenge id. */
export function buildGround(physics, challengeId, random) {
  physics.segments.length = 0;
  const g = FIELD.groundY;
  const W = FIELD.width;
  if (challengeId === 'bridge') {
    // A chasm from x=560 to x=760; the cart starts left, the flag stands right.
    physics.addSegment(createSegment(0, g, 560, g, { friction: 0.7 }));
    physics.addSegment(createSegment(760, g, W, g, { friction: 0.7 }));
    physics.addSegment(createSegment(0, g + 140, 0, g, { kind: 'wall' }));
    physics.addSegment(createSegment(W, g + 140, W, g, { kind: 'wall' }));
    // The chasm's cliff faces, so a cart that falls in cannot drive out under the
    // far edge: without a bridge the pit is a dead end, not a shortcut.
    physics.addSegment(createSegment(560, g, 560, g + 130, { kind: 'wall', friction: 0.2 }));
    physics.addSegment(createSegment(760, g + 130, 760, g, { kind: 'wall', friction: 0.2 }));
    // Chasm floor, far below, so a failed cart is visibly lost.
    physics.addSegment(createSegment(560, g + 130, 760, g + 130, { friction: 0.7 }));
  } else {
    physics.addSegment(createSegment(0, g, W, g, { friction: 0.7 }));
    physics.addSegment(createSegment(0, g + 140, 0, g, { kind: 'wall' }));
    physics.addSegment(createSegment(W, g + 140, W, g, { kind: 'wall' }));
  }
  if (challengeId === 'egg') {
    // A nest ledge high on the left; the egg waits just past its edge, so when
    // it is dropped it falls free into the marked drop zone below.
    physics.addSegment(createSegment(90, 210, 150, 210, { friction: 0.7, kind: 'ledge' }));
    physics.addSegment(createSegment(90, 210, 90, 260, { kind: 'wall' }));
  }
  if (challengeId === 'tower') {
    // A platform on the right for the tower to stand on.
    physics.addSegment(createSegment(880, g - 90, 1220, g - 90, { friction: 0.7, kind: 'platform' }));
  }
  void random;
}

/** Build the tower of blocks for the takedown challenge. Returns its block particles. */
export function buildTower(state, random) {
  const physics = state.physics;
  const blocks = [];
  const g = FIELD.groundY - 90;
  const rows = 8;
  const cols = 4;
  const bw = 62;
  const bh = 26;
  const x0 = 920;
  for (let row = 0; row < rows; row += 1) {
    const y = g - bh / 2 - row * (bh + 2);
    const offset = row % 2 === 0 ? 0 : bw / 2;
    for (let col = 0; col < cols; col += 1) {
      const x = x0 + offset + col * (bw + 4);
      if (x + bw / 2 > 1210) continue;
      // The bottom row is bolted to the platform, so the tower stands until it is
      // hit — the rows above are free to topple.
      const pinned = row === 0;
      const a = physics.addParticle(createParticle(x, y, { r: 8, mass: 1, pinned }));
      const b = physics.addParticle(createParticle(x + bw, y, { r: 8, mass: 1, pinned }));
      const c = physics.addParticle(createParticle(x, y + bh, { r: 8, mass: 1 }));
      const d = physics.addParticle(createParticle(x + bw, y + bh, { r: 8, mass: 1 }));
      const rods = [
        physics.addConstraint(createRod(a, b, { stiff: 1, breakStrain: 0.035, material: 'plank' })),
        physics.addConstraint(createRod(c, d, { stiff: 1, breakStrain: 0.035, material: 'plank' })),
        physics.addConstraint(createRod(a, c, { stiff: 1, breakStrain: 0.035, material: 'plank' })),
        physics.addConstraint(createRod(b, d, { stiff: 1, breakStrain: 0.035, material: 'plank' })),
        physics.addConstraint(createRod(a, d, { stiff: 1, breakStrain: 0.035, material: 'plank' })),
        physics.addConstraint(createRod(b, c, { stiff: 1, breakStrain: 0.035, material: 'plank' })),
      ];
      const part = { id: rods[0].id, kind: 'block', a, b, rod: rods[0], rods, cost: 0, towerBlock: true };
      state.parts.push(part);
      blocks.push({ part, cx: x + bw / 2, topY: y, stood: true });
    }
  }
  return blocks;
}

/** Start a challenge: reset the world, lay its ground, spawn what it needs. */
export function startChallenge(state, challengeId, random) {
  clearParts(state);
  state.challengeId = challengeId;
  state.challenge = CHALLENGES[challengeId];
  state.challengeState = 'idle';
  state.challengeTimer = 0;
  state.towerBlocks = null;
  buildGround(state.physics, challengeId, random);
  if (challengeId === 'tower') {
    state.towerBlocks = buildTower(state, random);
    state.wreckingBallsLeft = 3;
  }
  if (challengeId === 'egg') {
    spawnEgg(state, 172, 180);
    state.egg.part.a.pinned = true;
    state.egg.part.a.invMass = 0;
  }
  state.message = state.challenge.goal;
  state.messageTimer = 5;
  return state.challenge;
}

/** The cart rolls; the egg drops; the tower is counted. Called once a second in Test. */
export function updateChallenge(state, dt) {
  const c = state.challenge;
  if (!c || state.challengeState === 'won' || state.challengeState === 'lost') return;
  if (c.id === 'bridge' && state.challengeState === 'running' && state.cart) {
    state.challengeTimer += dt;
    const front = Math.max(state.cart.wheels[0].x, state.cart.wheels[1].x);
    if (front > 1000) {
      state.challengeState = 'won';
      state.score += 100 + Math.max(0, 50 - state.partsPlaced);
      state.message = `Bridge crossed in ${state.challengeTimer.toFixed(1)}s — ${state.partsPlaced} parts used!`;
      state.messageTimer = 6;
      // The cart stops celebrating: cut its motors so it does not drive off-screen.
      for (const w of state.cart.wheels) w.motor = false;
    } else if (state.challengeTimer > 14 || state.cart.wheels[0].y > FIELD.groundY + 100) {
      state.challengeState = 'lost';
      state.message = 'The cart fell into the chasm. Strengthen the bridge and try again.';
      state.messageTimer = 6;
    }
  }
  if (c.id === 'egg' && state.challengeState === 'running' && state.egg) {
    state.challengeTimer += dt;
    const egg = state.egg.egg;
    // At rest when one substep barely moves it. Whether it cracked is decided by
    // the landing itself (see stepWorld in main.js: a hard hit on the ground or a
    // ledge cracks it; a cradle of parts catches it soft).
    const speed = Math.hypot(egg.x - egg.ox, egg.y - egg.oy);
    if (speed < 0.15 && state.challengeTimer > 0.5) {
      if (state.egg.cracked) {
        state.challengeState = 'lost';
        state.message = 'Crack! The egg hit too hard. Cushion the landing.';
      } else {
        state.challengeState = 'won';
        state.score += 100;
        state.message = 'Egg caught safe and sound! A soft landing wins.';
      }
      state.messageTimer = 6;
    } else if (state.challengeTimer > 12) {
      state.challengeState = 'lost';
      state.message = 'The egg never landed. Build a cradle under it first.';
      state.messageTimer = 6;
    }
  }
  if (c.id === 'tower' && state.towerBlocks) {
    // A block is toppled when it has turned over or been shoved well clear of
    // where it started — lying on its side on the platform counts as down. The
    // bolted bottom row can never fall, so it is not counted either way.
    const free = state.towerBlocks.filter((b) => !b.part.a.pinned);
    let fallen = 0;
    for (const b of free) {
      const midX = (b.part.a.x + b.part.b.x) / 2;
      const midY = (b.part.a.y + b.part.b.y) / 2;
      const moved = Math.hypot(midX - b.cx, midY - b.topY - 13);
      const angle = Math.abs(Math.atan2(b.part.b.y - b.part.a.y, b.part.b.x - b.part.a.x));
      if (moved > 50 || angle > 0.5 || midY > FIELD.groundY - 60 || midX < 860 || midX > 1240) fallen += 1;
    }
    const ratio = free.length ? fallen / free.length : 0;
    if (ratio >= 0.7 && state.challengeState !== 'won') {
      state.challengeState = 'won';
      state.score += 100;
      state.message = `Tower down! ${fallen} of ${free.length} blocks toppled.`;
      state.messageTimer = 6;
    }
  }
}

/** Begin the run phase of the current challenge (cart rolls, egg drops). */
export function runChallenge(state) {
  if (!state.challenge || state.challenge.id === 'free') return false;
  if (state.challengeState === 'running') return false;
  if (state.challenge.id === 'bridge') {
    if (state.cart) return false;
    spawnCart(state, 180, FIELD.groundY - 22);
    state.challengeState = 'running';
    state.challengeTimer = 0;
    state.message = 'Cart rolling! Hold the bridge…';
    state.messageTimer = 4;
    return true;
  }
  if (state.challenge.id === 'egg') {
    if (!state.egg) return false;
    state.egg.part.a.pinned = false;
    state.egg.part.a.invMass = 1 / 1.2;
    state.egg.part.a.ox = state.egg.part.a.x;
    state.egg.part.a.oy = state.egg.part.a.y;
    state.egg.maxImpact = 0;
    state.egg.prevSpeed = 0;
    state.egg.cracked = false;
    state.egg.part.cracked = false;
    state.challengeState = 'running';
    state.challengeTimer = 0;
    state.message = 'Egg dropped!';
    state.messageTimer = 3;
    return true;
  }
  if (state.challenge.id === 'tower') {
    state.challengeState = 'running';
    state.message = 'Swing a wrecking ball into the tower!';
    state.messageTimer = 4;
    return true;
  }
  return false;
}
