"""Check reachability at a short visual height with a text field focused."""
import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport={'width':320,'height':640},is_mobile=True,has_touch=True,service_workers='block')
    p.add_init_script("sessionStorage.installOffered='yes'")
    p.set_default_timeout(14000)
    p.goto(os.environ['PRIME_SITE'])
    p.wait_for_selector('#intro',state='detached')
    p.locator('main form input').fill('New player A, New player B')
    p.set_viewport_size(dict(width=320,height=326))
    def reachable(selector):
        el=p.locator(selector).first
        el.scroll_into_view_if_needed()
        assert el.evaluate("""b=>{let r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}"""),selector
    reachable('main form button')
    p.locator('main form button').tap()
    expect(p.locator('.people [aria-pressed=true]')).to_have_count(2)
    for selector in ['[data-action=paste]','[data-action=next]','[data-live=lobby]']:
        reachable(selector)
    p.locator('[data-action=paste]').tap()
    p.locator('textarea').fill('New player C')
    reachable('#action [data-action=import]')
    p.locator('[data-action=import]').tap()
    expect(p.locator('.people [aria-pressed=true]')).to_have_count(3)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    b.close()
    print('Short viewport add, paste and mode controls passed')
