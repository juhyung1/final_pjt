/**
 * 카카오맵 JavaScript SDK를 한 번만 불러온다.
 * - 키는 .env 의 VITE_KAKAO_MAP_JS_KEY (카카오디벨로퍼스 > 플랫폼 키 > JavaScript 키)
 * - 키가 없거나 불러오기에 실패하면 reject → 화면은 목록으로 대체한다.
 * - 카카오 로컬 API 좌표는 저장 금지 정책이라, 지도에는 우리 DB(regions)의 좌표만 쓴다.
 */
let loading = null

export const KAKAO_MAP_ERROR = {
  NO_KEY: 'NO_KEY',
  LOAD_FAILED: 'LOAD_FAILED',
}

export function hasKakaoMapKey() {
  return Boolean(import.meta.env.VITE_KAKAO_MAP_JS_KEY)
}

export function loadKakaoMaps() {
  const key = import.meta.env.VITE_KAKAO_MAP_JS_KEY
  if (!key) return Promise.reject(new Error(KAKAO_MAP_ERROR.NO_KEY))
  if (window.kakao?.maps?.LatLng) return Promise.resolve(window.kakao)
  if (loading) return loading

  loading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false`
    script.async = true
    script.onload = () => {
      if (!window.kakao?.maps) {
        fail()
        return
      }
      window.kakao.maps.load(() => resolve(window.kakao))
    }
    script.onerror = fail
    document.head.appendChild(script)

    function fail() {
      script.remove()
      loading = null // 다음 화면 진입 때 다시 시도
      reject(new Error(KAKAO_MAP_ERROR.LOAD_FAILED))
    }
  })
  return loading
}
