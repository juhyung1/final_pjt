import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { googleStartUrl } from '@/api/googleAuth'
import { reauthNotice, withoutGoogleQuery, type GoogleNotice } from '../googleAuthRules'

/**
 * 마이페이지 탈퇴 전 구글 재인증(구글 가입 회원은 비밀번호가 없다). 서버 콜백이 돌려준 결과 쿼리(?reauth=…)를 한 번 읽어
 * 안내·확인됨 상태로 바꾸고 주소에서 지운다. 확인은 서버 세션에 5분·한 번만 남는다(GoogleLoginService.consumeReauth).
 */
export function useGoogleReauth() {
  const route = useRoute()
  const router = useRouter()
  const read = reauthNotice(route.query)
  const notice = ref<GoogleNotice | null>(read.notice)
  const isReauthed = ref(read.reauthed)
  /** 결과를 들고 돌아왔으면 탈퇴 카드를 바로 연다. */
  const isReturning = read.notice !== null
  if (isReturning) void router.replace({ query: withoutGoogleQuery(route.query) as never })

  function start() {
    window.location.assign(googleStartUrl('reauth', '/me'))
  }

  function expire(message: string) {
    isReauthed.value = false
    notice.value = { tone: 'error', message }
  }

  return { notice, isReauthed, isReturning, start, expire }
}
