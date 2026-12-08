<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { cn } from '@/utils/cn'

// 긴 글을 6줄까지만 보이고, 넘칠 때만 [더보기]/[접기] 를 보여 준다. 줄 수를 세지 않고 잘린 상자의 scrollHeight 가
// clientHeight 보다 큰지 잰다(글자 크기·화면 너비가 달라도 맞다). 글이 바뀌거나 너비가 바뀌면 ResizeObserver 가 다시 잰다.
interface Props {
  text?: string
  /** 줄바꿈을 그대로 보인다(회고처럼 사용자가 줄을 나눠 쓴 글) */
  preserveLines?: boolean
}

const { text = '', preserveLines = false } = defineProps<Props>()

const box = ref<HTMLElement | null>(null)
const expanded = ref(false)
const isOverflowing = ref(false)
const bodyId = useId()
let observer: ResizeObserver | undefined

function measure() {
  const el = box.value
  // 펼친 동안에는 넘침 여부를 다시 재지 않는다(펼친 상자는 잘리지 않아 항상 false 로 나온다). 접기 버튼이 사라지면 안 된다.
  if (!el || expanded.value) return
  isOverflowing.value = el.scrollHeight > el.clientHeight + 1
}

onMounted(() => {
  measure()
  if (box.value && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(measure)
    observer.observe(box.value)
  }
})
onBeforeUnmount(() => observer?.disconnect())
watch(
  () => text,
  async () => {
    expanded.value = false
    await nextTick()
    measure()
  },
)
</script>

<template>
  <div class="flex flex-col items-start gap-1">
    <div
      :id="bodyId"
      ref="box"
      :class="cn('w-full', !expanded && 'line-clamp-6', preserveLines && 'whitespace-pre-line')"
    >
      <slot>{{ text }}</slot>
    </div>
    <button
      v-if="isOverflowing"
      type="button"
      class="rounded-sm text-sm font-semibold text-primary-600 hover:underline"
      :aria-expanded="expanded"
      :aria-controls="bodyId"
      @click="expanded = !expanded"
    >
      {{ expanded ? '접기' : '더보기' }}
    </button>
  </div>
</template>
