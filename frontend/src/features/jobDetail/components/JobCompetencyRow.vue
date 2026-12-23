<script setup lang="ts">
import { ref, useId } from 'vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import { experienceTitle } from '@/utils/experienceTitle'
import { proposalQuery } from '@/utils/proposalQuery'
import { cn } from '@/utils/cn'
import type { CompetencyFit } from '../jobFit'

// S-18 핵심 역량 한 줄. 내 기록에 있으면 "경험 N건"을 눌러 그 경험 목록을 펼치고, 없으면 실험 제안으로 간다.
interface Props {
  fit: CompetencyFit
  jobRoleId: number
}

const { fit, jobRoleId } = defineProps<Props>()
const isOpen = ref(false)
const listId = useId()
const LINK = 'text-label font-semibold text-primary-600'
</script>

<template>
  <li class="py-3">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      <span class="min-w-0 flex-1 basis-40 text-body-md wrap-anywhere text-ink">{{
        fit.name
      }}</span>
      <BaseStatus :mark="fit.experiences.length ? 'done' : 'todo'">
        {{ fit.experiences.length ? '있음' : '아직 없음' }}
      </BaseStatus>
      <span class="ml-auto flex w-28 justify-end">
        <button
          v-if="fit.experiences.length"
          type="button"
          :class="cn(LINK, 'inline-flex items-center gap-1')"
          :aria-expanded="isOpen"
          :aria-controls="listId"
          @click="isOpen = !isOpen"
        >
          경험 {{ fit.experiences.length }}건
          <BaseIcon
            name="chevron-down"
            :size="14"
            :class="cn('transition-transform', isOpen && 'rotate-180')"
          />
        </button>
        <RouterLink
          v-else
          :class="LINK"
          :to="{
            name: 'ExperimentProposal',
            query: proposalQuery(jobRoleId, { id: fit.competencyId, name: fit.name }),
          }"
          >실험 제안 받기</RouterLink
        >
      </span>
    </div>
    <BaseCollapse :id="listId" :open="isOpen">
      <ul class="flex flex-col gap-1.5 pt-3 pl-3" :aria-label="`${fit.name} 경험`">
        <li v-for="item in fit.experiences" :key="item.id" class="flex gap-3 text-sm">
          <RouterLink
            class="min-w-0 flex-1 truncate text-ink hover:text-primary-600"
            :to="{ name: 'ExperienceDetail', params: { id: item.id } }"
            >{{ experienceTitle(item) }}</RouterLink
          >
          <span class="shrink-0 text-ink-muted">{{ item.doneDate }}</span>
        </li>
      </ul>
    </BaseCollapse>
  </li>
</template>
