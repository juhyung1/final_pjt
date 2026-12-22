import { computed, ref, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { toApiError } from '@/api/http'
import { reportPost, toggleLike, toggleScrap } from '@/api/posts'
import { useAuthStore } from '@/stores/auth'
import type { Post, ReportReason } from '@/types/community'

/**
 * S-24 좋아요·스크랩·신고 (WT-07). 글 상세가 가진 post 를 읽어 버튼 상태를 만들고, 서버 응답으로 갱신한다.
 * 비회원은 요청을 보내지 않고 로그인 안내(needLogin)만 보인다. 요청이 겹치지 않게 처리 중에는 같은 버튼을 막는다.
 * 글이 바뀌면(뒤로가기로 다른 글) 이전 글의 상태·모달을 비운다.
 */
export function usePostEngagement(post: Ref<Post | null>) {
  const auth = useAuthStore()
  const route = useRoute()
  const loginLink = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

  const liked = ref(false)
  const likeCount = ref(0)
  const scrapped = ref(false)
  const scrapCount = ref(0)
  /** 스크랩 안내 알림. 누를 때마다 새 객체라 알림이 다시 뜬다. */
  const scrapNotice = ref<{ scrapped: boolean } | null>(null)
  const likePending = ref(false)
  const scrapPending = ref(false)
  const actionError = ref('')
  const needLogin = ref(false)

  const reportOpen = ref(false)
  const reporting = ref(false)
  const reportError = ref('')
  const reportDone = ref(false)

  // 글이 바뀔 때마다 서버가 준 값으로 다시 맞춘다.
  let seq = 0
  watch(
    () => post.value?.id,
    () => {
      seq++
      const p = post.value
      liked.value = p?.likedByMe ?? false
      likeCount.value = p?.likeCount ?? 0
      scrapped.value = p?.scrappedByMe ?? false
      scrapCount.value = p?.scrapCount ?? 0
      scrapNotice.value = null
      likePending.value = scrapPending.value = reporting.value = false
      actionError.value = reportError.value = ''
      needLogin.value = reportOpen.value = reportDone.value = false
    },
    { immediate: true },
  )

  /** 회원이면 true. 비회원이면 로그인 안내를 켜고 false. */
  function requireLogin(): boolean {
    if (auth.isLoggedIn) return true
    needLogin.value = true
    return false
  }

  async function onLike() {
    const p = post.value
    if (!p || likePending.value || !requireLogin()) return
    const mySeq = seq
    likePending.value = true
    actionError.value = ''
    try {
      const result = await toggleLike(p.id)
      if (mySeq !== seq) return
      liked.value = result.liked
      likeCount.value = result.likeCount
    } catch (e) {
      if (mySeq === seq) actionError.value = toApiError(e).message
    } finally {
      if (mySeq === seq) likePending.value = false
    }
  }

  async function onScrap() {
    const p = post.value
    if (!p || scrapPending.value || !requireLogin()) return
    const mySeq = seq
    scrapPending.value = true
    actionError.value = ''
    try {
      const result = await toggleScrap(p.id)
      if (mySeq !== seq) return
      scrapped.value = result.scrapped
      scrapCount.value = result.scrapCount
      scrapNotice.value = { scrapped: result.scrapped }
    } catch (e) {
      if (mySeq === seq) actionError.value = toApiError(e).message
    } finally {
      if (mySeq === seq) scrapPending.value = false
    }
  }

  function openReport() {
    if (!requireLogin()) return
    reportError.value = ''
    reportOpen.value = true
  }

  async function onReport(reason: ReportReason, memo: string) {
    const p = post.value
    if (!p || reporting.value) return
    const mySeq = seq
    reporting.value = true
    reportError.value = ''
    try {
      await reportPost(p.id, reason, memo)
      if (mySeq !== seq) return
      reportOpen.value = false
      reportDone.value = true
    } catch (e) {
      if (mySeq !== seq) return
      const err = toApiError(e)
      // 이미 신고한 글이면 같은 결과이므로 완료로 본다.
      if (err.code === 'ALREADY_REPORTED') {
        reportOpen.value = false
        reportDone.value = true
      } else {
        reportError.value = err.message
      }
    } finally {
      if (mySeq === seq) reporting.value = false
    }
  }

  return {
    loginLink,
    liked,
    likeCount,
    scrapped,
    scrapCount,
    scrapNotice,
    likePending,
    scrapPending,
    actionError,
    needLogin,
    reportOpen,
    reporting,
    reportError,
    reportDone,
    onLike,
    onScrap,
    openReport,
    onReport,
  }
}
