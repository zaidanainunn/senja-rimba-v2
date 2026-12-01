// Senja Rimba v2 — suara synth WebAudio, tanpa aset. Semua bunyi dibuat
// dari oscillator + noise buffer: petik, tebang, api, gigitan, menang.
let audioCtx = null;
let muted = false;
let fireNodes = null;

export function isMuted() {
  return muted;
}

export function setMuted(v) {
  muted = v;
  if (fireNodes) fireNodes.gain.gain.value = v ? 0 : 0.05;
}

export function ensureAudio() {
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      audioCtx = null;
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, dur, type, vol, slideTo) {
  const ac = ensureAudio();
  if (!ac || muted) return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.12, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination);
  o.start();
  o.stop(ac.currentTime + dur);
}

function noiseBurst(dur, vol, low) {
  const ac = ensureAudio();
  if (!ac || muted) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low || 1200;
  const g = ac.createGain();
  g.gain.value = vol || 0.15;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
}

export function playPickup() {
  tone(660, 0.12, 'sine', 0.12, 880);
}

export function playChop() {
  noiseBurst(0.08, 0.2, 900);
  tone(180, 0.08, 'triangle', 0.1, 120);
}

export function playCraft() {
  tone(520, 0.1, 'triangle', 0.12);
  setTimeout(() => tone(780, 0.14, 'triangle', 0.12), 90);
}

export function playBite() {
  tone(140, 0.2, 'sawtooth', 0.16, 70);
  noiseBurst(0.12, 0.18, 500);
}

export function playWin() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.12), i * 140));
}

export function playLose() {
  [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.1), i * 160));
}

export function startFireSound() {
  const ac = ensureAudio();
  if (!ac || fireNodes) return;
  const len = ac.sampleRate * 2;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 400;
  const g = ac.createGain();
  g.gain.value = muted ? 0 : 0.05;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
  fireNodes = { src, gain: g };
}
