"""Hold back external styles and confirm the portrait is the first visible screen."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/chromium")
    p=b.new_page(viewport={"width":360,"height":780},is_mobile=True,service_workers="block")
    held=[]
    p.route("**/*.css",lambda route:held.append(route))
    p.goto(os.environ["PRIME_SITE"],wait_until="commit")
    p.wait_for_function("document.querySelector('#intro img')?.naturalWidth>900",timeout=5500)
    assert len(held)>=2
    assert p.evaluate("document.elementFromPoint(innerWidth/2,innerHeight/2).closest('#intro')!==null")
    assert p.locator("#intro img").bounding_box()["height"]>=779
    for route in held:route.continue_()
    p.wait_for_selector('#intro',state='detached',timeout=12000)
    assert p.locator('.attendance').is_visible()
    assert p.locator('[data-live=lobby]').bounding_box()['y']<780
    b.close()
    print("First paint with delayed styles passed")
