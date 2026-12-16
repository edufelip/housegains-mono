"""Verify the HouseGains legal routes from local files or Firebase Hosting."""

import argparse
from html.parser import HTMLParser
from http.client import HTTPException, HTTPSConnection
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import parse_qsl


PUBLIC_DIR = Path(__file__).resolve().parents[1] / "apps/firebase/hosting/public"
FIREBASE_CONFIG = PUBLIC_DIR.parents[1] / "firebase.json"
SUPPORT_EMAIL = "eduardofelipi@gmail.com"
RETIRED_SUPPORT_EMAIL = "support@housegains.app"
LOCALE_PREFIXES = ("", "/pt-BR", "/es-ES", "/fr-FR", "/de-DE", "/it-IT")
DELETION_SUBJECTS = {
    "en-US": "Delete my account",
    "pt-BR": "Excluir minha conta",
    "es-ES": "Eliminar mi cuenta",
    "fr-FR": "Supprimer mon compte",
    "de-DE": "Mein Konto löschen",
    "it-IT": "Elimina il mio account",
}
PUBLIC_ROUTES = ("/", "/j/", "/privacy/", "/terms/", "/support/", "/delete-account/")
LIVE_URL = "https://housegains.web.app"
ALLOWED_ORIGIN = re.compile(
    r"https://(housegains(?:--[a-z0-9][a-z0-9-]*-[a-z0-9]+)?\.web\.app)/?"
)
PAGES = {
    "/delete-account/": ("en-US", "Delete your HouseGains account", "Delete in the app"),
    "/pt-BR/delete-account/": ("pt-BR", "Exclua sua conta do HouseGains", "Excluir pelo app"),
    "/privacy/": ("en-US", "Privacy Policy", "Data we collect"),
    "/terms/": ("en-US", "Terms of Service", "The service"),
}
INVITE_PATHS = ("/j/", "/join/")
PROD_PACKAGE = "com.housegains.app"
DEV_PACKAGE = "com.housegains.app.dev"
APPLE_TEAM = "L4N9Z3Z82V"
PENDING_PLAY_SHA = "REPLACE_WITH_PLAY_APP_SIGNING_SHA256"
DEV_SHA = "FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C"
ANDROID_RELATION = ["delegate_permission/common.handle_all_urls"]
PENDING_APP_STORE_ID = "idTODO"
APP_STORE_LINK = re.compile(r"https://apps\.apple\.com/app/(id(?:[1-9][0-9]*|TODO))")
PLAY_STORE_LINK = f"https://play.google.com/store/apps/details?id={PROD_PACKAGE}"


class LegalPage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.languages = []
        self.headings = {"h1": [], "h2": []}
        self.heading = None
        self.parts = []
        self.mailto_links = []
        self.mailto_address = None
        self.mailto_parts = []
        self.in_main = False
        self.in_script = False
        self.main_mailto_links = []
        self.main_text = []
        self.script = []
        self.links = []
        self.store_links = []
        self.ids = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "main":
            self.in_main = True
        if tag == "script":
            self.in_script = True
        if "id" in attrs:
            self.ids.append(attrs["id"])
        if tag == "html":
            self.languages.append(attrs.get("lang"))
        if tag == "a":
            href = attrs.get("href") or ""
            self.links.append((attrs.get("id"), href))
            if "badge" in (attrs.get("class") or "").split() or any(
                host in href.lower() for host in ("apps.apple.com", "play.google.com")
            ):
                self.store_links.append(href)
            if href.lower().startswith("mailto:"):
                self.mailto_address = href[7:]
                self.mailto_parts = []
        if tag in self.headings:
            self.heading = tag
            self.parts = []

    def handle_data(self, data):
        if self.in_script:
            self.script.append(data)
        elif self.in_main:
            self.main_text.append(data)
        if self.mailto_address is not None:
            self.mailto_parts.append(data)
        if self.heading is not None:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag == "main":
            self.in_main = False
        if tag == "script":
            self.in_script = False
        if tag == "a" and self.mailto_address is not None:
            link = (self.mailto_address, "".join(self.mailto_parts).strip())
            self.mailto_links.append(link)
            if self.in_main:
                self.main_mailto_links.append(link)
            self.mailto_address = None
        if tag == self.heading:
            self.headings[tag].append(" ".join("".join(self.parts).split()))
            self.heading = None


def fetch_page(host, route):
    connection = HTTPSConnection(host, timeout=10)
    try:
        connection.request("GET", route)
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError(f"expected HTTP 200, got {response.status}")
        return response.read().decode("utf-8")
    finally:
        connection.close()


def check_support_contact(page, content):
    if RETIRED_SUPPORT_EMAIL in content.lower():
        raise ValueError(f"found retired contact {RETIRED_SUPPORT_EMAIL}")
    if not page.mailto_links or any(
        href.partition("?")[0] != SUPPORT_EMAIL or label != SUPPORT_EMAIL
        for href, label in page.mailto_links
    ):
        raise ValueError(f"expected contact links and labels for {SUPPORT_EMAIL}")


