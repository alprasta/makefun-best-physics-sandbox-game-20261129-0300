// Parts are what the player builds with. A part is one or two particles joined by a rod,
// a spring or a rope, plus the look that part carries. Parts share particles when their
// endpoints land on the same joint, which is how a tower becomes one structure.
import { FIELD, GRID, MAX_PARTS, SNAP, STEP } from './config.js';
import { createConstraintKey } from './util.js';
import { createParticle, createRod, createSpring } from './physics.js';

export function createWorldState(physics) {
  return {
    physics,
    parts: [],
    effects: [],
    score: 0,
    partsPlaced: 0,
    breaks: 0,
    challengeId: null,
    challenge: null,
    challengeState: 'idle', // idle | running | won | lost
    challengeTimer: 0,
    cart: null,
    egg: null,
    wreckingBallsLeft: 0,
    message: '',
    messageTimer: 0,
  };
}

/** The nearest joint to (x, y) within SNAP, else null. */
export function findJoint(state, x, y) {
  let best = null;
  let bestD = SNAP;
  for (const p of state.physics.particles) {
    if (p.kind === 'ball' || p.kind === 'wheel') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function snapPoint(x, y) {
  return { x: Math.round(x / GRID) * GRID, y: Math.round(y / GRID) * GRID };
}

function registerPart(state, part) {
  state.parts.push(part);
  state.partsPlaced += 1;
  return part;
}

/** A beam or plank dragged from (x1, y1) to (x2, y2); endpoints snap onto nearby joints. */
export function placeSpan(state, kind, x1, y1, x2, y2) {
  if (state.parts.length >= MAX_PARTS) return null;
  const physics = state.physics;
  const a = snapPoint(x1, y1);
  const b = snapPoint(x2, y2);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 24) return null;
  const pa = findJoint(state, a.x, a.y) ?? physics.addParticle(createParticle(a.x, a.y, { r: 5 }));
  const pb = findJoint(state, b.x, b.y) ?? physics.addParticle(createParticle(b.x, b.y, { r: 5 }));
  if (pa === pb) return null;
  const isBeam = kind === 'beam';
  const rod = physics.addConstraint(createRod(pa, pb, {
    stiff: 1,
    breakStrain: isBeam ? 0.09 : 0.055,
    material: kind,
  }));
  const part = { id: rod.id, kind, a: pa, b: pb, rod, cost: isBeam ? 2 : 1 };
  return registerPart(state, part);
}

/** A spring dragged between two points; it stretches and bounces back. */
export function placeSpring(state, x1, y1, x2, y2) {
  if (state.parts.length >= MAX_PARTS) return null;
  const physics = state.physics;
  const a = snapPoint(x1, y1);
  const b = snapPoint(x2, y2);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 30) return null;
  const pa = findJoint(state, a.x, a.y) ?? physics.addParticle(createParticle(a.x, a.y, { r: 5 }));
  const pb = findJoint(state, b.x, b.y) ?? physics.addParticle(createParticle(b.x, b.y, { r: 5 }));
  if (pa === pb) return null;
  const spring = physics.addConstraint(createSpring(pa, pb, { stiff: 0.16, breakStrain: 0.9 }));
  const part = { id: spring.id, kind: 'spring', a: pa, b: pb, rod: spring, cost: 3 };
  return registerPart(state, part);
}

/** A rope dragged between two points; it hangs in segments and only ever pulls. */
export function placeRope(state, x1, y1, x2, y2, random) {
  if (state.parts.length >= MAX_PARTS) return null;
  const physics = state.physics;
  const a = snapPoint(x1, y1);
  const b = snapPoint(x2, y2);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 30) return null;
  const pa = findJoint(state, a.x, a.y) ?? physics.addParticle(createParticle(a.x, a.y, { r: 4 }));
  const pb = findJoint(state, b.x, b.y) ?? physics.addParticle(createParticle(b.x, b.y, { r: 4 }));
  if (pa === pb) return null;
  const segs = Math.max(2, Math.round(len / 26));
  let prev = pa;
  const rods = [];
  for (let i = 1; i < segs; i += 1) {
    const t = i / segs;
    const p = physics.addParticle(createParticle(
      a.x + (b.x - a.x) * t + (random ? random.range(-2, 2) : 0),
      a.y + (b.y - a.y) * t + 6,
      { r: 3, mass: 0.4 },
    ));
    rods.push(physics.addConstraint(createRod(prev, p, { stiff: 1, breakStrain: 0.25, material: 'rope' })));
    prev = p;
  }
  rods.push(physics.addConstraint(createRod(prev, pb, { stiff: 1, breakStrain: 0.25, material: 'rope' })));
  const part = { id: rods[0].id, kind: 'rope', a: pa, b: pb, rods, cost: 1 };
  return registerPart(state, part);
}

/** A steel ball or a motor wheel clicked into place. */
export function placeRound(state, kind, x, y) {
  if (state.parts.length >= MAX_PARTS) return null;
  const physics = state.physics;
  const p = snapPoint(x, y);
  const isWheel = kind === 'wheel';
  const ball = physics.addParticle(createParticle(p.x, p.y, {
    r: isWheel ? 20 : 16,
    mass: isWheel ? 2.2 : 3,
    kind,
    restitution: isWheel ? 0.25 : 0.55,
    friction: isWheel ? 0.9 : 0.3,
    motor: isWheel,
  }));
  const part = { id: ball.id, kind, a: ball, b: ball, ball, cost: isWheel ? 4 : 3 };
  return registerPart(state, part);
}

