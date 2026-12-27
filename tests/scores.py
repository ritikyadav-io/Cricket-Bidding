import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium')
 p=b.new_page(viewport={"width":360,"height":780},is_mobile=True,has_touch=True,service_workers='block')
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("sessionStorage.installOffered='yes'")
 if not os.getenv("PRIME_SITE"):
  p.route('**/api/sport',lambda r:r.fulfill(json={'status':200,'games':[{'league':'Twenty20','status':'Innings break','teams':[{'name':'Chennai Super Kings','score':'191/5 (20 ov)'},{'name':'Royal Challengers Bengaluru','score':'Yet to bat'}]}]}))
  p.route('**/api/scores',lambda r:r.fulfill(body='<rss><channel><item><title>Australia 228/10 v New Zealand 109/3 *</title><link>https://example.org/match/123</link></item></channel></rss>'))
 p.goto(os.getenv('PRIME_SITE','http://localhost:4393/'))
 p.wait_for_timeout(1400)
 p.screenshot(path='/tmp/newposter.png')
 assert p.locator('#intro').evaluate("el=>getComputedStyle(el,'::after').content")=='none'
 p.wait_for_timeout(4000)
 expect(p.locator('#intro')).to_be_visible()
 p.wait_for_selector('#intro',state='detached',timeout=5000)
 p.locator('main [data-scores]').tap()
 expect(p.locator('#scorePage')).to_be_visible()
 assert not p.locator("dialog[open]").count()
 p.wait_for_function('!document.querySelector("#boardRefresh").disabled')
 print(p.locator("#scoreStamp").inner_text(),flush=True)
 p.screenshot(path='/tmp/scoresnew.png')
 for width,height in [(320,568),(390,844),(430,932),(844,390)]:
  p.set_viewport_size(dict(width=width,height=height))
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert p.locator(".fixtureFoot a").evaluate_all("els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)")
 if not os.getenv('PRIME_SITE'):
  p.fill('#scoreQuery','RCB')
  expect(p.locator('.fixture')).to_have_count(1)
  p.fill('#scoreQuery','nz')
  expect(p.locator('.fixture')).to_have_count(1)
  p.fill('#scoreQuery','')
 p.select_option('#scoreLeague','sport')
 p.wait_for_function('!document.querySelector("#boardRefresh").disabled')
 p.locator('#boardBack').tap()
 expect(p.locator('.attendance')).to_be_visible()
 p.go_forward()
 expect(p.locator('#scorePage')).to_be_visible()
 p.go_back()
 assert not errors,errors
 print("Splash, page, viewport and history passed")
