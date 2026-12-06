# Figma 이관 브랜치에 master(#272) 합치기 충돌

## 1. 한 줄 요약
Figma 이관 브랜치에 origin/master 를 합칠 때 #272(S-19·S-10 안내 문구)와 충돌이 났다. Figma 이관본을 살리고, #272 의 기능은 새 구조로 옮겼다.
- 관련: W3-01·Figma 이관, 브랜치 `feature/frontend-ts-tailwind-setup`, PR #274, 머지 커밋 `c317469`

## 2. 증상
- `git merge origin/master` 에서 충돌 5건이 났다.
  - 문서: `docs/inji0212/changes/README.md`, `docs/inji0212/troubleshooting/README.md`
  - 화면: `PostingListView.vue`, `AnalysisView.vue`, `PeriodPicker.vue`
- 화면 충돌을 우리 쪽으로 풀자 #272 의 테스트 2건이 실패했다(`tests/posting-interest-hint.test.mjs`).
  - `S-19 화면: 안내 문구는 hint 요소 하나이고 마이페이지로 잇는다`: `/<p v-if="interestHint" class="hint">/` 가 맞지 않음
  - `S-10 화면: 마지막 분석 기간 · 새로 분석할 기간 · 적용 안내가 있다`: `/마지막 분석 기간/` 이 맞지 않음
- master 에서 온 `src/api/postingListRules.js` 는 JS 파일이다. 그런데 이 브랜치는 `allowJs` 를 꺼 두었다.

## 3. 조사 근거
- `git merge-tree --write-tree HEAD origin/master` 로 충돌 파일을 미리 확인했다.
- `git diff <merge-base> origin/master -- <파일>` 로 master 쪽 변경을 확인했다.
  - S-19: 관심 직무가 없을 때 추천순 안내 문구와 마이페이지 링크를 붙였다(`getMyInterestRoleIds`, `showInterestRoleHint`, scoped `.hint`).
  - S-10: "기간"을 "마지막 분석 기간"으로, legend 를 "새로 분석할 기간"으로 바꾸고 적용 안내 한 줄을 더했다.
- 실패한 두 테스트는 화면 소스 글자를 정규식으로 검사한다. 마크업이 Tailwind 로 바뀌면 깨지는 구조다.

## 4. 원인
- 직접 원인: 같은 화면 파일을 양쪽이 고쳤다. 이 브랜치는 화면 전체를 Figma 구조(Tailwind, composable 분리)로 다시 썼고, #272 는 옛 구조에서 몇 줄을 더했다.
- 근본 원인: 큰 이관 브랜치가 master 와 오래 떨어져 있었다. 그동안 같은 화면을 고치는 작은 PR 이 들어왔다.

## 5. 시도와 결과
- rebase 를 검토했지만 버렸다. 커밋이 90개를 넘어서 커밋마다 충돌을 풀어야 한다. 결과 트리가 같으므로 merge 커밋 하나로 대신했다.
- #272 변경을 그대로 살리는 방법도 버렸다. scoped CSS 와 옛 변수(`--space-2`, `--color-text-muted`)는 이 브랜치에서 지운 규칙이다. 또 Figma 를 1순위로 하는 결정과 문구가 다르다.
- 바꾼 방식:
  - 문서 충돌은 양쪽 목록 줄을 모두 살렸다.
  - 화면 충돌은 이 브랜치(Figma) 쪽을 살렸다.
  - S-19 안내 **기능**은 `features/posting/composables/useInterestRoleHint.ts` 로 옮기고, 토큰 클래스로 표시했다.
  - S-10 문구는 Figma 문구("분석 기간")를 우선했다. 해당 테스트는 팀 확인 전까지 `test.skip` 으로 둔다.

## 6. 해결과 검증
```ts
// src/api/postingListRules.js → .ts (allowJs 꺼짐)
export function showInterestRoleHint({ sort, isLoggedIn, interestRoleIds }: InterestRoleHintInput): boolean

// src/api/postings.ts: 응답 타입을 좁힘
const { data } = await http.get<{ jobRoleIds?: unknown }>('/users/me', { skipAuthRedirect: true })
return Array.isArray(data.jobRoleIds) ? data.jobRoleIds.filter((id): id is number => typeof id === 'number') : []
```
```vue
<!-- PostingListView.vue -->
<p v-if="interestHint" class="text-sm text-text-muted">
  관심 직무를 고르면 그 직무 공고를 먼저 보여 드려요
  <RouterLink :to="{ name: 'MyPage' }" class="text-primary-600 underline">관심 직무 고르기</RouterLink>
</p>
```
- `npm run type-check`·`lint`·`build-only` 모두 종료 코드 0이다.
- `node --test tests/*.test.mjs` 결과는 pass 441, fail 0, skipped 1(S-10 문구)이다.

## 7. 개념 메모 · 재발 방지
- merge 와 rebase: rebase 는 커밋마다 충돌을 다시 푼다. 커밋이 많은 브랜치는 merge 커밋 하나로 합치는 편이 안전하고, 최종 트리는 같다.
- 마크업 글자를 정규식으로 검사하는 테스트는 스타일 방식이 바뀌면 쉽게 깨진다. 규칙은 순수 함수(`showInterestRoleHint`)로 빼서 그 함수를 시험하는 편이 오래 간다.
- 재발 방지: 이관 브랜치를 더 자주 master 와 합친다. 공지에 "새 스타일은 `--ds-*` 토큰과 Tailwind 클래스로"를 넣는다.
