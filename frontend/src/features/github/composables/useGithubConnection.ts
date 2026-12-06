import { computed, onMounted, reactive, ref, toRefs, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  canStartConnection,
  connectedAtText,
  disconnectGithub,
  emptyConnectionState,
  getGithubConnection,
  hasResultQuery,
  profileUrl,
  queryWithoutResult,
  resultBanner,
  runDisconnect,
  runLoadConnection,
  runStartConnection,
  startGithubConnection,
} from '@/api/githubConnection'
import type { GithubBanner } from '@/types/github'

/**
 * S-33 GitHub 연결의 상태. 연결 시작은 서버가 준 GitHub 승인 화면으로 이동하고, 승인이 끝나면 서버가 `/github?result=…` 로
 * 되돌려 보낸다. 되돌아오면 결과 띠를 한 번 보이고 주소에서 result·reason 을 지운다(새로고침해도 띠가 다시 뜨지 않게).
 * 문구·쿼리 읽기는 api/githubConnectionRules.ts, 겹친 요청 규칙은 api/githubConnectionFlows.ts 에 있다.
 */
export function useGithubConnection() {
  const route = useRoute()
  const router = useRouter()

  const state = reactive(emptyConnectionState())
  const { loading, loadError, connection, starting, disconnecting, actionError } = toRefs(state)

  const banner = ref<GithubBanner | null>(null)
  const canStart = computed(() => canStartConnection(state))
  const connected = computed(() => Boolean(connection.value?.connected))
  const notConfigured = computed(() => Boolean(connection.value) && !connection.value?.configured)
  const profile = computed(() => profileUrl(connection.value?.login))
  const since = computed(() => connectedAtText(connection.value?.connectedAt))

  function load(options?: { quiet?: boolean }) {
    return runLoadConnection(state, getGithubConnection, toApiError, options)
  }

  // 승인 뒤 되돌아온 쿼리를 띠로 바꾸고 주소에서 지운다. 쿼리가 바뀔 때마다(mock 은 화면 전환으로 되돌아온다) 다시 본다.
  async function takeResult(): Promise<boolean> {
    // 다른 화면으로 떠나는 중에 쿼리가 바뀐 것은 이 화면의 일이 아니다
    if (route.path !== '/github') return false
    const found = resultBanner(route.query)
    const had = hasResultQuery(route.query)
    // 결과 쿼리가 오면 지난 띠는 새 결과로 바꾼다(모르는 값이면 띠 없이 지운다)
    if (had) {
      banner.value = found
      await router.replace({
        path: route.path,
        query: queryWithoutResult(route.query),
        hash: route.hash,
      })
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
      navigate: (target) =>
        target.type === 'route' ? router.push(target.to) : window.location.assign(target.to),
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

  return {
    loading,
    loadError,
    connection,
    starting,
    disconnecting,
    actionError,
    banner,
    canStart,
    connected,
    notConfigured,
    profile,
    since,
    confirmOpen,
    load,
    onStart,
    askDisconnect,
    onDisconnect,
  }
}
