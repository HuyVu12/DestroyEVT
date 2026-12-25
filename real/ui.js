// What lies over the picture: the belt with what you carry, the bag (what to take along) and the menu.
import { SPELLS } from './magic.js';
import { FUSIONS, isFusion } from './fusion.js';
import { emblem } from './arsenal.js';

const $ = (id) => document.getElementById(id);
const el = (tag, className, html = '') => Object.assign(document.createElement(tag), { className, innerHTML: html });

export const ITEMS = {
  hammer: ['Búa tạ', 'Đập sát người, rất nặng tay'],
  pistol: ['Súng lục', 'Bắn từng viên, chuẩn'],
  rifle: ['Súng AK', 'Giữ để bắn liên tục'],
  shotgun: ['Shotgun', 'Chùm đạn, mạnh ở gần'],
  bazooka: ['Bazooka', 'Rocket nổ to, bay thẳng'],
  grenade: ['Lựu đạn', 'Ném vòng cung'],
  book: ['Sách phép', 'Mở ra để dùng phép'],
  minigun: ['Súng 6 nòng', 'Quay nòng rồi xả đạn'],
  launcher: ['Phóng lựu', 'Bắn lựu đạn liên tiếp'],
  laser: ['Súng laser', 'Giữ để cắt và đốt nóng'],
  charge: ['Mìn hẹn giờ', 'Dính vào vật, đếm ngược'],
  chainsaw: ['Cưa máy', 'Giữ sát vật để cưa'],
  bow: ['Cung ánh sáng', 'Giữ để giương, tên xuyên tường'],
  blade: ['Kiếm khí', 'Chém ra lưỡi khí bay xa'],
  thunder: ['Búa sấm', 'Ném đi, sét giáng, tự bay về'],
  wand: ['Đũa phép', 'Giữ để bắn tia phép'],
  zap: ['Trượng sét', 'Giữ để phóng sét lan'],
  frost: ['Trượng băng', 'Giữ để phun băng giòn'],
  drake: ['Trượng rồng', 'Giữ để khè lửa'],
  gauntlet: ['Găng trọng lực', 'Giữ để hút, thả để ném'],
  sniper: ['Súng bắn tỉa', 'Một viên nặng xuyên cả hàng, kéo chốt'],
  flamer: ['Súng phun lửa', 'Giữ để phun lửa, đốt và thiêu xuyên'],
  railgun: ['Pháo điện từ', 'Giữ để nạp 3 mức, tia xuyên hàng và nổ'],
};
const ROOM = { weapons: 9, spells: SPELLS.length }; // every spell may come along: the wheel holds them all
const ALL = { weapons: Object.keys(ITEMS), spells: SPELLS.map((s) => s.id) };
const FIRST = { weapons: ['hammer', 'rifle', 'bazooka', 'grenade', 'book', 'minigun', 'launcher', 'laser', 'chainsaw'], spells: SPELLS.map((s) => s.id) };

const NOTES = {
  fire: 'Quả cầu lửa nổ to', hole: 'Hút mọi thứ rồi nén nổ', meteor: 'Đá trời rơi xuống', bolt: 'Sét đánh lan', ice: 'Gai băng trồi lên',
  storm: 'Vòi rồng cuốn đi', float: 'Nhấc bổng rồi thả rơi', shock: 'Sóng đẩy văng', ray: 'Cột sáng quét phá', quake: 'Đất nứt, nhà rung',
  wave: 'Tường nước cuốn phăng', dragon: 'Rồng lửa bay lượn', giant: 'Nắm đấm trời giáng', swords: 'Mưa kiếm ánh sáng', volcano: 'Núi lửa phun đá',
  nova: 'Nổ sao chói loà', still: 'Ngưng đọng rồi vỡ tung', golem: 'Người đá giáng hai tay', firenado: 'Cột lửa cuốn mọi thứ',
  acid: 'Giọt xanh ăn mòn', nuke: 'Chớp loá, mây nấm',
};
// a fusion (held by the book, not in the bag) is named and coloured like a spell
const spellOf = (id) => SPELLS.find((s) => s.id === id) ?? FUSIONS.find((f) => f.id === id);
const tone = (id) => '#' + spellOf(id).color.toString(16).padStart(6, '0');
const nameOf = (kind, id) => (kind === 'weapons' ? ITEMS[id][0] : spellOf(id).name);
const marks = {};
const pictureOf = (kind, id) => (kind === 'weapons' ? `assets/ui/${id}.webp` : (marks[id] ??= emblem(id, tone(id))));

