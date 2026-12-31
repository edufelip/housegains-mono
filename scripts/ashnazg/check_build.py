"""Verify packaged app identity before testing. Never trust the build flags alone."""
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys

from demo import PROJECT, check
from screen import PACKAGE


def check_ios(app):
    with (app / "GoogleService-Info.plist").open("rb") as src:
        config = plistlib.load(src)
    with (app / "Info.plist").open("rb") as src:
        info = plistlib.load(src)
    check(config["PROJECT_ID"], PROJECT)
    check(config["BUNDLE_ID"], "com.housegains.app.dev")
    check(info["CFBundleIdentifier"], config["BUNDLE_ID"])
    for flag in ("FirebaseDataCollectionDefaultEnabled", "FirebaseCrashlyticsCollectionEnabled",
                 "FirebaseMessagingAutoInitEnabled", "FirebaseAppDelegateProxyEnabled"):
        check(info[flag], False)
    check(info["FIREBASE_ANALYTICS_COLLECTION_DEACTIVATED"], True)


def check_android(apk):
    tool = Path(os.environ["ANDROID_HOME"]) / "build-tools/36.0.0/aapt2"
    def dump(kind):
        return subprocess.check_output([tool, "dump", kind, apk], timeout=45, text=True)
    if not dump("badging").startswith(f"package: name='{PACKAGE}'"):
        raise RuntimeError("Unexpected Android package")
    projects = re.findall(r'string/project_id\s+\(\) "([^"]+)"', dump("resources"))
    check(projects, [PROJECT])


if __name__ == "__main__":
    app = Path(sys.argv[1]).resolve(strict=True)
    (check_ios if app.is_dir() else check_android)(app)
    print("Verified packaged demo-housegains configuration")
