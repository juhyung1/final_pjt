<script setup lang="ts">
import { computed } from 'vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { RawChallengeSummary } from '@/types/challenge'
import { cn } from '@/utils/cn'
import { formatShortRange } from '@/utils/shortDate'
import { CHALLENGE_COLUMN, CHALLENGE_STATUSES, TABLE_ROW, TABLE_TITLE } from '../adminTable'
import AdminTableStatus from './AdminTableStatus.vue'

// A-03 목록의 챌린지 한 줄: 제목(상세 링크)·직무·기간(12/01 - 12/21)·상태와 작은 회색 "삭제". 상태(period)는 서버가 시작일·종료일로 정한다.
interface Props {
  item: RawChallengeSummary
}

const { item } = defineProps<Props>()
defineEmits<{ (e: 'delete', item: RawChallengeSummary): void }>()

const status = computed(() => CHALLENGE_STATUSES[item.period ?? ''])
</script>

<template>
  <div :class="TABLE_ROW">
    <RouterLink
      :class="
        cn(
          'line-clamp-2 text-body-md font-semibold break-words text-ink no-underline hover:text-primary-600',
          TABLE_TITLE,
        )
      "
      :to="{ name: 'ChallengeDetail', params: { id: item.id } }"
    >
      {{ item.title }}
    </RouterLink>
    <p :class="cn('break-words', CHALLENGE_COLUMN.job)">{{ item.jobRoleName }}</p>
    <p :class="cn('tabular-nums', CHALLENGE_COLUMN.range)">
      {{ formatShortRange(item.startDate ?? '', item.endDate ?? '') }}
    </p>
    <div :class="CHALLENGE_COLUMN.status">
      <AdminTableStatus v-if="status" :tone="status.tone">{{ status.label }}</AdminTableStatus>
    </div>
    <div :class="cn('flex lg:justify-end', CHALLENGE_COLUMN.actions)">
      <BaseTextButton
        tone="muted"
        size="sm"
        :aria-label="`${item.title} 삭제`"
        @click="$emit('delete', item)"
      >
        삭제
      </BaseTextButton>
    </div>
  </div>
</template>
