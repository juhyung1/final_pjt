"""demo_community.py 의 네트워크 없는 규칙 확인(12/22). 실행(저장소 루트): python -I data/scripts/test_demo_community.py."""
import contextlib
import io
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import demo_community as dc  # noqa: E402
import signup_mail  # noqa: E402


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

    def test_new_members_need_a_mail_outbox_before_any_request(self):
        code, err = run("--apply")
        self.assertEqual(code, 2)
        self.assertIn("--mail-outbox", err)

    def test_new_members_need_email_ids(self):
        code, err = run("--ids", "a1234567,b1234567,c1234567,d1234567,e1234567")
        self.assertEqual(code, 2)
        self.assertIn("이메일", err)

    def test_content_sets_are_valid(self):
        dc.check_content()
        dc.check_content(dc.load_more(), others=(dc.DEMO_POSTS,))


class MailOutboxTest(unittest.TestCase):
    def test_reads_only_the_new_mail_for_that_address(self):
        with tempfile.TemporaryDirectory() as box:
            def write(name, text):
                with open(os.path.join(box, name), "w", encoding="utf-8") as f:
                    f.write(text)

            write("1.txt", "To: a@example.com\nSubject: x\n\n인증 번호: 111111\n")
            before = signup_mail.snapshot(box)
            write("2.txt", "To: a@example.com\nSubject: x\n\n인증 번호: 222222\n")
            write("3.txt", "To: b@example.com\nSubject: x\n\n인증 번호: 333333\n")
            self.assertEqual(signup_mail.read_code(box, "a@example.com", before), "222222")
            with self.assertRaises(RuntimeError):
                signup_mail.read_code(box, "d@example.com", before)

    def test_address_already_in_use_gives_no_code(self):
        def call(method, path, body, ok):
            self.assertIn(409, ok)
            return {"code": "LOGIN_ID_DUPLICATE"}

        with tempfile.TemporaryDirectory() as box:
            self.assertIsNone(signup_mail.request_code(call, box, "c@example.com"))


if __name__ == "__main__":
    unittest.main()
