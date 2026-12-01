// Senja Rimba v2 — inventory: 5 slot yang terlihat di HUD.
// Slot: kayu, batu, beri, daging mentah, daging matang. Obor bukan slot —
// status di pemain (hasTorch), tampil sebagai badge di hotbar.
// Kapak bukan item — status (punya/belum) yang tampil sebagai badge.
export function createInventory() {
  return { wood: 0, stone: 0, berry: 0, rawMeat: 0, cookedMeat: 0 };
}

export function invAdd(inv, kind, n) {
  inv[kind] = (inv[kind] || 0) + n;
}

export function invHas(inv, cost) {
  for (const k of Object.keys(cost)) {
    if ((inv[k] || 0) < cost[k]) return false;
  }
  return true;
}

export function invSpend(inv, cost) {
  if (!invHas(inv, cost)) return false;
  for (const k of Object.keys(cost)) inv[k] -= cost[k];
  return true;
}

export function invTotal(inv) {
  return inv.wood + inv.stone + inv.berry + inv.rawMeat + inv.cookedMeat;
}

export const SLOT_DEFS = [
  { kind: 'wood', label: 'Kayu', color: '#a9713d' },
  { kind: 'stone', label: 'Batu', color: '#9aa0a6' },
  { kind: 'berry', label: 'Beri', color: '#c94f6d' },
  { kind: 'rawMeat', label: 'Daging', color: '#d97b6c' },
  { kind: 'cookedMeat', label: 'Masak', color: '#e8a34c' },
];
