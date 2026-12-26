// Vòng chọn phép: a radial picker of round buttons around a dark disc.
// The game feeds it raw mouse movement (pointer lock), or hover and taps.
//
//   const wheel = makeWheel({ onPick, onClose });
//   wheel.open({ title, items, current });   // items: [{ id, name, desc?, color, icon }]
//
// Only one wheel is on screen at a time; the DOM and <style> are created once.
import { viewW, viewH } from './screen.js';

const MAX_ITEMS = 26;
const DEAD = 0.18;        // virtual pointer length (in radii) that keeps the highlight
const OUTER_FROM = 0.61;  // pointer length from which the outer ring is used

const CSS = `
#wheel { position: fixed; inset: 0; z-index: 30; background: rgb(8 10 13 / .3); color: var(--ink, #f4f1ea); font: 500 14px/1.35 system-ui, sans-serif; user-select: none; -webkit-user-select: none; animation: wheel-in .12s ease-out both; }
#wheel [hidden] { display: none !important; }
#wheel-title, #wheel-hint { position: absolute; left: 0; right: 0; text-align: center; pointer-events: none; text-shadow: 0 1px 4px #000; }
#wheel-title { padding: 0 16px; font-size: clamp(18px, calc(var(--R, 150px) * .13), 26px); font-weight: 800; letter-spacing: -.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#wheel-hint { font-size: 13px; font-weight: 600; color: var(--dim, #a9a79f); white-space: nowrap; }
#wheel-disc { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); border-radius: 50%; background: rgb(17 20 24 / .8); box-shadow: inset 0 0 0 1px rgb(255 255 255 / .14), 0 14px 44px rgb(0 0 0 / .5); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); animation: wheel-disc .12s ease-out both; }
#wheel-pointer { position: absolute; left: calc(50% + var(--px, 0) * var(--R, 150px)); top: calc(50% + var(--py, 0) * var(--R, 150px)); width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px rgb(0 0 0 / .55), 0 0 8px rgb(255 255 255 / .8); pointer-events: none; }
#wheel-center { position: absolute; left: 50%; top: 50%; width: var(--cw, 120px); transform: translate(-50%, -50%); display: grid; gap: 4px; justify-items: center; text-align: center; pointer-events: none; }
#wheel-name { font-size: clamp(15px, calc(var(--R, 150px) * .15), 28px); font-weight: 800; line-height: 1.12; letter-spacing: -.01em; text-shadow: 0 2px 6px #000; overflow-wrap: anywhere; }
#wheel-desc { font-size: clamp(12px, calc(var(--R, 150px) * .085), 16px); line-height: 1.3; color: var(--dim, #a9a79f); text-shadow: 0 1px 3px #000; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
#wheel.many #wheel-name { font-size: clamp(13px, calc(var(--R, 150px) * .12), 22px); }
#wheel.many #wheel-desc { font-size: clamp(11px, calc(var(--R, 150px) * .075), 14px); -webkit-line-clamp: 2; }
#wheel .w { position: absolute; display: grid; place-items: center; margin: 0; padding: 0; border: 0; border-radius: 50%; cursor: pointer; background: rgb(24 27 33 / .92); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--c) 70%, transparent), 0 4px 12px rgb(0 0 0 / .4); transform: translate(-50%, -50%); transition: transform .1s, background .1s, box-shadow .1s; }
#wheel .w.on { z-index: 1; transform: translate(-50%, -50%) scale(1.14); background: color-mix(in srgb, var(--c) 40%, #15181d); box-shadow: inset 0 0 0 2px var(--c), 0 0 0 3px rgb(255 255 255 / .85), 0 0 22px var(--c); }
#wheel .w img { width: 64%; height: 64%; object-fit: contain; pointer-events: none; filter: drop-shadow(0 1px 2px rgb(0 0 0 / .6)); }
#wheel .w .dot { width: 40%; height: 40%; border-radius: 50%; background: var(--c); }
#wheel .w .k { position: absolute; left: 14%; top: 10%; font-size: max(10px, calc(var(--R, 150px) * .09)); font-weight: 800; line-height: 1; color: rgb(255 255 255 / .85); text-shadow: 0 1px 2px #000; pointer-events: none; }
@keyframes wheel-in { from { opacity: 0; } }
@keyframes wheel-disc { from { opacity: 0; transform: translate(-50%, -50%) scale(.9); } }
@media (pointer: coarse) { #wheel-hint, #wheel-pointer, #wheel .w .k { display: none; } }
@media (prefers-reduced-motion: reduce) { #wheel, #wheel-disc { animation: none; } #wheel .w, #wheel .w.on { transition: none; } }
`;

let dom = null;
let active = null; // state of the wheel currently on screen

