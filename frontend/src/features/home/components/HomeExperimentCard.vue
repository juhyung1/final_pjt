<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import type { HomeExperiment } from '@/types/home'

// 홈 "회고할 실험": 위의 "진행 중인 실험" 카드에 보이는 하나를 뺀 나머지 진행 중 실험. 누르면 회고 쓰기로 간다.
interface Props {
  items: HomeExperiment[]
}

defineProps<Props>()
</script>

<template>
  <BaseCard radius="lg" gap="md" title="회고할 실험" class="min-w-0">
    <ul class="flex flex-col">
      <li
        v-for="item in items"
        :key="item.id"
        class="flex flex-col gap-0.5 border-b border-line-soft py-3 first:pt-0 last:border-b-0 last:pb-0"
      >
        <RouterLink
          class="truncate text-body-md font-semibold text-ink no-underline hover:text-primary-600"
          :to="{ name: 'ExperimentRetro', params: { id: String(item.id) } }"
        >
          {{ item.task }}
        </RouterLink>
        <span class="truncate text-xs text-ink-soft">{{
          [item.jobRoleName, '회고 쓰기'].filter(Boolean).join(' · ')
        }}</span>
      </li>
    </ul>
  </BaseCard>
</template>
