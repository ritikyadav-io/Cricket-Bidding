"""Exercise Gully Rush on a narrow phone."""
import os,re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

site=os.getenv("PRIME_SITE")
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium")
    p=browser.new_page(viewport={"width":320,"height":800},has_touch=True,is_mobile=True,reduced_motion="reduce",service_workers="block")
    if not site:
        def assets(route):
            file=Path("public")/(urlparse(route.request.url).path[1:] or "index.html")
            if file.is_file():return route.fulfill(path=str(file))
            route.abort()
        p.route("**/*",assets)
    p.set_default_timeout(11000)
    p.add_init_script("sessionStorage.installOffered='yes'")
    p.goto(site or "https://localhost/")
    p.get_by_text("Play sound",exact=True).tap()
    p.wait_for_function("splashSound.currentTime>0",timeout=4000)
    p.wait_for_selector("#intro",state="detached",timeout=12000)
    p.get_by_role('button',name="Rush",exact=True).tap()
    f=p.frame_locator('iframe[title="Gully Rush"]')
    f.locator("nav button").first.tap()
    game=p.frames[-1]
    f.locator('[aria-label=Left]').tap()
    assert game.evaluate('lane===-1')
    p.keyboard.press('ArrowRight')
    assert game.evaluate('lane===0')
    f.locator('[aria-label=Jump]').tap()
    assert game.evaluate('jump>0')
    f.locator('[aria-label=Slide]').tap()
    assert game.evaluate('slide>0')
    f.locator('#pause').tap()
    f.get_by_text("Resume").tap()
    game.evaluate('items=[{l:0,d:meters,k:3}];slide=0')
    f.get_by_text('Switch player').tap()
    f.locator('nav button').last.tap()
    assert game.evaluate('hero===1 && mode==="run"')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.screenshot(path='/tmp/rush.png')
    browser.close()
