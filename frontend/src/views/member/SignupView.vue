<script setup>
/**
 * F1306 회원가입. 규칙은 서버와 같게 미리 안내하고, 최종 검증은 서버 응답(fieldErrors)을 따른다.
 * 알레르기는 선택 사항: 고르지 않으면 '설정 안 함'으로 가입되고 내 정보에서 나중에 설정할 수 있다.
 */
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AllergenPicker from '@/components/member/AllergenPicker.vue'
import { useAuthStore } from '@/stores/auth'
import { fieldErrorMap, safeRedirect } from '@/utils/redirect'
import { focusFirstInvalid } from '@/utils/revealErrors'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const form = reactive({ loginId: '', password: '', passwordConfirm: '', name: '', nickname: '', allergenIds: [] })
const serverErrors = ref({})
const message = ref('')
const submitting = ref(false)
const touched = ref(false)

const RULES = {
  loginId: [(v) => /^[a-z0-9]{4,20}$/.test(v) || '영문 소문자·숫자 4~20자로 입력해 주세요.'],
  password: [(v) => (v.length >= 8 && v.length <= 64) || '8~64자로 입력해 주세요.'],
  passwordConfirm: [(v) => v === form.password || '비밀번호가 서로 달라요.'],
  name: [(v) => (v.trim().length >= 1 && v.trim().length <= 30) || '이름을 입력해 주세요(30자 이하).'],
  nickname: [(v) => (v.trim().length >= 2 && v.trim().length <= 15) || '닉네임은 2~15자예요.'],
}

const clientErrors = computed(() => {
  const out = {}
  for (const [field, rules] of Object.entries(RULES)) {
    for (const rule of rules) {
      const r = rule(form[field])
      if (r !== true) {
        out[field] = r
        break
      }
    }
  }
  return out
})

function errorOf(field) {
  return serverErrors.value[field] ?? (touched.value ? clientErrors.value[field] : '')
}

async function submit() {
  touched.value = true
  serverErrors.value = {}
  message.value = ''
  if (Object.keys(clientErrors.value).length) return focusFirstInvalid()

  submitting.value = true
  try {
    await auth.signup({
      loginId: form.loginId,
      password: form.password,
      name: form.name.trim(),
      nickname: form.nickname.trim(),
      allergenIds: form.allergenIds,
    })
    router.replace(safeRedirect(route.query.redirect))
  } catch (e) {
    serverErrors.value = fieldErrorMap(e.apiError)
    if (e.apiError?.code === 'DUPLICATE_LOGIN_ID') serverErrors.value.loginId = e.apiError.message
    message.value = e.apiError?.message ?? '가입하지 못했습니다.'
    focusFirstInvalid()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="form-page">
    <h1>회원가입</h1>

    <form class="form-card" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="su-id">아이디</label>
        <input id="su-id" v-model="form.loginId" autocomplete="username" autocapitalize="none" :aria-invalid="!!errorOf('loginId')" />
        <span v-if="errorOf('loginId')" class="field-error">{{ errorOf('loginId') }}</span>
        <span v-else class="hint">영문 소문자·숫자 4~20자</span>
      </div>
      <div class="field">
        <label for="su-pw">비밀번호</label>
        <input id="su-pw" v-model="form.password" type="password" autocomplete="new-password" :aria-invalid="!!errorOf('password')" />
        <span v-if="errorOf('password')" class="field-error">{{ errorOf('password') }}</span>
        <span v-else class="hint">8~64자</span>
      </div>
      <div class="field">
        <label for="su-pw2">비밀번호 확인</label>
        <input id="su-pw2" v-model="form.passwordConfirm" type="password" autocomplete="new-password" :aria-invalid="!!errorOf('passwordConfirm')" />
        <span v-if="errorOf('passwordConfirm')" class="field-error">{{ errorOf('passwordConfirm') }}</span>
      </div>
      <div class="field">
        <label for="su-name">이름</label>
        <input id="su-name" v-model="form.name" autocomplete="name" :aria-invalid="!!errorOf('name')" />
        <span v-if="errorOf('name')" class="field-error">{{ errorOf('name') }}</span>
        <span v-else class="hint">다른 회원에게는 보이지 않아요.</span>
      </div>
      <div class="field">
        <label for="su-nick">닉네임</label>
        <input id="su-nick" v-model="form.nickname" autocomplete="nickname" :aria-invalid="!!errorOf('nickname')" />
        <span v-if="errorOf('nickname')" class="field-error">{{ errorOf('nickname') }}</span>
        <span v-else class="hint">커뮤니티와 프로필에 보이는 이름 (2~15자)</span>
      </div>

      <AllergenPicker v-model="form.allergenIds">
        <template #legend>알레르기 <span class="muted">(선택, 나중에 내 정보에서 바꿀 수 있어요)</span></template>
      </AllergenPicker>

      <p v-if="message" class="error" role="alert">{{ message }}</p>
      <button type="submit" class="btn-primary" :disabled="submitting">{{ submitting ? '가입 중…' : '가입하기' }}</button>
      <p class="form-alt">이미 계정이 있으세요? <RouterLink :to="{ name: 'login' }">로그인</RouterLink></p>
    </form>
  </section>
</template>
