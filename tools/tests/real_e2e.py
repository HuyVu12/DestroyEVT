import os, sys, functools, threading, http.server
from playwright.sync_api import sync_playwright

# Windows: the real graphics card. Elsewhere: software drawing, good for logic and pictures, useless for speed.
CHROME = dict(channel="chrome", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]) if sys.platform == "win32" else dict(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
root, out = sys.argv[1], sys.argv[2]

class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}
    def log_message(self, *a): pass
    # Where cdn.jsdelivr.net is blocked: LIBS=<node_modules with three and @dimforge/rapier3d-compat> serves the same files from disk.
    def do_GET(self):
        libs = os.environ.get("LIBS")
        file = self.path.split("?")[0]
        if libs and file.startswith("/npm/"):
            name = file[5:].replace("@0.180.0", "").replace("@0.21.0", "")
            return self.reply(open(os.path.join(libs, name), "rb").read(), name)
        if libs and file.startswith("/real") and file.endswith((".js", "/", ".html")):
            name = file[1:] + ("index.html" if file.endswith("/") else "")
            return self.reply(open(os.path.join(root, name), "rb").read().replace(b"https://cdn.jsdelivr.net", b"http://" + self.headers["Host"].encode()), name)
        super().do_GET()
    def reply(self, body, name):
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(name))
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

http.server.ThreadingHTTPServer.request_queue_size = 128
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=root))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_port}/real/"
errors = []

part = sys.argv[3] if len(sys.argv) > 3 else "computer house car rocket weapons mobile"  # name some of these to run only them

with sync_playwright() as p:
    b = p.chromium.launch(**CHROME)
    pg = b.new_page(viewport={"width": 1280, "height": 760})
    pg.on("console", lambda m: m.type in ("error", "warning") and errors.append(m.text))
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("response", lambda r: r.status >= 400 and errors.append(f"{r.status} {r.url}"))
    pg.goto(url)
    pg.wait_for_function("window.game && window.game.world", timeout=60000)
    pg.wait_for_timeout(2500)
    broken = "window.game.world.broken"
    def go(target):
        """Give the mouse back, which opens the menu, choose a level in the menu, take the mouse again with a hammer that reaches nothing from there."""
        pg.evaluate("document.exitPointerLock()")
        pg.wait_for_function("!document.body.classList.contains('playing')")
        pg.evaluate("window.before = game.world; document.getElementById('menu').open || document.getElementById('open-menu').click()")
        pg.click(f"[data-target={target}]")
        pg.wait_for_function("game.world !== window.before", timeout=60000)
        pg.keyboard.press("1")
        pg.wait_for_timeout(600)
        pg.mouse.click(640, 400)
        pg.wait_for_timeout(300)
    for t in [t for t in ["computer", "house", "car", "rocket"] if t in part]:
        go(t)
        pg.keyboard.press("1")
        pg.mouse.move(640, 400)
        pg.wait_for_timeout(1500)
        # nothing may move before the player touches it
        assert_idle = pg.evaluate(broken)
        pg.screenshot(path=f"{out}/r-{t}.png")
        pg.mouse.click(640, 400)
        pg.wait_for_timeout(250)
        pg.screenshot(path=f"{out}/r-{t}-hammer.png")
        pg.wait_for_timeout(1200)
        h = pg.evaluate(broken)
        pg.evaluate("game.pick('bazooka')")
        pg.wait_for_timeout(500)
        pg.mouse.click(600, 420)
        pg.wait_for_timeout(750)
        pg.screenshot(path=f"{out}/r-{t}-boom.png")
        pg.wait_for_timeout(2500)
        pg.screenshot(path=f"{out}/r-{t}-after.png")
        print(t, "idle", assert_idle, "hammer", h, "bazooka", pg.evaluate(broken), "of", pg.evaluate("window.game.world.total"))
    for name in ["pistol", "rifle", "shotgun", "grenade"] if "weapons" in part else []:
        go("house")
        pg.evaluate("n => game.pick(n)", name)
        pg.mouse.move(560, 420)
        pg.wait_for_timeout(700)
        pg.mouse.down()
        pg.wait_for_timeout(60)
        pg.screenshot(path=f"{out}/w-{name}.png")
        pg.wait_for_timeout(900)
        pg.mouse.up()
        pg.wait_for_timeout(2500)
        pg.screenshot(path=f"{out}/w-{name}-after.png")
        print(name, pg.evaluate(broken))
    if "mobile" in part:
        m = b.new_page(viewport={"width": 390, "height": 780}, has_touch=True, is_mobile=True, device_scale_factor=2)
        m.on("pageerror", lambda e: errors.append(str(e)))
        m.goto(url)
        m.wait_for_function("window.game && window.game.world", timeout=60000)
        m.wait_for_timeout(2500)
        m.touchscreen.tap(195, 410)
        m.wait_for_timeout(1500)
        print("mobile tap:", m.evaluate(broken))
        m.screenshot(path=f"{out}/r-mobile.png")
    b.close()
srv.shutdown()
print("errors:", [e for e in errors if "404" not in e][:20], len(errors))
