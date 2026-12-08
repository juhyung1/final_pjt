<script setup lang="ts">
import { LIVE_KEYWORDS } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'

// S-19 실시간 공공기관 검색 틀(연한 파랑 바탕 surface-soft, 안쪽 24, 간격 12): 머리(제목 + 안내 칩 둘) · 키워드 검색 · 추천 키워드 · 안내 한 줄.
interface Props {
  activeKeyword: string
}

defineProps<Props>()
defineEmits<{
  (e: 'search'): void
  (e: 'pick', word: string): void
}>()
const keyword = defineModel<string>({ default: '' })
</script>

<template>
  <section
    class="flex flex-col gap-3 rounded-lg border border-line-card bg-surface-soft p-6"
    aria-label="실시간 공공기관 공고 검색"
  >
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="text-body-md font-bold text-ink">실시간 공공기관 공고</h2>
      <BaseChip tone="neutral">정렬 선택 없음</BaseChip>
      <BaseChip tone="neutral">NCS 고정 + 키워드</BaseChip>
    </div>
    <BaseSearchBar
      v-model="keyword"
      label="실시간 공고 키워드"
      recent-scope="live-posting"
      placeholder="키워드"
      @search="$emit('search')"
    />
    <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="추천 키워드">
      <span class="mr-1 text-label font-semibold text-ink-soft">추천 키워드</span>
      <BaseButton
        v-for="word in LIVE_KEYWORDS"
        :key="word"
        size="sm"
        :variant="activeKeyword === word ? 'primary' : 'secondary'"
        :aria-pressed="activeKeyword === word"
        @click="$emit('pick', word)"
      >
        {{ word }}
      </BaseButton>
    </div>
    <div class="flex items-center gap-2">
      <BaseChip tone="notice">안내</BaseChip>
      <p class="text-xs text-ink-soft">
        외부 오류일 때 마지막 성공 데이터를 보여 주고 "최신이 아닐 수 있어요"를 붙여요. 카드는 원문
        링크(새 탭)로 열려요.
      </p>
    </div>
  </section>
</template>
