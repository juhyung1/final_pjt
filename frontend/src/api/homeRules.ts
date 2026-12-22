// 홈 응답 규칙(JL12, 순수 함수): 응답 필드 이름 맞추기와 안내 문구. Vue·네트워크 코드가 없어 node 테스트(tests/home-view.test.mjs)가 읽는다.
// GET /home 호출은 api/home.ts 에 있다. 경로는 API 명세 초안 v1.3 2.9절을 따른다.
// 응답은 백엔드 HomeDtos.HomeResponse 이고, 필드 이름은 normalizeHome 이 읽는 이름과 같다. 이름을 맞추는 곳은 normalizeHome 에 모아 둔다.
// 모양:
//   {
//     notices: [{ code, message?, experienceId?, experienceTitle?, experienceDate? }],   // 문자열 배열도 받는다
//     recentExperiences: [{ id, doneDate, type, task }],           // 최대 3건
//     ongoingExperiments: [{ id, task, status, jobRoleName, budgetMinutes }],
//     retroExperiments: [{ id, task, status, jobRoleName, budgetMinutes }],
//     savedPostings: [{ postingId | id, title, company, expiresAt, expired, applicationStatus, applicationMemo }]   // 최대 3건(지원 상태·메모는 없으면 null)
//   }
import type {
  Home,
  HomeExperience,
  HomeExperiment,
  HomeNotice,
  HomeNoticeCode,
  HomePosting,
  RawHome,
  RawHomeExperience,
  RawHomeExperiment,
  RawHomeNotice,
  RawHomePosting,
} from '@/types/home'
import { formatMonthDay } from '../utils/formatDate.ts'
import { isApplicationStatus } from './applicationRules.ts'

// 안내 문구 코드 → 화면 문구와 이동 위치. 서버가 코드만 주므로 문구는 화면이 정한다.
// to(notice) 가 돌려주는 값은 router.push 에 그대로 넘긴다.
export const NOTICE_CODES: Record<string, HomeNoticeCode> = {
  FIRST_EXPERIENCE: {
    text: '첫 경험을 기록해 볼까요?',
    actionLabel: '경험 기록하기',
    to: () => ({ name: 'ExperienceNew' }),
  },
  // 새 맞춤 공고(S-05 맞춤 공고 알림 띠). 건수와 목록은 서버가 주는 값이고 문구는 화면이 만든다(서버에는 아직 없음).
  NEW_MATCHED_POSTINGS: {
    text: '새 맞춤 공고가 도착했어요',
    actionLabel: '맞춤 공고 보기',
    to: () => ({ name: 'PostingList' }),
  },
  // 이미 저장한 기록의 체크아웃은 S-08(기록 상세)의 모달에서 남긴다. 기록 id 를 주면 그 기록에서 바로 열고, 없으면 기록 목록으로 보낸다.
  NEED_CHECKIN: {
    text: '체크아웃이 없는 경험이 있어요. 이 경험이 어땠는지 남겨 볼까요?',
    actionLabel: '체크아웃 남기기',
    to: (notice) =>
      notice.experienceId != null
        ? {
            name: 'ExperienceDetail',
            params: { id: String(notice.experienceId) },
            query: { checkin: 'new' },
          }
        : { name: 'ExperienceList' },
  },
}

/** 마지막 분석 뒤에 경험·체크아웃이 바뀌었을 때 홈 맨 위에 두는 안내. 서버 안내가 아니라 분석 상태(STALE·INVALIDATED)로 화면이 만든다. */
export const REANALYZE_NOTICE: HomeNotice = {
  key: 'NEED_REANALYSIS',
  code: 'NEED_REANALYSIS',
  text: '기록이 바뀌었어요. 다시 분석하면 추천이 더 정확해져요.',
  actionLabel: '다시 분석하기',
  to: { name: 'Analysis' },
  detail: '',
}

function list<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : []
}

// 체크아웃 안내가 어느 기록인지 알려 주는 글('12/20 · 제목'). 서버가 값을 주지 않으면 빈 문자열이다.
function checkinTarget(raw: RawHomeNotice): string {
  const date = raw.experienceDate ? formatMonthDay(raw.experienceDate) : ''
  const title = raw.experienceTitle?.trim() ?? ''
  return [date, title].filter(Boolean).join(' · ')
}