function ensureDom() {
  if (dom) return dom;
  const style = document.createElement('style');
  style.id = 'wheel-style';
  style.textContent = CSS;
  document.head.append(style);

  const root = document.createElement('div');
  root.id = 'wheel';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.innerHTML =
    '<div id="wheel-title"></div>' +
    '<div id="wheel-disc"><div id="wheel-pointer"></div>' +
    '<div id="wheel-center"><b id="wheel-name"></b><small id="wheel-desc"></small></div></div>' +
    '<div id="wheel-hint">1-9 hoặc Enter để chọn / Esc để đóng</div>';
  document.body.append(root);

  dom = {
    root,
    title: root.querySelector('#wheel-title'),
    disc: root.querySelector('#wheel-disc'),
    name: root.querySelector('#wheel-name'),
    desc: root.querySelector('#wheel-desc'),
    hint: root.querySelector('#wheel-hint'),
  };
  // A click on the dimmed backdrop (not on the disc) closes the wheel.
  root.addEventListener('click', (e) => {
    if (e.target === root && active) active.ctl.close();
  });
  window.addEventListener('resize', () => {
    if (active) layout(active);
  });
  return dom;
}

// Ring layout: up to 9 items on one ring; more than 9 split into an inner and an outer ring.
function ringsFor(n) {
  const rings = [];
  if (n === 0) return rings;
  const add = (idx, r, dMax) => {
    const k = idx.length;
    const d = k === 1 ? dMax : Math.min(dMax, 2 * r * Math.sin(Math.PI / k) * 0.85);
    rings.push({ idx, r, d });
  };
  const all = Array.from({ length: n }, (_, i) => i);
  if (n <= 9) {
    add(all, 0.66, 0.4);
  } else {
    const half = Math.floor(n / 2);
    add(all.slice(0, half), 0.5, 0.22);
    add(all.slice(half), 0.81, 0.31);
  }
  return rings;
}

function angleOf(ring, j) {
  // Item 0 sits at the top; the rest go clockwise.
  return -Math.PI / 2 + (j * 2 * Math.PI) / ring.idx.length;
}

function layout(st) {
  const { root, title, disc, hint } = dom;
  const vw = viewW();
  const vh = viewH();
  const R = Math.round(Math.max(96, Math.min(0.46 * Math.min(vw, vh), (vh - 130) / 2, 210)));
  st.R = R;
  root.style.setProperty('--R', R + 'px');
  disc.style.width = 2 * R + 'px';
  disc.style.height = 2 * R + 'px';
  title.style.top = Math.max(8, vh / 2 - R - 46) + 'px';
  hint.style.top = Math.min(vh - 28, vh / 2 + R + 12) + 'px';

  let hole = Infinity;
  for (const ring of st.rings) {
    hole = Math.min(hole, ring.r - ring.d / 2);
    ring.idx.forEach((i, j) => {
      const a = angleOf(ring, j);
      const b = st.btns[i];
      b.style.left = R * (1 + ring.r * Math.cos(a)) + 'px';
      b.style.top = R * (1 + ring.r * Math.sin(a)) + 'px';
      b.style.width = R * ring.d + 'px';
      b.style.height = R * ring.d + 'px';
    });
  }
  if (!Number.isFinite(hole)) hole = 0.4;
  root.style.setProperty('--cw', Math.round(2 * hole * R * 0.92) + 'px');
  updatePointer(st);
}

function updatePointer(st) {
  dom.disc.style.setProperty('--px', String(st.px));
  dom.disc.style.setProperty('--py', String(st.py));
}

// Put the virtual pointer on item i (at its ring radius), so the dot sits on the button.
function aimAt(st, i) {
  const p = st.pos[i];
  if (!p) return;
  const a = angleOf(p.ring, p.j);
  st.px = p.ring.r * Math.cos(a);
  st.py = p.ring.r * Math.sin(a);
}

// Which item the virtual pointer points at (ring chosen by its length).
function indexFromPointer(st) {
  const len = Math.hypot(st.px, st.py);
  const ring = st.rings.length > 1 && len >= OUTER_FROM ? st.rings[1] : st.rings[0];
  if (!ring) return -1;
  const k = ring.idx.length;
  let t = Math.atan2(st.py, st.px) + Math.PI / 2;
  t = ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const j = Math.round(t / ((2 * Math.PI) / k)) % k;
  return ring.idx[j];
}

function showCenter(it) {
  dom.name.textContent = it ? String(it.name ?? it.id) : '';
  dom.desc.textContent = it && it.desc ? String(it.desc) : '';
  dom.desc.hidden = !(it && it.desc);
}

function setSel(st, i, aim) {
  if (i < 0 || i >= st.items.length) return;
  if (st.sel !== i) {
    const old = st.btns[st.sel];
    if (old) old.classList.remove('on');
    st.sel = i;
    st.btns[i].classList.add('on');
    showCenter(st.items[i]);
    if (old && st.onMove) st.onMove(i); // not for the first highlight of an opening
  }
  if (aim) {
    aimAt(st, i);
    updatePointer(st);
  }
}

