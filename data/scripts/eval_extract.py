"""JL05 공고 추출 최종 평가 (05 문서 4.2): 평가용(EVAL) 20건의 기술 집합 micro F1, 필수/우대 혼동행렬, 기술명 사전 매칭 비교.

평가용 공고 본문은 정답 라벨링을 시작하기 전에 보지 않는다. 이 스크립트도 score 에서 --baseline 을 줄 때만 본문을 읽는다.

사용:
  python -X utf8 data/scripts/eval_extract.py --self-test            # 가짜 데이터로 계산 확인 (본문 안 읽음)
  python -X utf8 data/scripts/eval_extract.py --pred data/eval/extract_eval/extract-v4 [--baseline]
  python -X utf8 data/scripts/eval_extract.py --agreement            # 교차 라벨 두 사람의 일치도 (labels_cross_<이름>.csv)
  연습: --gold-dir <가짜 정답 폴더> --rehearsal  → 조정용(TUNE) 공고로 같은 과정을 돌린다 (평가용 공고가 있으면 멈춤)

정답 파일 data/eval/extract_gold/labels.csv (한 줄 = 공고 하나의 기술 하나):
  posting_id, skill, requirement_type(REQUIRED·PREFERRED·UNSPECIFIED), labeler(임주형·유예린·합의), note
  - 기술이 하나도 없는 공고는 skill 을 비운 줄 하나로 "정답 기술 없음"을 적는다 (오탐을 따로 센다).
  - 같은 기술이 여러 번이면 REQUIRED > PREFERRED > UNSPECIFIED 하나로 본다 (추출 프롬프트 v4 규칙과 같음).
별칭 파일 data/eval/extract_gold/aliases.csv (선택): alias, canonical. 표기가 다른 같은 기술을 하나로 센다.
"""
import argparse
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tune_extract import POSTINGS, MAX_BODY, contains_name, norm  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
GOLD = ROOT / "data/eval/extract_gold/labels.csv"
ALIASES = ROOT / "data/eval/extract_gold/aliases.csv"
CROSS_FILES = {who: ROOT / f"data/eval/extract_gold/labels_cross_{who}.csv" for who in ("임주형", "유예린")}
TUNE_DICT_FROM = ROOT / "data/eval/extract_tune/extract-v4"  # 사전 매칭 사전: 조정용 결과에서만 만든다 (평가용 정답에서 만들면 누설)
TYPES = ["REQUIRED", "PREFERRED", "UNSPECIFIED"]
RANK = {t: i for i, t in enumerate(TYPES)}


def load_aliases(path=ALIASES):
    if not path.exists():
        return {}
    return {norm(r["alias"]): norm(r["canonical"]) for r in csv.DictReader(path.open(encoding="utf-8")) if r["alias"]}


def key(name, aliases):
    n = norm(name)
    return aliases.get(n, n)


def merge(items, aliases):
    """[(skill, type)] → {정규화 이름: 대표 유형}. 같은 기술은 높은 유형 하나."""
    out = {}
    for skill, typ in items:
        if not skill:
            continue
        typ = typ if typ in RANK else "UNSPECIFIED"
        k = key(skill, aliases)
        if k not in out or RANK[typ] < RANK[out[k]]:
            out[k] = typ
    return out


def load_gold(path=GOLD, aliases=None):
    """한 공고의 정답은 한 출처(합의 또는 한 사람)여야 한다. 두 사람 줄이 섞이면 합집합이 되므로 멈춘다.
    교차 라벨은 labels_cross_<이름>.csv 에 따로 적고, 합의한 결과만 labels.csv 에 넣는다."""
    rows, sources = defaultdict(list), defaultdict(set)
    for r in csv.DictReader(path.open(encoding="utf-8")):
        pid = r["posting_id"].strip()
        rows[pid].append(((r.get("skill") or "").strip(), (r.get("requirement_type") or "").strip()))
        sources[pid].add((r.get("labeler") or "").strip())
    mixed = sorted(pid for pid, s in sources.items() if len(s) > 1)
    if mixed:
        raise SystemExit(f"{path.name}: 한 공고에 labeler 가 섞였다 {mixed}. 교차 라벨은 labels_cross_<이름>.csv 에, 합의 결과만 여기에")
    return {pid: merge(items, aliases or {}) for pid, items in rows.items()}


