exec(open(__file__.replace("phys.py", "real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
import os, sys, time
which=sys.argv[3].split(',')
JS="""async (o)=>{ const g=game,w=()=>g.world, V=(a)=>g.camera.position.clone().set(...a), wait=ms=>new Promise(r=>setTimeout(r,ms));
 const P=await import('/real/physics.js'); const st=()=>({broken:w().broken,total:w().total,pct:Math.round(100*w().broken/w().total)});
 await g.load(o.level); await wait(900); const log={start:st()};
 const shot=(arm,from,to)=>{ const a=P.ARMS[arm], f=V(from), d=V(to).sub(f).normalize(); let E=P.energy(a.m,a.v), at=f, n=0; while(n++<5&&E>40){ const h=w().raycast(at.clone(),d.clone()); if(!h||!h.piece) break; const v=Math.sqrt(2*E/a.m); E=w().hit(h.piece,h.point,d,{E,p:a.m*v,d:a.d}); at=h.point.clone().addScaledVector(d,.03);} return n; };
 for(const s of o.steps){ if(s.arm) for(let i=0;i<s.n;i++){ shot(s.arm,s.from,[s.to[0]+(Math.random()-.5)*s.spread,s.to[1]+(Math.random()-.5)*s.spread,s.to[2]+(Math.random()-.5)*s.spread]); if(i%6==5) await wait(16);} 
  else { const f=V(s.from),d=V(s.to).sub(f).normalize(),h=w().raycast(f,d); const at=h?h.point.clone().addScaledVector(d,-.05):V(s.to); s.at=at.toArray().map(x=>+x.toFixed(1)); w().explode(at,s.tnt);} 
  await wait(s.wait||1200); log[s.name]={...st(),at:s.at}; }
 return log; }"""
L={
 'house':[dict(name='60 rifle rounds',arm='rifle',n=60,**{'from':[1,1.5,9]},to=[-1.5,1.4,0],spread=1),dict(name='8 hammer blows',arm='hammer',n=8,**{'from':[-1.4,1.2,6]},to=[-1.4,1.2,0],spread=.5),dict(name='grenade',tnt=.24,**{'from':[-1.5,1.2,9]},to=[-1.5,1.2,0]),dict(name='rocket 1',tnt=3,**{'from':[1.2,1.2,9]},to=[1.2,1.2,0]),dict(name='rocket 2',tnt=3,**{'from':[-2,1.2,9]},to=[-2,1.2,0]),dict(name='rocket 3',tnt=3,**{'from':[-9,1.2,.5]},to=[0,1.2,.5],wait=2500)],
 'rocket':[dict(name='60 rifle rounds',arm='rifle',n=60,**{'from':[0,3,20]},to=[0,8,0],spread=3)]+[dict(name=f'rocket {i+1}',tnt=3,**{'from':[20*c,6,20*s]},to=[0,9,0],wait=1500) for i,(c,s) in enumerate([(0,1),(1,0),(0,-1),(-1,0),(.7,.7),(-.7,.7)])]+[dict(name='later',arm='pistol',n=1,**{'from':[0,3,20]},to=[0,8,0],spread=1,wait=5000)],
 'car':[dict(name='30 pistol',arm='pistol',n=30,**{'from':[4,1.2,4]},to=[0,.8,0],spread=1.5),dict(name='10 hammer',arm='hammer',n=10,**{'from':[3,1.5,3]},to=[0,1,0],spread=1),dict(name='rocket',tnt=3,**{'from':[4,.8,4]},to=[0,.8,0])],
 'computer':[dict(name='hammer x3',arm='hammer',n=3,**{'from':[0,1.4,2]},to=[0,1,0],spread=.2),dict(name='shotgun',arm='shotgun',n=18,**{'from':[0.4,1.5,2]},to=[0.2,1,0],spread=.3),dict(name='grenade',tnt=.24,**{'from':[0,1.4,2]},to=[0,.9,0])]}
with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 960, "height": 540})
    pg.on("pageerror", lambda e: print("PE", (e.stack or str(e))[:700], flush=True)); pg.on("console", lambda m: m.type=="error" and 'room' not in m.text and '404' not in m.text and print("C", m.text[:500], flush=True))
    pg.route("**/room.glb", lambda r: r.abort())
    t=time.time(); pg.goto(url, timeout=60000); pg.wait_for_function("window.game && window.game.world", timeout=60000); print("load",round(time.time()-t,1),flush=True)
    for lv in which:
        t=time.time(); r=pg.evaluate(JS,dict(level=lv,steps=L[lv]));
        print('##',lv,round(time.time()-t,1),'s'); [print('  ',k,v) for k,v in r.items()]
        e=pg.evaluate("game.scene.children.length"); pg.screenshot(path=f"{out}/p_{lv}.png"); sys.stdout.flush()
    os._exit(0)
