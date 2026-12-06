<script setup lang="ts">
import { useBriefingLinks } from '@/features/analysis/composables/useBriefingLinks'
import type { Briefing } from '@/types/analysis'

// AI 브리핑 결과: 요약, 문장별 근거 칩(해석), 불확실한 점, 확인 질문.
interface Props {
  briefing: Briefing
}

const props = defineProps<Props>()
const { experienceIdOf } = useBriefingLinks(() => props.briefing)

const CHIP = 'inline-flex items-center rounded-chip px-2.5 py-1 text-xs font-semibold'
</script>

<template>
  <div class="flex flex-col gap-4">
    <p v-if="briefing.summary" class="font-semibold text-ink">{{ briefing.summary }}</p>

    <section v-if="briefing.claims.length" aria-labelledby="briefing-claims">
      <h3 id="briefing-claims" class="mb-2 text-body-md font-bold text-ink">해석</h3>
      <ul class="flex flex-col gap-3">
        <li
          v-for="claim in briefing.claims"
          :key="claim.key"
          class="rounded-row bg-surface-soft p-3"
        >
          <p class="text-body-md text-ink">{{ claim.text }}</p>
          <ul v-if="claim.evidences.length" class="mt-2 flex flex-wrap gap-2" aria-label="근거">
            <li v-for="evidence in claim.evidences" :key="evidence.raw">
              <RouterLink
                v-if="experienceIdOf(evidence) !== null"
                :to="{
                  name: 'ExperienceDetail',
                  params: { id: experienceIdOf(evidence) },
                  query: { from: 'analysis' },
                }"
                :class="`${CHIP} bg-primary-50 text-blue-800 no-underline`"
              >
                근거 {{ evidence.raw }}
              </RouterLink>
              <span v-else :class="`${CHIP} bg-chip-neutral text-ink-soft`">
                근거 {{ evidence.raw }}
              </span>
            </li>
          </ul>
        </li>
      </ul>
    </section>

    <section v-if="briefing.uncertainties.length" aria-labelledby="briefing-uncertain">
      <h3 id="briefing-uncertain" class="mb-2 text-body-md font-bold text-ink">불확실한 점</h3>
      <ul class="flex list-disc flex-col gap-1 pl-4 text-body-md text-ink">
        <li v-for="text in briefing.uncertainties" :key="text">{{ text }}</li>
      </ul>
    </section>

    <section v-if="briefing.nextQuestions.length" aria-labelledby="briefing-questions">
      <h3 id="briefing-questions" class="mb-2 text-body-md font-bold text-ink">확인 질문</h3>
      <ul class="flex list-disc flex-col gap-1 pl-4 text-body-md text-ink">
        <li v-for="text in briefing.nextQuestions" :key="text">{{ text }}</li>
      </ul>
    </section>
  </div>
</template>
