exec(open(__file__.replace("town.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
import os,sys
FPS="""async(n)=>{n=n||90;let d=[],l=performance.now();await new Promise(r=>{(function s(t){d.push(t-l);l=t;if(d.length<n)requestAnimationFrame(s);else r()})(l)});const o=d.map(x=>Math.round(x));d=d.slice(3).sort((a,b)=>a-b);return {med:+d[d.length>>1].toFixed(1),p95:+d[Math.floor(d.length*.95)].toFixed(1),max:+d.at(-1).toFixed(0),info:JSON.stringify(game.adaptInfo()),lvl:game.gfx.name,mv:game.world.moving.size,brk:game.world.broken,awake:game.world.sleepers.size}}"""
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 1920, "height": 960})
    pg.on("pageerror", lambda e: print("PE", (e.stack or str(e))[:900], flush=True)); pg.on("console", lambda m: m.type in("error","warning") and print("C", m.text[:500], flush=True))
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game", timeout=60000)
    print('load ms', pg.evaluate("async()=>{const t=performance.now();await game.load('city');return Math.round(performance.now()-t)}"), flush=True)
    pg.evaluate("document.body.classList.add('playing');game.pick('hammer')"); pg.wait_for_timeout(1500)
    print('idle', pg.evaluate(FPS), pg.evaluate("[game.world.total,game.world.sleepers.size]"), flush=True); pg.screenshot(path=f"{out}/t0.png")
    V=sys.argv[3:] or ["6,30,30,2,25.5","-20,25.5,-26,6,60","30,25.5,60,8,10","0,12,0,1.2,-10"]
    for i,v in enumerate(V):
        x,z,ax,ay,az=map(float,v.split(',')); pg.evaluate(f"game.world.player.setTranslation({{x:{x},y:1.05,z:{z}}})"); pg.wait_for_timeout(250); pg.evaluate(f"game.player.lookAt({ax},{ay},{az})"); pg.wait_for_timeout(700); pg.screenshot(path=f"{out}/t{i+1}.png")
        print(i, pg.evaluate(FPS,40), flush=True)
    sys.stdout.flush(); os._exit(0)
