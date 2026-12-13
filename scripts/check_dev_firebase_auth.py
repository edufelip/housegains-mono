"""Check Firebase Auth initialization for the iOS dev Firebase app."""

import argparse
import http.client
import json
import plistlib
import sys
from contextlib import closing
from pathlib import Path
from xml.parsers.expat import ExpatError


def check(plist_path):
    try:
        with plist_path.open("rb") as plist_file:
            config = plistlib.load(plist_file)
    except (OSError, ValueError, ExpatError):
        return "Could not read the iOS dev Firebase plist."

    if not isinstance(config, dict):
        return "Invalid iOS dev Firebase plist."
    if config.get("PROJECT_ID") != "housegains-prod" or config.get("GCM_SENDER_ID") != "911919552410":
        return "The Firebase plist must target project housegains-prod (911919552410)."
    if config.get("BUNDLE_ID") != "com.housegains.app.dev":
        return "The Firebase plist must target bundle com.housegains.app.dev."
    if config.get("GOOGLE_APP_ID") != "1:911919552410:ios:4de0babcf1b3b93a2f4c23":
        return "The Firebase plist must target the registered iOS dev Firebase app."
    api_key = config.get("API_KEY")
    if not isinstance(api_key, str) or not api_key or not api_key.isascii() or not all(
        char.isalnum() or char in "-_" for char in api_key
    ):
        return "The iOS dev Firebase plist has a missing or invalid API_KEY."

    headers = {"X-Goog-Api-Key": api_key, "X-Ios-Bundle-Identifier": config["BUNDLE_ID"]}
    try:
        with closing(http.client.HTTPSConnection("identitytoolkit.googleapis.com", timeout=15)) as connection:
            connection.request("GET", "/v1/projects", headers=headers)
            with connection.getresponse() as response:
                status = response.status
                if status not in (200, 400):
                    return f"Firebase Auth readiness request failed (HTTP {status})."
                body = response.read()
    except (OSError, http.client.HTTPException):
        return "Firebase Auth readiness request failed."

    try:
        payload = json.loads(body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        payload = None

    if status == 400:
        details = payload.get("error") if isinstance(payload, dict) else None
        if isinstance(details, dict) and details.get("message") == "CONFIGURATION_NOT_FOUND":
            return (
                f"Firebase Auth configuration is missing in the plist's current project, {config['PROJECT_ID']}. "
                f"Verify that {config['BUNDLE_ID']} is registered as an iOS app in the intended Firebase project "
                "and that the plist comes from that registration."
            )
        return "Firebase Auth readiness request failed (HTTP 400)."

    if isinstance(payload, dict) and payload.get("projectId") in ("housegains-prod", "911919552410"):
        return None
    return "Firebase Auth returned an unexpected response."


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plist", type=Path)
    error = check(parser.parse_args().plist)
    if error:
        print(error, file=sys.stderr)
        return 1
    print("Firebase Auth is initialized in housegains-prod. Provider enablement is outside this check.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