// 안내 문구 한 건. 알려진 코드는 화면 문구, 모르는 코드는 서버가 준 message 가 있을 때만 보여 주고 없으면 뺀다.
function normalizeNotice(item: RawHomeNotice | string, index: number): HomeNotice | null {
  const raw: RawHomeNotice = typeof item === 'string' ? { code: item } : (item ?? {})
  const code = String(raw.code ?? '')
  const known = NOTICE_CODES[code]
  const message = typeof raw.message === 'string' ? raw.message.trim() : ''
  if (!known && !message) return null
  const experienceId = raw.experienceId ?? null
  const matched = code === 'NEW_MATCHED_POSTINGS'
  const count = matched ? Math.max(0, Math.floor(Number(raw.count ?? 0))) : 0
  if (matched && count === 0) return null
  return {
    key: `${code || 'notice'}-${index}`,
    code,
    text: matched ? `새 맞춤 공고 ${count}건이 도착했어요` : known ? known.text : message,
    actionLabel: known?.actionLabel ?? '',
    to: known ? known.to({ experienceId }) : null,
    detail: matched
      ? list(raw.items).join(', ')
      : code === 'NEED_CHECKIN'
        ? checkinTarget(raw)
        : '',
  }
}

function normalizeExperience(item: RawHomeExperience): HomeExperience {
  return {
    id: item.id,
    doneDate: item.doneDate ?? '',
    type: item.type ?? '',
    task: item.task ?? '',
  }
}

function normalizeExperiment(item: RawHomeExperiment): HomeExperiment {
  return {
    id: item.id ?? item.experimentId ?? 0,
    task: item.task ?? '',
    status: item.status ?? 'IN_PROGRESS',
    jobRoleName: item.jobRoleName ?? '',
    budgetMinutes: item.budgetMinutes ?? null,
    taskKind: item.taskKind ?? '',
    stepsDone: item.stepsDone ?? null,
    stepsTotal: item.stepsTotal ?? null,
    nextAt: item.nextAt ?? null,
  }
}

// 저장 공고: 스크랩 모양({ id: 스크랩 id, postingId })이면 postingId 가 공고 id 이고, 공고 모양이면 id 가 공고 id 다.
function normalizePosting(item: RawHomePosting): HomePosting {
  return {
    id: item.postingId ?? item.livePostingId ?? item.id ?? 0,
    ...(item.livePostingId ? { livePostingId: item.livePostingId } : {}),
    title: item.title ?? '',
    company: item.company ?? '',
    expiresAt: item.expiresAt ?? null,
    // 서버가 정한 마감 여부. 없으면 null 이라 DeadlineBadge 가 날짜로 계산한다.
    expired: typeof item.expired === 'boolean' ? item.expired : null,
    // 내 공고 관리에 같은 공고가 있을 때만 서버가 채운다. 모르는 상태 값은 보이지 않게 null 로 둔다.
    applicationStatus: isApplicationStatus(item.applicationStatus) ? item.applicationStatus : null,
    applicationMemo:
      typeof item.applicationMemo === 'string' && item.applicationMemo.trim()
        ? item.applicationMemo.trim()
        : null,
  }
}

function matchedCountOf(items: (RawHomeNotice | string)[]): number {
  const found = items.find(
    (item) => typeof item !== 'string' && item.code === 'NEW_MATCHED_POSTINGS',
  )
  const count = typeof found === 'object' ? Number(found.count ?? 0) : 0
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
}

/** 응답 필드 이름을 한곳에서 맞춘다(여러 이름으로 와도 받는다). 없는 배열은 빈 배열로 둔다. */
export function normalizeHome(data: RawHome | null | undefined): Home {
  const d: RawHome = data ?? {}
  const retroExperiments = list(d.retroExperiments ?? d.retroTargets ?? d.needRetroExperiments).map(
    normalizeExperiment,
  )
  const retroIds = new Set(retroExperiments.map((e) => e.id))
  return {
    notices: list(d.notices ?? d.guides ?? d.messages)
      .map(normalizeNotice)
      .filter((notice): notice is HomeNotice => notice !== null),
    recentExperiences: list(d.recentExperiences ?? d.recentRecords).map(normalizeExperience),
    // 백엔드는 계획(PLANNED)만 ongoingExperiments 로 준다. 같은 실험이 두 목록에 오면 회고할 쪽에만 둔다.
    ongoingExperiments: list(d.ongoingExperiments ?? d.inProgressExperiments ?? d.activeExperiments)
      .map(normalizeExperiment)
      .filter((e) => !retroIds.has(e.id)),
    retroExperiments,
    savedPostings: list(d.savedPostings ?? d.scraps ?? d.scrapPostings).map(normalizePosting),
    strengthTags: list(d.strengthTags).filter((tag) => typeof tag === 'string' && tag.trim()),
    matchedCount: matchedCountOf(list(d.notices ?? d.guides ?? d.messages)),
  }
}
