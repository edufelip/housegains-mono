"""Prepare the native iOS Info.plist for the selected Firebase environment."""

from pathlib import Path
import plistlib
import re
import sys
from xml.parsers.expat import ExpatError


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


def google_callback(firebase, variant):
    for field in ("CLIENT_ID", "REVERSED_CLIENT_ID"):
        value = firebase.get(field)
        if not isinstance(value, str) or not value.strip():
            raise CheckError(f"{variant} Firebase plist requires a nonempty {field}.")
    client_id = firebase["CLIENT_ID"]
    callback = firebase["REVERSED_CLIENT_ID"]
    if (
        not re.fullmatch(r"[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+", client_id)
        or callback != ".".join(reversed(client_id.split(".")))
    ):
        raise CheckError(f"{variant} Firebase REVERSED_CLIENT_ID does not reverse CLIENT_ID.")
    return callback


def prepare_info_plist(info, callback, dev_callback, firebase_env, bundle_id):
    if callback == dev_callback:
        raise CheckError("Production and development Google Sign-In callbacks must differ.")

    url_types = info.get("CFBundleURLTypes")
    if not isinstance(url_types, list):
        raise CheckError("Native Info.plist requires a CFBundleURLTypes array.")

    matches = []
    for index, url_type in enumerate(url_types):
        schemes = url_type.get("CFBundleURLSchemes") if isinstance(url_type, dict) else None
        if not isinstance(schemes, list) or any(not isinstance(scheme, str) for scheme in schemes):
            raise CheckError("Native Info.plist contains an invalid URL scheme list.")
        if dev_callback in schemes:
            raise CheckError("Native Info.plist already contains the development callback.")
        matches.extend([index] * schemes.count(callback))

    if len(matches) != 1:
        raise CheckError("Native Info.plist must contain exactly one production callback.")
    if firebase_env == "prod" and bundle_id == "com.housegains.app":
        return info

    index = matches[0]
    updated_types = url_types.copy()
    url_type = updated_types[index]
    schemes = url_type["CFBundleURLSchemes"].copy()
    if firebase_env == "dev" and bundle_id == "com.housegains.app.dev":
        schemes[schemes.index(callback)] = dev_callback
    else:
        schemes.remove(callback)
    if schemes:
        updated_types[index] = {**url_type, "CFBundleURLSchemes": schemes}
    else:
        del updated_types[index]
    return {**info, "CFBundleURLTypes": updated_types}


def main(firebase_path, input_path, output_path, firebase_env, bundle_id):
    try:
        prod_path = Path(firebase_path)
        dev_path = prod_path.with_name("GoogleService-Info.dev.plist")
        callback = google_callback(read_plist(prod_path), "Production")
        dev_callback = google_callback(read_plist(dev_path), "Development")
        info = prepare_info_plist(
            read_plist(Path(input_path)), callback, dev_callback, firebase_env, bundle_id
        )
        Path(output_path).write_bytes(plistlib.dumps(info))
    except CheckError as error:
        print(error, file=sys.stderr)
        return 1
    except (OSError, TypeError, ValueError, OverflowError):
        print("Could not write the derived iOS Info.plist.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
