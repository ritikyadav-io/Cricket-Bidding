import os
from playwright.sync_api import sync_playwright, expect
url=os.environ["PRIME_SITE"]
with sync_playwright() as w:
    b=w.chromium.launch(executable_path="/usr/bin/chromium")
    p=b.new_page(viewport={"width":320,"height":640},is_mobile=True,has_touch=True,service_workers='block')
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.route("**/rivals.webp*",lambda r:r.abort())
    p.add_init_script("sessionStorage.installOffered='yes'")
    p.goto(url)
    def tap(key):p.locator('[data-action="'+key+'"]:visible').first.tap()
    p.wait_for_function("document.querySelector('#intro img')?.naturalWidth>0")
    assert p.locator("#intro img").evaluate("el=>el.src.startsWith('data:image/') && el.naturalWidth>=900 && el.naturalHeight>=1500")
    p.screenshot(path="/tmp/launch41.png")
    p.wait_for_selector("#intro",state="detached",timeout=12000)
    expect(p.locator(".attendance")).to_be_visible()
    tap("all")
    tap("next")
    p.go_back()
    expect(p.locator(".attendance")).to_be_visible()
    tap("resumeGame")
    tap("call-0")
    tap("flip")
    p.reload()
    p.wait_for_selector("#intro",state="detached",timeout=12000)
    expect(p.locator(".attendance")).to_be_visible()
    assert p.evaluate("scrollY===0")
    p.screenshot(path="/tmp/home41.png")
    for width,height in [(320,640),(360,740),(390,844),(430,932),(844,390)]:
        p.set_viewport_size(dict(width=width,height=height))
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('aside button, .people button')].every(e=>e.getBoundingClientRect().right<=innerWidth+1 && e.scrollWidth<=e.clientWidth+1)")
    tap("resumeGame")
    tap("reset")
    tap("clear")
    expect(p.locator(".attendance")).to_be_visible()
    assert p.evaluate("!localStorage.primePaused && state.players.length===0 && state.regulars.length>0")
    assert not errors,errors
    print("Portrait, players-first launch, resume, back, viewport, restart passed")
