<script setup lang="ts">
import { computed } from 'vue'
import { typeLabel } from '@/api/experiences'
import { formatPeriod } from '@/utils/experiencePeriod'
import BaseCard from '@/components/common/BaseCard.vue'
import type { Experience } from '@/types/experience'

// S-08 기록 카드: 날짜, 종류, 한 일, 결과물 링크. safeLink 는 http(s) 주소일 때만 값이 있다.
// 링크는 Figma 처럼 주소 앞의 https:// 를 떼고 뒤에 ↗ 를 붙여 보여 준다(실제 이동은 전체 주소).
interface Props {
  record: Experience
  safeLink: string
}

const { safeLink } = defineProps<Props>()
const linkText = computed(() => `${safeLink.replace(/^https?:\/\//, '')} ↗`)
</script>

<template>
  <BaseCard as="div" gap="loose">
    <dl class="m-0 flex flex-col gap-4.5">
      <div class="flex gap-4">
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <dt class="text-xs font-semibold text-ink-muted">기간</dt>
          <dd class="m-0 text-body-md text-ink">
            <time :datetime="record.doneDate">{{ formatPeriod(record) }}</time>
          </dd>
        </div>
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <dt class="text-xs font-semibold text-ink-muted">종류</dt>
          <dd class="m-0 text-body-md text-ink">{{ typeLabel(record.type) }}</dd>
        </div>
      </div>
      <div class="flex flex-col gap-1">
        <dt class="text-xs font-semibold text-ink-muted">한 일</dt>
        <dd class="m-0 text-body-md wrap-anywhere whitespace-pre-wrap text-ink">
          {{ record.task }}
        </dd>
      </div>
      <div class="flex flex-col gap-1">
        <dt class="text-xs font-semibold text-ink-muted">결과물 링크</dt>
        <dd class="m-0 text-sm wrap-anywhere">
          <a
            v-if="safeLink"
            class="font-semibold text-primary-600"
            :href="safeLink"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ linkText }}
          </a>
          <span v-else-if="record.outputLink" class="text-ink">{{ record.outputLink }}</span>
          <span v-else class="text-ink-muted">아직 없어요</span>
        </dd>
      </div>
    </dl>
  </BaseCard>
</template>
