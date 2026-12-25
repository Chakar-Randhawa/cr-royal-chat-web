import json, os, sys, urllib.parse, urllib.request
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:3100"
SHOTS = os.environ.get("SHOTS_DIR", "/tmp/cr-royal-e2e-shots")
os.makedirs(SHOTS, exist_ok=True)
results = []

def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))

def fake_log():
    return json.load(urllib.request.urlopen("http://127.0.0.1:54321/__log"))

def login(page):
    page.goto(f"{BASE}/login")
    page.fill("#email", "alice@example.com")
    page.fill("#password", "Str0ng!Passw0rd")
    page.click("button[type=submit]")
    page.wait_for_url("**/dashboard/chat", timeout=15000)
    page.wait_for_selector("text=bob", timeout=15000)

def visible_navs(page):
    return page.locator('nav[aria-label="Main navigation"]:visible').count()

with sync_playwright() as p:
    browser = p.chromium.launch()

    # ------------------------------------------------------------ DESKTOP
    ctx = browser.new_context(viewport={"width": 1280, "height": 800}, bypass_csp=True)
    page = ctx.new_page()
    page_errors = []
    page.on("pageerror", lambda e: page_errors.append(str(e)))

    login(page)
    check("login lands on /dashboard/chat", page.url.endswith("/dashboard/chat"), page.url)
    check("desktop: exactly one main nav visible (rail)", visible_navs(page) == 1, str(visible_navs(page)))
    check("desktop: rail is the visible one", page.locator('nav[aria-label="Main navigation"].md\\:flex').is_visible())
    check("chat list shows bob/carol/dave", all(page.locator(f"text={n}").first.is_visible() for n in ["bob", "carol", "dave"]))
    check("empty detail pane shown", page.locator("text=Select a conversation").is_visible())
    check("rail Chats item is current page", page.locator('nav a[aria-label="Chats"][aria-current="page"]').is_visible())
    check("unread preview text present", page.locator("text=are you coming tonight?").is_visible())
    page.screenshot(path=f"{SHOTS}/desktop-chats.png")

    page.click('nav a[aria-label="Status"]')
    page.wait_for_url("**/dashboard/status")
    page.wait_for_selector("text=No recent updates", timeout=8000)
    check("status pane heading + empty state", page.locator("h1:has-text('Status')").is_visible() and page.locator("text=No recent updates").first.is_visible())
    check("chats pane unmounted on status", page.locator("text=are you coming tonight?").count() == 0)
    page.screenshot(path=f"{SHOTS}/desktop-status.png")

    page.click('nav a[aria-label="Calls"]')
    page.wait_for_url("**/dashboard/calls")
    check("calls pane lists contacts with call buttons", page.locator('button[aria-label="Voice call @bob"]').is_visible() and page.locator('button[aria-label="Video call @carol"]').is_visible())
    page.screenshot(path=f"{SHOTS}/desktop-calls.png")

    page.click('nav a[aria-label="Settings"]')
    page.wait_for_url("**/dashboard/settings")
    check("settings pane rows", all(page.locator(f"text={t}").first.is_visible() for t in ["Profile", "Appearance", "Notifications", "Quick replies", "Log out"]))
    page.click("a:has-text('Appearance')")
    page.wait_for_url("**/dashboard/settings/appearance")
    page.locator('[role=radiogroup]').wait_for()
    check("appearance: theme picker visible + settings list still beside it", page.locator('[role=radiogroup]').is_visible() and page.locator("h1:has-text('Settings')").is_visible())
    page.click('[role=radio]:has-text("Clean White")')
    page.wait_for_timeout(300)
    root_attrs = page.evaluate("() => document.documentElement.outerHTML.slice(0, 200)")
    check("theme switch applied", "clean_white" in root_attrs or "light" in root_attrs.lower(), root_attrs)
    check("appearance: Clean White radio checked", page.locator('[role=radio][aria-checked=true]:has-text("Clean White")').is_visible())
    page.screenshot(path=f"{SHOTS}/desktop-appearance.png")

    page.goto(f"{BASE}/dashboard/settings/notifications")
    page.wait_for_selector("text=Push notifications are set up per device.")
    page.wait_for_timeout(6500)  # beyond the 5s service-worker timeout
    stuck = page.locator('[aria-label="Checking notification status"]').count()
    check("notifications page leaves loading state", stuck == 0, f"spinner count={stuck}")
    page.screenshot(path=f"{SHOTS}/desktop-notifications.png")

    page.goto(f"{BASE}/dashboard/profile")
    page.wait_for_selector("text=Your profile", state="attached")
    check("profile renders inside shell (settings list visible)", page.locator("h1:has-text('Settings')").is_visible())
    page.goto(f"{BASE}/dashboard/quick-replies")
    page.wait_for_selector("h1:has-text('Quick replies')")
    check("quick replies renders inside shell", page.locator("h1:has-text('Settings')").is_visible())
    page.goto(f"{BASE}/dashboard")
    page.wait_for_url("**/dashboard/chat")
    check("/dashboard redirects to /dashboard/chat", True)
    page.goto(f"{BASE}/")
    page.wait_for_url("**/dashboard/chat")
    check("/ redirects signed-in user to chat", True)
    page.goto(f"{BASE}/register")
    page.wait_for_url("**/dashboard/chat")
    check("/register redirects onboarded signed-in user away", True, page.url)

    # --- open a conversation inside the shell (desktop)
    page.goto(f"{BASE}/dashboard/chat")
    page.wait_for_selector("text=bob")
    page.click("a:has-text('@bob')")
    page.wait_for_url("**/dashboard/chat/r1")
    page.wait_for_selector("header >> text=@bob")
    check("room: chat header shows bob", page.locator("header >> text=@bob").first.is_visible())
    check("room: list pane stays beside the conversation", page.locator("aside >> text=carol").is_visible())
    check("room: active row marked current", page.locator('aside [aria-current="page"]:has-text("bob")').is_visible())
    check("room: phone-only back arrow hidden on desktop", not page.locator('a[aria-label="Back to chats"]').is_visible())
    check("room: no page-level scrolling (chat fits the shell)", page.evaluate("() => document.documentElement.scrollHeight <= window.innerHeight"))
    box = page.locator("main").bounding_box()
    check("room: detail pane fills viewport height", abs(box["height"] - 800) < 2, str(box))
    page.screenshot(path=f"{SHOTS}/desktop-room.png")

    # ---------------- Phase 11c: quoted replies, edit, delete (desktop) ----------------
    SELF_ID = "aaaaaaaa-0000-0000-0000-000000000001"
    def msg(mid): return page.locator(f'[data-message-id="{mid}"]')
    def calls(path_suffix, method="POST"):
        return [e for e in fake_log() if e["method"] == method and e["path"].endswith(path_suffix)]
    def wait_insert(pred, timeout=5.0):
        """The newest recorded message insert matching `pred`. Waits for it: an optimistic
        bubble appears before its request has reached the (fake) server."""
        import time
        deadline = time.time() + timeout
        while time.time() < deadline:
            for e in reversed(calls("/rest/v1/messages")):
                body = json.loads(e["body"])
                if pred(body):
                    return body
            page.wait_for_timeout(100)
        raise AssertionError("no matching message insert was recorded")
    def open_menu(mid):
        # A previous menu may still be animating out; opening the next one on top of it would
        # make the item counts below ambiguous.
        page.wait_for_function("() => !document.querySelector('[role=menu]')")
        msg(mid).hover()
        msg(mid).locator('button[aria-label="More message actions"]').click()
        page.locator('[role=menu]').wait_for()
    def textarea_is(expected):
        page.wait_for_function("(v) => document.querySelector('textarea').value === v", arg=expected)
        return True

    page.wait_for_selector('[data-message-id="m-bob3"]')
    check("quote: a reply shows the quoted message with 'You' as its sender",
          msg("m-bob2").locator("text=see you there").is_visible() and msg("m-bob2").locator("text=You").first.is_visible())
    check("quote: an original that no longer exists is reported, not hidden",
          msg("m-bob3").locator("text=Original message unavailable").is_visible())
    msg("m-bob2").locator('button[aria-label^="Jump to the quoted message"]').click()
    page.wait_for_selector('[data-message-id="m-me1"] .ring-2', timeout=3000)
    check("quote: clicking it jumps to and highlights the original", True)

    # --- reply
    msg("m-bob1").hover()
    msg("m-bob1").locator('button[aria-label="Reply to message"]').click()
    check("reply: composer names who is being replied to", page.locator("text=Replying to @bob").is_visible())
    page.press("textarea", "Escape")
    check("reply: Escape cancels the reply", page.locator("text=Replying to").count() == 0)
    msg("m-bob1").hover()
    msg("m-bob1").locator('button[aria-label="Reply to message"]').click()
    page.fill("textarea", "on my way")
    page.press("textarea", "Enter")
    page.wait_for_selector("[data-message-id] >> text=on my way")
    body = wait_insert(lambda b: b.get("content") == "on my way")
    check("reply: the insert carries reply_to_id", body.get("reply_to_id") == "m-bob1", str(body))
    check("reply: the bar is cleared after sending", page.locator("text=Replying to").count() == 0)
    sent = page.locator("[data-message-id]", has_text="on my way").last
    check("reply: the sent bubble shows the quote", sent.locator("text=are you coming tonight?").count() >= 1)

    # --- edit: success
    open_menu("m-me1")
    page.click('[role=menuitem]:has-text("Edit")')
    check("edit: composer enters edit mode pre-filled with the text",
          page.locator("text=Editing message").is_visible() and textarea_is("see you there"))
    check("edit: Send becomes Save",
          page.locator('button[aria-label="Save edit"]').is_visible() and page.locator('button[aria-label="Send message"]').count() == 0)
    check("edit: attaching a file is disabled while editing", page.locator('button[aria-label="Attach file"]').is_disabled())
    edits_before = len(calls("/rpc/edit_message"))
    page.press("textarea", "Enter")   # unchanged text
    page.wait_for_timeout(400)
    check("edit: saving unchanged text makes no request and leaves edit mode",
          len(calls("/rpc/edit_message")) == edits_before and page.locator("text=Editing message").count() == 0)
    open_menu("m-me1")
    page.click('[role=menuitem]:has-text("Edit")')
    textarea_is("see you there")
    page.fill("textarea", "see you there!")
    page.press("textarea", "Enter")
    page.wait_for_selector('[data-message-id="m-me1"] >> text=see you there!')
    last = json.loads(calls("/rpc/edit_message")[-1]["body"])
    check("edit: RPC receives the id and the new text", last.get("p_message_id") == "m-me1" and last.get("p_content") == "see you there!", str(last))
    check("edit: the bubble is labelled 'edited'", msg("m-me1").locator("text=edited").is_visible())
    page.locator("text=Editing message").wait_for(state="hidden", timeout=3000)
    check("edit: edit mode closed and composer emptied", textarea_is(""))
    check("edit: the quote in bob's reply shows the edited text", msg("m-bob2").locator("text=see you there!").is_visible())

    # --- edit: server refuses -> error shown, draft kept
    open_menu("m-me1")
    page.click('[role=menuitem]:has-text("Edit")')
    textarea_is("see you there!")
    page.fill("textarea", "reject-me")
    page.press("textarea", "Enter")
    page.wait_for_selector('[role=alert]:has-text("blocked user")')
    check("edit: a server refusal is explained and the draft is kept",
          page.locator("text=Editing message").is_visible() and textarea_is("reject-me"))
    page.press("textarea", "Escape")
    page.locator("text=Editing message").wait_for(state="hidden", timeout=3000)
    check("edit: Escape leaves edit mode without sending", textarea_is(""))
    check("edit: the bubble kept its last good text", msg("m-me1").locator("text=see you there!").is_visible())

    # --- old message: edit window passed
    open_menu("m-me-old")
    check("edit: no Edit option once the 15-minute window has passed",
          page.locator('[role=menuitem]:has-text("Edit")').count() == 0 and page.locator('[role=menuitem]:has-text("Delete")').is_visible())
    page.keyboard.press("Escape")
    page.wait_for_function("() => !document.querySelector('[role=menu]')")
    # another person's message offers neither
    msg("m-bob1").hover()
    check("actions: no menu on someone else's plain message except Copy",
          msg("m-bob1").locator('button[aria-label="More message actions"]').count() == 1)
    open_menu("m-bob1")
    check("actions: someone else's message cannot be edited or deleted",
          page.locator('[role=menuitem]:has-text("Edit")').count() == 0 and page.locator('[role=menuitem]:has-text("Delete")').count() == 0)
    page.keyboard.press("Escape")

    # --- delete (with media cleanup)
    open_menu("m-me-img")
    page.click('[role=menuitem]:has-text("Delete")')
    check("delete: asks for confirmation", page.locator("text=Delete message?").is_visible())
    deletes_before = len(calls("/rpc/delete_message"))
    page.click('[role=dialog] button:has-text("Cancel")')
    check("delete: Cancel sends nothing", len(calls("/rpc/delete_message")) == deletes_before and msg("m-me-img").locator("text=my photo").is_visible())
    open_menu("m-me-img")
    page.click('[role=menuitem]:has-text("Delete")')
    page.click('[role=dialog] button:has-text("Delete")')
    page.wait_for_selector('[data-message-id="m-me-img"] >> text=This message was deleted')
    check("delete: the RPC is called for that message", json.loads(calls("/rpc/delete_message")[-1]["body"]).get("p_message_id") == "m-me-img")
    removals = [e for e in fake_log() if e["method"] == "DELETE" and e["path"].startswith("/storage/v1/object/chat-attachments")]
    check("delete: the orphaned attachment is removed from storage", removals and f"{SELF_ID}/photo.png" in removals[-1]["body"], str(removals[-1:] ))
    check("delete: the tombstone shows no caption and no actions",
          msg("m-me-img").locator("text=my photo").count() == 0 and msg("m-me-img").locator('button[aria-label="More message actions"]').count() == 0)
    page.screenshot(path=f"{SHOTS}/desktop-room-actions.png")

    # ---------------- Phase 11d: stickers and GIFs (desktop) ----------------
    key_leaks = []
    page.on("request", lambda r: key_leaks.append(r.url) if "api_key" in r.url else None)
    def picker(): return page.locator('[role=region][aria-label="Stickers and GIFs"]')
    def open_picker():
        if not picker().is_visible():
            page.click('button[aria-label="Stickers and GIFs"]')
        picker().wait_for()
    def media_of(entry):
        return json.loads(entry["body"]).get("media_meta")

    # --- stickers
    open_picker()
    check("picker: opens on the Stickers tab with the built-in pack",
          picker().locator('[role=tab][aria-selected=true]:has-text("Stickers")').is_visible()
          and picker().locator('button[aria-label^="Send sticker:"]').count() >= 30)
    page.screenshot(path=f"{SHOTS}/desktop-picker-stickers.png")
    page.keyboard.press("Escape")
    picker().wait_for(state="hidden", timeout=2000)
    check("picker: Escape closes it even though focus stayed on the toggle", True)
    open_picker()
    page.mouse.click(700, 120)   # empty area of the conversation
    picker().wait_for(state="hidden", timeout=2000)
    check("picker: clicking outside closes it", True)

    open_picker()
    page.click('button[aria-label="Send sticker: Laughing"]')
    check("sticker: picking one closes the picker", not picker().is_visible())
    page.wait_for_selector('[data-message-id] img[alt="Laughing"]')
    body = wait_insert(lambda b: (b.get("media_meta") or {}).get("alt") == "Laughing")
    check("sticker: sent as a sticker message with the pack url and no text",
          body["content"] == "" and body["media_meta"]["kind"] == "sticker" and body["media_meta"]["url"] == "/stickers/laugh.svg"
          and body["media_meta"]["type"] == "image/svg+xml", str(body))
    sticker_img = page.locator('[data-message-id] img[alt="Laughing"]').last
    check("sticker: the artwork actually loads", sticker_img.evaluate("(el) => el.complete && el.naturalWidth > 0"))
    bg = sticker_img.evaluate("(el) => getComputedStyle(el.closest('div.rounded-2xl')).backgroundColor")
    check("sticker: shown without a chat bubble behind it", bg in ("rgba(0, 0, 0, 0)", "transparent"), bg)

    sticker_msg = page.locator("[data-message-id]", has=page.locator('img[alt="Laughing"]')).last
    sticker_msg.hover()
    sticker_msg.locator('button[aria-label="More message actions"]').click()
    check("sticker: can be deleted but not edited or copied",
          page.locator('[role=menuitem]:has-text("Delete")').is_visible()
          and page.locator('[role=menuitem]:has-text("Edit")').count() == 0
          and page.locator('[role=menuitem]:has-text("Copy")').count() == 0)
    page.keyboard.press("Escape")

    # --- a sticker as a reply
    msg("m-bob1").hover()
    msg("m-bob1").locator('button[aria-label="Reply to message"]').click()
    open_picker()
    page.keyboard.press("Escape")
    picker().wait_for(state="hidden", timeout=2000)
    check("picker: the first Escape closes only the picker, the reply stays",
          page.locator("text=Replying to @bob").is_visible())
    open_picker()
    page.click('button[aria-label="Send sticker: Thumbs up"]')
    page.wait_for_selector('[data-message-id] img[alt="Thumbs up"]')
    body = wait_insert(lambda b: (b.get("media_meta") or {}).get("alt") == "Thumbs up")
    check("sticker: a reply can be a sticker (carries reply_to_id)", body.get("reply_to_id") == "m-bob1" and body["media_meta"]["kind"] == "sticker", str(body))
    page.screenshot(path=f"{SHOTS}/desktop-stickers-in-chat.png")
    check("sticker: its quote is shown", page.locator("[data-message-id]", has=page.locator('img[alt="Thumbs up"]')).last.locator("text=are you coming tonight?").count() >= 1)

    # deleting a sticker must not try to remove a storage file
    storage_removals_before = len([e for e in fake_log() if e["method"] == "DELETE" and e["path"].startswith("/storage/")])
    sticker_msg = page.locator("[data-message-id]", has=page.locator('img[alt="Laughing"]')).last
    sticker_msg.hover()
    sticker_msg.locator('button[aria-label="More message actions"]').click()
    page.click('[role=menuitem]:has-text("Delete")')
    page.click('[role=dialog] button:has-text("Delete")')
    page.wait_for_selector("[data-message-id] >> text=This message was deleted")
    storage_removals_after = len([e for e in fake_log() if e["method"] == "DELETE" and e["path"].startswith("/storage/")])
    check("sticker: deleting it removes no storage file (it is part of the app)", storage_removals_after == storage_removals_before)

    # --- GIFs: search goes through the server, the key never reaches the browser
    open_picker()
    picker().locator('[role=tab]:has-text("GIFs")').click()
    picker().locator('button[aria-label="Send GIF: dancing cat"]').wait_for()
    check("gif: trending results are listed", picker().locator('button[aria-label^="Send GIF:"]').count() == 2)
    check("gif: the provider's attribution is shown", picker().locator("text=Powered by GIPHY").is_visible())
    giphy_calls = [e for e in fake_log() if e["path"] == "/v1/gifs/trending"]
    check("gif: the server called the provider with its own key", giphy_calls and "api_key=e2e-key" in giphy_calls[-1]["query"])
    check("gif: the API key never appeared in any request the browser made", not key_leaks, str(key_leaks))

    picker().locator('button:has-text("Load more")').click()
    page.wait_for_function("() => document.querySelectorAll('[role=region] button[aria-label^=\"Send GIF:\"]').length === 4")
    check("gif: Load more appends the next page", True)
    check("gif: Load more disappears when there is nothing further", picker().locator('button:has-text("Load more")').count() == 0)

    picker().locator('input[type=search]').fill("cat")
    page.wait_for_function("() => document.querySelectorAll('[role=region] button[aria-label^=\"Send GIF:\"]').length === 2 && !document.querySelector('[role=region] button[aria-label=\"Send GIF: happy dog\"]')")
    searches = [e for e in fake_log() if e["path"] == "/v1/gifs/search"]
    check("gif: searching queries the provider with the typed words", searches and "q=cat" in searches[-1]["query"])
    picker().locator('input[type=search]').fill("zzzz-nothing")
    picker().locator("text=No GIFs found.").wait_for()
    check("gif: an empty search says so", True)
    picker().locator('input[type=search]').fill("cat")
    picker().locator('button[aria-label="Send GIF: wow cat"]').wait_for()

    picker().locator('button[aria-label="Send GIF: wow cat"]').click()
    check("gif: picking one closes the picker", not picker().is_visible())
    page.wait_for_selector('[data-message-id] img[alt="wow cat"]')
    body = wait_insert(lambda b: (b.get("media_meta") or {}).get("alt") == "wow cat")
    check("gif: sent as a GIF message pointing at the provider's CDN",
          body["media_meta"]["kind"] == "gif" and body["media_meta"]["url"] == "https://media1.giphy.com/media/g3/200.gif"
          and body["media_meta"]["type"] == "image/gif" and body["content"] == "", str(body))
    check("gif: the image is requested without a Referer (the conversation page is not disclosed)",
          page.locator('[data-message-id] img[alt="wow cat"]').last.get_attribute("referrerpolicy") == "no-referrer")

    # --- GIF failure modes
    # 1) the provider breaks: the fake GIPHY answers 500 on request
    urllib.request.urlopen("http://127.0.0.1:54321/__giphy?fail=1")
    open_picker()
    picker().locator('[role=tab]:has-text("GIFs")').click()
    picker().locator('input[type=search]').fill("dog-outage")
    picker().locator("text=Couldn’t load GIFs").wait_for()
    check("gif: a provider failure is explained and can be retried", picker().locator('button:has-text("Try again")').is_visible())
    urllib.request.urlopen("http://127.0.0.1:54321/__giphy?fail=0")
    picker().locator('input[type=search]').fill("dog")
    picker().locator('button[aria-label="Send GIF: happy dog"]').wait_for()
    check("gif: results come back once the provider recovers", True)
    page.keyboard.press("Escape")

    # 2) a server with no GIPHY key (second instance of the same build, port 3101)
    page2 = ctx.new_page()
    page2.goto("http://localhost:3101/dashboard/chat/r1")
    page2.wait_for_selector('[data-message-id="m-bob1"]')
    page2.click('button[aria-label="Stickers and GIFs"]')
    page2.locator('[role=region][aria-label="Stickers and GIFs"] [role=tab]:has-text("GIFs")').click()
    page2.locator("text=GIF search isn’t set up on this server").wait_for()
    check("gif: with no API key the tab says so and offers no pointless retry",
          page2.locator('button:has-text("Try again")').count() == 0)
    page2.locator('[role=region][aria-label="Stickers and GIFs"] [role=tab]:has-text("Stickers")').click()
    check("gif: stickers still work without any GIF configuration",
          page2.locator('button[aria-label="Send sticker: Heart"]').is_visible())
    page2.close()
    page.keyboard.press("Escape")
    page.screenshot(path=f"{SHOTS}/desktop-stickers-gifs.png")


    # ---------------- Phase 11e: skeletons, empty states, settings, contact info (desktop) ----------------
    def ctl(path): return json.loads(urllib.request.urlopen(f"http://127.0.0.1:54321{path}").read())
    def log_since(n): return fake_log()[n:]

    # --- skeletons while data loads, empty states when there is none
    ctl("/__rooms?delay=2500")
    page.goto(f"{BASE}/dashboard/chat")
    page.locator('[role=status][aria-label="Loading chats"]').wait_for(timeout=4000)
    check("skeleton: the chat list shows a labelled skeleton while it loads", True)
    page.screenshot(path=f"{SHOTS}/desktop-skeleton-chats.png")
    page.locator("aside >> text=carol").first.wait_for(timeout=9000)
    check("skeleton: it is replaced by the real list", page.locator('[role=status][aria-label="Loading chats"]').count() == 0)
    page.screenshot(path=f"{SHOTS}/desktop-chats-loaded.png")

    ctl("/__rooms?delay=0&empty=1")
    page.goto(f"{BASE}/dashboard/chat")
    page.locator("aside >> text=No conversations yet").wait_for(timeout=9000)
    check("empty: no chats → illustration, title and the next step",
          page.locator('aside svg[viewBox="0 0 200 140"]').count() >= 1 and page.locator("aside >> text=Start one with the New chat button").is_visible())
    page.screenshot(path=f"{SHOTS}/desktop-empty-chats.png")
    page.fill('input[placeholder^="Search chats"]', "zzz")
    page.locator("aside >> text=No chats match your search").wait_for()
    check("empty: a search with no hits says so", True)
    page.click('nav a[aria-label="Calls"]')
    page.locator("aside >> text=No one to call yet").wait_for()
    check("empty: calls with no contacts explains why", True)
    ctl("/__rooms?delay=0&empty=0")

    # --- route-level loading: a skeleton appears at once while the server fetches the room
    ctl("/__rooms?delay=0&empty=0&participants=2500")
    page.goto(f"{BASE}/dashboard/chat")
    page.locator("aside >> text=bob").first.wait_for()
    page.click("a:has-text('@bob')")
    page.locator('main [role=status][aria-label="Loading messages"]').first.wait_for(timeout=3000)
    page.screenshot(path=f"{SHOTS}/desktop-skeleton-conversation.png")
    check("loading.tsx: opening a conversation shows a skeleton immediately, not a blank pane", True)
    page.wait_for_selector('[data-message-id="m-bob1"]', timeout=12000)
    page.wait_for_function("""() => !document.querySelector("main [role=status][aria-label='Loading messages']")""")
    check("loading.tsx: the skeleton gives way to the conversation", True)
    ctl("/__rooms?delay=0&empty=0&participants=0")

    # --- the server must not render the page as if the visitor were offline (regression: Node 21+ has a
    #     server-side `navigator` without `onLine`, which used to bake the "You're offline" banner into the HTML)
    ssr_html = ctx.request.get(f"{BASE}/dashboard/chat/r1").text()
    check("ssr: the conversation page is not server-rendered as 'offline'", "You’re offline" not in ssr_html and "offline — messages will send" not in ssr_html)

    # --- 404
    page.goto(f"{BASE}/dashboard/definitely-not-a-page")
    page.locator("text=Page not found").wait_for()
    check("404: a missing page gets a proper page with a way back", page.locator('a[href="/"]:has-text("Back to CR Royal Chat")').is_visible())

    # --- settings list
    page.goto(f"{BASE}/dashboard/settings")
    check("settings: Account, Privacy and Chat are listed",
          all(page.locator(f"aside >> text={t}").first.is_visible() for t in ["Account", "Privacy", "Chat"]))
    page.screenshot(path=f"{SHOTS}/desktop-settings-list.png")

    # --- account: change password
    page.click("aside a:has-text('Account')")
    page.wait_for_url("**/dashboard/settings/account")
    page.locator("main >> text=alice@example.com").wait_for()
    check("account: shows the email address", True)
    page.fill("#currentPassword", "Wr0ng!Passw0rd")
    page.fill("#newPassword", "N3w!Passw0rd-xyz")
    page.fill("#confirmPassword", "N3w!Passw0rd-xyz")
    mark = len(fake_log())
    page.click("button:has-text('Change password')")
    page.locator("text=That isn’t your current password.").wait_for()
    check("account: a wrong current password is refused and nothing is changed",
          not any(e["method"] == "PUT" and "N3w!Passw0rd-xyz" in e["body"] for e in log_since(mark)))
    page.fill("#confirmPassword", "something-else")
    page.click("button:has-text('Change password')")
    page.locator("text=Passwords don’t match").wait_for()
    check("account: mismatched confirmation is caught before any request", True)
    page.fill("#currentPassword", "Str0ng!Passw0rd")
    page.fill("#newPassword", "Str0ng!Passw0rd")
    page.fill("#confirmPassword", "Str0ng!Passw0rd")
    page.click("button:has-text('Change password')")
    page.locator("text=Choose a password you haven’t used just now").first.wait_for()
    check("account: reusing the current password is refused", True)
    page.fill("#newPassword", "N3w!Passw0rd-xyz")
    page.fill("#confirmPassword", "N3w!Passw0rd-xyz")
    mark = len(fake_log())
    page.click("button:has-text('Change password')")
    page.locator("text=Password changed. Your other devices have been signed out.").wait_for()
    after = log_since(mark)
    check("account: the password is changed through the server", any(e["method"] == "PUT" and e["path"].startswith("/auth/v1/admin/users/") and "N3w!Passw0rd-xyz" in e["body"] for e in after))
    check("account: other devices are signed out", any(e["path"] == "/auth/v1/logout" and "scope=others" in e["query"] for e in after))
    check("account: the form is cleared afterwards", page.input_value("#currentPassword") == "" and page.input_value("#newPassword") == "")
    page.screenshot(path=f"{SHOTS}/desktop-settings-account.png")

    # --- privacy: online status switch (and a failed save)
    page.click("aside a:has-text('Privacy')")
    page.wait_for_url("**/dashboard/settings/privacy")
    presence = page.locator('[role=switch]:has-text("Show when I’m online")')
    check("privacy: online status starts on", presence.get_attribute("aria-checked") == "true")
    presence.click()
    page.wait_for_function("() => document.querySelector('[role=switch]').getAttribute('aria-checked') === 'false'")
    rpc_bodies = [json.loads(e["body"]) for e in calls("/rpc/set_presence_visibility")]
    check("privacy: turning it off tells the server", rpc_bodies and rpc_bodies[-1] == {"p_visible": False}, str(rpc_bodies))
    page.reload()
    presence = page.locator('[role=switch]:has-text("Show when I’m online")')
    check("privacy: the choice is remembered after a reload (read from the server)", presence.get_attribute("aria-checked") == "false")
    ctl("/__presence-fail?fail=1")
    presence.click()
    page.locator('[role=alert]:has-text("Couldn’t save that")').wait_for()
    check("privacy: a failed save is explained and the switch goes back", presence.get_attribute("aria-checked") == "false")
    ctl("/__presence-fail?fail=0")
    presence.click()
    page.wait_for_function("() => document.querySelector('[role=switch]').getAttribute('aria-checked') === 'true'")
    page.reload()
    check("privacy: turning it back on is remembered too", page.locator('[role=switch]:has-text("Show when I’m online")').get_attribute("aria-checked") == "true")
    page.screenshot(path=f"{SHOTS}/desktop-settings-privacy.png")

    # --- blocked users
    page.click("main a:has-text('Blocked users')")
    page.wait_for_url("**/dashboard/settings/blocked")
    page.locator("main >> text=@dave").wait_for()
    check("blocked: lists who is blocked, with an Unblock button", page.locator('button[aria-label="Unblock @dave"]').is_visible())
    mark = len(fake_log())
    page.click('button[aria-label="Unblock @dave"]')
    page.locator("main >> text=You haven’t blocked anyone").wait_for()
    removed = [e for e in log_since(mark) if e["method"] == "DELETE" and e["path"].endswith("/blocked_users")]
    check("blocked: unblocking removes the block on the server and shows the empty state",
          removed and "blocked_id=eq.u-dave" in removed[-1]["query"], str(removed[-1:]))

    # --- chat preferences: Enter key behaviour and text size
    page.goto(f"{BASE}/dashboard/settings/chat")
    enter_sw = page.locator('[role=switch]:has-text("Enter sends the message")')
    check("chat prefs: Enter sends by default", enter_sw.get_attribute("aria-checked") == "true")
    page.goto(f"{BASE}/dashboard/chat/r1")
    page.wait_for_selector('[data-message-id="m-bob1"]')
    default_px = page.locator('[data-message-id="m-bob1"] .chat-text').first.evaluate("(e) => parseFloat(getComputedStyle(e).fontSize)")
    page.goto(f"{BASE}/dashboard/settings/chat")
    page.locator('[role=switch]:has-text("Enter sends the message")').click()
    page.locator('[role=radio]:has-text("Large")').click()
    page.wait_for_function("() => document.documentElement.dataset.chatTextSize === 'large'")
    page.goto(f"{BASE}/dashboard/chat/r1")
    page.wait_for_selector('[data-message-id="m-bob1"]')
    check("chat prefs: the text-size choice survives navigation and reload", page.evaluate("() => document.documentElement.dataset.chatTextSize") == "large")
    large_px = page.locator('[data-message-id="m-bob1"] .chat-text').first.evaluate("(e) => parseFloat(getComputedStyle(e).fontSize)")
    check("chat prefs: Large makes message text bigger", large_px > default_px * 1.1, f"{default_px} → {large_px}")
    before = len(calls("/rest/v1/messages"))
    page.fill("textarea", "line one")
    page.press("textarea", "Enter")
    page.wait_for_timeout(500)
    check("chat prefs: with Enter-sends off, Enter adds a line instead of sending",
          len(calls("/rest/v1/messages")) == before and page.input_value("textarea").startswith("line one\n"))
    page.keyboard.type("line two")
    page.keyboard.press("Control+Enter")
    sent = wait_insert(lambda b: b.get("content") == "line one\nline two")
    check("chat prefs: Ctrl+Enter sends the multi-line message", sent["content"] == "line one\nline two")
    page.goto(f"{BASE}/dashboard/settings/chat")
    page.locator('[role=switch]:has-text("Enter sends the message")').click()
    page.locator('[role=radio]:has-text("Default")').click()
    page.wait_for_function("() => document.documentElement.dataset.chatTextSize === 'default'")
    page.screenshot(path=f"{SHOTS}/desktop-settings-chat.png")

    # --- contact info
    page.goto(f"{BASE}/dashboard/chat/r1")
    page.wait_for_selector('[data-message-id="m-bob1"]')
    page.click('button[aria-label="View contact info for @bob"]')
    sheet = page.locator('[role=dialog]:has-text("Contact info")')
    sheet.wait_for()
    sheet.locator("text=Bob likes hiking.").wait_for()
    check("contact info: shows the name, presence and the About text with its line breaks",
          sheet.locator("text=@bob").first.is_visible()
          and sheet.locator("p.whitespace-pre-wrap").inner_text() == "Bob likes hiking.\nAlways up for coffee.")
    page.screenshot(path=f"{SHOTS}/desktop-contact-info.png")
    mark = len(fake_log())
    sheet.locator('button:has-text("Block @bob")').click()
    sheet.locator('button:has-text("Unblock @bob")').wait_for()
    added = [e for e in log_since(mark) if e["method"] == "POST" and e["path"].endswith("/blocked_users")]
    check("contact info: blocking from here records the block", added and json.loads(added[-1]["body"]).get("blocked_id") == "u-bob", str(added[-1:]))
    sheet.locator('button:has-text("Unblock @bob")').click()
    sheet.locator('button:has-text("Block @bob")').wait_for()
    check("contact info: and unblocking undoes it", True)
    page.keyboard.press("Escape")
    sheet.wait_for(state="hidden", timeout=3000)
    check("contact info: Escape closes the panel", True)
    ctl("/__bio?value=")
    page.click('button[aria-label="View contact info for @bob"]')
    page.locator("[role=dialog] >> text=@bob hasn’t written anything yet.").wait_for()
    check("contact info: an empty About says so instead of showing a blank", True)
    page.keyboard.press("Escape")
    ctl("/__bio?value=" + urllib.parse.quote("Bob likes hiking.\nAlways up for coffee."))

    # --- logout
    page.wait_for_selector("text=bob")
    page.evaluate("""async () => {
      localStorage.setItem('cr-royal-outbox', JSON.stringify([{queueId:'q1'}]));
      const c = await caches.open('cr-royal-v2');
      await c.put('/dashboard/chat', new Response('private html'));
      await c.put('/offline.html', new Response('public'));
    }""")
    url_before_logout = page.url
    page.click('nav button[aria-label="Log out"]')
    check("logout asks for confirmation", page.locator("text=Log out?").is_visible())
    page.click('button:has-text("Cancel")')
    check("cancel keeps you signed in", page.url == url_before_logout and page.locator("text=Log out?").count() == 0)
    logout_mark = len(fake_log())
    page.click('nav button[aria-label="Log out"]')
    page.locator('[role=dialog] button:has-text("Log out")').click()
    page.wait_for_url("**/login", timeout=15000)
    check("logout lands on /login", page.url.endswith("/login"), page.url)
    log = fake_log()
    check("supabase logout endpoint called", any(e["path"] == "/auth/v1/logout" for e in log))
    flow = fake_log()[logout_mark:]
    presence_i = [i for i, e in enumerate(flow) if e["path"].endswith("update_presence_status")]
    signout_i = [i for i, e in enumerate(flow) if e["path"] == "/auth/v1/logout"]
    check("presence set offline before sign-out", presence_i and signout_i and presence_i[0] < signout_i[0], f"{presence_i} {signout_i}")
    outbox = page.evaluate("() => localStorage.getItem('cr-royal-outbox')")
    check("outbox cleared on logout", outbox is None, str(outbox))
    cache_state = page.evaluate("""async () => {
      const c = await caches.open('cr-royal-v2');
      return (await c.keys()).map(r => new URL(r.url).pathname);
    }""")
    leaked = [c for c in cache_state if c.startswith("/dashboard") or c.startswith("/api")]
    check("no private (/dashboard, /api) cache entries remain after logout", not leaked, str(leaked))
    check("public offline page and static assets are kept", "/offline.html" in cache_state and any(c.startswith("/_next/static/") for c in cache_state))
    page.goto(f"{BASE}/dashboard/chat")
    page.wait_for_url("**/login")
    check("dashboard inaccessible after logout", page.url.endswith("/login"))

    sw_status = page.evaluate("async () => (await fetch('/sw.js', {redirect: 'manual'})).status")
    # --- forgot password
    page.click("text=Forgot password?")
    page.wait_for_url("**/forgot-password")
    page.fill("#email", "alice@example.com")
    page.click("button:has-text('Send code')")
    page.wait_for_selector("text=we’ve sent a")
    check("forgot-password step 2 shown", page.locator("#code").is_visible())
    check("recover endpoint called", any(e["path"] == "/auth/v1/recover" for e in fake_log()))
    page.fill("#code", "000000")
    page.fill("#password", "Str0ng!Passw0rd")
    page.fill("#confirmPassword", "Str0ng!Passw0rd")
    page.click("button:has-text('Reset password')")
    page.wait_for_selector("text=That code is incorrect or has expired.")
    check("wrong code shows error and stays on page", page.url.endswith("/forgot-password"))
    page.fill("#code", "123456")
    page.fill("#confirmPassword", "different")
    page.click("button:has-text('Reset password')")
    page.wait_for_selector("text=Passwords don’t match")
    check("mismatched passwords blocked client-side", True)
    page.fill("#confirmPassword", "Str0ng!Passw0rd")
    page.click("button:has-text('Reset password')")
    page.wait_for_url("**/dashboard/chat", timeout=15000)
    check("correct code resets password and signs in", page.url.endswith("/dashboard/chat"), page.url)
    log = fake_log()
    check("admin updated password", any(e["method"] == "PUT" and e["path"].startswith("/auth/v1/admin/users/") and "password" in e["body"] for e in log))
    check("other sessions revoked", any(e["path"] == "/auth/v1/logout" and "scope=others" in e["query"] for e in log))
    ctx.close()

    # ------------------------------------------------------------- MOBILE
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, bypass_csp=True)
    page = ctx.new_page()
    login(page)
    check("mobile: only the bottom bar is visible", visible_navs(page) == 1 and page.locator('nav[aria-label="Main navigation"].md\\:hidden').is_visible())
    check("mobile: list fills screen, empty detail hidden", page.locator("text=Select a conversation").is_visible() is False)
    aside_w = page.locator("aside").bounding_box()["width"]
    check("mobile: list pane is full width", abs(aside_w - 390) < 2, str(aside_w))
    page.screenshot(path=f"{SHOTS}/mobile-chats.png")

    page.click('nav a:has-text("Settings")')
    page.wait_for_url("**/dashboard/settings")
    page.click("a:has-text('Appearance')")
    page.wait_for_url("**/dashboard/settings/appearance")
    page.locator('[role=radiogroup]').wait_for()
    check("mobile detail: bottom bar hidden", visible_navs(page) == 0)
    check("mobile detail: list hidden, content visible", page.locator('[role=radiogroup]').is_visible() and page.locator("h1:has-text('Settings')").is_visible() is False)
    back = page.locator('a[aria-label="Back to settings"]')
    check("mobile detail: back arrow visible", back.is_visible())
    page.screenshot(path=f"{SHOTS}/mobile-appearance.png")
    back.click()
    page.wait_for_url("**/dashboard/settings")
    check("mobile: back returns to settings list + bottom bar", visible_navs(page) == 1 and page.locator("text=Log out").first.is_visible())
    page.screenshot(path=f"{SHOTS}/mobile-settings.png")
    page.goto(f"{BASE}/dashboard/chat")
    page.wait_for_selector("text=bob")
    page.click("a:has-text('@bob')")
    page.wait_for_url("**/dashboard/chat/r1")
    page.wait_for_selector("header >> text=@bob")
    check("mobile room: tab bar and list hidden", visible_navs(page) == 0 and not page.locator("aside").is_visible())
    check("mobile room: back arrow visible", page.locator('a[aria-label="Back to chats"]').is_visible())
    check("mobile room: no page-level scrolling", page.evaluate("() => document.documentElement.scrollHeight <= window.innerHeight"))
    msg_m = lambda mid: page.locator(f'[data-message-id="{mid}"]')
    page.wait_for_selector('[data-message-id="m-bob1"]')
    check("mobile room: Reply is visible without hovering (touch)", msg_m("m-bob1").locator('button[aria-label="Reply to message"]').is_visible())
    msg_m("m-bob1").locator('button[aria-label="Reply to message"]').click()
    check("mobile room: reply bar appears above the keyboard area", page.locator("text=Replying to @bob").is_visible())
    page.screenshot(path=f"{SHOTS}/mobile-room-reply.png")
    page.click('button[aria-label="Cancel reply"]')
    check("mobile room: reply can be cancelled with the X", page.locator("text=Replying to").count() == 0)
    check("mobile room: still no page-level scrolling with messages", page.evaluate("() => document.documentElement.scrollHeight <= window.innerHeight"))
    open_m = lambda: (page.click('button[aria-label="Stickers and GIFs"]'), page.locator('[role=region][aria-label="Stickers and GIFs"]').wait_for())
    open_m()
    box = page.locator('[role=region][aria-label="Stickers and GIFs"]').bounding_box()
    ph = page.locator("textarea").get_attribute("placeholder")
    check("mobile room: the message box has a short placeholder that fits", ph == "Message", str(ph))
    check("mobile room: the message box is wide enough to type in", page.locator("textarea").bounding_box()["width"] >= 100, str(page.locator("textarea").bounding_box()))
    check("mobile room: the picker fits the screen width", box["x"] >= 0 and box["x"] + box["width"] <= 390 + 1, str(box))
    check("mobile room: the picker leaves room for the conversation", box["height"] <= 844 * 0.46, str(box))
    page.screenshot(path=f"{SHOTS}/mobile-room-picker.png")
    page.click('button[aria-label="Send sticker: Party"]')
    page.wait_for_selector('[data-message-id] img[alt="Party"]')
    check("mobile room: a sticker can be sent", True)
    page.click('button[aria-label="View contact info for @bob"]')
    msheet = page.locator('[role=dialog]:has-text("Contact info")')
    msheet.wait_for()
    mbox = msheet.bounding_box()
    check("mobile room: contact info fits the screen", mbox["x"] >= 0 and mbox["x"] + mbox["width"] <= 391, str(mbox))
    check("mobile room: contact info shows the About text", msheet.locator("text=Bob likes hiking.").is_visible())
    page.screenshot(path=f"{SHOTS}/mobile-contact-info.png")
    page.keyboard.press("Escape")
    msheet.wait_for(state="hidden", timeout=3000)
    page.screenshot(path=f"{SHOTS}/mobile-room.png")
    page.click('a[aria-label="Back to chats"]')
    page.wait_for_url("**/dashboard/chat")
    check("mobile room: back returns to list with tab bar", visible_navs(page) == 1 and page.locator("text=carol").is_visible())
    ctx.close()

    real_errors = sorted({e for e in page_errors if "Connection closed" not in e})
    check("no uncaught page errors on desktop run (excluding navigation aborts)", not real_errors, " || ".join(real_errors)[:600])
    check("sw.js is served (not redirected) to a signed-out visitor", sw_status == 200, str(sw_status))
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
sys.exit(1 if failed else 0)