/** Pin (or unpin) the joint nearest (x, y). Returns true when a joint changed. */
export function togglePin(state, x, y) {
  const p = findJoint(state, x, y);
  if (!p) return false;
  p.pinned = !p.pinned;
  p.invMass = p.pinned ? 0 : 1;
  if (!p.pinned) {
    p.ox = p.x;
    p.oy = p.y;
  }
  return true;
}

/** Remove the part whose body or rod is nearest (x, y). */
export function eraseAt(state, x, y) {
  let best = null;
  let bestD = 26;
  for (const part of state.parts) {
    const d = part.kind === 'ball' || part.kind === 'wheel'
      ? Math.hypot(part.a.x - x, part.a.y - y) - part.a.r
      : distanceToSegment(x, y, part.a.x, part.a.y, part.b.x, part.b.y);
    if (d < bestD) {
      bestD = d;
      best = part;
    }
  }
  if (!best) return false;
  removePart(state, best);
  return true;
}

export function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

export function removePart(state, part) {
  const physics = state.physics;
  const rods = part.rods ?? (part.rod ? [part.rod] : []);
  for (const rod of rods) physics.removeConstraint(rod);
  const keep = new Set();
  for (const other of state.parts) {
    if (other === part) continue;
    const os = other.rods ?? (other.rod ? [other.rod] : []);
    for (const rod of os) {
      keep.add(rod.a);
      keep.add(rod.b);
    }
    if (other.ball) keep.add(other.ball);
  }
  const own = new Set();
  for (const rod of rods) {
    own.add(rod.a);
    own.add(rod.b);
  }
  if (part.ball) own.add(part.ball);
  for (const p of own) {
    if (!keep.has(p) && p.kind !== 'ball' && p.kind !== 'wheel') physics.removeParticle(p);
  }
  if (part.ball) physics.removeParticle(part.ball);
  const i = state.parts.indexOf(part);
  if (i !== -1) state.parts.splice(i, 1);
  if (state.cart && state.cart.parts.includes(part)) state.cart = null;
  if (state.egg && state.egg.part === part) state.egg = null;
}

/** Clear every player part, keeping the ground and the challenge furniture. */
export function clearParts(state) {
  for (const part of [...state.parts]) removePart(state, part);
  state.partsPlaced = 0;
  state.challengeState = 'idle';
  state.challengeTimer = 0;
  state.cart = null;
  state.egg = null;
}

/** A two-wheel cart with a beam chassis, for the bridge challenge. */
export function spawnCart(state, x, y) {
  const physics = state.physics;
  const w1 = physics.addParticle(createParticle(x, y, { r: 20, mass: 2.2, kind: 'wheel', restitution: 0.25, friction: 0.9, motor: true }));
  const w2 = physics.addParticle(createParticle(x + 64, y, { r: 20, mass: 2.2, kind: 'wheel', restitution: 0.25, friction: 0.9, motor: true }));
  const rod = physics.addConstraint(createRod(w1, w2, { stiff: 1, breakStrain: 0.2, material: 'beam' }));
  const seat = physics.addParticle(createParticle(x + 32, y - 26, { r: 5, mass: 0.5 }));
  const r1 = physics.addConstraint(createRod(w1, seat, { stiff: 1, breakStrain: 0.2, material: 'beam' }));
  const r2 = physics.addConstraint(createRod(w2, seat, { stiff: 1, breakStrain: 0.2, material: 'beam' }));
  const part = { id: rod.id, kind: 'cart', a: w1, b: w2, rod, rods: [rod, r1, r2], cost: 0 };
  state.parts.push(part);
  state.cart = { part, wheels: [w1, w2], seat, startX: x };
  return state.cart;
}

/** The fragile egg for the egg-drop challenge. */
export function spawnEgg(state, x, y) {
  const physics = state.physics;
  const egg = physics.addParticle(createParticle(x, y, { r: 13, mass: 1.2, kind: 'egg', restitution: 0.1, friction: 0.6 }));
  const part = { id: egg.id, kind: 'egg', a: egg, b: egg, ball: egg, cost: 0, cracked: false };
  state.parts.push(part);
  state.egg = { part, egg, cracked: false, maxImpact: 0 };
  return state.egg;
}

/** A wrecking ball on a rope from a crane point, swung by the player. */
export function spawnWreckingBall(state, x, y, length = 150) {
  const physics = state.physics;
  const anchor = physics.addParticle(createParticle(x, y, { r: 4, pinned: true }));
  const ball = physics.addParticle(createParticle(x, y + length, { r: 26, mass: 9, kind: 'ball', restitution: 0.3, friction: 0.4 }));
  const segs = 5;
  let prev = anchor;
  const rods = [];
  for (let i = 1; i <= segs; i += 1) {
    const p = i === segs ? ball : physics.addParticle(createParticle(x, y + (length * i) / segs, { r: 3, mass: 0.3 }));
    rods.push(physics.addConstraint(createRod(prev, p, { stiff: 1, breakStrain: 0.4, material: 'rope' })));
    prev = p;
  }
  // Give it a hard shove toward the scene so it swings in on its own.
  ball.ox = ball.x - 460 * STEP;
  const part = { id: ball.id, kind: 'wrecker', a: anchor, b: ball, rods, cost: 0 };
  state.parts.push(part);
  return part;
}

export function keyFor(a, b) {
  return createConstraintKey(a.id, b.id);
}

export { FIELD };
