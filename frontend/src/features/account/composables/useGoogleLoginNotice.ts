import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { loginNotice, withoutGoogleQuery, type GoogleNotice } from '../googleAuthRules'

/** 로그인 화면: 구글 로그인 결과 쿼리(?oauth=…)를 한 번 읽어 안내로 바꾸고, 새로 고침에 다시 뜨지 않게 주소에서 지운다. */
export function useGoogleLoginNotice() {
  const route = useRoute()
  const router = useRouter()
  const notice = ref<GoogleNotice | null>(loginNotice(route.query))
  if (notice.value) void router.replace({ query: withoutGoogleQuery(route.query) as never })
  return { notice }
}
