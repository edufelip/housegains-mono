import json
from pathlib import Path
import plistlib
import tempfile
import unittest

from check_ios_google_sign_in import CheckError, check


CLIENT_ID = "offline.fixture.invalid"
REVERSED_ID = "invalid.fixture.offline"


class GoogleSignInCheckTest(unittest.TestCase):
    def setUp(self):
        temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(temp_dir.cleanup)
        self.mobile = Path(temp_dir.name)
        native = self.mobile / "ios/HouseGains"
        self.firebase = native / "Firebase/GoogleService-Info.prod.plist"
        self.firebase.parent.mkdir(parents=True)
        self.info = native / "Info.plist"
        self.write_firebase(CLIENT_ID, REVERSED_ID)
        self.app_type = {"CFBundleURLSchemes": ["housegains", "app", "expo"]}
        self.google_type = {
            "CFBundleURLName": "Google Sign-In",
            "CFBundleURLSchemes": [REVERSED_ID],
        }
        self.write_info([self.app_type, self.google_type])
        self.write_expo()

    def write_firebase(self, client, reversed_id):
        values = {"CLIENT_ID": client, "REVERSED_CLIENT_ID": reversed_id}
        self.firebase.write_bytes(plistlib.dumps({
            key: value for key, value in values.items() if value is not None
        }))

    def write_info(self, url_types):
        self.info.write_bytes(plistlib.dumps({"CFBundleURLTypes": url_types}))

    def write_expo(self, prod=REVERSED_ID, dev=None):
        (self.mobile / "app.config.ts").write_text(
            "export default () => ({ ios: { scheme: process.env.APP_VARIANT === 'prod'"
            f" ? {json.dumps(prod)} : {json.dumps(dev)} }} }});\n",
            encoding="utf-8",
        )

    def test_matching_configuration(self):
        check(self.mobile)

    def test_missing_or_empty_id(self):
        for client, reversed_id, field in (
            (None, REVERSED_ID, "CLIENT_ID"),
            ("", REVERSED_ID, "CLIENT_ID"),
            (CLIENT_ID, None, "REVERSED_CLIENT_ID"),
            (CLIENT_ID, "", "REVERSED_CLIENT_ID"),
        ):
            with self.subTest(field=field, missing=None in (client, reversed_id)):
                self.write_firebase(client, reversed_id)
                with self.assertRaisesRegex(CheckError, f"nonempty {field}"):
                    check(self.mobile)

    def test_mismatched_reversed_id(self):
        self.write_firebase(CLIENT_ID, "unrelated")
        with self.assertRaisesRegex(CheckError, "does not reverse CLIENT_ID"):
            check(self.mobile)

    def test_missing_native_scheme(self):
        self.write_info([{"CFBundleURLSchemes": ["housegains"]}])
        with self.assertRaisesRegex(CheckError, "Native Info.plist"):
            check(self.mobile)

    def test_reordered_native_url_types(self):
        self.write_info([self.google_type, self.app_type])
        with self.assertRaisesRegex(CheckError, "Google Sign-In at URL type index 1"):
            check(self.mobile)

    def test_renamed_native_google_url_type(self):
        self.write_info([self.app_type, {**self.google_type, "CFBundleURLName": "Other"}])
        with self.assertRaisesRegex(CheckError, "Google Sign-In at URL type index 1"):
            check(self.mobile)

    def test_native_google_url_type_requires_one_scheme(self):
        for extra_scheme in ("housegains", REVERSED_ID):
            with self.subTest(duplicate=extra_scheme == REVERSED_ID):
                google_type = {**self.google_type, "CFBundleURLSchemes": [REVERSED_ID, extra_scheme]}
                self.write_info([self.app_type, google_type])
                with self.assertRaisesRegex(CheckError, "must contain only the production callback"):
                    check(self.mobile)

    def test_duplicate_native_callback_in_another_url_type(self):
        duplicate = {"CFBundleURLSchemes": ["housegains", REVERSED_ID]}
        for index, url_types in (
            (0, [duplicate, self.google_type]),
            (2, [self.app_type, self.google_type, duplicate]),
        ):
            with self.subTest(index=index):
                self.write_info(url_types)
                with self.assertRaisesRegex(CheckError, "repeats the production callback"):
                    check(self.mobile)

    def test_mismatched_production_expo_scheme(self):
        for scheme in (None, "unrelated"):
            with self.subTest(scheme=scheme):
                self.write_expo(prod=scheme)
                with self.assertRaisesRegex(CheckError, "Expo production ios.scheme"):
                    check(self.mobile)

    def test_production_scheme_in_development(self):
        self.write_expo(dev=[REVERSED_ID])
        with self.assertRaisesRegex(CheckError, "Expo development ios.scheme"):
            check(self.mobile)

    def test_bun_failure_hides_output(self):
        (self.mobile / "app.config.ts").write_text(
            "console.log('private stdout'); throw new Error('private stderr');\n",
            encoding="utf-8",
        )
        with self.assertRaisesRegex(
            CheckError, r"^Could not resolve the prod Expo iOS scheme with Bun\.$"
        ):
            check(self.mobile)
