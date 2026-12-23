// GitHub 연결(JL16b)·경험 기록의 GitHub 링크(JL16a) 타입. 근거: GithubConnectionDtos.java(ConnectionStatus·StartResponse),
// GithubLinkDtos.java(AddRequest·GithubLinkItem·GithubLinkListResponse), GithubOAuthService.CallbackResult, API 명세 v1.3 2.16·2.17절.
import type { FieldError } from './api'

/** 서버 GithubConnectionDtos.ConnectionStatus. 연결이 없으면 login·connectedAt 키가 오지 않는다. */
export interface RawGithubConnection {
  configured?: boolean
  connected?: boolean
  login?: string | null
  connectedAt?: string | null
}

/** 화면 모양. 연결이 없으면 login·connectedAt 은 빈 문자열이다. */
export interface GithubConnection {
  configured: boolean
  connected: boolean
  login: string
  connectedAt: string
}

/** POST /github/connection/start 응답. 서버 GithubConnectionDtos.StartResponse. */
export interface GithubStartResponse {
  authorizeUrl: string
}

/** 승인 결과 띠 색. */
export type GithubBannerTone = 'success' | 'info' | 'error'

export interface GithubBanner {
  tone: GithubBannerTone
  message: string
}

/** 승인 뒤 이동할 곳. 같은 사이트 경로는 화면 전환(route), 그 밖의 https 주소는 브라우저 이동(external). */
export interface GithubNavigationTarget {
  type: 'route' | 'external'
  to: string
}

/** 화면이 오류로 받는 값. ApiError 가 이 모양을 만족한다(테스트는 { status, code, message } 만 던진다). */
export interface GithubError {
  status?: number
  code?: string
  message?: string
  fieldErrors?: FieldError[]
  requestId?: string | null
}

/** S-33 화면 상태. connection 은 불러오기 전에는 null 이다. */
export interface GithubConnectionState {
  seq: number
  loading: boolean
  loadError: GithubError | null
  connection: GithubConnection | null
  starting: boolean
  disconnecting: boolean
  actionError: string
}

/** 링크 종류. 서버 GithubLinkUrl.Parsed 의 kind. */
export type GithubLinkKind = 'REPO' | 'PR'

/** 서버 GithubLinkDtos.GithubLinkItem. */
export interface RawGithubLink {
  id: number
  kind?: string | null
  owner?: string | null
  repo?: string | null
  number?: number | null
  url?: string | null
}

/** GET /experiences/{id}/github-links 응답. */
export interface RawGithubLinkList {
  items?: RawGithubLink[] | null
}

/** 화면 모양. number 는 PR 일 때만 있다. */
export interface GithubLink {
  id: number
  kind: GithubLinkKind
  owner: string
  repo: string
  number: number | null
  url: string
}

/** 서버 GithubLinkDtos.MyGithubLink: 내 링크와 붙어 있는 경험. */
export interface RawMyGithubLink extends RawGithubLink {
  experienceId: number
  experienceTitle?: string | null
}

/** 링크 모음 한 줄. 같은 주소가 붙은 경험을 모두 갖는다. */
export interface GithubLinkGroup {
  link: GithubLink
  experiences: { id: number; title: string }[]
}

/** 주소를 규칙대로 해석한 결과(GithubLinkUrl.Parsed 와 같다). */
export interface ParsedGithubUrl {
  kind: GithubLinkKind
  owner: string
  repo: string
  number: number | null
  url: string
}

/** 붙이기 전 검사 결과. 실패 code 는 서버와 같은 오류 코드다. */
export type GithubPrecheck = { ok: true; parsed: ParsedGithubUrl } | { ok: false; code: string }

/** S-08 "GitHub 근거" 카드 상태. */
export interface GithubLinkState {
  seq: number
  loading: boolean
  loadError: GithubError | null
  items: GithubLink[]
  adding: boolean
  removingId: number | null
  addError: string
  removeError: string
}
