"""JL05 공고 추출 공식 평가 실행기 (05 문서 4.2·4.4): 평가용(EVAL) 20건을 N번 돌려 채점하고 평균 ± 표준편차를 모은다.

한 번에 실행한다 (기본 3회, 공고당 GMS 호출 1회 = 약 60회):
  python -X utf8 data/scripts/run_extract_final_eval.py --final-eval

설정을 여럿 비교한다 (12/17 공식 평가: 05 문서 4.2). --config 를 여러 번 주면 설정마다 --runs 회씩 돌리고 한 폴더에 모아 비교한다:
  python -X utf8 data/scripts/run_extract_final_eval.py --final-eval --config v5-mini --config v6-mini --config v6-4o
  설정: v5-mini (extract-v5, gpt-4o-mini, temperature 0.2, 후처리 없음 = 예전 서버), v6-mini (extract-v6, gpt-4o-mini, 0, 허용 목록 후처리),
        v6-4o (extract-v6, gpt-4o, 0, 후처리 = 12/08 이후 서버 기본). 설정마다 공고당 호출 1회이므로 3설정×3회 = 약 180회.

결과 (12/05 폴더 extract-v5/ 는 건드리지 않는다. 같은 날 다시 돌리면 폴더가 있어 거부한다):
  data/eval/extract_eval/<프롬프트 버전>-final-<YYYYMMDD>/          (--config 없이: 현재 서버 기본 설정 하나)
    run1/ ... runN/      공고별 결과 json + summary.json (tune_extract.py) + score.json (eval_extract.py --baseline)
    summary.json         정밀도·재현율·micro F1·유형 일치율·호출·토큰의 실행별 값과 평균 ± 표준편차
    summary.md           같은 내용을 05 문서 5.3 에 옮기기 좋은 표로
  data/eval/extract_eval/extract-configs-final-<YYYYMMDD>/<설정>/   (--config 를 줄 때: 설정마다 위와 같은 구조)
    summary.json, summary.md   (바로 아래 폴더에) 설정끼리 비교 표: 평균 ± 표준편차, 호출·토큰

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
from tune_extract import OUT_EVAL, base_url_host, read_allowlist, read_prompt, run_settings  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = ROOT / "data/scripts"
METRICS = ["precision", "recall", "microF1", "typeMatchRate"]
# 비교할 설정 (tune_extract.py 의 --prompt-version·--model·--temperature). v6-4o 가 서버 기본 (AI_EXTRACT_MODEL 기본 gpt-4o, 12/08 공식 평가 결과)
CONFIGS = {
    "v5-mini": {"promptVersion": "v5", "model": "gpt-4o-mini", "temperature": 0.2},
    "v6-mini": {"promptVersion": "v6", "model": "gpt-4o-mini", "temperature": 0.0},
    "v6-4o": {"promptVersion": "v6", "model": "gpt-4o", "temperature": 0.0},
}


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


PROVENANCE_KEYS = ("promptVersion", "model", "temperature", "postProcess", "allowListDigest", "baseUrlHost")


def dir_provenance(d):
    """결과 폴더의 summary.json 과 공고별 결과 파일이 적은 설정 값들 (설정이 섞이면 서로 다른 값이 나온다)."""
    files = [d / "summary.json", *sorted(d.glob("[0-9]*.json"))]
    return [tuple(json.loads(f.read_text(encoding="utf-8")).get(k) for k in PROVENANCE_KEYS) for f in files]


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
    setting = f"{meta['promptVersion']}, {meta['model']}" + (f", temperature {meta['temperature']}" if meta.get("temperature") is not None else "")
    setting += ", 허용 목록 후처리" if meta.get("postProcess") else ""
    setting += f", 호스트 {meta['baseUrlHost']}" if meta.get("baseUrlHost") else ""
    lines = [f"# 공고 추출 공식 평가 ({setting}, 평가용 20건, {agg['runs']}회)", "",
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


def compare_markdown(meta, configs):
    """설정끼리 비교 표 (05 문서 5.3). configs: [(설정 이름, 설정 meta, aggregate)]."""
    lines = [f"# 공고 추출 공식 평가 설정 비교 (평가용 20건, 설정마다 {configs[0][2]['runs']}회)", "",
             f"- 실행일 {meta['date']}, 폴더 `{meta['folder']}`, 호출 호스트 {meta.get('baseUrlHost')}. 평균 ± 표본 표준편차(n-1).", "",
             "| 설정 | 프롬프트 | 모델 | temperature | 후처리 | 정밀도 | 재현율 | micro F1 | 유형 일치율 | 토큰/run | 실패 |",
             "|---|---|---|---|---|---|---|---|---|---|---|"]
    for name, cfg, agg in configs:
        lines.append(f"| {name} | {cfg['promptVersion']} | {cfg['model']} | {cfg['temperature']} | {'허용 목록' if cfg['postProcess'] else '-'} | "
                     f"{fmt(agg['precision'])} | {fmt(agg['recall'])} | {fmt(agg['microF1'])} | {fmt(agg['typeMatchRate'])} | "
                     f"{agg['tokens']['meanPerRun']:,} | {sum(agg['failed'])} |")
    return "\n".join(lines) + "\n"


def tune_flags(cfg):
    return ["--prompt-version", cfg["promptVersion"], "--model", cfg["model"], "--temperature", str(cfg["temperature"])]


def expected_provenance(cfg):
    """이 설정으로 지금 돌리면 결과 파일에 적히는 설정 값 (PROVENANCE_KEYS 순서)."""
    v6 = cfg["promptVersion"] == "v6"
    s = run_settings(read_prompt(cfg["promptVersion"])[0], cfg["model"], cfg["temperature"], v6, read_allowlist() if v6 else [],
                     base_url_host())
    return tuple(s[k] for k in PROVENANCE_KEYS)


def check_run_reusable(out, cfg, label):
    """--resume 으로 이미 끝난 run 을 건너뛰기 전에: 그 run 의 설정(요약·공고별 파일)이 지금 설정과 같지 않으면 거부한다."""
    found = set(dir_provenance(out))
    want = expected_provenance(cfg)
    if found != {want}:
        raise SystemExit(f"{label}: 저장된 결과의 설정이 지금과 달라 이어 갈 수 없다 (저장 {sorted(map(str, found))} ≠ 지금 {want}). 다른 --date 로 새로 돌린다")


def run_runs(base, cfg, args):
    """base/run1..runN 을 돌려 채점하고 run 별 숫자를 모은다 (--resume 이면 점수까지 난 run 은 건너뛴다)."""
    runs = []
    for i in range(1, args.runs + 1):
        out = base / f"run{i}"
        score_path = out / "score.json"
        if args.resume and score_path.exists() and (out / "summary.json").exists():
            check_run_reusable(out, cfg, f"{base.name}/run{i}")
            print(f"{base.name}/run{i}: 점수까지 있어 건너뛴다")
        else:
            cmd = [sys.executable, "-X", "utf8", str(SCRIPTS / "tune_extract.py"), "--split", "EVAL", "--final-eval",
                   "--out-dir", str(out), *tune_flags(cfg)]
            if args.resume:
                cmd.append("--skip-existing")
            if (code := run(cmd, args.dry_run)):
                raise SystemExit(f"{base.name}/run{i} 추출 실패(코드 {code}). 같은 폴더에서 --resume 으로 이어 갈 수 있다")
            if (code := score(out, score_path, args.dry_run)):
                raise SystemExit(f"{base.name}/run{i} 채점 실패(코드 {code}). --resume 으로 다시 채점한다")
        if not args.dry_run:
            runs.append({"name": f"run{i}", **run_metrics(json.loads(score_path.read_text(encoding="utf-8")), out)})
    return runs


def score(pred_dir, score_path, dry):
    cmd = [sys.executable, "-X", "utf8", str(SCRIPTS / "eval_extract.py"), "--pred", str(pred_dir), "--baseline", "--out", str(score_path)]
    return run(cmd, dry)


def run(cmd, dry):
    print("$", " ".join(cmd), flush=True)
    if dry:
        return 0
    return subprocess.run(cmd, cwd=ROOT).returncode


def run_configs(args):
    """--config 마다 --runs 회씩 돌려 base/<설정>/ 에 모으고 설정 비교 요약을 base/ 에 쓴다."""
    folder = f"extract-configs-final-{args.date}"
    base = OUT_EVAL / folder
    if base.exists() and not args.resume:
        raise SystemExit(f"{base} 가 이미 있다. 덮어쓰지 않는다 (다른 --date 를 주거나, 끊긴 실행이면 --resume)")
    if args.resume and not base.exists():
        raise SystemExit(f"{base} 가 없어 이어 갈 수 없다 (--resume 을 빼고 새로 시작)")
    if not args.dry_run and not args.final_eval:
        raise SystemExit("평가용(EVAL) 실제 호출은 최종 평가 때만 돌린다. 맞으면 --final-eval 을 함께 준다")
    calls = 20 * args.runs * len(args.config)
    print(f"설정 {args.config}, 설정마다 {args.runs}회, 폴더 {base}, 호출 약 {calls}회" + (" (이어 가기)" if args.resume else "")
          + (" [dry-run]" if args.dry_run else ""))
    results = []
    for name in args.config:
        cfg = {**CONFIGS[name], "postProcess": CONFIGS[name]["promptVersion"] == "v6"}
        label = read_prompt(cfg["promptVersion"])[0]
        meta = {"promptVersion": label, "model": cfg["model"], "temperature": cfg["temperature"],
                "postProcess": "allowlist-v1" if cfg["postProcess"] else None, "baseUrlHost": base_url_host(),
                "date": args.date, "split": "EVAL",
                "folder": f"{folder}/{name}", "config": name}
        runs = run_runs(base / name, CONFIGS[name], args)
        if not args.dry_run:
            results.append((name, {**cfg, "promptVersion": label}, write_summary(base / name, meta, runs)))
    if args.dry_run:
        print(f"[dry-run] 끝나면 {base / 'summary.json'}, {base / 'summary.md'} 를 쓴다")
        return
    top = {"date": args.date, "split": "EVAL", "folder": folder, "baseUrlHost": base_url_host()}
    (base / "summary.json").write_text(json.dumps({**top, "configs": {n: {"config": c, "aggregate": a} for n, c, a in results}},
                                                  ensure_ascii=False, indent=2), encoding="utf-8")
    (base / "summary.md").write_text(compare_markdown(top, results), encoding="utf-8")
    for name, _, agg in results:
        print(f"{name}: F1 {fmt(agg['microF1'])}")
    print(f"요약: {base / 'summary.md'}")


def self_test():
    """--aggregate-only 의 설정 섞임 검사 (AI 호출 없음)."""
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        a, b = Path(tmp) / "a", Path(tmp) / "b"
        for d, model in ((a, "gpt-4o-mini"), (b, "gpt-4o")):
            d.mkdir()
            meta = {"promptVersion": "extract-v6", "model": model, "temperature": 0.0, "postProcess": "allowlist-v1",
                    "allowListDigest": "abc", "baseUrlHost": "gms.ssafy.io"}
            (d / "summary.json").write_text(json.dumps(meta), encoding="utf-8")
            (d / "1.json").write_text(json.dumps(meta), encoding="utf-8")
        assert len(set(dir_provenance(a))) == 1 and len(set(dir_provenance(a) + dir_provenance(b))) == 2  # 모델이 다르면 두 값
        (a / "2.json").write_text(json.dumps({"promptVersion": "extract-v6", "model": "gpt-4o-mini"}), encoding="utf-8")  # 설정 정보가 빠진 공고 파일
        assert len(set(dir_provenance(a))) == 2  # 한 폴더 안에서 섞여도 걸린다
        # --resume: 끝난 run 의 설정이 지금과 다르면(호스트·모델 등) 거부, 같으면 통과
        cfg = {"promptVersion": "v5", "model": "gpt-4o-mini", "temperature": 0.2}
        want = dict(zip(PROVENANCE_KEYS, expected_provenance(cfg)))
        ok = Path(tmp) / "ok"
        ok.mkdir()
        for name in ("summary.json", "1.json"):
            (ok / name).write_text(json.dumps(want), encoding="utf-8")
        check_run_reusable(ok, cfg, "ok")
        for key, other in (("baseUrlHost", "api.openai.com"), ("model", "gpt-4o"), ("temperature", 0.0)):
            (ok / "1.json").write_text(json.dumps({**want, key: other}), encoding="utf-8")
            try:
                check_run_reusable(ok, cfg, "x")
                raise AssertionError(f"{key} 가 달라도 이어 가려 했다")
            except SystemExit as e:
                assert "달라" in str(e)
    print("self-test ok")


def main():
    parser = argparse.ArgumentParser(description="평가용 20건 공고 추출을 N번 돌려 채점·집계한다")
    parser.add_argument("--final-eval", action="store_true", help="평가용 실행 확인 (정답 확정 뒤, 프롬프트 고정 후). 실제 호출에 필요하다")
    parser.add_argument("--runs", type=int, default=3, help="반복 횟수 (기본 3, --config 면 설정마다)")
    parser.add_argument("--config", action="append", choices=sorted(CONFIGS), metavar="NAME",
                        help="비교할 설정 (여러 번 줄 수 있다): " + ", ".join(CONFIGS) + ". 없으면 현재 서버 기본 설정 하나")
    parser.add_argument("--date", default=date.today().strftime("%Y%m%d"), help="폴더 이름의 날짜 YYYYMMDD (기본: 오늘)")
    parser.add_argument("--resume", action="store_true", help="끊긴 실행을 같은 폴더에서 이어 간다 (있는 파일은 덮어쓰지 않는다)")
    parser.add_argument("--dry-run", action="store_true", help="호출 없이 실행할 명령만 출력")
    parser.add_argument("--aggregate-only", nargs="+", metavar="DIR", help="이미 있는 결과 폴더들을 run 으로 채점·집계만 (AI 호출 없음)")
    parser.add_argument("--self-test", action="store_true", help="설정 섞임 검사 자체 점검 (AI 호출 없음)")
    parser.add_argument("--summary-dir", help="--aggregate-only 의 요약·점수 저장 폴더 (없어야 한다)")
    args = parser.parse_args()
    if args.self_test:
        self_test()
        return
    if args.runs < 1:
        parser.error("--runs 는 1 이상")
    if len(args.date) != 8 or not args.date.isdigit():
        parser.error("--date 는 YYYYMMDD")

    if args.config and (args.aggregate_only or len(set(args.config)) != len(args.config)):
        parser.error("--config 는 중복 없이 주고, --aggregate-only 와 함께 쓰지 않는다")
    default = CONFIGS["v6-4o"]  # --config 없이: 현재 서버 기본 설정
    version, _ = read_prompt(default["promptVersion"])
    meta = {"promptVersion": version, "model": default["model"], "temperature": default["temperature"], "postProcess": "allowlist-v1",
            "baseUrlHost": base_url_host(), "date": args.date, "split": "EVAL"}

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
            provenance += dir_provenance(d)
        if len(set(provenance)) > 1:
            parser.error("설정(프롬프트 버전·모델·temperature·후처리·허용 목록·호스트)이 다른 결과를 한 묶음으로 집계하지 않는다: "
                         + "; ".join(sorted(map(str, set(provenance)))))
        # 지금 Java 프롬프트가 아니라 저장된 결과가 만들어진 값 (예전 결과는 temperature·postProcess 등이 없어 None)
        (meta["promptVersion"], meta["model"], meta["temperature"], meta["postProcess"], meta["allowListDigest"],
         meta["baseUrlHost"]) = provenance[0]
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

    if args.config:
        run_configs(args)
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

    runs = run_runs(base, default, args)
    if args.dry_run:
        print(f"[dry-run] 끝나면 {base / 'summary.json'}, {base / 'summary.md'} 를 쓴다")
        return
    agg = write_summary(base, meta, runs)
    print(f"요약: {base / 'summary.md'}  F1 {fmt(agg['microF1'])}")


if __name__ == "__main__":
    main()
