# OWNERSHIP.md JL15·JL16 행 충돌 (rebase)

## 1. 한 줄 요약
JL15·JL16 테이블 PR을 origin/master(#209) 위로 rebase하다 `docs/OWNERSHIP.md`의 같은 행이 충돌했다. master 문구와 행을 살리고 이 PR의 링크만 더했다. WD-01 · 브랜치 `feature/WD-01-jl15-jl16-tables`.

## 2. 증상
`git rebase origin/master` → `CONFLICT (content): Merge conflict in docs/OWNERSHIP.md`. 코드 파일은 충돌 없음.

## 3. 조사 근거
- `git diff HEAD...origin/master --name-only`: master 쪽 변경은 문서뿐(#205 마감 일정, #209 JL15 결정 반영).
- 설계 문서 diff에서 `share_link`·`oauth_account`·`evidence_link` 칸 정의는 바뀌지 않았다(`POST /api/shares/{id}/renew` API만 추가, 새 행을 만들므로 스키마 영향 없음).

## 4. 원인
- 직접 원인: 두 브랜치가 OWNERSHIP의 JL15·JL16 행을 함께 고쳤다. master는 "결정 6개 모두 반영"으로 바꾸고 WBS 동기화 행을 더했고, 이 브랜치는 같은 행에 코드·테스트·변경 기록 링크를 더했다.
- 근본 원인: 설계 결정 반영 PR과 구현 PR이 같은 날 같은 색인 행을 고친다.

## 5. 시도와 결과
한쪽을 통째로 고르면 master의 결정 상태(6개 반영)나 이 PR의 링크 중 하나가 빠진다. 그래서 행을 합쳤다.

## 6. 해결과 검증
- 행 문구: master의 "결정 6개 모두 반영" + "테이블 반영", 링크는 이 PR의 `ExperienceService`·`ShareGithubTablesDeletionTest`·변경 기록 추가. master의 "JL15 이인지 결정 반영·WBS 상태 동기화" 행은 그대로 둔다.
- 검증: 충돌 표시 0개(`grep -c '<<<<<<<'` → 0), rebase 완료. master 쪽 변경이 문서뿐이라 백엔드 테스트 결과(480개, 실패 0)는 그대로 유효.

## 7. 개념 메모 · 재발 방지
- rebase 충돌은 "어느 쪽이 맞나"가 아니라 "두 변경의 의도를 모두 살리는가"로 푼다. 상태 문구는 최신(master), 링크는 합집합.
- 색인 파일(OWNERSHIP)은 PR 올리기 직전에 fetch해서 최신 문구 위에 고친다.
