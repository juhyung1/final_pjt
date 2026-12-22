import { computed, onMounted, reactive, ref, watch } from 'vue'
import { applyForMentor, fetchMyMentorApplication } from '@/api/mentorApplications'
import { toApiError } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { useNotifications } from '@/features/notification/composables/useNotifications'
import type { MentorApplicationForm, MyMentorApplication } from '@/types/mentor'
import {
  hasErrors,
  hasNewMentorResult,
  hasNewMentorRoleChange,
  mentorApplyErrorMessage,
  mentorCardMode,
  validateMentorForm,
  type MentorFormErrors,
} from '../mentorApplicationForm'

/** 마이페이지 "멘토 신청" 카드의 상태. 내 최근 신청을 읽고, 신청하고, 결과(대기·반려 사유)를 보여 준다. */
export function useMentorApplication() {
  const auth = useAuthStore()
  const latest = ref<MyMentorApplication | null>(null)
  const loaded = ref(false)
  const loadFailed = ref(false)
  const submitting = ref(false)
  const form = reactive<MentorApplicationForm>({ field: '', career: '', intro: '' })
  const errors = ref<MentorFormErrors>({})
  const message = ref('')

  const mode = computed(() => mentorCardMode(auth.user?.role, latest.value))

  async function load() {
    loadFailed.value = false
    try {
      latest.value = await fetchMyMentorApplication()
    } catch {
      loadFailed.value = true
    } finally {
      loaded.value = true
    }
  }

  async function submit() {
    if (submitting.value) return
    errors.value = validateMentorForm(form)
    message.value = ''
    if (hasErrors(errors.value)) return
    submitting.value = true
    try {
      latest.value = await applyForMentor({ ...form })
      form.field = form.career = form.intro = ''
    } catch (error) {
      const apiError = toApiError(error)
      if (apiError.code === 'MENTOR_APPLICATION_PENDING') await load()
      message.value = mentorApplyErrorMessage(apiError.code, apiError.message)
    } finally {
      submitting.value = false
    }
  }

  // 이 화면을 연 채로 신청 결과 알림(반려·승인·회수)이 오면 카드가 옛 상태에 머물지 않게 다시 읽는다.
  const { items: notifications } = useNotifications()
  let knownIds = new Set(notifications.value.map((item) => item.id))
  watch(notifications, (list) => {
    const fresh = hasNewMentorResult(list, knownIds)
    // 승인·회수는 역할이 바뀐 것이라 카드가 쓰는 세션의 role 도 서버 값으로 맞춘다.
    if (hasNewMentorRoleChange(list, knownIds)) void auth.refreshUser()
    knownIds = new Set(list.map((item) => item.id))
    if (fresh) void load()
  })

  onMounted(load)
  return { latest, loaded, loadFailed, submitting, form, errors, message, mode, load, submit }
}
