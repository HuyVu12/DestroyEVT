exec(open(__file__.replace("mob.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
import os,sys
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    for i,(w,h) in enumerate([(390,844),(844,390)]):
        cx=b.new_context(viewport={"width":w,"height":h},has_touch=True,is_mobile=True,device_scale_factor=2); pg=cx.new_page()
        pg.on("pageerror", lambda e: print("PE", str(e)[:400]))
        pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game", timeout=60000)
        pg.evaluate("game.world.player.setTranslation({x:-.6,y:.9,z:-1.2})"); pg.wait_for_timeout(300); pg.evaluate("game.player.lookAt(-.6,.95,-2.15)"); pg.wait_for_timeout(500)
        print(pg.evaluate("document.getElementById('use').hidden")); pg.locator("#use").tap(); pg.wait_for_timeout(600); print('held',pg.evaluate("!!game.world.held")); pg.screenshot(path=f"{out}/mob{i}.png"); cx.close()
    sys.stdout.flush(); os._exit(0)
