"""Check production Android Google Sign-In configuration offline."""

import json
import os
from pathlib import Path
import subprocess
import sys


MOBILE_DIR = Path(__file__).resolve().parents[1] / "apps/mobile"
FIREBASE_PATH = "android/app/src/production/google-services.json"
PROJECT_ID = "housegains"
PROJECT_NUMBER = "1096770967095"
PACKAGE_NAME = "com.housegains.app"
EXPO_CONFIG = """
import configure from './app.config.ts';
console.log(JSON.stringify(configure({ config: {} }).extra?.googleAuth?.webClientId ?? ''));
"""


class CheckError(Exception):
    """A diagnostic safe to print in CI."""


def field(value, key):
    return value.get(key) if isinstance(value, dict) else None


def production_oauth_clients(path):
    try:
        config = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError, RecursionError):
        raise CheckError("Could not read production google-services.json.") from None

    project_info = field(config, "project_info")
    if field(project_info, "project_id") != PROJECT_ID:
        raise CheckError(f"Production google-services.json must use Firebase project {PROJECT_ID}.")

    if field(project_info, "project_number") != PROJECT_NUMBER:
        raise CheckError(f"Production google-services.json must use Firebase project number {PROJECT_NUMBER}.")

    clients = config.get("client")
    matches = [
        client for client in clients
        if field(field(field(client, "client_info"), "android_client_info"), "package_name")
        == PACKAGE_NAME
    ] if isinstance(clients, list) else []
    if len(matches) != 1:
        raise CheckError(f"Production google-services.json requires exactly one client for {PACKAGE_NAME}.")

    oauth_clients = matches[0].get("oauth_client")
    return oauth_clients if isinstance(oauth_clients, list) else []


def expo_web_client_id(mobile_dir):
    message = "Could not resolve the production Expo Google Sign-In webClientId with Bun."
    try:
        result = subprocess.run(
            ["bun", "-e", EXPO_CONFIG],
            cwd=mobile_dir,
            env={**os.environ, "APP_VARIANT": "prod"},
            capture_output=True,
            check=True,
            timeout=30,
        )
        client_id = json.loads(result.stdout)
    except (OSError, subprocess.SubprocessError, ValueError, RecursionError):
        raise CheckError(message) from None
    if not isinstance(client_id, str):
        raise CheckError(message)
    return client_id


def check(mobile_dir):
    web_ids = set()
    has_android = False
    for oauth_client in production_oauth_clients(mobile_dir / FIREBASE_PATH):
        client_id = field(oauth_client, "client_id")
        client_type = field(oauth_client, "client_type")
        if type(client_type) is not int or not isinstance(client_id, str) or not client_id.strip():
            continue
        if client_type == 3:
            web_ids.add(client_id)
        elif client_type == 1 and field(field(oauth_client, "android_info"), "package_name") == PACKAGE_NAME:
            has_android = True

    missing = []
    if not web_ids:
        missing.append("type-3 web OAuth client")
    if not has_android:
        missing.append("type-1 Android OAuth client")
    errors = []
    if missing:
        errors.append(f"Production google-services.json for {PACKAGE_NAME} is missing {' and '.join(missing)}.")
    if web_ids:
        configured_web_id = expo_web_client_id(mobile_dir)
        if configured_web_id and configured_web_id not in web_ids:
            errors.append("Production Expo Google Sign-In webClientId does not match a Firebase type-3 web OAuth client.")
    if errors:
        raise CheckError(" ".join(errors))


def main():
    try:
        check(MOBILE_DIR)
    except CheckError as error:
        print(error, file=sys.stderr)
        return 1
    print("Production Android Google Sign-In check passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
