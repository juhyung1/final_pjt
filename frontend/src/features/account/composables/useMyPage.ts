import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import {
  getMyAccount,
  getMyProfile,
  saveInterestRoles,
  saveMyProfile,
  updateMyAccount,
  withdrawAccount,
} from '@/api/users'
import { useAuthStore } from '@/stores/auth'
import type { JobRole } from '@/types/jobRole'
import type { AccountForm } from '@/types/user'
import { loadMyPage } from '../loadMyPage'
import { emptyProfileForm, profileToForm, profileToPayload } from '../profileForm'

/**
 * S-03 마이페이지. 내 정보·실험 제약(프로필)·관심 직무는 따로 불러오고 따로 저장한다.
 * 한 영역이 못 불러와도 다른 영역은 저장할 수 있게 영역마다 loaded 를 둔다(loadMyPage).
 */
export function useMyPage() {
  const router = useRouter()
  const auth = useAuthStore()

  const account = reactive<AccountForm>({
    loginId: '',
    nickname: '',
    learningStage: '',
    jobRoleIds: [],
  })
  const profile = reactive(emptyProfileForm())
  const userId = computed(() => auth.user?.id ?? 0)
  const roles = ref<JobRole[]>([])
  const accountLoaded = ref(false)
  const profileLoaded = ref(false)
  const rolesLoaded = ref(false)
  const legacyGoal = ref('')
  // 마지막으로 저장에 성공한 영역. 그 카드에만 "저장했어요"가 보인다.
  const savedSection = ref<'account' | 'profile' | 'roles' | ''>('')
  const error = ref('')
  // 닉네임 중복(409 NICKNAME_DUPLICATE)은 페이지 위 문구가 아니라 닉네임 칸 아래에 보인다. 닉네임을 고치면 지운다.
  const nicknameError = ref('')
  watch(
    () => account.nickname,
    () => {
      nicknameError.value = ''
    },
  )
  // 저장 요청이 진행 중인 영역. 그 카드의 저장 버튼에 스피너가 돈다.
  const savingSection = ref<'account' | 'profile' | 'roles' | ''>('')
  const loggingOut = ref(false)

  const showWithdrawal = ref(false)
  const password = ref('')
  const withdrawing = ref(false)
  // 구글 가입 회원(GOOGLE)은 비밀번호 대신 구글 재인증으로 탈퇴한다(useGoogleReauth).
  const loginType = ref<'PASSWORD' | 'GOOGLE'>('PASSWORD')

  // 저장 동작을 감싼다: 이전 안내를 지우고, 성공하면 그 영역 카드에 "저장했어요", 실패하면 서버 문구를 보여 준다.
  async function run(section: 'account' | 'profile' | 'roles', action: () => Promise<unknown>) {
    savedSection.value = ''
    error.value = ''
    savingSection.value = section
    try {
      await action()
      savedSection.value = section
    } catch (e) {
      const err = toApiError(e)
      if (section === 'account' && err.code === 'NICKNAME_DUPLICATE') nicknameError.value = err.message
      else error.value = err.message
    } finally {
      savingSection.value = ''
    }
  }

  onMounted(() => {
    loadMyPage({
      loadAccount: getMyAccount,
      loadProfile: getMyProfile,
      loadRoles: listJobRoles,
      onAccount: (data) => {
        account.loginId = data.loginId
        account.nickname = data.nickname
        account.learningStage = data.learningStage
        account.jobRoleIds = data.jobRoleIds
        loginType.value = data.loginType ?? 'PASSWORD'
        accountLoaded.value = true
      },
      onProfile: (data) => {
        // 선택지 밖의 옛 값은 그대로 다시 보내면 400 이라 비우고 안내한다
        const loaded = profileToForm(data)
        Object.assign(profile, loaded.form)
        legacyGoal.value = loaded.legacyGoal
        profileLoaded.value = true
      },
      onRoles: (jobs) => {
        roles.value = jobs
        rolesLoaded.value = true
      },
      onError: (e) => {
        error.value = toApiError(e).message
      },
    })
  })

  async function logout() {
    loggingOut.value = true
    try {
      await auth.logout()
    } finally {
      // 로그아웃 요청이 실패해도 사용자 정보는 지워지므로, 보호된 화면이 남지 않게 항상 로그인으로 보낸다.
      loggingOut.value = false
      await router.replace('/login')
    }
  }

  function saveAccount() {
    if (!accountLoaded.value) return
    return run('account', async () => {
      const data = await updateMyAccount({
        nickname: account.nickname,
        learningStage: account.learningStage,
      })
      if (auth.user) auth.user.nickname = data.nickname
    })
  }

  /** 학습 단계 카드에서 칸을 눌렀을 때: 단계만 바꿔 내 정보와 같이 저장한다. */
  function changeStage(stage: string) {
    account.learningStage = stage
    return saveAccount()
  }

  function saveProfile() {
    if (!profileLoaded.value) return
    return run('profile', () => saveMyProfile(profileToPayload(profile)))
  }

  function saveRoles() {
    if (!accountLoaded.value || !rolesLoaded.value) return
    return run('roles', () => saveInterestRoles({ jobRoleIds: account.jobRoleIds }))
  }

  /** 탈퇴. 실패 코드는 돌려준다(REAUTH_REQUIRED 면 화면이 구글 확인을 다시 받게 한다). */
  async function withdraw(): Promise<string | null> {
    withdrawing.value = true
    error.value = ''
    try {
      await withdrawAccount(loginType.value === 'GOOGLE' ? null : password.value)
      password.value = ''
      auth.user = null
      await router.replace('/login')
      return null
    } catch (e) {
      const err = toApiError(e)
      error.value = err.message
      return err.code
    } finally {
      withdrawing.value = false
    }
  }

  function cancelWithdrawal() {
    showWithdrawal.value = false
    password.value = ''
  }

  return {
    userId,
    account,
    profile,
    roles,
    accountLoaded,
    profileLoaded,
    rolesLoaded,
    legacyGoal,
    savedSection,
    savingSection,
    loggingOut,
    error,
    nicknameError,
    showWithdrawal,
    password,
    loginType,
    withdrawing,
    logout,
    saveAccount,
    changeStage,
    saveProfile,
    saveRoles,
    withdraw,
    cancelWithdrawal,
  }
}
