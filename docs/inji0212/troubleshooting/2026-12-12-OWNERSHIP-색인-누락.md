# OWNERSHIP 색인 누락 (Codex P1)

1. 요약: PR #552, 브랜치 `feature/QA-share-og-preview`. 새 changes 문서를 만들고 `docs/OWNERSHIP.md`에 기능 행을 추가하지 않았다.
2. 증상: Codex P1 "Add the share-preview entry to the feature index". 핸드북은 기록을 추가하면 기능 색인 행을 갱신하도록 요구한다.
3. 조사: `docs/OWNERSHIP.md` 공유 관련 행(S-31·S-32)에는 index.html과 새 테스트가 없었다.
4. 원인: 작업 절차에서 README 두 곳만 링크하고 OWNERSHIP 색인을 빠뜨렸다.
5. 해결: OWNERSHIP에 "메신저 링크 미리보기" 행을 추가해 index.html, 테스트, Caddyfile, 변경 기록, 이 문서를 연결했다.
6. 검증: 링크 경로가 저장소 안 파일을 가리키는지 확인. 코드 변경 없음.
7. 개념·재발 방지: 기록 문서를 만들면 README(작성자별), changes/troubleshooting 목록, OWNERSHIP 세 곳을 함께 갱신한다.
