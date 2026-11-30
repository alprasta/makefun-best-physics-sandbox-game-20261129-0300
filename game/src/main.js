// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps while Test runs, and the renderer paints what is there. Build mode freezes the
// simulation so a structure can be placed piece by piece; Test mode lets it stand or fall.
//
// ?seed=N fixes the random pattern. ?shot=build|collapse|launch|bridge (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, FIELD, STEP, STARS_KEY, TOOLS, TOOL_INFO } from './config.js';
import { createRandom } from './random.js';
import { createPhysics } from './physics.js';
import { CHALLENGES, buildGround, runChallenge, startChallenge, updateChallenge } from './challenges.js';
import {
  clearParts, createWorldState, eraseAt, placeRope, placeRound, placeSpan, placeSpring,
  removePart, spawnWreckingBall, togglePin, findJoint,
} from './parts.js';
import { createAudio } from './audio.js';
import { ACTION_CLEAR, ACTION_CONFIRM, ACTION_TOGGLE_TEST, createInput } from './input.js';
import { createRenderer, SCREEN_BUILD, SCREEN_TEST } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const random = createRandom(seed);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const physics = createPhysics();
const state = createWorldState(physics);
const renderer = createRenderer(canvas);
const audio = createAudio();

let mode = SCREEN_BUILD;
let best = readBest();
let stars = readStars();
let time = 0;
let challengeTimerAcc = 0;
let grabParticle = null;
let hoverPos = null;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function readStars() {
  try {
    return JSON.parse(window.localStorage.getItem(STARS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveStars() {
  try {
    window.localStorage.setItem(STARS_KEY, JSON.stringify(stars));
  } catch {
    // See saveBest.
  }
}

function announce(message) {
  status.textContent = message;
}

function updateToolbar() {
  document.querySelectorAll('#tools button[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === input.tool);
  });
  const hint = document.getElementById('tool-hint');
  if (hint) hint.textContent = TOOL_INFO[input.tool]?.hint ?? '';
  const testBtn = document.getElementById('btn-test');
  if (testBtn) testBtn.textContent = mode === SCREEN_TEST ? '⏸ Build (T)' : '▶ Test (T)';
  const runBtn = document.getElementById('btn-run');
  if (runBtn) {
    const c = state.challenge;
    runBtn.disabled = !c || c.id === 'free' || state.challengeState === 'running';
    runBtn.textContent = c && c.id === 'bridge' ? '🛒 Roll Cart'
      : c && c.id === 'egg' ? '🥚 Drop Egg'
      : c && c.id === 'tower' ? '🏗 Start Takedown'
      : '▶ Run Challenge';
  }
  const wreckBtn = document.getElementById('btn-wreck');
  if (wreckBtn) {
    wreckBtn.disabled = mode !== SCREEN_TEST;
    wreckBtn.textContent = state.challengeId === 'tower'
      ? `🏀 Wrecking Ball (${state.wreckingBallsLeft} left)`
      : '🏀 Wrecking Ball';
  }
  const challengeSel = document.getElementById('challenge');
  if (challengeSel) challengeSel.value = state.challengeId ?? 'free';
}

function setMode(next) {
  mode = next;
  if (mode === SCREEN_TEST) {
    announce('Test running. Press T to go back to building.');
  } else {
    announce('Build mode. Place parts with the toolbar.');
  }
  updateToolbar();
}

function setChallenge(id) {
  startChallenge(state, id, random);
  setMode(SCREEN_BUILD);
  announce(`${state.challenge.name}. ${state.challenge.goal}`);
  renderChallengeList();
  updateToolbar();
}

function renderChallengeList() {
  const list = document.getElementById('challenge-list');
  if (!list) return;
  list.innerHTML = '';
  for (const c of Object.values(CHALLENGES)) {
    const li = document.createElement('li');
    const done = stars[c.id] ? ' ★' : '';
    li.textContent = `${c.name}${done}`;
    li.classList.toggle('done', !!stars[c.id]);
    li.classList.toggle('active', state.challengeId === c.id);
    li.addEventListener('click', () => setChallenge(c.id));
    list.appendChild(li);
  }
}

function onPlace(tool, from, to) {
  if (mode !== SCREEN_BUILD) {
    state.message = 'Switch back to Build (T) to place parts.';
    state.messageTimer = 3;
    return;
  }
  let part = null;
  if (tool === 'beam' || tool === 'plank') part = placeSpan(state, tool, from.x, from.y, to.x, to.y);
  else if (tool === 'spring') part = placeSpring(state, from.x, from.y, to.x, to.y);
  else if (tool === 'rope') part = placeRope(state, from.x, from.y, to.x, to.y, random);
  if (part) {
    audio.place();
    announce(`${TOOL_INFO[tool].name} placed. ${state.parts.length} parts.`);
  }
}

function onPointerDown(pos, tool) {
  audio.unlock();
  if (tool === 'ball' || tool === 'wheel') {
    if (mode !== SCREEN_BUILD) {
      state.message = 'Switch back to Build (T) to place parts.';
      state.messageTimer = 3;
      return;
    }
    const part = placeRound(state, tool, pos.x, pos.y);
    if (part) {
      audio.place();
      announce(`${TOOL_INFO[tool].name} placed.`);
    }
  } else if (tool === 'pin') {
    if (togglePin(state, pos.x, pos.y)) {
      audio.click();
      announce('Pin toggled.');
    }
  } else if (tool === 'erase') {
    if (eraseAt(state, pos.x, pos.y)) {
      audio.click();
      announce('Part removed.');
    }
  }
}

function onGrabStart(pos) {
  if (mode !== SCREEN_TEST) return null;
  let bestP = null;
  let bestD = 40;
  for (const p of physics.particles) {
    const d = Math.hypot(p.x - pos.x, p.y - pos.y);
    if (d < bestD) {
      bestD = d;
      bestP = p;
    }
  }
  if (bestP && bestP.invMass > 0) {
    grabParticle = bestP;
    return bestP;
  }
  return null;
}

function onGrabMove(pos) {
  if (!grabParticle) return;
  // Drag the particle toward the pointer, hard enough to feel direct.
  grabParticle.x += (pos.x - grabParticle.x) * 0.6;
  grabParticle.y += (pos.y - grabParticle.y) * 0.6;
  grabParticle.ox = grabParticle.x;
  grabParticle.oy = grabParticle.y;
}

function onGrabEnd() {
  grabParticle = null;
}

const input = createInput(canvas, {
  onPointerDown,
  onDragPlace: onPlace,
  onGrabStart,
  onGrabMove,
  onGrabEnd,
  onHover: (pos) => { hoverPos = pos; },
  onToolSelect: (t) => {
    input.setTool(t);
    updateToolbar();
    audio.click();
  },
  onEscape: () => {
    if (mode === SCREEN_TEST) setMode(SCREEN_BUILD);
  },
});

function wireToolbar() {
  document.querySelectorAll('#tools button[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.setTool(btn.dataset.tool);
      updateToolbar();
      audio.unlock();
      audio.click();
    });
  });
  document.getElementById('btn-test')?.addEventListener('click', () => {
    setMode(mode === SCREEN_TEST ? SCREEN_BUILD : SCREEN_TEST);
    audio.click();
  });
  document.getElementById('btn-run')?.addEventListener('click', () => {
    if (mode !== SCREEN_TEST) setMode(SCREEN_TEST);
    if (runChallenge(state)) audio.click();
    updateToolbar();
  });
  document.getElementById('btn-wreck')?.addEventListener('click', () => {
    if (mode !== SCREEN_TEST) {
      state.message = 'Test mode first, then swing the wrecking ball.';
      state.messageTimer = 3;
      return;
    }
    if (state.challengeId === 'tower' && state.wreckingBallsLeft <= 0) {
      state.message = 'No wrecking balls left — press R to retry the challenge.';
      state.messageTimer = 4;
      return;
    }
    spawnWreckingBall(state, 300, 60, 300);
    if (state.challengeId === 'tower') state.wreckingBallsLeft -= 1;
    if (state.challengeState === 'idle') state.challengeState = 'running';
    audio.snap();
    updateToolbar();
  });
  document.getElementById('btn-quake')?.addEventListener('click', () => {
    if (mode !== SCREEN_TEST) setMode(SCREEN_TEST);
    physics.earthquake(2);
    audio.thud(900);
  });
  document.getElementById('btn-clear')?.addEventListener('click', () => {
    clearParts(state);
    if (state.challengeId) buildGround(physics, state.challengeId, random);
    state.message = 'Cleared. Build something new.';
    state.messageTimer = 3;
    audio.click();
    updateToolbar();
  });
  document.getElementById('btn-retry')?.addEventListener('click', () => {
    if (state.challengeId) setChallenge(state.challengeId);
  });
  document.getElementById('gravity')?.addEventListener('input', (e) => {
    physics.setGravity(Number(e.target.value));
    document.getElementById('gravity-val').textContent = `${Number(e.target.value).toFixed(1)}×`;
  });
  document.getElementById('wind')?.addEventListener('input', (e) => {
    physics.setWind(Number(e.target.value));
    document.getElementById('wind-val').textContent = `${Number(e.target.value)} px/s²`;
  });
  document.getElementById('sound')?.addEventListener('change', (e) => {
    audio.setEnabled(e.target.checked);
  });
  document.getElementById('challenge')?.addEventListener('change', (e) => {
    setChallenge(e.target.value);
  });
  window.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() === 'r') setChallenge(state.challengeId ?? 'free');
  });
}

