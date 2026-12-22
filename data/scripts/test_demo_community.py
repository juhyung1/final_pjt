"""demo_community.py 의 네트워크 없는 규칙 확인(12/22). 실행(저장소 루트): python -I data/scripts/test_demo_community.py."""
import contextlib
import io
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import demo_community as dc  # noqa: E402


def run(*argv):
    err = io.StringIO()
    with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
        code = dc.main(["--base-url", "http://127.0.0.1:9", *argv])
    return code, err.getvalue()


class RecoveryHintTest(unittest.TestCase):
    def test_existing_accounts_clean_only_the_chosen_set_and_keep_members(self):
        for name in ("original", "more"):
            hint = dc.recovery_hint(name, True)
            self.assertIn(f"--cleanup --set {name} --keep-accounts", hint)

    def test_new_members_clean_the_original_set_with_withdrawal(self):
        hint = dc.recovery_hint("original", False)
        self.assertIn("--cleanup", hint)
        self.assertNotIn("--keep-accounts", hint)
        self.assertNotIn("--set more", hint)


class GuardTest(unittest.TestCase):
    def test_more_set_needs_existing_accounts_before_any_request(self):
        for extra in ((), ("--apply",)):
            code, err = run("--set", "more", *extra)
            self.assertEqual(code, 2)
            self.assertIn("--existing", err)

    def test_more_cleanup_needs_keep_accounts(self):
        code, err = run("--set", "more", "--cleanup", "--ids", "a1234567,b1234567,c1234567,d1234567,e1234567")
        self.assertEqual(code, 2)
        self.assertIn("--keep-accounts", err)

    def test_existing_needs_ids(self):
        code, err = run("--set", "more", "--existing")
        self.assertEqual(code, 2)
        self.assertIn("--ids", err)

    def test_content_sets_are_valid(self):
        dc.check_content()
        dc.check_content(dc.load_more(), others=(dc.DEMO_POSTS,))


if __name__ == "__main__":
    unittest.main()
