<script setup lang="ts">
import { APPLICATION_STATUSES } from '@/api/applications'
import { daysLeft } from '@/api/postings'
import { scheduleTypeLabel, timeLabel } from '@/api/schedules'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { savedPostingRoute } from '@/features/posting/savedPosting'
import type { Schedule } from '@/types/schedule'
import { cn } from '@/utils/cn'
import { formatMonthDay } from '@/utils/formatDate'
import type { ApplicationRow } from '../applicationBoard'

// 지원 관리의 공고 한 줄: 회사 · 공고 이름·메모 / 지원 상태(여기서 바꾼다) / 다음 일정과 남은 날.
interface Props {
  row: ApplicationRow
  /** 지원 상태를 아직 못 불러왔거나 저장 중이면 잠근다. 모르는 채 저장하면 남겨 둔 메모를 덮는다. */
  locked: boolean
  isNewSchedule: (id: number) => boolean
}

const { row } = defineProps<Props>()
defineEmits<{
  (e: 'status', status: string): void
  (e: 'memo'): void
  (e: 'add-schedule'): void
  (e: 'edit-schedule', item: Schedule): void
  (e: 'remove-schedule', item: Schedule): void
}>()

function leftText(date: string) {
  const left = daysLeft(date)
  if (left === null) return ''
  return left === 0 ? 'D-day' : `D-${left}`
}
// 자동 마감 일정처럼 공고 이름이 든 제목은 왼쪽과 같은 글이라 다시 적지 않는다. 직접 지은 제목("포트폴리오 제출")은 그 일정이 무엇인지 알려 준다.
const ownTitle = (item: Schedule) => (item.title.includes(row.title) ? '' : item.title)
const isUrgent = (date: string) => (daysLeft(date) ?? 99) <= 3
</script>

<template>
  <div
    class="grid gap-x-5 gap-y-3 px-4.5 py-4 md:grid-cols-[minmax(0,1fr)_8.5rem_15rem] md:items-start"
  >
    <div class="flex min-w-0 flex-col gap-1">
      <p v-if="row.company || row.livePostingId" class="text-xs break-words text-ink-soft">
        {{ [row.company, row.livePostingId ? '공공기관' : ''].filter(Boolean).join(' · ') }}
      </p>
      <h3 class="text-md font-semibold break-words text-ink">
        <RouterLink
          class="text-ink no-underline hover:text-primary-600"
          :to="savedPostingRoute(row)"
        >
          {{ row.title }}
        </RouterLink>
      </h3>
      <p v-if="row.application?.appliedAt" class="text-xs text-ink-muted">
        지원일 · {{ row.application.appliedAt }}
      </p>
      <p v-if="row.application?.memo" class="line-clamp-2 text-xs break-words text-ink-soft">
        메모 · {{ row.application.memo }}
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <BaseTextButton
          size="sm"
          :disabled="locked"
          :aria-label="`${row.title} 메모`"
          @click="$emit('memo')"
          >{{ row.application?.memo ? '메모 수정' : '메모 쓰기' }}</BaseTextButton
        >
        <RouterLink
          v-if="row.postingId"
          class="text-xs font-semibold text-primary-600"
          :to="{ name: 'CoverLetter', params: { id: String(row.postingId) } }"
          >자소서 쓰기</RouterLink
        >
      </div>
    </div>

    <BaseSelect
      :model-value="row.application?.status ?? ''"
      :aria-label="`${row.title} 지원 상태`"
      :disabled="locked"
      @update:model-value="$emit('status', String($event))"
    >
      <option v-if="!row.application" value="" disabled>상태 없음</option>
      <option v-for="status in APPLICATION_STATUSES" :key="status.value" :value="status.value">
        {{ status.label }}
      </option>
    </BaseSelect>

    <div class="flex min-w-0 flex-col items-start gap-2">
      <div
        v-for="item in row.schedules"
        :key="item.id"
        :class="
          cn(
            'flex w-full flex-col gap-0.5 rounded-sm',
            isNewSchedule(item.id) && 'animate-highlight',
          )
        "
      >
        <p class="flex flex-wrap items-baseline gap-x-2 text-sm text-ink">
          <strong
            :class="
              cn(
                'font-component font-bold tabular-nums',
                isUrgent(item.scheduleDate) ? 'text-danger-600' : 'text-primary-700',
              )
            "
            >{{ leftText(item.scheduleDate) }}</strong
          >
          <span>{{ scheduleTypeLabel(item.type) }}</span>
          <span class="text-ink-soft">{{
            [formatMonthDay(item.scheduleDate), timeLabel(item.scheduleTime)]
              .filter(Boolean)
              .join(' ')
          }}</span>
        </p>
        <p v-if="ownTitle(item)" class="text-label font-semibold break-words text-ink">
          {{ ownTitle(item) }}
        </p>
        <p v-if="item.memo" class="truncate text-xs text-ink-muted">{{ item.memo }}</p>
        <div class="flex gap-3">
          <BaseTextButton
            size="sm"
            :aria-label="`${item.title} 일정 수정`"
            @click="$emit('edit-schedule', item)"
            >수정</BaseTextButton
          >
          <BaseTextButton
            size="sm"
            tone="danger"
            :aria-label="`${item.title} 일정 삭제`"
            @click="$emit('remove-schedule', item)"
            >삭제</BaseTextButton
          >
        </div>
      </div>
      <BaseTextButton
        v-if="!row.schedules.length"
        size="sm"
        :aria-label="`${row.title} 일정 추가`"
        @click="$emit('add-schedule')"
        >{{ row.livePostingId ? '+ 면접 일정 추가' : '+ 일정 추가' }}</BaseTextButton
      >
    </div>
  </div>
</template>
