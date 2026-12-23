// JL16a 경험 기록의 GitHub 근거 링크 규칙 (S-08 "GitHub 근거" 카드). 순수 함수와 상수만 둔다. Vue 도, 네트워크 코드도 없다.
// 주소 규칙은 백엔드 GithubLinkUrl.java 와 같다. 두 쪽은 backend/src/test/resources/github-url-cases.json 의 같은 예시표로 맞춘다
// (이 파일은 tests/github-link-rules.test.mjs, 백엔드는 GithubLinkUrlTest). 서버가 마지막 판단을 하므로 여기 검사는 미리 알려 주려는 것이다.
// 링크는 S-08 에 표시만 한다. 분석 점수·AI 브리핑·공유 화면에는 쓰지 않는다(설계 결정 5번).

import type {
  GithubError,
  GithubLink,
  GithubLinkGroup,
  GithubLinkKind,
  GithubPrecheck,
  ParsedGithubUrl,
  RawGithubLink,
  RawMyGithubLink,
} from '@/types/github'

/** 경험 하나에 붙일 수 있는 링크 수. 서버가 넘으면 409 LINK_LIMIT. */
export const MAX_GITHUB_LINKS = 10
/** 주소 전체 길이 상한. 서버도 300자를 넘으면 400 INVALID_GITHUB_URL. */
export const MAX_GITHUB_URL_LENGTH = 300

export const GITHUB_LINK_NOTE =
  '붙인 링크는 이 화면에만 보여요. 점수와 AI 브리핑에는 반영되지 않아요.'
export const GITHUB_LINK_HINT =
  '저장소 주소(https://github.com/owner/repo)나 PR 주소(https://github.com/owner/repo/pull/12)를 붙여 넣어요. 주소를 열어 확인하지는 않아요.'

/** 서버 오류 코드 → 화면 문구. 표에 없는 코드는 서버 message 를 그대로 쓴다. */
export const GITHUB_LINK_ERROR_MESSAGES: Record<string, string> = {
  INVALID_GITHUB_URL: 'GitHub 저장소 또는 PR 주소만 붙일 수 있어요',
  ALREADY_LINKED: '이미 붙인 링크예요',
  LINK_LIMIT: `링크는 ${MAX_GITHUB_LINKS}개까지예요`,
  VALIDATION_FAILED: 'GitHub 주소를 입력해 주세요',
  EXPERIENCE_NOT_FOUND: '기록을 찾을 수 없어요',
  GITHUB_LINK_NOT_FOUND: '링크를 찾을 수 없어요',
}

/** toApiError 결과를 화면 문구로. */
export function githubLinkErrorMessage(apiError: GithubError | null | undefined): string {
  const code = apiError?.code
  return (
    (code ? GITHUB_LINK_ERROR_MESSAGES[code] : undefined) ??
    apiError?.message ??
    '요청을 처리하지 못했어요.'
  )
}

// 주소에 있을 수 없는 글자: 공백·제어문자와 URI 에서 쓸 수 없는 글자(Java URI 가 거부하는 것). 잘못된 % 인코딩도 거부한다.
// 코드값으로 적는다(이스케이프가 섞이지 않게): 큰따옴표 < > 역슬래시 ^ 백틱 { | }
const FORBIDDEN = new Set([0x22, 0x3c, 0x3e, 0x5c, 0x5e, 0x60, 0x7b, 0x7c, 0x7d])
const hasIllegalChar = (text: string): boolean =>
  [...text].some((ch) => {
    const code = ch.codePointAt(0) ?? 0
    return /\s/.test(ch) || FORBIDDEN.has(code) || code <= 0x1f || code === 0x7f
  })
const BAD_PERCENT = /%(?![0-9A-Fa-f]{2})/
const PREFIX = /^https:\/\/github\.com(?=[/?#]|$)([^?#]*)/i
const PATH = /^\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})(?:\/pull\/([1-9][0-9]{0,8}))?$/
const GIT_SUFFIX = '.git'

/**
 * 규칙에 맞으면 정규화한 { kind, owner, repo, number, url }, 아니면 null.
 * 받는 것은 https://github.com/{owner}/{repo} 와 .../pull/{번호} 뿐이다. 앞뒤 공백·끝의 "/"·저장소 끝의 ".git"·쿼리·조각은 지운다.
 * 스킴·호스트의 대소문자는 소문자로 맞추고 owner·repo 는 입력 그대로 둔다. 사용자 정보·포트·다른 호스트·그 밖의 경로는 거부한다.
 */
