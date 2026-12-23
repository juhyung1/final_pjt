<script setup lang="ts">
import { computed } from 'vue'
import AiStatus from '@/components/ai/AiStatus.vue'
import type { useCoverWorkspace } from '@/features/posting/composables/useCoverWorkspace'
import type { CoverJobKind } from '@/features/posting/aiJobEntry'
import { FEATURES } from '@/api/coverLetter'
import { AI_STAGES } from '@/utils/aiWaitStages'

// 초안·첨삭·다시 쓰기 요청의 진행·실패·중단 안내. 다시 시도해도 같은 이유(평가용 공고·경험 없음 등)면 안내 글만 보인다.
interface Props {
  work: ReturnType<typeof useCoverWorkspace>
  kind: CoverJobKind
}

const { work, kind } = defineProps<Props>()
const job = computed(() => work[`${kind}Job` as const].value)
const REASSURE: Record<CoverJobKind, string> = {
  draft: '자소서 도우미가 안 돼도 공고와 내 경험 기록은 그대로 볼 수 있어요.',
  review: '첨삭이 안 돼도 쓴 글은 그대로 남아 있어요.',
  rewrite: '다시 쓰기가 안 돼도 쓴 글과 답은 그대로 남아 있어요.',
}
const status = computed(() => job.value.status.value)
const resumable = computed(() => job.value.stoppedWaiting.value)
const blocking = computed(() => work.blockingOf(job.value))
</script>

<template>
  <p v-if="blocking" class="rounded-row bg-chip-neutral p-3 text-sm text-ink" role="alert">
    {{ blocking }}
    <RouterLink v-if="kind === 'draft'" class="text-primary-600" :to="{ name: 'ExperienceNew' }"
      >경험 기록하기</RouterLink
    >
  </p>
  <AiStatus
    v-else-if="(status !== 'idle' && status !== 'succeeded') || resumable"
    :status="status"
    :error="work.statusError(job)"
    :feature="FEATURES[kind]"
    :stages="AI_STAGES.coverReview"
    cancelable
    :resumable="resumable"
    @retry="job.retry()"
    @cancel="job.cancel()"
    @resume="job.resume()"
  >
    {{ REASSURE[kind] }}
  </AiStatus>
</template>
