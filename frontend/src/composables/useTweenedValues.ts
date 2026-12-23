import { onMounted, onScopeDispose, shallowRef, watch, type Ref } from 'vue'
import {
  isSameShape,
  isSameValues,
  tweenValues,
  zeroValues,
  type ValueGrid,
} from '@/utils/valueTween'

const OPEN_MS = 700
const CHANGE_MS = 400

/**
 * 그래프 값을 화면에 그릴 중간 값으로 바꾼다. SVG 의 points 는 CSS 로 이어지지 않아 프레임마다 값을 계산한다.
 * isSeen 이 true 가 되면 0에서 펼쳐지고, 그 뒤 값이 바뀌면 지금 그려진 모양에서 새 모양으로 이어진다.
 * 축이나 선의 개수가 달라지면 0에서 새로 펼친다. isSeen 이 false 면(아직 안 보임·움직임 줄이기) 바로 최종 값이다.
 */
export function useTweenedValues(target: () => ValueGrid, isSeen: Ref<boolean>) {
  let goal = target()
  const shown = shallowRef<ValueGrid>(goal)
  let frame = 0

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
  }

  function finish() {
    stop()
    shown.value = goal
  }

  function run(from: ValueGrid, duration: number) {
    stop()
    shown.value = from
    const to = goal
    const start = performance.now()
    const step = (now: number) => {
      // 첫 프레임의 시각이 start 보다 앞설 수 있다
      const elapsed = Math.max(0, now - start)
      shown.value = tweenValues(from, to, elapsed, duration)
      frame = elapsed < duration ? requestAnimationFrame(step) : 0
    }
    frame = requestAnimationFrame(step)
  }

  watch(target, (next) => {
    // 부모가 다시 그려져 배열만 새로 만들어진 때는 하던 움직임을 그대로 둔다
    if (isSameValues(next, goal)) return
    goal = next
    if (!isSeen.value) finish()
    else if (isSameShape(shown.value, next)) run(shown.value, CHANGE_MS)
    else run(zeroValues(next), OPEN_MS)
  })
  watch(isSeen, (seen) => {
    if (seen) run(zeroValues(goal), OPEN_MS)
  })

  // 인쇄에는 중간 모양이 찍히지 않게 끝 모양으로 옮긴다
  onMounted(() => window.addEventListener('beforeprint', finish))
  onScopeDispose(() => {
    stop()
    window.removeEventListener('beforeprint', finish)
  })

  return shown
}
