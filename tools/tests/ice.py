# Ice raises new standing parts. Afterwards the rest of the world must still know what holds what, and nothing may be left when it has melted.
exec(open(__file__.replace("ice.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
RUN = """async () => {
  await game.load('city');
  const W = game.world, step = async (n) => { for (let i = 0; i < n; i++) { game.frame(1 / 60); if (i % 6 === 0) await new Promise((r) => setTimeout(r, 2)); } };
  const shops = [...W.sleepers.values()].find((o) => o.name === 'shops'), V = (x, y, z) => game.camera.position.clone().set(x, y, z);
  game.pick('book'); game.spell(4); await step(40);
  const children = W.group.children.length, before = W.pieces.length;
  for (let k = 0; k < 2; k++) {
    game.fire(); await step(90);
    if (W.links.length !== W.pieces.length || W.grounded.length !== W.pieces.length) throw new Error('lists out of step');
    if (k) W.rouse(shops);
    const at = W.pieces.find((p) => p.owner === shops);
    if (k) { W.explode(at.pos.clone(), 3); await step(60); }
    await step(1200);
    // melted ice keeps its place in the list if something (a tree) woke after it: only ice still there counts
    const left = W.pieces.slice(before).filter((p) => p.ice && !p.gone).length;
    if (!k && left) throw new Error('ice left behind: ' + left);
  }
  return { ice: W.pieces.filter((p) => p.ice && !p.gone).length, broken: W.broken, meshes: W.group.children.length - children };
}"""
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 640, "height": 360})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.set_default_timeout(300000)
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game")
    pg.evaluate("game.renderer.setAnimationLoop(null); game.composer.render = () => {}")
    print(pg.evaluate(RUN), "errors:", errors, flush=True)
    os._exit(1 if errors else 0)
