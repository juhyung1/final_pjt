<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import CompetencyTagList from '@/components/record/CompetencyTagList.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import type { SharedExperience } from '@/types/share'

// 멘토 화면의 "근거가 된 경험". 주인이 근거 경험 공개를 켠 경우에만 부모가 이 카드를 보여 준다.
interface Props {
  experiences: SharedExperience[]
}

const { experiences } = defineProps<Props>()
</script>

<template>
  <BaseCard title="근거가 된 경험">
    <p v-if="experiences.length === 0" class="text-body-sm text-ink-muted">
      보여 줄 경험이 없어요.
    </p>
    <ul v-else class="flex flex-col gap-4">
      <li
        v-for="experience in experiences"
        :key="experience.key"
        class="flex flex-col gap-2 border-b border-line pb-4 last:border-b-0 last:pb-0"
      >
        <div class="flex items-center gap-2 text-body-sm text-ink-muted">
          <time :datetime="experience.doneDate">{{ experience.doneDate }}</time>
          <ExperienceTypeBadge v-if="experience.type" :type="experience.type" />
        </div>
        <p class="text-body-sm wrap-anywhere whitespace-pre-line text-ink">{{ experience.task }}</p>
        <CompetencyTagList :tags="experience.competencies" />
      </li>
    </ul>
  </BaseCard>
</template>
