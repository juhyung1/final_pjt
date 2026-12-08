"""JL05 공고 추출 공식 평가 실행기 (05 문서 4.2·4.4): 평가용(EVAL) 20건을 N번 돌려 채점하고 평균 ± 표준편차를 모은다.

한 번에 실행한다 (기본 3회, 공고당 GMS 호출 1회 = 약 60회):
  python -X utf8 data/scripts/run_extract_final_eval.py --final-eval

결과 (12/05 폴더 extract-v5/ 는 건드리지 않는다. 같은 날 다시 돌리면 폴더가 있어 거부한다):
  data/eval/extract_eval/<프롬프트 버전>-final-<YYYYMMDD>/
    run1/ ... runN/      공고별 결과 json + summary.json (tune_extract.py) + score.json (eval_extract.py --baseline)
    summary.json         정밀도·재현율·micro F1·유형 일치율·호출·토큰의 실행별 값과 평균 ± 표준편차
    summary.md           같은 내용을 05 문서 5.3 에 옮기기 좋은 표로

도중에 끊기면 같은 폴더에서 --resume 으로 이어 간다 (있는 결과 파일은 덮어쓰지 않고, 점수까지 난 run 은 건너뛴다).

확인용 (AI 호출 없음):
  --dry-run                                  실행할 명령과 폴더만 출력
  --aggregate-only 폴더1 폴더2 --summary-dir 새폴더   이미 있는 결과 폴더들을 run 으로 보고 채점·집계만 (--final-eval 불필요)

평가용 공고 본문과 정답은 이 스크립트가 출력하지 않는다. 하위 스크립트가 읽을 뿐이고, 여기서는 집계 숫자만 쓴다.
표준편차는 표본 표준편차(n-1)다. 실행이 1번이면 0 으로 적는다.
"""
import argparse
import json
import statistics
import subprocess
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tune_extract import OUT_EVAL, read_prompt  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = ROOT / "data/scripts"
METRICS = ["precision", "recall", "microF1", "typeMatchRate"]


def type_match(score):
    """둘 다 찾은 기술(tp) 중 필수·우대·기타 유형까지 같은 비율."""
    same = sum(n for k, n in score["confusion"].items() if k.split("->")[0] == k.split("->")[1])
    return round(same / score["tp"], 3) if score["tp"] else 0.0, same


def cost_of(pred_dir):
    """tune_extract.py 가 남긴 summary.json 에서 호출·토큰·실패·검사기가 버린 항목을 센다 (공고당 호출 1회, 재시도 없음)."""
    rows = json.loads((Path(pred_dir) / "summary.json").read_text(encoding="utf-8"))["postings"]
    ms = [r["ms"] for r in rows if r.get("ms") is not None]
    return {"calls": len(rows), "tokens": sum(r.get("tokens") or 0 for r in rows), "failed": sum(1 for r in rows if r["failed"]),
            "dropped": sum(r["dropped"] for r in rows), "avgLatencyMs": round(sum(ms) / len(ms)) if ms else None}


def run_metrics(score_json, pred_dir):
    """eval_extract.py --out 이 쓴 점수 파일 + 결과 폴더 → 한 run 의 숫자 (공고별 정답·기술명은 가져오지 않는다)."""
    ai = score_json["ai"]
    rate, same = type_match(ai)
    out = {"precision": ai["precision"], "recall": ai["recall"], "microF1": ai["microF1"], "typeMatchRate": rate,
           "tp": ai["tp"], "fp": ai["fp"], "fn": ai["fn"], "typeMatched": same,
           "noGoldFalsePositives": ai["noGoldFalsePositives"], **cost_of(pred_dir)}
    if "dictionary" in score_json:
        out["dictionaryF1"] = score_json["dictionary"]["microF1"]
    return out


def aggregate(runs):
    """run 별 숫자 목록 → 지표마다 평균·표본 표준편차·최소·최대, 호출·토큰 합과 평균."""
    def stat(key):
        v = [r[key] for r in runs]
        return {"mean": round(statistics.mean(v), 3), "std": round(statistics.stdev(v), 3) if len(v) > 1 else 0.0,
                "min": min(v), "max": max(v)}
    n = len(runs)
    out = {"runs": n, **{m: stat(m) for m in METRICS},
           "tp": stat("tp"), "fp": stat("fp"), "fn": stat("fn"), "noGoldFalsePositives": stat("noGoldFalsePositives"),
           "calls": {"total": sum(r["calls"] for r in runs), "perRun": [r["calls"] for r in runs]},
           "tokens": {"total": sum(r["tokens"] for r in runs), "meanPerRun": round(statistics.mean(r["tokens"] for r in runs)),
                      "perRun": [r["tokens"] for r in runs]},
           "failed": [r["failed"] for r in runs], "dropped": [r["dropped"] for r in runs]}
    dict_f1 = {r["dictionaryF1"] for r in runs if "dictionaryF1" in r}
    if dict_f1:
        out["dictionaryF1"] = sorted(dict_f1)[0] if len(dict_f1) == 1 else sorted(dict_f1)  # 사전 매칭은 결정적이라 한 값이어야 한다
    return out


