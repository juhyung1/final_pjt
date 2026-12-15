<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'

// S-20 "관심 공고 저장 완료" 토스트: 화면 아래 가운데에 어두운 알약(ink 바탕, 흰 글자 14)이 6초 동안 뜬다.
// 오른쪽 파란 글자 링크가 저장한 공고 목록으로 보낸다. result 가 null 이 아닌 값으로 바뀔 때마다 다시 뜬다.
interface Props {
  result: 'saved' | 'duplicate' | null
}

const props = defineProps<Props>()
const SHOW_MS = 6000

const visible = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

watch(
  () => props.result,
  (value) => {
    clearTimeout(timer)
    visible.value = value !== null
    if (visible.value) timer = setTimeout(() => (visible.value = false), SHOW_MS)
  },
)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <Transition name="rise">
    <div
      v-if="visible"
      class="pointer-events-none fixed right-20 bottom-[calc(4rem+env(safe-area-inset-bottom)+1rem)] left-4 z-toast flex justify-center md:inset-x-4 md:bottom-10"
    >
      <div
        class="pointer-events-auto flex items-center gap-4 rounded-dialog bg-ink px-5 py-3.5 text-sm text-white shadow-toast"
        role="status"
      >
        <span>{{ result === 'saved' ? '관심 공고에 저장했어요' : '이미 저장한 공고예요' }}</span>
        <RouterLink
          class="font-bold whitespace-nowrap text-primary-300 no-underline"
          :to="{ name: 'ScrapList' }"
        >
          관심 공고 보기 →
        </RouterLink>
      </div>
    </div>
  </Transition>
</template>
