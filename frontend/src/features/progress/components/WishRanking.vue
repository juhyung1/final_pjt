<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { experienceTitle } from '@/utils/experienceTitle'
import { dateLabel } from '../grass'
import { WISH_MAX_SCORE, type WishItem } from '../wishRanking'

// 진행 기록 "또 하고 싶었던 일" 탭(12/23): 다시 하고 싶은 정도가 높은 경험부터 제목·날짜·점수 막대 한 줄씩.
// 막대는 위에서부터 차례로 자란다(움직임 줄이기면 없음). 점수를 글자로 함께 적어 막대는 낭독기에 숨긴다.
interface Props {
  items: WishItem[]
}

const { items } = defineProps<Props>()
const FIRST_COUNT = 8
const STAGGER_MS = 60
const isExpanded = ref(false)
const shown = computed(() => (isExpanded.value ? items : items.slice(0, FIRST_COUNT)))
</script>

<template>
  <BaseCard title="또 하고 싶었던 일">
    <p class="text-xs text-ink-muted">체크아웃에서 고른 "다시 하고 싶은 정도" 기준</p>
    <ol class="flex flex-col divide-y divide-line-soft">
      <li
        v-for="({ experience, score }, i) in shown"
        :key="experience.id"
        class="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
      >
        <RouterLink
          class="min-w-0 grow basis-40 truncate text-body-md font-semibold text-ink no-underline hover:text-primary-600"
          :to="{ name: 'ExperienceDetail', params: { id: String(experience.id) } }"
          >{{ experienceTitle(experience) }}</RouterLink
        >
        <time class="shrink-0 text-xs text-ink-soft" :datetime="experience.doneDate">{{
          dateLabel(experience.doneDate)
        }}</time>
        <div class="flex w-full items-center gap-3 sm:w-64">
          <span class="h-2 min-w-0 flex-1 rounded-full bg-neutral-100" aria-hidden="true">
            <span
              class="block h-full animate-bar-grow rounded-full bg-primary-600 motion-reduce:animate-none"
              :style="{
                width: `${(score / WISH_MAX_SCORE) * 100}%`,
                animationDelay: `${(i % FIRST_COUNT) * STAGGER_MS}ms`,
              }"
            />
          </span>
          <span class="w-16 shrink-0 text-right text-label text-ink-soft tabular-nums">
            <strong class="font-semibold text-ink">{{ score }}</strong> / {{ WISH_MAX_SCORE }}점
          </span>
        </div>
      </li>
    </ol>
    <BaseButton
      v-if="items.length > shown.length"
      class="self-center"
      variant="secondary"
      size="sm"
      @click="isExpanded = true"
    >
      더 보기 {{ items.length - shown.length }}
    </BaseButton>
  </BaseCard>
</template>
