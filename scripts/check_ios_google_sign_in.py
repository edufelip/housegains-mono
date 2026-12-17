"""Check both Google Sign-In URL schemes without network access."""

import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys
import tempfile

from prepare_ios_info_plist import CheckError, google_callback, prepare_info_plist, read_plist


MOBILE_DIR = Path(__file__).resolve().parents[1] / "apps/mobile"
EXPO_CONFIG = """
import configure from './app.config.ts';
console.log(JSON.stringify(configure({ config: {} }).ios?.scheme ?? null));
"""


def expo_ios_scheme(mobile_dir, variant):
    try:
        result = subprocess.run(
            ["bun", "-e", EXPO_CONFIG],
            cwd=mobile_dir,
            env={**os.environ, "APP_VARIANT": variant},
            capture_output=True,
            check=True,
            timeout=30,
        )
        return json.loads(result.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        raise CheckError(f"Could not resolve the {variant} Expo iOS scheme with Bun.") from None


def check_build_phase(mobile_dir):
    project = mobile_dir / "ios/HouseGains.xcodeproj/project.pbxproj"
    try:
        project_text = project.read_text()
    except OSError:
        raise CheckError("Could not read the iOS Xcode project.") from None

    phase = re.search(
        r"(?m)^\s*([A-F0-9]+) /\* Use Firebase config \*/ = \{\n(.*?)^\s*\};",
        project_text,
        re.S,
    )
    if not phase or not re.search(
        rf"buildPhases = \([^)]*\b{phase[1]} /\* Use Firebase config \*/,",
        project_text,
    ):
        raise CheckError("The Xcode Firebase phase is missing from the build.")

    derived_info = "$(DERIVED_FILE_DIR)/HouseGains-$(PRODUCT_BUNDLE_IDENTIFIER)-Info.plist"
    expected_paths = {
        "inputPaths": [
            "$(SRCROOT)/HouseGains/Firebase/GoogleService-Info.dev.plist",
            "$(SRCROOT)/HouseGains/Firebase/GoogleService-Info.prod.plist",
            "$(SRCROOT)/HouseGains/Info.plist",
            "$(SRCROOT)/../../../scripts/prepare_ios_info_plist.py",
        ],
        "outputPaths": [
            "$(TARGET_BUILD_DIR)/$(UNLOCALIZED_RESOURCES_FOLDER_PATH)/GoogleService-Info.plist",
            derived_info,
        ],
    }
    for key, expected in expected_paths.items():
        paths = re.search(rf"{key} = \((.*?)\);", phase[2], re.S)
        if not paths or re.findall(r'"([^"]+)"', paths[1]) != expected:
            raise CheckError(f"The Xcode Firebase phase has unexpected {key}.")
    if project_text.count(f'INFOPLIST_FILE = "{derived_info}";') != 2:
        raise CheckError("Both Xcode configurations must use the derived Info.plist.")

    script = re.search(r'shellScript = ("[^\n]*");', phase[2])
    if not script or "shellPath = /bin/sh;" not in phase[2]:
        raise CheckError("Could not read the Xcode Firebase phase script.")
    try:
        phase_script = json.loads(script[1])
    except ValueError:
        raise CheckError("Could not decode the Xcode Firebase phase script.") from None

    # Exercise the checked-in script with synthetic inputs and no Xcode installation.
    client = "offline.fixture.invalid"
    callback = "invalid.fixture.offline"
    dev_client = "development.fixture.invalid"
    dev_callback = "invalid.fixture.development"
    other_type = {"CFBundleURLName": "Google Sign-In", "CFBundleURLSchemes": ["app"]}
    renamed_type = {"CFBundleURLName": "Renamed", "CFBundleURLSchemes": ["another", callback]}
    inputs = {"CFBundleURLTypes": [renamed_type, other_type], "Unrelated": True}
    filtered = {
        **inputs,
        "CFBundleURLTypes": [{**renamed_type, "CFBundleURLSchemes": ["another"]}, other_type],
    }
    development = {
        **inputs,
        "CFBundleURLTypes": [{**renamed_type, "CFBundleURLSchemes": ["another", dev_callback]}, other_type],
    }
    configurations = [
        ("Debug", "", "com.housegains.app", "dev", filtered),
        ("Release", "", "com.housegains.app", "prod", inputs),
        ("Debug", "", "com.housegains.app.dev", "dev", development),
        ("Release", "", "com.housegains.app.dev", "prod", filtered),
        ("Release", "dev", "com.housegains.app", "dev", filtered),
        ("Release", "dev", "com.housegains.app.dev", "dev", development),
        ("Debug", "prod", "com.housegains.app", "prod", inputs),
    ]
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        srcroot = root / "apps/mobile/ios"
        resources = root / "build/resources"
        derived = root / "derived"
        resources.mkdir(parents=True)
        derived.mkdir()
        build_settings = {
            "SRCROOT": str(srcroot),
            "TARGET_BUILD_DIR": str(resources.parent),
            "UNLOCALIZED_RESOURCES_FOLDER_PATH": resources.name,
            "DERIVED_FILE_DIR": str(derived),
        }
        files = [
            srcroot / "HouseGains/Firebase/GoogleService-Info.dev.plist",
            srcroot / "HouseGains/Firebase/GoogleService-Info.prod.plist",
            srcroot / "HouseGains/Info.plist",
        ]
        files[0].parent.mkdir(parents=True)
        files[0].write_bytes(plistlib.dumps({"CLIENT_ID": dev_client, "REVERSED_CLIENT_ID": dev_callback}))
        files[1].write_bytes(plistlib.dumps({"CLIENT_ID": client, "REVERSED_CLIENT_ID": callback}))
        files[2].write_bytes(plistlib.dumps(inputs))
        helper = root / "scripts/prepare_ios_info_plist.py"
        helper.parent.mkdir()
        helper.write_bytes(Path(__file__).with_name(helper.name).read_bytes())
        files.append(helper)
        for configuration, override, bundle, selected, expected in configurations:
            config_output = resources / "GoogleService-Info.plist"
            info_output = derived / f"HouseGains-{bundle}-Info.plist"
            try:
                subprocess.run(
                    ["/bin/sh", "-c", phase_script],
                    env={
                        "PATH": os.environ.get("PATH", os.defpath),
                        **build_settings,
                        **{f"SCRIPT_INPUT_FILE_{i}": str(path) for i, path in enumerate(files)},
                        "SCRIPT_OUTPUT_FILE_0": str(config_output),
                        "SCRIPT_OUTPUT_FILE_1": str(info_output),
                        "CONFIGURATION": configuration,
                        "FIREBASE_ENV": override,
                        "PRODUCT_BUNDLE_IDENTIFIER": bundle,
                    },
                    cwd=srcroot,
                    capture_output=True,
                    check=True,
                    timeout=10,
                )
                actual = read_plist(info_output)
                copied = config_output.read_bytes()
                config_output.unlink()
                info_output.unlink()
            except (OSError, subprocess.SubprocessError, CheckError):
                raise CheckError("The Xcode Firebase phase failed with offline fixtures.") from None
            if actual != expected or copied != files[("dev", "prod").index(selected)].read_bytes():
                raise CheckError("The Xcode Firebase phase produced incorrect configuration or callback gating.")


def check(mobile_dir):
    native_dir = mobile_dir / "ios/HouseGains"
    prod = google_callback(read_plist(native_dir / "Firebase/GoogleService-Info.prod.plist"), "Production")
    dev = google_callback(read_plist(native_dir / "Firebase/GoogleService-Info.dev.plist"), "Development")
    prepare_info_plist(read_plist(native_dir / "Info.plist"), prod, dev, "prod", "com.housegains.app")
    check_build_phase(mobile_dir)

    for variant, label, expected, unexpected in (
        ("prod", "production", prod, dev),
        ("dev", "development", dev, prod),
    ):
        scheme = expo_ios_scheme(mobile_dir, variant)
        schemes = scheme if isinstance(scheme, list) else [scheme]
        if expected not in schemes or unexpected in schemes:
            raise CheckError(f"Expo {label} ios.scheme must include only its own Google Sign-In URL scheme.")


def main():
    try:
        check(MOBILE_DIR)
    except CheckError as error:
        print(error, file=sys.stderr)
        return 1
    print("iOS Google Sign-In URL scheme check passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