export function parseGithubUrl(input: unknown): ParsedGithubUrl | null {
  if (typeof input !== 'string') return null
  const text = input.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')
  if (text === '' || text.length > MAX_GITHUB_URL_LENGTH) return null
  if (hasIllegalChar(text) || BAD_PERCENT.test(text)) return null
  if (text.indexOf('#') !== text.lastIndexOf('#')) return null // 조각 안에는 '#' 이 또 올 수 없다
  const prefix = PREFIX.exec(text)
  if (!prefix) return null
  let path = prefix[1]
  if (path.endsWith('/')) path = path.slice(0, -1)
  const match = PATH.exec(path)
  if (!match) return null
  const [, owner, matchedRepo, numberText] = match
  let repo = matchedRepo
  if (repo.endsWith(GIT_SUFFIX)) {
    if (numberText !== undefined) return null // owner/repo.git/pull/1 같은 주소는 GitHub 에 없다
    repo = repo.slice(0, -GIT_SUFFIX.length)
  }
  if (repo === '' || /^\.+$/.test(repo)) return null
  const base = `https://github.com/${owner}/${repo}`
  if (numberText === undefined) {
    return { kind: 'REPO', owner, repo, number: null, url: base }
  }
  return { kind: 'PR', owner, repo, number: Number(numberText), url: `${base}/pull/${numberText}` }
}

/** 링크 글자: owner/repo, PR 은 owner/repo#번호. 값은 모두 영문·숫자·.-_ 뿐이라 그대로 보여도 안전하다. */
export function linkLabel(item: Pick<GithubLink, 'owner' | 'repo' | 'kind' | 'number'>): string {
  const base = `${item.owner}/${item.repo}`
  return item.kind === 'PR' && item.number != null ? `${base}#${item.number}` : base
}

export const linkKindLabel = (kind: string): string => (kind === 'PR' ? 'PR' : '저장소')

/**
 * 링크로 열 주소. 서버가 준 주소도 다시 규칙에 맞춰 보고, 맞는 정규화 주소일 때만 링크로 쓴다(그 밖은 빈 문자열 = 링크 없음).
 * 화면은 이 값을 target="_blank" rel="noopener noreferrer" 로 연다.
 */
export function safeLinkHref(item: Pick<GithubLink, 'url'> | null | undefined): string {
  const parsed = parseGithubUrl(item?.url)
  return parsed && parsed.url === item?.url ? parsed.url : ''
}

/** 서버 응답 한 건을 화면 모양으로 맞춘다. number 는 PR 일 때만 있다. */
export function normalizeGithubLink(item: RawGithubLink): GithubLink {
  const kind: GithubLinkKind = item.kind === 'PR' ? 'PR' : 'REPO'
  return {
    id: item.id,
    kind,
    owner: item.owner ?? '',
    repo: item.repo ?? '',
    number: kind === 'PR' ? (item.number ?? null) : null,
    url: item.url ?? '',
  }
}

/** 내 링크 목록을 주소로 묶는다(대소문자 무시). 순서는 받은 순서(최근 순) 그대로다. */
export function groupGithubLinks(items: RawMyGithubLink[]): GithubLinkGroup[] {
  const groups = new Map<string, GithubLinkGroup>()
  for (const item of items) {
    const link = normalizeGithubLink(item)
    const key = link.url.toLowerCase()
    const group = groups.get(key) ?? { link, experiences: [] }
    group.experiences.push({ id: item.experienceId, title: item.experienceTitle ?? '' })
    groups.set(key, group)
  }
  return [...groups.values()]
}

/** 이미 붙인 링크 가운데 같은 정규화 주소가 있는지. 서버처럼 대소문자를 구분하지 않는다. */
export function hasGithubLink(items: Pick<GithubLink, 'url'>[], url: string): boolean {
  const wanted = String(url).toLowerCase()
  return items.some((item) => String(item.url).toLowerCase() === wanted)
}

export const githubLinkLimitReached = (items: unknown[] = []): boolean =>
  items.length >= MAX_GITHUB_LINKS

/**
 * 붙이기 전에 서버가 거절할 것을 미리 거른다(후보 선필터). 통과하면 { ok: true, parsed }, 아니면 { ok: false, code } 이고
 * code 는 서버와 같은 오류 코드라 같은 문구를 쓴다. 중복이 한도보다 먼저인 것도 서버와 같다.
 */
export function precheckGithubUrl(
  text: unknown,
  items: Pick<GithubLink, 'url'>[] = [],
): GithubPrecheck {
  if (typeof text !== 'string' || text.trim() === '')
    return { ok: false, code: 'VALIDATION_FAILED' }
  const parsed = parseGithubUrl(text)
  if (!parsed) return { ok: false, code: 'INVALID_GITHUB_URL' }
  if (hasGithubLink(items, parsed.url)) return { ok: false, code: 'ALREADY_LINKED' }
  if (githubLinkLimitReached(items)) return { ok: false, code: 'LINK_LIMIT' }
  return { ok: true, parsed }
}
