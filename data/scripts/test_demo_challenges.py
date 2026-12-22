"""demo_challenges.py 확인. 실행(저장소 루트): python -I data/scripts/test_demo_challenges.py.

바깥 서버에는 요청하지 않는다. --apply 흐름은 이 컴퓨터(127.0.0.1)에 띄운 가짜 서버로 본다.
"""
import contextlib
import email
import io
import json
import os
import shutil
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import demo_challenges as dc  # noqa: E402

WEBP = b"RIFF\x04\x00\x00\x00WEBP\r\n\x00\xff"  # 줄바꿈·0x00·0xff 가 그대로 가는지도 본다


def challenge(slug, **changes):
    c = {"slug": slug, "title": f"챌린지 {slug}", "jobRoleId": 1, "startDate": "2026-12-15",
         "endDate": "2026-12-31", "targetCount": 3, "description": "설명", "image": f"{slug}.webp",
         "imageScene": "scene"}
    c.update(changes)
    return c


class SeedDirTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)

    def seed(self, items, images=True):
        (self.dir / "challenges.json").write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")
        if images:
            for c in items:
                (self.dir / f"{c['slug']}.webp").write_bytes(WEBP)


class LoadTest(SeedDirTest):
    def test_repository_json_fields_are_valid(self):
        items = json.loads((dc.SEED_DIR / "challenges.json").read_text(encoding="utf-8"))
        shutil.copy(dc.SEED_DIR / "challenges.json", self.dir / "challenges.json")
        for c in items:
            (self.dir / c["image"]).write_bytes(WEBP)
        self.assertEqual(len(dc.load_challenges(self.dir)), len(items))

    def test_repository_images_are_ready(self):
        items = json.loads((dc.SEED_DIR / "challenges.json").read_text(encoding="utf-8"))
        missing = [c["image"] for c in items if not (dc.SEED_DIR / c["image"]).is_file()]
        if missing:
            self.skipTest(f"아직 없는 이미지 {len(missing)}개: {', '.join(missing)}")
        dc.load_challenges(dc.SEED_DIR)

    def test_wrong_fields_and_dates_stop(self):
        wrong = [
            {"startDate": "20261215"}, {"endDate": "2026-02-30"}, {"endDate": "2026-12-14"}, {"startDate": None},
            {"targetCount": 0}, {"targetCount": "3"}, {"targetCount": True}, {"jobRoleId": 9}, {"jobRoleId": True},
            {"title": " "}, {"title": "[QA 테스트] 시연"}, {"description": "가" * 2001}, {"image": "../a.webp"},
            {"image": "a.png"}, {"extra": 1},
        ]
        for changes in wrong:
            with self.subTest(changes=changes):
                self.seed([challenge("a", **changes)])
                with self.assertRaises(dc.Fail):
                    dc.load_challenges(self.dir)

    def test_missing_field_duplicate_title_and_bad_image_stop(self):
        missing = challenge("a")
        del missing["endDate"]
        for items in ([], [missing], [challenge("a"), challenge("b", title="챌린지 a")]):
            with self.subTest(items=len(items)):
                self.seed(items)
                with self.assertRaises(dc.Fail):
                    dc.load_challenges(self.dir)
        self.seed([challenge("c")], images=False)
        with self.assertRaises(dc.Fail):
            dc.load_challenges(self.dir)
        (self.dir / "c.webp").write_bytes(b"not an image")
        with self.assertRaises(dc.Fail):
            dc.load_challenges(self.dir)


class PlanTest(unittest.TestCase):
    def test_create_image_only_skip_and_delete(self):
        demo = [challenge("new"), challenge("noimage"), challenge("done")]
        existing = [
            {"id": 1, "title": "[QA 테스트] 점검", "imageUrl": None},
            {"id": 2, "title": "챌린지 noimage", "imageUrl": None},
            {"id": 3, "title": "챌린지 done", "imageUrl": "/api/challenges/images/x.webp"},
        ]
        to_delete, to_create, to_image, skipped = dc.plan(existing, demo, keep_qa=False)
        self.assertEqual([c["id"] for c in to_delete], [1])
        self.assertEqual([d["slug"] for d in to_create], ["new"])
        self.assertEqual([(c["id"], d["slug"]) for c, d in to_image], [(2, "noimage")])
        self.assertEqual([d["slug"] for d in skipped], ["done"])
        self.assertEqual(dc.plan(existing, demo, keep_qa=True)[0], [])


