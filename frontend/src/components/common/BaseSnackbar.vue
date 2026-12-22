<script setup lang="ts" generic="T">
import { onBeforeUnmount, ref, watch } from 'vue'

// 방금 한 동작의 결과를 화면 아래 가운데에 알리는 어두운 알약(관심 공고 저장 알림과 같은 모양). notice 가 바뀔 때마다 5초 동안 뜬다.
// 마우스를 올리거나 초점이 들어온 동안은 사라지지 않아 버튼을 누를 시간이 남는다.
interface Props {
  notice: T | null
}
const { notice } = defineProps<Props>()
const SHOW_MS = 5000

const visible = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function hold() {
  clearTimeout(timer)
}
function start() {
  hold()
  timer = setTimeout(() => (visible.value = false), SHOW_MS)
}
watch(
  () => notice,
  (next) => {
    hold()
    visible.value = next !== null
    if (visible.value) start()
  },
)
onBeforeUnmount(hold)
</script>

<template>
  <Transition name="rise">
    <div
      v-if="visible && notice"
      class="pointer-events-none fixed right-20 bottom-[calc(4rem+env(safe-area-inset-bottom)+1rem)] left-4 z-toast flex justify-center md:inset-x-4 md:bottom-10"
    >
      <div
        class="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-4 gap-y-1.5 rounded-dialog bg-ink px-5 py-3.5 text-sm text-white shadow-toast"
        role="status"
        @mouseenter="hold"
        @mouseleave="start"
        @focusin="hold"
        @focusout="start"
      >
        <slot :notice="notice" />
      </div>
    </div>
  </Transition>
</template>
