import json
from pathlib import Path
import plistlib
import re
import shutil
import tempfile
import unittest

from check_ios_google_sign_in import MOBILE_DIR, CheckError, check, check_build_phase


CLIENT_ID = "offline.fixture.invalid"
REVERSED_ID = "invalid.fixture.offline"
DEV_CLIENT_ID = "development.fixture.invalid"
DEV_REVERSED_ID = "invalid.fixture.development"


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
        self.write_firebase(DEV_CLIENT_ID, DEV_REVERSED_ID, variant="dev")
        self.app_type = {"CFBundleURLSchemes": ["housegains", "app", "expo"]}
        self.google_type = {
            "CFBundleURLName": "Google Sign-In",
            "CFBundleURLSchemes": [REVERSED_ID],
        }
        self.write_info([self.app_type, self.google_type])
        self.write_expo()
        project_path = "ios/HouseGains.xcodeproj/project.pbxproj"
        self.project = self.mobile / project_path
        self.project.parent.mkdir()
        shutil.copyfile(MOBILE_DIR / project_path, self.project)

    def write_firebase(self, client, reversed_id, variant="prod"):
        values = {"CLIENT_ID": client, "REVERSED_CLIENT_ID": reversed_id}
        path = self.firebase.with_name(f"GoogleService-Info.{variant}.plist")
        path.write_bytes(plistlib.dumps({
            key: value for key, value in values.items() if value is not None
        }))

    def write_info(self, url_types):
        self.info.write_bytes(plistlib.dumps({"CFBundleURLTypes": url_types}))

    def write_expo(self, prod=REVERSED_ID, dev=DEV_REVERSED_ID):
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
        check(self.mobile)

    def test_renamed_native_google_url_type(self):
        self.write_info([self.app_type, {**self.google_type, "CFBundleURLName": "Other"}])
        check(self.mobile)

    def test_duplicate_native_callback(self):
        for url_types in (
            [self.app_type, {"CFBundleURLSchemes": [REVERSED_ID, REVERSED_ID]}],
            [self.google_type, self.app_type, self.google_type],
        ):
            with self.subTest(url_types=url_types):
                self.write_info(url_types)
                with self.assertRaisesRegex(CheckError, "exactly one production callback"):
                    check(self.mobile)

    def test_build_phase_rejects_bad_gate(self):
        project = self.project.read_text()
        invocation = r'\"$env\" \"$PRODUCT_BUNDLE_IDENTIFIER\"'
        self.assertIn(invocation, project)
        for replacement in (r'prod \"$PRODUCT_BUNDLE_IDENTIFIER\"', r'\"$env\" com.housegains.app'):
            with self.subTest(replacement=replacement):
                self.project.write_text(project.replace(invocation, replacement))
                with self.assertRaisesRegex(CheckError, "incorrect configuration or callback gating"):
                    check_build_phase(self.mobile)

    def test_build_phase_rejects_plist_index_and_name_assumptions(self):
        project = self.project.read_text()
        invocation = "python3 -B"
        self.assertIn(invocation, project)
        for lookup in (
            "url_types[1]",
            "next(entry for entry in url_types if entry.get('CFBundleURLName') == 'Google Sign-In')",
        ):
            with self.subTest(lookup=lookup):
                positional_removal = (
                    "import plistlib, sys\n"
                    "source, output = sys.argv[1:]\n"
                    "with open(source, 'rb') as stream:\n"
                    "    info = plistlib.load(stream)\n"
                    "url_types = info['CFBundleURLTypes']\n"
                    f"url_types.remove({lookup})\n"
                    "with open(output, 'wb') as stream:\n"
                    "    plistlib.dump(info, stream)"
                )
                command = (
                    'if [ "$env" = prod ] && [ "$PRODUCT_BUNDLE_IDENTIFIER" = com.housegains.app ]; then\n'
                    '  cp "$SCRIPT_INPUT_FILE_2" "$SCRIPT_OUTPUT_FILE_1"\n'
                    'else\n'
                    '  python3 - "$SCRIPT_INPUT_FILE_2" "$SCRIPT_OUTPUT_FILE_1" <<\"PYTHON\"\n'
                    f"{positional_removal}\nPYTHON\nfi"
                )
                self.project.write_text(
                    re.sub(r"python3 -B.*?(?=\\ncp )", lambda _: json.dumps(command)[1:-1], project)
                )
                with self.assertRaisesRegex(CheckError, "incorrect configuration or callback gating"):
                    check_build_phase(self.mobile)

    def test_mismatched_production_expo_scheme(self):
        for scheme in (None, "unrelated"):
            with self.subTest(scheme=scheme):
                self.write_expo(prod=scheme)
                with self.assertRaisesRegex(CheckError, "Expo production ios.scheme"):
                    check(self.mobile)

    def test_production_scheme_in_development(self):
        self.write_expo(dev=[DEV_REVERSED_ID, REVERSED_ID])
        with self.assertRaisesRegex(CheckError, "Expo development ios.scheme"):
            check(self.mobile)

    def test_missing_development_scheme(self):
        self.write_expo(dev=None)
        with self.assertRaisesRegex(CheckError, "Expo development ios.scheme"):
            check(self.mobile)

    def test_development_scheme_in_production(self):
        self.write_expo(prod=[REVERSED_ID, DEV_REVERSED_ID])
        with self.assertRaisesRegex(CheckError, "Expo production ios.scheme"):
            check(self.mobile)

    def test_shared_callback(self):
        self.write_firebase(CLIENT_ID, REVERSED_ID, variant="dev")
        with self.assertRaisesRegex(CheckError, "callbacks must differ"):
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
