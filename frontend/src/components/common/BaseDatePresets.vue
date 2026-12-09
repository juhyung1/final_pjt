<script setup lang="ts">
import { RANGE_PRESETS, SINGLE_PRESETS, rangePreset, singlePreset } from '@/utils/datePresets'
import BaseButton from './BaseButton.vue'

// 날짜 칸 옆에 두는 빠른 선택 버튼. kind="range" 는 오늘·이번 주·이번 달·최근 3개월(시작~끝), kind="single" 은 오늘·내일·다음 주 월요일(날짜 한 칸).
// 누르면 pick(from, to) 를 알린다(single 은 두 값이 같다). maxDate 를 주면 끝 날짜를 그 날짜까지로 자른다.
interface Props {
  kind: 'range' | 'single'
  maxDate?: string
  label?: string
  /** true 면 버튼을 모두 막는다(저장 중에 날짜 칸이 바뀌지 않게) */
  disabled?: boolean
}

const { kind, maxDate = undefined, label = '날짜 빠른 선택', disabled = false } = defineProps<Props>()
const emit = defineEmits<{ (e: 'pick', from: string, to: string): void }>()

function pickRange(key: (typeof RANGE_PRESETS)[number]['key']) {
  const { from, to } = rangePreset(key, new Date(), maxDate)
  emit('pick', from, to)
}

function pickSingle(key: (typeof SINGLE_PRESETS)[number]['key']) {
  const date = singlePreset(key)
  emit('pick', date, date)
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="label">
    <template v-if="kind === 'range'">
      <BaseButton
        v-for="preset in RANGE_PRESETS"
        :key="preset.key"
        variant="secondary"
        size="sm"
        :disabled="disabled"
        @click="pickRange(preset.key)"
      >
        {{ preset.label }}
      </BaseButton>
    </template>
    <template v-else>
      <BaseButton
        v-for="preset in SINGLE_PRESETS"
        :key="preset.key"
        variant="secondary"
        size="sm"
        :disabled="disabled"
        @click="pickSingle(preset.key)"
      >
        {{ preset.label }}
      </BaseButton>
    </template>
  </div>
</template>
