<script setup lang="ts">
import { computed } from 'vue'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { useCoverWorkspace } from '@/features/posting/composables/useCoverWorkspace'

// 쓰는 동안의 오른쪽 칸: AI로 초안을 만든다. 쓸 경험은 글 아래(CoverExperiencePicker)에서 고른다. 직접 쓴 글도 첨삭받을 수 있다.
interface Props {
  work: ReturnType<typeof useCoverWorkspace>
  isBusy: boolean
}

const { work, isBusy } = defineProps<Props>()
const isDrafting = computed(() => ['pending', 'running'].includes(work.draftJob.value.status.value))
</script>

<template>
  <BaseCard padding="md" aria-label="초안 만들기">
    <BaseButton
      variant="secondary"
      block
      :disabled="isBusy"
      :loading="isDrafting"
      loading-text="초안 만드는 중"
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
