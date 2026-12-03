"""WT-06 공고 추출 정답 라벨링 작업지를 만든다 (05 문서 4.2, data/eval/extract_gold/README.md).

평가용(EVAL) 공고 본문은 라벨링을 시작하기 전에는 보지 않는다. 그래서 이 스크립트는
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
  python -X utf8 data/scripts/make_label_sheets.py --collect      # 채운 작업지 표 → labels_cross_<이름>.csv · labels.csv

작업지의 "## 라벨" 표를 채우면 --collect 가 csv 로 옮긴다. 기술이 하나도 없는 공고는 skill 칸에 `없음`.
합의 공고는 두 사람 폴더에 같은 작업지가 있으니 한쪽에만 채운다 (양쪽이 다르면 멈춘다).
교차 공고의 합의 결과는 --agreement 뒤에 labels.csv 에 labeler=합의 로 직접 더한다.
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
GOLD_DIR = ROOT / "data/eval/extract_gold"
TYPES = ("REQUIRED", "PREFERRED", "UNSPECIFIED")
FIELDS = ["posting_id", "skill", "requirement_type", "labeler", "note"]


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
        " 유형은 REQUIRED > PREFERRED > UNSPECIFIED. 기술이 하나도 없으면 skill 칸에 `없음`.",
        "- 표에 줄을 더해 가며 적는다. 다 적으면 `make_label_sheets.py --collect` 가 csv 로 옮긴다.",
        "",
        "## 본문",
        "",
        "```text",
        posting["body"],
        "```",
        "",
        "## 라벨",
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


def parse_sheet(path):
    """작업지 "## 라벨" 표의 줄 → [(skill, type, note)]. 빈 줄은 건너뛴다. 아직 안 채웠으면 []."""
    lines = path.read_text(encoding="utf-8").splitlines()
    start = lines.index("## 라벨") + 1
    rows = []
    for line in lines[start:]:
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        cells += [""] * (3 - len(cells))
        skill, typ, note = cells[:3]
        if (skill, typ) == ("skill", "requirement_type") or set(skill) <= set("-:") and set(typ) <= set("-:") and skill:
            continue
        if not skill and not typ and not note:
            continue
        if skill == "없음":
            rows.append(("", "", note))
            continue
        typ = typ.upper()
        if not skill or typ not in TYPES:
            sys.exit(f"{path.name}: 줄을 읽을 수 없다 (skill={skill!r}, requirement_type={typ!r}). 유형은 {'·'.join(TYPES)}")
        rows.append((skill, typ, note))
    return rows


def collect(sheets_root, gold_dir, force, expect=None):
    """채운 작업지를 모아 csv 로 쓴다. 하나라도 안 채웠으면 쓰지 않는다 (합의는 한쪽만 채워도 된다).
    expect 는 {(이름, 공고 id, 방식)}. 있으면 사람마다 분담대로 작업지가 있는지 본다 (교차 8건이 두 사람 모두에게 있어야 일치도가 8건)."""
    sheets = {}  # (labeler, pid, mode) → rows
    for who in LABELERS:
        for f in sorted((sheets_root / who).glob("*.md")):
            pid, mode = f.stem.split("-", 1)
            sheets[(who, int(pid), mode)] = parse_sheet(f)
    cross = {who: [] for who in LABELERS}
    main_rows, empty = [], []
    for (who, pid, mode), rows in sorted(sheets.items(), key=lambda x: (x[0][1], x[0][0])):
        if mode == "합의":
            continue
        if not rows:
            empty.append(f"{pid}({who})")
        target = cross[who] if mode == "교차" else main_rows
        target += [(pid, s, t, who, n) for s, t, n in rows]
    for pid in sorted({p for (_, p, m) in sheets if m == "합의"}):
        filled = {who: sheets[(who, pid, "합의")] for who in LABELERS if sheets.get((who, pid, "합의"))}
        if not filled:
            empty.append(f"{pid}(합의)")
            continue
        if len(filled) == 2 and len({tuple(r) for r in filled.values()}) == 2:
            sys.exit(f"합의 공고 {pid}: 두 사람 작업지 내용이 다르다. 한쪽만 채우거나 같게 맞춘다")
        main_rows += [(pid, s, t, "합의", n) for s, t, n in next(iter(filled.values()))]
    if expect is not None and set(sheets) != expect:
        sys.exit(f"작업지가 분담과 다르다: 빠짐 {sorted(expect - set(sheets))}, 남음 {sorted(set(sheets) - expect)}")
    if empty:
        sys.exit("아직 안 채운 작업지가 있어 csv 를 쓰지 않는다: " + ", ".join(empty))
    outputs = {gold_dir / f"labels_cross_{who}.csv": cross[who] for who in LABELERS}
    outputs[gold_dir / "labels.csv"] = main_rows
    for path, rows in outputs.items():
        if path.exists() and len(path.read_text(encoding="utf-8").splitlines()) > 1 and not force:
            sys.exit(f"{path.name} 에 이미 줄이 있다. 덮어쓰려면 --force (교차 합의 줄을 더했다면 그 줄이 지워진다)")
    gold_dir.mkdir(parents=True, exist_ok=True)
    for path, rows in outputs.items():
        with path.open("w", encoding="utf-8", newline="") as f:
            w = csv.writer(f)
            w.writerow(FIELDS)
            w.writerows(rows)
        print(f"{path.name}: {len(rows)}줄, 공고 {len({r[0] for r in rows})}건")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="분담과 건수만 확인 (본문을 읽지 않는다)")
    parser.add_argument("--tune-sample", type=int, help="조정용 공고 하나로 작업지 형식 확인")
    parser.add_argument("--labeler", choices=LABELERS)
    parser.add_argument("--final-label", action="store_true", help="평가용 작업지를 만든다 (라벨링하는 날에만)")
    parser.add_argument("--out", help="작업지 폴더 (기본 data/eval/extract_gold/sheets/<이름>)")
    parser.add_argument("--collect", action="store_true", help="채운 작업지 → csv")
    parser.add_argument("--sheets-dir", help="--collect 의 작업지 폴더 (연습용. 기본 sheets/)")
    parser.add_argument("--gold-dir", help="--collect 가 csv 를 쓸 폴더 (연습용. 기본 data/eval/extract_gold)")
    parser.add_argument("--force", action="store_true", help="--collect 가 줄이 있는 csv 를 덮어쓴다")
    args = parser.parse_args()
    if args.collect:
        rehearsal = bool(args.sheets_dir or args.gold_dir)
        if rehearsal and not (args.sheets_dir and args.gold_dir):
            sys.exit("연습은 --sheets-dir 와 --gold-dir 를 함께 준다 (실제 정답 폴더에 섞이지 않게)")
        if not rehearsal:
            check_split(load_postings())
        expect = None if rehearsal else {(who, pid, mode) for who in LABELERS for pid, mode in assignment(who)}
        collect(Path(args.sheets_dir) if rehearsal else SHEETS, Path(args.gold_dir) if rehearsal else GOLD_DIR,
                args.force, expect)
        return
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
