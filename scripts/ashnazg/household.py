"""One native user plus an independent peer using the public callable protocol."""
from uuid import uuid4

from demo import Household, PASSWORD, account, check, eventually, read


def register(ui):
    auth = "housegains.auth."
    reset_email = uuid4().hex + "@example.test"
    account(reset_email, True)
    ui.tap(auth + "forgot")
    ui.fill(auth + "email", reset_email)
    ui.tap(auth + "submit")
    ui.find(auth + "resetSent")
    ui.find(auth + "email", action="clear")
    ui.fill(auth + "email", "invalid")
    ui.tap(auth + "submit")
    ui.find(auth + "message")
    ui.capture("reset-validation")
    ui.tap(auth + "back")
    ui.tap(auth + "create")
    email = uuid4().hex + "@example.test"
    ui.fill(auth + "name", "Sam")
    ui.find(auth + "email", action="clear")
    ui.fill(auth + "email", email)
    ui.fill(auth + "password", PASSWORD)
    ui.tap(auth + "submit")
    ui.find("housegains.onboarding.householdName")
    return email


def onboard(ui, email):
    ui.fill("housegains.onboarding.householdName", "Ash House")
    ui.tap("housegains.onboarding.next")
    ui.dismiss("housegains.reminders.notNow", "housegains.onboarding.catalog")
    ui.capture("catalog")
    ui.scroll("housegains.catalog.next")
    ui.tap("housegains.catalog.next")
    ui.find("housegains.onboarding.invite")
    ui.capture("invite")
    home = Household(email)
    ui.tap("housegains.invite.skip")
    ui.find("housegains.assignments.finish")
    ui.tap("housegains.assignments.finish")
    eventually(lambda: read(home.path.rstrip("/"))["setupComplete"], True)
    return home


def complete(ui, home):
    instance = home.chore("Kitchen reset")
    home.peer_action("completeSubtask", instance, subtaskId="wash")
    home.xp(instance, "partial", [10, 0])
    card = "housegains.dashboard.chore." + instance
    ui.find(card)
    ui.capture("today")
    ui.tap(card)
    ui.find("housegains.choreDetail.subtask.wash.receipt")
    ui.capture("peer-credit")
    ui.tap("housegains.choreDetail.done.wipe")
    ui.find("housegains.celebration.bonus", contains="+3")
    home.xp(instance, "done", [12, 18])
    ui.capture("bonus")
    ui.scroll("housegains.celebration.back")
    ui.capture("breakdown")
    ui.tap("housegains.celebration.back")
    check(ui.find("housegains.dashboard.weeklyPoints", contains="18")["text"], "18")
    ui.tap(card)
    ui.scroll("housegains.choreDetail.undo.wipe")
    ui.find("housegains.choreDetail.subtask.wipe.receipt", contains="Sam")
    ui.tap("housegains.choreDetail.undo.wipe")
    home.xp(instance, "partial", [10, 0])
    ui.find("housegains.choreDetail.done.wipe")
    ui.capture("undo")
    try:
        ui.scroll("housegains.choreDetail.back", "up")
        ui.find("housegains.choreDetail.back", action="tap", blocked_by="housegains.gamification.toast")
        check(ui.find("housegains.dashboard.weeklyPoints", contains="0")["text"], "0")
    except (AssertionError, RuntimeError, TimeoutError):
        ui.capture("undo-navigation-failed")
        raise


def trade_and_block(ui, home):
    turn = home.chore("Trade turn", assigned=True)
    request = home.trade(turn)
    ui.find("housegains.tab.today")
    ui.scroll("housegains.trades.toggle")
    ui.tap("housegains.trades.toggle")
    ui.scroll("housegains.tradeTurn.accept")
    ui.capture("incoming")
    ui.tap("housegains.tradeTurn.accept")
    eventually(lambda: read(request)["status"], "accepted")
    check(read(home.path + "instances/" + turn)["assigneeIds"], [home.actor])
    ui.capture("accepted")
    pending = home.trade(home.chore("Pending turn", assigned=True))
    # Let the new trade reach Today before navigating. A settled tap can
    # precede the Settings mount, so confirm its creator control before scrolling.
    ui.find("housegains.tradeTurn.accept")
    ui.tap("housegains.dock.sticker.me")
    block = "housegains.members.block." + home.peer
    try:
        ui.find("housegains.settings.invite")
        ui.capture("settings")
        ui.scroll(block)
    except (RuntimeError, TimeoutError):
        ui.capture("block-navigation-failed")
        raise
    ui.tap(block)
    ui.find("com.housegains.app.flow:id/alert_title", contains="Block · Alex")
    ui.find("android:id/button1", contains="BLOCK")
    ui.dismiss("android:id/button1", "housegains.settings.people")
    eventually(lambda: read(pending)["status"], "expired")
    check(read("users/" + home.actor + "/private/blocks")["uids"], [home.peer])
    # Unblock is in the blocked list below the member rows, not in Block's place.
    unblock = "housegains.members.unblock." + home.peer
    try:
        try:
            ui.find(unblock, timeout=3)
        except TimeoutError:
            ui.scroll(unblock)
    except (RuntimeError, TimeoutError):
        ui.capture("unblock-not-found")
        raise
    ui.capture("blocked")
    try:
        home.peer_action("requestTurnTrade", home.chore("Denied turn", assigned=True), toUid=home.actor)
    except RuntimeError as error:
        check(str(error), "requestTurnTrade PERMISSION_DENIED")
    else:
        raise AssertionError("Blocked peer could still request a trade")


def exercise(ui):
    home = onboard(ui, register(ui))
    complete(ui, home)
    trade_and_block(ui, home)
    join_from_app(ui, home)


def join_from_app(ui, home):
    ui.scroll("housegains.settings.signOut")
    ui.tap("housegains.settings.signOut")
    ui.tap("housegains.auth.create")
    email = uuid4().hex + "@example.test"
    ui.fill("housegains.auth.name", "Blair")
    ui.fill("housegains.auth.email", email)
    ui.fill("housegains.auth.password", PASSWORD)
    ui.tap("housegains.auth.submit")
    ui.find("housegains.onboarding.householdName")
    # This button has an accessible label but no testID.
    snap = ui.snapshot()
    button, = [n for n in snap["nodes"] if n["text"] == "Join a household instead"
               and n["enabled"] and n["clickable"]]
    ui.act("tap", target={"id": button["id"], "snapshotId": snap["snapshotId"]})
    invite = home.path + "meta/invite"
    code = read(invite)["code"]
    ui.fill("housegains.join.codeInput", code)
    check(ui.find("housegains.join.codeInput")["text"], code)
    ui.tap("housegains.join.submit")
    ui.find("housegains.tab.today")
    uid, _ = account(email)
    check(read("users/" + uid)["householdId"], home.hid)
    check(read(invite)["uses"], 2)
    ui.capture("joined")
