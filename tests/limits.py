"""Check atomic rejection at roster, name, guest and import boundaries."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    p=browser.new_page(reduced_motion='reduce')
    p.set_default_timeout(9000)
    p.add_init_script("sessionStorage.installOffered='yes'")
    p.goto('http://localhost:'+os.getenv('PORT','3000')+'/')
    p.wait_for_selector("#intro",state="detached",timeout=12000)
    def add(text):
        p.fill('main input', text)
        p.press('main input','Enter')
    def rejected(text):
        before=p.evaluate('localStorage.prime')
        add(text)
        p.click('#action [data-action=close]')
        assert p.evaluate('localStorage.prime')==before
    rejected('Sample + 100')
    rejected('x'*49)
    add('x'*48)
    rejected('X'*48)
    add(','.join('Player '+str(i) for i in range(499)))
    assert p.locator('.people button').count()==500
    rejected('Overflow')
    p.click("#menu")
    p.click('[data-action="tab-Data"]')
    before=p.evaluate('localStorage.prime')
    for action,file in [('excel','bad.xlsx'),('restore','bad.json')]:
        with p.expect_file_chooser() as fc:
            p.click('[data-action="'+action+'"]')
        fc.value.set_files(dict(name=file,mimeType='application/octet-stream',buffer=b'broken'))
        p.wait_for_selector('#action h1')
        assert p.inner_text('#action h1').lower()=='check file'
        p.click('#action [data-action=close]')
        assert p.evaluate('localStorage.prime')==before
    print('Limits and import rejection passed')
