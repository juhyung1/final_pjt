// 휠·터치패드로 굴린 양을 "한 칸 앞/뒤"로 바꾼다. 날짜 선택 창에서 달을 넘길 때 쓴다.

/** 한 칸으로 치는 양(px). 마우스 휠 한 칸은 100px 이지만 화면 배율로 나뉘어 온다(배율 2.625 에서 38px). 배율 3배까지 한 칸에 넘어간다. */
const STEP_PX = 30
/** 한 칸 넘긴 뒤 쉬는 시간(ms). 터치패드는 손을 떼도 이벤트가 이어져, 없으면 몇 달씩 지나간다. */
const REST_MS = 100
/** 줄 단위로 알려 주는 브라우저(Firefox)의 한 줄. 휠 한 칸이 3줄이다. */
const LINE_PX = 34

type Wheel = Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'timeStamp'>

/** 휠 이벤트를 차례로 넣으면 넘길 칸을 돌려준다. 위로 굴리면 -1, 아래로 굴리면 1, 아직이면 0. */
export function createWheelStep(): (event: Wheel) => -1 | 0 | 1 {
  let sum = 0
  let steppedAt = -Infinity
  return ({ deltaY, deltaMode, timeStamp }) => {
    const px = deltaMode === 0 ? deltaY : deltaY * LINE_PX
    // 방향을 바꾸면 반대쪽으로 모아 둔 양은 버린다.
    sum = px * sum < 0 ? px : sum + px
    if (Math.abs(sum) < STEP_PX || timeStamp - steppedAt < REST_MS) return 0
    const step = sum < 0 ? -1 : 1
    sum = 0
    steppedAt = timeStamp
    return step
  }
}
