<script setup lang="ts">
import { BRIEFING_SOURCE_NOTE } from '@/api/analyses'
import { useBriefingLinks } from '@/features/analysis/composables/useBriefingLinks'
import type { Briefing } from '@/types/analysis'

// AI 브리핑 결과(Figma "브리핑 내용"): 해석·불확실성·확인 질문 세 칸(간격 16, 안쪽 여백 16, 모서리 10).
// 해석 칸은 문장마다 "근거 보기 →"로 그 근거 기록(S-08)을 연다. 요약 문장이 있으면 해석 칸 맨 위에 둔다.
// 불확실성·확인 질문에는 근거 번호가 오지 않아 링크가 없다(백엔드 필요).
// 맨 아래에 점수 계산 기준(NCS·역량 사전)을 출처 한 줄로 보인다(직무 비교의 COMPARE_SOURCE_NOTE 와 같은 방식).
interface Props {
  briefing: Briefing
}

const props = defineProps<Props>()
const { experienceIdOf } = useBriefingLinks(() => props.briefing)

const BOX = 'flex min-w-0 flex-1 basis-60 flex-col gap-2 rounded-row p-4'
const TITLE = 'm-0 text-label font-bold text-primary-800'
const TEXT = 'm-0 text-sm text-ink'
const LINK = 'text-xs font-semibold text-primary-600 no-underline'

function firstExperience(evidences: Briefing['claims'][number]['evidences']): number | null {
  for (const evidence of evidences) {
    const id = experienceIdOf(evidence)
    if (id !== null) return id
  }
  return null
}
</script>

<template>
  <div class="flex flex-wrap gap-4">
    <section :class="[BOX, 'bg-primary-50']" aria-labelledby="briefing-claims">
      <h3 id="briefing-claims" :class="TITLE">해석</h3>
      <p v-if="briefing.summary" :class="[TEXT, 'font-semibold']">{{ briefing.summary }}</p>
      <template v-for="claim in briefing.claims" :key="claim.key">
        <p :class="TEXT">{{ claim.text }}</p>
        <RouterLink
          v-if="firstExperience(claim.evidences) !== null"
          :class="LINK"
          :to="{
            name: 'ExperienceDetail',
            params: { id: firstExperience(claim.evidences) },
            query: { from: 'analysis' },
          }"
        >
          근거 보기 →
        </RouterLink>
      </template>
    </section>

    <section :class="[BOX, 'bg-surface-soft']" aria-labelledby="briefing-uncertain">
      <h3 id="briefing-uncertain" :class="TITLE">불확실성</h3>
      <p v-for="text in briefing.uncertainties" :key="text" :class="TEXT">{{ text }}</p>
    </section>

    <section :class="[BOX, 'bg-surface-soft']" aria-labelledby="briefing-questions">
      <h3 id="briefing-questions" :class="TITLE">확인 질문</h3>
      <p v-for="text in briefing.nextQuestions" :key="text" :class="TEXT">{{ text }}</p>
    </section>

    <p class="m-0 w-full text-xs text-ink-soft">{{ BRIEFING_SOURCE_NOTE }}</p>
  </div>
</template>
