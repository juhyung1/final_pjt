<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { holdReasonText } from '@/api/analyses'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import { useEvidence } from '@/features/analysis/composables/useEvidence'
import { useSwipeToClose } from '@/composables/useSwipeToClose'
import { usePanelSheet } from '@/features/analysis/composables/usePanelSheet'
import type { AnalysisScore } from '@/types/analysis'
import { cn } from '@/utils/cn'
import EvidenceList from './EvidenceList.vue'
import EvidenceRadar from './EvidenceRadar.vue'
import EvidenceSummary from './EvidenceSummary.vue'

// S-11 근거 패널(Figma "S-11 근거 패널": 너비 368, 안쪽 여백 24, 간격 14). 한 직무의 점수가 어떤 기록에서 나왔는지 보여 준다.
// 1024px 이상에서는 S-10 오른쪽 칸, 그보다 좁으면 아래에서 올라오는 전체 화면 시트다(화면 설계서 S-11 배치).
// 근거를 읽는 일은 useEvidence, 시트의 포커스·스크롤 잠금은 usePanelSheet 가 맡는다.
interface Props {
  analysisId: number
  /** 분석의 직무별 점수 한 줄(api/analyses.ts normalizeScore) */
  role: AnalysisScore
  periodStart?: string
  periodEnd?: string
  /** 고르기 전에 보이는 처음 직무: 닫기 버튼과 시트 동작 없이 오른쪽 칸에만 둔다 */
  passive?: boolean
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
const { isSheet, onKeydown } = usePanelSheet(
  panelRef,
  titleRef,
  () => emit('close'),
  () => !props.passive,
)

// 시트일 때만 맨 위 손잡이를 아래로 끌어 닫는다(useSwipeToClose).
const swipe = useSwipeToClose(panelRef, () => emit('close'))

const holdText = computed(() => holdReasonText(props.role.holdReason))
</script>

<template>
  <aside
    ref="panelRef"
    :class="
      cn(
        'flex min-w-0 flex-col gap-3.5 rounded-lg border border-line-card bg-surface p-6',
        isSheet ? 'fixed inset-0 z-modal overflow-y-auto rounded-none border-0' : 'sticky',
      )
    "
    :style="
      isSheet
        ? undefined
        : {
            top: 'calc(var(--header-height) + 1rem)',
            maxHeight: 'calc(100vh - var(--header-height) - 2rem)',
            overflowY: 'auto',
          }
    "
    :role="isSheet ? 'dialog' : 'complementary'"
    :aria-modal="isSheet ? 'true' : undefined"
    :aria-labelledby="titleId"
    @keydown="onKeydown"
  >
    <div
      v-if="isSheet"
      class="-mt-3 -mb-1 flex h-6 shrink-0 touch-none items-center justify-center self-stretch"
      aria-hidden="true"
      @pointerdown="swipe.onPointerdown"
      @pointermove="swipe.onPointermove"
      @pointerup="swipe.onPointerup"
      @pointercancel="swipe.onPointercancel"
    >
      <span class="h-1 w-10 rounded-full bg-border-strong"></span>
    </div>
    <header class="flex items-center justify-between gap-3">
      <h2
        :id="titleId"
        ref="titleRef"
        class="m-0 font-heading text-title-lg wrap-anywhere text-ink"
        tabindex="-1"
      >
        <RouterLink
          :to="{ name: 'JobDetail', params: { id: role.jobRoleId } }"
          class="text-inherit no-underline hover:underline"
        >
          {{ role.jobRoleName }}
        </RouterLink>
      </h2>
      <BaseCloseButton v-if="!passive" label="근거 패널 닫기" @click="emit('close')" />
    </header>

    <EvidenceSummary :role="role" :period-start="periodStart" :period-end="periodEnd" />

    <p v-if="holdText" class="rounded-row bg-warning-50 p-3 text-xs text-warning-600">
      {{ holdText }}
    </p>

    <EvidenceRadar :job-role-id="role.jobRoleId" :items="items" />

    <h3 class="m-0 text-sm font-bold text-ink">근거</h3>
    <EvidenceList :items="items" :loading="loading" :error="error" @retry="load" />

    <section v-if="questions.length" class="flex flex-col gap-1 rounded-row bg-danger-50 p-3">
      <h3 class="m-0 text-xs font-bold text-danger-600">다음 질문</h3>
      <p v-for="question in questions" :key="question" class="m-0 text-label text-ink">
        {{ question }}
      </p>
    </section>

    <BaseButton variant="secondary" block :to="{ name: 'ExperienceNew' }">
      기록하러 가기
    </BaseButton>
  </aside>
</template>
