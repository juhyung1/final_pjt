<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import { scrapSignal } from '@/features/posting/scrapSignal'

// 관심 공고 저장·취소 토스트: 화면 아래 가운데에 어두운 알약(ink 바탕, 흰 글자 14)이 5초 동안 뜬다.
// 오른쪽 파란 글자 링크가 저장한 공고 목록으로 보낸다. 하트를 누를 때마다 다시 뜬다.
// "실행 취소"는 방금 한 저장·취소를 되돌린다(useScrapToggle 이 넘긴 undo). 되돌린 결과를 알릴 때는 버튼이 없다.
// 오른쪽 위 × 를 누르면 5초를 기다리지 않고 바로 닫힌다.
const SHOW_MS = 5000

const visible = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

watch(scrapSignal, (signal) => {
  clearTimeout(timer)
  visible.value = signal !== null
  if (visible.value) timer = setTimeout(() => (visible.value = false), SHOW_MS)
})
onBeforeUnmount(() => clearTimeout(timer))

function close() {
  clearTimeout(timer)
  visible.value = false
}
</script>

<template>
  <Transition name="rise">
    <div
      v-if="visible"
      class="pointer-events-none fixed right-20 bottom-[calc(4rem+env(safe-area-inset-bottom)+1rem)] left-4 z-toast flex justify-center md:inset-x-4 md:bottom-10"
    >
      <div
        class="pointer-events-auto relative flex max-w-full flex-wrap items-center gap-x-4 gap-y-1.5 rounded-dialog bg-ink py-3.5 pr-14 pl-5 text-sm text-white shadow-toast"
        role="status"
      >
        <div class="flex flex-col gap-0.5">
          <span>{{
            scrapSignal?.isSaved ? '관심 공고에 저장했어요' : '관심 공고에서 뺐어요'
          }}</span>
          <span v-if="scrapSignal?.scheduleAdded" class="text-xs text-white/80">
            마감일을 내 일정에 추가했어요
            <RouterLink class="font-bold text-primary-300 no-underline" :to="{ name: 'Schedules' }">
              일정 보기
            </RouterLink>
          </span>
        </div>
        <button
          v-if="scrapSignal?.undo"
          type="button"
          class="cursor-pointer font-bold whitespace-nowrap text-white underline underline-offset-4"
          @click="scrapSignal.undo()"
        >
          실행 취소
        </button>
        <RouterLink
          v-if="scrapSignal?.isSaved"
          class="font-bold whitespace-nowrap text-primary-300 no-underline"
          :to="{ name: 'ScrapList' }"
        >
          관심 공고 보기 →
        </RouterLink>
        <BaseCloseButton
          class="absolute top-0.5 right-1 md:top-2 md:right-2"
          label="관심 공고 알림 닫기"
          is-on-dark
          @click="close"
        />
      </div>
    </div>
  </Transition>
</template>
