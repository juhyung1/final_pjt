<script setup lang="ts">
import { computed } from 'vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { buildShortcuts } from '@/features/home/homeShortcuts'

// 홈 "바로가기"(Figma): 8칸. 아이콘 칸(36, primary-50), 제목 15px, 설명 12px. 채용 공고 설명의 건수는 새 맞춤 공고가 있을 때만 붙는다.
interface Props {
  matchedCount: number
}

const { matchedCount } = defineProps<Props>()

const shortcuts = computed(() => buildShortcuts(matchedCount))
</script>

<template>
  <section class="flex flex-col gap-4.5" aria-labelledby="home-shortcuts" data-tour="home-shortcuts">
    <h2 id="home-shortcuts" class="font-heading text-title-card text-ink">바로가기</h2>
    <ul class="grid grid-cols-2 gap-4 md:grid-cols-4">
      <li v-for="item in shortcuts" :key="item.title">
        <RouterLink
          class="flex h-full flex-col gap-2.5 rounded-dialog border border-line bg-surface p-4.5 no-underline transition-colors duration-fast ease-out-soft hover:bg-surface-soft"
          :to="item.to"
        >
          <span
            class="flex size-9 items-center justify-center rounded-row bg-primary-50 text-primary-600"
          >
            <BaseIcon :name="item.icon" />
          </span>
          <span class="text-body-md font-bold text-ink">{{ item.title }}</span>
          <span class="text-xs text-ink-soft">{{ item.text }}</span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
