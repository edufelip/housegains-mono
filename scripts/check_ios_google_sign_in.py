"""Check the production Google Sign-In URL scheme without network access."""

import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys
from xml.parsers.expat import ExpatError


MOBILE_DIR = Path(__file__).resolve().parents[1] / "apps/mobile"
EXPO_CONFIG = """
import configure from './app.config.ts';
console.log(JSON.stringify(configure({ config: {} }).ios?.scheme ?? null));
"""


class CheckError(Exception):
    """A diagnostic safe to print in CI."""


def read_plist(path):
    try:
        with path.open("rb") as source:
            config = plistlib.load(source)
    except (OSError, ValueError, TypeError, OverflowError, ExpatError):
        raise CheckError(f"Could not read {path.name}.") from None
    if not isinstance(config, dict):
        raise CheckError(f"Expected a dictionary in {path.name}.")
    return config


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


def check(mobile_dir):
    native_dir = mobile_dir / "ios/HouseGains"
    firebase = read_plist(native_dir / "Firebase/GoogleService-Info.prod.plist")
    for field in ("CLIENT_ID", "REVERSED_CLIENT_ID"):
        value = firebase.get(field)
        if not isinstance(value, str) or not value.strip():
            raise CheckError(f"Production Firebase plist requires a nonempty {field}.")

    client_id = firebase["CLIENT_ID"]
    reversed_id = firebase["REVERSED_CLIENT_ID"]
    if (
        not re.fullmatch(r"[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+", client_id)
        or reversed_id != ".".join(reversed(client_id.split(".")))
    ):
        raise CheckError("Production Firebase REVERSED_CLIENT_ID does not reverse CLIENT_ID.")

    url_types = read_plist(native_dir / "Info.plist").get("CFBundleURLTypes")
    if not isinstance(url_types, list) or len(url_types) < 2:
        raise CheckError("Native Info.plist requires Google Sign-In at URL type index 1.")
    google_type = url_types[1]
    if not isinstance(google_type, dict) or google_type.get("CFBundleURLName") != "Google Sign-In":
        raise CheckError("Native Info.plist requires Google Sign-In at URL type index 1.")
    if google_type.get("CFBundleURLSchemes") != [reversed_id]:
        raise CheckError("Native Info.plist Google Sign-In URL type must contain only the production callback.")
    if any(
        isinstance(url_type, dict)
        and isinstance(url_type.get("CFBundleURLSchemes"), list)
        and reversed_id in url_type["CFBundleURLSchemes"]
        for index, url_type in enumerate(url_types)
        if index != 1
    ):
        raise CheckError("Native Info.plist repeats the production callback in another URL type.")

    for variant in ("prod", "dev"):
        scheme = expo_ios_scheme(mobile_dir, variant)
        matches = reversed_id in scheme if isinstance(scheme, list) else scheme == reversed_id
        if variant == "prod" and not matches:
            raise CheckError("Expo production ios.scheme is missing the production Google Sign-In URL scheme.")
        if variant == "dev" and matches:
            raise CheckError("Expo development ios.scheme includes the production Google Sign-In URL scheme.")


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
