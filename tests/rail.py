from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
    b=w.chromium.launch(executable_path="/usr/bin/chromium")
    p=b.new_page(viewport=dict(width=360,height=740),has_touch=True,is_mobile=True)
    p.set_content(Path('public/runner.html').read_text())
    p.locator('nav button').first.tap()
    client=p.context.new_cdp_session(p)
    def swipe(x,y):
        for kind,points in [('touchStart',[dict(x=170,y=420)]),('touchMove',[dict(x=170+x,y=420+y)]),('touchEnd',[])]:
            client.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=points))
    swipe(-65,0)
    assert p.evaluate('lane===-1')
    swipe(65,0)
    assert p.evaluate('lane===0')
    swipe(0,-80)
    assert p.evaluate('jump>0')
    swipe(0,90)
    assert p.evaluate('slide>0 && !jump')
    p.touchscreen.tap(170,400)
    assert p.evaluate('jump>0')
    p.evaluate('reset();meters=items.find(o=>o.k===4).d-12;items=items.filter(o=>o.d>meters);draw()')
    p.screenshot(path='/tmp/rail.png')
    print(p.evaluate("""()=>{
      let rows=0,trains=0
      for(let i=0;i<100;i++){
        reset();let previousLane=0,previousD=0
        for(let j=0;j<150;j++){
          populate()
          const row=items.filter(o=>o.k).sort((a,b)=>a.d-b.d)[0]
          const safe=items.find(o=>!o.k&&o.d===row.d).l
          if(Math.abs(previousLane-safe)>1 || items.some(o=>o.k&&o.d===row.d&&o.l===safe))throw Error('unsafe')
          if((row.d-previousD)/speedAt(row.d)<1.25)throw Error('too close')
          rows++;trains+=Number(row.k===4)
          previousLane=safe;previousD=row.d
          meters=row.d;items=items.filter(o=>o.d>meters)
        }
      }
      reset();items=[{k:4,l:0,d:0}];tick(.01)
      if(mode!=='over')throw Error('missed train')
      return {rows,trains}
    }"""))
    b.close()
