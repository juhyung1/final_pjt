<script setup lang="ts">
import { scoreFixedText } from '@/api/analyses'
import { quadrantInfo } from '@/api/compare'
import BaseCard from '@/components/common/BaseCard.vue'
import type { Quadrant } from '@/types/analysis'
import type { CompareRole, ScoreChange, ScoreChangeKind } from '@/types/compare'
import { cn } from '@/utils/cn'
import AnalysisCardTitle from '../analysis/AnalysisCardTitle.vue'

// S-16 "역할별 변화" 표(Figma): 직무 · 해 본 정도 전 → 후 · 변화 · 다시 하고 싶은 정도 전 → 후 · 변화 · 4분면(칸 너비 150·200·100·230·110·나머지).
// 이 실험의 직무(highlightId)는 연한 파랑 행이다. 변화 글자는 늘면 초록, 줄면 빨강, 그대로면 "0", 둘 다 미확인이면 "-".
interface Props {
  roles: CompareRole[]
  highlightId: number | null
  holdNotes: string[]
}

defineProps<Props>()

const CHANGE_CLASSES: Record<ScoreChangeKind, string> = {
  up: 'text-success-600',
  new: 'text-success-600',
  down: 'text-danger-600',
  lost: 'text-danger-600',
  same: 'text-ink',
  unknown: 'text-ink',
}

const changeText = (change: ScoreChange) =>
  change.kind === 'same' ? '0' : change.kind === 'unknown' ? '-' : change.text

const pairText = (before: number | null, after: number | null) =>
  `${scoreFixedText(before)} → ${scoreFixedText(after)}`

function quadrantText(role: CompareRole): string {
  const name = (value: Quadrant | null) => (value ? quadrantInfo(value).label : '근거 부족')
  const { before, after } = role.quadrant
  if (before === after) return `${name(after)} (그대로)`
  return `${name(before)} → ${name(after)}`
}

const HEAD = 'px-3 py-3 text-left text-label font-semibold text-ink-soft'
const CELL = 'px-3 py-3 text-left text-label text-ink'
</script>

<template>
  <BaseCard gap="md">
    <template #header>
      <AnalysisCardTitle title="직무별 변화" hint="근거 부족은 점수를 낼 근거가 없는 축이에요" />
    </template>
    <!-- 좁은 화면(md 미만): 표를 옆으로 밀지 않아도 되게 직무마다 카드로 보여 준다. 데이터는 아래 표와 같다. -->
    <ul
      class="m-0 flex list-none flex-col gap-3 p-0 md:hidden"
      aria-label="직무별 실험 전후 점수와 4분면 변화"
    >
      <li
        v-for="role in roles"
        :key="role.jobRoleId"
        :class="
          cn(
            'flex flex-col gap-1.5 rounded-md border border-line-soft p-3',
            role.jobRoleId === highlightId && 'bg-table-hl',
          )
        "
      >
        <p class="m-0 text-label font-semibold text-ink">{{ role.jobRoleName }}</p>
        <p class="m-0 flex flex-wrap items-baseline gap-x-2 text-label text-ink tabular-nums">
          <span class="text-ink-soft">해 본 정도</span>
          <span>{{ pairText(role.experience.before, role.experience.after) }}</span>
          <span :class="cn('font-semibold', CHANGE_CLASSES[role.experienceChange.kind])">
            {{ changeText(role.experienceChange) }}
          </span>
        </p>
        <p class="m-0 flex flex-wrap items-baseline gap-x-2 text-label text-ink tabular-nums">
          <span class="text-ink-soft">다시 하고 싶은 정도</span>
          <span :class="cn(role.preference.after === null && 'text-ink-soft')">
            {{ pairText(role.preference.before, role.preference.after) }}
          </span>
          <span :class="cn('font-semibold', CHANGE_CLASSES[role.preferenceChange.kind])">
            {{ changeText(role.preferenceChange) }}
          </span>
        </p>
        <p class="m-0 flex flex-wrap items-baseline gap-x-2 text-label text-ink">
          <span class="text-ink-soft">4분면</span>
          <span>{{ quadrantText(role) }}</span>
        </p>
      </li>
    </ul>
    <div class="hidden overflow-x-auto md:block">
      <table class="w-full min-w-225 table-fixed border-collapse">
        <caption class="sr-only">
          직무별 실험 전후 점수와 4분면 변화
        </caption>
        <thead>
          <tr class="border-b border-line-soft bg-surface-soft">
            <th scope="col" :class="cn(HEAD, 'w-37.5')">직무</th>
            <th scope="col" :class="cn(HEAD, 'w-50')">해 본 정도 전 → 후</th>
            <th scope="col" :class="cn(HEAD, 'w-25')">변화</th>
            <th scope="col" :class="cn(HEAD, 'w-57.5')">다시 하고 싶은 정도 전 → 후</th>
            <th scope="col" :class="cn(HEAD, 'w-27.5')">변화</th>
            <th scope="col" :class="HEAD">4분면</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="role in roles"
            :key="role.jobRoleId"
            :class="
              cn('border-b border-line-soft', role.jobRoleId === highlightId && 'bg-table-hl')
            "
          >
            <th scope="row" :class="cn(CELL, 'font-semibold')">{{ role.jobRoleName }}</th>
            <td :class="CELL">{{ pairText(role.experience.before, role.experience.after) }}</td>
            <td :class="cn(CELL, 'font-semibold', CHANGE_CLASSES[role.experienceChange.kind])">
              {{ changeText(role.experienceChange) }}
            </td>
            <td :class="cn(CELL, role.preference.after === null && 'text-ink-soft')">
              {{ pairText(role.preference.before, role.preference.after) }}
            </td>
            <td :class="cn(CELL, 'font-semibold', CHANGE_CLASSES[role.preferenceChange.kind])">
              {{ changeText(role.preferenceChange) }}
            </td>
            <td :class="CELL">{{ quadrantText(role) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <ul v-if="holdNotes.length" class="m-0 list-none p-0 text-xs text-ink-muted">
      <li v-for="note in holdNotes" :key="note">근거 부족: {{ note }}</li>
    </ul>
  </BaseCard>
</template>
