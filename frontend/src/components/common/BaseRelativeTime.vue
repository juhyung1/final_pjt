<script setup lang="ts">
import { computed } from 'vue'
import { absoluteDateTime, relativeTime } from '@/utils/relativeTime'

// "5분 전" 같은 상대 시각. 마우스를 올리면(title) 정확한 날짜·시각이 보이고, datetime 은 기계가 읽는 값이다.
// 화면에 처음 그릴 때의 시각 기준이며 자동으로 갱신하지 않는다(다시 불러오면 새로 계산).
interface Props {
  value: string | null | undefined
}

const { value = null } = defineProps<Props>()
const text = computed(() => (value ? relativeTime(value) : ''))
</script>

<template>
  <time v-if="value && text" :datetime="value" :title="absoluteDateTime(value)">{{ text }}</time>
</template>
