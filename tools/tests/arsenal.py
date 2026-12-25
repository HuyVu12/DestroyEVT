# Every weapon and every spell must do something to a house, without an error. The game is stepped by hand, so the result does not depend on the speed of the machine.
exec(open(__file__.replace("arsenal.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
RUN = """async ([name, spell, seconds]) => {
  await game.load('house');
  const W = game.world, step = async (n) => { for (let i = 0; i < n; i++) { game.frame(1 / 60); if (i % 6 === 0) await new Promise((r) => setTimeout(r, 4)); } };
  W.player.setTranslation({ x: 1.6, y: 1.05, z: name === 'chainsaw' ? 3.6 : 4.1 }); await step(5);
  game.player.lookAt(1.6, 1.2, 0); game.pick(name); if (spell !== null) game.spell(spell);
  await step(50);
  const hold = ['rifle', 'minigun', 'laser', 'chainsaw'].includes(name);
  if (hold) game.hold(true); else game.fire();
  await step(seconds * 60); game.hold(false);
  return [W.broken, W.moving.size + W.resting.size];
}"""
WEAPONS = [("hammer", 2), ("pistol", 1), ("rifle", 1), ("shotgun", 1), ("bazooka", 3), ("grenade", 5), ("minigun", 2), ("launcher", 3), ("laser", 2), ("charge", 6), ("chainsaw", 3)]
half = int(sys.argv[3]) if len(sys.argv) > 3 else None  # 0 or 1: only one half, to run both at once
with sync_playwright() as p:
    if os.path.exists("/opt/pw-browsers/chromium"): CHROME["executable_path"] = "/opt/pw-browsers/chromium"
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 640, "height": 360})
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text)); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.set_default_timeout(300000)
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game")
    pg.evaluate("game.renderer.setAnimationLoop(null); game.composer.render = () => {}")
    jobs = [(w, None, s) for w, s in WEAPONS] + [("book", i, 6) for i in range(pg.evaluate("document.querySelectorAll('#store-spells .card').length"))]
    weak = []
    for j in jobs if half is None else jobs[half::2]:
        broken, loose = pg.evaluate(RUN, list(j))
        print(j[0], "" if j[1] is None else j[1], "broken", broken, "loose", loose, flush=True)
        if broken + loose == 0: weak.append(j)
    print("no effect:", weak, "errors:", errors, flush=True)
    os._exit(1 if weak or errors else 0)
