import io
import plistlib
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from check_dev_firebase_auth import check


class FirebaseAuthCheckTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.plist = Path(directory.name) / "dev.plist"
        self.config = {
            "PROJECT_ID": "housegains-prod",
            "GCM_SENDER_ID": "911919552410",
            "BUNDLE_ID": "com.housegains.app.dev",
            "GOOGLE_APP_ID": "1:911919552410:ios:4de0babcf1b3b93a2f4c23",
            "API_KEY": "mock-key",
        }
        connection = patch("check_dev_firebase_auth.http.client.HTTPSConnection")
        self.connect = connection.start()
        self.connection = self.connect.return_value
        self.addCleanup(connection.stop)

    def run_check(self):
        self.plist.write_bytes(plistlib.dumps(self.config))
        return check(self.plist)

    def set_response(self, status, body):
        response = io.BytesIO(body)
        response.status = status
        self.connection.getresponse.return_value = response
        return response

    def test_initialized_project(self):
        for body in (b'{"projectId":"housegains-prod"}', b'{"projectId":"911919552410"}'):
            with self.subTest(body=body):
                response = self.set_response(200, body)
                self.assertIsNone(self.run_check())
                self.assertTrue(response.closed)
        self.connect.assert_called_with("identitytoolkit.googleapis.com", timeout=15)
        self.connection.request.assert_called_with(
            "GET", "/v1/projects",
            headers={"X-Goog-Api-Key": "mock-key", "X-Ios-Bundle-Identifier": "com.housegains.app.dev"},
        )
        self.assertEqual(self.connection.close.call_count, 2)

    def test_missing_auth_configuration(self):
        self.set_response(400, b'{"error":{"message":"CONFIGURATION_NOT_FOUND"}}')
        self.assertEqual(
            self.run_check(),
            "Firebase Auth configuration is missing in the plist's current project, housegains-prod. "
            "Verify that com.housegains.app.dev is registered as an iOS app in the intended Firebase project "
            "and that the plist comes from that registration.",
        )

    def test_unexpected_request_errors_hide_details(self):
        self.set_response(400, b"mock-key")
        self.assertEqual(self.run_check(), "Firebase Auth readiness request failed (HTTP 400).")
        self.connection.request.side_effect = OSError("mock-key")
        self.assertEqual(self.run_check(), "Firebase Auth readiness request failed.")
        self.assertEqual(self.connection.close.call_count, 2)

    def test_redirect_is_rejected(self):
        self.set_response(302, b"")
        self.assertEqual(self.run_check(), "Firebase Auth readiness request failed (HTTP 302).")
        self.assertEqual(self.connection.request.call_count, 1)

    def test_unexpected_success_response(self):
        for body in (b"mock-key", b"{}", b'{"projectId":"wrong-project"}', b'{"projectId":"123456789012"}'):
            with self.subTest(body=body):
                self.set_response(200, body)
                self.assertEqual(self.run_check(), "Firebase Auth returned an unexpected response.")

    def test_invalid_plist_configuration_stops_before_request(self):
        for field, expected in (
            ("PROJECT_ID", "target project"),
            ("GCM_SENDER_ID", "target project"),
            ("BUNDLE_ID", "target bundle"),
            ("GOOGLE_APP_ID", "target the registered iOS dev Firebase app"),
            ("API_KEY", "missing or invalid API_KEY"),
        ):
            with self.subTest(field=field), patch.dict(self.config, {field: ""}):
                self.assertIn(expected, self.run_check())
        self.connect.assert_not_called()
