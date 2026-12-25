exec(open(__file__.replace("prof.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
import os,sys,collections
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 1280, "height": 720}); c=pg.context.new_cdp_session(pg)
    c.send("Profiler.enable"); c.send("Profiler.setSamplingInterval",{"interval":2000}); c.send("Profiler.start")
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game", timeout=100000)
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
    print("SELF"); [print(round(v/1e3),k) for k,v in self.most_common(12)]
    print("INCL"); [print(round(v/1e3),k) for k,v in incl.most_common(45) if '.js' in k]
    # bullet marks close up
    for w,t,pos in [('pistol',(1.0,1.5,-2.6),(1,0)),('shotgun',(-.6,1.75,-2.58),(-.6,-.6)),('rifle',(.95,.9,-2.6),(1,0))]:
        pg.evaluate(f"game.pick('{w}');game.world.player.setTranslation({{x:{pos[0]},y:.9,z:{pos[1]}}})"); pg.wait_for_timeout(600); pg.evaluate(f"game.player.lookAt{t}"); pg.wait_for_timeout(200)
        n=pg.evaluate("game.scene.children.length"); pg.evaluate("game.fire()"); pg.wait_for_timeout(500); print(w,n,pg.evaluate("[game.scene.children.length, JSON.stringify(game.scene.children.slice(-12).map(o=>[o.type,o.geometry&&o.geometry.type,o.position.toArray().map(x=>+x.toFixed(3)),o.quaternion.toArray().map(x=>+x.toFixed(2))]))]")); pg.wait_for_timeout(900); pg.screenshot(path=f"{out}/m_{w}.png")
    sys.stdout.flush(); os._exit(0)
