exec(open(__file__.replace("load.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
import os,time
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    pg.on("pageerror", lambda e: print("PE", (e.stack or str(e))[:700], flush=True)); pg.on("console", lambda m: m.type in("error","warning") and print("C", m.text[:600], flush=True))
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game", timeout=100000)
    print(pg.evaluate("""async()=>{const e=performance.getEntriesByType('resource');const m=performance.getEntriesByType('mark').map(x=>[x.name,Math.round(x.startTime)]);
     const now=Math.round(performance.now()); const last=[...e].sort((a,b)=>b.responseEnd-a.responseEnd).slice(0,4).map(x=>[x.name.split('/').pop(),Math.round(x.startTime),Math.round(x.responseEnd)]);
     game.renderer.info.autoReset=false; await new Promise(r=>setTimeout(r,1500)); let n=0,t0=performance.now(),c=0; game.renderer.info.reset(); await new Promise(r=>{(function l(){n++; if(performance.now()-t0<3000) requestAnimationFrame(l); else r()})()});
     const gl=game.renderer.getContext(),x=gl.getExtension('WEBGL_debug_renderer_info');
     return {ready:now,marks:m,last,n:e.length,MB:(e.reduce((s,x)=>s+x.transferSize,0)/1e6).toFixed(1),fps:(n/3).toFixed(1),calls:Math.round(game.renderer.info.render.calls/n),tris:Math.round(game.renderer.info.render.triangles/n),gpu:gl.getParameter(x.UNMASKED_RENDERER_WEBGL),moving:game.world.moving.size}}"""), flush=True)
    pg.screenshot(path=f"{out}/l0.png"); os._exit(0)
