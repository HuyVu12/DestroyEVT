// Recorded samples (CC0, see CREDITS.md) through a compressor and a short outdoor echo.
const SETS = { pistol: 4, rifle: 6, shotgun: 4, boom: 2, bazooka: 1, glass: 5, wood: 5, metal: 5, brick: 5, hit: 5, swing: 1, step: 4 };

let ctx, master, echo, muted = false, voices = 0;
const buffers = {};
const lastPlayed = {};
const files = Object.entries(SETS).flatMap(([name, n]) => Array.from({ length: n }, (_, i) => [name, `assets/sfx/${name}${i}.wav`]));
const downloads = files.map(([name, url]) => fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((data) => [name, data]).catch(() => [name, null]));

/** Browsers only allow audio after a user gesture. */
export function initAudio() {
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  master = ctx.createDynamicsCompressor();
  master.threshold.value = -10;
  master.ratio.value = 8;
  master.attack.value = 0.002;
  // a soft ceiling: several blasts at once get dense, never harsh
  const ceiling = ctx.createWaveShaper(), curve = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) curve[i] = Math.tanh(((i - 512) / 512) * 4 * 0.9) * 0.96;
  ceiling.curve = curve;
  const trim = ctx.createGain();
  trim.gain.value = 0.25; // the curve covers four times full scale
  master.connect(trim).connect(ceiling).connect(ctx.destination);
  const reverb = ctx.createConvolver();
  const ir = ctx.createBuffer(2, ctx.sampleRate * 1.4, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
  }
  reverb.buffer = ir;
  echo = ctx.createGain();
  echo.gain.value = 0.22;
  echo.connect(reverb).connect(master);
  for (const d of downloads)
    d.then(async ([name, data]) => data && (buffers[name] ||= []).push(await ctx.decodeAudioData(data.slice(0))));
}

export function toggleMute() {
  return (muted = !muted);
}

export function play(name, { vol = 1, rate = 1, wet = 0.5, gap = 0, delay = 0 } = {}) {
  const list = buffers[name];
  if (!ctx || muted || !list?.length || voices >= 28) return;
  if (gap && ctx.currentTime - (lastPlayed[name] || 0) < gap) return;
  lastPlayed[name] = ctx.currentTime;
  const src = ctx.createBufferSource(), g = ctx.createGain(), send = ctx.createGain();
  src.buffer = list[(Math.random() * list.length) | 0];
  src.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
  g.gain.value = vol;
  send.gain.value = wet;
  src.connect(g).connect(master);
  g.connect(send).connect(echo);
  voices++;
  src.onended = () => voices--;
  src.start(ctx.currentTime + delay);
}

// ---------- sounds made here ----------
let hiss;
const noise = () => {
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = ctx.createBufferSource();
  n.buffer = hiss;
  n.loop = true;
  return n;
};
/** Tone or, with type 'noise', air: it slides from one pitch (Hz) to another. */
export function sweep(from, to, time, vol, type = 'noise', delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, g = ctx.createGain();
  let src, pitch;
  if (type === 'noise') {
    src = noise();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    pitch = f.frequency;
    src.connect(f).connect(g);
  } else {
    src = ctx.createOscillator();
    src.type = type;
    pitch = src.frequency;
    src.connect(g);
  }
  pitch.setValueAtTime(from, t);
  pitch.exponentialRampToValueAtTime(to, t + time);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, time * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  g.connect(master);
  g.connect(echo);
  src.start(t);
  src.stop(t + time);
}

// layers of a running engine, beam, motor, storm: [wave, Hz, share]
const LOOPS = {
  saw: [['sawtooth', 58, 0.45], ['square', 117, 0.16], ['noise', 1700, 0.5]],
  laser: [['sawtooth', 160, 0.1], ['sine', 640, 0.2], ['noise', 5200, 0.25]],
  spin: [['sawtooth', 190, 0.16], ['triangle', 380, 0.25], ['noise', 2300, 0.3]],
  wind: [['noise', 380, 1.6], ['noise', 900, 0.6]],
  pull: [['sine', 41, 1], ['sine', 61, 0.6], ['noise', 150, 1.4]],
  float: [['sine', 220, 0.2], ['sine', 331, 0.16], ['noise', 700, 0.2]],
  charge: [['sine', 210, 0.3], ['triangle', 316, 0.18], ['noise', 1900, 0.2]],
  throb: [['sine', 58, 1], ['triangle', 117, 0.35]], // the pulse under a charge
  ready: [['sine', 1568, 0.22], ['sine', 2093, 0.16], ['noise', 7000, 0.25]], // brimming full
  bike: [['sawtooth', 78, 0.22], ['square', 39, 0.14], ['noise', 420, 0.55]],
  city: [['noise', 210, 1.1], ['noise', 1150, 0.14]],
};
const running = {}, wanted = {};
/** Keep a sound going: call it every frame. */
export function loop(kind, vol, pitch = 1) {
  if (vol > (wanted[kind]?.vol || 0)) wanted[kind] = { vol, pitch };
}
/** Once a frame: follow what was asked for, stop what no one asked for. */
export function mixLoops() {
  if (!ctx) return;
  for (const kind in LOOPS) {
    const { vol = 0, pitch = 1 } = (!muted && wanted[kind]) || {};
    delete wanted[kind];
    let r = running[kind];
    if (!r) {
      if (vol < 0.01) continue;
      r = running[kind] = { gain: ctx.createGain(), layers: [], quiet: 0 };
      r.gain.gain.value = 0;
      r.gain.connect(master);
      for (const [wave, hz, share] of LOOPS[kind]) {
        const g = ctx.createGain(), src = wave === 'noise' ? noise() : ctx.createOscillator();
        g.gain.value = share;
        if (wave === 'noise') {
          const f = ctx.createBiquadFilter();
          f.type = 'bandpass';
          src.connect(f).connect(g);
          r.layers.push({ src, to: f.frequency, hz });
        } else {
          src.type = wave;
          src.connect(g);
          r.layers.push({ src, to: src.frequency, hz });
        }
        g.connect(r.gain);
        src.start();
      }
    }
    r.gain.gain.setTargetAtTime(vol, ctx.currentTime, 0.05);
    for (const l of r.layers) l.to.setTargetAtTime(l.hz * pitch, ctx.currentTime, 0.04);
    r.quiet = vol < 0.01 ? r.quiet + 1 : 0;
    if (r.quiet > 30) {
      for (const l of r.layers) l.src.stop();
      r.gain.disconnect();
      delete running[kind];
    }
  }
}

/** Low rumble under explosions. */
export function rumble(vol = 1) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(90, ctx.currentTime);
  o.frequency.exponentialRampToValueAtTime(24, ctx.currentTime + 0.9);
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.1);
  o.connect(g).connect(master);
  o.start();
  o.stop(ctx.currentTime + 1.1);
}
