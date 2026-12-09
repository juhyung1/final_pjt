<script setup lang="ts">
import { computed } from 'vue'
import { requirementTypeLabel } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCopyButton from '@/components/common/BaseCopyButton.vue'
import type { PostingHelper } from '@/types/posting'
import { formatMonthDayTime } from '@/utils/formatDate'

// AI 공고 도우미 결과(Figma "AI 공고 도우미" 카드, 간격 16): 한 줄 요약 · 내 공백 역량 N개(노란 칩 + 이유) · 예상 면접 질문(연한 카드, Q. 굵게 +
// "내 경험 소재 · …" 파란 글자) · 맨 아래 "생성 시각 + 다시 만들기". 공백 역량은 서버가 정한 값이고 AI 는 문장만 쓴다.
interface Props {
  helper: PostingHelper
  isBusy: boolean
  /** 서버가 알려 준 작업 완료 시각(ISO-8601). 없으면 생성 시각을 보여 주지 않는다. */
  finishedAt?: string | null
}

const props = defineProps<Props>()
defineEmits<{ (e: 'retry'): void }>()

// "N월 N일 HH:MM 생성"은 서버가 준 작업 완료 시각이다. 완료 시각이 없으면(이전 서버·읽을 수 없는 값) 지금 시각으로 때우지 않고 안내 문장만 보여 준다.
const footnote = computed(() => {
  const at = formatMonthDayTime(props.finishedAt)
  return at ? `${at} 생성 · AI가 쓴 문장이에요` : 'AI가 쓴 문장이에요'
})

const LABEL = 'text-xs font-semibold text-text-muted'
</script>

<template>
  <div class="flex flex-col gap-4">
    <section v-if="helper.summary" class="flex flex-col gap-1.5" aria-label="한 줄 요약">
      <h3 :class="LABEL">한 줄 요약</h3>
      <p class="text-body-md break-words text-ink">{{ helper.summary }}</p>
    </section>

    <section class="flex flex-col gap-2" aria-labelledby="helper-gaps">
      <h3 id="helper-gaps" :class="LABEL">내 공백 역량 {{ helper.gaps.length }}개</h3>
      <p v-if="!helper.hasExperience" class="text-xs text-text-muted">
        아직 경험 기록이 없어서 요구 역량이 모두 공백이에요.
        <RouterLink class="text-primary-600" :to="{ name: 'ExperienceNew' }">
          경험 기록하기
        </RouterLink>
      </p>
      <p v-if="helper.gaps.length === 0" class="text-xs text-text-muted">
        이 공고의 요구 역량은 모두 내 기록에 근거가 있어요.
      </p>
      <ul v-else class="flex flex-col gap-2.5">
        <li
          v-for="gap in helper.gaps"
          :key="gap.competencyId"
          class="flex flex-wrap items-center gap-2"
        >
          <span class="rounded-chip bg-warning-50 px-2.5 py-1 text-xs font-bold text-warning-600">
            {{ gap.competencyName }}
          </span>
          <span class="min-w-0 text-xs break-words text-ink-soft">
            {{ requirementTypeLabel(gap.requirementType) }} 역량<template v-if="gap.sentence">
              · {{ gap.sentence }}</template
            >
          </span>
        </li>
      </ul>
    </section>

    <section class="flex flex-col gap-2" aria-labelledby="helper-questions">
      <div class="flex items-center justify-between gap-2">
        <h3 id="helper-questions" :class="LABEL">예상 면접 질문</h3>
        <BaseCopyButton
          :text="helper.questions.map((q) => `Q. ${q.question}`).join('\n')"
          aria-label="예상 면접 질문 복사"
        />
      </div>
      <ul class="flex flex-col gap-2.5">
        <li
          v-for="(q, i) in helper.questions"
          :key="i"
          class="flex flex-col gap-1 rounded-row bg-surface-soft p-3"
        >
          <p class="text-sm font-bold break-words text-ink">Q. {{ q.question }}</p>
          <p v-if="q.experiences.length" class="text-xs break-words text-primary-600">
            내 경험 소재 ·
            <template v-for="(e, n) in q.experiences" :key="e.id">
              <span v-if="n">, </span>
              <RouterLink
                class="text-primary-600"
                :to="{ name: 'ExperienceDetail', params: { id: e.id } }"
              >
                {{ e.name }}
              </RouterLink>
            </template>
          </p>
          <p v-else class="text-xs text-text-muted">연결할 내 경험이 아직 없어요.</p>
          <p v-if="q.answerHint" class="text-xs break-words text-ink-soft">{{ q.answerHint }}</p>
        </li>
      </ul>
    </section>

    <div class="flex items-center justify-between gap-3">
      <p class="text-xs text-text-muted">{{ footnote }}</p>
      <BaseButton size="sm" variant="ghost" :disabled="isBusy" @click="$emit('retry')">
        다시 만들기
      </BaseButton>
    </div>
  </div>
</template>
