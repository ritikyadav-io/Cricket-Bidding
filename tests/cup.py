"""Check the mobile tab order and all three games using local app assets."""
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
    p.wait_for_selector("#intro",state="detached",timeout=12000)
    assert [t.lower() for t in p.locator('aside button').all_text_contents()]==['play','plan','players','kit','cup','results']
    p.locator('[data-action=tab-Cup]').tap()
    def press(key):
        p.locator('[data-cup="'+key+'"]').tap()
    def play():
        for i in range(2):
            press("bowl")
            press("0")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    press("solo")
    press("bowl")
    p.wait_for_function("""()=>{const data=document.querySelector('#oval').getContext('2d').getImageData(82,90,38,9).data;for(let i=0;i<data.length;i+=4)if(data[i]===239){document.querySelectorAll('#pad button')[['◀ CUT','▲ DRIVE','PULL ▶'].indexOf(document.querySelector('#cupLine').textContent)].click();return true}return false}""")
    expect(p.locator("#cupLine")).to_contain_text(re.compile("SIX!|FOUR!|RUN"))
    press("menu")
    press("full")
    play()
    press("next")
    for delivery in ("spin","york"):
        press(delivery)
        p.wait_for_function("""()=>{
          const marker=document.querySelector(".accuracy em");
          if(marker && Math.abs(parseFloat(marker.style.left)-50)<7){
            document.querySelector('[data-cup=release]').click();
            return true;
          }
        }""")
    expect(p.locator("#cupHud")).to_contain_text("0/2")
    expect(p.locator("#cupHelp")).to_contain_text("Match tied")
    press("menu")
    press("side")
    press("solo")
    play()
    expect(p.locator("#cupHelp")).to_contain_text("won")
    press("menu")
    press("pair")
    play()
    press("next")
    play()
    expect(p.locator("#cupHelp")).to_contain_text("Match tied")
    p.locator('[data-action=tab-Rivalry]').tap()
    expect(p.locator('aside .active')).to_have_text("Results")
    browser.close()
    print("Solo, both pass-and-play turns, layout and Results passed")
