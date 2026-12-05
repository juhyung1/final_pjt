<script setup lang="ts">
import { requirementTypeLabel } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { CoverReview } from '@/types/cover'
import { cn } from '@/utils/cn'
import ExperienceLinkChips from './ExperienceLinkChips.vue'

// S-35 첨삭 결과: 글에 나오지 않는 공고 요구 · 문항별 근거 없어 보이는 주장과 고칠 제안.
interface Props {
  review: CoverReview
  isBusy: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'retry'): void }>()
</script>

<template>
  <BaseCard title="글에 나오지 않는 공고 요구">
    <p v-if="review.missing.length === 0" class="text-body-sm text-ink-muted">
      이 공고의 요구 역량 이름이 모두 글에 나와요.
    </p>
    <ul v-else class="flex flex-col gap-3">
      <li v-for="m in review.missing" :key="m.requirementId">
        <p class="flex flex-wrap items-center gap-2">
          <span class="font-semibold break-words text-ink">{{ m.name }}</span>
          <BaseChip tone="neutral">{{ requirementTypeLabel(m.requirementType) }}</BaseChip>
          <BaseChip v-if="!m.hasExperience" tone="notice">내 경험 기록에 없는 역량</BaseChip>
        </p>
        <p v-if="m.sentence" class="mt-1 text-body-sm break-words text-ink-soft">
          {{ m.sentence }}
        </p>
      </li>
    </ul>
    <p class="text-body-sm text-ink-muted">
      글에 이름이 글자 그대로 나오지 않으면 빠진 것으로 봐요. 다른 말로 풀어 썼다면 무시해도 돼요.
    </p>
  </BaseCard>

  <BaseCard v-for="a in review.answers" :key="a.no" :title="`문항 ${a.no}`">
    <div class="flex min-w-0 flex-col gap-3">
      <p class="font-semibold break-words text-ink">{{ a.question }}</p>
      <p
        :class="cn('text-caption text-ink-muted', a.overBy > 0 && 'font-semibold text-danger-ink')"
      >
        {{ a.charCount }} / {{ a.limit }}자
        <span v-if="a.overBy > 0"> · 한도보다 {{ a.overBy }}자 많아요.</span>
      </p>

      <h3 class="font-heading text-body-lg font-semibold text-ink">근거가 없어 보이는 주장</h3>
      <p v-if="a.claims.length === 0" class="text-body-sm text-ink-muted">
        근거가 없어 보이는 주장을 찾지 못했어요.
      </p>
      <ul v-else class="flex flex-col gap-3">
        <li v-for="(c, k) in a.claims" :key="k">
          <blockquote
            class="m-0 border-l-3 border-line pl-3 break-words whitespace-pre-wrap text-ink"
          >
            {{ c.quote }}
          </blockquote>
          <p class="mt-1 text-body-sm break-words text-ink-soft">{{ c.reason }}</p>
          <p
            v-if="c.experiences.length"
            class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-muted"
          >
            이어 쓸 수 있는 경험:
            <ExperienceLinkChips :items="c.experiences" />
          </p>
          <p v-else class="mt-1 text-caption text-ink-muted">연결할 내 경험이 아직 없어요.</p>
        </li>
      </ul>

      <h3 class="font-heading text-body-lg font-semibold text-ink">고칠 제안</h3>
      <ul class="flex flex-col gap-3">
        <li v-for="(s, k) in a.suggestions" :key="k" class="text-body-sm break-words text-ink-soft">
          {{ s }}
        </li>
      </ul>
    </div>
  </BaseCard>

  <p class="text-body-sm text-ink-muted">
    AI의 의견이에요. 인용한 문장이 내 글에 있는지는 서버가 확인했지만, "근거가 없다"는 판단은 AI가
    한 거라 틀릴 수 있어요.
  </p>
  <div>
    <BaseButton variant="secondary" :disabled="isBusy" @click="$emit('retry')">
      다시 첨삭받기
    </BaseButton>
  </div>
</template>