/**
 * `on`: take(weapon) from the belt, pick(weapon), choose() the spell, pause(on), resume(byHand), click(). `saved` holds what was carried last time.
 * Returned `carried` is what may be used right now; empty places are null.
 */
export function makeUi({ saved, save, on }) {
  const carried = Object.fromEntries(Object.keys(ROOM).map((kind) => {
    const list = (Array.isArray(saved[kind]) ? saved[kind] : FIRST[kind]).slice(0, ROOM[kind]);
    // places that did not exist when this was saved are filled with the usual things
    for (const id of FIRST[kind]) if (list.length < ROOM[kind] && !list.includes(id)) list.push(id);
    const good = Array.from({ length: ROOM[kind] }, (_, i) => (ALL[kind].includes(list[i]) && list.indexOf(list[i]) === i ? list[i] : null));
    return [kind, good.some(Boolean) ? good : [...FIRST[kind]]];
  }));
  const chosen = { weapons: 0, spells: 0 }; // the place that gives way when all are taken
  const now = { weapons: null, spells: null }; // in hand

  /** One place on the belt or in the bag. */
  const place = (kind, id, label, press) => {
    const b = el('button', `place ${kind}`, id ? `<img src="${pictureOf(kind, id)}" alt="" draggable="false">` : '');
    b.type = 'button';
    if (label) b.append(el('span', 'key', label));
    b.setAttribute('aria-label', id ? nameOf(kind, id) : 'Ô trống');
    if (kind === 'spells' && id) b.style.setProperty('--tone', tone(id));
    b.addEventListener('click', () => { on.click(); press(); b.blur(); });
    return b;
  };

  // ---------- belt ----------
  const belts = { weapons: $('weapons'), spells: $('spells') }, bagButton = $('open-bag');
  function drawBelt() {
    belts.weapons.querySelectorAll('.place:not(#open-bag)').forEach((b) => b.remove());
    bagButton.before(...carried.weapons.map((id, i) => {
      if (!id) return null;
      const b = place('weapons', id, i + 1, () => on.take(id));
      b.dataset.id = id;
      b.setAttribute('aria-pressed', id === now.weapons);
      return b;
    }).filter(Boolean));
  }
  /** Above the belt: the one magic set in the thing in hand; pressing it asks which. `item` as for the wheel, or null. */
  function badge(item) {
    belts.spells.hidden = !item;
    if (!item) return void belts.spells.replaceChildren();
    const b = el('button', 'place spells', `<img src="${item.icon}" alt="" draggable="false">`);
    b.type = 'button';
    b.dataset.id = item.id;
    b.setAttribute('aria-label', `Đổi phép: ${item.name}`);
    b.setAttribute('aria-pressed', 'true');
    b.style.setProperty('--tone', item.color);
    b.addEventListener('click', () => { on.click(); on.choose(); b.blur(); });
    belts.spells.replaceChildren(b);
  }
  let fading = 0;
  /** Name what was just chosen, for a moment. */
  function flash(text, color = '') {
    const label = $('held');
    label.textContent = text;
    label.style.color = color;
    label.classList.add('shown');
    clearTimeout(fading);
    fading = setTimeout(() => label.classList.remove('shown'), 1500);
  }
  function hold(kind, id) {
    now[kind] = id;
    if (kind === 'weapons') for (const b of belts.weapons.querySelectorAll('.place:not(#open-bag)')) b.setAttribute('aria-pressed', b.dataset.id === id);
    const spell = (kind === 'spells' || id === 'book') && now.spells;
    flash(spell ? nameOf('spells', now.spells) : nameOf(kind, id), spell ? tone(now.spells) : '');
  }

  // ---------- bag ----------
  const store = { weapons: $('store-weapons'), spells: $('store-spells') }, packed = { weapons: $('packed-weapons'), spells: $('packed-spells') };
  for (const kind in store) for (const id of ALL[kind]) {
    const b = el('button', `card ${kind}`, `<img src="${pictureOf(kind, id)}" alt="" draggable="false"><b>${nameOf(kind, id)}</b>${kind === 'weapons' ? `<small>${ITEMS[id][1]}</small>` : ''}<span class="tick" aria-hidden="true"></span>`);
    b.type = 'button';
    b.dataset.item = id;
    if (kind === 'spells') b.style.setProperty('--tone', tone(id));
    b.addEventListener('click', () => { on.click(); toggle(kind, id); });
    store[kind].append(b);
  }
  /** Take along or leave behind. With no place left the new one replaces the chosen one. */
  function toggle(kind, id) {
    const list = carried[kind], at = list.indexOf(id);
    if (at >= 0) {
      if (list.filter(Boolean).length === 1) return say(`Phải mang ít nhất một ${kind === 'weapons' ? 'món' : 'phép'}.`);
      list[at] = null;
      chosen[kind] = at;
      say(`Đã cất ${nameOf(kind, id)}.`);
    } else {
      const free = list[chosen[kind]] ? list.indexOf(null) : chosen[kind], to = free >= 0 ? free : chosen[kind], out = list[to];
      list[to] = id;
      if (out) chosen[kind] = to;
      say(out ? `${nameOf(kind, id)} thay cho ${nameOf(kind, out)}.` : `Đã mang ${nameOf(kind, id)}.`);
    }
    save(carried);
    drawBag();
    drawBelt();
  }
  const GUIDE = $('bag-note').textContent;
  const say = (text) => ($('bag-note').textContent = text);
  function drawBag() {
    for (const kind in store) {
      for (const b of store[kind].children) {
        const at = carried[kind].indexOf(b.dataset.item);
        b.setAttribute('aria-pressed', at >= 0);
        b.lastElementChild.textContent = at >= 0 ? (kind === 'weapons' ? at + 1 : '✓') : '';
      }
      const full = !carried[kind].includes(null);
      packed[kind].replaceChildren(...carried[kind].map((id, i) => {
        const b = place(kind, id, kind === 'weapons' ? i + 1 : '', () => { chosen[kind] = i; if (id) say(`Chọn món khác để thay ${nameOf(kind, id)}.`); drawBag(); });
        b.setAttribute('aria-pressed', i === chosen[kind] && (full || !id));
        return b;
      }));
    }
    $('spell-side').classList.toggle('idle', !carried.weapons.includes('book'));
  }

  // ---------- panels ----------
  const panels = { bag: $('bag'), menu: $('menu') };
  let byHand = true;
  const opened = () => Object.values(panels).find((p) => p.open);
  function open(name) {
    const before = opened();
    if (before === panels[name]) return;
    if (before) { before.dataset.swap = 'yes'; before.close(); }
    if (name === 'bag') {
      say(GUIDE);
      for (const kind in chosen) chosen[kind] = Math.max(0, carried[kind].indexOf(now[kind]));
      drawBag();
    }
    byHand = true;
    panels[name].showModal();
    panels[name].scrollTop = 0;
    on.pause(true);
    if (document.pointerLockElement) document.exitPointerLock();
  }
  const close = () => opened()?.close();
  for (const p of Object.values(panels)) {
    p.addEventListener('cancel', () => (byHand = false)); // Esc: the browser would not give the mouse back yet
    p.addEventListener('close', () => {
      if (p.dataset.swap) return void delete p.dataset.swap;
      // whatever was in hand may have stayed behind
      const { weapons, spells } = carried;
      if (!spells.includes(now.spells) && !isFusion(now.spells)) on.turn(ALL.spells.indexOf(spells[chosen.spells] ?? spells.find(Boolean)));
      if (!weapons.includes(now.weapons)) on.pick(weapons[chosen.weapons] ?? weapons.find(Boolean));
      on.pause(false);
      on.resume(byHand);
    });
    p.addEventListener('click', (e) => { if (e.target === p) p.close(); }); // beside the panel
  }
  for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => { on.click(); open(b.dataset.open); b.blur(); });
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => { on.click(); close(); });

  /** The next thing carried, `by` places further. */
  const next = (kind, by) => {
    const list = carried[kind].filter(Boolean), at = list.indexOf(now[kind]);
    return at < 0 ? list[0] : list[(at + by + list.length) % list.length];
  };
  /** The spells taken along, as choices for the wheel. */
  const spellChoices = () => carried.spells.filter(Boolean).map((id) => ({ id, name: nameOf('spells', id), desc: NOTES[id], color: tone(id), icon: pictureOf('spells', id) }));
  drawBelt();
  return { carried, spellChoices, say: flash, badge, hold, open, close, next, isOpen: (name) => (name ? panels[name].open : !!opened()) };
}