def check_local_page(page, route, language):
    if page.languages != [language]:
        raise ValueError(f"expected HTML language {language}")
    if route.endswith("/support/"):
        if page.main_mailto_links != [(SUPPORT_EMAIL, SUPPORT_EMAIL)]:
            raise ValueError(f"expected support contact links and labels for {SUPPORT_EMAIL} in main content")
    if route.endswith("/delete-account/"):
        subject = DELETION_SUBJECTS[language]
        if len(page.main_mailto_links) != 1:
            raise ValueError("expected one deletion email link in main content")
        href, _ = page.main_mailto_links[0]
        query = parse_qsl(href.partition("?")[2], keep_blank_values=True, strict_parsing=True)
        if query != [("subject", subject)] or subject not in " ".join("".join(page.main_text).split()):
            raise ValueError(f"expected deletion email subject {subject!r} in link and visible text")
    if route.endswith("/j/"):
        check_invite_page(page)


def check_invite_page(page):
    required_ids = ("code-box", "code", "copy", "copy-status", "open-app", "invalid")
    if any(page.ids.count(element) != 1 for element in required_ids):
        raise ValueError("expected invite code, copy, open app and invalid-link controls")
    if ("open-app", "housegains://") not in page.links:
        raise ValueError("expected the HouseGains app link")
    script = "".join(page.script)
    path_pattern = re.search(r"location\.pathname\.match\(/(.+)/\)", script)
    code_pattern = re.search(r"if \(/(.+)/\.test\(code\)\)", script)
    if not path_pattern or not code_pattern:
        raise ValueError("expected invite URL and code parsing")
    for path in INVITE_PATHS:
        match = re.search(path_pattern[1], path + "ABCD23")
        if not match or match.groups() != ("ABCD23",):
            raise ValueError(f"expected invite code extraction for {path}")
    if not re.fullmatch(code_pattern[1], "ABCD23") or any(
        re.fullmatch(code_pattern[1], code) for code in ("ABCD01", "ABCDE", "ABCDE23", "ABCDIO")
    ):
        raise ValueError("expected six-character invite code validation")
    if not all(fragment in script for fragment in (
        'decodeURIComponent(m[1]).trim().toUpperCase()',
        'getElementById("code").textContent = code',
        'getElementById("open-app").setAttribute("href", "housegains://join/" + code)',
        'getElementById("code-box").hidden = false',
        'getElementById("invalid").hidden = false',
    )):
        raise ValueError("expected invite normalization, deep link and invalid-link fallback")


def check_store_links(page):
    if PLAY_STORE_LINK not in page.store_links:
        raise ValueError("expected the production Google Play link")
    apple_links = set(page.store_links) - {PLAY_STORE_LINK}
    if len(apple_links) != 1 or not (match := APP_STORE_LINK.fullmatch(next(iter(apple_links)))):
        raise ValueError("expected one distinct valid App Store link and no unrelated store links")
    return match[1]


def check_hosting(config):
    sites = [entry for entry in config["hosting"] if entry["target"] == "site"]
    if len(sites) != 1 or sites[0]["public"] != "hosting/public":
        raise ValueError("expected one public Hosting site target")
    site = sites[0]
    rewrites = [{"source": path + "**", "destination": "/j/index.html"} for path in INVITE_PATHS]
    if site["rewrites"][:len(rewrites)] != rewrites:
        raise ValueError("expected /j/** and /join/** to rewrite to /j/index.html")
    if {
        "source": "/.well-known/apple-app-site-association",
        "headers": [{"key": "Content-Type", "value": "application/json"}],
    } not in site["headers"]:
        raise ValueError("expected application/json for the Apple association")


def check_apple_association(document):
    details = document["applinks"]["details"]
    if len(details) != 1 or sorted(details[0]["appIDs"]) != sorted(
        f"{APPLE_TEAM}.{package}" for package in (PROD_PACKAGE, DEV_PACKAGE)
    ):
        raise ValueError("expected Apple team and both production and DEV app IDs")
    paths = [{key: value for key, value in rule.items() if key != "comment"}
             for rule in details[0]["components"]]
    if len(paths) != len(INVITE_PATHS) or any({"/": path + "*"} not in paths for path in INVITE_PATHS):
        raise ValueError("expected Apple association paths /j/* and /join/*")


def check_android_association(document, strict):
    fingerprints = {}
    for statement in document:
        target = statement["target"]
        package = target["package_name"]
        if statement["relation"] != ANDROID_RELATION or target["namespace"] != "android_app":
            raise ValueError(f"unexpected Android relation or namespace for {package}")
        if package in fingerprints:
            raise ValueError(f"duplicate Android association for {package}")
        fingerprints[package] = target["sha256_cert_fingerprints"]
    if set(fingerprints) != {PROD_PACKAGE, DEV_PACKAGE}:
        raise ValueError("expected both production and DEV Android packages")
    if fingerprints[DEV_PACKAGE] != [DEV_SHA]:
        raise ValueError(f"expected the DEV signing fingerprint for {DEV_PACKAGE}")
    prod = fingerprints[PROD_PACKAGE]
    if prod == [PENDING_PLAY_SHA]:
        message = f"{PROD_PACKAGE} Play App Signing SHA-256 pending ({PENDING_PLAY_SHA})"
        if strict:
            raise ValueError(message)
        return message
    if not isinstance(prod, list) or not prod or any(
        not isinstance(sha, str) or not re.fullmatch(r"(?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}", sha)
        or sha.upper() == DEV_SHA for sha in prod
    ):
        raise ValueError(f"expected production SHA-256 fingerprint distinct from DEV for {PROD_PACKAGE}")
    return None


