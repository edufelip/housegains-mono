import os
from pathlib import Path
import plistlib
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

from check_build import check_ios
from demo import decode, require_demo
from screen import Screen


class IsolationTest(unittest.TestCase):
    @patch("screen.time.sleep")
    def test_back_waits_for_toast_and_uses_the_uncovered_snapshot(self, sleep):
        client = Mock()
        back = dict(id=1, testId="back", rect=[1, 1, 40, 40], enabled=True, clickable=True)
        client.call.side_effect = [
            dict(snapshotId=1, truncated=False, nodes=[back, {"testId": "toast"}]),
            dict(snapshotId=2, truncated=False, nodes=[back, {"testId": "com.housegains.app.flow:id/toast"}]),
            dict(snapshotId=3, truncated=False, nodes=[dict(back, id=2)]),
            {"settled": True},
        ]
        Screen(client, lambda: True, None).find("back", action="tap", blocked_by="toast")
        client.call.assert_called_with("ui_act", {"action": "tap", "target": {"id": 2, "snapshotId": 3}})
        self.assertEqual(client.call.call_count, 4)

    def test_no_live_or_missing_services(self):
        valid = {"GCLOUD_PROJECT": "demo-housegains", "FIRESTORE_EMULATOR_HOST": "127.0.0.1:8080",
                 "FIREBASE_AUTH_EMULATOR_HOST": "127.0.0.1:9099", "EXPO_PUBLIC_USE_FIREBASE_EMULATORS": "1"}
        with patch.dict(os.environ, valid, clear=True):
            require_demo()
            for k in [*valid, "FUNCTIONS_EMULATOR_HOST"]:
                with patch.dict(os.environ, {k: "housegains"}), self.assertRaises(RuntimeError):
                    require_demo()

    def test_packaged_ios_config(self):
        with TemporaryDirectory() as tmp:
            app = Path(tmp)
            info = {"CFBundleIdentifier": "com.housegains.app.dev",
                    "FirebaseDataCollectionDefaultEnabled": False, "FirebaseCrashlyticsCollectionEnabled": False,
                    "FirebaseMessagingAutoInitEnabled": False, "FirebaseAppDelegateProxyEnabled": False,
                    "FIREBASE_ANALYTICS_COLLECTION_DEACTIVATED": True}
            (app / "Info.plist").write_bytes(plistlib.dumps(info))
            config = {"PROJECT_ID": "demo-housegains", "BUNDLE_ID": info["CFBundleIdentifier"]}
            google = app / "GoogleService-Info.plist"
            google.write_bytes(plistlib.dumps(config))
            check_ios(app)
            google.write_bytes(plistlib.dumps(dict(config, PROJECT_ID="housegains")))
            with self.assertRaises(AssertionError):
                check_ios(app)

    def test_emulator_signed_amounts(self):
        self.assertEqual(decode({"arrayValue": {"values": [{"integerValue": "-3"}]}}), [-3])

    def test_no_click_after_focus_change(self):
        client = Mock()
        node = dict(id=5, testId="accept", rect=[10, 4, 60, 22], enabled=True, clickable=True)
        client.call.return_value = dict(snapshotId=3, truncated=False, nodes=[node])
        with self.assertRaisesRegex(RuntimeError, "lost focus"):
            Screen(client, Mock(side_effect=[True, False]), None).tap("accept")
        client.call.assert_called_once_with("ui_snapshot")

    def test_dialog_disappearing_after_dispatch_is_never_retried(self):
        ui = Screen(Mock(), lambda: True, None)
        ui.tap = Mock(side_effect=RuntimeError("no active accessibility window"))
        ui.find = Mock()
        ui.snapshot = Mock(return_value={"nodes": []})
        ui.dismiss("dialog", "next")
        ui.tap.assert_called_once_with("dialog")
        ui.find.assert_called_once_with("next")
        ui.tap.side_effect = RuntimeError("different problem")
        with self.assertRaisesRegex(RuntimeError, "different problem"):
            ui.dismiss("dialog", "next")

    def test_only_rejected_pre_input_tap_can_use_new_snapshot(self):
        node = dict(id=5, testId="undo", rect=[10, 4, 60, 22], enabled=True, clickable=True)
        first = dict(snapshotId=3, truncated=False, nodes=[node])
        fresh = dict(snapshotId=4, truncated=False, nodes=[dict(node, id=6)])
        rejected = RuntimeError("ui_act: RPC error -32602: stale target identity changed since the snapshot")
        client = Mock()
        client.call.side_effect = [first, rejected, fresh, {"settled": True}]
        screen = Screen(client, lambda: True, None)
        screen.tap("undo")
        self.assertEqual(client.call.call_args.args[1]["target"], {"id": 6, "snapshotId": 4})
        client.call.side_effect = [first, {"settled": False}]
        with self.assertRaisesRegex(RuntimeError, "Unsettled"):
            screen.tap("undo")

    @patch.dict(os.environ, {"ANDROID_HOME": "/sdk"})
    @patch("check_build.subprocess.check_output")
    def test_different_firebase_project_or_package_is_never_accepted(self, dump):
        from check_build import check_android
        package = "package: name='com.housegains.app.flow' versionCode='1'"
        project = 'resource 0x0001 string/project_id\n      () "demo-housegains"'
        dump.side_effect = [package, project]
        check_android(Path("demo.apk"))
        dump.side_effect = [package.replace(".flow", "")]
        with self.assertRaises(RuntimeError):
            check_android(Path("prod.apk"))
        dump.side_effect = [package, project.replace("demo-", "")]
        with self.assertRaises(AssertionError):
            check_android(Path("mismatch.apk"))

    def test_ashnazg_ios_bundle_digest_uses_permissions_and_symlink_target(self):
        from ios import digest
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            sub = root / "Sub"
            sub.mkdir()
            sub.chmod(0o755)
            for name, content, mode in (("Info.plist", "plist-bytes", 0o644),
                                        ("Meer", "#!/bin/true\n", 0o755),
                                        ("Sub/nested.txt", "one", 0o600)):
                (root / name).write_text(content)
                (root / name).chmod(mode)
            link = root / "Alias.plist"
            link.symlink_to("Info.plist")
            if hasattr(os, "lchmod"):
                os.lchmod(link, 0o777)
            # Ashnazg src/ios_app.rs parity fixture
            self.assertEqual(digest(root), "bc5165568ee895beb0453a6cc62f679c3e6281d3aee02987455e4f3254d07cd2")
