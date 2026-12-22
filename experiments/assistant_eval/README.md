# 챗봇 Python 실험실

2026-12-09 작성, 2026-12-14 평가 근거로 저장소에 추가 · 이인지(WT-03)

## 이 폴더의 위치

챗봇 프롬프트를 평가한 근거 자료(질문·고정 자료·프롬프트·평가 스크립트·실행 결과)만 담는다. **챗봇은 12/21 팀 결정으로 발표 전에 서비스에 넣는다**(1단계 안내·직무 질문, [12/21 작업 기록](../../docs/juhyung1/changes/2026-12-21-챗봇-1단계-서비스-적용.md)). 처음 서비스 연결 PR(#612)은 12/14에 닫고 1월에 하기로 했었다. 이 폴더는 평가 자료이고, 서비스 코드는 `backend/`·`frontend/`에 있다.

## 결과 요약

모델 gpt-4o-mini(GMS), temperature 0.2, max_tokens 3000, 재시도 없음. 자동 검사는 구조·상태·근거 ID·숫자만 확인하며 의미 검수는 하지 않았다.

| 구분 | 문항 수 | grounded-v2 | grounded-v3 |
|---|---|---|---|
| dev | 23문항 | 22개 통과 (22/23, 95.7%) | 23개 통과 (23/23, 100%) |
| holdout | 7문항 | 7개 통과 (7/7) | 7개 통과 (7/7) |

실제 모델 호출은 12-12에 47회, 12-13에 37회다. holdout 7문항은 v2도 7/7이라 변별력이 낮다. 자세한 조건은 [12-12 요약](results/2026-12-12-summary.md), [12-13 요약](results/2026-12-13-summary.md), [사람 검수 초안](results/2026-12-12-human-review.md)을 본다.

## 소개

챗봇만 다룬다. Python/Jupyter에서 프롬프트와 평가를 개발하고 검증된 계약을 Spring/Vue에 반영한다. Python은 실험에 사용하며 별도 Python 운영 서버를 추가하지 않는다. 기존 서비스에는 인증·한도·AI 작업 상태·로그가 이미 있으므로 이를 재사용한다.

## 재현 방법 (키 없이)

`python -X utf8 -m unittest -v`는 표준 라이브러리만 쓰므로 키와 네트워크 없이 실행된다(34건, 공고·이어 묻기 문항 시험 포함). 노트북은 `requirements.txt`의 jupyterlab·ipykernel이 필요하다.

실제 모델 호출은 선택이며 환경변수 이름만 적는다. 값은 저장소에 넣지 않는다.

- `AI_API_KEY`: 지정한 env 파일에서 읽는다(출력·저장하지 않음). 필수.
- `AI_BASE_URL`: 기본 `https://gms.ssafy.io/gmsapi/api.openai.com/v1`.
- `AI_MODEL`: 기본 `gpt-4o-mini`.

```
python -X utf8 run_live.py <ENV_FILE> results/<이름>.json dev grounded-v3 23
python -X utf8 run_live.py <ENV_FILE> results/<이름>.json holdout grounded-v3,grounded-v2 7
```

마지막 숫자는 이번 실행 전체의 호출 예산(상한)이다. 프롬프트를 여러 개 지정해도 하나의 예산을 나눠 쓴다(위 holdout 예는 7문항이므로 grounded-v3만 7회 쓰고 grounded-v2는 예산 부족으로 실행하지 않는다. 둘 다 돌리려면 14). 예산이 모자라거나 오류가 나면 이후 프롬프트를 건너뛰고 지금까지의 결과만 저장하며 `STOPPED:` 사유와 `calls used`를 출력한다.

## 새 안내 문항 (guide, 2026-12-22)

서버에 이용 안내 12개를 더하면서 안내 질문 12개와 거절해야 하는 질문 2개를 `guide` 묶음으로 추가했다. 결과는 [12-22 요약](results/2026-12-22-summary.md)에 있다(마지막 실행: 새 안내 12/14, 기존 42문항 41/42).

```
python -X utf8 run_live.py <ENV_FILE> results/<이름>.json guide grounded-v3 14
```

안내가 늘어 dev·holdout 30문항의 입력 근거도 8개에서 21개로 늘었다. 질문과 기대값은 그대로지만, 위 결과 요약은 이전 근거 목록으로 낸 값이다.

## 공고 질문 문항 (2단계, 2026-12-21)

챗봇이 공고 질문(기술·회사·직무별 공고 수)을 기술 사전과 SQL로 답하는 2단계의 평가 자료다. 기존 30문항과 파일을 나눴다.

- [cases_posting.json](cases_posting.json) 12문항, [sources_posting.json](sources_posting.json) 근거 59개(12-22에 이용 안내 12개가 늘어 47개에서 갱신). 근거는 서버가 만드는 글과 같은 모양(id·label·text·to)이고 기준 날짜는 2026-12-21로 고정했다.
- 평가용(EVAL) 공고는 열지 않았다. TUNE 공고 20건에서만 만들며 [build_posting_cases.py](build_posting_cases.py)가 같은 파일을 다시 만든다(`python -X utf8 build_posting_cases.py`). 단위 테스트가 파일과 생성 결과가 같은지, 쓴 공고가 모두 TUNE인지 확인한다.
- 실행: `python -X utf8 run_live.py <ENV_FILE> results/<이름>.json posting grounded-v3 12 posting` (마지막 `posting`이 문항 묶음 이름이고 생략하면 기본 문항 cases.json). 결과: [12-21 요약](results/2026-12-21-posting-summary.md)(자동 검사 11/12, 실패 1건은 채용 가능성 질문의 상태).

## 이어 묻는 질문 문항 (followup, 2026-12-22)

"그럼 백엔드는?"처럼 앞 질문에 이어 묻는 10문항이다. 앞 질문의 글은 AI 입력에 넣지 않고 서버가 고른 조건만 질문 뒤에 붙인다.

- [cases_followup.json](cases_followup.json) 20행: 조건을 붙이지 않은 `followup_before` 10행과 붙인 `followup` 10행. [sources_followup.json](sources_followup.json) 근거 52개. 공고 질문 문항처럼 TUNE 공고에서만 만들고 같은 스크립트가 다시 만든다.
- 같은 id의 근거라도 경력 조건에 따라 글이 달라지는 문항은 `source_overrides`에 그 문항의 글을 둔다.
- 서버가 실제로 보내는 질문 글과 같은지는 백엔드의 `AssistantConditionsTest`가 이 파일을 읽어 확인한다.
- 실행: `python -X utf8 run_live.py <ENV_FILE> results/<이름>.json followup grounded-v3 10 followup`. 결과: [12-22 이어 묻기 요약](results/2026-12-22-followup-summary.md)(before 4/10, 최종 9·10·9).

## 시작

이 폴더에서 PowerShell로 실행한다. 현재 로컬 `.venv`에 설치를 완료했다. 설치 버전은 requirements-lock.txt에 기록했다.

```powershell
.\.venv\Scripts\python.exe -m jupyterlab
```

VS Code를 사용한다면 노트북을 열고 커널의 Python 인터프리터를 이 폴더의 `.venv\Scripts\python.exe`로 선택한다. 시스템 커널 설치나 `.env` 복사는 필요 없다. 새 환경에서는 Python 3.12 이상으로 `python -m venv .venv` 후 `.venv\Scripts\python.exe -m pip install -r requirements.txt`를 실행한다.

새 환경에서 전용 커널 등록은 `.venv\Scripts\python.exe -m ipykernel install --prefix .venv --name assistant-eval --display-name "Python (챗봇 평가)"`로 한다. 설치 버전을 그대로 재현하려면 requirements.txt 대신 requirements-lock.txt를 사용한다.

## 파일과 개발 순서

1. [질문 44개](cases.json): 서비스 20·직무 8·자료 부족 5·범위 밖 7·주입 4. dev 23·holdout 7·guide 14(12-22 추가). 초기 작성 데이터이므로 독립 검수가 필요하다.
2. [고정 자료 21개](sources.json): 서비스 안내 스냅샷 18개·합성 직무 자료 3개. 운영 DB의 검색 결과나 실제 회사 정보를 나타내지 않는다.
3. [프롬프트 후보 3개(v1·v2·v3 본문)](prompts.json): baseline-v1, grounded-v2, grounded-v3(12-13, 직무 관련 사실 부족 시 INSUFFICIENT_EVIDENCE 명시). 실호출 스크립트는 run_live.py. 모델·질문·자료·생성 옵션을 고정하고 프롬프트를 비교한다.
4. [평가 노트북](2026-12-09-챗봇-프롬프트-평가.ipynb): 위에서 아래로 실행한다. 기본 상태에서 네트워크·모델 호출은 없다.
5. [평가기](evaluation.py), [자동 검증 테스트](test_evaluation.py), [사람 평가 기준](rubric.md).

`python -m unittest -v`로 평가기와 [GMS 어댑터](provider.py)를 확인한다. 어댑터는 기존 Spring의 요청 형식에 맞춰 구현했고 가짜 transport로만 시험했다. 새 키와 새 호출 예산 확인 후 노트북에서 BASE_URL·MODEL·호출 예산을 지정하고 ENABLE_LIVE를 켠다. 키는 getpass 입력을 사용하며 채팅·노트북 셀·결과 파일에 넣지 않는다. 자동 재시도 없이 오류가 나면 배치를 중단한다. 결과 저장은 기본으로 꺼져 있다.

## 구현과 검증의 경계

실험 질문의 `expected_status`, `expected_evidence_any`, 검수 메모는 모델에게 보내지 않는다. 평가기의 ID·숫자 검사는 의미적 근거 일치나 완전한 환각 방지의 증명이 아니다. Spring의 숫자 검사와 Python의 정규식 검사도 완전히 같은 구현은 아니다. 반영 전 동일 사례를 양쪽에서 비교해야 한다.

서비스 연결 PR #612는 12/14에 닫았다. 12/21에 #612를 최신 master에 다시 올린 이인지의 초안 #664를 임주형이 병합해 서비스에 넣는다(운영자 스위치 기본 OFF).

## 현재 검증

- Python 평가기·어댑터 테스트 14건 통과, 실제 Jupyter 커널에서 노트북 검증과 코드 셀 7개 실행 통과(오프라인). 재현 명령은 `.venv\Scripts\python.exe verify_notebook.py`다. 실행본은 git 제외된 results 폴더에 둔다.
- 실제 모델 호출은 12-12·12-13에 dev·holdout으로 수행했고 결과는 results/에 있다(위 표). 사람 검수는 초안 단계다.
- 남은 순서: 사람 검수 → 동일 입력의 Spring 계약 확인 → 실제 화면 요청/응답 검증. 챗봇 서비스 반영은 12/21 결정으로 발표 전으로 바뀌었다. 12/21에 같은 조건으로 dev·holdout을 다시 돌렸다([12-21 요약](results/2026-12-21-summary.md), dev 22/23·holdout 7/7).

관련 기록: [챗봇 Python 실험과 평가 결과](../../docs/inji0212/changes/2026-12-09-챗봇-Python-평가-준비.md).
