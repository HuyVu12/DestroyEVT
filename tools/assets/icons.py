"""Pictures for the menus, taken from the game itself: `python tools/assets/icons.py . out [items|places]`. Writes real/assets/ui/*.webp."""
import os, sys, base64, io
exec(open(os.path.join(sys.argv[1], "tools/tests/real_e2e.py"), encoding="utf-8").read().split("with sync_playwright")[0])
from PIL import Image
ui = os.path.join(root, "real/assets/ui")
ITEMS = """async () => {
  const T = await import('three'), { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js'), { loadWeapons } = await import('./weapons.js');
  const views = await loadWeapons(), W = 960, H = 540, out = {};
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(W, H); r.setClearColor(0, 0); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.02;
  await new Promise((s) => setTimeout(s, 2500));
  const env = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.02).texture;
  // where the camera stands: from the right by default, so that barrels point to the right
  const FROM = { hammer: [0.5, 0.15, 1], book: [0, 1, 0.55], charge: [0.35, 0.9, 1], grenade: [0.8, 0.2, 0.6], bazooka: [1, 0.12, 0.3] }, ROLL = { hammer: -0.75, grenade: -0.8, chainsaw: 0.12, bow: -0.75, blade: -0.55, thunder: -0.75, wand: -0.15, zap: -0.15, frost: -0.15, drake: -0.15, gauntlet: 0.2, default: 0.16 };
  for (const name of ['wand', 'zap', 'frost', 'drake', 'blade', 'thunder']) FROM[name] = [1, 0.1, 0.25];
  Object.assign(FROM, { bow: [1, 0.05, 0.12], gauntlet: [1, 0.7, 0.3] });
  for (const [name, v] of Object.entries(views)) {
    const scene = new T.Scene(); scene.environment = env; scene.environmentIntensity = 1.1;
    const key = new T.DirectionalLight(0xfff0dc, 3.2), rim = new T.DirectionalLight(0x9cc4ff, 2.6);
    v.update?.(0, 0, 9, 0);
    v.group.position.set(0, 0, 0); v.group.rotation.set(0, 0, 0);
    const holder = new T.Group(); holder.add(v.group); scene.add(holder);
    const gone = [];
    v.group.traverse((o) => { if (!o.isMesh) return; const m = [o.material].flat()[0], c = m.color?.getHex(); if ((c === 0x2e2620 && name !== 'gauntlet') || c === 0x59604c || m.blending === T.AdditiveBlending || m.isShaderMaterial || (name === 'book' && m.isMeshBasicMaterial)) gone.push(o); });
    gone.forEach((o) => o.removeFromParent());
    v.group.getObjectByName('orb')?.removeFromParent();
    if (name === 'minigun') { const drop = []; v.group.children.forEach((o) => { if (o.position.x < -0.05 && Math.abs(o.position.z) < 0.06) drop.push(o); }); drop.forEach((o) => o.removeFromParent()); }
    const from = new T.Vector3(...(FROM[name] || [1, 0.16, 0.22])).normalize(), cam = new T.OrthographicCamera(-1, 1, 1, -1, -20, 20);
    cam.position.copy(from); cam.lookAt(0, 0, 0); cam.rotateZ(-(ROLL[name] ?? (['book', 'charge'].includes(name) ? 0 : ROLL.default)));
    cam.updateMatrixWorld(); scene.updateMatrixWorld(true);
    key.position.copy(cam.localToWorld(new T.Vector3(-1, 2, 2))); rim.position.copy(cam.localToWorld(new T.Vector3(1.5, 1, -1.5))); scene.add(key, rim);
    const inv = cam.matrixWorld.clone().invert(), box = new T.Box3(), p = new T.Vector3();
    v.group.traverse((o) => { if (!o.isMesh || !o.visible) return; const a = o.geometry.attributes.position; for (let k = 0; k < a.count; k++) box.expandByPoint(p.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld).applyMatrix4(inv)); });
    const c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3()), half = Math.max(s.y / 2, (s.x / 2) * (H / W)) * 1.06;
    Object.assign(cam, { left: c.x - half * W / H, right: c.x + half * W / H, top: c.y + half, bottom: c.y - half }); cam.updateProjectionMatrix();
    r.render(scene, cam);
    out[name] = r.domElement.toDataURL('image/png');
  }
  return out;
}"""
PLACES = {"room": (2.2, 2.1, -1.3, .8, -.9), "city": (-27, 33, 10, 9, 0), "computer": (.95, 1.75, 0, .85, 0), "house": (3.9, 6.6, 0, 1.75, 0), "car": (2.7, 3.3, 0, .6, 0), "rocket": (13, 27, 0, 11, 0)}
with sync_playwright() as p:
    if os.path.exists("/opt/pw-browsers/chromium"): CHROME["executable_path"] = "/opt/pw-browsers/chromium"
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 960, "height": 540})
    pg.add_init_script("localStorage.setItem('smash', JSON.stringify({ quality: 'high' }))")
    pg.set_default_timeout(300000)
    pg.goto(url, wait_until="commit"); pg.wait_for_function("window.game")
    what = sys.argv[3] if len(sys.argv) > 3 else ""
    if what != "places":
        pg.evaluate("game.renderer.setAnimationLoop(null)")
        for name, data in pg.evaluate(ITEMS).items():
            im = Image.open(io.BytesIO(base64.b64decode(data.split(",")[1]))).resize((320, 180), Image.LANCZOS)
            bands = im.convert("RGBA").split() # dark metal has to stand out on a dark card
            im = Image.merge("RGBA", [c.point(lambda v: round(255 * (v / 255) ** 0.72)) for c in bands[:3]] + [bands[3]])
            im.save(f"{ui}/{name}.webp", quality=86, method=6)
    if what != "items":
        pg.evaluate("game.composer.passes.filter((p) => p.scene && p.scene !== game.scene).forEach((p) => (p.enabled = false))")
        pg.add_style_tag(content="body > :not(canvas) { display: none !important }")
        for name, at in PLACES.items():
            pg.evaluate("async (n) => { await game.load(n); game.renderer.setAnimationLoop(null); }", name)
            pg.evaluate("""([at]) => { for (let i = 0; i < 20; i++) { if (at) { game.world.player.setTranslation({ x: at[0], y: 1.05, z: at[1] }); game.player.lookAt(at[2], at[3], at[4]); } game.frame(1 / 60); } }""", [at])
            im = Image.open(io.BytesIO(pg.screenshot())).convert("RGB").resize((480, 270), Image.LANCZOS)
            im.save(f"{ui}/place-{name}.webp", quality=80, method=6); print(name, flush=True)
    sys.stdout.flush(); os._exit(0)
