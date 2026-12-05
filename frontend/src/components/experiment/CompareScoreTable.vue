<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import type { CompareRow } from '@/features/experiment/types/view'
import type { ScoreChangeKind } from '@/types/compare'
import { cn } from '@/utils/cn'

// S-16 "두 축 변화" 표: 해본 정도·다시 하고 싶은 정도의 전·후 점수와 변화. 점수가 미확인인 이유는 표 아래에 적는다.
interface Props {
  rows: CompareRow[]
  holdNotes: string[]
}

defineProps<Props>()

const CHANGE_CLASSES: Record<ScoreChangeKind, string> = {
  up: 'font-medium text-success-ink',
  new: 'font-medium text-success-ink',
  down: 'font-medium text-danger-ink',
  lost: 'font-medium text-danger-ink',
  same: 'text-ink-muted',
  unknown: 'text-ink-muted',
}

const CELL = 'border-b border-line px-3 py-2 text-left align-top'
const UNKNOWN = '미확인'
</script>

<template>
  <BaseCard title="두 축 변화">
    <div class="overflow-x-auto">
      <table class="w-full border-collapse">
        <caption class="sr-only">
          실험 전후 두 축 점수 변화
        </caption>
        <thead>
          <tr>
            <th scope="col" :class="cn(CELL, 'text-body-sm font-normal text-ink-muted')">항목</th>
            <th scope="col" :class="cn(CELL, 'text-body-sm font-normal text-ink-muted')">전</th>
            <th scope="col" :class="cn(CELL, 'text-body-sm font-normal text-ink-muted')">후</th>
            <th scope="col" :class="cn(CELL, 'text-body-sm font-normal text-ink-muted')">변화</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key">
            <th scope="row" :class="cn(CELL, 'font-medium')">{{ row.label }}</th>
            <td :class="cn(CELL, row.before === UNKNOWN && 'text-ink-muted')">{{ row.before }}</td>
            <td :class="cn(CELL, row.after === UNKNOWN && 'text-ink-muted')">{{ row.after }}</td>
            <td :class="CELL">
              <span :class="cn('whitespace-nowrap', CHANGE_CLASSES[row.change.kind])">
                {{ row.change.text }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <ul v-if="holdNotes.length" class="text-body-sm text-ink-muted">
      <li v-for="note in holdNotes" :key="note">미확인: {{ note }}</li>
    </ul>
  </BaseCard>
</template>
