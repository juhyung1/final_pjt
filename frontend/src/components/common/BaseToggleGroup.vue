<script setup lang="ts" generic="T extends string | number">
import { computed, ref } from 'vue'
import BaseIcon from './BaseIcon.vue'
import { useTabIndicator } from '@/composables/useTabIndicator'
import { cn } from '@/utils/cn'
import type { Option } from '@/types/common'

// Figma "보기 전환": 테두리 line 1px·모서리 9 상자 안에 칸이 붙어 있고, 고른 칸은 잉크 바탕에 흰 글자(14px 굵게).
// 칸 하나는 안쪽 여백 20×9(size="sm" 은 12×7, 정렬 토글). 눌림 상태는 aria-pressed 로 알린다.
interface Props {
  options: Option<T>[]
  label: string // 스크린 리더용 그룹 이름
  size?: 'md' | 'sm'
}

const { size = 'md', options } = defineProps<Props>()
const model = defineModel<T>({ required: true })

// 고른 칸이 비활성이면 막대가 버튼 바탕 위에 겹쳐 글자 대비가 깨지므로 막대를 숨기고 버튼 자체 바탕(primary-50)을 쓴다.
const selectedDisabled = computed(() => options.some((o) => o.value === model.value && o.disabled))

// 고른 칸의 바탕은 칸마다 칠하지 않고 막대 하나(useTabIndicator)가 칸 사이를 미끄러진다.
const root = ref<HTMLElement | null>(null)
const { style: indicatorStyle, isAnimated } = useTabIndicator(root, () => model.value)
</script>

<template>
  <div
    ref="root"
    class="relative inline-flex self-start overflow-hidden rounded-md border border-line"
    role="group"
    :aria-label="label"
  >
    <span
      aria-hidden="true"
      :class="
        cn(
          'pointer-events-none absolute top-0 left-0 bg-ink',
          selectedDisabled && 'hidden',
          isAnimated && 'transition-indicator',
        )
      "
      :style="indicatorStyle"
    />
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :disabled="option.disabled"
      :class="
        cn(
          'cursor-pointer border-0 bg-surface transition-colors duration-base ease-out-soft font-component text-chip leading-normal font-semibold text-ink-soft disabled:cursor-default disabled:opacity-50',
          size === 'sm' ? 'px-3 py-1.75' : 'px-5 py-2.25 max-md:px-3',
          model === option.value &&
            'text-white disabled:bg-primary-50 disabled:font-bold disabled:text-primary-700 disabled:opacity-100',
        )
      "
      :aria-pressed="model === option.value"
      :data-tab-active="model === option.value"
      @click="model = option.value"
    >
      <span class="relative z-10 inline-flex items-center gap-1.5">
        <BaseIcon v-if="option.icon" :name="option.icon" class="size-4" />
        {{ option.label }}
      </span>
    </button>
  </div>
</template>
