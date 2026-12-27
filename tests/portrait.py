"""Check initial and offline launches on a running server or static deployment."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
    for url in os.environ["PRIME_SITE"].split():
        p=browser.new_page(viewport={"width":360,"height":800},has_touch=True,is_mobile=True)
        p.goto(url)
        for offline in [False,True]:
            if offline:
                p.context.set_offline(True)
                p.reload()
            p.wait_for_function("document.querySelector('#intro img')?.naturalHeight === 1672", timeout=6500)
            print(url,"offline" if offline else "online", "portrait decoded",flush=True)
            if not offline:
                p.screenshot(path="/tmp/portrait"+str(p.url.split(':')[-1].split('/')[0])+".png")
                p.wait_for_function("navigator.serviceWorker.controller !== null",timeout=20000)
        p.context.close()
