import subprocess, time, os
from playwright.sync_api import sync_playwright
root = "/tmp/turkey_v3"
os.makedirs(root + "/screenshots", exist_ok=True)
srv = subprocess.Popen(["node", "serve.ts", "--port", "8137"], cwd=root)
time.sleep(1.2)
shots = [("01-chase.jpg","?shot=chase&seed=1"),("02-title.jpg","?shot=title&seed=1"),
         ("03-kitchen.jpg","?shot=kitchen&seed=7"),("04-escaped.jpg","?shot=escaped&seed=1")]
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/home/agentuser/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome", args=["--no-sandbox"])
        pg = b.new_page(viewport={"width":1280,"height":720})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
        for name, q in shots:
            pg.goto(f"http://localhost:8137/{q}")
            pg.wait_for_function("window.__shotReady === true", timeout=60000)
            time.sleep(0.4)
            pg.screenshot(path=f"{root}/screenshots/{name}", type="jpeg", quality=85)
            print("shot", name)
        print("JS errors:", errs if errs else "none")
        b.close()
finally:
    srv.terminate()
