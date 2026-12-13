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


def production_callback(firebase):
    for field in ("CLIENT_ID", "REVERSED_CLIENT_ID"):
        value = firebase.get(field)
        if not isinstance(value, str) or not value.strip():
            raise CheckError(f"Production Firebase plist requires a nonempty {field}.")
    client_id = firebase["CLIENT_ID"]
    callback = firebase["REVERSED_CLIENT_ID"]
    if (
        not re.fullmatch(r"[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+", client_id)
        or callback != ".".join(reversed(client_id.split(".")))
    ):
        raise CheckError("Production Firebase REVERSED_CLIENT_ID does not reverse CLIENT_ID.")
    return callback


def prepare_info_plist(info, callback, firebase_env, bundle_id):
    url_types = info.get("CFBundleURLTypes")
    if not isinstance(url_types, list):
        raise CheckError("Native Info.plist requires a CFBundleURLTypes array.")

    matches = []
    for index, url_type in enumerate(url_types):
        schemes = url_type.get("CFBundleURLSchemes") if isinstance(url_type, dict) else None
        if not isinstance(schemes, list) or any(not isinstance(scheme, str) for scheme in schemes):
            raise CheckError("Native Info.plist contains an invalid URL scheme list.")
        matches.extend([index] * schemes.count(callback))

    if len(matches) != 1:
        raise CheckError("Native Info.plist must contain exactly one production callback.")
    if firebase_env == "prod" and bundle_id == "com.housegains.app":
        return info

    index = matches[0]
    updated_types = url_types.copy()
    url_type = updated_types[index]
    schemes = [scheme for scheme in url_type["CFBundleURLSchemes"] if scheme != callback]
    if schemes:
        updated_types[index] = {**url_type, "CFBundleURLSchemes": schemes}
    else:
        del updated_types[index]
    return {**info, "CFBundleURLTypes": updated_types}


def main(firebase_path, input_path, output_path, firebase_env, bundle_id):
    try:
        callback = production_callback(read_plist(Path(firebase_path)))
        info = prepare_info_plist(read_plist(Path(input_path)), callback, firebase_env, bundle_id)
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
