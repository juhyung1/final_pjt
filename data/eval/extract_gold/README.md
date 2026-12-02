# 공고 추출 정답 (평가용 20건)

05 문서 4.2의 최종 평가용 정답이다. 12/17~19에 임주형·유예린이 만든다. **그 전에는 평가용 공고 본문을 보지 않는다.**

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

## aliases.csv

`alias,canonical`. 표기가 다른 같은 기술(`스프링부트,Spring Boot`)을 하나로 센다. 대소문자·공백·`.`·`-`·`_`·`/` 차이는 따로 적지 않아도 같게 본다.

## 평가 순서 (12/17~19)

1. 정답 확정 (`labels.csv`, `aliases.csv`)
2. 고정한 프롬프트로 평가용 추출: `python -X utf8 data/scripts/tune_extract.py --split EVAL --final-eval` → `data/eval/extract_eval/<버전>/`
3. 채점: `python -X utf8 data/scripts/eval_extract.py --pred data/eval/extract_eval/<버전> --baseline --out data/eval/extract_eval/<버전>/score.json`
4. 05 문서 5.3 표·혼동행렬·실패 사례 채우기

사전 매칭 사전은 조정용 v4 결과의 기술 이름으로만 만든다 (평가용 정답에서 만들면 누설). 같은 기술의 다른 표기(`Spring Boot`·`스프링부트`)도 모두 남겨 본문에서 찾고, 찾은 뒤 `aliases.csv`로 합친다 (Codex PR #60 지적: 첫 표기만 남기면 사전 매칭 재현율이 낮게 나온다).

`tune_extract.py --report <버전> --split EVAL --final-eval`은 평가용 결과 폴더(`data/eval/extract_eval/`)를 읽는다 (Codex PR #60 지적: 처음엔 조정용 보고서를 덮어썼다).
