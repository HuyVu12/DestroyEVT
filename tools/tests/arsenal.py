# Every weapon and every spell must do something to a house, without an error. The game is stepped by hand, so the result does not depend on the speed of the machine.
exec(open(__file__.replace("arsenal.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
RUN = """async ([name, spell, seconds]) => {  // `spell`: the number of a book spell, or the two elements of a fusion
  const full = name.endsWith('+'); name = name.replace('+', ''); // "+": the button held until it is full
  await game.load('house');
  const W = game.world, step = async (n) => { for (let i = 0; i < n; i++) { game.frame(1 / 60); if (i % 6 === 0) await new Promise((r) => setTimeout(r, 4)); } };
  W.player.setTranslation({ x: 1.6, y: 1.05, z: name === 'chainsaw' ? 3.6 : 4.1 }); await step(5);
  game.player.lookAt(1.6, 1.2, 0); game.pick(name); if (Array.isArray(spell)) game.fuse(...spell); else if (spell !== null) game.spell(spell);
  await step(50);
  const hold = ['rifle', 'minigun', 'laser', 'chainsaw', 'wand', 'zap', 'frost', 'drake', 'flamer'].includes(name);
  if (full) { game.hold(true); await step(name === 'railgun' ? 290 : 110); game.hold(false); }
  else if (hold) game.hold(true); else game.fire();
  await step(seconds * 60); game.hold(false);
  return [W.broken, W.moving.size + W.resting.size];
}"""
LEAVE = """async (spell) => {
  await game.load('house'); game.pick('book'); if (Array.isArray(spell)) game.fuse(...spell); else game.spell(spell); for (let i = 0; i < 30; i++) game.frame(1 / 60);
  game.fire(); for (let i = 0; i < 75; i++) game.frame(1 / 60);
  await game.load('computer'); for (let i = 0; i < 30; i++) game.frame(1 / 60);
}"""
AWAY = """async (name) => {  // the thing is still in the air or in the glove's grip: another weapon, then another place
  await game.load('house'); game.world.player.setTranslation({ x: 1.6, y: 1.05, z: 4.1 }); game.player.lookAt(1.6, 1.2, 0); game.pick(name);
  for (let i = 0; i < 30; i++) game.frame(1 / 60);
  game.hold(true); for (let i = 0; i < 90; i++) game.frame(1 / 60);
  if (name === 'gauntlet') game.pick('hammer'); else game.hold(false);
  for (let i = 0; i < 12; i++) game.frame(1 / 60);
  await game.load('computer'); game.hold(false); for (let i = 0; i < 40; i++) game.frame(1 / 60);
}"""
WEAPONS = [("hammer", 2), ("pistol", 1), ("rifle", 1), ("shotgun", 1), ("bazooka", 3), ("grenade", 5), ("minigun", 2), ("launcher", 3), ("laser", 2), ("charge", 6), ("chainsaw", 3), ("bow", 2), ("bow+", 2), ("blade", 2), ("blade+", 2), ("thunder", 2), ("thunder+", 3), ("wand", 2), ("zap", 2), ("frost", 3), ("drake", 3), ("gauntlet", 2), ("gauntlet+", 3), ("sniper", 2), ("flamer", 3), ("railgun", 2), ("railgun+", 3)]
ELEMENTS = ["fire", "ice", "bolt", "wind", "earth"]
FUSIONS = [[a, b] for i, a in enumerate(ELEMENTS) for b in ELEMENTS[i + 1:]]
part, of = map(int, (sys.argv[3] if len(sys.argv) > 3 else "0/1").split("/"))  # "1/4": only the second quarter, to run all four at once
with sync_playwright() as p:
    if os.path.exists("/opt/pw-browsers/chromium"): CHROME["executable_path"] = "/opt/pw-browsers/chromium"
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 640, "height": 360})
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text)); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.set_default_timeout(300000)
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game")
    pg.evaluate("game.renderer.setAnimationLoop(null); game.composer.render = () => {}")
    jobs = [(w, None, s) for w, s in WEAPONS] + [("book", i, 6) for i in range(pg.evaluate("document.querySelectorAll('#store-spells .card').length"))]
    jobs += [("book", f, 6) for f in FUSIONS]
    weak = []
    for j in jobs[part::of]:
        broken, loose = pg.evaluate(RUN, list(j))
        print(j[0], "" if j[1] is None else j[1], "broken", broken, "loose", loose, flush=True)
        if broken + loose == 0: weak.append(j)
        if j[0] in ("bow", "blade", "thunder", "gauntlet", "drake"): pg.evaluate(AWAY, j[0])
        if j[0] == "book":  # leave for another place in the middle of it: nothing may go on, nothing may fail
            pg.evaluate(LEAVE, j[1])
    print("no effect:", weak, "errors:", errors, flush=True)
    os._exit(1 if weak or errors else 0)
