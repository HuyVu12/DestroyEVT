# The bag: only what is carried can be used, the choice survives a reload, and the game stands still behind a panel.
exec(open(__file__.replace("bag.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
def same(what, got, want):
    print("ok  " if got == want else "FAIL", what, got)
    if got != want: errors.append(what)
with sync_playwright() as p:
    if os.path.exists("/opt/pw-browsers/chromium"): CHROME["executable_path"] = "/opt/pw-browsers/chromium"
    b = p.chromium.launch(**CHROME)
    cx = b.new_context(viewport={"width": 1280, "height": 720}); pg = cx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    held = "document.querySelector('#weapons [aria-pressed=true]')?.dataset.id"; carried = "[...document.querySelectorAll('#weapons [data-id]')].map((b) => b.dataset.id).join(' ')"
    shown = "[...document.querySelectorAll('dialog[open]')].map((d) => d.id).join()"; locked = "!!document.pointerLockElement"
    def ready():
        pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game", timeout=60000); pg.wait_for_timeout(300)
    pg.add_init_script("localStorage.getItem('smash') || localStorage.setItem('smash', JSON.stringify({ quality: 'low' }))")
    ready()
    same("first belt", pg.evaluate(carried), "hammer rifle bazooka grenade book minigun launcher laser chainsaw")
    pg.mouse.click(640, 300); pg.wait_for_function(locked); k = pg.keyboard
    k.press("3"); same("key 3", pg.evaluate(held), "bazooka")
    k.press("9"); same("key 9", pg.evaluate(held), "chainsaw")
    k.press("0"); same("key without a place", pg.evaluate(held), "chainsaw"); k.press("3")
    k.press("Tab"); pg.wait_for_timeout(300); same("Tab opens the bag", [pg.evaluate(shown), pg.evaluate(locked)], ["bag", False])
    at = pg.evaluate("game.player.look && game.world.time"); pg.wait_for_timeout(500); same("world stands still", pg.evaluate("game.world.time") == at, True)
    pg.click("[data-item=pistol]"); same("full: replaces the one in hand", pg.evaluate(carried), "hammer rifle pistol grenade book minigun launcher laser chainsaw")
    pg.click("[data-item=hammer]"); pg.click("[data-item=shotgun]"); same("out and in", pg.evaluate(carried), "shotgun rifle pistol grenade book minigun launcher laser chainsaw")
    pg.click("[data-item=fire]"); pg.click("[data-item=float]")
    k.press("Tab"); pg.wait_for_timeout(500); same("Tab closes, mouse taken, newest thing in hand", [pg.evaluate(shown), pg.evaluate(locked), pg.evaluate(held)], ["", True, "shotgun"])
    for _ in range(3): pg.mouse.wheel(0, 100); pg.wait_for_timeout(80)
    same("wheel goes round", pg.evaluate(held), "grenade")
    total = pg.evaluate("document.querySelectorAll('#store-spells .card').length"); wheel = "!!document.querySelector('#wheel:not([hidden])')"
    k.press("5"); same("the book asks which spell", pg.evaluate(wheel), True)
    k.press("Enter"); same("chosen, the wheel is gone", pg.evaluate(wheel), False)
    spell = "document.querySelector('#spells [data-id]')?.dataset.id"; seen = {pg.evaluate(spell)}
    for _ in range(total): k.press("f"); seen.add(pg.evaluate(spell))
    same("only carried spells", [len(seen), "fire" in seen, "float" in seen], [total - 2, False, False])
    pg.evaluate("document.exitPointerLock()"); pg.wait_for_timeout(300); same("losing the mouse opens the menu", pg.evaluate(shown), "menu")
    pg.click("#menu [data-open=bag]"); pg.wait_for_timeout(200); same("menu to bag", pg.evaluate(shown), "bag")
    for i in ["shotgun", "rifle", "pistol", "grenade", "minigun", "launcher", "laser", "chainsaw", "book"]: pg.click(f"[data-item={i}]")
    same("one always stays", pg.evaluate(carried), "book")
    k.press("Escape"); pg.wait_for_timeout(300); same("Esc closes", [pg.evaluate(shown), pg.evaluate(held)], ["", "book"])
    ready(); same("kept after a reload", [pg.evaluate(carried), pg.evaluate("JSON.parse(localStorage.smash).spells.filter(Boolean).length")], ["book", total - 2])
    pg.click("#open-menu"); pg.click("[data-target=house]"); pg.wait_for_function("game.world.total > 900"); same("a place from the menu", pg.evaluate(shown), "")
    print("errors:", errors, flush=True)
    os._exit(1 if errors else 0)