def check_support_mx():
    domain = SUPPORT_EMAIL.rsplit("@", 1)[1]
    output = subprocess.run(
        ["dig", "+noall", "+answer", "+comments", "+time=3", "+tries=1", domain, "MX"],
        check=True, capture_output=True, text=True, timeout=5,
    ).stdout
    status = re.search(r"\bstatus: ([A-Z]+),", output)
    if not status or status[1] != "NOERROR":
        raise ValueError(f"MX query returned {status[1] if status else 'no DNS status'}")
    exchanges = re.findall(
        rf"^{re.escape(domain)}\.\s+\d+\s+IN\s+MX\s+\d+\s+(\S+)",
        output, re.MULTILINE | re.IGNORECASE,
    )
    if not exchanges or "." in exchanges:
        raise ValueError("contact domain has no usable MX records")
    return domain


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--local", action="store_true", help="check local pages and association structure")
    mode.add_argument("--strict-release", action="store_true",
                      help="check local files and require a production Play signing fingerprint")
    parser.add_argument("--check-mx", action="store_true", help="also query DNS for the contact domain")
    args = parser.parse_args(argv)
    local = args.local or args.strict_release
    if args.strict_release and args.check_mx:
        parser.error("--strict-release is offline and cannot be combined with --check-mx")
    host = None
    if not local:
        origin = os.environ.get("LEGAL_PAGES_BASE_URL", LIVE_URL)
        match = ALLOWED_ORIGIN.fullmatch(origin)
        if match is None:
            parser.error("LEGAL_PAGES_BASE_URL must be a HouseGains HTTPS Hosting origin")
        host = match[1]

    failed = False
    app_store_ids = {}
    routes = list(PAGES)
    if local:
        routes.extend(
            prefix + route for prefix in LOCALE_PREFIXES for route in PUBLIC_ROUTES
            if prefix + route not in PAGES
        )
    for route in routes:
        try:
            if local:
                content = (PUBLIC_DIR / route.strip("/") / "index.html").read_text(encoding="utf-8")
            else:
                content = fetch_page(host, route)
            page = LegalPage()
            page.feed(content)
            page.close()
            if route in PAGES:
                language, title, section = PAGES[route]
                if page.languages != [language]:
                    raise ValueError(f"expected HTML language {language}")
                if page.headings["h1"] != [title] or section not in page.headings["h2"]:
                    raise ValueError(f"expected headings {title!r} and {section!r}")
            check_support_contact(page, content)
            if local:
                prefix = route.strip("/").split("/", 1)[0]
                check_local_page(page, route, prefix if f"/{prefix}" in LOCALE_PREFIXES else "en-US")
                if route.endswith("/j/") or route.rstrip("/") in LOCALE_PREFIXES:
                    app_store_ids[route] = check_store_links(page)
        except (OSError, HTTPException, ValueError, re.error) as error:
            print(f"{route}: {error}", file=sys.stderr)
            failed = True
        else:
            print(f"{route}: OK")
    if local:
        pending_routes = [route for route, app_id in app_store_ids.items() if app_id == PENDING_APP_STORE_ID]
        numeric_ids = set(app_store_ids.values()) - {PENDING_APP_STORE_ID}
        if pending_routes:
            message = f"App Store links: {PENDING_APP_STORE_ID} pending on {', '.join(pending_routes)}"
            if args.strict_release:
                print(message, file=sys.stderr)
                failed = True
            else:
                print(f"PENDING — {message}")
        if len(numeric_ids) > 1:
            print("App Store links: expected one consistent production App Store ID", file=sys.stderr)
            failed = True
        for path, check in (
            (FIREBASE_CONFIG, check_hosting),
            (PUBLIC_DIR / ".well-known/apple-app-site-association", check_apple_association),
            (PUBLIC_DIR / ".well-known/assetlinks.json",
             lambda document: check_android_association(document, args.strict_release)),
        ):
            try:
                pending = check(json.loads(path.read_text(encoding="utf-8")))
            except (OSError, KeyError, TypeError, ValueError, AttributeError) as error:
                print(f"{path.name}: {error}", file=sys.stderr)
                failed = True
            else:
                print(f"{path.name}: {'PENDING — ' + pending if pending else 'OK'}")
    if args.check_mx:
        try:
            domain = check_support_mx()
        except (OSError, subprocess.SubprocessError, ValueError) as error:
            print(f"Contact MX: {error}", file=sys.stderr)
            failed = True
        else:
            print(f"Contact MX: {domain} OK")
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
