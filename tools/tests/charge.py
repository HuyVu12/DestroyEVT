# Holding the button gathers power: a full charge breaks more than a quick click, and nothing is left over afterwards.
exec(open(__file__.replace("charge.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
RUN = """async ([spell, hold]) => {
  await game.load('house');
  const W = game.world, step = async (n) => { for (let i = 0; i < n; i++) { game.frame(1 / 60); if (i % 6 === 0) await new Promise((r) => setTimeout(r, 4)); } };
  W.player.setTranslation({ x: 1.6, y: 1.05, z: 9 }); await step(5);
  game.player.lookAt(1.6, 1.2, 0); game.pick('book'); game.spell(spell); await step(30);
  if (hold) { game.hold(true); await step(Math.round(hold * 60)); }
  const ring = document.getElementById('cross').className;
  if (hold) game.hold(false); else game.fire();
  await step(240);
  return [W.broken, ring, document.getElementById('cross').className];
}"""
with sync_playwright() as p:
    if os.path.exists("/opt/pw-browsers/chromium"): CHROME["executable_path"] = "/opt/pw-browsers/chromium"
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 640, "height": 360})
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text)); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.set_default_timeout(300000)
    pg.add_init_script("localStorage.setItem('smash', JSON.stringify({ quality: 'low' }))")
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game")
    pg.evaluate("game.renderer.setAnimationLoop(null); game.composer.render = () => {}")
    for spell in [int(a) for a in sys.argv[3].split(",")] if len(sys.argv) > 3 else [0, 3]:
        quick, _, _ = pg.evaluate(RUN, [spell, 0])
        full, ring, after = pg.evaluate(RUN, [spell, 2.2])
        ok = full > quick and "full" in ring and after == ""
        print("ok  " if ok else "FAIL", "spell", spell, "quick", quick, "full", full, repr(ring), repr(after), flush=True)
        if not ok: errors.append(f"spell {spell}")
    print("errors:", errors, flush=True)
    os._exit(1 if errors else 0)
