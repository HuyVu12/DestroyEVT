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
  master.connect(ctx.destination);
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
