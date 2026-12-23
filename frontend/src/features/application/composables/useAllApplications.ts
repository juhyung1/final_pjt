import { reactive, ref } from 'vue'
import {
  applicationErrorMessage,
  buildApplicationPayload,
  listMyApplications,
  saveMyApplication,
} from '@/api/applications'
import { toApiError } from '@/api/http'
import type { Application } from '@/types/application'
import { applicationTarget, postingKey } from '../applicationBoard'

/** 저장할 공고. 지원 상태가 아직 없으면 application 이 null 이다. */
export interface ApplicationEditTarget {
  postingId?: number | null
  livePostingId?: number | null
  application: Application | null
}

/**
 * 내 지원 상태 전부(등록 공고 + 실시간 공고). 지원 관리(S-34)의 표와 관심 공고(S-21)의 메모가 함께 쓴다.
 * 서버 PUT 은 상태·메모·지원일을 통째로 바꾸므로, 하나만 고칠 때도 저장된 나머지 값을 함께 보낸다.
 */
export function useAllApplications() {
  const items = ref<Application[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref('')
  /** 저장 중인 공고의 key. 같은 공고를 겹쳐 저장하지 않게 칸을 잠근다. */
  const savingKeys = reactive(new Set<string>())
  let seq = 0

  async function load() {
    const mySeq = ++seq
    loading.value = true
    error.value = ''
    try {
      const found: Application[] = []
      for (let page = 0; ; page++) {
        const data = await listMyApplications({ page, includeLive: true })
        if (mySeq !== seq) return
        found.push(...data.content)
        if (!data.content.length || found.length >= data.totalElements) break
      }
      items.value = found
      loaded.value = true
    } catch (e) {
      if (mySeq === seq) error.value = applicationErrorMessage(toApiError(e))
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }

  const find = (posting: { postingId?: number | null; livePostingId?: number | null }) =>
    items.value.find((item) => postingKey(item) === postingKey(posting)) ?? null

  /** 고친 값만 바꿔 저장한다. 실패하면 화면에 보일 문구를, 성공하면 빈 글자를 돌려준다. */
  async function save(
    target: ApplicationEditTarget,
    patch: { status?: string; memo?: string },
  ): Promise<string> {
    const key = postingKey(target)
    if (savingKeys.has(key)) return ''
    savingKeys.add(key)
    try {
      const before = target.application
      const saved = await saveMyApplication(
        applicationTarget(target),
        buildApplicationPayload({
          status: patch.status ?? before?.status ?? 'PLANNED',
          memo: patch.memo ?? before?.memo ?? '',
          appliedAt: before?.appliedAt ?? '',
        }),
      )
      seq++ // 저장 전에 보낸 목록 응답이 늦게 와서 옛 값으로 덮지 않게 한다
      loading.value = false
      const exists = items.value.some((item) => postingKey(item) === key)
      items.value = exists
        ? items.value.map((item) => (postingKey(item) === key ? saved : item))
        : [saved, ...items.value]
      return ''
    } catch (e) {
      return applicationErrorMessage(toApiError(e))
    } finally {
      savingKeys.delete(key)
    }
  }

  return { items, loading, loaded, error, savingKeys, load, find, save }
}
