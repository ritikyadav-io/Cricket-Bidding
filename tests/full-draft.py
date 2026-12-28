"""Run from repository root. Browser traffic stays inside the test harness."""
import json, os, subprocess
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
base="https://draft.test/"
driver=subprocess.Popen(["node","tests/helpers/draft-driver.mjs"],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
errors=[]
def client(browser, role, url):
    page=browser.new_page(viewport={"width":375,"height":812},is_mobile=True,has_touch=True,reduced_motion="reduce",service_workers="block",permissions=["microphone"])
    page.on("pageerror", lambda e:errors.append(str(e)))
    def route(r):
        path=urlparse(r.request.url).path
        if path in ["/api/team","/api/room","/match-sync"]:
            m={"action":"panel"} if path=="/api/team" else r.request.post_data_json
            driver.stdin.write(json.dumps(dict(role=role,m=m))+"\n")
            driver.stdin.flush()
            return r.fulfill(content_type="application/json",body=driver.stdout.readline())
        if path=="/regulars.js":
            data=Path("regulars.js").read_text() if os.getenv("TEST_LINEUP") else "window.initialRegulars="+json.dumps(["Player %02d"%i for i in range(20)])
            return r.fulfill(content_type="text/javascript",body=data)
        file=Path("public")/(path[1:] or "index.html")
        if file.parent==Path("public") and file.is_file():return r.fulfill(path=str(file))
        r.abort()
    page.route("**/*",route)
    page.add_init_script("window.WebSocket=undefined")
    page.set_default_timeout(11000)
    page.add_init_script("sessionStorage.installOffered='yes'")
    page.goto(url)
    page.wait_for_selector("#intro",state="detached",timeout=15000)
    return page
def tap(p,action):p.locator('[data-live="'+action+'"]').first.tap()
def invite(p,action):
    tap(p,action)
    link=p.locator("#inviteURL").input_value()
    tap(p,"cancel")
    return link
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--allow-loopback-in-peer-connection","--use-fake-device-for-media-stream","--autoplay-policy=no-user-gesture-required"])
    h=client(browser,2,base)
    h.locator("[data-action=tab-Plan]").tap()
    h.locator("[data-plan=new]").tap()
    h.locator("#venue").fill("Practice Ground")
    h.locator("[data-plan=create]").tap()
    expect(h.locator("main")).to_contain_text("Practice Ground")
    h.locator("[data-action=tab-Play]").tap()
    print("Planner save and refresh passed",flush=True)
    h.close()
    h=client(browser,-1,base)
    expect(h.locator(".people button")).to_have_count(20)
    h.locator("[data-action=all]").tap()
    tap(h,"lobby")
    links=[invite(h,name) for name in ["dariya","mishra","watch"]]
    assert len(set(links))==3 and all(len(url.split("#")[1])<=46 for url in links)
    a,b,f=[client(browser,-1,url) for url in links]
    for page,role in zip([a,b,f],[0,1,-1]):
        page.wait_for_function("role=>match?.role===role",arg=role)
        assert not page.locator("#seatLogin").count()
    expect(f.locator("#tools .bench")).to_have_count(20)
    f.locator("#groupCall [data-scores]").tap()
    expect(f.locator("#scorePage")).to_be_visible()
    f.locator("#boardBack").tap()
    expect(f.locator("#tools .bench")).to_have_count(20)
    f.locator("[data-cup=open]").tap()
    f.locator("[data-cup=solo]").tap()
    for i in range(2):
        f.locator("[data-cup=bowl]").tap()
        f.locator('[data-cup="0"]').tap()
    f.locator("[data-cup=post]").tap()
    expect(f.locator("#cupTable .row")).to_have_count(1)
    f.locator("[data-cup=close]").tap()
    b.locator("[data-cup=open]").tap()
    expect(b.locator("#cupTable .row")).to_have_count(1)
    b.locator("[data-cup=close]").tap()
    print("Cup game and room leaderboard passed",flush=True)
    f.locator("[data-cup=open]").tap()
    for p in (h,a,b,f):
        p.evaluate("""()=>{window.tossSeen=[];new MutationObserver(m=>m.forEach(v=>v.addedNodes.forEach(n=>{if(n.classList?.contains('reveal'))tossSeen.push(n.innerText)}))).observe(document.body,{childList:true})}""")
    tap(a,"heads")
    for p in (h,a,b,f):
        expect(p.locator("#board")).to_contain_text("called heads")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not f.locator('[data-live^=pick]').count()
    assert f.evaluate("tossSeen.length")==0
    f.locator("[data-cup=close]").tap()
    for p in (h,a,b,f):p.wait_for_function("tossSeen.length===1")
    assert len({p.evaluate("tossSeen[0]") for p in (h,a,b,f)})==1
    outcome=f.evaluate("[match.caller,match.call,match.face,match.first]")
    f.reload()
    f.wait_for_selector("#intro",state="detached",timeout=14000)
    expect(f.locator("#board")).to_contain_text("called heads")
    tap(f,"replayToss")
    expect(f.locator(".reveal")).to_contain_text("TOSS REPLAY")
    assert f.evaluate("[match.caller,match.call,match.face,match.first]")==outcome
    expect(f.locator(".reveal")).to_have_count(0)
    print("20 names, two private links, spectator link and toss passed",flush=True)
    f.locator("#discussion summary").tap()
    f.locator("#message").fill("Good luck both teams")
    f.locator("#talk button").tap()
    expect(h.locator("#messages")).to_contain_text("Good luck both teams")
    for p in (a,f):
        p.locator('[data-talk=open]').tap()
        p.locator('[data-talk=enter]').tap()
        expect(p.locator('[data-talk=toggle]')).to_contain_text("Unmute")
    for p in (a,f):
        expect(p.locator(".speakerList span")).to_have_count(2)
    if os.getenv("CHECK_RTC"):
        for p in (a,f):
            expect(p.locator("#voice small")).to_contain_text("1 connected",timeout=18000)
    f.locator('[data-talk=toggle]').tap()
    expect(a.locator(".speakerList .talking")).to_have_count(1)
    if os.getenv("CHECK_RTC"):a.wait_for_function("document.querySelector('#audios audio')?.currentTime>0")
    f.locator('[data-talk=toggle]').tap()
    for p in (a,f):p.locator('[data-talk=leave]').tap()
    f.locator('[data-note=record]').tap()
    expect(f.locator('[data-note=send]')).to_be_visible()
    f.wait_for_timeout(1400)
    f.locator('[data-note=send]').tap()
    h.locator("#discussion summary").tap()
    h.locator("#messages [data-note]").tap()
    h.wait_for_function("document.querySelector('#notePlayer audio')?.currentTime>0")
    print("Watcher chat, voice presence, mute and voice message playback passed",flush=True)
    first=0 if a.locator("#board h1").inner_text().lower()=="your pick" else 1
    for i in range(20):
        p=(a,b)[(first+i)%2]
        if i==0:
            waiting=(a,b)[1-first]
            waiting.locator('[data-cup=open]').tap()
            waiting.locator('[data-cup=solo]').tap()
        if i==1:
            expect(p.locator('#action')).not_to_be_visible()
            print("Captain returned to draft automatically",flush=True)
        if i==8:p.reload()
        tap(p,"pick"+str(i));tap(p,"choose")
    for p in (a,b,h,f):
        expect(p.locator("#board h1")).to_have_text("Teams locked")
        expect(p.locator("#draftLog .row")).to_have_count(20)
    print("20 alternating picks, captain reload and lock passed",flush=True)
    tap(h,"begin");tap(h,"over");tap(h,"ended")
    h.locator("#winner").select_option(label="Prime Mishra")
    h.locator("#groundStart").fill("06:00")
    h.locator("#groundEnd").fill("08:00")
    tap(h,"score")
    for p in (h,a,b,f):
        expect(p.locator(".attendance")).to_be_visible(timeout=15000)
        assert p.evaluate("JSON.parse(localStorage.prime).history[0].winner")=="Prime Mishra"
    assert not errors,errors
    print("All four returned home with winner saved")
    browser.close()
driver.terminate()
