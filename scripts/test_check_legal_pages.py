from contextlib import ExitStack, redirect_stderr, redirect_stdout
from http.client import HTTPSConnection
from io import StringIO
import json
import os
from pathlib import Path
import re
from subprocess import CompletedProcess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, call, patch

import check_legal_pages as checker

READ_TEXT = Path.read_text
PROD_APP_STORE_URL = "https://apps.apple.com/app/id6835092605"
PROD_SHA256_FINGERPRINTS = [
    "C9:4B:24:88:73:97:8F:A4:A4:7B:C0:A9:72:86:0B:92:61:9E:4C:D8:8B:C3:9C:C9:E3:9D:C1:8F:B9:37:9D:D9",
    "AE:38:0B:AB:61:74:83:EB:15:7A:B0:08:DA:EB:D3:FA:FA:25:AA:78:8A:D5:ED:71:F8:17:C4:BE:00:34:F8:F3",
    "D2:BC:9F:E5:59:EE:9A:B7:85:03:66:C3:52:77:94:5A:FB:ED:E4:03:3A:34:EB:D5:A1:33:E9:5A:94:50:C2:2F",
]


class LegalPagesTest(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        self.stderr = StringIO()
        self.stdout = StringIO()
        stack.enter_context(redirect_stdout(self.stdout))
        stack.enter_context(redirect_stderr(self.stderr))
        stack.enter_context(patch.dict(os.environ, {}, clear=True))
        self.https = stack.enter_context(patch.object(checker, "HTTPSConnection", spec=HTTPSConnection))
        self.connection = self.https.return_value
        self.pages = {
            route: (checker.PUBLIC_DIR / route.strip("/") / "index.html").read_bytes()
            for route in checker.PAGES
        }

    def test_local(self):
        os.environ["LEGAL_PAGES_BASE_URL"] = "http://invalid.example"
        self.assertEqual(checker.main(["--local"]), 0)
        self.https.assert_not_called()

    def test_offline_modes_accept_exact_production_fingerprints(self):
        os.environ["LEGAL_PAGES_BASE_URL"] = "http://invalid.example"
        path = checker.PUBLIC_DIR / ".well-known/assetlinks.json"
        targets = [statement["target"] for statement in json.loads(path.read_text())]
        production = next(target for target in targets if target["package_name"] == checker.PROD_PACKAGE)
        self.assertEqual(production["sha256_cert_fingerprints"], PROD_SHA256_FINGERPRINTS)
        with patch.object(checker.subprocess, "run") as run:
            for mode in ("--local", "--strict-release"):
                with self.subTest(mode=mode):
                    self.stdout.seek(0)
                    self.stdout.truncate()
                    self.assertEqual(checker.main([mode]), 0)
                    self.assertIn("assetlinks.json: OK", self.stdout.getvalue())
            run.assert_not_called()
        self.assertEqual(self.stderr.getvalue(), "")
        self.https.assert_not_called()

    def test_offline_modes_reject_invalid_production_fingerprints(self):
        path = checker.PUBLIC_DIR / ".well-known/assetlinks.json"
        first, second, third = PROD_SHA256_FINGERPRINTS
        wrong = ":".join(["00"] * 32)
        cases = (
            ("missing", None),
            ("malformed list", first),
            ("malformed fingerprint", [first, second, "invalid"]),
            ("empty", []),
            ("partial", [first, second]),
            ("duplicate", [first, second, second]),
            ("reordered", [second, first, third]),
            ("extra", [first, second, third, wrong]),
            ("wrong", [first, second, wrong]),
            ("lowercase", [first.lower(), second, third]),
            ("DEV", [first, second, checker.DEV_SHA]),
            ("placeholder", ["REPLACE_WITH_PLAY_APP_SIGNING_SHA256"]),
        )
        for defect, fingerprints in cases:
            statements = json.loads(path.read_text())
            production = next(
                statement["target"] for statement in statements
                if statement["target"]["package_name"] == checker.PROD_PACKAGE
            )
            if fingerprints is None:
                del production["sha256_cert_fingerprints"]
                diagnostic = "sha256_cert_fingerprints"
            else:
                production["sha256_cert_fingerprints"] = fingerprints
                diagnostic = "expected the exact ordered production SHA-256 fingerprints"

            def mutate(file, *args, **kwargs):
                if file == path:
                    return json.dumps(statements)
                return READ_TEXT(file, *args, **kwargs)

            for mode in ("--local", "--strict-release"):
                with self.subTest(defect=defect, mode=mode), patch.object(Path, "read_text", mutate):
                    self.stderr.seek(0)
                    self.stderr.truncate()
                    self.assertEqual(checker.main([mode]), 1)
                    self.assertIn("assetlinks.json:", self.stderr.getvalue())
                    self.assertIn(diagnostic, self.stderr.getvalue())
        self.https.assert_not_called()

    def test_checked_in_home_and_invite_badges_in_all_locales(self):
        for prefix in checker.LOCALE_PREFIXES:
            for suffix, count in (("/", 2), ("/j/", 1)):
                route = prefix + suffix
                with self.subTest(route=route):
                    page = checker.LegalPage()
                    path = checker.PUBLIC_DIR / route.strip("/") / "index.html"
                    page.feed(path.read_text(encoding="utf-8"))
                    page.close()
                    self.assertEqual(
                        [href for href in page.store_links if href != checker.PLAY_STORE_LINK],
                        [PROD_APP_STORE_URL] * count,
                    )

    def test_offline_modes_reject_bad_apple_badge_counts_and_home_destinations(self):
        cases = (
            ("/", "single missing", "", 1),
            ("/", "single corrupt", '<a class="badge" href="/broken">App Store</a>', 1),
            ("/", "single duplicate", None, 1),
            ("/", "both wrong numeric IDs", "https://apps.apple.com/app/id9999999999", 2),
            ("/", "both placeholders", "https://apps.apple.com/app/idTODO", 2),
            ("/j/", "missing invite badge", "", 1),
            ("/j/", "duplicate invite badge", None, 1),
        )
        apple_anchor = re.compile(rf'<a class="badge" href="{re.escape(PROD_APP_STORE_URL)}">[^<]+</a>')
        for route, defect, replacement, limit in cases:
            target = checker.PUBLIC_DIR / route.strip("/") / "index.html"

            def change_badge(match):
                if replacement is None:
                    return match[0] * 2
                if replacement.startswith("https://"):
                    return match[0].replace(PROD_APP_STORE_URL, replacement)
                return replacement

            def mutate(path, *args, **kwargs):
                content = READ_TEXT(path, *args, **kwargs)
                if path == target:
                    content, changed = apple_anchor.subn(change_badge, content, count=limit)
                    self.assertEqual(changed, limit)
                return content

            for mode in ("--local", "--strict-release"):
                with self.subTest(route=route, defect=defect, mode=mode), patch.object(
                    Path, "read_text", mutate
                ):
                    self.stderr.seek(0)
                    self.stderr.truncate()
                    self.assertEqual(checker.main([mode]), 1)
                    expected_count = 2 if route == "/" else 1
                    self.assertEqual(self.stderr.getvalue().splitlines(), [
                        f"{route}: expected the exact production App Store link {PROD_APP_STORE_URL} "
                        f"exactly {expected_count} time(s) and no unrelated store links"
                    ])
        self.https.assert_not_called()

    def test_all_invites_reject_the_same_incorrect_app_store_link(self):
        invite_dirs = {checker.PUBLIC_DIR / prefix.strip("/") / "j" for prefix in checker.LOCALE_PREFIXES}
        for bad_url in (
            "https://apps.apple.com/app/id9999999999",
            "https://apps.apple.com/app/idTODO",
            PROD_APP_STORE_URL + "?pt=1",
            PROD_APP_STORE_URL + "#details",
        ):
            def mutate(path, *args, **kwargs):
                content = READ_TEXT(path, *args, **kwargs)
                if path.name == "index.html" and path.parent in invite_dirs:
                    return content.replace(PROD_APP_STORE_URL, bad_url)
                return content

            for mode in ("--local", "--strict-release"):
                with self.subTest(url=bad_url, mode=mode), patch.object(Path, "read_text", mutate):
                    self.stderr.seek(0)
                    self.stderr.truncate()
                    self.assertEqual(checker.main([mode]), 1)
                    for prefix in checker.LOCALE_PREFIXES:
                        self.assertIn(f"{prefix}/j/: expected the exact production App Store link",
                                      self.stderr.getvalue())
        self.https.assert_not_called()

    def test_structural_and_strict_modes_reject_unexpected_file_changes(self):
        cases = (
            (checker.PUBLIC_DIR / "es-ES/support/index.html",
             f'<a href="mailto:{checker.SUPPORT_EMAIL}">{checker.SUPPORT_EMAIL}</a>. Leemos',
             f"{checker.SUPPORT_EMAIL}. Leemos", "/es-ES/support/: expected support contact"),
            (checker.PUBLIC_DIR / "de-DE/delete-account/index.html",
             "„Mein Konto löschen“", "„Anderer Betreff“",
             "/de-DE/delete-account/: expected deletion email subject"),
            (checker.PUBLIC_DIR / "fr-FR/delete-account/index.html",
             "subject=Supprimer%20mon%20compte", "subject=Other",
             "/fr-FR/delete-account/: expected deletion email subject"),
            (checker.PUBLIC_DIR / "it-IT/j/index.html", "(?:j|join)", "(?:j)",
             "/it-IT/j/: expected invite code extraction for /join/"),
            (checker.PUBLIC_DIR / "de-DE/j/index.html", 'href="/pt-BR/j/"', 'href="/pt-BR/"',
             "/de-DE/j/: expected local invite language links"),
            (checker.PUBLIC_DIR / "j/index.html", 'link.getAttribute("href") + code',
             'link.getAttribute("href")', "/j/: expected invite language links to preserve the code"),
            (checker.PUBLIC_DIR / "pt-BR/index.html", f'id={checker.PROD_PACKAGE}"',
             f'id={checker.DEV_PACKAGE}"', "/pt-BR/: expected the production Google Play link"),
            (checker.PUBLIC_DIR / "index.html", PROD_APP_STORE_URL,
             "https://example.com/app/id6835092605", "/: expected the exact production App Store link"),
            (checker.PUBLIC_DIR / "es-ES/j/index.html", PROD_APP_STORE_URL, "https://apps.apple.com/app/idINVALID",
             "/es-ES/j/: expected the exact production App Store link"),
            (checker.FIREBASE_CONFIG, '"/join/**"', '"/other/**"',
             "firebase.json: expected /j/** and /join/**"),
            (checker.FIREBASE_CONFIG, '"/pt-BR/j/**"', '"/pt-BR/other/**"',
             "firebase.json: expected /pt-BR/j/** to rewrite to /pt-BR/j/index.html"),
            (checker.FIREBASE_CONFIG, '"/fr-FR/join/**"', '"/fr-FR/other/**"',
             "firebase.json: expected /fr-FR/join/** to rewrite to /fr-FR/j/index.html"),
            (checker.PUBLIC_DIR / ".well-known/apple-app-site-association",
             f"{checker.APPLE_TEAM}.{checker.PROD_PACKAGE}\"", "WRONG.com.housegains.app\"",
             "apple-app-site-association: expected Apple team"),
            (checker.PUBLIC_DIR / ".well-known/apple-app-site-association",
             '"/join/*"', '"/other/*"', "apple-app-site-association: expected Apple association paths"),
            (checker.PUBLIC_DIR / ".well-known/assetlinks.json",
             checker.DEV_SHA, "REPLACE_WITH_PLAY_APP_SIGNING_SHA256",
             "assetlinks.json: expected the DEV signing fingerprint"),
        )
        for target, before, after, diagnostic in cases:
            def mutate(path, *args, **kwargs):
                content = READ_TEXT(path, *args, **kwargs)
                if path == target:
                    self.assertIn(before, content)
                    return content.replace(before, after)
                return content

            for mode in ("--local", "--strict-release"):
                with self.subTest(target=target.name, diagnostic=diagnostic, mode=mode), patch.object(
                    Path, "read_text", mutate
                ):
                    self.stderr.seek(0)
                    self.stderr.truncate()
                    self.assertEqual(checker.main([mode]), 1)
                    self.assertIn(diagnostic, self.stderr.getvalue())
        self.https.assert_not_called()

    def test_local_missing_and_wrong_pages(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            for route, body in self.pages.items():
                if route == "/terms/":
                    continue
                path = root / route.strip("/") / "index.html"
                path.parent.mkdir(parents=True)
                if route == "/delete-account/":
                    body = self.pages["/privacy/"]
                if route == "/pt-BR/delete-account/":
                    body = body.replace(b'lang="pt-BR"', b'lang="en-US"')
                path.write_bytes(body)
            with patch.object(checker, "PUBLIC_DIR", root):
                self.assertEqual(checker.main(["--local"]), 1)
        errors = self.stderr.getvalue()
        self.assertIn("/delete-account/: expected headings", errors)
        self.assertIn("/pt-BR/delete-account/: expected HTML language pt-BR", errors)
        self.assertIn("/terms/:", errors)
        self.https.assert_not_called()

    def test_http_default_and_preview(self):
        for host in ("housegains.web.app", "housegains--hg12-preview-abcdef.web.app"):
            with self.subTest(host=host):
                if host != "housegains.web.app":
                    os.environ["LEGAL_PAGES_BASE_URL"] = f"https://{host}/"
                self.https.reset_mock()
                response = self.connection.getresponse.return_value
                response.status = 200
                response.read.side_effect = self.pages.values()
                self.assertEqual(checker.main([]), 0)
                self.assertEqual(self.https.call_args_list, [call(host, timeout=10)] * 4)
                self.assertEqual(self.connection.request.call_args_list, [
                    call("GET", route) for route in checker.PAGES
                ])

    def test_http_failures(self):
        redirect, missing, wrong, incomplete = [
            Mock(status=status) for status in (302, 404, 200, 200)
        ]
        redirect.getheader.return_value = "https://other.example/"
        wrong.read.return_value = self.pages["/terms/"]
        incomplete.read.return_value = self.pages["/terms/"].replace(b"The service", b"Overview")
        self.connection.getresponse.side_effect = [redirect, missing, wrong, incomplete]

        self.assertEqual(checker.main([]), 1)
        self.assertEqual(self.connection.request.call_count, 4)
        redirect.read.assert_not_called()
        errors = self.stderr.getvalue()
        self.assertIn("/delete-account/: expected HTTP 200, got 302", errors)
        self.assertIn("/pt-BR/delete-account/: expected HTTP 200, got 404", errors)
        self.assertIn("/privacy/: expected headings", errors)
        self.assertIn("/terms/: expected headings", errors)

    def test_contact_on_additional_localized_page(self):
        original = Path.read_text

        def wrong_contact(path, *args, **kwargs):
            document = original(path, *args, **kwargs)
            if path == checker.PUBLIC_DIR / "it-IT/support/index.html":
                return document.replace(checker.SUPPORT_EMAIL, "wrong@example.com", 1)
            return document

        with patch.object(Path, "read_text", wrong_contact):
            self.assertEqual(checker.main(["--local"]), 1)
        self.assertIn("/it-IT/support/: expected contact links and labels", self.stderr.getvalue())
        self.https.assert_not_called()

    def test_http_rejects_retired_contact_and_wrong_link_label(self):
        pages = list(self.pages.values())
        expected = checker.SUPPORT_EMAIL.encode()
        pages[0] = pages[0].replace(expected, checker.RETIRED_SUPPORT_EMAIL.encode())
        pages[1] = pages[1].replace(b">" + expected, b">wrong@example.com", 1)
        response = self.connection.getresponse.return_value
        response.status = 200
        response.read.side_effect = pages
        self.assertEqual(checker.main([]), 1)
        errors = self.stderr.getvalue()
        self.assertIn("/delete-account/: found retired contact", errors)
        self.assertIn("/pt-BR/delete-account/: expected contact links and labels", errors)

    def test_optional_mx_lookup(self):
        domain = checker.SUPPORT_EMAIL.split("@")[1]
        for status, answer, expected in (
            ("NOERROR", f"{domain}. 60 IN MX 5 mx.example.com.", 0),
            ("NXDOMAIN", "", 1),
            ("NOERROR", f"{domain}. 60 IN MX 0 .", 1),
            ("NOERROR", "", 1),
        ):
            with self.subTest(status=status, answer=answer), patch.object(
                checker.subprocess, "run", autospec=True
            ) as dig:
                output = f";; ->>HEADER<<- opcode: QUERY, status: {status}, id: 1\n{answer}\n"
                dig.return_value = CompletedProcess([], 0, stdout=output)
                self.assertEqual(checker.main(["--local", "--check-mx"]), expected)
                dig.assert_called_once_with(
                    ["dig", "+noall", "+answer", "+comments", "+time=3", "+tries=1", domain, "MX"],
                    check=True, capture_output=True, text=True, timeout=5,
                )
        self.https.assert_not_called()

    def test_invalid_origins(self):
        for url in (
            "http://housegains.web.app",
            "https://housegains.web.app.other.example",
            "https://housegains.web.app@other.example",
            "https://housegains.web.app:443",
            "https://housegains.web.app/privacy/",
            "https://housegains.web.app?preview=1",
            "https://other--hg12-preview-abcdef.web.app",
        ):
            with self.subTest(url=url):
                os.environ["LEGAL_PAGES_BASE_URL"] = url
                with self.assertRaises(SystemExit) as error:
                    checker.main([])
                self.assertEqual(error.exception.code, 2)
        self.https.assert_not_called()


if __name__ == "__main__":
    unittest.main()