function handleActions() {
  const actions = input.takeActions();
  if (actions & ACTION_CONFIRM && mode === SCREEN_BUILD) setMode(SCREEN_TEST);
  else if (actions & ACTION_TOGGLE_TEST) setMode(mode === SCREEN_TEST ? SCREEN_BUILD : SCREEN_TEST);
  if (actions & ACTION_CLEAR) {
    clearParts(state);
    if (state.challengeId) buildGround(physics, state.challengeId, random);
  }
}

function stepEffects(dt) {
  for (let i = state.effects.length - 1; i >= 0; i -= 1) {
    const fx = state.effects[i];
    fx.life -= dt;
    if (fx.life <= 0) state.effects.splice(i, 1);
  }
  if (state.messageTimer > 0) state.messageTimer -= dt;
}

function stepWorld(dt) {
  const ev = physics.step();
  // The egg cracks on a hard hit against something that cannot give — the ground,
  // a ledge, a wall. A cradle of beams, springs or ropes catches it instead: the
  // parts yield, so the hit never lands hard. Power is px per substep; 3.5 is
  // about 420 px/s, a fall of roughly a foot and a half.
  if (state.egg && state.challengeState === 'running' && !state.egg.cracked) {
    for (const h of ev.hits) {
      if (h.particle === state.egg.egg && h.kind === 'static' && h.power > 3.5) {
        state.egg.cracked = true;
        state.egg.part.cracked = true;
        audio.crack();
        break;
      }
    }
  }
  if (ev.breaks.length > 0) {
    state.breaks += ev.breaks.length;
    for (const b of ev.breaks) {
      state.effects.push({ type: 'spark', x: b.x, y: b.y, life: 0.45, max: 0.45 });
    }
    audio.break();
  }
  for (const h of ev.hits) {
    state.effects.push({ type: 'dust', x: h.x, y: h.y + 8, life: 0.5, max: 0.5 });
    audio.thud(h.power);
  }
  challengeTimerAcc += dt;
  if (challengeTimerAcc >= 0.5) {
    updateChallenge(state, challengeTimerAcc);
    challengeTimerAcc = 0;
  }
  if (state.challengeState === 'won' && !state._wonAnnounced) {
    state._wonAnnounced = true;
    audio.win();
    stars[state.challengeId] = true;
    saveStars();
    if (state.score > best) {
      best = state.score;
      saveBest(best);
    }
    renderChallengeList();
  } else if (state.challengeState === 'lost' && !state._lostAnnounced) {
    state._lostAnnounced = true;
    audio.lose();
  }
  if (state.challengeState === 'idle') {
    state._wonAnnounced = false;
    state._lostAnnounced = false;
  }
}

function runShot(name) {
  const scene = stageShot(name, state, seed);
  window.__debugState = state;
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, 0.5, input, input.tool);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  wireToolbar();
  renderChallengeList();
  setChallenge('free');
  updateToolbar();
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    time += dt;
    handleActions();
    if (mode === SCREEN_TEST) {
      while (accumulator >= STEP) {
        stepWorld(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    stepEffects(1 / 60);
    renderer.draw(state, mode, time / 1000, input, input.tool);
  }

  announce('Tumbleworks. Build with the toolbar, press T to test.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
