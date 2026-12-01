// Senja Rimba v2 — pemain: gerak, arah pandang, target interaksi, dan
// progres menebang/memungut. Pemain tidak boleh masuk danau dan tidak
// boleh menembus semak duri (duri melukai saat disentuh).
import {
  PLAYER_SPEED, PLAYER_RADIUS, INTERACT_RANGE, LAKE, GROUND_TOP,
  CHOP_TIME_AXE, CHOP_TIME_HAND, ROCK_TIME, VIEW_W, VIEW_H,
  THORN_TOUCH_DAMAGE, THORN_TOUCH_COOLDOWN, clamp, dist2,
} from './config.js';

export function createPlayer(x, y) {
  return {
    x, y, face: 1,
    hp: 100, hunger: 100, warmth: 100,
    hasAxe: false, hasTorch: false,
    chopTarget: null, chopProgress: 0,
    thornCooldown: 0, moving: false,
  };
}

// Target interaksi terdekat DALAM maxDist (default jangkauan interaksi).
// Dipakai holdInteract (jarak dekat) dan pilot (tanpa batas, navigasi).
export function nearestTarget(state, maxDist) {
  const range = maxDist === undefined ? INTERACT_RANGE : maxDist;
  const p = state.player;
  let best = null;
  let bestD = range * range;
  const consider = (kind, ref, x, y) => {
    const d = dist2(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = { kind, ref, x, y };
    }
  };
  for (const t of state.trees) if (t.alive) consider('tree', t, t.x, t.y);
  for (const r of state.rocks) if (!r.spent) consider('rock', r, r.x, r.y);
  for (const b of state.bushes) if (b.berries > 0) consider('bush', b, b.x, b.y);
  for (const r of state.rabbits) if (!r.caught) consider('rabbit', r, r.x, r.y);
  for (const t of state.thorns) if (!t.dead) consider('thorn', t, t.x, t.y);
  return best;
}

export function movePlayer(state, dt, mx, my) {
  const p = state.player;
  p.moving = mx !== 0 || my !== 0;
  if (!p.moving) return;
  const len = Math.hypot(mx, my) || 1;
  let nx = p.x + (mx / len) * PLAYER_SPEED * dt;
  let ny = p.y + (my / len) * PLAYER_SPEED * dt;
  if (mx !== 0) p.face = mx > 0 ? 1 : -1;
  // Batas darat: jangan masuk danau (kiri bawah) dan jangan keluar layar.
  if (ny > LAKE.y0 - 8 && nx < LAKE.x1 + 8) {
    if (p.y <= LAKE.y0 - 8) ny = p.y;
    else nx = p.x;
    if (ny > LAKE.y0 - 8) ny = LAKE.y0 - 8;
  }
  nx = clamp(nx, 24, VIEW_W - 24);
  ny = clamp(ny, GROUND_TOP + 10, VIEW_H - 24);
  // Duri menghalangi: dorong pemain keluar dari rumpun duri (yang hidup).
  for (const t of state.thorns) {
    if (t.dead) continue;
    const d2 = dist2(nx, ny, t.x, t.y);
    if (d2 < (PLAYER_RADIUS + 20) * (PLAYER_RADIUS + 20)) {
      const d = Math.sqrt(d2) || 1;
      nx = t.x + ((nx - t.x) / d) * (PLAYER_RADIUS + 20);
      ny = t.y + ((ny - t.y) / d) * (PLAYER_RADIUS + 20);
      if (p.thornCooldown <= 0) {
        p.hp -= THORN_TOUCH_DAMAGE;
        p.thornCooldown = THORN_TOUCH_COOLDOWN;
        state.events.push({ kind: 'thorn-hurt', t: state.t });
      }
    }
  }
  // Dorongan bisa keluar batas — clamp ulang.
  nx = clamp(nx, 24, VIEW_W - 24);
  ny = clamp(ny, GROUND_TOP + 10, VIEW_H - 24);
  p.x = nx;
  p.y = ny;
  p.thornCooldown = Math.max(0, p.thornCooldown - dt);
  // Jejak kaki saat berjalan di darat.
  state.stepAcc = (state.stepAcc || 0) + dt;
  if (state.stepAcc > 0.35) {
    state.stepAcc = 0;
    state.footprints.push({ x: p.x, y: p.y + 12, born: state.t });
    if (state.footprints.length > 40) state.footprints.shift();
  }
}

// Progres interaksi saat tombol E ditahan. Mengembalikan event atau null.
export function holdInteract(state, dt) {
  const p = state.player;
  const target = nearestTarget(state);
  if (!target) {
    p.chopTarget = null;
    p.chopProgress = 0;
    return null;
  }
  if (p.chopTarget !== target.ref) {
    p.chopTarget = target.ref;
    p.chopProgress = 0;
    p.warnedThorn = false;
  }
  if (target.kind === 'bush') {
    state.inv.berry += target.ref.berries;
    const n = target.ref.berries;
    target.ref.berries = 0;
    state.score += n;
    p.chopTarget = null;
    return 'gather-berry';
  }
  if (target.kind === 'rabbit') {
    if (target.ref.caught) { p.chopTarget = null; return null; }
    state.inv.rawMeat += 1;
    target.ref.caught = true;
    target.ref.respawnAt = state.t + 20;
    state.score += 5;
    p.chopTarget = null;
    return 'gather-rabbit';
  }
  if (target.kind === 'thorn') {
    if (target.ref.dead) { p.chopTarget = null; return null; }
    // Menebas duri butuh kapak; tanpa kapak tidak bisa (peringatan sekali).
    // Obor = api di tangan: membakar duri 2x lebih cepat.
    if (!p.hasAxe) {
      if (!p.warnedThorn) {
        p.warnedThorn = true;
        return 'thorn-need-axe';
      }
      return null;
    }
    p.chopProgress += dt;
    if (p.chopProgress >= (p.hasTorch ? 0.6 : 1.2)) {
      target.ref.dead = true;
      state.score += 2;
      p.chopTarget = null;
      p.chopProgress = 0;
      return 'clear-thorn';
    }
    return null;
  }
  const need = target.kind === 'tree'
    ? (p.hasAxe ? CHOP_TIME_AXE : CHOP_TIME_HAND)
    : ROCK_TIME;
  p.chopProgress += dt;
  if (p.chopProgress >= need) {
    p.chopTarget = null;
    p.chopProgress = 0;
    if (target.kind === 'tree') {
      target.ref.alive = false;
      state.stumps.push({ x: target.ref.x, y: target.ref.y, born: state.t });
      state.inv.wood += 3;
      state.woodGathered += 3;
      state.score += 3;
      return 'gather-wood';
    }
    target.ref.spent = true;
    state.inv.stone += 2;
    state.stoneGathered += 2;
    state.score += 2;
    return 'gather-stone';
  }
  return null;
}