def agreement(a, b):
    """두 사람의 교차 라벨 일치도. 기술 집합 F1(한쪽을 정답으로 본 micro F1, 대칭)과, 둘 다 적은 기술의 유형 일치율."""
    common = sorted(a.keys() & b.keys())
    s = score({p: a[p] for p in common}, {p: b[p] for p in common})
    same = sum(n for k, n in s["confusion"].items() if k.split("->")[0] == k.split("->")[1])
    return {"postings": len(common), "onlyOne": sorted(a.keys() ^ b.keys()), "skillF1": s["microF1"],
            "bothSkills": s["tp"], "onlyFirst": s["fn"], "onlySecond": s["fp"],
            "typeAgreement": round(same / s["tp"], 3) if s["tp"] else 0.0, "confusion": s["confusion"],
            "perPosting": s["perPosting"]}


def load_pred(directory, aliases):
    preds = {}
    for f in Path(directory).glob("*.json"):
        if f.stem.isdigit():
            d = json.loads(f.read_text(encoding="utf-8"))
            preds[f.stem] = merge([(k.get("skill"), k.get("requirementType")) for k in d.get("kept", [])], aliases)
    return preds


def score(gold, pred):
    """정답이 있는 공고만 센다. 결과에 없는 공고는 예측 0개(전부 놓침)로 본다."""
    tp = fp = fn = 0
    no_gold_fp, per_posting = 0, {}
    confusion = Counter()
    for pid, g in gold.items():
        p = pred.get(pid, {})
        hit = g.keys() & p.keys()
        tp_i, fp_i, fn_i = len(hit), len(p.keys() - g.keys()), len(g.keys() - p.keys())
        tp, fp, fn = tp + tp_i, fp + fp_i, fn + fn_i
        if not g:
            no_gold_fp += fp_i
        for k in hit:
            confusion[(g[k], p[k])] += 1
        per_posting[pid] = {"tp": tp_i, "fp": fp_i, "fn": fn_i, "missing": sorted(g.keys() - p.keys()),
                            "extra": sorted(p.keys() - g.keys())}
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {"postings": len(gold), "tp": tp, "fp": fp, "fn": fn, "precision": round(precision, 3),
            "recall": round(recall, 3), "microF1": round(f1, 3), "noGoldFalsePositives": no_gold_fp,
            "confusion": {f"{g}->{p}": n for (g, p), n in sorted(confusion.items())}, "perPosting": per_posting}


def tune_dictionary(directory=TUNE_DICT_FROM):
    """조정용 v4 결과에 나온 기술 표기 전부 (평가용 정답과 무관한 고정 사전).

    같은 기술의 다른 표기(Spring Boot·스프링부트)도 모두 남겨 본문에서 찾고, 별칭 합치기는 찾은 뒤 merge 에서 한다.
    표기만 다른 것(대소문자·공백·점)은 하나만 둔다.
    """
    names = {}
    for f in Path(directory).glob("*.json"):
        if f.stem.isdigit():
            for k in json.loads(f.read_text(encoding="utf-8")).get("kept", []):
                if k.get("skill"):
                    names.setdefault(norm(k["skill"]), k["skill"])
    return sorted(names.values())


def baseline(posting_ids, dictionary, aliases, bodies):
    """사전 매칭: 본문에 사전의 기술 이름이 보이면 그 기술 (유형은 UNSPECIFIED, F1 만 비교)."""
    return {pid: merge([(n, "UNSPECIFIED") for n in dictionary if contains_name(bodies[pid], n)], aliases)
            for pid in posting_ids}


