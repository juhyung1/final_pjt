<script setup lang="ts">
import BaseIcon from '@/components/common/BaseIcon.vue'
import type { IconName } from '@/utils/icons'

// 오른쪽 위 새 알림 카드의 내용: 강조색 종 동그라미 · "새 알림" 표시 · 굵은 제목 · 누를 수 있다는 버튼.
// 카드 전체 누르기는 감싸는 쪽이 맡고, 여기 버튼은 키보드·낭독기용 입구다.
interface Props {
  title: string
  description?: string
  icon: IconName
  kindLabel?: string
  actionLabel?: string
}

const { title, description, icon, kindLabel = '새 알림', actionLabel } = defineProps<Props>()
defineEmits<{ (e: 'run'): void }>()
</script>

<template>
  <span
    class="flex size-11 shrink-0 items-center justify-center rounded-full bg-danger-600 text-white"
    aria-hidden="true"
  >
    <BaseIcon :name="icon" class="animate-bell-shake motion-reduce:animate-none" />
  </span>
  <div class="flex min-w-0 flex-1 flex-col items-start gap-1.5">
    <p class="rounded-full bg-danger-700 px-2 py-0.5 text-xs font-semibold text-white">
      {{ kindLabel }}
    </p>
    <p class="text-md font-bold break-words text-ink">{{ title }}</p>
    <p v-if="description" class="text-xs text-ink-soft">{{ description }}</p>
    <button
      v-if="actionLabel"
      type="button"
      class="mt-0.5 rounded-md bg-danger-700 px-4 py-1.5 text-label font-semibold text-white"
      @click.stop="$emit('run')"
    >
      {{ actionLabel }}
    </button>
  </div>
</template>
