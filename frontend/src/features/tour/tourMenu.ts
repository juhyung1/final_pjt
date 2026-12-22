import { reactive } from 'vue'

// 좁은 화면에서는 상단 메뉴가 햄버거 안에 있어서, 둘러보는 동안 AppHeader 가 전체 메뉴를 펼쳐 둔다.
// 사용자가 직접 여닫는 상태(AppHeader 의 open)와 따로 둔다. 같이 쓰면 말풍선(body 로 옮겨 그린다)을 누를 때
// "바깥 클릭"으로 메뉴가 닫힌다.
export const tourMenu = reactive({
  /** useCoachTour 가 쓰고 AppHeader 가 읽는다. */
  held: false,
  /** 펼쳐 둔 동안 햄버거(닫기) 버튼을 누른 횟수. 늘어나면 둘러보기를 끝낸다. */
  dismissed: 0,
})
