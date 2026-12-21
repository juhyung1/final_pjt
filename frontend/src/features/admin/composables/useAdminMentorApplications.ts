import { computed, onMounted, ref } from 'vue'
import {
  approveMentorApplication,
  listMentorApplications,
  rejectMentorApplication,
  MENTOR_REJECT_REASON_MAX,
} from '@/api/mentorApplications'
import { toApiError } from '@/api/http'
import { lastMentorPage } from '../mentorApplicationPaging'
import type { AdminMentorApplication, MentorApplicationStatus } from '@/types/mentor'

export const MENTOR_APPLICATION_PAGE_SIZE = 20

export { MENTOR_REJECT_REASON_MAX }

/**
 * A-04 회원 권한 화면의 "멘토 신청" 구역(WT-07). 상태별로 목록을 읽고, 승인하거나 반려 사유를 적어 반려한다.
 * 반려는 확인 창 대신 그 줄 아래에 사유 입력칸을 펼친다. 이미 처리된 신청(다른 운영자가 먼저 처리, 409)이면 목록을 다시 읽는다.
 */
export function useAdminMentorApplications(options: { onApproved?: (userId: number) => void } = {}) {
  const status = ref<MentorApplicationStatus>('PENDING')
  const items = ref<AdminMentorApplication[]>([])
  const total = ref(0)
  const page = ref(0)
  const loading = ref(false)
  const loadFailed = ref(false)
  const busyId = ref<number | null>(null)
  const rejectingId = ref<number | null>(null)
  const reason = ref('')
  const notice = ref('')
  const failure = ref('')
  let seq = 0

  const totalPages = computed(() => lastMentorPage(total.value, MENTOR_APPLICATION_PAGE_SIZE) + 1)
  const reasonTooLong = computed(() => reason.value.trim().length > MENTOR_REJECT_REASON_MAX)

  async function load() {
    const mySeq = ++seq
    loading.value = true
    loadFailed.value = false
    try {
      const data = await listMentorApplications(
        status.value,
        page.value,
        MENTOR_APPLICATION_PAGE_SIZE,
      )
      if (mySeq !== seq) return
      items.value = data.content
      total.value = data.totalElements
      // 처리하는 사이 줄어 빈 쪽이 되면 마지막 쪽으로 옮겨 다시 읽는다.
      const last = lastMentorPage(data.totalElements, MENTOR_APPLICATION_PAGE_SIZE)
      if (!data.content.length && page.value > last) {
        page.value = last
        void load()
        return
      }
    } catch {
      if (mySeq !== seq) return
      items.value = []
      loadFailed.value = true
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }

  function setStatus(next: MentorApplicationStatus) {
    if (next === status.value) return
    status.value = next
    page.value = 0
    cancelReject()
    void load()
  }

  function movePage(next: number) {
    if (next === page.value || next < 0) return
    page.value = next
    cancelReject()
    void load()
  }

  function startReject(id: number) {
    rejectingId.value = id
    reason.value = ''
  }

  function cancelReject() {
    rejectingId.value = null
    reason.value = ''
  }

  async function run(id: number, action: () => Promise<void>, doneMessage: string) {
    if (busyId.value !== null) return
    busyId.value = id
    notice.value = ''
    failure.value = ''
    try {
      await action()
      notice.value = doneMessage
      cancelReject()
    } catch (error) {
      const apiError = toApiError(error)
      failure.value = apiError.message
      // 이미 처리됐거나 그사이 운영자가 된 회원이면 다시 눌러도 같은 오류다. 지금 상태로 목록을 맞춘다.
      if (
        apiError.code === 'MENTOR_APPLICATION_ALREADY_REVIEWED' ||
        apiError.code === 'ADMIN_ROLE_LOCKED'
      )
        cancelReject()
    } finally {
      busyId.value = null
      await load()
    }
  }

  const approve = (item: AdminMentorApplication) =>
    run(
      item.id,
      async () => {
        await approveMentorApplication(item.id)
        options.onApproved?.(item.userId) // 승인되면 회원 표의 역할도 맞춘다
      },
      `‘${item.nickname}’ 님을 멘토로 승인했어요.`,
    )

  function confirmReject(item: AdminMentorApplication) {
    if (reasonTooLong.value) return Promise.resolve()
    return run(
      item.id,
      () => rejectMentorApplication(item.id, reason.value),
      `‘${item.nickname}’ 님의 신청을 반려했어요.`,
    )
  }

  onMounted(load)
  return {
    status,
    items,
    total,
    page,
    totalPages,
    loading,
    loadFailed,
    busyId,
    rejectingId,
    reason,
    reasonTooLong,
    notice,
    failure,
    load,
    setStatus,
    movePage,
    startReject,
    cancelReject,
    approve,
    confirmReject,
  }
}