function makeButton(st, it, i) {
  const b = document.createElement('button');
  b.type = 'button';
  b.tabIndex = -1;
  b.className = 'w';
  b.style.setProperty('--c', it.color || '#ffffff');
  b.setAttribute('aria-label', String(it.name ?? it.id));
  if (it.icon) {
    const img = document.createElement('img');
    img.src = it.icon;
    img.alt = '';
    img.draggable = false;
    b.append(img);
  } else {
    const dot = document.createElement('i');
    dot.className = 'dot';
    b.append(dot);
  }
  if (i < 9) {
    const k = document.createElement('span');
    k.className = 'k';
    k.textContent = String(i + 1);
    b.append(k);
  }
  b.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse' && st.open) setSel(st, i, true);
  });
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!st.open) return;
    setSel(st, i, true);
    confirmSt(st);
  });
  return b;
}

function openSt(st, { title = '', items = [], current } = {}) {
  if (active && active !== st) active.ctl.close();
  ensureDom();
  if (items.length > MAX_ITEMS) {
    console.warn(`wheel: ${items.length} items, only the first ${MAX_ITEMS} are shown`);
  }
  st.items = items.slice(0, MAX_ITEMS);
  st.session++;
  dom.root.classList.toggle('many', st.items.length > 9);
  st.rings = ringsFor(st.items.length);
  st.pos = [];
  st.rings.forEach((ring) => ring.idx.forEach((i, j) => { st.pos[i] = { ring, j }; }));

  for (const b of st.btns) b.remove();
  st.btns = st.items.map((it, i) => makeButton(st, it, i));
  for (const b of st.btns) dom.disc.append(b);

  st.sel = -1;
  st.px = 0;
  st.py = 0;
  active = st;
  st.open = true;
  dom.root.hidden = false;
  dom.title.textContent = title;
  dom.title.hidden = !title;
  dom.root.setAttribute('aria-label', title || 'Chọn');
  layout(st);

  if (st.items.length) {
    const cur = st.items.findIndex((it) => it.id === current);
    setSel(st, cur < 0 ? 0 : cur, true);
  } else {
    showCenter(null);
  }
}

function closeSt(st) {
  if (!st.open) return;
  st.open = false;
  st.sel = -1;
  if (active === st) active = null;
  dom.root.hidden = true;
  for (const b of st.btns) b.remove();
  st.btns = [];
  if (st.onClose) st.onClose();
}

function confirmSt(st) {
  if (!st.open) return false;
  const it = st.items[st.sel];
  if (!it) {
    closeSt(st);
    return false;
  }
  const session = st.session;
  if (st.onPick) st.onPick(it.id);
  // If onPick opened the wheel again, leave that new session alone.
  if (st.open && st.session === session) closeSt(st);
  return true;
}

function moveSt(st, dx, dy) {
  if (!st.open) return;
  const span = (st.R || 150) * 1.1; // raw pixels from the centre to the rim
  st.px += dx / span;
  st.py += dy / span;
  const len = Math.hypot(st.px, st.py);
  if (len > 1) {
    st.px /= len;
    st.py /= len;
  }
  updatePointer(st);
  if (Math.hypot(st.px, st.py) >= DEAD) {
    const i = indexFromPointer(st);
    if (i >= 0) setSel(st, i, false);
  }
}

function stepSt(st, d) {
  const n = st.items.length;
  if (!n) return;
  const i = st.sel < 0 ? 0 : (st.sel + d + n) % n;
  setSel(st, i, true);
}

function keySt(st, code) {
  if (!st.open) return false;
  switch (code) {
    case 'Escape':
      closeSt(st);
      return true;
    case 'Enter':
    case 'NumpadEnter':
    case 'Space':
      confirmSt(st);
      return true;
    case 'ArrowLeft':
    case 'ArrowUp':
      stepSt(st, -1);
      return true;
    case 'ArrowRight':
    case 'ArrowDown':
      stepSt(st, 1);
      return true;
  }
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  if (m) {
    const i = Number(m[1]) - 1;
    if (i < st.items.length) {
      setSel(st, i, true);
      confirmSt(st);
      return true;
    }
  }
  return false;
}

export function makeWheel({ onPick, onClose, onMove } = {}) {
  ensureDom();
  const st = {
    ctl: null,
    open: false,
    items: [],
    rings: [],
    pos: [],
    btns: [],
    sel: -1,
    px: 0,
    py: 0,
    R: 150,
    session: 0,
    onPick,
    onClose,
    onMove,
  };
  st.ctl = {
    open: (opts) => openSt(st, opts),
    close: () => closeSt(st),
    isOpen: () => st.open,
    move: (dx, dy) => moveSt(st, dx, dy),
    confirm: () => confirmSt(st),
    key: (code) => keySt(st, code),
  };
  return st.ctl;
}
