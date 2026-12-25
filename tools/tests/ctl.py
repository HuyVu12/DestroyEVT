exec(open(__file__.replace("ctl.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
import os,sys
P="(()=>{const p=game.world.player.translation(),c=game.camera;return {x:+p.x.toFixed(2),y:+p.y.toFixed(2),z:+p.z.toFixed(2),eye:+c.position.y.toFixed(2),fov:+c.fov.toFixed(1),held:!!game.world.held,lock:!!document.pointerLockElement,b:game.world.broken}})()"
def st(n): print(n, pg.evaluate(P), flush=True)
def at(x,z,t): pg.evaluate(f"game.world.player.setTranslation({{x:{x},y:0.9,z:{z}}})"); pg.wait_for_timeout(250); pg.evaluate(f"game.player.lookAt{t}"); pg.wait_for_timeout(250)
def shot(n): pg.screenshot(path=f"{out}/c{n}.png")
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    pg.on("pageerror", lambda e: print("PE", (e.stack or str(e))[:900], flush=True)); pg.on("console", lambda m: m.type in("error","warning") and print("C", m.text[:400], flush=True))
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game", timeout=100000); k=pg.keyboard; m=pg.mouse
    pg.evaluate("game.pick('pistol')"); m.click(640,300); pg.wait_for_timeout(500); st('locked')
    for key in "wasd": k.down(key); pg.wait_for_timeout(500); k.up(key); pg.wait_for_timeout(250); st(key)
    k.down("c"); pg.wait_for_timeout(500); st('crouch'); k.up("c"); k.press(" "); pg.wait_for_timeout(180); st('jump'); pg.wait_for_timeout(700)
    m.down(button="right"); pg.wait_for_timeout(500); st('zoom'); shot(0); m.up(button="right")
    at(1.95,-1.0,(1.85,1.0,-2.3)); k.press("1"); at(2.4,-1.2,(2.95,.8,-1.3)); shot(1)
    # throw the vase / laptop
    at(-.6,-1.3,(-.6,.95,-2.15)); pg.wait_for_timeout(300); print('hint', pg.evaluate("[document.getElementById('hint').hidden,document.getElementById('hint').innerText]")); k.press("e"); pg.wait_for_timeout(600); st('grab'); shot(2)
    pg.evaluate("game.player.lookAt(1.6,1.3,2.7)"); pg.wait_for_timeout(600); shot(3); m.down(); m.up(); pg.wait_for_timeout(900); st('thrown'); shot(4)
    k.press("4"); pg.wait_for_timeout(600); at(2,2,(-1.6,.5,0.2)); shot(5); m.down(); m.up(); pg.wait_for_timeout(4200); st('grenade'); shot(6)
    f=pg.evaluate("""async()=>{game.pick('bazooka');await new Promise(r=>setTimeout(r,500));game.player.lookAt(-1,.6,-1.5);let d=[],l=performance.now();game.fire();await new Promise(r=>{(function s(n){d.push(n-l);l=n; if(d.length<150) requestAnimationFrame(s); else r()})(l)});d.sort((a,b)=>a-b);return {med:d[75].toFixed(1),p95:d[142].toFixed(1),max:d[149].toFixed(1)}}"""); print('blast frames',f)
    k.press("Escape"); pg.evaluate("document.exitPointerLock()"); pg.wait_for_timeout(300); shot(7)
    sys.stdout.flush(); os._exit(0)
