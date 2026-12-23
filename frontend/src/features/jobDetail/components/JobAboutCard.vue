<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseClampText from '@/components/common/BaseClampText.vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { hasCareernetContent, jobSourceNote } from '@/features/posting/jobRoleCards'
import type { JobRole } from '@/types/jobRole'

// S-18 "이 직무가 하는 일"(12/23): 설명 3줄과 출처·기준일만 보이고, 예시 작업·커리어넷 설명·출처 목록은 "직무 설명 더 보기"로 접는다.
interface Props {
  role: JobRole
}

const { role } = defineProps<Props>()

const isOpen = ref(false)
const moreId = useId()
const LABEL = 'text-label font-semibold text-ink'
const sourceLine = computed(() => {
  const names = role.sources.map((s) => s.name).join(' · ')
  const latest = role.sources
    .map((s) => s.baseDate ?? '')
    .sort()
    .at(-1)
  return [names && `출처 ${names}`, latest && `기준일 ${latest}`].filter(Boolean).join(' · ')
})
</script>

<template>
  <BaseCard title="이 직무가 하는 일">
    <BaseClampText
      class="text-body-md break-words text-ink"
      :text="role.description"
      :lines="3"
      preserve-lines
    />
    <p v-if="sourceLine" class="text-xs wrap-anywhere text-ink-muted">{{ sourceLine }}</p>
    <BaseTextButton
      class="self-start"
      :aria-expanded="isOpen"
      :aria-controls="moreId"
      @click="isOpen = !isOpen"
    >
      {{ isOpen ? '직무 설명 접기' : '직무 설명 더 보기' }}
    </BaseTextButton>
    <BaseCollapse :id="moreId" :open="isOpen" class="-mt-3">
      <div class="flex flex-col gap-5 pt-3">
        <section v-if="role.exampleTasks.length" class="flex flex-col gap-2">
          <h3 :class="LABEL">예시 작업</h3>
          <ul class="flex list-disc flex-col gap-1.5 pl-5 text-sm text-ink">
            <li v-for="task in role.exampleTasks" :key="task">{{ task }}</li>
          </ul>
        </section>
        <section
          v-if="hasCareernetContent(role.careernet) && role.careernet"
          class="flex flex-col gap-2"
        >
          <h3 :class="LABEL">커리어넷 설명</h3>
          <p v-if="role.careernet.jobName" class="text-sm text-ink">
            커리어넷 직업명: {{ role.careernet.jobName }}
          </p>
          <p class="text-sm break-words whitespace-pre-line text-ink-soft">
            {{ role.careernet.summary }}
          </p>
          <p v-if="role.careernet.syncedAt" class="text-xs text-ink-muted">
            {{ role.careernet.syncedAt.slice(0, 10) }}에 가져왔어요.
          </p>
        </section>
        <section v-if="role.sources.length" class="flex flex-col gap-2">
          <h3 :class="LABEL">출처·기준일</h3>
          <ul class="flex flex-col gap-1.5 text-sm wrap-anywhere">
            <li
              v-for="s in role.sources"
              :key="s.name"
              class="flex flex-wrap justify-between gap-x-3"
            >
              <span class="text-ink">{{ s.name }}</span>
              <span class="text-ink-muted">{{ s.baseDate ?? '기준일 확인 중' }}</span>
            </li>
          </ul>
          <p class="text-xs text-ink-muted">
            {{ jobSourceNote(hasCareernetContent(role.careernet)) }}
          </p>
        </section>
      </div>
    </BaseCollapse>
  </BaseCard>
</template>
