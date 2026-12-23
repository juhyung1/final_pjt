<script setup lang="ts">
import { computed } from 'vue'
import type { CompetencyMark, Experience } from '@/types/experience'
import { cn } from '@/utils/cn'
import ExperienceListItem from './ExperienceListItem.vue'

// S-06 기록 줄 목록. 다시 불러오는 동안에는 보던 줄을 흐리게 둔다.
interface Props {
  items: Experience[]
  marks: ReadonlyMap<number, CompetencyMark>
  loading: boolean
}

const { items } = defineProps<Props>()
// 쪽·조건이 바뀌어 목록 내용이 달라질 때만 바뀌는 키(150ms 로 사라졌다 나타난다). 같은 목록을 다시 불러온 경우에는 그대로다.
const listKey = computed(() => `${items[0]?.id ?? ''}:${items.length}:${items.at(-1)?.id ?? ''}`)
</script>

<template>
  <Transition name="fade-fast" mode="out-in">
    <ul
      v-if="items.length"
      :key="listKey"
      data-tour="experience-list"
      :class="
        cn(
          'flex flex-col divide-y divide-line-soft overflow-hidden rounded-lg border border-line-card bg-surface transition-opacity duration-fast ease-out-soft',
          loading && 'opacity-60',
        )
      "
      :aria-busy="loading"
    >
      <li v-for="item in items" :key="item.id">
        <ExperienceListItem :item="item" :marks="marks" />
      </li>
    </ul>
  </Transition>
</template>
