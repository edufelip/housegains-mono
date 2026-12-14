"""Verify the HouseGains legal routes from local files or Firebase Hosting."""

import argparse
from html.parser import HTMLParser
from http.client import HTTPException, HTTPSConnection
import os
from pathlib import Path
import re
import sys


PUBLIC_DIR = Path(__file__).resolve().parents[1] / "apps/firebase/hosting/public"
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

    def handle_starttag(self, tag, attrs):
        if tag == "html":
            self.languages.append(dict(attrs).get("lang"))
        if tag in self.headings:
            self.heading = tag
            self.parts = []

    def handle_data(self, data):
        if self.heading is not None:
            self.parts.append(data)

    def handle_endtag(self, tag):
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


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", action="store_true", help="check checked-in HTML files")
    args = parser.parse_args(argv)
    host = None
    if not args.local:
        origin = os.environ.get("LEGAL_PAGES_BASE_URL", LIVE_URL)
        match = ALLOWED_ORIGIN.fullmatch(origin)
        if match is None:
            parser.error("LEGAL_PAGES_BASE_URL must be a HouseGains HTTPS Hosting origin")
        host = match[1]

    failed = False
    for route, (language, title, section) in PAGES.items():
        try:
            if args.local:
                content = (PUBLIC_DIR / route.strip("/") / "index.html").read_text(encoding="utf-8")
            else:
                content = fetch_page(host, route)
            page = LegalPage()
            page.feed(content)
            page.close()
            if page.languages != [language]:
                raise ValueError(f"expected HTML language {language}")
            if page.headings["h1"] != [title] or section not in page.headings["h2"]:
                raise ValueError(f"expected headings {title!r} and {section!r}")
        except (OSError, HTTPException, ValueError) as error:
            print(f"{route}: {error}", file=sys.stderr)
            failed = True
        else:
            print(f"{route}: OK")
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
