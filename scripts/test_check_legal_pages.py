from contextlib import ExitStack, redirect_stderr, redirect_stdout
from http.client import HTTPSConnection
from io import StringIO
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, call, patch

import check_legal_pages as checker


class LegalPagesTest(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        self.stderr = StringIO()
        stack.enter_context(redirect_stdout(StringIO()))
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
