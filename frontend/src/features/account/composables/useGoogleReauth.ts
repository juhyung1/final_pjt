import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { googleStartUrl } from '@/api/googleAuth'
import { reauthNotice, withoutGoogleQuery, type GoogleNotice } from '../googleAuthRules'

/**
 * 설정의 회원 탈퇴 전 구글 재인증(구글 가입 회원은 비밀번호가 없다). 서버 콜백이 돌려준 결과 쿼리(?reauth=…)를 한 번 읽어
 * 안내·확인됨 상태로 바꾸고 주소에서 지운다. 확인은 서버 세션에 5분·한 번만 남는다(GoogleLoginService.consumeReauth).
 */
export function useGoogleReauth() {
  const route = useRoute()
  const router = useRouter()
  const read = reauthNotice(route.query)
  const notice = ref<GoogleNotice | null>(read.notice)
  const isReauthed = ref(read.reauthed)
  /** 결과를 들고 막 돌아온 동안만 true. 주소가 ?tab=withdraw 로 바뀌면 끝난다(계속 true 면 취소·다른 항목으로 나갈 수 없다). */
  const isReturning = ref(read.notice !== null)
  // 서버는 /settings?reauth=… 로 돌려보낸다. 여기서 회원 탈퇴 항목으로 연다.
  if (isReturning.value) {
    const query = { ...withoutGoogleQuery(route.query), tab: 'withdraw' } as never
    void router.replace({ query }).finally(() => {
      isReturning.value = false
    })
  }

  function start() {
    window.location.assign(googleStartUrl('reauth', '/settings'))
  }

  function expire(message: string) {
    isReauthed.value = false
    notice.value = { tone: 'error', message }
  }

  return { notice, isReauthed, isReturning, start, expire }
}
