"""Snapshot-bound actions and screenshot evidence on the disposable app."""
import base64
import time

PACKAGE = "com.housegains.app.flow"


def rejected_before_input(error):
    # The pinned Android agent rejects a changed Record in preparePointerInput
    # before injecting the pointer. Never replay ambiguous or unsettled actions.
    return "RPC error -32602:" in str(error) and any(message in str(error) for message in (
        "stale target identity changed since the snapshot",
        "stale target accessibility node was invalidated",
    ))


class Screen:
    def __init__(self, client, focused, out):
        self.client, self.focused, self.out = client, focused, out

    def snapshot(self):
        deadline = time.monotonic() + 5
        while True:
            try:
                snapshot = self.client.call("ui_snapshot")
                break
            except RuntimeError as error:
                if "no active accessibility window" not in str(error) or time.monotonic() >= deadline:
                    raise
                time.sleep(.2)
        if snapshot.get("truncated") is not False:
            raise RuntimeError("Incomplete accessibility snapshot")
        return snapshot

    def act(self, action, **params):
        if not self.focused():
            raise RuntimeError("HouseGains lost focus")
        result = self.client.call("ui_act", dict(action=action, **params))
        if result.get("settled") is not True:
            raise RuntimeError("Unsettled " + action)

    def find(self, name, *, action=None, timeout=25, contains=None, blocked_by=None, **params):
        deadline = time.monotonic() + timeout
        rejected = 0
        while True:
            snap = self.snapshot()
            matches = [node for node in snap["nodes"] if node.get("testId") in
                       (name, PACKAGE + ":id/" + name)]
            if len(matches) > 1:
                raise RuntimeError("Ambiguous test ID " + name)
            if time.monotonic() >= deadline:
                raise TimeoutError(f"Timed out waiting for {name} ({len(matches)} matches)")
            # Check the overlay in the same snapshot used for the action.
            if blocked_by and any(node.get("testId") in (blocked_by, PACKAGE + ":id/" + blocked_by)
                                  for node in snap["nodes"]):
                time.sleep(.25)
                continue
            if matches:
                node = matches[0]
                left, top, right, bottom = node["rect"]
                if (right > left and bottom > top and self.focused()
                        and (contains is None or contains in node.get("text", ""))
                        and (not action or node["enabled"])
                        and (action != "tap" or node["clickable"])):
                    if action:
                        try:
                            self.act(action, target={"id": node["id"], "snapshotId": snap["snapshotId"]}, **params)
                        except RuntimeError as error:
                            if action != "tap" or rejected >= 2 or not rejected_before_input(error):
                                raise
                            rejected += 1
                            continue
                    return node
            time.sleep(.25)

    def tap(self, name):
        self.find(name, action="tap")

    def dismiss(self, name, destination):
        # Android can remove the dialog window between dispatch and Ashnazg's
        # post-action snapshot. Never repeat the tap. Verify the new window.
        try:
            self.tap(name)
        except RuntimeError as error:
            if "no active accessibility window" not in str(error):
                raise
        self.find(destination)
        if any(n.get("testId") == name for n in self.snapshot()["nodes"]):
            raise RuntimeError("Dialog still visible")

    def fill(self, name, value):
        self.find(name, action="type", text=value)

    def scroll(self, name, direction="down"):
        try:
            self.act("scroll_to", direction=direction, target={"testId": name})
        except RuntimeError as error:
            if not rejected_before_input(error):
                raise
            # A swipe can finish while the list is still re-rendering.
        return self.find(name)

    def capture(self, name):
        if not self.focused():
            raise RuntimeError("Refusing screenshot outside HouseGains")
        result = self.client.call("ui_screenshot", {"format": "png", "somOverlay": False})
        data = base64.b64decode(result["data"], validate=True)
        if not data.startswith(b"\x89PNG\r\n\x1a\n") or not self.focused():
            raise RuntimeError("Invalid screenshot")
        (self.out / (name + ".png")).write_bytes(data)
        print("Captured", name, flush=True)

    def dismiss_warning(self):
        snap = self.snapshot()
        nodes = snap["nodes"]
        if len(nodes) < 4 or nodes[-2]["text"] != "Open debugger to view warnings.":
            return
        banner, _, _, close = nodes[-4:]
        l, t, r, b = banner["rect"]
        x, y, x2, y2 = close["rect"]
        if not (banner["clickable"] and close["clickable"] and close["enabled"]
                and not close.get("testId") and not close["text"]
                and (l + r) / 2 < x < x2 <= r and t <= y < y2 <= b):
            raise RuntimeError("Unknown React Native warning layout")
        self.act("tap", target={"id": close["id"], "snapshotId": snap["snapshotId"]})
