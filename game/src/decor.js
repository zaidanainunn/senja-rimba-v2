// Senja Rimba v2 — dekor: dunia yang digambar berlapis.
// Lapisan jauh (siluet pohon + bukit), tengah (pohon, semak, batu), dekat
// (bunga, jamur, rumput, batang tumbang), langit (awan, burung, bulan,
// bintang) dan air (danau + refleksi + riak + ikan). Semua posisi lahir
// dari seed — sama di tiap run.
import { VIEW_W, VIEW_H, LAKE, GROUND_TOP, DAY_LEN } from './config.js';
import { hash2 } from './random.js';

export function generateDecor(rng) {
  const farTrees = [];
  for (let i = 0; i < 26; i += 1) {
    farTrees.push({ x: rng.range(0, VIEW_W), h: rng.range(60, 120), w: rng.range(26, 44) });
  }
  const trees = [];
  for (let i = 0; i < 23; i += 1) {
    trees.push({
      x: rng.range(330, VIEW_W - 30), y: rng.range(190, 640),
      h: rng.range(74, 128), alive: true, sway: rng.range(0, 6.28),
    });
  }
  const rocks = [];
  for (let i = 0; i < 10; i += 1) {
    rocks.push({ x: rng.range(340, VIEW_W - 40), y: rng.range(220, 660), r: rng.range(12, 26), spent: false });
  }
  const bushes = [];
  for (let i = 0; i < 8; i += 1) {
    bushes.push({ x: rng.range(340, VIEW_W - 40), y: rng.range(220, 640), berries: 3, sway: rng.range(0, 6.28) });
  }
  const flowers = [];
  for (let i = 0; i < 34; i += 1) {
    flowers.push({ x: rng.range(320, VIEW_W - 20), y: rng.range(200, 690), c: rng.pick(['#e8a0b4', '#f5d76e', '#c9a0e8', '#ffffff']) });
  }
  const mushrooms = [];
  for (let i = 0; i < 9; i += 1) {
    mushrooms.push({ x: rng.range(340, VIEW_W - 40), y: rng.range(240, 680) });
  }
  const grass = [];
  for (let i = 0; i < 90; i += 1) {
    grass.push({ x: rng.range(310, VIEW_W - 10), y: rng.range(180, 700) });
  }
  const logs = [];
  for (let i = 0; i < 4; i += 1) {
    logs.push({ x: rng.range(380, VIEW_W - 120), y: rng.range(280, 640), a: rng.range(-0.4, 0.4), len: rng.range(60, 110) });
  }
  const clouds = [];
  for (let i = 0; i < 6; i += 1) {
    clouds.push({ x: rng.range(0, VIEW_W), y: rng.range(30, 130), s: rng.range(0.7, 1.5), v: rng.range(2, 5) });
  }
  const birds = [];
  for (let i = 0; i < 5; i += 1) {
    birds.push({ x: rng.range(0, VIEW_W), y: rng.range(60, 180), v: rng.range(14, 26), ph: rng.range(0, 6.28) });
  }
  const butterflies = [];
  for (let i = 0; i < 6; i += 1) {
    butterflies.push({ x: rng.range(360, VIEW_W - 60), y: rng.range(220, 480), ph: rng.range(0, 6.28), c: rng.pick(['#f5d76e', '#e8a0b4', '#ffffff']) });
  }
  const fireflies = [];
  for (let i = 0; i < 22; i += 1) {
    fireflies.push({ x: rng.range(320, VIEW_W - 20), y: rng.range(200, 660), ph: rng.range(0, 6.28) });
  }
  const fish = [];
  for (let i = 0; i < 5; i += 1) {
    fish.push({ x: rng.range(40, 260), y: rng.range(500, 680), ph: rng.range(0, 6.28) });
  }
  const rabbits = [];
  for (let i = 0; i < 3; i += 1) {
    rabbits.push({ x: 560 + i * 180, y: 320 + i * 90, seed: i + 1, caught: false, respawnAt: 0, hop: 0 });
  }
  return {
    farTrees, trees, rocks, bushes, flowers, mushrooms, grass, logs,
    clouds, birds, butterflies, fireflies, fish, rabbits,
  };
}

// Ambient yang bergerak dengan waktu dunia (bukan wall clock): awan
// bergeser, burung terbang, ikan melompat berkala, hujan turun sesekali.
// Hujan: gerimis sore di tiap siklus siang (inDay 29-58 dari DAY_LEN) —
// cukup sering untuk kelihatan di shot siang, tidak di tiap frame.
export function ambientAt(state, t) {
  const inDay = t % DAY_LEN;
  return {
    raining: inDay >= 29 && inDay < 58,
    rainSeed: Math.floor(t / DAY_LEN),
  };
}

export function swayOf(seed, t) {
  return Math.sin(t * 0.9 + seed) * 0.06;
}

export function hashSway(x, t) {
  return Math.sin(t * 1.1 + hash2(Math.floor(x), 7) * 6.28) * 3;
}
