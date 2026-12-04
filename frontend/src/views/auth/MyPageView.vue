<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import http, { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import { useAuthStore } from '@/stores/auth'
import BaseModal from '@/components/base/BaseModal.vue'
import { loadMyPage } from './loadMyPage'
import { EXPLORE_GOALS, toExploreGoalField } from './exploreGoals'

const router = useRouter()
const auth = useAuthStore()
const account = reactive({ loginId: '', nickname: '', learningStage: '', jobRoleIds: [] })
const profile = reactive({ weeklyMinutes: null, exploreGoal: '', projectName: '', projectEndDate: '', currentRole: '' })
const roles = ref([])
const accountLoaded = ref(false)
const profileLoaded = ref(false)
const legacyGoal = ref('')
const rolesLoaded = ref(false)
const message = ref('')
const error = ref('')
const showWithdrawal = ref(false)
const password = ref('')
const withdrawing = ref(false)
async function run(action) {
  message.value = ''; error.value = ''
  try { await action(); message.value = '저장했어요.' } catch (e) { error.value = toApiError(e).message }
}
onMounted(() => {
  loadMyPage({
    loadAccount: () => http.get('/users/me'), loadProfile: () => http.get('/users/me/profile'), loadRoles: listJobRoles,
    onAccount: ({ data }) => { Object.assign(account, data); accountLoaded.value = true },
    onProfile: ({ data }) => {
      for (const key of Object.keys(profile)) profile[key] = data[key] ?? (key === 'weeklyMinutes' ? null : '')
      // 선택지 밖의 옛 값은 그대로 다시 보내면 400 이라 비우고 안내한다
      const goal = toExploreGoalField(data.exploreGoal)
      profile.exploreGoal = goal.value
      legacyGoal.value = goal.legacy ?? ''
      profileLoaded.value = true
    },
    onRoles: (jobs) => { roles.value = jobs; rolesLoaded.value = true },
    onError: (e) => { error.value = toApiError(e).message },
  })
})
async function logout() { await auth.logout(); await router.replace('/login') }
async function saveAccount() {
  const { data } = await http.patch('/users/me', { nickname: account.nickname, learningStage: account.learningStage })
  if (auth.user) auth.user.nickname = data.nickname
}
async function withdraw() {
  withdrawing.value = true
  error.value = ''
  try {
    await http.delete('/users/me', { data: { password: password.value } })
    password.value = ''
    auth.user = null
    await router.replace('/login')
  } catch (e) { error.value = toApiError(e).message }
  finally { withdrawing.value = false }
}
</script>

<template>
  <section>
    <h1>마이페이지</h1>
    <p class="mypage__team"><RouterLink class="mypage__team-link" :to="{ name: 'Team' }">내 팀 보기 →</RouterLink></p>
    <p v-if="error" role="alert">{{ error }}</p><p v-if="message" role="status">{{ message }}</p>
    <form @submit.prevent="accountLoaded && run(saveAccount)">
      <h2>내 정보</h2>
      <p>아이디: {{ account.loginId }}</p>
      <label>닉네임 <input v-model="account.nickname" required maxlength="50"></label>
      <label>학습 단계 <input v-model="account.learningStage" maxlength="50"></label>
      <button :disabled="!accountLoaded">저장</button>
    </form>
    <form @submit.prevent="profileLoaded && run(() => http.put('/users/me/profile', { ...profile, projectEndDate: profile.projectEndDate || null, weeklyMinutes: profile.weeklyMinutes === '' ? null : profile.weeklyMinutes }))">
      <h2>실험 제약</h2>
      <label>주당 가용 시간(분) <input v-model.number="profile.weeklyMinutes" type="number" min="0"></label>
      <label>탐색 목표 <select v-model="profile.exploreGoal"><option value="">선택 안 함</option><option v-for="goal in EXPLORE_GOALS" :key="goal.value" :value="goal.value">{{ goal.label }}</option></select></label>
      <p v-if="legacyGoal">전에 입력한 탐색 목표 "{{ legacyGoal }}"는 선택지에 없어 비워 두었어요. 다시 골라 주세요.</p>
      <label>프로젝트명 <input v-model="profile.projectName" maxlength="255"></label>
      <label>프로젝트 종료일 <input v-model="profile.projectEndDate" type="date"></label>
      <label>현재 직무 <input v-model="profile.currentRole" maxlength="100"></label>
      <button :disabled="!profileLoaded">저장</button>
    </form>
    <form @submit.prevent="accountLoaded && rolesLoaded && run(() => http.put('/users/me/interest-roles', { jobRoleIds: account.jobRoleIds }))">
      <h2>관심 직무</h2>
      <label v-for="role in roles" :key="role.id"><input v-model="account.jobRoleIds" type="checkbox" :value="role.id">{{ role.name }}</label>
      <button :disabled="!accountLoaded || !rolesLoaded">저장</button>
    </form>
    <button type="button" @click="logout">로그아웃</button>
    <button type="button" @click="showWithdrawal = true">회원 탈퇴</button>
    <BaseModal v-model="showWithdrawal" title="회원 탈퇴" :close-on-backdrop="!withdrawing">
      <form @submit.prevent="withdraw">
        <p>개인 기록은 삭제되고 글·댓글은 '탈퇴한 사용자'로 남아요.</p>
        <label>비밀번호 <input v-model="password" type="password" autocomplete="current-password" required></label>
        <p v-if="error" role="alert">{{ error }}</p>
        <button type="submit" :disabled="withdrawing">탈퇴하기</button>
        <button type="button" :disabled="withdrawing" @click="showWithdrawal = false; password = ''">취소</button>
      </form>
    </BaseModal>
  </section>
</template>

<style scoped>
form { display: grid; gap: .75rem; margin-block: 1.5rem; max-width: 32rem; }
label { display: block; }
.mypage__team { margin-block: var(--space-2) 0; }
.mypage__team-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}
</style>
