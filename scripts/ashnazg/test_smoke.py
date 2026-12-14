import io
import unittest
from unittest.mock import Mock, patch

import smoke


class SmokeTest(unittest.TestCase):
    def client(self, ids):
        client = Mock()
        replies = []
        for i, names in enumerate(ids):
            replies.append({"snapshotId": i + 7, "truncated": False, "nodes": [
                {"id": 42, "testId": name, "rect": [4, 8, 52, 90],
                 "enabled": True, "clickable": True} for name in names]})
            if smoke.FLOW[i][0] == "tap":
                replies.append({"settled": True})
        client.call.side_effect = replies
        return client

    def test_full_route(self):
        self.assertTrue(smoke.foreground(f"deed {smoke.PACKAGE}/.Main"))
        self.assertFalse(smoke.foreground(f"deed {smoke.PACKAGE}.other/.Main"))
        ids = [[f"{smoke.PACKAGE}:id/{name}"] for _, name in smoke.FLOW]
        client = self.client(ids)
        smoke.journey(client, lambda: True)
        expected = [(i + 7, 42) for i, (op, _) in enumerate(smoke.FLOW) if op == "tap"]
        self.assertTrue(expected)
        self.assertEqual([(c.args[1]["target"]["snapshotId"], c.args[1]["target"]["id"])
                          for c in client.call.call_args_list if c.args[0] == "ui_act"], expected)
        self.assertEqual(sum(c.args[0] == "ui_snapshot" for c in client.call.call_args_list), len(ids))

    def test_ambiguous_or_truncated_never_taps(self):
        target = smoke.FLOW[0][1]
        for names, truncated in [([target, target], False), ([target], True)]:
            client = self.client([names])
            first = next(client.call.side_effect)
            first["truncated"] = truncated
            client.call.side_effect = [first]
            with self.assertRaises(RuntimeError):
                smoke.journey(client, lambda: True)
            client.call.assert_called_once_with("ui_snapshot")

    def test_no_foreign_or_late_match(self):
        for focus, timeout in [(False, 1), (True, 0)]:
            with patch("smoke.time.monotonic", side_effect=[0, .1, 2]):
                client = self.client([[smoke.FLOW[0][1]]])
                client.call.side_effect = [next(client.call.side_effect)] * 2
                with patch("smoke.time.sleep"), self.assertRaises(TimeoutError):
                    smoke.journey(client, lambda: focus, timeout=timeout)
                self.assertTrue(all(c.args == ("ui_snapshot",) for c in client.call.call_args_list))

    def test_hidden_or_disabled_action_is_not_dispatched(self):
        for change in ({"enabled": False}, {"clickable": False}, {"rect": [0, 0, 0, 10]}):
            with patch.object(smoke, "FLOW", (("tap", "next"), ("see", "done"))):
                client = self.client([["next"]])
                snapshot = next(client.call.side_effect)
                snapshot["nodes"][0].update(change)
                client.call.side_effect = [snapshot]
                with patch("smoke.time.sleep", side_effect=TimeoutError), self.assertRaises(TimeoutError):
                    smoke.journey(client, lambda: True)
                client.call.assert_called_once_with("ui_snapshot")

    @patch.dict("os.environ")
    def test_failed_teardown_cannot_print_pass(self):
        emu, harness = Mock(serial="emulator-5554"), Mock()
        harness.cleanup.side_effect = RuntimeError("cleanup")
        with patch("smoke.subprocess.run"), patch("smoke.journey"), patch("sys.stdout", new_callable=io.StringIO) as log:
            with self.assertRaisesRegex(RuntimeError, "cleanup"):
                smoke.run(emu, lambda: harness, Mock(), (), "dev.apk")
            self.assertNotIn("PASS", log.getvalue())
        emu.stop.assert_called_once()

    def test_unsettled_tap_is_not_retried(self):
        with patch.object(smoke, "FLOW", (("tap", "next"), ("see", "done"))):
            client = self.client([["next"]])
            client.call.side_effect = [next(client.call.side_effect), {"settled": False}]
            with self.assertRaisesRegex(RuntimeError, "Unsettled"):
                smoke.journey(client, lambda: True)
            self.assertEqual(client.call.call_count, 2)

    @patch.dict("os.environ")
    def test_cleanup_after_failure(self):
        emu, harness = Mock(serial="emulator-5554"), Mock()
        harness.start.side_effect = RuntimeError("setup")
        with patch("sys.stdout", new_callable=io.StringIO) as log:
            with self.assertRaisesRegex(RuntimeError, "setup"):
                smoke.run(emu, lambda: harness, Mock(), (), "dev.apk")
            self.assertNotIn("PASS", log.getvalue())
        harness.cleanup.assert_called_once()
        emu.stop.assert_called_once()


if __name__ == "__main__":
    unittest.main()
