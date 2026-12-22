<script setup lang="ts">
import { computed } from 'vue'
import { safeUrl } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import { viewTransitionName } from '@/composables/useViewTransition'
import type { LivePostingDetail } from '@/types/posting'
import DeadlineBadge from './DeadlineBadge.vue'

// 실시간 공공기관 공고 상세의 머리(등록 공고 상세의 머리·버튼 줄과 같은 틀): 기관 · 제목 · 구분·마감 · 관심 공고 저장/취소 · 원문 보기.
// 원문은 http(s) 주소일 때만 새 탭으로 연다. 목록에서 빠진 공고(fromSavedCopy)는 취소하면 다시 저장할 수 없어 저장 버튼을 두지 않는다.
interface Props {
  posting: LivePostingDetail
  isSaved: boolean
  canCancel: boolean
}

const { posting } = defineProps<Props>()
defineEmits<{ (e: 'save'): void; (e: 'cancel'): void }>()

const link = computed(() => safeUrl(posting.sourceUrl))
const vtName = computed(() => viewTransitionName('posting', `live-${posting.id}`))
const summary = computed(() =>
  [posting.recruitType, posting.hireTypes.join(', '), posting.regions.join(', ')]
    .filter(Boolean)
    .join(' · '),
)
</script>

<template>
  <header class="flex flex-col gap-3.5 wrap-anywhere">
    <div class="flex flex-col gap-1.5">
      <p class="text-sm font-semibold text-text-muted">{{ posting.institution }}</p>
      <h1
        class="font-heading text-display text-ink"
        :style="{ viewTransitionName: vtName }"
        :data-vt-name="vtName"
      >
        {{ posting.title }}
      </h1>
      <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-muted">
        <span v-if="summary">{{ summary }}</span>
        <DeadlineBadge :end-date="posting.endDate" />
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <BaseButton
        v-if="isSaved || !posting.fromSavedCopy"
        variant="secondary"
        :disabled="isSaved"
        @click="$emit('save')"
      >
        {{ isSaved ? '관심 공고 ✓' : '관심 공고 저장' }}
      </BaseButton>
      <BaseButton v-if="isSaved && canCancel" variant="ghost" @click="$emit('cancel')">
        관심 공고 취소
      </BaseButton>
      <BaseButton v-if="link" variant="ghost" :href="link">원문 보기 ↗</BaseButton>
      <span v-else class="text-sm text-ink-muted">원문 링크가 없는 공고예요.</span>
    </div>
  </header>
</template>
