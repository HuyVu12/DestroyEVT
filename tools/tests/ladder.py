# Ladders: climb a building's fire escape onto its roof and walk on it, then climb the launch tower to its top.
# Prints the heights reached; screenshots go to <out>. Renders only for the screenshots, so the climbing runs fast.
exec(open(__file__.replace("ladder.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
if os.path.exists("/opt/pw-browsers/chromium"): CHROME = {**CHROME, "executable_path": "/opt/pw-browsers/chromium"}  # where Playwright cannot find its own build

SETUP = """() => {
  game.renderer.setAnimationLoop(null);
  window.__render = game.composer.render;
  game.composer.render = () => {};
  window.T = {
    W: () => game.world,
    step(n) { for (let i = 0; i < n; i++) game.frame(1 / 60); },
    feet: () => game.world.player.translation().y - 0.85,
    put(x, y, z) { game.world.player.setTranslation({ x, y: y + 0.85, z }); T.step(2); }, // the camera, which yaw is worked out from, follows a frame later
    look(x, y, z) { game.player.lookAt(x, y + 0.85, z); },
    shot() { game.composer.render = window.__render; game.frame(1 / 60); game.composer.render = () => {}; },
    find(name) { return T.W().ladders.find((l) => l.owner.name === name); },
  };
}"""

FIND = """(name) => { const L = T.find(name); return L && { x: L.x, z: L.z, yaw: L.yaw, bottom: L.bottom, top: L.top, hold: L.hold, awake: L.owner.awake, cx: (L.owner.box.min.x + L.owner.box.max.x) / 2, cz: (L.owner.box.min.z + L.owner.box.max.z) / 2 }; }"""

with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 960, "height": 540})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.set_default_timeout(300000)
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game")
    pg.evaluate("async () => { await game.load('city'); }")
    pg.evaluate(SETUP)
    print("ladders in the city:", pg.evaluate("T.W().ladders.length"), flush=True)

    def stand(x, z, yaw, dist, feet):
        """Put the player `dist` metres in front of the ladder plane, facing it, and let the world settle."""
        pg.evaluate("([x, z, yaw, d, f]) => { const o = [Math.sin(yaw), Math.cos(yaw)]; T.put(x + o[0] * d, f, z + o[1] * d); T.look(x, f + 0.75, z); T.step(40); }", [x, z, yaw, dist, feet])  # aim level: the eye is 0.75 above the centre

    def stand_fast(x, z, yaw, dist, feet):
        """Like stand, but no time to fall: for a grab in mid air."""
        pg.evaluate("([x, z, yaw, d, f]) => { const o = [Math.sin(yaw), Math.cos(yaw)]; T.put(x + o[0] * d, f, z + o[1] * d); T.look(x, f + 0.75, z); }", [x, z, yaw, dist, feet])

    def climb(info, tag, feet, walk=30):
        stand(info["x"], info["z"], info["yaw"], 3, feet)
        stand(info["x"], info["z"], info["yaw"], 0.5, feet)
        print(tag, "awake before the climb:", pg.evaluate("T.find(%r).owner.awake" % tag.split("-")[0]), flush=True)
        pg.evaluate("game.player.keys.add('KeyW')")
        track = []
        for _ in range(400):
            track.append(pg.evaluate("T.step(15); T.feet()"))
            if track[-1] >= info["top"] - 0.02 and len(track) > 3: break
        pg.evaluate("game.player.keys.delete('KeyW')")
        print(tag, "climbed from", round(track[0], 2), "to", round(track[-1], 2), "after", len(track) * 0.25, "s; ladder top", round(info["top"], 2), flush=True)
        print(tag, "feet every 2 s:", [round(v, 2) for v in track[::8]], flush=True)
        print(tag, "cut:", pg.evaluate("[...T.W().cut]"), "landing pieces:", pg.evaluate("(h) => T.W().pieces.filter((q) => q.part.hold === h && q.part.size && q.part.size[1] === 0.05).map((q) => [q.standing, q.gone, !!q.body, q.colliders.length, q.pos.y.toFixed(2)])", info["hold"]), flush=True)
        pg.evaluate("T.step(20)")
        pg.evaluate("([x, y, z]) => T.look(x, y, z)", [info["x"], info["top"] + 1.3, info["z"]])
        pg.evaluate("game.player.keys.add('KeyW')")
        onroof = [pg.evaluate("T.step(12); T.feet()") for _ in range(walk)]
        pg.evaluate("game.player.keys.delete('KeyW')")
        print(tag, "walked on, feet min", round(min(onroof), 2), "max", round(max(onroof), 2), "roof surface", round(info["top"], 2), flush=True)
        return track

    shot = lambda name: (pg.evaluate("T.shot()"), pg.screenshot(path=f"{out}/{name}.png"))

    info = pg.evaluate(FIND, "flats")
    print("flats ladder", {k: (round(v, 2) if isinstance(v, float) else v) for k, v in info.items() if k != "hold"}, flush=True)
    climb(info, "flats-1", info["bottom"] - 0.8)
    pg.evaluate("([x, y, z]) => { T.look(x, y, z); }", [info["cx"], info["top"], info["cz"]])
    pg.evaluate("game.player.keys.add('KeyW')")
    pg.evaluate("T.step(120)")
    pg.evaluate("game.player.keys.delete('KeyW')")
    print("flats-1 on the roof at", [round(v, 1) for v in pg.evaluate("(() => { const q = T.W().player.translation(); return [q.x, q.y - 0.85, q.z]; })()")], "roof surface", round(info["top"], 2), flush=True)
    shot("flats-roof")
    # from the ground, then halfway up, looking at the fire escape
    stand(info["x"], info["z"], info["yaw"], 4.5, info["bottom"] - 0.8)
    pg.evaluate("([x, y, z]) => { T.look(x, y, z); }", [info["x"], 7, info["z"]])
    shot("flats-ground")
    stand(info["x"], info["z"], info["yaw"], 0.5, 8)
    shot("flats-halfway")

    # ---- the launch tower: from the pad to the top grating ----
    tower = pg.evaluate(FIND, "launch")
    print("tower ladder", {k: (round(v, 2) if isinstance(v, float) else v) for k, v in tower.items() if k != "hold"}, flush=True)
    climb(tower, "launch-1", tower["bottom"] - 0.4, walk=3)  # a short walk: the top grating has no rail, the edge is a long drop
    stand(tower["x"], tower["z"], tower["yaw"], 0.5, tower["top"] - 0.85 + 0.85)
    pg.evaluate("T.look(0, 58, 0)")
    pg.evaluate("game.player.keys.add('KeyW')")
    pg.evaluate("T.step(20)")
    pg.evaluate("game.player.keys.delete('KeyW')")
    print("tower top, standing at feet", round(pg.evaluate("T.feet()"), 2), "grating", round(tower["top"], 2), flush=True)
    shot("tower-top")
    stand(tower["x"], tower["z"], tower["yaw"], 9, 0.65)
    pg.evaluate("([x, y, z]) => { T.look(x, y, z); }", [tower["x"], 20, tower["z"]])
    shot("tower-ground")

    # ---- going down: back, or forward while looking down; leaving at the bottom; a jump away ----
    info2 = pg.evaluate(FIND, "tube4")
    if info2:
        stand_fast(info2["x"], info2["z"], info2["yaw"], 0.5, 9)
        pg.evaluate("game.player.jump()")           # a jump at the ladder grabs it
        pg.evaluate("T.step(2)")
        print("tube4 grabbed by a jump at feet 9:", pg.evaluate("!!game.player.ladder"), flush=True)
        pg.evaluate("game.player.keys.add('KeyS')")
        pg.evaluate("T.step(60)")
        print("tube4 back key for 1 s: feet", round(pg.evaluate("T.feet()"), 2), flush=True)
        pg.evaluate("game.player.keys.delete('KeyS')")
        pg.evaluate("game.player.pitch = -0.8; game.player.keys.add('KeyW')")
        pg.evaluate("T.step(60)")
        print("tube4 forward while looking down, 1 s: feet", round(pg.evaluate("T.feet()"), 2), flush=True)
        pg.evaluate("game.player.keys.delete('KeyW'); game.player.pitch = 0")
        pg.evaluate("game.player.keys.add('KeyS')")
        pg.evaluate("T.step(240)")
        pg.evaluate("game.player.keys.delete('KeyS')")
        print("tube4 down to the bottom: on ladder", pg.evaluate("!!game.player.ladder"), "feet", round(pg.evaluate("T.feet()"), 2), flush=True)
        # a jump away from the ladder, pushing back while in the air
        stand_fast(info2["x"], info2["z"], info2["yaw"], 0.5, 6)
        pg.evaluate("game.player.jump()"); pg.evaluate("T.step(2)")
        grabbed = pg.evaluate("!!game.player.ladder")
        pg.evaluate("game.player.keys.add('Space'); game.player.keys.add('KeyS')"); pg.evaluate("T.step(3)")
        pg.evaluate("game.player.keys.delete('Space'); game.player.keys.delete('KeyS')")
        print("tube4 jump away with back: grabbed first", grabbed, "on ladder now", pg.evaluate("!!game.player.ladder"), "vx,vz", [round(pg.evaluate("game.player.vx"), 1), round(pg.evaluate("game.player.vz"), 1)], flush=True)
        # the bracket that holds a ladder comes loose: the ladder is out of use there
        stand_fast(info2["x"], info2["z"], info2["yaw"], 0.5, 6)
        pg.evaluate("""(h) => { const W = T.W(), q = W.pieces.find((p) => p.part.hold === h && p.part.size && p.part.size[1] === 0.08 && p.standing); W.detach(q); }""", info2["hold"])
        pg.evaluate("T.step(30)")
        print("tube4 bracket broken: cut", pg.evaluate("[...T.W().cut].length"), "ladderOk", pg.evaluate("T.W().ladderOk(T.find('tube4'))"), flush=True)
        pg.evaluate("game.player.jump()"); pg.evaluate("game.player.keys.add('KeyW')"); pg.evaluate("T.step(60)")
        pg.evaluate("game.player.keys.delete('KeyW')")
        print("tube4 after the break: on ladder", pg.evaluate("!!game.player.ladder"), "feet", round(pg.evaluate("T.feet()"), 2), flush=True)
        stand(info2["x"], info2["z"], info2["yaw"], 0.5, 6)
        pg.evaluate("T.step(4)")
        shot("tube4-broken")

    print("errors:", errors, flush=True)
    os._exit(0)
