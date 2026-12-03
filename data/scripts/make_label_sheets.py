"""WT-06 공고 추출 정답 라벨링 작업지를 만든다 (05 문서 4.2, data/eval/extract_gold/README.md).

평가용(EVAL) 공고 본문은 라벨링하는 날(12/17~19) 전에는 보지 않는다. 그래서 이 스크립트는
  - 본문을 화면에 출력하지 않고 작업지 파일(git 에서 제외된 sheets/ 폴더)에만 쓴다.
  - 평가용 작업지는 --final-label 을 줄 때만 만든다. 그 전에는 --check(건수만)와 --tune-sample(조정용 공고로 형식 확인)만 쓴다.

분담 (README "분담"과 같다):
  - 교차: 직무마다 2건씩 8건을 두 사람이 따로 적는다 → labels_cross_<이름>.csv → eval_extract.py --agreement 로 일치도 → 합의해 labels.csv
  - 합의: 나머지 11건은 둘이 함께 보며 적는다 → labels.csv (labeler=합의)
  - 단독: 6번은 임주형만 적는다 (유예린이 12/03 본문·추출 결과를 봤다) → labels.csv (labeler=임주형)

사용:
  python -X utf8 data/scripts/make_label_sheets.py --check
  python -X utf8 data/scripts/make_label_sheets.py --tune-sample 2 --out <임시 폴더>
  python -X utf8 data/scripts/make_label_sheets.py --labeler 임주형 --final-label
"""
import argparse
import csv
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tune_extract import POSTINGS  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SHEETS = ROOT / "data/eval/extract_gold/sheets"
LABELERS = ("임주형", "유예린")
CROSS = (1, 5, 11, 14, 23, 24, 31, 33)
JOINT = (8, 9, 15, 16, 20, 25, 29, 30, 34, 36, 38)
SOLO = {6: "임주형"}


def assignment(labeler):
    """[(공고 id, 방식)] 순서: 교차 → 단독 → 합의."""
    out = [(pid, "교차") for pid in CROSS]
    out += [(pid, "단독") for pid, who in SOLO.items() if who == labeler]
    out += [(pid, "합의") for pid in JOINT]
    return out


def load_postings():
    csv.field_size_limit(10_000_000)
    return {int(r["id"]): r for r in csv.DictReader(POSTINGS.open(encoding="utf-8"))}


def check_split(postings):
    """분담이 평가용 20건과 정확히 같은지 확인한다 (본문은 읽지 않는다)."""
    eval_ids = {pid for pid, r in postings.items() if r["eval_split"] == "EVAL"}
    planned = set(CROSS) | set(JOINT) | set(SOLO)
    if planned != eval_ids or len(CROSS) + len(JOINT) + len(SOLO) != len(planned):
        sys.exit(f"분담이 평가용 공고와 다르다: 빠짐 {sorted(eval_ids - planned)}, 남음 {sorted(planned - eval_ids)}")
    return eval_ids


def sheet(posting, mode, labeler):
    target = {"교차": f"labels_cross_{labeler}.csv (혼자 적는다. 상대 파일은 보지 않는다)",
              "단독": "labels.csv (labeler=임주형)",
              "합의": "labels.csv (labeler=합의, 둘이 함께)"}[mode]
    return "\n".join([
        f"# 공고 {posting['id']} · {mode}",
        "",
        f"- 제목: {posting['title']} · 회사: {posting['company']} · 직무 id: {posting['job_role_id']}",
        f"- 적을 곳: {target}",
        "- 규칙: README의 labels.csv 칸 설명. 기술(도구·언어·프레임워크·서비스) 단위, 같은 기술은 한 줄,"
        " 유형은 REQUIRED > PREFERRED > UNSPECIFIED. 기술이 없으면 skill 을 비운 줄 하나.",
        "",
        "## 본문",
        "",
        "```text",
        posting["body"],
        "```",
        "",
        "## 라벨 (csv 로 옮긴다)",
        "",
        "| skill | requirement_type | note |",
        "|---|---|---|",
        "|  |  |  |",
        "",
    ])


def write(postings, items, labeler, out):
    out.mkdir(parents=True, exist_ok=True)
    for pid, mode in items:
        (out / f"{pid:02d}-{mode}.md").write_text(sheet(postings[pid], mode, labeler), encoding="utf-8")
    print(f"{labeler}: 작업지 {len(items)}건 → {out}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="분담과 건수만 확인 (본문을 읽지 않는다)")
    parser.add_argument("--tune-sample", type=int, help="조정용 공고 하나로 작업지 형식 확인")
    parser.add_argument("--labeler", choices=LABELERS)
    parser.add_argument("--final-label", action="store_true", help="평가용 작업지를 만든다 (라벨링하는 날에만)")
    parser.add_argument("--out", help="작업지 폴더 (기본 data/eval/extract_gold/sheets/<이름>)")
    args = parser.parse_args()
    postings = load_postings()
    check_split(postings)
    if args.check:
        for who in LABELERS:
            items = assignment(who)
            modes = {m: sum(1 for _, x in items if x == m) for m in ("교차", "단독", "합의")}
            print(f"{who}: {len(items)}건 {modes}")
        return
    if args.tune_sample is not None:
        if postings.get(args.tune_sample, {}).get("eval_split") != "TUNE":
            sys.exit("--tune-sample 은 조정용(TUNE) 공고 id 만 받는다")
        if not args.out:
            sys.exit("--tune-sample 은 --out 이 필요하다")
        write(postings, [(args.tune_sample, "교차")], args.labeler or "임주형", Path(args.out))
        return
    if not (args.labeler and args.final_label):
        sys.exit("평가용 작업지는 --labeler 와 --final-label 을 함께 준다 (라벨링하는 날에만)")
    write(postings, assignment(args.labeler), args.labeler, Path(args.out) if args.out else SHEETS / args.labeler)


if __name__ == "__main__":
    main()
