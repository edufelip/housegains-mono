"""Run against a new, isolated Android emulator. Never use a shared device."""
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import tempfile
import time
from contextlib import closing

from screen import PACKAGE, Screen
from check_build import check_android
from demo import require_demo
# Every tap has an independently observed destination. No account or data writes.
FLOW = (
    ("tap", "theme-choose.sticker"),
    ("see", "housegains.auth.email"),
    ("tap", "housegains.auth.forgot"),
    ("see", "housegains.auth.back"),
    ("tap", "housegains.auth.back"),
    ("see", "housegains.auth.password"),
)


def foreground(window):
    focus = re.search(r"(?:^|\s)([\w.]+)/", window or "")
    return focus is not None and focus[1] == PACKAGE


def journey(client, focused, *, timeout=120):
    if not FLOW or FLOW[-1][0] != "see":
        raise ValueError("The journey needs a final assertion")
    for action, target in FLOW:
        if action not in ("see", "tap"):
            raise ValueError("Unknown step")
        deadline = time.monotonic() + timeout
        while True:
            snapshot = client.call("ui_snapshot")
            if snapshot.get("truncated") is not False:
                raise RuntimeError("Incomplete accessibility snapshot")
            matches = [n for n in snapshot["nodes"]
                       if n.get("testId") in (target, f"{PACKAGE}:id/{target}")]
            if len(matches) > 1:
                raise RuntimeError(f"Ambiguous test ID {target}")
            ready = False
            if matches:
                node = matches[0]
                left, top, right, bottom = node["rect"]
                ready = (right > left and bottom > top and node["enabled"]
                         and (action != "tap" or node["clickable"]) and focused())
            if time.monotonic() >= deadline:
                known = {name for _, name in FLOW}
                visible = sorted({n.get("testId") for n in snapshot["nodes"]
                                  if n.get("testId") in known})
                raise TimeoutError(f"Timed out waiting for {PACKAGE} / {target}, "
                                   f"matching nodes={len(matches)}, visible route IDs={visible}")
            if ready:
                break
            time.sleep(0.25)
        if action == "tap":
            # Bind the action to this exact snapshot. Never replay a failed tap.
            result = client.call("ui_act", {"action": "tap", "target": {
                "id": node["id"], "snapshotId": snapshot["snapshotId"]}})
            if result.get("settled") is not True:
                raise RuntimeError(f"Unsettled tap on {target}")
        print(action, target, flush=True)


def run(emulator, harness_factory, client_factory, tools, apk, out=None):
    try:
        try:
            emulator.start()
        except Exception:
            # Only the emulator startup log is available before any app install.
            log = emulator.output_dir / "emulator.log"
            if log.is_file():
                for line in log.read_text(errors="replace").splitlines()[-60:]:
                    if re.search(r"ERROR|FATAL|PANIC|WARNING", line):
                        print("Emulator startup:", line[:300], file=sys.stderr)
            raise
        os.environ["ANDROID_SERIAL"] = emulator.serial
        harness = harness_factory()
        try:
            harness.start(*tools)
            harness.adb_cmd("reverse", "tcp:8098", "tcp:8098")
            subprocess.run(["_ashnazg/target/debug/ashnazg", "install", str(apk)],
                           check=True, timeout=210)
            with closing(client_factory(harness.token)) as client:
                def focused():
                    dump = harness.adb_cmd("shell", "dumpsys", "input", timeout=6).stdout
                    return foreground(focused_application_window(dump))
                # The CLI recognizes .dev but not the .flow test application suffix.
                # Start through the app's own scheme, then require a focused native screen.
                client.call("ui_act", {"action": "deep_link", "text": "housegains:///"})
                ui = Screen(client, focused, out)
                if out:
                    ui.find("theme-choose.sticker", timeout=120)
                    ui.dismiss_warning()
                    ui.capture("theme")
                journey(client, focused)
                if out:
                    from household import exercise
                    exercise(ui)
        finally:
            harness.cleanup()
    finally:
        emulator.stop()
    print(f"PASS {PACKAGE} and cleanup")


if __name__ == "__main__":
    sdk = Path("_ashnazg").resolve()
    sys.path.insert(0, str(sdk))
    from scripts.ci_emulator import EmulatorSupervisor, focused_application_window, sdk_root
    from scripts.harness import DeviceHarness, artifact_apks
    from scripts.integration import RpcClient

    def cancel(*_):
        for sig in (signal.SIGINT, signal.SIGTERM):
            signal.signal(sig, signal.SIG_IGN)
        raise SystemExit(130)

    signal.signal(signal.SIGINT, cancel)
    signal.signal(signal.SIGTERM, cancel)
    apk = Path(sys.argv[1]).resolve(strict=True)
    require_demo()
    check_android(apk)
    evidence = Path(os.environ["ASHNAZG_OUT"])
    evidence.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as out:
        if os.environ.get("GITHUB_ACTIONS") == "true":
            emulator = EmulatorSupervisor(sdk=sdk_root(), output_dir=Path(out))
        else:
            from local_avd import LocalAVD
            emulator = LocalAVD(sdk=sdk_root(), output_dir=Path(out), port=5580)
        run(emulator, DeviceHarness, lambda token: RpcClient(token, timeout=40),
            artifact_apks(sdk), apk, evidence)
