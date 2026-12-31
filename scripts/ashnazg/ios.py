"""Exercise a prebuilt demo simulator app via Ashnazg's external-app MCP."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from uuid import uuid4

from check_build import check_ios
from demo import AUTH, PASSWORD, Household, account, call, check, collection, request as firebase_request, require_demo


def digest(root):
    # Ashnazg hashApp frames names in UTF-16 order, permissions and byte size.
    sha = hashlib.sha256()

    def walk(folder):
        for child in sorted(folder.iterdir(), key=lambda p: p.name.encode("utf-16be")):
            stat = child.lstat()
            is_dir = child.is_dir() and not child.is_symlink()
            frame = [str(child.relative_to(root)), stat.st_mode & 0o777, 0 if is_dir else stat.st_size]
            sha.update(json.dumps(frame, ensure_ascii=False, separators=(",", ":")).encode())
            if is_dir:
                walk(child)
            elif child.is_symlink():
                sha.update(os.readlink(child).encode())
            else:
                with child.open("rb") as stream:
                    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                        sha.update(chunk)

    walk(root)
    return sha.hexdigest()


def prepare():
    email = uuid4().hex + "@example.test"
    _, token = account(email, True)
    call(token, "ensureProfile", displayName="Sam", locale="en-US", themeId="sticker")
    zone = "UTC" if time.gmtime().tm_hour < 12 else "Pacific/Honolulu"
    hid = call(token, "createHousehold", name="Ash House", icon="house",
               color="#76ff03", timeZone=zone)["householdId"]
    home = Household(email)
    call(token, "finishSetup", householdId=hid)
    instance = home.chore("Kitchen reset")
    home.peer_action("completeSubtask", instance, subtaskId="wash")
    home.xp(instance, "partial", [10, 0])
    # Treat the seeded account as returning. Its setup celebrations can present
    # a modal just as XCTest hits the first chore. Leave new awards untouched.
    inbox = collection("users/" + home.actor + "/inbox")
    pending = [key for key in inbox if key.startswith("cel:")]
    if pending:
        call(token, "ackCelebrations", ids=pending)
    return email, home, instance


def run(app, ash, out):
    require_demo()
    check_ios(app)
    sys.path.insert(0, str(ash / "platform/ios"))
    from verify_mcp_app import StdioClient, safe_structured, safe_screenshot, PROTOCOL_VERSION

    manifest = out / "app.json"
    manifest.write_text(json.dumps(dict(
        appPath=str(app), appSha256=digest(app), bundleId="com.housegains.app.dev",
        runtime="com.apple.CoreSimulator.SimRuntime.iOS-26-5",
        deviceType="com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro",
        readySelector={"testId": "theme-choose.sticker"}, deepLinks=[])))
    email, home, instance = prepare()
    process = subprocess.Popen(
        [ash / "target/debug/ashnazg", "mcp", "--ios-app", manifest],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, bufsize=0,
        env=dict(os.environ, ASHNAZG_IOS_FIXTURE_SOURCE=str(ash / "platform/ios")))
    client = StdioClient(process)
    client.start()
    sequence = 0

    def request(method, params, timeout=60):
        nonlocal sequence
        sequence += 1
        return client.request(dict(jsonrpc="2.0", id=sequence, method=method, params=params), timeout)

    def tool(name, **arguments):
        result = request("tools/call", dict(name=name, arguments=arguments))
        if result.get("isError"):
            raise RuntimeError(name + " failed")
        return result

    def see(target):
        deadline = time.monotonic() + 30
        while True:
            snap = safe_structured(tool("ui_snapshot", includeInvisible=False))
            nodes = [n for n in snap["nodes"] if n.get("testId") == target]
            if len(nodes) > 1 or snap.get("truncated"):
                raise RuntimeError("Ambiguous or incomplete iOS snapshot")
            if nodes and nodes[0]["enabled"]:
                return nodes[0]
            if time.monotonic() > deadline:
                raise TimeoutError("Missing iOS control " + target)
            time.sleep(.35)

    def settle_home():
        # AutoFill can arrive after Today. Follow the bridge's overlay
        # protocol, declining only the disposable login's Save Password.
        deadline = time.monotonic() + 40
        clear_since = None
        dismissed = False
        while time.monotonic() < deadline:
            snap = safe_structured(tool("ui_snapshot", includeInvisible=False))
            if snap.get("truncated"):
                raise RuntimeError("Incomplete home snapshot")
            nodes = snap["nodes"]
            button = [n for n in nodes if n.get("role") == "button" and n.get("enabled")
                      and n.get("text") == "Not Now"
                      and not (n.get("testId") or "").startswith("housegains.")]
            ready = any(n.get("testId") == "housegains.today.next" and n.get("enabled")
                        for n in nodes)
            if button:
                clear_since = None
                if not dismissed:
                    check(len(button), 1)
                    result = safe_structured(tool("ui_act", action="tap", target={"text": "Not Now"}))
                    check(result.get("settled"), True)
                    print("Declined AutoFill", flush=True)
                    dismissed = True
            elif ready:
                clear_since = clear_since or time.monotonic()
                if time.monotonic() - clear_since >= (3 if dismissed else 8):
                    return
            else:
                clear_since = None
            time.sleep(.35)
        raise TimeoutError("Today did not settle after sign-in")

    def act(target, text=None):
        see(target)
        print("Act", target, flush=True)
        op = dict(action="tap") if text is None else dict(action="type", text=text)
        result = safe_structured(tool("ui_act", target={"testId": target}, **op))
        check(result.get("settled"), True)

    def last_login():
        user = firebase_request(AUTH + "lookup?key=fake-key", {"idToken": home.token})["users"][0]
        return user["lastLoginAt"]

    def capture(name):
        image, _ = safe_screenshot(tool("ui_screenshot", format="png"))
        (out / (name + ".png")).write_bytes(image)
        print("Captured", name, flush=True)

    try:
        print("Starting Ashnazg iOS session", flush=True)
        hello = request("initialize", dict(protocolVersion=PROTOCOL_VERSION, capabilities={},
                                           clientInfo=dict(name="housegains-qa", version="1")), 900)
        check(hello["protocolVersion"], PROTOCOL_VERSION)
        client.notify("notifications/initialized")
        see("theme-choose.sticker")
        capture("theme")
        act("theme-choose.sticker")
        act("housegains.auth.forgot")
        see("housegains.auth.back")
        capture("recovery")
        act("housegains.auth.back")
        act("housegains.auth.email", email)
        act("housegains.auth.password", PASSWORD)
        previous = last_login()
        act("housegains.auth.submit")
        card = "housegains.dashboard.chore." + instance
        try:
            see(card)
        finally:
            print("Auth emulator recorded another sign-in:", last_login() != previous)
        settle_home()
        capture("today")
        act("housegains.today.next")
        see("housegains.choreDetail.subtask.wash.receipt")
        capture("partial")
        act("housegains.choreDetail.done.wipe")
        see("housegains.celebration.bonus")
        home.xp(instance, "done", [12, 18])
        capture("bonus")
    except Exception:
        if sequence > 1:
            try:
                capture("failed-screen")
            except Exception:
                pass
        if sequence == 1:
            print(client.stderr_text()[-1600:], file=sys.stderr)
        raise
    finally:
        process.stdin.close()
        status = process.wait(timeout=120)
        if sys.exc_info()[0] is None:
            check(status, 0)
    print("PASS iOS household and XP")


if __name__ == "__main__":
    run(*(Path(arg).resolve(strict=True) for arg in sys.argv[1:]))
