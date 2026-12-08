# 공고 추출 정답 (평가용 20건)

05 문서 4.2의 최종 평가용 정답이다. 임주형·유예린이 라벨링하는 날 만든다(WBS는 12/17~19였지만 12/03에 그 전에 하기로 했다, 날짜는 둘이 정한다). **라벨링을 시작하기 전에는 평가용 공고 본문을 보지 않는다.**

## 대상

평가용(`eval_split=EVAL`) 20건: 1·5·6·8·9 (백엔드), 11·14·15·16·20 (프론트엔드), 23·24·25·29·30 (데이터), 31·33·34·36·38 (QA).

## labels.csv

| 칸 | 값 |
|---|---|
| `posting_id` | 공고 id |
| `skill` | 본문에 적힌 기술 이름 하나 (도구·언어·프레임워크·서비스 등 고유한 이름). 기술이 하나도 없는 공고는 비운 줄 하나 |
| `requirement_type` | `REQUIRED`(자격 요건) · `PREFERRED`(우대) · `UNSPECIFIED`(기술 스택 소개 등 구분 없음) |
| `labeler` | `임주형` · `유예린` · `합의` |
| `note` | 판단이 애매했던 이유 (선택) |

- 기술 단위로 센다. 성격·태도·전공·연차·"원활한 커뮤니케이션" 같은 개념어는 기술이 아니다 (추출 프롬프트 v4 규칙과 같음).
- 같은 기술이 여러 곳에 나오면 한 줄로, 유형은 `REQUIRED` > `PREFERRED` > `UNSPECIFIED` 중 높은 것.
- 교차 라벨링: 직무마다 일부 공고를 둘이 따로 적고, 다른 줄은 합의해 `labeler=합의`로 확정한다.
- 예외: 공고 6번은 임주형이 단독으로 적는다(`labeler=임주형`). 교차 라벨·합의 대상에서 뺀다. 아래 "평가 전 노출 기록" 참고.

## 분담 (12/03 임주형 제안 · 유예린 확인)

| 방식 | 공고 | 적는 곳 |
|---|---|---|
| 교차 (직무마다 2건) | 1·5 · 11·14 · 23·24 · 31·33 (8건) | 두 사람이 따로 `labels_cross_임주형.csv`·`labels_cross_유예린.csv`(칸은 labels.csv와 같다). 상대 파일은 보지 않는다 |
| 합의 | 8·9 · 15·16·20 · 25·29·30 · 34·36·38 (11건) | 둘이 함께 보며 `labels.csv`, `labeler=합의` |
| 단독 | 6 | 임주형만 `labels.csv`, `labeler=임주형` |

- 교차는 첫 두 평가용 공고(6번 제외)를 기계적으로 골랐다. 고른 사람의 판단이 들어가지 않게 하려고.
- 교차 8건은 다 적은 뒤 `eval_extract.py --agreement`로 일치도(기술 집합 F1, 둘 다 적은 기술의 유형 일치율)를 재고, 다른 줄을 합의해 `labels.csv`(`labeler=합의`)에 넣는다. 교차 파일은 일치도 근거로 남긴다.
- `labels.csv`의 한 공고에 두 사람 줄이 섞이면 채점 스크립트가 멈춘다(합집합이 되는 것을 막는다).
- 작업지: `python -X utf8 data/scripts/make_label_sheets.py --labeler <이름> --final-label` → `data/eval/extract_gold/sheets/<이름>/`(git 제외). 공고마다 제목·본문·적을 곳·빈 표. `--final-label` 없이는 평가용 작업지를 만들지 않는다. 미리 확인은 `--check`(건수만)와 `--tune-sample <조정용 id> --out <폴더>`.

## aliases.csv

`alias,canonical`. 표기가 다른 같은 기술(`스프링부트,Spring Boot`)을 하나로 센다. 대소문자·공백·`.`·`-`·`_`·`/` 차이는 따로 적지 않아도 같게 본다.

## 평가 순서 (라벨링하는 날부터)

