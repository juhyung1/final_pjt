공고 40건 CSV(job_posting·posting_requirement 칸)와 초기 데이터를 둔다.

| 폴더 | 내용 | Git |
|---|---|---|
| `raw/` | 공공데이터 원본 CSV | 제외 (용량) |
| `scripts/` | 원본 → 시드 변환 스크립트 | 포함 |
| `seed/dictionary_v1/` | 역량 사전 v1 시드 (CSV 5개 + `seed_dictionary_v1.sql`) | 포함 |
| `seed/postings_v1/` | 공고 40건 (W2-01). `postings_meta.csv` + `bodies/NN.txt` → `job_posting.csv`, `seed_postings_v1.sql` | 포함 |

## 공고 40건 (`seed/postings_v1/`)

- 직무별 10건(백엔드·프론트엔드·데이터 엔지니어링·QA). 회사 채용 페이지에서 2026-12-01에 골랐다. 출처는 `source_url`에 있다.
- 본문은 `bodies/<id 두 자리>.txt`에 원문 그대로 붙여 넣는다. 지원 방법·담당자 연락처·이메일·전화번호는 지운다.
- 조정용(TUNE)·평가용(EVAL)은 스크립트가 직무별 5·5로 나눈다(고정 시드). 평가용 본문은 최종 평가 전에 프롬프트 조정에 쓰지 않는다.
- 학습·평가용 데이터다. 공고 본문의 권리는 각 회사에 있다.

```
python -I data/scripts/build_postings_v1.py
```

본문이 비었거나 이메일·전화번호가 남아 있으면 시드를 만들지 않고 해당 id를 알려 준다.

## 원본 받기 (`raw/`에 그대로 둔다)

- 한국산업인력공단 직무능력은행 NCS분류별 계좌 통계 정보 (공공데이터포털, 2025-09-14 기준) → `한국산업인력공단_직무능력은행 NCS분류별 계좌 통계 정보_20250914.csv`
- 한국고용정보원 구인표준직무기술서 (공공데이터포털, 2025-09-01 기준) → `한국고용정보원_구인표준직무기술서_20250901.csv`

## 시드 다시 만들기

```
python -I data/scripts/build_dictionary_v1.py
```

선정 기준과 직무별 역량은 `docs/08_역량사전_v1.md`에 있다. 시드 파일은 직접 고치지 않고 스크립트를 고친 뒤 다시 만든다.
