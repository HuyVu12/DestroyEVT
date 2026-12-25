exec(open(__file__.replace("look.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
import os,sys
from PIL import Image
V=[((2.2,2.1),(-1.3,.9,-.9)),((-1.6,-.9),(3,.8,1)),((.4,.6),(-.6,1,-2.2)),((-.5,.5),(1,1,2.8)),((1.8,-.4),(3.3,.9,.2)),((.5,1.5),(-3.4,1.4,.9))]
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 1280, "height": 720}); pg.on("pageerror", lambda e: print("PE", str(e)[:400])); pg.on("console", lambda m: m.type in("error","warning") and print("C", m.text[:300], flush=True))
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game", timeout=60000); print('ready',pg.evaluate("Math.round(performance.now())")); pg.evaluate("document.body.classList.add('playing');game.pick('pistol')")
    im=Image.new('RGB',(1920,1620))
    for i,((x,z),t) in enumerate(V):
        pg.evaluate(f"game.world.player.setTranslation({{x:{x},y:.9,z:{z}}})"); pg.wait_for_timeout(300); pg.evaluate(f"game.player.lookAt{t}"); pg.wait_for_timeout(400); pg.screenshot(path=f"{out}/v{i}.png"); im.paste(Image.open(f"{out}/v{i}.png").convert('RGB').resize((960,540)),((i%2)*960,(i//2)*540))
    im.save(f"{out}/va.png"); sys.stdout.flush(); os._exit(0)
