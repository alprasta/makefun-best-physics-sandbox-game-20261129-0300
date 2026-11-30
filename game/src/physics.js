// A small verlet particle engine: points, distance rods, springs and static segments.
// Structures are particles joined by rods; a rod snaps when its strain passes its limit,
// which is what makes towers buckle, bridges sag and collapse read as collapse.
// Deterministic: fixed steps, no Date, no Math.random inside the step.
import { DAMPING, GRAVITY, ITERATIONS, STEP, SUBSTEPS } from './config.js';

let nextParticleId = 1;
let nextConstraintId = 1;

export function createParticle(x, y, opts = {}) {
  return {
    id: nextParticleId++,
    x, y,
    ox: x, oy: y,
    invMass: opts.pinned ? 0 : 1 / (opts.mass ?? 1),
    r: opts.r ?? 4,
    pinned: !!opts.pinned,
    kind: opts.kind ?? 'joint',
    restitution: opts.restitution ?? 0.15,
    friction: opts.friction ?? 0.4,
    motor: !!opts.motor,
    spin: 0,
    grounded: false,
  };
}

export function createRod(a, b, opts = {}) {
  const rest = Math.hypot(b.x - a.x, b.y - a.y);
  return {
    id: nextConstraintId++,
    type: 'rod',
    a, b,
    rest: opts.rest ?? rest,
    stiff: opts.stiff ?? 1,
    breakStrain: opts.breakStrain ?? Infinity,
    broken: false,
    strain: 0,
    material: opts.material ?? 'beam',
  };
}

export function createSpring(a, b, opts = {}) {
  const rest = Math.hypot(b.x - a.x, b.y - a.y);
  return {
    id: nextConstraintId++,
    type: 'spring',
    a, b,
    rest: opts.rest ?? rest,
    stiff: opts.stiff ?? 0.12,
    breakStrain: opts.breakStrain ?? Infinity,
    broken: false,
    strain: 0,
    material: 'spring',
  };
}

export function createSegment(x1, y1, x2, y2, opts = {}) {
  return { x1, y1, x2, y2, friction: opts.friction ?? 0.5, kind: opts.kind ?? 'ground' };
}