def fmt(stat):
    return f"{stat['mean']:.3f} ± {stat['std']:.3f}"


def markdown(meta, runs, agg):
    lines = [f"# 공고 추출 공식 평가 ({meta['promptVersion']}, {meta['model']}, 평가용 20건, {agg['runs']}회)", "",
             f"- 실행일 {meta['date']}, 폴더 `{meta['folder']}`. 평균 ± 표본 표준편차(n-1).", "",
             "## 요약", "", "| 지표 | 평균 ± 표준편차 | 최소 ~ 최대 |", "|---|---|---|"]
    for m, label in [("precision", "정밀도"), ("recall", "재현율"), ("microF1", "micro F1"), ("typeMatchRate", "유형 일치율")]:
        lines.append(f"| {label} | {fmt(agg[m])} | {agg[m]['min']:.3f} ~ {agg[m]['max']:.3f} |")
    lines += ["", f"- tp {fmt(agg['tp'])} · fp {fmt(agg['fp'])} · fn {fmt(agg['fn'])} · 정답 없는 공고 오탐 {fmt(agg['noGoldFalsePositives'])}",
              f"- 호출 합계 {agg['calls']['total']}회, 토큰 합계 {agg['tokens']['total']:,} (run당 평균 {agg['tokens']['meanPerRun']:,}), "
              f"실패 {agg['failed']}, 검사기가 버린 항목 {agg['dropped']}"]
    if "dictionaryF1" in agg:
        lines.append(f"- 기술명 사전 매칭 F1 (결정적): {agg['dictionaryF1']}")
    lines += ["", "## run별", "",
              "| run | 정밀도 | 재현율 | micro F1 | 유형 일치율 | tp/fp/fn | 호출 | 토큰 | 실패 | 평균 지연(ms) |", "|---|---|---|---|---|---|---|---|---|---|"]
    for r in runs:
        lines.append(f"| {r['name']} | {r['precision']:.3f} | {r['recall']:.3f} | {r['microF1']:.3f} | {r['typeMatchRate']:.3f} "
                     f"({r['typeMatched']}/{r['tp']}) | {r['tp']}/{r['fp']}/{r['fn']} | {r['calls']} | {r['tokens']:,} | {r['failed']} | {r['avgLatencyMs']} |")
    return "\n".join(lines) + "\n"


def write_summary(base, meta, runs):
    agg = aggregate(runs)
    (base / "summary.json").write_text(json.dumps({**meta, "aggregate": agg, "runs": runs}, ensure_ascii=False, indent=2), encoding="utf-8")
    (base / "summary.md").write_text(markdown(meta, runs, agg), encoding="utf-8")
    return agg


def score(pred_dir, score_path, dry):
    cmd = [sys.executable, "-X", "utf8", str(SCRIPTS / "eval_extract.py"), "--pred", str(pred_dir), "--baseline", "--out", str(score_path)]
    return run(cmd, dry)


def run(cmd, dry):
    print("$", " ".join(cmd), flush=True)
    if dry:
        return 0
    return subprocess.run(cmd, cwd=ROOT).returncode


