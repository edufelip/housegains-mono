import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from check_android_google_sign_in import CheckError, FIREBASE_PATH, check


PACKAGE = "com.housegains.app"
OTHER_PACKAGE = "com.housegains.dev"
WEB_ID = "fixture-web.invalid"
WEB = {"client_type": 3, "client_id": WEB_ID}
ANDROID = {
    "client_type": 1,
    "client_id": "fixture-android.invalid",
    "android_info": {"package_name": PACKAGE},
}
BOTH_MISSING = "missing type-3 web OAuth client and type-1 Android OAuth client"


def client(package, oauth_clients):
    return {
        "client_info": {"android_client_info": {"package_name": package}},
        "oauth_client": oauth_clients,
    }


class AndroidGoogleSignInCheckTest(unittest.TestCase):
    def setUp(self):
        temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(temp_dir.cleanup)
        self.mobile = Path(temp_dir.name)
        self.firebase = self.mobile / FIREBASE_PATH
        self.firebase.parent.mkdir(parents=True)
        self.expo = self.mobile / "app.config.ts"
        self.expo.write_text(
            "export default () => ({ extra: { googleAuth: { webClientId:"
            " process.env.APP_VARIANT === 'prod'"
            " ? process.env.EXPO_PUBLIC_GOOGLE_OAUTH_WEB_CLIENT_ID?.trim() ?? ''"
            " : 'fixture-dev.invalid' } } });\n",
            encoding="utf-8",
        )
        self.write_firebase([client(PACKAGE, [WEB, ANDROID])])

    def write_firebase(self, clients, project="housegains", project_number="1096770967095"):
        self.firebase.write_text(
            json.dumps({
                "project_info": {"project_id": project, "project_number": project_number},
                "client": clients,
            }),
            encoding="utf-8",
        )

    def check_with_web_id(self, value):
        with patch.dict(os.environ, {
            "APP_VARIANT": "dev",
            "EXPO_PUBLIC_GOOGLE_OAUTH_WEB_CLIENT_ID": value,
        }):
            check(self.mobile)

    def test_production_config_matches_or_omits_web_id(self):
        for value in ("", f" {WEB_ID} "):
            with self.subTest(value=value):
                self.check_with_web_id(value)

    def test_mismatch_does_not_expose_ids(self):
        with self.assertRaisesRegex(
            CheckError,
            r"^Production Expo Google Sign-In webClientId does not match a Firebase type-3 web OAuth client\.$",
        ):
            self.check_with_web_id("different-fixture.invalid")

    def test_web_mismatch_is_reported_even_when_android_client_is_missing(self):
        self.write_firebase([client(PACKAGE, [WEB])])
        with self.assertRaisesRegex(CheckError, "missing type-1 Android OAuth client.*webClientId does not match"):
            self.check_with_web_id("different-fixture.invalid")

    def test_reports_each_missing_type(self):
        for oauth_clients, message in (
            ([ANDROID], r"missing type-3 web OAuth client\.$"),
            ([WEB], r"missing type-1 Android OAuth client\.$"),
            ([], BOTH_MISSING),
        ):
            with self.subTest(message=message):
                self.write_firebase([client(PACKAGE, oauth_clients)])
                with self.assertRaisesRegex(CheckError, message):
                    self.check_with_web_id(WEB_ID)

    def test_unrelated_package_and_nested_entries_do_not_count(self):
        target = client(PACKAGE, [])
        target["services"] = {"appinvite_service": {"other_platform_oauth_client": [WEB, ANDROID]}}
        other = client(OTHER_PACKAGE, [WEB, {**ANDROID, "android_info": {"package_name": OTHER_PACKAGE}}])
        self.write_firebase([other, target])
        with self.assertRaisesRegex(CheckError, BOTH_MISSING):
            check(self.mobile)

        self.write_firebase([other, client(PACKAGE, [WEB, ANDROID])])
        self.check_with_web_id(WEB_ID)

    def test_malformed_oauth_entries_do_not_count(self):
        for oauth_clients in (
            None,
            {"web": WEB, "android": ANDROID},
            [
                None, [], "invalid",
                {**WEB, "client_type": "3"},
                {**WEB, "client_type": 3.0},
                {**WEB, "client_id": " "},
                {**WEB, "client_id": 7},
                {**ANDROID, "client_type": True},
                {**ANDROID, "client_id": ""},
                {**ANDROID, "android_info": []},
                {**ANDROID, "android_info": {"package_name": OTHER_PACKAGE}},
            ],
        ):
            with self.subTest(oauth_clients=oauth_clients):
                self.write_firebase([client(PACKAGE, oauth_clients)])
                with self.assertRaisesRegex(CheckError, BOTH_MISSING):
                    check(self.mobile)

    def test_missing_or_ambiguous_production_package(self):
        for clients in (
            [None, {"client_info": []}, client(OTHER_PACKAGE, [WEB, ANDROID])],
            [client(PACKAGE, [WEB]), client(PACKAGE, [ANDROID])],
        ):
            self.write_firebase(clients)
            with self.assertRaisesRegex(CheckError, "requires exactly one client"):
                check(self.mobile)

    def test_wrong_project(self):
        self.write_firebase([client(PACKAGE, [WEB, ANDROID])], project="fixture-private")
        with self.assertRaisesRegex(
            CheckError, r"^Production google-services\.json must use Firebase project housegains\.$"
        ):
            check(self.mobile)

    def test_wrong_project_number(self):
        self.write_firebase([client(PACKAGE, [WEB, ANDROID])], project_number="000000000000")
        with self.assertRaisesRegex(
            CheckError, r"^Production google-services\.json must use Firebase project number 1096770967095\.$"
        ):
            check(self.mobile)

    def test_invalid_json_hides_contents(self):
        self.firebase.write_text("fixture-private", encoding="utf-8")
        with self.assertRaisesRegex(CheckError, r"^Could not read production google-services\.json\.$"):
            check(self.mobile)

    def test_bun_failure_hides_stdout_and_stderr(self):
        self.expo.write_text(
            "console.log('fixture-private'); throw new Error('fixture-private');\n",
            encoding="utf-8",
        )
        with self.assertRaisesRegex(
            CheckError, r"^Could not resolve the production Expo Google Sign-In webClientId with Bun\.$"
        ):
            check(self.mobile)
