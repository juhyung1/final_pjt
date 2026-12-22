<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { dateLabel, scheduleTypeLabel, timeLabel } from '@/api/schedules'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseMonthCalendar from '@/components/common/BaseMonthCalendar.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { CalendarMark } from '@/types/common'
import type { Schedule } from '@/types/schedule'
import { dayTitle } from '@/utils/calendar'

// S-34 달력으로 보기: 왼쪽 월간 달력(날짜 칸마다 일정 종류 칩) + 오른쪽 "선택한 날짜" 카드와 "이번 달 지원 일정" 카드.
interface Props {
  month: string
  today: string
  items: Schedule[]
  loading: boolean
}

const props = defineProps<Props>()
defineEmits<{
  (e: 'move', delta: number): void
  (e: 'add'): void
  (e: 'edit', item: Schedule): void
  (e: 'remove', item: Schedule): void
}>()

const TONES = { DEADLINE: 'danger', INTERVIEW: 'warning' } as const
const toneOf = (type: string): CalendarMark['tone'] =>
  TONES[type as keyof typeof TONES] ?? 'primary'
const LEGEND: CalendarMark[] = [
  { text: '공고 마감', tone: 'danger' },
  { text: '면접', tone: 'warning' },
  { text: '기타 일정', tone: 'primary' },
]

const selected = ref('')
watch(
  () => props.month,
  (month) => {
    selected.value = props.today.startsWith(month) ? props.today : `${month}-01`
  },
  { immediate: true },
)

const marks = computed(() => {
  const result: Record<string, CalendarMark[]> = {}
  for (const item of props.items) {
    ;(result[item.scheduleDate] ??= []).push({
      text: scheduleTypeLabel(item.type),
      tone: toneOf(item.type),
    })
  }
  return result
})
const dayItems = computed(() => props.items.filter((i) => i.scheduleDate === selected.value))
const applyItems = computed(() => props.items.filter((i) => i.type !== 'ETC'))
const weekdayOf = (date: string) => dateLabel(date).replace(/.*\((.)\)/, '$1요일')
</script>

<template>
  <div class="flex flex-col gap-5 lg:flex-row lg:items-start">
    <div class="min-w-0 flex-1">
      <BaseMonthCalendar
        v-model:selected="selected"
        :month="month"
        :marks="marks"
        :legend="LEGEND"
        :loading="loading"
        @move="$emit('move', $event)"
      />
    </div>
    <div class="flex w-full shrink-0 flex-col gap-4 lg:w-90">
      <BaseCard padding="md" gap="md">
        <h2 class="font-heading text-title-sm text-ink">
          {{ dayTitle(selected) }} {{ weekdayOf(selected) }}
        </h2>
        <p v-if="dayItems.length === 0" class="text-sm text-text-muted">이 날 일정이 없어요.</p>
        <ul v-else class="flex flex-col gap-3">
          <li v-for="item in dayItems" :key="item.id" class="flex flex-col items-start gap-1">
            <BaseChip
              :tone="
                item.type === 'DEADLINE'
                  ? 'danger'
                  : item.type === 'INTERVIEW'
                    ? 'notice'
                    : 'primary'
              "
              shape="pill"
            >
              {{ scheduleTypeLabel(item.type) }}
            </BaseChip>
            <p class="text-sm font-bold break-words text-ink">{{ item.title }}</p>
            <p class="text-xs text-text-muted">
              {{ timeLabel(item.scheduleTime)
              }}<template v-if="item.memo"> · {{ item.memo }}</template>
            </p>
            <p class="flex gap-3">
              <BaseTextButton size="sm" @click="$emit('edit', item)">수정</BaseTextButton>
              <BaseTextButton size="sm" tone="danger" @click="$emit('remove', item)"
                >삭제</BaseTextButton
              >
            </p>
          </li>
        </ul>
        <BaseButton variant="create" size="sm" class="self-start" @click="$emit('add')"
          >일정 추가</BaseButton
        >
      </BaseCard>

      <BaseCard padding="md" gap="md">
        <h2 class="font-heading text-title-sm text-ink">이번 달 지원 일정</h2>
        <p v-if="applyItems.length === 0" class="text-sm text-text-muted">
          이번 달 마감·면접 일정이 없어요.
        </p>
        <ul v-else class="flex flex-col gap-3">
          <li v-for="item in applyItems" :key="item.id" class="flex flex-col items-start gap-1">
            <BaseChip :tone="item.type === 'DEADLINE' ? 'danger' : 'notice'" shape="pill">
              {{ scheduleTypeLabel(item.type) }}
            </BaseChip>
            <p class="text-sm font-bold break-words text-ink">{{ item.title }}</p>
            <p class="text-xs text-text-muted">
              {{ dateLabel(item.scheduleDate).replace(/ \(.\)/, '') }}
            </p>
          </li>
        </ul>
      </BaseCard>
    </div>
  </div>
</template>
