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
 p.wait_for_selector("#intro");p.wait_for_selector("#intro",state="detached",timeout=6500)
 p.click("#install");p.wait_for_selector("#installer");p.click("#later")
 p.click("#menu");p.click("#drawer > button")
 p.fill("main input","Player B + 21");p.press("main input","Enter")
 def c(a):p.locator('[data-action="'+a+'"]:visible').first.click()
 assert p.locator('.people button').count()==22
 c('tab-Roster');c('edit-0');p.fill('#name','Test');c('save-0');c('edit-0');c('forget-0');c('delete-0')
 p.reload();p.click("#skip")
 assert p.locator('.people button').count()==21
 p.fill('main input','Player A');p.press('main input','Enter')
 p.click('#live button');p.wait_for_selector('#invite')
 q.goto(url+'#watch='+p.evaluate('code'))
 q.wait_for_selector('#talk')
 for s,t in [(p,q),(q,p)]:
  s.fill('#talk input','hello'+str(s==p));s.press('#talk input','Enter')
  t.wait_for_function("v=>document.querySelector('#messages').textContent.includes(v)",arg='hello'+str(s==p))
 c('next');p.select_option('#caller',index=1);c('call-0');c('flip')
 assert p.evaluate('state.first===1-state.face')
 c('next');c('pick-0');c('confirm-0')
 q.wait_for_function("document.querySelector('#score').textContent.includes('Latest pick')")
 q.wait_for_timeout(1800);assert q.locator('#status').is_visible()
 assert q.locator('[data-action]').count()==0
 p.click('#end');q.wait_for_selector('#live a')
 p.context.set_offline(True);p.reload();p.click('#skip');assert p.locator('section').count()==2;print('ok')
