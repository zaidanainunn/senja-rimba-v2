// Senja Rimba v2 — input keyboard: WASD/panah gerak, E tahan untuk
// kumpul/tebang, 1-4 craft, Q masak, F makan beri, R makan masak,
// Enter mulai/ulang, P jeda, M bisu. Edge-triggered untuk aksi sekali tekan.
export function createInput() {
  const held = new Set();
  const pressed = new Set();
  // Hitung tombol per aksi: W dan ArrowUp berbagi 'up' — lepas satu tidak
  // boleh menghapus aksi selama tombol satunya masih ditahan. e.repeat
  // diabaikan supaya hitungan tidak mengembang saat tombol ditahan.
  const counts = new Map();
  const map = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    KeyE: 'interact',
    Digit1: 'craft-1', Digit2: 'craft-2', Digit3: 'craft-3', Digit4: 'craft-4',
    KeyQ: 'cook', KeyF: 'eat-berry', KeyR: 'eat-cooked', KeyC: 'craft-panel',
    Enter: 'confirm', Space: 'confirm', KeyP: 'pause', KeyM: 'mute',
  };
  function onDown(e) {
    const a = map[e.code];
    if (!a || e.repeat) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!held.has(a)) pressed.add(a);
    counts.set(a, (counts.get(a) || 0) + 1);
    held.add(a);
  }
  function onUp(e) {
    const a = map[e.code];
    if (!a) return;
    const n = (counts.get(a) || 1) - 1;
    if (n <= 0) {
      counts.delete(a);
      held.delete(a);
    } else {
      counts.set(a, n);
    }
  }
  // Alt-tab saat tombol ditahan: keyup tidak sampai — bersihkan semua
  // status supaya karakter tidak jalan / kumpul sendiri.
  function onBlur() {
    held.clear();
    counts.clear();
    pressed.clear();
  }
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', () => { if (document.hidden) onBlur(); });
  return {
    // Vektor gerak dari tombol yang ditahan.
    move() {
      let mx = 0;
      let my = 0;
      if (held.has('left')) mx -= 1;
      if (held.has('right')) mx += 1;
      if (held.has('up')) my -= 1;
      if (held.has('down')) my += 1;
      return { mx, my };
    },
    interactHeld() {
      return held.has('interact');
    },
    // Aksi sekali tekan sejak frame lalu; mengosongkan antrean.
    takePressed() {
      const out = new Set(pressed);
      pressed.clear();
      return out;
    },
  };
}

// Versi headless untuk sim-test: input dibuat dari perintah, bukan keyboard.
export function createScriptedInput() {
  let mx = 0;
  let my = 0;
  let interact = false;
  const pressed = new Set();
  return {
    setMove(x, y) { mx = x; my = y; },
    setInteract(v) { interact = v; },
    press(a) { pressed.add(a); },
    move() { return { mx, my }; },
    interactHeld() { return interact; },
    takePressed() {
      const out = new Set(pressed);
      pressed.clear();
      return out;
    },
  };
}
