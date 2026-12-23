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
import { useToast } from '@/features/notification/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import type { JobRole } from '@/types/jobRole'
import type { AccountForm } from '@/types/user'
import { nicknameKey, profileKey, roleIdsKey } from '../changeKeys'
import { loadMyPage } from '../loadMyPage'
import { noteRolesSaved } from './useMyPageSummary'
import { emptyProfileForm, profileToForm, profileToPayload } from '../profileForm'

/**
 * S-03 마이페이지와 설정(12/22에 나눔)이 같이 쓴다. 내 정보·실험 제약(프로필)·관심 직무는 따로 불러오고 따로 저장한다.
 * 한 영역이 못 불러와도 다른 영역은 저장할 수 있게 영역마다 loaded 를 둔다(loadMyPage).
 */
export function useMyPage() {
  const router = useRouter()
  const auth = useAuthStore()
  const { showToast } = useToast()

  const account = reactive<AccountForm>({
    loginId: '',
    nickname: '',
    jobRoleIds: [],
  })
  const profile = reactive(emptyProfileForm())
  const userId = computed(() => auth.user?.id ?? 0)
  const roles = ref<JobRole[]>([])
  const accountLoaded = ref(false)
  const profileLoaded = ref(false)
  const rolesLoaded = ref(false)
  const legacyGoal = ref('')
  // 마지막으로 불러오거나 저장한 값(changeKeys). 지금 값이 이것과 다를 때만 그 카드의 저장 버튼이 눌린다.
  const savedNickname = ref('')
  const savedProfile = ref(profileKey(profile))
  const savedRoles = ref('')
  const accountDirty = computed(() => nicknameKey(account.nickname) !== savedNickname.value)
  const profileDirty = computed(() => profileKey(profile) !== savedProfile.value)
  const rolesDirty = computed(() => roleIdsKey(account.jobRoleIds) !== savedRoles.value)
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

  const password = ref('')
  const withdrawing = ref(false)
  // 구글 가입 회원(GOOGLE)은 비밀번호 대신 구글 재인증으로 탈퇴한다(useGoogleReauth).
  const email = ref('')
  const loginType = ref<'PASSWORD' | 'GOOGLE'>('PASSWORD')

  // 저장 동작을 감싼다: 성공하면 "저장했어요" 알림, 실패하면 서버 문구를 보여 준다.
  async function run(section: 'account' | 'profile' | 'roles', action: () => Promise<unknown>) {
    error.value = ''
    savingSection.value = section
    try {
      await action()
      showToast({ title: '저장했어요', placement: 'content' })
    } catch (e) {
      const err = toApiError(e)
      if (section === 'account' && err.code === 'NICKNAME_DUPLICATE')
        nicknameError.value = err.message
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
        account.jobRoleIds = data.jobRoleIds
        savedNickname.value = nicknameKey(data.nickname)
        savedRoles.value = roleIdsKey(data.jobRoleIds)
        loginType.value = data.loginType ?? 'PASSWORD'
        email.value = data.email ?? ''
        accountLoaded.value = true
      },
      onProfile: (data) => {
        // 선택지 밖의 옛 값은 그대로 다시 보내면 400 이라 비우고 안내한다
        const loaded = profileToForm(data)
        Object.assign(profile, loaded.form)
        savedProfile.value = profileKey(loaded.form)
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
      const sent = account.nickname
      const data = await updateMyAccount({ nickname: sent })
      // 서버가 다듬은 값을 칸에도 넣는다. 보내는 동안 더 고쳤으면 그 글자를 둔다.
      if (account.nickname === sent) account.nickname = data.nickname
      savedNickname.value = nicknameKey(data.nickname)
      if (auth.user) auth.user.nickname = data.nickname
    })
  }

  function saveProfile() {
    if (!profileLoaded.value) return
    return run('profile', async () => {
      const sent = profileKey(profile)
      await saveMyProfile(profileToPayload(profile))
      savedProfile.value = sent
    })
  }

  function saveRoles() {
    if (!accountLoaded.value || !rolesLoaded.value) return
    return run('roles', async () => {
      const ids = [...account.jobRoleIds]
      await saveInterestRoles({ jobRoleIds: ids })
      savedRoles.value = roleIdsKey(ids)
      noteRolesSaved()
    })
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
    error.value = ''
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
    accountDirty,
    profileDirty,
    rolesDirty,
    savingSection,
    loggingOut,
    error,
    nicknameError,
    password,
    loginType,
    email,
    savedNickname,
    withdrawing,
    logout,
    saveAccount,
    saveProfile,
    saveRoles,
    withdraw,
    cancelWithdrawal,
  }
}
