#!/usr/bin/env python
"""시연용 챌린지 이미지를 AI(GMS 이미지 모델)로 만든다.

data/seed/demo_challenges/challenges.json 의 챌린지마다 imageScene(그림에 넣을 것)으로 그림 한 장을 만들어
같은 폴더에 900×600 webp 로 저장한다. 이미 있는 그림은 건너뛴다(다시 만들려면 --force).

실행(저장소 루트에서, Pillow 필요):
  python data/scripts/generate_challenge_images.py --dry-run          # 만들 목록만 본다(호출하지 않음)
  python data/scripts/generate_challenge_images.py                    # 없는 그림만 만든다
  python data/scripts/generate_challenge_images.py --only sql-tuning --force

키는 환경 변수 AI_API_KEY 나 --env-file 로 준 파일의 AI_API_KEY 에서만 읽고 출력하지 않는다. 한 장마다 GMS 크레딧을 쓴다.
2026-12-22 기준 우리 키로 되는 모델은 gpt-image-2 다(gpt-image-1·gpt-image-1-mini·dall-e-3 는 GMS 가 거절).
"""
import argparse
import base64
import io
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SEED_DIR = ROOT / "data" / "seed" / "demo_challenges"
DEFAULT_BASE = "https://gms.ssafy.io/gmsapi/api.openai.com/v1"
MODEL = "gpt-image-2"
SIZE = (900, 600)

# 모든 그림에 같이 쓰는 지시. 카드가 가로로 긴 띠라 위아래가 잘리므로 주제를 가운데 높이에 모은다.
STYLE = (
    "Flat vector editorial illustration for a developer learning challenge: {scene}. "
    "Soft light-blue background, blue and white palette with one warm yellow accent, clean rounded shapes. "
    "Wide banner composition: keep every subject inside the vertical middle half of the image, "
    "with empty background above and below. No text, no letters, no numbers, no logos, no people."
)


def read_env_file(path):
    values = {}
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            name, value = line.split("=", 1)
            values[name.strip()] = value.strip().strip("\"'")
    return values


def generate(base, key, scene):
    body = {"model": MODEL, "prompt": STYLE.format(scene=scene), "n": 1, "size": "1536x1024"}
    req = urllib.request.Request(
        base.rstrip("/") + "/images/generations",
        data=json.dumps(body).encode("utf-8"),
        headers={"Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "python-client"},
    )
    with urllib.request.urlopen(req, timeout=180) as res:
        payload = json.loads(res.read())
    return base64.b64decode(payload["data"][0]["b64_json"]), payload.get("usage") or {}


def main(argv=None):
    ap = argparse.ArgumentParser(description="시연용 챌린지 이미지 만들기")
    ap.add_argument("--only", action="append", help="이 slug 만 만든다(여러 번 쓸 수 있음)")
    ap.add_argument("--force", action="store_true", help="이미 있는 그림도 다시 만든다")
    ap.add_argument("--dry-run", action="store_true", help="호출하지 않고 만들 목록만 보인다")
    ap.add_argument("--env-file", help="AI_API_KEY 를 읽을 파일(없으면 환경 변수)")
    a = ap.parse_args(argv)

    items = json.loads((SEED_DIR / "challenges.json").read_text(encoding="utf-8"))
    todo = [c for c in items if (not a.only or c["slug"] in a.only) and (a.force or not (SEED_DIR / c["image"]).exists())]
    print(f"만들 그림 {len(todo)}장: " + ", ".join(c["slug"] for c in todo))
    if a.dry_run or not todo:
        return 0

    env = {**(read_env_file(a.env_file) if a.env_file else {}), **os.environ}
    key = env.get("AI_API_KEY")
    if not key:
        print("[멈춤] AI_API_KEY 가 없어요.", file=sys.stderr)
        return 2
    from PIL import Image  # 그림을 만들 때만 필요하다

    failed = 0
    for c in todo:
        try:
            raw, usage = generate(env.get("AI_BASE_URL") or DEFAULT_BASE, key, c["imageScene"])
        except urllib.error.HTTPError as e:
            print(f"  실패: {c['slug']} HTTP {e.code}", file=sys.stderr)
            failed += 1
            continue
        except (urllib.error.URLError, TimeoutError) as e:
            print(f"  실패: {c['slug']} {type(e).__name__}", file=sys.stderr)
            failed += 1
            continue
        out = SEED_DIR / c["image"]
        Image.open(io.BytesIO(raw)).convert("RGB").resize(SIZE, Image.LANCZOS).save(out, "WEBP", quality=82)
        print(f"  저장: {out.name} {out.stat().st_size // 1024}KB, 토큰 {usage.get('total_tokens', '?')}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
