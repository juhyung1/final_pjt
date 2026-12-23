<script setup lang="ts">
import { ref, watch } from 'vue'
import BaseSteps from '@/components/common/BaseSteps.vue'
import type { EXPERIENCE_STEPS, ExperienceStep } from '../experienceSteps'

// 작성 단계 표시줄과 단계 제목. 단계가 바뀌면 새 제목으로 초점을 옮긴다(오류 때문에 돌아왔으면 뒤이어 부모가 오류 칸으로 옮긴다).
interface Props {
  steps: readonly (typeof EXPERIENCE_STEPS)[number][]
  current: ExperienceStep
}

const { current } = defineProps<Props>()

const heading = ref<HTMLElement | null>(null)
watch(
  () => current,
  () => {
    heading.value?.scrollIntoView({ block: 'nearest' })
    heading.value?.focus({ preventScroll: true })
  },
  { flush: 'post' },
)
</script>

<template>
  <div class="flex flex-col gap-5.5">
    <BaseSteps label="작성 단계" :steps="steps" :current="current" />
    <h2
      ref="heading"
      tabindex="-1"
      class="scroll-mt-40 font-heading text-title-sm text-ink outline-none"
    >
      {{ steps[current - 1]?.title }}
    </h2>
  </div>
</template>
