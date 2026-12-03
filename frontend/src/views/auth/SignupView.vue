<script setup>
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import http, { fieldErrorMap, toApiError } from '@/api/http'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import { useAuthStore } from '@/stores/auth'
import { EXPLORE_GOALS } from './exploreGoals'

const router = useRouter()
const auth = useAuthStore()
const form = reactive({ loginId: '', password: '', name: '', nickname: '' })
const profile = reactive({ weeklyMinutes: null, exploreGoal: '', projectName: '', projectEndDate: '', currentRole: '' })
const registered = ref(false)
const submitting = ref(false)
const formError = ref('')
const fieldErrors = ref({})
const checkedId = ref('')
const availability = ref('')
const checking = ref(false)
watch(() => form.loginId, () => { availability.value = ''; checkedId.value = '' })

async function checkLoginId() {
  const value = form.loginId.trim()
  checkedId.value = ''
  availability.value = ''
  if (!value) {
    availability.value = '아이디를 입력해 주세요.'
    return
  }
  form.loginId = value
  checking.value = true
  try {
    const { data } = await http.get('/users/check-login-id', { params: { value }, skipAuthRedirect: true })
    if (form.loginId.trim() !== value) return
    checkedId.value = data.available ? value : ''
    availability.value = data.available ? '사용할 수 있어요.' : '이미 사용 중인 아이디예요.'
  } catch (error) {
    availability.value = toApiError(error).message
  } finally {
    checking.value = false
  }
}

async function submit() {
  if (!checkedId.value || checkedId.value !== form.loginId.trim()) {
    formError.value = '아이디 중복 확인을 해 주세요.'
    return
  }
  form.loginId = form.loginId.trim()
  submitting.value = true
  formError.value = ''
  fieldErrors.value = {}
  try {
    await http.post('/users', form, { skipAuthRedirect: true })
    registered.value = true
    try {
      await auth.login(form.loginId, form.password)
      form.password = ''
    } catch {
      form.password = ''
      await router.replace({ path: '/login', query: { registered: '1' } })
    }
  } catch (error) {
    const result = toApiError(error)
    formError.value = result.message
    fieldErrors.value = fieldErrorMap(result.fieldErrors)
    if (result.code === 'LOGIN_ID_DUPLICATE') {
      checkedId.value = ''
      availability.value = result.message
    }
  } finally {
    submitting.value = false
  }
}

async function saveProfile() {
  submitting.value = true
  formError.value = ''
  try {
    await http.put('/users/me/profile', { ...profile, weeklyMinutes: profile.weeklyMinutes === '' ? null : profile.weeklyMinutes, projectEndDate: profile.projectEndDate || null })
    await router.replace('/')
  } catch (error) { formError.value = toApiError(error).message }
  finally { submitting.value = false }
}
</script>

<template>
  <div class="signup">
    <BaseCard title="회원가입">
      <form v-if="!registered" class="signup__form" @submit.prevent="submit">
        <BaseInput v-model="form.loginId" label="아이디" autocomplete="username" required :error="fieldErrors.loginId" />
        <BaseButton type="button" :loading="checking" @click="checkLoginId">아이디 중복 확인</BaseButton>
        <p v-if="availability" role="status">{{ availability }}</p>
        <BaseInput v-model="form.password" label="비밀번호 (8자 이상)" type="password" autocomplete="new-password" required :error="fieldErrors.password" />
        <BaseInput v-model="form.name" label="이름" autocomplete="name" required :error="fieldErrors.name" />
        <p>이름은 계정 관리에만 사용하며 공개하지 않아요.</p>
        <BaseInput v-model="form.nickname" label="닉네임" required :error="fieldErrors.nickname" />
        <p v-if="formError" role="alert">{{ formError }}</p>
        <BaseButton type="submit" block :loading="submitting">가입하기</BaseButton>
        <RouterLink to="/login">로그인</RouterLink>
      </form>
      <form v-else class="signup__form" @submit.prevent="saveProfile">
        <h2>내 상황 입력 (선택)</h2>
        <label>주당 가용 시간(분) <input v-model.number="profile.weeklyMinutes" type="number" min="0"></label>
        <label>탐색 목표 <select v-model="profile.exploreGoal"><option value="">선택 안 함</option><option v-for="goal in EXPLORE_GOALS" :key="goal.value" :value="goal.value">{{ goal.label }}</option></select></label>
        <label>프로젝트명 <input v-model="profile.projectName" maxlength="255"></label>
        <label>프로젝트 종료일 <input v-model="profile.projectEndDate" type="date"></label>
        <label>현재 직무 <input v-model="profile.currentRole" maxlength="100"></label>
        <p v-if="formError" role="alert">{{ formError }}</p>
        <BaseButton type="submit" :loading="submitting">저장하고 시작</BaseButton>
        <BaseButton type="button" variant="secondary" :disabled="submitting" @click="router.replace('/')">건너뛰기</BaseButton>
      </form>
    </BaseCard>
  </div>
</template>

<style scoped>
.signup { max-width: 400px; margin-inline: auto; }
.signup__form { display: flex; flex-direction: column; gap: var(--space-4); }
</style>