def main():
    parser = argparse.ArgumentParser(description="평가용 20건 공고 추출을 N번 돌려 채점·집계한다")
    parser.add_argument("--final-eval", action="store_true", help="평가용 실행 확인 (정답 확정 뒤, 프롬프트 고정 후). 실제 호출에 필요하다")
    parser.add_argument("--runs", type=int, default=3, help="반복 횟수 (기본 3)")
    parser.add_argument("--date", default=date.today().strftime("%Y%m%d"), help="폴더 이름의 날짜 YYYYMMDD (기본: 오늘)")
    parser.add_argument("--resume", action="store_true", help="끊긴 실행을 같은 폴더에서 이어 간다 (있는 파일은 덮어쓰지 않는다)")
    parser.add_argument("--dry-run", action="store_true", help="호출 없이 실행할 명령만 출력")
    parser.add_argument("--aggregate-only", nargs="+", metavar="DIR", help="이미 있는 결과 폴더들을 run 으로 채점·집계만 (AI 호출 없음)")
    parser.add_argument("--summary-dir", help="--aggregate-only 의 요약·점수 저장 폴더 (없어야 한다)")
    args = parser.parse_args()
    if args.runs < 1:
        parser.error("--runs 는 1 이상")
    if len(args.date) != 8 or not args.date.isdigit():
        parser.error("--date 는 YYYYMMDD")

    version, _ = read_prompt()
    meta = {"promptVersion": version, "model": "gpt-4o-mini", "date": args.date, "split": "EVAL"}

    if args.aggregate_only:
        if not args.summary_dir:
            parser.error("--aggregate-only 는 --summary-dir 가 필요하다")
        base = Path(args.summary_dir).resolve()  # 하위 스크립트는 cwd=ROOT 라 상대 경로는 먼저 절대 경로로 바꾼다
        if base.exists():
            parser.error(f"{base} 가 이미 있다. 덮어쓰지 않는다")
        dirs = [Path(d).resolve() for d in args.aggregate_only]
        provenance = []
        for d in dirs:
            if not (d / "summary.json").exists():
                parser.error(f"{d} 에 summary.json 이 없다 (tune_extract.py 결과 폴더가 아니다)")
            head = json.loads((d / "summary.json").read_text(encoding="utf-8"))
            provenance.append((head.get("promptVersion"), head.get("model")))
        if len(set(provenance)) > 1:
            parser.error(f"프롬프트 버전·모델이 다른 결과를 한 묶음으로 집계하지 않는다: {provenance}")
        meta["promptVersion"], meta["model"] = provenance[0]  # 지금 Java 프롬프트가 아니라 저장된 결과가 만들어진 값
        if not args.dry_run:
            base.mkdir(parents=True)
        runs = []
        for i, d in enumerate(dirs, 1):
            if run_failed := score(d, base / f"score{i}.json", args.dry_run):
                raise SystemExit(f"채점 실패 ({d}), 코드 {run_failed}")
            if not args.dry_run:
                runs.append({"name": f"run{i}", "source": str(d), **run_metrics(json.loads((base / f"score{i}.json").read_text(encoding="utf-8")), d)})
        if not args.dry_run:
            meta["folder"] = str(base)
            agg = write_summary(base, meta, runs)
            print(f"요약: {base / 'summary.md'}  F1 {fmt(agg['microF1'])}")
        return

    folder = f"{version}-final-{args.date}"
    base = OUT_EVAL / folder
    meta["folder"] = folder
    if base.exists() and not args.resume:
        parser.error(f"{base} 가 이미 있다. 덮어쓰지 않는다 (다른 --date 를 주거나, 끊긴 실행이면 --resume)")
    if args.resume and not base.exists():
        parser.error(f"{base} 가 없어 이어 갈 수 없다 (--resume 을 빼고 새로 시작)")
    if not args.dry_run and not args.final_eval:
        parser.error("평가용(EVAL) 실제 호출은 최종 평가 때만 돌린다. 맞으면 --final-eval 을 함께 준다")
    print(f"프롬프트 {version}, {args.runs}회, 폴더 {base}" + (" (이어 가기)" if args.resume else "") + (" [dry-run]" if args.dry_run else ""))

    runs = []
    for i in range(1, args.runs + 1):
        out = base / f"run{i}"
        score_path = out / "score.json"
        if args.resume and score_path.exists() and (out / "summary.json").exists():
            print(f"run{i}: 점수까지 있어 건너뛴다")
        else:
            cmd = [sys.executable, "-X", "utf8", str(SCRIPTS / "tune_extract.py"), "--split", "EVAL", "--final-eval", "--out-dir", str(out)]
            if args.resume:
                cmd.append("--skip-existing")
            if (code := run(cmd, args.dry_run)):
                raise SystemExit(f"run{i} 추출 실패(코드 {code}). 같은 폴더에서 --resume 으로 이어 갈 수 있다")
            if (code := score(out, score_path, args.dry_run)):
                raise SystemExit(f"run{i} 채점 실패(코드 {code}). --resume 으로 다시 채점한다")
        if not args.dry_run:
            runs.append({"name": f"run{i}", **run_metrics(json.loads(score_path.read_text(encoding="utf-8")), out)})
    if args.dry_run:
        print(f"[dry-run] 끝나면 {base / 'summary.json'}, {base / 'summary.md'} 를 쓴다")
        return
    agg = write_summary(base, meta, runs)
    print(f"요약: {base / 'summary.md'}  F1 {fmt(agg['microF1'])}")


if __name__ == "__main__":
    main()
