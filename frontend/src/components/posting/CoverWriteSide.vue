<script setup lang="ts">
import { computed } from 'vue'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSwitch from '@/components/common/BaseSwitch.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { useCoverWorkspace } from '@/features/posting/composables/useCoverWorkspace'
import { cn } from '@/utils/cn'

// 쓰는 동안의 오른쪽 칸: 초안에 쓸 경험을 켜고 끄고, AI로 초안을 만든다. 직접 쓴 글도 첨삭받을 수 있다.
interface Props {
  work: ReturnType<typeof useCoverWorkspace>
  isBusy: boolean
}

const { work, isBusy } = defineProps<Props>()
const { choices, excluded } = work
const usedCount = computed(() => choices.value.filter((c) => !excluded.value.includes(c.id)).length)
const isDrafting = computed(() => ['pending', 'running'].includes(work.draftJob.value.status.value))
</script>

<template>
  <BaseCard padding="md" aria-label="초안 만들기">
    <template v-if="choices.length">
      <h2 class="flex items-baseline justify-between gap-3 text-title-sm font-semibold text-ink">
        사용할 경험
        <span class="text-xs font-normal text-ink-muted"
          >{{ choices.length }}개 중 {{ usedCount }}개</span
        >
      </h2>
      <ul class="max-h-80 divide-y divide-line-soft overflow-y-auto">
        <li
          v-for="c in choices"
          :key="c.id"
          class="flex items-center justify-between gap-3 py-2 pr-1 text-sm"
        >
          <span
            :id="`cover-experience-${c.id}`"
            :class="
              cn('min-w-0 break-words', excluded.includes(c.id) ? 'text-ink-muted' : 'text-ink')
            "
            >{{ c.name }}</span
          >
          <BaseSwitch
            :checked="!excluded.includes(c.id)"
            :aria-labelledby="`cover-experience-${c.id}`"
            @toggle="work.toggleExperience(c.id)"
          />
        </li>
      </ul>
    </template>
    <BaseButton
      variant="secondary"
      block
      :disabled="isBusy"
      :loading="isDrafting"
      loading-text="초안 만드는 중…"
      @click="work.requestDraft()"
      >AI로 초안 만들기</BaseButton
    >
    <!-- 이 화면의 AI(초안·첨삭)가 함께 쓰는 횟수라 여기 한 번만 보인다 -->
    <AiQuotaNotice class="block" />
    <div class="flex items-center justify-between gap-3">
      <p class="text-xs text-ink-muted">직접 쓴 글도 첨삭받을 수 있어요.</p>
      <BaseTextButton
        v-if="work.draft.value"
        size="sm"
        class="shrink-0 disabled:opacity-50"
        :disabled="isBusy"
        @click="work.requestDraft(true)"
        >다시 만들기</BaseTextButton
      >
    </div>
  </BaseCard>
</template>
