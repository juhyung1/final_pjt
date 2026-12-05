<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import type { Experience } from '@/types/experience'

// S-08 기록 카드: 날짜, 종류, 한 일, 결과물 링크. safeLink 는 http(s) 주소일 때만 값이 있다.
interface Props {
  record: Experience
  safeLink: string
}

defineProps<Props>()
</script>

<template>
  <BaseCard as="div" class="gap-4.5">
    <dl class="m-0 flex flex-col gap-4.5">
      <div class="flex gap-4">
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <dt class="text-caption font-semibold text-ink-muted">날짜</dt>
          <dd class="m-0 text-body-md text-ink">
            <time :datetime="record.doneDate">{{ record.doneDate }}</time>
          </dd>
        </div>
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <dt class="text-caption font-semibold text-ink-muted">종류</dt>
          <dd class="m-0"><ExperienceTypeBadge :type="record.type" /></dd>
        </div>
      </div>
      <div class="flex flex-col gap-1">
        <dt class="text-caption font-semibold text-ink-muted">한 일</dt>
        <dd class="m-0 text-body-md wrap-anywhere whitespace-pre-wrap text-ink">
          {{ record.task }}
        </dd>
      </div>
      <div class="flex flex-col gap-1">
        <dt class="text-caption font-semibold text-ink-muted">결과물 링크</dt>
        <dd class="m-0 text-body-sm wrap-anywhere">
          <a
            v-if="safeLink"
            class="font-semibold text-primary"
            :href="safeLink"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ safeLink }}
          </a>
          <span v-else-if="record.outputLink" class="text-ink">{{ record.outputLink }}</span>
          <span v-else class="text-ink-muted">없어요</span>
        </dd>
      </div>
    </dl>
  </BaseCard>
</template>
