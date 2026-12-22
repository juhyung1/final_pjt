<script setup lang="ts" generic="T extends string | number">
import type { Option } from '@/types/common'

// 여러 개를 고르는 칩 묶음(마이페이지 관심 직무, 공고 필터의 기술). 눈에 보이는 칸은 <span> 이고 실제 입력은 숨긴
// <input type="checkbox"> 라서 키보드·스크린 리더가 그대로 동작한다. 고른 칩은 primary-600 테두리 + primary-50 바탕.
// 모바일(768 미만)에서는 칩 높이를 44px 로 키워 누르기 쉽게 한다.
interface Props {
  options: Option<T>[]
  label: string // 스크린 리더용 그룹 이름
}

defineProps<Props>()
const model = defineModel<T[]>({ required: true })
</script>

<template>
  <div class="flex flex-wrap gap-2" role="group" :aria-label="label">
    <label v-for="option in options" :key="option.value" class="max-w-full cursor-pointer wrap-anywhere">
      <input v-model="model" class="peer sr-only" type="checkbox" :value="option.value" />
      <span
        class="flex items-center rounded-md border border-line bg-surface px-3.5 py-2 max-md:min-h-11 text-label leading-normal font-semibold text-ink-soft transition-colors duration-fast ease-out-soft peer-checked:border-primary-600 peer-checked:bg-primary-50 peer-checked:text-primary-800 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary-600"
      >
        {{ option.label }}
      </span>
    </label>
  </div>
</template>