export function createPhysics() {
  const particles = [];
  const constraints = [];
  const segments = [];
  const events = { breaks: [], hits: [] };
  let gravityScale = 1;
  let wind = 0;
  let shake = 0; // earthquake timer, seconds left
  let shakePhase = 0;

  function addParticle(p) {
    particles.push(p);
    return p;
  }

  function addConstraint(c) {
    constraints.push(c);
    return c;
  }

  function addSegment(s) {
    segments.push(s);
    return s;
  }

  function removeParticle(p) {
    const i = particles.indexOf(p);
    if (i !== -1) particles.splice(i, 1);
    for (let j = constraints.length - 1; j >= 0; j -= 1) {
      if (constraints[j].a === p || constraints[j].b === p) constraints.splice(j, 1);
    }
  }

  function removeConstraint(c) {
    const i = constraints.indexOf(c);
    if (i !== -1) constraints.splice(i, 1);
  }

  function integrate(dt, stepIndex) {
    const g = GRAVITY * gravityScale;
    const shakeX = shake > 0 ? Math.sin(shakePhase * 34) * 260 * shake : 0;
    for (const p of particles) {
      if (p.invMass === 0) continue;
      const vx = (p.x - p.ox) * DAMPING;
      const vy = (p.y - p.oy) * DAMPING;
      p.ox = p.x;
      p.oy = p.y;
      p.x += vx + (wind + shakeX) * dt * dt;
      p.y += vy + g * dt * dt;
      if (p.motor && p.grounded) {
        // A motor wheel rolls toward a target speed, never faster: it only tops
        // the wheel's own velocity up, so it never injects more push than the
        // chassis can take — a raw shove every substep would lift the cart
        // through its own seat rods and let it fly across the chasm.
        const target = 4.2; // px per substep, about 500 px/s
        const vx = p.x - p.ox;
        if (vx < target) p.x += Math.min(target - vx, 0.35);
        p.spin += 0.12;
      }
      p.grounded = false;
    }
    if (shake > 0) {
      shake -= dt;
      shakePhase += dt;
    }
    void stepIndex;
  }

  function solveConstraints() {
    for (let iter = 0; iter < ITERATIONS; iter += 1) {
      for (const c of constraints) {
        if (c.broken) continue;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const diff = (dist - c.rest) / dist;
        const w = c.a.invMass + c.b.invMass;
        if (w === 0) continue;
        const k = c.type === 'spring' ? c.stiff : c.stiff;
        const offX = dx * diff * k;
        const offY = dy * diff * k;
        // Ropes only pull: they go slack instead of pushing apart.
        if (c.material === 'rope' && dist < c.rest) continue;
        c.a.x += offX * (c.a.invMass / w);
        c.a.y += offY * (c.a.invMass / w);
        c.b.x -= offX * (c.b.invMass / w);
        c.b.y -= offY * (c.b.invMass / w);
      }
    }
    // Strain is measured after solving, so a rod at its limit reads honestly.
    for (const c of constraints) {
      if (c.broken) continue;
      const dist = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y);
      c.strain = c.rest > 0 ? Math.abs(dist - c.rest) / c.rest : 0;
      if (c.strain > c.breakStrain) {
        c.broken = true;
        events.breaks.push({ x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2, material: c.material });
      }
    }
  }

  function collideSegments() {
    for (const p of particles) {
      if (p.invMass === 0) continue;
      for (const s of segments) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const lenSq = dx * dx + dy * dy || 1;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t;
        const cy = s.y1 + dy * t;
        // Which side the particle came from: its position before this substep. A
        // particle resting on the ground approaches from above, so it is pushed back
        // up — never tunnelled through to the far side.
        let nx = p.ox - cx;
        let ny = p.oy - cy;
        let dist = Math.hypot(nx, ny);
        if (dist < 0.001) {
          nx = -dy;
          ny = dx;
          dist = Math.hypot(nx, ny) || 1;
          if (ny > 0) {
            nx = -nx;
            ny = -ny;
          }
        } else {
          nx /= dist;
          ny /= dist;
        }
        const curDist = Math.hypot(p.x - cx, p.y - cy);
        if (curDist >= p.r) continue;
        const push = p.r - curDist;
        p.x += nx * push;
        p.y += ny * push;
        // Friction: bleed the tangential slide; a hard hit reports itself.
        const vx = p.x - p.ox;
        const vy = p.y - p.oy;
        const vn = vx * nx + vy * ny;
        if (vn < 0) {
          const impact = -vn;
          const rest = p.restitution;
          p.ox = p.x - (vx - nx * vn * (1 + rest)) * (1 - s.friction * 0.25);
          p.oy = p.y - (vy - ny * vn * (1 + rest)) * (1 - s.friction * 0.25);
          if (impact > 2.5) events.hits.push({ x: p.x, y: p.y, power: impact, kind: 'static', particle: p });
          if (ny < -0.5) p.grounded = true;
        }
      }
    }
  }

  // Round things (balls, wheels, the egg) roll on beams, planks and blocks: a rod is a
  // segment they collide with, so a bridge deck or a ramp really holds them up.
  function collideRods() {
    for (const p of particles) {
      if (p.invMass === 0) continue;
      if (p.kind !== 'ball' && p.kind !== 'wheel' && p.kind !== 'egg') continue;
      for (const c of constraints) {
        if (c.broken || c.type !== 'rod') continue;
        if (c.material !== 'beam' && c.material !== 'plank') continue;
        if (c.a === p || c.b === p) continue;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const lenSq = dx * dx + dy * dy || 1;
        let t = ((p.x - c.a.x) * dx + (p.y - c.a.y) * dy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const cx = c.a.x + dx * t;
        const cy = c.a.y + dy * t;
        // Side from the previous position, as in collideSegments: a wheel resting
        // on a beam is pushed back up, never through it.
        let nx = p.ox - cx;
        let ny = p.oy - cy;
        let dist = Math.hypot(nx, ny);
        if (dist < 0.001) {
          nx = -dy;
          ny = dx;
          dist = Math.hypot(nx, ny) || 1;
          if (ny > 0) {
            nx = -nx;
            ny = -ny;
          }
        } else {
          nx /= dist;
          ny /= dist;
        }
        const curDist = Math.hypot(p.x - cx, p.y - cy);
        if (curDist >= p.r) continue;
        const push = p.r - curDist;
        // The rod yields a little: most of the push goes to the round thing.
        // Pinned endpoints do not move.
        p.x += nx * push * 0.8;
        p.y += ny * push * 0.8;
        if (c.a.invMass > 0) {
          c.a.x -= nx * push * 0.1;
          c.a.y -= ny * push * 0.1;
        }
        if (c.b.invMass > 0) {
          c.b.x -= nx * push * 0.1;
          c.b.y -= ny * push * 0.1;
        }
        const vx = p.x - p.ox;
        const vy = p.y - p.oy;
        const vn = vx * nx + vy * ny;
        if (vn < 0) {
          const impact = -vn;
          const rest = p.restitution;
          p.ox = p.x - (vx - nx * vn * (1 + rest)) * 0.8;
          p.oy = p.y - (vy - ny * vn * (1 + rest)) * 0.8;
          if (impact > 2.5) events.hits.push({ x: p.x, y: p.y, power: impact, kind: 'rod', particle: p });
          if (ny < -0.5) p.grounded = true;
        }
      }
    }
  }

  function collideParticles() {
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        const w = a.invMass + b.invMass;
        if (w === 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const distSq = dx * dx + dy * dy;
        if (distSq >= min * min || distSq === 0) continue;
        const dist = Math.sqrt(distSq);
        const push = (min - dist) / dist;
        const offX = dx * push * 0.5;
        const offY = dy * push * 0.5;
        a.x -= offX * (a.invMass / w) * 2;
        a.y -= offY * (a.invMass / w) * 2;
        b.x += offX * (b.invMass / w) * 2;
        b.y += offY * (b.invMass / w) * 2;
      }
    }
  }

  function step() {
    events.breaks.length = 0;
    events.hits.length = 0;
    const dt = STEP / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s += 1) {
      integrate(dt, s);
      solveConstraints();
      collideSegments();
      collideRods();
      collideParticles();
    }
    return events;
  }

  return {
    particles, constraints, segments, events,
    addParticle, addConstraint, addSegment, removeParticle, removeConstraint, step,
    setGravity(v) { gravityScale = v; },
    setWind(v) { wind = v; },
    getWind() { return wind; },
    getGravity() { return gravityScale; },
    earthquake(seconds) { shake = Math.max(shake, seconds); shakePhase = 0; },
    isShaking() { return shake > 0; },
    resetIds() { nextParticleId = 1; nextConstraintId = 1; },
  };
}
