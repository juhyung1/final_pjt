<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { Experience } from '@/types/experience'

// S-08 기록 카드: 한 일과 결과물 링크(있을 때만). 날짜·종류는 제목 위에 있다. safeLink 는 http(s) 주소일 때만 값이 있다.
// 링크는 주소 앞의 https:// 를 떼고 뒤에 ↗ 를 붙여 보여 준다(실제 이동은 전체 주소).
interface Props {
  record: Experience
  safeLink: string
}

const { safeLink } = defineProps<Props>()
const linkText = computed(() => `${safeLink.replace(/^https?:\/\//, '')} ↗`)
</script>

<template>
  <BaseCard aria-label="한 일" gap="loose">
    <p class="text-body-md wrap-anywhere whitespace-pre-wrap text-ink">{{ record.task }}</p>
    <p
      v-if="record.outputLink"
      class="flex flex-col gap-1 border-t border-line pt-4 text-sm wrap-anywhere"
    >
      <span class="text-xs font-semibold text-ink-muted">결과물 링크</span>
      <a
        v-if="safeLink"
        class="font-semibold text-primary-600"
        :href="safeLink"
        target="_blank"
        rel="noopener noreferrer"
      >
        {{ linkText }}
      </a>
      <span v-else class="text-ink">{{ record.outputLink }}</span>
    </p>
  </BaseCard>
</template>
