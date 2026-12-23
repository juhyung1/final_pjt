import { useRoute, useRouter } from 'vue-router'

const toTop = () => window.scrollTo({ top: 0 })

/**
 * 지금 보고 있는 화면의 메뉴를 다시 눌렀을 때 맨 위로 올린다. 돌려주는 함수를 메뉴 링크의 click 에 붙인다.
 * 주소가 같으면 라우터가 이동하지 않아 바로 올린다. 쿼리만 다르면(검색·탭) 이동한 뒤에 올린다.
 * 먼저 올리면 라우터가 올린 위치를 저장해 뒤로 가기가 보던 자리로 돌아오지 못한다.
 * 다른 화면으로 가는 이동은 router/scrollBehavior.ts 가 맨 위에서 시작한다.
 */
export function useMenuScroll() {
  const route = useRoute()
  const router = useRouter()

  return (to: string, event: MouseEvent) => {
    // 새 탭·새 창으로 여는 클릭은 이 화면을 옮기지 않는다
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const target = router.resolve(to)
    if (target.fullPath === route.fullPath) toTop()
    else if (target.path === route.path) {
      const stop = router.afterEach(() => {
        stop()
        toTop()
      })
    }
  }
}
