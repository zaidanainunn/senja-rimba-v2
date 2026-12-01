// Senja Rimba v2 — semua konstanta tuning di satu tempat.
// Siklus satu hari 100 detik: siang 55 / senja 10 / malam 30 / fajar 5.
// Menang saat fajar ketiga tiba (t = 295 detik).
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const STEP = 1 / 60;
export const SEED_DEFAULT = 11;

export const DAY_LEN = 100;
export const PHASE_DAY = 55;
export const PHASE_DUSK = 65;
export const PHASE_NIGHT = 95;
export const WIN_AT = 295;

export const LAKE = { x0: 0, x1: 300, y0: 470, y1: 720 };
export const GROUND_TOP = 150;
export const PLAYER_SPEED = 150;
export const PLAYER_RADIUS = 17;
export const INTERACT_RANGE = 56;
export const CHOP_TIME_AXE = 2.0;
export const CHOP_TIME_HAND = 4.0;
export const ROCK_TIME = 2.0;

export const HUNGER_DRAIN = 0.55;
export const WARMTH_NIGHT_DRAIN = 1.2;
export const WARMTH_FIRE_GAIN = 25;
export const WARMTH_DAY_GAIN = 5;
export const FIRE_WARM_RADIUS = 210;
export const FIRE_LIGHT_RADIUS = 240;
export const THORN_BURN_RADIUS = 180;
export const WOLF_FIRE_FLEE = 200;
export const WOLF_TORCH_KEEP = 130;
export const WOLF_BITE_DAMAGE = 8;
export const WOLF_BITE_COOLDOWN = 1.0;
export const THORN_TOUCH_DAMAGE = 2;
export const THORN_TOUCH_COOLDOWN = 1.0;
export const FENCE_HP = 3;
export const MAX_WOLVES = 8;

export const RECIPES = [
  { key: '1', id: 'axe', name: 'Kapak', cost: { wood: 3, stone: 2 }, desc: 'Tebang 2x lebih cepat' },
  { key: '2', id: 'fire', name: 'Api Unggun', cost: { wood: 5, stone: 3 }, desc: 'Hangat + bakar duri' },
  { key: '3', id: 'fence', name: 'Pagar Duri', cost: { wood: 4, stone: 0 }, desc: 'Tahan serigala (3x)' },
  { key: '4', id: 'torch', name: 'Obor', cost: { wood: 2, stone: 1 }, desc: 'Cahaya + usir serigala' },
];

export const PALETTE = {
  skyDayTop: '#ffe3a3', skyDayBot: '#bfe3c0',
  skyDuskTop: '#ff9a52', skyDuskBot: '#7a4a8a',
  skyNightTop: '#0d1b33', skyNightBot: '#1c2f4d',
  skyDawnTop: '#ffb3c8', skyDawnBot: '#ffe3a3',
  grassA: '#4d7a3a', grassB: '#5d8f43', dirt: '#6b4a2a',
  lake: '#3f8f8a', lakeNight: '#16324a',
  fire: '#ff9a2e', fireGlow: '#ffb347', wolfEye: '#ffd23e',
  thorn: '#2a1a2e', thornTip: '#8a4a9a', firefly: '#cfe86b',
  hudWood: '#6b4a2a', hudWoodDark: '#4a3018', hudText: '#f5eeda',
  hp: '#e4572e', hunger: '#8fc35a', warmth: '#ff9a2e',
};

export function phaseAt(t) {
  const inDay = t % DAY_LEN;
  if (inDay < PHASE_DAY) return 'day';
  if (inDay < PHASE_DUSK) return 'dusk';
  if (inDay < PHASE_NIGHT) return 'night';
  return 'dawn';
}

export function dayNumber(t) {
  return Math.floor(t / DAY_LEN) + 1;
}

export function nightNumber(t) {
  return Math.floor(t / DAY_LEN) + 1;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}
