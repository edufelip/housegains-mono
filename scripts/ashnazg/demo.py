"""Disposable second member and independent assertions against the local emulators."""
from datetime import datetime, timezone
import json
import os
import time
from urllib.request import build_opener, ProxyHandler, Request
from urllib.error import HTTPError
from uuid import uuid4

PROJECT = "demo-housegains"
DB = f"http://127.0.0.1:8080/v1/projects/{PROJECT}/databases/(default)/documents"
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:"
FUNCTIONS = f"http://127.0.0.1:5001/{PROJECT}/us-central1/"
PASSWORD = "only-local-ashnazg-27"


def require_demo():
    for key, expected in (("GCLOUD_PROJECT", PROJECT),
                          ("FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080"),
                          ("FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:9099"),
                          ("EXPO_PUBLIC_USE_FIREBASE_EMULATORS", "1")):
        if os.environ.get(key) != expected:
            raise RuntimeError(f"Expected {key}={expected}")
    if os.environ.get("FUNCTIONS_EMULATOR_HOST", "127.0.0.1:5001") != "127.0.0.1:5001":
        raise RuntimeError("Unexpected functions endpoint")


def request(url, body=None, token=None):
    require_demo()
    if not url.startswith((DB + "/", AUTH, FUNCTIONS)):
        raise ValueError("Only local Firebase test endpoints are allowed")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = Request(url, data=json.dumps(body).encode() if body is not None else None, headers=headers)
    with build_opener(ProxyHandler({})).open(req, timeout=40) as response:
        return json.load(response)


def decode(value):
    kind, raw = next(iter(value.items()))
    if kind == "integerValue":
        return int(raw)
    if kind == "arrayValue":
        return [decode(v) for v in raw.get("values", [])]
    if kind == "mapValue":
        return fields(raw)
    return raw


def fields(doc):
    return {k: decode(v) for k, v in doc.get("fields", {}).items()}


def read(path):
    return fields(request(DB + "/" + path, token="owner"))


def collection(path):
    page = request(DB + "/" + path + "?pageSize=500", token="owner")
    if page.get("nextPageToken"):
        raise RuntimeError("Unexpected fixture size")
    return {doc["name"].split("/")[-1]: fields(doc) for doc in page.get("documents", [])}


def account(email, create=False):
    method = "signUp" if create else "signInWithPassword"
    user = request(AUTH + method + "?key=fake-key", {
        "email": email, "password": PASSWORD, "returnSecureToken": True})
    return user["localId"], user["idToken"]


def call(token, endpoint, **data):
    try:
        return request(FUNCTIONS + endpoint, {"data": data}, token)["result"]
    except HTTPError as error:
        status = json.load(error)["error"]["status"]
        raise RuntimeError(endpoint + " " + status) from None


def check(actual, expected):
    if actual != expected:
        raise AssertionError(f"Expected {expected!r}, observed {actual!r}")


def eventually(observe, expected, timeout=20):
    deadline = time.monotonic() + timeout
    while True:
        value = observe()
        if value == expected:
            return
        if time.monotonic() > deadline:
            check(value, expected)
        time.sleep(.3)


class Household:
    def __init__(self, email):
        self.actor, self.token = account(email)
        self.hid = read("users/" + self.actor)["householdId"]
        self.path = "households/" + self.hid + "/"
        self.peer, self.peer_token = account(uuid4().hex + "@example.test", True)
        call(self.peer_token, "ensureProfile", displayName="Alex", locale="en-US", themeId="sticker")
        invite = self.path + "meta/invite"
        call(self.peer_token, "joinHousehold", code=read(invite)["code"])
        check(read(invite)["uses"], 1)
        check(read("users/" + self.peer)["householdId"], self.hid)

    def chore(self, name, assigned=False):
        chore = dict(name=name, category="kitchen", icon="sparkle", bonusXp=5,
                     recurrence="daily", dueTime="23:59", isActive=True,
                     assigneeIds=[self.peer] if assigned else [],
                     subtasks=[dict(id="wash", name="Wash", xp=10, position=0),
                               dict(id="wipe", name="Wipe", xp=15, position=1)])
        cid = call(self.token, "saveChore", householdId=self.hid, chore=chore)["choreId"]
        now = datetime.now(timezone.utc)
        instances = collection(self.path + "instances")
        return min((i for i, row in instances.items() if row["choreId"] == cid and
                    row["status"] == "open" and datetime.fromisoformat(row["dueAt"].replace("Z", "+00:00")) > now),
                   key=lambda i: instances[i]["dueAt"])

    def peer_action(self, action, instance, **data):
        return call(self.peer_token, action, householdId=self.hid, instanceId=instance, **data)

    def totals(self, instance):
        entries = collection(self.path + "ledger").values()
        return [sum(e["amount"] for e in entries if e["instanceId"] == instance and e["memberId"] == uid)
                for uid in (self.peer, self.actor)]

    def xp(self, instance, status, expected):
        eventually(lambda: self.totals(instance), expected)
        check(read(self.path + "instances/" + instance)["status"], status)
        check([read(self.path + "members/" + uid)["xp"] for uid in (self.peer, self.actor)], expected)

    def trade(self, instance):
        self.peer_action("requestTurnTrade", instance, toUid=self.actor)
        trades = collection(self.path + "turnTrades")
        return next(self.path + "turnTrades/" + key for key, row in trades.items()
                    if row["instanceId"] == instance and row["status"] == "pending")
