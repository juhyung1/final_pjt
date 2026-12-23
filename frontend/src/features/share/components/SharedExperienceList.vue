<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import type { SharedExperience } from '@/types/share'

// 멘토 화면의 "근거가 된 경험": 상자 하나에 줄로 날짜 · 한 일 · 역량. 주인이 근거 경험 공개를 켠 경우에만 부모가 보여 준다.
interface Props {
  experiences: SharedExperience[]
}

const { experiences } = defineProps<Props>()
</script>

<template>
  <BaseCard title="근거가 된 경험">
    <p v-if="experiences.length === 0" class="text-sm text-ink-muted">보여 줄 경험이 없어요.</p>
    <ul v-else class="divide-y divide-line-soft">
      <li
        v-for="experience in experiences"
        :key="experience.key"
        class="flex flex-col gap-1 py-3 md:flex-row md:gap-5"
      >
        <time class="shrink-0 text-sm text-ink-muted md:w-24" :datetime="experience.doneDate">{{
          experience.doneDate
        }}</time>
        <p class="min-w-0 flex-1 text-sm wrap-anywhere whitespace-pre-line text-ink">
          {{ experience.task }}
        </p>
        <p class="text-sm wrap-anywhere text-ink-soft md:w-56 md:text-right">
          {{ experience.competencies.map((c) => c.name).join(' · ') }}
        </p>
      </li>
    </ul>
  </BaseCard>
</template>
