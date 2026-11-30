// Tiny WebAudio synth: no sound files, every effect is an oscillator or filtered noise.
// Created lazily on the first user gesture, so autoplay rules never block the game.
export function createAudio() {
  let ctx = null;
  let enabled = true;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext ?? window.webkitAudioContext;
        ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, freq) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t);
  }

  return {
    unlock() { ensure(); },
    setEnabled(v) { enabled = v; },
    isEnabled() { return enabled; },
    place() { tone(420, 0.07, 'triangle', 0.12, 520); },
    snap() { noise(0.09, 0.22, 2400); tone(180, 0.08, 'square', 0.08, 90); },
    thud(power) {
      const v = Math.min(0.4, power / 1400);
      noise(0.12, v, 500);
      tone(90, 0.12, 'sine', v, 45);
    },
    break() { noise(0.18, 0.3, 1400); tone(220, 0.15, 'sawtooth', 0.1, 70); },
    crack() { noise(0.25, 0.35, 900); tone(320, 0.2, 'square', 0.12, 60); },
    win() {
      tone(523, 0.14, 'triangle', 0.16);
      setTimeout(() => tone(659, 0.14, 'triangle', 0.16), 120);
      setTimeout(() => tone(784, 0.26, 'triangle', 0.18), 240);
    },
    lose() { tone(220, 0.3, 'sawtooth', 0.1, 110); },
    click() { tone(660, 0.04, 'triangle', 0.08); },
  };
}
