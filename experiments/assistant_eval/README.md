# 챗봇 Python 실험실

2026-12-09 · 이인지(WT-03) · 로컬 개발 중, 커밋·새 PR 없음

챗봇만 다룬다. Python/Jupyter에서 프롬프트와 평가를 개발하고 검증된 계약을 Spring/Vue에 반영한다. Python은 실험에 사용하며 별도 Python 운영 서버를 추가하지 않는다. 기존 서비스에는 인증·한도·AI 작업 상태·로그가 이미 있으므로 이를 재사용한다.

## 시작

이 폴더에서 PowerShell로 실행한다. 현재 로컬 `.venv`에 설치를 완료했다. 설치 버전은 requirements-lock.txt에 기록했다.

```powershell
.\.venv\Scripts\python.exe -m jupyterlab
```

VS Code를 사용한다면 노트북을 열고 커널의 Python 인터프리터를 이 폴더의 `.venv\Scripts\python.exe`로 선택한다. 시스템 커널 설치나 `.env` 복사는 필요 없다. 새 환경에서는 Python 3.12 이상으로 `python -m venv .venv` 후 `.venv\Scripts\python.exe -m pip install -r requirements.txt`를 실행한다.

새 환경에서 전용 커널 등록은 `.venv\Scripts\python.exe -m ipykernel install --prefix .venv --name assistant-eval --display-name "Python (챗봇 평가)"`로 한다. 설치 버전을 그대로 재현하려면 requirements.txt 대신 requirements-lock.txt를 사용한다.

## 파일과 개발 순서

1. [질문 30개](cases.json): 서비스 8·직무 8·자료 부족 5·범위 밖 5·주입 4. dev 23·holdout 7. 초기 작성 데이터이므로 독립 검수가 필요하다.
2. [고정 자료 8개](sources.json): 서비스 안내 스냅샷 5개·합성 직무 자료 3개. 운영 DB의 검색 결과나 실제 회사 정보를 나타내지 않는다.
3. [프롬프트 후보 3개](prompts.json): baseline-v1, grounded-v2, grounded-v3(12-13, 직무 관련 사실 부족 시 INSUFFICIENT_EVIDENCE 명시). 실호출 스크립트는 run_live.py. 모델·질문·자료·생성 옵션을 고정하고 프롬프트를 비교한다.
4. [평가 노트북](2026-12-09-챗봇-프롬프트-평가.ipynb): 위에서 아래로 실행한다. 기본 상태에서 네트워크·모델 호출은 없다.
5. [평가기](evaluation.py), [자동 검증 테스트](test_evaluation.py), [사람 평가 기준](rubric.md).

`python -m unittest -v`로 평가기와 [GMS 어댑터](provider.py)를 확인한다. 어댑터는 기존 Spring의 요청 형식에 맞춰 구현했고 가짜 transport로만 시험했다. 새 키와 새 호출 예산 확인 후 노트북에서 BASE_URL·MODEL·호출 예산을 지정하고 ENABLE_LIVE를 켠다. 키는 getpass 입력을 사용하며 채팅·노트북 셀·결과 파일에 넣지 않는다. 자동 재시도 없이 오류가 나면 배치를 중단한다. 결과 저장은 기본으로 꺼져 있다.

## 구현과 검증의 경계

실험 질문의 `expected_status`, `expected_evidence_any`, 검수 메모는 모델에게 보내지 않는다. 평가기의 ID·숫자 검사는 의미적 근거 일치나 완전한 환각 방지의 증명이 아니다. Spring의 숫자 검사와 Python의 정규식 검사도 완전히 같은 구현은 아니다. 반영 전 동일 사례를 양쪽에서 비교해야 한다.

기존 챗봇 연결 코드는 로컬 `.worktrees/wt03-assistant`의 `feature/WT-03-assistant-ai`에 보존했다. [PR #427](https://github.com/juhyung1/final_pjt/pull/427)은 사용자 요청으로 닫았고 병합하지 않았다. 이번 평가 자료는 저장소 루트에 새로 작성한 미커밋 파일이다.

## 현재 검증

- Python 평가기·어댑터 테스트 13건 통과, 실제 Jupyter 커널에서 노트북 검증과 코드 셀 7개 실행 통과(오프라인). 재현 명령은 `.venv\Scripts\python.exe verify_notebook.py`다. 실행본은 git 제외된 results 폴더에 둔다.
- 실제 모델 호출 0회. GMS 중단으로 프롬프트 품질·시간·토큰 비교는 미실행.
- 새 키 이후 dev 평가 → 오류 분석·프롬프트 수정 → holdout 평가 → 사람 검수 → 동일 입력의 Spring 계약 확인 → 실제 화면 요청/응답 검증 순서로 진행한다.

관련 기록: [챗봇 Python 실험 준비](../../docs/inji0212/changes/2026-12-09-챗봇-Python-평가-준비.md).
