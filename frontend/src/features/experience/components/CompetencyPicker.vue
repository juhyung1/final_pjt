<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { getMyInterestRoleIds } from '@/api/postings'
import { useTabIndicator } from '@/composables/useTabIndicator'
import type { CompetencyOption } from '@/types/experience'
import { cn } from '@/utils/cn'
import { defaultTabKey, type CompetencyGroup } from '@/utils/competencyGroups'

// 역량 고르기: 평소에는 직무 탭 하나의 역량만, 검색하면 모든 직무의 결과를 보인다. 누르면 바로 추가된다.
// 처음 탭은 실험의 직무 → 내 관심 직무 → 첫 탭 순서다. 직무 정보를 못 읽었으면 탭 없이 전체를 한 줄로 보인다.
interface Props {
  options: CompetencyOption[]
  groups: CompetencyGroup[]
  isSearchResult: boolean
  jobRoleId?: number | string | null
}

const { options, groups, isSearchResult, jobRoleId = null } = defineProps<Props>()
defineEmits<{ (e: 'add', competency: CompetencyOption): void }>()

const interestIds = ref<number[]>([])
onMounted(async () => {
  // 처음 탭을 정하는 데만 쓰므로 못 읽으면 첫 탭으로 둔다
  interestIds.value = await getMyInterestRoleIds().catch(() => [])
})

const chosen = ref<string | null>(null)
const active = computed(
  () => chosen.value ?? defaultTabKey(groups, [Number(jobRoleId), ...interestIds.value]),
)
const hasTabs = computed(() => !isSearchResult && groups.length > 0)
const visible = computed(() =>
  hasTabs.value ? (groups.find((g) => g.key === active.value)?.items ?? []) : options,
)
const row = useTemplateRef<HTMLElement>('row')
const { style: indicatorStyle, isAnimated } = useTabIndicator(row, () => active.value)
</script>

<template>
  <div class="flex flex-col gap-3">
    <div
      v-if="hasTabs"
      ref="row"
      role="group"
      aria-label="직무별 역량"
      class="relative flex overflow-x-auto border-b border-line"
    >
      <span
        aria-hidden="true"
        :class="
          cn(
            'pointer-events-none absolute top-0 left-0 border-b-2 border-primary-600',
            isAnimated && 'transition-indicator',
          )
        "
        :style="indicatorStyle"
      />
      <button
        v-for="group in groups"
        :key="group.key"
        type="button"
        :class="
          cn(
            'min-h-11 shrink-0 px-3.5 font-component text-sm font-medium whitespace-nowrap transition-colors duration-fast ease-out-soft focus-visible:-outline-offset-2',
            group.key === active ? 'text-primary-600' : 'text-ink-soft hover:text-ink',
          )
        "
        :aria-pressed="group.key === active"
        :data-tab-active="group.key === active"
        @click="chosen = group.key"
      >
        {{ group.title }}
      </button>
    </div>
    <ul v-if="visible.length" class="flex flex-wrap gap-2" aria-label="고를 수 있는 역량">
      <li v-for="c in visible" :key="c.id" class="max-w-full">
        <button
          type="button"
          class="min-h-8 max-w-full cursor-pointer rounded-full border border-line bg-white px-3 text-label wrap-anywhere text-ink-soft transition-colors duration-fast ease-out-soft hover:border-primary-600 hover:bg-primary-50 max-md:min-h-11"
          @click="$emit('add', c)"
        >
          + {{ c.name }}
        </button>
      </li>
    </ul>
    <p v-else class="text-xs text-ink-muted">
      {{ isSearchResult ? '찾는 역량이 없어요.' : '추가할 수 있는 역량이 없어요.' }}
    </p>
  </div>
</template>
