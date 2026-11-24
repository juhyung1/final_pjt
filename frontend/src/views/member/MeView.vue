<script setup>
/**
 * 내 정보 (F1307 조회, F1308 수정, F1309 탈퇴, ALL-01 알레르기 설정).
 * - 비밀번호를 바꾸면 서버가 기존 토큰을 모두 무효로 만들므로 로그인 화면으로 보낸다.
 * - 탈퇴는 비밀번호를 한 번 더 받는다(브라우저 confirm 창은 쓰지 않음).
 */
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AllergenPicker from '@/components/member/AllergenPicker.vue'
import { getMyAllergens, putMyAllergens, updateMe, withdraw } from '@/api/authApi'
import { useAuthStore } from '@/stores/auth'
import { fieldErrorMap } from '@/utils/redirect'
import LoadError from '@/components/common/LoadError.vue'

const auth = useAuthStore()
const router = useRouter()

// 닉네임
const nickname = ref(auth.user?.nickname ?? '')
const nickState = reactive({ saving: false, error: '', done: false })

async function saveNickname() {
  Object.assign(nickState, { error: '', done: false })
  const v = nickname.value.trim()
  if (v.length < 2 || v.length > 15) {
    nickState.error = '닉네임은 2~15자예요.'
    return
  }
  nickState.saving = true
  try {
    auth.setUser(await updateMe({ nickname: v }))
    nickState.done = true
  } catch (e) {
    nickState.error = fieldErrorMap(e.apiError).nickname ?? e.apiError?.message ?? '저장하지 못했습니다.'
  } finally {
    nickState.saving = false
  }
}

// 알레르기
const allergenIds = ref([])
const allergyState = reactive({ loading: true, saving: false, error: '', done: false, configured: false })

async function loadAllergens() {
  Object.assign(allergyState, { loading: true, error: '' })
  try {
    const mine = await getMyAllergens()
    allergenIds.value = mine.allergenIds
    allergyState.configured = mine.configured
  } catch (e) {
    allergyState.error = e.apiError?.message ?? '알레르기 설정을 불러오지 못했습니다.'
  } finally {
    allergyState.loading = false
  }
}
onMounted(loadAllergens)

// 서버가 꺼져 로그인 정보를 못 불러온 경우 [다시 시도]: 되면 화면을 채우고, 로그인이 풀렸으면 로그인 화면으로
async function retryRestore() {
  await auth.restore()
  if (auth.user) {
    nickname.value = auth.user.nickname
    loadAllergens()
  } else if (auth.restored) {
    router.replace({ name: 'login', query: { redirect: '/me' } })
  }
}

async function saveAllergens() {
  Object.assign(allergyState, { error: '', done: false, saving: true })
  try {
    const mine = await putMyAllergens(allergenIds.value)
    allergenIds.value = mine.allergenIds
    allergyState.configured = mine.configured
    auth.setUser({ ...auth.user, allergyConfigured: mine.configured })
    allergyState.done = true
  } catch (e) {
    allergyState.error = e.apiError?.message ?? '저장하지 못했습니다.'
  } finally {
    allergyState.saving = false
  }
}

// 비밀번호
const pw = reactive({ current: '', next: '', confirm: '' })
const pwState = reactive({ saving: false, error: '' })

async function changePassword() {
  pwState.error = ''
  if (!pw.current) return (pwState.error = '현재 비밀번호를 입력해 주세요.')
  if (pw.next.length < 8 || pw.next.length > 64) return (pwState.error = '새 비밀번호는 8~64자예요.')
  if (pw.next !== pw.confirm) return (pwState.error = '새 비밀번호가 서로 달라요.')
  pwState.saving = true
  try {
    await updateMe({ currentPassword: pw.current, newPassword: pw.next })
    auth.clear()
    router.replace({ name: 'login', query: { reason: 'password-changed' } })
  } catch (e) {
    const f = fieldErrorMap(e.apiError)
    pwState.error = f.newPassword ?? e.apiError?.message ?? '변경하지 못했습니다.'
  } finally {
    pwState.saving = false
  }
}

// 탈퇴
const leave = reactive({ open: false, password: '', error: '', working: false })

async function confirmWithdraw() {
  leave.error = ''
  if (!leave.password) return (leave.error = '비밀번호를 입력해 주세요.')
  leave.working = true
  try {
    await withdraw(leave.password)
    auth.clear()
    router.replace({ name: 'map' })
  } catch (e) {
    leave.error = e.apiError?.message ?? '탈퇴하지 못했습니다.'
  } finally {
    leave.working = false
  }
}
</script>

