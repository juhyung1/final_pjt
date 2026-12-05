<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { holdReasonText } from '@/api/analyses'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import { useEvidence } from '@/features/analysis/composables/useEvidence'
import { usePanelSheet } from '@/features/analysis/composables/usePanelSheet'
import type { AnalysisScore } from '@/types/analysis'
import { cn } from '@/utils/cn'
import EvidenceList from './EvidenceList.vue'
import EvidenceSummary from './EvidenceSummary.vue'

// S-11 근거 상세 패널. 한 직무의 점수가 어떤 기록에서 나왔는지 보여 준다.
// 1024px 이상에서는 S-10 오른쪽 칸, 그보다 좁으면 아래에서 올라오는 전체 화면 시트다(화면 설계서 S-11 배치).
// 근거를 읽는 일은 useEvidence, 시트의 포커스·스크롤 잠금은 usePanelSheet 가 맡는다.
interface Props {
  analysisId: number
  /** 분석의 직무별 점수 한 줄(api/analyses.ts normalizeScore) */
  role: AnalysisScore
  periodStart?: string
  periodEnd?: string
}

const props = defineProps<Props>()
const emit = defineEmits<{ (e: 'close'): void }>()

const titleId = useId()
const panelRef = ref<HTMLElement | null>(null)
const titleRef = ref<HTMLElement | null>(null)

const { items, questions, loading, error, load } = useEvidence(
  () => props.analysisId,
  () => props.role.jobRoleId,
  () => props.role.holdReason,
)
const { isSheet, onKeydown } = usePanelSheet(panelRef, titleRef, () => emit('close'))

const holdText = computed(() => holdReasonText(props.role.holdReason))

const SECTION_TITLE = 'text-body-md font-bold text-ink'
</script>

<template>
  <aside
    ref="panelRef"
    :class="
      cn(
        'flex min-w-0 flex-col rounded-card border border-line-card bg-white',
        isSheet ? 'fixed inset-0 z-modal animate-sheet-up rounded-none border-0' : 'sticky',
      )
    "
    :style="
      isSheet
        ? undefined
        : {
            top: 'calc(var(--header-height) + 1rem)',
            maxHeight: 'calc(100vh - var(--header-height) - 2rem)',
          }
    "
    :role="isSheet ? 'dialog' : 'complementary'"
    :aria-modal="isSheet ? 'true' : undefined"
    :aria-labelledby="titleId"
    @keydown="onKeydown"
  >
    <header class="flex items-center justify-between gap-3 border-b border-line-card px-5 py-4">
      <h2
        :id="titleId"
        ref="titleRef"
        class="font-heading text-title-sm font-bold wrap-anywhere text-ink"
        tabindex="-1"
      >
        {{ role.jobRoleName }} 근거
      </h2>
      <BaseCloseButton label="근거 패널 닫기" @click="emit('close')" />
    </header>

    <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5">
      <EvidenceSummary :role="role" :period-start="periodStart" :period-end="periodEnd" />

      <p v-if="holdText" class="rounded-row bg-notice-soft p-3 text-body-sm text-notice-ink">
        {{ holdText }}
      </p>

      <section class="flex flex-col gap-3" :aria-labelledby="`${titleId}-list`">
        <h3 :id="`${titleId}-list`" :class="SECTION_TITLE">근거 목록</h3>
        <EvidenceList :items="items" :loading="loading" :error="error" @retry="load" />
      </section>

      <section
        v-if="questions.length"
        class="flex flex-col gap-3"
        :aria-labelledby="`${titleId}-questions`"
      >
        <h3 :id="`${titleId}-questions`" :class="SECTION_TITLE">다음 질문</h3>
        <ul class="flex list-disc flex-col gap-2 pl-4 text-body-md text-ink">
          <li v-for="question in questions" :key="question">{{ question }}</li>
        </ul>
        <RouterLink :to="{ name: 'ExperienceNew' }" class="text-body-sm text-primary">
          기록하러 가기
        </RouterLink>
      </section>

      <RouterLink
        :to="{ name: 'JobDetail', params: { id: role.jobRoleId } }"
        class="text-body-sm text-primary"
      >
        {{ role.jobRoleName }} 직무 보기
      </RouterLink>
    </div>
  </aside>
</template>
