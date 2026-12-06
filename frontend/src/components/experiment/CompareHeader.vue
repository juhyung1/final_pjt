<script setup lang="ts">
import BaseChip from '@/components/common/BaseChip.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'

// S-16 제목 블록: 경로 글자 "실험 · 전후 비교", 실험 이름(제목), 설명, 그리고 직무·전 기간 → 후 기간 칩(Figma "기준 시점", 간격 8).
interface Props {
  title: string
  jobRoleName?: string
  before?: string
  after?: string
}

const { jobRoleName = '', before = '', after = '' } = defineProps<Props>()
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <BasePageHeader
      eyebrow="실험 · 전후 비교"
      :title="title"
      description="실험 전후로 판단이 어떻게 바뀌었는지 봐요."
    />
    <p v-if="jobRoleName || before || after" class="m-0 flex flex-wrap items-center gap-2">
      <BaseChip v-if="jobRoleName">{{ jobRoleName }}</BaseChip>
      <BaseChip v-if="before" tone="neutral">전 {{ before }}</BaseChip>
      <span v-if="before && after" class="text-sm font-bold text-ink-soft" aria-hidden="true"
        >→</span
      >
      <BaseChip v-if="after" tone="dark">후 {{ after }}</BaseChip>
    </p>
  </div>
</template>
