exec(open(__file__.replace("boom.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
import os,sys,collections
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 1920, "height": 960}); c=pg.context.new_cdp_session(pg)
    pg.on("pageerror", lambda e: print("PE", (e.stack or str(e))[:900], flush=True)); pg.on("console", lambda m: m.type=="error" and print("C", m.text[:300], flush=True))
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game", timeout=100000); pg.wait_for_timeout(4500)
    c.send("Profiler.enable"); c.send("Profiler.setSamplingInterval",{"interval":1000}); c.send("Profiler.start")
    print(pg.evaluate("""async()=>{game.pick('bazooka');await new Promise(r=>setTimeout(r,400));game.player.lookAt(-1,.6,-1.5);let d=[],l=performance.now();game.fire();await new Promise(r=>{(function s(n){d.push(n-l);l=n; if(d.length<150) requestAnimationFrame(s); else r()})(l)});const o=d.map(x=>Math.round(x));d.sort((a,b)=>a-b);return {px:game.renderer.getPixelRatio(),b:game.world.broken,mv:game.world.moving.size,med:d[75].toFixed(1),p95:d[142].toFixed(1),max:d[149].toFixed(1),seq:o.slice(0,60).join(' ')}}"""))
    r=c.send("Profiler.stop")["profile"]; nodes={n["id"]:n for n in r["nodes"]}; par={}
    for n in r["nodes"]:
        for k in n.get("children",[]): par[k]=n["id"]
    self=collections.Counter(); incl=collections.Counter()
    for s,d in zip(r["samples"],r["timeDeltas"]):
        f=nodes[s]["callFrame"]; self[f["functionName"]+" "+f["url"].split("/")[-1]]+=d; seen=set(); k=s
        while k in nodes:
            f=nodes[k]["callFrame"]; nm=f["functionName"]+" "+f["url"].split("/")[-1]+":"+str(f["lineNumber"]+1)
            if nm not in seen: incl[nm]+=d; seen.add(nm)
            if k not in par: break
            k=par[k]
    print("SELF"); [print(round(v/1e3),k) for k,v in self.most_common(14)]
    print("INCL"); [print(round(v/1e3),k) for k,v in incl.most_common(32) if '.js' in k]
    sys.stdout.flush(); os._exit(0)
