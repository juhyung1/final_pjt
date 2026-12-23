<script setup lang="ts">
import { computed } from 'vue'
import { MAX_ANSWER_CHARS } from '@/api/coverLetter'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { useCoverGuide } from '@/features/posting/composables/useCoverGuide'
import type { CoverCheckStatus } from '@/types/cover'

// 글의 구조: 문항 유형에 맞는 항목이 글에 있는지 보고, 모자란 항목은 질문에 답하게 한다. 답을 넣어 다시 쓰기를 요청한다.
interface Props {
  guide: ReturnType<typeof useCoverGuide>
}

const { guide } = defineProps<Props>()
const { checks, isReplaced, questionType, material, answers, filled, isRewriting } = guide

const LOOK: Record<CoverCheckStatus, { label: string; tone: 'success' | 'notice' | 'danger' }> = {
  GOOD: { label: '있음', tone: 'success' },
  WEAK: { label: '약함', tone: 'notice' },
  MISSING: { label: '없음', tone: 'danger' },
}
const lacking = computed(() => checks.value.filter((c) => c.status !== 'GOOD').length)
</script>

<template>
  <BaseCard v-if="isReplaced" padding="md" as="section" aria-label="글의 구조">
    <h2 class="text-title-sm font-semibold text-ink" role="status">답변을 넣은 글로 바꿨어요</h2>
    <p class="text-sm text-ink-soft">첨삭을 다시 받으면 바뀐 글의 구조를 확인할 수 있어요.</p>
    <BaseButton variant="secondary" size="sm" @click="guide.reviewAgain">다시 첨삭 받기</BaseButton>
  </BaseCard>
  <BaseCard v-else padding="md" as="section" aria-label="글의 구조">
    <header class="flex flex-col gap-1">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-title-sm font-semibold text-ink">글의 구조</h2>
        <BaseChip v-if="questionType" tone="neutral">{{ questionType }} 문항</BaseChip>
      </div>
      <p class="text-sm text-ink-soft">
        {{
          lacking
            ? `${checks.length}개 중 ${lacking}개를 보완하면 좋아요. 숫자와 잰 방법을 적으면 글이 또렷해져요. 아는 것만 답해도 돼요.`
            : '필요한 내용이 모두 있어요.'
        }}
      </p>
    </header>

    <ul class="flex flex-col divide-y divide-line-soft">
      <li
        v-for="c in checks"
        :key="c.key"
        class="flex flex-col gap-2 py-3 first:pt-0 last:pb-0"
        :aria-label="`${c.label} ${LOOK[c.status].label}`"
      >
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-ink">{{ c.label }}</h3>
          <BaseChip :tone="LOOK[c.status].tone">{{ LOOK[c.status].label }}</BaseChip>
        </div>
        <template v-if="c.status !== 'GOOD'">
          <p v-if="c.quote" class="border-l-2 border-line pl-2 text-xs break-words text-ink-muted">
            {{ c.quote }}
          </p>
          <p v-if="c.comment" class="text-sm break-words text-ink-soft">{{ c.comment }}</p>
          <BaseTextarea
            :model-value="answers[c.key] ?? ''"
            :label="c.question"
            rows="2"
            :maxlength="MAX_ANSWER_CHARS"
            :placeholder="c.hint || '기억나는 사실만 짧게 적어요'"
            :disabled="isRewriting"
            @update:model-value="guide.setAnswer(c.key, $event)"
          />
        </template>
      </li>
    </ul>

    <p v-if="material" class="text-sm break-words text-ink-soft">
      이 문항에는
      <RouterLink
        class="font-semibold text-primary-600"
        :to="{ name: 'ExperienceDetail', params: { id: material.experience.id } }"
        >{{ material.experience.name }}</RouterLink
      >
      경험이 더 어울려요. {{ material.reason }}
    </p>

    <BaseButton
      v-if="lacking"
      :disabled="filled.length === 0"
      :loading="isRewriting"
      loading-text="다시 쓰는 중"
      @click="guide.rewrite"
      >답변을 넣어 다시 쓰기</BaseButton
    >
    <p class="text-xs text-ink-muted">
      Yale 커리어센터, 미국 국립기록관리청, 고용24가 공개한 작성 안내를 참고한 기준이에요.
    </p>
  </BaseCard>
</template>
