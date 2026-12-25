exec(open(__file__.replace("raze.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
import os,sys
A="""async([w,x,z,ax,ay,az,n,gap])=>{game.world.player.setTranslation({x,y:1.05,z});await new Promise(r=>setTimeout(r,250));game.pick(w);game.player.lookAt(ax,ay,az);await new Promise(r=>setTimeout(r,500));let d=[],l=performance.now(),on=true;(function s(t){d.push(t-l);l=t;if(on)requestAnimationFrame(s)})(l);for(let i=0;i<n;i++){game.player.lookAt(ax,ay,az);game.fire();await new Promise(r=>setTimeout(r,gap))}await new Promise(r=>setTimeout(r,1800));on=false;const o=d.slice(2).map(x=>Math.round(x)).sort((a,b)=>a-b);return {w,med:o[o.length>>1],p95:o[Math.floor(o.length*.95)],max:o.at(-1),brk:game.world.broken,mv:game.world.moving.size,rest:game.world.resting.size,sleep:game.world.sleepers.size,step:game.world.stepCost.toFixed(1),info:game.gfx.name+JSON.stringify(game.adaptInfo().sharp.toFixed(2))}}"""
T=[["pistol",6,28,2.5,.7,30,5,300],["hammer",6,28,4,.8,30,3,700],["bazooka",0,24,-9,3,33,1,900],["bazooka",0,22,-9,1.6,33,4,1500],["rifle",-26,30,-26,6,60,12,130]]
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 1920, "height": 960})
    pg.on("pageerror", lambda e: print("PE", (e.stack or str(e))[:900], flush=True)); pg.on("console", lambda m: m.type in("error","warning") and print("C", m.text[:500], flush=True))
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game", timeout=60000); pg.evaluate("game.load('city')"); pg.evaluate("document.body.classList.add('playing')"); pg.wait_for_timeout(800)
    for i,t in enumerate(T): print(pg.evaluate(A,t), flush=True); pg.screenshot(path=f"{out}/z{i}.png")
    print(pg.evaluate("performance.getEntriesByType('measure').map(m=>m.name+' '+m.duration.toFixed(0)).join(', ')")); sys.stdout.flush(); os._exit(0)
