from playwright.sync_api import sync_playwright
import os
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 p,q=[b.new_page(viewport={'width':360,'height':780}) for _ in range(2)]
 for t in [p,q]:
  t.set_default_timeout(3200)
  t.on('pageerror',lambda e:print('error',e))
 url='http://localhost:'+os.getenv('PORT','3000')+'/'
 p.goto(url)
 p.wait_for_selector("#intro");p.wait_for_selector("#intro",state="detached",timeout=10500)
 p.click("#install");p.wait_for_selector("#installer");p.click("#later")
 p.click("#menu");p.click("#drawer > button")
 p.fill("main input","Player B + 21");p.press("main input","Enter")
 def c(a):p.locator('[data-action="'+a+'"]:visible').first.click()
 assert p.locator('.people button').count()==22
 c('tab-Roster');c('edit-0');p.fill('#name','Test');c('save-0');c('edit-0');c('forget-0');c('delete-0')
 p.reload();p.wait_for_selector("#intro",state="detached",timeout=10500)
 assert p.locator('.people button').count()==21
 p.fill('main input','Player A');p.press('main input','Enter')
 c('next');p.select_option('#caller',index=1);c('call-0')
 def act(t,v):
  t.click('[data-live="'+v+'"]',timeout=10500)
 act(p,'create');act(p,'seat0')
 invite=p.input_value('#inviteURL')
 act(p,'cancel')
 q.goto(invite);act(q,'accept')
 fan=b.new_page(viewport={'width':360,'height':780})
 fan.goto(invite.split('&')[0]);fan.wait_for_selector('#discussion')
 fan.click('summary');fan.fill('#message','Good luck');fan.press('#message','Enter')
 p.wait_for_function("document.querySelector('#messages').textContent.includes('Good luck')",timeout=10500)
 assert not fan.locator('[data-live^="pick"]').count()
 for i in range(22):
  p.wait_for_function("n=>match.picks.length===n",arg=i,timeout=10500)
  t=[p,q][p.evaluate('match.turn')]
  act(t,'pick'+str(i));act(t,'choose')
 act(q,'begin');q.wait_for_selector('[data-live=over]');act(q,'over');act(q,'ended');act(q,'finish');q.fill('#runs0','70');q.fill('#runs1','71');act(q,'score')
 fan.wait_for_function("match.result?.winner==='Prime Mishra'",timeout=10500)
 p.wait_for_function("state.history[0]?.winner==='Prime Mishra'",timeout=10500)
 assert not fan.locator('[data-live=finish]').count()
 act(p,'end');act(p,'terminate')
 fan.wait_for_selector('main a',timeout=10500)
 print('Three-session draft passed')
