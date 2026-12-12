# OWNERSHIP 색인 누락 (Codex P1)

1. 요약: PR #552, 브랜치 `feature/QA-share-og-preview`. 새 changes 문서를 만들고 `docs/OWNERSHIP.md`에 기능 행을 추가하지 않았다.
2. 증상: Codex P1 "Add the share-preview entry to the feature index". 핸드북은 기록을 추가하면 기능 색인 행을 갱신하도록 요구한다.
3. 조사: `docs/OWNERSHIP.md` 공유 관련 행(S-31·S-32)에는 index.html과 새 테스트가 없었다.
4. 원인: 작업 절차에서 README 두 곳만 링크하고 OWNERSHIP 색인을 빠뜨렸다.
5. 해결: OWNERSHIP에 "메신저 링크 미리보기" 행을 추가해 index.html, 테스트, Caddyfile, 변경 기록, 이 문서를 연결했다.
6. 검증: 링크 경로가 저장소 안 파일을 가리키는지 확인. 코드 변경 없음.
7. 개념·재발 방지: 기록 문서를 만들면 README(작성자별), changes/troubleshooting 목록, OWNERSHIP 세 곳을 함께 갱신한다.

## 2. master 병합 때 충돌 표식이 index.html에 그대로 커밋됨 (PR #552)

- **한 줄 요약**: master를 합치다 `frontend/index.html`에서 충돌이 났고, 해결 스크립트가 실패한 채 이어진 명령 때문에 `<<<<<<<`·`=======`·`>>>>>>>` 표식이 든 파일이 커밋·푸시됐다. 같은 PR에서 바로 고쳤다.
- **증상**: 병합 커밋 `e5584aec` 푸시 직후 `grep -c '^<<<<<<<'`가 2를 돌려줬다. `<title>`이 `fitroute`와 `Fitroute` 두 줄이었다.
- **원인(직접)**: 충돌을 풀려던 Python 한 줄 명령이 이 PC에 Python이 없어 실패했는데, 뒤따르는 `git add`·`commit`·`push`가 `&&`로 묶여 있지 않아 그대로 실행됐다.
- **원인(근본)**: 해결 결과를 확인(`grep`으로 표식 0개)하기 전에 커밋 명령을 같은 호출에 넣었다.
- **해결**: 제목은 master 쪽 `Fitroute`, og 태그는 이 PR 쪽을 남겨 고친 뒤(`6ebb5790`) 빌드(dist에 og:title 1개)와 `node --test` 928개 통과를 확인했다.
- **개념 메모·재발 방지**: 충돌 해결은 "표식 0개 확인 → 빌드·테스트 → 커밋" 순서로 하고, 확인 명령이 실패하면 커밋까지 가지 않도록 `&&`로 잇는다. 병합 커밋 직후에는 `grep -rn '^<<<<<<<' 변경 파일`을 습관으로 돌린다.