1. 정답 확정
   1. 작업지 만들기: `make_label_sheets.py --labeler 임주형 --final-label`, 유예린도 같게
   2. 작업지 "## 라벨" 표 채우기 (교차는 각자, 합의는 한쪽 폴더에만, 6번은 임주형). 기술이 없는 공고는 skill 칸에 `없음`
   3. `make_label_sheets.py --collect` → `labels_cross_임주형.csv`·`labels_cross_유예린.csv`·`labels.csv`(합의 11·단독 1). 사람마다 분담대로 작업지가 있는지 보고, 안 채운 작업지가 하나라도 있으면 쓰지 않고 알려 준다
   4. `eval_extract.py --agreement` → 다른 줄을 합의해 교차 8건을 `labels.csv`에 `labeler=합의`로 더한다 (이 뒤에 `--collect`를 다시 하면 `--force`가 필요하고, 더한 줄이 지워진다)
   5. 같은 기술의 다른 표기를 `aliases.csv`에
2. 고정한 프롬프트로 평가용 추출: `python -X utf8 data/scripts/tune_extract.py --split EVAL --final-eval` → `data/eval/extract_eval/<버전>/`
3. 채점: `python -X utf8 data/scripts/eval_extract.py --pred data/eval/extract_eval/<버전> --baseline --out data/eval/extract_eval/<버전>/score.json`
4. 05 문서 5.3 표·혼동행렬·실패 사례 채우기

공식 실행(12/17~19)은 2~3을 한 번에 하는 `python -X utf8 data/scripts/run_extract_final_eval.py --final-eval`로 한다. 날짜 붙인 새 폴더 `data/eval/extract_eval/<버전>-final-<날짜>/run1~3`에 3회 추출·채점하고 `summary.json`·`summary.md`에 평균 ± 표준편차를 쓴다(12/05 `extract-v5/`는 덮어쓰지 않고, 폴더가 있으면 거부). 호출 없이 명령만 보려면 `--dry-run`. 설계: [변경 기록](../../../docs/juhyung1/changes/2026-12-08-추출-공식-평가-실행-준비.md)

사전 매칭 사전은 조정용 v4 결과의 기술 이름으로만 만든다 (평가용 정답에서 만들면 누설). 같은 기술의 다른 표기(`Spring Boot`·`스프링부트`)도 모두 남겨 본문에서 찾고, 찾은 뒤 `aliases.csv`로 합친다 (Codex PR #60 지적: 첫 표기만 남기면 사전 매칭 재현율이 낮게 나온다).

연습 (12/03): 조정용 공고 10건으로 1~3을 가짜 라벨로 돌려 봤다. `--collect --sheets-dir <폴더> --gold-dir <폴더>`, `eval_extract.py --gold-dir <폴더> --rehearsal`로 실제 정답 폴더와 섞이지 않게 하고, 연습 정답에 평가용 공고가 있으면 멈춘다.

`tune_extract.py --report <버전> --split EVAL --final-eval`은 평가용 결과 폴더(`data/eval/extract_eval/`)를 읽는다 (Codex PR #60 지적: 처음엔 조정용 보고서를 덮어썼다).

## 평가 전 노출 기록

평가 전에 평가용 공고의 본문·추출 결과를 본 일을 적는다. 결과를 공개할 때 함께 밝힌다.

| 날짜 | 공고 | 누가·무엇을 | 영향 | 처리 |
|---|---|---|---|---|
| 2026-12-03 | 6 (백엔드) | 유예린이 통합 점검 중 로컬에서 AI 추출을 한 번 돌려 본문과 추출 결과를 봤다. 로컬 결과는 지웠다 | 프롬프트는 `extract-v4`로 고정된 뒤라 모델·프롬프트는 그대로다. 유예린의 6번 정답 판단만 오염됐다 | 6번 정답은 임주형 단독(`labeler=임주형`), 교차 라벨·합의에서 제외. 평가 20건은 유지 |

- 고르지 않은 방법: 6번을 평가에서 빼기(19건, 백엔드만 4건이 돼 직무 균형이 깨진다), 새 공고로 바꾸기(본문 수집·시드·분할 규칙을 다시 만들어야 하고 조정용은 이미 조정에 썼다).
- 감수한 단점: 6번 정답은 한 사람 판단이라 교차 검증이 없다.
- 다른 평가용 공고를 본 일이 있는지 유예린에게 확인을 요청했다(12/03).
- 재발 방지(12/03): 서버가 평가용 공고 추출을 409 `EVAL_POSTING_LOCKED`로 막는다(`app.ai.allow-eval-extract`, 기본 false). 최종 평가 스크립트는 서버를 거치지 않아 영향이 없다. A-01 화면에서 버튼을 끄는 안내는 이인지에게 제안했다.
