공고 40건 CSV(job_posting·posting_requirement 칸)와 초기 데이터를 둔다.

| 폴더 | 내용 | Git |
|---|---|---|
| `raw/` | 공공데이터 원본 CSV | 제외 (용량) |
| `scripts/` | 원본 → 시드 변환 스크립트 | 포함 |
| `seed/dictionary_v1/` | 역량 사전 v1 시드 (CSV 5개 + `seed_dictionary_v1.sql`) | 포함 |
| `seed/postings_v1/` | 공고 40건 (W2-01). `postings_meta.csv` + `bodies/NN.txt` → `job_posting.csv`, `seed_postings_v1.sql` | 포함 |
| `seed/requirements_v1/` | 공고 40건의 요구 역량·기술 (`extract-v5` 추출 결과 + 사람 정답 필터) → `seed_requirements_v1.sql` | 포함 |
| `perf/` | NF1303 p95 측정용 시드(공고·글·경험 1,000건)·정리 SQL·측정 스크립트 (WT-03). 측정 전용 DB에서만 쓴다 | 포함 |

## 공고 40건 (`seed/postings_v1/`)

- 직무별 10건(백엔드·프론트엔드·데이터 엔지니어링·QA). 회사 채용 페이지에서 2026-12-01에 골랐다. 출처는 `source_url`에 있다.
- 본문은 `bodies/<id 두 자리>.txt`에 원문 그대로 붙여 넣는다. 지원 방법·담당자 연락처·이메일·전화번호는 지운다.
- 조정용(TUNE)·평가용(EVAL)은 스크립트가 직무별 5·5로 나눈다(고정 시드). 평가용 본문은 최종 평가 전에 프롬프트 조정에 쓰지 않는다.
- 학습·평가용 데이터다. 공고 본문의 권리는 각 회사에 있다.

```
python -I data/scripts/build_postings_v1.py
```

본문이 비었거나 이메일·전화번호가 남아 있으면 시드를 만들지 않고 해당 id를 알려 준다.

## 공고 40건 요구 역량·기술 (`seed/requirements_v1/`)

- 새 DB에는 기술·요구 역량이 0건이라 기술 검색·공백 분석·추천 일치율이 비어 보인다. 시연용으로 공고 40건(조정용 20 + 평가용 20)을 채운다.
- 입력은 `eval/extract_tune/extract-v5`·`eval/extract_eval/extract-v5`의 검사 통과 항목이다. 서버의 저장 규칙(기술 이름 대소문자 무시로 찾기·없으면 만들기, 공고 안 같은 기술 한 번)을 그대로 따른다.
- 사람 정답이 있는 30건(평가용 20 + 조정용 10)은 정답에 있는 기술만 넣고 유형도 정답을 따른다. 기술 이름은 `eval_extract.py`의 정규화·별칭과 A3 기술 별칭(`skill_alias_manual.csv`의 AUTO)으로 맞춘다. 정답이 없는 조정용 10건과 역량만 있는 항목은 v5 그대로다. 자세한 규칙·숫자: [결정 기록](../docs/juhyung1/decisions/2026-12-03-조정용-요구역량-시드.md#1205-40건-갱신-extract-v5--사람-정답-필터)
- 검수 상태는 `APPROVED`로 넣지만 항목마다 사람이 승인한 것은 아니다.
- 평가용 정답(`labels.csv`)에 평가용 20건이 모두 있어야 스크립트가 실행된다.
- 여러 번 넣어도 중복되지 않지만, 이전 시드가 넣은 행은 지워지지 않는다. 04번·05번 시드는 새 DB를 처음 띄울 때(`docker-entrypoint-initdb.d`) 넣는 용도다. 이미 이전 04번(조정용 20건·extract-v4)이 들어 있는 DB에 새 04번을 얹으면 이전 요구 행이 남아 섞인다(로컬 시험: 요구 388행). 시드를 새로 맞추려면 저장소 루트에서 `docker compose down -v`로 볼륨까지 지우고 `docker compose up -d`로 다시 띄운다.
- 05번(`skill_alias_v1/seed_skill_alias_v1.sql`)만 다시 넣는 것은 안전하다. 여러 번 넣어도 결과가 같고 이전 05번 위에 얹어도 오류가 없다. 다만 이전 05번이 넣은 별칭 중 이번에 빠진 것(Vue·OAuth·WebSocket 등)은 지워지지 않는다.

```
python -I -X utf8 data/scripts/build_requirements_tune_v1.py   # 옵션: --version extract-v5(기본) · --no-gold-filter · --tune-only
```

## 원본 받기 (`raw/`에 그대로 둔다)

- 한국산업인력공단 직무능력은행 NCS분류별 계좌 통계 정보 (공공데이터포털, 2025-09-14 기준) → `한국산업인력공단_직무능력은행 NCS분류별 계좌 통계 정보_20250914.csv`
- 한국고용정보원 구인표준직무기술서 (공공데이터포털, 2025-09-01 기준) → `한국고용정보원_구인표준직무기술서_20250901.csv`

## 시드 다시 만들기

```
python -I data/scripts/build_dictionary_v1.py
```

선정 기준과 직무별 역량은 `docs/08_역량사전_v1.md`에 있다. 시드 파일은 직접 고치지 않고 스크립트를 고친 뒤 다시 만든다.
