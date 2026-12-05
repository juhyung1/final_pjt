<script setup lang="ts">
import { requirementTypeLabel } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { PostingHelper } from '@/types/posting'
import ExperienceLinkChips from './ExperienceLinkChips.vue'

// AI 공고 도우미 결과: 한 줄 요약 · 내 공백 역량(서버가 정한 값 + AI 문장) · 예상 면접 질문과 답할 경험.
interface Props {
  helper: PostingHelper
  isBusy: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'retry'): void }>()

// 요구 종류별 칩 색. 필수는 파랑, 우대는 초록, 그 밖(구분 없음)은 회색이다.
const TYPE_TONES: Record<string, 'primary' | 'success'> = {
  REQUIRED: 'primary',
  PREFERRED: 'success',
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p v-if="helper.summary" class="font-semibold break-words text-ink">{{ helper.summary }}</p>

    <section aria-labelledby="helper-gaps">
      <h3 id="helper-gaps" class="mb-2 font-heading text-body-lg font-semibold text-ink">
        이 공고에서 내 공백 역량
      </h3>
      <p v-if="!helper.hasExperience" class="mb-2 text-body-sm text-ink-muted">
        아직 경험 기록이 없어서 요구 역량이 모두 공백이에요.
        <RouterLink class="text-primary" :to="{ name: 'ExperienceNew' }">경험 기록하기</RouterLink>
      </p>
      <p v-if="helper.gaps.length === 0" class="text-body-sm text-ink-muted">
        이 공고의 요구 역량은 모두 내 기록에 근거가 있어요.
      </p>
      <ul v-else class="flex flex-col gap-3">
        <li v-for="gap in helper.gaps" :key="gap.competencyId">
          <p class="flex flex-wrap items-center gap-2">
            <span class="font-semibold break-words text-ink">{{ gap.competencyName }}</span>
            <BaseChip :tone="TYPE_TONES[gap.requirementType] ?? 'neutral'">
              {{ requirementTypeLabel(gap.requirementType) }}
            </BaseChip>
          </p>
          <p v-if="gap.sentence" class="mt-1 text-body-sm break-words text-ink-soft">
            {{ gap.sentence }}
          </p>
        </li>
      </ul>
    </section>

    <section aria-labelledby="helper-questions">
      <h3 id="helper-questions" class="mb-2 font-heading text-body-lg font-semibold text-ink">
        예상 면접 질문
      </h3>
      <ol class="flex list-decimal flex-col gap-3 pl-5">
        <li v-for="(q, i) in helper.questions" :key="i">
          <p class="break-words text-ink">{{ q.question }}</p>
          <p
            v-if="q.requirements.length"
            class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-muted"
          >
            공고 요구:
            <BaseChip v-for="r in q.requirements" :key="r.id" tone="neutral">{{ r.name }}</BaseChip>
          </p>
          <div v-if="q.experiences.length">
            <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-muted">
              답할 소재:
              <ExperienceLinkChips :items="q.experiences" />
            </p>
            <p v-if="q.answerHint" class="mt-1 text-body-sm break-words text-ink-soft">
              {{ q.answerHint }}
            </p>
          </div>
          <p v-else class="mt-1 text-caption text-ink-muted">연결할 내 경험이 아직 없어요.</p>
        </li>
      </ol>
    </section>

    <p class="flex flex-wrap items-center gap-2 text-body-sm text-ink-muted">
      AI가 쓴 문장이에요. 근거로 보인 공고 요구와 경험은 서버가 확인했어요.
      <BaseButton size="sm" variant="secondary" :disabled="isBusy" @click="$emit('retry')">
        다시 받기
      </BaseButton>
    </p>
  </div>
</template>
