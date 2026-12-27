"""Exercise the app at mobile breakpoints against a running Node server."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

base = 'http://localhost:' + os.getenv('PORT','3000') + '/'
errors = []
with sync_playwright() as w, TemporaryDirectory() as temp:
    b = w.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    p = b.new_page(viewport={'width':360,'height':760}, reduced_motion='reduce',has_touch=True)
    p.set_default_timeout(9000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script("sessionStorage.installOffered='yes'")
    p.goto(base)
    p.wait_for_selector("#intro",state="detached",timeout=12000)
    p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    p.evaluate('document.fonts.ready')
    def c(action):
        p.locator('[data-action="'+action+'"]:visible').first.click()
    def upload(action,f):
        with p.expect_file_chooser() as chooser:
            c(action)
        chooser.value.set_files(f)
    def download(action):
        with p.expect_download() as d:
            c(action)
        path=Path(temp)/d.value.suggested_filename
        d.value.save_as(path)
        assert path.stat().st_size
        return path
    def inspect(name):
        for width,height in [(320,568),(390,844),(430,932),(768,1024),(844,390)]:
            p.set_viewport_size(dict(width=width,height=height))
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), (name,width)
        p.set_viewport_size(dict(width=360,height=760))
        if os.getenv('SHOTS'):
            p.screenshot(path=os.environ['SHOTS']+'/'+name+'.png')
        print(name,flush=True)
    inspect('play')
    p.click('#menu');inspect('drawer');p.keyboard.press('Escape')
    assert not p.is_visible('#drawer')
    p.click('#install');inspect('install');p.click('#later')
    c('paste');p.fill('textarea','Test, '+('A'*49));c('import')
    assert p.is_visible('#action') and not p.locator('.people button[aria-pressed=true]').count()
    c('close')
    c('paste');p.fill('textarea','Alpha + 2, Bravo, Charlie, Delta, Charlie, Echo');c('import')
    assert p.locator('.people button[aria-pressed=true]').count()==7
    assert p.is_disabled('footer button')
    p.select_option('main select',index=1)
    assert p.is_enabled('footer button')
    c('filter-in');assert p.locator('.people button').count()==7
    c('filter-out');assert p.locator('.people button').count()==0
    c('filter-all');inspect('odd')
    c('tab-Roster');inspect('roster')
    p.fill('input[type=search]','Delta')
    assert p.locator('article:visible').count()==1
    c('none');c('all');c('toggle-6')
    c('edit-2');p.select_option('#role',index=1);c('save-2')
    c('tab-Play');c('next');c('playersHome');c('resumeGame')
    p.select_option('main select:not(#caller)',index=1)
    c('call-1');inspect('toss');c('flip');inspect('winner')
    winner=p.inner_text('h1');p.reload();p.wait_for_selector('#intro',state='detached',timeout=15000);assert p.is_visible('.attendance');c('resumeGame');assert winner==p.inner_text('h1')
    c('next');inspect('draft')
    p.click('main .grid button em');c('close')
    c('pick-0');c('confirm-0');c('undo')
    for i in range(6):
        c('pick-0');c('confirm-0')
    c('log');inspect('log');c('close')
    c('trade');inspect('trade');c('swap');c('revert');c('trade');c('swap')
    inspect('review');c('next');inspect('squads')
    assert download('poster').read_bytes().startswith(b'\x89PNG')
    p.evaluate('Object.defineProperty(navigator,"share",{value:async d=>window.shared=d.text})')
    c('share');assert 'Prime Mishra' in p.evaluate('window.shared')
    c('begin');c('over');c('ended');p.select_option('#winner',label='Prime Dariya');p.fill('#groundStart','06:00');p.fill('#groundEnd','08:00');c('record');c('tab-Rivalry')
    inspect('rivalry');c('view-0');c('close')
    p.click('#menu');c('tab-Data');inspect('data')
    backup=download('backup')
    excel=Path(temp)/'sample.xlsx'
    import base64
    encoded=p.evaluate('''async()=>{await loadExcel();const b=new ExcelJS.Workbook();const s=b.addWorksheet('Players');s.addRow(['Name']);for(let i=1;i<=6;i++)s.addRow(['Test '+i]);return btoa(String.fromCharCode(...new Uint8Array(await b.xlsx.writeBuffer())))}''')
    excel.write_bytes(base64.b64decode(encoded))
    upload('restore',dict(name='bad.json',mimeType='application/json',buffer=b'{}'))
    p.wait_for_selector('#action h1');c('close')
    c('reset');c('clear');p.click('#menu');c('tab-Data');upload('restore',backup);c('load')
    upload('excel',excel);inspect('import');c('apply')
    assert p.locator('.people button[aria-pressed=true]').count()==6
    p.context.set_offline(True);p.reload();p.wait_for_selector("#intro",state="detached")
    assert p.is_visible('#network') and p.locator('.people button[aria-pressed=true]').count()==6
    for offline in (True,False):
        p.context.set_offline(offline)
        assert p.goto(base+'no/such/page').status==404
        inspect('404')
        p.click('a');p.wait_for_selector('main form')
    assert not errors,errors
    print('PASS')
