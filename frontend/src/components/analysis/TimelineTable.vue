<script setup lang="ts">
import { computed } from 'vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { TimelinePoint } from '@/types/analysis'
import { cn } from '@/utils/cn'
import { buildRows } from '@/utils/timelineView'

// S-16 그래프와 같은 값을 보여 주는 표. 좁은 화면(640px 미만)에서는 한 줄이 "이름 값" 묶음으로 바뀐다.
// 칸 이름은 칸마다 넣어 둔 <span> 으로 보이고, 넓은 화면에서는 머리글이 대신한다.
interface Props {
  points: TimelinePoint[]
  jobRoleName?: string
}

const { points, jobRoleName = '' } = defineProps<Props>()

const rows = computed(() => buildRows(points))

const HEAD = 'p-2 px-3 text-left align-top text-sm font-normal text-ink-muted'
const CELL =
  'border-b border-line-card px-3 py-2 text-left align-top max-sm:flex max-sm:gap-3 max-sm:border-b-0 max-sm:px-0 max-sm:py-1'
const LABEL = 'text-sm text-ink-muted sm:hidden max-sm:flex-none max-sm:basis-32'
</script>

<template>
  <table class="w-full border-collapse text-body-md text-ink max-sm:block">
    <caption class="sr-only">
      {{
        jobRoleName
      }}
      분석별 점수
    </caption>
    <thead class="max-sm:sr-only">
      <tr>
        <th scope="col" :class="HEAD">분석 기간</th>
        <th scope="col" :class="HEAD">해 본 정도</th>
        <th scope="col" :class="HEAD">다시 하고 싶은 정도</th>
        <th scope="col" :class="HEAD">표시</th>
      </tr>
    </thead>
    <tbody class="max-sm:block">
      <tr
        v-for="row in rows"
        :key="row.point.analysisId"
        class="max-sm:block max-sm:border-b max-sm:border-line-card max-sm:py-2"
      >
        <th
          scope="row"
          :class="cn(CELL, 'font-semibold whitespace-nowrap max-sm:whitespace-normal')"
        >
          <span :class="LABEL">분석 기간</span>{{ row.period }}
          <span v-if="row.sameDay" class="ml-1 text-sm font-normal text-ink-muted">
            ({{ row.sameDay }})
          </span>
          <BaseChip v-if="row.latest" tone="primary" class="ml-2">최신</BaseChip>
        </th>
        <td :class="cn(CELL, row.point.experience === null && 'text-ink-muted')">
          <span :class="LABEL">해 본 정도</span>
          <span>{{ row.experience }}</span>
        </td>
        <td :class="cn(CELL, row.point.preference === null && 'text-ink-muted')">
          <span :class="LABEL">다시 하고 싶은 정도</span>
          <span>{{ row.preference }}</span>
        </td>
        <td :class="cn(CELL, 'text-sm wrap-anywhere')">
          <span :class="LABEL">표시</span>
          <div class="flex min-w-0 flex-col max-sm:flex-1">
            <span v-for="m in row.markers" :key="m.key">
              <strong v-if="m.current">이 실험 {{ m.label.replace('실험 ', '') }}</strong>
              <template v-else>
                {{ m.label }}:
                <RouterLink
                  class="text-primary-600"
                  :to="{ name: 'ExperimentDetail', params: { id: m.experimentId } }"
                >
                  {{ m.name }}
                </RouterLink>
                <RouterLink
                  v-if="m.kind === 'COMPLETE'"
                  class="ml-2 text-primary-600"
                  :to="{ name: 'ExperimentCompare', params: { id: m.experimentId } }"
                >
                  전후 비교
                </RouterLink>
              </template>
            </span>
            <span v-if="row.statusNote" class="text-warning-600">{{ row.statusNote }}</span>
            <span v-if="row.hold" class="text-ink-muted">근거 부족: {{ row.hold }}</span>
            <span v-if="!row.markers.length && !row.statusNote && !row.hold" class="text-ink-muted">
              -
            </span>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
</template>
