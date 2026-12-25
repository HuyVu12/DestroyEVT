import sys, functools, threading, http.server
from playwright.sync_api import sync_playwright

# Windows: the real graphics card. Elsewhere: software drawing, good for logic and pictures, useless for speed.
CHROME = dict(channel="chrome", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]) if sys.platform == "win32" else dict(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
root, out = sys.argv[1], sys.argv[2]

class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}
    def log_message(self, *a): pass

srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=root))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_port}/voxel/"
errors = []

with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 1280, "height": 760})
    pg.on("console", lambda m: m.type in ("error", "warning") and errors.append(m.text))
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url)
    pg.wait_for_timeout(2500)
    for i, t in enumerate(["computer", "house", "car", "rocket"]):
        pg.click(f"[data-target={t}]")
        pg.wait_for_timeout(600)
        pg.screenshot(path=f"{out}/{t}.png")
        pg.keyboard.press(str(i % 5 + 1))
        y = 400
        pg.mouse.move(640, y)
        pg.mouse.down()
        pg.wait_for_timeout(700)
        pg.mouse.up()
        pg.wait_for_timeout(1200)
        print(t, "hit:", pg.inner_text("#score"))
        pg.keyboard.press("3")
        pg.mouse.click(610, 430)
        pg.wait_for_timeout(330)
        pg.screenshot(path=f"{out}/{t}-boom.png")
        pg.wait_for_timeout(2200)
        print(t, "bazooka:", pg.inner_text("#score"))
        pg.screenshot(path=f"{out}/{t}-after.png")
    for key in "45":
        pg.click("#reset")
        pg.keyboard.press(key)
        pg.mouse.move(640, 420)
        pg.mouse.down()
        pg.wait_for_timeout(900)
        pg.screenshot(path=f"{out}/weapon{key}.png")
        pg.mouse.up()
        pg.wait_for_timeout(2000)
        print("weapon", key, pg.inner_text("#score"))
    print("fps:", pg.evaluate("new Promise(r=>{let n=0,t=performance.now();(function f(){if(++n<60)requestAnimationFrame(f);else r(Math.round(n*1000/(performance.now()-t)))})()})"))
    m = b.new_page(viewport={"width": 390, "height": 780}, has_touch=True, is_mobile=True, device_scale_factor=2)
    m.on("pageerror", lambda e: errors.append(str(e)))
    m.goto(url)
    m.wait_for_timeout(2500)
    m.touchscreen.tap(195, 410)
    m.wait_for_timeout(1000)
    print("mobile tap:", m.inner_text("#score"))
    m.screenshot(path=f"{out}/mobile.png")
    b.close()
srv.shutdown()
print("errors:", errors)
