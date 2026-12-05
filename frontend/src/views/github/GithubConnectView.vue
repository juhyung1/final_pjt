<script setup>
import { computed, onMounted, reactive, ref, toRefs, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  GITHUB_DISCONNECT_CONFIRM,
  GITHUB_MOCK_BAND,
  GITHUB_MOCK_BAND_DETAIL,
  GITHUB_NOT_CONFIGURED_MESSAGE,
  GITHUB_PRIVACY_DETAIL,
  GITHUB_PRIVACY_NOTE,
  canStartConnection,
  connectedAtText,
  disconnectGithub,
  emptyConnectionState,
  getGithubConnection,
  githubConnectionErrorMessage,
  hasResultQuery,
  profileUrl,
  queryWithoutResult,
  resultBanner,
  runDisconnect,
  runLoadConnection,
  runStartConnection,
  startGithubConnection,
} from '@/api/githubConnection'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-33 GitHub 연결 (JL16b, 회원 전용). 내 GitHub 계정(로그인 이름)을 연결·해제한다. 토큰은 저장하지 않고 공개 정보만 읽는다.
// 연결 시작은 서버가 준 GitHub 승인 화면으로 이동하고, 승인이 끝나면 서버가 `/github?result=…` 로 되돌려 보낸다.
// 되돌아오면 결과 띠를 한 번 보이고 주소에서 result·reason 을 지운다(새로고침해도 띠가 다시 뜨지 않게).
// 문구·쿼리 읽기는 githubConnectionRules.js, 겹친 요청 규칙은 githubConnectionFlows.js 에 있다.
const route = useRoute()
const router = useRouter()
const useMock = import.meta.env.VITE_USE_MOCK === 'true'

const state = reactive(emptyConnectionState())
const { loading, loadError, connection, starting, disconnecting, actionError } = toRefs(state)

const banner = ref(null)
const canStart = computed(() => canStartConnection(state))
const connected = computed(() => Boolean(connection.value?.connected))
const notConfigured = computed(() => Boolean(connection.value) && !connection.value.configured)
const profile = computed(() => profileUrl(connection.value?.login))
const since = computed(() => connectedAtText(connection.value?.connectedAt))

function load(options) {
  return runLoadConnection(state, getGithubConnection, toApiError, options)
}

// 승인 뒤 되돌아온 쿼리를 띠로 바꾸고 주소에서 지운다. 쿼리가 바뀔 때마다(mock 은 화면 전환으로 되돌아온다) 다시 본다.
async function takeResult() {
  // 다른 화면으로 떠나는 중에 쿼리가 바뀐 것은 이 화면의 일이 아니다
  if (route.path !== '/github') return false
  const found = resultBanner(route.query)
  const had = hasResultQuery(route.query)
  // 결과 쿼리가 오면 지난 띠는 새 결과로 바꾼다(모르는 값이면 띠 없이 지운다)
  if (had) {
    banner.value = found
    await router.replace({ path: route.path, query: queryWithoutResult(route.query), hash: route.hash })
  }
  return Boolean(found)
}

onMounted(async () => {
  await takeResult()
  load()
})

watch(
  () => route.query,
  async () => {
    if (await takeResult()) load({ quiet: true })
  },
)

async function onStart() {
  banner.value = null
  await runStartConnection(state, {
    start: startGithubConnection,
    // 같은 사이트 경로(mock)는 화면 전환, 그 밖(실제 GitHub 승인 화면)은 브라우저 이동이다
    navigate: (target) => (target.type === 'route' ? router.push(target.to) : window.location.assign(target.to)),
    toError: toApiError,
    reload: () => load({ quiet: true }),
  })
}

// ---- 해제 ----
const confirmOpen = ref(false)

function askDisconnect() {
  banner.value = null
  state.actionError = ''
  confirmOpen.value = true
}

async function onDisconnect() {
  if (await runDisconnect(state, { send: disconnectGithub, toError: toApiError })) {
    confirmOpen.value = false
    banner.value = { tone: 'info', message: 'GitHub 계정 연결을 해제했어요.' }
  }
}
</script>

<template>
  <div class="page">
    <header class="head">
      <h1>GitHub 연결</h1>
    </header>

    <p v-if="useMock" class="mock" role="status">
      <strong>{{ GITHUB_MOCK_BAND }}</strong>
      <span>{{ GITHUB_MOCK_BAND_DETAIL }}</span>
    </p>

    <p class="note">{{ GITHUB_PRIVACY_NOTE }}</p>

    <p v-if="banner" class="banner" :class="`banner--${banner.tone}`" :role="banner.tone === 'error' ? 'alert' : 'status'">
      {{ banner.message }}
    </p>

    <div v-if="loading" class="center"><BaseSpinner /></div>

    <LoadError
      v-else-if="loadError"
      :message="githubConnectionErrorMessage(loadError)"
      :request-id="loadError.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="load()">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="connection">
      <BaseCard title="연결 상태">
        <div v-if="connected" class="status">
          <p class="status__line">
            <span class="status__badge status__badge--on">연결됨</span>
            <a v-if="profile" class="status__login" :href="profile" target="_blank" rel="noopener noreferrer">
              {{ connection.login }}
            </a>
            <span v-else class="status__login">{{ connection.login }}</span>
          </p>
          <p v-if="since" class="status__since">{{ since }}에 연결했어요.</p>
        </div>
        <div v-else class="status">
          <p class="status__line">
            <span class="status__badge">연결 안 됨</span>
          </p>
          <p v-if="notConfigured" class="status__since" role="status">{{ GITHUB_NOT_CONFIGURED_MESSAGE }}</p>
          <p v-else class="status__since">GitHub 계정을 연결하면 경험에 붙인 링크를 한곳에서 확인할 수 있어요.</p>
        </div>

        <p v-if="actionError" class="action-error" role="alert">{{ actionError }}</p>

        <template #footer>
          <div class="actions">
            <BaseButton v-if="connected" variant="secondary" :disabled="disconnecting" @click="askDisconnect">
              연결 해제
            </BaseButton>
            <BaseButton v-else :loading="starting" :disabled="!canStart" @click="onStart">GitHub 연결</BaseButton>
          </div>
        </template>
      </BaseCard>

      <p class="detail">{{ GITHUB_PRIVACY_DETAIL }}</p>
    </template>

    <p class="links"><RouterLink to="/experiences">내 경험으로 돌아가기</RouterLink></p>

    <BaseConfirm
      v-model="confirmOpen"
      title="GitHub 연결 해제"
      :message="GITHUB_DISCONNECT_CONFIRM"
      confirm-label="해제"
      danger
      :loading="disconnecting"
      :error="actionError"
      @confirm="onDisconnect"
    />
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 640px;
  margin-inline: auto;
}

.head h1 {
  margin: 0;
}

.mock {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-warning-50);
  color: var(--color-warning-600);
  font-size: var(--font-size-sm);
}

.note {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.banner {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
}

.banner--success {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.banner--info {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.banner--error {
  background: var(--color-danger-50);
  color: var(--color-danger-600);
}

.center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.status {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.status__line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  margin: 0;
}

.status__badge {
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-neutral-100);
  color: var(--color-neutral-700);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.status__badge--on {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.status__login {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.status__since {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.action-error {
  margin: var(--space-3) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}

.detail {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.links {
  margin: 0;
  font-size: var(--font-size-sm);
}
</style>
