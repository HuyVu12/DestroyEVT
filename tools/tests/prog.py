exec(open(__file__.replace("prog.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
import os,sys
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game", timeout=100000); pg.wait_for_timeout(1000)
    print(pg.evaluate("""async()=>{const P=()=>game.renderer.info.programs, seen=new Set(P().map(x=>x.id)), old=P().map(x=>x.cacheKey);game.pick('bazooka');await new Promise(r=>setTimeout(r,400));game.player.lookAt(-1,.6,-1.5);game.fire();await new Promise(r=>setTimeout(r,5000));
      const fresh=P().filter(x=>!seen.has(x.id)); return {before:seen.size,fresh:fresh.map(x=>{ const k=x.cacheKey.split(','); let bd=1e9,bi=null; for(const o of old){const q=o.split(','); if(q[0]!==k[0]) continue; const df=k.map((v,i)=>v!==q[i]?[i,q[i],v]:0).filter(Boolean); if(df.length<bd){bd=df.length;bi=df;}} return [x.name,x.usedTimes,JSON.stringify(bi&&bi.slice(0,5)).slice(0,300)]})}}"""))
    sys.stdout.flush(); os._exit(0)