class FakeServer(BaseHTTPRequestHandler):
    """로그인·목록·삭제·등록·이미지 교체만 흉내 낸다. 상태는 self.server 에 둔다."""

    def log_message(self, *args):
        pass

    def reply(self, status, payload=None):
        raw = b"" if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        if self.path == "/api/auth/csrf":
            self.send_header("Set-Cookie", "XSRF-TOKEN=token; Path=/")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def parts(self):
        raw = self.rfile.read(int(self.headers["Content-Length"]))
        head = f"Content-Type: {self.headers['Content-Type']}\r\n\r\n".encode()
        result = {}
        for part in email.message_from_bytes(head + raw).get_payload():
            name = part.get_param("name", header="content-disposition")
            value = part.get_payload(decode=True)
            if part.get_filename():
                result[name] = (part.get_filename(), part.get_content_type(), value)
            else:
                result[name] = value.decode("utf-8")
        return result

    def do_GET(self):
        if self.path == "/api/auth/csrf":
            self.reply(204)
        else:
            self.reply(200, list(self.server.challenges.values()))

    def write_request(self):
        if self.headers.get("X-XSRF-TOKEN") != "token":
            return self.reply(403, {"code": "FORBIDDEN"})
        self.server.writes.append((self.command, self.path))
        return True

    def do_POST(self):
        if self.path == "/api/auth/login":
            self.rfile.read(int(self.headers["Content-Length"]))
            return self.reply(200, {"role": self.server.role})
        if self.write_request():
            parts = self.parts()
            self.server.posted.append(parts)
            new_id = 100 + len(self.server.posted)
            self.server.challenges[new_id] = {"id": new_id, "title": parts["title"], "imageUrl": "/new.webp"}
            self.reply(201, self.server.challenges[new_id])

    def do_PUT(self):
        if self.write_request():
            challenge_id = int(self.path.split("/")[3])
            self.server.put_images[challenge_id] = self.parts()["image"]
            self.server.challenges[challenge_id]["imageUrl"] = "/put.webp"
            self.reply(200, self.server.challenges[challenge_id])

    def do_DELETE(self):
        if self.write_request():
            del self.server.challenges[int(self.path.split("/")[3])]
            self.reply(204)


class ApplyTest(SeedDirTest):
    def setUp(self):
        super().setUp()
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), FakeServer)
        self.server.role, self.server.writes, self.server.posted, self.server.put_images = "ADMIN", [], [], {}
        self.server.challenges = {
            1: {"id": 1, "title": "[QA 테스트] 점검", "imageUrl": None},
            2: {"id": 2, "title": "챌린지 old", "imageUrl": None},
            3: {"id": 3, "title": "챌린지 done", "imageUrl": "/done.webp"},
        }
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.seed([challenge("new", startDate="2027-01-04", endDate="2027-01-24"), challenge("old"),
                   challenge("done")])

    def run_script(self, *extra):
        out = io.StringIO()
        url = f"http://127.0.0.1:{self.server.server_address[1]}"
        with mock.patch.object(dc, "SEED_DIR", self.dir), \
                mock.patch.dict(os.environ, {"DEMO_ADMIN_PASSWORD": "fake-password"}), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = dc.main(["--base-url", url, "--login-id", "admin", *extra])
        return code, out.getvalue()

    def test_preview_changes_nothing(self):
        code, out = self.run_script()
        self.assertEqual(code, 0, out)
        self.assertIn("이미지 넣을 챌린지 1개", out)
        self.assertIn("id 2 챌린지 old (old.webp)", out)
        self.assertEqual(self.server.writes, [])

    def test_apply_deletes_creates_adds_image_and_is_repeatable(self):
        code, out = self.run_script("--apply")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.server.writes,
                         [("DELETE", "/api/challenges/1"), ("POST", "/api/challenges"),
                          ("PUT", "/api/challenges/2/image")])
        [posted] = self.server.posted
        self.assertEqual((posted["title"], posted["startDate"], posted["endDate"]),
                         ("챌린지 new", "2027-01-04", "2027-01-24"))
        self.assertEqual(posted["image"], ("new.webp", "image/webp", WEBP))
        self.assertEqual(self.server.put_images, {2: ("old.webp", "image/webp", WEBP)})

        self.server.writes.clear()
        code, out = self.run_script("--apply")
        self.assertEqual(code, 0, out)
        self.assertEqual(self.server.writes, [])

    def test_missing_image_stops_before_any_change(self):
        (self.dir / "done.webp").unlink()
        code, out = self.run_script("--apply")
        self.assertEqual(code, 2, out)
        self.assertEqual(self.server.writes, [])

    def test_not_admin_changes_nothing(self):
        self.server.role = "USER"
        code, _ = self.run_script("--apply")
        self.assertEqual(code, 2)
        self.assertEqual(self.server.writes, [])


if __name__ == "__main__":
    unittest.main()
