<script setup lang="ts">
import { computed } from 'vue'
import { scoreFixedText } from '@/api/analyses'
import { quadrantInfo } from '@/api/compare'
import BaseCard from '@/components/common/BaseCard.vue'
import type { Quadrant } from '@/types/analysis'
import type { CompareRole } from '@/types/compare'
import { cn } from '@/utils/cn'
import CompareScore from './CompareScore.vue'

// S-16 "직무별 변화" 표(12/23): 이 실험의 직무(highlightId)를 맨 위에 두고, 후 점수와 변화를 크게 보인다.
// 두 점수와 4분면이 모두 그대로인 직무는 "변화 없음"을 한 번만 적고 지금 값을 작게 붙인다.
interface Props {
  roles: CompareRole[]
  highlightId: number | null
  holdNotes: string[]
}

const { roles, highlightId } = defineProps<Props>()

const isStill = (kind: string) => kind === 'same' || kind === 'unknown'
const rows = computed(() =>
  [...roles]
    .sort((a, b) => Number(b.jobRoleId === highlightId) - Number(a.jobRoleId === highlightId))
    .map((role) => ({
      role,
      highlighted: role.jobRoleId === highlightId,
      unchanged:
        isStill(role.experienceChange.kind) &&
        isStill(role.preferenceChange.kind) &&
        role.quadrant.before === role.quadrant.after,
      now: `해 본 정도 ${scoreFixedText(role.experience.after)} · 다시 하고 싶은 정도 ${scoreFixedText(role.preference.after)}`,
    })),
)

function quadrantText(role: CompareRole): string {
  const name = (value: Quadrant | null) => (value ? quadrantInfo(value).label : '근거 부족')
  const { before, after } = role.quadrant
  return before === after ? name(after) : `${name(before)} → ${name(after)}`
}

const HEAD = 'px-3 pb-2.5 text-left text-xs font-semibold text-ink-soft'
const CELL = 'px-3 py-3.5 text-left text-body-md text-ink'
</script>

<template>
  <BaseCard title="직무별 변화" gap="md">
    <!-- 좁은 화면(md 미만): 표를 옆으로 밀지 않아도 되게 직무마다 한 칸으로 보여 준다. 데이터는 아래 표와 같다. -->
    <ul
      class="flex list-none flex-col divide-y divide-line-soft md:hidden"
      aria-label="직무별 실험 전후 점수와 4분면 변화"
    >
      <li
        v-for="{ role, highlighted, unchanged, now } in rows"
        :key="role.jobRoleId"
        :class="cn('flex flex-col gap-1.5 py-3', highlighted && 'bg-table-hl px-3')"
      >
        <p class="text-md font-bold text-ink">{{ role.jobRoleName }}</p>
        <p v-if="unchanged" class="text-sm text-ink">
          변화 없음 <span class="text-xs text-ink-muted">{{ now }}</span>
        </p>
        <dl v-else class="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1">
          <dt class="text-xs text-ink-soft">해 본 정도</dt>
          <dd><CompareScore v-bind="role.experience" :change="role.experienceChange" /></dd>
          <dt class="text-xs text-ink-soft">다시 하고 싶은 정도</dt>
          <dd><CompareScore v-bind="role.preference" :change="role.preferenceChange" /></dd>
          <dt class="text-xs text-ink-soft">4분면</dt>
          <dd class="text-sm text-ink">{{ quadrantText(role) }}</dd>
        </dl>
      </li>
    </ul>
    <div class="hidden overflow-x-auto md:block">
      <table class="w-full border-collapse">
        <caption class="sr-only">
          직무별 실험 전후 점수와 4분면 변화
        </caption>
        <thead>
          <tr class="border-b border-line">
            <th scope="col" :class="HEAD">직무</th>
            <th scope="col" :class="HEAD">해 본 정도</th>
            <th scope="col" :class="HEAD">다시 하고 싶은 정도</th>
            <th scope="col" :class="HEAD">4분면</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="{ role, highlighted, unchanged, now } in rows"
            :key="role.jobRoleId"
            :class="cn('border-b border-line-soft last:border-b-0', highlighted && 'bg-table-hl')"
          >
            <th scope="row" :class="cn(CELL, highlighted ? 'font-bold' : 'font-semibold')">
              {{ role.jobRoleName }}
            </th>
            <td v-if="unchanged" :class="CELL" colspan="3">
              변화 없음 <span class="ml-2 text-xs text-ink-muted">{{ now }}</span>
            </td>
            <template v-else>
              <td :class="CELL">
                <CompareScore v-bind="role.experience" :change="role.experienceChange" />
              </td>
              <td :class="CELL">
                <CompareScore v-bind="role.preference" :change="role.preferenceChange" />
              </td>
              <td :class="CELL">{{ quadrantText(role) }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
    <ul v-if="holdNotes.length" class="list-none text-xs text-ink-muted">
      <li v-for="note in holdNotes" :key="note">근거 부족: {{ note }}</li>
    </ul>
  </BaseCard>
</template>