<template>
  <section class="form-page me-page">
    <h1>내 정보</h1>
    <!-- 서버가 꺼져 로그인 정보를 불러오지 못한 경우 (라우터가 로그인 화면으로 보내지 않음) -->
    <LoadError v-if="!auth.user" message="서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요." @retry="retryRestore" />
    <template v-else>
    <p class="muted">
      <RouterLink :to="{ name: 'member', params: { id: auth.user.userId } }">내 공개 프로필 보기 →</RouterLink>
      (다른 회원에게는 닉네임·팔로워·쓴 글만 보여요)
    </p>

    <div class="form-card">
      <h2>기본 정보</h2>
      <dl class="info">
        <dt>아이디</dt>
        <dd>{{ auth.user?.loginId }}</dd>
        <dt>이름</dt>
        <dd>{{ auth.user?.name }}</dd>
        <dt>회원 구분</dt>
        <dd>{{ auth.isAdmin ? '운영자' : '일반 회원' }}</dd>
      </dl>

      <form class="field" @submit.prevent="saveNickname">
        <label for="me-nick">닉네임</label>
        <div class="row">
          <input id="me-nick" v-model="nickname" :aria-invalid="!!nickState.error" />
          <button type="submit" class="btn-primary" :disabled="nickState.saving">저장</button>
        </div>
        <span v-if="nickState.error" class="field-error">{{ nickState.error }}</span>
        <span v-else-if="nickState.done" class="hint">저장했어요.</span>
      </form>
    </div>

    <div class="form-card">
      <h2>알레르기</h2>
      <p class="muted small">
        고른 항목이 들어간 레시피는 추천에서 빼고, 확인이 필요한 레시피는 따로 표시해요.
        <template v-if="!allergyState.loading && !allergyState.configured"> 아직 설정하지 않았어요.</template>
      </p>
      <p v-if="allergyState.loading" class="muted">불러오는 중…</p>
      <template v-else>
        <AllergenPicker v-model="allergenIds"><template #legend>알레르기 항목</template></AllergenPicker>
        <button type="button" class="btn-primary" :disabled="allergyState.saving" @click="saveAllergens">
          {{ allergyState.saving ? '저장 중…' : '알레르기 저장' }}
        </button>
      </template>
      <p v-if="allergyState.error" class="error">{{ allergyState.error }}</p>
      <p v-else-if="allergyState.done" class="muted small">저장했어요.{{ allergenIds.length ? '' : ' (알레르기 없음으로 설정)' }}</p>
    </div>

    <form class="form-card" @submit.prevent="changePassword">
      <h2>비밀번호 변경</h2>
      <div class="field">
        <label for="pw-cur">현재 비밀번호</label>
        <input id="pw-cur" v-model="pw.current" type="password" autocomplete="current-password" />
      </div>
      <div class="field">
        <label for="pw-new">새 비밀번호</label>
        <input id="pw-new" v-model="pw.next" type="password" autocomplete="new-password" />
        <span class="hint">8~64자. 바꾸면 다시 로그인해야 해요.</span>
      </div>
      <div class="field">
        <label for="pw-new2">새 비밀번호 확인</label>
        <input id="pw-new2" v-model="pw.confirm" type="password" autocomplete="new-password" />
      </div>
      <p v-if="pwState.error" class="error" role="alert">{{ pwState.error }}</p>
      <button type="submit" class="btn-primary" :disabled="pwState.saving">비밀번호 변경</button>
    </form>

    <div class="form-card">
      <h2>회원 탈퇴</h2>
      <p class="muted small">탈퇴하면 같은 아이디로 다시 로그인할 수 없어요. 작성한 글과 댓글은 남아요.</p>
      <button v-if="!leave.open" type="button" class="btn-danger" @click="leave.open = true">탈퇴하기</button>
      <form v-else class="field" @submit.prevent="confirmWithdraw">
        <label for="leave-pw">비밀번호를 입력하면 탈퇴돼요</label>
        <input id="leave-pw" v-model="leave.password" type="password" autocomplete="current-password" />
        <p v-if="leave.error" class="error" role="alert">{{ leave.error }}</p>
        <div class="row">
          <button type="submit" class="btn-danger" :disabled="leave.working">탈퇴 확인</button>
          <button type="button" class="link-button" @click="Object.assign(leave, { open: false, password: '', error: '' })">취소</button>
        </div>
      </form>
    </div>
    </template>
  </section>
</template>

<style scoped>
.me-page {
  display: grid;
  gap: 1rem;
  max-width: 560px;
}
.me-page > * {
  min-width: 0;
}
h2 {
  margin: 0;
}
.info {
  display: grid;
  grid-template-columns: 6rem 1fr;
  gap: 0.35rem 1rem;
  margin: 0;
}
.info dt {
  color: var(--muted);
}
.info dd {
  margin: 0;
}
.row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
.row input {
  flex: 1;
  min-width: 0; /* 휴대폰 폭에서 저장 버튼이 카드 밖으로 밀려나지 않게 */
}
.row button {
  flex: none;
}
.small {
  margin: 0;
  font-size: 0.85rem;
}
</style>
