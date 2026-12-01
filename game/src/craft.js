// Senja Rimba v2 — crafting: 4 resep + masak. Semua craft instan saat
// tombol ditekan (tidak ada antrean), tapi butuh bahan dan — untuk api /
// pagar — posisi pemain (api di depan pemain, pagar di sekelilingnya).
import { RECIPES, FIRE_WARM_RADIUS, LAKE, VIEW_W, VIEW_H, GROUND_TOP, clamp } from './config.js';
import { invHas, invSpend } from './inventory.js';

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}

export function canCraft(state, id) {
  const r = recipeById(id);
  if (!r) return false;
  if (id === 'axe' && state.player.hasAxe) return false;
  if (id === 'torch' && state.player.hasTorch) return false;
  return invHas(state.inv, r.cost);
}

// Menjalankan craft. Mengembalikan string event ('craft-axe', dst.) atau null.
export function applyCraft(state, id) {
  const r = recipeById(id);
  if (!r || !canCraft(state, id)) return null;
  invSpend(state.inv, r.cost);
  const p = state.player;
  if (id === 'axe') {
    p.hasAxe = true;
    return 'craft-axe';
  }
  if (id === 'torch') {
    p.hasTorch = true;
    return 'craft-torch';
  }
  if (id === 'fire') {
    let fx = p.x + p.face * 64;
    let fy = Math.min(p.y + 10, 690);
    // Jangan bangun api di danau (kiri bawah): geser ke tepi darat.
    if (fy > LAKE.y0 - 8 && fx < LAKE.x1 + 8) fx = LAKE.x1 + 24;
    fx = clamp(fx, 40, VIEW_W - 40);
    fy = clamp(fy, GROUND_TOP + 20, VIEW_H - 40);
    state.fires.push({ x: fx, y: fy, born: state.t });
    return 'craft-fire';
  }
  if (id === 'fence') {
    // Pagar duri: 3 tiang setengah lingkaran menghadap arah pandang.
    for (let i = -1; i <= 1; i += 1) {
      const a = (p.face > 0 ? 0 : Math.PI) + i * 0.5;
      state.fences.push({
        x: p.x + Math.cos(a) * 52,
        y: p.y + Math.sin(a) * 26,
        hp: 3,
      });
    }
    return 'craft-fence';
  }
  return null;
}

// Masak daging mentah jadi matang — hanya dekat api unggun.
export function cookNearFire(state) {
  if (state.inv.rawMeat < 1) return null;
  for (const f of state.fires) {
    const dx = f.x - state.player.x;
    const dy = f.y - state.player.y;
    if (dx * dx + dy * dy < FIRE_WARM_RADIUS * FIRE_WARM_RADIUS) {
      state.inv.rawMeat -= 1;
      state.inv.cookedMeat += 1;
      state.score += 3;
      return 'cook';
    }
  }
  return null;
}

export function eatBerry(state) {
  if (state.inv.berry < 1) return false;
  state.inv.berry -= 1;
  state.player.hunger = Math.min(100, state.player.hunger + 12);
  return true;
}

export function eatCooked(state) {
  if (state.inv.cookedMeat < 1) return false;
  state.inv.cookedMeat -= 1;
  state.player.hunger = Math.min(100, state.player.hunger + 30);
  return true;
}
