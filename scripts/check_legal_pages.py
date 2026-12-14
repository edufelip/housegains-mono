"""Verify the HouseGains legal routes from local files or Firebase Hosting."""

import argparse
from html.parser import HTMLParser
from http.client import HTTPException, HTTPSConnection
import os
from pathlib import Path
import re
import subprocess
import sys


PUBLIC_DIR = Path(__file__).resolve().parents[1] / "apps/firebase/hosting/public"
SUPPORT_EMAIL = "eduardofelipi@gmail.com"
RETIRED_SUPPORT_EMAIL = "support@housegains.app"
LOCALE_PREFIXES = ("", "/pt-BR", "/es-ES", "/fr-FR", "/de-DE", "/it-IT")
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

    def handle_starttag(self, tag, attrs):
        if tag == "html":
            self.languages.append(dict(attrs).get("lang"))
        if tag == "a":
            href = dict(attrs).get("href") or ""
            if href.startswith("mailto:"):
                self.mailto_address = href.removeprefix("mailto:").split("?", 1)[0]
                self.mailto_parts = []
        if tag in self.headings:
            self.heading = tag
            self.parts = []

    def handle_data(self, data):
        if self.mailto_address is not None:
            self.mailto_parts.append(data)
        if self.heading is not None:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self.mailto_address is not None:
            self.mailto_links.append((self.mailto_address, "".join(self.mailto_parts).strip()))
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
        address != SUPPORT_EMAIL or label != SUPPORT_EMAIL for address, label in page.mailto_links
    ):
        raise ValueError(f"expected contact links and labels for {SUPPORT_EMAIL}")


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
    parser.add_argument("--local", action="store_true", help="check checked-in HTML files")
    parser.add_argument("--check-mx", action="store_true", help="also query DNS for the contact domain")
    args = parser.parse_args(argv)
    host = None
    if not args.local:
        origin = os.environ.get("LEGAL_PAGES_BASE_URL", LIVE_URL)
        match = ALLOWED_ORIGIN.fullmatch(origin)
        if match is None:
            parser.error("LEGAL_PAGES_BASE_URL must be a HouseGains HTTPS Hosting origin")
        host = match[1]

    failed = False
    routes = list(PAGES)
    if args.local:
        routes.extend(
            prefix + route for prefix in LOCALE_PREFIXES for route in PUBLIC_ROUTES
            if prefix + route not in PAGES
        )
    for route in routes:
        try:
            if args.local:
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
        except (OSError, HTTPException, ValueError) as error:
            print(f"{route}: {error}", file=sys.stderr)
            failed = True
        else:
            print(f"{route}: OK")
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
