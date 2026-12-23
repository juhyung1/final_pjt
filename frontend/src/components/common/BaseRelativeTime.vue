<script setup lang="ts">
import { computed } from 'vue'
import { useNow } from '@/composables/useNow'
import { absoluteDateTime, relativeTime } from '@/utils/relativeTime'

// "5분 전" 같은 상대 시각. 마우스를 올리면(title) 정확한 날짜·시각이 보이고, datetime 은 기계가 읽는 값이다.
// 화면을 켜 둔 동안에도 저절로 바뀐다(useNow, 30초마다).
interface Props {
  value: string | null | undefined
}

const { value = null } = defineProps<Props>()
const now = useNow()
const text = computed(() => (value ? relativeTime(value, now.value) : ''))
</script>

<template>
  <time v-if="value && text" :datetime="value" :title="absoluteDateTime(value)">{{ text }}</time>
</template>
