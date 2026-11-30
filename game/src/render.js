// Everything the player sees, painted on one canvas: sky, hills, ground, every part with
// its material look, and the effects that show force — beams flush red as they strain,
// sparks where a joint snaps, dust where a wheel lands.
import { FIELD, PALETTE } from './config.js';

export const SCREEN_BUILD = 'build';
export const SCREEN_TEST = 'test';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = FIELD.width;
  const H = FIELD.height;
  const G = FIELD.groundY;

  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  function drawSky(time) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // Sun with a soft halo.
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(1080, 90, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(1080, 90, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Drifting clouds.
    ctx.fillStyle = PALETTE.cloud;
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 340 + time * 12) % (W + 260)) - 130;
      const cy = 70 + i * 46;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 62, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 40, cy + 6, 46, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Rolling hills.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, G);
    ctx.quadraticCurveTo(300, G - 150, 640, G - 60);
    ctx.quadraticCurveTo(980, G - 130, W, G - 40);
    ctx.lineTo(W, G);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, G);
    ctx.quadraticCurveTo(360, G - 70, 760, G - 18);
    ctx.quadraticCurveTo(1080, G - 80, W, G - 10);
    ctx.lineTo(W, G);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround(state) {
    const physics = state.physics;
    for (const s of physics.segments) {
      if (s.kind === 'wall') continue;
      const x1 = Math.min(s.x1, s.x2);
      const x2 = Math.max(s.x1, s.x2);
      const y = s.y1;
      if (s.kind === 'ledge' || s.kind === 'platform') {
        ctx.fillStyle = PALETTE.woodDark;
        ctx.fillRect(x1 - 4, y, x2 - x1 + 8, 12);
        ctx.fillStyle = PALETTE.woodLight;
        ctx.fillRect(x1 - 4, y, x2 - x1 + 8, 4);
        continue;
      }
      // Ground slab: grassy top, earth below, darker where the chasm drops away.
      ctx.fillStyle = PALETTE.groundTop;
      ctx.fillRect(x1, y, x2 - x1, 10);
      ctx.fillStyle = PALETTE.ground;
      ctx.fillRect(x1, y + 10, x2 - x1, H - y - 10);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let x = x1 + 18; x < x2; x += 46) {
        ctx.fillRect(x, y + 26, 10, 6);
        ctx.fillRect(x + 22, y + 52, 14, 6);
      }
    }
    // Chasm shadow between ground slabs.
    if (state.challengeId === 'bridge') {
      const grad = ctx.createLinearGradient(560, G, 760, G);
      grad.addColorStop(0, 'rgba(0,0,0,0.35)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.55)');
      grad.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = grad;
      ctx.fillRect(560, G, 200, H - G);
      // Green flag on the far side.
      ctx.strokeStyle = '#5b4636';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(1010, G);
      ctx.lineTo(1010, G - 64);
      ctx.stroke();
      ctx.fillStyle = '#2f9e44';
      ctx.beginPath();
      ctx.moveTo(1010, G - 64);
      ctx.lineTo(1052, G - 50);
      ctx.lineTo(1010, G - 36);
      ctx.closePath();
      ctx.fill();
    }
    if (state.challengeId === 'egg') {
      // Marked drop zone.
      ctx.strokeStyle = 'rgba(229,83,75,0.8)';
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 3;
      ctx.strokeRect(96, G - 120, 148, 120);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(229,83,75,0.9)';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DROP ZONE', 170, G - 128);
    }
  }

  function strainColor(strain, base) {
    // A beam under load flushes from wood to red as its strain climbs toward breaking.
    const t = Math.min(1, strain / 0.07);
    if (t <= 0.05) return base;
    const r = Math.round(176 + (229 - 176) * t);
    const g = Math.round(125 + (83 - 125) * t);
    const b = Math.round(74 + (75 - 74) * t);
    return `rgb(${r},${g},${b})`;
  }

  function drawSpan(part) {
    const a = part.a;
    const b = part.b;
    if (part.kind === 'rope') {
      // Ropes are drawn in world space, segment by segment, never rotated.
      ctx.strokeStyle = PALETTE.rope;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      for (const rod of part.rods ?? []) {
        ctx.lineTo(rod.b.x, rod.b.y);
      }
      ctx.stroke();
      return;
    }
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(ang);
    if (part.kind === 'beam') {
      ctx.fillStyle = strainColor(part.rod.strain, PALETTE.wood);
      ctx.fillRect(0, -7, len, 14);
      ctx.fillStyle = PALETTE.woodLight;
      ctx.fillRect(0, -7, len, 3);
      ctx.fillStyle = PALETTE.woodDark;
      ctx.fillRect(0, 4, len, 3);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(len - 6, 0);
      ctx.stroke();
    } else if (part.kind === 'plank') {
      ctx.fillStyle = strainColor(part.rod.strain, PALETTE.plank);
      ctx.fillRect(0, -4, len, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(0, -4, len, 2);
    } else if (part.kind === 'spring') {
      const coils = Math.max(3, Math.floor(len / 16));
      ctx.strokeStyle = PALETTE.spring;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let i = 1; i <= coils; i += 1) {
        const x = (len * i) / coils;
        ctx.lineTo(x - 6, i % 2 === 0 ? -9 : 9);
        ctx.lineTo(x, 0);
      }
      ctx.stroke();
    } else if (part.kind === 'block') {
      ctx.fillStyle = strainColor(part.rod.strain, PALETTE.wood);
      ctx.fillRect(0, -13, len, 26);
      ctx.strokeStyle = PALETTE.woodDark;
      ctx.lineWidth = 2;
      ctx.strokeRect(0, -13, len, 26);
    }
    ctx.restore();
    // Bolt at each joint of a span.
    for (const p of [a, b]) {
      if (p.pinned) continue;
      ctx.fillStyle = PALETTE.bolt;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(p.x - 1, p.y - 1, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRound(part) {
    const p = part.a;
    if (part.kind === 'ball' || part.kind === 'wrecker') {
      const grad = ctx.createRadialGradient(p.x - 6, p.y - 7, 2, p.x, p.y, p.r);
      grad.addColorStop(0, PALETTE.steelLight);
      grad.addColorStop(0.55, PALETTE.steel);
      grad.addColorStop(1, PALETTE.steelDark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(p.x - 6, p.y - 7, p.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else if (part.kind === 'wheel') {
      ctx.fillStyle = PALETTE.rubber;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.steel;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.steelDark;
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 5; i += 1) {
        const a = p.spin + (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(a) * p.r * 0.85, p.y + Math.sin(a) * p.r * 0.85);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.bolt;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (part.kind === 'egg') {
      ctx.fillStyle = part.cracked ? '#f6e3c2' : PALETTE.egg;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r * 0.82, p.r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d9c48f';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (part.cracked) {
        ctx.strokeStyle = '#8a6b4f';
        ctx.beginPath();
        ctx.moveTo(p.x - 8, p.y - 4);
        ctx.lineTo(p.x - 2, p.y + 2);
        ctx.lineTo(p.x + 3, p.y - 3);
        ctx.lineTo(p.x + 8, p.y + 4);
        ctx.stroke();
        ctx.fillStyle = PALETTE.eggYolk;
        ctx.beginPath();
        ctx.arc(p.x + 2, p.y + 8, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#3d4451';
        ctx.beginPath();
        ctx.arc(p.x - 3, p.y - 2, 1.8, 0, Math.PI * 2);
        ctx.arc(p.x + 4, p.y - 2, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawPin(p) {
    ctx.fillStyle = PALETTE.pin;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEffects(state) {
    for (const fx of state.effects) {
      if (fx.type === 'spark') {
        ctx.globalAlpha = Math.max(0, fx.life / fx.max);
        ctx.fillStyle = PALETTE.spark;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, 3 + fx.life * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = PALETTE.spark;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(fx.x - 9, fx.y);
        ctx.lineTo(fx.x + 9, fx.y);
        ctx.moveTo(fx.x, fx.y - 9);
        ctx.lineTo(fx.x, fx.y + 9);
        ctx.stroke();
      } else if (fx.type === 'dust') {
        ctx.globalAlpha = Math.max(0, fx.life / fx.max) * 0.7;
        ctx.fillStyle = PALETTE.dust;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, 4 + (fx.max - fx.life) * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawDragPreview(input, tool) {
    if (!input.isDragging()) return;
    const s = input.dragStart();
    const c = input.dragCurrent();
    if (!s || !c) return;
    ctx.save();
    ctx.strokeStyle = PALETTE.ghost;
    ctx.fillStyle = PALETTE.ghost;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    if (tool === 'beam' || tool === 'plank') {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
      const len = Math.hypot(c.x - s.x, c.y - s.y);
      ctx.setLineDash([]);
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${Math.round(len)} px`, c.x + 10, c.y - 10);
    } else if (tool === 'spring' || tool === 'rope') {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBanner(state, mode) {
    const challenge = state.challenge;
    ctx.textAlign = 'left';
    ctx.font = 'bold 22px system-ui, sans-serif';
    // Stats chip first, so the label knows how much room is left.
    ctx.font = 'bold 18px system-ui, sans-serif';
    const stats = `Score ${state.score}   Parts ${state.parts.length}   Breaks ${state.breaks}`;
    const sw = ctx.measureText(stats).width + 24;
    ctx.fillStyle = 'rgba(20,24,32,0.72)';
    ctx.fillRect(W - 16 - sw, 14, sw, 36);
    ctx.fillStyle = '#eef1f5';
    ctx.textAlign = 'right';
    ctx.fillText(stats, W - 28, 38);
    // Label, truncated so it never runs under the stats chip. Measure the full
    // string as drawn, prefix included.
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const prefix = mode === SCREEN_TEST ? '▶ TEST — ' : '✎ BUILD — ';
    let label = challenge ? `${challenge.name} — ${challenge.goal}` : 'Tumbleworks';
    const maxLabel = W - 32 - sw - 24;
    while (label.length > 4 && ctx.measureText(prefix + label).width > maxLabel) {
      label = label.slice(0, -4) + '…';
    }
    const w = ctx.measureText(prefix + label).width + 28;
    ctx.fillStyle = 'rgba(20,24,32,0.72)';
    ctx.fillRect(16, 14, w, 36);
    ctx.fillStyle = mode === SCREEN_TEST ? '#ffd94d' : '#eef1f5';
    ctx.fillText(prefix + label, 30, 38);
    // Challenge state chip.
    if (state.challengeState === 'won' || state.challengeState === 'lost') {
      const text = state.challengeState === 'won' ? '★ CHALLENGE COMPLETE ★' : '✕ CHALLENGE FAILED — press R to retry';
      ctx.font = 'bold 20px system-ui, sans-serif';
      const tw = ctx.measureText(text).width + 32;
      ctx.fillStyle = state.challengeState === 'won' ? 'rgba(46,125,50,0.9)' : 'rgba(160,40,40,0.9)';
      ctx.fillRect((W - tw) / 2, 62, tw, 36);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(text, W / 2, 86);
    }
    // Transient message bar.
    if (state.message && state.messageTimer > 0) {
      ctx.font = '16px system-ui, sans-serif';
      const mw = ctx.measureText(state.message).width + 28;
      ctx.fillStyle = 'rgba(20,24,32,0.72)';
      ctx.fillRect((W - mw) / 2, H - 52, mw, 32);
      ctx.fillStyle = '#ffe9a8';
      ctx.textAlign = 'center';
      ctx.fillText(state.message, W / 2, H - 30);
    }
    ctx.textAlign = 'left';
  }

  function draw(state, mode, time, input, tool) {
    drawSky(time);
    drawGround(state);
    for (const part of state.parts) {
      if (part.kind === 'beam' || part.kind === 'plank' || part.kind === 'spring' || part.kind === 'block') drawSpan(part);
      else if (part.kind === 'rope') drawSpan(part);
      else if (part.kind === 'ball' || part.kind === 'wheel' || part.kind === 'egg') drawRound(part);
      else if (part.kind === 'wrecker') {
        // Rope from the crane anchor down to the ball.
        ctx.strokeStyle = PALETTE.rope;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(part.a.x, part.a.y);
        for (const rod of part.rods ?? []) {
          ctx.lineTo(rod.b.x, rod.b.y);
        }
        ctx.stroke();
        drawRound({ kind: 'ball', a: part.b });
        drawPin(part.a);
      }
      else if (part.kind === 'cart') {
        drawRound({ kind: 'wheel', a: part.a });
        drawRound({ kind: 'wheel', a: part.b });
        drawSpan({ kind: 'beam', a: part.a, b: part.b, rod: part.rod });
      }
    }
    // Pins on pinned joints.
    for (const p of state.physics.particles) {
      if (p.pinned && p.kind === 'joint') drawPin(p);
    }
    drawEffects(state);
    drawDragPreview(input, tool);
    drawBanner(state, mode);
  }

  return { draw, fit };
}
