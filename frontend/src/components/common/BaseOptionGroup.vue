<script setup lang="ts" generic="T extends string | number">
import { cn } from '@/utils/cn'
import type { Option } from '@/types/common'

// 라디오 버튼 묶음을 Figma 의 "선택 그룹" 모양(칸 하나 = 선택지 하나)으로 보여 준다.
// 눈에 보이는 칸은 <span> 이고 실제 입력은 숨긴 <input type="radio"> 라서 키보드·스크린 리더가 그대로 동작한다.
// clearable 이면 선택된 칸을 다시 누를 때 선택이 풀려 null 이 된다(선택 입력용).
// 모바일(768 미만)에서는 모든 칸의 높이를 44px 이상으로 맞춰 누르기 쉽게 한다.
interface Props {
  options: Option<T>[]
  name: string
  label: string // 스크린 리더용 그룹 이름
  clearable?: boolean
  variant?: 'soft' | 'solid' | 'chip' | 'mini' // mini: 좁은 칸에 다섯 개를 한 줄로(지원 상태), soft: 연한 파란 배경, solid: 진한 파란 배경(점수), chip: 작은 알약 선택(분석 기간, 13px)
  invalid?: boolean // 오류가 있는 묶음. 입력에 aria-invalid 를 붙여 첫 오류 칸 포커스가 찾게 한다
  describedBy?: string // 오류·도움말 문구의 id
}

const {
  clearable = false,
  variant = 'soft',
  invalid = false,
  describedBy = '',
} = defineProps<Props>()
const model = defineModel<T | null>({ default: null })

function select(value: T) {
  model.value = clearable && model.value === value ? null : value
}

const BOX_CLASSES = {
  soft: 'px-4 py-2.5 text-sm peer-checked:border-primary-600 peer-checked:bg-primary-50 peer-checked:font-semibold peer-checked:text-primary-600',
  solid:
    'h-11 w-12 max-sm:w-11 text-body-md font-semibold text-ink peer-checked:border-primary-600 peer-checked:bg-primary-600 peer-checked:text-white',
  chip: 'px-3.5 py-2 text-label leading-normal font-semibold peer-checked:border-primary-600 peer-checked:bg-primary-50 peer-checked:text-primary-800',
  mini: 'px-2 py-1.5 text-label leading-normal font-semibold peer-checked:border-primary-600 peer-checked:bg-primary-50 peer-checked:text-primary-800',
} as const
</script>

<template>
  <div
    :class="cn('flex flex-wrap', variant === 'chip' || variant === 'mini' ? 'gap-1.5' : 'gap-2')"
    role="radiogroup"
    :aria-label="label"
  >
    <label
      v-for="option in options"
      :key="option.value"
      class="cursor-pointer"
      :title="option.fullLabel"
    >
      <input
        class="peer sr-only"
        type="radio"
        :name="name"
        :value="option.value"
        :checked="model === option.value"
        :aria-label="option.fullLabel"
        :aria-invalid="invalid || undefined"
        :aria-describedby="describedBy || undefined"
        @click="select(option.value)"
      />
      <span
        :class="
          cn(
            'flex items-center justify-center max-md:min-h-11 rounded-md border border-line bg-surface text-ink-soft transition-colors duration-fast ease-out-soft',
            'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary-600',
            BOX_CLASSES[variant],
          )
        "
      >
        {{ option.label }}
      </span>
    </label>
  </div>
</template>