def eval_bodies(posting_ids, split="EVAL"):
    csv.field_size_limit(10 ** 8)
    rows = {p["id"]: p for p in csv.DictReader(POSTINGS.open(encoding="utf-8"))}
    for pid in posting_ids:
        if rows[pid]["eval_split"] != split:
            raise SystemExit(f"공고 {pid} 는 {split} 가 아니다")
    return {pid: rows[pid]["body"][:MAX_BODY] for pid in posting_ids}


def table(name, s):
    return f"| {name} | {s['precision']:.3f} | {s['recall']:.3f} | {s['microF1']:.3f} |"


def self_test():
    aliases = {norm("스프링부트"): norm("Spring Boot")}
    gold = {
        "1": merge([("Java", "REQUIRED"), ("Spring Boot", "REQUIRED"), ("Kafka", "PREFERRED"), ("Java", "PREFERRED")], aliases),
        "2": merge([("React", "REQUIRED"), ("TypeScript", "PREFERRED")], aliases),
        "3": {},  # 정답 기술 없음
    }
    pred = {
        "1": merge([("java", "REQUIRED"), ("스프링부트", "PREFERRED"), ("Redis", "PREFERRED")], aliases),
        "2": merge([("React", "REQUIRED"), ("Type Script", "PREFERRED")], aliases),
        "3": merge([("Jira", "UNSPECIFIED")], aliases),
    }
    s = score(gold, pred)
    assert (s["tp"], s["fp"], s["fn"]) == (4, 2, 1), s
    assert s["noGoldFalsePositives"] == 1
    assert s["precision"] == round(4 / 6, 3) and s["recall"] == 0.8 and s["microF1"] == round(2 * (4 / 6) * 0.8 / (4 / 6 + 0.8), 3)
    assert s["confusion"] == {"PREFERRED->PREFERRED": 1, "REQUIRED->PREFERRED": 1, "REQUIRED->REQUIRED": 2}, s["confusion"]
    assert s["perPosting"]["1"]["missing"] == ["kafka"] and s["perPosting"]["1"]["extra"] == ["redis"]
    assert score(gold, {})["recall"] == 0.0  # 결과가 없는 공고는 전부 놓침

    bodies = {"1": "Java·Spring Boot 경험, JavaScript 아님", "2": "React 개발", "3": "협업 능력"}
    b = baseline(["1", "2", "3"], ["Java", "JavaScript", "Spring Boot", "React", "Kafka"], aliases, bodies)
    assert set(b["1"]) == {"java", "javascript", "springboot"} and set(b["2"]) == {"react"} and b["3"] == {}
    # Codex PR #60: 같은 기술의 다른 표기가 사전에 있으면 둘 다 찾는다
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        Path(tmp, "1.json").write_text(json.dumps({"kept": [{"skill": "Spring Boot"}, {"skill": "spring boot"}]}), encoding="utf-8")
        Path(tmp, "2.json").write_text(json.dumps({"kept": [{"skill": "스프링부트"}]}), encoding="utf-8")
        d = tune_dictionary(tmp)
    assert sorted(d) == ["Spring Boot", "스프링부트"], d
    assert set(baseline(["9"], d, aliases, {"9": "스프링부트 개발"})["9"]) == {"springboot"}

    # 교차 라벨 일치도: 공고 1에서 둘 다 Java(유형 같음)·Spring Boot(유형 다름), 한쪽만 Kafka
    a = {"1": merge([("Java", "REQUIRED"), ("Spring Boot", "REQUIRED"), ("Kafka", "PREFERRED")], aliases)}
    b = {"1": merge([("java", "REQUIRED"), ("스프링부트", "PREFERRED")], aliases), "5": {}}
    g = agreement(a, b)
    assert (g["postings"], g["bothSkills"], g["onlyFirst"], g["onlySecond"]) == (1, 2, 1, 0), g
    assert g["typeAgreement"] == 0.5 and g["onlyOne"] == ["5"] and g["skillF1"] == 0.8, g
    # 한 공고에 두 사람 줄이 섞이면 멈춘다
    with tempfile.TemporaryDirectory() as tmp:
        f = Path(tmp, "labels.csv")
        f.write_text("posting_id,skill,requirement_type,labeler,note\n1,Java,REQUIRED,임주형,\n1,Go,REQUIRED,유예린,\n",
                     encoding="utf-8")
        try:
            load_gold(f)
            raise AssertionError("섞인 labeler 를 받아들였다")
        except SystemExit:
            pass
    print("self-test ok")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--pred", help="AI 추출 결과 폴더 (공고id.json, tune_extract.py --split EVAL --final-eval 결과)")
    parser.add_argument("--baseline", action="store_true", help="기술명 사전 매칭도 잰다 (평가용 본문을 읽는다)")
    parser.add_argument("--out", help="결과 JSON 저장 경로")
    parser.add_argument("--agreement", action="store_true", help="교차 라벨 두 사람의 일치도 (labels_cross_<이름>.csv)")
    parser.add_argument("--gold-dir", help="정답 폴더 (labels.csv·labels_cross_<이름>.csv·aliases.csv). 연습용")
    parser.add_argument("--rehearsal", action="store_true", help="조정용 공고로 연습 (--gold-dir 필요, 평가용 공고는 거부)")
    args = parser.parse_args()
    global GOLD, ALIASES, CROSS_FILES
    if args.rehearsal != bool(args.gold_dir):
        parser.error("--rehearsal 과 --gold-dir 는 함께 준다 (실제 정답 폴더와 섞이지 않게)")
    if args.gold_dir:
        d = Path(args.gold_dir)
        GOLD, ALIASES = d / "labels.csv", d / "aliases.csv"
        CROSS_FILES = {who: d / f"labels_cross_{who}.csv" for who in CROSS_FILES}
    split = "TUNE" if args.rehearsal else "EVAL"
    if args.self_test:
        self_test()
        return
    if args.agreement:
        missing = [str(f) for f in CROSS_FILES.values() if not f.exists()]
        if missing:
            raise SystemExit(f"교차 라벨 파일이 없다: {missing}")
        aliases = load_aliases(ALIASES)
        first, second = (load_gold(f, aliases) for f in CROSS_FILES.values())
        g = agreement(first, second)
        print(f"교차 {g['postings']}건: 기술 F1 {g['skillF1']:.3f} (둘 다 {g['bothSkills']}, 임주형만 {g['onlyFirst']},"
              f" 유예린만 {g['onlySecond']}), 유형 일치율 {g['typeAgreement']:.3f}")
        if g["onlyOne"]:
            print("한쪽만 적은 공고:", g["onlyOne"])
        if args.out:
            Path(args.out).write_text(json.dumps(g, ensure_ascii=False, indent=2), encoding="utf-8")
        return
    if not args.pred:
        parser.error("--pred 또는 --self-test")
    if not GOLD.exists():
        raise SystemExit(f"정답 파일이 없다: {GOLD} (README 참고)")
    aliases = load_aliases(ALIASES)
    gold = load_gold(GOLD, aliases)
    if not gold:
        raise SystemExit("정답이 비어 있다")
    if args.rehearsal:
        eval_bodies(list(gold), "TUNE")  # 연습 정답에 평가용 공고가 섞이면 여기서 멈춘다
    result = {"ai": score(gold, load_pred(args.pred, aliases))}
    if args.baseline:
        dictionary = tune_dictionary()
        result["dictionary"] = score(gold, baseline(list(gold), dictionary, aliases, eval_bodies(list(gold), split)))
        result["dictionarySize"] = len(dictionary)
    print("| 방식 | 정밀도 | 재현율 | micro F1 |\n|---|---|---|---|")
    print(table("AI 추출", result["ai"]))
    if "dictionary" in result:
        print(table("기술명 사전 매칭", result["dictionary"]))
    print("혼동행렬(정답->예측):", json.dumps(result["ai"]["confusion"], ensure_ascii=False))
    print("정답 기술 없는 공고의 오탐:", result["ai"]["noGoldFalsePositives"])
    if args.out:
        Path(args.out).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
