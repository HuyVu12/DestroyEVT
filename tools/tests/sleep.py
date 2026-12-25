# City objects sleep as one instanced copy. Waking one must give all of its parts, standing still and whole.
exec(open(__file__.replace("sleep.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
RUN = """async () => {
  await game.load('city');
  const W = game.world, out = [], step = async (n) => { for (let i = 0; i < n; i++) { game.frame(1 / 60); if (i % 6 === 0) await new Promise((r) => setTimeout(r, 4)); } };
  const asleep = W.sleepers.size, awake = W.pieces.length;
  await step(120);
  out.push(['idle', asleep - W.sleepers.size, W.pieces.length - awake, W.broken + W.moving.size]);
  const names = new Set([...W.sleepers.values()].map((o) => o.name));
  for (const name of names) {
    const o = [...W.sleepers.values()].find((q) => q.name === name), before = W.pieces.length, broken = W.broken, t = performance.now();
    W.rouse(o);
    const cost = performance.now() - t;
    await step(90);
    out.push([name, 0, W.broken - broken + W.moving.size, [...W.sleepers.values()].includes(o) ? 'still asleep' : '', W.pieces.length - before, Math.round(cost) + ' ms']);
  }
  return out;
}"""
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 640, "height": 360})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.set_default_timeout(300000)
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game")
    pg.evaluate("game.renderer.setAnimationLoop(null); game.composer.render = () => {}")
    for row in pg.evaluate(RUN): print(*row, flush=True)
    print("errors:", errors, flush=True)
    os._exit(0)
