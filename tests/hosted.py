"""Read-only mobile checks for the published app. Run with python tests/hosted.py."""
import os
from playwright.sync_api import sync_playwright, expect

url = os.environ.get("PRIME_SITE", "https://prime-duel-cricket-726.lustrousbegonia8.chatgpt.site") + "/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    for blocked, width in [(True, 393), (False, 360)]:
        page = browser.new_page(
            viewport={"width": width, "height": 850},
            is_mobile=True, has_touch=True, reduced_motion="reduce",
        )
        errors, responses = [], []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("response", lambda r: responses.append((r.url, r.status)))
        if blocked:
            def filter_request(route):
                if route.request.resource_type in ("fetch", "xhr"):
                    route.abort("failed")
                else:
                    route.continue_()
            page.route("**/*", filter_request)
        page.goto(url)
        page.wait_for_function("navigator.serviceWorker.controller !== null",timeout=22000)
        page.reload()
        assert page.evaluate("!!navigator.serviceWorker.controller")
        print("Installed service worker controls refreshed page",page.evaluate("caches.keys()"))
        responses.clear()
        page.locator("[data-action=tab-Plan]").tap()
        expect(page.locator("#planLink")).to_be_visible(timeout=18000)
        expect(page.locator("main")).not_to_contain_text("Live schedule unavailable")
        page.locator("#panelLink").tap()
        expect(page.locator('main a[href^="/signin-with-chatgpt"]')).to_be_visible()
        expect(page.locator("main")).not_to_contain_text("Reconnect")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if blocked:
            assert responses.count((url+"match-page",200)) >= 2, responses[-4:]
        else:
            assert (url+"api/team",200) in responses
            assert (url+"api/room",200) in responses
        print(width, "Plan and Admin passed", "with blocked fetch/XHR" if blocked else "online", flush=True)
        if not blocked:
            page.context.set_offline(True)
            page.locator("[data-action=tab-Plan]").tap()
            expect(page.locator("main")).to_contain_text("Live schedule unavailable",timeout=20000)
            page.context.set_offline(False)
            expect(page.locator("#planLink")).to_be_visible()
            expect(page.locator("main")).not_to_contain_text("Live schedule unavailable")
            print("Offline recovery passed")
            page.goto(url+"?panel=1")
            expect(page.locator('main a[href^="/signin-with-chatgpt"]')).to_be_visible()
            with page.expect_response("**/signin-with-chatgpt?*") as response:
                page.locator('main a[href^="/signin-with-chatgpt"]').tap(no_wait_after=True)
            assert response.value.status in (302,303,307)
            assert response.value.headers["location"].startswith("https://auth.openai.com/")
            print("Hosted admin sign-in redirect passed")
        assert not errors, errors
        page.close()
    browser.close()
